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

/// Opens the browser page where the user turns on "remote debugging" for their own browser.
/// chrome:// pages cannot be opened through the shell, so the browser program is started with it.
pub fn open_remote_debugging_setting(browser: &str) -> Result<(), String> {
    let page = if browser == "Edge" { "edge://inspect/#remote-debugging" } else { "chrome://inspect/#remote-debugging" };
    #[cfg(target_os = "windows")]
    {
        let exe = match browser {
            "Edge" => "msedge",
            "Brave" => "brave",
            _ => "chrome",
        };
        return hidden_cmd("cmd").args(["/C", "start", "", exe, page]).spawn().map(|_| ()).map_err(|e| e.to_string());
    }
    #[cfg(target_os = "macos")]
    {
        let app = match browser {
            "Edge" => "Microsoft Edge",
            "Brave" => "Brave Browser",
            _ => "Google Chrome",
        };
        return Command::new("open").args(["-a", app, page]).spawn().map(|_| ()).map_err(|e| e.to_string());
    }
    #[cfg(target_os = "linux")]
    {
        let exe = match browser {
            "Edge" => "microsoft-edge",
            "Brave" => "brave-browser",
            _ => "google-chrome",
        };
        return Command::new(exe).arg(page).spawn().map(|_| ()).map_err(|e| e.to_string());
    }
    #[allow(unreachable_code)]
    Err("unsupported platform".into())
}
