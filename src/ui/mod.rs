mod changelog_modal;
mod diag_panel;
mod backup_panel;
mod web_panel;
mod features_panel;
mod main_panel;
mod shortcut_panel;
mod theme;
mod tray;

use crate::config::{save_launcher_config, LauncherConfig};
use crate::i18n::{tr, tray_labels};
use crate::platform::trim_working_set;
use crate::state::{LogEntry, LogLevel, ReleaseInfo, SharedState};
use eframe::egui;
use std::sync::{Arc, Mutex as StdMutex};
use tray::{build_tray_icon, TrayState};

struct UiSnapshot {
    pub vi: bool,
    pub cdp_ok: bool,
    pub count: usize,
    pub is_launching: bool,
    pub upd_checking: bool,
    pub upd_downloading: bool,
    pub upd_progress: Option<f32>,
    pub upd_info: Option<ReleaseInfo>,
    pub upd_err: Option<String>,
    /// Update downloaded in the background, waiting to be installed.
    pub upd_ready: Option<crate::state::StagedUpdate>,
    /// Local dev run (cargo / run.bat): updates are never installed.
    pub dev_run: bool,
    pub cfg: LauncherConfig,
    pub logs: Vec<LogEntry>,
    pub tv_running: bool,
    pub unreachable_secs: u64,
    pub probe: crate::diagnose::CdpProbe,
    pub pages: Vec<crate::diagnose::PageHealth>,
}

pub struct NoLineLimitApp {
    shared: Arc<StdMutex<SharedState>>,
    port_buf: String,
    tv_path_buf: String,
    picked_path: Arc<StdMutex<Option<String>>>,
    tray: Option<TrayState>,
    copied_until: Option<std::time::Instant>,
    show_changelog: bool,
    expand_push_notes: bool,
    dark_titlebar_applied: bool,
    show_debug_logs: bool,
    log_only_issues: bool,
    log_search: String,
    /// 0 = Home, 1 = Add-ons, 2 = Backup, 3 = Activity log.
    tab: usize,
    backup_loaded: bool,
    backup_list: Vec<crate::backup::BackupInfo>,
    backup_seen_seq: u64,
    backup_confirm: Option<(std::path::PathBuf, backup_panel::PendingAction, std::time::Instant)>,
    /// 0 = all, 1 = pinned, 2 = after edit.
    backup_filter: usize,
    /// Browsers whose remote-debugging switch is on, and when that was last checked.
    own_scan: Vec<String>,
    own_scan_at: Option<std::time::Instant>,
    /// Settings page last opened from the Home tab (shown with a Copy button).
    own_opened_page: Option<String>,
    /// Uninstall confirmation open, and its "also delete my data" box.
    uninstall_open: bool,
    uninstall_delete_data: bool,
    /// Shortcut status, jobs and the first-run "create shortcuts?" window.
    shortcuts: shortcut_panel::ShortcutUi,
}

impl NoLineLimitApp {
    pub fn new(cc: &eframe::CreationContext<'_>, shared: Arc<StdMutex<SharedState>>, start_hidden: bool) -> Self {
        if start_hidden {
            cc.egui_ctx.send_viewport_cmd(egui::ViewportCommand::Visible(false));
            trim_working_set();
        }
        theme::load_system_font(&cc.egui_ctx);
        theme::apply_visuals(&cc.egui_ctx);

        let (port_buf, tv_path_buf, vi) = if let Ok(mut st) = shared.lock() {
            st.egui_ctx = Some(cc.egui_ctx.clone());
            (st.config.cdp_port.to_string(), st.config.custom_tv_path.clone(), st.config.language == "vi")
        } else {
            ("9222".to_string(), String::new(), false)
        };
        let tray = build_tray_icon(&cc.egui_ctx, vi);
        Self {
            shared,
            port_buf,
            tv_path_buf,
            picked_path: Arc::new(StdMutex::new(None)),
            tray,
            copied_until: None,
            show_changelog: false,
            expand_push_notes: false,
            dark_titlebar_applied: false,
            show_debug_logs: false,
            log_only_issues: false,
            log_search: String::new(),
            tab: 0,
            backup_loaded: false,
            backup_list: Vec::new(),
            backup_seen_seq: 0,
            backup_confirm: None,
            backup_filter: 0,
            own_scan: Vec::new(),
            own_scan_at: None,
            own_opened_page: None,
            uninstall_open: false,
            uninstall_delete_data: false,
            shortcuts: shortcut_panel::ShortcutUi::default(),
        }
    }
}

