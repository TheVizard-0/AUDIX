import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { BUILTIN_EQ_PRESETS, EQ_FREQUENCIES, resampleCurve } from '../data/eqPresets';
import { audioDspEngine } from '../services/audioDspEngine';
import {
  extractVideoMetadataAndThumbnail,
  parseAudioMetadata,
  parseLrcLyrics,
  parseSubtitleFile,
  probeAudioDuration,
} from '../services/metadataParser';
import {
  createStarterMusicLibrary,
  createStarterVideoLibrary,
  getOrGenerateSynthWavUrl,
} from '../services/offlineMediaFactory';
import {
  deleteMediaBlob,
  getMediaBlob,
  loadJsonState,
  loadSyncPreference,
  saveJsonState,
  saveMediaBlob,
  STORAGE_KEYS,
} from '../services/offlineStorage';
import { applyThemeToDocument } from '../themes/themeRegistry';
import type {
  ActiveTab,
  AppearanceMode,
  AppPreferences,
  AudioTrack,
  BandCount,
  EqualizerPreset,
  EqualizerState,
  HeadphoneProfileId,
  HistoryEntry,
  LyricLine,
  PersistedPlaybackState,
  Playlist,
  RepeatMode,
  SubtitleTrack,
  ThemeId,
  VideoItem,
} from '../types/media';

const DEFAULT_PREFERENCES: AppPreferences = {
  themeId: 'soft-neumorphism',
  appearanceMode: 'system',
  gaplessPlayback: true,
  resumeOnRestart: true,
  rotateAlbumArt: true,
  defaultVideoAspect: 'fit',
  subtitleFontScale: 1.0,
  gestureSensitivity: 1.0,
  autoDuckOnInterruption: true,
};

const DEFAULT_EQ_STATE: EqualizerState = {
  enabled: true,
  bandCount: 10,
  activePresetId: 'builtin-normal',
  gains: new Array(10).fill(0),
  preampDb: 0,
  bassBoostDb: 0,
  trebleDb: 0,
  virtualizer: 0,
  headphoneProfile: 'flat',
  quickAccessIds: BUILTIN_EQ_PRESETS.map((p) => p.id),
};

const DEFAULT_PLAYBACK_STATE: PersistedPlaybackState = {
  activeMediaType: 'music',
  activeTrackId: 'studio-track-1',
  positionSec: 0,
  queueIds: ['studio-track-1', 'studio-track-2', 'studio-track-3', 'studio-track-4', 'studio-track-5', 'studio-track-6'],
  shuffle: false,
  repeat: 'all',
  volume: 0.9,
  videoQueueIds: ['studio-video-1', 'studio-video-2'],
};

interface MediaAppContextValue {
  isHydrated: boolean;
  // Navigation & Overlays
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  isNowPlayingOpen: boolean;
  setNowPlayingOpen: (open: boolean) => void;
  activeVideoId: string | null;
  openVideoPlayer: (videoId: string) => void;
  closeVideoPlayer: () => void;

  // Theme
  preferences: AppPreferences;
  isDark: boolean;
  updatePreferences: (patch: Partial<AppPreferences>) => void;
  setThemeId: (id: ThemeId) => void;
  setAppearanceMode: (mode: AppearanceMode) => void;

  // Libraries
  tracks: AudioTrack[];
  videos: VideoItem[];
  isImporting: boolean;
  importAudioFiles: (files: FileList | File[]) => Promise<void>;
  importVideoFiles: (files: FileList | File[]) => Promise<void>;
  removeTrack: (id: string) => Promise<void>;
  removeVideo: (id: string) => Promise<void>;
  rescanAndVerifyLibrary: () => Promise<void>;
  updateVideoProgress: (videoId: string, positionSec: number, recordHistory?: boolean) => void;
  addSubtitleToVideo: (videoId: string, file: File) => Promise<SubtitleTrack | null>;
  updateTrackLyrics: (trackId: string, lyrics: LyricLine[]) => void;
  importLrcForTrack: (trackId: string, file: File) => Promise<boolean>;

  // Playlists, Favourites & History
  playlists: Playlist[];
  favoriteIds: string[];
  history: HistoryEntry[];
  toggleFavorite: (trackId: string) => void;
  createPlaylist: (name: string, mediaType: 'music' | 'video', initialItemIds?: string[]) => Playlist;
  renamePlaylist: (playlistId: string, name: string) => void;
  deletePlaylist: (playlistId: string) => void;
  addItemToPlaylist: (playlistId: string, itemId: string) => void;
  removeItemFromPlaylist: (playlistId: string, itemId: string) => void;
  reorderPlaylistItem: (playlistId: string, fromIndex: number, toIndex: number) => void;
  clearHistory: (mediaType?: 'music' | 'video') => void;

