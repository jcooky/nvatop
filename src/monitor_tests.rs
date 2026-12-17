use super::*;
use std::{fs, os::unix::fs::PermissionsExt, path::Path};
use tempfile::tempdir;
use tokio::sync::mpsc;

fn script(dir: &Path, name: &str, contents: &str) {
    let path = dir.join(name);
    fs::write(&path, format!("#!/bin/sh\n{contents}\n")).unwrap();
    fs::set_permissions(path, fs::Permissions::from_mode(0o700)).unwrap();
}

fn fixture(dir: &Path) {
    // Run the actual remote shell program against deterministic stand-ins.
    script(
        dir,
        "ssh",
        r#"
        while [ "$1" != "--" ]; do shift || exit 2; done
        echo "$2" >> "$COUNTER"
        export HOST_ALIAS="$2"
        case "$HOST_ALIAS" in
            broken) echo 'Permission denied (publickey)' >&2; exit 255 ;;
            slow) exec sleep 30 ;;
        esac
        printf "Welcome\n"
        exec sh -c "$3"
    "#,
    );
    script(
        dir,
        "nvidia-smi",
        r#"
        case "$1" in
            --query-gpu=*)
                echo '0, GPU-aaa, NVIDIA H100, 0, 8, 81920, 34, 62.5, 700'
                echo '1, GPU-bbb, NVIDIA H100, 0, 180, 81920, 35, 63.4, 700'
                echo '2, GPU-ccc, NVIDIA H100, 91, 40400, 81920, 65, 520.8, 700'
                echo '3, GPU-ddd, NVIDIA H100, [N/A], 10, 81920, [N/A], [N/A], [N/A]' ;;
            --query-compute-apps=gpu_uuid,pid)
                [ "$HOST_ALIAS" != partial ] || exit 1
                echo 'GPU-bbb, 4500'
                echo 'GPU-ccc, 4780' ;;
            *) exit 2 ;;
        esac
    "#,
    );
}

fn ssh(dir: &Path) -> Command {
    let mut cmd = Command::new(dir.join("ssh"));
    cmd.env("PATH", format!("{}:/bin:/usr/bin", dir.display()))
        .env("COUNTER", dir.join("counter"));
    cmd
}

#[tokio::test]
async fn samples_share_one_ssh_connection_and_map_processes_by_uuid() {
    let dir = tempdir().unwrap();
    fixture(dir.path());
    let config = Config {
        interval: 1,
        hosts: vec!["healthy".into()],
        ..Config::default()
    };
    let mut n = 0;
    observe(
        0,
        config,
        || ssh(dir.path()),
        |update| {
            assert!(update.error.is_none(), "{update:?}");
            assert_eq!(
                update.gpus.iter().map(|r| r.status).collect::<Vec<_>>(),
                [Status::Idle, Status::Held, Status::Busy, Status::Unknown]
            );
            n += 1;
            n < 2
        },
    )
    .await;
    assert_eq!(
        fs::read_to_string(dir.path().join("counter")).unwrap(),
        "healthy\n"
    );
}

#[tokio::test]
async fn healthy_hosts_update_during_timeouts_and_missing_data_never_looks_idle() {
    let dir = tempdir().unwrap();
    fixture(dir.path());
    let config = Config {
        hosts: vec![
            "slow".into(),
            "broken".into(),
            "healthy".into(),
            "partial".into(),
        ],
        timeout: 4,
        ..Config::default()
    };
    let (tx, mut rx) = mpsc::unbounded_channel();
    for slot in 0..config.hosts.len() {
        let path = dir.path().to_owned();
        let sender = tx.clone();
        tokio::spawn(observe(
            slot,
            config.clone(),
            move || ssh(&path),
            move |u| {
                sender.send(u).unwrap();
                false
            },
        ));
    }
    drop(tx);
    let mut order = Vec::new();
    while let Some(u) = timeout(Duration::from_secs(8), rx.recv()).await.unwrap() {
        order.push(u.slot);
        match u.slot {
            0 => assert!(u.error.unwrap().contains("No response within 4 s") && u.gpus.is_empty()),
            1 => assert!(u.error.unwrap().contains("Permission denied")),
            2 | 3 => {
                assert!(u.error.is_none(), "unexpected query failure: {u:?}");
                let expected = if u.slot == 2 {
                    Status::Idle
                } else {
                    Status::Unknown
                };
                assert_eq!(u.gpus.first().map(|g| g.status), Some(expected));
            }
            _ => unreachable!(),
        }
    }
    assert_eq!(order.len(), 4);
    assert_eq!(order.last(), Some(&0));
}

#[tokio::test]
async fn reconnects_after_a_failed_session_without_reusing_its_data() {
    let dir = tempdir().unwrap();
    fixture(dir.path());
    script(
        dir.path(),
        "fail-once",
        r#"
        if [ ! -f "$COUNTER" ]; then
            echo "disconnected" > "$COUNTER"
            echo 'connection lost' >&2
            exit 255
        fi
        exec ssh "$@"
    "#,
    );
    let mut samples = Vec::new();
    timeout(
        Duration::from_secs(9),
        observe(
            0,
            Config {
                hosts: vec!["healthy".into()],
                ..Config::default()
            },
            || {
                let mut cmd = Command::new(dir.path().join("fail-once"));
                cmd.env("PATH", format!("{}:/bin:/usr/bin", dir.path().display()))
                    .env("COUNTER", dir.path().join("counter"));
                cmd
            },
            |sample| {
                samples.push(sample);
                samples.len() < 2
            },
        ),
    )
    .await
    .unwrap();
    assert!(
        samples[0]
            .error
            .as_deref()
            .unwrap()
            .contains("connection lost")
    );
    assert_eq!(samples[1].gpus[0].status, Status::Idle);
}
