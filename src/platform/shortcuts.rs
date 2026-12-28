//! Shortcuts to NoLineLimit: Desktop, Start menu / applications menu, and help for pinning to the
//! taskbar / Dock.
//!
//! The app is a single file downloaded from GitHub Releases (no installer), so the launcher makes
//! these itself, asked once on the first packaged run and later from Settings. The OS-specific work
//! is in `windows.rs` / `unix.rs`; this file holds the parts that are plain text and paths, so they
//! are compiled and unit tested on every platform.
//!
//! The updater replaces the program file in place (same path), so shortcuts made here keep working
//! after an update. They break only if the user moves the file; "Create" again then fixes them.

// Each OS uses only its own builders; all of them are compiled everywhere for the tests.
#![allow(dead_code)]

use std::path::{Path, PathBuf};

/// A shortcut the launcher can make and remove by itself.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ShortcutKind {
    /// Icon on the Desktop.
    Desktop,
    /// Windows Start menu, Linux applications menu, macOS ~/Applications (Launchpad, Spotlight).
    Menu,
}

impl ShortcutKind {
    pub fn label(self) -> &'static str {
        match self {
            ShortcutKind::Desktop => "Desktop",
            ShortcutKind::Menu => MENU_LABEL,
        }
    }
}

#[cfg(target_os = "windows")]
const MENU_LABEL: &str = "Start menu";
#[cfg(target_os = "macos")]
const MENU_LABEL: &str = "Applications";
#[cfg(not(any(target_os = "windows", target_os = "macos")))]
const MENU_LABEL: &str = "applications menu";

/// Which shortcuts exist right now.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct ShortcutStatus {
    pub desktop: bool,
    pub menu: bool,
    /// Pinned to the taskbar, where that can be read (Windows only); `None` = unknown.
    pub taskbar: Option<bool>,
}

impl ShortcutStatus {
    pub fn has(&self, kind: ShortcutKind) -> bool {
        match kind {
            ShortcutKind::Desktop => self.desktop,
            ShortcutKind::Menu => self.menu,
        }
    }
}

/// File name used for every shortcut, so the launcher only ever touches its own files.
pub const WINDOWS_LNK_NAME: &str = "NoLineLimit.lnk";
pub const LINUX_DESKTOP_FILE: &str = "nolinelimit.desktop";
pub const MAC_APP_NAME: &str = "NoLineLimit.app";
/// Written into Linux .desktop files and macOS wrapper scripts the launcher makes, so removal
/// never deletes a file someone else wrote under the same name.
pub const MARKER: &str = "X-NoLineLimit-Shortcut=1";

/// `<desktop>\NoLineLimit.lnk` and `<programs>\NoLineLimit.lnk`.
pub fn windows_lnk_paths(desktop: &Path, programs: &Path) -> (PathBuf, PathBuf) {
    (desktop.join(WINDOWS_LNK_NAME), programs.join(WINDOWS_LNK_NAME))
}

/// `~/.local/share/applications/nolinelimit.desktop` and `<desktop>/nolinelimit.desktop`.
pub fn linux_desktop_paths(data_dir: &Path, desktop: &Path) -> (PathBuf, PathBuf) {
    (desktop.join(LINUX_DESKTOP_FILE), data_dir.join("applications").join(LINUX_DESKTOP_FILE))
}

/// `~/Desktop/NoLineLimit.app` and `~/Applications/NoLineLimit.app`.
pub fn mac_app_paths(home: &Path, desktop: &Path) -> (PathBuf, PathBuf) {
    (desktop.join(MAC_APP_NAME), home.join("Applications").join(MAC_APP_NAME))
}

/// Taskbar pins Windows keeps for the current user (one .lnk per pinned app).
pub fn windows_taskbar_pin_dir(roaming_app_data: &Path) -> PathBuf {
    roaming_app_data.join(r"Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar")
}

