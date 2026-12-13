use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubtitleCue {
    pub id: u32,
    pub start_sec: f64,
    pub end_sec: f64,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubtitleTrack {
    pub id: String,
    pub label: String,
    pub language: String,
    pub cues: Vec<SubtitleCue>,
}

fn parse_timestamp(raw: &str) -> f64 {
    let clean = raw.trim().replace(',', ".");
    let parts: Vec<&str> = clean.split(':').collect();
    match parts.as_slice() {
        [h, m, s] => {
            h.parse::<f64>().unwrap_or(0.0) * 3600.0
                + m.parse::<f64>().unwrap_or(0.0) * 60.0
                + s.parse::<f64>().unwrap_or(0.0)
        }
        [m, s] => m.parse::<f64>().unwrap_or(0.0) * 60.0 + s.parse::<f64>().unwrap_or(0.0),
        _ => 0.0,
    }
}

/// Parses offline `.srt` and `.vtt` subtitle files into sorted cues.
pub fn parse_subtitle_file(content: &str) -> Vec<SubtitleCue> {
    let normalized = content
        .replace("\r\n", "\n")
        .replace('\r', "\n");
    let stripped = normalized
        .strip_prefix("WEBVTT")
        .unwrap_or(&normalized);

    let mut cues = Vec::new();
    let mut next_id = 1u32;

    for block in stripped.split("\n\n") {
        let lines: Vec<&str> = block.lines().map(|l| l.trim()).filter(|l| !l.is_empty()).collect();
        if lines.len() < 2 {
            continue;
        }
        let Some(time_idx) = lines.iter().position(|l| l.contains("-->")) else {
            continue;
        };
        let Some((start_raw, end_raw)) = lines[time_idx].split_once("-->") else {
            continue;
        };
        let start_sec = parse_timestamp(start_raw);
        let end_sec = parse_timestamp(end_raw.split_whitespace().next().unwrap_or(""));
        let text = lines[time_idx + 1..].join("\n");
        if !text.is_empty() && end_sec > start_sec {
            cues.push(SubtitleCue {
                id: next_id,
                start_sec,
                end_sec,
                text,
            });
            next_id += 1;
        }
    }

    cues.sort_by(|a, b| a.start_sec.total_cmp(&b.start_sec));
    cues
}

pub fn find_active_subtitle_cue<'a>(
    cues: &'a [SubtitleCue],
    current_time_sec: f64,
    sync_offset_sec: f64,
) -> Option<&'a SubtitleCue> {
    if cues.is_empty() {
        return None;
    }
    let t = current_time_sec + sync_offset_sec;
    let mut lo = 0usize;
    let mut hi = cues.len() - 1;
    while lo <= hi {
        let mid = (lo + hi) / 2;
        let cue = &cues[mid];
        if t >= cue.start_sec && t <= cue.end_sec {
            return Some(cue);
        }
        if t < cue.start_sec {
            if mid == 0 {
                break;
            }
            hi = mid - 1;
        } else {
            lo = mid + 1;
        }
    }
    None
}
