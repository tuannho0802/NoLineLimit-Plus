use std::path::PathBuf;
use std::process::Command;
use std::time::Duration;

pub fn set_os_autostart(enabled: bool) -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let exe_str = exe.to_string_lossy().to_string();

    #[cfg(target_os = "macos")]
    {
        let plist = dirs::home_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join("Library/LaunchAgents/com.nolinelimit.app.plist");
        if enabled {
            if let Some(parent) = plist.parent() {
                let _ = std::fs::create_dir_all(parent);
            }
            let safe_exe = exe_str
                .replace('&', "&amp;")
                .replace('<', "&lt;")
                .replace('>', "&gt;");
            let body = format!(
                "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\">\n<plist version=\"1.0\"><dict><key>Label</key><string>com.nolinelimit.app</string><key>ProgramArguments</key><array><string>{safe_exe}</string><string>--background</string></array><key>RunAtLoad</key><true/></dict></plist>"
            );
            std::fs::write(&plist, body).map_err(|e| e.to_string())?;
        } else {
            let _ = std::fs::remove_file(&plist);
        }
        return Ok(());
    }

    #[cfg(target_os = "linux")]
    {
        let desktop = dirs::config_dir()
            .unwrap_or_else(|| dirs::home_dir().unwrap_or_else(|| PathBuf::from(".")).join(".config"))
            .join("autostart/nolinelimit.desktop");
        if enabled {
            if let Some(parent) = desktop.parent() {
                let _ = std::fs::create_dir_all(parent);
            }
            let safe_exe = exe_str.replace('\\', "\\\\").replace('"', "\\\"");
            let body = format!(
                "[Desktop Entry]\nType=Application\nName=NoLineLimit\nExec=\"{safe_exe}\" --background\nX-GNOME-Autostart-enabled=true\n"
            );
            std::fs::write(&desktop, body).map_err(|e| e.to_string())?;
        } else {
            let _ = std::fs::remove_file(&desktop);
        }
        return Ok(());
    }

    #[allow(unreachable_code)]
    Ok(())
}

pub fn trim_working_set() {}

pub struct SingleInstanceGuard(std::path::PathBuf);

impl Drop for SingleInstanceGuard {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

pub fn acquire_single_instance(_restore_if_exists: bool) -> Option<SingleInstanceGuard> {
    let lock_path = crate::config::app_data_dir().join("nolinelimit.pid");
    if let Ok(pid_str) = std::fs::read_to_string(&lock_path) {
        if let Ok(pid) = pid_str.trim().parse::<u32>() {
            if Command::new("kill")
                .args(["-0", &pid.to_string()])
                .output()
                .map(|o| o.status.success())
                .unwrap_or(false)
            {
                return None;
            }
        }
    }
    let _ = std::fs::write(&lock_path, std::process::id().to_string());
    Some(SingleInstanceGuard(lock_path))
}

pub fn show_notification(title: &str, body: &str) {
    #[cfg(target_os = "macos")]
    {
        let safe_title = title.replace('\\', "\\\\").replace('"', "\\\"");
        let safe_body = body.replace('\\', "\\\\").replace('"', "\\\"");
        let script = format!("display notification \"{safe_body}\" with title \"{safe_title}\"");
        let _ = Command::new("osascript").args(["-e", &script]).spawn();
    }

    #[cfg(target_os = "linux")]
    {
        let _ = Command::new("notify-send")
            .args(["--app-name=NoLineLimit", title, body])
            .spawn();
    }
}

/// Replaces `cur_exe` with `new_exe` and starts it again with `args` (for example `--background`
/// when the update was installed while the app sat in the tray).
pub fn apply_binary_update(cur_exe: &std::path::Path, new_exe: &std::path::Path, args: &[&str]) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    let mut perms = std::fs::metadata(new_exe).map_err(|e| e.to_string())?.permissions();
    perms.set_mode(0o755);
    std::fs::set_permissions(new_exe, perms).map_err(|e| e.to_string())?;
    if std::fs::rename(new_exe, cur_exe).is_err() {
        // Different file systems (update staged in the data folder): copy next to the running
        // file, then swap by rename (copying over a running binary fails with "text file busy").
        let tmp = cur_exe.with_extension("nll-new");
        std::fs::copy(new_exe, &tmp).map_err(|e| e.to_string())?;
        std::fs::set_permissions(&tmp, std::fs::Permissions::from_mode(0o755)).map_err(|e| e.to_string())?;
        std::fs::rename(&tmp, cur_exe).map_err(|e| e.to_string())?;
        let _ = std::fs::remove_file(new_exe);
    }
    let lock_path = crate::config::app_data_dir().join("nolinelimit.pid");
    let _ = std::fs::remove_file(&lock_path);
    Command::new(cur_exe).args(args).spawn().map_err(|e| e.to_string())?;
    std::process::exit(0);
}

pub fn pick_tradingview_file() -> Option<String> {
    #[cfg(target_os = "macos")]
    {
        if let Ok(out) = Command::new("osascript")
            .args(["-e", "POSIX path of (choose file with prompt \"Select TradingView\")"])
            .output()
        {
            if out.status.success() {
                let p = String::from_utf8_lossy(&out.stdout).trim().to_string();
                if !p.is_empty() {
                    return Some(p);
                }
            }
        }
        return None;
    }
    #[cfg(target_os = "linux")]
    {
        for (prog, args) in [
            ("zenity", vec!["--file-selection", "--title=Select TradingView"]),
            ("kdialog", vec!["--getopenfilename", "."]),
        ] {
            if let Ok(out) = Command::new(prog).args(&args).output() {
                if out.status.success() {
                    let p = String::from_utf8_lossy(&out.stdout).trim().to_string();
                    if !p.is_empty() {
                        return Some(p);
                    }
                }
            }
        }
        return None;
    }
    #[allow(unreachable_code)]
    None
}