/// A pinned item looks like ours when its file name mentions NoLineLimit (pinning from the Start
/// menu keeps the shortcut's name; pinning the running window uses the program's name).
pub fn looks_like_our_pin(file_name: &str) -> bool {
    let n = file_name.to_ascii_lowercase();
    n.ends_with(".lnk") && n.contains("nolinelimit")
}

/// Drops the `\\?\` prefix `current_exe()` can return on Windows; shortcuts and Explorer do not
/// want it.
pub fn plain_windows_path(p: &str) -> String {
    if let Some(rest) = p.strip_prefix(r"\\?\UNC\") {
        format!(r"\\{rest}")
    } else {
        p.strip_prefix(r"\\?\").unwrap_or(p).to_string()
    }
}

/// A PowerShell single-quoted string literal. Inside '…' only the quote characters are special:
/// PowerShell also treats the typographic quotes ‘ ’ ‚ ‛ as single quotes, so each is doubled.
pub fn ps_quote(s: &str) -> String {
    let mut out = String::with_capacity(s.len() + 2);
    out.push('\'');
    for c in s.chars() {
        if matches!(c, '\'' | '\u{2018}' | '\u{2019}' | '\u{201A}' | '\u{201B}') {
            out.push(c);
        }
        out.push(c);
    }
    out.push('\'');
    out
}

/// PowerShell that writes a .lnk with WScript.Shell: target = the program, started in its own
/// folder, with the program's own icon. Exits 1 with the reason on stderr when it fails.
pub fn windows_lnk_script(lnk: &str, exe: &str, work_dir: &str) -> String {
    let icon = format!("{exe},0");
    format!(
        "$ErrorActionPreference = 'Stop'\n\
         try {{\n\
         \x20 $ws = New-Object -ComObject WScript.Shell\n\
         \x20 $s = $ws.CreateShortcut({lnk})\n\
         \x20 $s.TargetPath = {exe}\n\
         \x20 $s.WorkingDirectory = {dir}\n\
         \x20 $s.IconLocation = {icon}\n\
         \x20 $s.Description = 'NoLineLimit'\n\
         \x20 $s.Save()\n\
         }} catch {{\n\
         \x20 [Console]::Error.WriteLine($_.Exception.Message)\n\
         \x20 exit 1\n\
         }}\n",
        lnk = ps_quote(lnk),
        exe = ps_quote(exe),
        dir = ps_quote(work_dir),
        icon = ps_quote(&icon),
    )
}

/// The value for `powershell -EncodedCommand`: the script as UTF-16LE, base64. This passes any
/// Unicode path (Vietnamese folder names, quotes, spaces) through the command line untouched.
pub fn ps_encoded_command(script: &str) -> String {
    let bytes: Vec<u8> = script.encode_utf16().flat_map(|u| u.to_le_bytes()).collect();
    base64_encode(&bytes)
}

pub fn base64_encode(data: &[u8]) -> String {
    const T: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(data.len().div_ceil(3) * 4);
    for chunk in data.chunks(3) {
        let b = [chunk[0], *chunk.get(1).unwrap_or(&0), *chunk.get(2).unwrap_or(&0)];
        let n = (u32::from(b[0]) << 16) | (u32::from(b[1]) << 8) | u32::from(b[2]);
        out.push(T[(n >> 18) as usize & 63] as char);
        out.push(T[(n >> 12) as usize & 63] as char);
        out.push(if chunk.len() > 1 { T[(n >> 6) as usize & 63] as char } else { '=' });
        out.push(if chunk.len() > 2 { T[n as usize & 63] as char } else { '=' });
    }
    out
}

/// One argument of a .desktop `Exec=` line, quoted per the Desktop Entry spec: inside double
/// quotes, `"` `` ` `` `$` `\` get a backslash; `%` (field codes) is doubled; then the general
/// string escapes of the key file apply, so a literal backslash ends up as four.
pub fn desktop_exec_arg(arg: &str) -> String {
    let mut quoted = String::from("\"");
    for c in arg.chars() {
        match c {
            '"' | '`' | '$' | '\\' => {
                quoted.push('\\');
                quoted.push(c);
            }
            '%' => quoted.push_str("%%"),
            _ => quoted.push(c),
        }
    }
    quoted.push('"');
    desktop_string_value(&quoted)
}

/// General escapes for a string value in a key file.
pub fn desktop_string_value(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\t' => out.push_str("\\t"),
            '\r' => out.push_str("\\r"),
            _ => out.push(c),
        }
    }
    out
}

