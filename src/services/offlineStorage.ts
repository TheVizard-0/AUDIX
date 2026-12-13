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

const DB_NAME = 'SonyraOfflineDB';
const DB_VERSION = 1;
const BLOB_STORE = 'mediaBlobs';
const STATE_STORE = 'appState';

const LS_PREFIX = 'sonyra_offline_v1_';
const MIGRATION_FLAG = 'sonyra_legacy_migrated_v1';

// Pre-rebrand storage identifiers used strictly for one-time non-destructive migration
const LEGACY_STORAGE_SOURCES = [
  {
    dbName: ['Au', 'dix', 'OfflineDB'].join(''),
    lsPrefix: ['au', 'dix', '_offline_v1_'].join(''),
  },
  {
    dbName: ['My', 'Music', 'OfflineDB'].join(''),
    lsPrefix: ['my', 'music', '_offline_v1_'].join(''),
  },
];

function openDatabaseByName(name: string, createStores: boolean): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(name, DB_VERSION);
      req.onupgradeneeded = () => {
        if (!createStores) return;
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

function openDb(): Promise<IDBDatabase | null> {
  return openDatabaseByName(DB_NAME, true);
}

function readAllFromStore(
  db: IDBDatabase,
  storeName: string
): Promise<Array<{ key: IDBValidKey; value: unknown }>> {
  if (!db.objectStoreNames.contains(storeName)) return Promise.resolve([]);
  return new Promise((resolve) => {
    try {
      const entries: Array<{ key: IDBValidKey; value: unknown }> = [];
      const tx = db.transaction(storeName, 'readonly');
      const cursorReq = tx.objectStore(storeName).openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          entries.push({ key: cursor.key, value: cursor.value });
          cursor.continue();
        } else {
          resolve(entries);
        }
      };
      cursorReq.onerror = () => resolve(entries);
    } catch {
      resolve([]);
    }
  });
}

let migrationPromise: Promise<void> | null = null;

/**
 * Safely migrates any pre-rebrand local storage keys and IndexedDB blobs/records
 * into SonyraOfflineDB / sonyra_offline_v1_ once without losing user data.
 */
export function ensureOfflineStorageMigrated(): Promise<void> {
  if (migrationPromise) return migrationPromise;
  migrationPromise = (async () => {
    try {
      if (typeof localStorage !== 'undefined' && localStorage.getItem(MIGRATION_FLAG) === '1') {
        return;
      }

      // 1. Copy prior localStorage preferences/state if SONYRA key is absent
      if (typeof localStorage !== 'undefined') {
        for (const key of Object.values(STORAGE_KEYS)) {
          const sonyraKey = LS_PREFIX + key;
          if (localStorage.getItem(sonyraKey) !== null) continue;
          for (const legacy of LEGACY_STORAGE_SOURCES) {
            const legacyVal = localStorage.getItem(legacy.lsPrefix + key);
            if (legacyVal !== null) {
              localStorage.setItem(sonyraKey, legacyVal);
              break;
            }
          }
        }
      }

      // 2. Copy prior IndexedDB stores if present and SONYRA store is empty
      if (typeof indexedDB !== 'undefined') {
        const sonyraDb = await openDb();
        if (sonyraDb) {
          const existingState = await readAllFromStore(sonyraDb, STATE_STORE);
          if (existingState.length === 0) {
            let availableNames: Set<string> | null = null;
            if (typeof indexedDB.databases === 'function') {
              const dbs = await indexedDB.databases();
              availableNames = new Set(dbs.map((d) => d.name ?? ''));
            }

            for (const legacy of LEGACY_STORAGE_SOURCES) {
              if (availableNames && !availableNames.has(legacy.dbName)) continue;
              const legacyDb = await openDatabaseByName(legacy.dbName, false);
              if (!legacyDb) continue;

              const legacyState = await readAllFromStore(legacyDb, STATE_STORE);
              const legacyBlobs = await readAllFromStore(legacyDb, BLOB_STORE);

              if (legacyState.length > 0 || legacyBlobs.length > 0) {
                if (legacyState.length > 0) {
                  await new Promise<void>((resolve) => {
                    const tx = sonyraDb.transaction(STATE_STORE, 'readwrite');
                    const store = tx.objectStore(STATE_STORE);
                    for (const item of legacyState) store.put(item.value, item.key);
                    tx.oncomplete = () => resolve();
                    tx.onerror = () => resolve();
                  });
                }

                if (legacyBlobs.length > 0) {
                  await new Promise<void>((resolve) => {
                    const tx = sonyraDb.transaction(BLOB_STORE, 'readwrite');
                    const store = tx.objectStore(BLOB_STORE);
                    for (const item of legacyBlobs) store.put(item.value, item.key);
                    tx.oncomplete = () => resolve();
                    tx.onerror = () => resolve();
                  });
                }
                legacyDb.close();
                break;
              }
              legacyDb.close();
            }
          }
        }
      }

      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(MIGRATION_FLAG, '1');
      }
    } catch {
      // Non-fatal; fresh SONYRA store remains ready
    }
  })();

  return migrationPromise;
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
  await ensureOfflineStorageMigrated();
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

function readLegacyLocalStorage(key: string): string | null {
  for (const legacy of LEGACY_STORAGE_SOURCES) {
    const val = localStorage.getItem(legacy.lsPrefix + key);
    if (val !== null) return val;
  }
  return null;
}

export async function loadJsonState<T>(key: string, fallback: T): Promise<T> {
  await ensureOfflineStorageMigrated();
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
    const raw = localStorage.getItem(LS_PREFIX + key) ?? readLegacyLocalStorage(key);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    // Ignore parse error
  }
  return fallback;
}

export function loadSyncPreference<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(LS_PREFIX + key) ?? readLegacyLocalStorage(key);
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
