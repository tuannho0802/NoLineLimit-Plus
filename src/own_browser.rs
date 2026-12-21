//! "Use my own Chrome": inject into the browser the user already uses, with their profile,
//! logins and extensions.
//!
//! Since Chrome 136, `--remote-debugging-port` is ignored on the default profile, so a launcher
//! can no longer reach a normal Chrome window that way. Chrome 144+ added a user-controlled
//! switch instead: chrome://inspect/#remote-debugging. When the user turns it on, Chrome writes
//! `DevToolsActivePort` (line 1: port, line 2: `/devtools/browser/<id>`) into its user-data
//! directory, and asks for permission each time a program connects. Only the browser-level
//! WebSocket exists on that route (no /json list), so pages are reached as flattened sessions:
//! Target.setDiscoverTargets → Target.attachToTarget{flatten:true} → messages carry sessionId.

use crate::cdp::{inject_and_serve, is_tradingview_target, CdpTarget, Conn};
use crate::state::{LogLevel, SharedState};
use futures_util::{SinkExt, StreamExt};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::{Arc, Mutex as StdMutex};
use std::time::{Duration, Instant};
use tokio::sync::{mpsc, Mutex};
use tokio_tungstenite::{connect_async, tungstenite::Message};

/// Browsers that support the chrome://inspect remote-debugging switch, with their default
/// user-data directories.
pub fn known_browser_dirs() -> Vec<(&'static str, PathBuf)> {
    let mut v: Vec<(&'static str, PathBuf)> = Vec::new();
    #[cfg(target_os = "windows")]
    {
        if let Some(local) = std::env::var_os("LOCALAPPDATA").map(PathBuf::from) {
            v.push(("Chrome", local.join(r"Google\Chrome\User Data")));
            v.push(("Edge", local.join(r"Microsoft\Edge\User Data")));
            v.push(("Brave", local.join(r"BraveSoftware\Brave-Browser\User Data")));
            v.push(("Cốc Cốc", local.join(r"CocCoc\Browser\User Data")));
            v.push(("Chrome Beta", local.join(r"Google\Chrome Beta\User Data")));
            v.push(("Chromium", local.join(r"Chromium\User Data")));
        }
    }
    #[cfg(target_os = "macos")]
    {
        if let Some(home) = dirs::home_dir() {
            let base = home.join("Library/Application Support");
            v.push(("Chrome", base.join("Google/Chrome")));
            v.push(("Edge", base.join("Microsoft Edge")));
            v.push(("Brave", base.join("BraveSoftware/Brave-Browser")));
            v.push(("Chrome Beta", base.join("Google/Chrome Beta")));
            v.push(("Chromium", base.join("Chromium")));
        }
    }
    #[cfg(target_os = "linux")]
    {
        if let Some(home) = dirs::home_dir() {
            let base = home.join(".config");
            v.push(("Chrome", base.join("google-chrome")));
            v.push(("Edge", base.join("microsoft-edge")));
            v.push(("Brave", base.join("BraveSoftware/Brave-Browser")));
            v.push(("Chrome Beta", base.join("google-chrome-beta")));
            v.push(("Chromium", base.join("chromium")));
        }
    }
    v
}

/// The profile the browser used last ("Default", "Profile 1", …) from its "Local State" file.
/// Opening a page with `--profile-directory=<it>` skips Chrome's profile picker, which would
/// otherwise swallow the page we asked for.
pub fn last_used_profile(user_data_dir: &std::path::Path) -> Option<String> {
    let p = std::fs::read_to_string(user_data_dir.join("Local State"))
        .ok()
        .and_then(|t| serde_json::from_str::<Value>(&t).ok())
        .and_then(|v| v["profile"]["last_used"].as_str().map(str::to_string))
        .filter(|s| !s.is_empty());
    p.or_else(|| user_data_dir.join("Default").is_dir().then(|| "Default".to_string()))
}

/// User-data directory of a named browser ("Chrome", "Edge", "Brave", …).
pub fn browser_dir(name: &str) -> Option<PathBuf> {
    known_browser_dirs().into_iter().find(|(n, _)| *n == name).map(|(_, d)| d)
}

/// Reads `DevToolsActivePort`: (port, browser WebSocket path).
pub fn parse_active_port(text: &str) -> Option<(u16, String)> {
    let mut lines = text.lines().map(str::trim).filter(|l| !l.is_empty());
    let port: u16 = lines.next()?.parse().ok()?;
    let path = lines.next()?.to_string();
    if port == 0 || !path.starts_with("/devtools/browser/") {
        return None;
    }
    Some((port, path))
}

/// Browsers whose remote-debugging switch is on right now: (name, ws url).
pub fn find_endpoints(custom_dir: &str) -> Vec<(String, String)> {
    let mut dirs_: Vec<(String, PathBuf)> = Vec::new();
    if !custom_dir.trim().is_empty() {
        dirs_.push(("Custom".to_string(), PathBuf::from(custom_dir.trim())));
    }
    for (n, d) in known_browser_dirs() {
        dirs_.push((n.to_string(), d));
    }
    let mut out = Vec::new();
    for (name, dir) in dirs_ {
        if let Ok(t) = std::fs::read_to_string(dir.join("DevToolsActivePort")) {
            if let Some((port, path)) = parse_active_port(&t) {
                out.push((name, format!("ws://127.0.0.1:{port}{path}")));
            }
        }
    }
    out
}

fn status(shared: &Arc<StdMutex<SharedState>>, s: impl Into<String>) {
    if let Ok(mut st) = shared.lock() {
        st.own_browser_status = s.into();
    }
}

fn log(shared: &Arc<StdMutex<SharedState>>, level: LogLevel, msg: impl Into<String>) {
    if let Ok(mut st) = shared.lock() {
        st.log(level, "BROWSER", msg);
    }
}

/// Background task: while "own browser" mode is on, keeps one connection to the user's browser
/// and injects the overlay into every TradingView tab. Connecting makes Chrome show an "Allow"
/// prompt, so it reconnects only when asked (button) or when the browser restarted (new port file).
pub async fn run(shared: Arc<StdMutex<SharedState>>, active_ids: Arc<Mutex<HashSet<String>>>) {
    let mut last_url = String::new();
    let mut last_request: u64 = 0;
    let mut last_attempt: Option<Instant> = None;
    loop {
        tokio::time::sleep(Duration::from_secs(2)).await;
        let (mode_own, custom, request, auto_inject) = match shared.lock() {
            Ok(st) => (st.config.web_mode == "own", st.config.own_browser_dir.clone(), st.own_connect_request, st.config.auto_inject),
            Err(_) => continue,
        };
        if !mode_own || !auto_inject {
            status(&shared, "");
            continue;
        }
        let endpoints = find_endpoints(&custom);
        let Some((name, url)) = endpoints.into_iter().next() else {
            status(&shared, "off");
            continue;
        };
        let asked = request != last_request;
        let new_browser_session = url != last_url;
        let cooled = last_attempt.is_none_or(|t| t.elapsed() > Duration::from_secs(20));
        if !(asked || (new_browser_session && cooled)) {
            continue;
        }
        last_request = request;
        last_url = url.clone();
        last_attempt = Some(Instant::now());
        status(&shared, format!("asking:{name}"));
        log(&shared, LogLevel::Info, format!("Connecting to {name} — click \"Allow\" in the browser if it asks"));
        match serve_browser(&name, &url, Arc::clone(&shared), Arc::clone(&active_ids)).await {
            Ok(()) => log(&shared, LogLevel::Warn, format!("{name} connection closed")),
            Err(e) => log(&shared, LogLevel::Error, format!("{name}: {e}")),
        }
        status(&shared, "off");
    }
}

/// One browser connection: discovers TradingView tabs and runs the overlay in each.
async fn serve_browser(name: &str, url: &str, shared: Arc<StdMutex<SharedState>>, active_ids: Arc<Mutex<HashSet<String>>>) -> Result<(), String> {
    // The handshake waits while Chrome shows its permission prompt.
    let connect = tokio::time::timeout(Duration::from_secs(120), connect_async(url)).await;
    let (ws, _) = match connect {
        Ok(Ok(c)) => c,
        Ok(Err(e)) => return Err(format!("could not connect ({e}). Was the request declined?")),
        Err(_) => return Err("no answer to the permission prompt within 2 minutes".into()),
    };
    let (mut write, mut read) = ws.split();
    let (out_tx, mut out_rx) = mpsc::unbounded_channel::<Value>();
    // Writer: everything the sessions send goes out on the one browser socket.
    let writer = tokio::spawn(async move {
        while let Some(v) = out_rx.recv().await {
            if write.send(Message::Text(v.to_string())).await.is_err() {
                break;
            }
        }
    });
    status(&shared, format!("connected:{name}"));
    log(&shared, LogLevel::Success, format!("Connected to {name} (your own profile)"));

    // Browser-level command ids stay below 1000; page sessions use ids from 1000 up (cdp.rs).
    let _ = out_tx.send(json!({ "id": 1, "method": "Target.setDiscoverTargets", "params": { "discover": true } }));
    let _ = out_tx.send(json!({ "id": 2, "method": "Target.getTargets" }));
    let mut next_id: u64 = 10;
    // attachToTarget request id → target
    let mut attaching: HashMap<u64, CdpTarget> = HashMap::new();
    // targetId → attached or being attached
    let mut known: HashSet<String> = HashSet::new();
    // sessionId → page channel
    let mut sessions: HashMap<String, mpsc::UnboundedSender<Value>> = HashMap::new();
    let mut session_target: HashMap<String, String> = HashMap::new();

    let consider = |info: &Value, out_tx: &mpsc::UnboundedSender<Value>, next_id: &mut u64, attaching: &mut HashMap<u64, CdpTarget>, known: &mut HashSet<String>| {
        let t = CdpTarget {
            id: info["targetId"].as_str().unwrap_or("").to_string(),
            title: info["title"].as_str().unwrap_or("").to_string(),
            url: info["url"].as_str().unwrap_or("").to_string(),
            target_type: info["type"].as_str().unwrap_or("").to_string(),
            ws_url: None,
        };
        if t.id.is_empty() || known.contains(&t.id) || !is_tradingview_target(&t) {
            return;
        }
        known.insert(t.id.clone());
        let _ = out_tx.send(json!({ "id": *next_id, "method": "Target.attachToTarget", "params": { "targetId": t.id, "flatten": true } }));
        attaching.insert(*next_id, t);
        *next_id = if *next_id >= 900 { 10 } else { *next_id + 1 };
    };

    // Re-list tabs now and then: catches tabs whose TradingView title arrives after creation.
    let mut relist = tokio::time::interval(Duration::from_secs(5));
    loop {
        let msg = tokio::select! {
            m = read.next() => match m { Some(m) => m, None => break },
            _ = relist.tick() => {
                let _ = out_tx.send(json!({ "id": 2, "method": "Target.getTargets" }));
                continue;
            }
        };
        let txt = match msg {
            Ok(Message::Text(t)) => t,
            Ok(Message::Close(_)) => break,
            Ok(_) => continue,
            Err(_) => break,
        };
        let Ok(val) = serde_json::from_str::<Value>(&txt) else { continue };
        // Messages for an attached page go to its session task.
        if let Some(sid) = val.get("sessionId").and_then(|s| s.as_str()) {
            if let Some(tx) = sessions.get(sid) {
                if tx.send(val.clone()).is_err() {
                    sessions.remove(sid);
                }
            }
            continue;
        }
        let method = val.get("method").and_then(|m| m.as_str()).unwrap_or("");
        match method {
            "Target.targetCreated" | "Target.targetInfoChanged" => {
                consider(&val["params"]["targetInfo"], &out_tx, &mut next_id, &mut attaching, &mut known);
            }
            "Target.targetDestroyed" => {
                if let Some(id) = val["params"]["targetId"].as_str() {
                    known.remove(id);
                }
            }
            "Target.detachedFromTarget" => {
                if let Some(sid) = val["params"]["sessionId"].as_str() {
                    sessions.remove(sid); // closing the channel ends that page's task
                    if let Some(tid) = session_target.remove(sid) {
                        known.remove(&tid);
                    }
                }
            }
            _ => {}
        }
        if let Some(id) = val.get("id").and_then(|i| i.as_u64()) {
            if id == 2 {
                if let Some(list) = val["result"]["targetInfos"].as_array() {
                    for info in list {
                        consider(info, &out_tx, &mut next_id, &mut attaching, &mut known);
                    }
                }
            } else if let Some(t) = attaching.remove(&id) {
                match val["result"]["sessionId"].as_str() {
                    Some(sid) => {
                        let (tx, rx) = mpsc::unbounded_channel::<Value>();
                        sessions.insert(sid.to_string(), tx);
                        session_target.insert(sid.to_string(), t.id.clone());
                        let conn = Conn::Session { session_id: sid.to_string(), ids: HashMap::new(), tx: out_tx.clone(), rx };
                        let key = format!("own:{}", t.id);
                        active_ids.lock().await.insert(key.clone());
                        let sh = Arc::clone(&shared);
                        let ids = Arc::clone(&active_ids);
                        tokio::spawn(async move {
                            inject_and_serve(conn, &t.title, &t.url, &key, sh, ids).await;
                        });
                    }
                    None => {
                        known.remove(&t.id);
                        log(&shared, LogLevel::Warn, format!("Could not attach to {}: {}", t.title, val["error"]));
                    }
                }
            }
        }
    }
    sessions.clear();
    drop(out_tx);
    writer.abort();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_devtools_active_port() {
        assert_eq!(parse_active_port("9222\n/devtools/browser/ab-12\n"), Some((9222, "/devtools/browser/ab-12".to_string())));
        assert_eq!(parse_active_port("9222\r\n/devtools/browser/x\r\n"), Some((9222, "/devtools/browser/x".to_string())));
        assert_eq!(parse_active_port("0\n/devtools/browser/x"), None);
        assert_eq!(parse_active_port("9222\n"), None);
        assert_eq!(parse_active_port("abc\n/devtools/browser/x"), None);
    }

    #[test]
    fn reads_last_used_profile() {
        let d = std::env::temp_dir().join(format!("nll-prof-{}", std::process::id()));
        std::fs::create_dir_all(d.join("Default")).unwrap();
        assert_eq!(last_used_profile(&d), Some("Default".to_string()), "falls back to Default");
        std::fs::write(d.join("Local State"), r#"{"profile":{"last_used":"Profile 3","info_cache":{}}}"#).unwrap();
        assert_eq!(last_used_profile(&d), Some("Profile 3".to_string()));
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn finds_custom_dir_endpoint() {
        let d = std::env::temp_dir().join(format!("nll-own-{}", std::process::id()));
        std::fs::create_dir_all(&d).unwrap();
        std::fs::write(d.join("DevToolsActivePort"), "41234\n/devtools/browser/test\n").unwrap();
        let eps = find_endpoints(d.to_str().unwrap());
        assert_eq!(eps[0], ("Custom".to_string(), "ws://127.0.0.1:41234/devtools/browser/test".to_string()));
        let _ = std::fs::remove_dir_all(&d);
    }
}