  // Music & Unified Audio Playback
  activeMediaType: 'music' | 'video-audio' | null;
  activeTrack: AudioTrack | null;
  activeVideoAudioItem: VideoItem | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  queueIds: string[];
  videoQueueIds: string[];
  shuffle: boolean;
  repeat: RepeatMode;
  playTrack: (trackId: string, customQueueIds?: string[]) => void;
  playQueue: (queue: string[], startIndex?: number, enableShuffle?: boolean) => void;
  startVideoAudioOnly: (videoId: string, startTimeSec?: number) => void;
  pauseAudioPlayback: () => void;
  togglePlayPause: () => void;
  playNext: () => void;
  playPrevious: () => void;
  seekTo: (sec: number) => void;
  setVolume: (vol: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  addToQueue: (trackId: string) => void;
  playNextInQueue: (trackId: string) => void;
  removeFromQueue: (index: number) => void;
  moveQueueItem: (fromIndex: number, toIndex: number) => void;
  setVideoQueueIds: React.Dispatch<React.SetStateAction<string[]>>;

  // Sleep Timer
  sleepTimerRemainingSec: number | null;
  setSleepTimerMinutes: (minutes: number) => void;
  cancelSleepTimer: () => void;

  // Equalizer
  eqState: EqualizerState;
  customPresets: EqualizerPreset[];
  allPresets: EqualizerPreset[];
  toggleEqEnabled: () => void;
  setBandCount: (count: BandCount) => void;
  setBandGain: (index: number, db: number) => void;
  setPreampDb: (db: number) => void;
  setBassBoostDb: (db: number) => void;
  setTrebleDb: (db: number) => void;
  setVirtualizer: (val: number) => void;
  setHeadphoneProfile: (profile: HeadphoneProfileId) => void;
  applyPreset: (presetId: string) => void;
  resetEqToFlat: () => void;
  saveCustomPreset: (name: string) => EqualizerPreset;
  updateCustomPreset: (presetId: string) => void;
  duplicatePreset: (presetId: string, newName?: string) => EqualizerPreset | null;
  renameCustomPreset: (presetId: string, newName: string) => void;
  deleteCustomPreset: (presetId: string) => void;
  toggleQuickAccessPreset: (presetId: string) => { ok: boolean; reason?: string };
  exportPresetsJson: () => string;
  importPresetsJson: (jsonText: string) => { imported: number; error?: string };

  // Toast feedback
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const MediaAppContext = createContext<MediaAppContextValue | null>(null);

export const MediaAppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [isHydrated, setIsHydrated] = useState(false);
  const [isNowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);

  // Sync initial preferences immediately to avoid theme flash
  const [preferences, setPreferences] = useState<AppPreferences>(() => ({
    ...DEFAULT_PREFERENCES,
    ...loadSyncPreference<Partial<AppPreferences>>(STORAGE_KEYS.preferences, {}),
  }));
  const [isDark, setIsDark] = useState<boolean>(() =>
    applyThemeToDocument(preferences.themeId, preferences.appearanceMode)
  );

  const [tracks, setTracks] = useState<AudioTrack[]>(() => createStarterMusicLibrary());
  const [videos, setVideos] = useState<VideoItem[]>(() => createStarterVideoLibrary());
  const [playlists, setPlaylists] = useState<Playlist[]>([
    {
      id: 'pl-studio-focus',
      name: 'Studio Reference Mix',
      mediaType: 'music',
      itemIds: ['studio-track-1', 'studio-track-2', 'studio-track-4'],
      createdAt: Date.now() - 86400000,
      updatedAt: Date.now() - 86400000,
    },
    {
      id: 'pl-cinema-favorites',
      name: 'Offline Cinema Queue',
      mediaType: 'video',
      itemIds: ['studio-video-1', 'studio-video-2'],
      createdAt: Date.now() - 86400000,
      updatedAt: Date.now() - 86400000,
    },
  ]);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(['studio-track-1', 'studio-track-4']);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [customPresets, setCustomPresets] = useState<EqualizerPreset[]>([]);
  const [eqState, setEqState] = useState<EqualizerState>(DEFAULT_EQ_STATE);

  const [activeMediaType, setActiveMediaType] = useState<'music' | 'video-audio' | null>('music');
  const [activeTrackId, setActiveTrackId] = useState<string | null>('studio-track-1');
  const [activeVideoAudioId, setActiveVideoAudioId] = useState<string | null>(null);
  const [queueIds, setQueueIds] = useState<string[]>(DEFAULT_PLAYBACK_STATE.queueIds);
  const [videoQueueIds, setVideoQueueIds] = useState<string[]>(DEFAULT_PLAYBACK_STATE.videoQueueIds);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('all');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(28);
  const [volume, setVolumeState] = useState(0.9);
  const [isImporting, setIsImporting] = useState(false);

  const [sleepTimerEndAt, setSleepTimerEndAt] = useState<number | null>(null);
  const [sleepTimerRemainingSec, setSleepTimerRemainingSec] = useState<number | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hydratedRef = useRef(false);
  const pendingResumeTimeRef = useRef<number | null>(null);
  const eqStateRef = useRef(eqState);
  eqStateRef.current = eqState;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3200);
  }, []);

  // Apply theme & listen to system appearance changes
  useEffect(() => {
    setIsDark(applyThemeToDocument(preferences.themeId, preferences.appearanceMode));
    if (preferences.appearanceMode !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      setIsDark(applyThemeToDocument(preferences.themeId, 'system'));
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [preferences.themeId, preferences.appearanceMode]);

  // Hydrate persisted offline state from IndexedDB on startup
  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      const [
        savedTracks,
        savedVideos,
        savedPlaylists,
        savedFavs,
        savedHistory,
        savedCustomPresets,
        savedEqState,
        savedPrefs,
        savedPlayback,
      ] = await Promise.all([
        loadJsonState<AudioTrack[] | null>(STORAGE_KEYS.tracks, null),
        loadJsonState<VideoItem[] | null>(STORAGE_KEYS.videos, null),
        loadJsonState<Playlist[] | null>(STORAGE_KEYS.playlists, null),
        loadJsonState<string[] | null>(STORAGE_KEYS.favorites, null),
        loadJsonState<HistoryEntry[] | null>(STORAGE_KEYS.history, null),
        loadJsonState<EqualizerPreset[] | null>(STORAGE_KEYS.customEqPresets, null),
        loadJsonState<EqualizerState | null>(STORAGE_KEYS.eqState, null),
        loadJsonState<AppPreferences | null>(STORAGE_KEYS.preferences, null),
        loadJsonState<PersistedPlaybackState | null>(STORAGE_KEYS.playbackState, null),
      ]);

      if (cancelled) return;

      if (savedPrefs) {
        setPreferences({ ...DEFAULT_PREFERENCES, ...savedPrefs });
      }
      if (savedTracks && savedTracks.length > 0) {
        const starterMap = new Map(createStarterMusicLibrary().map((s) => [s.id, s]));
        // Rehydrate object URLs for imported tracks from IndexedDB
        const rehydrated = await Promise.all(
          savedTracks.map(async (t) => {
            if (t.isBuiltIn) {
              const starter = starterMap.get(t.id);
              return {
                ...t,
                lyrics: t.lyrics && t.lyrics.length > 0 ? t.lyrics : starter?.lyrics,
                objectUrl: undefined,
                isMissing: false,
              };
            }
            const blob = await getMediaBlob(t.id);
            if (blob) {
              return { ...t, objectUrl: URL.createObjectURL(blob), isMissing: false };
            }
            return { ...t, objectUrl: undefined, isMissing: true };
          })
        );
        if (!cancelled) setTracks(rehydrated);
      }
      if (savedVideos && savedVideos.length > 0) {
        const rehydratedVids = await Promise.all(
          savedVideos.map(async (v) => {
            if (v.isBuiltIn) return { ...v, objectUrl: undefined, isMissing: false };
            const blob = await getMediaBlob(v.id);
            if (blob) {
              return { ...v, objectUrl: URL.createObjectURL(blob), isMissing: false };
            }
            return { ...v, objectUrl: undefined, isMissing: true };
          })
        );
        if (!cancelled) setVideos(rehydratedVids);
      }
      if (savedPlaylists) setPlaylists(savedPlaylists);
      if (savedFavs) setFavoriteIds(savedFavs);
      if (savedHistory) setHistory(savedHistory);
      if (savedCustomPresets) setCustomPresets(savedCustomPresets);
      if (savedEqState) {
        const mergedEq: EqualizerState = {
          ...DEFAULT_EQ_STATE,
          ...savedEqState,
          gains:
            savedEqState.gains?.length === savedEqState.bandCount
              ? savedEqState.gains
              : new Array(savedEqState.bandCount ?? 10).fill(0),
        };
        setEqState(mergedEq);
        audioDspEngine.applyEqualizerState(mergedEq);
      }
      if (savedPlayback) {
        setQueueIds(savedPlayback.queueIds?.length ? savedPlayback.queueIds : DEFAULT_PLAYBACK_STATE.queueIds);
        setVideoQueueIds(savedPlayback.videoQueueIds?.length ? savedPlayback.videoQueueIds : DEFAULT_PLAYBACK_STATE.videoQueueIds);
        setShuffle(!!savedPlayback.shuffle);
        setRepeat(savedPlayback.repeat ?? 'all');
        setVolumeState(savedPlayback.volume ?? 0.9);
        if ((savedPrefs?.resumeOnRestart ?? true) && savedPlayback.activeTrackId) {
          setActiveMediaType(savedPlayback.activeMediaType ?? 'music');
          if (savedPlayback.activeMediaType === 'video-audio') {
            setActiveVideoAudioId(savedPlayback.activeTrackId);
          } else {
            setActiveTrackId(savedPlayback.activeTrackId);
          }
          setCurrentTime(savedPlayback.positionSec ?? 0);
          pendingResumeTimeRef.current = savedPlayback.positionSec ?? 0;
        }
      }
      hydratedRef.current = true;
      setIsHydrated(true);
    }

    hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist domain stores cleanly whenever they change post-hydration
  useEffect(() => {
    if (!hydratedRef.current) return;
    saveJsonState(STORAGE_KEYS.preferences, preferences);
  }, [preferences]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    const stripped = tracks.map(({ objectUrl: _u, ...rest }) => rest);
    saveJsonState(STORAGE_KEYS.tracks, stripped);
  }, [tracks]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    const stripped = videos.map(({ objectUrl: _u, ...rest }) => rest);
    saveJsonState(STORAGE_KEYS.videos, stripped);
  }, [videos]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    saveJsonState(STORAGE_KEYS.playlists, playlists);
  }, [playlists]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    saveJsonState(STORAGE_KEYS.favorites, favoriteIds);
  }, [favoriteIds]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    saveJsonState(STORAGE_KEYS.history, history.slice(0, 80));
  }, [history]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    saveJsonState(STORAGE_KEYS.customEqPresets, customPresets);
  }, [customPresets]);

  useEffect(() => {
    audioDspEngine.applyEqualizerState(eqState);
    if (!hydratedRef.current) return;
    saveJsonState(STORAGE_KEYS.eqState, eqState);
  }, [eqState]);

  const activeTrack = useMemo(
    () => (activeMediaType === 'music' ? tracks.find((t) => t.id === activeTrackId) ?? null : null),
    [activeMediaType, tracks, activeTrackId]
  );

  const activeVideoAudioItem = useMemo(
    () => (activeMediaType === 'video-audio' ? videos.find((v) => v.id === activeVideoAudioId) ?? null : null),
    [activeMediaType, videos, activeVideoAudioId]
  );

  const allPresets = useMemo(() => [...BUILTIN_EQ_PRESETS, ...customPresets], [customPresets]);

  // Persist playback state periodically & on key changes
  useEffect(() => {
    if (!hydratedRef.current) return;
    const payload: PersistedPlaybackState = {
      activeMediaType,
      activeTrackId: activeMediaType === 'video-audio' ? activeVideoAudioId : activeTrackId,
      positionSec: Math.floor(currentTime),
      queueIds,
      shuffle,
      repeat,
      volume,
      videoQueueIds,
    };
    saveJsonState(STORAGE_KEYS.playbackState, payload);
  }, [activeMediaType, activeTrackId, activeVideoAudioId, queueIds, shuffle, repeat, volume, videoQueueIds, Math.floor(currentTime / 5)]);

  // Resolve playable source URL for an audio track or video-audio item
  const resolveAudioUrl = useCallback((track: AudioTrack): string | null => {
    if (track.isMissing) return null;
    if (track.objectUrl) return track.objectUrl;
    if (track.isBuiltIn && track.synthPreset) {
      return getOrGenerateSynthWavUrl(track.synthPreset, track.duration);
    }
    return null;
  }, []);

  const resolveVideoAudioUrl = useCallback((video: VideoItem): string | null => {
    if (video.isMissing) return null;
    if (video.objectUrl) return video.objectUrl;
    if (video.isBuiltIn) {
      const preset = video.demoScene === 'acoustic-visualizer' ? 'aurora-synth' : 'midnight-vinyl';
      return getOrGenerateSynthWavUrl(preset, video.duration);
    }
    return null;
  }, []);

  const recordHistoryEntry = useCallback((mediaId: string, mediaType: 'music' | 'video', positionSec = 0) => {
    setHistory((prev) => {
      const filtered = prev.filter((h) => !(h.mediaId === mediaId && h.mediaType === mediaType));
      return [
        {
          id: `${mediaType}-${mediaId}-${Date.now()}`,
          mediaId,
          mediaType,
          playedAt: Date.now(),
          positionSec,
        },
        ...filtered,
      ].slice(0, 80);
    });
  }, []);

  // Create persistent shared <audio> element once
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.crossOrigin = 'anonymous';
    audioRef.current = audio;

    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
    };
    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
      if (pendingResumeTimeRef.current !== null && pendingResumeTimeRef.current > 0) {
        audio.currentTime = Math.min(pendingResumeTimeRef.current, Math.max(0, audio.duration - 1));
        pendingResumeTimeRef.current = null;
      }
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onError = () => {
      setIsPlaying(false);
      showToast('Unable to decode this media file — skipping to next playable track.');
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('error', onError);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('error', onError);
    };
  }, [showToast]);

  const loadAndPlayAudioUrl = useCallback(
    (url: string, startSec = 0, autoPlay = true) => {
      const audio = audioRef.current;
      if (!audio) return;
      audioDspEngine.attachMediaElement(audio, eqStateRef.current);
      audioDspEngine.setMasterVolume(volume, 0.01);
      audio.volume = 1; // Master volume managed cleanly inside DSP engine

      if (audio.src !== url) {
        audio.src = url;
        audio.load();
      }
      if (startSec > 0) {
        pendingResumeTimeRef.current = startSec;
        try {
          audio.currentTime = startSec;
        } catch {
          // Will apply on loadedmetadata
        }
      } else {
        audio.currentTime = 0;
        setCurrentTime(0);
      }

      if (autoPlay) {
        audio.play().catch(() => {
          setIsPlaying(false);
        });
      }
    },
    [volume]
  );

  const playTrack = useCallback(
    (trackId: string, customQueueIds?: string[]) => {
      const target = tracks.find((t) => t.id === trackId);
      if (!target) return;
      if (target.isMissing) {
        showToast('Track file is missing from local storage.');
        return;
      }
      const url = resolveAudioUrl(target);
      if (!url) {
        showToast('Unable to open audio source locally.');
        return;
      }

      // Close full-screen video if open so music and video never overlap
      setActiveVideoId(null);
      setActiveMediaType('music');
      setActiveTrackId(trackId);
      setActiveVideoAudioId(null);
      setDuration(target.duration);

      if (customQueueIds && customQueueIds.length > 0) {
        setQueueIds(customQueueIds);
      } else if (!queueIds.includes(trackId)) {
        setQueueIds((prev) => [trackId, ...prev]);
      }

      loadAndPlayAudioUrl(url, 0, true);
      recordHistoryEntry(trackId, 'music', 0);
    },
    [tracks, resolveAudioUrl, queueIds, loadAndPlayAudioUrl, recordHistoryEntry, showToast]
  );

  const playQueue = useCallback(
    (queue: string[], startIndex = 0, enableShuffle = false) => {
      if (queue.length === 0) return;
      let ordered = [...queue];
      if (enableShuffle) {
        setShuffle(true);
        for (let i = ordered.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
        }
      }
      const firstId = ordered[Math.min(startIndex, ordered.length - 1)];
      playTrack(firstId, ordered);
    },
    [playTrack]
  );

  const startVideoAudioOnly = useCallback(
    (videoId: string, startTimeSec = 0) => {
      const video = videos.find((v) => v.id === videoId);
      if (!video) return;
      const url = resolveVideoAudioUrl(video);
      if (!url) {
        showToast('Video file is unavailable for audio-only playback.');
        return;
      }
      setActiveVideoId(null);
      setActiveMediaType('video-audio');
      setActiveVideoAudioId(videoId);
      setDuration(video.duration);
      loadAndPlayAudioUrl(url, startTimeSec, true);
      recordHistoryEntry(videoId, 'video', startTimeSec);
      showToast(`Audio-Only mode active: ${video.title}`);
    },
    [videos, resolveVideoAudioUrl, loadAndPlayAudioUrl, recordHistoryEntry, showToast]
  );

  const pauseAudioPlayback = useCallback(() => {
    audioRef.current?.pause();
  }, []);

  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!audio.src) {
      if (activeMediaType === 'video-audio' && activeVideoAudioItem) {
        const url = resolveVideoAudioUrl(activeVideoAudioItem);
        if (url) loadAndPlayAudioUrl(url, currentTime, true);
        return;
      }
      const fallbackTrack = activeTrack ?? tracks[0];
      if (fallbackTrack) {
        const url = resolveAudioUrl(fallbackTrack);
        if (url) {
          setActiveMediaType('music');
          setActiveTrackId(fallbackTrack.id);
          loadAndPlayAudioUrl(url, currentTime, true);
          recordHistoryEntry(fallbackTrack.id, 'music', currentTime);
        }
      }
      return;
    }

    audioDspEngine.ensureInitialized(eqStateRef.current);
    if (audio.paused) {
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [
    activeMediaType,
    activeVideoAudioItem,
    activeTrack,
    tracks,
    currentTime,
    resolveAudioUrl,
    resolveVideoAudioUrl,
    loadAndPlayAudioUrl,
    recordHistoryEntry,
  ]);

  const playNext = useCallback(() => {
    if (activeMediaType === 'video-audio') {
      const audio = audioRef.current;
      if (audio) {
        audio.currentTime = 0;
        if (repeat === 'one' || repeat === 'all') {
          audio.play().catch(() => {});
        } else {
          audio.pause();
        }
      }
      return;
    }
    if (queueIds.length === 0) return;
    const currentIdx = activeTrackId ? queueIds.indexOf(activeTrackId) : -1;

    if (repeat === 'one' && activeTrackId) {
      playTrack(activeTrackId, queueIds);
      return;
    }

    if (shuffle && queueIds.length > 1) {
      let nextIdx = Math.floor(Math.random() * queueIds.length);
      if (nextIdx === currentIdx) nextIdx = (nextIdx + 1) % queueIds.length;
      playTrack(queueIds[nextIdx], queueIds);
      return;
    }

    const nextIdx = currentIdx + 1;
    if (nextIdx < queueIds.length) {
      playTrack(queueIds[nextIdx], queueIds);
    } else if (repeat === 'all') {
      playTrack(queueIds[0], queueIds);
    } else {
      audioRef.current?.pause();
    }
  }, [activeMediaType, queueIds, activeTrackId, repeat, shuffle, playTrack]);

  const playPrevious = useCallback(() => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    if (activeMediaType === 'video-audio' || queueIds.length === 0) return;
    const currentIdx = activeTrackId ? queueIds.indexOf(activeTrackId) : 0;
    const prevIdx = currentIdx > 0 ? currentIdx - 1 : queueIds.length - 1;
    playTrack(queueIds[prevIdx], queueIds);
  }, [activeMediaType, queueIds, activeTrackId, playTrack]);

  // Auto-advance on track ended (supports gapless pre-synthesis of next track)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onEnded = () => {
      playNext();
    };
    audio.addEventListener('ended', onEnded);
    return () => audio.removeEventListener('ended', onEnded);
  }, [playNext]);

  // Gapless pre-preparation of next built-in track when nearing end
  useEffect(() => {
    if (!preferences.gaplessPlayback || !isPlaying || activeMediaType !== 'music') return;
    if (duration > 4 && duration - currentTime < 3 && queueIds.length > 1 && activeTrackId) {
      const idx = queueIds.indexOf(activeTrackId);
      const nextId = queueIds[(idx + 1) % queueIds.length];
      const nextTrack = tracks.find((t) => t.id === nextId);
      if (nextTrack?.isBuiltIn && nextTrack.synthPreset) {
        getOrGenerateSynthWavUrl(nextTrack.synthPreset, nextTrack.duration);
      }
    }
  }, [preferences.gaplessPlayback, isPlaying, activeMediaType, duration, currentTime, queueIds, activeTrackId, tracks]);

  // System Media Session API (Lock Screen, Notifications, Bluetooth/Headset keys)
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    const title = activeTrack?.title ?? activeVideoAudioItem?.title ?? 'SONYRA';
    const artist = activeTrack?.artist ?? (activeVideoAudioItem ? 'Video Audio-Only' : 'Offline Library');
    const album = activeTrack?.album ?? activeVideoAudioItem?.folder ?? 'Local Storage';
    const artworkSrc = activeTrack?.artworkUrl ?? activeVideoAudioItem?.thumbnailUrl;

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title,
        artist,
        album,
        artwork: artworkSrc ? [{ src: artworkSrc, sizes: '512x512', type: 'image/jpeg' }] : [],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => togglePlayPause());
      navigator.mediaSession.setActionHandler('pause', () => togglePlayPause());
      navigator.mediaSession.setActionHandler('nexttrack', () => playNext());
      navigator.mediaSession.setActionHandler('previoustrack', () => playPrevious());
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details.seekTime !== undefined && audioRef.current) {
          audioRef.current.currentTime = details.seekTime;
          setCurrentTime(details.seekTime);
        }
      });
    } catch {
      // Some browsers restrict specific handlers
    }
  }, [activeTrack, activeVideoAudioItem, isPlaying, togglePlayPause, playNext, playPrevious]);

  const seekTo = useCallback((sec: number) => {
    const clamped = Math.max(0, Math.min(duration || sec, sec));
    if (audioRef.current) {
      audioRef.current.currentTime = clamped;
    }
    setCurrentTime(clamped);
  }, [duration]);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setVolumeState(clamped);
    audioDspEngine.setMasterVolume(clamped);
  }, []);

  // Sleep Timer countdown + gentle 5-second fade-out
  useEffect(() => {
    if (!sleepTimerEndAt) {
      setSleepTimerRemainingSec(null);
      return;
    }
    const interval = window.setInterval(() => {
      const rem = Math.max(0, Math.ceil((sleepTimerEndAt - Date.now()) / 1000));
      setSleepTimerRemainingSec(rem);
      if (rem <= 5 && rem > 0) {
        audioDspEngine.setMasterVolume((volume * rem) / 5, 0.25);
      }
      if (rem <= 0) {
        audioRef.current?.pause();
        audioDspEngine.setMasterVolume(volume, 0.05);
        setSleepTimerEndAt(null);
        setSleepTimerRemainingSec(null);
        showToast('Sleep timer finished — playback paused.');
      }
    }, 500);
    return () => window.clearInterval(interval);
  }, [sleepTimerEndAt, volume, showToast]);

  const setSleepTimerMinutes = useCallback(
    (minutes: number) => {
      if (minutes <= 0) {
        setSleepTimerEndAt(null);
        setSleepTimerRemainingSec(null);
        return;
      }
      setSleepTimerEndAt(Date.now() + minutes * 60 * 1000);
      setSleepTimerRemainingSec(minutes * 60);
      showToast(`Sleep timer set for ${minutes} min.`);
    },
    [showToast]
  );

  const cancelSleepTimer = useCallback(() => {
    setSleepTimerEndAt(null);
    setSleepTimerRemainingSec(null);
    audioDspEngine.setMasterVolume(volume, 0.05);
    showToast('Sleep timer cancelled.');
  }, [volume, showToast]);

  // Queue management
  const addToQueue = useCallback(
    (trackId: string) => {
      setQueueIds((prev) => [...prev, trackId]);
      showToast('Added to Play Queue.');
    },
    [showToast]
  );

  const playNextInQueue = useCallback(
    (trackId: string) => {
      setQueueIds((prev) => {
        const idx = activeTrackId ? prev.indexOf(activeTrackId) : -1;
        const copy = [...prev];
        copy.splice(idx + 1, 0, trackId);
        return copy;
      });
      showToast('Queued to play next.');
    },
    [activeTrackId, showToast]
  );

  const removeFromQueue = useCallback((index: number) => {
    setQueueIds((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const moveQueueItem = useCallback((fromIndex: number, toIndex: number) => {
    setQueueIds((prev) => {
      if (toIndex < 0 || toIndex >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(fromIndex, 1);
      copy.splice(toIndex, 0, item);
      return copy;
    });
  }, []);

  // File & Folder Imports (100% Local Offline)
  const importAudioFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files).filter(
        (f) => f.type.startsWith('audio/') || /\.(mp3|flac|wav|aac|m4a|ogg|opus|aiff)$/i.test(f.name)
      );
      if (list.length === 0) {
        showToast('No supported audio files found in selection.');
        return;
      }
      setIsImporting(true);
      const imported: AudioTrack[] = [];

      for (const file of list) {
        const id = `local-audio-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const objectUrl = URL.createObjectURL(file);
        const [meta, dur] = await Promise.all([
          parseAudioMetadata(file),
          probeAudioDuration(objectUrl),
        ]);

        const ext = (file.name.split('.').pop() || 'AUDIO').toUpperCase();
        const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
        const folder = relPath && relPath.includes('/')
          ? relPath.split('/').slice(0, -1).join(' / ')
          : 'Imported Music';

        await saveMediaBlob(id, file);

        imported.push({
          id,
          title: meta.title,
          artist: meta.artist,
          album: meta.album,
          folder,
          duration: dur || 180,
          format: ext,
          bitrateKbps: dur > 0 ? Math.round((file.size * 8) / dur / 1000) : 320,
          sampleRateHz: 44100,
          year: meta.year,
          genre: meta.genre,
          artworkUrl: meta.artworkUrl,
          lyrics: meta.lyrics,
          dateAdded: Date.now(),
          sizeBytes: file.size,
          isBuiltIn: false,
          isMissing: false,
          objectUrl,
        });
      }

      setTracks((prev) => [...imported, ...prev]);
      setQueueIds((prev) => [...imported.map((t) => t.id), ...prev]);
      setIsImporting(false);
      showToast(`Imported ${imported.length} offline audio ${imported.length === 1 ? 'track' : 'tracks'}.`);
    },
    [showToast]
  );

  const importVideoFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files).filter(
        (f) => f.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|mkv|ogv)$/i.test(f.name)
      );
      if (list.length === 0) {
        showToast('No supported local video files found in selection.');
        return;
      }
      setIsImporting(true);
      const imported: VideoItem[] = [];

      for (const file of list) {
        const id = `local-video-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const objectUrl = URL.createObjectURL(file);
        const probed = await extractVideoMetadataAndThumbnail(objectUrl);
        const ext = (file.name.split('.').pop() || 'VIDEO').toUpperCase();
        const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
        const folder = relPath && relPath.includes('/')
          ? relPath.split('/').slice(0, -1).join(' / ')
          : 'Imported Videos';

        // Persist blobs cleanly in IndexedDB (skip massive >350MB blobs in IDB to avoid browser quota stall, still playable this session)
        if (file.size <= 350 * 1024 * 1024) {
          await saveMediaBlob(id, file);
        }

        imported.push({
          id,
          title: file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '),
          folder,
          duration: probed.duration || 60,
          width: probed.width,
          height: probed.height,
          fps: 30,
          format: ext,
          sizeBytes: file.size,
          thumbnailUrl: probed.thumbnailUrl,
          lastPosition: 0,
          dateAdded: Date.now(),
          subtitles: [],
          audioTrackLabels: ['Default Audio Track'],
          isBuiltIn: false,
          isMissing: false,
          objectUrl,
        });
      }

      setVideos((prev) => [...imported, ...prev]);
      setVideoQueueIds((prev) => [...imported.map((v) => v.id), ...prev]);
      setIsImporting(false);
      showToast(`Imported ${imported.length} offline ${imported.length === 1 ? 'video' : 'videos'}.`);
    },
    [showToast]
  );

  const removeTrack = useCallback(
    async (id: string) => {
      await deleteMediaBlob(id);
      setTracks((prev) => prev.filter((t) => t.id !== id));
      setQueueIds((prev) => prev.filter((q) => q !== id));
      setFavoriteIds((prev) => prev.filter((f) => f !== id));
      setPlaylists((prev) =>
        prev.map((pl) => (pl.mediaType === 'music' ? { ...pl, itemIds: pl.itemIds.filter((i) => i !== id) } : pl))
      );
      showToast('Track removed from local library.');
    },
    [showToast]
  );

  const removeVideo = useCallback(
    async (id: string) => {
      await deleteMediaBlob(id);
      setVideos((prev) => prev.filter((v) => v.id !== id));
      setVideoQueueIds((prev) => prev.filter((q) => q !== id));
      setPlaylists((prev) =>
        prev.map((pl) => (pl.mediaType === 'video' ? { ...pl, itemIds: pl.itemIds.filter((i) => i !== id) } : pl))
      );
      showToast('Video removed from local library.');
    },
    [showToast]
  );

  const rescanAndVerifyLibrary = useCallback(async () => {
    let missingCount = 0;
    const checkedTracks = await Promise.all(
      tracks.map(async (t) => {
        if (t.isBuiltIn || t.objectUrl) return { ...t, isMissing: false };
        const blob = await getMediaBlob(t.id);
        if (blob) return { ...t, objectUrl: URL.createObjectURL(blob), isMissing: false };
        missingCount++;
        return { ...t, isMissing: true };
      })
    );
    const checkedVideos = await Promise.all(
      videos.map(async (v) => {
        if (v.isBuiltIn || v.objectUrl) return { ...v, isMissing: false };
        const blob = await getMediaBlob(v.id);
        if (blob) return { ...v, objectUrl: URL.createObjectURL(blob), isMissing: false };
        missingCount++;
        return { ...v, isMissing: true };
      })
    );
    setTracks(checkedTracks);
    setVideos(checkedVideos);
    showToast(
      missingCount > 0
        ? `Library verified — ${missingCount} item(s) need re-import from disk.`
        : `Library verified — all ${checkedTracks.length} songs & ${checkedVideos.length} videos ready offline.`
    );
  }, [tracks, videos, showToast]);

  const updateVideoProgress = useCallback(
    (videoId: string, positionSec: number, recordHistoryFlag = false) => {
      setVideos((prev) =>
        prev.map((v) => {
          if (v.id !== videoId) return v;
          const completed = v.duration > 0 && positionSec / v.duration > 0.96;
          return {
            ...v,
            lastPosition: completed ? 0 : Math.max(0, positionSec),
            lastPlayedAt: Date.now(),
          };
        })
      );
      if (recordHistoryFlag) {
        recordHistoryEntry(videoId, 'video', positionSec);
      }
    },
    [recordHistoryEntry]
  );

  const addSubtitleToVideo = useCallback(
    async (videoId: string, file: File): Promise<SubtitleTrack | null> => {
      try {
        const text = await file.text();
        const cues = parseSubtitleFile(text);
        if (cues.length === 0) {
          showToast('No valid SRT/VTT subtitle cues found in file.');
          return null;
        }
        const subTrack: SubtitleTrack = {
          id: `sub-${Date.now()}`,
          label: file.name.replace(/\.[^/.]+$/, ''),
          language: 'ext',
          cues,
        };
        setVideos((prev) =>
          prev.map((v) => (v.id === videoId ? { ...v, subtitles: [...v.subtitles, subTrack] } : v))
        );
        showToast(`Loaded ${cues.length} subtitle cues from ${file.name}`);
        return subTrack;
      } catch {
        showToast('Failed to read subtitle file.');
        return null;
      }
    },
    [showToast]
  );

  const updateTrackLyrics = useCallback(
    (trackId: string, lyrics: LyricLine[]) => {
      setTracks((prev) =>
        prev.map((t) => (t.id === trackId ? { ...t, lyrics: lyrics.length > 0 ? lyrics : undefined } : t))
      );
      showToast(lyrics.length > 0 ? `Saved ${lyrics.length} synced lyric lines locally.` : 'Cleared track lyrics.');
    },
    [showToast]
  );

  const importLrcForTrack = useCallback(
    async (trackId: string, file: File): Promise<boolean> => {
      try {
        const text = await file.text();
        const target = tracks.find((t) => t.id === trackId);
        const parsed = parseLrcLyrics(text, target?.duration || 180);
        if (parsed.length === 0) {
          showToast('No lyrics found in the selected file.');
          return false;
        }
        setTracks((prev) => prev.map((t) => (t.id === trackId ? { ...t, lyrics: parsed } : t)));
        showToast(`Loaded ${parsed.length} lyric lines from ${file.name}.`);
        return true;
      } catch {
        showToast('Unable to read lyrics file.');
        return false;
      }
    },
    [tracks, showToast]
  );

  // Playlists & Favourites
  const toggleFavorite = useCallback((trackId: string) => {
    setFavoriteIds((prev) =>
      prev.includes(trackId) ? prev.filter((id) => id !== trackId) : [trackId, ...prev]
    );
  }, []);

  const createPlaylist = useCallback(
    (name: string, mediaType: 'music' | 'video', initialItemIds: string[] = []): Playlist => {
      const clean = name.trim() || 'Untitled Playlist';
      const created: Playlist = {
        id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: clean,
        mediaType,
        itemIds: [...initialItemIds],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      setPlaylists((prev) => [created, ...prev]);
      showToast(`Created playlist "${clean}".`);
      return created;
    },
    [showToast]
  );

  const renamePlaylist = useCallback((playlistId: string, name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setPlaylists((prev) =>
      prev.map((pl) => (pl.id === playlistId ? { ...pl, name: clean, updatedAt: Date.now() } : pl))
    );
  }, []);

  const deletePlaylist = useCallback(
    (playlistId: string) => {
      setPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
      showToast('Playlist deleted.');
    },
    [showToast]
  );

  const addItemToPlaylist = useCallback(
    (playlistId: string, itemId: string) => {
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          if (pl.itemIds.includes(itemId)) return pl;
          return { ...pl, itemIds: [...pl.itemIds, itemId], updatedAt: Date.now() };
        })
      );
      showToast('Added to playlist.');
    },
    [showToast]
  );

  const removeItemFromPlaylist = useCallback((playlistId: string, itemId: string) => {
    setPlaylists((prev) =>
      prev.map((pl) =>
        pl.id === playlistId
          ? { ...pl, itemIds: pl.itemIds.filter((i) => i !== itemId), updatedAt: Date.now() }
          : pl
      )
    );
  }, []);

  const reorderPlaylistItem = useCallback((playlistId: string, fromIndex: number, toIndex: number) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId || toIndex < 0 || toIndex >= pl.itemIds.length) return pl;
        const copy = [...pl.itemIds];
        const [item] = copy.splice(fromIndex, 1);
        copy.splice(toIndex, 0, item);
        return { ...pl, itemIds: copy, updatedAt: Date.now() };
      })
    );
  }, []);

  const clearHistory = useCallback(
    (mediaType?: 'music' | 'video') => {
      if (!mediaType) {
        setHistory([]);
      } else {
        setHistory((prev) => prev.filter((h) => h.mediaType !== mediaType));
      }
      showToast('Playback history cleared.');
    },
    [showToast]
  );

  // Equalizer Operations
  const toggleEqEnabled = useCallback(() => {
    setEqState((prev) => ({ ...prev, enabled: !prev.enabled }));
  }, []);

  const setBandCount = useCallback((count: BandCount) => {
    setEqState((prev) => {
      if (prev.bandCount === count) return prev;
      const resampled = resampleCurve(prev.gains, prev.bandCount, count);
      return {
        ...prev,
        bandCount: count,
        gains: resampled,
      };
    });
  }, []);

  const setBandGain = useCallback((index: number, db: number) => {
    const clamped = Number(Math.max(-12, Math.min(12, db)).toFixed(1));
    setEqState((prev) => {
      const nextGains = [...prev.gains];
      nextGains[index] = clamped;
      return { ...prev, gains: nextGains, activePresetId: null };
    });
  }, []);

  const setPreampDb = useCallback((db: number) => {
    setEqState((prev) => ({ ...prev, preampDb: Number(Math.max(-12, Math.min(12, db)).toFixed(1)) }));
  }, []);

  const setBassBoostDb = useCallback((db: number) => {
    setEqState((prev) => ({ ...prev, bassBoostDb: Number(Math.max(0, Math.min(12, db)).toFixed(1)) }));
  }, []);

  const setTrebleDb = useCallback((db: number) => {
    setEqState((prev) => ({ ...prev, trebleDb: Number(Math.max(-6, Math.min(12, db)).toFixed(1)) }));
  }, []);

  const setVirtualizer = useCallback((val: number) => {
    setEqState((prev) => ({ ...prev, virtualizer: Math.max(0, Math.min(100, Math.round(val))) }));
  }, []);

  const setHeadphoneProfile = useCallback((profile: HeadphoneProfileId) => {
    setEqState((prev) => ({ ...prev, headphoneProfile: profile }));
  }, []);

  const applyPreset = useCallback(
    (presetId: string) => {
      const preset = allPresets.find((p) => p.id === presetId);
      if (!preset) return;
      setEqState((prev) => ({
        ...prev,
        enabled: true,
        activePresetId: preset.id,
        gains: resampleCurve(preset.gains, preset.bandCount, prev.bandCount),
        preampDb: preset.preampDb,
        bassBoostDb: preset.bassBoostDb,
        trebleDb: preset.trebleDb,
        virtualizer: preset.virtualizer,
        headphoneProfile: preset.headphoneProfile,
      }));
    },
    [allPresets]
  );

  const resetEqToFlat = useCallback(() => {
    setEqState((prev) => ({
      ...prev,
      activePresetId: 'builtin-normal',
      gains: new Array(prev.bandCount).fill(0),
      preampDb: 0,
      bassBoostDb: 0,
      trebleDb: 0,
      virtualizer: 0,
      headphoneProfile: 'flat',
    }));
    showToast('Equalizer reset to flat response.');
  }, [showToast]);

  const saveCustomPreset = useCallback(
    (name: string): EqualizerPreset => {
      const clean = name.trim() || `Custom ${customPresets.length + 1}`;
      const created: EqualizerPreset = {
        id: `custom-eq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: clean,
        isBuiltIn: false,
        bandCount: eqState.bandCount,
        gains: [...eqState.gains],
        preampDb: eqState.preampDb,
        bassBoostDb: eqState.bassBoostDb,
        trebleDb: eqState.trebleDb,
        virtualizer: eqState.virtualizer,
        headphoneProfile: eqState.headphoneProfile,
        updatedAt: Date.now(),
      };
      setCustomPresets((prev) => [created, ...prev]);
      setEqState((prev) => ({
        ...prev,
        activePresetId: created.id,
        quickAccessIds:
          prev.quickAccessIds.length < 15
            ? [...prev.quickAccessIds, created.id]
            : prev.quickAccessIds,
      }));
      showToast(`Saved custom preset "${clean}".`);
      return created;
    },
    [customPresets.length, eqState, showToast]
  );

  const updateCustomPreset = useCallback(
    (presetId: string) => {
      setCustomPresets((prev) =>
        prev.map((p) =>
          p.id === presetId && !p.isBuiltIn
            ? {
                ...p,
                bandCount: eqState.bandCount,
                gains: [...eqState.gains],
                preampDb: eqState.preampDb,
                bassBoostDb: eqState.bassBoostDb,
                trebleDb: eqState.trebleDb,
                virtualizer: eqState.virtualizer,
                headphoneProfile: eqState.headphoneProfile,
                updatedAt: Date.now(),
              }
            : p
        )
      );
      showToast('Updated custom preset with current curve.');
    },
    [eqState, showToast]
  );

  const duplicatePreset = useCallback(
    (presetId: string, newName?: string): EqualizerPreset | null => {
      const src = allPresets.find((p) => p.id === presetId);
      if (!src) return null;
      const copy: EqualizerPreset = {
        ...src,
        id: `custom-eq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: newName?.trim() || `${src.name} Copy`,
        isBuiltIn: false,
        gains: [...src.gains],
        updatedAt: Date.now(),
      };
      setCustomPresets((prev) => [copy, ...prev]);
      setEqState((prev) => ({
        ...prev,
        quickAccessIds:
          prev.quickAccessIds.length < 15 ? [...prev.quickAccessIds, copy.id] : prev.quickAccessIds,
      }));
      showToast(`Duplicated "${src.name}" as "${copy.name}".`);
      return copy;
    },
    [allPresets, showToast]
  );

  const renameCustomPreset = useCallback((presetId: string, newName: string) => {
    const clean = newName.trim();
    if (!clean) return;
    setCustomPresets((prev) =>
      prev.map((p) => (p.id === presetId && !p.isBuiltIn ? { ...p, name: clean, updatedAt: Date.now() } : p))
    );
  }, []);

  const deleteCustomPreset = useCallback(
    (presetId: string) => {
      setCustomPresets((prev) => prev.filter((p) => p.id !== presetId));
      setEqState((prev) => ({
        ...prev,
        activePresetId: prev.activePresetId === presetId ? null : prev.activePresetId,
        quickAccessIds: prev.quickAccessIds.filter((id) => id !== presetId),
      }));
      showToast('Custom preset deleted.');
    },
    [showToast]
  );

  const toggleQuickAccessPreset = useCallback(
    (presetId: string): { ok: boolean; reason?: string } => {
      let result: { ok: boolean; reason?: string } = { ok: true };
      setEqState((prev) => {
        if (prev.quickAccessIds.includes(presetId)) {
          return { ...prev, quickAccessIds: prev.quickAccessIds.filter((id) => id !== presetId) };
        }
        if (prev.quickAccessIds.length >= 15) {
          result = { ok: false, reason: 'Maximum of 15 quick-access presets reached. Unpin one first.' };
          return prev;
        }
        return { ...prev, quickAccessIds: [...prev.quickAccessIds, presetId] };
      });
      if (!result.ok && result.reason) showToast(result.reason);
      return result;
    },
    [showToast]
  );

  const exportPresetsJson = useCallback((): string => {
    const payload = {
      app: 'SONYRA',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      presets: customPresets,
      activeEqualizer: {
        bandCount: eqState.bandCount,
        gains: eqState.gains,
        preampDb: eqState.preampDb,
        bassBoostDb: eqState.bassBoostDb,
        trebleDb: eqState.trebleDb,
        virtualizer: eqState.virtualizer,
        headphoneProfile: eqState.headphoneProfile,
      },
    };
    return JSON.stringify(payload, null, 2);
  }, [customPresets, eqState]);

  const importPresetsJson = useCallback(
    (jsonText: string): { imported: number; error?: string } => {
      try {
        const parsed = JSON.parse(jsonText);
        const rawList: unknown[] = Array.isArray(parsed)
          ? parsed
          : Array.isArray(parsed?.presets)
          ? parsed.presets
          : [];
        const valid: EqualizerPreset[] = [];
        for (const item of rawList) {
          if (!item || typeof item !== 'object') continue;
          const obj = item as Partial<EqualizerPreset>;
          const bc: BandCount = obj.bandCount === 31 ? 31 : obj.bandCount === 15 ? 15 : 10;
          if (!Array.isArray(obj.gains) || obj.gains.length !== EQ_FREQUENCIES[bc].length) continue;
          valid.push({
            id: `custom-eq-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: String(obj.name || 'Imported Preset').slice(0, 48),
            isBuiltIn: false,
            bandCount: bc,
            gains: obj.gains.map((g) => Math.max(-12, Math.min(12, Number(g) || 0))),
            preampDb: Math.max(-12, Math.min(12, Number(obj.preampDb) || 0)),
            bassBoostDb: Math.max(0, Math.min(12, Number(obj.bassBoostDb) || 0)),
            trebleDb: Math.max(-6, Math.min(12, Number(obj.trebleDb) || 0)),
            virtualizer: Math.max(0, Math.min(100, Number(obj.virtualizer) || 0)),
            headphoneProfile:
              obj.headphoneProfile === 'open-back' ||
              obj.headphoneProfile === 'iem-clarity' ||
              obj.headphoneProfile === 'late-night'
                ? obj.headphoneProfile
                : 'flat',
            updatedAt: Date.now(),
          });
        }
        if (valid.length === 0) {
          return { imported: 0, error: 'No valid SONYRA EQ presets found in file.' };
        }
        setCustomPresets((prev) => [...valid, ...prev]);
        showToast(`Imported ${valid.length} custom EQ ${valid.length === 1 ? 'preset' : 'presets'}.`);
        return { imported: valid.length };
      } catch {
        return { imported: 0, error: 'Invalid JSON preset file.' };
      }
    },
    [showToast]
  );

  // Preferences & Navigation helpers
  const updatePreferences = useCallback((patch: Partial<AppPreferences>) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
  }, []);

  const setThemeId = useCallback((id: ThemeId) => {
    setPreferences((prev) => ({ ...prev, themeId: id }));
  }, []);

  const setAppearanceMode = useCallback((mode: AppearanceMode) => {
    setPreferences((prev) => ({ ...prev, appearanceMode: mode }));
  }, []);

  const openVideoPlayer = useCallback((videoId: string) => {
    // Pause music cleanly before opening video player
    audioRef.current?.pause();
    setNowPlayingOpen(false);
    setActiveVideoId(videoId);
  }, []);

  const closeVideoPlayer = useCallback(() => {
    setActiveVideoId(null);
  }, []);

  const toggleShuffle = useCallback(() => setShuffle((s) => !s), []);
  const cycleRepeat = useCallback(() => {
    setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'));
  }, []);

  const value: MediaAppContextValue = {
    isHydrated,
    activeTab,
    setActiveTab,
    isNowPlayingOpen,
    setNowPlayingOpen,
    activeVideoId,
    openVideoPlayer,
    closeVideoPlayer,
    preferences,
    isDark,
    updatePreferences,
    setThemeId,
    setAppearanceMode,
    tracks,
    videos,
    isImporting,
    importAudioFiles,
    importVideoFiles,
    removeTrack,
    removeVideo,
    rescanAndVerifyLibrary,
    updateVideoProgress,
    addSubtitleToVideo,
    updateTrackLyrics,
    importLrcForTrack,
    playlists,
    favoriteIds,
    history,
    toggleFavorite,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addItemToPlaylist,
    removeItemFromPlaylist,
    reorderPlaylistItem,
    clearHistory,
    activeMediaType,
    activeTrack,
    activeVideoAudioItem,
    isPlaying,
    currentTime,
    duration,
    volume,
    queueIds,
    videoQueueIds,
    shuffle,
    repeat,
    playTrack,
    playQueue,
    startVideoAudioOnly,
    pauseAudioPlayback,
    togglePlayPause,
    playNext,
    playPrevious,
    seekTo,
    setVolume,
    toggleShuffle,
    cycleRepeat,
    addToQueue,
    playNextInQueue,
    removeFromQueue,
    moveQueueItem,
    setVideoQueueIds,
    sleepTimerRemainingSec,
    setSleepTimerMinutes,
    cancelSleepTimer,
    eqState,
    customPresets,
    allPresets,
    toggleEqEnabled,
    setBandCount,
    setBandGain,
    setPreampDb,
    setBassBoostDb,
    setTrebleDb,
    setVirtualizer,
    setHeadphoneProfile,
    applyPreset,
    resetEqToFlat,
    saveCustomPreset,
    updateCustomPreset,
    duplicatePreset,
    renameCustomPreset,
    deleteCustomPreset,
    toggleQuickAccessPreset,
    exportPresetsJson,
    importPresetsJson,
    toastMessage,
    showToast,
  };

  return <MediaAppContext.Provider value={value}>{children}</MediaAppContext.Provider>;
};

export function useMediaApp(): MediaAppContextValue {
  const ctx = useContext(MediaAppContext);
  if (!ctx) throw new Error('useMediaApp must be used inside MediaAppProvider');
  return ctx;
}
