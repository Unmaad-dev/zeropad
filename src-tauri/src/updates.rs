use crate::engine::Engine;
use serde::{Deserialize, Serialize};
use std::time::Duration;
use tauri::{AppHandle, Manager, State, async_runtime::Mutex, ipc::Channel};
use tauri_plugin_updater::{Update, UpdaterExt};

#[derive(Deserialize)]
struct ReleaseConfig {
    repository: String,
    channel: String,
}
#[derive(Deserialize)]
struct Asset {
    name: String,
    browser_download_url: String,
}
#[derive(Deserialize)]
struct Release {
    tag_name: String,
    draft: bool,
    prerelease: bool,
    html_url: String,
    // GitHub sends null for a release without notes.
    #[serde(default, deserialize_with = "text_or_null")]
    body: String,
    assets: Vec<Asset>,
}
fn text_or_null<'de, D: serde::Deserializer<'de>>(value: D) -> Result<String, D::Error> {
    Ok(Option::<String>::deserialize(value)?.unwrap_or_default())
}
/// GitHub's public releases API for a https://github.com/owner/name repository.
fn releases_api(repository: &reqwest::Url) -> Result<String, String> {
    let parts: Vec<_> = repository
        .path_segments()
        .map(|s| s.filter(|p| !p.is_empty()).collect())
        .unwrap_or_default();
    if repository.scheme() != "https"
        || repository.host_str() != Some("github.com")
        || parts.len() != 2
    {
        return Err("Updates are published on a GitHub repository.".into());
    }
    Ok(format!(
        "https://api.github.com/repos/{}/{}/releases?per_page=50",
        parts[0], parts[1]
    ))
}
#[derive(Clone, Serialize, ts_rs::TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub version: String,
    pub notes: String,
    pub release_url: String,
}
#[derive(Default, Serialize, ts_rs::TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct UpdateStatus {
    pub info: Option<UpdateInfo>,
    pub downloaded: bool,
}
#[derive(Clone, Serialize, ts_rs::TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct DownloadProgress {
    pub downloaded: f64,
    pub total: Option<f64>,
}
struct Pending {
    update: Update,
    info: UpdateInfo,
    bytes: Option<Vec<u8>>,
}
#[derive(Default)]
pub struct Updates {
    pending: Mutex<Option<Pending>>,
}

