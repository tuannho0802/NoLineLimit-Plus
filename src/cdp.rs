use crate::actions::{self, ActionRequest};
use crate::config::storage_path;
use crate::launcher::{spawn_launch_tradingview, web_cdp_port};
use crate::platform::is_tradingview_process_running;
use crate::state::{LogLevel, SharedState};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::sync::{Arc, Mutex as StdMutex};
use std::time::Duration;
use tokio::sync::Mutex;
use tokio_tungstenite::{connect_async, tungstenite::Message};

const OVERLAY_CSS: &str = include_str!("../overlay/src/ui/styles.css");

const OVERLAY_JS: &str = include_str!("../overlay/dist/overlay.bundle.js");

#[derive(Debug, Deserialize)]
pub struct CdpTarget {
    pub id: String,
    #[serde(default)]
    pub title: String,
    #[serde(default)]
    pub url: String,
    #[serde(rename = "type", default)]
    pub target_type: String,
    #[serde(rename = "webSocketDebuggerUrl")]
    pub ws_url: Option<String>,
}

pub fn is_tradingview_target(t: &CdpTarget) -> bool {
    if !is_page_target(t) {
        return false;
    }
    let u = t.url.to_lowercase();
    if !(u.starts_with("http://") || u.starts_with("https://")) || u.contains("splashdata") {
        return false;
    }
    // Any TradingView domain (tradingview.com, regional mirrors, desktop hosts), or the title.
    let host = u.split("://").nth(1).unwrap_or("").split(['/', '?', '#']).next().unwrap_or("");
    host.contains("tradingview") || t.title.to_lowercase().contains("tradingview")
}

/// A page-like target (not a worker, service worker, iframe or DevTools window).
pub fn is_page_target(t: &CdpTarget) -> bool {
    (t.target_type == "page" || t.target_type == "webview") && !t.url.starts_with("devtools://")
}

/// Build id of the overlay bundle this launcher injects (written by overlay/build.mjs).
pub fn overlay_build() -> &'static str {
    static BUILD: std::sync::OnceLock<String> = std::sync::OnceLock::new();
    BUILD.get_or_init(|| {
        let head = &OVERLAY_JS[..OVERLAY_JS.len().min(400)];
        head.split("NLL_BUILD = \"").nth(1).and_then(|r| r.split('"').next()).unwrap_or("").to_string()
    })
}

/// Expression the launcher evaluates every few seconds to read the overlay's health.
const HEALTH_EXPR: &str = r#"(() => { try { const p = window.__TV_DRAW_PRO__; if (!p) return JSON.stringify({ missing: true, ready: document.readyState }); return JSON.stringify(typeof p.health === "function" ? p.health() : { build: p.build || "", legacy: true, chart: true }); } catch (e) { return JSON.stringify({ missing: true, error: String(e && e.message || e) }); } })()"#;

fn set_page(shared: &Arc<StdMutex<SharedState>>, id: &str, f: impl FnOnce(&mut crate::state::PageRecord)) {
    if let Ok(mut st) = shared.lock() {
        f(st.page_mut(id));
    }
}

/// Text of a CDP exceptionDetails object.
fn exception_text(ex: &Value) -> String {
    let desc = ex["exception"]["description"].as_str().unwrap_or("");
    let text = ex["text"].as_str().unwrap_or("");
    let line = ex["lineNumber"].as_i64().map(|l| format!(" (line {})", l + 1)).unwrap_or_default();
    let msg = if !desc.is_empty() { desc.lines().next().unwrap_or(desc).to_string() } else { text.to_string() };
    format!("{msg}{line}")
}

/// Applies one health answer from the overlay to the page record.
pub fn apply_health(rec: &mut crate::state::PageRecord, v: &Value) {
    use crate::diagnose::PagePhase;
    let now = std::time::Instant::now();
    let h = &mut rec.health;
    if v["missing"].as_bool() == Some(true) {
        h.missing = true;
        h.build.clear();
        if rec.waiting_since.is_none() {
            rec.waiting_since = Some(now);
        }
        return;
    }
    h.missing = false;
    if !matches!(h.phase, PagePhase::ScriptError(_)) {
        h.phase = PagePhase::Running;
    }
    rec.waiting_since = None;
    h.build = v["build"].as_str().unwrap_or("").to_string();
    h.version = v["version"].as_str().unwrap_or("").to_string();
    h.chart = v["chart"].as_bool().unwrap_or(false);
    h.render_errors = v["renderErrors"].as_u64().unwrap_or(0);
    h.last_error = v["lastError"].as_str().unwrap_or("").to_string();
    h.frame_ago_ms = v["frameAgoMs"].as_i64().unwrap_or(-1);
    h.hidden = v["hidden"].as_bool().unwrap_or(false);
    if h.chart {
        rec.no_chart_since = None;
    } else if rec.no_chart_since.is_none() {
        rec.no_chart_since = Some(now);
    }
}

