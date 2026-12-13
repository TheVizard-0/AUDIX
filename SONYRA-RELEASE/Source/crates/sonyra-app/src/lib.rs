use slint::{ComponentHandle, ModelRc, SharedString, VecModel};
use sonyra_core::{
    builtin_presets, export_presets_json, import_presets_json, AppearanceMode, BandCount, ThemeId,
};
use sonyra_media::{create_platform_video_backend, AudioEngine};
use sonyra_storage::SonyraStorage;
use std::cell::RefCell;
use std::rc::Rc;

slint::include_modules!();

pub fn run_sonyra_app() -> Result<(), slint::PlatformError> {
    let storage = SonyraStorage::open_default().expect("Failed to initialize SONYRA SQLite store");
    let prefs = storage.load_preferences();
    let eq_state = storage.load_eq_state();
    let custom_presets = storage.load_custom_presets().unwrap_or_default();
    let tracks = storage.load_tracks().unwrap_or_default();
    let videos = storage.load_videos().unwrap_or_default();

    let audio_engine = Rc::new(RefCell::new(AudioEngine::new()));
    audio_engine.borrow().apply_equalizer(&eq_state);

    let video_backend = create_platform_video_backend();
    let video_caps = video_backend.capabilities();

    let ui = SonyraWindow::new()?;

    // Sync initial theme & appearance state
    ui.set_theme_index(theme_id_to_index(prefs.theme_id));
    ui.set_appearance_mode(appearance_to_index(prefs.appearance_mode));
    ui.set_track_count(tracks.len() as i32);
    ui.set_video_count(videos.len() as i32);
    ui.set_video_backend_label(SharedString::from(video_caps.backend_name));

    // Sync Equalizer state
    ui.set_eq_enabled(eq_state.enabled);
    ui.set_eq_band_count(eq_state.band_count as i32);
    ui.set_eq_preamp(eq_state.preamp_db);
    ui.set_eq_bass_boost(eq_state.bass_boost_db);
    ui.set_eq_treble(eq_state.treble_db);
    ui.set_eq_virtualizer(eq_state.virtualizer as i32);

    let mut all_presets = builtin_presets();
    all_presets.extend(custom_presets);
    let preset_names: Vec<SharedString> = all_presets
        .iter()
        .take(sonyra_core::MAX_QUICK_ACCESS_PRESETS)
        .map(|p| SharedString::from(p.name.as_str()))
        .collect();
    ui.set_quick_preset_names(ModelRc::new(VecModel::from(preset_names)));

    let eq_state_cell = Rc::new(RefCell::new(eq_state));
    let storage_cell = Rc::new(RefCell::new(storage));

    // Transport callbacks (play/pause, previous, next)
    let tracks_cell = Rc::new(tracks);
    let current_index = Rc::new(RefCell::new(0usize));
    {
        let engine = Rc::clone(&audio_engine);
        let ui_weak = ui.as_weak();
        ui.on_toggle_play_pause(move || {
            let currently_playing = engine.borrow().status().is_playing;
            engine.borrow().set_playing(!currently_playing);
            if let Some(w) = ui_weak.upgrade() {
                w.set_is_playing(!currently_playing);
            }
        });
    }
    {
        let engine = Rc::clone(&audio_engine);
        let list = Rc::clone(&tracks_cell);
        let idx_ref = Rc::clone(&current_index);
        let ui_weak = ui.as_weak();
        ui.on_previous_track(move || {
            if list.is_empty() {
                return;
            }
            let mut idx = idx_ref.borrow_mut();
            *idx = if *idx == 0 { list.len() - 1 } else { *idx - 1 };
            let track = &list[*idx];
            if engine.borrow_mut().load_and_play(std::path::Path::new(&track.path)).is_ok() {
                if let Some(w) = ui_weak.upgrade() {
                    w.set_active_track_title(SharedString::from(track.title.as_str()));
                    w.set_active_track_subtitle(SharedString::from(track.artist.as_str()));
                    w.set_is_playing(true);
                }
            }
        });
    }
    {
        let engine = Rc::clone(&audio_engine);
        let list = Rc::clone(&tracks_cell);
        let idx_ref = Rc::clone(&current_index);
        let ui_weak = ui.as_weak();
        ui.on_next_track(move || {
            if list.is_empty() {
                return;
            }
            let mut idx = idx_ref.borrow_mut();
            *idx = (*idx + 1) % list.len();
            let track = &list[*idx];
            if engine.borrow_mut().load_and_play(std::path::Path::new(&track.path)).is_ok() {
                if let Some(w) = ui_weak.upgrade() {
                    w.set_active_track_title(SharedString::from(track.title.as_str()));
                    w.set_active_track_subtitle(SharedString::from(track.artist.as_str()));
                    w.set_is_playing(true);
                }
            }
        });
    }

    // Equalizer callbacks (10 / 15 / 31 bands)
    {
        let engine = Rc::clone(&audio_engine);
        let eq_ref = Rc::clone(&eq_state_cell);
        let store_ref = Rc::clone(&storage_cell);
        let ui_weak = ui.as_weak();
        ui.on_select_band_count(move |count| {
            let mut st = eq_ref.borrow_mut();
            let from = BandCount::from_usize(st.band_count).unwrap_or(BandCount::Ten);
            let to = BandCount::from_usize(count as usize).unwrap_or(BandCount::Ten);
            st.gains = sonyra_core::presets::resample_curve(&st.gains, from, to);
            st.band_count = to as usize;
            engine.borrow().apply_equalizer(&st);
            let _ = store_ref.borrow().save_eq_state(&st);
            if let Some(w) = ui_weak.upgrade() {
                w.set_eq_band_count(count);
            }
        });
    }

    {
        let engine = Rc::clone(&audio_engine);
        let eq_ref = Rc::clone(&eq_state_cell);
        let store_ref = Rc::clone(&storage_cell);
        ui.on_toggle_eq_enabled(move |enabled| {
            let mut st = eq_ref.borrow_mut();
            st.enabled = enabled;
            engine.borrow().apply_equalizer(&st);
            let _ = store_ref.borrow().save_eq_state(&st);
        });
    }

    // Portable `.sonyra.json` export handler
    {
        let store_ref = Rc::clone(&storage_cell);
        let ui_weak = ui.as_weak();
        ui.on_export_presets(move || {
            let store = store_ref.borrow();
            let custom = store.load_custom_presets().unwrap_or_default();
            if let Ok(json) = export_presets_json(&custom) {
                let out_path = store.data_dir().join("sonyra-presets-export.sonyra.json");
                let _ = std::fs::write(&out_path, json);
                if let Some(w) = ui_weak.upgrade() {
                    w.set_status_toast(SharedString::from(format!(
                        "Exported .sonyra.json to {}",
                        out_path.display()
                    )));
                }
            }
        });
    }

    // Portable `.sonyra.json` (and legacy JSON) import handler
    {
        let store_ref = Rc::clone(&storage_cell);
        let ui_weak = ui.as_weak();
        ui.on_import_presets_from_path(move |path_str| {
            if let Ok(raw) = std::fs::read_to_string(path_str.as_str()) {
                match import_presets_json(&raw) {
                    Ok(presets) => {
                        let store = store_ref.borrow();
                        for p in &presets {
                            let _ = store.save_custom_preset(p);
                        }
                        if let Some(w) = ui_weak.upgrade() {
                            w.set_status_toast(SharedString::from(format!(
                                "Imported {} EQ preset(s) into SONYRA.",
                                presets.len()
                            )));
                        }
                    }
                    Err(e) => {
                        if let Some(w) = ui_weak.upgrade() {
                            w.set_status_toast(SharedString::from(e.to_string()));
                        }
                    }
                }
            }
        });
    }

    // Theme switching callback
    {
        let store_ref = Rc::clone(&storage_cell);
        let ui_weak = ui.as_weak();
        ui.on_select_theme(move |theme_idx, mode_idx| {
            let store = store_ref.borrow();
            let mut p = store.load_preferences();
            p.theme_id = index_to_theme_id(theme_idx);
            p.appearance_mode = index_to_appearance(mode_idx);
            let _ = store.save_preferences(&p);
            if let Some(w) = ui_weak.upgrade() {
                w.set_theme_index(theme_idx);
                w.set_appearance_mode(mode_idx);
            }
        });
    }

    ui.run()
}

