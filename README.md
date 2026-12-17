# nvatop

Monitor NVIDIA GPUs across multiple SSH hosts in one macOS window. Compare GPU utilization, VRAM use, temperature, power draw and compute process counts. Each host updates independently over a persistent SSH connection. Remote servers need only `sh` and `nvidia-smi`.

## Build from source

The app has been tested on Apple Silicon with Rust, Node.js 24, pnpm 11 and Xcode Command Line Tools.

```sh
git clone https://github.com/jcooky/nvatop.git
cd nvatop
pnpm install --frozen-lockfile
pnpm tauri build --bundles app
```

Open `target/release/bundle/macos/nvatop.app` or copy it to your Applications folder.

## Connect a server

1. Configure an SSH alias in `~/.ssh/config`. Set the user, port, key and jump host there as needed. Verify the server's host key before the first connection.
2. Check that the host can list its GPUs without an interactive prompt. Replace `gpu-a` with your SSH alias.

   ```sh
   /usr/bin/ssh -T -oBatchMode=yes -oStrictHostKeyChecking=yes gpu-a 'nvidia-smi -L'
   ```

3. Open nvatop and select **Add host** or **+** next to **Hosts**. Enter one SSH alias or `user@host` per field, then select **Save and apply**.

nvatop uses the system OpenSSH client. It checks known host keys and does not store credentials or prompt for passwords or one-time codes. If authentication fails, check your SSH configuration and agent. If the command is missing, check the remote shell's non-interactive `PATH`.

## Monitor GPUs

- **All GPUs** shows every configured host. Select a host in the sidebar to focus on it.
- **Auto** fits the host cards to the window. With four hosts, it favors two equal rows when the window fits two or three columns. Choose **1×1**, **2×2**, **3×3** or **4×4** to set the maximum number of hosts per row. Additional rows remain accessible by scrolling. The app remembers your choice.
- **Idle only** filters the device list. Summary values still cover all GPUs in the selected view.
- Select a GPU row to inspect its UUID, memory in MiB and up to 60 utilization samples. The small chart shows the last 24 samples. On narrow cards, expand the row to see temperature, power and process counts.
- **Pause** stops polling and keeps the last readings on screen. **Resume** starts a fresh history. The app keeps samples in memory and closes SSH sessions when it exits.

### GPU states

nvatop applies the first matching rule in this table. The thresholds below are the defaults.

| State | Condition |
| --- | --- |
| Busy | GPU utilization is at least 10%. |
| Held | VRAM use is at least 2,000 MiB or a compute process is present. |
| Idle | GPU utilization is below 10%, VRAM use is below 2,000 MiB and the compute process count is zero. |
| Unknown (N/A) | The available readings do not establish a state. |

**Check reservations separately before starting a job.** An idle reading can occur during job startup. nvatop does not check scheduler reservations or device locks.

Each host runs two consecutive [nvidia-smi queries](https://docs.nvidia.com/deploy/nvidia-smi/index.html). The process count covers compute PIDs and excludes graphics-only processes. The app reports physical GPUs and does not track individual MIG instances. Missing readings appear as a dash. Averages use available readings, while VRAM and power totals require complete data from the GPUs in view.

## Configuration

Use **Settings** or edit `~/.config/nvatop/config.toml`. If `XDG_CONFIG_HOME` is an absolute path, the app reads `nvatop/config.toml` under that directory. Restart after editing the file manually. Saving from the app rewrites the file and removes comments.

```toml
hosts = ["gpu-a", "gpu-b"]
interval = 2
timeout = 8
idle_util_below = 10
idle_memory_below_mib = 2000
```

`interval` sets the polling period in seconds. `timeout` limits the total time in seconds for connection setup and one sample. Slow hosts skip missed intervals. When a host fails, the app excludes its readings from the summary and retries after the longer of five seconds or one polling interval. Register each physical server once to avoid double-counting GPUs. See [config.example.toml](config.example.toml) for a starting point.

## Development

Run the desktop app with `pnpm tauri dev`. Running `pnpm dev` alone starts the frontend without the Rust backend.

```sh
cargo fmt --check
cargo test --locked
cargo clippy --locked --all-targets -- -D warnings
pnpm test
pnpm build
```

The tests use local fixtures and make no connections to real hosts.

- [src/ssh.rs](src/ssh.rs) manages the SSH session and remote commands.
- [src/monitor.rs](src/monitor.rs) polls hosts concurrently with Tokio.
- [src/gpu.rs](src/gpu.rs) parses GPU readings, matches processes by UUID and determines device states.
- [src/main.rs](src/main.rs) exposes commands and update channels through Tauri 2.
- [ui/](ui/) contains the React and TypeScript interface, styled with Tailwind CSS. [useMonitor.ts](ui/useMonitor.ts) manages settings and samples with TanStack Query.
