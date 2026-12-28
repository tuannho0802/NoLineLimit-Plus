//! Home tab: "why is the overlay not running?" card, and the install location / uninstall card.

use super::theme::{self, card_frame};
use super::{NoLineLimitApp, UiSnapshot};
use crate::config::{app_data_dir, LauncherConfig};
use crate::diagnose::{self, DiagAction, DiagInput, DiagLevel, Diagnosis};
use crate::i18n::tr;
use crate::launcher::spawn_launch_tradingview;
use crate::state::LogLevel;
use eframe::egui;
use std::sync::Arc;

impl UiSnapshot {
    pub fn diag_input(&self) -> DiagInput<'_> {
        DiagInput {
            tv_running: self.tv_running,
            cdp_ok: self.cdp_ok,
            unreachable_secs: self.unreachable_secs,
            launching: self.is_launching,
            auto_inject: self.cfg.auto_inject,
            port: self.cfg.cdp_port,
            probe: &self.probe,
            pages: &self.pages,
            our_build: crate::cdp::overlay_build(),
            other_connected: self.count.saturating_sub(self.pages.len()),
        }
    }

    pub fn diagnosis(&self) -> Option<Diagnosis> {
        diagnose::diagnose(&self.diag_input(), self.vi)
    }
}

fn action_label(vi: bool, a: DiagAction) -> &'static str {
    match a {
        DiagAction::RestartTv => tr(vi, "Restart TradingView (Debug)", "Khởi động lại TradingView (Debug)"),
        DiagAction::ReloadPages => tr(vi, "Reload chart", "Tải lại biểu đồ"),
        DiagAction::EnableAutoInject => tr(vi, "Turn on auto-inject", "Bật tự động inject"),
        DiagAction::UseOtherPort => tr(vi, "Use port 9333", "Dùng cổng 9333"),
        DiagAction::CopyReport => tr(vi, "Copy report", "Sao chép báo cáo"),
        DiagAction::OpenLog => tr(vi, "Open log", "Mở nhật ký"),
    }
}

impl NoLineLimitApp {
    pub(super) fn render_diag_card(
        &mut self,
        ui: &mut egui::Ui,
        snap: &UiSnapshot,
        diag: &Diagnosis,
        cfg: &mut LauncherConfig,
        cfg_changed: &mut bool,
    ) {
        let vi = snap.vi;
        let col = match diag.level {
            DiagLevel::Error => theme::DANGER,
            DiagLevel::Warn => theme::WARN,
            DiagLevel::Info => theme::ACCENT_LIGHT,
        };
        egui::Frame::none()
            .fill(egui::Color32::from_rgba_unmultiplied(col.r(), col.g(), col.b(), 18))
            .stroke(egui::Stroke::new(1.0_f32, egui::Color32::from_rgba_unmultiplied(col.r(), col.g(), col.b(), 150)))
            .rounding(11.0)
            .inner_margin(13.0)
            .show(ui, |ui| {
                ui.set_width(ui.available_width());
                ui.horizontal(|ui| {
                    let (r, _) = ui.allocate_exact_size(egui::vec2(20.0, 20.0), egui::Sense::hover());
                    ui.painter().circle_filled(r.center(), 9.5, col);
                    ui.painter().text(r.center(), egui::Align2::CENTER_CENTER, "!", egui::FontId::proportional(13.0), theme::BG_BASE);
                    ui.add_space(6.0);
                    ui.label(egui::RichText::new(&diag.title).size(13.5).strong().color(col));
                });
                ui.add_space(4.0);
                ui.label(egui::RichText::new(&diag.detail).size(11.5).color(theme::TEXT_BODY));
                ui.add_space(6.0);
                ui.label(egui::RichText::new(tr(vi, "How to fix", "Cách khắc phục")).size(11.5).strong().color(theme::TEXT_SECONDARY));
                for (n, step) in diag.steps.iter().enumerate() {
                    ui.horizontal_wrapped(|ui| {
                        ui.label(egui::RichText::new(format!("{}.", n + 1)).size(11.5).strong().color(col));
                        ui.label(egui::RichText::new(step).size(11.5).color(theme::TEXT_BODY));
                    });
                }
                ui.add_space(8.0);
                ui.horizontal_wrapped(|ui| {
                    for (k, a) in diag.actions.iter().enumerate() {
                        let resp = theme::chip_button(ui, action_label(vi, *a), if k == 0 { 1 } else { 0 });
                        if resp.clicked() {
                            self.run_diag_action(ui.ctx(), snap, *a, diag, cfg, cfg_changed);
                        }
                    }
                    if self.copied_until.is_some_and(|t| t > std::time::Instant::now()) {
                        ui.label(egui::RichText::new(tr(vi, "Copied", "Đã chép")).size(11.0).color(theme::SUCCESS_BRIGHT));
                    }
                });
            });
    }

