#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod actions;
mod backup;
mod build_env;
mod own_browser;
mod cdp;
mod config;
mod diagnose;
mod drawings_store;
mod i18n;
mod launcher;
mod platform;
mod state;
mod ui;
mod updater;

use cdp::start_cdp_watcher;
use config::load_launcher_config;
use eframe::egui;
use platform::acquire_single_instance;
use state::{LogLevel, SharedState};
use std::sync::{Arc, Mutex as StdMutex};
use ui::NoLineLimitApp;
use updater::{spawn_report_install, spawn_update_scheduler};

fn main() -> eframe::Result<()> {
    let start_hidden = std::env::args().any(|a| a == "--background");
    let Some(_instance_guard) = acquire_single_instance(!start_hidden) else {
        return Ok(());
    };
    // An update downloaded by an earlier run is installed before the window opens
    // (packaged builds with automatic updates only; this call restarts the app if it installs).
    updater::apply_staged_update_on_start(start_hidden);
    let cfg = load_launcher_config();
    let init_port = cfg.cdp_port;
    let init_auto_inject = cfg.auto_inject;
    let init_auto_launch = cfg.auto_launch_tv;
    let mut initial_state = SharedState {
        config: cfg,
        cdp_reachable: false,
        connected_count: 0,
        logs: Vec::new(),
        log_version: 0,
        launching: false,
        update_checking: false,
        update_downloading: false,
        update_progress: None,
        update_info: None,
        update_error: None,
        update_ready: updater::load_staged_update(),
        window_hidden: start_hidden,
        egui_ctx: None,
        restore_seq: 0,
        drawings_write_seq: 0,
        drawings_latest: None,
        drawings_latest_writer: (String::new(), false),
        backup_list_seq: 0,
        own_browser_status: String::new(),
        own_connect_request: 0,
        restore_payload: None,
        ..Default::default()
    };
    initial_state.log(
        LogLevel::Info,
        "APP",
        format!(
            "NoLineLimit v{} started (port={}, bg={}, auto_inject={}, auto_launch={})",
            env!("CARGO_PKG_VERSION"),
            init_port,
            start_hidden,
            init_auto_inject,
            init_auto_launch
        ),
    );
    let run_env = build_env::run_env_info();
    initial_state.log(
        LogLevel::Info,
        "UPD",
        match run_env.env {
            build_env::RunEnv::Packaged => format!("Release build ({}): updates are checked on GitHub Releases and installed when automatic updates are on", run_env.reason),
            build_env::RunEnv::Dev => format!("Dev run ({}): updates are checked for release notes only, never installed", run_env.reason),
        },
    );
    let shared = Arc::new(StdMutex::new(initial_state));
    start_cdp_watcher(Arc::clone(&shared), start_hidden);
    spawn_report_install(Arc::clone(&shared));
    backup::spawn_auto_backup(Arc::clone(&shared));
    spawn_update_scheduler(Arc::clone(&shared));

    let mut viewport = egui::ViewportBuilder::default()
        .with_inner_size([480.0, 820.0])
        .with_min_inner_size([440.0, 680.0])
        .with_visible(!start_hidden)
        .with_title("NoLineLimit");
    if let Some(png_bytes) = include_bytes!("../assets/app.ico").get(22..) {
        if let Ok(icon) = eframe::icon_data::from_png_bytes(png_bytes) {
            viewport = viewport.with_icon(Arc::new(icon));
        }
    }

    let options = eframe::NativeOptions {
        viewport,
        ..Default::default()
    };

    eframe::run_native(
        "NoLineLimit",
        options,
        Box::new(move |cc| Ok(Box::new(NoLineLimitApp::new(cc, shared, start_hidden)))),
    )
}

#[cfg(test)]
mod tests {
    use crate::cdp::{is_tradingview_target, CdpTarget};
    use crate::config::LauncherConfig;
    use crate::state::LogLevel;
    use crate::updater::parse_semver;

    #[test]
    fn semver_parses_with_and_without_v_prefix() {
        assert_eq!(parse_semver("v1.2.3"), (1, 2, 3));
        assert_eq!(parse_semver("0.10.2"), (0, 10, 2));
        assert!(parse_semver("v0.2.0") > parse_semver("0.1.9"));
    }

    #[test]
    fn tradingview_target_filter_accepts_chart_pages_and_rejects_splash() {
        let valid = CdpTarget {
            id: "1".into(),
            title: "BTCUSDT".into(),
            url: "https://www.tradingview.com/chart/abc".into(),
            target_type: "page".into(),
            ws_url: None,
        };
        let splash = CdpTarget {
            id: "2".into(),
            title: "TradingView".into(),
            url: "https://www.tradingview.com/splashdata".into(),
            target_type: "page".into(),
            ws_url: None,
        };
        let worker = CdpTarget {
            id: "3".into(),
            title: "TradingView".into(),
            url: "https://www.tradingview.com/".into(),
            target_type: "service_worker".into(),
            ws_url: None,
        };
        assert!(is_tradingview_target(&valid));
        assert!(!is_tradingview_target(&splash));
        assert!(!is_tradingview_target(&worker));
    }

    #[test]
    fn launcher_config_partial_json_uses_defaults() {
        let cfg: LauncherConfig = serde_json::from_str(r#"{"cdp_port": 9333}"#).unwrap();
        assert_eq!(cfg.cdp_port, 9333);
        assert_eq!(cfg.language, "vi");
        assert!(cfg.auto_inject);
    }

    #[test]
    fn log_level_classifies_messages() {
        assert_eq!(LogLevel::classify("Update failed: timeout"), LogLevel::Error);
        assert_eq!(LogLevel::classify("CDP port 9222 disconnected"), LogLevel::Warn);
        assert_eq!(LogLevel::classify("Injected: BTCUSDT"), LogLevel::Success);
        assert_eq!(LogLevel::classify("Checking GitHub Releases..."), LogLevel::Info);
    }

    #[test]
    fn overlay_log_payload_parses_structured_and_plain() {
        let structured = crate::state::LogEntry::from_overlay_payload(
            r#"{"level":"error","tag":"sync","msg":"Create room failed: HTTP 500"}"#,
        );
        assert_eq!(structured.level, LogLevel::Error);
        assert_eq!(structured.tag, "SYNC");
        assert_eq!(structured.message, "Create room failed: HTTP 500");
        assert!(structured.format_line().contains("[ERROR] [SYNC] Create room failed: HTTP 500"));

        let plain = crate::state::LogEntry::from_overlay_payload("Imported 3 drawing(s)");
        assert_eq!(plain.level, LogLevel::Info);
        assert_eq!(plain.tag, "OVERLAY");
        assert_eq!(plain.message, "Imported 3 drawing(s)");
    }
}