/// The .desktop file for the applications menu and the Desktop.
pub fn linux_desktop_entry(exe: &Path, icon: Option<&Path>) -> String {
    let exe_s = exe.to_string_lossy();
    let mut s = String::from("[Desktop Entry]\nType=Application\nVersion=1.0\nName=NoLineLimit\n");
    s.push_str("Comment=Drawing overlay launcher for TradingView\n");
    s.push_str(&format!("Exec={}\n", desktop_exec_arg(&exe_s)));
    s.push_str(&format!("TryExec={}\n", desktop_string_value(&exe_s)));
    if let Some(dir) = exe.parent() {
        s.push_str(&format!("Path={}\n", desktop_string_value(&dir.to_string_lossy())));
    }
    if let Some(icon) = icon {
        s.push_str(&format!("Icon={}\n", desktop_string_value(&icon.to_string_lossy())));
    }
    s.push_str("Terminal=false\nCategories=Office;Finance;\nStartupNotify=true\n");
    s.push_str(MARKER);
    s.push('\n');
    s
}

/// Shell single-quoted word: `'` becomes `'\''`.
pub fn sh_quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', "'\\''"))
}

/// Script inside the macOS wrapper app (the release is a bare program file, which Finder would
/// open in Terminal): starts the real program in place.
pub fn mac_launcher_script(exe: &Path) -> String {
    format!("#!/bin/sh\n# {MARKER}\nexec {} \"$@\"\n", sh_quote(&exe.to_string_lossy()))
}

pub fn mac_info_plist() -> String {
    format!(
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n\
         <!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\">\n\
         <plist version=\"1.0\"><dict>\
         <key>CFBundleName</key><string>NoLineLimit</string>\
         <key>CFBundleDisplayName</key><string>NoLineLimit</string>\
         <key>CFBundleIdentifier</key><string>com.nolinelimit.launcher</string>\
         <key>CFBundleExecutable</key><string>NoLineLimit</string>\
         <key>CFBundlePackageType</key><string>APPL</string>\
         <key>CFBundleShortVersionString</key><string>{}</string>\
         <key>LSUIElement</key><false/>\
         </dict></plist>\n",
        env!("CARGO_PKG_VERSION")
    )
}

/// True when `body` is a shortcut file this launcher wrote.
pub fn is_ours(body: &str) -> bool {
    body.contains(MARKER)
}

