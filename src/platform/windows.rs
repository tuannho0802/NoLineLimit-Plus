use super::hidden_cmd;
use std::path::PathBuf;
use std::process::Command;
use std::time::Duration;

pub fn set_os_autostart(enabled: bool) -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let exe_str = exe.to_string_lossy().to_string();
    let _ = std::fs::remove_file(format!("{exe_str}:Zone.Identifier"));
    let key = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
    if enabled {
        let out = hidden_cmd("reg")
            .args(["add", key, "/v", "NoLineLimit", "/t", "REG_SZ", "/d", &format!("\"{exe_str}\" --background"), "/f"])
            .output()
            .map_err(|e| e.to_string())?;
        if !out.status.success() {
            return Err(String::from_utf8_lossy(&out.stderr).to_string());
        }
        let _ = hidden_cmd("reg")
            .args([
                "add",
                r"HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run",
                "/v",
                "NoLineLimit",
                "/t",
                "REG_BINARY",
                "/d",
                "020000000000000000000000",
                "/f",
            ])
            .output();
    } else {
        let _ = hidden_cmd("reg")
            .args(["delete", key, "/v", "NoLineLimit", "/f"])
            .output();
    }
    Ok(())
}

pub fn trim_working_set() {
    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentProcess() -> isize;
        fn SetProcessWorkingSetSize(hProcess: isize, dwMinimumWorkingSetSize: usize, dwMaximumWorkingSetSize: usize) -> i32;
    }
    unsafe {
        SetProcessWorkingSetSize(GetCurrentProcess(), usize::MAX, usize::MAX);
    }
}

pub fn hide_main_window() {
    #[link(name = "user32")]
    extern "system" {
        fn EnumWindows(lpEnumFunc: extern "system" fn(isize, isize) -> i32, lParam: isize) -> i32;
        fn GetWindowThreadProcessId(hWnd: isize, lpdwProcessId: *mut u32) -> u32;
        fn GetWindowTextW(hWnd: isize, lpString: *mut u16, nMaxCount: i32) -> i32;
        fn ShowWindow(hWnd: isize, nCmdShow: i32) -> i32;
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentProcessId() -> u32;
    }
    extern "system" fn enum_cb(hwnd: isize, lparam: isize) -> i32 {
        let mut pid: u32 = 0;
        unsafe {
            GetWindowThreadProcessId(hwnd, &mut pid);
            if pid == lparam as u32 {
                let mut buf = [0u16; 64];
                let len = GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
                if len > 0 {
                    let title = String::from_utf16_lossy(&buf[..len as usize]);
                    if title == "NoLineLimit" {
                        ShowWindow(hwnd, 0);
                    }
                }
            }
        }
        1
    }
    unsafe {
        let pid = GetCurrentProcessId();
        EnumWindows(enum_cb, pid as isize);
    }
}

pub fn set_dark_titlebar() -> bool {
    #[link(name = "user32")]
    extern "system" {
        fn EnumWindows(lpEnumFunc: extern "system" fn(isize, isize) -> i32, lParam: isize) -> i32;
        fn GetWindowThreadProcessId(hWnd: isize, lpdwProcessId: *mut u32) -> u32;
        fn GetWindowTextW(hWnd: isize, lpString: *mut u16, nMaxCount: i32) -> i32;
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentProcessId() -> u32;
    }
    #[link(name = "dwmapi")]
    extern "system" {
        fn DwmSetWindowAttribute(hwnd: isize, dw_attribute: u32, pv_attribute: *const i32, cb_attribute: u32) -> i32;
    }
    struct Ctx {
        pid: u32,
        applied: bool,
    }
    extern "system" fn enum_cb(hwnd: isize, lparam: isize) -> i32 {
        let ctx = unsafe { &mut *(lparam as *mut Ctx) };
        let mut pid: u32 = 0;
        unsafe {
            GetWindowThreadProcessId(hwnd, &mut pid);
            if pid == ctx.pid {
                let mut buf = [0u16; 64];
                let len = GetWindowTextW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
                if len > 0 && String::from_utf16_lossy(&buf[..len as usize]) == "NoLineLimit" {
                    let dark: i32 = 1;
                    let _ = DwmSetWindowAttribute(hwnd, 20, &dark, std::mem::size_of::<i32>() as u32);
                    ctx.applied = true;
                    return 0;
                }
            }
        }
        1
    }
    let mut ctx = Ctx {
        pid: unsafe { GetCurrentProcessId() },
        applied: false,
    };
    unsafe {
        EnumWindows(enum_cb, (&mut ctx as *mut Ctx) as isize);
    }
    ctx.applied
}

