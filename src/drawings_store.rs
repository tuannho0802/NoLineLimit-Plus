//! drawings.json is one file shared by every TradingView page the launcher serves: the Desktop
//! app and web tabs in any browser or Chrome profile. Each page keeps its own copy (memory and
//! that profile's localStorage) and sends the whole database on every save.
//!
//! Writing that payload over the file made the last page to save win: drawings made in another
//! window it had never seen were erased from disk (and from every later backup). Saves are now
//! merged into the file per symbol instead:
//!
//! * Every symbol has a time stamp in `__tickerUpdatedAt`; a stamp without drawings under that
//!   key is a tombstone (the symbol was deleted or removed by a restore).
//! * The launcher remembers, per page, what that page last sent (its "base"). A symbol the page
//!   did not change since then cannot overwrite a newer version on disk, whatever its stamp.
//! * When the page and the disk both changed a symbol, the drawings are merged one by one by id
//!   (added on either side kept, deleted on either side removed, edited on one side kept); a
//!   drawing edited on both sides goes to the side with the newer symbol stamp.
//! * Without a base (a page that was already running when the launcher attached), the newer
//!   symbol stamp wins.

use serde_json::{Map, Value};
use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::sync::{Mutex, MutexGuard};

pub const META_UPDATED: &str = "__updatedAt";
pub const META_TICKERS: &str = "__tickerUpdatedAt";

/// Serialises every read-modify-write of drawings.json (page saves, restores, backups).
static DISK_WRITE_LOCK: Mutex<()> = Mutex::new(());

pub fn lock() -> MutexGuard<'static, ()> {
    DISK_WRITE_LOCK.lock().unwrap_or_else(|e| e.into_inner())
}

fn is_meta(k: &str) -> bool {
    k == META_UPDATED || k == META_TICKERS
}

fn num(v: Option<&Value>) -> Option<i64> {
    v.and_then(|v| v.as_f64()).filter(|f| f.is_finite()).map(|f| f.round() as i64)
}

/// One side of the merge (disk, incoming page payload or the page's base).
struct Doc<'a> {
    obj: &'a Map<String, Value>,
    updated: i64,
    stamps: Option<&'a Map<String, Value>>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
enum Rec<'a> {
    Present(&'a Value),
    /// Time stamp but no drawings: deleted.
    Tomb,
    Absent,
}

impl<'a> Rec<'a> {
    fn value(self) -> Option<&'a Value> {
        match self {
            Rec::Present(v) => Some(v),
            _ => None,
        }
    }
    /// Same content: a tombstone and a missing key both mean "no drawings".
    fn same(self, other: Rec) -> bool {
        self.value() == other.value()
    }
}

impl<'a> Doc<'a> {
    fn new(v: &'a Value) -> Option<Doc<'a>> {
        let obj = v.as_object()?;
        Some(Doc {
            obj,
            updated: num(obj.get(META_UPDATED)).unwrap_or(0),
            stamps: obj.get(META_TICKERS).and_then(|m| m.as_object()),
        })
    }
    fn entry(&self, k: &str) -> Option<i64> {
        num(self.stamps.and_then(|m| m.get(k)))
    }
    /// Stamp of a key, with the overlay's fallback (the document stamp). Values that carry their
    /// own `savedAt` (the tool presets) use it, since saves do not stamp that key.
    fn ts(&self, k: &str) -> i64 {
        let own = self.obj.get(k).and_then(|v| num(v.get("savedAt")));
        match (own, self.entry(k)) {
            (Some(s), Some(e)) => s.max(e),
            (Some(s), None) => s,
            (None, Some(e)) => e,
            (None, None) => self.updated,
        }
    }
    fn rec(&self, k: &str) -> Rec<'a> {
        match self.obj.get(k) {
            Some(v) => Rec::Present(v),
            None if self.entry(k).is_some() => Rec::Tomb,
            None => Rec::Absent,
        }
    }
    fn keys(&self) -> impl Iterator<Item = &'a String> + 'a {
        let stamps = self.stamps;
        self.obj.keys().chain(stamps.into_iter().flat_map(|m| m.keys())).filter(|k| !is_meta(k))
    }
}

/// What the merge kept for one key.
enum Out {
    Value(Value, i64),
    Tomb(i64),
    Nothing,
}

#[derive(Debug, Clone)]
pub struct MergeOutcome {
    pub json: String,
    /// Keys whose result differs from what the page sent (newer drawings kept from disk, or
    /// drawings merged): the page should take the result back.
    pub differs_from_incoming: Vec<String>,
    /// Keys whose drawings on disk change with this save (added, replaced, merged or deleted).
    pub changed_on_disk: Vec<String>,
    /// False when the merge left drawings.json exactly as it was (nothing written).
    pub wrote: bool,
    /// drawings.json could not be read as JSON (it is set aside before the write).
    pub disk_was_invalid: bool,
}

fn id_key(v: &Value) -> String {
    match v.get("id") {
        Some(id) if !id.is_null() => format!("id:{id}"),
        _ => format!("raw:{v}"),
    }
}

fn index(list: &[Value]) -> HashMap<String, &Value> {
    let mut m = HashMap::new();
    for v in list {
        m.entry(id_key(v)).or_insert(v);
    }
    m
}

