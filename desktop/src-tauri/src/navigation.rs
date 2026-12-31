//! Which links stay in the app window.

use tauri::Url;

/// True for a web link that belongs in the system browser.
pub fn is_external(target: &Url, server: Option<&str>) -> bool {
    if !matches!(target.scheme(), "http" | "https") || target.host_str() == Some("tauri.localhost") {
        return false;
    }
    let server = server.and_then(|url| Url::parse(url).ok());
    server.is_none_or(|server| server.origin() != target.origin())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn external(target: &str) -> bool {
        is_external(&Url::parse(target).unwrap(), Some("http://localhost:3100"))
    }

    #[test]
    fn server_and_app_pages_stay_inside() {
        assert!(!external("http://localhost:3100/PAP/dashboard"));
        assert!(!external("tauri://localhost/index.html"));
        assert!(!external("http://tauri.localhost/index.html"));
        assert!(!external("about:blank"));
    }

    #[test]
    fn other_sites_and_ports_open_outside() {
        assert!(external("https://docs.paperclip.ing/"));
        assert!(external("http://localhost:4000/"));
        assert!(external("http://localhost.evil.example:3100/"));
    }

    #[test]
    fn every_web_link_is_external_before_the_server_is_known() {
        assert!(is_external(&Url::parse("http://localhost:3100/").unwrap(), None));
    }
}
