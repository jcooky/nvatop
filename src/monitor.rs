use std::time::Duration;

use anyhow::Result;
use serde::Serialize;
use tokio::{
    process::Command,
    time::{Instant, sleep_until, timeout},
};

use crate::{
    config::Config,
    gpu::{Gpu, Status},
    ssh::Session,
};

#[derive(Debug, Serialize)]
pub struct Reading {
    #[serde(flatten)]
    pub gpu: Gpu,
    pub status: Status,
}

#[derive(Debug, Serialize)]
pub struct Update {
    pub slot: usize,
    pub gpus: Vec<Reading>,
    pub error: Option<String>,
}

pub async fn observe(
    slot: usize,
    config: Config,
    command: impl Fn() -> Command,
    mut emit: impl FnMut(Update) -> bool,
) {
    let host = &config.hosts[slot];
    let mut session = None;
    loop {
        let started = Instant::now();
        let query = async {
            let ssh = match &mut session {
                Some(s) => s,
                None => session.insert(Session::open(command(), host)?),
            };
            ssh.query().await
        };
        let sample: Result<_, String> =
            match timeout(Duration::from_secs(config.timeout), query).await {
                Ok(Ok(gpus)) => Ok(gpus),
                Ok(Err(error)) => Err(format!("{error:#}")),
                Err(_) => Err(format!("No response within {} s.", config.timeout)),
            };
        let mut next = started + Duration::from_secs(config.interval);
        let update = match sample {
            Ok(gpus) => Update {
                slot,
                gpus: gpus
                    .into_iter()
                    .map(|gpu| Reading {
                        status: gpu.status(&config),
                        gpu,
                    })
                    .collect(),
                error: None,
            },
            Err(error) => {
                // Discard the whole sample on failure. A past IDLE must not survive a disconnect.
                session = None;
                next = Instant::now() + Duration::from_secs(config.interval.max(5));
                Update {
                    slot,
                    gpus: vec![],
                    error: Some(error),
                }
            }
        };
        if !emit(update) {
            break;
        }
        // Skip missed periods instead of launching catch-up queries.
        if next <= Instant::now() {
            next = Instant::now() + Duration::from_secs(config.interval);
        }
        sleep_until(next).await;
    }
}

#[cfg(test)]
#[path = "monitor_tests.rs"]
mod tests;