pub fn focus_existing_window() {
    #[link(name = "user32")]
    extern "system" {
        fn FindWindowW(lpClassName: *const u16, lpWindowName: *const u16) -> isize;
        fn ShowWindow(hWnd: isize, nCmdShow: i32) -> i32;
        fn SetForegroundWindow(hWnd: isize) -> i32;
    }
    let title: Vec<u16> = "NoLineLimit\0".encode_utf16().collect();
    unsafe {
        let hwnd = FindWindowW(std::ptr::null(), title.as_ptr());
        if hwnd != 0 {
            ShowWindow(hwnd, 5);
            ShowWindow(hwnd, 9);
            SetForegroundWindow(hwnd);
        }
    }
}

pub struct SingleInstanceGuard(isize);

impl Drop for SingleInstanceGuard {
    fn drop(&mut self) {
        #[link(name = "kernel32")]
        extern "system" {
            fn CloseHandle(hObject: isize) -> i32;
        }
        if self.0 != 0 {
            unsafe {
                CloseHandle(self.0);
            }
        }
    }
}

pub fn acquire_single_instance(restore_if_exists: bool) -> Option<SingleInstanceGuard> {
    #[link(name = "kernel32")]
    extern "system" {
        fn CreateMutexW(lpMutexAttributes: *mut std::ffi::c_void, bInitialOwner: i32, lpName: *const u16) -> isize;
        fn GetLastError() -> u32;
        fn CloseHandle(hObject: isize) -> i32;
    }
    let name: Vec<u16> = "Local\\NoLineLimitSingleInstanceMutex\0".encode_utf16().collect();
    unsafe {
        let handle = CreateMutexW(std::ptr::null_mut(), 0, name.as_ptr());
        if handle == 0 {
            return Some(SingleInstanceGuard(0));
        }
        if GetLastError() == 183 {
            CloseHandle(handle);
            if restore_if_exists {
                focus_existing_window();
            }
            return None;
        }
        Some(SingleInstanceGuard(handle))
    }
}

pub fn show_notification(title: &str, body: &str) {
    let safe_title = title.replace('\'', "''");
    let safe_body = body.replace('\'', "''");
    let exe_path = std::env::current_exe()
        .map(|p| p.to_string_lossy().replace('\'', "''"))
        .unwrap_or_default();
    let script = format!(
        "Add-Type -AssemblyName System.Windows.Forms,System.Drawing; \
        $n = New-Object System.Windows.Forms.NotifyIcon; \
        $p = '{exe_path}'; \
        if ($p -and (Test-Path $p)) {{ $n.Icon = [System.Drawing.Icon]::ExtractAssociatedIcon($p) }} else {{ $n.Icon = [System.Drawing.SystemIcons]::Information }}; \
        $n.BalloonTipTitle = '{safe_title}'; \
        $n.BalloonTipText = '{safe_body}'; \
        $n.Text = 'NoLineLimit'; \
        $n.Visible = $true; \
        $n.ShowBalloonTip(6000); \
        Start-Sleep -Seconds 7; \
        $n.Dispose()"
    );
    let _ = hidden_cmd("powershell")
        .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", &script])
        .spawn();
}