fn release_version(release: &Release, channel: &str) -> Option<semver::Version> {
    if release.draft {
        return None;
    }
    let version = semver::Version::parse(release.tag_name.strip_prefix('v')?).ok()?;
    let matches = match channel {
        "alpha" => {
            (!release.prerelease && version.pre.is_empty())
                || (release.prerelease && version.pre.as_str().starts_with("alpha."))
        }
        "stable" => !release.prerelease && version.pre.is_empty(),
        _ => false,
    };
    matches.then_some(version)
}
fn trusted_url(repository: &str, value: &str) -> Result<reqwest::Url, String> {
    let base = reqwest::Url::parse(repository).map_err(|e| e.to_string())?;
    let url = reqwest::Url::parse(value).map_err(|e| e.to_string())?;
    if url.scheme() != "https"
        || url.origin() != base.origin()
        || !url
            .path()
            .starts_with(&format!("{}/", base.path().trim_end_matches('/')))
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return Err("The release contains an untrusted download link.".into());
    }
    Ok(url)
}
fn release_client(version: &str) -> Result<reqwest::Client, String> {
    if rustls::crypto::CryptoProvider::get_default().is_none() {
        let _ = rustls::crypto::ring::default_provider().install_default();
    }
    reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .user_agent(format!("ZeroPad/{version}"))
        .build()
        .map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn get_update_state(state: State<'_, Updates>) -> Result<UpdateStatus, String> {
    let guard = state.pending.lock().await;
    Ok(guard
        .as_ref()
        .map(|p| UpdateStatus {
            info: Some(p.info.clone()),
            downloaded: p.bytes.is_some(),
        })
        .unwrap_or_default())
}
#[tauri::command]
pub async fn check_update(
    app: AppHandle,
    state: State<'_, Updates>,
) -> Result<Option<UpdateInfo>, String> {
    let mut guard = state
        .pending
        .try_lock()
        .map_err(|_| "An update operation is already running.")?;
    if let Some(pending) = guard.as_ref().filter(|p| p.bytes.is_some()) {
        return Ok(Some(pending.info.clone()));
    }
    *guard = None;
    let config: ReleaseConfig = serde_json::from_str(include_str!("../../release.config.json"))
        .map_err(|e| e.to_string())?;
    let repository = reqwest::Url::parse(&config.repository).map_err(|e| e.to_string())?;
    let api = releases_api(&repository)?;
    let client = release_client(&app.package_info().version.to_string())?;
    let mut releases = Vec::new();
    for page in 1..=20 {
        let response = client
            .get(format!("{api}&page={page}"))
            .header("Accept", "application/vnd.github+json")
            .header("X-GitHub-Api-Version", "2022-11-28")
            .send()
            .await
            .map_err(|e| format!("Could not reach the release server: {e}"))?
            .error_for_status()
            .map_err(|e| format!("The release server is unavailable: {e}"))?;
        let batch: Vec<Release> = response
            .json()
            .await
            .map_err(|_| "The release server did not return valid release information.")?;
        let done = batch.len() < 50;
        releases.extend(batch);
        if done {
            break;
        }
        if page == 20 {
            return Err("Too many releases to check. Open the releases page.".into());
        }
    }
    let Some((version, release)) = releases
        .into_iter()
        .filter_map(|r| release_version(&r, &config.channel).map(|v| (v, r)))
        .max_by(|a, b| a.0.cmp(&b.0))
    else {
        return Ok(None);
    };
    let current = &app.package_info().version;
    let numeric = semver::Version::new(version.major, version.minor, version.patch);
    if numeric <= *current {
        return Ok(None);
    }
    let asset = release
        .assets
        .iter()
        .find(|a| a.name == "update.json")
        .ok_or("This release has no update manifest. Use the releases page.")?;
    let manifest = trusted_url(&config.repository, &asset.browser_download_url)?;
    trusted_url(&config.repository, &release.html_url)?;
    let exit_app = app.clone();
    let Some(mut update) = app
        .updater_builder()
        .on_before_exit(move || {
            exit_app.state::<Engine>().shutdown();
            exit_app.cleanup_before_exit();
        })
        .endpoints(vec![manifest])
        .map_err(|e| e.to_string())?
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|e| e.to_string())?
        .check()
        .await
        .map_err(|e| format!("Could not validate the update manifest: {e}"))?
    else {
        return Ok(None);
    };
    if update.version != numeric.to_string() {
        return Err("The update manifest version does not match the release tag.".into());
    }
    trusted_url(&config.repository, update.download_url.as_str())?;
    update.timeout = Some(Duration::from_secs(300));
    let info = UpdateInfo {
        version: update.version.clone(),
        notes: release.body,
        release_url: release.html_url,
    };
    *guard = Some(Pending {
        update,
        info: info.clone(),
        bytes: None,
    });
    Ok(Some(info))
}
#[tauri::command]
pub async fn download_update(
    state: State<'_, Updates>,
    progress: Channel<DownloadProgress>,
) -> Result<(), String> {
    let mut guard = state
        .pending
        .try_lock()
        .map_err(|_| "An update operation is already running.")?;
    let pending = guard.as_mut().ok_or("Check for an update first.")?;
    if pending.bytes.is_some() {
        return Ok(());
    }
    let mut downloaded = 0_u64;
    let bytes = pending
        .update
        .download(
            |chunk, total| {
                downloaded = downloaded.saturating_add(chunk as u64);
                let _ = progress.send(DownloadProgress {
                    downloaded: downloaded as f64,
                    total: total.map(|n| n as f64),
                });
            },
            || {},
        )
        .await
        .map_err(|e| {
            format!("The update could not be downloaded or its signature was rejected: {e}")
        })?;
    pending.bytes = Some(bytes);
    Ok(())
}
#[tauri::command]
pub async fn install_update(app: AppHandle, state: State<'_, Updates>) -> Result<(), String> {
    let mut guard = state
        .pending
        .try_lock()
        .map_err(|_| "An update operation is already running.")?;
    let pending = guard.as_mut().ok_or("Check for an update first.")?;
    let bytes = pending
        .bytes
        .take()
        .ok_or("Download and verify the update first.")?;
    let update = pending.update.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        let engine = app.state::<Engine>();
        if let Err(error) = engine.prepare_update() {
            engine.cancel_update();
            return (Err(error), bytes);
        }
        let result = update
            .install(&bytes)
            .map_err(|e| format!("Could not start the installer: {e}"));
        engine.cancel_update();
        (result, bytes)
    })
    .await
    .map_err(|e| e.to_string())?;
    pending.bytes = Some(result.1);
    result.0
}
#[cfg(test)]
mod tests {
    use super::*;
    use base64::{Engine as _, engine::general_purpose::STANDARD};
    use minisign_verify::{PublicKey, Signature};

