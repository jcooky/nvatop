use std::{
    collections::HashSet,
    env, fs,
    io::Write,
    path::{Path, PathBuf},
};

use anyhow::{Context, Result, ensure};
use serde::{Deserialize, Serialize};
use tempfile::NamedTempFile;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Config {
    pub hosts: Vec<String>,
    pub interval: u64,
    pub timeout: u64,
    pub idle_util_below: u8,
    pub idle_memory_below_mib: u64,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            hosts: Vec::new(),
            interval: 2,
            timeout: 8,
            idle_util_below: 10,
            idle_memory_below_mib: 2000,
        }
    }
}

impl Config {
    pub fn load(path: &Path) -> Result<Self> {
        let text = match fs::read_to_string(path) {
            Ok(text) => text,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Self::default()),
            Err(e) => return Err(e.into()),
        };
        let config: Self =
            toml::from_str(&text).context("Could not parse the TOML configuration")?;
        config.validate()?;
        Ok(config)
    }

    pub fn save(&self, path: &Path) -> Result<()> {
        self.validate()?;
        let dir = path
            .parent()
            .context("Could not find the configuration directory.")?;
        fs::create_dir_all(dir)?;
        let mut file = NamedTempFile::new_in(dir)?;
        file.write_all(toml::to_string_pretty(self)?.as_bytes())?;
        file.as_file().sync_all()?;
        file.persist(path)?;
        Ok(())
    }

    fn validate(&self) -> Result<()> {
        let mut seen = HashSet::new();
        for host in &self.hosts {
            ensure!(
                !host.is_empty()
                    && !host.starts_with('-')
                    && host
                        .bytes()
                        .all(|c| c.is_ascii_alphanumeric() || b"-_.@:%+".contains(&c)),
                "Invalid host {host:?}. Enter an SSH alias or user@host."
            );
            ensure!(seen.insert(host), "Duplicate host {host:?}");
        }
        ensure!(
            (1..=86400).contains(&self.interval),
            "interval must be 1 to 86400 seconds"
        );
        ensure!(
            (1..=86400).contains(&self.timeout),
            "timeout must be 1 to 86400 seconds"
        );
        ensure!(
            (1..=100).contains(&self.idle_util_below),
            "idle_util_below must be 1 to 100"
        );
        ensure!(
            self.idle_memory_below_mib > 0,
            "idle_memory_below_mib must be positive"
        );
        Ok(())
    }
}

pub fn default_path() -> Option<PathBuf> {
    env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .or_else(|| env::home_dir().map(|p| p.join(".config")))
        .map(|p| p.join("nvatop/config.toml"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_bad_config_before_connecting() {
        for text in [
            "hosts=['a','a']",
            "hosts=['-oProxyCommand=x']",
            "hosts=['a b']",
            "hosts=['host']\ninterval=0",
            "hosts=['x']\ntimeout=0",
            "hosts=['a']\nidle_util_below=101",
            "hosts=['a']\nunknown=true",
        ] {
            assert!(
                toml::from_str::<Config>(text)
                    .map_err(anyhow::Error::from)
                    .and_then(|c| c.validate())
                    .is_err(),
                "{text}"
            );
        }
    }

    #[test]
    fn first_launch_has_no_hosts_until_the_user_configures_them() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("config.toml");
        assert!(Config::load(&path).unwrap().hosts.is_empty());
        assert!(!path.exists());
    }

    #[test]
    fn writes_atomically_and_preserves_previous_config_on_error() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("nested/config.toml");
        let mut c = Config {
            hosts: vec!["gpu-a".into(), "gpu-b".into()],
            ..Config::default()
        };
        c.save(&path).unwrap();
        c.interval = 0;
        assert!(c.save(&path).is_err());
        let loaded = Config::load(&path).unwrap();
        assert_eq!(loaded.hosts, c.hosts);
        assert_eq!(loaded.interval, 2);
        let empty = Config::default();
        empty.save(&path).unwrap();
        assert!(Config::load(&path).unwrap().hosts.is_empty());
    }

    #[test]
    fn sample_config_is_valid() {
        let config: Config = toml::from_str(include_str!("../config.example.toml")).unwrap();
        config.validate().unwrap();
    }
}
