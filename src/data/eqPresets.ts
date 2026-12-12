import type { BandCount, EqualizerPreset, HeadphoneProfileId } from '../types/media';

export const EQ_FREQUENCIES: Record<BandCount, number[]> = {
  10: [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000],
  15: [25, 40, 63, 100, 160, 250, 400, 630, 1000, 1600, 2500, 4000, 6300, 10000, 16000],
  31: [
    20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630,
    800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000,
    12500, 16000, 20000,
  ],
};

export function formatFrequencyLabel(hz: number): string {
  if (hz >= 1000) {
    const khz = hz / 1000;
    return Number.isInteger(khz) ? `${khz}k` : `${khz.toFixed(2).replace(/\.?0+$/, '')}k`;
  }
  return Number.isInteger(hz) ? `${hz}` : `${hz}`;
}

/**
 * Smooth log-frequency interpolation so switching between 10, 15, and 31 bands
 * preserves the acoustic curve accurately.
 */
export function resampleCurve(
  sourceGains: number[],
  fromCount: BandCount,
  toCount: BandCount
): number[] {
  if (fromCount === toCount && sourceGains.length === toCount) {
    return [...sourceGains];
  }
  const srcFreqs = EQ_FREQUENCIES[fromCount];
  const dstFreqs = EQ_FREQUENCIES[toCount];
  const safeSrc = srcFreqs.map((_, i) => sourceGains[i] ?? 0);

  return dstFreqs.map((targetHz) => {
    const logT = Math.log10(targetHz);
    if (targetHz <= srcFreqs[0]) return Number(safeSrc[0].toFixed(1));
    if (targetHz >= srcFreqs[srcFreqs.length - 1]) {
      return Number(safeSrc[safeSrc.length - 1].toFixed(1));
    }
    for (let i = 0; i < srcFreqs.length - 1; i++) {
      const f0 = srcFreqs[i];
      const f1 = srcFreqs[i + 1];
      if (targetHz >= f0 && targetHz <= f1) {
        const t = (logT - Math.log10(f0)) / (Math.log10(f1) - Math.log10(f0));
        const val = safeSrc[i] + (safeSrc[i + 1] - safeSrc[i]) * t;
        return Number(Math.max(-12, Math.min(12, val)).toFixed(1));
      }
    }
    return 0;
  });
}