/// Replaces `cur_exe` with `new_exe` once this process has exited, then starts it again with
/// `args` (for example `--background` when the update was installed while the app sat in the tray).
pub fn apply_binary_update(cur_exe: &std::path::Path, new_exe: &std::path::Path, args: &[&str]) -> Result<(), String> {
    let cur_s = cur_exe.to_string_lossy().trim_start_matches(r"\\?\").to_string().replace('\'', "''");
    let new_s = new_exe.to_string_lossy().trim_start_matches(r"\\?\").to_string().replace('\'', "''");
    let start = if args.is_empty() {
        format!("Start-Process '{cur_s}'")
    } else {
        let list = args.iter().map(|a| format!("'{}'", a.replace('\'', "''"))).collect::<Vec<_>>().join(",");
        format!("Start-Process '{cur_s}' -ArgumentList {list}")
    };
    // 40 x 250 ms: the move fails while this process still holds the old .exe open.
    let ps_script = format!(
        "for ($i=0; $i -lt 40; $i++) {{ try {{ Move-Item -Force '{new_s}' '{cur_s}' -ErrorAction Stop; {start}; break }} catch {{ Start-Sleep -Milliseconds 250 }} }}"
    );
    hidden_cmd("powershell")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps_script])
        .spawn()
        .map_err(|e| e.to_string())?;
    std::process::exit(0);
}

pub fn pick_tradingview_file() -> Option<String> {
    #[repr(C)]
    struct OpenFileNameW {
        l_struct_size: u32,
        hwnd_owner: isize,
        h_instance: isize,
        lpstr_filter: *const u16,
        lpstr_custom_filter: *mut u16,
        n_max_custom_filter: u32,
        n_filter_index: u32,
        lpstr_file: *mut u16,
        n_max_file: u32,
        lpstr_file_title: *mut u16,
        n_max_file_title: u32,
        lpstr_initial_dir: *const u16,
        lpstr_title: *const u16,
        flags: u32,
        n_file_offset: u16,
        n_file_extension: u16,
        lpstr_def_ext: *const u16,
        l_cust_data: isize,
        lpfn_hook: isize,
        lp_template_name: *const u16,
        pv_reserved: *mut std::ffi::c_void,
        dw_reserved: u32,
        flags_ex: u32,
    }
    #[link(name = "comdlg32")]
    extern "system" {
        fn GetOpenFileNameW(lpofn: *mut OpenFileNameW) -> i32;
    }
    let filter: Vec<u16> = "Executable (*.exe)\0*.exe\0All Files (*.*)\0*.*\0\0".encode_utf16().collect();
    let title: Vec<u16> = "Select TradingView.exe\0".encode_utf16().collect();
    let mut file_buf = vec![0u16; 1024];
    let mut ofn = unsafe { std::mem::zeroed::<OpenFileNameW>() };
    ofn.l_struct_size = std::mem::size_of::<OpenFileNameW>() as u32;
    ofn.lpstr_filter = filter.as_ptr();
    ofn.n_filter_index = 1;
    ofn.lpstr_file = file_buf.as_mut_ptr();
    ofn.n_max_file = file_buf.len() as u32;
    ofn.lpstr_title = title.as_ptr();
    ofn.flags = 0x00081800 | 0x00000008;
    let ok = unsafe { GetOpenFileNameW(&mut ofn) };
    if ok != 0 {
        let len = file_buf.iter().position(|&c| c == 0).unwrap_or(0);
        let p = String::from_utf16_lossy(&file_buf[..len]);
        if !p.trim().is_empty() {
            return Some(p);
        }
    }
    None
}