/// Picks the Desktop folder on Linux: `dirs` (reads user-dirs.dirs), else `xdg-user-dir DESKTOP`
/// output (ignored when it is just $HOME, which it prints when no Desktop is set), else ~/Desktop.
pub fn pick_linux_desktop(from_dirs: Option<PathBuf>, xdg_output: Option<String>, home: &Path) -> PathBuf {
    if let Some(d) = from_dirs {
        return d;
    }
    if let Some(out) = xdg_output {
        // `xdg-user-dir` prints a POSIX path: check it as one (`Path::is_absolute` follows the
        // OS the code runs on, so on Windows "/home/u/…" was not absolute and the test failed).
        let out = out.trim();
        if out.starts_with('/') && Path::new(out) != home {
            return PathBuf::from(out);
        }
    }
    home.join("Desktop")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn b64_decode(s: &str) -> Vec<u8> {
        crate::actions::b64_decode(s).expect("valid base64")
    }

    #[test]
    fn base64_matches_known_values() {
        assert_eq!(base64_encode(b""), "");
        assert_eq!(base64_encode(b"f"), "Zg==");
        assert_eq!(base64_encode(b"fo"), "Zm8=");
        assert_eq!(base64_encode(b"foo"), "Zm9v");
        assert_eq!(base64_encode(b"foobar"), "Zm9vYmFy");
        let all: Vec<u8> = (0..=255u8).collect();
        assert_eq!(b64_decode(&base64_encode(&all)), all);
    }

    #[test]
    fn ps_quote_doubles_single_quotes_only() {
        assert_eq!(ps_quote(r"C:\Apps\NoLineLimit.exe"), r"'C:\Apps\NoLineLimit.exe'");
        assert_eq!(ps_quote("O'Brien"), "'O''Brien'");
        assert_eq!(ps_quote("a\u{2019}b"), "'a\u{2019}\u{2019}b'");
        // $ and ` are literal inside single quotes: left alone.
        assert_eq!(ps_quote("$env:x `n"), "'$env:x `n'");
    }

    #[test]
    fn lnk_script_with_quote_and_vietnamese_path() {
        let exe = r"C:\Users\Nguyễn Văn A\Tải xuống\Bản 'mới'\NoLineLimit.exe";
        let dir = r"C:\Users\Nguyễn Văn A\Tải xuống\Bản 'mới'";
        let lnk = r"C:\Users\Nguyễn Văn A\OneDrive\Màn hình\NoLineLimit.lnk";
        let s = windows_lnk_script(lnk, exe, dir);
        assert!(s.contains(r"$s = $ws.CreateShortcut('C:\Users\Nguyễn Văn A\OneDrive\Màn hình\NoLineLimit.lnk')"));
        assert!(s.contains(r"$s.TargetPath = 'C:\Users\Nguyễn Văn A\Tải xuống\Bản ''mới''\NoLineLimit.exe'"));
        assert!(s.contains(r"$s.WorkingDirectory = 'C:\Users\Nguyễn Văn A\Tải xuống\Bản ''mới'''"));
        assert!(s.contains(r"$s.IconLocation = 'C:\Users\Nguyễn Văn A\Tải xuống\Bản ''mới''\NoLineLimit.exe,0'"));
        assert!(s.contains("New-Object -ComObject WScript.Shell"));
        assert!(s.contains("$s.Save()"));
        // Every quote in the script is balanced: no path can end a string early.
        for line in s.lines() {
            assert_eq!(line.matches('\'').count() % 2, 0, "unbalanced quotes in: {line}");
        }
    }

    #[test]
    fn encoded_command_is_utf16le_base64() {
        let script = "Write-Output 'Màn hình ''x'''";
        let enc = ps_encoded_command(script);
        let bytes = b64_decode(&enc);
        assert_eq!(bytes.len() % 2, 0);
        let units: Vec<u16> = bytes.chunks(2).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
        assert_eq!(String::from_utf16(&units).unwrap(), script);
        // ASCII-only output: safe on any command line.
        assert!(enc.chars().all(|c| c.is_ascii_alphanumeric() || "+/=".contains(c)));
    }

    #[test]
    fn strips_extended_length_prefix() {
        assert_eq!(plain_windows_path(r"\\?\C:\A\NoLineLimit.exe"), r"C:\A\NoLineLimit.exe");
        assert_eq!(plain_windows_path(r"\\?\UNC\srv\share\N.exe"), r"\\srv\share\N.exe");
        assert_eq!(plain_windows_path(r"C:\A\N.exe"), r"C:\A\N.exe");
    }

    #[test]
    fn shortcut_paths() {
        let (d, m) = windows_lnk_paths(Path::new("/D"), Path::new("/P"));
        assert_eq!(d, Path::new("/D/NoLineLimit.lnk"));
        assert_eq!(m, Path::new("/P/NoLineLimit.lnk"));
        let (d, m) = linux_desktop_paths(Path::new("/home/u/.local/share"), Path::new("/home/u/Bàn làm việc"));
        assert_eq!(d, Path::new("/home/u/Bàn làm việc/nolinelimit.desktop"));
        assert_eq!(m, Path::new("/home/u/.local/share/applications/nolinelimit.desktop"));
        let (d, m) = mac_app_paths(Path::new("/Users/u"), Path::new("/Users/u/Desktop"));
        assert_eq!(d, Path::new("/Users/u/Desktop/NoLineLimit.app"));
        assert_eq!(m, Path::new("/Users/u/Applications/NoLineLimit.app"));
    }

    #[test]
    fn taskbar_pin_names() {
        assert!(looks_like_our_pin("NoLineLimit.lnk"));
        assert!(looks_like_our_pin("nolinelimit-windows-x64.LNK"));
        assert!(!looks_like_our_pin("TradingView.lnk"));
        assert!(!looks_like_our_pin("NoLineLimit.exe"));
        let p = windows_taskbar_pin_dir(Path::new("R"));
        assert!(p.to_string_lossy().ends_with(r"User Pinned\TaskBar"));
    }

    #[test]
    fn desktop_exec_quoting() {
        assert_eq!(desktop_exec_arg("/opt/NoLineLimit"), "\"/opt/NoLineLimit\"");
        assert_eq!(desktop_exec_arg("/home/u/My Apps/NLL"), "\"/home/u/My Apps/NLL\"");
        assert_eq!(desktop_exec_arg("/a\"b"), "\"/a\\\\\"b\"");
        assert_eq!(desktop_exec_arg("/a$b`c"), "\"/a\\\\$b\\\\`c\"");
        assert_eq!(desktop_exec_arg("/a\\b"), "\"/a\\\\\\\\b\"");
        assert_eq!(desktop_exec_arg("/100%/x"), "\"/100%%/x\"");
    }

    #[test]
    fn desktop_entry_content() {
        let body = linux_desktop_entry(
            Path::new("/home/u/Tải xuống/it's here/NoLineLimit"),
            Some(Path::new("/home/u/.local/share/NoLineLimit/nolinelimit.png")),
        );
        assert!(body.starts_with("[Desktop Entry]\n"));
        assert!(body.contains("\nType=Application\n"));
        assert!(body.contains("\nName=NoLineLimit\n"));
        assert!(body.contains("\nExec=\"/home/u/Tải xuống/it's here/NoLineLimit\"\n"));
        assert!(body.contains("\nTryExec=/home/u/Tải xuống/it's here/NoLineLimit\n"));
        assert!(body.contains("\nPath=/home/u/Tải xuống/it's here\n"));
        assert!(body.contains("\nIcon=/home/u/.local/share/NoLineLimit/nolinelimit.png\n"));
        assert!(body.contains("\nTerminal=false\n"));
        assert!(is_ours(&body));
        assert!(!is_ours("[Desktop Entry]\nName=Other\n"));
        let no_icon = linux_desktop_entry(Path::new("/x/NoLineLimit"), None);
        assert!(!no_icon.contains("Icon="));
    }

    #[test]
    fn mac_wrapper_content() {
        let s = mac_launcher_script(Path::new("/Users/u/Downloads/it's/NoLineLimit-macos-universal"));
        assert!(s.starts_with("#!/bin/sh\n"));
        assert!(s.contains("exec '/Users/u/Downloads/it'\\''s/NoLineLimit-macos-universal' \"$@\""));
        assert!(is_ours(&s));
        let plist = mac_info_plist();
        assert!(plist.contains("<key>CFBundleExecutable</key><string>NoLineLimit</string>"));
        assert!(plist.contains(env!("CARGO_PKG_VERSION")));
    }

    #[test]
    fn linux_desktop_folder_choice() {
        let home = Path::new("/home/u");
        assert_eq!(pick_linux_desktop(Some("/home/u/Bàn làm việc".into()), None, home), Path::new("/home/u/Bàn làm việc"));
        assert_eq!(pick_linux_desktop(None, Some("/home/u/Schreibtisch\n".into()), home), Path::new("/home/u/Schreibtisch"));
        // xdg-user-dir prints $HOME when no Desktop folder is set.
        assert_eq!(pick_linux_desktop(None, Some("/home/u\n".into()), home), Path::new("/home/u/Desktop"));
        assert_eq!(pick_linux_desktop(None, None, home), Path::new("/home/u/Desktop"));
    }
}