/// One page connection: either the page's own DevTools WebSocket (TradingView Desktop, or a
/// browser started with --remote-debugging-port), or a flattened session on a browser-level
/// WebSocket (the user's own Chrome, see own_browser.rs).
pub enum Conn {
    Ws {
        write: futures_util::stream::SplitSink<
            tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>>,
            Message,
        >,
        read: futures_util::stream::SplitStream<
            tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>>,
        >,
    },
    Session {
        session_id: String,
        /// Command ids are unique per browser connection (and must fit in an i32), so each
        /// command gets a fresh connection-wide id; responses are mapped back to the page's id.
        ids: HashMap<u64, u64>,
        tx: tokio::sync::mpsc::UnboundedSender<Value>,
        rx: tokio::sync::mpsc::UnboundedReceiver<Value>,
    },
}

static SESSION_CMD_ID: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(1000);

fn next_session_cmd_id() -> u64 {
    let id = SESSION_CMD_ID.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    if id > 2_000_000_000 {
        SESSION_CMD_ID.store(1000, std::sync::atomic::Ordering::Relaxed);
    }
    id
}

impl Conn {
    pub async fn send(&mut self, mut cmd: Value) -> Result<(), String> {
        match self {
            Conn::Ws { write, .. } => write.send(Message::Text(cmd.to_string())).await.map_err(|e| e.to_string()),
            Conn::Session { session_id, ids, tx, .. } => {
                if let Some(id) = cmd.get("id").and_then(|i| i.as_u64()) {
                    let gid = next_session_cmd_id();
                    ids.insert(gid, id);
                    cmd["id"] = json!(gid);
                }
                cmd["sessionId"] = json!(session_id.as_str());
                tx.send(cmd).map_err(|_| "browser connection closed".to_string())
            }
        }
    }

    /// Next message for this page; None when the connection is gone.
    pub async fn recv(&mut self) -> Option<Result<Value, String>> {
        match self {
            Conn::Ws { read, .. } => loop {
                match read.next().await? {
                    Ok(Message::Text(t)) => {
                        if let Ok(v) = serde_json::from_str::<Value>(&t) {
                            return Some(Ok(v));
                        }
                    }
                    Ok(Message::Close(_)) => return None,
                    Ok(_) => continue,
                    Err(e) => return Some(Err(e.to_string())),
                }
            },
            Conn::Session { rx, ids, .. } => {
                let mut v = rx.recv().await?;
                if let Some(gid) = v.get("id").and_then(|i| i.as_u64()) {
                    match ids.remove(&gid) {
                        Some(local) => v["id"] = json!(local),
                        None => {
                            if let Some(o) = v.as_object_mut() {
                                o.remove("id");
                            }
                        }
                    }
                }
                Some(Ok(v))
            }
        }
    }
}

static DISK_WRITE_LOCK: std::sync::OnceLock<Mutex<()>> = std::sync::OnceLock::new();

async fn write_drawings_atomic(payload: &str) -> Result<usize, String> {
    let _guard = DISK_WRITE_LOCK.get_or_init(|| Mutex::new(())).lock().await;
    let target = storage_path();
    let tmp = target.with_extension("json.tmp");
    if let Err(e) = tokio::fs::write(&tmp, payload).await {
        return Err(format!("write tmp failed: {e}"));
    }
    if tokio::fs::rename(&tmp, &target).await.is_err() {
        tokio::fs::write(&target, payload)
            .await
            .map_err(|e| format!("fallback write failed: {e}"))?;
        let _ = tokio::fs::remove_file(&tmp).await;
    }
    Ok(payload.len())
}

fn find_pine_runner() -> Option<std::path::PathBuf> {
    let cwd = std::path::PathBuf::from("overlay").join("pine_runner.cjs");
    if cwd.exists() {
        return Some(cwd);
    }
    if let Ok(exe) = std::env::current_exe() {
        let mut dir = exe.parent();
        for _ in 0..4 {
            if let Some(d) = dir {
                let p = d.join("overlay").join("pine_runner.cjs");
                if p.exists() {
                    return Some(p);
                }
                dir = d.parent();
            }
        }
    }
    None
}

/// PineTS runs in a local Node.js process (overlay/pine_runner.cjs + overlay/node_modules/pinets).
/// The single-file release build ships neither, so the page binding is only added when both are
/// there; without it the overlay uses its built-in Pine interpreter instead of failing every run.
fn pine_host_available() -> bool {
    static AVAILABLE: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *AVAILABLE.get_or_init(|| {
        let Some(runner) = find_pine_runner() else { return false };
        let has_pinets = runner
            .parent()
            .map(|d| d.join("node_modules").join("pinets").exists())
            .unwrap_or(false);
        has_pinets
            && crate::platform::hidden_cmd("node")
                .arg("--version")
                .stdout(std::process::Stdio::null())
                .stderr(std::process::Stdio::null())
                .status()
                .map(|s| s.success())
                .unwrap_or(false)
    })
}

