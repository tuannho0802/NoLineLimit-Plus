#[cfg(target_os = "windows")]
mod windows;
#[cfg(target_os = "windows")]
pub use windows::*;

#[cfg(not(target_os = "windows"))]
mod unix;
#[cfg(not(target_os = "windows"))]
pub use unix::*;

mod shortcuts;
pub use shortcuts::{ShortcutKind, ShortcutStatus};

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

/// Opens the folder that contains `file`, with the file selected where the OS supports it.
pub fn reveal_in_folder(file: &std::path::Path) {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let _ = Command::new("explorer").raw_arg(format!("/select,\"{}\"", file.display())).spawn();
    }
    #[cfg(target_os = "macos")]
    let _ = Command::new("open").arg("-R").arg(file).spawn();
    #[cfg(target_os = "linux")]
    if let Some(dir) = file.parent() {
        open_folder(dir);
    }
}

/// True when running from a cargo build folder (target/debug or target/release).
pub fn is_dev_build() -> bool {
    std::env::current_exe()
        .map(|p| {
            let s = p.to_string_lossy().replace('\\', "/").to_lowercase();
            s.contains("/target/debug/") || s.contains("/target/release/")
        })
        .unwrap_or(false)
}

/// Removes NoLineLimit: turns off start-with-OS, then (after this process exits) deletes the
/// program file and, when asked, the data folder. Returns what will be removed.
pub fn uninstall_self(delete_data: bool) -> Result<String, String> {
    let _ = set_os_autostart(false);
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let data = crate::config::app_data_dir();
    // Never delete anything that is not our own data folder.
    let data_ok = delete_data && data.file_name().and_then(|n| n.to_str()) == Some("NoLineLimit");
    let delete_exe = !is_dev_build();
    if !delete_exe && !data_ok {
        return Ok("Start with OS turned off (local build: program file kept)".to_string());
    }
    // Shortcuts would point at a deleted file; a local build keeps its file, so they stay.
    let removed_shortcuts = if delete_exe { remove_all_shortcuts() } else { Vec::new() };
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        let mut script = String::from("ping 127.0.0.1 -n 3 > nul");
        if delete_exe {
            script.push_str(&format!(" & del /f /q \"{}\"", exe.display()));
        }
        if data_ok {
            script.push_str(&format!(" & rmdir /s /q \"{}\"", data.display()));
        }
        hidden_cmd("cmd").raw_arg("/c").raw_arg(&script).spawn().map_err(|e| e.to_string())?;
    }
    #[cfg(not(target_os = "windows"))]
    {
        let q = |p: &std::path::Path| format!("'{}'", p.to_string_lossy().replace('\'', "'\\''"));
        let mut script = String::from("sleep 2");
        if delete_exe {
            script.push_str(&format!("; rm -f {}", q(&exe)));
        }
        if data_ok {
            script.push_str(&format!("; rm -rf {}", q(&data)));
        }
        Command::new("sh").arg("-c").arg(&script).spawn().map_err(|e| e.to_string())?;
    }
    Ok(format!(
        "Uninstalling: {}{}{}",
        if delete_exe { exe.display().to_string() } else { "program file kept (local build)".to_string() },
        if data_ok { format!(" + data {}", data.display()) } else { String::new() },
        if removed_shortcuts.is_empty() { String::new() } else { format!(" + shortcuts ({})", removed_shortcuts.join(", ")) }
    ))
}

/// Removes the Desktop and menu shortcuts NoLineLimit made. Returns which ones were removed.
/// A taskbar / Dock pin is the user's own and is not touched.
pub fn remove_all_shortcuts() -> Vec<String> {
    [ShortcutKind::Desktop, ShortcutKind::Menu]
        .into_iter()
        .filter(|k| matches!(remove_shortcut(*k), Ok(true)))
        .map(|k| k.label().to_string())
        .collect()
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
