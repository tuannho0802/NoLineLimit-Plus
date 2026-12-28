use crate::config::{app_data_dir, LauncherConfig};
use eframe::egui;
use std::io::Write;
use std::path::PathBuf;

#[derive(Clone, Default)]
pub struct PushCommitInfo {
    pub sha: String,
    pub message: String,
    pub date: String,
}

/// Release notes of one GitHub release (the body the maintainer wrote for that tag).
#[derive(Clone, Default, Debug, PartialEq)]
pub struct ReleaseNote {
    pub tag: String,
    pub name: String,
    pub date: String,
    pub body: String,
}

/// An update downloaded in the background, waiting to be installed.
#[derive(Clone, Default, Debug)]
pub struct StagedUpdate {
    pub tag: String,
    pub path: std::path::PathBuf,
    pub stamp: String,
}

#[derive(Clone, Default)]
pub struct ReleaseInfo {
    pub tag_name: String,
    pub release_name: String,
    pub body: String,
    pub published_at: String,
    pub asset_url: String,
    pub asset_stamp: String,
    /// Size GitHub reports for the asset (0 = unknown); the download must match it.
    pub asset_size: u64,
    pub release_sha: String,
    pub building_sha: Option<String>,
    pub update_available: bool,
    pub is_push_update: bool,
    pub push_changes: Vec<PushCommitInfo>,
    /// Notes of every release newer than the running version, newest first.
    pub newer_notes: Vec<ReleaseNote>,
    /// Notes of the release that matches the running version, if GitHub has one.
    pub current_notes: Option<ReleaseNote>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LogLevel {
    Debug,
    Info,
    Success,
    Warn,
    Error,
}

impl LogLevel {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Debug => "DEBUG",
            Self::Info => "INFO",
            Self::Success => "OK",
            Self::Warn => "WARN",
            Self::Error => "ERROR",
        }
    }

    pub fn from_str_opt(s: &str) -> Option<Self> {
        match s.trim().to_ascii_lowercase().as_str() {
            "debug" | "dbg" => Some(Self::Debug),
            "info" => Some(Self::Info),
            "success" | "ok" => Some(Self::Success),
            "warn" | "warning" => Some(Self::Warn),
            "error" | "err" => Some(Self::Error),
            _ => None,
        }
    }

    pub fn classify(msg: &str) -> Self {
        let lower = msg.to_lowercase();
        if lower.contains("error") || lower.contains("failed") {
            Self::Error
        } else if lower.contains("disconnected") || lower.contains("detached") || lower.contains("disabled") {
            Self::Warn
        } else if lower.contains("injected")
            || lower.contains("connected")
            || lower.contains("up to date")
            || lower.contains("update available")
            || lower.contains("enabled")
            || lower.contains("launched")
            || lower.contains("restarted")
        {
            Self::Success
        } else {
            Self::Info
        }
    }
}

#[derive(Debug, Clone)]
pub struct LogEntry {
    pub time: String,
    pub level: LogLevel,
    pub tag: String,
    pub message: String,
}

impl LogEntry {
    pub fn with_meta(level: LogLevel, tag: impl Into<String>, message: impl Into<String>) -> Self {
        Self {
            time: local_hms(),
            level,
            tag: tag.into(),
            message: message.into(),
        }
    }

    pub fn from_overlay_payload(payload: &str) -> Self {
        if let Ok(val) = serde_json::from_str::<serde_json::Value>(payload) {
            if let Some(msg) = val.get("msg").and_then(|v| v.as_str()) {
                let level = val
                    .get("level")
                    .and_then(|v| v.as_str())
                    .and_then(LogLevel::from_str_opt)
                    .unwrap_or_else(|| LogLevel::classify(msg));
                let tag = val
                    .get("tag")
                    .and_then(|v| v.as_str())
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or("OVERLAY")
                    .to_ascii_uppercase();
                return Self::with_meta(level, tag, msg);
            }
        }
        Self::with_meta(LogLevel::classify(payload), "OVERLAY", payload)
    }

    pub fn format_line(&self) -> String {
        format!("[{}] [{}] [{}] {}", self.time, self.level.as_str(), self.tag, self.message)
    }
}

const MAX_IN_MEMORY_LOGS: usize = 1000;
const MAX_LOG_FILE_BYTES: u64 = 2 * 1024 * 1024;

pub fn debug_log_path() -> PathBuf {
    app_data_dir().join("debug.log")
}

fn enqueue_log_file_write(line: String) {
    static LOG_TX: std::sync::OnceLock<std::sync::mpsc::SyncSender<String>> = std::sync::OnceLock::new();
    let tx = LOG_TX.get_or_init(|| {
        let (tx, rx) = std::sync::mpsc::sync_channel::<String>(512);
        std::thread::spawn(move || {
            let path = debug_log_path();
            let open_writer = |p: &std::path::Path| -> Option<(std::io::BufWriter<std::fs::File>, u64)> {
                let file = std::fs::OpenOptions::new().create(true).append(true).open(p).ok()?;
                let len = file.metadata().map(|m| m.len()).unwrap_or(0);
                Some((std::io::BufWriter::new(file), len))
            };
            let mut state = open_writer(&path);
            for line in rx {
                if let Some((ref mut writer, ref mut len)) = state {
                    if *len > MAX_LOG_FILE_BYTES {
                        let _ = writer.flush();
                        drop(state.take());
                        let old = path.with_extension("log.old");
                        let _ = std::fs::remove_file(&old);
                        let _ = std::fs::rename(&path, &old);
                        state = open_writer(&path);
                    }
                } else {
                    state = open_writer(&path);
                }
                if let Some((ref mut writer, ref mut len)) = state {
                    if writeln!(writer, "{line}").is_ok() {
                        *len += (line.len() + 1) as u64;
                        let _ = writer.flush();
                    }
                }
            }
        });
        tx
    });
    let _ = tx.try_send(line);
}

