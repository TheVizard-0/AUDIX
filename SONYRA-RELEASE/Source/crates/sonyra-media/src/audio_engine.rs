//! Cross-platform offline audio playback engine using Symphonia (decoding),
//! sonyra-dsp (real-time 10/15/31-band biquad EQ + FFT), and cpal (WASAPI/CoreAudio/AAudio/ALSA).

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use sonyra_core::EqualizerState;
use sonyra_dsp::DspProcessor;
use std::fs::File;
use std::path::Path;
use std::sync::{Arc, Mutex};
use symphonia::core::audio::SampleBuffer;
use symphonia::core::codecs::{DecoderOptions, CODEC_TYPE_NULL};
use symphonia::core::errors::Error as SymphoniaError;
use symphonia::core::formats::FormatOptions;
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AudioError {
    #[error("Failed to open local audio file: {0}")]
    Io(#[from] std::io::Error),
    #[error("Unsupported audio format or codec: {0}")]
    Decode(String),
    #[error("No default system audio output device available.")]
    NoOutputDevice,
    #[error("Audio output stream error: {0}")]
    Stream(String),
}

#[derive(Debug, Clone, Default)]
pub struct PlaybackStatus {
    pub is_playing: bool,
    pub position_sec: f64,
    pub duration_sec: f64,
    pub sample_rate: u32,
}

pub struct AudioEngine {
    dsp: Arc<Mutex<DspProcessor>>,
    status: Arc<Mutex<PlaybackStatus>>,
    pcm_buffer: Arc<Mutex<Vec<f32>>>,
    read_cursor: Arc<Mutex<usize>>,
    _active_stream: Option<cpal::Stream>,
}

impl AudioEngine {
    pub fn new() -> Self {
        Self {
            dsp: Arc::new(Mutex::new(DspProcessor::new(48_000))),
            status: Arc::new(Mutex::new(PlaybackStatus::default())),
            pcm_buffer: Arc::new(Mutex::new(Vec::new())),
            read_cursor: Arc::new(Mutex::new(0)),
            _active_stream: None,
        }
    }

    pub fn apply_equalizer(&self, state: &EqualizerState) {
        if let Ok(mut dsp) = self.dsp.lock() {
            dsp.apply_state(state);
        }
    }

    pub fn set_volume(&self, volume: f32) {
        if let Ok(mut dsp) = self.dsp.lock() {
            dsp.set_master_volume(volume);
        }
    }

    pub fn spectrum_bars(&self, bar_count: usize) -> Vec<f32> {
        self.dsp
            .lock()
            .map(|d| d.compute_spectrum_bars(bar_count))
            .unwrap_or_else(|_| vec![0.0; bar_count])
    }

    pub fn status(&self) -> PlaybackStatus {
        self.status
            .lock()
            .map(|s| s.clone())
            .unwrap_or_default()
    }

    pub fn seek_to(&self, sec: f64) {
        let sr = self.status().sample_rate.max(44_100) as f64;
        let target_frame = (sec.max(0.0) * sr) as usize;
        if let (Ok(buf), Ok(mut cursor), Ok(mut st)) = (
            self.pcm_buffer.lock(),
            self.read_cursor.lock(),
            self.status.lock(),
        ) {
            *cursor = (target_frame * 2).min(buf.len());
            st.position_sec = (*cursor as f64) / (sr * 2.0);
        }
    }

    pub fn set_playing(&self, playing: bool) {
        if let Ok(mut st) = self.status.lock() {
            st.is_playing = playing;
        }
    }

    /// Decodes a local offline audio track via Symphonia and starts real-time cpal playback
    /// through the live 10/15/31-band Rust DSP pipeline.
    pub fn load_and_play(&mut self, path: &Path) -> Result<(), AudioError> {
        let file = File::open(path)?;
        let mss = MediaSourceStream::new(Box::new(file), Default::default());
        let mut hint = Hint::new();
        if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
            hint.with_extension(ext);
        }

        let probed = symphonia::default::get_probe()
            .format(
                &hint,
                mss,
                &FormatOptions::default(),
                &MetadataOptions::default(),
            )
            .map_err(|e| AudioError::Decode(e.to_string()))?;

        let mut format = probed.format;
        let track = format
            .tracks()
            .iter()
            .find(|t| t.codec_params.codec != CODEC_TYPE_NULL)
            .ok_or_else(|| AudioError::Decode("No decodable audio track found.".into()))?;
        let track_id = track.id;
        let sample_rate = track.codec_params.sample_rate.unwrap_or(48_000);
        let mut decoder = symphonia::default::get_codecs()
            .make(&track.codec_params, &DecoderOptions::default())
            .map_err(|e| AudioError::Decode(e.to_string()))?;

        let mut interleaved = Vec::<f32>::new();
        while let Ok(packet) = format.next_packet() {
            if packet.track_id() != track_id {
                continue;
            }
            match decoder.decode(&packet) {
                Ok(decoded) => {
                    let spec = *decoded.spec();
                    let channels = spec.channels.count().max(1);
                    let mut sample_buf = SampleBuffer::<f32>::new(decoded.capacity() as u64, spec);
                    sample_buf.copy_interleaved_ref(decoded);
                    let samples = sample_buf.samples();
                    if channels == 1 {
                        for &s in samples {
                            interleaved.push(s);
                            interleaved.push(s);
                        }
                    } else {
                        for frame in samples.chunks_exact(channels) {
                            interleaved.push(frame[0]);
                            interleaved.push(frame[1]);
                        }
                    }
                }
                Err(SymphoniaError::DecodeError(_)) => continue,
                Err(_) => break,
            }
        }

        let duration_sec = interleaved.len() as f64 / (sample_rate as f64 * 2.0);
        if let Ok(mut dsp) = self.dsp.lock() {
            dsp.set_sample_rate(sample_rate);
        }
        if let Ok(mut buf) = self.pcm_buffer.lock() {
            *buf = interleaved;
        }
        if let Ok(mut cur) = self.read_cursor.lock() {
            *cur = 0;
        }
        if let Ok(mut st) = self.status.lock() {
            st.is_playing = true;
            st.position_sec = 0.0;
            st.duration_sec = duration_sec;
            st.sample_rate = sample_rate;
        }

        self.start_output_stream(sample_rate)?;
        Ok(())
    }

    fn start_output_stream(&mut self, sample_rate: u32) -> Result<(), AudioError> {
        let host = cpal::default_host();
        let device = host
            .default_output_device()
            .ok_or(AudioError::NoOutputDevice)?;
        let config = cpal::StreamConfig {
            channels: 2,
            sample_rate: cpal::SampleRate(sample_rate),
            buffer_size: cpal::BufferSize::Default,
        };

        let dsp = Arc::clone(&self.dsp);
        let status = Arc::clone(&self.status);
        let pcm = Arc::clone(&self.pcm_buffer);
        let cursor = Arc::clone(&self.read_cursor);

        let stream = device
            .build_output_stream(
                &config,
                move |out: &mut [f32], _| {
                    let playing = status.lock().map(|s| s.is_playing).unwrap_or(false);
                    if !playing {
                        out.fill(0.0);
                        return;
                    }
                    if let (Ok(buf), Ok(mut cur)) = (pcm.lock(), cursor.lock()) {
                        let available = buf.len().saturating_sub(*cur);
                        let n = out.len().min(available);
                        out[..n].copy_from_slice(&buf[*cur..*cur + n]);
                        out[n..].fill(0.0);
                        *cur += n;

                        if let Ok(mut d) = dsp.lock() {
                            d.process_interleaved_stereo(out);
                        }
                        if let Ok(mut st) = status.lock() {
                            st.position_sec = (*cur as f64) / (sample_rate as f64 * 2.0);
                            if *cur >= buf.len() {
                                st.is_playing = false;
                            }
                        }
                    }
                },
                |err| log::error!("SONYRA audio output stream error: {}", err),
                None,
            )
            .map_err(|e| AudioError::Stream(e.to_string()))?;

        stream.play().map_err(|e| AudioError::Stream(e.to_string()))?;
        self._active_stream = Some(stream);
        Ok(())
    }
}

impl Default for AudioEngine {
    fn default() -> Self {
        Self::new()
    }
}
