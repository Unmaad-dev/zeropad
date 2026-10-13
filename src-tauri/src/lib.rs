mod effects;
mod engine;
mod native_input;
mod output;
mod profile_transfer;
mod profiles;
mod updates;

use engine::{Engine, Snapshot};
use profiles::ProfileStore;
use tauri::{AppHandle, Manager, State};
use zeropad_core::{FeedbackSettings, Profile};

#[tauri::command]
fn get_snapshot(engine: State<'_, Engine>) -> Snapshot {
    engine.get_snapshot()
}
#[tauri::command]
fn refresh_devices(engine: State<'_, Engine>) -> Result<(), String> {
    engine.refresh()
}

#[tauri::command]
async fn start_output(device_id: String, profile_id: String, app: AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || app.state::<Engine>().start(device_id, profile_id))
        .await
        .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn stop_output(app: AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || app.state::<Engine>().stop())
        .await
        .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn set_active_profile(profile_id: String, app: AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || app.state::<Engine>().set_profile(profile_id))
        .await
        .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn save_profile(profile: Profile, app: AppHandle) -> Result<Vec<Profile>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        app.state::<Engine>()
            .profiles
            .lock()
            .map_err(|_| "Profile storage is unavailable.")?
            .save(profile)
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn delete_profile(profile_id: String, app: AppHandle) -> Result<Vec<Profile>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let engine = app.state::<Engine>();
        if engine.get_snapshot().active_profile_id == profile_id {
            return Err("Select another profile before deleting this one.".into());
        }
        engine
            .profiles
            .lock()
            .map_err(|_| "Profile storage is unavailable.")?
            .delete(&profile_id)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn configure_feedback(
    device_id: String,
    settings: FeedbackSettings,
    app: AppHandle,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        app.state::<Engine>()
            .configure_feedback(device_id, settings)
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn test_rumble(device_id: String, app: AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || app.state::<Engine>().test_rumble(device_id))
        .await
        .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn stop_rumble(device_id: String, app: AppHandle) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || app.state::<Engine>().stop_rumble(device_id))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(updates::Updates::default())
        .setup(|app| {
            let store =
                ProfileStore::open(app.path().app_config_dir()?).map_err(std::io::Error::other)?;
            app.manage(Engine::new(store));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_snapshot,
            refresh_devices,
            start_output,
            stop_output,
            set_active_profile,
            save_profile,
            profile_transfer::import_profile,
            profile_transfer::export_profile,
            delete_profile,
            configure_feedback,
            test_rumble,
            stop_rumble,
            updates::get_update_state,
            updates::check_update,
            updates::download_update,
            updates::install_update
        ])
        .build(tauri::generate_context!())
        .expect("ZeroPad could not initialize. Check profile storage and desktop prerequisites.");
    app.run(|app, event| {
        if matches!(event, tauri::RunEvent::Exit) {
            app.state::<Engine>().shutdown();
        }
    });
}
