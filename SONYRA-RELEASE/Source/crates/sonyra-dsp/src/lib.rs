//! Real-time 64-bit audio DSP chain for SONYRA.
//! Signal chain:
//!   Stereo PCM -> Preamp -> [10 | 15 | 31 Peaking Biquad Filters]
//!   -> Bass LowShelf (80 Hz) -> Treble HighShelf (10 kHz)
//!   -> Headphone Profile (LowShelf + MidPeak + HighShelf)
//!   -> Mid/Side Stereo Virtualizer -> Soft Peak Limiter -> 2048-pt FFT Tap

use rustfft::{num_complex::Complex, FftPlanner};
use sonyra_core::{BandCount, EqualizerState, HeadphoneProfile};
use std::f64::consts::PI;

#[derive(Debug, Clone, Copy)]
struct BiquadCoeffs {
    b0: f64,
    b1: f64,
    b2: f64,
    a1: f64,
    a2: f64,
}

impl Default for BiquadCoeffs {
    fn default() -> Self {
        Self {
            b0: 1.0,
            b1: 0.0,
            b2: 0.0,
            a1: 0.0,
            a2: 0.0,
        }
    }
}

#[derive(Debug, Clone, Copy, Default)]
struct StereoBiquad {
    coeffs: BiquadCoeffs,
    // Direct Form II Transposed state per channel (L, R)
    z1: [f64; 2],
    z2: [f64; 2],
}

impl StereoBiquad {
    fn set_peaking(&mut self, sample_rate: f64, freq_hz: f64, q: f64, gain_db: f64) {
        if gain_db.abs() < 0.01 || freq_hz >= sample_rate * 0.49 {
            self.coeffs = BiquadCoeffs::default();
            return;
        }
        let a = 10.0_f64.powf(gain_db / 40.0);
        let w0 = 2.0 * PI * freq_hz / sample_rate;
        let cos_w0 = w0.cos();
        let alpha = w0.sin() / (2.0 * q);

        let b0 = 1.0 + alpha * a;
        let b1 = -2.0 * cos_w0;
        let b2 = 1.0 - alpha * a;
        let a0 = 1.0 + alpha / a;
        let a1 = -2.0 * cos_w0;
        let a2 = 1.0 - alpha / a;

        self.coeffs = BiquadCoeffs {
            b0: b0 / a0,
            b1: b1 / a0,
            b2: b2 / a0,
            a1: a1 / a0,
            a2: a2 / a0,
        };
    }

    fn set_low_shelf(&mut self, sample_rate: f64, freq_hz: f64, gain_db: f64) {
        if gain_db.abs() < 0.01 {
            self.coeffs = BiquadCoeffs::default();
            return;
        }
        let a = 10.0_f64.powf(gain_db / 40.0);
        let w0 = 2.0 * PI * freq_hz / sample_rate;
        let cos_w0 = w0.cos();
        let alpha = w0.sin() / 2.0 * 2.0_f64.sqrt();
        let two_sqrt_a_alpha = 2.0 * a.sqrt() * alpha;

        let b0 = a * ((a + 1.0) - (a - 1.0) * cos_w0 + two_sqrt_a_alpha);
        let b1 = 2.0 * a * ((a - 1.0) - (a + 1.0) * cos_w0);
        let b2 = a * ((a + 1.0) - (a - 1.0) * cos_w0 - two_sqrt_a_alpha);
        let a0 = (a + 1.0) + (a - 1.0) * cos_w0 + two_sqrt_a_alpha;
        let a1 = -2.0 * ((a - 1.0) + (a + 1.0) * cos_w0);
        let a2 = (a + 1.0) + (a - 1.0) * cos_w0 - two_sqrt_a_alpha;

        self.coeffs = BiquadCoeffs {
            b0: b0 / a0,
            b1: b1 / a0,
            b2: b2 / a0,
            a1: a1 / a0,
            a2: a2 / a0,
        };
    }

