//! Shortcuts: the one-time "create shortcuts?" window on the first packaged run, and the
//! Shortcuts section of the Settings card (create / remove later, see which exist).

use super::theme::{self, card_frame};
use super::NoLineLimitApp;
use crate::config::LauncherConfig;
use crate::i18n::tr;
use crate::platform::{self, ShortcutKind, ShortcutStatus};
use crate::state::LogLevel;
use eframe::egui;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex as StdMutex};
use std::time::{Duration, Instant};

pub(super) struct ShortcutUi {
    status: ShortcutStatus,
    checked_at: Option<Instant>,
    /// A create / remove job is running (Windows starts PowerShell, about a second).
    busy: Arc<AtomicBool>,
    /// Set by a finished job so the status is read again.
    stale: Arc<AtomicBool>,
    /// Outcome of the last job for the user: (ok, text).
    result: Arc<StdMutex<Option<(bool, String)>>>,
    /// The "how to pin" steps are open in Settings.
    pin_help: bool,
    prompt_desktop: bool,
    prompt_menu: bool,
    prompt_taskbar: bool,
    /// The first-run window was answered in this run.
    prompt_closed: bool,
    /// The first-run window now shows the taskbar steps (after "Create" with Taskbar ticked).
    prompt_pin_step: bool,
}

impl Default for ShortcutUi {
    fn default() -> Self {
        Self {
            status: ShortcutStatus::default(),
            checked_at: None,
            busy: Arc::new(AtomicBool::new(false)),
            stale: Arc::new(AtomicBool::new(false)),
            result: Arc::new(StdMutex::new(None)),
            pin_help: false,
            prompt_desktop: true,
            prompt_menu: true,
            // Off: no OS lets the app pin itself, so ticking it means following two clicks of
            // steps; it is offered, not pushed.
            prompt_taskbar: false,
            prompt_closed: false,
            prompt_pin_step: false,
        }
    }
}

/// Whether the first-run window should be shown: packaged release only, never a dev run, and
/// only until it was answered once.
pub(super) fn should_prompt(cfg: &LauncherConfig, dev_run: bool) -> bool {
    !dev_run && !cfg.shortcut_prompt_done
}

/// The jobs for the boxes ticked in the first-run window. Pinning needs the menu shortcut (it is
/// what the user pins), so Taskbar adds it.
pub(super) fn prompt_jobs(desktop: bool, menu: bool, taskbar: bool) -> Vec<(ShortcutKind, bool)> {
    let mut jobs = Vec::new();
    if desktop {
        jobs.push((ShortcutKind::Desktop, true));
    }
    if menu || taskbar {
        jobs.push((ShortcutKind::Menu, true));
    }
    jobs
}

fn kind_label(vi: bool, kind: ShortcutKind) -> &'static str {
    match kind {
        ShortcutKind::Desktop => tr(vi, "Desktop shortcut", "Lối tắt ngoài Desktop"),
        ShortcutKind::Menu => {
            if cfg!(target_os = "windows") {
                tr(vi, "Start menu", "Menu Start")
            } else if cfg!(target_os = "macos") {
                tr(vi, "Applications folder (Launchpad, Spotlight)", "Thư mục Applications (Launchpad, Spotlight)")
            } else {
                tr(vi, "Applications menu", "Menu ứng dụng")
            }
        }
    }
}

fn taskbar_label(vi: bool) -> &'static str {
    if cfg!(target_os = "windows") {
        tr(vi, "Pin to taskbar", "Ghim vào taskbar")
    } else if cfg!(target_os = "macos") {
        tr(vi, "Keep in Dock", "Giữ trên Dock")
    } else {
        tr(vi, "Pin to taskbar / dock", "Ghim vào taskbar / dock")
    }
}

fn taskbar_note(vi: bool) -> &'static str {
    if cfg!(target_os = "windows") {
        tr(
            vi,
            "Windows does not let apps pin themselves to the taskbar. NoLineLimit adds the Start menu shortcut and shows you the two clicks to pin it.",
            "Windows không cho ứng dụng tự ghim vào taskbar. NoLineLimit tạo lối tắt trong Menu Start và chỉ bạn 2 cú bấm để ghim.",
        )
    } else if cfg!(target_os = "macos") {
        tr(
            vi,
            "macOS does not let apps add themselves to the Dock. NoLineLimit adds it to Applications and shows you how to keep it in the Dock.",
            "macOS không cho ứng dụng tự thêm vào Dock. NoLineLimit thêm vào Applications và chỉ bạn cách giữ trên Dock.",
        )
    } else {
        tr(
            vi,
            "Panels and docks cannot be pinned to from outside. NoLineLimit adds it to the applications menu and shows you how to pin it.",
            "Không thể tự ghim vào panel / dock từ bên ngoài. NoLineLimit thêm vào menu ứng dụng và chỉ bạn cách ghim.",
        )
    }
}

