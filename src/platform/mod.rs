#[cfg(target_os = "windows")]
mod windows;
#[cfg(target_os = "windows")]
pub use windows::*;

#[cfg(not(target_os = "windows"))]
mod unix;
#[cfg(not(target_os = "windows"))]
pub use unix::*;

use std::process::Command;

pub fn open_data_folder() {
    open_folder(&crate::config::app_data_dir());
}

pub fn open_folder(dir: &std::path::Path) {
    #[cfg(target_os = "windows")]
    let _ = Command::new("explorer").arg(&dir).spawn();
    #[cfg(target_os = "macos")]
    let _ = Command::new("open").arg(&dir).spawn();
    #[cfg(target_os = "linux")]
    let _ = Command::new("xdg-open").arg(&dir).spawn();
}

pub fn hidden_cmd(program: &str) -> Command {
    let mut cmd = Command::new(program);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    cmd
}

/// Opens a URL in the user's default browser with their normal profile (no debugging flags).
pub fn open_url_in_default_browser(url: &str) -> Result<String, String> {
    #[cfg(target_os = "windows")]
    let res = hidden_cmd("cmd").args(["/C", "start", "", url]).spawn();
    #[cfg(target_os = "macos")]
    let res = Command::new("open").arg(url).spawn();
    #[cfg(target_os = "linux")]
    let res = Command::new("xdg-open").arg(url).spawn();
    res.map(|_| "Opened TradingView Web in your browser".to_string())
        .map_err(|e| format!("Failed to open browser: {e}"))
}

/// The page where the user turns on "remote debugging" for their own browser.
pub fn remote_debugging_page(browser: &str) -> &'static str {
    if browser == "Edge" { "edge://inspect/#remote-debugging" } else { "chrome://inspect/#remote-debugging" }
}

/// Brings up the user's browser (in the profile used last, so no profile picker) for setting up
/// remote debugging. Chrome refuses chrome:// and about: pages passed on the command line (it
/// opens a New Tab instead; checked on Chrome 158), so the page address is put on the clipboard
/// by the caller and the user pastes it.
pub fn open_remote_debugging_setting(browser: &str, profile: Option<&str>) -> Result<(), String> {
    let profile_arg = profile.map(|p| format!("--profile-directory={p}"));
    #[cfg(target_os = "windows")]
    {
        let exe = match browser {
            "Edge" => "msedge",
            "Brave" => "brave",
            _ => "chrome",
        };
        let mut cmd = hidden_cmd("cmd");
        cmd.args(["/C", "start", "", exe]);
        if let Some(a) = &profile_arg {
            cmd.arg(a);
        }
        return cmd.spawn().map(|_| ()).map_err(|e| e.to_string());
    }
    #[cfg(target_os = "macos")]
    {
        let app = match browser {
            "Edge" => "Microsoft Edge",
            "Brave" => "Brave Browser",
            _ => "Google Chrome",
        };
        let mut cmd = Command::new("open");
        cmd.args(["-a", app, "--args"]);
        if let Some(a) = &profile_arg {
            cmd.arg(a);
        }
        return cmd.spawn().map(|_| ()).map_err(|e| e.to_string());
    }
    #[cfg(target_os = "linux")]
    {
        let exe = match browser {
            "Edge" => "microsoft-edge",
            "Brave" => "brave-browser",
            _ => "google-chrome",
        };
        let mut cmd = Command::new(exe);
        if let Some(a) = &profile_arg {
            cmd.arg(a);
        }
        return cmd.spawn().map(|_| ()).map_err(|e| e.to_string());
    }
    #[allow(unreachable_code)]
    Err("unsupported platform".into())
}
