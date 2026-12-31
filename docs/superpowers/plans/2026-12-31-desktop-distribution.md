# Desktop distribution Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A desktop app others can download, install and leave running.

**Architecture:** One new workflow checks and builds `desktop/`, and drafts a release on a tag. The tray lives in a new `tray.rs`; `lib.rs` only wires it in.

**Tech Stack:** Tauri 2, Rust, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-31-desktop-distribution-design.md`

## Global Constraints

- A server the app did not start is never stopped.
- No server, web UI or existing workflow changes. `desktop/` stays outside the pnpm workspace.
- Node.js 24.11 or newer for recipients; no auto-update, paid signing or bundled Node.
- Releases only from `desktop-v*` tags, always as drafts.
- Commit by explicit path only. Other uncommitted work may be in the main folder, so execute in a separate worktree.
- No Rust toolchain on this machine: Rust is verified by the workflow from Task 1, which needs a pushed branch. Ask before pushing.

## Review Focus

- Linux desktop with no visible tray: opening the app again shows the hidden window.
- Tray creation fails: closing the window quits.
- Quit while Paperclip is still starting: the whole child process tree stops.
- macOS Cmd+Q and Dock click: Cmd+Q stops the owned server; Dock click shows the window.
- Tag that does not match the app version: the release fails instead of publishing mislabelled installers.

---

### Task 1: Check and build workflow

**Files:**
- Create: `.github/workflows/desktop.yml`
- Modify: `desktop/src-tauri/src/server.rs` (test `stop_ends_the_whole_process_tree`)

**Interfaces:**
- Produces: job `build`, matrix `ubuntu-22.04`, `windows-latest`, `macos-latest`, uploading installers as artifacts named `desktop-${{ matrix.os }}`.

- [ ] **Step 1: Make the process-tree test meaningful on macOS**

It reads `/proc`, which macOS lacks, so it passes there without checking anything. Replace the `/proc` assertion with one under `#[cfg(target_os = "linux")]` (unchanged) and one for other Unix:

```rust
#[cfg(not(target_os = "linux"))]
// SAFETY: signal 0 only checks that the process exists.
assert_ne!(unsafe { libc::kill(grandchild, 0) }, 0, "grandchild alive");
```

- [ ] **Step 2: Write the workflow**

- Triggers: `pull_request` and `push` to `master` filtered to `desktop/**` and `.github/workflows/desktop.yml`; `push` tags `desktop-v*`; `workflow_dispatch`.
- `permissions: contents: read`. No secrets.
- Steps in `desktop/`: checkout, Node 24, stable Rust, `npm ci`, `npm test`, `npm run build`, upload from `src-tauri/target/**/release/bundle/` the `.deb`, `.AppImage`, `.msi`, `.exe`, `.dmg` files, failing if none are found.
- Linux packages: `libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev libssl-dev patchelf build-essential`.
- macOS: add targets `aarch64-apple-darwin` and `x86_64-apple-darwin`; build with `npm run build -- --target universal-apple-darwin`; set `APPLE_SIGNING_IDENTITY: "-"`.
- Pin actions to commit SHAs, as `release-smoke.yml` does in its later jobs.

- [ ] **Step 3: Check the repository's workflow rules still pass**

Run: `node --test scripts/__tests__/release-verify-workflow.test.mjs`
Expected: all tests pass

- [ ] **Step 4: Commit, then (with permission) push and read the run**

```bash
git add .github/workflows/desktop.yml desktop/src-tauri/src/server.rs
git commit -m "ci(desktop): test and build the app on three systems"
```

Expected: three green jobs, each with installers attached. Windows and macOS have never been built, so fix what the run shows before Task 2.

### Task 2: Tray and close-to-tray

**Files:**
- Create: `desktop/src-tauri/src/tray.rs`
- Modify: `desktop/src-tauri/src/lib.rs`, `desktop/src-tauri/Cargo.toml`, `desktop/README.md`

**Interfaces:**
- Produces: `tray::show_window(app: &AppHandle)`, `tray::create(app: &AppHandle) -> tauri::Result<()>`

No unit test: this is all window and tray wiring. It is proven by the manual checks below.

- [ ] **Step 1: Add the `tray-icon` feature to `tauri` in `Cargo.toml`**

- [ ] **Step 2: Implement `tray.rs`**

`show_window` shows, unminimizes and focuses window `main`. `create` builds a tray with the default window icon, tooltip `Paperclip`, and menu items `Open Paperclip` (`show_window`) and `Quit` (`app.exit(0)`, so the existing `RunEvent::Exit` handler stops an owned server).

- [ ] **Step 3: Wire it into `lib.rs`**

- Call `tray::create` in `setup`; record success in a managed `TrayReady(bool)`. On error, log it and continue.
- On `WindowEvent::CloseRequested`, only if `TrayReady` is true: `api.prevent_close()` and hide the window.
- Single-instance callback calls `tray::show_window`.
- On macOS, `RunEvent::Reopen` calls `tray::show_window`.

- [ ] **Step 4: Update `desktop/README.md`**

Describe close and Quit behavior; remove "tray icon" from Limits.

- [ ] **Step 5: Commit, push, confirm the three jobs are green**

```bash
git add desktop/src-tauri desktop/README.md
git commit -m "feat(desktop): keep running in the tray"
```

- [ ] **Step 6: Manual checks on an installer from the run**

Each must hold: close hides and the dashboard stays reachable in a browser; Open Paperclip and launching again both show the window; Quit stops a server the app started; Quit leaves a server started by the CLI running; Quit during first start leaves no `node` process. On macOS also check Cmd+Q and Dock click.

### Task 3: Draft releases

**Files:**
- Modify: `.github/workflows/desktop.yml`, `desktop/README.md`

**Interfaces:**
- Consumes: the `desktop-*` artifacts from job `build`.

- [ ] **Step 1: Add job `release`**

`needs: build`, runs only on `refs/tags/desktop-v*`, `permissions: contents: write`. Fail unless the tag equals `desktop-v` plus `version` in `desktop/src-tauri/tauri.conf.json`. Then download the artifacts and run `gh release create "$GITHUB_REF_NAME" --draft` with every installer and notes stating: Node.js 24.11+ is required, the first start needs internet, and the installers are unsigned, with how to open them on Windows (More info, Run anyway) and macOS (Privacy & Security, Open Anyway).

- [ ] **Step 2: Document releasing in `desktop/README.md`**

Where to download; to release, set the version in `tauri.conf.json`, `Cargo.toml` and `package.json`, then push tag `desktop-v<version>` and publish the draft.

- [ ] **Step 3: Run the workflow test again, then commit**

```bash
node --test scripts/__tests__/release-verify-workflow.test.mjs
git add .github/workflows/desktop.yml desktop/README.md
git commit -m "ci(desktop): draft a release from a desktop tag"
```

- [ ] **Step 4: With permission, push tag `desktop-v0.1.0`**

Expected: a draft release with Linux, Windows and macOS installers. The owner installs one and publishes.