fn pin_steps(vi: bool) -> [&'static str; 2] {
    if cfg!(target_os = "windows") {
        [
            tr(
                vi,
                "1. Open Start, type NoLineLimit, right-click it > Pin to taskbar.",
                "1. Mở Start, gõ NoLineLimit, chuột phải vào nó > Pin to taskbar (Ghim vào thanh tác vụ).",
            ),
            tr(
                vi,
                "2. Or, while NoLineLimit is open: right-click its icon on the taskbar > Pin to taskbar.",
                "2. Hoặc khi NoLineLimit đang mở: chuột phải biểu tượng của nó trên taskbar > Pin to taskbar.",
            ),
        ]
    } else if cfg!(target_os = "macos") {
        [
            tr(
                vi,
                "1. While NoLineLimit is open: Control-click its icon in the Dock > Options > Keep in Dock.",
                "1. Khi NoLineLimit đang mở: Control-click biểu tượng trên Dock > Options > Keep in Dock.",
            ),
            tr(
                vi,
                "2. Or drag NoLineLimit from the Applications folder onto the Dock.",
                "2. Hoặc kéo NoLineLimit từ thư mục Applications thả vào Dock.",
            ),
        ]
    } else {
        [
            tr(
                vi,
                "1. Open the applications menu, find NoLineLimit, right-click > Add to Favorites / Pin (wording depends on your desktop).",
                "1. Mở menu ứng dụng, tìm NoLineLimit, chuột phải > Add to Favorites / Pin (tên tuỳ môi trường desktop).",
            ),
            tr(
                vi,
                "2. Or, while NoLineLimit is open: right-click its icon in the dock or panel > Pin.",
                "2. Hoặc khi NoLineLimit đang mở: chuột phải biểu tượng trên dock / panel > Pin.",
            ),
        ]
    }
}

fn open_menu_label(vi: bool) -> &'static str {
    if cfg!(target_os = "windows") {
        tr(vi, "Show the Start menu shortcut", "Mở lối tắt trong Menu Start")
    } else if cfg!(target_os = "macos") {
        tr(vi, "Show in Applications", "Mở trong Applications")
    } else {
        tr(vi, "Show the menu shortcut", "Mở lối tắt trong menu")
    }
}

fn tray_note(vi: bool) -> &'static str {
    if cfg!(target_os = "macos") {
        tr(vi, "While it runs, NoLineLimit also has its icon in the menu bar.", "Khi chạy, NoLineLimit luôn có biểu tượng trên menu bar.")
    } else {
        tr(vi, "While it runs, NoLineLimit also has its icon in the system tray.", "Khi chạy, NoLineLimit luôn có biểu tượng ở khay hệ thống (system tray).")
    }
}

impl NoLineLimitApp {
    fn refresh_shortcut_status(&mut self) {
        let s = &mut self.shortcuts;
        let due = s.checked_at.map(|t| t.elapsed() > Duration::from_secs(4)).unwrap_or(true);
        if (due || s.stale.swap(false, Ordering::SeqCst)) && !s.busy.load(Ordering::SeqCst) {
            s.status = platform::shortcut_status();
            s.checked_at = Some(Instant::now());
        }
    }

    /// Runs create (`true`) / remove (`false`) jobs off the UI thread and logs each outcome.
    fn spawn_shortcut_jobs(&self, ctx: &egui::Context, jobs: Vec<(ShortcutKind, bool)>) {
        if jobs.is_empty() || self.shortcuts.busy.swap(true, Ordering::SeqCst) {
            return;
        }
        let shared = Arc::clone(&self.shared);
        let busy = Arc::clone(&self.shortcuts.busy);
        let stale = Arc::clone(&self.shortcuts.stale);
        let result = Arc::clone(&self.shortcuts.result);
        let ctx = ctx.clone();
        std::thread::spawn(move || {
            let mut lines = Vec::new();
            let mut all_ok = true;
            for (kind, create) in jobs {
                let (level, msg) = if create {
                    match platform::create_shortcut(kind) {
                        Ok(p) => (LogLevel::Success, format!("{} shortcut created: {}", kind.label(), p.display())),
                        Err(e) => (LogLevel::Error, format!("{} shortcut failed: {e}", kind.label())),
                    }
                } else {
                    match platform::remove_shortcut(kind) {
                        Ok(true) => (LogLevel::Success, format!("{} shortcut removed", kind.label())),
                        Ok(false) => (LogLevel::Info, format!("{} shortcut: none made by NoLineLimit to remove", kind.label())),
                        Err(e) => (LogLevel::Error, format!("{} shortcut not removed: {e}", kind.label())),
                    }
                };
                all_ok &= level != LogLevel::Error;
                if let Ok(mut st) = shared.lock() {
                    st.log(level, "APP", msg.clone());
                }
                lines.push(msg);
            }
            if let Ok(mut r) = result.lock() {
                *r = Some((all_ok, lines.join("\n")));
            }
            stale.store(true, Ordering::SeqCst);
            busy.store(false, Ordering::SeqCst);
            ctx.request_repaint();
        });
    }

