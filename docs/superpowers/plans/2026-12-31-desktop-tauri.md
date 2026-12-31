# Paperclip Desktop (Tauri) Implementation Plan

**Goal:** A Tauri 2 window that starts or attaches to Paperclip.

**Architecture:** Plain Rust modules hold the logic (`node.rs`, `server.rs`);
`lib.rs` wires them to Tauri. A static loading page polls the startup state.

**Spec:** `docs/superpowers/specs/2026-12-31-desktop-tauri-design.md`

## Global Constraints

- Node.js 24.11 or newer; `paperclipai@2026.1221.0` pinned in one constant.
- `desktop/` stays outside the pnpm workspace; no server or UI change.
- The server page gets no Tauri commands.

## Review Focus

- App launched from a dock or menu has a short `PATH`: read it from the login shell.
- Stale `runtime-info.json`: ignored unless `/api/health` answers 200.
- Server exits during startup: show the error and log tail, not an endless spinner.
- Close during startup: the child tree is stopped.
- A server this app did not start is never stopped.

## Tasks

- [ ] **1. Logic, test first** (`desktop/src-tauri/src/{node,server}.rs`)
  - `parse_node_version(&str) -> Option<(u32,u32,u32)>`, `node_is_supported(&str) -> bool`
    (`v24.11.0` yes, `v24.10.9` and `v22.22.0` no, `v25.0.0` yes, garbage no).
  - `runtime_info_path(home, instance) -> PathBuf`, `read_dashboard_url(&Path) -> Option<String>`
    (only `schemaVersion` 1 with an `http://` URL).
  - `is_healthy(url) -> bool` (200 yes, 503 and closed port no).
  - `ServerProcess::spawn(Command)`, `stop()`, `exited()`, `log_tail()`:
    `stop` ends the whole tree; the tail keeps the last 40 lines.
  - Run `cargo test`; see failures, implement, see passes; commit.
- [ ] **2. App** (`lib.rs`, `main.rs`, `tauri.conf.json`, `ui/index.html`, icons)
  - Commands `get_state() -> State{phase,url,error,log}` and `retry()`.
  - Single instance; external links and new windows open in the system browser;
    stop the owned server on exit; 10 minute startup limit. Commit.
- [ ] **3. Real run on Linux** under Xvfb with Node 24: fresh start, attach,
  close stops only an owned server, missing Node screen. Screenshot each. Commit fixes.
- [ ] **4. Docs** `desktop/README.md`, repo map line in `AGENTS.md`. Commit, push.
