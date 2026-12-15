use crate::state::LogLevel;
use eframe::egui;

pub const BG_BASE: egui::Color32 = egui::Color32::from_rgb(15, 18, 25);
pub const BG_SURFACE: egui::Color32 = egui::Color32::from_rgb(22, 27, 38);
pub const BG_INSET: egui::Color32 = egui::Color32::from_rgb(14, 17, 24);
pub const BG_ELEVATED: egui::Color32 = egui::Color32::from_rgb(27, 32, 44);
pub const BG_HOVER: egui::Color32 = egui::Color32::from_rgb(38, 43, 54);
pub const BORDER: egui::Color32 = egui::Color32::from_rgb(38, 46, 64);
pub const BORDER_HOVER: egui::Color32 = egui::Color32::from_rgb(70, 78, 96);
pub const TEXT_PRIMARY: egui::Color32 = egui::Color32::from_rgb(241, 245, 249);
pub const TEXT_SECONDARY: egui::Color32 = egui::Color32::from_rgb(203, 213, 225);
pub const TEXT_BODY: egui::Color32 = egui::Color32::from_rgb(176, 185, 202);
pub const TEXT_MUTED: egui::Color32 = egui::Color32::from_rgb(148, 163, 184);
pub const TEXT_DIM: egui::Color32 = egui::Color32::from_rgb(100, 116, 139);
pub const ACCENT: egui::Color32 = egui::Color32::from_rgb(41, 98, 255);
pub const ACCENT_LIGHT: egui::Color32 = egui::Color32::from_rgb(96, 165, 250);
pub const WARNING: egui::Color32 = egui::Color32::from_rgb(251, 191, 36);
pub const SUCCESS: egui::Color32 = egui::Color32::from_rgb(16, 185, 129);
pub const SUCCESS_BRIGHT: egui::Color32 = egui::Color32::from_rgb(74, 222, 128);
pub const WARN: egui::Color32 = egui::Color32::from_rgb(245, 158, 11);
pub const DANGER: egui::Color32 = egui::Color32::from_rgb(248, 113, 113);

pub fn card_frame() -> egui::Frame {
    egui::Frame::none()
        .fill(BG_SURFACE)
        .stroke(egui::Stroke::new(1.0_f32, BORDER))
        .rounding(11.0)
}

pub fn toggle_row(ui: &mut egui::Ui, on: &mut bool, label: &str) -> bool {
    let mut changed = false;
    ui.horizontal(|ui| {
        let desired = egui::vec2(34.0, 19.0);
        let (rect, resp) = ui.allocate_exact_size(desired, egui::Sense::click());
        if resp.clicked() {
            *on = !*on;
            changed = true;
        }
        let how_on = ui.ctx().animate_bool(resp.id, *on);
        let bg = if *on {
            ACCENT
        } else if resp.hovered() {
            BG_HOVER
        } else {
            BG_ELEVATED
        };
        let stroke_col = if *on {
            ACCENT
        } else if resp.hovered() {
            BORDER_HOVER
        } else {
            BORDER
        };
        let radius = rect.height() * 0.5;
        ui.painter().rect_filled(rect, radius, bg);
        ui.painter().rect_stroke(rect, radius, egui::Stroke::new(1.0_f32, stroke_col));
        let circle_x = egui::lerp((rect.left() + radius)..=(rect.right() - radius), how_on);
        let center = egui::pos2(circle_x, rect.center().y);
        let thumb_col = if *on { egui::Color32::WHITE } else { TEXT_MUTED };
        ui.painter().circle_filled(center, radius - 3.0, thumb_col);
        ui.add_space(4.0);
        let lbl_resp = ui.add(
            egui::Label::new(egui::RichText::new(label).size(12.5).color(TEXT_SECONDARY))
                .wrap()
                .sense(egui::Sense::click()),
        );
        if lbl_resp.clicked() {
            *on = !*on;
            changed = true;
        }
    });
    changed
}

pub fn log_level_color(level: LogLevel) -> egui::Color32 {
    match level {
        LogLevel::Error => DANGER,
        LogLevel::Warn => WARN,
        LogLevel::Success => SUCCESS,
        LogLevel::Info => ACCENT_LIGHT,
        LogLevel::Debug => TEXT_DIM,
    }
}

pub fn load_system_font(ctx: &egui::Context) {
    let prop_candidates: &[&str] = &[
        r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\arial.ttf",
        "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/System/Library/Fonts/SFNS.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/TTF/DejaVuSans.ttf",
    ];
    let mono_candidates: &[&str] = &[
        r"C:\Windows\Fonts\consola.ttf",
        "/System/Library/Fonts/SFNSMono.ttf",
        "/System/Library/Fonts/Menlo.ttc",
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
    ];
    let mut fonts = egui::FontDefinitions::default();
    let mut loaded = false;
    for path in prop_candidates {
        if let Ok(bytes) = std::fs::read(path) {
            fonts.font_data.insert("sys_font".to_owned(), egui::FontData::from_owned(bytes));
            fonts.families.entry(egui::FontFamily::Proportional).or_default().insert(0, "sys_font".to_owned());
            loaded = true;
            break;
        }
    }
    for path in mono_candidates {
        if let Ok(bytes) = std::fs::read(path) {
            fonts.font_data.insert("sys_mono".to_owned(), egui::FontData::from_owned(bytes));
            fonts.families.entry(egui::FontFamily::Monospace).or_default().insert(0, "sys_mono".to_owned());
            loaded = true;
            break;
        }
    }
    if loaded {
        ctx.set_fonts(fonts);
    }
}