    fn set_high_shelf(&mut self, sample_rate: f64, freq_hz: f64, gain_db: f64) {
        if gain_db.abs() < 0.01 {
            self.coeffs = BiquadCoeffs::default();
            return;
        }
        let a = 10.0_f64.powf(gain_db / 40.0);
        let w0 = 2.0 * PI * freq_hz / sample_rate;
        let cos_w0 = w0.cos();
        let alpha = w0.sin() / 2.0 * 2.0_f64.sqrt();
        let two_sqrt_a_alpha = 2.0 * a.sqrt() * alpha;

        let b0 = a * ((a + 1.0) + (a - 1.0) * cos_w0 + two_sqrt_a_alpha);
        let b1 = -2.0 * a * ((a - 1.0) + (a + 1.0) * cos_w0);
        let b2 = a * ((a + 1.0) + (a - 1.0) * cos_w0 - two_sqrt_a_alpha);
        let a0 = (a + 1.0) - (a - 1.0) * cos_w0 + two_sqrt_a_alpha;
        let a1 = 2.0 * ((a - 1.0) - (a + 1.0) * cos_w0);
        let a2 = (a + 1.0) - (a - 1.0) * cos_w0 - two_sqrt_a_alpha;

        self.coeffs = BiquadCoeffs {
            b0: b0 / a0,
            b1: b1 / a0,
            b2: b2 / a0,
            a1: a1 / a0,
            a2: a2 / a0,
        };
    }

    #[inline]
    fn process_frame(&mut self, left: f64, right: f64) -> (f64, f64) {
        let c = self.coeffs;
        let y_l = c.b0 * left + self.z1[0];
        self.z1[0] = c.b1 * left - c.a1 * y_l + self.z2[0];
        self.z2[0] = c.b2 * left - c.a2 * y_l;

        let y_r = c.b0 * right + self.z1[1];
        self.z1[1] = c.b1 * right - c.a1 * y_r + self.z2[1];
        self.z2[1] = c.b2 * right - c.a2 * y_r;
        (y_l, y_r)
    }

    /// Evaluates exact filter magnitude response in dB at frequency `freq_hz`.
    fn magnitude_db(&self, sample_rate: f64, freq_hz: f64) -> f64 {
        let w = 2.0 * PI * freq_hz / sample_rate;
        let cos_w = w.cos();
        let sin_w = w.sin();
        let cos_2w = (2.0 * w).cos();
        let sin_2w = (2.0 * w).sin();

        let c = self.coeffs;
        let num_re = c.b0 + c.b1 * cos_w + c.b2 * cos_2w;
        let num_im = -(c.b1 * sin_w + c.b2 * sin_2w);
        let den_re = 1.0 + c.a1 * cos_w + c.a2 * cos_2w;
        let den_im = -(c.a1 * sin_w + c.a2 * sin_2w);

        let mag = ((num_re * num_re + num_im * num_im) / (den_re * den_re + den_im * den_im))
            .sqrt()
            .max(1e-6);
        20.0 * mag.log10()
    }
}

pub const FFT_SIZE: usize = 2048;

pub struct DspProcessor {
    sample_rate: f64,
    enabled: bool,
    preamp_linear: f64,
    preamp_db: f64,
    stereo_width: f64,
    master_volume: f64,
    bands: Vec<StereoBiquad>,
    bass_shelf: StereoBiquad,
    treble_shelf: StereoBiquad,
    hp_low: StereoBiquad,
    hp_mid: StereoBiquad,
    hp_high: StereoBiquad,
    fft_ring: [f32; FFT_SIZE],
    fft_write_pos: usize,
    hann_window: [f32; FFT_SIZE],
}

impl DspProcessor {
    pub fn new(sample_rate: u32) -> Self {
        let mut hann_window = [0.0f32; FFT_SIZE];
        for (i, w) in hann_window.iter_mut().enumerate() {
            *w = 0.5 * (1.0 - (2.0 * std::f32::consts::PI * i as f32 / (FFT_SIZE - 1) as f32).cos());
        }
        let mut proc = Self {
            sample_rate: sample_rate.max(8000) as f64,
            enabled: true,
            preamp_linear: 1.0,
            preamp_db: 0.0,
            stereo_width: 1.0,
            master_volume: 0.9,
            bands: vec![StereoBiquad::default(); 10],
            bass_shelf: StereoBiquad::default(),
            treble_shelf: StereoBiquad::default(),
            hp_low: StereoBiquad::default(),
            hp_mid: StereoBiquad::default(),
            hp_high: StereoBiquad::default(),
            fft_ring: [0.0; FFT_SIZE],
            fft_write_pos: 0,
            hann_window,
        };
        proc.apply_state(&EqualizerState::default());
        proc
    }

