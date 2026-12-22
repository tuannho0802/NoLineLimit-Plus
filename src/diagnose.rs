//! Works out why the overlay is not running in TradingView, from what the CDP watcher saw, and
//! turns it into a message with steps the user can follow (shown on the Home tab).

use std::time::Duration;

/// What happened to one TradingView page the launcher tried to use.
#[derive(Clone, Debug, PartialEq, Eq, Default)]
pub enum PagePhase {
    /// WebSocket being opened / script being sent.
    #[default]
    Connecting,
    /// Script sent; waiting for the overlay to answer the health check.
    Injected,
    /// The overlay answers and is drawing.
    Running,
    /// The WebSocket to the page could not be opened.
    ConnectFailed(String),
    /// The overlay script threw while starting.
    ScriptError(String),
}

/// One page as seen by the launcher, with the overlay's own health report.
#[derive(Clone, Debug, Default)]
pub struct PageHealth {
    pub title: String,
    pub url: String,
    pub phase: PagePhase,
    /// Seconds since the script was sent (None before that).
    pub injected_secs: Option<u64>,
    /// Overlay build reported by the page ("" = not answered yet / not there).
    pub build: String,
    pub version: String,
    /// The page answered but has no overlay object (it did not start).
    pub missing: bool,
    pub chart: bool,
    /// How long the overlay has had no chart (seconds).
    pub no_chart_secs: u64,
    pub render_errors: u64,
    pub last_error: String,
    /// Time since the overlay's last animation frame (ms), -1 unknown; only meaningful when visible.
    pub frame_ago_ms: i64,
    pub hidden: bool,
}

/// What the CDP endpoint answered.
#[derive(Clone, Debug, Default)]
pub struct CdpProbe {
    /// "Browser" from /json/version, e.g. "Chrome/136.0..." (empty when not read).
    pub browser: String,
    pub user_agent: String,
    /// Page targets seen (title, url) and how many of them are TradingView charts.
    pub pages: Vec<(String, String)>,
    pub matched: usize,
    /// Seconds the port has been reachable without any chart page.
    pub no_chart_page_secs: u64,
}

impl CdpProbe {
    /// The process answering on the port is TradingView Desktop (Electron app).
    pub fn is_tradingview_app(&self) -> bool {
        let ua = self.user_agent.to_lowercase();
        ua.contains("tradingview")
            || self
                .pages
                .iter()
                .any(|(t, u)| t.to_lowercase().contains("tradingview") || u.to_lowercase().contains("tradingview"))
    }
}

pub struct DiagInput<'a> {
    pub tv_running: bool,
    pub cdp_ok: bool,
    /// Seconds the port has been unreachable while TradingView runs.
    pub unreachable_secs: u64,
    pub launching: bool,
    pub auto_inject: bool,
    pub port: u16,
    pub probe: &'a CdpProbe,
    pub pages: &'a [PageHealth],
    /// Build id of the overlay this launcher injects.
    pub our_build: &'a str,
    /// Any page connected through the user's own browser / web profile counts as working.
    pub other_connected: usize,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[allow(dead_code)]
