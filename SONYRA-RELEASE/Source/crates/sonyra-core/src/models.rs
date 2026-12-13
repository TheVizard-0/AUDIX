use serde::{Deserialize, Serialize};
use crate::lyrics::LyricLine;
use crate::subtitles::SubtitleTrack;
use crate::themes::{AppearanceMode, ThemeId};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum RepeatMode {
    Off,
    All,
    One,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum AspectRatioMode {
    Fit,
    Fill,
    Zoom,
    #[serde(rename = "16:9")]
    Wide16x9,
    #[serde(rename = "4:3")]
    Classic4x3,
    Stretch,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioTrack {
    pub id: String,
    pub path: String,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub folder: String,
    pub duration_sec: f64,
    pub format: String,
    pub bitrate_kbps: u32,
    pub sample_rate_hz: u32,
    pub year: Option<String>,
    pub genre: Option<String>,
    pub artwork_cache_path: Option<String>,
    pub lyrics: Vec<LyricLine>,
    pub date_added_ms: i64,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VideoItem {
    pub id: String,
    pub path: String,
    pub title: String,
    pub folder: String,
    pub duration_sec: f64,
    pub width: u32,
    pub height: u32,
    pub fps: f32,
    pub format: String,
    pub size_bytes: u64,
    pub thumbnail_cache_path: Option<String>,
    pub last_position_sec: f64,
    pub date_added_ms: i64,
    pub subtitles: Vec<SubtitleTrack>,
    pub audio_track_labels: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum MediaKind {
    Music,
    Video,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Playlist {
    pub id: String,
    pub name: String,
    pub media_kind: MediaKind,
    pub item_ids: Vec<String>,
    pub created_at_ms: i64,
    pub updated_at_ms: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HistoryEntry {
    pub id: String,
    pub media_id: String,
    pub media_kind: MediaKind,
    pub played_at_ms: i64,
    pub position_sec: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppPreferences {
    pub theme_id: ThemeId,
    pub appearance_mode: AppearanceMode,
    pub gapless_playback: bool,
    pub resume_on_restart: bool,
    pub rotate_album_art: bool,
    pub default_video_aspect: AspectRatioMode,
    pub subtitle_font_scale: f32,
    pub gesture_sensitivity: f32,
    pub auto_duck_on_interruption: bool,
}

impl Default for AppPreferences {
    fn default() -> Self {
        Self {
            theme_id: ThemeId::SoftNeumorphism,
            appearance_mode: AppearanceMode::System,
            gapless_playback: true,
            resume_on_restart: true,
            rotate_album_art: true,
            default_video_aspect: AspectRatioMode::Fit,
            subtitle_font_scale: 1.0,
            gesture_sensitivity: 1.0,
            auto_duck_on_interruption: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PersistedPlaybackState {
    pub active_track_id: Option<String>,
    pub position_sec: f64,
    pub queue_ids: Vec<String>,
    pub video_queue_ids: Vec<String>,
    pub shuffle: bool,
    pub repeat: RepeatMode,
    pub volume: f32,
}

impl Default for PersistedPlaybackState {
    fn default() -> Self {
        Self {
            active_track_id: None,
            position_sec: 0.0,
            queue_ids: Vec::new(),
            video_queue_ids: Vec::new(),
            shuffle: false,
            repeat: RepeatMode::All,
            volume: 0.9,
        }
    }
}