impl eframe::App for NoLineLimitApp {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        // Closing the window hides it to the tray, unless "Quit" was picked in the tray menu.
        let allow_close = self
            .tray
            .as_ref()
            .map(|t| t.quit_requested.load(std::sync::atomic::Ordering::SeqCst))
            .unwrap_or(true);
        if !allow_close && ctx.input(|i| i.viewport().close_requested()) {
            ctx.send_viewport_cmd(egui::ViewportCommand::CancelClose);
            ctx.send_viewport_cmd(egui::ViewportCommand::Visible(false));
            #[cfg(target_os = "windows")]
            crate::platform::hide_main_window();
            if let Ok(mut st) = self.shared.lock() {
                st.window_hidden = true;
            }
            ctx.request_repaint();
            trim_working_set();
            return;
        }
        let is_minimized = ctx.input(|i| i.viewport().minimized.unwrap_or(false));
        if is_minimized {
            return;
        }
        #[cfg(target_os = "windows")]
        if !self.dark_titlebar_applied {
            self.dark_titlebar_applied = crate::platform::set_dark_titlebar();
        }
        let mut snap = {
            let mut st = self.shared.lock().unwrap_or_else(|e| e.into_inner());
            // Back on screen once the user focuses or points at it (a frame alone can be drawn while
            // hidden). Hidden = a downloaded update may be installed by the scheduler.
            if st.window_hidden && ctx.input(|i| i.viewport().focused == Some(true) || i.pointer.has_pointer()) {
                st.window_hidden = false;
            }
            UiSnapshot {
                vi: st.config.language == "vi",
                cdp_ok: st.cdp_reachable,
                count: st.connected_count,
                is_launching: st.launching,
                upd_checking: st.update_checking,
                upd_downloading: st.update_downloading,
                upd_progress: st.update_progress,
                upd_info: st.update_info.clone(),
                upd_err: st.update_error.clone(),
                upd_ready: st.update_ready.clone(),
                dev_run: crate::build_env::is_dev(),
                cfg: st.config.clone(),
                logs: st.logs.clone(),
                tv_running: st.tv_running,
                unreachable_secs: st.unreachable_since.map(|t| t.elapsed().as_secs()).unwrap_or(0),
                probe: {
                    let mut p = st.probe.clone();
                    p.no_chart_page_secs = st.probe_no_chart_since.map(|t| t.elapsed().as_secs()).unwrap_or(0);
                    p
                },
                pages: st.pages.values().map(|r| r.snapshot()).collect(),
            }
        };
        let diag = snap.diagnosis();
        // Timed checks (grace periods) need a repaint even when nothing else changes.
        if snap.tv_running || snap.cdp_ok {
            ctx.request_repaint_after(std::time::Duration::from_secs(2));
        }

        let mut cfg_changed = false;
        if let Ok(mut picked) = self.picked_path.lock() {
            if let Some(p) = picked.take() {
                self.tv_path_buf = p.clone();
                snap.cfg.custom_tv_path = p;
                cfg_changed = true;
            }
        }

        let mut cfg = snap.cfg.clone();
        self.render_footer(ctx, snap.vi);