pub fn apply_visuals(ctx: &egui::Context) {
    let mut visuals = egui::Visuals::dark();
    visuals.window_fill = BG_BASE;
    visuals.panel_fill = BG_BASE;
    visuals.widgets.inactive.bg_fill = BG_ELEVATED;
    visuals.widgets.inactive.bg_stroke = egui::Stroke::new(1.0_f32, BORDER);
    visuals.widgets.hovered.bg_fill = BG_HOVER;
    visuals.widgets.hovered.bg_stroke = egui::Stroke::new(1.0_f32, BORDER_HOVER);
    visuals.selection.bg_fill = ACCENT;
    ctx.set_visuals(visuals);
}

pub fn draw_app_logo(ui: &mut egui::Ui) {
    let (rect, _) = ui.allocate_exact_size(egui::vec2(38.0, 38.0), egui::Sense::hover());
    let p = ui.painter();
    p.rect_filled(rect, 9.5, egui::Color32::from_rgb(37, 99, 235));
    let top_glow = egui::Rect::from_min_max(rect.min, egui::pos2(rect.max.x, rect.center().y));
    p.rect_filled(top_glow, 9.5, egui::Color32::from_rgba_unmultiplied(96, 165, 250, 48));
    p.rect_stroke(rect, 9.5, egui::Stroke::new(1.0_f32, egui::Color32::from_rgba_unmultiplied(147, 197, 253, 90)));
    let l = rect.left();
    let t = rect.top();
    let s = rect.width() / 28.0;
    let pt = |x: f32, y: f32| egui::pos2(l + x * s, t + y * s);
    let stroke = egui::Stroke::new(2.0_f32, egui::Color32::WHITE);
    p.line_segment([pt(7.5, 19.5), pt(11.5, 11.5)], stroke);
    p.line_segment([pt(11.5, 11.5), pt(16.0, 16.5)], stroke);
    p.line_segment([pt(16.0, 16.5), pt(20.5, 8.5)], stroke);
    for c in [pt(7.5, 19.5), pt(11.5, 11.5), pt(16.0, 16.5), pt(20.5, 8.5)] {
        p.circle_filled(c, 2.3 * s, egui::Color32::from_rgb(29, 78, 216));
        p.circle_stroke(c, 2.3 * s, egui::Stroke::new(1.4_f32, egui::Color32::WHITE));
    }
}

pub fn draw_chevron_button(ui: &mut egui::Ui, expanded: bool) -> bool {
    let (rect, resp) = ui.allocate_exact_size(egui::vec2(22.0, 20.0), egui::Sense::click());
    let col = if resp.hovered() { TEXT_PRIMARY } else { TEXT_MUTED };
    let c = rect.center();
    let stroke = egui::Stroke::new(1.6_f32, col);
    let p = ui.painter();
    if expanded {
        p.line_segment([egui::pos2(c.x - 4.0, c.y - 2.0), egui::pos2(c.x, c.y + 2.5)], stroke);
        p.line_segment([egui::pos2(c.x, c.y + 2.5), egui::pos2(c.x + 4.0, c.y - 2.0)], stroke);
    } else {
        p.line_segment([egui::pos2(c.x - 2.0, c.y - 4.0), egui::pos2(c.x + 2.5, c.y)], stroke);
        p.line_segment([egui::pos2(c.x + 2.5, c.y), egui::pos2(c.x - 2.0, c.y + 4.0)], stroke);
    }
    resp.clicked()
}

/// Full-width segmented tab bar. Returns the index that was clicked, if any.
pub fn tab_bar(ui: &mut egui::Ui, labels: &[String], selected: usize) -> Option<usize> {
    let mut clicked = None;
    let gap = 4.0;
    let n = labels.len().max(1) as f32;
    let w = ((ui.available_width() - gap * (n - 1.0)) / n).max(40.0);
    egui::Frame::none().fill(BG_INSET).rounding(9.0).inner_margin(3.0).show(ui, |ui| {
        ui.horizontal(|ui| {
            ui.spacing_mut().item_spacing.x = gap;
            let w = (w - 2.0).max(40.0);
            for (i, label) in labels.iter().enumerate() {
                let on = i == selected;
                let btn = egui::Button::new(
                    egui::RichText::new(label)
                        .size(12.0)
                        .strong()
                        .color(if on { egui::Color32::WHITE } else { TEXT_MUTED }),
                )
                .fill(if on { ACCENT } else { egui::Color32::TRANSPARENT })
                .stroke(egui::Stroke::NONE)
                .rounding(7.0)
                .min_size(egui::vec2(w, 30.0));
                if ui.add(btn).clicked() {
                    clicked = Some(i);
                }
            }
        });
    });
    clicked
}

/// Small section heading used inside cards.
pub fn section_label(ui: &mut egui::Ui, text: &str) {
    ui.label(egui::RichText::new(text).size(11.0).strong().color(TEXT_DIM));
}
