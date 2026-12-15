//! "Add-ons" and "Backup" tabs. Every optional feature is OFF by default and can only be
//! switched on here (not from the overlay inside TradingView).

use super::theme::{self, card_frame, section_label, toggle_row};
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
    /// Where to find it once it is on.
    hint_en: &'static str,
    hint_vi: &'static str,
    get: fn(&mut FeatureFlags) -> &mut bool,
}

fn groups() -> Vec<(&'static str, &'static str, Vec<Item>)> {
    vec![
        (
            "Alerts & time",
            "Cảnh báo & thời gian",
            vec![
                Item {
                    en: "Multi-symbol alerts",
                    vi: "Cảnh báo đa mã",
                    hint_en: "Add-ons button → Alerts. Advanced options appear at the bottom of the alert dialog.",
                    hint_vi: "Nút Mở rộng → Cảnh báo. Tùy chọn nâng cao nằm cuối hộp thoại cảnh báo.",
                    get: |f| &mut f.alerts_multi,
                },
                Item {
                    en: "Background prices for crypto alerts (Binance)",
                    vi: "Giá chạy nền cho cảnh báo crypto (Binance)",
                    hint_en: "Watches alerts on Binance symbols that are not open. Add-ons → Background prices.",
                    hint_vi: "Theo dõi cảnh báo của mã Binance đang không mở. Mở rộng → Giá chạy nền.",
                    get: |f| &mut f.background_prices,
                },
                Item {
                    en: "Candle & session countdown",
                    vi: "Đồng hồ đếm ngược nến và phiên",
                    hint_en: "Shows at the bottom-right of the chart right away. Add-ons → Countdown to adjust.",
                    hint_vi: "Hiện ngay ở góc dưới phải chart. Mở rộng → Đồng hồ đếm ngược để chỉnh.",
                    get: |f| &mut f.countdown,
                },
                Item {
                    en: "Daily Telegram report",
                    vi: "Báo cáo Telegram hằng ngày",
                    hint_en: "Needs Telegram set up in the overlay settings. Add-ons → Daily report.",
                    hint_vi: "Cần cài Telegram trong cài đặt overlay. Mở rộng → Báo cáo hằng ngày.",
                    get: |f| &mut f.daily_report,
                },
            ],
        ),
        (
            "Risk & journal",
            "Rủi ro & nhật ký",
            vec![
                Item {
                    en: "Prop-firm guard",
                    vi: "Bảo vệ quỹ prop",
                    hint_en: "Widget at the top-left of the chart. Enter your firm's rules in Add-ons → Prop-firm guard.",
                    hint_vi: "Widget ở góc trên trái chart. Nhập luật quỹ trong Mở rộng → Bảo vệ quỹ prop.",
                    get: |f| &mut f.prop_risk,
                },
                Item {
                    en: "Trade journal statistics",
                    vi: "Thống kê nhật ký lệnh",
                    hint_en: "Long/Short drawings are scored automatically. Add-ons → Trade journal stats.",
                    hint_vi: "Hình Long/Short được chấm tự động. Mở rộng → Thống kê nhật ký lệnh.",
                    get: |f| &mut f.journal_stats,
                },
                Item {
                    en: "Trade board",
                    vi: "Bảng lệnh",
                    hint_en: "Every Long/Short on every symbol. Add-ons → Trade board.",
                    hint_vi: "Mọi Long/Short trên mọi mã. Mở rộng → Bảng lệnh.",
                    get: |f| &mut f.trade_board,
                },
                Item {
                    en: "Replay practice",
                    vi: "Luyện tập với Replay",
                    hint_en: "Long/Short drawn during Replay become practice trades. Add-ons → Replay practice.",
                    hint_vi: "Long/Short vẽ khi đang Replay thành lệnh luyện tập. Mở rộng → Luyện tập.",
                    get: |f| &mut f.replay_practice,
                },
            ],
        ),
        (
            "Drawing tools",
            "Công cụ vẽ",
            vec![
                Item {
                    en: "Auto FVG / Order Blocks",
                    vi: "FVG / Order Block tự động",
                    hint_en: "New tool in the Trading group of the tool list (and the favourites picker). Click the chart to place it.",
                    hint_vi: "Công cụ mới trong nhóm Giao dịch của danh sách công cụ (và bảng chọn yêu thích). Click lên chart để đặt.",
                    get: |f| &mut f.fvg_ob,
                },
                Item {
                    en: "Measure+ (pips, money, ATR, bars)",
                    vi: "Đo lường+ (pip, tiền, ATR, số nến)",
                    hint_en: "Draw Measure / Date & price range to see the multi-line label. Add-ons → Measure+.",
                    hint_vi: "Vẽ Measure / Date & price range để thấy nhãn nhiều dòng. Mở rộng → Đo lường+.",
                    get: |f| &mut f.measure_plus,
                },
                Item {
                    en: "Timeframe rules",
                    vi: "Quy tắc đa khung",
                    hint_en: "Applies to drawings made from now on. Add-ons → Timeframe rules.",
                    hint_vi: "Áp cho hình vẽ từ giờ trở đi. Mở rộng → Quy tắc đa khung.",
                    get: |f| &mut f.mtf,
                },
                Item {
                    en: "Layers & clean chart",
                    vi: "Lớp hình vẽ & chart sạch",
                    hint_en: "Add-ons → Layers. Alt+C toggles the clean chart.",
                    hint_vi: "Mở rộng → Lớp hình vẽ. Alt+C bật/tắt chart sạch.",
                    get: |f| &mut f.layers,
                },
                Item {
                    en: "Setup templates",
                    vi: "Mẫu setup",
                    hint_en: "Select drawings, then Add-ons → Setup templates → Save.",
                    hint_vi: "Chọn hình rồi Mở rộng → Mẫu setup → Lưu.",
                    get: |f| &mut f.setup_templates,
                },
                Item {
                    en: "Named colour palette",
                    vi: "Bảng màu có tên",
                    hint_en: "Select drawings, then Alt+Shift+1…9 or Add-ons → Colour palette.",
                    hint_vi: "Chọn hình rồi Alt+Shift+1…9 hoặc Mở rộng → Bảng màu.",
                    get: |f| &mut f.color_palette,
                },
                Item {
                    en: "Shortcut cheat sheet",
                    vi: "Bảng phím tắt",
                    hint_en: "Press Ctrl+/ on the chart.",
                    hint_vi: "Nhấn Ctrl+/ trên chart.",
                    get: |f| &mut f.shortcut_sheet,
                },
            ],
        ),
    ]
}

