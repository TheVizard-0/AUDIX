use slint::{ComponentHandle, ModelRc, SharedString, VecModel};
use sonyra_core::{
    builtin_presets, export_presets_json, import_presets_json, AppearanceMode, BandCount, ThemeId,
};
use sonyra_media::{create_platform_video_backend, AudioEngine};
use sonyra_storage::SonyraStorage;
use std::cell::RefCell;
use std::path::PathBuf;
use std::rc::Rc;

slint::include_modules!();

pub fn run_sonyra_app() -> Result<(), slint::PlatformError> {
    run_sonyra_app_with_data_dir(None)
}

pub fn run_sonyra_app_with_data_dir(
    data_dir: Option<PathBuf>,
) -> Result<(), slint::PlatformError> {
    let storage = match SonyraStorage::open_with_dir(data_dir) {
        Ok(store) => {
            platform_log_info(&format!(
                "SONYRA SQLite initialized at {}",
                store.data_dir().display()
            ));
            store
        }
        Err(err) => {
            platform_log_error(&format!(
                "SONYRA SQLite store init failed ({err}); falling back to in-memory database"
            ));
            SonyraStorage::open_in_memory()
                .expect("Failed to initialize in-memory SONYRA SQLite fallback")
        }
    };
    let prefs = storage.load_preferences();
    let eq_state = storage.load_eq_state();
    let custom_presets = storage.load_custom_presets().unwrap_or_default();
    let tracks = storage.load_tracks().unwrap_or_default();
    let videos = storage.load_videos().unwrap_or_default();

    let audio_engine = Rc::new(RefCell::new(AudioEngine::new()));
    audio_engine.borrow().apply_equalizer(&eq_state);

    let video_backend = create_platform_video_backend();
    let video_caps = video_backend.capabilities();

    platform_log_info("SONYRA creating SonyraWindow");
    let ui = SonyraWindow::new()?;
    platform_log_info("SONYRA SonyraWindow created successfully");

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

    platform_log_info("SONYRA entering Slint UI event loop");
    ui.run()
}

/// Explicitly link `android_activity` into the `sonyra_app` `cdylib` so its
/// `native-activity` glue (`ANativeActivity_onCreate`) is retained and exported
/// in `.dynsym` to bootstrap `android_main`.
#[cfg(target_os = "android")]
extern crate android_activity;

/// Android native entrypoint invoked by `android-activity` (`ANativeActivity_onCreate`)
/// and wired to the Slint Android backend.
#[cfg(target_os = "android")]
#[no_mangle]
pub fn android_main(app: slint::android::AndroidApp) {
    init_android_logger();

    std::panic::set_hook(Box::new(|panic_info| {
        platform_log_error(&format!("SONYRA Rust panic: {panic_info}"));
    }));

    let data_dir = app
        .internal_data_path()
        .or_else(|| app.external_data_path());

    match &data_dir {
        Some(dir) => platform_log_info(&format!(
            "SONYRA android_main starting with sandbox dir: {}",
            dir.display()
        )),
        None => platform_log_error(
            "SONYRA android_main: internal_data_path() and external_data_path() returned None",
        ),
    }

    platform_log_info("SONYRA initializing Slint Android backend");
    if let Err(err) = slint::android::init(app) {
        platform_log_error(&format!("Failed to initialize Slint Android backend: {err}"));
        return;
    }
    platform_log_info("SONYRA Slint Android backend initialized");

    match run_sonyra_app_with_data_dir(data_dir) {
        Ok(()) => platform_log_info("SONYRA Slint event loop exited cleanly"),
        Err(err) => platform_log_error(&format!("SONYRA Slint event loop failed: {err}")),
    }
}

#[cfg(target_os = "android")]
struct AndroidLogcatLogger;

#[cfg(target_os = "android")]
static ANDROID_LOGCAT_LOGGER: AndroidLogcatLogger = AndroidLogcatLogger;

#[cfg(target_os = "android")]
impl log::Log for AndroidLogcatLogger {
    fn enabled(&self, metadata: &log::Metadata) -> bool {
        metadata.level() <= log::Level::Debug
    }

    fn log(&self, record: &log::Record) {
        if !self.enabled(record.metadata()) {
            return;
        }
        let prio = match record.level() {
            log::Level::Error => 6,
            log::Level::Warn => 5,
            log::Level::Info => 4,
            log::Level::Debug => 3,
            log::Level::Trace => 2,
        };
        write_android_log(prio, &format!("[{}] {}", record.target(), record.args()));
    }

    fn flush(&self) {}
}

#[cfg(target_os = "android")]
fn init_android_logger() {
    let _ = log::set_logger(&ANDROID_LOGCAT_LOGGER);
    log::set_max_level(log::LevelFilter::Debug);
}

#[cfg(target_os = "android")]
#[link(name = "log")]
extern "C" {
    fn __android_log_write(
        prio: std::os::raw::c_int,
        tag: *const std::os::raw::c_char,
        text: *const std::os::raw::c_char,
    ) -> std::os::raw::c_int;
}

#[cfg(target_os = "android")]
fn write_android_log(prio: std::os::raw::c_int, message: &str) {
    if let (Ok(tag), Ok(text)) = (
        std::ffi::CString::new("SONYRA"),
        std::ffi::CString::new(message.replace('\0', " ")),
    ) {
        unsafe {
            __android_log_write(prio, tag.as_ptr(), text.as_ptr());
        }
    }
}

fn platform_log_info(message: &str) {
    #[cfg(target_os = "android")]
    write_android_log(4, message);
    #[cfg(not(target_os = "android"))]
    log::info!("{message}");
}

fn platform_log_error(message: &str) {
    #[cfg(target_os = "android")]
    write_android_log(6, message);
    #[cfg(not(target_os = "android"))]
    log::error!("{message}");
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
