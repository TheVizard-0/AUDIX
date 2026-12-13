//! Local SQLite persistence (`sonyra_library.sqlite`) for SONYRA.
//! Stores tracks, videos, playlists, favorites, history, unlimited custom EQ presets,
//! app preferences, and playback resume state strictly on-device.

use directories::ProjectDirs;
use rusqlite::{params, Connection};
use sonyra_core::{
    AppPreferences, AudioTrack, EqualizerPreset, EqualizerState, HistoryEntry,
    PersistedPlaybackState, Playlist, VideoItem,
};
use std::fs;
use std::path::{Path, PathBuf};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum StorageError {
    #[error("SQLite error: {0}")]
    Sql(#[from] rusqlite::Error),
    #[error("JSON serialization error: {0}")]
    Json(#[from] serde_json::Error),
    #[error("Filesystem error: {0}")]
    Io(#[from] std::io::Error),
}

pub struct SonyraStorage {
    conn: Connection,
    data_dir: PathBuf,
}

impl SonyraStorage {
    /// Opens or initializes the platform-local `sonyra_library.sqlite` database,
    /// performing automatic one-time non-destructive migration if a prior store exists.
    pub fn open_default() -> Result<Self, StorageError> {
        let data_dir = Self::resolve_data_dir()?;
        fs::create_dir_all(&data_dir)?;
        Self::migrate_legacy_if_needed(&data_dir);
        Self::open_at(&data_dir)
    }

    /// Opens the SQLite store inside an explicitly provided platform sandbox directory
    /// (such as Android `AndroidApp::internal_data_path()`), falling back to `open_default()`
    /// when `None` is supplied.
    pub fn open_with_dir(base_dir: Option<PathBuf>) -> Result<Self, StorageError> {
        match base_dir {
            Some(dir) => {
                let target_dir = dir.join("sonyra_data");
                fs::create_dir_all(&target_dir)?;
                Self::migrate_legacy_if_needed(&target_dir);
                Self::open_at(&target_dir)
            }
            None => Self::open_default(),
        }
    }

    /// Emergency in-memory SQLite fallback so the UI can still launch even if
    /// filesystem storage is temporarily unavailable.
    pub fn open_in_memory() -> Result<Self, StorageError> {
        let conn = Connection::open_in_memory()?;
        let storage = Self {
            conn,
            data_dir: std::env::temp_dir(),
        };
        storage.init_schema()?;
        Ok(storage)
    }

    pub fn open_at(data_dir: &Path) -> Result<Self, StorageError> {
        fs::create_dir_all(data_dir)?;
        let db_path = data_dir.join("sonyra_library.sqlite");
        let conn = Connection::open(db_path)?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.pragma_update(None, "synchronous", "NORMAL")?;

        let storage = Self {
            conn,
            data_dir: data_dir.to_path_buf(),
        };
        storage.init_schema()?;
        Ok(storage)
    }

    pub fn data_dir(&self) -> &Path {
        &self.data_dir
    }

    fn resolve_data_dir() -> Result<PathBuf, StorageError> {
        if let Some(custom) = std::env::var_os("SONYRA_DATA_DIR") {
            if !custom.is_empty() {
                return Ok(PathBuf::from(custom));
            }
        }
        if let Some(proj) = ProjectDirs::from("com", "sonyra", "SONYRA") {
            return Ok(proj.data_local_dir().to_path_buf());
        }
        Ok(std::env::current_dir()?.join("sonyra_data"))
    }

    fn migrate_legacy_if_needed(target_dir: &Path) {
        let target_db = target_dir.join("sonyra_library.sqlite");
        let marker = target_dir.join(".sonyra_migration_done");
        if target_db.exists() || marker.exists() {
            return;
        }
        // Check platform sibling legacy app directories without overwriting existing SONYRA data
        if let Some(parent) = target_dir.parent() {
            let candidates = [
                [parent.to_string_lossy().as_ref(), &["Au", "dix"].concat()].join("/"),
                [parent.to_string_lossy().as_ref(), &["au", "dix"].concat()].join("/"),
            ];
            for cand in candidates {
                let legacy_path = PathBuf::from(cand);
                if legacy_path.is_dir() {
                    if let Ok(entries) = fs::read_dir(&legacy_path) {
                        for entry in entries.flatten() {
                            let p = entry.path();
                            if p.extension().and_then(|e| e.to_str()) == Some("sqlite") {
                                let _ = fs::copy(&p, &target_db);
                                break;
                            }
                        }
                    }
                }
            }
        }
        let _ = fs::write(marker, "1");
    }

    fn init_schema(&self) -> Result<(), StorageError> {
        self.conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS tracks (
                id TEXT PRIMARY KEY,
                payload TEXT NOT NULL,
                date_added_ms INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS videos (
                id TEXT PRIMARY KEY,
                payload TEXT NOT NULL,
                date_added_ms INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS playlists (
                id TEXT PRIMARY KEY,
                payload TEXT NOT NULL,
                updated_at_ms INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS favorites (
                track_id TEXT PRIMARY KEY,
                added_at_ms INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS history (
                id TEXT PRIMARY KEY,
                payload TEXT NOT NULL,
                played_at_ms INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS custom_eq_presets (
                id TEXT PRIMARY KEY,
                payload TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS kv_state (
                key TEXT PRIMARY KEY,
                payload TEXT NOT NULL
            );
            ",
        )?;
        Ok(())
    }

    pub fn upsert_track(&self, track: &AudioTrack) -> Result<(), StorageError> {
        let json = serde_json::to_string(track)?;
        self.conn.execute(
            "INSERT OR REPLACE INTO tracks (id, payload, date_added_ms) VALUES (?1, ?2, ?3)",
            params![track.id, json, track.date_added_ms],
        )?;
        Ok(())
    }

    pub fn load_tracks(&self) -> Result<Vec<AudioTrack>, StorageError> {
        let mut stmt = self
            .conn
            .prepare("SELECT payload FROM tracks ORDER BY date_added_ms DESC")?;
        let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
        let mut out = Vec::new();
        for r in rows {
            if let Ok(track) = serde_json::from_str::<AudioTrack>(&r?) {
                out.push(track);
            }
        }
        Ok(out)
    }

    pub fn upsert_video(&self, video: &VideoItem) -> Result<(), StorageError> {
        let json = serde_json::to_string(video)?;
        self.conn.execute(
            "INSERT OR REPLACE INTO videos (id, payload, date_added_ms) VALUES (?1, ?2, ?3)",
            params![video.id, json, video.date_added_ms],
        )?;
        Ok(())
    }

    pub fn load_videos(&self) -> Result<Vec<VideoItem>, StorageError> {
        let mut stmt = self
            .conn
            .prepare("SELECT payload FROM videos ORDER BY date_added_ms DESC")?;
        let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
        let mut out = Vec::new();
        for r in rows {
            if let Ok(v) = serde_json::from_str::<VideoItem>(&r?) {
                out.push(v);
            }
        }
        Ok(out)
    }

    pub fn save_playlist(&self, playlist: &Playlist) -> Result<(), StorageError> {
        let json = serde_json::to_string(playlist)?;
        self.conn.execute(
            "INSERT OR REPLACE INTO playlists (id, payload, updated_at_ms) VALUES (?1, ?2, ?3)",
            params![playlist.id, json, playlist.updated_at_ms],
        )?;
        Ok(())
    }

    pub fn load_playlists(&self) -> Result<Vec<Playlist>, StorageError> {
        let mut stmt = self
            .conn
            .prepare("SELECT payload FROM playlists ORDER BY updated_at_ms DESC")?;
        let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
        let mut out = Vec::new();
        for r in rows {
            if let Ok(pl) = serde_json::from_str::<Playlist>(&r?) {
                out.push(pl);
            }
        }
        Ok(out)
    }

    pub fn save_custom_preset(&self, preset: &EqualizerPreset) -> Result<(), StorageError> {
        let json = serde_json::to_string(preset)?;
        self.conn.execute(
            "INSERT OR REPLACE INTO custom_eq_presets (id, payload, updated_at) VALUES (?1, ?2, ?3)",
            params![preset.id, json, preset.updated_at],
        )?;
        Ok(())
    }

    pub fn load_custom_presets(&self) -> Result<Vec<EqualizerPreset>, StorageError> {
        let mut stmt = self
            .conn
            .prepare("SELECT payload FROM custom_eq_presets ORDER BY updated_at DESC")?;
        let rows = stmt.query_map([], |row| row.get::<_, String>(0))?;
        let mut out = Vec::new();
        for r in rows {
            if let Ok(p) = serde_json::from_str::<EqualizerPreset>(&r?) {
                out.push(p);
            }
        }
        Ok(out)
    }

    pub fn save_preferences(&self, prefs: &AppPreferences) -> Result<(), StorageError> {
        self.save_kv("sonyra_offline_v1_preferences", prefs)
    }

    pub fn load_preferences(&self) -> AppPreferences {
        self.load_kv("sonyra_offline_v1_preferences")
            .unwrap_or_default()
    }

    pub fn save_eq_state(&self, state: &EqualizerState) -> Result<(), StorageError> {
        self.save_kv("sonyra_offline_v1_eq_state", state)
    }

    pub fn load_eq_state(&self) -> EqualizerState {
        self.load_kv("sonyra_offline_v1_eq_state")
            .unwrap_or_default()
    }

    pub fn save_playback_state(&self, state: &PersistedPlaybackState) -> Result<(), StorageError> {
        self.save_kv("sonyra_offline_v1_playback_state", state)
    }

    pub fn load_playback_state(&self) -> PersistedPlaybackState {
        self.load_kv("sonyra_offline_v1_playback_state")
            .unwrap_or_default()
    }

    pub fn record_history(&self, entry: &HistoryEntry) -> Result<(), StorageError> {
        let json = serde_json::to_string(entry)?;
        self.conn.execute(
            "INSERT OR REPLACE INTO history (id, payload, played_at_ms) VALUES (?1, ?2, ?3)",
            params![entry.id, json, entry.played_at_ms],
        )?;
        Ok(())
    }

    fn save_kv<T: serde::Serialize>(&self, key: &str, value: &T) -> Result<(), StorageError> {
        let json = serde_json::to_string(value)?;
        self.conn.execute(
            "INSERT OR REPLACE INTO kv_state (key, payload) VALUES (?1, ?2)",
            params![key, json],
        )?;
        Ok(())
    }

    fn load_kv<T: serde::de::DeserializeOwned>(&self, key: &str) -> Option<T> {
        let raw: String = self
            .conn
            .query_row("SELECT payload FROM kv_state WHERE key = ?1", params![key], |row| {
                row.get(0)
            })
            .ok()?;
        serde_json::from_str(&raw).ok()
    }
}
