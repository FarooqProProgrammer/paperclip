# Paperclip desktop: something you can hand to others

Status: approved. Builds on `2026-12-31-desktop-tauri-design.md`.

## Intent

Someone else can download the desktop app, install it and leave their agents
running, without this repository or a terminal.

## Goals

1. Closing the window keeps Paperclip running. A tray icon reopens the window,
   and "Quit" in the tray stops the server the app started.
2. A change under `desktop/` is tested and built on Windows, macOS and Linux.
3. Installers for all three can be downloaded from this repository's GitHub
   releases page.

## Non-goals

- Auto-update. It is the next step, once releases work.
- Paid code signing or notarization. Windows and macOS will warn on install.
- Bundling Node.js. Recipients still install Node.js 24.11 or newer.
- A gentle server stop on Windows.
- Any change to the server, the web UI or the existing workflows.

## Rules

- A server the app did not start is never stopped, from the tray or otherwise.
- Opening the app again, or clicking its Dock icon on macOS, shows the hidden
  window. This also covers Linux desktops that show no tray.
- If the tray cannot be created, closing the window quits as it does today, so
  the app is never left running with no way back.
- Releases start only from a `desktop-v*` tag and are created as drafts, so
  nothing reaches other people until the owner publishes it.

## Approaches

| Approach | Trade-off |
| --- | --- |
| A. Tray, a desktop-only check workflow and a tag-triggered release (chosen) | Self-contained; recipients see install warnings and need Node.js |
| B. Installers built by hand on each system | No CI to maintain; needs three machines and is easy to get wrong |
| C. A, plus bundled Node.js and signing | Smoothest install; much more work and a yearly cost for certificates |

## Builder's calls

- Menu wording: "Open Paperclip" and "Quit".
- macOS gets one universal installer, ad-hoc signed (free), because an unsigned
  download is reported as damaged on Apple Silicon.
- Linux builds use the oldest hosted Ubuntu, so the result runs on more systems.
- `desktop/` stays outside the pnpm workspace.

## Verification

Rust tests in CI on all three systems, then a manual install of the draft
release. This machine has no Rust toolchain, so nothing Rust can run locally
until one is installed.
