use super::theme::{self, card_frame, draw_app_logo, log_level_color, toggle_row};
use super::{NoLineLimitApp, UiSnapshot};
use crate::config::{app_data_dir, LauncherConfig};
use crate::i18n::tr;
use crate::launcher::{spawn_launch_tradingview, spawn_open_tradingview_web};
use crate::platform::{is_tradingview_process_running, open_data_folder, pick_tradingview_file, set_os_autostart};
use crate::state::{LogEntry, LogLevel};
use crate::updater::{spawn_apply_update, spawn_check_updates};
use eframe::egui;
use std::sync::Arc;
use std::time::Duration;

impl NoLineLimitApp {
    pub(super) fn render_footer(&self, ctx: &egui::Context, vi: bool) {
        egui::TopBottomPanel::bottom("footer")
            .show_separator_line(false)
            .frame(
                egui::Frame::none()
                    .fill(theme::BG_BASE)
                    .inner_margin(egui::Margin { left: 18.0, right: 18.0, top: 8.0, bottom: 16.0 }),
            )
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    if ui
                        .add(
                            egui::Button::new(tr(vi, "Open Data Folder", "Mở thư mục dữ liệu"))
                                .fill(egui::Color32::from_rgb(26, 31, 43))
                                .rounding(9.0)
                                .min_size(egui::vec2(150.0, 34.0)),
                        )
                        .clicked()
                    {
                        open_data_folder();
                        if let Ok(mut st) = self.shared.lock() {
                            st.log(LogLevel::Info, "UI", format!("Opened data folder: {}", app_data_dir().display()));
                        }
                    }
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        ui.label(
                            egui::RichText::new(tr(vi, "Close (X) hides to system tray", "Bấm X để thu gọn chạy nền"))
                                .size(11.0)
                                .color(theme::TEXT_DIM),
                        );
                    });
                });
            });
    }

    pub(super) fn render_header(
        &mut self,
        ui: &mut egui::Ui,
        snap: &UiSnapshot,
        diag: Option<&crate::diagnose::Diagnosis>,
        cfg: &mut LauncherConfig,
        cfg_changed: &mut bool,
    ) {
        let vi = snap.vi;
        let problem = diag.filter(|d| d.level == crate::diagnose::DiagLevel::Error);
        ui.horizontal(|ui| {
            draw_app_logo(ui);
            ui.add_space(10.0);
            ui.vertical(|ui| {
                ui.horizontal(|ui| {
                    ui.label(egui::RichText::new("NoLineLimit").size(19.0).strong().color(theme::TEXT_PRIMARY));
                    ui.add_space(4.0);
                    let has_upd = snap.upd_info.as_ref().is_some_and(|u| u.update_available);
                    let ver_btn = egui::Button::new(
                        egui::RichText::new(concat!("v", env!("CARGO_PKG_VERSION")))
                            .size(10.5)
                            .color(if has_upd { theme::ACCENT_LIGHT } else { theme::TEXT_MUTED }),
                    )
                    .fill(egui::Color32::from_rgb(30, 36, 51))
                    .rounding(99.0);
                    if ui.add(ver_btn).on_hover_text(tr(vi, "View Changelog & Updates", "Xem Changelog & Cập nhật")).clicked() {
                        self.show_changelog = true;
                        if snap.upd_info.is_none() && !snap.upd_checking {
                            spawn_check_updates(Arc::clone(&self.shared), true);
                        }
                    }
                });
                ui.label(
                    egui::RichText::new(tr(vi, "Unlimited Drawing Overlay", "Công cụ vẽ không giới hạn"))
                        .size(11.5)
                        .color(theme::TEXT_MUTED),
                );
            });

            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                let lang_btn = egui::Button::new(egui::RichText::new(if vi { "VI" } else { "EN" }).size(11.5).strong())
                    .fill(theme::BG_ELEVATED)
                    .rounding(8.0)
                    .min_size(egui::vec2(32.0, 28.0));
                if ui.add(lang_btn).clicked() {
                    cfg.language = if vi { "en".to_string() } else { "vi".to_string() };
                    *cfg_changed = true;
                }

                let (status_txt, status_col) = if problem.is_some() {
                    (tr(vi, "Needs attention", "Cần xử lý").to_string(), theme::DANGER)
                } else if snap.count > 0 {
                    (format!("{} ({})", tr(vi, "Active", "Đang chạy"), snap.count), theme::SUCCESS)
                } else if snap.cdp_ok {
                    (tr(vi, "Debug Ready", "Debug sẵn sàng").to_string(), egui::Color32::from_rgb(59, 130, 246))
                } else {
                    (tr(vi, "Waiting", "Đang chờ").to_string(), theme::WARN)
                };
                egui::Frame::none()
                    .fill(egui::Color32::from_rgb(19, 25, 40))
                    .stroke(egui::Stroke::new(1.0_f32, egui::Color32::from_rgba_unmultiplied(status_col.r(), status_col.g(), status_col.b(), 140)))
                    .rounding(99.0)
                    .inner_margin(egui::Margin::symmetric(11.0, 5.0))
                    .show(ui, |ui| {
                        ui.horizontal(|ui| {
                            ui.label(egui::RichText::new(status_txt).size(11.5).strong().color(status_col));
                            let (dot_r, _) = ui.allocate_exact_size(egui::vec2(7.0, 7.0), egui::Sense::hover());
                            ui.painter().circle_filled(dot_r.center(), 3.5, status_col);
                        });
                    });
            });
        });
    }

    pub(super) fn render_update_banner(&mut self, ui: &mut egui::Ui, snap: &UiSnapshot) {
        let vi = snap.vi;
        let upd_downloading = snap.upd_downloading;
        let upd_progress = snap.upd_progress;
        let upd_err = &snap.upd_err;
        let Some(ref info) = snap.upd_info else {
            return;
        };
        if !info.update_available {
            return;
        }
        let ready = snap
            .upd_ready
            .as_ref()
            .is_some_and(|r| r.tag == info.tag_name && r.stamp == info.asset_stamp);
        egui::Frame::none()
            .fill(egui::Color32::from_rgb(20, 33, 61))
            .stroke(egui::Stroke::new(1.0_f32, if snap.dev_run { theme::BORDER } else { theme::ACCENT }))
            .rounding(11.0)
            .inner_margin(11.0)
            .show(ui, |ui| {
                ui.horizontal(|ui| {
                    ui.vertical(|ui| {
                        let sha_suffix = if info.release_sha.is_empty() {
                            String::new()
                        } else {
                            format!(" · #{}", info.release_sha)
                        };
                        let banner_title = if snap.dev_run {
                            format!("{} {}", tr(vi, "Newer release:", "Đã có bản phát hành mới:"), info.tag_name)
                        } else if ready {
                            format!("{} {}", tr(vi, "Downloaded:", "Đã tải xong:"), info.tag_name)
                        } else if info.is_push_update {
                            format!("{} ({}{})", tr(vi, "Push update ready:", "Có bản cập nhật mới (Push):"), info.tag_name, sha_suffix)
                        } else {
                            format!("{} {}{}", tr(vi, "Update ready:", "Có bản cập nhật mới:"), info.tag_name, sha_suffix)
                        };
                        ui.label(
                            egui::RichText::new(banner_title)
                                .size(12.5)
                                .strong()
                                .color(if info.is_push_update { egui::Color32::from_rgb(125, 211, 252) } else { egui::Color32::from_rgb(147, 197, 253) }),
                        );
                        let sub = if snap.dev_run {
                            Some(tr(vi, "Dev run: nothing is installed here.", "Bản chạy từ mã nguồn: không tự cài ở đây."))
                        } else if ready {
                            Some(tr(vi, "Installs by itself while in the tray, or now.", "Tự cài khi chạy nền, hoặc cài ngay."))
                        } else if upd_downloading && snap.cfg.auto_update {
                            Some(tr(vi, "Downloading in the background...", "Đang tải nền..."))
                        } else {
                            None
                        };
                        if let Some(sub) = sub {
                            ui.label(egui::RichText::new(sub).size(10.5).color(theme::TEXT_MUTED));
                        }
                        if let Some(ref bsha) = info.building_sha {
                            ui.label(
                                egui::RichText::new(format!(
                                    "{} #{}",
                                    tr(vi, "GitHub CI is building newer push", "GitHub đang build bản mới"),
                                    bsha
                                ))
                                .size(10.5)
                                .color(theme::WARNING),
                            );
                        }
                        if let Some(ref err) = upd_err {
                            ui.label(egui::RichText::new(err).size(11.0).color(theme::DANGER));
                        }
                    });
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        if !snap.dev_run {
                            let upd_label = if upd_downloading {
                                let pct = upd_progress.map(|p| (p * 100.0).round() as u32).unwrap_or(0);
                                if info.release_sha.is_empty() {
                                    format!("{} {}%", tr(vi, "Updating", "Đang tải"), pct)
                                } else {
                                    format!("{} #{} ({}%)", tr(vi, "Updating", "Đang tải"), info.release_sha, pct)
                                }
                            } else if ready {
                                tr(vi, "Install now", "Cài ngay").to_string()
                            } else {
                                tr(vi, "Update & Restart", "Cập nhật ngay").to_string()
                            };
                            let upd_btn = egui::Button::new(egui::RichText::new(upd_label).size(11.5).color(egui::Color32::WHITE).strong())
                                .fill(theme::ACCENT)
                                .rounding(7.0);
                            if ui.add_enabled(!upd_downloading && !info.asset_url.is_empty(), upd_btn).clicked() {
                                spawn_apply_update(Arc::clone(&self.shared), info.asset_url.clone(), info.asset_stamp.clone());
                            }
                        }
                        let see_btn = egui::Button::new(
                            egui::RichText::new(tr(vi, "Changelog", "Xem thay đổi"))
                                .size(11.5)
                                .color(theme::TEXT_SECONDARY),
                        )
                        .fill(egui::Color32::from_rgb(30, 41, 59))
                        .rounding(7.0);
                        if ui.add(see_btn).clicked() {
                            self.show_changelog = true;
                        }
                    });
                });
                if upd_downloading && !snap.dev_run {
                    ui.add_space(7.0);
                    let pct = upd_progress.unwrap_or(0.0).clamp(0.0, 1.0);
                    ui.add(
                        egui::ProgressBar::new(pct)
                            .desired_height(4.0)
                            .fill(theme::ACCENT_LIGHT),
                    );
                }
            });
        ui.add_space(10.0);
    }

    pub(super) fn render_status_tiles(&mut self, ui: &mut egui::Ui, vi: bool, snap: &UiSnapshot, cfg: &LauncherConfig) {
        let (tv_txt, tv_col) = if snap.count > 0 {
            (format!("{} {}", snap.count, tr(vi, "connected", "đã kết nối")), theme::SUCCESS_BRIGHT)
        } else if snap.cdp_ok {
            (tr(vi, "Debug ready", "Debug sẵn sàng").to_string(), theme::ACCENT_LIGHT)
        } else {
            (tr(vi, "Not running", "Chưa chạy").to_string(), theme::WARN)
        };
        let addons = super::features_panel::enabled_count(&cfg.features);
        let backup_txt = if !cfg.features.auto_backup {
            tr(vi, "Off", "Tắt").to_string()
        } else if cfg.backup_on_change {
            tr(vi, "Every change", "Mỗi thay đổi").to_string()
        } else {
            format!("{} {}{}", tr(vi, "Every", "Mỗi"), cfg.backup_every_hours, tr(vi, "h", " giờ"))
        };
        ui.horizontal(|ui| {
            ui.spacing_mut().item_spacing.x = 8.0;
            let w = (ui.available_width() - 16.0) / 3.0;
            theme::stat_tile(ui, w, "TradingView", &tv_txt, tv_col);
            theme::stat_tile(
                ui,
                w,
                tr(vi, "Add-ons", "Mở rộng"),
                &if addons == 0 { tr(vi, "All off", "Đang tắt hết").to_string() } else { format!("{addons} {}", tr(vi, "on", "đang bật")) },
                if addons == 0 { theme::TEXT_MUTED } else { theme::ACCENT_LIGHT },
            );
            theme::stat_tile(ui, w, tr(vi, "Backup", "Sao lưu"), &backup_txt, if cfg.features.auto_backup { theme::SUCCESS_BRIGHT } else { theme::TEXT_MUTED });
        });
    }

    pub(super) fn render_notice_card(ui: &mut egui::Ui, vi: bool) {
        card_frame().inner_margin(13.0).show(ui, |ui| {
            ui.horizontal(|ui| {
                let (ico_r, _) = ui.allocate_exact_size(egui::vec2(20.0, 20.0), egui::Sense::hover());
                ui.painter().circle_filled(ico_r.center(), 9.5, egui::Color32::from_rgb(14, 165, 233));
                ui.painter().text(
                    ico_r.center(),
                    egui::Align2::CENTER_CENTER,
                    "i",
                    egui::FontId::proportional(12.5),
                    theme::BG_BASE,
                );
                ui.add_space(8.0);
                ui.vertical(|ui| {
                    ui.label(
                        egui::RichText::new(tr(vi, "Before Injecting", "Lưu ý trước khi inject"))
                            .size(13.0)
                            .strong()
                            .color(egui::Color32::from_rgb(56, 189, 248)),
                    );
                    ui.add_space(2.0);
                    ui.label(
                        egui::RichText::new(tr(
                            vi,
                            "NoLineLimit automatically detects and restarts TradingView into Debug Mode whenever needed, even if you close and reopen TradingView later. Minimize to the tray and forget it.",
                            "NoLineLimit tự động phát hiện và khởi động lại TradingView sang chế độ Debug khi cần, kể cả khi bạn tắt rồi mở lại TradingView. Chỉ cần mở 1 lần và thu nhỏ xuống khay hệ thống.",
                        ))
                        .size(11.5)
                        .color(theme::TEXT_BODY),
                    );
                });
            });
        });
    }

    pub(super) fn render_launch_button(&self, ui: &mut egui::Ui, vi: bool, cdp_ok: bool, is_launching: bool, cdp_port: u16) {
        let avail_w = ui.available_width();
        let gap = 8.0;
        let app_w = ((avail_w - gap) * 0.62).max(120.0);
        let web_w = (avail_w - gap - app_w).max(90.0);
        let (btn_text, btn_fill, btn_fg) = if is_launching {
            (
                tr(vi, "Starting App...", "Đang khởi động App..."),
                egui::Color32::from_rgb(30, 41, 59),
                theme::TEXT_MUTED,
            )
        } else if cdp_ok {
            (
                tr(vi, "Restart App", "Khởi động lại App"),
                egui::Color32::from_rgb(26, 31, 43),
                egui::Color32::from_rgb(226, 232, 240),
            )
        } else {
            (
                tr(vi, "Open App", "Mở App"),
                theme::ACCENT,
                egui::Color32::WHITE,
            )
        };
        ui.horizontal(|ui| {
            ui.spacing_mut().item_spacing.x = gap;
            let smart_btn = egui::Button::new(egui::RichText::new(btn_text).size(13.0).color(btn_fg).strong())
                .fill(btn_fill)
                .rounding(9.0)
                .min_size(egui::vec2(app_w, 38.0));
            if ui.add_enabled(!is_launching, smart_btn).clicked() {
                let need_restart = cdp_ok || is_tradingview_process_running();
                spawn_launch_tradingview(
                    Arc::clone(&self.shared),
                    cdp_port,
                    need_restart,
                    if need_restart { "Restarted" } else { "Launched" },
                );
            }
            let web_btn = egui::Button::new(
                egui::RichText::new(tr(vi, "Open Web", "Mở Web"))
                    .size(13.0)
                    .color(egui::Color32::from_rgb(226, 232, 240))
                    .strong(),
            )
            .fill(egui::Color32::from_rgb(26, 31, 43))
            .stroke(egui::Stroke::new(1.0_f32, egui::Color32::from_rgb(51, 65, 85)))
            .rounding(9.0)
            .min_size(egui::vec2(web_w, 38.0));
            if ui.add(web_btn).clicked() {
                spawn_open_tradingview_web(Arc::clone(&self.shared), cdp_port);
            }
        });
    }

    pub(super) fn render_settings_card(&mut self, ctx: &egui::Context, ui: &mut egui::Ui, vi: bool, cfg: &mut LauncherConfig, cfg_changed: &mut bool) {
        card_frame().inner_margin(14.0).show(ui, |ui| {
            ui.label(egui::RichText::new(tr(vi, "Settings", "Cài đặt")).size(12.5).strong().color(theme::TEXT_PRIMARY));
            ui.add_space(10.0);
            if toggle_row(ui, &mut cfg.auto_inject, tr(vi, "Auto-inject whenever TradingView opens", "Tự động inject mỗi khi bật TradingView")) {
                *cfg_changed = true;
            }
            ui.add_space(7.0);
            if toggle_row(ui, &mut cfg.auto_launch_tv, tr(vi, "Auto-launch TradingView in Debug Mode on startup", "Tự mở TradingView chế độ Debug khi bật app")) {
                *cfg_changed = true;
            }
            ui.add_space(7.0);
            if toggle_row(ui, &mut cfg.auto_launch_tv_on_os_boot, tr(vi, "Also auto-launch TradingView on OS reboot", "Tự mở luôn TradingView khi khởi động lại máy")) {
                *cfg_changed = true;
            }
            ui.add_space(7.0);
            if toggle_row(ui, &mut cfg.auto_start_os, tr(vi, "Start NoLineLimit automatically with OS", "Tự khởi động NoLineLimit cùng hệ điều hành")) {
                let res = set_os_autostart(cfg.auto_start_os);
                if let Ok(mut st) = self.shared.lock() {
                    match res {
                        Ok(()) => st.log(
                            if cfg.auto_start_os { LogLevel::Success } else { LogLevel::Warn },
                            "CFG",
                            if cfg.auto_start_os { "OS autostart enabled" } else { "OS autostart disabled" },
                        ),
                        Err(e) => st.log(LogLevel::Error, "CFG", format!("Autostart error: {e}")),
                    }
                }
                *cfg_changed = true;
            }
            ui.add_space(7.0);
            if toggle_row(
                ui,
                &mut cfg.auto_update,
                tr(vi, "Update automatically from GitHub Releases", "Tự động cập nhật từ GitHub Releases"),
            ) {
                *cfg_changed = true;
            }
            let upd_note = if crate::build_env::is_dev() {
                tr(
                    vi,
                    "Running from source (cargo / run.bat): new releases are only shown, never installed.",
                    "Đang chạy từ mã nguồn (cargo / run.bat): chỉ hiện bản mới, không bao giờ tự cài.",
                )
            } else if cfg.auto_update {
                tr(
                    vi,
                    "Checks every few hours, downloads in the background and installs while NoLineLimit runs in the tray.",
                    "Kiểm tra vài giờ một lần, tải nền và tự cài khi NoLineLimit chạy nền.",
                )
            } else {
                tr(vi, "You get a notification and install from the banner.", "Bạn nhận thông báo và tự bấm cập nhật trên thanh báo.")
            };
            ui.add(egui::Label::new(egui::RichText::new(upd_note).size(10.5).color(theme::TEXT_DIM)).wrap());
            ui.add_space(10.0);
            ui.separator();
            ui.add_space(8.0);
            ui.horizontal(|ui| {
                ui.label(egui::RichText::new(tr(vi, "CDP Debug Port", "Cổng Debug CDP")).color(theme::TEXT_SECONDARY));
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    let resp = ui.add(egui::TextEdit::singleline(&mut self.port_buf).desired_width(64.0));
                    if resp.changed() {
                        if let Ok(p) = self.port_buf.trim().parse::<u16>() {
                            if p > 0 {
                                cfg.cdp_port = p;
                                *cfg_changed = true;
                            }
                        }
                    }
                });
            });
            ui.add_space(6.0);
            ui.horizontal(|ui| {
                ui.label(egui::RichText::new(tr(vi, "TradingView Path", "Đường dẫn TradingView")).color(theme::TEXT_SECONDARY));
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    let browse_btn = egui::Button::new(
                        egui::RichText::new(tr(vi, "Browse...", "Chọn..."))
                            .size(11.5)
                            .color(egui::Color32::from_rgb(226, 232, 240)),
                    )
                    .fill(egui::Color32::from_rgb(30, 36, 51))
                    .rounding(6.0);
                    if ui.add(browse_btn).clicked() {
                        let slot = Arc::clone(&self.picked_path);
                        let ctx_clone = ctx.clone();
                        std::thread::spawn(move || {
                            if let Some(p) = pick_tradingview_file() {
                                if let Ok(mut g) = slot.lock() {
                                    *g = Some(p);
                                }
                                ctx_clone.request_repaint();
                            }
                        });
                    }
                    let path_w = (ui.available_width() - 6.0).max(90.0);
                    let resp = ui.add(
                        egui::TextEdit::singleline(&mut self.tv_path_buf)
                            .desired_width(path_w)
                            .hint_text(tr(vi, "Auto-detect", "Tự động tìm")),
                    );
                    if resp.changed() {
                        cfg.custom_tv_path = self.tv_path_buf.trim().to_string();
                        *cfg_changed = true;
                    }
                });
            });
            ui.add_space(10.0);
            ui.separator();
            ui.add_space(8.0);
            self.render_shortcut_settings(ctx, ui, vi);
        });
    }

    pub(super) fn render_activity_card(&mut self, ctx: &egui::Context, ui: &mut egui::Ui, vi: bool, logs: &[LogEntry]) {
        let query = self.log_search.trim().to_lowercase();
        let filtered: Vec<&LogEntry> = logs
            .iter()
            .filter(|e| {
                if !self.show_debug_logs && e.level == LogLevel::Debug {
                    return false;
                }
                if self.log_only_issues && !matches!(e.level, LogLevel::Warn | LogLevel::Error) {
                    return false;
                }
                if !query.is_empty() {
                    let hay_msg = e.message.to_lowercase();
                    let hay_tag = e.tag.to_lowercase();
                    if !hay_msg.contains(&query) && !hay_tag.contains(&query) {
                        return false;
                    }
                }
                true
            })
            .collect();

        card_frame().inner_margin(12.0).show(ui, |ui| {
            ui.horizontal(|ui| {
                ui.label(
                    egui::RichText::new(format!("{} ({})", tr(vi, "Activity", "Nhật ký"), filtered.len()))
                        .size(12.0)
                        .strong()
                        .color(theme::TEXT_PRIMARY),
                );
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    let is_copied = self.copied_until.is_some_and(|until| std::time::Instant::now() < until);
                    let copy_label = if is_copied {
                        tr(vi, "Copied!", "Đã chép!")
                    } else {
                        tr(vi, "Copy", "Sao chép")
                    };
                    let copy_btn = egui::Button::new(
                        egui::RichText::new(copy_label)
                            .size(10.5)
                            .color(if is_copied { theme::SUCCESS_BRIGHT } else { theme::TEXT_MUTED }),
                    )
                    .fill(theme::BG_ELEVATED)
                    .rounding(6.0);
                    if ui.add(copy_btn).clicked() {
                        let text: Vec<String> = filtered.iter().map(|e| e.format_line()).collect();
                        ctx.copy_text(text.join("\n"));
                        self.copied_until = Some(std::time::Instant::now() + Duration::from_millis(1500));
                        ctx.request_repaint_after(Duration::from_millis(1550));
                    }
                    let clear_btn = egui::Button::new(
                        egui::RichText::new(tr(vi, "Clear", "Xóa"))
                            .size(10.5)
                            .color(theme::TEXT_MUTED),
                    )
                    .fill(theme::BG_ELEVATED)
                    .rounding(6.0);
                    if !logs.is_empty() && ui.add(clear_btn).clicked() {
                        if let Ok(mut st) = self.shared.lock() {
                            st.clear_logs();
                        }
                    }
                    let issues_btn = egui::Button::new(
                        egui::RichText::new(tr(vi, "Warn/Err", "Cảnh báo"))
                            .size(10.5)
                            .color(if self.log_only_issues { theme::WARN } else { theme::TEXT_DIM }),
                    )
                    .fill(if self.log_only_issues { egui::Color32::from_rgb(45, 34, 18) } else { theme::BG_ELEVATED })
                    .rounding(6.0);
                    if ui.add(issues_btn).clicked() {
                        self.log_only_issues = !self.log_only_issues;
                    }
                    let dbg_btn = egui::Button::new(
                        egui::RichText::new("Debug")
                            .size(10.5)
                            .color(if self.show_debug_logs { theme::ACCENT_LIGHT } else { theme::TEXT_DIM }),
                    )
                    .fill(if self.show_debug_logs { egui::Color32::from_rgb(20, 33, 61) } else { theme::BG_ELEVATED })
                    .rounding(6.0);
                    if ui.add(dbg_btn).clicked() {
                        self.show_debug_logs = !self.show_debug_logs;
                    }
                });
            });
            ui.add_space(5.0);
            ui.add(
                egui::TextEdit::singleline(&mut self.log_search)
                    .desired_width(ui.available_width())
                    .hint_text(tr(vi, "Filter by tag or message...", "Lọc theo thẻ hoặc nội dung...")),
            );
            ui.add_space(5.0);
            egui::Frame::none()
                .fill(theme::BG_INSET)
                .rounding(8.0)
                .inner_margin(9.0)
                .show(ui, |ui| {
                    let log_h = ui.available_height().max(130.0);
                    egui::ScrollArea::vertical()
                        .min_scrolled_height(log_h)
                        .max_height(log_h)
                        .auto_shrink([false, false])
                        .stick_to_bottom(true)
                        .show(ui, |ui| {
                            ui.set_max_width(ui.available_width());
                            if filtered.is_empty() {
                                ui.label(
                                    egui::RichText::new(if logs.is_empty() {
                                        tr(vi, "Waiting for TradingView...", "Đang chờ kết nối TradingView...")
                                    } else {
                                        tr(vi, "No matching log entries.", "Không có dòng nhật ký phù hợp.")
                                    })
                                    .size(11.5)
                                    .color(theme::TEXT_DIM),
                                );
                            } else {
                                for entry in filtered {
                                    ui.horizontal_top(|ui| {
                                        let (dr, _) = ui.allocate_exact_size(egui::vec2(6.0, 14.0), egui::Sense::hover());
                                        ui.painter().circle_filled(dr.center(), 2.4, log_level_color(entry.level));
                                        ui.label(
                                            egui::RichText::new(&entry.time)
                                                .size(10.0)
                                                .monospace()
                                                .color(theme::TEXT_DIM),
                                        );
                                        ui.label(
                                            egui::RichText::new(format!("[{}]", entry.tag))
                                                .size(10.0)
                                                .monospace()
                                                .color(log_level_color(entry.level)),
                                        );
                                        ui.add(
                                            egui::Label::new(
                                                egui::RichText::new(&entry.message)
                                                    .size(11.0)
                                                    .color(if entry.level == LogLevel::Debug { theme::TEXT_MUTED } else { theme::TEXT_BODY }),
                                            )
                                            .wrap(),
                                        );
                                    });
                                }
                            }
                        });
                });
        });
    }
}
