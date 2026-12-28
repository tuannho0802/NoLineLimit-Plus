//! "Backup" tab: automatic backups (interval and/or after every change), manual backup,
//! and the list of backups with pin / restore / delete.

use super::theme::{self, badge, card, chip_button, fmt_bytes, stat_tile, toggle_row};
use super::NoLineLimitApp;
use crate::backup::{self, BackupInfo, Kind};
use crate::config::LauncherConfig;
use crate::i18n::tr;
use crate::state::LogLevel;
use eframe::egui;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum PendingAction {
    Restore,
    Delete,
}

fn kind_label(vi: bool, k: Kind) -> (&'static str, egui::Color32) {
    match k {
        Kind::Interval => (tr(vi, "Scheduled", "Định kỳ"), theme::ACCENT_LIGHT),
        Kind::Edit => (tr(vi, "After edit", "Sau chỉnh sửa"), theme::SUCCESS_BRIGHT),
        Kind::Manual => (tr(vi, "Manual", "Thủ công"), theme::TEXT_SECONDARY),
        Kind::BeforeRestore => (tr(vi, "Before restore", "Trước khôi phục"), theme::WARN),
        Kind::Unknown => (tr(vi, "Backup", "Sao lưu"), theme::TEXT_MUTED),
    }
}

fn ago(vi: bool, epoch: i64) -> String {
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs() as i64).unwrap_or(0);
    let s = (now - epoch).max(0);
    if s < 60 {
        tr(vi, "just now", "vừa xong").to_string()
    } else if s < 3600 {
        format!("{} {}", s / 60, tr(vi, "min ago", "phút trước"))
    } else if s < 86_400 {
        format!("{} {}", s / 3600, tr(vi, "h ago", "giờ trước"))
    } else {
        format!("{} {}", s / 86_400, tr(vi, "days ago", "ngày trước"))
    }
}

impl NoLineLimitApp {
    fn reload_backups(&mut self) {
        self.backup_list = backup::list_backups().iter().map(|p| backup::backup_info(p)).collect();
        self.backup_loaded = true;
    }