pub fn is_tradingview_process_running() -> bool {
    #[cfg(target_os = "macos")]
    {
        return Command::new("pgrep")
            .args(["-x", "TradingView"])
            .output()
            .map(|o| o.status.success())
            .unwrap_or(false);
    }
    #[cfg(target_os = "linux")]
    {
        for name in ["tradingview", "TradingView"] {
            if Command::new("pgrep")
                .args(["-x", name])
                .output()
                .map(|o| o.status.success())
                .unwrap_or(false)
            {
                return true;
            }
        }
        return false;
    }
    #[allow(unreachable_code)]
    false
}

pub fn launch_tradingview_debug(port: u16, restart: bool, custom_tv_path: &str) -> Result<(), String> {
    let port_flag = format!("--remote-debugging-port={port}");
    // Keep the chart (and the overlay) running when TradingView is in the background or covered.
    let flags = [
        port_flag.as_str(),
        "--disable-background-timer-throttling",
        "--disable-backgrounding-occluded-windows",
        "--disable-renderer-backgrounding",
    ];
    let custom = custom_tv_path.trim();

    #[cfg(target_os = "macos")]
    {
        if restart {
            let _ = Command::new("pkill").args(["-x", "TradingView"]).output();
            std::thread::sleep(Duration::from_millis(600));
        }
        if !custom.is_empty() {
            if Command::new("open").args(["-a", custom, "--args"].iter().copied().chain(flags.iter().copied())).spawn().is_ok() {
                return Ok(());
            }
            if Command::new(custom).args(flags).spawn().is_ok() {
                return Ok(());
            }
        }
        if Command::new("open").args(["-a", "TradingView", "--args"].iter().copied().chain(flags.iter().copied())).spawn().is_ok() {
            return Ok(());
        }
        let home = dirs::home_dir().unwrap_or_else(|| PathBuf::from("."));
        for bin in [
            PathBuf::from("/Applications/TradingView.app/Contents/MacOS/TradingView"),
            home.join("Applications/TradingView.app/Contents/MacOS/TradingView"),
        ] {
            if bin.exists() && Command::new(&bin).args(flags).spawn().is_ok() {
                return Ok(());
            }
        }
        return Err("TradingView Desktop not found. Select TradingView path in Settings.".to_string());
    }

    #[cfg(target_os = "linux")]
    {
        if restart {
            for name in ["tradingview", "TradingView"] {
                let _ = Command::new("pkill").args(["-x", name]).output();
            }
            std::thread::sleep(Duration::from_millis(600));
        }
        if !custom.is_empty() && Command::new(custom).args(flags).spawn().is_ok() {
            return Ok(());
        }
        if Command::new("tradingview").args(flags).spawn().is_ok() {
            return Ok(());
        }
        if Command::new("flatpak").args(["run", "com.tradingview.TradingView"].iter().copied().chain(flags.iter().copied())).spawn().is_ok() {
            return Ok(());
        }
        if Command::new("snap").args(["run", "tradingview"].iter().copied().chain(flags.iter().copied())).spawn().is_ok() {
            return Ok(());
        }
        for bin in ["/opt/TradingView/tradingview", "/usr/bin/tradingview"] {
            if PathBuf::from(bin).exists() && Command::new(bin).args(flags).spawn().is_ok() {
                return Ok(());
            }
        }
        return Err("TradingView binary not found. Select TradingView path in Settings.".to_string());
    }

    #[allow(unreachable_code)]
    Ok(())
}

pub fn open_tradingview_web(url: &str, web_port: u16) -> Result<String, String> {
    let port_flag = format!("--remote-debugging-port={web_port}");
    let profile_dir = crate::config::app_data_dir().join("web_cdp_profile");
    let _ = std::fs::create_dir_all(&profile_dir);
    let profile_flag = format!("--user-data-dir={}", profile_dir.to_string_lossy());
    let bg_flags = [
        "--disable-background-timer-throttling",
        "--disable-backgrounding-occluded-windows",
        "--disable-renderer-backgrounding",
    ];

    #[cfg(target_os = "macos")]
    {
        for app in ["Google Chrome", "Microsoft Edge", "Brave Browser", "Chromium"] {
            let mut args = vec!["-na", app, "--args", &port_flag, &profile_flag];
            args.extend_from_slice(&bg_flags);
            args.push(url);
            if Command::new("open").args(&args).spawn().is_ok() {
                return Ok(format!("Launched {app} with CDP on port {web_port}"));
            }
        }
        return Command::new("open")
            .arg(url)
            .spawn()
            .map(|_| "Opened TradingView Web in default browser".to_string())
            .map_err(|e| format!("Failed to open browser: {e}"));
    }

    #[cfg(target_os = "linux")]
    {
        for bin in ["google-chrome", "chromium", "chromium-browser", "microsoft-edge", "brave-browser"] {
            let mut args = vec![port_flag.as_str(), profile_flag.as_str()];
            args.extend_from_slice(&bg_flags);
            args.push(url);
            if Command::new(bin).args(&args).spawn().is_ok() {
                return Ok(format!("Launched {bin} with CDP on port {web_port}"));
            }
        }
        return Command::new("xdg-open")
            .arg(url)
            .spawn()
            .map(|_| "Opened TradingView Web in default browser".to_string())
            .map_err(|e| format!("Failed to open browser: {e}"));
    }

    #[allow(unreachable_code)]
    Err("Unsupported platform".to_string())
}