/// Android native entrypoint invoked by `android-activity` / Slint Android backend.
#[cfg(target_os = "android")]
#[no_mangle]
pub fn android_main(app: slint::android::AndroidApp) {
    slint::android::init(app).expect("Failed to initialize Slint Android backend");
    let _ = run_sonyra_app();
}

/// iOS C ABI entrypoint invoked by Swift `AppDelegate` / `SceneDelegate`.
#[cfg(target_os = "ios")]
#[no_mangle]
pub extern "C" fn sonyra_ios_start() {
    let _ = run_sonyra_app();
}

fn theme_id_to_index(id: ThemeId) -> i32 {
    match id {
        ThemeId::SoftNeumorphism => 0,
        ThemeId::RoyalPurple => 1,
        ThemeId::AmoledBlack => 2,
        ThemeId::RoseGold => 3,
        ThemeId::SkyBlue => 4,
        ThemeId::DualNeumorphism => 5,
        ThemeId::IvoryCream => 6,
    }
}

fn index_to_theme_id(idx: i32) -> ThemeId {
    match idx {
        1 => ThemeId::RoyalPurple,
        2 => ThemeId::AmoledBlack,
        3 => ThemeId::RoseGold,
        4 => ThemeId::SkyBlue,
        5 => ThemeId::DualNeumorphism,
        6 => ThemeId::IvoryCream,
        _ => ThemeId::SoftNeumorphism,
    }
}

fn appearance_to_index(mode: AppearanceMode) -> i32 {
    match mode {
        AppearanceMode::System => 0,
        AppearanceMode::Light => 1,
        AppearanceMode::Dark => 2,
    }
}

fn index_to_appearance(idx: i32) -> AppearanceMode {
    match idx {
        1 => AppearanceMode::Light,
        2 => AppearanceMode::Dark,
        _ => AppearanceMode::System,
    }
}
