pub mod lyrics;
pub mod models;
pub mod presets;
pub mod subtitles;
pub mod themes;

pub use lyrics::{find_active_lyric_index, format_lyrics_to_lrc, parse_lrc_lyrics, LyricLine};
pub use models::*;
pub use presets::{
    builtin_presets, export_presets_json, import_presets_json, BandCount, EqualizerPreset,
    EqualizerState, HeadphoneProfile, PresetArchive, EQ_FREQUENCIES_10, EQ_FREQUENCIES_15,
    EQ_FREQUENCIES_31, MAX_QUICK_ACCESS_PRESETS,
};
pub use subtitles::{find_active_subtitle_cue, parse_subtitle_file, SubtitleCue, SubtitleTrack};
pub use themes::{all_themes, resolve_palette, AppearanceMode, ThemeDefinition, ThemeId, ThemePalette};
