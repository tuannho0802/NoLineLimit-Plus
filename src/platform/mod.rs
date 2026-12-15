#[cfg(target_os = "windows")]
mod windows;
#[cfg(target_os = "windows")]
pub use windows::*;

#[cfg(not(target_os = "windows"))]
mod unix;
#[cfg(not(target_os = "windows"))]
pub use unix::*;

use std::process::Command;

pub fn open_data_folder() {
    open_folder(&crate::config::app_data_dir());
}

pub fn open_folder(dir: &std::path::Path) {
    #[cfg(target_os = "windows")]
    let _ = Command::new("explorer").arg(&dir).spawn();
    #[cfg(target_os = "macos")]
    let _ = Command::new("open").arg(&dir).spawn();
    #[cfg(target_os = "linux")]
    let _ = Command::new("xdg-open").arg(&dir).spawn();
}

pub fn hidden_cmd(program: &str) -> Command {
    let mut cmd = Command::new(program);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    cmd
}