pub enum DiagLevel {
    Info,
    Warn,
    Error,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum DiagAction {
    /// Restart TradingView Desktop with the debug switch.
    RestartTv,
    /// Reload the TradingView pages (overlay starts again).
    ReloadPages,
    /// Turn on "Auto-inject".
    EnableAutoInject,
    /// Use another CDP port (9333) and restart TradingView.
    UseOtherPort,
    /// Copy a text report (for a bug report).
    CopyReport,
    /// Open the activity log file.
    OpenLog,
}

#[derive(Clone, Debug)]
pub struct Diagnosis {
    pub level: DiagLevel,
    pub code: &'static str,
    pub title: String,
    pub detail: String,
    pub steps: Vec<String>,
    pub actions: Vec<DiagAction>,
}

fn t(vi: bool, en: &str, v: &str) -> String {
    if vi { v.to_string() } else { en.to_string() }
}

fn short(s: &str, n: usize) -> String {
    let s = s.trim();
    if s.chars().count() <= n {
        s.to_string()
    } else {
        format!("{}…", s.chars().take(n).collect::<String>())
    }
}

pub const UNREACHABLE_GRACE: Duration = Duration::from_secs(15);
const NO_CHART_PAGE_GRACE_SECS: u64 = 12;
const NOT_STARTED_GRACE_SECS: u64 = 12;
const NO_CHART_GRACE_SECS: u64 = 25;

/// The most important problem, or None when everything works (or nothing is expected yet).
pub fn diagnose(i: &DiagInput, vi: bool) -> Option<Diagnosis> {
    let running = i.pages.iter().filter(|p| p.phase == PagePhase::Running && !p.missing).count();

    // 1. Pages where the overlay is in trouble (most specific first).
    for p in i.pages {
        if let PagePhase::ScriptError(e) = &p.phase {
            return Some(Diagnosis {
                level: DiagLevel::Error,
                code: "script_error",
                title: t(vi, "The overlay crashed while starting", "Overlay bị lỗi khi khởi động"),
                detail: format!("{} — {}", short(&p.title, 40), short(e, 160)),
                steps: vec![
                    t(vi, "Click \"Reload chart\" (or press Ctrl+R in TradingView).", "Bấm \"Tải lại biểu đồ\" (hoặc nhấn Ctrl+R trong TradingView)."),
                    t(vi, "Still failing: click \"Copy report\" and send it with the log file.", "Vẫn lỗi: bấm \"Sao chép báo cáo\" và gửi kèm file nhật ký."),
                ],
                actions: vec![DiagAction::ReloadPages, DiagAction::CopyReport, DiagAction::OpenLog],
            });
        }
    }
    for p in i.pages {
        if let PagePhase::ConnectFailed(e) = &p.phase {
            return Some(Diagnosis {
                level: DiagLevel::Error,
                code: "connect_failed",
                title: t(vi, "Could not connect to the TradingView page", "Không kết nối được vào trang TradingView"),
                detail: short(e, 160),
                steps: vec![
                    t(vi, "Click \"Restart TradingView (Debug)\".", "Bấm \"Khởi động lại TradingView (Debug)\"."),
                    t(vi, "Close any DevTools / other debugging tool attached to TradingView.", "Đóng DevTools hoặc công cụ debug khác đang gắn vào TradingView."),
                    t(vi, "Antivirus / firewall: allow NoLineLimit to connect to 127.0.0.1.", "Phần mềm diệt virus / tường lửa: cho phép NoLineLimit kết nối tới 127.0.0.1."),
                ],
                actions: vec![DiagAction::RestartTv, DiagAction::OpenLog],
            });
        }
    }
    for p in i.pages {
        let other_build = !p.build.is_empty() && !i.our_build.is_empty() && p.build != i.our_build;
        if other_build {
            return Some(Diagnosis {
                level: DiagLevel::Warn,
                code: "other_build",
                title: t(vi, "TradingView is running a different overlay version", "TradingView đang chạy overlay của bản khác"),
                detail: format!(
                    "{} {} — {}",
                    t(vi, "Page has", "Trang đang có"),
                    if p.version.is_empty() { p.build.clone() } else { format!("{} ({})", p.version, p.build) },
                    t(
                        vi,
                        "usually an older NoLineLimit (installed copy or a local build) injected it.",
                        "thường do một NoLineLimit khác (bản cài đặt hoặc bản chạy local) đã inject trước."
                    ),
                ),
                steps: vec![
                    t(vi, "Quit the other NoLineLimit (tray icon → Quit).", "Thoát NoLineLimit còn lại (biểu tượng ở khay hệ thống → Thoát)."),
                    t(vi, "Click \"Reload chart\" so this version is loaded.", "Bấm \"Tải lại biểu đồ\" để nạp bản này."),
                ],
                actions: vec![DiagAction::ReloadPages],
            });
        }
        let waited = p.injected_secs.unwrap_or(0);
        if (p.phase == PagePhase::Injected && waited >= NOT_STARTED_GRACE_SECS) || (p.missing && waited >= NOT_STARTED_GRACE_SECS) {
            return Some(Diagnosis {
                level: DiagLevel::Error,
                code: "not_started",
                title: t(vi, "Injected, but the overlay did not start", "Đã inject nhưng overlay không chạy"),
                detail: format!(
                    "{} — {}",
                    short(&p.title, 40),
                    t(
                        vi,
                        "the page did not load the overlay (page still loading, blocked script or an old overlay in the page).",
                        "trang chưa nạp overlay (trang còn đang tải, script bị chặn hoặc còn overlay cũ trong trang)."
                    )
                ),
                steps: vec![
                    t(vi, "Click \"Reload chart\".", "Bấm \"Tải lại biểu đồ\"."),
                    t(vi, "Still nothing: click \"Restart TradingView (Debug)\".", "Vẫn không có: bấm \"Khởi động lại TradingView (Debug)\"."),
                    t(vi, "Then \"Copy report\" and send it with the log file.", "Sau đó \"Sao chép báo cáo\" và gửi kèm file nhật ký."),
                ],
                actions: vec![DiagAction::ReloadPages, DiagAction::RestartTv, DiagAction::CopyReport],
            });
        }
        if p.phase == PagePhase::Running && !p.hidden && p.frame_ago_ms > 8000 {
            return Some(Diagnosis {
                level: DiagLevel::Warn,
                code: "frozen",
                title: t(vi, "The overlay stopped drawing", "Overlay ngừng vẽ"),
                detail: format!("{} — {} s", short(&p.title, 40), p.frame_ago_ms / 1000),
                steps: vec![
                    t(vi, "Click \"Reload chart\".", "Bấm \"Tải lại biểu đồ\"."),
                    t(vi, "If it happens again, send the report.", "Nếu lặp lại, gửi báo cáo."),
                ],
                actions: vec![DiagAction::ReloadPages, DiagAction::CopyReport],
            });
        }
    }
    let any_chart = i.pages.iter().any(|p| p.phase == PagePhase::Running && p.chart);
    for p in i.pages {
        // Only chart pages: TradingView's other pages (news, screener...) have no chart on purpose.
        let chart_page = p.url.to_lowercase().contains("/chart");
        if !any_chart && chart_page && p.phase == PagePhase::Running && !p.chart && !p.hidden && p.no_chart_secs >= NO_CHART_GRACE_SECS {
            return Some(Diagnosis {
                level: DiagLevel::Warn,
                code: "no_chart",
                title: t(vi, "The overlay runs, but no chart was found", "Overlay đã chạy nhưng không tìm thấy biểu đồ"),
                detail: short(&p.title, 60),
                steps: vec![
                    t(vi, "Open a chart (Chart tab) in TradingView.", "Mở một biểu đồ (tab Biểu đồ) trong TradingView."),
                    t(vi, "If a chart is open: click \"Reload chart\".", "Nếu đã mở biểu đồ: bấm \"Tải lại biểu đồ\"."),
                ],
                actions: vec![DiagAction::ReloadPages],
            });
        }
    }
    for p in i.pages {
        if p.render_errors > 0 && !p.last_error.is_empty() {
            return Some(Diagnosis {
                level: DiagLevel::Warn,
                code: "render_errors",
                title: t(vi, "Some drawings fail to draw", "Có hình vẽ bị lỗi khi hiển thị"),
                detail: format!("{} ({}×)", short(&p.last_error, 160), p.render_errors),
                steps: vec![
                    t(vi, "Other drawings keep working. Undo the last change (Ctrl+Z) if it started after an edit.", "Các hình khác vẫn chạy bình thường. Hoàn tác thay đổi gần nhất (Ctrl+Z) nếu lỗi xuất hiện sau khi sửa."),
                    t(vi, "Send the report so it can be fixed.", "Gửi báo cáo để được sửa."),
                ],
                actions: vec![DiagAction::CopyReport, DiagAction::OpenLog],
            });
        }
    }
    if running > 0 || i.other_connected > 0 {
        return None;
    }

    // 2. Nothing injected: why?
    if !i.tv_running && !i.cdp_ok {
        return None; // TradingView is simply not open; the Open App button covers it.
    }
    if !i.auto_inject {
        return Some(Diagnosis {
            level: DiagLevel::Warn,
            code: "auto_inject_off",
            title: t(vi, "Auto-inject is off", "Tự động inject đang tắt"),
            detail: t(vi, "TradingView is open, but NoLineLimit does not inject on its own.", "TradingView đang mở nhưng NoLineLimit không tự inject."),
            steps: vec![t(vi, "Click \"Turn on auto-inject\" (Settings → Auto-inject).", "Bấm \"Bật tự động inject\" (Cài đặt → Tự động inject).")],
            actions: vec![DiagAction::EnableAutoInject],
        });
    }
    if i.tv_running && !i.cdp_ok {
        if i.launching || i.unreachable_secs < UNREACHABLE_GRACE.as_secs() {
            return None;
        }
        return Some(Diagnosis {
            level: DiagLevel::Error,
            code: "no_debug",
            title: t(vi, "TradingView is open but not in Debug mode", "TradingView đang mở nhưng chưa ở chế độ Debug"),
            detail: format!(
                "{} {}.",
                t(vi, "Nothing answers on debug port", "Không có gì trả lời ở cổng Debug"),
                i.port
            ),
            steps: vec![
                t(vi, "Click \"Restart TradingView (Debug)\" — TradingView closes and opens again.", "Bấm \"Khởi động lại TradingView (Debug)\" — TradingView sẽ tắt và mở lại."),
                t(vi, "Still failing: quit TradingView completely (also from the tray), then click \"Open App\".", "Vẫn lỗi: thoát hẳn TradingView (cả ở khay hệ thống) rồi bấm \"Mở App\"."),
                t(vi, "Pick TradingView.exe in Settings → TradingView path if it is installed in an unusual place.", "Chọn file TradingView.exe ở Cài đặt → Đường dẫn TradingView nếu cài ở chỗ khác."),
                t(vi, "Antivirus / firewall: allow NoLineLimit on 127.0.0.1.", "Phần mềm diệt virus / tường lửa: cho phép NoLineLimit dùng 127.0.0.1."),
            ],
            actions: vec![DiagAction::RestartTv, DiagAction::OpenLog],
        });
    }
    if i.cdp_ok && i.probe.matched == 0 {
        let foreign = !i.probe.browser.is_empty() && !i.probe.is_tradingview_app();
        if foreign && i.probe.no_chart_page_secs >= 4 {
            return Some(Diagnosis {
                level: DiagLevel::Error,
                code: "port_taken",
                title: format!("{} {} {}", t(vi, "Port", "Cổng"), i.port, t(vi, "is used by another app", "đang bị ứng dụng khác dùng")),
                detail: format!(
                    "{} {} {}",
                    t(vi, "The port answers as", "Cổng đang được"),
                    short(if i.probe.user_agent.is_empty() { &i.probe.browser } else { &i.probe.user_agent }, 90),
                    t(vi, "— not TradingView, so TradingView cannot use it.", "trả lời — không phải TradingView, nên TradingView không dùng được cổng này.")
                ),
                steps: vec![
                    t(vi, "Click \"Use port 9333\" — the port changes and TradingView restarts.", "Bấm \"Dùng cổng 9333\" — đổi cổng và khởi động lại TradingView."),
                    t(vi, "Or close the app that uses the port (browser / editor started with remote debugging).", "Hoặc đóng ứng dụng đang dùng cổng (trình duyệt / editor đang bật remote debugging)."),
                ],
                actions: vec![DiagAction::UseOtherPort, DiagAction::OpenLog],
            });
        }
        if i.probe.no_chart_page_secs >= NO_CHART_PAGE_GRACE_SECS {
            let seen: Vec<String> = i
                .probe
                .pages
                .iter()
                .take(3)
                .map(|(title, url)| format!("• {} — {}", short(title, 30), short(url, 60)))
                .collect();
            let mut detail = t(
                vi,
                "Debug is ready, but there is no TradingView chart page to inject into.",
                "Debug đã sẵn sàng nhưng chưa có trang biểu đồ TradingView nào để inject.",
            );
            if !seen.is_empty() {
                detail.push('\n');
                detail.push_str(&t(vi, "Pages seen:", "Các trang đang thấy:"));
                for s in seen {
                    detail.push('\n');
                    detail.push_str(&s);
                }
            }
            return Some(Diagnosis {
                level: DiagLevel::Warn,
                code: "no_chart_page",
                title: t(vi, "No chart page found", "Chưa thấy trang biểu đồ"),
                detail,
                steps: vec![
                    t(vi, "Open a chart in TradingView (sign in first if asked).", "Mở một biểu đồ trong TradingView (đăng nhập trước nếu được hỏi)."),
                    t(vi, "Chart open but still not injected: click \"Restart TradingView (Debug)\".", "Đã mở biểu đồ mà vẫn không inject: bấm \"Khởi động lại TradingView (Debug)\"."),
                    t(vi, "Still failing: \"Copy report\" and send it (it lists the pages seen).", "Vẫn lỗi: \"Sao chép báo cáo\" và gửi (báo cáo có danh sách trang)."),
                ],
                actions: vec![DiagAction::RestartTv, DiagAction::CopyReport],
            });
        }
    }
    None
}

/// Plain-text report for bug reports (Copy report button).
pub fn report(i: &DiagInput, d: Option<&Diagnosis>) -> String {
    let mut s = String::new();
    s.push_str(&format!("NoLineLimit v{} on {}\n", env!("CARGO_PKG_VERSION"), std::env::consts::OS));
    if let Some(d) = d {
        s.push_str(&format!("Problem: [{}] {}\n{}\n", d.code, d.title, d.detail));
    }
    s.push_str(&format!(
        "tv_running={} cdp_ok={} port={} auto_inject={} launching={} unreachable_secs={}\n",
        i.tv_running, i.cdp_ok, i.port, i.auto_inject, i.launching, i.unreachable_secs
    ));
    s.push_str(&format!("cdp browser={} ua={}\n", i.probe.browser, i.probe.user_agent));
    s.push_str(&format!("overlay build={} other_connected={}\n", i.our_build, i.other_connected));
    s.push_str(&format!("page targets ({} matched):\n", i.probe.matched));
    for (title, url) in &i.probe.pages {
        s.push_str(&format!("  - {} | {}\n", title, url));
    }
    s.push_str("injected pages:\n");
    for p in i.pages {
        s.push_str(&format!(
            "  - {} | {:?} | build={} {} chart={} errors={} last_error={} frame_ago_ms={} hidden={}\n",
            p.title, p.phase, p.build, p.version, p.chart, p.render_errors, p.last_error, p.frame_ago_ms, p.hidden
        ));
    }
    s
}

#[cfg(test)]
mod tests {
    use super::*;