    fn run_diag_action(
        &mut self,
        ctx: &egui::Context,
        snap: &UiSnapshot,
        a: DiagAction,
        diag: &Diagnosis,
        cfg: &mut LauncherConfig,
        cfg_changed: &mut bool,
    ) {
        match a {
            DiagAction::RestartTv => {
                spawn_launch_tradingview(Arc::clone(&self.shared), cfg.cdp_port, true, "Restarted");
            }
            DiagAction::ReloadPages => {
                if let Ok(mut st) = self.shared.lock() {
                    st.reload_seq += 1;
                    st.log(LogLevel::Info, "UI", "Reloading TradingView pages");
                }
            }
            DiagAction::EnableAutoInject => {
                cfg.auto_inject = true;
                *cfg_changed = true;
            }
            DiagAction::UseOtherPort => {
                let new_port = if cfg.cdp_port == 9333 { 9444 } else { 9333 };
                cfg.cdp_port = new_port;
                self.port_buf = new_port.to_string();
                *cfg_changed = true;
                spawn_launch_tradingview(Arc::clone(&self.shared), new_port, true, "Restarted");
            }
            DiagAction::CopyReport => {
                ctx.copy_text(diagnose::report(&snap.diag_input(), Some(diag)));
                self.copied_until = Some(std::time::Instant::now() + std::time::Duration::from_secs(2));
            }
            DiagAction::OpenLog => {
                let path = crate::state::debug_log_path();
                if let Some(dir) = path.parent() {
                    crate::platform::open_folder(dir);
                }
            }
        }
    }

    /// Where NoLineLimit is installed, with buttons to open the folder and to uninstall.
    pub(super) fn render_install_card(&mut self, ui: &mut egui::Ui, vi: bool) {
        let exe = std::env::current_exe().ok();
        let exe_txt = exe.as_ref().map(|p| p.display().to_string()).unwrap_or_default();
        card_frame().inner_margin(14.0).show(ui, |ui| {
            ui.set_width(ui.available_width());
            ui.label(egui::RichText::new(tr(vi, "Install location", "Vị trí cài đặt")).size(12.5).strong().color(theme::TEXT_PRIMARY));
            ui.add_space(4.0);
            ui.label(egui::RichText::new(&exe_txt).size(11.0).monospace().color(theme::TEXT_MUTED));
            ui.label(
                egui::RichText::new(format!("{} {}", tr(vi, "Data (drawings, backups, logs):", "Dữ liệu (hình vẽ, sao lưu, nhật ký):"), app_data_dir().display()))
                    .size(11.0)
                    .color(theme::TEXT_DIM),
            );
            ui.add_space(8.0);
            ui.horizontal_wrapped(|ui| {
                if theme::chip_button(ui, tr(vi, "Open install folder", "Mở thư mục cài đặt"), 0).clicked() {
                    if let Some(p) = &exe {
                        crate::platform::reveal_in_folder(p);
                    }
                }
                if theme::chip_button(ui, tr(vi, "Uninstall…", "Gỡ cài đặt…"), 2).clicked() {
                    self.uninstall_open = true;
                    self.uninstall_delete_data = false;
                }
            });
            if self.uninstall_open {
                ui.add_space(10.0);
                egui::Frame::none()
                    .fill(egui::Color32::from_rgb(40, 20, 24))
                    .stroke(egui::Stroke::new(1.0_f32, egui::Color32::from_rgb(110, 40, 48)))
                    .rounding(9.0)
                    .inner_margin(11.0)
                    .show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        ui.label(egui::RichText::new(tr(vi, "Uninstall NoLineLimit?", "Gỡ cài đặt NoLineLimit?")).size(12.5).strong().color(theme::DANGER));
                        ui.add_space(4.0);
                        for line in [
                            tr(vi, "• Turns off start with Windows / login.", "• Tắt khởi động cùng hệ điều hành."),
                            tr(vi, "• Quits NoLineLimit and deletes its program file.", "• Thoát NoLineLimit và xoá file chương trình."),
                            tr(
                                vi,
                                "• Removes the Desktop and menu shortcuts it made (unpin a taskbar / Dock icon yourself).",
                                "• Xoá các lối tắt Desktop và menu do nó tạo (icon đã ghim taskbar / Dock thì bạn tự bỏ ghim).",
                            ),
                            tr(vi, "• TradingView itself is not touched.", "• Không đụng tới TradingView."),
                        ] {
                            ui.label(egui::RichText::new(line).size(11.5).color(theme::TEXT_BODY));
                        }
                        ui.add_space(4.0);
                        ui.checkbox(
                            &mut self.uninstall_delete_data,
                            egui::RichText::new(tr(
                                vi,
                                "Also delete my data (drawings, backups, logs) — cannot be undone",
                                "Xoá luôn dữ liệu (hình vẽ, sao lưu, nhật ký) — không khôi phục được",
                            ))
                            .size(11.5)
                            .color(theme::TEXT_SECONDARY),
                        );
                        if crate::platform::is_dev_build() {
                            ui.label(
                                egui::RichText::new(tr(
                                    vi,
                                    "Running from a local build (cargo run): the program file is kept.",
                                    "Đang chạy bản build local (cargo run): file chương trình được giữ lại.",
                                ))
                                .size(11.0)
                                .color(theme::WARN),
                            );
                        }
                        ui.add_space(8.0);
                        ui.horizontal(|ui| {
                            if theme::chip_button(ui, tr(vi, "Uninstall and quit", "Gỡ và thoát"), 2).clicked() {
                                let delete_data = self.uninstall_delete_data;
                                let res = crate::platform::uninstall_self(delete_data);
                                if let Ok(mut st) = self.shared.lock() {
                                    match &res {
                                        Ok(msg) => st.log(LogLevel::Success, "APP", msg.clone()),
                                        Err(e) => st.log(LogLevel::Error, "APP", format!("Uninstall failed: {e}")),
                                    }
                                }
                                if res.is_ok() {
                                    std::process::exit(0);
                                }
                            }
                            if theme::chip_button(ui, tr(vi, "Cancel", "Huỷ"), 0).clicked() {
                                self.uninstall_open = false;
                            }
                        });
                    });
            }
        });
    }
}