pub fn is_tradingview_process_running() -> bool {
    #[repr(C)]
    struct ProcessEntry32W {
        dw_size: u32,
        cnt_usage: u32,
        th32_process_id: u32,
        th32_default_heap_id: usize,
        th32_module_id: u32,
        cnt_threads: u32,
        th32_parent_process_id: u32,
        pc_pri_class_base: i32,
        dw_flags: u32,
        sz_exe_file: [u16; 260],
    }
    #[link(name = "kernel32")]
    extern "system" {
        fn CreateToolhelp32Snapshot(dwFlags: u32, th32ProcessID: u32) -> isize;
        fn Process32FirstW(hSnapshot: isize, lppe: *mut ProcessEntry32W) -> i32;
        fn Process32NextW(hSnapshot: isize, lppe: *mut ProcessEntry32W) -> i32;
        fn CloseHandle(hObject: isize) -> i32;
    }
    unsafe {
        let snap = CreateToolhelp32Snapshot(0x00000002, 0);
        if snap == -1 || snap == 0 {
            return false;
        }
        let mut pe = std::mem::zeroed::<ProcessEntry32W>();
        pe.dw_size = std::mem::size_of::<ProcessEntry32W>() as u32;
        let mut found = false;
        if Process32FirstW(snap, &mut pe) != 0 {
            loop {
                let len = pe.sz_exe_file.iter().position(|&c| c == 0).unwrap_or(260);
                let name = String::from_utf16_lossy(&pe.sz_exe_file[..len]);
                if name.eq_ignore_ascii_case("TradingView.exe") {
                    found = true;
                    break;
                }
                if Process32NextW(snap, &mut pe) == 0 {
                    break;
                }
            }
        }
        CloseHandle(snap);
        found
    }
}

fn find_running_tradingview_exe() -> Option<PathBuf> {
    if let Ok(out) = hidden_cmd("powershell")
        .args([
            "-NoProfile",
            "-Command",
            "(Get-Process TradingView -ErrorAction SilentlyContinue | Select-Object -First 1).Path",
        ])
        .output()
    {
        if out.status.success() {
            let p = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if !p.is_empty() {
                return Some(PathBuf::from(p));
            }
        }
    }
    None
}

fn find_tradingview_exe() -> Option<PathBuf> {
    if let Some(p) = find_running_tradingview_exe() {
        return Some(p);
    }
    let local_app = std::env::var("LOCALAPPDATA").unwrap_or_default();
    let candidates = [
        PathBuf::from(&local_app).join("TradingView/TradingView.exe"),
        PathBuf::from(&local_app).join("Programs/TradingView/TradingView.exe"),
        PathBuf::from(r"C:\Program Files\TradingView\TradingView.exe"),
    ];
    for path in candidates {
        if path.exists() {
            return Some(path);
        }
    }
    if let Ok(out) = hidden_cmd("powershell")
        .args([
            "-NoProfile",
            "-Command",
            "$p = (Get-AppxPackage *TradingView* | Select-Object -First 1).InstallLocation; if ($p) { Join-Path $p 'TradingView.exe' }",
        ])
        .output()
    {
        if out.status.success() {
            let exe = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if !exe.is_empty() {
                return Some(PathBuf::from(exe));
            }
        }
    }
    None
}

fn find_tradingview_aumid() -> Option<String> {
    if let Ok(out) = hidden_cmd("powershell")
        .args([
            "-NoProfile",
            "-Command",
            "$pkg = Get-AppxPackage *TradingView* | Select-Object -First 1; if ($pkg) { $id = @((Get-AppxPackageManifest $pkg).Package.Applications.Application.Id)[0]; if ($id) { \"$($pkg.PackageFamilyName)!$id\"; exit } }; $apps = @(Get-StartApps *TradingView* | Where-Object { $_.AppID -like '*!*' }); $pick = $apps | Where-Object { $_.AppID -like 'TradingView.Desktop*' -or $_.AppID -like '*TradingViewInc*' } | Select-Object -First 1; if (-not $pick) { $pick = $apps | Where-Object { $_.AppID -notmatch '^(Chrome|MSEdge|Brave|Firefox|Opera)' } | Select-Object -First 1 }; if ($pick) { $pick.AppID }",
        ])
        .output()
    {
        if out.status.success() {
            let id = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if !id.is_empty() && id.contains('!') {
                return Some(id);
            }
        }
    }
    None
}

