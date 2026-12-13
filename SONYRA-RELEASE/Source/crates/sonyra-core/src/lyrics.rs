use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct LyricLine {
    pub time_sec: f64,
    pub text: String,
}

/// Parses standard timestamped `.lrc` lyrics (`[mm:ss.xx]` or `[mm:ss.xxx]`),
/// supporting multi-timestamp chorus lines and plain-text fallback spacing.
pub fn parse_lrc_lyrics(raw: &str, fallback_duration_sec: f64) -> Vec<LyricLine> {
    let mut parsed = Vec::new();

    for line in raw.replace("\r\n", "\n").replace('\r', "\n").lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }

        let mut timestamps = Vec::new();
        let mut cursor = trimmed;
        while cursor.starts_with('[') {
            if let Some(close_idx) = cursor.find(']') {
                let tag = &cursor[1..close_idx];
                if let Some(sec) = parse_lrc_tag(tag) {
                    timestamps.push(sec);
                }
                cursor = &cursor[close_idx + 1..];
            } else {
                break;
            }
        }

        let text = cursor.trim();
        if !timestamps.is_empty() && !text.is_empty() {
            for t in timestamps {
                parsed.push(LyricLine {
                    time_sec: (t * 100.0).round() / 100.0,
                    text: text.to_string(),
                });
            }
        }
    }

    if !parsed.is_empty() {
        parsed.sort_by(|a, b| a.time_sec.total_cmp(&b.time_sec));
        return parsed;
    }

    let plain: Vec<String> = raw
        .lines()
        .map(|l| l.trim())
        .filter(|l| !l.is_empty() && !(l.starts_with('[') && l.ends_with(']')))
        .map(|l| l.to_string())
        .collect();
    if plain.is_empty() {
        return Vec::new();
    }
    let step = (fallback_duration_sec.max(30.0) / plain.len() as f64).max(2.0);
    plain
        .into_iter()
        .enumerate()
        .map(|(i, text)| LyricLine {
            time_sec: ((i as f64 * step) * 100.0).round() / 100.0,
            text,
        })
        .collect()
}

fn parse_lrc_tag(tag: &str) -> Option<f64> {
    let (mins_s, rest) = tag.split_once(':')?;
    let mins: f64 = mins_s.parse().ok()?;
    let secs: f64 = rest.replace(',', ".").parse().ok()?;
    Some(mins * 60.0 + secs)
}

pub fn format_lyrics_to_lrc(lines: &[LyricLine]) -> String {
    lines
        .iter()
        .map(|line| {
            let total = line.time_sec.max(0.0);
            let mins = (total / 60.0).floor() as u32;
            let secs = (total % 60.0).floor() as u32;
            let hundredths = (((total - total.floor()) * 100.0).round() as u32) % 100;
            format!("[{:02}:{:02}.{:02}] {}", mins, secs, hundredths, line.text)
        })
        .collect::<Vec<_>>()
        .join("\n")
}

pub fn find_active_lyric_index(
    lines: &[LyricLine],
    current_time_sec: f64,
    sync_offset_sec: f64,
) -> Option<usize> {
    if lines.is_empty() {
        return None;
    }
    let t = current_time_sec + sync_offset_sec;
    if t < lines[0].time_sec {
        return None;
    }
    let mut lo = 0usize;
    let mut hi = lines.len() - 1;
    let mut ans = 0usize;
    while lo <= hi {
        let mid = (lo + hi) / 2;
        if lines[mid].time_sec <= t {
            ans = mid;
            lo = mid + 1;
        } else if mid == 0 {
            break;
        } else {
            hi = mid - 1;
        }
    }
    Some(ans)
}