// Exactly 10 built-in presets defined on 10-band ISO anchors (and cleanly resampled to 15/31 bands)
const BUILTIN_10_BAND_CURVES: Array<{
  id: string;
  name: string;
  gains10: number[];
  preampDb: number;
  bassBoostDb: number;
  trebleDb: number;
  virtualizer: number;
}> = [
  {
    id: 'builtin-normal',
    name: 'Normal',
    gains10: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    preampDb: 0,
    bassBoostDb: 0,
    trebleDb: 0,
    virtualizer: 0,
  },
  {
    id: 'builtin-bass-boost',
    name: 'Bass Boost',
    gains10: [7.5, 6.5, 4.5, 2.0, 0, -0.5, 0, 0.5, 1.0, 1.0],
    preampDb: -1.5,
    bassBoostDb: 4.0,
    trebleDb: 0,
    virtualizer: 15,
  },
  {
    id: 'builtin-pop',
    name: 'Pop',
    gains10: [-1.0, 1.5, 3.5, 4.0, 2.5, 0, -1.0, 1.5, 3.0, 2.5],
    preampDb: -0.5,
    bassBoostDb: 1.5,
    trebleDb: 1.5,
    virtualizer: 20,
  },
  {
    id: 'builtin-rock',
    name: 'Rock',
    gains10: [4.5, 3.5, 2.0, -1.0, -2.0, -0.5, 2.5, 4.0, 5.0, 4.0],
    preampDb: -1.0,
    bassBoostDb: 2.0,
    trebleDb: 2.0,
    virtualizer: 25,
  },
  {
    id: 'builtin-classical',
    name: 'Classical',
    gains10: [3.5, 2.5, 1.5, 1.0, -0.5, -0.5, 0.5, 2.0, 3.5, 4.5],
    preampDb: -0.5,
    bassBoostDb: 0.5,
    trebleDb: 1.5,
    virtualizer: 30,
  },
  {
    id: 'builtin-jazz',
    name: 'Jazz',
    gains10: [3.0, 2.0, 1.0, 2.5, -1.5, -1.5, 0.5, 2.0, 3.5, 4.0],
    preampDb: -0.5,
    bassBoostDb: 1.0,
    trebleDb: 1.0,
    virtualizer: 25,
  },
  {
    id: 'builtin-dance',
    name: 'Dance',
    gains10: [6.0, 5.0, 3.0, 0.5, 1.0, 2.5, 3.5, 4.0, 3.0, 1.5],
    preampDb: -1.5,
    bassBoostDb: 3.5,
    trebleDb: 2.0,
    virtualizer: 35,
  },
  {
    id: 'builtin-vocal',
    name: 'Vocal',
    gains10: [-2.5, -1.5, -0.5, 1.5, 4.0, 5.0, 4.5, 2.5, 0.5, -1.0],
    preampDb: -0.5,
    bassBoostDb: 0,
    trebleDb: 1.0,
    virtualizer: 10,
  },
  {
    id: 'builtin-hip-hop',
    name: 'Hip-Hop',
    gains10: [6.5, 5.5, 3.0, 1.5, -1.0, -0.5, 1.5, 2.5, 3.5, 2.0],
    preampDb: -1.5,
    bassBoostDb: 4.5,
    trebleDb: 1.0,
    virtualizer: 20,
  },
  {
    id: 'builtin-treble-boost',
    name: 'Treble Boost',
    gains10: [-1.0, -0.5, 0, 0, 0.5, 2.0, 4.0, 6.0, 7.5, 8.0],
    preampDb: -1.5,
    bassBoostDb: 0,
    trebleDb: 4.5,
    virtualizer: 15,
  },
];

export const BUILTIN_EQ_PRESETS: EqualizerPreset[] = BUILTIN_10_BAND_CURVES.map((item) => ({
  id: item.id,
  name: item.name,
  isBuiltIn: true,
  bandCount: 10,
  gains: item.gains10,
  preampDb: item.preampDb,
  bassBoostDb: item.bassBoostDb,
  trebleDb: item.trebleDb,
  virtualizer: item.virtualizer,
  headphoneProfile: 'flat',
  updatedAt: 0,
}));

export const HEADPHONE_PROFILES: Array<{
  id: HeadphoneProfileId;
  name: string;
  description: string;
  lowShelfDb: number;
  midPresenceDb: number;
  highShelfDb: number;
}> = [
  {
    id: 'flat',
    name: 'Studio Reference',
    description: 'Neutral flat acoustic response for calibrated monitors and headphones',
    lowShelfDb: 0,
    midPresenceDb: 0,
    highShelfDb: 0,
  },
  {
    id: 'open-back',
    name: 'Open-Back Warmth',
    description: 'Gentle +2.5 dB sub-bass floor lift for open-back audiophile cans',
    lowShelfDb: 2.5,
    midPresenceDb: 0.5,
    highShelfDb: -0.5,
  },
  {
    id: 'iem-clarity',
    name: 'IEM Air & Clarity',
    description: 'Refined upper-mid presence and smooth treble extension for in-ear monitors',
    lowShelfDb: 0.5,
    midPresenceDb: 1.8,
    highShelfDb: 2.0,
  },
  {
    id: 'late-night',
    name: 'Late-Night Loudness',
    description: 'Fletcher-Munson contour maintaining fullness at quiet listening volumes',
    lowShelfDb: 3.5,
    midPresenceDb: -1.0,
    highShelfDb: 2.5,
  },
];