fn run_pine_local(payload: &str) -> String {
    let Some(script_path) = find_pine_runner() else {
        return json!({ "ok": false, "error": "pine_runner.cjs not found" }).to_string();
    };
    let mut cmd = crate::platform::hidden_cmd("node");
    cmd.arg(&script_path)
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped());
    let Ok(mut child) = cmd.spawn() else {
        return json!({ "ok": false, "error": "Failed to spawn node" }).to_string();
    };
    if let Some(mut stdin) = child.stdin.take() {
        use std::io::Write;
        let _ = stdin.write_all(payload.as_bytes());
    }
    let stdout_handle = child.stdout.take().map(|mut r| {
        std::thread::spawn(move || {
            let mut buf = String::new();
            let _ = std::io::Read::read_to_string(&mut r, &mut buf);
            buf
        })
    });
    let stderr_handle = child.stderr.take().map(|mut r| {
        std::thread::spawn(move || {
            let mut buf = String::new();
            let _ = std::io::Read::read_to_string(&mut r, &mut buf);
            buf
        })
    });
    let deadline = std::time::Instant::now() + Duration::from_secs(15);
    loop {
        match child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) => {
                if std::time::Instant::now() >= deadline {
                    let _ = child.kill();
                    let _ = child.wait();
                    return json!({ "ok": false, "error": "PineTS execution timed out (15s)" }).to_string();
                }
                std::thread::sleep(Duration::from_millis(20));
            }
            Err(e) => {
                let _ = child.kill();
                return json!({ "ok": false, "error": format!("PineTS wait error: {e}") }).to_string();
            }
        }
    }
    let stdout_str = stdout_handle
        .and_then(|h| h.join().ok())
        .unwrap_or_default();
    let s = stdout_str.trim();
    if s.is_empty() {
        let err = stderr_handle
            .and_then(|h| h.join().ok())
            .unwrap_or_default();
        let err = err.trim();
        json!({ "ok": false, "error": if err.is_empty() { "Empty PineTS output" } else { err } }).to_string()
    } else if serde_json::from_str::<Value>(s).is_ok() {
        s.to_string()
    } else {
        json!({ "ok": false, "error": "Invalid JSON output from PineTS" }).to_string()
    }
}

async fn attach_and_inject(
    target: CdpTarget,
    shared: Arc<StdMutex<SharedState>>,
    active_ids: Arc<Mutex<HashSet<String>>>,
) {
    let Some(ws_url) = target.ws_url.clone() else {
        if let Ok(mut st) = shared.lock() {
            st.log(LogLevel::Warn, "CDP", format!("Skipped target without WS URL: {}", target.title));
        }
        active_ids.lock().await.remove(&target.id);
        return;
    };

    set_page(&shared, &target.id, |r| {
        r.health.title = target.title.clone();
        r.health.url = target.url.clone();
        r.health.phase = crate::diagnose::PagePhase::Connecting;
    });
    let ws_stream = match connect_async(&ws_url).await {
        Ok((stream, _)) => stream,
        Err(e) => {
            if let Ok(mut st) = shared.lock() {
                st.log(LogLevel::Error, "CDP", format!("WS connect failed ({}): {e}", target.title));
                st.page_mut(&target.id).health.phase = crate::diagnose::PagePhase::ConnectFailed(format!("WebSocket: {e}"));
            }
            active_ids.lock().await.remove(&target.id);
            return;
        }
    };

    let (write, read) = ws_stream.split();
    inject_and_serve(Conn::Ws { write, read }, &target.title, &target.url, &target.id, shared, active_ids).await;
}

