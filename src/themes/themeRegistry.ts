import type { AppearanceMode, ThemeId } from '../types/media';
import { syncAndroidSystemBars } from '../platform/androidBridge';

export interface ThemeVariantTokens {
  bgCanvas: string;
  bgSurface: string;
  bgElevated: string;
  bgInset: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentContrast: string;
  accentSoft: string;
  accentSecondary: string;
  shadowLight: string;
  shadowDark: string;
  borderSubtle: string;
  sliderTrack: string;
  overlayScrim: string;
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  tagline: string;
  light: ThemeVariantTokens;
  dark: ThemeVariantTokens;
}

export const THEME_REGISTRY: ThemeDefinition[] = [
  {
    id: 'soft-neumorphism',
    name: 'Soft Neumorphism',
    tagline: 'Sculpted tactile clay surfaces with calm cobalt accents',
    light: {
      bgCanvas: '#E8ECF2',
      bgSurface: '#EEF2F7',
      bgElevated: '#F4F7FB',
      bgInset: '#DDE3EC',
      textPrimary: '#1A202C',
      textSecondary: '#475569',
      textMuted: '#64748B',
      accent: '#4F6DF5',
      accentContrast: '#FFFFFF',
      accentSoft: 'rgba(79, 109, 245, 0.14)',
      accentSecondary: '#3B5BDB',
      shadowLight: 'rgba(255, 255, 255, 0.9)',
      shadowDark: 'rgba(163, 177, 198, 0.58)',
      borderSubtle: 'rgba(148, 163, 184, 0.22)',
      sliderTrack: '#D3DBE6',
      overlayScrim: 'rgba(26, 32, 44, 0.42)',
    },
    dark: {
      bgCanvas: '#1C1F26',
      bgSurface: '#232730',
      bgElevated: '#2A2F3A',
      bgInset: '#171A20',
      textPrimary: '#F1F5F9',
      textSecondary: '#B8C4D4',
      textMuted: '#8B98AB',
      accent: '#7B93FF',
      accentContrast: '#0F172A',
      accentSoft: 'rgba(123, 147, 255, 0.18)',
      accentSecondary: '#5C7CFA',
      shadowLight: 'rgba(255, 255, 255, 0.055)',
      shadowDark: 'rgba(7, 9, 13, 0.72)',
      borderSubtle: 'rgba(255, 255, 255, 0.06)',
      sliderTrack: '#15181E',
      overlayScrim: 'rgba(5, 7, 11, 0.68)',
    },
  },
  {
    id: 'royal-purple',
    name: 'Royal Purple',
    tagline: 'Velvet violet depth with luminous amethyst instrumentation',
    light: {
      bgCanvas: '#F1EEF9',
      bgSurface: '#F7F5FC',
      bgElevated: '#FCFBFD',
      bgInset: '#E4DEF3',
      textPrimary: '#1E1535',
      textSecondary: '#4F4270',
      textMuted: '#6F6291',
      accent: '#6D3DF2',
      accentContrast: '#FFFFFF',
      accentSoft: 'rgba(109, 61, 242, 0.14)',
      accentSecondary: '#8B5CF6',
      shadowLight: 'rgba(255, 255, 255, 0.92)',
      shadowDark: 'rgba(142, 125, 186, 0.36)',
      borderSubtle: 'rgba(109, 61, 242, 0.14)',
      sliderTrack: '#DDD6F1',
      overlayScrim: 'rgba(24, 15, 48, 0.48)',
    },
    dark: {
      bgCanvas: '#130F1F',
      bgSurface: '#1B152C',
      bgElevated: '#231C38',
      bgInset: '#0E0B18',
      textPrimary: '#F5F3FF',
      textSecondary: '#C8BFE6',
      textMuted: '#988DBB',
      accent: '#A78BFA',
      accentContrast: '#130F1F',
      accentSoft: 'rgba(167, 139, 250, 0.2)',
      accentSecondary: '#C084FC',
      shadowLight: 'rgba(216, 198, 255, 0.06)',
      shadowDark: 'rgba(5, 3, 12, 0.82)',
      borderSubtle: 'rgba(167, 139, 250, 0.12)',
      sliderTrack: '#0C0915',
      overlayScrim: 'rgba(6, 4, 14, 0.72)',
    },
  },
  {
    id: 'amoled-black',
    name: 'AMOLED Black',
    tagline: 'True pixel-off obsidian in Dark Mode, razor-crisp ink in Light Mode',
    light: {
      bgCanvas: '#F4F5F7',
      bgSurface: '#FFFFFF',
      bgElevated: '#FFFFFF',
      bgInset: '#E6E8ED',
      textPrimary: '#0B0E14',
      textSecondary: '#3F4756',
      textMuted: '#656F82',
      accent: '#0F172A',
      accentContrast: '#FFFFFF',
      accentSoft: 'rgba(15, 23, 42, 0.10)',
      accentSecondary: '#0284C7',
      shadowLight: 'rgba(255, 255, 255, 0.96)',
      shadowDark: 'rgba(15, 23, 42, 0.13)',
      borderSubtle: 'rgba(15, 23, 42, 0.10)',
      sliderTrack: '#DCE0E8',
      overlayScrim: 'rgba(11, 14, 20, 0.50)',
    },
    dark: {
      bgCanvas: '#000000',
      bgSurface: '#0B0C0F',
      bgElevated: '#13151A',
      bgInset: '#050608',
      textPrimary: '#F8FAFC',
      textSecondary: '#B4BECA',
      textMuted: '#7E8A9B',
      accent: '#38BDF8',
      accentContrast: '#020617',
      accentSoft: 'rgba(56, 189, 248, 0.16)',
      accentSecondary: '#7DD3FC',
      shadowLight: 'rgba(255, 255, 255, 0.045)',
      shadowDark: 'rgba(0, 0, 0, 0.95)',
      borderSubtle: 'rgba(255, 255, 255, 0.09)',
      sliderTrack: '#161920',
      overlayScrim: 'rgba(0, 0, 0, 0.80)',
    },
  },
  {
    id: 'rose-gold',
    name: 'Rose Gold',
    tagline: 'Brushed warm blush alloy with champagne specular relief',
    light: {
      bgCanvas: '#F6EFEC',
      bgSurface: '#FBF7F5',
      bgElevated: '#FFFDFC',
      bgInset: '#EADED9',
      textPrimary: '#281C1B',
      textSecondary: '#5F4946',
      textMuted: '#826A66',
      accent: '#B85D56',
      accentContrast: '#FFFFFF',
      accentSoft: 'rgba(184, 93, 86, 0.14)',
      accentSecondary: '#D48A7E',
      shadowLight: 'rgba(255, 255, 255, 0.92)',
      shadowDark: 'rgba(176, 145, 138, 0.38)',
      borderSubtle: 'rgba(184, 93, 86, 0.15)',
      sliderTrack: '#E3D3CD',
      overlayScrim: 'rgba(40, 28, 27, 0.45)',
    },
    dark: {
      bgCanvas: '#1B1415',
      bgSurface: '#241B1D',
      bgElevated: '#2E2325',
      bgInset: '#140F10',
      textPrimary: '#FBF4F3',
      textSecondary: '#D6BEBB',
      textMuted: '#A88E8A',
      accent: '#E59A92',
      accentContrast: '#1B1415',
      accentSoft: 'rgba(229, 154, 146, 0.18)',
      accentSecondary: '#F0B6A8',
      shadowLight: 'rgba(255, 224, 218, 0.055)',
      shadowDark: 'rgba(8, 4, 5, 0.78)',
      borderSubtle: 'rgba(229, 154, 146, 0.13)',
      sliderTrack: '#120C0D',
      overlayScrim: 'rgba(10, 6, 7, 0.74)',
    },
  },
  {
    id: 'sky-blue',
    name: 'Sky Blue',
    tagline: 'Crisp coastal mist surfaces with atmospheric azure controls',
    light: {
      bgCanvas: '#E9F2F9',
      bgSurface: '#F1F7FC',
      bgElevated: '#F9FCFF',
      bgInset: '#D9E7F2',
      textPrimary: '#0F2233',
      textSecondary: '#3E5970',
      textMuted: '#5D7A94',
      accent: '#0284C7',
      accentContrast: '#FFFFFF',
      accentSoft: 'rgba(2, 132, 199, 0.14)',
      accentSecondary: '#0EA5E9',
      shadowLight: 'rgba(255, 255, 255, 0.92)',
      shadowDark: 'rgba(130, 166, 196, 0.40)',
      borderSubtle: 'rgba(2, 132, 199, 0.15)',
      sliderTrack: '#CEE0EE',
      overlayScrim: 'rgba(15, 34, 51, 0.45)',
    },
    dark: {
      bgCanvas: '#0E1721',
      bgSurface: '#14212F',
      bgElevated: '#1C2C3D',
      bgInset: '#0A1119',
      textPrimary: '#F0F7FF',
      textSecondary: '#B6CCE0',
      textMuted: '#83A0BA',
      accent: '#38BDF8',
      accentContrast: '#07131E',
      accentSoft: 'rgba(56, 189, 248, 0.18)',
      accentSecondary: '#60A5FA',
      shadowLight: 'rgba(186, 230, 253, 0.055)',
      shadowDark: 'rgba(4, 9, 15, 0.80)',
      borderSubtle: 'rgba(56, 189, 248, 0.12)',
      sliderTrack: '#090F16',
      overlayScrim: 'rgba(4, 10, 16, 0.74)',
    },
  },
  {
    id: 'dual-neumorphism',
    name: 'Dual Neumorphism',
    tagline: 'Precision architectural bevels with high-contrast cobalt and teal cues',
    light: {
      bgCanvas: '#E6E9EE',
      bgSurface: '#F3F5F8',
      bgElevated: '#FFFFFF',
      bgInset: '#D6DBE3',
      textPrimary: '#111827',
      textSecondary: '#414C5E',
      textMuted: '#647084',
      accent: '#2563EB',
      accentContrast: '#FFFFFF',
      accentSoft: 'rgba(37, 99, 235, 0.13)',
      accentSecondary: '#0D9488',
      shadowLight: 'rgba(255, 255, 255, 0.96)',
      shadowDark: 'rgba(135, 148, 170, 0.55)',
      borderSubtle: 'rgba(17, 24, 39, 0.09)',
      sliderTrack: '#CCD3DE',
      overlayScrim: 'rgba(17, 24, 39, 0.48)',
    },
    dark: {
      bgCanvas: '#14171D',
      bgSurface: '#1D212A',
      bgElevated: '#262B37',
      bgInset: '#0E1015',
      textPrimary: '#F8FAFC',
      textSecondary: '#BAC4D4',
      textMuted: '#8894A8',
      accent: '#60A5FA',
      accentContrast: '#0F172A',
      accentSoft: 'rgba(96, 165, 250, 0.18)',
      accentSecondary: '#2DD4BF',
      shadowLight: 'rgba(255, 255, 255, 0.075)',
      shadowDark: 'rgba(4, 6, 10, 0.86)',
      borderSubtle: 'rgba(255, 255, 255, 0.09)',
      sliderTrack: '#0C0E13',
      overlayScrim: 'rgba(5, 7, 11, 0.76)',
    },
  },
  {
    id: 'ivory-cream',
    name: 'Ivory Cream',
    tagline: 'Warm archival hi-fi lacquer with burnished espresso walnut tones',
    light: {
      bgCanvas: '#F3EEE4',
      bgSurface: '#FAF6EE',
      bgElevated: '#FFFDF9',
      bgInset: '#E6DEC9',
      textPrimary: '#241E17',
      textSecondary: '#594E40',
      textMuted: '#7C6F5F',
      accent: '#9A5B2F',
      accentContrast: '#FFFFFF',
      accentSoft: 'rgba(154, 91, 47, 0.14)',
      accentSecondary: '#B87643',
      shadowLight: 'rgba(255, 253, 248, 0.94)',
      shadowDark: 'rgba(173, 157, 130, 0.42)',
      borderSubtle: 'rgba(154, 91, 47, 0.16)',
      sliderTrack: '#DFD6C3',
      overlayScrim: 'rgba(36, 30, 23, 0.48)',
    },
    dark: {
      bgCanvas: '#1A1713',
      bgSurface: '#24201A',
      bgElevated: '#2E2921',
      bgInset: '#13110E',
      textPrimary: '#FAF5EC',
      textSecondary: '#D4C9B8',
      textMuted: '#A19583',
      accent: '#DDA16A',
      accentContrast: '#1A1713',
      accentSoft: 'rgba(221, 161, 106, 0.18)',
      accentSecondary: '#E7B98A',
      shadowLight: 'rgba(255, 240, 215, 0.055)',
      shadowDark: 'rgba(6, 5, 3, 0.80)',
      borderSubtle: 'rgba(221, 161, 106, 0.13)',
      sliderTrack: '#110F0C',
      overlayScrim: 'rgba(8, 6, 4, 0.76)',
    },
  },
];

