use std::collections::HashSet;

use anyhow::{Result, ensure};

use crate::config::Config;

#[derive(Debug, serde::Serialize)]
pub struct Gpu {
    pub index: u32,
    pub uuid: String,
    pub name: String,
    pub util: Option<u8>,
    pub used: Option<u64>,
    pub total: Option<u64>,
    pub temperature: Option<u16>,
    pub watts: Option<u32>,
    pub limit: Option<u32>,
    pub processes: Option<usize>,
}

#[derive(Debug, PartialEq, Eq, Clone, Copy, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Idle,
    Busy,
    Held,
    Unknown,
}

impl Gpu {
    pub fn status(&self, config: &Config) -> Status {
        match (self.util, self.used, self.processes) {
            (Some(u), _, _) if u >= config.idle_util_below => Status::Busy,
            (_, Some(m), _) if m >= config.idle_memory_below_mib => Status::Held,
            (_, _, Some(1..)) => Status::Held,
            (Some(_), Some(_), Some(0)) => Status::Idle,
            _ => Status::Unknown,
        }
    }
}

fn watts(field: &str) -> Option<u32> {
    field
        .parse::<f32>()
        .ok()
        .filter(|n| n.is_finite() && *n >= 0.)
        .map(|n| n.round() as u32)
}

// With CSV nounits, only the model name can itself contain commas.
pub fn parse(metrics: &str, apps: Option<&str>) -> Result<Vec<Gpu>> {
    let mut gpus = Vec::new();
    let mut indices = HashSet::new();
    let mut uuids = HashSet::new();
    for line in metrics.lines().filter(|l| !l.trim().is_empty()) {
        let fields: Vec<_> = line.split(',').map(str::trim).collect();
        ensure!(fields.len() >= 9, "invalid GPU data: {line}");
        let (id, data) = fields.split_at(fields.len() - 6);
        let index = id[0].parse::<u32>()?;
        let uuid = id[1];
        ensure!(
            indices.insert(index) && uuids.insert(uuid) && uuid.starts_with("GPU-"),
            "missing or duplicate GPU identity: {line}"
        );
        let used = data[1].parse().ok();
        let total = data[2].parse().ok();
        ensure!(
            !matches!((used, total), (Some(u), Some(t)) if u > t),
            "inconsistent GPU memory: {line}"
        );
        gpus.push(Gpu {
            index,
            uuid: uuid.into(),
            name: id[2..]
                .join(", ")
                .trim_matches('"')
                .trim_start_matches("NVIDIA ")
                .into(),
            util: data[0].parse::<u8>().ok().filter(|v| *v <= 100),
            used,
            total,
            temperature: data[3].parse().ok(),
            watts: watts(data[4]),
            limit: watts(data[5]),
            processes: None,
        });
    }
    ensure!(!gpus.is_empty(), "no GPUs reported by nvidia-smi");
    // Fail closed if compute processes cannot be attributed to a physical GPU.
    if let Some(apps) = apps {
        let mut pids = HashSet::new();
        let valid = apps.lines().filter(|s| !s.trim().is_empty()).all(|line| {
            let Some((uuid, pid)) = line.split_once(',') else {
                return false;
            };
            let Ok(pid) = pid.trim().parse::<u32>() else {
                return false;
            };
            pids.insert((uuid.trim(), pid));
            uuids.contains(uuid.trim())
        });
        if valid {
            for gpu in &mut gpus {
                gpu.processes = Some(pids.iter().filter(|(id, _)| *id == gpu.uuid).count());
            }
        }
    }
    gpus.sort_by_key(|g| g.index);
    Ok(gpus)
}

#[cfg(test)]
mod tests {
    use super::*;
    const SAMPLE: &str = "0, GPU-x, NVIDIA Tesla, 9, 1999, 81920, N/A, 64.55, [N/A]";

    #[test]
    fn idle_requires_three_known_inputs_and_strict_thresholds() {
        let config = Config::default();
        let mut gpu = parse(SAMPLE, Some("")).unwrap().remove(0);
        assert_eq!(gpu.watts, Some(65));
        assert_eq!(gpu.temperature, None);
        assert_eq!(gpu.status(&config), Status::Idle);
        gpu.used = Some(2000);
        assert_eq!(gpu.status(&config), Status::Held);
        gpu.used = None;
        assert_eq!(gpu.status(&config), Status::Unknown);
        gpu.util = Some(10);
        assert_eq!(gpu.status(&config), Status::Busy);
        gpu.util = None;
        gpu.used = Some(0);
        assert_eq!(gpu.status(&config), Status::Unknown);
    }

    #[test]
    fn missing_or_ambiguous_process_data_is_unknown() {
        for apps in [None, Some("GPU-other, 42"), Some("warning: no permission")] {
            let gpu = parse(SAMPLE, apps).unwrap().remove(0);
            assert_eq!(gpu.status(&Config::default()), Status::Unknown);
        }
        let gpu = parse(SAMPLE, Some("GPU-x, 42\nGPU-x, 42\nGPU-x, 54"))
            .unwrap()
            .remove(0);
        assert_eq!(gpu.processes, Some(2));
        assert_eq!(gpu.status(&Config::default()), Status::Held);
    }

    #[test]
    fn refuses_empty_corrupt_or_duplicate_devices() {
        assert!(parse("", None).is_err());
        assert!(parse("no devices", None).is_err());
        assert!(parse(&format!("{SAMPLE}\n{SAMPLE}"), None).is_err());
    }
}