/// Number of add-ons that are on (auto backup included).
pub(super) fn enabled_count(f: &FeatureFlags) -> usize {
    let mut f = f.clone();
    let n = groups().iter().flat_map(|g| g.2.iter()).filter(|it| *(it.get)(&mut f)).count();
    n + usize::from(f.auto_backup)
}

pub(super) fn total_count() -> usize {
    groups().iter().map(|g| g.2.len()).sum::<usize>() + 1
}

impl NoLineLimitApp {
    pub(super) fn render_addons_tab(&mut self, ui: &mut egui::Ui, vi: bool, cfg: &mut LauncherConfig, cfg_changed: &mut bool, overlay_count: usize) {
        card_frame().inner_margin(13.0).show(ui, |ui| {
            ui.set_width(ui.available_width());
            ui.horizontal(|ui| {
                let on = enabled_count(&cfg.features);
                ui.label(
                    egui::RichText::new(format!("{on}/{} {}", total_count(), tr(vi, "on", "đang bật")))
                        .size(13.0)
                        .strong()
                        .color(theme::TEXT_PRIMARY),
                );
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    if on > 0 && ui.button(tr(vi, "Turn all off", "Tắt hết")).clicked() {
                        let keep_backup = cfg.features.auto_backup;
                        cfg.features = FeatureFlags { auto_backup: keep_backup, ..FeatureFlags::default() };
                        *cfg_changed = true;
                    }
                });
            });
            ui.add_space(4.0);
            ui.add(
                egui::Label::new(
                    egui::RichText::new(tr(
                        vi,
                        "All off by default so drawing stays clean. A switch takes effect in TradingView at once. When something is on, a blue \"Add-ons\" button appears in the overlay's status bar: open it for each add-on's settings.",
                        "Mặc định tắt hết để việc vẽ không bị rối. Bật/tắt có hiệu lực ngay trên TradingView. Khi có tính năng đang bật, nút xanh \"Mở rộng\" hiện trên thanh trạng thái của overlay: bấm vào để mở cài đặt từng tính năng.",
                    ))
                    .size(11.0)
                    .color(theme::TEXT_MUTED),
                )
                .wrap(),
            );
            ui.add_space(4.0);
            let (dot, txt) = if overlay_count > 0 {
                (theme::SUCCESS, format!("{} {}", tr(vi, "Overlay connected:", "Overlay đang kết nối:"), overlay_count))
            } else {
                (theme::WARN, tr(vi, "No TradingView connected — switches apply when it connects.", "Chưa kết nối TradingView — thay đổi sẽ áp dụng khi kết nối.").to_string())
            };
            ui.horizontal(|ui| {
                let (r, _) = ui.allocate_exact_size(egui::vec2(8.0, 8.0), egui::Sense::hover());
                ui.painter().circle_filled(r.center(), 3.5, dot);
                ui.label(egui::RichText::new(txt).size(11.0).color(theme::TEXT_BODY));
            });
        });

        for (gen, gvi, items) in groups() {
            ui.add_space(10.0);
            card_frame().inner_margin(13.0).show(ui, |ui| {
                ui.set_width(ui.available_width());
                section_label(ui, &tr(vi, gen, gvi).to_uppercase());
                ui.add_space(6.0);
                for (i, it) in items.iter().enumerate() {
                    if i > 0 {
                        ui.add_space(8.0);
                    }
                    let flag = (it.get)(&mut cfg.features);
                    if toggle_row(ui, flag, tr(vi, it.en, it.vi)) {
                        *cfg_changed = true;
                    }
                    let on = *flag;
                    ui.horizontal(|ui| {
                        ui.add_space(42.0);
                        ui.add(
                            egui::Label::new(
                                egui::RichText::new(tr(vi, it.hint_en, it.hint_vi))
                                    .size(10.8)
                                    .color(if on { theme::ACCENT_LIGHT } else { theme::TEXT_DIM }),
                            )
                            .wrap(),
                        );
                    });
                }
            });
        }
    }

    pub(super) fn render_backup_tab(&mut self, ui: &mut egui::Ui, vi: bool, cfg: &mut LauncherConfig, cfg_changed: &mut bool) {
        if !self.backup_loaded {
            self.backup_list = backup::list_backups();
            self.backup_loaded = true;
        }
        card_frame().inner_margin(13.0).show(ui, |ui| {
            ui.set_width(ui.available_width());
            if toggle_row(ui, &mut cfg.features.auto_backup, tr(vi, "Automatic backup of drawings", "Tự động sao lưu hình vẽ")) {
                *cfg_changed = true;
            }
            ui.add_space(8.0);
            ui.horizontal(|ui| {
                ui.add_space(42.0);
                ui.label(egui::RichText::new(tr(vi, "Every (hours)", "Mỗi (giờ)")).size(11.5).color(theme::TEXT_MUTED));
                if ui.add(egui::DragValue::new(&mut cfg.backup_every_hours).range(1..=168)).changed() {
                    *cfg_changed = true;
                }
                ui.add_space(10.0);
                ui.label(egui::RichText::new(tr(vi, "Keep", "Giữ lại")).size(11.5).color(theme::TEXT_MUTED));
                if ui.add(egui::DragValue::new(&mut cfg.backup_keep).range(1..=500)).changed() {
                    *cfg_changed = true;
                }
            });
            ui.add_space(10.0);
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
                if ui.button(tr(vi, "Refresh", "Làm mới")).clicked() {
                    self.backup_list = backup::list_backups();
                }
            });
        });
        ui.add_space(10.0);
        card_frame().inner_margin(13.0).show(ui, |ui| {
            ui.set_width(ui.available_width());
            section_label(ui, &tr(vi, "Backups (newest first)", "Bản sao lưu (mới nhất trước)").to_uppercase());
            ui.add_space(6.0);
            if self.backup_list.is_empty() {
                ui.label(egui::RichText::new(tr(vi, "No backups yet.", "Chưa có bản sao lưu.")).size(11.5).color(theme::TEXT_DIM));
            }
            for path in self.backup_list.clone().into_iter().take(50) {
                let name = path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
                ui.horizontal(|ui| {
                    ui.label(egui::RichText::new(&name).size(11.5).monospace().color(theme::TEXT_BODY));
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        if ui.small_button(tr(vi, "Restore", "Khôi phục")).clicked() {
                            self.restore_backup(&path, cfg.backup_keep.max(1) as usize);
                        }
                    });
                });
            }
            ui.add_space(6.0);
            ui.add(
                egui::Label::new(
                    egui::RichText::new(tr(
                        vi,
                        "Restoring first backs up the current drawings, then replaces them in every open TradingView window.",
                        "Khi khôi phục, hình vẽ hiện tại được sao lưu trước, rồi được thay trong mọi cửa sổ TradingView đang mở.",
                    ))
                    .size(10.8)
                    .color(theme::TEXT_DIM),
                )
                .wrap(),
            );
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
