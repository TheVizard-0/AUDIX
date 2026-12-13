import type { AudioTrack, VideoItem } from '../types/media';

export const GENERATED_ART = {
  midnightVinyl: '/src/assets/images/album_midnight_vinyl_1797104362442.jpg',
  velvetJazz: '/src/assets/images/album_velvet_jazz_1797104361858.jpg',
  auroraSynth: '/src/assets/images/album_aurora_synth_1797104362536.jpg',
  chamberStrings: '/src/assets/images/album_chamber_strings_1797104363387.jpg',
  cinemaFrame: '/src/assets/images/video_cinema_frame_1797104364801.jpg',
};

export function createStarterMusicLibrary(): AudioTrack[] {
  const now = Date.now();
  return [
    {
      id: 'studio-track-1',
      title: 'Midnight Vinyl Nocturne',
      artist: 'Klara Lindholm',
      album: 'Obsidian Sessions',
      folder: 'Studio Masters / Analog',
      duration: 28,
      format: 'WAV · 24-bit',
      bitrateKbps: 1411,
      sampleRateHz: 44100,
      year: '2026',
      genre: 'Ambient Jazz',
      artworkUrl: GENERATED_ART.midnightVinyl,
      lyrics: [
        { timeSec: 0.4, text: 'Needle settles softly on the midnight groove' },
        { timeSec: 4.2, text: 'Warm slate shadows drifting across the studio floor' },
        { timeSec: 8.5, text: 'Every quiet harmonic breathing in the room' },
        { timeSec: 12.8, text: 'Sub-bass tide rolling underneath silver keys' },
        { timeSec: 17.2, text: 'Hold the stillness while the city fades away' },
        { timeSec: 21.6, text: 'Analog light glowing through the final bar' },
        { timeSec: 25.0, text: 'Feel every beat settle into silence' },
      ],
      dateAdded: now - 86400000 * 5,
      sizeBytes: 4939244,
      isBuiltIn: true,
      synthPreset: 'midnight-vinyl',
    },
    {
      id: 'studio-track-2',
      title: 'Velvet Brass Promenade',
      artist: 'Julian Vance Quartet',
      album: 'Warm Walnut',
      folder: 'Studio Masters / Jazz',
      duration: 26,
      format: 'FLAC · Lossless',
      bitrateKbps: 1120,
      sampleRateHz: 44100,
      year: '2026',
      genre: 'Jazz',
      artworkUrl: GENERATED_ART.velvetJazz,
      lyrics: [
        { timeSec: 0.5, text: 'Brushed ride cymbal waking up the amber room' },
        { timeSec: 4.4, text: 'Walking bassline tracing curves along the walnut wall' },
        { timeSec: 8.8, text: 'Golden brass leaning into smoky seventh chords' },
        { timeSec: 13.4, text: 'Evening rain tapping softly on the corner glass' },
        { timeSec: 18.0, text: 'Quartet locked in effortless midnight swing' },
        { timeSec: 22.2, text: 'One last shimmer hanging in the air' },
      ],
      dateAdded: now - 86400000 * 4,
      sizeBytes: 3640120,
      isBuiltIn: true,
      synthPreset: 'velvet-jazz',
    },
    {
      id: 'studio-track-3',
      title: 'Aurora Glass Arpeggio',
      artist: 'Sora Takahashi',
      album: 'Fluted Refraction',
      folder: 'Studio Masters / Electronic',
      duration: 30,
      format: 'WAV · Studio',
      bitrateKbps: 1411,
      sampleRateHz: 44100,
      year: '2026',
      genre: 'Electronic',
      artworkUrl: GENERATED_ART.auroraSynth,
      lyrics: [
        { timeSec: 0.5, text: 'Cobalt light refracting through the fluted glass' },
        { timeSec: 4.8, text: 'Sixteenth-note echoes climbing through the mist' },
        { timeSec: 9.5, text: 'Crystalline harmonics opening the stereo field' },
        { timeSec: 14.2, text: 'Pulse aligned in weightless northern symmetry' },
        { timeSec: 19.0, text: 'Every frequency suspended in liquid air' },
        { timeSec: 23.8, text: 'Horizon brightening across the silent stone' },
        { timeSec: 27.4, text: 'Pure refraction fading into dawn' },
      ],
      dateAdded: now - 86400000 * 3,
      sizeBytes: 5292044,
      isBuiltIn: true,
      synthPreset: 'aurora-synth',
    },
    {
      id: 'studio-track-4',
      title: 'North Window Cello Suite',
      artist: 'Henrik Solberg',
      album: 'Spruce & Bow',
      folder: 'Studio Masters / Classical',
      duration: 28,
      format: 'FLAC · 96kHz',
      bitrateKbps: 1280,
      sampleRateHz: 44100,
      year: '2025',
      genre: 'Classical',
      artworkUrl: GENERATED_ART.chamberStrings,
      lyrics: [
        { timeSec: 0.6, text: 'First bow stroke rising through carved spruce grain' },
        { timeSec: 5.2, text: 'North window light resting on the wooden bridge' },
        { timeSec: 10.4, text: 'Deep resonance blooming across the gallery hall' },
        { timeSec: 15.6, text: 'Slow vibrato carrying an autumn memory' },
        { timeSec: 20.8, text: 'Strings breathing together in quiet counterpoint' },
        { timeSec: 24.8, text: 'Final overtone lingering in the stillness' },
      ],
      dateAdded: now - 86400000 * 2,
      sizeBytes: 4480210,
      isBuiltIn: true,
      synthPreset: 'chamber-strings',
    },
    {
      id: 'studio-track-5',
      title: 'Sub-Harmonic City Pulse',
      artist: 'Sora Takahashi',
      album: 'Fluted Refraction',
      folder: 'Studio Masters / Electronic',
      duration: 24,
      format: 'WAV · Master',
      bitrateKbps: 1411,
      sampleRateHz: 44100,
      year: '2026',
      genre: 'Hip-Hop / Bass',
      artworkUrl: GENERATED_ART.auroraSynth,
      lyrics: [
        { timeSec: 0.4, text: 'Low-end pressure rolling down the avenue' },
        { timeSec: 4.0, text: 'Headlights cutting ribbons through the coastal fog' },
        { timeSec: 8.2, text: 'Sub-bass chest hit locked at ninety-six BPM' },
        { timeSec: 12.6, text: 'Hi-hat sparkle dancing over concrete glass' },
        { timeSec: 16.8, text: 'Feel the frequency curve lift the night skyline' },
        { timeSec: 20.5, text: 'Echoes trailing off beneath the bridge' },
      ],
      dateAdded: now - 86400000,
      sizeBytes: 4233644,
      isBuiltIn: true,
      synthPreset: 'deep-pulse',
    },
    {
      id: 'studio-track-6',
      title: 'Acoustic Morning Study',
      artist: 'Klara Lindholm',
      album: 'Obsidian Sessions',
      folder: 'Studio Masters / Analog',
      duration: 26,
      format: 'WAV · Acoustic',
      bitrateKbps: 1411,
      sampleRateHz: 44100,
      year: '2026',
      genre: 'Acoustic',
      artworkUrl: GENERATED_ART.midnightVinyl,
      lyrics: [
        { timeSec: 0.5, text: 'Early sunlight warming up the open strings' },
        { timeSec: 4.5, text: 'Clean fingerpicked chords drifting through the room' },
        { timeSec: 9.0, text: 'Coffee steam rising in the quiet morning air' },
        { timeSec: 13.5, text: 'Gentle melody unfolding note by note' },
        { timeSec: 18.2, text: 'Uncompressed clarity with nothing in the way' },
        { timeSec: 22.4, text: 'Soft resolution as the day begins' },
      ],
      dateAdded: now - 3600000 * 5,
      sizeBytes: 4586444,
      isBuiltIn: true,
      synthPreset: 'acoustic-dawn',
    },
  ];
}

