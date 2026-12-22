use super::theme::{self, draw_chevron_button};
use super::{NoLineLimitApp, UiSnapshot};
use crate::i18n::tr;
use crate::updater::{spawn_apply_update, spawn_check_updates};
use eframe::egui;
use std::sync::Arc;

impl NoLineLimitApp {
    /// Inline markdown GitHub notes use: **bold**, `code`, [text](link) -> plain text.
    fn md_inline(text: &str) -> String {
        let mut out = text.replace("**", "").replace("__", "").replace('`', "");
        // [label](url) -> label
        while let Some(open) = out.find('[') {
            let Some(mid) = out[open..].find("](").map(|i| open + i) else { break };
            let Some(close) = out[mid..].find(')').map(|i| mid + i) else { break };
            let label = out[open + 1..mid].to_string();
            out.replace_range(open..=close, &label);
        }
        out
    }

    fn render_release_markdown(ui: &mut egui::Ui, body: &str, empty_fallback: &str, max_w: f32) {
        let trimmed = body.trim();
        if trimmed.is_empty() {
            ui.add(egui::Label::new(egui::RichText::new(empty_fallback).size(11.5).color(theme::TEXT_DIM)).wrap());
            return;
        }
        for raw_line in trimmed.lines() {
            let indent = raw_line.len() - raw_line.trim_start().len();
            let line = raw_line.trim();
            if line.is_empty() {
                ui.add_space(4.0);
                continue;
            }
            let numbered = line
                .split_once(". ")
                .filter(|(n, _)| !n.is_empty() && n.len() <= 3 && n.chars().all(|c| c.is_ascii_digit()));
            if let Some(heading) = line.strip_prefix("### ").or_else(|| line.strip_prefix("## ")).or_else(|| line.strip_prefix("# ")) {
                ui.add_space(3.0);
                ui.add(egui::Label::new(egui::RichText::new(Self::md_inline(heading.trim())).size(12.0).strong().color(egui::Color32::from_rgb(226, 232, 240))).wrap());
                ui.add_space(2.0);
            } else if let Some((marker, item)) = line
                .strip_prefix("- ")
                .or_else(|| line.strip_prefix("* "))
                .or_else(|| line.strip_prefix("+ "))
                .map(|b| ("•".to_string(), b))
                .or_else(|| numbered.map(|(n, rest)| (format!("{n}."), rest)))
            {
                let nest = (indent.min(8) as f32) * 4.0;
                ui.horizontal_top(|ui| {
                    ui.add_space(2.0 + nest);
                    ui.label(egui::RichText::new(marker).size(11.5).color(theme::ACCENT_LIGHT));
                    ui.vertical(|ui| {
                        ui.set_max_width((max_w - 22.0 - nest).max(120.0));
                        ui.add(egui::Label::new(egui::RichText::new(Self::md_inline(item.trim())).size(11.5).color(theme::TEXT_SECONDARY)).wrap());
                    });
                });
            } else {
                let is_bold_line = line.starts_with("**") && line.ends_with("**") && line.len() > 4;
                let mut rt = egui::RichText::new(Self::md_inline(line)).size(11.5).color(egui::Color32::from_rgb(186, 198, 214));
                if is_bold_line {
                    rt = rt.strong().color(egui::Color32::from_rgb(226, 232, 240));
                }
                ui.add(egui::Label::new(rt).wrap());
            }
        }
    }

