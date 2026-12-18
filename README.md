![nvatop](docs/images/nvatop.png)

Monitor NVIDIA GPUs across multiple SSH hosts in one macOS window.

![The nvatop dashboard showing 16 GPUs across four hosts in a 2×2 grid](docs/images/dashboard.jpg)

_The screenshot uses sample data._

## Installation

1. On a Mac with Apple Silicon, download the `.dmg` file from the [latest release](https://github.com/jcooky/nvatop/releases/latest).
2. Open the disk image and drag `nvatop.app` to **Applications**.
3. Eject the disk image and open nvatop from **Applications**.

The v0.2.0 app uses an ad hoc signature and has not been notarized by Apple. [macOS may block it on first launch](https://support.apple.com/en-us/102445). You can also [build from source](CONTRIBUTING.md#build-from-source).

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
- Use the two buttons to the left of the title to toggle the sidebar and the GPU summary independently. Click the mint nvatop icon to reopen the sidebar.
- Drag a host in the sidebar or drag a card header to change the order in both views. You can also focus a drag handle, press **Space**, move with the arrow keys and press **Space** to drop or **Esc** to cancel.
- nvatop remembers panel visibility, host order and grid layout on this Mac. Reordering keeps SSH sessions and GPU history intact.
- Use **Auto** to fit cards to the window, or choose **1×1** through **4×4** to set the maximum number of hosts per row.
- Turn on **Idle only** to filter the list. The summary still includes every GPU in the selected view.
- Expand a GPU row to inspect the device ID, memory use and up to 60 utilization samples.
- Click **Pause** to stop polling and keep the last readings on screen. **Resume** starts a fresh history.

By default, **Idle** means utilization is below 10%, VRAM use is below 2,000 MiB and no compute processes were detected. Check job reservations separately before using a GPU.
