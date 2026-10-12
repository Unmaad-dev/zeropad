use serde::{Deserialize, Serialize};
use std::{fs, io::Write, path::PathBuf};
use zeropad_core::Profile;

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct ProfileDocument {
    schema_version: u32,
    profiles: Vec<Profile>,
}

pub struct ProfileStore {
    path: PathBuf,
    pub profiles: Vec<Profile>,
}
impl ProfileStore {
    pub fn open(directory: PathBuf) -> Result<Self, String> {
        fs::create_dir_all(&directory).map_err(|e| format!("Cannot create profile folder: {e}"))?;
        let path = directory.join("profiles.json");
        let profiles = if path.exists() {
            let text =
                fs::read_to_string(&path).map_err(|e| format!("Cannot read profiles: {e}"))?;
            let doc: ProfileDocument = serde_json::from_str(&text)
                .map_err(|e| format!("Profiles could not be read; original file preserved: {e}"))?;
            if doc.schema_version != 1 {
                return Err("Unsupported profile version; original file preserved.".into());
            }
            if doc.profiles.is_empty() || doc.profiles.len() > 100 {
                return Err("Profile file must contain 1–100 profiles.".into());
            }
            let mut ids = std::collections::HashSet::new();
            for profile in &doc.profiles {
                profile.validate()?;
                if !ids.insert(&profile.id) {
                    return Err("Duplicate profile IDs.".into());
                }
            }
            if !ids.contains(&String::from("default")) {
                return Err("Missing Everyday base profile; original file preserved.".into());
            }
            doc.profiles
        } else {
            vec![Profile::default()]
        };
        Ok(Self { path, profiles })
    }
    pub fn save(&mut self, profile: Profile) -> Result<Vec<Profile>, String> {
        profile.validate()?;
        let mut next = self.profiles.clone();
        if let Some(existing) = next.iter_mut().find(|p| p.id == profile.id) {
            *existing = profile;
        } else {
            if next.len() >= 100 {
                return Err("Maximum of 100 profiles reached.".into());
            }
            next.push(profile);
        }
        self.persist(&next)?;
        self.profiles = next;
        Ok(self.profiles.clone())
    }
    pub fn delete(&mut self, id: &str) -> Result<Vec<Profile>, String> {
        if id == "default" {
            return Err("The Everyday base profile cannot be deleted.".into());
        }
        let next: Vec<_> = self
            .profiles
            .iter()
            .filter(|p| p.id != id)
            .cloned()
            .collect();
        if next.len() == self.profiles.len() {
            return Err("Profile no longer exists.".into());
        }
        self.persist(&next)?;
        self.profiles = next;
        Ok(self.profiles.clone())
    }
    fn persist(&self, profiles: &[Profile]) -> Result<(), String> {
        let bytes = serde_json::to_vec_pretty(&ProfileDocument {
            schema_version: 1,
            profiles: profiles.to_vec(),
        })
        .map_err(|e| e.to_string())?;
        let folder = self.path.parent().ok_or("Invalid profile folder")?;
        let mut temporary = tempfile::NamedTempFile::new_in(folder).map_err(|e| e.to_string())?;
        temporary.write_all(&bytes).map_err(|e| e.to_string())?;
        temporary.as_file().sync_all().map_err(|e| e.to_string())?;
        temporary
            .persist(&self.path)
            .map_err(|e| format!("Cannot save profiles: {e}"))?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn profiles_survive_restart_and_replacement() {
        let folder = tempfile::tempdir().unwrap();
        let mut store = ProfileStore::open(folder.path().into()).unwrap();
        let mut profile = Profile {
            id: "test".into(),
            name: "Test".into(),
            ..Profile::default()
        };
        store.save(profile.clone()).unwrap();
        profile.name = "Updated".into();
        store.save(profile).unwrap();
        let mut reopened = ProfileStore::open(folder.path().into()).unwrap();
        assert_eq!(reopened.profiles.len(), 2);
        assert_eq!(reopened.profiles[1].name, "Updated");
        assert!(reopened.delete("default").is_err());
        reopened.delete("test").unwrap();
        assert_eq!(
            ProfileStore::open(folder.path().into())
                .unwrap()
                .profiles
                .len(),
            1
        );
    }
    #[test]
    fn corrupt_profiles_are_preserved() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("profiles.json");
        fs::write(&path, "{broken").unwrap();
        assert!(ProfileStore::open(folder.path().into()).is_err());
        assert_eq!(fs::read_to_string(path).unwrap(), "{broken");
    }
    #[test]
    fn missing_base_profile_is_rejected_without_rewriting() {
        let folder = tempfile::tempdir().unwrap();
        let path = folder.path().join("profiles.json");
        let document = serde_json::to_string(&ProfileDocument {
            schema_version: 1,
            profiles: vec![Profile {
                id: "custom".into(),
                ..Profile::default()
            }],
        })
        .unwrap();
        fs::write(&path, &document).unwrap();
        assert!(ProfileStore::open(folder.path().into()).is_err());
        assert_eq!(fs::read_to_string(path).unwrap(), document);
    }
}
