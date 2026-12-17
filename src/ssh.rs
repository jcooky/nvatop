use std::{process::Stdio, time::Duration};

use anyhow::{Context, Result, bail, ensure};
use tokio::{
    io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader},
    process::{Child, ChildStdin, ChildStdout, Command},
    task::JoinHandle,
    time::timeout,
};

use crate::gpu::{self, Gpu};

// A blank line requests one sample. Closing stdin ends the remote loop, even
// between samples. The command is constant: destinations are separate argv.
const REMOTE: &str = r#"sh -c '
export LC_ALL=C
while IFS= read -r request; do
    echo NVATOP_BEGIN
    nvidia-smi --query-gpu=index,uuid,name,utilization.gpu,memory.used,memory.total,temperature.gpu,power.draw,power.limit --format=csv,noheader,nounits </dev/null || exit 1
    echo NVATOP_APPS
    if nvidia-smi --query-compute-apps=gpu_uuid,pid --format=csv,noheader,nounits </dev/null; then
        echo NVATOP_END
    else
        echo NVATOP_NO_APPS
    fi
done'"#;

pub struct Session {
    _child: Child,
    input: ChildStdin,
    output: BufReader<ChildStdout>,
    errors: JoinHandle<String>,
}

impl Session {
    pub fn open(mut command: Command, host: &str) -> Result<Self> {
        let mut child = command
            .args([
                "-T",
                "-oBatchMode=yes",
                "-oStrictHostKeyChecking=yes",
                "-oClearAllForwardings=yes",
                "-oForwardAgent=no",
                "-oControlMaster=no",
                "-oRemoteCommand=none",
                "-oStdinNull=no",
                "--",
                host,
                REMOTE,
            ])
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true)
            .spawn()
            .context("cannot start ssh")?;
        let mut stderr = child.stderr.take().unwrap();
        // Continuously drain stderr so repeated driver warnings cannot stall SSH.
        let errors = tokio::spawn(async move {
            let mut last = Vec::new();
            let mut buf = [0; 4096];
            while let Ok(n @ 1..) = stderr.read(&mut buf).await {
                last.extend_from_slice(&buf[..n]);
                last.drain(..last.len().saturating_sub(4096));
            }
            String::from_utf8_lossy(&last).trim().to_owned()
        });
        Ok(Self {
            input: child.stdin.take().unwrap(),
            output: BufReader::new(child.stdout.take().unwrap()),
            _child: child,
            errors,
        })
    }

    pub async fn query(&mut self) -> Result<Vec<Gpu>> {
        if self.input.write_all(b"\n").await.is_err() {
            return self.disconnected("").await;
        }
        let mut response = (&mut self.output).take(1024 * 1024);
        let mut lines = (&mut response).lines();
        let mut metrics = String::new();
        let mut apps = String::new();
        let mut started = false;
        let mut reading_apps = false;
        while let Some(line) = lines.next_line().await? {
            match line.as_str() {
                "NVATOP_BEGIN" if !started => started = true,
                "NVATOP_APPS" if started => reading_apps = true,
                "NVATOP_END" if reading_apps => return gpu::parse(&metrics, Some(&apps)),
                "NVATOP_NO_APPS" if reading_apps => return gpu::parse(&metrics, None),
                _ if !started => continue, // login banner
                _ => {
                    let target = if reading_apps {
                        &mut apps
                    } else {
                        &mut metrics
                    };
                    target.push_str(&line);
                    target.push('\n');
                }
            }
        }
        ensure!(response.limit() > 0, "SSH response exceeded 1 MiB");
        self.disconnected(&metrics).await
    }

    async fn disconnected(&mut self, metrics: &str) -> Result<Vec<Gpu>> {
        let diagnostic = match timeout(Duration::from_millis(200), &mut self.errors).await {
            Ok(Ok(msg)) if !msg.is_empty() => msg,
            _ => metrics.trim().to_owned(),
        };
        bail!("SSH closed before sample completed: {diagnostic}")
    }
}

impl Drop for Session {
    fn drop(&mut self) {
        self.errors.abort();
    }
}