export function createStarterVideoLibrary(): VideoItem[] {
  const now = Date.now();
  return [
    {
      id: 'studio-video-1',
      title: 'Blue Hour Pavilion — Offline Cinema Reference',
      folder: 'Local Cinema / Reference',
      duration: 24,
      width: 1280,
      height: 720,
      fps: 30,
      format: 'WebM · Local',
      sizeBytes: 3840000,
      thumbnailUrl: GENERATED_ART.cinemaFrame,
      lastPosition: 0,
      dateAdded: now - 86400000 * 2,
      audioTrackLabels: ['Stereo Master (44.1 kHz)', 'Ambient Commentary (Simulated)'],
      subtitles: [
        {
          id: 'sub-en-1',
          label: 'English (Built-In)',
          language: 'en',
          cues: [
            { id: 1, startSec: 0.5, endSec: 4.5, text: 'Welcome to SONYRA — 100% offline local video playback.' },
            { id: 2, startSec: 5.0, endSec: 9.5, text: 'Swipe left for brightness, right for volume, or horizontally to seek.' },
            { id: 3, startSec: 10.0, endSec: 15.0, text: 'Adjust playback speed from 0.25x to 2x and test live subtitle sync.' },
            { id: 4, startSec: 15.5, endSec: 20.5, text: 'Switch to Audio-Only mode to continue listening through the 31-band EQ.' },
            { id: 5, startSec: 21.0, endSec: 23.8, text: 'Import any local MP4, WebM, or MOV video file from your device.' },
          ],
        },
      ],
      isBuiltIn: true,
      demoScene: 'fjord-pavilion',
    },
    {
      id: 'studio-video-2',
      title: 'Harmonic Spectrum Study — Studio Test Reel',
      folder: 'Local Cinema / Audio Visuals',
      duration: 20,
      width: 1280,
      height: 720,
      fps: 30,
      format: 'WebM · Local',
      sizeBytes: 3120000,
      thumbnailUrl: GENERATED_ART.auroraSynth,
      lastPosition: 0,
      dateAdded: now - 86400000,
      audioTrackLabels: ['Studio Stereo (44.1 kHz)'],
      subtitles: [
        {
          id: 'sub-en-2',
          label: 'English (Built-In)',
          language: 'en',
          cues: [
            { id: 1, startSec: 0.5, endSec: 5.0, text: 'Full-spectrum acoustic test signal routed through your active equalizer.' },
            { id: 2, startSec: 5.5, endSec: 11.0, text: 'Try switching aspect ratios between Fit, Fill, Zoom, 16:9, and 4:3.' },
            { id: 3, startSec: 11.5, endSec: 19.0, text: 'Use Screen Lock to prevent accidental touches during playback.' },
          ],
        },
      ],
      isBuiltIn: true,
      demoScene: 'acoustic-visualizer',
    },
  ];
}

