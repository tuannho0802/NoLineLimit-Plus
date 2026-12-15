//! Automatic backups of drawings.json (add-on feature "auto backup").
//! Files: <app data>/backups/drawings-YYYYMMDD-HHMMSS.json, newest kept, oldest pruned.

use crate::config::{app_data_dir, storage_path};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

pub fn backup_dir() -> PathBuf {
    let d = app_data_dir().join("backups");
    let _ = std::fs::create_dir_all(&d);
    d
}

fn stamp(t: SystemTime) -> String {
    // UTC timestamp without extra crates: YYYYMMDD-HHMMSS.
    let secs = t.duration_since(SystemTime::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0) as i64;
    let days = secs.div_euclid(86_400);
    let rem = secs.rem_euclid(86_400);
    let (y, m, d) = civil_from_days(days);
    format!("{y:04}{m:02}{d:02}-{:02}{:02}{:02}", rem / 3600, (rem % 3600) / 60, rem % 60)
}

/// Howard Hinnant's days-from-civil inverse.
fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    (if m <= 2 { y + 1 } else { y }, m, d)
}

/// Backups in `dir`, newest first.
pub fn list_backups_in(dir: &Path) -> Vec<PathBuf> {
    let mut v: Vec<PathBuf> = std::fs::read_dir(dir)
        .map(|it| {
            it.filter_map(|e| e.ok().map(|e| e.path()))
                .filter(|p| {
                    p.file_name()
                        .and_then(|n| n.to_str())
                        .map(|n| n.starts_with("drawings-") && n.ends_with(".json"))
                        .unwrap_or(false)
                })
                .collect()
        })
        .unwrap_or_default();
    v.sort();
    v.reverse();
    v
}

pub fn list_backups() -> Vec<PathBuf> {
    list_backups_in(&backup_dir())
}

/// Copies `src` into `dir` and prunes to `keep` files. Skips when the newest backup is identical.
pub fn backup_file_into(src: &Path, dir: &Path, keep: usize, now: SystemTime) -> Result<Option<PathBuf>, String> {
    let data = std::fs::read(src).map_err(|e| format!("read {}: {e}", src.display()))?;
    if data.is_empty() {
        return Ok(None);
    }
    if let Some(latest) = list_backups_in(dir).first() {
        if std::fs::read(latest).map(|b| b == data).unwrap_or(false) {
            return Ok(None);
        }
    }
    let mut dst = dir.join(format!("drawings-{}.json", stamp(now)));
    let mut n = 2;
    while dst.exists() {
        dst = dir.join(format!("drawings-{}-{n}.json", stamp(now)));
        n += 1;
    }
    std::fs::write(&dst, &data).map_err(|e| format!("write {}: {e}", dst.display()))?;
    for old in list_backups_in(dir).into_iter().skip(keep.max(1)) {
        let _ = std::fs::remove_file(old);
    }
    Ok(Some(dst))
}

pub fn backup_now(keep: usize) -> Result<Option<PathBuf>, String> {
    backup_file_into(&storage_path(), &backup_dir(), keep, SystemTime::now())
}

/// Validates a backup and returns its JSON text (caller pushes it to the overlay and to disk).
pub fn read_backup(path: &Path) -> Result<String, String> {
    let txt = std::fs::read_to_string(path).map_err(|e| format!("read backup: {e}"))?;
    serde_json::from_str::<serde_json::Value>(&txt).map_err(|e| format!("backup is not valid JSON: {e}"))?;
    Ok(txt)
}

/// Background loop: backs up every `hours` while the feature is enabled.
pub fn spawn_auto_backup(shared: std::sync::Arc<std::sync::Mutex<crate::state::SharedState>>) {
    std::thread::spawn(move || {
        let mut last: Option<SystemTime> = None;
        loop {
            std::thread::sleep(Duration::from_secs(60));
            let (on, hours, keep) = match shared.lock() {
                Ok(st) => (st.config.features.auto_backup, st.config.backup_every_hours.max(1), st.config.backup_keep.max(1)),
                Err(_) => continue,
            };
            if !on {
                continue;
            }
            let due = last.map(|t| t.elapsed().map(|e| e >= Duration::from_secs(hours as u64 * 3600)).unwrap_or(true)).unwrap_or(true);
            if !due {
                continue;
            }
            last = Some(SystemTime::now());
            let res = backup_now(keep as usize);
            if let Ok(mut st) = shared.lock() {
                match res {
                    Ok(Some(p)) => st.log(crate::state::LogLevel::Success, "BACKUP", format!("Saved {}", p.display())),
                    Ok(None) => st.log(crate::state::LogLevel::Debug, "BACKUP", "No changes since the last backup"),
                    Err(e) => st.log(crate::state::LogLevel::Error, "BACKUP", e),
                }
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("nll-backup-test-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn stamp_is_utc_calendar_time() {
        // 2026-12-15 05:04:03 UTC
        let t = SystemTime::UNIX_EPOCH + Duration::from_secs(1_797_311_043);
        assert_eq!(stamp(t), "20261215-050403");
    }

    #[test]
    fn backups_skip_duplicates_and_prune() {
        let dir = tmp("prune");
        let src = dir.join("drawings.json");
        let out = dir.join("b");
        std::fs::create_dir_all(&out).unwrap();
        let t0 = SystemTime::UNIX_EPOCH + Duration::from_secs(1_800_000_000);
        for i in 0..5u64 {
            std::fs::write(&src, format!("{{\"v\":{i}}}")).unwrap();
            assert!(backup_file_into(&src, &out, 3, t0 + Duration::from_secs(i * 60)).unwrap().is_some());
        }
        // Same content again: no new file.
        assert!(backup_file_into(&src, &out, 3, t0 + Duration::from_secs(999)).unwrap().is_none());
        let list = list_backups_in(&out);
        assert_eq!(list.len(), 3, "pruned to keep=3");
        assert_eq!(std::fs::read_to_string(&list[0]).unwrap(), "{\"v\":4}", "newest first");
        assert!(read_backup(&list[0]).is_ok());
        std::fs::write(&list[0], "not json").unwrap();
        assert!(read_backup(&list[0]).is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