    pub(super) fn render_backup_tab(&mut self, ui: &mut egui::Ui, vi: bool, cfg: &mut LauncherConfig, cfg_changed: &mut bool) {
        // Refresh when first shown or when the background thread wrote a new backup.
        let seq = self.shared.lock().map(|st| st.backup_list_seq).unwrap_or(0);
        if !self.backup_loaded || seq != self.backup_seen_seq {
            self.backup_seen_seq = seq;
            self.reload_backups();
        }
        if self.backup_confirm.as_ref().is_some_and(|(_, _, t)| t.elapsed() > Duration::from_secs(4)) {
            self.backup_confirm = None;
        }

        // ---- Summary ----
        let total_bytes: u64 = self.backup_list.iter().map(|b| b.bytes).sum();
        let pinned = self.backup_list.iter().filter(|b| b.pinned).count();
        let last = self.backup_list.first().map(|b| ago(vi, b.epoch)).unwrap_or_else(|| "—".to_string());
        ui.horizontal(|ui| {
            ui.spacing_mut().item_spacing.x = 8.0;
            let w = (ui.available_width() - 16.0) / 3.0;
            stat_tile(ui, w, tr(vi, "Last backup", "Bản gần nhất"), &last, theme::TEXT_PRIMARY);
            stat_tile(ui, w, tr(vi, "Backups", "Số bản"), &format!("{} ({pinned} {})", self.backup_list.len(), tr(vi, "pinned", "ghim")), theme::TEXT_PRIMARY);
            stat_tile(ui, w, tr(vi, "Disk", "Dung lượng"), &fmt_bytes(total_bytes), theme::TEXT_PRIMARY);
        });
        ui.add_space(10.0);

        // ---- Automatic backup ----
        card(ui, tr(vi, "Automatic backup", "Sao lưu tự động"), |ui| {
            if toggle_row(ui, &mut cfg.features.auto_backup, tr(vi, "Back up my drawings automatically", "Tự động sao lưu hình vẽ")) {
                *cfg_changed = true;
            }
            let on = cfg.features.auto_backup;
            ui.add_enabled_ui(on, |ui| {
                ui.add_space(10.0);
                ui.indent("bk_opts", |ui| {
                    if toggle_row(ui, &mut cfg.backup_on_change, tr(vi, "After every change to the drawings", "Sau mỗi thay đổi hình vẽ")) {
                        *cfg_changed = true;
                    }
                    ui.horizontal(|ui| {
                        ui.add_space(42.0);
                        ui.label(egui::RichText::new(tr(vi, "Wait until edits stop for", "Chờ ngừng chỉnh sửa")).size(11.0).color(theme::TEXT_MUTED));
                        if ui.add(egui::DragValue::new(&mut cfg.backup_change_delay_secs).range(0..=600).suffix(tr(vi, " s", " giây"))).changed() {
                            *cfg_changed = true;
                        }
                    });
                    ui.horizontal(|ui| {
                        ui.add_space(42.0);
                        ui.add(
                            egui::Label::new(
                                egui::RichText::new(tr(
                                    vi,
                                    "Dragging a drawing saves many times; the wait turns one edit into one backup. 0 = every save.",
                                    "Khi kéo một hình, dữ liệu được lưu nhiều lần; khoảng chờ gộp một lần sửa thành một bản. 0 = mỗi lần lưu.",
                                ))
                                .size(10.5)
                                .color(theme::TEXT_DIM),
                            )
                            .wrap(),
                        );
                    });
                    ui.add_space(8.0);
                    if toggle_row(ui, &mut cfg.backup_interval, tr(vi, "On a schedule", "Theo chu kỳ")) {
                        *cfg_changed = true;
                    }
                    ui.horizontal(|ui| {
                        ui.add_space(42.0);
                        ui.label(egui::RichText::new(tr(vi, "Every", "Mỗi")).size(11.0).color(theme::TEXT_MUTED));
                        if ui.add(egui::DragValue::new(&mut cfg.backup_every_hours).range(1..=168).suffix(tr(vi, " h", " giờ"))).changed() {
                            *cfg_changed = true;
                        }
                    });
                });
            });
            ui.add_space(10.0);
            ui.separator();
            ui.add_space(6.0);
            ui.label(egui::RichText::new(tr(vi, "Clean-up (pinned backups are never deleted)", "Dọn dẹp (bản đã ghim không bao giờ bị xoá)")).size(11.5).color(theme::TEXT_SECONDARY));
            ui.add_space(4.0);
            ui.horizontal(|ui| {
                ui.label(egui::RichText::new(tr(vi, "Keep the newest", "Giữ")).size(11.0).color(theme::TEXT_MUTED));
                if ui.add(egui::DragValue::new(&mut cfg.backup_keep).range(1..=1000).suffix(tr(vi, " backups", " bản mới nhất"))).changed() {
                    *cfg_changed = true;
                }
                ui.add_space(8.0);
                ui.label(egui::RichText::new(tr(vi, "and delete older than", "và xoá bản cũ hơn")).size(11.0).color(theme::TEXT_MUTED));
                if ui
                    .add(
                        egui::DragValue::new(&mut cfg.backup_keep_days)
                            .range(0..=3650)
                            .custom_formatter(|v, _| if v == 0.0 { "∞".to_string() } else { format!("{v}") })
                            .suffix(tr(vi, " days", " ngày")),
                    )
                    .changed()
                {
                    *cfg_changed = true;
                }
            });
        });
        ui.add_space(10.0);

        // ---- Actions + list ----
        let keep = cfg.backup_keep.max(1) as usize;
        let keep_days = cfg.backup_keep_days;
        card(ui, "", |ui| {
            ui.horizontal(|ui| {
                ui.label(egui::RichText::new(tr(vi, "Backups", "Các bản sao lưu")).size(13.0).strong().color(theme::TEXT_PRIMARY));
                ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                    if chip_button(ui, tr(vi, "Folder", "Thư mục"), 0).clicked() {
                        crate::platform::open_folder(&backup::backup_dir());
                    }
                    if chip_button(ui, tr(vi, "Back up now", "Sao lưu ngay"), 1).clicked() {
                        let res = backup::backup_now(keep, keep_days, Kind::Manual);
                        if let Ok(mut st) = self.shared.lock() {
                            match res {
                                Ok(Some(p)) => st.log(LogLevel::Success, "BACKUP", format!("Saved {}", p.display())),
                                Ok(None) => st.log(LogLevel::Info, "BACKUP", "No changes since the last backup"),
                                Err(e) => st.log(LogLevel::Error, "BACKUP", e),
                            }
                        }
                        self.reload_backups();
                    }
                });
            });
            ui.add_space(6.0);
            ui.horizontal(|ui| {
                for (i, label) in [tr(vi, "All", "Tất cả"), tr(vi, "Pinned", "Đã ghim"), tr(vi, "After edit", "Sau chỉnh sửa")].iter().enumerate() {
                    let on = self.backup_filter == i;
                    let b = egui::Button::new(egui::RichText::new(*label).size(11.0).color(if on { egui::Color32::WHITE } else { theme::TEXT_MUTED }))
                        .fill(if on { theme::BG_HOVER } else { egui::Color32::TRANSPARENT })
                        .stroke(egui::Stroke::new(1.0_f32, theme::BORDER))
                        .rounding(99.0);
                    if ui.add(b).clicked() {
                        self.backup_filter = i;
                    }
                }
            });
            ui.add_space(8.0);

            let rows: Vec<BackupInfo> = self
                .backup_list
                .iter()
                .filter(|b| match self.backup_filter {
                    1 => b.pinned,
                    2 => b.kind == Kind::Edit,
                    _ => true,
                })
                .take(200)
                .cloned()
                .collect();
            if rows.is_empty() {
                ui.label(egui::RichText::new(tr(vi, "No backups here yet.", "Chưa có bản sao lưu nào.")).size(11.5).color(theme::TEXT_DIM));
            }
            for b in rows {
                self.backup_row(ui, vi, &b, keep, keep_days);
                ui.add_space(6.0);
            }
            ui.add(
                egui::Label::new(
                    egui::RichText::new(tr(
                        vi,
                        "Restore first saves the current drawings (\"Before restore\"), then replaces them in every TradingView window: the app and every browser or Chrome profile, also ones opened later. Symbols the backup does not have are removed (they stay in \"Before restore\").",
                        "Khôi phục sẽ lưu hình vẽ hiện tại trước (\"Trước khôi phục\"), rồi thay hình vẽ trong mọi cửa sổ TradingView: app và mọi trình duyệt hoặc hồ sơ Chrome, kể cả cửa sổ mở sau. Mã không có trong bản sao lưu sẽ bị xoá (vẫn còn trong \"Trước khôi phục\").",
                    ))
                    .size(10.5)
                    .color(theme::TEXT_DIM),
                )
                .wrap(),
            );
        });
    }

    fn backup_row(&mut self, ui: &mut egui::Ui, vi: bool, b: &BackupInfo, keep: usize, keep_days: u32) {
        egui::Frame::none()
            .fill(theme::BG_INSET)
            .stroke(egui::Stroke::new(1.0_f32, if b.pinned { egui::Color32::from_rgb(120, 98, 30) } else { theme::BORDER }))
            .rounding(9.0)
            .inner_margin(egui::Margin::symmetric(10.0, 8.0))
            .show(ui, |ui| {
                ui.set_width(ui.available_width());
                ui.horizontal(|ui| {
                    ui.vertical(|ui| {
                        ui.horizontal(|ui| {
                            ui.label(egui::RichText::new(backup::format_local(b.epoch)).size(12.5).strong().color(theme::TEXT_PRIMARY))
                                .on_hover_text(format!("UTC {}\n{}", b.utc, b.path.display()));
                            ui.label(egui::RichText::new(ago(vi, b.epoch)).size(10.8).color(theme::TEXT_DIM));
                        });
                        let counts = match (b.drawings, b.symbols) {
                            (Some(d), Some(s)) => format!("{d} {} · {s} {}", tr(vi, "drawings", "hình"), tr(vi, "symbols", "mã")),
                            _ => tr(vi, "unreadable", "không đọc được").to_string(),
                        };
                        ui.horizontal(|ui| {
                            let (k, col) = kind_label(vi, b.kind);
                            badge(ui, k, col);
                            ui.label(egui::RichText::new(format!("{counts} · {}", fmt_bytes(b.bytes))).size(10.8).color(theme::TEXT_MUTED));
                        });
                    });
                    let confirming = |a: PendingAction| self.backup_confirm.as_ref().is_some_and(|(p, act, _)| p == &b.path && *act == a);
                    let del_confirm = confirming(PendingAction::Delete);
                    let res_confirm = confirming(PendingAction::Restore);
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        if chip_button(ui, if del_confirm { tr(vi, "Delete?", "Xoá?") } else { "✕" }, 2)
                            .on_hover_text(tr(vi, "Delete this backup", "Xoá bản này"))
                            .clicked()
                        {
                            if del_confirm {
                                self.backup_confirm = None;
                                if let Err(e) = backup::delete_backup(&b.path) {
                                    self.log(LogLevel::Error, e);
                                }
                                self.reload_backups();
                            } else {
                                self.backup_confirm = Some((b.path.clone(), PendingAction::Delete, Instant::now()));
                            }
                        }
                        if chip_button(ui, if res_confirm { tr(vi, "Sure?", "Chắc chưa?") } else { tr(vi, "Restore", "Khôi phục") }, if res_confirm { 1 } else { 0 }).clicked() {
                            if res_confirm {
                                self.backup_confirm = None;
                                self.restore_backup(&b.path, keep, keep_days);
                            } else {
                                self.backup_confirm = Some((b.path.clone(), PendingAction::Restore, Instant::now()));
                            }
                        }
                        let pin_txt = if b.pinned { "★" } else { "☆" };
                        if chip_button(ui, pin_txt, 0)
                            .on_hover_text(if b.pinned { tr(vi, "Unpin", "Bỏ ghim") } else { tr(vi, "Pin (never auto-deleted)", "Ghim (không bị tự xoá)") })
                            .clicked()
                        {
                            if let Err(e) = backup::set_pinned(&b.path, !b.pinned) {
                                self.log(LogLevel::Error, e);
                            }
                            self.reload_backups();
                        }
                    });
                });
            });
        if self.backup_confirm.is_some() {
            ui.ctx().request_repaint_after(Duration::from_millis(500));
        }
    }

    fn log(&self, level: LogLevel, msg: String) {
        if let Ok(mut st) = self.shared.lock() {
            st.log(level, "BACKUP", msg);
        }
    }

    /// Saves the current drawings first, then pushes the chosen backup to every open TradingView page.
    fn restore_backup(&mut self, path: &std::path::Path, keep: usize, keep_days: u32) {
        let path: PathBuf = path.to_path_buf();
        let safety = backup::backup_now(keep + 1, keep_days, Kind::BeforeRestore);
        // Stamped as the newest version of every symbol (and symbols the backup lacks as
        // deleted), so windows and profiles that were closed during the restore take it when
        // they open instead of bringing the replaced drawings back.
        let res = backup::read_backup(&path).and_then(|txt| crate::drawings_store::restore_backup_text(&crate::config::storage_path(), &txt));
        if let Ok(mut st) = self.shared.lock() {
            match res {
                Ok(txt) => {
                    let txt = Arc::new(txt);
                    st.restore_payload = Some(Arc::clone(&txt));
                    st.restore_seq += 1;
                    // Also the seed for reloads, and pushed to overlays that miss the restore call.
                    st.drawings_latest = Some(txt);
                    st.drawings_latest_writer = (String::new(), true);
                    st.drawings_write_seq += 1;
                    let note = match safety {
                        Ok(Some(_)) => " (current drawings backed up first)",
                        _ => "",
                    };
                    st.log(LogLevel::Success, "BACKUP", format!("Restored {}{note}", path.display()));
                }
                Err(e) => st.log(LogLevel::Error, "BACKUP", format!("Restore failed: {e}")),
            }
        }
        self.reload_backups();
    }
}
