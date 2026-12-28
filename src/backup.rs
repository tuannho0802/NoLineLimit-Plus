//! Backups of drawings.json.
//! Files: <app data>/backups/drawings-YYYYMMDD-HHMMSS[-n][-kind][-pin].json (UTC stamp), so a
//! plain name sort is chronological. `kind` says why it was made (auto / edit / manual /
//! restore); `-pin` marks a backup that pruning never deletes.

use crate::config::{app_data_dir, storage_path};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    /// Every N hours.
    Interval,
    /// After the drawings changed.
    Edit,
    /// "Back up now" button.
    Manual,
    /// Taken right before a restore.
    BeforeRestore,
    /// Files from older versions without a kind.
    Unknown,
}

impl Kind {
    fn suffix(self) -> &'static str {
        match self {
            Kind::Interval => "auto",
            Kind::Edit => "edit",
            Kind::Manual => "manual",
            Kind::BeforeRestore => "restore",
            Kind::Unknown => "",
        }
    }
    fn from_suffix(s: &str) -> Kind {
        match s {
            "auto" => Kind::Interval,
            "edit" => Kind::Edit,
            "manual" => Kind::Manual,
            "restore" => Kind::BeforeRestore,
            _ => Kind::Unknown,
        }
    }
}

/// What the UI shows for one backup file.
#[derive(Debug, Clone)]
pub struct BackupInfo {
    pub path: PathBuf,
    /// "2026-12-15 05:04:03" (UTC, from the file name).
    pub utc: String,
    /// Seconds since the Unix epoch (from the file name), for local-time display / age.
    pub epoch: i64,
    pub kind: Kind,
    pub pinned: bool,
    pub bytes: u64,
    /// Number of drawings and of symbols that have drawings (None if the file is unreadable).
    pub drawings: Option<usize>,
    pub symbols: Option<usize>,
}

pub fn backup_dir() -> PathBuf {
    let d = app_data_dir().join("backups");
    let _ = std::fs::create_dir_all(&d);
    d
}

fn epoch_secs(t: SystemTime) -> i64 {
    t.duration_since(SystemTime::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0) as i64
}