/// Field-level three-way merge of one drawing changed in a page and on disk since `base`:
/// a field changed on one side only takes that side; a field changed on both takes the page
/// when `page_wins`, else the disk. Non-object drawings fall back to the winner.
pub fn merge_fields(base: &Value, page: &Value, disk: &Value, page_wins: bool) -> Value {
    let (Some(b), Some(p), Some(d)) = (base.as_object(), page.as_object(), disk.as_object()) else {
        return if page_wins { page.clone() } else { disk.clone() };
    };
    let mut keys: Vec<&String> = p.keys().collect();
    for k in d.keys().chain(b.keys()) {
        if !keys.contains(&k) {
            keys.push(k);
        }
    }
    let mut out = serde_json::Map::new();
    for k in keys {
        let (bv, pv, dv) = (b.get(k), p.get(k), d.get(k));
        // Changed only on disk -> disk; changed in the page (only there, or on both sides with the
        // page newer) -> page; changed on both with the disk newer -> disk.
        let take_page = pv != bv && (dv == bv || page_wins);
        let pick = if take_page { pv } else { dv };
        if let Some(v) = pick {
            out.insert(k.clone(), v.clone());
        }
    }
    Value::Object(out)
}

/// Three-way merge of one symbol's drawings by id. `page_wins` settles a drawing changed on
/// both sides (or changed on one side and deleted on the other).
pub fn merge_shapes(base: &[Value], page: &[Value], disk: &[Value], page_wins: bool) -> Vec<Value> {
    let b = index(base);
    let d = index(disk);
    let p_ids: HashSet<String> = page.iter().map(id_key).collect();
    let mut out: Vec<Value> = Vec::with_capacity(page.len().max(disk.len()));
    let mut out_ids: HashSet<String> = HashSet::new();
    for x in page {
        let mut merged_store: Vec<Value> = Vec::new();
        let k = id_key(x);
        let bx = b.get(&k).copied();
        let keep = match d.get(&k).copied() {
            Some(dx) => {
                if dx == x || bx == Some(dx) {
                    // Same, or only the page changed it.
                    Some(x)
                } else if bx == Some(x) {
                    // Only the disk changed it.
                    Some(dx)
                } else if let Some(bx) = bx {
                    // Changed on both sides (e.g. moved in one window, visibility or style
                    // changed in another): merge field by field, the newer side settles a field
                    // changed on both.
                    merged_store.push(merge_fields(bx, x, dx, page_wins));
                    merged_store.last()
                } else if page_wins {
                    Some(x)
                } else {
                    Some(dx)
                }
            }
            None => match bx {
                // Added in this page.
                None => Some(x),
                // Deleted elsewhere: gone unless this page edited it and is newer.
                Some(bx) if bx != x && page_wins => Some(x),
                Some(_) => None,
            },
        };
        if let Some(v) = keep {
            out_ids.insert(k);
            out.push(v.clone());
        }
    }
    // Drawings only on disk: added elsewhere (kept), or deleted in this page.
    for (i, dx) in disk.iter().enumerate() {
        let k = id_key(dx);
        if p_ids.contains(&k) || out_ids.contains(&k) {
            continue;
        }
        let keep = match b.get(&k).copied() {
            None => true,
            Some(bx) => bx != dx && !page_wins,
        };
        if !keep {
            continue;
        }
        // Keep the disk order: insert right after the nearest earlier disk drawing we kept.
        let pos = disk[..i]
            .iter()
            .rev()
            .find_map(|prev| {
                let pk = id_key(prev);
                out.iter().position(|o| id_key(o) == pk)
            })
            .map(|p| p + 1)
            .unwrap_or(0);
        out_ids.insert(k);
        out.insert(pos, dx.clone());
    }
    out
}

fn decide(k: &str, inc: &Doc, disk: &Doc, base: Option<&Doc>) -> Out {
    let ri = inc.rec(k);
    let rd = disk.rec(k);
    let ti = inc.ts(k);
    let td = disk.ts(k);
    let now_i = inc.updated.max(ti);
    let keep_disk = || match rd {
        Rec::Present(v) => Out::Value(v.clone(), td),
        Rec::Tomb => Out::Tomb(td),
        Rec::Absent => Out::Nothing,
    };
    // Same drawings on both sides: only the stamps may differ.
    if ri.same(rd) {
        return match ri.value() {
            Some(v) => Out::Value(v.clone(), ti.max(td)),
            None => match (inc.entry(k), disk.entry(k)) {
                (None, None) => Out::Nothing,
                (a, b) => Out::Tomb(a.unwrap_or(i64::MIN).max(b.unwrap_or(i64::MIN))),
            },
        };
    }
    let Some(base) = base else {
        // No base: the newer stamp wins (a tombstone wins a tie).
        return match (ri, rd) {
            (Rec::Present(v), Rec::Absent) => Out::Value(v.clone(), ti),
            (Rec::Present(v), Rec::Tomb) if ti > td => Out::Value(v.clone(), ti),
            (Rec::Present(v), Rec::Present(_)) if ti >= td => Out::Value(v.clone(), ti),
            (Rec::Tomb, Rec::Present(_)) if inc.entry(k).unwrap_or(i64::MIN) >= td => Out::Tomb(inc.entry(k).unwrap_or(td)),
            _ => keep_disk(),
        };
    };
    let rb = base.rec(k);
    let page_changed = !ri.same(rb);
    let disk_changed = !rd.same(rb);
    if !page_changed {
        // Nothing new from this page: the disk stands. A symbol that vanished from disk without a
        // tombstone (file replaced by hand, older launcher) is kept rather than lost.
        return match (ri, rd) {
            (Rec::Present(v), Rec::Absent) => Out::Value(v.clone(), ti),
            _ => keep_disk(),
        };
    }
    if !disk_changed {
        // Only this page changed it since its base. Stamp it at least as new as this save so
        // other windows take it, also when the page changed a symbol without stamping it.
        return match (ri, rd) {
            // Brought back from an older local copy after a delete/restore: needs a newer stamp.
            (Rec::Present(_), Rec::Tomb) if ti <= td => keep_disk(),
            (Rec::Present(v), _) => Out::Value(v.clone(), now_i.max(td.saturating_add(1))),
            (_, Rec::Present(_)) => Out::Tomb(inc.entry(k).unwrap_or(now_i).max(td.saturating_add(1))),
            _ => keep_disk(),
        };
    }
    // Both sides changed it since the page's base.
    match (ri, rd) {
        (Rec::Present(iv), Rec::Present(dv)) => match (iv.as_array(), dv.as_array()) {
            (Some(ia), Some(da)) => {
                let empty = Vec::new();
                let ba = rb.value().and_then(|v| v.as_array()).unwrap_or(&empty);
                let merged = Value::Array(merge_shapes(ba, ia, da, ti >= td));
                if &merged == dv {
                    Out::Value(merged, td)
                } else {
                    Out::Value(merged, ti.max(td).saturating_add(1))
                }
            }
            _ if ti >= td => Out::Value(iv.clone(), ti),
            _ => keep_disk(),
        },
        (Rec::Present(iv), _) if ti > td => Out::Value(iv.clone(), ti.max(td.saturating_add(1))),
        (_, Rec::Present(_)) => match inc.entry(k) {
            Some(del) if del >= td => Out::Tomb(del),
            _ => keep_disk(),
        },
        _ => keep_disk(),
    }
}