    fn input<'a>(probe: &'a CdpProbe, pages: &'a [PageHealth]) -> DiagInput<'a> {
        DiagInput {
            tv_running: true,
            cdp_ok: true,
            unreachable_secs: 0,
            launching: false,
            auto_inject: true,
            port: 9222,
            probe,
            pages,
            our_build: "abc123",
            other_connected: 0,
        }
    }

    #[test]
    fn healthy_overlay_has_no_problem() {
        let probe = CdpProbe { matched: 1, ..Default::default() };
        let pages = [PageHealth { phase: PagePhase::Running, build: "abc123".into(), chart: true, ..Default::default() }];
        assert!(diagnose(&input(&probe, &pages), true).is_none());
    }

    #[test]
    fn tv_closed_is_not_a_problem() {
        let probe = CdpProbe::default();
        let mut i = input(&probe, &[]);
        i.tv_running = false;
        i.cdp_ok = false;
        assert!(diagnose(&i, true).is_none());
    }

    #[test]
    fn tv_without_debug_port_after_grace() {
        let probe = CdpProbe::default();
        let mut i = input(&probe, &[]);
        i.cdp_ok = false;
        i.unreachable_secs = 3;
        assert!(diagnose(&i, true).is_none(), "grace period");
        i.unreachable_secs = 20;
        let d = diagnose(&i, true).unwrap();
        assert_eq!(d.code, "no_debug");
        assert!(d.actions.contains(&DiagAction::RestartTv));
    }