    /// One release's notes in a card: tag, date and badge on top, the notes below.
    #[allow(clippy::too_many_arguments)]
    fn render_note_card(
        ui: &mut egui::Ui,
        vi: bool,
        badge: &str,
        badge_fg: egui::Color32,
        badge_bg: egui::Color32,
        border: egui::Color32,
        note: &crate::state::ReleaseNote,
        width: f32,
    ) {
        egui::Frame::none()
            .fill(egui::Color32::from_rgb(23, 29, 43))
            .stroke(egui::Stroke::new(1.0_f32, border))
            .rounding(10.0)
            .inner_margin(12.0)
            .show(ui, |ui| {
                ui.set_width(width);
                ui.set_max_width(width);
                ui.horizontal(|ui| {
                    egui::Frame::none()
                        .fill(badge_bg)
                        .rounding(5.0)
                        .inner_margin(egui::Margin { left: 7.0, right: 7.0, top: 2.0, bottom: 2.0 })
                        .show(ui, |ui| {
                            ui.label(egui::RichText::new(badge).size(10.0).strong().color(badge_fg));
                        });
                    ui.add_space(6.0);
                    let title = if note.name.is_empty() { note.tag.as_str() } else { note.name.as_str() };
                    ui.add(egui::Label::new(egui::RichText::new(title).size(12.5).strong().color(theme::TEXT_PRIMARY)).wrap());
                    if !note.date.is_empty() {
                        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                            ui.label(egui::RichText::new(&note.date).size(10.5).color(theme::TEXT_DIM));
                        });
                    }
                });
                ui.add_space(8.0);
                Self::render_release_markdown(
                    ui,
                    &note.body,
                    tr(vi, "No release notes were written for this version.", "Phiên bản này chưa có ghi chú phát hành."),
                    width,
                );
            });
    }

    pub(super) fn render_changelog_window(&mut self, ctx: &egui::Context, snap: &UiSnapshot) {
        let vi = snap.vi;
        let upd_checking = snap.upd_checking;
        let upd_downloading = snap.upd_downloading;
        let upd_progress = snap.upd_progress;
        let upd_info = &snap.upd_info;
        let upd_err = &snap.upd_err;
        if !self.show_changelog {
            return;
        }
        if ctx.input(|i| i.key_pressed(egui::Key::Escape)) {
            self.show_changelog = false;
            return;
        }
        let mut open = true;
        let screen = ctx.screen_rect();
        egui::Area::new(egui::Id::new("changelog_backdrop"))
            .fixed_pos(screen.min)
            .order(egui::Order::Middle)
            .show(ctx, |ui| {
                let (_, resp) = ui.allocate_exact_size(screen.size(), egui::Sense::click());
                ui.painter().rect_filled(screen, 0.0, egui::Color32::from_rgba_unmultiplied(6, 8, 13, 170));
                if resp.clicked() {
                    open = false;
                }
            });
        let win_w = (screen.width() - 28.0).clamp(300.0, 404.0);
        let win_h = (screen.height() - 44.0).clamp(300.0, 440.0);
        egui::Window::new(tr(vi, "Release Notes & Updates", "Nhật ký thay đổi & Cập nhật"))
            .order(egui::Order::Foreground)
            .open(&mut open)
            .collapsible(false)
            .resizable(false)
            .anchor(egui::Align2::CENTER_CENTER, egui::vec2(0.0, 0.0))
            .min_width(win_w)
            .max_width(win_w)
            .min_height(win_h)
            .max_height(win_h)
            .frame(
                egui::Frame::window(&ctx.style())
                    .fill(egui::Color32::from_rgb(18, 22, 32))
                    .stroke(egui::Stroke::new(1.0_f32, egui::Color32::from_rgb(42, 51, 70)))
                    .rounding(12.0)
                    .inner_margin(18.0),
            )
            .show(ctx, |ui| {
                ui.horizontal(|ui| {
                    let ver_txt = upd_info.as_ref().map(|u| u.tag_name.as_str()).unwrap_or(concat!("v", env!("CARGO_PKG_VERSION")));
                    ui.label(egui::RichText::new(format!("NoLineLimit {ver_txt}")).size(16.0).strong().color(theme::TEXT_PRIMARY));
                    if let Some(ref info) = upd_info {
                        if !info.release_sha.is_empty() {
                            egui::Frame::none()
                                .fill(egui::Color32::from_rgb(15, 24, 38))
                                .stroke(egui::Stroke::new(1.0_f32, egui::Color32::from_rgb(30, 58, 95)))
                                .rounding(5.0)
                                .inner_margin(egui::Margin::symmetric(6.0, 2.0))
                                .show(ui, |ui| {
                                    ui.label(egui::RichText::new(format!("#{}", info.release_sha)).size(10.5).monospace().color(egui::Color32::from_rgb(56, 189, 248)));
                                });
                        } else if !info.published_at.is_empty() {
                            ui.label(egui::RichText::new(format!("· {}", info.published_at)).size(11.5).color(theme::TEXT_MUTED));
                        }
                        ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                            let (badge, fg, bg) = if info.is_push_update {
                                (
                                    tr(vi, "Push Update", "Bản đẩy mới"),
                                    egui::Color32::from_rgb(56, 189, 248),
                                    egui::Color32::from_rgb(12, 36, 56),
                                )
                            } else if info.update_available {
                                (
                                    tr(vi, "New Release", "Phiên bản mới"),
                                    theme::ACCENT_LIGHT,
                                    egui::Color32::from_rgb(20, 33, 61),
                                )
                            } else {
                                (
                                    tr(vi, "Up to date", "Mới nhất"),
                                    egui::Color32::from_rgb(52, 211, 153),
                                    egui::Color32::from_rgb(11, 41, 32),
                                )
                            };
                            egui::Frame::none()
                                .fill(bg)
                                .rounding(99.0)
                                .inner_margin(egui::Margin { left: 9.0, right: 9.0, top: 3.0, bottom: 3.0 })
                                .show(ui, |ui| {
                                    ui.label(egui::RichText::new(badge).size(11.0).strong().color(fg));
                                });
                        });
                    }
                });
                ui.add_space(10.0);

                egui::ScrollArea::vertical().max_height((win_h - 115.0).max(180.0)).auto_shrink([false, false]).show(ui, |ui| {
                    let scroll_w = ui.available_width().max(200.0);
                    let card_inner_w = (scroll_w - 24.0).max(180.0);
                    ui.set_width(scroll_w);
                    ui.set_max_width(scroll_w);
                    if upd_checking {
                        ui.add_space(12.0);
                        ui.label(egui::RichText::new(tr(vi, "Checking GitHub Releases & main commits...", "Đang kiểm tra bản phát hành & thay đổi mới...")).color(theme::TEXT_MUTED));
                    } else if let Some(ref err) = upd_err {
                        ui.label(egui::RichText::new(err).color(theme::DANGER));
                    } else if let Some(ref info) = upd_info {
                        if let Some(ref bsha) = info.building_sha {
                            egui::Frame::none()
                                .fill(egui::Color32::from_rgb(38, 30, 14))
                                .stroke(egui::Stroke::new(1.0_f32, egui::Color32::from_rgb(180, 118, 18)))
                                .rounding(8.0)
                                .inner_margin(egui::Margin::symmetric(10.0, 7.0))
                                .show(ui, |ui| {
                                    ui.set_width((scroll_w - 22.0).max(180.0));
                                    let rel_txt = if info.release_sha.is_empty() {
                                        String::new()
                                    } else {
                                        format!(" ({}: #{})", tr(vi, "current release", "bản release hiện tại"), info.release_sha)
                                    };
                                    ui.add(
                                        egui::Label::new(
                                            egui::RichText::new(format!(
                                                "{} #{}{}",
                                                tr(vi, "GitHub CI is building newer push", "GitHub đang build bản đẩy mới"),
                                                bsha,
                                                rel_txt
                                            ))
                                            .size(11.0)
                                            .color(theme::WARNING),
                                        )
                                        .wrap(),
                                    );
                                });
                            ui.add_space(8.0);
                        }
                        // What's new: the release notes of every version newer than this one.
                        if !info.newer_notes.is_empty() {
                            ui.label(egui::RichText::new(tr(vi, "What's new", "Có gì mới")).size(12.0).strong().color(theme::TEXT_SECONDARY));
                            ui.add_space(6.0);
                            for (i, note) in info.newer_notes.iter().enumerate() {
                                if i > 0 {
                                    ui.add_space(8.0);
                                }
                                Self::render_note_card(
                                    ui,
                                    vi,
                                    if i == 0 { tr(vi, "LATEST", "MỚI NHẤT") } else { tr(vi, "NEWER", "MỚI HƠN") },
                                    theme::ACCENT_LIGHT,
                                    egui::Color32::from_rgb(20, 36, 68),
                                    if i == 0 { theme::ACCENT } else { egui::Color32::from_rgb(40, 50, 71) },
                                    note,
                                    card_inner_w,
                                );
                            }
                            ui.add_space(12.0);
                        }
                        // The version that is running, with the notes of its own release.
                        let current_tag = concat!("v", env!("CARGO_PKG_VERSION"));
                        let current_note = info.current_notes.clone().or_else(|| {
                            // GitHub API unavailable: show the latest release's notes if it is this version.
                            (crate::updater::parse_semver(&info.tag_name) == crate::updater::parse_semver(current_tag) && !info.body.is_empty()).then(|| {
                                crate::state::ReleaseNote {
                                    tag: info.tag_name.clone(),
                                    name: info.release_name.clone(),
                                    date: info.published_at.clone(),
                                    body: info.body.clone(),
                                }
                            })
                        });
                        let current_note = current_note.unwrap_or_else(|| crate::state::ReleaseNote {
                            tag: current_tag.to_string(),
                            name: current_tag.to_string(),
                            ..Default::default()
                        });
                        let in_use = if snap.dev_run { tr(vi, "IN USE (DEV)", "ĐANG DÙNG (DEV)") } else { tr(vi, "IN USE", "ĐANG DÙNG") };
                        Self::render_note_card(
                            ui,
                            vi,
                            in_use,
                            egui::Color32::from_rgb(52, 211, 153),
                            egui::Color32::from_rgb(11, 41, 32),
                            if info.update_available { egui::Color32::from_rgb(40, 50, 71) } else { theme::ACCENT },
                            &current_note,
                            card_inner_w,
                        );
                        ui.add_space(10.0);

                        egui::Frame::none()
                            .fill(egui::Color32::from_rgb(21, 27, 38))
                            .stroke(egui::Stroke::new(
                                1.0_f32,
                                if info.is_push_update { egui::Color32::from_rgb(56, 189, 248) } else { egui::Color32::from_rgb(38, 50, 72) },
                            ))
                            .rounding(10.0)
                            .inner_margin(12.0)
                            .show(ui, |ui| {
                                ui.set_width(card_inner_w);
                                ui.set_max_width(card_inner_w);
                                ui.horizontal(|ui| {
                                    egui::Frame::none()
                                        .fill(egui::Color32::from_rgb(12, 36, 56))
                                        .rounding(5.0)
                                        .inner_margin(egui::Margin { left: 7.0, right: 7.0, top: 2.0, bottom: 2.0 })
                                        .show(ui, |ui| {
                                            ui.label(egui::RichText::new(tr(vi, "PUSH UPDATE", "THAY ĐỔI ĐẨY MỚI")).size(10.0).strong().color(egui::Color32::from_rgb(56, 189, 248)));
                                        });
                                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                                        if draw_chevron_button(ui, self.expand_push_notes) {
                                            self.expand_push_notes = !self.expand_push_notes;
                                        }
                                        ui.label(egui::RichText::new("branch: main").size(10.5).color(theme::TEXT_DIM));
                                    });
                                });
                                if self.expand_push_notes {
                                    ui.add_space(8.0);
                                    if info.push_changes.is_empty() {
                                        ui.label(
                                            egui::RichText::new(tr(vi, "No push commit logs available.", "Chưa có dữ liệu thay đổi từ push mới."))
                                                .size(12.0)
                                                .color(theme::TEXT_DIM),
                                        );
                                    } else {
                                        for (idx, c) in info.push_changes.iter().enumerate() {
                                            if idx > 0 {
                                                ui.add_space(5.0);
                                            }
                                            ui.horizontal_top(|ui| {
                                                let is_rel = !info.release_sha.is_empty() && c.sha == info.release_sha;
                                                egui::Frame::none()
                                                    .fill(if is_rel { egui::Color32::from_rgb(14, 42, 62) } else { egui::Color32::from_rgb(15, 22, 34) })
                                                    .stroke(egui::Stroke::new(
                                                        1.0_f32,
                                                        if is_rel { egui::Color32::from_rgb(56, 189, 248) } else { egui::Color32::from_rgb(30, 46, 70) },
                                                    ))
                                                    .rounding(4.0)
                                                    .inner_margin(egui::Margin { left: 5.0, right: 5.0, top: 1.0, bottom: 1.0 })
                                                    .show(ui, |ui| {
                                                        ui.label(egui::RichText::new(&c.sha).size(10.5).monospace().color(egui::Color32::from_rgb(56, 189, 248)));
                                                    });
                                                ui.add_space(6.0);
                                                ui.vertical(|ui| {
                                                    ui.set_max_width((card_inner_w - 78.0).max(120.0));
                                                    ui.add(egui::Label::new(egui::RichText::new(&c.message).size(11.5).color(egui::Color32::from_rgb(226, 232, 240))).wrap());
                                                    if !c.date.is_empty() {
                                                        let meta = if is_rel {
                                                            format!("{} · {}", c.date, tr(vi, "in release", "trong release"))
                                                        } else {
                                                            c.date.clone()
                                                        };
                                                        ui.label(egui::RichText::new(meta).size(10.0).color(if is_rel { egui::Color32::from_rgb(56, 189, 248) } else { theme::TEXT_DIM }));
                                                    }
                                                });
                                            });
                                        }
                                    }
                                }
                            });
                    } else {
                        ui.label(egui::RichText::new(tr(vi, "Click 'Check again' to load release notes.", "Bấm 'Kiểm tra lại' để tải nhật ký thay đổi.")).color(theme::TEXT_MUTED));
                    }
                });

                ui.add_space(12.0);
                ui.horizontal(|ui| {
                    let chk_btn = egui::Button::new(egui::RichText::new(tr(vi, "Check again", "Kiểm tra lại")).size(12.0))
                        .fill(egui::Color32::from_rgb(30, 37, 54))
                        .rounding(8.0)
                        .min_size(egui::vec2(105.0, 32.0));
                    if ui.add_enabled(!upd_checking && !upd_downloading, chk_btn).clicked() {
                        spawn_check_updates(Arc::clone(&self.shared), true);
                    }
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        if snap.dev_run {
                            ui.label(
                                egui::RichText::new(tr(vi, "Dev run: not installed here", "Bản dev: không cài ở đây"))
                                    .size(11.0)
                                    .color(theme::TEXT_DIM),
                            );
                        } else if let Some(ref info) = upd_info {
                            if info.update_available && !info.asset_url.is_empty() {
                                let upd_btn = egui::Button::new(
                                    egui::RichText::new(if upd_downloading {
                                        let pct = upd_progress.map(|p| (p * 100.0).round() as u32).unwrap_or(0);
                                        format!("{} {}%", tr(vi, "Updating", "Đang tải"), pct)
                                    } else {
                                        tr(vi, "Update & Restart", "Cập nhật & Khởi động lại").to_string()
                                    })
                                    .size(12.0)
                                    .color(egui::Color32::WHITE)
                                    .strong(),
                                )
                                .fill(theme::ACCENT)
                                .rounding(8.0)
                                .min_size(egui::vec2(150.0, 32.0));
                                if ui.add_enabled(!upd_downloading, upd_btn).clicked() {
                                    spawn_apply_update(Arc::clone(&self.shared), info.asset_url.clone(), info.asset_stamp.clone());
                                }
                            }
                        }
                    });
                });
            });
        if !open {
            self.show_changelog = false;
        }
    }
}