    pub fn set_sample_rate(&mut self, sample_rate: u32) {
        self.sample_rate = sample_rate.max(8000) as f64;
    }

    pub fn set_master_volume(&mut self, volume: f32) {
        self.master_volume = (volume as f64).clamp(0.0, 1.0);
    }

    pub fn apply_state(&mut self, state: &EqualizerState) {
        self.enabled = state.enabled;
        let bc = BandCount::from_usize(state.band_count).unwrap_or(BandCount::Ten);
        let freqs = bc.frequencies();
        let q = match bc {
            BandCount::Ten => 1.41,
            BandCount::Fifteen => 2.1,
            BandCount::ThirtyOne => 4.3,
        };

        if self.bands.len() != freqs.len() {
            self.bands = vec![StereoBiquad::default(); freqs.len()];
        }

        self.preamp_db = state.preamp_db.clamp(-12.0, 12.0) as f64;
        self.preamp_linear = 10.0_f64.powf(self.preamp_db / 20.0);

        for (i, &freq) in freqs.iter().enumerate() {
            let gain = *state.gains.get(i).unwrap_or(&0.0) as f64;
            self.bands[i].set_peaking(self.sample_rate, freq as f64, q, gain.clamp(-12.0, 12.0));
        }

        self.bass_shelf
            .set_low_shelf(self.sample_rate, 80.0, state.bass_boost_db.clamp(0.0, 12.0) as f64);
        self.treble_shelf
            .set_high_shelf(self.sample_rate, 10000.0, state.treble_db.clamp(-6.0, 12.0) as f64);

        let (hp_l, hp_m, hp_h) = match state.headphone_profile {
            HeadphoneProfile::Flat => (0.0, 0.0, 0.0),
            HeadphoneProfile::OpenBack => (2.5, 0.8, 1.2),
            HeadphoneProfile::IemClarity => (-1.0, 2.2, 1.5),
            HeadphoneProfile::LateNight => (2.0, 1.5, -2.5),
        };
        self.hp_low.set_low_shelf(self.sample_rate, 90.0, hp_l);
        self.hp_mid.set_peaking(self.sample_rate, 2800.0, 1.1, hp_m);
        self.hp_high.set_high_shelf(self.sample_rate, 9500.0, hp_h);

        self.stereo_width = 1.0 + (state.virtualizer.min(100) as f64 / 100.0) * 0.85;
    }

    /// Processes an interleaved stereo `f32` PCM buffer in-place.
    pub fn process_interleaved_stereo(&mut self, samples: &mut [f32]) {
        for frame in samples.chunks_exact_mut(2) {
            let mut l = frame[0] as f64;
            let mut r = frame[1] as f64;

            if self.enabled {
                l *= self.preamp_linear;
                r *= self.preamp_linear;

                for band in &mut self.bands {
                    (l, r) = band.process_frame(l, r);
                }
                (l, r) = self.bass_shelf.process_frame(l, r);
                (l, r) = self.treble_shelf.process_frame(l, r);
                (l, r) = self.hp_low.process_frame(l, r);
                (l, r) = self.hp_mid.process_frame(l, r);
                (l, r) = self.hp_high.process_frame(l, r);

                // Mid/Side Stereo Virtualizer
                let mid = 0.5 * (l + r);
                let side = 0.5 * (l - r) * self.stereo_width;
                l = mid + side;
                r = mid - side;
            }

            // Soft anti-clipping peak limiter (tanh knee above 0.92)
            l = soft_limit(l) * self.master_volume;
            r = soft_limit(r) * self.master_volume;

            frame[0] = l as f32;
            frame[1] = r as f32;

            // Tap mono sum into ring buffer for live FFT visualizer
            self.fft_ring[self.fft_write_pos] = ((l + r) * 0.5) as f32;
            self.fft_write_pos = (self.fft_write_pos + 1) % FFT_SIZE;
        }
    }

