use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::{Read, Write},
    path::Path,
};
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;
use zeropad_core::Profile;

const MAX_BYTES: usize = 65_536;
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct SharedProfile {
    format: String,
    schema_version: u32,
    profile: Profile,
}
fn encode(profile: Profile) -> Result<Vec<u8>, String> {
    profile.validate()?;
    serde_json::to_vec_pretty(&SharedProfile {
        format: "zeropad.profile".into(),
        schema_version: 1,
        profile,
    })
    .map_err(|e| e.to_string())
}
fn decode(bytes: &[u8]) -> Result<Profile, String> {
    if bytes.len() > MAX_BYTES {
        return Err("Profile files must be 64 KiB or smaller.".into());
    }
    let document: SharedProfile = serde_json::from_slice(bytes)
        .map_err(|_| "This is not a valid ZeroPad profile file.".to_string())?;
    if document.format != "zeropad.profile" || document.schema_version != 1 {
        return Err("Unsupported profile format or version. Original file preserved.".into());
    }
    document.profile.validate()?;
    Ok(document.profile)
}
fn read_profile(path: &Path) -> Result<Profile, String> {
    let file = fs::File::open(path).map_err(|e| format!("Cannot open profile: {e}"))?;
    let mut bytes = Vec::new();
    file.take((MAX_BYTES + 1) as u64)
        .read_to_end(&mut bytes)
        .map_err(|e| format!("Cannot read profile: {e}"))?;
    decode(&bytes)
}
fn write_profile(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let parent = path.parent().ok_or("Invalid export folder.")?;
    let mut file = tempfile::NamedTempFile::new_in(parent).map_err(|e| e.to_string())?;
    file.write_all(bytes).map_err(|e| e.to_string())?;
    file.as_file().sync_all().map_err(|e| e.to_string())?;
    file.persist(path)
        .map_err(|e| format!("Cannot export profile: {e}"))?;
    Ok(())
}

// Only the path explicitly selected in a native dialog is read or written.
// Import returns a draft. It never changes the store, active layout, or output.
#[tauri::command]
pub async fn import_profile(app: AppHandle) -> Result<Option<Profile>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let Some(file) = app
            .dialog()
            .file()
            .set_title("Import ZeroPad profile")
            .add_filter("ZeroPad profile", &["json"])
            .blocking_pick_file()
        else {
            return Ok(None);
        };
        let path = file.into_path().map_err(|e| e.to_string())?;
        read_profile(&path).map(Some)
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
pub async fn export_profile(profile: Profile, app: AppHandle) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let name = format!("zeropad-{}.json", profile.id);
        let bytes = encode(profile)?;
        let Some(file) = app
            .dialog()
            .file()
            .set_title("Export ZeroPad profile")
            .add_filter("ZeroPad profile", &["json"])
            .set_file_name(&name)
            .blocking_save_file()
        else {
            return Ok(false);
        };
        let path = file.into_path().map_err(|e| e.to_string())?;
        write_profile(&path, &bytes)?;
        Ok(true)
    })
    .await
    .map_err(|e| e.to_string())?
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn shared_profiles_round_trip_without_storage_changes() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("layout.json");
        let profile = Profile {
            name: "Precision".into(),
            left_deadzone: 0.2,
            ..Profile::default()
        };
        write_profile(&path, &encode(profile.clone()).unwrap()).unwrap();
        assert_eq!(read_profile(&path).unwrap(), profile);
    }
    #[test]
    fn bad_or_future_imports_leave_original_bytes_untouched() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("layout.json");
        let valid = encode(Profile::default()).unwrap();
        let mut future: serde_json::Value = serde_json::from_slice(&valid).unwrap();
        future["schemaVersion"] = 2.into();
        let mut invalid = future.clone();
        invalid["schemaVersion"] = 1.into();
        invalid["profile"]["leftDeadzone"] = 0.8.into();
        let mut unknown = invalid.clone();
        unknown["profile"]["leftDeadzone"] = 0.1.into();
        unknown["profile"]["futureOption"] = true.into();
        for bytes in [
            b"broken".to_vec(),
            serde_json::to_vec(&future).unwrap(),
            serde_json::to_vec(&invalid).unwrap(),
            serde_json::to_vec(&unknown).unwrap(),
            vec![b' '; MAX_BYTES + 1],
        ] {
            fs::write(&path, &bytes).unwrap();
            assert!(read_profile(&path).is_err());
            assert_eq!(fs::read(&path).unwrap(), bytes);
        }
    }
}