#[derive(Default)]
pub struct SharedState {
    pub config: LauncherConfig,
    pub cdp_reachable: bool,
    pub connected_count: usize,
    pub logs: Vec<LogEntry>,
    pub log_version: u64,
    pub launching: bool,
    pub update_checking: bool,
    pub update_downloading: bool,
    pub update_progress: Option<f32>,
    pub update_info: Option<ReleaseInfo>,
    pub update_error: Option<String>,
    /// Downloaded in the background and waiting to be installed (packaged builds only).
    pub update_ready: Option<StagedUpdate>,
    /// When the last update check started (drives the periodic check).
    pub last_update_check: Option<std::time::Instant>,
    /// True while the launcher window is hidden in the tray (a staged update is installed then).
    pub window_hidden: bool,
    pub egui_ctx: Option<egui::Context>,
    /// Bumped when the user restores a backup; each CDP connection pushes it once.
    pub restore_seq: u64,
    /// Bumped after every successful write of drawings.json (used by "back up after every change").
    pub drawings_write_seq: u64,
    /// drawings.json as merged by the last write (or restore); every page's loop pushes it to its
    /// overlay and uses it as the seed for that page's next reload.
    pub drawings_latest: Option<std::sync::Arc<String>>,
    /// Page that made the last write, and whether the merge kept drawings that page lacks.
    pub drawings_latest_writer: (String, bool),
    /// Bumped when a background backup is written, so the Backup tab refreshes its list.
    pub backup_list_seq: u64,
    /// "own browser" connection state for the UI: "", "off", "asking:<name>", "connected:<name>".
    pub own_browser_status: String,
    /// Bumped by the "Connect" button to ask own_browser.rs to connect now.
    pub own_connect_request: u64,
    pub restore_payload: Option<std::sync::Arc<String>>,
    /// Health of every page the launcher injected (key = CDP target id), for the Home tab check.
    pub pages: std::collections::HashMap<String, PageRecord>,
    /// What the debug port answered on the last probe.
    pub probe: crate::diagnose::CdpProbe,
    pub probe_no_chart_since: Option<std::time::Instant>,
    /// TradingView Desktop process seen by the watcher.
    pub tv_running: bool,
    /// Since when TradingView runs but the debug port does not answer.
    pub unreachable_since: Option<std::time::Instant>,
    /// Bumped by "Reload chart": every connection reloads its page once.
    pub reload_seq: u64,
}

/// One injected page plus the timers the health check needs.
#[derive(Clone, Debug, Default)]
pub struct PageRecord {
    pub health: crate::diagnose::PageHealth,
    /// Set while we wait for the overlay to answer (after inject, or since it went missing).
    pub waiting_since: Option<std::time::Instant>,
    pub no_chart_since: Option<std::time::Instant>,
}

impl PageRecord {
    /// Health with the timers turned into seconds (what diagnose() reads).
    pub fn snapshot(&self) -> crate::diagnose::PageHealth {
        let mut h = self.health.clone();
        h.injected_secs = self.waiting_since.map(|t| t.elapsed().as_secs());
        h.no_chart_secs = self.no_chart_since.map(|t| t.elapsed().as_secs()).unwrap_or(0);
        h
    }
}

impl SharedState {
    /// Updates one page record (creating it) and wakes the UI.
    pub fn page_mut(&mut self, id: &str) -> &mut PageRecord {
        if let Some(ctx) = &self.egui_ctx {
            ctx.request_repaint();
        }
        self.pages.entry(id.to_string()).or_default()
    }
}

impl SharedState {
    pub fn wake_ui(&self) {
        if let Some(ctx) = &self.egui_ctx {
            ctx.request_repaint();
        }
    }

    pub fn push_entry(&mut self, entry: LogEntry) {
        enqueue_log_file_write(entry.format_line());
        self.logs.push(entry);
        if self.logs.len() > MAX_IN_MEMORY_LOGS {
            let excess = self.logs.len() - MAX_IN_MEMORY_LOGS;
            self.logs.drain(0..excess);
        }
        self.log_version = self.log_version.wrapping_add(1);
        self.wake_ui();
    }

    pub fn clear_logs(&mut self) {
        self.logs.clear();
        self.log_version = self.log_version.wrapping_add(1);
        self.wake_ui();
    }

    pub fn log(&mut self, level: LogLevel, tag: &str, msg: impl Into<String>) {
        self.push_entry(LogEntry::with_meta(level, tag, msg));
    }

    pub fn push_overlay_log(&mut self, payload: &str) {
        self.push_entry(LogEntry::from_overlay_payload(payload));
    }
}

pub fn local_hms() -> String {
    #[cfg(target_os = "windows")]
    {
        #[repr(C)]
        struct SystemTime {
            w_year: u16,
            w_month: u16,
            w_day_of_week: u16,
            w_day: u16,
            w_hour: u16,
            w_minute: u16,
            w_second: u16,
            w_milliseconds: u16,
        }
        #[link(name = "kernel32")]
        extern "system" {
            fn GetLocalTime(lpSystemTime: *mut SystemTime);
        }
        unsafe {
            let mut st = std::mem::zeroed::<SystemTime>();
            GetLocalTime(&mut st);
            format!("{:02}:{:02}:{:02}", st.w_hour, st.w_minute, st.w_second)
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        let secs = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs() % 86400)
            .unwrap_or(0);
        format!("{:02}:{:02}:{:02}", secs / 3600, (secs % 3600) / 60, secs % 60)
    }
}