        egui::CentralPanel::default()
            .frame(egui::Frame::none().fill(theme::BG_BASE).inner_margin(18.0))
            .show(ctx, |ui| {
                let vi = snap.vi;
                self.render_header(ui, &snap, diag.as_ref(), &mut cfg, &mut cfg_changed);
                ui.add_space(12.0);
                self.render_update_banner(ui, &snap);
                let on = features_panel::enabled_count(&cfg.features);
                let labels = [
                    tr(vi, "Home", "Tổng quan").to_string(),
                    if on > 0 { format!("{} ({on})", tr(vi, "Add-ons", "Mở rộng")) } else { tr(vi, "Add-ons", "Mở rộng").to_string() },
                    tr(vi, "Backup", "Sao lưu").to_string(),
                    tr(vi, "Activity", "Nhật ký").to_string(),
                ];
                if let Some(i) = theme::tab_bar(ui, &labels, self.tab) {
                    self.tab = i;
                    if i == 2 {
                        self.backup_loaded = false;
                    }
                }
                ui.add_space(10.0);
                if self.tab == 3 {
                    // The log view manages its own scrolling and fills the remaining height.
                    self.render_activity_card(ctx, ui, vi, &snap.logs);
                    return;
                }
                egui::ScrollArea::vertical()
                    .id_salt(("tab_scroll", self.tab))
                    .auto_shrink([false, false])
                    .show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        match self.tab {
                            1 => self.render_addons_tab(ui, vi, &mut cfg, &mut cfg_changed, snap.count),
                            2 => self.render_backup_tab(ui, vi, &mut cfg, &mut cfg_changed),
                            _ => {
                                if let Some(d) = &diag {
                                    self.render_diag_card(ui, &snap, d, &mut cfg, &mut cfg_changed);
                                    ui.add_space(12.0);
                                }
                                self.render_status_tiles(ui, vi, &snap, &cfg);
                                ui.add_space(12.0);
                                self.render_launch_button(ui, vi, snap.cdp_ok, snap.is_launching, cfg.cdp_port);
                                ui.add_space(12.0);
                                self.render_web_card(ui, vi, &mut cfg, &mut cfg_changed);
                                ui.add_space(12.0);
                                Self::render_notice_card(ui, vi);
                                ui.add_space(12.0);
                                self.render_settings_card(ctx, ui, vi, &mut cfg, &mut cfg_changed);
                                ui.add_space(12.0);
                                self.render_install_card(ui, vi);
                            }
                        }
                        ui.add_space(6.0);
                    });
            });

        self.render_changelog_window(ctx, &snap);
        if !self.show_changelog {
            self.render_shortcut_prompt(ctx, snap.vi, snap.dev_run, &mut cfg, &mut cfg_changed);
        }

        if cfg_changed {
            save_launcher_config(&cfg);
            if let Some(tray) = &self.tray {
                let (show_label, quit_label) = tray_labels(cfg.language == "vi");
                tray.show_item.set_text(show_label);
                tray.quit_item.set_text(quit_label);
            }
            if let Ok(mut st) = self.shared.lock() {
                let old_port = st.config.cdp_port;
                if old_port != cfg.cdp_port {
                    st.log(LogLevel::Info, "CFG", format!("CDP port changed: {} -> {}", old_port, cfg.cdp_port));
                }
                if st.config.auto_inject != cfg.auto_inject {
                    st.log(LogLevel::Info, "CFG", format!("Auto-inject: {}", cfg.auto_inject));
                }
                if st.config.auto_launch_tv != cfg.auto_launch_tv {
                    st.log(LogLevel::Info, "CFG", format!("Auto-launch TV: {}", cfg.auto_launch_tv));
                }
                if st.config.auto_launch_tv_on_os_boot != cfg.auto_launch_tv_on_os_boot {
                    st.log(LogLevel::Info, "CFG", format!("Auto-launch TV on boot: {}", cfg.auto_launch_tv_on_os_boot));
                }
                if st.config.auto_update != cfg.auto_update {
                    st.log(LogLevel::Info, "CFG", format!("Automatic updates: {}", cfg.auto_update));
                }
                if st.config.language != cfg.language {
                    st.log(LogLevel::Info, "CFG", format!("Language changed: {}", cfg.language));
                }
                if st.config.custom_tv_path != cfg.custom_tv_path {
                    st.log(LogLevel::Info, "CFG", format!("TradingView path updated: {}", if cfg.custom_tv_path.is_empty() { "auto" } else { &cfg.custom_tv_path }));
                }
                st.config = cfg;
            }
        }
    }
}
