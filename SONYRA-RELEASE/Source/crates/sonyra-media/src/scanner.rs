//! Offline recursive local music and video folder scanner.
//! Uses `lofty` to read ID3v2, Vorbis, FLAC, and MP4 embedded metadata, artwork, and lyrics.

use lofty::prelude::*;
use lofty::probe::Probe;
use lofty::tag::ItemKey;
use sonyra_core::{parse_lrc_lyrics, AudioTrack, VideoItem};
use std::fs;
use std::path::Path;
use walkdir::WalkDir;

const AUDIO_EXTENSIONS: &[&str] = &["mp3", "flac", "wav", "aac", "m4a", "ogg", "opus", "aiff"];
const VIDEO_EXTENSIONS: &[&str] = &["mp4", "mkv", "webm", "mov", "m4v", "avi"];

pub fn scan_audio_folder(root: &Path, artwork_cache_dir: &Path) -> Vec<AudioTrack> {
    let _ = fs::create_dir_all(artwork_cache_dir);
    let mut tracks = Vec::new();

    for entry in WalkDir::new(root).follow_links(false).into_iter().flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|s| s.to_ascii_lowercase())
            .unwrap_or_default();
        if !AUDIO_EXTENSIONS.contains(&ext.as_str()) {
            continue;
        }

        let file_stem = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("Untitled")
            .to_string();
        let folder = path
            .parent()
            .and_then(|p| p.file_name())
            .and_then(|s| s.to_str())
            .unwrap_or("Local Music")
            .to_string();
        let size_bytes = fs::metadata(path).map(|m| m.len()).unwrap_or(0);
        let id = format!("track-{}", uuid::Uuid::new_v4());

        let mut title = file_stem;
        let mut artist = "Unknown Artist".to_string();
        let mut album = "Local Library".to_string();
        let mut duration_sec = 0.0f64;
        let mut bitrate_kbps = 320u32;
        let mut sample_rate_hz = 44_100u32;
        let mut year = None;
        let mut genre = None;
        let mut artwork_cache_path = None;
        let mut lyrics = Vec::new();

        if let Ok(tagged) = Probe::open(path).and_then(|p| p.read()) {
            let props = tagged.properties();
            duration_sec = props.duration().as_secs_f64();
            bitrate_kbps = props.audio_bitrate().unwrap_or(320);
            sample_rate_hz = props.sample_rate().unwrap_or(44_100);

            if let Some(tag) = tagged.primary_tag().or_else(|| tagged.first_tag()) {
                if let Some(t) = tag.title() {
                    title = t.to_string();
                }
                if let Some(a) = tag.artist() {
                    artist = a.to_string();
                }
                if let Some(al) = tag.album() {
                    album = al.to_string();
                }
                year = tag.year().map(|y| y.to_string());
                genre = tag.genre().map(|g| g.to_string());

                if let Some(pic) = tag.pictures().first() {
                    let art_file = artwork_cache_dir.join(format!("{}.img", id));
                    if fs::write(&art_file, pic.data()).is_ok() {
                        artwork_cache_path = Some(art_file.to_string_lossy().to_string());
                    }
                }

                if let Some(raw_lyrics) = tag.get_string(&ItemKey::Lyrics) {
                    lyrics = parse_lrc_lyrics(raw_lyrics, duration_sec.max(180.0));
                }
            }
        }

        // Check sidecar `.lrc` file next to the audio file (100% offline)
        if lyrics.is_empty() {
            let lrc_path = path.with_extension("lrc");
            if let Ok(raw_lrc) = fs::read_to_string(&lrc_path) {
                lyrics = parse_lrc_lyrics(&raw_lrc, duration_sec.max(180.0));
            }
        }

        tracks.push(AudioTrack {
            id,
            path: path.to_string_lossy().to_string(),
            title,
            artist,
            album,
            folder,
            duration_sec,
            format: ext.to_uppercase(),
            bitrate_kbps,
            sample_rate_hz,
            year,
            genre,
            artwork_cache_path,
            lyrics,
            date_added_ms: chrono::Utc::now().timestamp_millis(),
            size_bytes,
        });
    }

    tracks
}

pub fn scan_video_folder(root: &Path) -> Vec<VideoItem> {
    let mut videos = Vec::new();
    for entry in WalkDir::new(root).follow_links(false).into_iter().flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .map(|s| s.to_ascii_lowercase())
            .unwrap_or_default();
        if !VIDEO_EXTENSIONS.contains(&ext.as_str()) {
            continue;
        }

        let title = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("Untitled Video")
            .replace(['_', '-'], " ");
        let folder = path
            .parent()
            .and_then(|p| p.file_name())
            .and_then(|s| s.to_str())
            .unwrap_or("Local Videos")
            .to_string();
        let size_bytes = fs::metadata(path).map(|m| m.len()).unwrap_or(0);

        videos.push(VideoItem {
            id: format!("video-{}", uuid::Uuid::new_v4()),
            path: path.to_string_lossy().to_string(),
            title,
            folder,
            duration_sec: 0.0,
            width: 1920,
            height: 1080,
            fps: 30.0,
            format: ext.to_uppercase(),
            size_bytes,
            thumbnail_cache_path: None,
            last_position_sec: 0.0,
            date_added_ms: chrono::Utc::now().timestamp_millis(),
            subtitles: Vec::new(),
            audio_track_labels: vec!["Default Audio Track".to_string()],
        });
    }
    videos
}