/// Merges a page's save into what is on disk. `base` is what that page sent last (or the seed it
/// started from); `None` when unknown. Fails only when the payload is not a JSON object.
pub fn merge_values(current: Option<&Value>, incoming: &Value, base: Option<&Value>) -> Result<MergeOutcome, String> {
    let inc = Doc::new(incoming).ok_or("drawings payload is not a JSON object")?;
    let empty = Value::Object(Map::new());
    let disk = Doc::new(current.unwrap_or(&empty)).unwrap_or_else(|| Doc::new(&empty).expect("object"));
    let base = base.and_then(Doc::new);

    let mut keys: Vec<&String> = inc.keys().chain(disk.keys()).collect();
    keys.sort();
    keys.dedup();

    let mut obj = Map::new();
    let mut stamps = Map::new();
    let mut differs = Vec::new();
    let mut changed = Vec::new();
    // The file's own stamp moves only with what this merge keeps (a save that changes nothing on
    // disk leaves the file as it was).
    let mut newest = disk.updated;
    for k in keys {
        let out = decide(k, &inc, &disk, base.as_ref());
        let (val, ts) = match out {
            Out::Value(v, ts) => (Some(v), ts),
            Out::Tomb(ts) => (None, ts),
            Out::Nothing => continue,
        };
        let res_rec = match &val {
            Some(v) => Rec::Present(v),
            None => Rec::Tomb,
        };
        if !res_rec.same(inc.rec(k)) || ts > inc.ts(k) {
            differs.push(k.clone());
        }
        if !res_rec.same(disk.rec(k)) {
            changed.push(k.clone());
        }
        newest = newest.max(ts);
        stamps.insert(k.clone(), Value::from(ts));
        if let Some(v) = val {
            obj.insert(k.clone(), v);
        }
    }
    obj.insert(META_UPDATED.to_string(), Value::from(newest));
    obj.insert(META_TICKERS.to_string(), Value::Object(stamps));
    let value = Value::Object(obj);
    let json = serde_json::to_string(&value).map_err(|e| e.to_string())?;
    Ok(MergeOutcome {
        wrote: current != Some(&value),
        json,
        differs_from_incoming: differs,
        changed_on_disk: changed,
        disk_was_invalid: false,
    })
}

/// Text-to-text merge without a base (stamps decide). Invalid incoming JSON is an error; invalid
/// current JSON counts as empty. (The launcher itself merges with a base: `save_incoming`.)
#[cfg_attr(not(test), allow(dead_code))]
pub fn merge_drawings(current_disk_json: &str, incoming_json: &str) -> Result<String, String> {
    let incoming: Value = serde_json::from_str(incoming_json).map_err(|e| format!("invalid drawings payload: {e}"))?;
    let current: Option<Value> = serde_json::from_str(current_disk_json).ok();
    Ok(merge_values(current.as_ref(), &incoming, None)?.json)
}

/// The overlay took these symbols from a pushed copy of drawings.json: the page's base now holds
/// them too, so its next save is not mistaken for adding (or deleting) them itself.
pub fn adopt_into_base(base: &mut Value, pushed: &Value, taken: &[String]) {
    let (Some(b), Some(p)) = (base.as_object_mut(), Doc::new(pushed)) else { return };
    for k in taken.iter().filter(|k| !is_meta(k)) {
        match p.obj.get(k.as_str()) {
            Some(v) => {
                b.insert(k.clone(), v.clone());
            }
            None => {
                b.remove(k.as_str());
            }
        }
        let ts = Value::from(p.ts(k));
        match b.get_mut(META_TICKERS).and_then(|m| m.as_object_mut()) {
            Some(m) => {
                m.insert(k.clone(), ts);
            }
            None => {
                let mut m = Map::new();
                m.insert(k.clone(), ts);
                b.insert(META_TICKERS.to_string(), Value::Object(m));
            }
        }
    }
}

fn parse_disk(txt: &str) -> (Option<Value>, bool) {
    let t = txt.trim();
    if t.is_empty() {
        return (None, false);
    }
    match serde_json::from_str::<Value>(t) {
        Ok(v) if v.is_object() => (Some(v), false),
        _ => (None, true),
    }
}