/// Installs the overlay in one page and serves its bridge calls until the page goes away.
pub async fn inject_and_serve(
    mut conn: Conn,
    title: &str,
    url: &str,
    target_id: &str,
    shared: Arc<StdMutex<SharedState>>,
    active_ids: Arc<Mutex<HashSet<String>>>,
) {
    let mut next_id: u64 = 1;

    let saved_json = {
        let _guard = DISK_WRITE_LOCK.get_or_init(|| Mutex::new(())).lock().await;
        tokio::fs::read_to_string(storage_path())
            .await
            .unwrap_or_else(|_| "{}".to_string())
    };
    let seed_json = {
        let trimmed = saved_json.trim();
        if trimmed.is_empty() {
            "{}"
        } else if serde_json::from_str::<Value>(trimmed).is_err() {
            if let Ok(mut st) = shared.lock() {
                st.log(LogLevel::Warn, "DISK", "drawings.json is invalid JSON; seeding empty object");
            }
            "{}"
        } else {
            trimmed
        }
    };
    if let Ok(mut st) = shared.lock() {
        st.log(
            LogLevel::Debug,
            "DISK",
            format!("Loaded drawings seed ({} bytes) for {}", seed_json.len(), title),
        );
    }
    let css_json = serde_json::to_string(OVERLAY_CSS).unwrap_or_else(|_| "\"\"".to_string());
    let (features_json, restore_seq_at_start) = match shared.lock() {
        Ok(st) => (st.config.features.to_json(), st.restore_seq),
        Err(_) => ("{}".to_string(), 0),
    };
    let bootstrap = format!(
        "window.__TV_DRAW_DISK_SEED__ = {};\nwindow.__TV_DRAW_CSS__ = {};\nwindow.__NLL_FEATURES__ = {};\n{}",
        seed_json,
        css_json,
        features_json,
        OVERLAY_JS
    );

    let add_script_req_id = next_id + 6;
    let mut init_cmds = vec![
        json!({ "id": next_id, "method": "Page.enable" }),
        json!({ "id": next_id + 1, "method": "Runtime.enable" }),
        json!({ "id": next_id + 2, "method": "Runtime.addBinding", "params": { "name": "tvDrawBridge" } }),
        json!({ "id": next_id + 3, "method": "Runtime.addBinding", "params": { "name": "tvDrawLog" } }),
        json!({ "id": next_id + 4, "method": "Runtime.addBinding", "params": { "name": "tvDrawAction" } }),
    ];
    if pine_host_available() {
        init_cmds.push(json!({ "id": next_id + 5, "method": "Runtime.addBinding", "params": { "name": "tvDrawRunPine" } }));
    }
    init_cmds.push(json!({
        "id": add_script_req_id,
        "method": "Page.addScriptToEvaluateOnNewDocument",
        "params": { "source": bootstrap }
    }));
    next_id += 7;
    // Id of the bootstrap script registered for new documents; replaced after each save so a
    // page reload starts from the latest drawings instead of the ones seen at attach time.
    let mut pending_doc_script_req_id: Option<u64> = Some(add_script_req_id);
    let mut doc_script_id: Option<String> = None;

    for cmd in init_cmds {
        if let Err(e) = conn.send(cmd).await {
            if let Ok(mut st) = shared.lock() {
                st.log(LogLevel::Error, "CDP", format!("Init command failed ({}): {e}", title));
            }
            active_ids.lock().await.remove(target_id);
            return;
        }
    }

    let eval_id = next_id;
    let eval_cmd = json!({
        "id": next_id,
        "method": "Runtime.evaluate",
        "params": {
            "expression": bootstrap,
            "includeCommandLineAPI": false
        }
    });
    if let Err(e) = conn.send(eval_cmd).await {
        if let Ok(mut st) = shared.lock() {
            st.log(LogLevel::Error, "CDP", format!("Runtime.evaluate failed ({}): {e}", title));
        }
        active_ids.lock().await.remove(target_id);
        return;
    }

    if let Ok(mut st) = shared.lock() {
        st.connected_count += 1;
        st.log(LogLevel::Success, "CDP", format!("Injected: {} ({})", title, url));
        let rec = st.page_mut(target_id);
        rec.health.title = title.to_string();
        rec.health.url = url.to_string();
        rec.health.phase = crate::diagnose::PagePhase::Injected;
        rec.waiting_since = Some(std::time::Instant::now());
    }
    // Health check: ask the overlay every few seconds whether it runs and draws.
    let mut health_ids: HashSet<u64> = HashSet::new();
    let mut health_tick = tokio::time::interval(Duration::from_secs(3));
    let mut seen_reload = shared.lock().map(|st| st.reload_seq).unwrap_or(0);

    // Journal screenshots waiting for their Page.captureScreenshot response, by command id.
    let mut pending_captures: HashMap<u64, ActionRequest> = HashMap::new();
    let http = actions::http_client();
    next_id += 1;

    // Feature toggles and backup restores made in the launcher window are pushed live.
    let mut sent_features = features_json;
    let mut seen_restore = restore_seq_at_start;
    let mut tick = tokio::time::interval(Duration::from_millis(500));
    // PineTS results come back from a background task; the loop owns the connection and sends them.
    let (pine_tx, mut pine_rx) = tokio::sync::mpsc::unbounded_channel::<String>();
    loop {
        let msg = tokio::select! {
            m = conn.recv() => match m { Some(m) => m, None => break },
            Some(out_json) = pine_rx.recv() => {
                let expr = format!(
                    "window.__TV_DRAW_PINE_RESOLVE__ && window.__TV_DRAW_PINE_RESOLVE__({});",
                    out_json
                );
                let cmd = json!({
                    "id": next_id,
                    "method": "Runtime.evaluate",
                    "params": { "expression": expr, "includeCommandLineAPI": false }
                });
                next_id += 1;
                if conn.send(cmd).await.is_err() { break; }
                continue;
            },
            _ = health_tick.tick() => {
                let reload = shared.lock().map(|st| st.reload_seq).unwrap_or(seen_reload);
                if reload != seen_reload {
                    seen_reload = reload;
                    let cmd = json!({ "id": next_id, "method": "Page.reload", "params": { "ignoreCache": false } });
                    next_id += 1;
                    if conn.send(cmd).await.is_err() { break; }
                    set_page(&shared, target_id, |r| {
                        if matches!(r.health.phase, crate::diagnose::PagePhase::ScriptError(_)) {
                            r.health.phase = crate::diagnose::PagePhase::Injected;
                        }
                        r.waiting_since = Some(std::time::Instant::now());
                    });
                    continue;
                }
                let cmd = json!({ "id": next_id, "method": "Runtime.evaluate", "params": { "expression": HEALTH_EXPR, "returnByValue": true } });
                health_ids.insert(next_id);
                if health_ids.len() > 20 {
                    // Answers that never came (page reloading): forget the oldest.
                    let min = health_ids.iter().copied().min().unwrap_or(0);
                    health_ids.remove(&min);
                }
                next_id += 1;
                if conn.send(cmd).await.is_err() { break; }
                continue;
            },
            _ = tick.tick() => {
                let (now_features, restore) = match shared.lock() {
                    Ok(st) => (
                        st.config.features.to_json(),
                        if st.restore_seq != seen_restore { Some((st.restore_seq, st.restore_payload.clone())) } else { None },
                    ),
                    Err(_) => continue,
                };
                if now_features != sent_features {
                    // Also update the global: a page that reloads reads it before the overlay starts.
                    let expr = format!("window.__NLL_FEATURES__ = {now_features}; window.__nllSetFeatures && window.__nllSetFeatures({now_features})");
                    let cmd = json!({ "id": next_id, "method": "Runtime.evaluate", "params": { "expression": expr } });
                    next_id += 1;
                    if conn.send(cmd).await.is_err() { break; }
                    sent_features = now_features;
                }
                if let Some((seq, payload)) = restore {
                    seen_restore = seq;
                    if let Some(p) = payload {
                        let expr = format!("window.__nllRestoreDb && window.__nllRestoreDb({})", p.as_str());
                        let cmd = json!({ "id": next_id, "method": "Runtime.evaluate", "params": { "expression": expr } });
                        next_id += 1;
                        if conn.send(cmd).await.is_err() { break; }
                    }
                }
                continue;
            }
        };
        let val = match msg {
            Ok(v) => v,
            Err(e) => {
                if let Ok(mut st) = shared.lock() {
                    st.log(LogLevel::Debug, "CDP", format!("WS closed ({}): {e}", title));
                }
                break;
            }
        };
        if let Some(req_id) = pending_doc_script_req_id {
            if val.get("id").and_then(|v| v.as_u64()) == Some(req_id) {
                if let Some(id_str) = val.pointer("/result/identifier").and_then(|v| v.as_str()) {
                    doc_script_id = Some(id_str.to_string());
                }
                pending_doc_script_req_id = None;
                continue;
            }
        }
        if let Some(id) = val.get("id").and_then(|i| i.as_u64()) {
            if id == eval_id {
                let ex = &val["result"]["exceptionDetails"];
                if !ex.is_null() {
                    let msg = exception_text(ex);
                    if let Ok(mut st) = shared.lock() {
                        st.log(LogLevel::Error, "OVERLAY", format!("Overlay failed to start ({}): {msg}", title));
                        st.page_mut(target_id).health.phase = crate::diagnose::PagePhase::ScriptError(msg);
                    }
                }
                continue;
            }
            if health_ids.remove(&id) {
                if let Some(text) = val["result"]["result"]["value"].as_str() {
                    if let Ok(v) = serde_json::from_str::<Value>(text) {
                        set_page(&shared, target_id, |r| apply_health(r, &v));
                    }
                }
                continue;
            }
        }
        // Response to a screenshot we requested for a journal entry.
        if let Some(id) = val.get("id").and_then(|i| i.as_u64()) {
            if let Some(req) = pending_captures.remove(&id) {
                let outcome = finish_journal(&http, req.clone(), &val).await;
                let req_id = match &req {
                    ActionRequest::Journal { req_id, .. } | ActionRequest::Telegram { req_id, .. } | ActionRequest::Prices { req_id, .. } => req_id.clone(),
                };
                log_action(&shared, "JOURNAL", &outcome);
                let _ = conn.send(action_result_cmd(next_id, &req_id, &outcome)).await;
                next_id += 1;
                continue;
            }
        }
        // A reloaded page gets the switches captured at attach time; send the current ones again.
        if val.get("method").and_then(|m| m.as_str()) == Some("Runtime.executionContextCreated")
            && val["params"]["context"]["auxData"]["isDefault"].as_bool() == Some(true)
        {
            sent_features.clear();
            continue;
        }
        if val.get("method").and_then(|m| m.as_str()) == Some("Runtime.bindingCalled") {
            let params = &val["params"];
            let bname = params.get("name").and_then(|n| n.as_str());
            if bname == Some("tvDrawBridge") {
                if let Some(payload) = params.get("payload").and_then(|p| p.as_str()) {
                    match write_drawings_atomic(payload).await {
                        Ok(bytes) => {
                            if let Ok(mut st) = shared.lock() {
                                st.drawings_write_seq += 1;
                                st.log(LogLevel::Debug, "DISK", format!("Saved drawings.json ({bytes} bytes)"));
                            }
                            if serde_json::from_str::<Value>(payload).is_ok() {
                                if let Some(old_id) = doc_script_id.take() {
                                    next_id += 1;
                                    let rm_cmd = json!({
                                        "id": next_id,
                                        "method": "Page.removeScriptToEvaluateOnNewDocument",
                                        "params": { "identifier": old_id }
                                    });
                                    let _ = conn.send(rm_cmd).await;
                                }
                                let features_now = shared
                                    .lock()
                                    .map(|st| st.config.features.to_json())
                                    .unwrap_or_else(|_| "{}".to_string());
                                let updated_bootstrap = format!(
                                    "window.__TV_DRAW_DISK_SEED__ = {};\nwindow.__TV_DRAW_CSS__ = {};\nwindow.__NLL_FEATURES__ = {};\n{}",
                                    payload,
                                    css_json,
                                    features_now,
                                    OVERLAY_JS
                                );
                                next_id += 1;
                                let new_req_id = next_id;
                                pending_doc_script_req_id = Some(new_req_id);
                                let add_cmd = json!({
                                    "id": new_req_id,
                                    "method": "Page.addScriptToEvaluateOnNewDocument",
                                    "params": { "source": updated_bootstrap }
                                });
                                let _ = conn.send(add_cmd).await;
                            }
                        }
                        Err(e) => {
                            if let Ok(mut st) = shared.lock() {
                                st.log(LogLevel::Error, "DISK", format!("Failed to save drawings.json: {e}"));
                            }
                        }
                    }
                }
            } else if bname == Some("tvDrawAction") {
                let payload = params.get("payload").and_then(|p| p.as_str()).unwrap_or("");
                match serde_json::from_str::<ActionRequest>(payload) {
                    Ok(ActionRequest::Telegram { req_id, telegram, text }) => {
                        let outcome = actions::telegram_send_message(&http, &telegram, &text)
                            .await
                            .map(|_| "Telegram message sent".to_string());
                        log_action(&shared, "TELEGRAM", &outcome);
                        let _ = conn.send(action_result_cmd(next_id, &req_id, &outcome)).await;
                        next_id += 1;
                    }
                    Ok(req @ ActionRequest::Journal { .. }) => {
                        let clip = match &req {
                            ActionRequest::Journal { clip: Some(c), .. } if c.width > 1.0 && c.height > 1.0 => Some(json!({
                                "x": c.x, "y": c.y, "width": c.width, "height": c.height, "scale": 1
                            })),
                            _ => None,
                        };
                        let mut params = json!({ "format": "png", "fromSurface": true });
                        if let Some(c) = clip {
                            params["clip"] = c;
                        }
                        let cmd = json!({ "id": next_id, "method": "Page.captureScreenshot", "params": params });
                        pending_captures.insert(next_id, req);
                        next_id += 1;
                        let _ = conn.send(cmd).await;
                    }
                    Ok(ActionRequest::Prices { req_id, spot, futures }) => {
                        let outcome = actions::binance_prices(&http, &spot, &futures).await;
                        if let Err(e) = &outcome {
                            log_action(&shared, "PRICES", &Err(e.clone()));
                        }
                        let _ = conn.send(action_result_cmd(next_id, &req_id, &outcome)).await;
                        next_id += 1;
                    }
                    Err(e) => log_action(&shared, "ACTION", &Err(format!("bad request: {e}"))),
                }
            } else if bname == Some("tvDrawLog") {
                if let Some(payload) = params.get("payload").and_then(|p| p.as_str()) {
                    if let Ok(mut st) = shared.lock() {
                        st.push_overlay_log(payload);
                    }
                }
            } else if bname == Some("tvDrawRunPine") {
                if let Some(payload) = params.get("payload").and_then(|p| p.as_str()) {
                    let payload_owned = payload.to_string();
                    let tx = pine_tx.clone();
                    tokio::spawn(async move {
                        let out_json = tokio::task::spawn_blocking(move || run_pine_local(&payload_owned))
                            .await
                            .unwrap_or_else(|e| json!({ "ok": false, "error": e.to_string() }).to_string());
                        let _ = tx.send(out_json);
                    });
                }
            }
        }
    }

    active_ids.lock().await.remove(target_id);
    if let Ok(mut st) = shared.lock() {
        st.pages.remove(target_id);
        st.connected_count = st.connected_count.saturating_sub(1);
        st.log(LogLevel::Warn, "CDP", format!("Detached: {}", title));
    }
}

