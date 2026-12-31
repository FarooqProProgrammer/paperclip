mod navigation;
pub mod node;
pub mod server;

use std::path::PathBuf;
use std::process::Command;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::webview::NewWindowResponse;
use tauri::{AppHandle, Manager, RunEvent, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

use server::ServerProcess;

/// The published Paperclip release the app runs.
const PAPERCLIP_PACKAGE: &str = "paperclipai@2026.1221.0";
/// The first start downloads the package, so this is generous.
const STARTUP_LIMIT: Duration = Duration::from_secs(600);

#[derive(Clone, Default, Serialize)]
struct State {
    phase: &'static str,
    url: Option<String>,
    error: Option<String>,
    log: Vec<String>,
}

#[derive(Default)]
struct Inner {
    state: State,
    /// Only set for a server this app started.
    server: Option<ServerProcess>,
    closing: bool,
}

#[derive(Clone, Default)]
struct Shared(Arc<Mutex<Inner>>);

#[tauri::command]
fn get_state(shared: tauri::State<'_, Shared>) -> State {
    let inner = shared.0.lock().unwrap();
    let mut state = inner.state.clone();
    if let Some(server) = &inner.server {
        state.log = server.log_tail();
    }
    state
}

#[tauri::command]
fn retry(app: AppHandle) {
    start(app);
}

/// Attaches to a running server, or starts one, in the background.
fn start(app: AppHandle) {
    let shared = app.state::<Shared>().inner().clone();
    {
        let mut inner = shared.0.lock().unwrap();
        if inner.state.phase == "starting" || inner.state.phase == "ready" {
            return;
        }
        inner.state = State { phase: "starting", ..State::default() };
    }
    thread::spawn(move || match bring_up(&app, &shared) {
        Ok(url) => {
            {
                let mut inner = shared.0.lock().unwrap();
                inner.state.phase = "ready";
                inner.state.url = Some(url.clone());
            }
            if let (Some(window), Ok(url)) = (app.get_webview_window("main"), Url::parse(&url)) {
                let _ = window.navigate(url);
            }
        }
        Err(error) => {
            let failed = shared.0.lock().unwrap().server.take();
            let log = failed.as_ref().map(ServerProcess::log_tail).unwrap_or_default();
            if let Some(mut server) = failed {
                server.stop();
            }
            shared.0.lock().unwrap().state = State { phase: "error", url: None, error: Some(error), log };
        }
    });
}

fn bring_up(app: &AppHandle, shared: &Shared) -> Result<String, String> {
    let user_home = app.path().home_dir().map_err(|e| e.to_string())?;
    let info_path = server::runtime_info_path(
        &env_path("PAPERCLIP_HOME").unwrap_or_else(|| user_home.join(".paperclip")),
        &std::env::var("PAPERCLIP_INSTANCE_ID").unwrap_or_else(|_| "default".into()),
    );
    let running = || server::read_dashboard_url(&info_path).filter(|url| server::is_healthy(url));
    if let Some(url) = running() {
        return Ok(url);
    }

    let path = search_path();
    check_node(&path)?;
    let mut command = Command::new(if cfg!(windows) { "npx.cmd" } else { "npx" });
    command
        .args(["--yes", PAPERCLIP_PACKAGE, "onboard", "--yes", "--no-install-service"])
        // Not the current folder: npx would pick up a local package.json there.
        .current_dir(&user_home)
        .env("PATH", &path)
        .env("PAPERCLIP_NO_BROWSER", "true")
        .env("NO_COLOR", "1");
    {
        let mut inner = shared.0.lock().unwrap();
        if inner.closing {
            return Err("The app is closing.".into());
        }
        inner.server = Some(ServerProcess::spawn(command).map_err(|e| format!("Could not run npx: {e}"))?);
    }

    let deadline = Instant::now() + STARTUP_LIMIT;
    while Instant::now() < deadline {
        thread::sleep(Duration::from_millis(500));
        if let Some(url) = running() {
            return Ok(url);
        }
        let alive = shared.0.lock().unwrap().server.as_mut().is_some_and(|server| !server.exited());
        if !alive {
            return Err("Paperclip stopped while starting.".into());
        }
    }
    Err("Paperclip did not start within 10 minutes.".into())
}

fn env_path(name: &str) -> Option<PathBuf> {
    std::env::var_os(name).filter(|value| !value.is_empty()).map(PathBuf::from)
}

/// Apps opened from a dock or menu get a short `PATH`, so ask the login shell.
fn search_path() -> String {
    let current = std::env::var("PATH").unwrap_or_default();
    if cfg!(windows) {
        return current;
    }
    let (sender, receiver) = std::sync::mpsc::channel();
    thread::spawn(move || {
        let shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/sh".into());
        let script = format!("printf '\\n{}%s\\n' \"$PATH\"", node::PATH_MARKER);
        let output = Command::new(shell)
            .args(["-ilc", &script])
            .stdin(std::process::Stdio::null())
            .output();
        let _ = sender.send(output);
    });
    match receiver.recv_timeout(Duration::from_secs(5)) {
        Ok(Ok(output)) => node::extract_path(&String::from_utf8_lossy(&output.stdout)).unwrap_or(current),
        _ => current,
    }
}

fn check_node(path: &str) -> Result<(), String> {
    let needed = format!("Install Node.js {}.{} or newer, then retry.", node::MIN_NODE.0, node::MIN_NODE.1);
    let output = Command::new("node")
        .arg("--version")
        .env("PATH", path)
        .output()
        .map_err(|_| format!("Node.js was not found. {needed}"))?;
    let version = String::from_utf8_lossy(&output.stdout);
    if node::node_is_supported(&version) {
        Ok(())
    } else {
        Err(format!("Node.js {} is too old. {needed}", version.trim()))
    }
}

fn stop_owned_server(shared: &Shared) {
    let server = {
        let mut inner = shared.0.lock().unwrap();
        inner.closing = true;
        inner.server.take()
    };
    if let Some(mut server) = server {
        server.stop();
    }
}

/// Opens a link in the system browser when it does not belong in the app.
fn open_if_external(app: &AppHandle, url: &Url) -> bool {
    let server = app.state::<Shared>().0.lock().unwrap().state.url.clone();
    let external = navigation::is_external(url, server.as_deref());
    if external {
        let _ = app.opener().open_url(url.as_str(), None::<&str>);
    }
    external
}

pub fn run() {
    tauri::Builder::default()
        // Must be the first plugin.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .manage(Shared::default())
        .invoke_handler(tauri::generate_handler![get_state, retry])
        .setup(|app| {
            let navigation = app.handle().clone();
            let new_window = app.handle().clone();
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Paperclip")
                .inner_size(1280.0, 820.0)
                .min_inner_size(400.0, 500.0)
                // Keeps the web page's own drag and drop working.
                .disable_drag_drop_handler()
                .on_navigation(move |url| !open_if_external(&navigation, url))
                .on_new_window(move |url, _| {
                    if !open_if_external(&new_window, &url) {
                        if let Some(window) = new_window.get_webview_window("main") {
                            let _ = window.navigate(url);
                        }
                    }
                    NewWindowResponse::Deny
                })
                .build()?;
            // A logout or Ctrl-C must also stop the server.
            let signalled = app.handle().clone();
            ctrlc::set_handler(move || signalled.exit(0))?;
            start(app.handle().clone());
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("failed to start Paperclip")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                stop_owned_server(app.state::<Shared>().inner());
            }
        });
}
