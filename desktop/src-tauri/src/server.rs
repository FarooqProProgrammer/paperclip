//! Finding, starting and stopping the Paperclip server.

use std::collections::VecDeque;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpStream, ToSocketAddrs};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;
#[cfg(unix)]
use std::time::Instant;

pub const LOG_LINES: usize = 40;
#[cfg(unix)]
const STOP_GRACE: Duration = Duration::from_secs(20);
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

pub fn runtime_info_path(home: &Path, instance: &str) -> PathBuf {
    home.join("instances").join(instance).join("runtime-info.json")
}

pub fn read_dashboard_url(path: &Path) -> Option<String> {
    let info: serde_json::Value = serde_json::from_slice(&std::fs::read(path).ok()?).ok()?;
    if info.get("schemaVersion")?.as_u64()? != 1 {
        return None;
    }
    let url = info.get("dashboardUrl")?.as_str()?;
    url.starts_with("http://").then(|| url.to_string())
}

/// True when `GET <url>/api/health` answers 200.
pub fn is_healthy(url: &str) -> bool {
    health_request(url).unwrap_or(false)
}

fn health_request(url: &str) -> Option<bool> {
    let authority = url.strip_prefix("http://")?.split('/').next()?;
    let timeout = Duration::from_secs(2);
    let mut stream = authority
        .to_socket_addrs()
        .ok()?
        .find_map(|address| TcpStream::connect_timeout(&address, timeout).ok())?;
    stream.set_read_timeout(Some(timeout)).ok()?;
    write!(stream, "GET /api/health HTTP/1.1\r\nHost: {authority}\r\nConnection: close\r\n\r\n").ok()?;
    let mut status = String::new();
    BufReader::new(stream).read_line(&mut status).ok()?;
    Some(status.split_whitespace().nth(1) == Some("200"))
}

/// A server process tree that this app started.
pub struct ServerProcess {
    child: Child,
    log: Arc<Mutex<VecDeque<String>>>,
}

fn collect(stream: impl Read + Send + 'static, log: Arc<Mutex<VecDeque<String>>>) {
    thread::spawn(move || {
        // Keep draining even on invalid UTF-8, so the child never blocks on a full pipe.
        for line in BufReader::new(stream).split(b'\n').map_while(Result::ok) {
            let mut log = log.lock().unwrap();
            if log.len() == LOG_LINES {
                log.pop_front();
            }
            log.push_back(String::from_utf8_lossy(&line).trim_end().to_string());
        }
    });
}

impl ServerProcess {
    pub fn spawn(mut command: Command) -> std::io::Result<Self> {
        command.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
        #[cfg(unix)]
        std::os::unix::process::CommandExt::process_group(&mut command, 0);
        #[cfg(windows)]
        std::os::windows::process::CommandExt::creation_flags(&mut command, CREATE_NO_WINDOW);
        let mut child = command.spawn()?;
        let log = Arc::new(Mutex::new(VecDeque::new()));
        collect(child.stdout.take().expect("piped stdout"), log.clone());
        collect(child.stderr.take().expect("piped stderr"), log.clone());
        Ok(Self { child, log })
    }

    pub fn exited(&mut self) -> bool {
        !matches!(self.child.try_wait(), Ok(None))
    }

    pub fn log_tail(&self) -> Vec<String> {
        self.log.lock().unwrap().iter().cloned().collect()
    }

    /// Asks the tree to shut down, and forces it after a grace period.
    #[cfg(unix)]
    pub fn stop(&mut self) {
        let group = -(self.child.id() as i32);
        // SAFETY: kill only sends a signal; the group is the one created at spawn.
        unsafe { libc::kill(group, libc::SIGTERM) };
        let deadline = Instant::now() + STOP_GRACE;
        while Instant::now() < deadline {
            let _ = self.child.try_wait();
            // SAFETY: signal 0 only checks that the group still has a member.
            if unsafe { libc::kill(group, 0) } != 0 {
                return;
            }
            thread::sleep(Duration::from_millis(100));
        }
        // SAFETY: as above.
        unsafe { libc::kill(group, libc::SIGKILL) };
        let _ = self.child.wait();
    }

    /// Windows has no termination signal for a windowless console tree, so this forces it.
    #[cfg(windows)]
    pub fn stop(&mut self) {
        let mut taskkill = Command::new("taskkill");
        taskkill.args(["/PID", &self.child.id().to_string(), "/T", "/F"]);
        std::os::windows::process::CommandExt::creation_flags(&mut taskkill, CREATE_NO_WINDOW);
        let _ = taskkill.status();
        let _ = self.child.wait();
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;

    fn temp_file(name: &str, content: &str) -> PathBuf {
        let path = std::env::temp_dir().join(format!("pc-desktop-{}-{name}", std::process::id()));
        std::fs::write(&path, content).unwrap();
        path
    }

    fn serve_once(status: &'static str) -> String {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut buf = [0u8; 1024];
            let _ = stream.read(&mut buf);
            let _ = write!(stream, "HTTP/1.1 {status}\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
        });
        url
    }

    #[test]
    fn runtime_info_lives_in_the_instance_folder() {
        assert_eq!(
            runtime_info_path(Path::new("/h"), "default"),
            PathBuf::from("/h/instances/default/runtime-info.json")
        );
    }

    #[test]
    fn reads_only_valid_runtime_info() {
        let good = temp_file("good", r#"{"schemaVersion":1,"dashboardUrl":"http://localhost:3101"}"#);
        assert_eq!(read_dashboard_url(&good).as_deref(), Some("http://localhost:3101"));
        for (name, bad) in [
            ("schema", r#"{"schemaVersion":2,"dashboardUrl":"http://localhost:1"}"#),
            ("scheme", r#"{"schemaVersion":1,"dashboardUrl":"file:///etc/passwd"}"#),
            ("junk", "not json"),
        ] {
            assert_eq!(read_dashboard_url(&temp_file(name, bad)), None, "{name}");
        }
        assert_eq!(read_dashboard_url(Path::new("/does/not/exist")), None);
    }

    #[test]
    fn healthy_only_when_health_returns_200() {
        assert!(is_healthy(&serve_once("200 OK")));
        assert!(!is_healthy(&serve_once("503 Service Unavailable")));
        let closed = TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap();
        assert!(!is_healthy(&format!("http://{closed}")));
    }

    #[cfg(unix)]
    #[test]
    fn stop_ends_the_whole_process_tree() {
        let mut command = Command::new("sh");
        command.args(["-c", "sleep 60 & echo $!; wait"]);
        let mut server = ServerProcess::spawn(command).unwrap();
        thread::sleep(Duration::from_millis(300));
        let grandchild: i32 = server.log_tail()[0].trim().parse().unwrap();
        server.stop();
        thread::sleep(Duration::from_millis(300));
        let status = std::fs::read_to_string(format!("/proc/{grandchild}/stat")).unwrap_or_default();
        assert!(status.is_empty() || status.contains(") Z "), "grandchild alive: {status}");
        assert!(server.exited());
    }

    #[cfg(unix)]
    #[test]
    fn keeps_only_the_last_log_lines_and_reports_exit() {
        let mut command = Command::new("sh");
        command.args(["-c", "i=0; while [ $i -lt 60 ]; do echo line$i; i=$((i+1)); done"]);
        let mut server = ServerProcess::spawn(command).unwrap();
        thread::sleep(Duration::from_millis(500));
        assert!(server.exited());
        let tail = server.log_tail();
        assert_eq!(tail.len(), LOG_LINES);
        assert_eq!(tail.last().unwrap(), "line59");
    }
}