fn log_action(shared: &Arc<StdMutex<SharedState>>, tag: &str, outcome: &Result<String, String>) {
    if let Ok(mut st) = shared.lock() {
        match outcome {
            Ok(m) => st.log(LogLevel::Success, tag, m.clone()),
            Err(e) => st.log(LogLevel::Error, tag, e.clone()),
        }
    }
}

/// Runtime.evaluate that reports an action outcome back to the overlay.
fn action_result_cmd(id: u64, req_id: &str, outcome: &Result<String, String>) -> Value {
    let (ok, msg) = match outcome {
        Ok(m) => (true, m.as_str()),
        Err(e) => (false, e.as_str()),
    };
    let arg = json!({ "reqId": req_id, "ok": ok, "message": msg });
    json!({
        "id": id,
        "method": "Runtime.evaluate",
        "params": { "expression": format!("window.__nllActionResult && window.__nllActionResult({arg})") }
    })
}

async fn finish_journal(http: &reqwest::Client, req: ActionRequest, resp: &Value) -> Result<String, String> {
    let ActionRequest::Journal { file_stem, markdown, caption, telegram, save, .. } = req else {
        return Err("unexpected request".into());
    };
    if let Some(err) = resp.get("error") {
        return Err(format!("screenshot failed: {err}"));
    }
    let data = resp["result"]["data"].as_str().ok_or("screenshot returned no data")?;
    let png = actions::b64_decode(data).ok_or("screenshot data is not valid base64")?;
    let mut msg = if save {
        let path = actions::save_journal(&file_stem, &png, &markdown).await?;
        format!("Saved {}", path.display())
    } else {
        "Screenshot taken".to_string()
    };
    if let Some(t) = telegram.filter(|t| t.is_set()) {
        match actions::telegram_send_photo(http, &t, &caption, &png).await {
            Ok(()) => msg.push_str(" · sent to Telegram"),
            Err(e) => msg.push_str(&format!(" · Telegram failed: {e}")),
        }
    }
    Ok(msg)
}