    #[test]
    fn port_used_by_another_app() {
        let probe = CdpProbe {
            browser: "Chrome/140.0".into(),
            user_agent: "Mozilla/5.0 ... Chrome/140.0 Safari/537.36".into(),
            pages: vec![("New Tab".into(), "chrome://newtab/".into())],
            matched: 0,
            no_chart_page_secs: 6,
        };
        let d = diagnose(&input(&probe, &[]), true).unwrap();
        assert_eq!(d.code, "port_taken");
        assert!(d.actions.contains(&DiagAction::UseOtherPort));
    }

    #[test]
    fn tradingview_without_chart_page_lists_pages() {
        let probe = CdpProbe {
            browser: "Chrome/134.0".into(),
            user_agent: "Mozilla/5.0 TradingView/2.14.0 Electron/35".into(),
            pages: vec![("TradingView".into(), "file:///app/index.html".into())],
            matched: 0,
            no_chart_page_secs: 15,
        };
        let d = diagnose(&input(&probe, &[]), false).unwrap();
        assert_eq!(d.code, "no_chart_page");
        assert!(d.detail.contains("file:///app/index.html"));
    }

    #[test]
    fn script_error_wins() {
        let probe = CdpProbe { matched: 1, ..Default::default() };
        let pages = [PageHealth { phase: PagePhase::ScriptError("TypeError: x is undefined".into()), ..Default::default() }];
        let d = diagnose(&input(&probe, &pages), true).unwrap();
        assert_eq!(d.code, "script_error");
        assert!(d.detail.contains("TypeError"));
    }

