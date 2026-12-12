import type {
  AppPreferences,
  AudioTrack,
  EqualizerPreset,
  EqualizerState,
  HistoryEntry,
  PersistedPlaybackState,
  Playlist,
  VideoItem,
} from '../types/media';

const DB_NAME = 'MyMusicOfflineDB';
const DB_VERSION = 1;
const BLOB_STORE = 'mediaBlobs';
const STATE_STORE = 'appState';

const LS_PREFIX = 'my_music_offline_v1_';

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(BLOB_STORE)) {
          db.createObjectStore(BLOB_STORE);
        }
        if (!db.objectStoreNames.contains(STATE_STORE)) {
          db.createObjectStore(STATE_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveMediaBlob(id: string, blob: Blob): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(BLOB_STORE, 'readwrite');
      tx.objectStore(BLOB_STORE).put(blob, id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function getMediaBlob(id: string): Promise<Blob | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(BLOB_STORE, 'readonly');
      const req = tx.objectStore(BLOB_STORE).get(id);
      req.onsuccess = () => resolve((req.result as Blob) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteMediaBlob(id: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(BLOB_STORE, 'readwrite');
      tx.objectStore(BLOB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function saveJsonState<T>(key: string, value: T): Promise<void> {
  try {
    localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
  } catch {
    // Quota fallback handled by IndexedDB below
  }
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STATE_STORE, 'readwrite');
      tx.objectStore(STATE_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadJsonState<T>(key: string, fallback: T): Promise<T> {
  const db = await openDb();
  if (db) {
    const idbVal = await new Promise<T | undefined>((resolve) => {
      try {
        const tx = db.transaction(STATE_STORE, 'readonly');
        const req = tx.objectStore(STATE_STORE).get(key);
        req.onsuccess = () => resolve(req.result as T | undefined);
        req.onerror = () => resolve(undefined);
      } catch {
        resolve(undefined);
      }
    });
    if (idbVal !== undefined) return idbVal;
  }

  try {
    const raw = localStorage.getItem(LS_PREFIX + key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    // Ignore parse error
  }
  return fallback;
}

export function loadSyncPreference<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(LS_PREFIX + key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    // Ignore
  }
  return fallback;
}

export interface OfflinePersistedBundle {
  tracks: AudioTrack[];
  videos: VideoItem[];
  playlists: Playlist[];
  favorites: string[];
  history: HistoryEntry[];
  customEqPresets: EqualizerPreset[];
  eqState: EqualizerState;
  preferences: AppPreferences;
  playbackState: PersistedPlaybackState;
}

export const STORAGE_KEYS = {
  tracks: 'tracks_meta',
  videos: 'videos_meta',
  playlists: 'playlists',
  favorites: 'favorites',
  history: 'history',
  customEqPresets: 'custom_eq_presets',
  eqState: 'eq_state',
  preferences: 'preferences',
  playbackState: 'playback_state',
} as const;