/// Stores what the debug port answered: the app behind it and its pages.
fn record_probe(shared: &Arc<StdMutex<SharedState>>, targets: &[CdpTarget], version: &Value) {
    let Ok(mut st) = shared.lock() else { return };
    let pages: Vec<(String, String)> = targets.iter().filter(|t| is_page_target(t)).map(|t| (t.title.clone(), t.url.clone())).collect();
    let matched = targets.iter().filter(|t| is_tradingview_target(t)).count();
    if matched > 0 {
        st.probe_no_chart_since = None;
    } else if st.probe_no_chart_since.is_none() {
        st.probe_no_chart_since = Some(std::time::Instant::now());
        // Log once per episode, with the pages seen: the first thing to look at in a bug report.
        let list = pages.iter().take(5).map(|(t, u)| format!("{t} <{u}>")).collect::<Vec<_>>().join(", ");
        let ua = version["User-Agent"].as_str().unwrap_or("");
        st.log(LogLevel::Warn, "CDP", format!("Debug port answers but no TradingView chart page (app: {ua}; pages: {})", if list.is_empty() { "none".to_string() } else { list }));
    }
    let no_chart_page_secs = st.probe_no_chart_since.map(|t| t.elapsed().as_secs()).unwrap_or(0);
    st.probe = crate::diagnose::CdpProbe {
        browser: version["Browser"].as_str().unwrap_or("").to_string(),
        user_agent: version["User-Agent"].as_str().unwrap_or("").to_string(),
        pages,
        matched,
        no_chart_page_secs,
    };
}

