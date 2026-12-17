# Contributing to nvatop

Keep code, comments, documentation, UI text and commit messages in English.

## Build from source

On macOS, install Xcode Command Line Tools, Rust, Node.js 26 and pnpm 11. If you use nvm, run `nvm install` after cloning to install and activate the version in [`.nvmrc`](.nvmrc). In later sessions, run `nvm use` from the repository root.

```sh
git clone https://github.com/jcooky/nvatop.git
cd nvatop
pnpm install --frozen-lockfile
pnpm tauri build --bundles app
```

The app bundle is at `target/release/bundle/macos/nvatop.app`. Copy it to your Applications folder or open it directly.

```sh
open target/release/bundle/macos/nvatop.app
```

## Run locally

From the repository root, run `pnpm tauri dev` to start the desktop app. Running `pnpm dev` alone starts the frontend without the Rust backend.

The app uses the system OpenSSH client and reads `~/.config/nvatop/config.toml`. An absolute `XDG_CONFIG_HOME` changes the configuration directory. To keep development hosts separate from your usual settings, start with an empty directory.

```sh
XDG_CONFIG_HOME="$(mktemp -d)" pnpm tauri dev
```

See [config.example.toml](config.example.toml) for the supported fields. Use sample data for public screenshots and keep private SSH aliases, addresses and credentials out of commits.

## Format and lint

Run `pnpm format` to apply rustfmt and Prettier across the repository. Run `pnpm format:check` to check formatting without writing files.

- Rust uses [rustfmt.toml](rustfmt.toml) and Clippy. Install the components with `rustup component add rustfmt clippy` if needed.
- Prettier formats TypeScript, TSX, CSS, HTML, JSON and Markdown using [the project settings](.prettierrc.json). Generated files and the pnpm lockfile are excluded.

`pnpm lint` checks formatting, runs Clippy with warnings treated as errors and checks TypeScript types with `tsc --noEmit`.

## Test changes

Run these checks from the repository root. The automated tests use local fixtures and do not connect to GPU servers.

```sh
pnpm lint
cargo test --locked
pnpm test
pnpm build
```

For dashboard changes, check the single-host view and the **Auto**, **2×2**, **3×3** and **4×4** layouts. Verify that expanding a row, changing the layout and filtering idle GPUs work at narrow and wide window sizes.

## Project structure

- [src/ssh.rs](src/ssh.rs) manages the persistent SSH sessions and remote commands.
- [src/monitor.rs](src/monitor.rs) polls hosts concurrently with Tokio and handles timeouts and retries.
- [src/gpu.rs](src/gpu.rs) parses readings, matches processes by GPU UUID and determines device states.
- [src/main.rs](src/main.rs) exposes Tauri commands and update channels.
- [ui/](ui/) contains the React and TypeScript dashboard, styled with Tailwind CSS. [useMonitor.ts](ui/useMonitor.ts) manages settings and samples with TanStack Query.

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) for every commit. Start with a type, add a scope when useful and describe the change in the imperative.

```text
feat(ui): add a compact host layout
fix(ssh): reconnect after a query timeout
test(gpu): cover incomplete memory readings
docs: explain how to configure SSH aliases
```

Use `!` before the colon for a breaking change and explain the migration in the commit body.

To check the title format when committing locally, install the included Git hook. This command preserves an existing hook. If you already have one, integrate the check into it instead.

```sh
cp -n scripts/commit-msg "$(git rev-parse --git-path hooks)/commit-msg"
```
