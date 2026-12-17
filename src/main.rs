mod config;
mod gpu;
mod monitor;
mod ssh;

use std::{path::PathBuf, sync::Mutex};

use config::Config;
use monitor::Update;
use serde::Serialize;
use tauri::{Manager, State, async_runtime::JoinHandle, ipc::Channel};
use tokio::process::Command;

#[derive(Default)]
struct Workers(Mutex<Vec<JoinHandle<()>>>);

impl Workers {
    fn stop(&self) {
        for worker in self.0.lock().unwrap().drain(..) {
            worker.abort();
        }
    }
}

#[derive(Serialize)]
struct Settings {
    config: Config,
    path: PathBuf,
}

fn path() -> Result<PathBuf, String> {
    config::default_path().ok_or_else(|| "Could not find the configuration directory.".into())
}

#[tauri::command]
fn load_settings() -> Result<Settings, String> {
    let path = path()?;
    let config = Config::load(&path).map_err(|e| format!("{}\n{e:#}", path.display()))?;
    Ok(Settings { config, path })
}

#[tauri::command]
fn save_settings(config: Config) -> Result<Settings, String> {
    let path = path()?;
    config.save(&path).map_err(|e| format!("{e:#}"))?;
    Ok(Settings { config, path })
}

#[tauri::command]
fn stop_monitor(workers: State<Workers>) {
    workers.stop();
}

#[tauri::command]
fn start_monitor(
    expected: Config,
    updates: Channel<Update>,
    workers: State<Workers>,
) -> Result<(), String> {
    let config = load_settings()?.config;
    if config != expected {
        return Err("The configuration file changed. Reload to apply the new settings.".into());
    }
    let mut handles = workers.0.lock().unwrap();
    for old in handles.drain(..) {
        old.abort();
    }
    for slot in 0..config.hosts.len() {
        let channel = updates.clone();
        handles.push(tauri::async_runtime::spawn(monitor::observe(
            slot,
            config.clone(),
            || Command::new("/usr/bin/ssh"),
            move |sample| channel.send(sample).is_ok(),
        )));
    }
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .manage(Workers::default())
        .invoke_handler(tauri::generate_handler![
            load_settings,
            save_settings,
            start_monitor,
            stop_monitor
        ])
        .on_window_event(|window, event| {
            if matches!(event, tauri::WindowEvent::Destroyed) {
                window.state::<Workers>().stop();
            }
        })
        .run(tauri::generate_context!())
        .expect("nvatop could not start");
}