async fn spawn_matching_targets(
    targets: Vec<CdpTarget>,
    shared: &Arc<StdMutex<SharedState>>,
    active_ids: &Arc<Mutex<HashSet<String>>>,
) {
    for t in targets {
        let mut guard = active_ids.lock().await;
        if is_tradingview_target(&t) && !guard.contains(&t.id) {
            guard.insert(t.id.clone());
            drop(guard);
            let sh = Arc::clone(shared);
            let ids = Arc::clone(active_ids);
            tokio::spawn(async move {
                attach_and_inject(t, sh, ids).await;
            });
        }
    }
}
pub fn start_cdp_watcher(shared: Arc<StdMutex<SharedState>>, start_hidden: bool) {
    std::thread::spawn(move || {
        let Ok(rt) = tokio::runtime::Builder::new_current_thread().enable_all().build() else {
            return;
        };
        rt.block_on(async move {
            let client = reqwest::Client::builder()
                .timeout(Duration::from_millis(2500))
                .build()
                .unwrap_or_else(|_| reqwest::Client::new());
            let active_ids: Arc<Mutex<HashSet<String>>> = Arc::new(Mutex::new(HashSet::new()));
            // The user's own Chrome (chrome://inspect remote-debugging switch), when chosen.
            tokio::spawn(crate::own_browser::run(Arc::clone(&shared), Arc::clone(&active_ids)));
            let boot_tv_allowed = shared
                .lock()
                .map(|st| st.config.auto_launch_tv_on_os_boot)
                .unwrap_or(false);
            let mut auto_launched = start_hidden && !boot_tv_allowed;
            let mut auto_restarted_for_session = false;
            let mut had_cdp_session = false;
            let mut last_connected_at: Option<std::time::Instant> = None;

            let mut idle_ticks: u32 = 0;
            let mut was_connected = false;

            loop {
                let (port, auto_inject, auto_launch_tv, is_launching) = {
                    let st = shared.lock().unwrap_or_else(|e| e.into_inner());
                    (st.config.cdp_port, st.config.auto_inject, st.config.auto_launch_tv, st.launching)
                };
                let endpoint = format!("http://127.0.0.1:{port}/json");
                let mut connected_now = false;
                let mut tv_running = was_connected;
                let should_probe = was_connected || {
                    tv_running = is_tradingview_process_running();
                    tv_running || idle_ticks.is_multiple_of(2)
                };
                idle_ticks = idle_ticks.wrapping_add(1);
                if !should_probe {
                    // Skipped probe (TradingView not running): keep the last state instead of
                    // reporting a disconnect every other tick.
                    tokio::time::sleep(Duration::from_secs(4)).await;
                    continue;
                }

                if should_probe {
                    if let Ok(resp) = client.get(&endpoint).send().await {
                        connected_now = true;
                        auto_launched = true;
                        auto_restarted_for_session = false;
                        had_cdp_session = true;
                        last_connected_at = Some(std::time::Instant::now());
                        if let Ok(mut st) = shared.lock() {
                            if !st.cdp_reachable {
                                st.cdp_reachable = true;
                                st.log(LogLevel::Success, "CDP", format!("CDP port {port} connected"));
                            }
                        }
                        let targets = resp.json::<Vec<CdpTarget>>().await.unwrap_or_default();
                        // Who answers on the port, and which pages it has (for the Home tab check).
                        let version = match client.get(format!("http://127.0.0.1:{port}/json/version")).send().await {
                            Ok(r) => r.json::<Value>().await.unwrap_or(Value::Null),
                            Err(_) => Value::Null,
                        };
                        record_probe(&shared, &targets, &version);
                        if auto_inject {
                            spawn_matching_targets(targets, &shared, &active_ids).await;
                        }
                    }
                }
                if auto_inject && (was_connected || idle_ticks.is_multiple_of(2)) {
                    let web_endpoint = format!("http://127.0.0.1:{}/json", web_cdp_port(port));
                    if let Ok(resp) = client.get(&web_endpoint).send().await {
                        connected_now = true;
                        last_connected_at = Some(std::time::Instant::now());
                        if let Ok(mut st) = shared.lock() {
                            if !st.cdp_reachable {
                                st.cdp_reachable = true;
                                st.log(LogLevel::Success, "CDP", format!("Web CDP port {} connected", web_cdp_port(port)));
                            }
                        }
                        if let Ok(targets) = resp.json::<Vec<CdpTarget>>().await {
                            spawn_matching_targets(targets, &shared, &active_ids).await;
                        }
                    }
                }
                if let Ok(mut st) = shared.lock() {
                    st.tv_running = tv_running;
                    if connected_now || !tv_running {
                        st.unreachable_since = None;
                    } else if st.unreachable_since.is_none() {
                        st.unreachable_since = Some(std::time::Instant::now());
                    }
                    if !connected_now {
                        st.probe = crate::diagnose::CdpProbe::default();
                        st.probe_no_chart_since = None;
                    }
                }
                if !connected_now {
                    if was_connected {
                        tv_running = is_tradingview_process_running();
                    }
                    if let Ok(mut st) = shared.lock() {
                        if st.cdp_reachable {
                            st.cdp_reachable = false;
                            st.log(LogLevel::Warn, "CDP", format!("CDP port {port} disconnected"));
                        }
                    }
                    if !tv_running {
                        auto_restarted_for_session = false;
                        had_cdp_session = false;
                    }
                    let has_active_ws = !active_ids.lock().await.is_empty();
                    let recently_disconnected = last_connected_at
                        .map(|t| t.elapsed() < Duration::from_secs(20))
                        .unwrap_or(false);
                    if !is_launching
                        && auto_inject
                        && tv_running
                        && !had_cdp_session
                        && !has_active_ws
                        && !recently_disconnected
                    {
                        if !auto_restarted_for_session {
                            auto_restarted_for_session = true;
                            auto_launched = true;
                            spawn_launch_tradingview(Arc::clone(&shared), port, true, "Auto-restarted");
                        }
                    } else if !is_launching && auto_launch_tv && !auto_launched && !tv_running {
                        auto_launched = true;
                        auto_restarted_for_session = true;
                        spawn_launch_tradingview(Arc::clone(&shared), port, false, "Auto-launched");
                    }
                }

                was_connected = connected_now;
                tokio::time::sleep(Duration::from_secs(if connected_now { 3 } else if tv_running { 4 } else { 8 })).await;
            }
        });
    });
}
