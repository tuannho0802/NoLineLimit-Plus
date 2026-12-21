//! "TradingView Web" card: choose which browser "Open Web" uses, and set up the connection to
//! the user's own browser (Chrome/Edge 144+ remote-debugging switch).

use super::theme::{self, badge, card, chip_button};
use super::NoLineLimitApp;
use crate::config::LauncherConfig;
use crate::i18n::tr;
use eframe::egui;
use std::time::{Duration, Instant};

impl NoLineLimitApp {
    pub(super) fn render_web_card(&mut self, ui: &mut egui::Ui, vi: bool, cfg: &mut LauncherConfig, cfg_changed: &mut bool) {
        card(ui, tr(vi, "TradingView Web", "TradingView Web"), |ui| {
            let own = cfg.web_mode == "own";
            let mut choice = |ui: &mut egui::Ui, value: &str, title: &str, desc: &str| {
                let on = (cfg.web_mode == "own") == (value == "own");
                let resp = egui::Frame::none()
                    .fill(if on { theme::BG_HOVER } else { theme::BG_INSET })
                    .stroke(egui::Stroke::new(1.0_f32, if on { theme::ACCENT } else { theme::BORDER }))
                    .rounding(9.0)
                    .inner_margin(egui::Margin::symmetric(10.0, 8.0))
                    .show(ui, |ui| {
                        ui.set_width(ui.available_width());
                        ui.horizontal(|ui| {
                            let (r, _) = ui.allocate_exact_size(egui::vec2(14.0, 14.0), egui::Sense::hover());
                            ui.painter().circle_stroke(r.center(), 6.0, egui::Stroke::new(1.5_f32, if on { theme::ACCENT } else { theme::TEXT_DIM }));
                            if on {
                                ui.painter().circle_filled(r.center(), 3.2, theme::ACCENT);
                            }
                            ui.label(egui::RichText::new(title).size(12.5).strong().color(theme::TEXT_PRIMARY));
                        });
                        ui.horizontal(|ui| {
                            ui.add_space(22.0);
                            ui.add(egui::Label::new(egui::RichText::new(desc).size(10.8).color(theme::TEXT_MUTED)).wrap());
                        });
                    })
                    .response
                    .interact(egui::Sense::click());
                if resp.clicked() && !on {
                    cfg.web_mode = value.to_string();
                    *cfg_changed = true;
                }
            };
            choice(
                ui,
                "own",
                tr(vi, "My own browser (Chrome / Edge 144+)", "Trình duyệt của tôi (Chrome / Edge 144+)"),
                tr(
                    vi,
                    "Uses the profile you already use: your TradingView login, saved passwords and extensions. Needs a one-time switch in the browser (below).",
                    "Dùng đúng profile bạn đang dùng: đã đăng nhập TradingView, có mật khẩu đã lưu và tiện ích. Cần bật một công tắc trong trình duyệt một lần (bên dưới).",
                ),
            );
            ui.add_space(6.0);
            choice(
                ui,
                "profile",
                tr(vi, "Separate NoLineLimit window", "Cửa sổ riêng của NoLineLimit"),
                tr(
                    vi,
                    "A separate browser profile kept by NoLineLimit. Log in to TradingView once in it; it stays logged in next time. No setup.",
                    "Một profile trình duyệt riêng do NoLineLimit giữ. Đăng nhập TradingView một lần trong cửa sổ đó, lần sau tự nhớ. Không cần cài đặt gì.",
                ),
            );

            if own {
                ui.add_space(10.0);
                self.render_own_browser_setup(ui, vi, cfg, cfg_changed);
            }
        });
    }

