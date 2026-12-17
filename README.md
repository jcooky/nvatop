![nvatop](docs/images/nvatop.png)

Monitor NVIDIA GPUs across multiple SSH hosts in one macOS window.

![The nvatop dashboard showing 16 GPUs across four hosts in a 2×2 grid](docs/images/dashboard.jpg)

*The screenshot uses sample data.*

## Installation

1. [Build the macOS app from source](CONTRIBUTING.md#build-from-source). Prebuilt downloads are not available yet.
2. Copy `nvatop.app` to your Applications folder and open it.

## Usage

### Connect your hosts

1. Make sure each server has `sh` and `nvidia-smi`. Verify its SSH host key and check that you can run the following command without a password prompt. Replace `gpu-a` with your SSH alias.

   ```sh
   ssh -o BatchMode=yes gpu-a nvidia-smi -L
   ```

2. Click **Add host** or **+** next to **Hosts**. Enter one alias from `~/.ssh/config` or one `user@host` per field.
3. Click **Save and apply**. Open **Settings** to change hosts, the refresh interval or idle thresholds.

### Monitor GPUs

- Choose **All GPUs** to compare hosts or select a host in the sidebar to focus on it.
- Use **Auto** to fit cards to the window, or choose **1×1** through **4×4** to set the maximum number of hosts per row.
- Turn on **Idle only** to filter the list. The summary still includes every GPU in the selected view.
- Expand a GPU row to inspect the device ID, memory use and up to 60 utilization samples.
- Click **Pause** to stop polling and keep the last readings on screen. **Resume** starts a fresh history.

By default, **Idle** means utilization is below 10%, VRAM use is below 2,000 MiB and no compute processes were detected. Check job reservations separately before using a GPU.