    /// First-run window: which shortcuts to create. Shown once per install (packaged runs only).
    pub(super) fn render_shortcut_prompt(
        &mut self,
        ctx: &egui::Context,
        vi: bool,
        dev_run: bool,
        cfg: &mut LauncherConfig,
        cfg_changed: &mut bool,
    ) {
        let pin_step = self.shortcuts.prompt_pin_step;
        if !pin_step && (self.shortcuts.prompt_closed || !should_prompt(cfg, dev_run)) {
            return;
        }
        let mut dismiss = ctx.input(|i| i.key_pressed(egui::Key::Escape));
        let screen = ctx.screen_rect();
        egui::Area::new(egui::Id::new("shortcut_prompt_backdrop"))
            .fixed_pos(screen.min)
            .order(egui::Order::Middle)
            .show(ctx, |ui| {
                let (_, resp) = ui.allocate_exact_size(screen.size(), egui::Sense::click());
                ui.painter().rect_filled(screen, 0.0, egui::Color32::from_rgba_unmultiplied(6, 8, 13, 170));
                if resp.clicked() && pin_step {
                    dismiss = true;
                }
            });
        let win_w = (screen.width() - 28.0).clamp(300.0, 404.0);
        let mut open = true;
        let busy = self.shortcuts.busy.load(Ordering::SeqCst);
        egui::Window::new(tr(vi, "Shortcuts", "Lối tắt"))
            .order(egui::Order::Foreground)
            .open(&mut open)
            .collapsible(false)
            .resizable(false)
            .anchor(egui::Align2::CENTER_CENTER, egui::vec2(0.0, 0.0))
            .min_width(win_w)
            .max_width(win_w)
            .frame(
                egui::Frame::window(&ctx.style())
                    .fill(egui::Color32::from_rgb(18, 22, 32))
                    .stroke(egui::Stroke::new(1.0_f32, egui::Color32::from_rgb(42, 51, 70)))
                    .rounding(12.0)
                    .inner_margin(18.0),
            )
            .show(ctx, |ui| {
                ui.set_width(win_w - 36.0);
                if pin_step {
                    ui.label(egui::RichText::new(taskbar_label(vi)).size(15.0).strong().color(theme::TEXT_PRIMARY));
                    ui.add_space(6.0);
                    ui.add(egui::Label::new(egui::RichText::new(taskbar_note(vi)).size(11.5).color(theme::TEXT_MUTED)).wrap());
                    ui.add_space(8.0);
                    for step in pin_steps(vi) {
                        ui.add(egui::Label::new(egui::RichText::new(step).size(12.0).color(theme::TEXT_SECONDARY)).wrap());
                        ui.add_space(3.0);
                    }
                    ui.add_space(6.0);
                    self.render_job_result(ui, vi);
                    ui.add_space(8.0);
                    ui.horizontal_wrapped(|ui| {
                        if !busy && theme::chip_button(ui, open_menu_label(vi), 0).clicked() {
                            platform::reveal_menu_shortcut();
                        }
                        if theme::chip_button(ui, tr(vi, "Done", "Xong"), 1).clicked() {
                            dismiss = true;
                        }
                    });
                    return;
                }
                ui.label(egui::RichText::new(tr(vi, "Add NoLineLimit shortcuts?", "Tạo lối tắt cho NoLineLimit?")).size(15.0).strong().color(theme::TEXT_PRIMARY));
                ui.add_space(6.0);
                ui.add(
                    egui::Label::new(
                        egui::RichText::new(tr(
                            vi,
                            "NoLineLimit runs from the file you downloaded. Pick where you want to open it from:",
                            "NoLineLimit chạy trực tiếp từ file bạn đã tải. Chọn nơi bạn muốn mở nó:",
                        ))
                        .size(11.5)
                        .color(theme::TEXT_MUTED),
                    )
                    .wrap(),
                );
                ui.add_space(10.0);
                let s = &mut self.shortcuts;
                toggle(ui, &mut s.prompt_desktop, kind_label(vi, ShortcutKind::Desktop));
                ui.add_space(6.0);
                toggle(ui, &mut s.prompt_menu, kind_label(vi, ShortcutKind::Menu));
                ui.add_space(6.0);
                if toggle(ui, &mut s.prompt_taskbar, taskbar_label(vi)) && s.prompt_taskbar {
                    s.prompt_menu = true;
                }
                ui.add(egui::Label::new(egui::RichText::new(taskbar_note(vi)).size(10.5).color(theme::TEXT_DIM)).wrap());
                ui.add_space(6.0);
                ui.add(egui::Label::new(egui::RichText::new(tray_note(vi)).size(10.5).color(theme::TEXT_DIM)).wrap());
                ui.add_space(12.0);
                let any = s.prompt_desktop || s.prompt_menu || s.prompt_taskbar;
                ui.horizontal(|ui| {
                    let create = ui.add_enabled_ui(any, |ui| theme::chip_button(ui, tr(vi, "Create shortcuts", "Tạo lối tắt"), 1)).inner;
                    if create.clicked() {
                        let jobs = prompt_jobs(self.shortcuts.prompt_desktop, self.shortcuts.prompt_menu, self.shortcuts.prompt_taskbar);
                        self.spawn_shortcut_jobs(ctx, jobs);
                        cfg.shortcut_prompt_done = true;
                        *cfg_changed = true;
                        self.shortcuts.prompt_closed = true;
                        self.shortcuts.prompt_pin_step = self.shortcuts.prompt_taskbar;
                    }
                    if theme::chip_button(ui, tr(vi, "Skip", "Bỏ qua"), 0).clicked() {
                        dismiss = true;
                    }
                });
                ui.add_space(6.0);
                ui.label(
                    egui::RichText::new(tr(vi, "You can change this later in Settings > Shortcuts.", "Có thể đổi lại sau trong Cài đặt > Lối tắt."))
                        .size(10.5)
                        .color(theme::TEXT_DIM),
                );
            });
        if !open || dismiss {
            if !cfg.shortcut_prompt_done {
                cfg.shortcut_prompt_done = true;
                *cfg_changed = true;
                if let Ok(mut st) = self.shared.lock() {
                    st.log(LogLevel::Info, "APP", "Shortcut setup skipped (Settings > Shortcuts to add them later)");
                }
            }
            self.shortcuts.prompt_closed = true;
            self.shortcuts.prompt_pin_step = false;
        }
    }