    #[test]
    fn other_build_and_not_started() {
        let probe = CdpProbe { matched: 1, ..Default::default() };
        let pages = [PageHealth { phase: PagePhase::Running, build: "old999".into(), version: "v1.0.4".into(), chart: true, ..Default::default() }];
        assert_eq!(diagnose(&input(&probe, &pages), true).unwrap().code, "other_build");
        let pages = [PageHealth { phase: PagePhase::Injected, injected_secs: Some(20), ..Default::default() }];
        assert_eq!(diagnose(&input(&probe, &pages), true).unwrap().code, "not_started");
        let pages = [PageHealth { phase: PagePhase::Injected, injected_secs: Some(3), ..Default::default() }];
        assert!(diagnose(&input(&probe, &pages), true).is_none(), "still starting");
    }

    #[test]
    fn overlay_build_id_is_read_from_the_bundle() {
        let b = crate::cdp::overlay_build();
        assert_eq!(b.len(), 12, "build id: {b:?}");
        assert!(b.chars().all(|c| c.is_ascii_hexdigit()));
    }

    #[test]
    fn auto_inject_off() {
        let probe = CdpProbe { matched: 1, ..Default::default() };
        let mut i = input(&probe, &[]);
        i.auto_inject = false;
        assert_eq!(diagnose(&i, true).unwrap().code, "auto_inject_off");
    }

    #[test]
    fn render_errors_are_reported() {
        let probe = CdpProbe { matched: 1, ..Default::default() };
        let pages = [PageHealth {
            phase: PagePhase::Running,
            build: "abc123".into(),
            chart: true,
            render_errors: 4,
            last_error: "shape fibo: boom".into(),
            ..Default::default()
        }];
        assert_eq!(diagnose(&input(&probe, &pages), true).unwrap().code, "render_errors");
    }
}