fn write_atomic(path: &Path, data: &str) -> Result<(), String> {
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, data).map_err(|e| format!("write tmp failed: {e}"))?;
    if std::fs::rename(&tmp, path).is_err() {
        std::fs::write(path, data).map_err(|e| format!("fallback write failed: {e}"))?;
        let _ = std::fs::remove_file(&tmp);
    }
    Ok(())
}

/// Sets an unreadable drawings.json aside (drawings.invalid.json) instead of losing it.
fn keep_invalid(path: &Path) {
    let _ = std::fs::copy(path, path.with_file_name("drawings.invalid.json"));
}

/// Current drawings.json as a seed for a page: the file's text when it is a JSON object, else "{}".
pub fn read_seed(path: &Path) -> (String, bool) {
    let _g = lock();
    let txt = std::fs::read_to_string(path).unwrap_or_default();
    match parse_disk(&txt) {
        (Some(_), _) => (txt.trim().to_string(), false),
        (None, invalid) => ("{}".to_string(), invalid),
    }
}

/// Merges one page's save into drawings.json under the disk lock and writes it atomically.
pub fn save_incoming(path: &Path, incoming: &Value, base: Option<&Value>) -> Result<MergeOutcome, String> {
    let _g = lock();
    let txt = std::fs::read_to_string(path).unwrap_or_default();
    let (current, invalid) = parse_disk(&txt);
    if invalid {
        keep_invalid(path);
    }
    let mut out = merge_values(current.as_ref(), incoming, base)?;
    out.disk_was_invalid = invalid;
    if out.wrote {
        write_atomic(path, &out.json)?;
    }
    Ok(out)
}

/// A backup made ready to replace the current drawings: every symbol in it is stamped `now_ms`,
/// and every symbol on disk that the backup does not have gets a tombstone at `now_ms`, so pages
/// and profiles that were not open during the restore do not bring the replaced drawings back.
pub fn stamp_restore(backup: &Value, current: Option<&Value>, now_ms: i64) -> Result<Value, String> {
    let b = backup.as_object().ok_or("backup is not a JSON object")?;
    let mut obj = Map::new();
    let mut stamps = Map::new();
    for (k, v) in b {
        if is_meta(k) {
            continue;
        }
        obj.insert(k.clone(), v.clone());
        stamps.insert(k.clone(), Value::from(now_ms));
    }
    if let Some(cur) = current.and_then(Doc::new) {
        for k in cur.keys() {
            if !b.contains_key(k.as_str()) {
                stamps.insert(k.clone(), Value::from(now_ms));
            }
        }
    }
    obj.insert(META_UPDATED.to_string(), Value::from(now_ms));
    obj.insert(META_TICKERS.to_string(), Value::Object(stamps));
    Ok(Value::Object(obj))
}

fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// Writes a backup over drawings.json (see `stamp_restore`) and returns the text that was written.
pub fn restore_backup_text(path: &Path, backup_txt: &str) -> Result<String, String> {
    let backup: Value = serde_json::from_str(backup_txt).map_err(|e| format!("backup is not valid JSON: {e}"))?;
    let _g = lock();
    let txt = std::fs::read_to_string(path).unwrap_or_default();
    let (current, invalid) = parse_disk(&txt);
    if invalid {
        keep_invalid(path);
    }
    // Never stamp behind what is on disk (clock moved back): the restore must be the newest.
    let floor = current.as_ref().and_then(Doc::new).map(|d| {
        let mut m = d.updated;
        for k in d.keys() {
            m = m.max(d.ts(k));
        }
        m.saturating_add(1)
    });
    let stamped = stamp_restore(&backup, current.as_ref(), now_ms().max(floor.unwrap_or(0)))?;
    let json = serde_json::to_string(&stamped).map_err(|e| e.to_string())?;
    write_atomic(path, &json)?;
    Ok(json)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn s(id: i64, x: i64) -> Value {
        json!({ "id": id, "tool": "trend", "pts": [{ "time": x, "price": 1.0 }] })
    }

    fn merge(cur: &Value, inc: &Value, base: Option<&Value>) -> Value {
        serde_json::from_str(&merge_values(Some(cur), inc, base).unwrap().json).unwrap()
    }

    fn ids(v: &Value, k: &str) -> Vec<i64> {
        v[k].as_array().map(|a| a.iter().map(|x| x["id"].as_i64().unwrap()).collect()).unwrap_or_default()
    }

    #[test]
    fn three_pages_different_tickers_all_kept() {
        // App, Web profile 1 and Web profile 2 each draw on their own symbol, starting from the
        // same empty disk. Before the fix each save replaced the file with that page's database.
        let base = json!({});
        let app = json!({ "__updatedAt": 100, "__tickerUpdatedAt": { "BTC": 100 }, "BTC": [s(1, 1)] });
        let web1 = json!({ "__updatedAt": 110, "__tickerUpdatedAt": { "ETH": 110 }, "ETH": [s(2, 1)] });
        let web2 = json!({ "__updatedAt": 120, "__tickerUpdatedAt": { "XAU": 120 }, "XAU": [s(3, 1)] });
        let mut disk = json!({});
        for page in [&app, &web1, &web2] {
            disk = merge(&disk, page, Some(&base));
        }
        assert_eq!(ids(&disk, "BTC"), vec![1]);
        assert_eq!(ids(&disk, "ETH"), vec![2]);
        assert_eq!(ids(&disk, "XAU"), vec![3]);
        // Same without bases (text API, stamps only).
        let mut txt = "{}".to_string();
        for page in [&app, &web1, &web2] {
            txt = merge_drawings(&txt, &page.to_string()).unwrap();
        }
        let v: Value = serde_json::from_str(&txt).unwrap();
        assert_eq!((ids(&v, "BTC"), ids(&v, "ETH"), ids(&v, "XAU")), (vec![1], vec![2], vec![3]));
        assert_eq!(v["__updatedAt"], 120);
        assert_eq!(v["__tickerUpdatedAt"], json!({ "BTC": 100, "ETH": 110, "XAU": 120 }));
    }

    #[test]
    fn same_ticker_newer_wins_and_older_does_not_overwrite() {
        let disk = json!({ "__updatedAt": 200, "__tickerUpdatedAt": { "BTC": 200 }, "BTC": [s(1, 1), s(2, 2)] });
        let older = json!({ "__updatedAt": 150, "__tickerUpdatedAt": { "BTC": 150 }, "BTC": [s(1, 1)] });
        let newer = json!({ "__updatedAt": 300, "__tickerUpdatedAt": { "BTC": 300 }, "BTC": [s(1, 9)] });
        // Stamps only.
        let r = merge(&disk, &older, None);
        assert_eq!(r["BTC"], disk["BTC"], "an older save does not overwrite a newer symbol");
        assert_eq!(r["__tickerUpdatedAt"]["BTC"], 200);
        let r = merge(&disk, &newer, None);
        assert_eq!(r["BTC"], newer["BTC"], "a newer save wins the symbol");
        assert_eq!(r["__tickerUpdatedAt"]["BTC"], 300);
    }

    #[test]
    fn unchanged_symbol_stamped_now_does_not_overwrite_disk() {
        // A page that sits on BTC with a stale copy stamps BTC "now" on any save. With its base
        // the launcher sees it did not change BTC, so the newer drawings on disk stay.
        let base = json!({ "__updatedAt": 100, "__tickerUpdatedAt": { "BTC": 100 }, "BTC": [s(1, 1)] });
        let disk = json!({ "__updatedAt": 200, "__tickerUpdatedAt": { "BTC": 200 }, "BTC": [s(1, 1), s(2, 2)] });
        let inc = json!({ "__updatedAt": 900, "__tickerUpdatedAt": { "BTC": 900 }, "BTC": [s(1, 1)] });
        let out = merge_values(Some(&disk), &inc, Some(&base)).unwrap();
        let v: Value = serde_json::from_str(&out.json).unwrap();
        assert_eq!(ids(&v, "BTC"), vec![1, 2]);
        assert_eq!(out.differs_from_incoming, vec!["BTC".to_string()], "the page is told to take BTC back");
        assert!(out.changed_on_disk.is_empty() && !out.wrote, "nothing to write");
    }

    #[test]
    fn concurrent_edits_on_same_ticker_merge_by_id() {
        // Base [1,2,3]. The page adds 4, deletes 2 and moves 1; the disk (another profile) added
        // 5, deleted 3 and moved 2 (which the page deleted: the delete wins, the page is newer).
        let base = json!({ "__updatedAt": 100, "__tickerUpdatedAt": { "BTC": 100 }, "BTC": [s(1, 1), s(2, 2), s(3, 3)] });
        let disk = json!({ "__updatedAt": 200, "__tickerUpdatedAt": { "BTC": 200 }, "BTC": [s(1, 1), s(2, 22), s(5, 5)] });
        let inc = json!({ "__updatedAt": 300, "__tickerUpdatedAt": { "BTC": 300 }, "BTC": [s(1, 11), s(3, 3), s(4, 4)] });
        let r = merge(&disk, &inc, Some(&base));
        // 5 keeps its place after 1 (as on disk); 4 stays where the page put it.
        assert_eq!(ids(&r, "BTC"), vec![1, 5, 4]);
        assert_eq!(r["BTC"][0]["pts"][0]["time"], 11, "the page's move is kept");
        assert!(r["__tickerUpdatedAt"]["BTC"].as_i64().unwrap() > 300, "stamped newer than both sides");
        // If the disk is the newer side, its edit of 2 beats the page's delete.
        let inc_old = json!({ "__updatedAt": 150, "__tickerUpdatedAt": { "BTC": 150 }, "BTC": [s(1, 11), s(3, 3)] });
        let r = merge(&disk, &inc_old, Some(&base));
        assert_eq!(ids(&r, "BTC"), vec![1, 2, 5]);
    }

    #[test]
    fn deleted_shapes_stay_deleted() {
        // Page A deletes shape 2 (newer save). Page B, still holding [1,2] from before, saves an
        // unrelated symbol: shape 2 must not come back, with or without B's base.
        let disk0 = json!({ "__updatedAt": 100, "__tickerUpdatedAt": { "BTC": 100 }, "BTC": [s(1, 1), s(2, 2)] });
        let a = json!({ "__updatedAt": 200, "__tickerUpdatedAt": { "BTC": 200 }, "BTC": [s(1, 1)] });
        let disk1 = merge(&disk0, &a, Some(&disk0));
        assert_eq!(ids(&disk1, "BTC"), vec![1]);
        let b = json!({ "__updatedAt": 300, "__tickerUpdatedAt": { "BTC": 100, "ETH": 300 }, "BTC": [s(1, 1), s(2, 2)], "ETH": [s(7, 1)] });
        let r = merge(&disk1, &b, Some(&disk0));
        assert_eq!(ids(&r, "BTC"), vec![1], "with base");
        assert_eq!(ids(&r, "ETH"), vec![7]);
        let r = merge(&disk1, &b, None);
        assert_eq!(ids(&r, "BTC"), vec![1], "without base: the newer stamp wins");
        // B edits BTC later from its stale copy: the delete still holds, B's new drawing is kept.
        let b2 = json!({ "__updatedAt": 400, "__tickerUpdatedAt": { "BTC": 400 }, "BTC": [s(1, 1), s(2, 2), s(8, 8)] });
        let r = merge(&disk1, &b2, Some(&disk0));
        assert_eq!(ids(&r, "BTC"), vec![1, 8]);
    }

    #[test]
    fn deleted_symbol_tombstone_and_resurrection_rules() {
        let disk = json!({ "__updatedAt": 100, "__tickerUpdatedAt": { "LIVE": 100, "BTC": 100 }, "LIVE": [s(1, 1)], "BTC": [] });
        // The page removed LIVE (legacy migration): stamp kept, key gone.
        let inc = json!({ "__updatedAt": 200, "__tickerUpdatedAt": { "LIVE": 100, "BTC": 200 }, "BTC": [s(1, 1)] });
        let r = merge(&disk, &inc, Some(&disk));
        assert!(r.get("LIVE").is_none());
        assert!(r["__tickerUpdatedAt"]["LIVE"].as_i64().unwrap() > 100, "tombstone newer than the deleted copy");
        // A stale page that still has LIVE at the old stamp does not bring it back.
        let stale = json!({ "__updatedAt": 300, "__tickerUpdatedAt": { "LIVE": 100 }, "LIVE": [s(1, 1)] });
        let r2 = merge(&r, &stale, None);
        assert!(r2.get("LIVE").is_none());
        let r3 = merge(&r, &stale, Some(&json!({})));
        assert!(r3.get("LIVE").is_none());
        // Drawing there again later (newer stamp) brings the symbol back.
        let again = json!({ "__updatedAt": 999, "__tickerUpdatedAt": { "LIVE": 999 }, "LIVE": [s(9, 1)] });
        assert_eq!(ids(&merge(&r, &again, None), "LIVE"), vec![9]);
    }

    #[test]
    fn same_drawing_moved_in_one_window_and_visibility_changed_in_another_keeps_both() {
        let base = json!({"id": 7, "tool": "channel", "pts": [1, 2, 3], "color": "#f00"});
        let page = json!({"id": 7, "tool": "channel", "pts": [4, 5, 6], "color": "#f00"});
        let disk = json!({"id": 7, "tool": "channel", "pts": [1, 2, 3], "color": "#f00",
            "visRanges": {"hours": {"on": true, "min": 1, "max": 4}}});
        for page_wins in [true, false] {
            let out = merge_shapes(std::slice::from_ref(&base), std::slice::from_ref(&page), std::slice::from_ref(&disk), page_wins);
            assert_eq!(out.len(), 1);
            assert_eq!(out[0]["pts"], json!([4, 5, 6]), "the move is kept");
            assert_eq!(out[0]["visRanges"]["hours"]["max"], json!(4), "the visibility rule is kept");
        }
        // A field changed on both sides goes to the newer side.
        let page2 = json!({"id": 7, "tool": "channel", "pts": [1, 2, 3], "color": "#0f0"});
        let disk2 = json!({"id": 7, "tool": "channel", "pts": [1, 2, 3], "color": "#00f"});
        assert_eq!(merge_shapes(std::slice::from_ref(&base), std::slice::from_ref(&page2), std::slice::from_ref(&disk2), true)[0]["color"], json!("#0f0"));
        assert_eq!(merge_shapes(&[base], &[page2], &[disk2], false)[0]["color"], json!("#00f"));
    }

    #[test]
    fn invalid_incoming_is_rejected_and_invalid_disk_is_empty() {
        assert!(merge_drawings("{}", "not json").is_err());
        assert!(merge_drawings("{}", "[1,2]").is_err());
        assert!(merge_drawings("{}", "").is_err());
        let r: Value = serde_json::from_str(&merge_drawings("garbage", r#"{"BTC":[{"id":1}],"__updatedAt":5}"#).unwrap()).unwrap();
        assert_eq!(r["BTC"], json!([{ "id": 1 }]));
        assert_eq!(r["__tickerUpdatedAt"]["BTC"], 5, "every symbol gets an explicit stamp");
    }

    #[test]
    fn metadata_and_presets_merge() {
        let disk = json!({
            "__updatedAt": 500,
            "__tickerUpdatedAt": { "A": 500, "__toolPresets": 10 },
            "A": [s(1, 1)],
            "__toolPresets": { "savedAt": 400, "presets": { "trend": { "color": "red" } } }
        });
        let inc = json!({
            "__updatedAt": 450,
            "__tickerUpdatedAt": { "B": 450, "__toolPresets": 10 },
            "B": [s(2, 1)],
            "__toolPresets": { "savedAt": 300, "presets": { "trend": { "color": "blue" } } }
        });
        let r = merge(&disk, &inc, None);
        assert_eq!(r["__updatedAt"], 500, "max of both");
        assert_eq!(r["__tickerUpdatedAt"]["A"], 500);
        assert_eq!(r["__tickerUpdatedAt"]["B"], 450);
        assert_eq!(r["__toolPresets"]["presets"]["trend"]["color"], "red", "newer savedAt wins");
        assert_eq!(r["__tickerUpdatedAt"]["__toolPresets"], 400);
        // A symbol with no stamp of its own takes the document stamp (as the overlay does).
        let legacy = json!({ "__updatedAt": 50, "OLD": [s(3, 1)] });
        let r = merge(&legacy, &inc, None);
        assert_eq!(r["__tickerUpdatedAt"]["OLD"], 50);
        assert_eq!(ids(&r, "OLD"), vec![3]);
    }

    #[test]
    fn restore_stamps_backup_and_tombstones_newer_symbols() {
        let backup = json!({ "__updatedAt": 10, "__tickerUpdatedAt": { "A": 10 }, "A": [s(1, 1)] });
        let cur = json!({ "__updatedAt": 900, "__tickerUpdatedAt": { "A": 900, "Z": 900 }, "A": [s(1, 5), s(2, 2)], "Z": [s(3, 3)] });
        let r = stamp_restore(&backup, Some(&cur), 1000).unwrap();
        assert_eq!(r["A"], backup["A"]);
        assert!(r.get("Z").is_none());
        assert_eq!(r["__tickerUpdatedAt"], json!({ "A": 1000, "Z": 1000 }));
        // A profile that was closed during the restore reopens: its overlay takes the newer A
        // from the seed but (older overlays) still has Z from its own localStorage. Its first
        // save must not bring Z back.
        let reopened = json!({ "__updatedAt": 2000, "__tickerUpdatedAt": { "A": 1000, "Z": 900 }, "A": [s(1, 1)], "Z": [s(3, 3)] });
        let after = merge(&r, &reopened, Some(&r));
        assert_eq!(ids(&after, "A"), vec![1]);
        assert!(after.get("Z").is_none());
        // A page that kept running with its old copy (no base) cannot bring anything back either.
        let closed = json!({ "__updatedAt": 950, "__tickerUpdatedAt": { "A": 900, "Z": 900 }, "A": [s(1, 5), s(2, 2)], "Z": [s(3, 3)] });
        let after = merge(&r, &closed, None);
        assert_eq!(ids(&after, "A"), vec![1]);
        assert!(after.get("Z").is_none());
    }

    /// A TradingView window as the overlay behaves: loadDb (seed vs profile copy by stamp,
    /// tombstones honoured), saveDb (stamps the current symbol), __nllApplyDiskDb (takes newer
    /// symbols), and the launcher's per-page base.
    struct Win {
        db: Value,
        local: Value,
        base: Option<Value>,
        ticker: &'static str,
    }

    impl Win {
        fn open(disk: &Value, local: Value, ticker: &'static str) -> Win {
            let mut w = Win { db: json!({}), local, base: Some(disk.clone()), ticker };
            w.load(disk);
            w
        }
        fn load(&mut self, seed: &Value) {
            let mut db = json!({ "__tickerUpdatedAt": {} });
            let (sd, ld) = (Doc::new(seed).unwrap(), Doc::new(&self.local).unwrap());
            let mut keys: Vec<&String> = sd.keys().chain(ld.keys()).collect();
            keys.sort();
            keys.dedup();
            for k in keys {
                let (rs, rl) = (sd.rec(k), ld.rec(k));
                let (ts_s, ts_l) = (sd.ts(k), ld.ts(k));
                let pick = match (rs, rl) {
                    (Rec::Present(a), Rec::Present(b)) => Some(if ts_s >= ts_l { (a, ts_s) } else { (b, ts_l) }),
                    (Rec::Present(a), _) => Some((a, ts_s)),
                    (Rec::Tomb, Rec::Present(b)) if ts_l > ts_s => Some((b, ts_l)),
                    (_, Rec::Present(b)) if rs == Rec::Absent => Some((b, ts_l)),
                    _ => None,
                };
                let ts = pick.map(|p| p.1).unwrap_or(ts_s.max(ts_l));
                if let Some((v, _)) = pick {
                    db[k.as_str()] = v.clone();
                }
                db["__tickerUpdatedAt"][k.as_str()] = json!(ts);
            }
            db["__updatedAt"] = json!(sd.updated.max(ld.updated));
            self.db = db;
            self.local = self.db.clone();
        }
        fn edit(&mut self, now: i64, f: impl FnOnce(&mut Vec<Value>)) {
            let t = self.ticker;
            let mut list = self.db[t].as_array().cloned().unwrap_or_default();
            f(&mut list);
            self.db[t] = Value::Array(list);
            self.db["__tickerUpdatedAt"][t] = json!(now);
            self.db["__updatedAt"] = json!(now);
            self.local = self.db.clone();
        }
        fn save(&mut self, disk: &mut Value) {
            let out = merge_values(Some(disk), &self.db, self.base.as_ref()).unwrap();
            *disk = serde_json::from_str(&out.json).unwrap();
            self.base = Some(self.db.clone());
        }
        fn apply(&mut self, disk: &Value) {
            let d = Doc::new(disk).unwrap();
            let keys: Vec<String> = d.keys().cloned().collect();
            let mut taken = Vec::new();
            for k in keys {
                let c = Doc::new(&self.db).unwrap();
                let known = c.rec(&k) != Rec::Absent;
                if d.ts(&k) <= if known { c.ts(&k) } else { 0 } {
                    continue;
                }
                match d.rec(&k) {
                    Rec::Present(v) => self.db[k.as_str()] = v.clone(),
                    _ => {
                        self.db.as_object_mut().unwrap().remove(&k);
                    }
                }
                self.db["__tickerUpdatedAt"][k.as_str()] = json!(d.ts(&k));
                taken.push(k);
            }
            self.local = self.db.clone();
            if let Some(b) = self.base.as_mut() {
                adopt_into_base(b, disk, &taken);
            }
        }
    }

    #[test]
    fn scenario_app_and_two_web_profiles() {
        let mut disk = json!({ "__updatedAt": 1, "__tickerUpdatedAt": { "BTC": 1 }, "BTC": [s(1, 1)] });
        let mut app = Win::open(&disk, json!({}), "BTC");
        let mut web1 = Win::open(&disk, json!({}), "ETH");
        let mut web2 = Win::open(&disk, json!({}), "BTC");

        // Different symbols in each window, nobody pushes (older overlay): nothing is lost.
        app.edit(10, |l| l.push(s(2, 2)));
        app.save(&mut disk);
        web1.edit(11, |l| l.push(s(3, 3)));
        web1.save(&mut disk);
        web2.ticker = "XAU";
        web2.edit(12, |l| l.push(s(4, 4)));
        web2.save(&mut disk);
        assert_eq!((ids(&disk, "BTC"), ids(&disk, "ETH"), ids(&disk, "XAU")), (vec![1, 2], vec![3], vec![4]));

        // Same symbol in two windows without pushes: both drawings kept (merged by id).
        web2.ticker = "BTC";
        web2.edit(13, |l| l.push(s(5, 5)));
        web2.save(&mut disk);
        assert_eq!(ids(&disk, "BTC"), vec![1, 2, 5]);

        // With pushes every window converges.
        for w in [&mut app, &mut web1, &mut web2] {
            w.apply(&disk);
        }
        for w in [&app, &web1, &web2] {
            assert_eq!((ids(&w.db, "BTC"), ids(&w.db, "ETH"), ids(&w.db, "XAU")), (vec![1, 2, 5], vec![3], vec![4]));
        }

        // Delete in the app; web2 (stale, no push) edits another drawing on BTC later.
        app.edit(20, |l| l.retain(|x| x["id"] != 2));
        app.save(&mut disk);
        web2.edit(21, |l| l.push(s(6, 6)));
        web2.save(&mut disk);
        assert_eq!(ids(&disk, "BTC"), vec![1, 5, 6], "deleted drawing 2 does not come back");

        // web1 reloads: starts from the merged disk (seed) plus its own profile copy.
        web1.load(&disk.clone());
        web1.base = Some(disk.clone());
        assert_eq!(ids(&web1.db, "BTC"), vec![1, 5, 6]);

        // web2's browser closes; app keeps drawing; web2 reopens with its old profile copy.
        let web2_local = web2.local.clone();
        app.apply(&disk);
        app.edit(30, |l| l.push(s(7, 7)));
        app.save(&mut disk);
        let mut web2 = Win::open(&disk, web2_local, "BTC");
        assert_eq!(ids(&web2.db, "BTC"), vec![1, 5, 6, 7]);
        web2.ticker = "ETH";
        web2.edit(31, |l| l.push(s(8, 8)));
        web2.save(&mut disk);
        assert_eq!((ids(&disk, "BTC"), ids(&disk, "ETH")), (vec![1, 5, 6, 7], vec![3, 8]));

        // Backup now, more drawing, then restore: open windows take the backup, a closed one
        // reopening later does not bring back what the restore replaced.
        let backup = disk.clone();
        app.edit(40, |l| l.push(s(9, 9)));
        app.ticker = "SOL";
        app.edit(41, |l| l.push(s(10, 10)));
        app.save(&mut disk);
        let closed_local = web1.local.clone();
        let mut web1_closed_local = closed_local;
        web1_closed_local["SOL"] = json!([s(11, 11)]);
        web1_closed_local["__tickerUpdatedAt"]["SOL"] = json!(42);
        disk = stamp_restore(&backup, Some(&disk), 1000).unwrap();
        app.apply(&disk);
        web2.apply(&disk);
        assert_eq!(ids(&app.db, "BTC"), vec![1, 5, 6, 7]);
        assert!(app.db.get("SOL").is_none());
        let mut web1 = Win::open(&disk, web1_closed_local, "ETH");
        assert!(web1.db.get("SOL").is_none(), "restore holds for a profile that was closed");
        web1.edit(1001, |l| l.push(s(12, 12)));
        web1.save(&mut disk);
        assert!(disk.get("SOL").is_none());
        assert_eq!(ids(&disk, "ETH"), vec![3, 8, 12]);
    }

    #[test]
    fn save_and_restore_on_disk() {
        let dir = std::env::temp_dir().join(format!("nll-store-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("drawings.json");
        // Corrupt file: set aside, then replaced by the merge.
        std::fs::write(&path, "{broken").unwrap();
        assert_eq!(read_seed(&path), ("{}".to_string(), true));
        let a = json!({ "__updatedAt": 1, "__tickerUpdatedAt": { "A": 1 }, "A": [s(1, 1)] });
        let out = save_incoming(&path, &a, None).unwrap();
        assert!(out.disk_was_invalid);
        assert_eq!(std::fs::read_to_string(dir.join("drawings.invalid.json")).unwrap(), "{broken");
        let b = json!({ "__updatedAt": 2, "__tickerUpdatedAt": { "B": 2 }, "B": [s(2, 1)] });
        save_incoming(&path, &b, Some(&json!({}))).unwrap();
        let (seed, invalid) = read_seed(&path);
        assert!(!invalid);
        let v: Value = serde_json::from_str(&seed).unwrap();
        assert_eq!((ids(&v, "A"), ids(&v, "B")), (vec![1], vec![2]));
        let restored = restore_backup_text(&path, &a.to_string()).unwrap();
        let v: Value = serde_json::from_str(&restored).unwrap();
        assert_eq!(ids(&v, "A"), vec![1]);
        assert!(v.get("B").is_none());
        assert!(v["__tickerUpdatedAt"]["B"].as_i64().unwrap() > 2);
        assert_eq!(std::fs::read_to_string(&path).unwrap(), restored);
        assert!(restore_backup_text(&path, "nope").is_err());
        assert!(save_incoming(&path, &json!([1]), None).is_err());
        // Saving what is already there changes nothing on disk.
        let same: Value = serde_json::from_str(&restored).unwrap();
        let out = save_incoming(&path, &same, Some(&same)).unwrap();
        assert!(!out.wrote && out.changed_on_disk.is_empty() && out.differs_from_incoming.is_empty());
        assert_eq!(std::fs::read_to_string(&path).unwrap(), restored, "a rejected save leaves the file alone");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
