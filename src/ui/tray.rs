use crate::i18n::tray_labels;
use eframe::egui;

pub struct TrayState {
    _tray: tray_icon::TrayIcon,
    pub show_item: tray_icon::menu::MenuItem,
    pub quit_item: tray_icon::menu::MenuItem,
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

    let png_icon = eframe::icon_data::from_png_bytes(&include_bytes!("../../assets/app.ico")[22..]).ok()?;
    let icon = Icon::from_rgba(png_icon.rgba, png_icon.width, png_icon.height).ok()?;
    let menu = Menu::new();
    let (show_label, quit_label) = tray_labels(vi);
    let show_item = MenuItem::new(show_label, true, None);
    let quit_item = MenuItem::new(quit_label, true, None);
    let show_id = show_item.id().clone();
    let quit_id = quit_item.id().clone();
    let _ = menu.append(&show_item);
    let _ = menu.append(&quit_item);

    let ctx_menu = ctx.clone();
    MenuEvent::set_event_handler(Some(move |ev: MenuEvent| {
        if ev.id == show_id {
            restore_main_window(&ctx_menu);
        } else if ev.id == quit_id {
            std::process::exit(0);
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
    })
}
