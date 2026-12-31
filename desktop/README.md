# Paperclip desktop

A small [Tauri](https://tauri.app) window that runs Paperclip without a terminal.

On open it shows the Paperclip server that is already running, or starts one.
On close it stops the server only if it started it.

It runs the published `paperclipai` release pinned in `src-tauri/src/lib.rs`
(`PAPERCLIP_PACKAGE`), not the code in this repository.

## To use it

Install [Node.js](https://nodejs.org) 24.11 or newer. The first start downloads
Paperclip, so it needs internet and takes a few minutes. Data is stored in the
same place as for the CLI (`~/.paperclip`).

## To build it

Install [Rust](https://rustup.rs) and the
[Tauri prerequisites](https://tauri.app/start/prerequisites/) for your system.
Build each installer on its own system.

```sh
cd desktop
npm install
npm test        # Rust tests
npm run dev     # run from source
npm run build   # installers in src-tauri/target/release/bundle/
```

`desktop/` is not part of the pnpm workspace, so the repository's checks do not
cover it.

## Limits

- On Windows, closing the app force-stops the server, because a windowless
  process has no gentle stop signal there.
- PostgreSQL does not run as the `root` user, so neither does a first start.
- Links to other sites open in the system browser.
- No auto-update, tray icon or code signing.
