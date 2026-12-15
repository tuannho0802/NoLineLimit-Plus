//! "Add-on features" card: every optional feature is OFF by default and can only be
//! switched on here (not from the overlay inside TradingView).

use super::theme::{self, card_frame, draw_chevron_button, toggle_row};
use super::NoLineLimitApp;
use crate::backup;
use crate::config::{FeatureFlags, LauncherConfig};
use crate::i18n::tr;
use crate::state::LogLevel;
use eframe::egui;
use std::sync::Arc;

struct Item {
    en: &'static str,
    vi: &'static str,
    get: fn(&mut FeatureFlags) -> &mut bool,
}

fn groups() -> Vec<(&'static str, &'static str, Vec<Item>)> {
    vec![
        (
            "Alerts & time",
            "Cảnh báo & thời gian",
            vec![
                Item { en: "Multi-symbol alerts (watch list, catch-up, advanced options)", vi: "Cảnh báo đa mã (bảng theo dõi, bắt kịp, tùy chọn nâng cao)", get: |f| &mut f.alerts_multi },
                Item { en: "Background prices for crypto alerts (Binance)", vi: "Giá nền cho cảnh báo crypto (Binance)", get: |f| &mut f.background_prices },
                Item { en: "Candle & session countdown clocks", vi: "Đồng hồ đếm ngược nến và phiên", get: |f| &mut f.countdown },
                Item { en: "Daily Telegram report", vi: "Báo cáo cuối ngày qua Telegram", get: |f| &mut f.daily_report },
            ],
        ),
        (
            "Risk & journal",
            "Rủi ro & nhật ký",
            vec![
                Item { en: "Prop firm risk control", vi: "Kiểm soát rủi ro prop firm", get: |f| &mut f.prop_risk },
                Item { en: "Trade journal statistics", vi: "Thống kê nhật ký giao dịch", get: |f| &mut f.journal_stats },
                Item { en: "Trade plan board", vi: "Bảng kế hoạch lệnh", get: |f| &mut f.trade_board },
                Item { en: "Replay practice journal", vi: "Nhật ký luyện tập replay", get: |f| &mut f.replay_practice },
            ],
        ),
        (
            "Drawing tools",
            "Công cụ vẽ",
            vec![
                Item { en: "Auto FVG / Order Blocks", vi: "FVG / Order Block tự động", get: |f| &mut f.fvg_ob },
                Item { en: "Advanced measure (pips, money, ATR)", vi: "Thước đo nâng cao (pip, tiền, ATR)", get: |f| &mut f.measure_plus },
                Item { en: "Multi-timeframe drawing rules", vi: "Quy tắc hình vẽ đa khung", get: |f| &mut f.mtf },
                Item { en: "Layers & clean-chart mode", vi: "Lớp hình vẽ & chế độ chart sạch", get: |f| &mut f.layers },
                Item { en: "One-key setup templates", vi: "Mẫu setup một chạm", get: |f| &mut f.setup_templates },
                Item { en: "Named color palette", vi: "Bảng màu có tên", get: |f| &mut f.color_palette },
                Item { en: "Shortcut cheat sheet (Ctrl+/)", vi: "Bảng phím tắt nổi (Ctrl+/)", get: |f| &mut f.shortcut_sheet },
            ],
        ),
    ]
}