    #[test]
    fn updater_signature_rejects_changed_payload_or_signed_version() {
        let config: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let encoded_key = config["plugins"]["updater"]["pubkey"].as_str().unwrap();
        let public_key =
            PublicKey::decode(&String::from_utf8(STANDARD.decode(encoded_key).unwrap()).unwrap())
                .unwrap();
        let bytes = include_bytes!("../fixtures/update-signature.txt");
        let encoded_signature = include_str!("../fixtures/update-signature.txt.sig").trim();
        let signature_text =
            String::from_utf8(STANDARD.decode(encoded_signature).unwrap()).unwrap();
        assert!(signature_text.contains("\tversion:0.2.1\n"));
        let signature = Signature::decode(&signature_text).unwrap();
        public_key.verify(bytes, &signature, true).unwrap();
        let mut altered = bytes.to_vec();
        altered[0] ^= 1;
        assert!(public_key.verify(&altered, &signature, true).is_err());
        let altered_version = signature_text.replace("\tversion:0.2.1\n", "\tversion:0.2.2\n");
        let signature = Signature::decode(&altered_version).unwrap();
        assert!(public_key.verify(bytes, &signature, true).is_err());
    }
    #[test]
    fn first_release_check_initializes_its_tls_provider() {
        assert!(release_client("test").is_ok());
    }
    fn release(tag: &str, prerelease: bool, draft: bool) -> Release {
        Release {
            tag_name: tag.into(),
            prerelease,
            draft,
            html_url: String::new(),
            body: String::new(),
            assets: Vec::new(),
        }
    }
    #[test]
    fn channels_exclude_drafts_and_other_release_channels() {
        assert!(release_version(&release("v0.3.0-alpha.1", true, false), "alpha").is_some());
        assert!(release_version(&release("v0.3.0", false, false), "alpha").is_some());
        assert!(release_version(&release("v0.3.0-beta.1", true, false), "alpha").is_none());
        assert!(release_version(&release("v0.3.0-alpha.1", true, true), "alpha").is_none());
        assert!(release_version(&release("v0.3.0", false, false), "stable").is_some());
        assert!(release_version(&release("v0.3.0-alpha.1", true, false), "stable").is_none());
    }
    #[test]
    fn releases_are_read_from_the_configured_github_repository() {
        let config: serde_json::Value =
            serde_json::from_str(include_str!("../../release.config.json")).unwrap();
        let repository = reqwest::Url::parse(config["repository"].as_str().unwrap()).unwrap();
        assert_eq!(
            releases_api(&repository).unwrap(),
            "https://api.github.com/repos/Unmaad-dev/zeropad/releases?per_page=50"
        );
        for other in [
            "https://git.checkpointzero.net/coldweather/zeropad",
            "http://github.com/Unmaad-dev/zeropad",
            "https://github.com/Unmaad-dev",
            "https://github.com/Unmaad-dev/zeropad/extra",
        ] {
            assert!(
                releases_api(&reqwest::Url::parse(other).unwrap()).is_err(),
                "{other}"
            );
        }
        let release: Release = serde_json::from_str(
            r#"{"tag_name":"v0.3.0","draft":false,"prerelease":false,"html_url":"https://github.com/Unmaad-dev/zeropad/releases/tag/v0.3.0","body":null,"assets":[]}"#,
        )
        .unwrap();
        assert!(release.body.is_empty());
    }
    #[test]
    fn links_must_stay_on_https_and_inside_this_repository() {
        let base = "https://github.com/Unmaad-dev/zeropad";
        assert!(
            trusted_url(
                base,
                &format!("{base}/releases/download/v0.3.0-alpha.1/update.json")
            )
            .is_ok()
        );
        for link in [
            "http://github.com/Unmaad-dev/zeropad/file",
            "https://evil.test/Unmaad-dev/zeropad/file",
            "https://github.com/Unmaad-dev/zeropad-evil/file",
            "https://user:password@github.com/Unmaad-dev/zeropad/file",
            "https://github.com/Unmaad-dev/zeropad/../another/file",
            "https://git.checkpointzero.net/coldweather/zeropad/file",
        ] {
            assert!(trusted_url(base, link).is_err(), "{link}");
        }
    }
}