    fn render_job_result(&mut self, ui: &mut egui::Ui, vi: bool) {
        if self.shortcuts.busy.load(Ordering::SeqCst) {
            ui.horizontal(|ui| {
                ui.spinner();
                ui.label(egui::RichText::new(tr(vi, "Working…", "Đang thực hiện…")).size(11.0).color(theme::TEXT_MUTED));
            });
            return;
        }
        let last = self.shortcuts.result.lock().ok().and_then(|r| r.clone());
        if let Some((ok, text)) = last {
            let color = if ok { theme::SUCCESS_BRIGHT } else { theme::DANGER };
            ui.add(egui::Label::new(egui::RichText::new(text).size(10.5).color(color)).wrap());
        }
    }

    /// Settings > Shortcuts: which exist, with Create / Remove, and how to pin.
    pub(super) fn render_shortcut_settings(&mut self, ctx: &egui::Context, ui: &mut egui::Ui, vi: bool) {
        self.refresh_shortcut_status();
        let status = self.shortcuts.status;
        let busy = self.shortcuts.busy.load(Ordering::SeqCst);
        ui.label(egui::RichText::new(tr(vi, "Shortcuts", "Lối tắt")).size(12.0).strong().color(theme::TEXT_SECONDARY));
        ui.add_space(6.0);
        let mut jobs = Vec::new();
        for kind in [ShortcutKind::Desktop, ShortcutKind::Menu] {
            if !platform::shortcut_supported(kind) {
                continue;
            }
            let exists = status.has(kind);
            ui.horizontal(|ui| {
                ui.label(egui::RichText::new(kind_label(vi, kind)).size(12.0).color(theme::TEXT_SECONDARY));
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    ui.add_enabled_ui(!busy, |ui| {
                        if exists {
                            if theme::chip_button(ui, tr(vi, "Remove", "Xoá"), 2).clicked() {
                                jobs.push((kind, false));
                            }
                            if theme::chip_button(ui, tr(vi, "Re-create", "Tạo lại"), 0)
                                .on_hover_text(tr(vi, "Point it at this program file again (after moving it)", "Trỏ lại vào file chương trình này (khi đã di chuyển file)"))
                                .clicked()
                            {
                                jobs.push((kind, true));
                            }
                        } else if theme::chip_button(ui, tr(vi, "Create", "Tạo"), 1).clicked() {
                            jobs.push((kind, true));
                        }
                    });
                    if exists {
                        theme::badge(ui, tr(vi, "Created", "Đã có"), theme::SUCCESS_BRIGHT);
                    } else {
                        theme::badge(ui, tr(vi, "None", "Chưa có"), theme::TEXT_DIM);
                    }
                });
            });
            ui.add_space(4.0);
        }
        ui.horizontal(|ui| {
            ui.label(egui::RichText::new(taskbar_label(vi)).size(12.0).color(theme::TEXT_SECONDARY));
            ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                let txt = if self.shortcuts.pin_help { tr(vi, "Hide steps", "Ẩn hướng dẫn") } else { tr(vi, "How to pin", "Cách ghim") };
                if theme::chip_button(ui, txt, 0).clicked() {
                    self.shortcuts.pin_help = !self.shortcuts.pin_help;
                }
                match status.taskbar {
                    Some(true) => theme::badge(ui, tr(vi, "Pinned", "Đã ghim"), theme::SUCCESS_BRIGHT),
                    Some(false) => theme::badge(ui, tr(vi, "Not pinned", "Chưa ghim"), theme::TEXT_DIM),
                    None => {}
                }
            });
        });
        if self.shortcuts.pin_help {
            ui.add_space(6.0);
            card_frame().fill(theme::BG_INSET).inner_margin(10.0).show(ui, |ui| {
                ui.set_width(ui.available_width());
                ui.add(egui::Label::new(egui::RichText::new(taskbar_note(vi)).size(11.0).color(theme::TEXT_MUTED)).wrap());
                ui.add_space(5.0);
                for step in pin_steps(vi) {
                    ui.add(egui::Label::new(egui::RichText::new(step).size(11.5).color(theme::TEXT_SECONDARY)).wrap());
                    ui.add_space(2.0);
                }
                ui.add_space(5.0);
                ui.horizontal_wrapped(|ui| {
                    ui.add_enabled_ui(!busy, |ui| {
                        if status.menu {
                            if theme::chip_button(ui, open_menu_label(vi), 0).clicked() {
                                platform::reveal_menu_shortcut();
                            }
                        } else if theme::chip_button(ui, tr(vi, "Create the menu shortcut first", "Tạo lối tắt trong menu trước"), 1).clicked() {
                            jobs.push((ShortcutKind::Menu, true));
                        }
                    });
                });
            });
        }
        ui.add_space(4.0);
        ui.add(egui::Label::new(egui::RichText::new(tray_note(vi)).size(10.5).color(theme::TEXT_DIM)).wrap());
        if busy || self.shortcuts.result.lock().map(|r| r.is_some()).unwrap_or(false) {
            ui.add_space(4.0);
            self.render_job_result(ui, vi);
        }
        if !jobs.is_empty() {
            if let Ok(mut r) = self.shortcuts.result.lock() {
                *r = None;
            }
            self.spawn_shortcut_jobs(ctx, jobs);
        }
    }
}

fn toggle(ui: &mut egui::Ui, on: &mut bool, label: &str) -> bool {
    theme::toggle_row(ui, on, label)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn prompt_only_on_packaged_runs_until_answered() {
        let mut cfg = LauncherConfig::default();
        assert!(should_prompt(&cfg, false));
        assert!(!should_prompt(&cfg, true), "never on a dev run");
        cfg.shortcut_prompt_done = true;
        assert!(!should_prompt(&cfg, false), "asked once only");
    }

    #[test]
    fn taskbar_choice_adds_the_menu_shortcut() {
        assert_eq!(prompt_jobs(true, true, false), vec![(ShortcutKind::Desktop, true), (ShortcutKind::Menu, true)]);
        assert_eq!(prompt_jobs(false, false, true), vec![(ShortcutKind::Menu, true)]);
        assert_eq!(prompt_jobs(true, false, false), vec![(ShortcutKind::Desktop, true)]);
        assert!(prompt_jobs(false, false, false).is_empty());
    }
}