    fn render_own_browser_setup(&mut self, ui: &mut egui::Ui, vi: bool, cfg: &mut LauncherConfig, cfg_changed: &mut bool) {
        // Which browsers have the switch on (re-checked every 2 s).
        if self.own_scan_at.is_none_or(|t| t.elapsed() > Duration::from_secs(2)) {
            self.own_scan = crate::own_browser::find_endpoints(&cfg.own_browser_dir).into_iter().map(|(n, _)| n).collect();
            self.own_scan_at = Some(Instant::now());
            ui.ctx().request_repaint_after(Duration::from_secs(2));
        }
        let status = self.shared.lock().map(|st| st.own_browser_status.clone()).unwrap_or_default();

        let step = |ui: &mut egui::Ui, n: &str, done: bool, text: &str| {
            ui.horizontal(|ui| {
                badge(ui, if done { "✓" } else { n }, if done { theme::SUCCESS_BRIGHT } else { theme::ACCENT_LIGHT });
                ui.add(egui::Label::new(egui::RichText::new(text).size(11.5).color(theme::TEXT_BODY)).wrap());
            });
        };

        let switch_on = !self.own_scan.is_empty();
        step(
            ui,
            "1",
            switch_on,
            tr(
                vi,
                "Turn on remote debugging in your browser (once; it stays on). Click a button below: the browser opens and the settings address is copied. Paste it into the address bar (Ctrl+V, Enter) — browsers do not let programs open that page directly.",
                "Bật Remote debugging trong trình duyệt (chỉ một lần, trình duyệt sẽ nhớ). Bấm một nút bên dưới: trình duyệt mở ra và địa chỉ trang cài đặt được sao chép sẵn. Dán vào thanh địa chỉ (Ctrl+V, Enter) — trình duyệt không cho chương trình mở thẳng trang này.",
            ),
        );
        ui.horizontal(|ui| {
            ui.add_space(30.0);
            for b in ["Chrome", "Edge", "Brave"] {
                if chip_button(ui, &format!("{} {b}", tr(vi, "Open", "Mở")), 0).clicked() {
                    let page = crate::platform::remote_debugging_page(b);
                    // Also on the clipboard, in case the browser only opens a new tab.
                    ui.ctx().copy_text(page.to_string());
                    let profile = crate::own_browser::browser_dir(b).and_then(|d| crate::own_browser::last_used_profile(&d));
                    let res = crate::platform::open_remote_debugging_setting(b, profile.as_deref());
                    if let Ok(mut st) = self.shared.lock() {
                        match res {
                            Ok(()) => st.log(
                                crate::state::LogLevel::Info,
                                "BROWSER",
                                format!("Opened {b}{}; {page} copied — paste it into the address bar", profile.as_deref().map(|p| format!(" (profile \"{p}\")")).unwrap_or_default()),
                            ),
                            Err(e) => st.log(crate::state::LogLevel::Error, "BROWSER", format!("Could not open {b}: {e}")),
                        }
                    }
                    self.own_opened_page = Some(page.to_string());
                }
            }
        });
        if !switch_on {
            ui.horizontal(|ui| {
                ui.add_space(30.0);
                ui.add(
                    egui::Label::new(
                        egui::RichText::new(tr(
                            vi,
                            "In the page that opens, turn on the remote debugging switch. This line turns green once it is on.",
                            "Trong trang vừa mở, bật công tắc Remote debugging. Dòng trạng thái sẽ chuyển xanh khi đã bật.",
                        ))
                        .size(10.5)
                        .color(theme::WARN),
                    )
                    .wrap(),
                );
            });
            ui.horizontal(|ui| {
                ui.add_space(30.0);
                let page = self.own_opened_page.clone().unwrap_or_else(|| "chrome://inspect/#remote-debugging".to_string());
                ui.label(egui::RichText::new(&page).size(11.0).monospace().color(theme::TEXT_PRIMARY));
                if chip_button(ui, tr(vi, "Copy", "Sao chép"), 0).clicked() {
                    ui.ctx().copy_text(page);
                }
            });
        }
        if switch_on {
            ui.horizontal(|ui| {
                ui.add_space(30.0);
                ui.label(egui::RichText::new(format!("{} {}", tr(vi, "Switch is on in:", "Đã bật trong:"), self.own_scan.join(", "))).size(10.8).color(theme::SUCCESS_BRIGHT));
            });
        }
        ui.add_space(6.0);
        let connected = status.starts_with("connected:");
        let asking = status.starts_with("asking:");
        step(
            ui,
            "2",
            connected,
            tr(
                vi,
                "Click Connect (or Open Web). The browser asks for permission: choose Allow. While connected it shows a \"controlled by automated software\" bar; that is normal.",
                "Bấm Kết nối (hoặc Mở Web). Trình duyệt hỏi quyền: chọn Allow (Cho phép). Khi đang kết nối sẽ có thanh \"đang bị phần mềm tự động điều khiển\"; điều đó là bình thường.",
            ),
        );
        ui.horizontal(|ui| {
            ui.add_space(30.0);
            let label = tr(vi, "Connect", "Kết nối");
            if !connected && ui.add_enabled(switch_on && !asking, egui::Button::new(egui::RichText::new(label).size(11.5).color(egui::Color32::WHITE)).fill(theme::ACCENT).rounding(7.0).min_size(egui::vec2(0.0, 26.0))).clicked() {
                if let Ok(mut st) = self.shared.lock() {
                    st.own_connect_request += 1;
                }
            }
            let (txt, col) = if connected {
                (format!("{} {}", tr(vi, "Connected to", "Đã kết nối"), &status["connected:".len()..]), theme::SUCCESS_BRIGHT)
            } else if asking {
                (format!("{} {}…", tr(vi, "Waiting for Allow in", "Đang chờ bấm Allow trong"), &status["asking:".len()..]), theme::WARN)
            } else if switch_on {
                (tr(vi, "Not connected", "Chưa kết nối").to_string(), theme::TEXT_MUTED)
            } else {
                (tr(vi, "Turn on the switch first (step 1)", "Hãy bật công tắc ở bước 1 trước").to_string(), theme::TEXT_DIM)
            };
            ui.label(egui::RichText::new(txt).size(11.0).color(col));
        });
        ui.add_space(8.0);
        egui::CollapsingHeader::new(egui::RichText::new(tr(vi, "Advanced", "Nâng cao")).size(11.0).color(theme::TEXT_MUTED))
            .id_salt("own_browser_adv")
            .show(ui, |ui| {
                ui.add(
                    egui::Label::new(
                        egui::RichText::new(tr(
                            vi,
                            "Needs Chrome/Edge 144 or newer. Older versions cannot be reached in your own profile (since Chrome 136, debugging flags are ignored on the default profile); use the separate window then. Other browser data folder (optional):",
                            "Cần Chrome/Edge 144 trở lên. Bản cũ hơn không cho kết nối vào profile thật (từ Chrome 136, cờ debug bị bỏ qua trên profile mặc định); khi đó hãy dùng cửa sổ riêng. Thư mục dữ liệu trình duyệt khác (tuỳ chọn):",
                        ))
                        .size(10.5)
                        .color(theme::TEXT_DIM),
                    )
                    .wrap(),
                );
                if ui.add(egui::TextEdit::singleline(&mut cfg.own_browser_dir).hint_text(r"C:\Users\…\AppData\Local\…\User Data").desired_width(f32::INFINITY)).changed() {
                    *cfg_changed = true;
                }
            });
    }
}