fn stamp(t: SystemTime) -> String {
    // UTC timestamp without extra crates: YYYYMMDD-HHMMSS.
    let secs = epoch_secs(t);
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

fn days_from_civil(y: i64, m: u32, d: u32) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let mp = (m as i64 + 9) % 12;
    let doy = (153 * mp + 2) / 5 + d as i64 - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

/// Local time zone offset from UTC in seconds (Windows: from the system clock; elsewhere 0).
pub fn local_offset_secs() -> i64 {
    #[cfg(target_os = "windows")]
    {
        #[repr(C)]
        struct St {
            y: u16,
            mo: u16,
            _dow: u16,
            d: u16,
            h: u16,
            mi: u16,
            s: u16,
            _ms: u16,
        }
        #[link(name = "kernel32")]
        extern "system" {
            fn GetLocalTime(lp: *mut St);
            fn GetSystemTime(lp: *mut St);
        }
        let to_secs = |t: &St| days_from_civil(t.y as i64, t.mo as u32, t.d as u32) * 86_400 + t.h as i64 * 3600 + t.mi as i64 * 60 + t.s as i64;
        unsafe {
            let mut l = std::mem::zeroed::<St>();
            let mut u = std::mem::zeroed::<St>();
            GetLocalTime(&mut l);
            GetSystemTime(&mut u);
            let diff = to_secs(&l) - to_secs(&u);
            // Round to 15 minutes to absorb the tick between the two calls.
            (diff as f64 / 900.0).round() as i64 * 900
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        0
    }
}

/// "2026-12-15 12:04" in local time for an epoch.
pub fn format_local(epoch: i64) -> String {
    let t = epoch + local_offset_secs();
    let (y, m, d) = civil_from_days(t.div_euclid(86_400));
    let rem = t.rem_euclid(86_400);
    format!("{y:04}-{m:02}-{d:02} {:02}:{:02}", rem / 3600, (rem % 3600) / 60)
}

/// Parses "drawings-YYYYMMDD-HHMMSS[-n][-kind][-pin].json" → (epoch, kind, pinned).
pub fn parse_name(name: &str) -> Option<(i64, Kind, bool)> {
    let core = name.strip_prefix("drawings-")?.strip_suffix(".json")?;
    let mut parts = core.split('-');
    let date = parts.next()?;
    let time = parts.next()?;
    if date.len() != 8 || time.len() != 6 || !date.chars().chain(time.chars()).all(|c| c.is_ascii_digit()) {
        return None;
    }
    let y: i64 = date[0..4].parse().ok()?;
    let mo: u32 = date[4..6].parse().ok()?;
    let d: u32 = date[6..8].parse().ok()?;
    let h: i64 = time[0..2].parse().ok()?;
    let mi: i64 = time[2..4].parse().ok()?;
    let s: i64 = time[4..6].parse().ok()?;
    let epoch = days_from_civil(y, mo, d) * 86_400 + h * 3600 + mi * 60 + s;
    let mut kind = Kind::Unknown;
    let mut pinned = false;
    for p in parts {
        if p == "pin" {
            pinned = true;
        } else if p.chars().all(|c| c.is_ascii_digit()) {
            // collision counter
        } else {
            kind = Kind::from_suffix(p);
        }
    }
    Some((epoch, kind, pinned))
}

fn is_backup_name(n: &str) -> bool {
    n.starts_with("drawings-") && n.ends_with(".json")
}

/// Backups in `dir`, newest first.
pub fn list_backups_in(dir: &Path) -> Vec<PathBuf> {
    let mut v: Vec<PathBuf> = std::fs::read_dir(dir)
        .map(|it| {
            it.filter_map(|e| e.ok().map(|e| e.path()))
                .filter(|p| p.file_name().and_then(|n| n.to_str()).map(is_backup_name).unwrap_or(false))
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

/// Counts drawings and symbols in a drawings.json text: { "<symbol>": [ ...drawings ], ... }.
pub fn count_drawings(txt: &str) -> Option<(usize, usize)> {
    let v: serde_json::Value = serde_json::from_str(txt).ok()?;
    let obj = v.as_object()?;
    let mut drawings = 0;
    let mut symbols = 0;
    for val in obj.values() {
        if let Some(a) = val.as_array() {
            if !a.is_empty() {
                symbols += 1;
                drawings += a.len();
            }
        }
    }
    Some((drawings, symbols))
}

pub fn backup_info(path: &Path) -> BackupInfo {
    let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
    let (epoch, kind, pinned) = parse_name(name).unwrap_or((0, Kind::Unknown, false));
    let bytes = std::fs::metadata(path).map(|m| m.len()).unwrap_or(0);
    let counts = std::fs::read_to_string(path).ok().and_then(|t| count_drawings(&t));
    let days = epoch.div_euclid(86_400);
    let rem = epoch.rem_euclid(86_400);
    let (y, m, d) = civil_from_days(days);
    BackupInfo {
        path: path.to_path_buf(),
        utc: format!("{y:04}-{m:02}-{d:02} {:02}:{:02}:{:02}", rem / 3600, (rem % 3600) / 60, rem % 60),
        epoch,
        kind,
        pinned,
        bytes,
        drawings: counts.map(|c| c.0),
        symbols: counts.map(|c| c.1),
    }
}

/// Deletes unpinned backups beyond `keep` (newest kept) and, when `keep_days` > 0, older than that.
pub fn prune(dir: &Path, keep: usize, keep_days: u32, now: SystemTime) {
    let cutoff = if keep_days > 0 { Some(epoch_secs(now) - keep_days as i64 * 86_400) } else { None };
    let mut kept = 0usize;
    for p in list_backups_in(dir) {
        let name = p.file_name().and_then(|n| n.to_str()).unwrap_or("").to_string();
        let (epoch, _, pinned) = parse_name(&name).unwrap_or((i64::MAX, Kind::Unknown, false));
        if pinned {
            continue;
        }
        let too_old = cutoff.is_some_and(|c| epoch < c);
        if kept >= keep.max(1) || too_old {
            let _ = std::fs::remove_file(&p);
        } else {
            kept += 1;
        }
    }
}

/// Copies `src` into `dir`, then prunes. Skips when the newest backup has the same content.
pub fn backup_file_into(src: &Path, dir: &Path, keep: usize, keep_days: u32, kind: Kind, now: SystemTime) -> Result<Option<PathBuf>, String> {
    let data = std::fs::read(src).map_err(|e| format!("read {}: {e}", src.display()))?;
    if data.is_empty() {
        return Ok(None);
    }
    if let Some(latest) = list_backups_in(dir).first() {
        if std::fs::read(latest).map(|b| b == data).unwrap_or(false) {
            return Ok(None);
        }
    }
    let st = stamp(now);
    let suffix = match kind.suffix() {
        "" => String::new(),
        s => format!("-{s}"),
    };
    let mut dst = dir.join(format!("drawings-{st}{suffix}.json"));
    let mut n = 2;
    while dst.exists() {
        dst = dir.join(format!("drawings-{st}-{n}{suffix}.json"));
        n += 1;
    }
    std::fs::write(&dst, &data).map_err(|e| format!("write {}: {e}", dst.display()))?;
    prune(dir, keep, keep_days, now);
    Ok(Some(dst))
}

pub fn backup_now(keep: usize, keep_days: u32, kind: Kind) -> Result<Option<PathBuf>, String> {
    // Not in the middle of a page's save or a restore.
    let _disk = crate::drawings_store::lock();
    backup_file_into(&storage_path(), &backup_dir(), keep, keep_days, kind, SystemTime::now())
}

/// Pins or unpins a backup (renames the file). Returns the new path.
pub fn set_pinned(path: &Path, pin: bool) -> Result<PathBuf, String> {
    let name = path.file_name().and_then(|n| n.to_str()).ok_or("bad file name")?;
    let core = name.strip_suffix(".json").ok_or("not a backup")?;
    let new_core = if pin {
        if core.ends_with("-pin") { return Ok(path.to_path_buf()); }
        format!("{core}-pin")
    } else {
        core.strip_suffix("-pin").unwrap_or(core).to_string()
    };
    let dst = path.with_file_name(format!("{new_core}.json"));
    std::fs::rename(path, &dst).map_err(|e| format!("rename: {e}"))?;
    Ok(dst)
}

pub fn delete_backup(path: &Path) -> Result<(), String> {
    let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
    if !is_backup_name(name) {
        return Err("not a backup file".into());
    }
    std::fs::remove_file(path).map_err(|e| format!("delete: {e}"))
}

/// Validates a backup and returns its JSON text (the caller restores it with
/// `drawings_store::restore_backup_text` and pushes the result to the overlays).
pub fn read_backup(path: &Path) -> Result<String, String> {
    let txt = std::fs::read_to_string(path).map_err(|e| format!("read backup: {e}"))?;
    serde_json::from_str::<serde_json::Value>(&txt).map_err(|e| format!("backup is not valid JSON: {e}"))?;
    Ok(txt)
}

/// Background loop: interval backups and "after every change" backups.
pub fn spawn_auto_backup(shared: std::sync::Arc<std::sync::Mutex<crate::state::SharedState>>) {
    std::thread::spawn(move || {
        let started = std::time::Instant::now();
        let mut last_interval: Option<std::time::Instant> = None;
        // Change tracking: the write counter we last backed up, and when it last moved.
        let mut backed_seq: Option<u64> = None;
        let mut seen_seq: u64 = 0;
        let mut changed_at = std::time::Instant::now();
        loop {
            std::thread::sleep(Duration::from_secs(1));
            let (on, interval, hours, on_change, delay, keep, keep_days, seq) = match shared.lock() {
                Ok(st) => (
                    st.config.features.auto_backup,
                    st.config.backup_interval,
                    st.config.backup_every_hours.max(1),
                    st.config.backup_on_change,
                    st.config.backup_change_delay_secs.min(600),
                    st.config.backup_keep.max(1) as usize,
                    st.config.backup_keep_days,
                    st.drawings_write_seq,
                ),
                Err(_) => continue,
            };
            if seq != seen_seq {
                seen_seq = seq;
                changed_at = std::time::Instant::now();
            }
            if backed_seq.is_none() {
                // Writes made before the launcher started (or before the option was on) don't count.
                backed_seq = Some(seq);
            }
            if !on {
                backed_seq = Some(seq);
                continue;
            }
            let mut job: Option<Kind> = None;
            if on_change && backed_seq != Some(seq) && changed_at.elapsed() >= Duration::from_secs(delay as u64) {
                job = Some(Kind::Edit);
            } else if interval {
                let due = match last_interval {
                    Some(t) => t.elapsed() >= Duration::from_secs(hours as u64 * 3600),
                    // First interval backup a minute after start, not immediately.
                    None => started.elapsed() >= Duration::from_secs(60),
                };
                if due {
                    job = Some(Kind::Interval);
                    last_interval = Some(std::time::Instant::now());
                }
            }
            let Some(kind) = job else { continue };
            backed_seq = Some(seq);
            let res = backup_now(keep, keep_days, kind);
            if let Ok(mut st) = shared.lock() {
                match res {
                    Ok(Some(p)) => {
                        st.backup_list_seq += 1;
                        let level = if kind == Kind::Edit { crate::state::LogLevel::Debug } else { crate::state::LogLevel::Success };
                        st.log(level, "BACKUP", format!("Saved {}", p.display()));
                    }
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
        let (e, k, p) = parse_name("drawings-20261215-050403-2-edit-pin.json").unwrap();
        assert_eq!(e, 1_797_311_043);
        assert_eq!(k, Kind::Edit);
        assert!(p);
        assert_eq!(parse_name("drawings-20261215-050403.json").unwrap().1, Kind::Unknown);
        assert!(parse_name("other.json").is_none());
    }

    #[test]
    fn backups_skip_duplicates_prune_and_keep_pins() {
        let dir = tmp("prune");
        let src = dir.join("drawings.json");
        let out = dir.join("b");
        std::fs::create_dir_all(&out).unwrap();
        let t0 = SystemTime::UNIX_EPOCH + Duration::from_secs(1_800_000_000);
        for i in 0..5u64 {
            std::fs::write(&src, format!("{{\"A\":[{i}]}}")).unwrap();
            assert!(backup_file_into(&src, &out, 3, 0, Kind::Edit, t0 + Duration::from_secs(i * 60)).unwrap().is_some());
        }
        // Same content again: no new file.
        assert!(backup_file_into(&src, &out, 3, 0, Kind::Manual, t0 + Duration::from_secs(999)).unwrap().is_none());
        let list = list_backups_in(&out);
        assert_eq!(list.len(), 3, "pruned to keep=3");
        assert_eq!(std::fs::read_to_string(&list[0]).unwrap(), "{\"A\":[4]}", "newest first");
        let info = backup_info(&list[0]);
        assert_eq!(info.kind, Kind::Edit);
        assert_eq!((info.drawings, info.symbols), (Some(1), Some(1)));

        // A pinned backup survives pruning.
        let oldest = list[2].clone();
        let pinned = set_pinned(&oldest, true).unwrap();
        for i in 5..9u64 {
            std::fs::write(&src, format!("{{\"A\":[{i}]}}")).unwrap();
            backup_file_into(&src, &out, 2, 0, Kind::Interval, t0 + Duration::from_secs(i * 60)).unwrap();
        }
        let list = list_backups_in(&out);
        assert!(list.contains(&pinned));
        assert_eq!(list.len(), 3, "2 newest + 1 pinned");
        let unpinned = set_pinned(&pinned, false).unwrap();
        assert!(!backup_info(&unpinned).pinned);
        delete_backup(&unpinned).unwrap();
        assert_eq!(list_backups_in(&out).len(), 2);

        assert!(read_backup(&list[0]).is_ok());
        std::fs::write(&list[0], "not json").unwrap();
        assert!(read_backup(&list[0]).is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn prune_by_age() {
        let dir = tmp("age");
        let now = SystemTime::UNIX_EPOCH + Duration::from_secs(1_800_000_000);
        for (i, age_days) in [0u64, 2, 10].iter().enumerate() {
            let t = now - Duration::from_secs(age_days * 86_400);
            std::fs::write(dir.join(format!("drawings-{}-auto.json", stamp(t))), format!("{i}")).unwrap();
        }
        prune(&dir, 100, 7, now);
        assert_eq!(list_backups_in(&dir).len(), 2, "the 10-day-old backup is removed");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn counts_drawings_per_symbol() {
        assert_eq!(count_drawings(r#"{"A":[1,2],"B":[],"C":[3]}"#), Some((3, 2)));
        assert_eq!(count_drawings("[]"), None);
    }
}
