//! Node.js version check.

pub const MIN_NODE: (u32, u32, u32) = (24, 11, 0);

pub fn parse_node_version(raw: &str) -> Option<(u32, u32, u32)> {
    let version = raw.trim().strip_prefix('v')?.split('-').next()?;
    let mut parts = version.split('.').map(|part| part.parse().ok());
    Some((parts.next()??, parts.next()??, parts.next()??))
}

pub fn node_is_supported(raw: &str) -> bool {
    parse_node_version(raw).is_some_and(|version| version >= MIN_NODE)
}

pub const PATH_MARKER: &str = "__PC_PATH__";

/// Picks the marked `PATH` out of a login shell's output, which may hold other noise.
pub fn extract_path(output: &str) -> Option<String> {
    let path = output.lines().find_map(|line| line.strip_prefix(PATH_MARKER))?;
    (!path.is_empty()).then(|| path.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_node_version_output() {
        assert_eq!(parse_node_version("v24.11.0\n"), Some((24, 11, 0)));
        assert_eq!(parse_node_version("v26.0.1-nightly"), Some((26, 0, 1)));
        assert_eq!(parse_node_version("command not found"), None);
    }

    #[test]
    fn requires_at_least_24_11() {
        assert!(node_is_supported("v24.11.0"));
        assert!(node_is_supported("v25.0.0"));
        assert!(!node_is_supported("v24.10.9"));
        assert!(!node_is_supported("v22.22.0"));
        assert!(!node_is_supported(""));
    }

    #[test]
    fn finds_path_among_shell_noise() {
        assert_eq!(extract_path("hello\n__PC_PATH__/a:/b\nbye\n").as_deref(), Some("/a:/b"));
        assert_eq!(extract_path("__PC_PATH__\n"), None);
        assert_eq!(extract_path("no marker"), None);
    }
}
