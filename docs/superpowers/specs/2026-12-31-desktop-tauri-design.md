# Paperclip desktop app (Tauri)

## Intent

Open Paperclip by clicking an icon, without a terminal, in a lightweight app.

## Goals

- A new `desktop/` folder holding a Tauri 2 app.
- On open: if Paperclip is already running (for example as the background
  service), show it. Otherwise start it and show it when it is healthy.
- On close: stop the server only if this app started it.
- While starting, show a loading screen. If Node.js is missing or too old, or
  startup fails, show the reason and the last log lines, with a retry button.
- Only one app window at a time.

## Non-goals

Bundling Node.js, auto-update, tray icon, code signing, app store release,
and any change to the server or UI.

## Constraints

- Node.js 24.11 or newer must already be installed.
- The first start downloads Paperclip from npm, so it needs internet and takes
  longer.
- Data stays in the normal Paperclip home, shared with the CLI.

## Approaches

| Approach | Trade-off |
| --- | --- |
| A. Tauri shell runs the published `paperclipai` package (chosen) | Small, works without this repository; does not include unreleased local code changes |
| B. Tauri shell runs `pnpm dev` from a local checkout | Includes local changes; needs the repository, pnpm and a build, and starts slowly |
| C. Tauri shell with bundled Node.js and server | Nothing to install; much larger and harder to build |

The user chose Tauri over a PWA and over Electron. A, B and C are the ways to
use Tauri; A is the author's pick.

## How

- The app runs `npx --yes paperclipai@<pinned version> onboard --yes --no-install-service`.
  Onboarding keeps an existing config. The version is pinned in one constant.
- The address comes from `runtime-info.json` in the instance folder, because
  the server moves to another port when 3100 is busy. It is accepted only when
  `/api/health` answers.
- `PAPERCLIP_NO_BROWSER=true`, so no browser tab opens beside the app.
- The server's web page gets no access to Tauri commands. Links to other sites
  open in the system browser.
- Stopping covers the whole child process tree. On Linux and macOS it sends a
  normal termination signal first, so the embedded database shuts down cleanly.
  On Windows it force-stops the tree.
- `desktop/` stays outside the pnpm workspace, so the root lockfile and CI do
  not change.

## Platforms

The code targets Windows, macOS and Linux. It is built and checked on Linux
here. Each installer must be built on its own system.
