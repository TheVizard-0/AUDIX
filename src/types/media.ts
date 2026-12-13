export type ActiveTab = 'home' | 'music' | 'videos' | 'equalizer' | 'settings';

export type ThemeId =
  | 'soft-neumorphism'
  | 'royal-purple'
  | 'amoled-black'
  | 'rose-gold'
  | 'sky-blue'
  | 'dual-neumorphism'
  | 'ivory-cream';

export type AppearanceMode = 'system' | 'light' | 'dark';

export type RepeatMode = 'off' | 'all' | 'one';

export type BandCount = 10 | 15 | 31;

export type HeadphoneProfileId = 'flat' | 'open-back' | 'iem-clarity' | 'late-night';

export type AspectRatioMode = 'fit' | 'fill' | 'zoom' | '16:9' | '4:3' | 'stretch';

export interface LyricLine {
  timeSec: number;
  text: string;
}

export interface AudioTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  folder: string;
  duration: number;
  format: string;
  bitrateKbps: number;
  sampleRateHz: number;
  year?: string;
  genre?: string;
  artworkUrl?: string;
  lyrics?: LyricLine[];
  dateAdded: number;
  sizeBytes: number;
  isBuiltIn?: boolean;
  synthPreset?: 'midnight-vinyl' | 'velvet-jazz' | 'aurora-synth' | 'chamber-strings' | 'deep-pulse' | 'acoustic-dawn';
  isMissing?: boolean;
  /** Runtime object URL or generated WAV URL (never persisted as stale blob URL) */
  objectUrl?: string;
}

export interface SubtitleCue {
  id: number;
  startSec: number;
  endSec: number;
  text: string;
}

export interface SubtitleTrack {
  id: string;
  label: string;
  language: string;
  cues: SubtitleCue[];
}

export interface VideoItem {
  id: string;
  title: string;
  folder: string;
  duration: number;
  width: number;
  height: number;
  fps: number;
  format: string;
  sizeBytes: number;
  thumbnailUrl?: string;
  lastPosition: number;
  lastPlayedAt?: number;
  dateAdded: number;
  subtitles: SubtitleTrack[];
  audioTrackLabels: string[];
  isBuiltIn?: boolean;
  demoScene?: 'fjord-pavilion' | 'acoustic-visualizer';
  isMissing?: boolean;
  objectUrl?: string;
}

export interface Playlist {
  id: string;
  name: string;
  mediaType: 'music' | 'video';
  itemIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface HistoryEntry {
  id: string;
  mediaId: string;
  mediaType: 'music' | 'video';
  playedAt: number;
  positionSec: number;
}

export interface EqualizerPreset {
  id: string;
  name: string;
  isBuiltIn: boolean;
  bandCount: BandCount;
  gains: number[];
  preampDb: number;
  bassBoostDb: number;
  trebleDb: number;
  virtualizer: number; // 0 to 100
  headphoneProfile: HeadphoneProfileId;
  updatedAt: number;
}

export interface EqualizerState {
  enabled: boolean;
  bandCount: BandCount;
  activePresetId: string | null;
  gains: number[]; // length === bandCount, range -12..+12
  preampDb: number; // -12..+12
  bassBoostDb: number; // 0..+12
  trebleDb: number; // -6..+12
  virtualizer: number; // 0..100
  headphoneProfile: HeadphoneProfileId;
  quickAccessIds: string[]; // max 15 preset IDs
}

export interface AppPreferences {
  themeId: ThemeId;
  appearanceMode: AppearanceMode;
  gaplessPlayback: boolean;
  resumeOnRestart: boolean;
  rotateAlbumArt: boolean;
  defaultVideoAspect: AspectRatioMode;
  subtitleFontScale: number; // 0.85 to 1.4
  gestureSensitivity: number; // 0.5 to 1.5
  autoDuckOnInterruption: boolean;
}

export interface PersistedPlaybackState {
  activeMediaType: 'music' | 'video-audio' | null;
  activeTrackId: string | null;
  positionSec: number;
  queueIds: string[];
  shuffle: boolean;
  repeat: RepeatMode;
  volume: number;
  videoQueueIds: string[];
}
