use serde::{Deserialize, Serialize};
use thiserror::Error;

pub const MAX_QUICK_ACCESS_PRESETS: usize = 15;

pub const EQ_FREQUENCIES_10: [f32; 10] = [
    31.0, 62.0, 125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0, 8000.0, 16000.0,
];

pub const EQ_FREQUENCIES_15: [f32; 15] = [
    25.0, 40.0, 63.0, 100.0, 160.0, 250.0, 400.0, 630.0, 1000.0, 1600.0, 2500.0, 4000.0, 6300.0,
    10000.0, 16000.0,
];

pub const EQ_FREQUENCIES_31: [f32; 31] = [
    20.0, 25.0, 31.5, 40.0, 50.0, 63.0, 80.0, 100.0, 125.0, 160.0, 200.0, 250.0, 315.0, 400.0,
    500.0, 630.0, 800.0, 1000.0, 1250.0, 1600.0, 2000.0, 2500.0, 3150.0, 4000.0, 5000.0, 6300.0,
    8000.0, 10000.0, 12500.0, 16000.0, 20000.0,
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum BandCount {
    Ten = 10,
    Fifteen = 15,
    ThirtyOne = 31,
}

impl BandCount {
    pub fn frequencies(self) -> &'static [f32] {
        match self {
            BandCount::Ten => &EQ_FREQUENCIES_10,
            BandCount::Fifteen => &EQ_FREQUENCIES_15,
            BandCount::ThirtyOne => &EQ_FREQUENCIES_31,
        }
    }

    pub fn from_usize(n: usize) -> Option<Self> {
        match n {
            10 => Some(BandCount::Ten),
            15 => Some(BandCount::Fifteen),
            31 => Some(BandCount::ThirtyOne),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum HeadphoneProfile {
    Flat,
    OpenBack,
    IemClarity,
    LateNight,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EqualizerPreset {
    pub id: String,
    pub name: String,
    pub is_built_in: bool,
    pub band_count: usize,
    pub gains: Vec<f32>,
    pub preamp_db: f32,
    pub bass_boost_db: f32,
    pub treble_db: f32,
    pub virtualizer: u8,
    pub headphone_profile: HeadphoneProfile,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EqualizerState {
    pub enabled: bool,
    pub band_count: usize,
    pub active_preset_id: Option<String>,
    pub gains: Vec<f32>,
    pub preamp_db: f32,
    pub bass_boost_db: f32,
    pub treble_db: f32,
    pub virtualizer: u8,
    pub headphone_profile: HeadphoneProfile,
    pub quick_access_ids: Vec<String>,
}

impl Default for EqualizerState {
    fn default() -> Self {
        let builtins = builtin_presets();
        Self {
            enabled: true,
            band_count: 10,
            active_preset_id: Some("builtin-normal".to_string()),
            gains: vec![0.0; 10],
            preamp_db: 0.0,
            bass_boost_db: 0.0,
            treble_db: 0.0,
            virtualizer: 0,
            headphone_profile: HeadphoneProfile::Flat,
            quick_access_ids: builtins.into_iter().map(|p| p.id).collect(),
        }
    }
}

/// Exactly 10 built-in presets mandated by the SONYRA specification.
pub fn builtin_presets() -> Vec<EqualizerPreset> {
    let defs: [(&str, &str, [f32; 10], f32, f32, f32, u8); 10] = [
        ("builtin-normal", "Normal", [0.0; 10], 0.0, 0.0, 0.0, 0),
        (
            "builtin-bass-boost",
            "Bass Boost",
            [6.0, 5.2, 4.0, 2.2, 0.5, 0.0, 0.0, 0.5, 1.0, 1.2],
            -1.5,
            3.5,
            0.0,
            10,
        ),
        (
            "builtin-pop",
            "Pop",
            [-1.0, 1.5, 3.5, 4.2, 2.8, 0.5, -0.8, 1.5, 2.8, 3.2],
            -0.5,
            1.0,
            1.2,
            15,
        ),
        (
            "builtin-rock",
            "Rock",
            [4.5, 3.5, 2.0, -0.5, -1.5, 0.5, 2.5, 4.0, 4.5, 3.5],
            -1.0,
            2.0,
            1.5,
            15,
        ),
        (
            "builtin-classical",
            "Classical",
            [3.2, 2.4, 1.5, 0.5, -0.5, -0.5, 0.8, 2.2, 3.4, 4.0],
            0.0,
            0.5,
            1.0,
            25,
        ),
        (
            "builtin-jazz",
            "Jazz",
            [2.8, 2.0, 1.2, 1.8, -1.2, -1.0, 0.5, 1.8, 2.6, 3.0],
            0.0,
            1.0,
            0.8,
            20,
        ),
        (
            "builtin-dance",
            "Dance",
            [5.5, 4.8, 2.5, 0.0, -0.5, 1.0, 2.8, 3.5, 4.2, 3.8],
            -1.5,
            3.0,
            1.5,
            25,
        ),
        (
            "builtin-vocal",
            "Vocal",
            [-2.5, -1.8, -0.8, 1.5, 3.8, 4.5, 3.2, 1.5, 0.5, -0.5],
            0.0,
            0.0,
            0.5,
            10,
        ),
        (
            "builtin-hip-hop",
            "Hip-Hop",
            [5.8, 5.0, 3.2, 1.0, -1.0, -0.5, 1.5, 2.5, 3.5, 2.8],
            -1.5,
            4.0,
            0.8,
            15,
        ),
        (
            "builtin-treble-boost",
            "Treble Boost",
            [0.0, 0.0, 0.0, 0.2, 0.8, 1.8, 3.5, 5.2, 6.2, 6.8],
            -1.0,
            0.0,
            3.5,
            10,
        ),
    ];

    defs.into_iter()
        .map(|(id, name, gains, preamp, bass, treble, virt)| EqualizerPreset {
            id: id.to_string(),
            name: name.to_string(),
            is_built_in: true,
            band_count: 10,
            gains: gains.to_vec(),
            preamp_db: preamp,
            bass_boost_db: bass,
            treble_db: treble,
            virtualizer: virt,
            headphone_profile: HeadphoneProfile::Flat,
            updated_at: 0,
        })
        .collect()
}

/// Resamples an EQ gain curve cleanly across 10, 15, or 31 ISO frequency bands in log-frequency space.
pub fn resample_curve(gains: &[f32], from: BandCount, to: BandCount) -> Vec<f32> {
    if from == to && gains.len() == to.frequencies().len() {
        return gains.to_vec();
    }
    let src_freqs = from.frequencies();
    let dst_freqs = to.frequencies();
    if gains.is_empty() {
        return vec![0.0; dst_freqs.len()];
    }

    dst_freqs
        .iter()
        .map(|&f| {
            let log_f = f.log10();
            if log_f <= src_freqs[0].log10() {
                return gains[0].clamp(-12.0, 12.0);
            }
            let last = src_freqs.len() - 1;
            if log_f >= src_freqs[last].log10() {
                return gains[last.min(gains.len() - 1)].clamp(-12.0, 12.0);
            }
            for i in 0..last {
                let f0 = src_freqs[i].log10();
                let f1 = src_freqs[i + 1].log10();
                if log_f >= f0 && log_f <= f1 {
                    let t = (log_f - f0) / (f1 - f0);
                    // Smoothstep Hermite interpolation for natural acoustic transitions
                    let s = t * t * (3.0 - 2.0 * t);
                    let g0 = *gains.get(i).unwrap_or(&0.0);
                    let g1 = *gains.get(i + 1).unwrap_or(&0.0);
                    return ((g0 + (g1 - g0) * s) * 10.0).round() / 10.0;
                }
            }
            0.0
        })
        .collect()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PresetArchive {
    pub app: String,
    pub schema_version: u32,
    pub exported_at: String,
    pub presets: Vec<EqualizerPreset>,
}

#[derive(Debug, Error)]
pub enum PresetError {
    #[error("Invalid JSON preset file: {0}")]
    InvalidJson(#[from] serde_json::Error),
    #[error("No valid SONYRA EQ presets found in file.")]
    EmptyArchive,
}

/// Exports custom presets to the official `.sonyra.json` portable archive format.
pub fn export_presets_json(presets: &[EqualizerPreset]) -> Result<String, PresetError> {
    let archive = PresetArchive {
        app: "SONYRA".to_string(),
        schema_version: 1,
        exported_at: chrono::Utc::now().to_rfc3339(),
        presets: presets.to_vec(),
    };
    Ok(serde_json::to_string_pretty(&archive)?)
}

/// Imports `.sonyra.json` archives as well as backward-compatible prior JSON preset exports.
pub fn import_presets_json(raw_json: &str) -> Result<Vec<EqualizerPreset>, PresetError> {
    let val: serde_json::Value = serde_json::from_str(raw_json)?;
    let arr = if let Some(list) = val.as_array() {
        list.clone()
    } else if let Some(list) = val.get("presets").and_then(|p| p.as_array()) {
        list.clone()
    } else {
        return Err(PresetError::EmptyArchive);
    };

    let mut imported = Vec::new();
    for item in arr {
        let Some(band_count) = item.get("bandCount").and_then(|v| v.as_u64()) else {
            continue;
        };
        let Some(bc) = BandCount::from_usize(band_count as usize) else {
            continue;
        };
        let Some(gains_arr) = item.get("gains").and_then(|v| v.as_array()) else {
            continue;
        };
        if gains_arr.len() != bc.frequencies().len() {
            continue;
        }
        let gains: Vec<f32> = gains_arr
            .iter()
            .map(|g| (g.as_f64().unwrap_or(0.0) as f32).clamp(-12.0, 12.0))
            .collect();
        let name = item
            .get("name")
            .and_then(|n| n.as_str())
            .unwrap_or("Imported Preset")
            .chars()
            .take(48)
            .collect();
        let preamp_db = (item.get("preampDb").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32)
            .clamp(-12.0, 12.0);
        let bass_boost_db = (item
            .get("bassBoostDb")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0) as f32)
            .clamp(0.0, 12.0);
        let treble_db = (item.get("trebleDb").and_then(|v| v.as_f64()).unwrap_or(0.0) as f32)
            .clamp(-6.0, 12.0);
        let virtualizer = (item
            .get("virtualizer")
            .and_then(|v| v.as_u64())
            .unwrap_or(0)
            .min(100)) as u8;
        let headphone_profile = match item.get("headphoneProfile").and_then(|v| v.as_str()) {
            Some("open-back") => HeadphoneProfile::OpenBack,
            Some("iem-clarity") => HeadphoneProfile::IemClarity,
            Some("late-night") => HeadphoneProfile::LateNight,
            _ => HeadphoneProfile::Flat,
        };

        imported.push(EqualizerPreset {
            id: format!("custom-eq-{}", uuid::Uuid::new_v4()),
            name,
            is_built_in: false,
            band_count: bc as usize,
            gains,
            preamp_db,
            bass_boost_db,
            treble_db,
            virtualizer,
            headphone_profile,
            updated_at: chrono::Utc::now().timestamp_millis(),
        });
    }

    if imported.is_empty() {
        return Err(PresetError::EmptyArchive);
    }
    Ok(imported)
}
