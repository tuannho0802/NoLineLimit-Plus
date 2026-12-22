//! "Add-ons" and "Backup" tabs. Every optional feature is OFF by default and can only be
//! switched on here (not from the overlay inside TradingView).

use super::theme::{self, card_frame, section_label, toggle_row};
use super::NoLineLimitApp;
use crate::config::{FeatureFlags, LauncherConfig};
use crate::i18n::tr;
use eframe::egui;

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
                    en: "Remember last drawing settings",
                    vi: "Tự lưu cài đặt hình vẽ gần nhất",
                    hint_en: "Every change to a drawing (colour, width, levels, labels…) becomes the default for the next drawing of that tool. Also saved with your drawings, so Desktop and Web share it.",
                    hint_vi: "Mọi thay đổi trên hình vẽ (màu, độ dày, mức Fibo, nhãn…) thành mặc định cho lần vẽ sau của công cụ đó. Lưu cùng file hình vẽ nên bản App và Web dùng chung.",
                    get: |f| &mut f.remember_style,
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
        (
            "Beta (experimental)",
            "Beta (thử nghiệm)",
            vec![
                Item {
                    en: "Pre-trade checklist (Beta)",
                    vi: "Checklist trước lệnh (Beta)",
                    hint_en: "Opens after each new Long/Short; the score shows on the chart. Add-ons → Pre-trade checklist. Results need Trade journal statistics.",
                    hint_vi: "Tự mở sau mỗi Long/Short mới; điểm hiện ngay trên chart. Mở rộng → Checklist trước lệnh. Phần kết quả cần bật Thống kê nhật ký lệnh.",
                    get: |f| &mut f.beta_checklist,
                },
                Item {
                    en: "Timeframe colours (Beta)",
                    vi: "Màu theo khung thời gian (Beta)",
                    hint_en: "New drawings take the colour of the chart's timeframe. Add-ons → Timeframe colours to edit the rules.",
                    hint_vi: "Hình vẽ mới lấy màu theo khung thời gian của chart. Mở rộng → Màu theo khung để sửa quy tắc.",
                    get: |f| &mut f.beta_tf_colors,
                },
                Item {
                    en: "Quick style keys & copy price (Beta)",
                    vi: "Phím tắt kiểu nét & copy giá (Beta)",
                    hint_en: "Selected drawing: Alt+Shift+L line style, Alt+Shift+↑/↓ width. Alt+Shift+C copies the price under the cursor. Add-ons → Quick style keys.",
                    hint_vi: "Hình đang chọn: Alt+Shift+L đổi kiểu nét, Alt+Shift+↑/↓ đổi độ dày. Alt+Shift+C copy giá tại con trỏ. Mở rộng → Phím tắt kiểu nét.",
                    get: |f| &mut f.beta_quick_keys,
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
}