fn activate_msix_app(aumid: &str, args: &str) -> Result<(), String> {
    #[repr(C)]
    struct Guid {
        data1: u32,
        data2: u16,
        data3: u16,
        data4: [u8; 8],
    }
    #[link(name = "ole32")]
    extern "system" {
        fn CoInitializeEx(pv_reserved: *mut std::ffi::c_void, dw_co_init: u32) -> i32;
        fn CoCreateInstance(
            rclsid: *const Guid,
            p_unk_outer: *mut std::ffi::c_void,
            dw_cls_context: u32,
            riid: *const Guid,
            ppv: *mut *mut std::ffi::c_void,
        ) -> i32;
        fn CoUninitialize();
    }
    let clsid = Guid {
        data1: 0x45ba127d,
        data2: 0x10a8,
        data3: 0x46ea,
        data4: [0x8a, 0xb7, 0x56, 0xea, 0x90, 0x78, 0x94, 0x3c],
    };
    let iid = Guid {
        data1: 0x2e941141,
        data2: 0x7f97,
        data3: 0x4756,
        data4: [0xba, 0x1d, 0x9d, 0xec, 0xde, 0x89, 0x4a, 0x3d],
    };
    let aumid_w: Vec<u16> = aumid.encode_utf16().chain(std::iter::once(0)).collect();
    let args_w: Vec<u16> = args.encode_utf16().chain(std::iter::once(0)).collect();
    unsafe {
        let co_hr = CoInitializeEx(std::ptr::null_mut(), 0x2);
        let mut mgr: *mut std::ffi::c_void = std::ptr::null_mut();
        let hr = CoCreateInstance(&clsid, std::ptr::null_mut(), 0x5, &iid, &mut mgr);
        if hr < 0 || mgr.is_null() {
            if co_hr >= 0 {
                CoUninitialize();
            }
            return Err(format!("CoCreateInstance failed: 0x{:08X}", hr as u32));
        }
        let vtbl = *(mgr as *const *const usize);
        let activate: extern "system" fn(*mut std::ffi::c_void, *const u16, *const u16, u32, *mut u32) -> i32 =
            std::mem::transmute(*vtbl.add(3));
        let release: extern "system" fn(*mut std::ffi::c_void) -> u32 = std::mem::transmute(*vtbl.add(2));
        let mut pid: u32 = 0;
        let act_hr = activate(mgr, aumid_w.as_ptr(), args_w.as_ptr(), 0, &mut pid);
        release(mgr);
        if co_hr >= 0 {
            CoUninitialize();
        }
        if act_hr < 0 {
            return Err(format!("ActivateApplication failed: 0x{:08X}", act_hr as u32));
        }
        Ok(())
    }
}

fn append_err(last_err: &mut String, msg: String) {
    if msg.is_empty() {
        return;
    }
    if last_err.is_empty() {
        *last_err = msg;
    } else {
        *last_err = format!("{last_err}; {msg}");
    }
}