export function getThemeDefinition(id: ThemeId): ThemeDefinition {
  return THEME_REGISTRY.find((t) => t.id === id) ?? THEME_REGISTRY[0];
}

export function resolveEffectiveDark(mode: AppearanceMode): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

export function applyThemeToDocument(themeId: ThemeId, mode: AppearanceMode): boolean {
  const isDark = resolveEffectiveDark(mode);
  const def = getThemeDefinition(themeId);
  const tokens = isDark ? def.dark : def.light;
  const root = document.documentElement;

  root.classList.toggle('dark', isDark);
  root.setAttribute('data-theme', themeId);

  root.style.setProperty('--bg-canvas', tokens.bgCanvas);
  root.style.setProperty('--bg-surface', tokens.bgSurface);
  root.style.setProperty('--bg-elevated', tokens.bgElevated);
  root.style.setProperty('--bg-inset', tokens.bgInset);
  root.style.setProperty('--text-primary', tokens.textPrimary);
  root.style.setProperty('--text-secondary', tokens.textSecondary);
  root.style.setProperty('--text-muted', tokens.textMuted);
  root.style.setProperty('--accent', tokens.accent);
  root.style.setProperty('--accent-contrast', tokens.accentContrast);
  root.style.setProperty('--accent-soft', tokens.accentSoft);
  root.style.setProperty('--accent-secondary', tokens.accentSecondary);
  root.style.setProperty('--shadow-light', tokens.shadowLight);
  root.style.setProperty('--shadow-dark', tokens.shadowDark);
  root.style.setProperty('--border-subtle', tokens.borderSubtle);
  root.style.setProperty('--slider-track', tokens.sliderTrack);
  root.style.setProperty('--overlay-scrim', tokens.overlayScrim);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', tokens.bgCanvas);
  }

  syncAndroidSystemBars(tokens.bgCanvas, isDark);

  return isDark;
}