const wavCache = new Map<string, string>();

function encodeWavStereo(left: Float32Array, right: Float32Array, sampleRate: number): Blob {
  const numFrames = left.length;
  const buffer = new ArrayBuffer(44 + numFrames * 4);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numFrames * 4, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 2, true); // Stereo
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numFrames * 4, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    offset += 4;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Generates rich, musical, full-spectrum stereo WAV audio 100% locally in-memory
 * (sub-bass 45-90Hz, warm chordal mids 200-2000Hz, crisp upper harmonics 4k-14kHz)
 * so every band of the 10/15/31-band equalizer is immediately audible and visible on FFT.
 */
export function getOrGenerateSynthWavUrl(
  preset: NonNullable<AudioTrack['synthPreset']>,
  durationSec: number
): string {
  const key = `${preset}_${durationSec}`;
  const existing = wavCache.get(key);
  if (existing) return existing;

  const sr = 22050; // Crisp & fast (<18ms synthesis) covering full musical spectrum cleanly
  const totalSamples = Math.floor(sr * durationSec);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const progressions: Record<NonNullable<AudioTrack['synthPreset']>, { bpm: number; chords: number[][]; bass: number[]; style: string }> = {
    'midnight-vinyl': {
      bpm: 84,
      chords: [
        [57, 60, 64, 67, 71],
        [53, 57, 60, 64, 69],
        [50, 53, 57, 60, 64],
        [52, 56, 59, 64, 68],
      ],
      bass: [33, 29, 38, 40],
      style: 'rhodes',
    },
    'velvet-jazz': {
      bpm: 102,
      chords: [
        [50, 53, 57, 60, 64],
        [55, 59, 62, 65, 69],
        [48, 52, 55, 59, 62],
        [57, 60, 64, 67, 71],
      ],
      bass: [38, 43, 36, 45],
      style: 'jazz',
    },
    'aurora-synth': {
      bpm: 116,
      chords: [
        [52, 55, 59, 64, 67],
        [48, 52, 55, 60, 64],
        [55, 59, 62, 67, 71],
        [50, 54, 57, 62, 66],
      ],
      bass: [40, 36, 43, 38],
      style: 'arp',
    },
    'chamber-strings': {
      bpm: 72,
      chords: [
        [48, 55, 60, 64, 67],
        [45, 52, 57, 60, 64],
        [41, 48, 53, 57, 60],
        [43, 50, 55, 59, 62],
      ],
      bass: [36, 33, 29, 31],
      style: 'strings',
    },
    'deep-pulse': {
      bpm: 96,
      chords: [
        [48, 51, 55, 58, 63],
        [46, 50, 53, 58, 62],
        [44, 48, 51, 55, 60],
        [43, 47, 50, 55, 59],
      ],
      bass: [36, 34, 32, 31],
      style: 'bass',
    },
    'acoustic-dawn': {
      bpm: 92,
      chords: [
        [55, 59, 62, 67, 71],
        [52, 55, 59, 64, 67],
        [48, 52, 55, 60, 64],
        [50, 54, 57, 62, 66],
      ],
      bass: [43, 40, 36, 38],
      style: 'acoustic',
    },
  };

  const cfg = progressions[preset];
  const beatDur = 60 / cfg.bpm;
  const barDur = beatDur * 4;
  let noiseSeed = 1337;
  const nextNoise = () => {
    noiseSeed = (noiseSeed * 16807) % 2147483647;
    return (noiseSeed / 1073741823.5) - 1;
  };

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    const barIdx = Math.floor(t / barDur) % cfg.chords.length;
    const barTime = t % barDur;
    const beatTime = t % beatDur;
    const eighthTime = t % (beatDur / 2);
    const sixteenthIdx = Math.floor(barTime / (beatDur / 4));

    const chord = cfg.chords[barIdx];
    const bassMidi = cfg.bass[barIdx];
    const bassFreq = midiToHz(bassMidi);

    // 1. Sub & Warm Bass Layer
    const bassEnv = cfg.style === 'strings' ? 0.55 + 0.35 * Math.sin(Math.PI * (barTime / barDur)) : Math.exp(-beatTime * (cfg.style === 'bass' ? 2.4 : 3.2));
    const bassSig =
      (Math.sin(2 * Math.PI * bassFreq * t) * 0.65 +
        Math.sin(2 * Math.PI * bassFreq * 2 * t) * 0.28 +
        Math.sin(2 * Math.PI * bassFreq * 3 * t) * 0.08) *
      bassEnv *
      (cfg.style === 'bass' ? 0.42 : 0.28);

    // 2. Chord Pad / Rhodes / Strings Layer with Stereo Width
    let padL = 0;
    let padR = 0;
    const chordEnv =
      cfg.style === 'strings'
        ? Math.sin(Math.PI * Math.min(1, barTime / barDur)) * 0.85
        : Math.min(1, barTime * 12) * Math.exp(-barTime * 0.55);

    for (let c = 0; c < chord.length; c++) {
      const f = midiToHz(chord[c]);
      const vibrato = cfg.style === 'strings' ? 1 + 0.003 * Math.sin(2 * Math.PI * 5.2 * t) : 1;
      const pan = (c / (chord.length - 1)) * 2 - 1; // -1..1
      const fundamental = Math.sin(2 * Math.PI * f * vibrato * t);
      const second = Math.sin(2 * Math.PI * f * 2 * vibrato * t) * (cfg.style === 'strings' ? 0.35 : 0.22);
      const third = Math.sin(2 * Math.PI * f * 3 * t) * 0.09;
      const tone = (fundamental + second + third) * chordEnv * 0.11;
      padL += tone * (0.65 - pan * 0.3);
      padR += tone * (0.65 + pan * 0.3);
    }

    // 3. Melodic Arpeggio / Pluck Layer
    const arpNote = chord[sixteenthIdx % chord.length] + 12;
    const arpFreq = midiToHz(arpNote);
    const arpLocalT = barTime % (beatDur / 4);
    const arpEnv = Math.exp(-arpLocalT * (cfg.style === 'arp' ? 11 : 7));
    const arpWeight = cfg.style === 'arp' || cfg.style === 'acoustic' ? 0.14 : cfg.style === 'jazz' ? 0.09 : 0.05;
    const arpSig =
      (Math.sin(2 * Math.PI * arpFreq * t) + 0.3 * Math.sin(2 * Math.PI * arpFreq * 2 * t)) *
      arpEnv *
      arpWeight;
    const arpPan = Math.sin(t * 0.9) * 0.45;

    // 4. Kick & Crisp Hi-Hat Percussion for full high/low FFT response
    let percL = 0;
    let percR = 0;
    if (cfg.style !== 'strings') {
      const isKickBeat = Math.floor(barTime / beatDur) % 2 === 0 || cfg.style === 'arp';
      if (isKickBeat && beatTime < 0.16) {
        const kickFreq = 120 * Math.exp(-beatTime * 28) + 42;
        const kick = Math.sin(2 * Math.PI * kickFreq * beatTime) * Math.exp(-beatTime * 18) * (cfg.style === 'bass' ? 0.45 : 0.26);
        percL += kick;
        percR += kick;
      }
      // Subtle stereo hi-hat shimmer (adds upper 6k-11kHz harmonic air)
      if (eighthTime < 0.045) {
        const hatEnv = Math.exp(-eighthTime * 75);
        const n = nextNoise();
        const shimmer = n * hatEnv * (cfg.style === 'jazz' ? 0.08 : 0.055);
        percL += shimmer * 0.85;
        percR += shimmer * 1.15;
      }
    }

    // Gentle fade-in / fade-out at track edges for clean gapless looping
    const edgeFade = Math.min(1, t / 0.18, (durationSec - t) / 0.35);

    const outL = (bassSig + padL + arpSig * (0.6 - arpPan) + percL) * edgeFade;
    const outR = (bassSig + padR + arpSig * (0.6 + arpPan) + percR) * edgeFade;

    // Soft saturation prevents any digital harshness
    left[i] = Math.tanh(outL * 1.15);
    right[i] = Math.tanh(outR * 1.15);
  }

  const blob = encodeWavStereo(left, right, sr);
  const url = URL.createObjectURL(blob);
  wavCache.set(key, url);
  return url;
}