pub fn launch_tradingview_debug(port: u16, restart: bool, custom_tv_path: &str) -> Result<(), String> {
    let port_flag = format!("--remote-debugging-port={port}");
    // Keep the chart (and the overlay) running when TradingView is in the background or covered.
    let flags = [
        port_flag.as_str(),
        "--disable-background-timer-throttling",
        "--disable-backgrounding-occluded-windows",
        "--disable-renderer-backgrounding",
    ];
    let args_str = flags.join(" ");
    let custom = custom_tv_path.trim();
    let exe_opt = find_tradingview_exe();
    if restart {
        let _ = hidden_cmd("taskkill").args(["/IM", "TradingView.exe", "/F"]).output();
        for _ in 0..30 {
            if !is_tradingview_process_running() {
                break;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        std::thread::sleep(Duration::from_millis(250));
    }

    let mut last_err = String::new();

    if !custom.is_empty() {
        if Command::new(custom).args(flags).spawn().is_ok() {
            return Ok(());
        }
        let mut cmd_args = vec!["/c", "start", "", custom];
        cmd_args.extend_from_slice(&flags);
        if let Ok(out) = hidden_cmd("cmd").args(&cmd_args).output() {
            if out.status.success() {
                return Ok(());
            }
        }
        let esc = custom.replace('\'', "''");
        let ps_cmd = format!("Start-Process -FilePath '{esc}' -ArgumentList '{args_str}'");
        if let Ok(out) = hidden_cmd("powershell").args(["-NoProfile", "-Command", &ps_cmd]).output() {
            if out.status.success() {
                return Ok(());
            }
            append_err(&mut last_err, String::from_utf8_lossy(&out.stderr).trim().to_string());
        }
    }

    if let Some(ref exe) = exe_opt {
        if Command::new(exe).args(flags).spawn().is_ok() {
            return Ok(());
        }
        append_err(&mut last_err, format!("Direct EXE failed: {}", exe.display()));
    }

    let aumid_opt = find_tradingview_aumid().or_else(|| {
        if exe_opt.as_ref().is_some_and(|p| p.to_string_lossy().contains("WindowsApps")) {
            Some("TradingView.Desktop_n534cwy3pjxzj!TradingView.Desktop".to_string())
        } else {
            None
        }
    });
    if let Some(aumid) = aumid_opt {
        // Preferred for Microsoft Store (MSIX) installs: activate the app through
        // IApplicationActivationManager, which passes the debug flag without any shell dialog.
        match activate_msix_app(&aumid, &args_str) {
            Ok(()) => return Ok(()),
            Err(e) => append_err(&mut last_err, e),
        }
        // Fallback: run the packaged exe inside its package context. Only with a full path:
        // a bare 'TradingView.exe' makes Windows pop up "Windows cannot find 'TradingView.exe'"
        // and blocks until the user clicks OK.
        if let (Some((pkg_family, app_id)), Some(exe)) = (aumid.split_once('!'), exe_opt.as_ref()) {
            let safe_pkg = pkg_family.replace('\'', "''");
            let safe_app = app_id.replace('\'', "''");
            let exe_esc = exe.to_string_lossy().replace('\'', "''");
            let invoke_cmd = format!(
                "Invoke-CommandInDesktopPackage -PackageFamilyName '{safe_pkg}' -AppId '{safe_app}' -Command '{exe_esc}' -Args '{args_str}'"
            );
            if let Ok(out) = hidden_cmd("powershell").args(["-NoProfile", "-Command", &invoke_cmd]).output() {
                if out.status.success() {
                    return Ok(());
                }
                let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
                if !err.is_empty() {
                    append_err(&mut last_err, format!("InvokePackage: {err}"));
                }
            }
        }
    }

    if let Some(ref exe) = exe_opt {
        let exe_str = exe.to_string_lossy();
        if !exe_str.contains("WindowsApps") {
            let exe_escaped = exe_str.replace('\'', "''");
            let ps_cmd = format!("Start-Process -FilePath '{exe_escaped}' -ArgumentList '{args_str}'");
            if let Ok(out) = hidden_cmd("powershell").args(["-NoProfile", "-Command", &ps_cmd]).output() {
                if out.status.success() {
                    return Ok(());
                }
                append_err(&mut last_err, String::from_utf8_lossy(&out.stderr).trim().to_string());
            }
        }
    }

    if Command::new("TradingView.exe").args(flags).spawn().is_ok() {
        return Ok(());
    }

    if !last_err.is_empty() {
        return Err(format!("Launch failed ({last_err}). Set TradingView path in Settings if needed."));
    }
    Err("TradingView Desktop not found. Select TradingView path in Settings.".to_string())
}

fn find_default_browser_exe_win() -> Option<PathBuf> {
    let reg_keys = [
        r"HKCU\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoiceLatest\ProgId",
        r"HKCU\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice",
    ];
    let mut prog_id = None;
    for key in reg_keys {
        if let Ok(out) = hidden_cmd("reg").args(["query", key, "/v", "ProgId"]).output() {
            let stdout = String::from_utf8_lossy(&out.stdout);
            if let Some(id) = stdout
                .lines()
                .find_map(|l| l.split("REG_SZ").nth(1))
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                prog_id = Some(id.to_string());
                break;
            }
        }
    }
    let prog_id = prog_id?;
    let cmd_out = hidden_cmd("reg")
        .args(["query", &format!(r"HKCR\{prog_id}\shell\open\command"), "/ve"])
        .output()
        .ok()?;
    let cmd_str = String::from_utf8_lossy(&cmd_out.stdout);
    let raw = cmd_str.split("REG_SZ").nth(1)?.trim();
    let exe = if let Some(rest) = raw.strip_prefix('"') {
        rest.split('"').next()?
    } else {
        raw.split_whitespace().next()?
    };
    let path = PathBuf::from(exe);
    if path.exists() { Some(path) } else { None }
}

pub fn open_tradingview_web(url: &str, web_port: u16) -> Result<String, String> {
    if let Some(browser_exe) = find_default_browser_exe_win() {
        let fname = browser_exe.file_name().and_then(|s| s.to_str()).unwrap_or("browser");
        let lower = fname.to_ascii_lowercase();
        let is_chromium = [
            "chrome.exe",
            "msedge.exe",
            "brave.exe",
            "vivaldi.exe",
            "opera.exe",
            "browser.exe",
            "chromium.exe",
            "arc.exe",
            "thorium.exe",
        ]
        .contains(&lower.as_str());
        let mut cmd = Command::new(&browser_exe);
        if is_chromium {
            let profile = crate::config::app_data_dir().join("web-profile");
            cmd.arg(format!("--remote-debugging-port={web_port}"));
            cmd.arg(format!("--user-data-dir={}", profile.display()));
            cmd.arg("--no-first-run");
            cmd.arg("--disable-background-timer-throttling");
            cmd.arg("--disable-backgrounding-occluded-windows");
            cmd.arg("--disable-renderer-backgrounding");
        }
        cmd.arg(url);
        if cmd.spawn().is_ok() {
            return Ok(format!("Opened TradingView Web in {fname}"));
        }
    }
    hidden_cmd("cmd")
        .args(["/C", "start", "", url])
        .spawn()
        .map(|_| "Opened TradingView Web in default browser".to_string())
        .map_err(|e| format!("Failed to open browser: {e}"))
}

// ---- Shortcuts (Desktop, Start menu, taskbar pin help) -------------------------------------

use super::shortcuts::{self, ShortcutKind, ShortcutStatus};

/// A known folder (Desktop, Start menu Programs) through the shell, so a Desktop moved to OneDrive
/// or another drive is found the same way as `[Environment]::GetFolderPath`.
fn known_folder(guid: (u32, u16, u16, [u8; 8])) -> Option<PathBuf> {
    #[repr(C)]
    struct Guid {
        data1: u32,
        data2: u16,
        data3: u16,
        data4: [u8; 8],
    }
    #[link(name = "shell32")]
    extern "system" {
        fn SHGetKnownFolderPath(rfid: *const Guid, dw_flags: u32, h_token: isize, ppsz_path: *mut *mut u16) -> i32;
    }
    #[link(name = "ole32")]
    extern "system" {
        fn CoTaskMemFree(pv: *mut std::ffi::c_void);
    }
    let id = Guid { data1: guid.0, data2: guid.1, data3: guid.2, data4: guid.3 };
    let mut out: *mut u16 = std::ptr::null_mut();
    unsafe {
        let hr = SHGetKnownFolderPath(&id, 0, 0, &mut out);
        if out.is_null() {
            return None;
        }
        let mut len = 0usize;
        while *out.add(len) != 0 {
            len += 1;
        }
        let s = String::from_utf16_lossy(std::slice::from_raw_parts(out, len));
        CoTaskMemFree(out as *mut std::ffi::c_void);
        (hr >= 0 && !s.is_empty()).then(|| PathBuf::from(s))
    }
}

fn desktop_folder() -> Option<PathBuf> {
    // FOLDERID_Desktop {B4BFCC3A-DB2C-424C-B029-7FE99A87C641}
    known_folder((0xB4BFCC3A, 0xDB2C, 0x424C, [0xB0, 0x29, 0x7F, 0xE9, 0x9A, 0x87, 0xC6, 0x41]))
        .or_else(dirs::desktop_dir)
}

fn programs_folder() -> Option<PathBuf> {
    // FOLDERID_Programs {A77F5D77-2E2B-44C3-A6A2-ABA601054A51}
    known_folder((0xA77F5D77, 0x2E2B, 0x44C3, [0xA6, 0xA2, 0xAB, 0xA6, 0x01, 0x05, 0x4A, 0x51]))
        .or_else(|| dirs::data_dir().map(|d| d.join(r"Microsoft\Windows\Start Menu\Programs")))
}

fn shortcut_path(kind: ShortcutKind) -> Option<PathBuf> {
    match kind {
        ShortcutKind::Desktop => desktop_folder().map(|d| d.join(shortcuts::WINDOWS_LNK_NAME)),
        ShortcutKind::Menu => programs_folder().map(|d| d.join(shortcuts::WINDOWS_LNK_NAME)),
    }
}

/// Desktop and Start menu shortcuts can be made. Taskbar pinning cannot: Windows 10/11 have no
/// supported way for an app to pin itself, so the UI makes the Start menu shortcut and shows the
/// user how to pin it.
pub fn shortcut_supported(_kind: ShortcutKind) -> bool {
    true
}

pub fn shortcut_status() -> ShortcutStatus {
    let exists = |k| shortcut_path(k).map(|p| p.exists()).unwrap_or(false);
    let taskbar = dirs::data_dir().map(|roaming| {
        std::fs::read_dir(shortcuts::windows_taskbar_pin_dir(&roaming))
            .map(|rd| rd.flatten().any(|e| shortcuts::looks_like_our_pin(&e.file_name().to_string_lossy())))
            .unwrap_or(false)
    });
    ShortcutStatus { desktop: exists(ShortcutKind::Desktop), menu: exists(ShortcutKind::Menu), taskbar }
}

/// Writes (or rewrites) the shortcut so it starts the program file running now.
pub fn create_shortcut(kind: ShortcutKind) -> Result<PathBuf, String> {
    let lnk = shortcut_path(kind).ok_or_else(|| format!("{} folder not found", kind.label()))?;
    if let Some(dir) = lnk.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let exe_s = shortcuts::plain_windows_path(&exe.to_string_lossy());
    let dir_s = exe.parent().map(|d| shortcuts::plain_windows_path(&d.to_string_lossy())).unwrap_or_default();
    let script = shortcuts::windows_lnk_script(&lnk.to_string_lossy(), &exe_s, &dir_s);
    let out = hidden_cmd("powershell")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-NoLogo",
            "-WindowStyle",
            "Hidden",
            "-EncodedCommand",
            &shortcuts::ps_encoded_command(&script),
        ])
        .output()
        .map_err(|e| format!("PowerShell could not start: {e}"))?;
    if !out.status.success() || !lnk.exists() {
        let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Err(if err.is_empty() { format!("shortcut was not written ({})", lnk.display()) } else { err });
    }
    Ok(lnk)
}

/// Removes the shortcut the launcher made. `Ok(false)` when there was none.
pub fn remove_shortcut(kind: ShortcutKind) -> Result<bool, String> {
    let Some(lnk) = shortcut_path(kind) else { return Ok(false) };
    if !lnk.exists() {
        return Ok(false);
    }
    std::fs::remove_file(&lnk).map(|_| true).map_err(|e| format!("{}: {e}", lnk.display()))
}

/// Opens Explorer on the Start menu shortcut, where its right-click menu has "Pin to taskbar"
/// (Windows 11: under "Show more options").
pub fn reveal_menu_shortcut() {
    if let Some(lnk) = shortcut_path(ShortcutKind::Menu) {
        if lnk.exists() {
            super::reveal_in_folder(&lnk);
        } else if let Some(dir) = lnk.parent() {
            super::open_folder(dir);
        }
    }
}