    /// Computes normalized 48-bar logarithmic spectrum (`0.0..=1.0`) from the latest 2048 post-EQ samples.
    pub fn compute_spectrum_bars(&self, bar_count: usize) -> Vec<f32> {
        let mut planner = FftPlanner::<f32>::new();
        let fft = planner.plan_fft_forward(FFT_SIZE);

        let mut buffer: Vec<Complex<f32>> = (0..FFT_SIZE)
            .map(|i| {
                let idx = (self.fft_write_pos + i) % FFT_SIZE;
                Complex::new(self.fft_ring[idx] * self.hann_window[i], 0.0)
            })
            .collect();
        fft.process(&mut buffer);

        let half = FFT_SIZE / 2;
        let nyquist = (self.sample_rate / 2.0) as f32;
        let log_min = 20.0_f32.log10();
        let log_max = 20000.0_f32.log10();

        (0..bar_count)
            .map(|i| {
                let f_lo = 10.0_f32.powf(log_min + (i as f32 / bar_count as f32) * (log_max - log_min));
                let f_hi = 10.0_f32.powf(log_min + ((i + 1) as f32 / bar_count as f32) * (log_max - log_min));
                let b_lo = ((f_lo / nyquist) * half as f32).floor().max(1.0) as usize;
                let b_hi = ((f_hi / nyquist) * half as f32)
                    .ceil()
                    .clamp(b_lo as f32, (half - 1) as f32) as usize;

                let mut peak = 0.0f32;
                for bin in b_lo..=b_hi {
                    let mag = buffer[bin].norm() / (FFT_SIZE as f32 * 0.25);
                    if mag > peak {
                        peak = mag;
                    }
                }
                let db = 20.0 * peak.max(1e-5).log10();
                ((db + 88.0) / 78.0).clamp(0.0, 1.0)
            })
            .collect()
    }

    /// Computes exact analytical combined frequency response (dB) for any probe frequency array.
    pub fn compute_response_curve(&self, freqs_hz: &[f64]) -> Vec<f64> {
        if !self.enabled {
            return vec![0.0; freqs_hz.len()];
        }
        freqs_hz
            .iter()
            .map(|&f| {
                let mut total = self.preamp_db;
                for band in &self.bands {
                    total += band.magnitude_db(self.sample_rate, f);
                }
                total += self.bass_shelf.magnitude_db(self.sample_rate, f);
                total += self.treble_shelf.magnitude_db(self.sample_rate, f);
                total += self.hp_low.magnitude_db(self.sample_rate, f);
                total += self.hp_mid.magnitude_db(self.sample_rate, f);
                total += self.hp_high.magnitude_db(self.sample_rate, f);
                total.clamp(-18.0, 18.0)
            })
            .collect()
    }
}

#[inline]
fn soft_limit(x: f64) -> f64 {
    const KNEE: f64 = 0.92;
    let ax = x.abs();
    if ax <= KNEE {
        x
    } else {
        let excess = (ax - KNEE) / (1.0 - KNEE);
        x.signum() * (KNEE + (1.0 - KNEE) * excess.tanh())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verifies_31_band_peaking_boost_accuracy() {
        let mut dsp = DspProcessor::new(48_000);
        let mut state = EqualizerState::default();
        state.band_count = 31;
        state.gains = vec![0.0; 31];
        // Index 17 in 31-band ISO array is 1000 Hz
        state.gains[17] = 6.0;
        dsp.apply_state(&state);

        let curve = dsp.compute_response_curve(&[100.0, 1000.0, 10000.0]);
        assert!((curve[1] - 6.0).abs() < 0.25, "Expected ~+6 dB at 1 kHz, got {}", curve[1]);
        assert!(curve[0].abs() < 0.3, "Expected near 0 dB at 100 Hz, got {}", curve[0]);
        assert!(curve[2].abs() < 0.3, "Expected near 0 dB at 10 kHz, got {}", curve[2]);
    }
}
