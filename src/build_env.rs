//! Tells a packaged release (the NoLineLimit file downloaded from GitHub Releases) apart from a
//! local developer run (`cargo run`, `run.bat`, or a binary still inside the project's `target/`).
//!
//! Only a packaged release may download and install updates: a dev run must never overwrite
//! `target/.../NoLineLimit(.exe)` with the published binary or restart into it, because that
//! silently throws away the local changes being tested.
//!
//! Overrides (environment variables, read once at start):
//!   NLL_DEV=1                treat this run as dev (no automatic or manual install)
//!   NLL_FORCE_PACKAGED=1     treat this run as packaged (to test the updater from a local build)

use std::path::{Path, PathBuf};
use std::sync::OnceLock;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum RunEnv {
    /// Downloaded release binary: checks, downloads and installs updates.
    Packaged,
    /// Local build: checks and shows release notes only, never installs.
    Dev,
}

#[derive(Debug, Clone)]
pub struct RunEnvInfo {
    pub env: RunEnv,
    /// Short English reason, written to the activity log.
    pub reason: String,
}

static RUN_ENV: OnceLock<RunEnvInfo> = OnceLock::new();

pub fn run_env_info() -> &'static RunEnvInfo {
    RUN_ENV.get_or_init(|| {
        let exe = std::env::current_exe().ok();
        detect(
            cfg!(debug_assertions),
            |k| std::env::var(k).ok(),
            exe.as_deref(),
            |p| p.exists(),
        )
    })
}

pub fn run_env() -> RunEnv {
    run_env_info().env
}

pub fn is_dev() -> bool {
    run_env() == RunEnv::Dev
}

fn flag_on(v: Option<String>) -> bool {
    matches!(v.as_deref().map(|s| s.trim().to_ascii_lowercase()), Some(ref s) if s == "1" || s == "true" || s == "yes")
}

/// Pure detection, so it can be unit tested.
pub fn detect(
    debug_build: bool,
    env: impl Fn(&str) -> Option<String>,
    exe: Option<&Path>,
    exists: impl Fn(&Path) -> bool,
) -> RunEnvInfo {
    let mk = |env: RunEnv, reason: &str| RunEnvInfo { env, reason: reason.to_string() };
    if flag_on(env("NLL_FORCE_PACKAGED")) {
        return mk(RunEnv::Packaged, "NLL_FORCE_PACKAGED is set");
    }
    if flag_on(env("NLL_DEV")) {
        return mk(RunEnv::Dev, "NLL_DEV is set");
    }
    if debug_build {
        return mk(RunEnv::Dev, "debug build");
    }
    // `cargo run` exports these to the program it starts.
    if env("CARGO").is_some() || env("CARGO_MANIFEST_DIR").is_some() {
        return mk(RunEnv::Dev, "started by cargo");
    }
    if let Some(exe) = exe {
        if let Some(root) = cargo_project_root_of(exe, &exists) {
            return RunEnvInfo {
                env: RunEnv::Dev,
                reason: format!("binary inside project build folder ({})", root.display()),
            };
        }
    }
    mk(RunEnv::Packaged, "release binary")
}

/// If `exe` sits in `<project>/target/[<triple>/]{debug,release}/` next to a `Cargo.toml`,
/// returns `<project>`.
fn cargo_project_root_of(exe: &Path, exists: &impl Fn(&Path) -> bool) -> Option<PathBuf> {
    let dir = exe.parent()?;
    let profile = dir.file_name()?.to_string_lossy().to_ascii_lowercase();
    if profile != "release" && profile != "debug" {
        return None;
    }
    // target/release  or  target/<triple>/release
    let mut cur = dir.parent()?;
    for _ in 0..2 {
        if cur.file_name().map(|n| n.to_string_lossy().eq_ignore_ascii_case("target")).unwrap_or(false) {
            let root = cur.parent()?;
            if exists(&root.join("Cargo.toml")) {
                return Some(root.to_path_buf());
            }
            return None;
        }
        cur = cur.parent()?;
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    fn no_env(_: &str) -> Option<String> {
        None
    }

    #[test]
    fn downloaded_binary_is_packaged() {
        let exe = Path::new("/home/u/Downloads/NoLineLimit");
        let info = detect(false, no_env, Some(exe), |_| false);
        assert_eq!(info.env, RunEnv::Packaged);
    }

    #[test]
    fn debug_build_is_dev() {
        assert_eq!(detect(true, no_env, None, |_| false).env, RunEnv::Dev);
    }

    #[test]
    fn cargo_run_is_dev() {
        let env = |k: &str| (k == "CARGO").then(|| "/usr/bin/cargo".to_string());
        assert_eq!(detect(false, env, None, |_| false).env, RunEnv::Dev);
    }

    #[test]
    fn binary_in_target_release_next_to_cargo_toml_is_dev() {
        let exe = Path::new("/src/nll/target/release/NoLineLimit.exe");
        let info = detect(false, no_env, Some(exe), |p| p == Path::new("/src/nll/Cargo.toml"));
        assert_eq!(info.env, RunEnv::Dev);
        let exe2 = Path::new("/src/nll/target/x86_64-pc-windows-msvc/release/NoLineLimit.exe");
        let info2 = detect(false, no_env, Some(exe2), |p| p == Path::new("/src/nll/Cargo.toml"));
        assert_eq!(info2.env, RunEnv::Dev);
    }

    #[test]
    fn release_folder_without_cargo_toml_is_packaged() {
        let exe = Path::new("/apps/target/release/NoLineLimit");
        assert_eq!(detect(false, no_env, Some(exe), |_| false).env, RunEnv::Packaged);
    }

    #[test]
    fn overrides_win() {
        let force = |k: &str| (k == "NLL_FORCE_PACKAGED").then(|| "1".to_string());
        assert_eq!(detect(true, force, None, |_| true).env, RunEnv::Packaged);
        let dev = |k: &str| (k == "NLL_DEV").then(|| "true".to_string());
        assert_eq!(detect(false, dev, None, |_| false).env, RunEnv::Dev);
    }
}
