use crate::platform::{is_tradingview_process_running, launch_tradingview_debug, open_tradingview_web, open_url_in_default_browser};
use crate::state::{LogLevel, SharedState};
use std::sync::{Arc, Mutex as StdMutex};

pub fn web_cdp_port(app_port: u16) -> u16 {
    if app_port == u16::MAX {
        9223
    } else {
        app_port + 1
    }
}

pub fn spawn_launch_tradingview(shared: Arc<StdMutex<SharedState>>, port: u16, restart: bool, log_prefix: &'static str) {
    let custom_tv_path = {
        let Ok(mut st) = shared.lock() else {
            return;
        };
        if st.launching {
            st.log(LogLevel::Debug, "TV", "Launch skipped: another launch is already in progress");
            return;
        }
        st.launching = true;
        let custom_path = st.config.custom_tv_path.clone();
        let path_note = if custom_path.is_empty() {
            "auto"
        } else {
            custom_path.as_str()
        };
        st.log(
            LogLevel::Info,
            "TV",
            format!(
                "{} TradingView (port={}, restart={}, path={})...",
                if restart { "Restarting" } else { "Launching" },
                port,
                restart,
                path_note
            ),
        );
        custom_path
    };
    std::thread::spawn(move || {
        let do_restart = restart || is_tradingview_process_running();
        let res = launch_tradingview_debug(port, do_restart, &custom_tv_path);
        if let Ok(mut st) = shared.lock() {
            st.launching = false;
            match res {
                Ok(()) => {
                    let prefix = if do_restart && log_prefix == "Launched" {
                        "Restarted"
                    } else {
                        log_prefix
                    };
                    st.log(LogLevel::Success, "TV", format!("{prefix} TradingView (Debug Mode)"));
                }
                Err(e) => st.log(LogLevel::Error, "TV", format!("Launch failed: {e}")),
            }
        }
    });
}

pub fn spawn_open_tradingview_web(shared: Arc<StdMutex<SharedState>>, port: u16) {
    let web_port = web_cdp_port(port);
    let own = shared.lock().map(|st| st.config.web_mode == "own").unwrap_or(false);
    if let Ok(mut st) = shared.lock() {
        if own {
            st.log(LogLevel::Info, "TV", "Opening TradingView Web in your own browser...");
            // Connect (or reconnect) to the user's browser right away.
            st.own_connect_request += 1;
        } else {
            st.log(LogLevel::Info, "TV", format!("Opening TradingView Web (NoLineLimit profile, CDP port {web_port})..."));
        }
    }
    std::thread::spawn(move || {
        const TV_WEB_URL: &str = "https://www.tradingview.com/chart/";
        let res = if own { open_url_in_default_browser(TV_WEB_URL) } else { open_tradingview_web(TV_WEB_URL, web_port) };
        if let Ok(mut st) = shared.lock() {
            match res {
                Ok(msg) => st.log(LogLevel::Success, "TV", msg),
                Err(msg) => st.log(LogLevel::Error, "TV", msg),
            }
        }
    });
}