impl NoLineLimitApp {
    pub(super) fn render_features_card(&mut self, ui: &mut egui::Ui, vi: bool, cfg: &mut LauncherConfig, cfg_changed: &mut bool) {
        card_frame().inner_margin(14.0).show(ui, |ui| {
            let on_count = {
                let f = &mut cfg.features.clone();
                groups().iter().flat_map(|g| g.2.iter()).filter(|it| *(it.get)(f)).count() + usize::from(cfg.features.auto_backup)
            };
            ui.horizontal(|ui| {
                ui.label(egui::RichText::new(tr(vi, "Add-on features", "Tính năng mở rộng")).size(12.5).strong().color(theme::TEXT_PRIMARY));
                ui.label(
                    egui::RichText::new(if on_count == 0 { tr(vi, "all off", "đang tắt hết").to_string() } else { format!("{on_count} {}", tr(vi, "on", "đang bật")) })
                        .size(11.0)
                        .color(theme::TEXT_MUTED),
                );
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    if draw_chevron_button(ui, self.show_features) {
                        self.show_features = !self.show_features;
                        if self.show_features {
                            self.backup_list = backup::list_backups();
                        }
                    }
                });
            });
            if !self.show_features {
                return;
            }
            ui.add_space(4.0);
            ui.label(
                egui::RichText::new(tr(
                    vi,
                    "Everything here is off by default so drawing stays clean. Changes apply to TradingView immediately. Settings of each add-on open from the ⊕ button in the overlay's status bar; Auto FVG / Order Blocks appears in the tool list.",
                    "Mặc định tắt hết để việc vẽ phân tích không bị rối. Bật/tắt có hiệu lực ngay trên TradingView. Cài đặt của từng tính năng mở từ nút ⊕ trên thanh trạng thái của overlay; FVG / Order Block tự động nằm trong danh sách công cụ.",
                ))
                .size(11.0)
                .color(theme::TEXT_MUTED),
            );
            ui.add_space(6.0);
            egui::ScrollArea::vertical().max_height(300.0).auto_shrink([false, true]).show(ui, |ui| {
                for (gen, gvi, items) in groups() {
                    ui.add_space(6.0);
                    ui.label(egui::RichText::new(tr(vi, gen, gvi)).size(11.5).strong().color(theme::TEXT_SECONDARY));
                    ui.add_space(4.0);
                    for it in items {
                        let flag = (it.get)(&mut cfg.features);
                        if toggle_row(ui, flag, tr(vi, it.en, it.vi)) {
                            *cfg_changed = true;
                        }
                        ui.add_space(5.0);
                    }
                }
                ui.add_space(6.0);
                ui.label(egui::RichText::new(tr(vi, "Backup", "Sao lưu")).size(11.5).strong().color(theme::TEXT_SECONDARY));
                ui.add_space(4.0);
                if toggle_row(ui, &mut cfg.features.auto_backup, tr(vi, "Automatic backup of drawings", "Tự động sao lưu hình vẽ")) {
                    *cfg_changed = true;
                }
                if cfg.features.auto_backup {
                    ui.horizontal(|ui| {
                        ui.label(egui::RichText::new(tr(vi, "Every (hours)", "Mỗi (giờ)")).size(11.0).color(theme::TEXT_MUTED));
                        if ui.add(egui::DragValue::new(&mut cfg.backup_every_hours).range(1..=168)).changed() {
                            *cfg_changed = true;
                        }
                        ui.label(egui::RichText::new(tr(vi, "Keep", "Giữ lại")).size(11.0).color(theme::TEXT_MUTED));
                        if ui.add(egui::DragValue::new(&mut cfg.backup_keep).range(1..=500)).changed() {
                            *cfg_changed = true;
                        }
                    });
                }
                ui.horizontal(|ui| {
                    if ui.button(tr(vi, "Back up now", "Sao lưu ngay")).clicked() {
                        let res = backup::backup_now(cfg.backup_keep.max(1) as usize);
                        if let Ok(mut st) = self.shared.lock() {
                            match res {
                                Ok(Some(p)) => st.log(LogLevel::Success, "BACKUP", format!("Saved {}", p.display())),
                                Ok(None) => st.log(LogLevel::Info, "BACKUP", "No changes since the last backup"),
                                Err(e) => st.log(LogLevel::Error, "BACKUP", e),
                            }
                        }
                        self.backup_list = backup::list_backups();
                    }
                    if ui.button(tr(vi, "Open folder", "Mở thư mục")).clicked() {
                        crate::platform::open_folder(&backup::backup_dir());
                    }
                });
                for path in self.backup_list.clone().into_iter().take(8) {
                    let name = path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
                    ui.horizontal(|ui| {
                        ui.label(egui::RichText::new(&name).size(11.0).color(theme::TEXT_BODY));
                        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                            if ui.small_button(tr(vi, "Restore", "Khôi phục")).clicked() {
                                self.restore_backup(&path, cfg.backup_keep.max(1) as usize);
                            }
                        });
                    });
                }
            });
        });
    }

    /// Saves the current drawings first, then pushes the chosen backup to every open TradingView page.
    fn restore_backup(&mut self, path: &std::path::Path, keep: usize) {
        let safety = backup::backup_now(keep.max(1) + 1);
        let res = backup::read_backup(path);
        if let Ok(mut st) = self.shared.lock() {
            match res {
                Ok(txt) => {
                    if let Err(e) = std::fs::write(crate::config::storage_path(), &txt) {
                        st.log(LogLevel::Error, "BACKUP", format!("Restore failed: {e}"));
                        return;
                    }
                    st.restore_payload = Some(Arc::new(txt));
                    st.restore_seq += 1;
                    let note = match safety {
                        Ok(Some(_)) => " (current drawings backed up first)",
                        _ => "",
                    };
                    st.log(LogLevel::Success, "BACKUP", format!("Restored {}{note}", path.display()));
                }
                Err(e) => st.log(LogLevel::Error, "BACKUP", e),
            }
        }
        self.backup_list = backup::list_backups();
    }
}
