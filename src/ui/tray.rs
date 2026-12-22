use crate::i18n::tray_labels;
use eframe::egui;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

pub struct TrayState {
    _tray: tray_icon::TrayIcon,
    pub show_item: tray_icon::menu::MenuItem,
    pub quit_item: tray_icon::menu::MenuItem,
    pub quit_requested: Arc<AtomicBool>,
}

fn restore_main_window(ctx: &egui::Context) {
    #[cfg(target_os = "windows")]
    crate::platform::focus_existing_window();
    ctx.send_viewport_cmd(egui::ViewportCommand::Visible(true));
    ctx.send_viewport_cmd(egui::ViewportCommand::Minimized(false));
    ctx.send_viewport_cmd(egui::ViewportCommand::Focus);
    ctx.request_repaint();
}

pub fn build_tray_icon(ctx: &egui::Context, vi: bool) -> Option<TrayState> {
    use tray_icon::menu::{Menu, MenuEvent, MenuItem};
    use tray_icon::{Icon, MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
    // Lets the window be screenshot-tested on machines without a system tray.
    if std::env::var_os("NLL_NO_TRAY").is_some() {
        return None;
    }

    let png_bytes = include_bytes!("../../assets/app.ico").get(22..)?;
    let png_icon = eframe::icon_data::from_png_bytes(png_bytes).ok()?;
    let icon = Icon::from_rgba(png_icon.rgba, png_icon.width, png_icon.height).ok()?;
    let menu = Menu::new();
    let (show_label, quit_label) = tray_labels(vi);
    let show_item = MenuItem::new(show_label, true, None);
    let quit_item = MenuItem::new(quit_label, true, None);
    let show_id = show_item.id().clone();
    let quit_id = quit_item.id().clone();
    let _ = menu.append(&show_item);
    let _ = menu.append(&quit_item);

    let quit_requested = Arc::new(AtomicBool::new(false));
    let quit_flag = Arc::clone(&quit_requested);
    let ctx_menu = ctx.clone();
    MenuEvent::set_event_handler(Some(move |ev: MenuEvent| {
        if ev.id == show_id {
            restore_main_window(&ctx_menu);
        } else if ev.id == quit_id {
            quit_flag.store(true, Ordering::SeqCst);
            ctx_menu.send_viewport_cmd(egui::ViewportCommand::Visible(true));
            ctx_menu.send_viewport_cmd(egui::ViewportCommand::Close);
            ctx_menu.request_repaint();
        }
    }));

    let ctx_click = ctx.clone();
    TrayIconEvent::set_event_handler(Some(move |ev: TrayIconEvent| {
        if matches!(
            ev,
            TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } | TrayIconEvent::DoubleClick {
                button: MouseButton::Left,
                ..
            }
        ) {
            restore_main_window(&ctx_click);
        }
    }));

    let tray = TrayIconBuilder::new()
        .with_menu(Box::new(menu))
        .with_tooltip("NoLineLimit")
        .with_icon(icon)
        .build()
        .ok()?;
    Some(TrayState {
        _tray: tray,
        show_item,
        quit_item,
        quit_requested,
    })
}
