use crate::config::{generate_install_id, save_launcher_config};
use crate::platform::{apply_binary_update, show_notification};
use crate::state::{LogLevel, PushCommitInfo, ReleaseInfo, ReleaseNote, SharedState, StagedUpdate};
use serde_json::{json, Value};
use std::sync::{Arc, Mutex as StdMutex};
use std::time::Duration;

/// GitHub repo used for update checks, release downloads and changelog.
const GITHUB_REPO: &str = "tuannho0802/NoLineLimit-Plus";

/// Install/update counter endpoint. Empty = disabled (no pings are sent).
/// Set this to your own Cloudflare Worker URL if you deploy one.
const WORKER_BASE_URL: &str = "";
const BUILD_COMMIT_SHA: &str = match option_env!("BUILD_COMMIT_SHA") {
    Some(s) => s,
    None => "",
};

fn is_push_update_available(
    cur_ver: (u64, u64, u64),
    rem_ver: (u64, u64, u64),
    build_sha: &str,
    release_sha: &str,
    building_sha: Option<&str>,
    push_changes: &[PushCommitInfo],
    saved_stamp: &str,
    asset_stamp: &str,
) -> bool {
    if rem_ver != cur_ver {
        return false;
    }
    if !build_sha.is_empty() && !release_sha.is_empty() {
        if build_sha == release_sha {
            return false;
        }
        if building_sha == Some(build_sha) {
            return false;
        }
        let build_idx = push_changes.iter().position(|c| c.sha == build_sha);
        let rel_idx = push_changes.iter().position(|c| c.sha == release_sha);
        if let (Some(bi), Some(ri)) = (build_idx, rel_idx) {
            if bi <= ri {
                return false;
            }
        }
        return true;
    }
    !saved_stamp.is_empty() && !asset_stamp.is_empty() && asset_stamp != saved_stamp
}

pub fn spawn_report_install(shared: Arc<StdMutex<SharedState>>) {
    if WORKER_BASE_URL.is_empty() {
        return;
    }
    let install_id = {
        let Ok(mut st) = shared.lock() else {
            return;
        };
        if st.config.install_reported {
            return;
        }
        if st.config.install_id.is_empty() {
            st.config.install_id = generate_install_id();
            save_launcher_config(&st.config);
        }
        st.config.install_id.clone()
    };
    std::thread::spawn(move || {
        let Ok(rt) = tokio::runtime::Builder::new_current_thread().enable_all().build() else {
            return;
        };
        let reported = rt.block_on(async move {
            let Ok(client) = reqwest::Client::builder()
                .timeout(Duration::from_secs(5))
                .build()
            else {
                return false;
            };
            let payload = json!({
                "id": install_id,
                "os": std::env::consts::OS,
                "version": env!("CARGO_PKG_VERSION"),
            });
            match client
                .post(format!("{WORKER_BASE_URL}/install"))
                .header("User-Agent", "NoLineLimit")
                .json(&payload)
                .send()
                .await
            {
                Ok(resp) => resp.status().is_success(),
                Err(_) => false,
            }
        });
        if reported {
            if let Ok(mut st) = shared.lock() {
                st.config.install_reported = true;
                save_launcher_config(&st.config);
            }
        }
    });
}

pub fn parse_semver(tag: &str) -> (u64, u64, u64) {
    let clean = tag.trim().trim_start_matches('v');
    let mut parts = clean.split('.').map(|s| s.parse::<u64>().unwrap_or(0));
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

fn expected_asset_names() -> &'static [&'static str] {
    #[cfg(target_os = "windows")]
    {
        return &["NoLineLimit.exe", "NoLineLimit-windows-x86_64.exe"];
    }
    #[cfg(all(target_os = "macos", target_arch = "aarch64"))]
    {
        return &["NoLineLimit-macos-arm64", "NoLineLimit"];
    }
    #[cfg(all(target_os = "macos", target_arch = "x86_64"))]
    {
        return &["NoLineLimit-macos-x86_64", "NoLineLimit"];
    }
    #[cfg(target_os = "linux")]
    {
        return &["NoLineLimit-linux-x86_64", "NoLineLimit"];
    }
    #[allow(unreachable_code)]
    &[]
}

async fn fallback_web_release(client: &reqwest::Client) -> Result<(String, String, String, String, String), String> {
    let latest = client
        .get(format!("https://github.com/{GITHUB_REPO}/releases/latest"))
        .header("User-Agent", "NoLineLimit")
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !latest.status().is_success() {
        return Err(format!("HTTP {}", latest.status()));
    }
    let tag_name = latest
        .url()
        .path_segments()
        .and_then(|mut s| s.next_back())
        .filter(|s| !s.is_empty())
        .unwrap_or("v0.1.0")
        .to_string();
    for want in expected_asset_names() {
        let dl_url = format!("https://github.com/{GITHUB_REPO}/releases/download/{tag_name}/{want}");
        if let Ok(head) = client.head(&dl_url).header("User-Agent", "NoLineLimit").send().await {
            if head.status().is_success() {
                let stamp = head
                    .headers()
                    .get("last-modified")
                    .or_else(|| head.headers().get("etag"))
                    .and_then(|v| v.to_str().ok())
                    .unwrap_or("")
                    .to_string();
                return Ok((tag_name, String::new(), String::new(), dl_url, stamp));
            }
        }
    }
    Ok((tag_name, String::new(), String::new(), String::new(), String::new()))
}

async fn fetch_recent_push_commits(client: &reqwest::Client) -> Vec<PushCommitInfo> {
    let Ok(resp) = client
        .get(format!("https://api.github.com/repos/{GITHUB_REPO}/commits?sha=main&per_page=8"))
        .header("User-Agent", "NoLineLimit")
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
    else {
        return Vec::new();
    };
    if !resp.status().is_success() {
        return fetch_recent_push_commits_atom(client).await;
    }
    let Ok(Value::Array(items)) = resp.json::<Value>().await else {
        return Vec::new();
    };
    let mut out = Vec::new();
    for item in items {
        let sha_full = item.get("sha").and_then(|v| v.as_str()).unwrap_or("");
        let sha: String = sha_full.chars().take(7).collect();
        let raw_msg = item
            .get("commit")
            .and_then(|c| c.get("message"))
            .and_then(|m| m.as_str())
            .unwrap_or("");
        let first_line = raw_msg.lines().next().unwrap_or("").trim().to_string();
        if first_line.is_empty() || first_line.starts_with("Merge ") {
            continue;
        }
        let date = item
            .get("commit")
            .and_then(|c| c.get("committer"))
            .and_then(|a| a.get("date"))
            .and_then(|d| d.as_str())
            .unwrap_or("")
            .chars()
            .take(10)
            .collect::<String>();
        out.push(PushCommitInfo {
            sha,
            message: first_line,
            date,
        });
        if out.len() >= 6 {
            break;
        }
    }
    out
}

fn extract_xml_tag<'a>(block: &'a str, tag: &str) -> &'a str {
    let open = format!("<{tag}>");
    let close = format!("</{tag}>");
    let Some(start) = block.find(&open).map(|i| i + open.len()) else {
        return "";
    };
    let Some(end) = block[start..].find(&close).map(|i| start + i) else {
        return "";
    };
    block[start..end].trim()
}

async fn fetch_recent_push_commits_atom(client: &reqwest::Client) -> Vec<PushCommitInfo> {
    let Ok(resp) = client
        .get(format!("https://github.com/{GITHUB_REPO}/commits/main.atom"))
        .header("User-Agent", "NoLineLimit")
        .send()
        .await
    else {
        return Vec::new();
    };
    if !resp.status().is_success() {
        return Vec::new();
    }
    let Ok(xml) = resp.text().await else {
        return Vec::new();
    };
    let mut out = Vec::new();
    let mut rest = xml.as_str();
    while let Some(entry_start) = rest.find("<entry>") {
        let after_start = &rest[entry_start + "<entry>".len()..];
        let Some(entry_end) = after_start.find("</entry>") else {
            break;
        };
        let entry = &after_start[..entry_end];
        rest = &after_start[entry_end + "</entry>".len()..];

        let id = extract_xml_tag(entry, "id");
        let sha_full = id.rsplit('/').next().unwrap_or("");
        let sha: String = sha_full.chars().take(7).collect();
        let title = extract_xml_tag(entry, "title")
            .replace("&amp;", "&")
            .replace("&lt;", "<")
            .replace("&gt;", ">")
            .replace("&quot;", "\"")
            .replace("&#39;", "'");
        let first_line = title.lines().next().unwrap_or("").trim().to_string();
        if sha.is_empty() || first_line.is_empty() || first_line.starts_with("Merge ") {
            continue;
        }
        let date: String = extract_xml_tag(entry, "updated").chars().take(10).collect();
        out.push(PushCommitInfo {
            sha,
            message: first_line,
            date,
        });
        if out.len() >= 6 {
            break;
        }
    }
    out
}

async fn fetch_workflow_build_status(client: &reqwest::Client) -> (String, Option<String>) {
    let Ok(resp) = client
        .get(format!("https://api.github.com/repos/{GITHUB_REPO}/actions/workflows/release.yml/runs?branch=main&per_page=6"))
        .header("User-Agent", "NoLineLimit")
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
    else {
        return (String::new(), None);
    };
    if !resp.status().is_success() {
        return (String::new(), None);
    }
    let Ok(val) = resp.json::<Value>().await else {
        return (String::new(), None);
    };
    let Some(runs) = val.get("workflow_runs").and_then(|v| v.as_array()) else {
        return (String::new(), None);
    };
    let mut building_sha: Option<String> = None;
    let mut release_sha = String::new();
    for (idx, run) in runs.iter().enumerate() {
        let status = run.get("status").and_then(|s| s.as_str()).unwrap_or("");
        let conclusion = run.get("conclusion").and_then(|s| s.as_str()).unwrap_or("");
        let sha: String = run
            .get("head_sha")
            .and_then(|s| s.as_str())
            .unwrap_or("")
            .chars()
            .take(7)
            .collect();
        if sha.is_empty() {
            continue;
        }
        if idx == 0 && (status == "in_progress" || status == "queued" || status == "waiting" || status == "pending") {
            building_sha = Some(sha);
            continue;
        }
        if release_sha.is_empty() && status == "completed" && conclusion == "success" {
            release_sha = sha;
            break;
        }
    }
    (release_sha, building_sha)
}

// ---------------------------------------------------------------------------------------------
// Release notes (taken from the GitHub release body that the maintainer writes for each tag)
// ---------------------------------------------------------------------------------------------

/// Drops what GitHub adds around hand-written notes ("**Full Changelog**: …" links, HTML
/// comments) and collapses runs of blank lines. The rest of the body is kept as written.
pub fn clean_release_body(body: &str) -> String {
    let mut out: Vec<String> = Vec::new();
    let mut in_comment = false;
    for raw in body.replace("\r\n", "\n").lines() {
        let line = raw.trim_end();
        let t = line.trim();
        if in_comment {
            if t.contains("-->") {
                in_comment = false;
            }
            continue;
        }
        if t.starts_with("<!--") {
            if !t.contains("-->") {
                in_comment = true;
            }
            continue;
        }
        let lower = t.to_ascii_lowercase();
        if lower.starts_with("**full changelog**") || lower.starts_with("full changelog:") {
            continue;
        }
        if t.is_empty() && out.last().map(|l| l.trim().is_empty()).unwrap_or(true) {
            continue;
        }
        out.push(line.to_string());
    }
    while out.last().map(|l| l.trim().is_empty()).unwrap_or(false) {
        out.pop();
    }
    out.join("\n")
}

fn release_note_from(v: &Value) -> ReleaseNote {
    let tag = v.get("tag_name").and_then(|t| t.as_str()).unwrap_or("").to_string();
    let name = v
        .get("name")
        .and_then(|n| n.as_str())
        .filter(|n| !n.trim().is_empty())
        .unwrap_or(&tag)
        .to_string();
    let date = v
        .get("published_at")
        .and_then(|d| d.as_str())
        .unwrap_or("")
        .chars()
        .take(10)
        .collect::<String>();
    let body = clean_release_body(v.get("body").and_then(|b| b.as_str()).unwrap_or(""));
    ReleaseNote { tag, name, date, body }
}

/// From the `/releases` list: the newest published (non-draft, non-prerelease) release, the notes
/// of every release newer than `current` (newest first) and the notes of `current` itself.
pub fn pick_releases(items: &[Value], current: (u64, u64, u64)) -> (Option<Value>, Vec<ReleaseNote>, Option<ReleaseNote>) {
    let mut published: Vec<(&Value, (u64, u64, u64))> = items
        .iter()
        .filter(|v| !v.get("draft").and_then(|d| d.as_bool()).unwrap_or(false))
        .filter(|v| !v.get("prerelease").and_then(|d| d.as_bool()).unwrap_or(false))
        .filter_map(|v| {
            let tag = v.get("tag_name").and_then(|t| t.as_str())?;
            let ver = parse_semver(tag);
            (ver != (0, 0, 0)).then_some((v, ver))
        })
        .collect();
    published.sort_by_key(|p| std::cmp::Reverse(p.1));
    let latest = published.first().map(|(v, _)| (*v).clone());
    let newer = published
        .iter()
        .filter(|(_, ver)| *ver > current)
        .map(|(v, _)| release_note_from(v))
        .collect();
    let cur = published.iter().find(|(_, ver)| *ver == current).map(|(v, _)| release_note_from(v));
    (latest, newer, cur)
}

/// (download url, updated_at stamp, size) of the asset for this OS, if the release has one.
fn pick_asset(release: &Value) -> (String, String, u64) {
    if let Some(assets) = release.get("assets").and_then(|v| v.as_array()) {
        for want in expected_asset_names() {
            if let Some(a) = assets.iter().find(|a| a.get("name").and_then(|n| n.as_str()) == Some(*want)) {
                return (
                    a.get("browser_download_url").and_then(|u| u.as_str()).unwrap_or("").to_string(),
                    a.get("updated_at").and_then(|u| u.as_str()).unwrap_or("").to_string(),
                    a.get("size").and_then(|u| u.as_u64()).unwrap_or(0),
                );
            }
        }
    }
    (String::new(), String::new(), 0)
}

// ---------------------------------------------------------------------------------------------
// Checking
// ---------------------------------------------------------------------------------------------

fn notify(title_en: &str, title_vi: &str, body: String, vi: bool) {
    show_notification(crate::i18n::tr(vi, title_en, title_vi), &body);
}

fn notify_update_available(tag: &str, vi: bool) {
    let body = if vi {
        format!("Phiên bản {tag} đã sẵn sàng. Mở NoLineLimit để cập nhật.")
    } else {
        format!("New version {tag} is available. Open NoLineLimit to update.")
    };
    notify("NoLineLimit Update Available", "NoLineLimit có bản cập nhật mới", body, vi);
}

pub fn spawn_check_updates(shared: Arc<StdMutex<SharedState>>, manual: bool) {
    let saved_stamp = {
        let Ok(mut st) = shared.lock() else {
            return;
        };
        if st.update_checking || st.update_downloading {
            return;
        }
        st.update_checking = true;
        st.update_error = None;
        st.last_update_check = Some(std::time::Instant::now());
        if manual {
            st.log(LogLevel::Info, "UPD", format!("Checking {GITHUB_REPO} releases for updates..."));
        } else {
            st.log(LogLevel::Debug, "UPD", "Background update check started");
        }
        st.config.last_release_stamp.clone()
    };
    let dev = crate::build_env::is_dev();
    std::thread::spawn(move || {
        let Ok(rt) = tokio::runtime::Builder::new_current_thread().enable_all().build() else {
            if let Ok(mut st) = shared.lock() {
                st.update_checking = false;
            }
            return;
        };
        let res: Result<ReleaseInfo, String> = rt.block_on(async move {
            let client = reqwest::Client::builder()
                .timeout(Duration::from_secs(10))
                .build()
                .map_err(|e| e.to_string())?;
            let cur_ver = parse_semver(env!("CARGO_PKG_VERSION"));
            let resp = client
                .get(format!("https://api.github.com/repos/{GITHUB_REPO}/releases?per_page=20"))
                .header("User-Agent", "NoLineLimit")
                .header("Accept", "application/vnd.github+json")
                .send()
                .await
                .map_err(|e| e.to_string())?;
            let mut newer_notes = Vec::new();
            let mut current_notes = None;
            let (tag_name, release_name, body, published_at, asset_url, asset_stamp, asset_size) =
                if resp.status().as_u16() == 403 || resp.status().as_u16() == 429 {
                    // API rate limit: read the latest tag from the web page (no notes then).
                    let (t, b, p, u, s) = fallback_web_release(&client).await?;
                    (t.clone(), t, b, p, u, s, 0)
                } else if !resp.status().is_success() {
                    return Err(format!("HTTP {}", resp.status()));
                } else {
                    let val: Value = resp.json().await.map_err(|e| e.to_string())?;
                    let items = val.as_array().cloned().unwrap_or_default();
                    let (latest, newer, cur) = pick_releases(&items, cur_ver);
                    let Some(latest) = latest else {
                        return Err("No published release found".to_string());
                    };
                    newer_notes = newer;
                    current_notes = cur;
                    let note = release_note_from(&latest);
                    let (u, s, size) = pick_asset(&latest);
                    (note.tag, note.name, note.body, note.date, u, s, size)
                };

            let push_changes = fetch_recent_push_commits(&client).await;
            let (wf_release_sha, building_sha) = fetch_workflow_build_status(&client).await;
            let release_sha = if !wf_release_sha.is_empty() {
                wf_release_sha
            } else if building_sha.is_none() {
                push_changes.first().map(|c| c.sha.clone()).unwrap_or_default()
            } else {
                String::new()
            };

            let rem_ver = parse_semver(&tag_name);
            // A dev run is built from local sources: the release asset's stamp says nothing about it.
            let is_push_update = !dev
                && is_push_update_available(
                    cur_ver,
                    rem_ver,
                    BUILD_COMMIT_SHA,
                    &release_sha,
                    building_sha.as_deref(),
                    &push_changes,
                    &saved_stamp,
                    &asset_stamp,
                );
            let update_available = rem_ver > cur_ver || is_push_update;

            Ok(ReleaseInfo {
                tag_name,
                release_name,
                body,
                published_at,
                asset_url,
                asset_stamp,
                asset_size,
                release_sha,
                building_sha,
                update_available,
                is_push_update,
                push_changes,
                newer_notes,
                current_notes,
            })
        });

        let mut stage: Option<ReleaseInfo> = None;
        if let Ok(mut st) = shared.lock() {
            st.update_checking = false;
            match res {
                Ok(mut info) => {
                    if let Some(ref prev) = st.update_info {
                        if info.body.is_empty() && info.tag_name == prev.tag_name && !prev.body.is_empty() {
                            info.body = prev.body.clone();
                        }
                        if info.newer_notes.is_empty() && info.tag_name == prev.tag_name && !prev.newer_notes.is_empty() {
                            info.newer_notes = prev.newer_notes.clone();
                        }
                        if info.current_notes.is_none() && prev.current_notes.is_some() {
                            info.current_notes = prev.current_notes.clone();
                        }
                        if info.push_changes.is_empty() && !prev.push_changes.is_empty() {
                            info.push_changes = prev.push_changes.clone();
                        }
                    }
                    if !dev && st.config.last_release_stamp.is_empty() && !info.asset_stamp.is_empty() {
                        st.config.last_release_stamp = info.asset_stamp.clone();
                        save_launcher_config(&st.config);
                    }
                    if info.update_available {
                        let ver_label = if info.is_push_update && !info.release_sha.is_empty() {
                            format!("{} ({})", info.tag_name, info.release_sha)
                        } else {
                            info.tag_name.clone()
                        };
                        if dev {
                            let lvl = if manual { LogLevel::Info } else { LogLevel::Debug };
                            st.log(lvl, "UPD", format!("Newer release {ver_label} exists; dev run, nothing is installed"));
                        } else {
                            st.log(LogLevel::Success, "UPD", format!("Update available: {ver_label}"));
                            let already_staged = st
                                .update_ready
                                .as_ref()
                                .is_some_and(|r| r.tag == info.tag_name && r.stamp == info.asset_stamp);
                            if st.config.auto_update && !info.asset_url.is_empty() {
                                if !already_staged {
                                    stage = Some(info.clone());
                                }
                            } else if !manual {
                                let vi = st.config.language == "vi";
                                notify_update_available(&ver_label, vi);
                            }
                        }
                    } else if manual {
                        st.log(LogLevel::Success, "UPD", format!("Up to date ({})", info.tag_name));
                    } else {
                        st.log(LogLevel::Debug, "UPD", format!("Background check: up to date ({})", info.tag_name));
                    }
                    st.update_info = Some(info);
                }
                Err(e) => {
                    st.update_error = Some(e.clone());
                    let lvl = if manual { LogLevel::Error } else { LogLevel::Debug };
                    st.log(lvl, "UPD", format!("Update check failed: {e}"));
                }
            }
            st.wake_ui();
        }
        if let Some(info) = stage {
            spawn_stage_update(shared, info);
        }
    });
}

/// Checks a few seconds after start, then every `update_check_hours`; installs a downloaded
/// update while the launcher sits in the tray and the drawings have been quiet for a while.
pub fn spawn_update_scheduler(shared: Arc<StdMutex<SharedState>>) {
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(8));
        spawn_check_updates(Arc::clone(&shared), false);
        let mut seen_write_seq = 0u64;
        let mut quiet_since = std::time::Instant::now();
        loop {
            std::thread::sleep(Duration::from_secs(60));
            let (due, install_now) = {
                let Ok(st) = shared.lock() else {
                    continue;
                };
                if st.drawings_write_seq != seen_write_seq {
                    seen_write_seq = st.drawings_write_seq;
                    quiet_since = std::time::Instant::now();
                }
                let hours = u64::from(st.config.update_check_hours.clamp(1, 168));
                let due = !st.update_checking
                    && !st.update_downloading
                    && st.last_update_check.map(|t| t.elapsed() >= Duration::from_secs(hours * 3600)).unwrap_or(true);
                let install_now = !crate::build_env::is_dev()
                    && st.config.auto_update
                    && st.window_hidden
                    && st.update_ready.is_some()
                    && !st.update_downloading
                    && !st.launching
                    && quiet_since.elapsed() >= Duration::from_secs(180);
                (due, install_now)
            };
            if install_now {
                if let Err(e) = install_staged_update(Arc::clone(&shared), true) {
                    if let Ok(mut st) = shared.lock() {
                        st.log(LogLevel::Error, "UPD", format!("Installing the downloaded update failed: {e}"));
                    }
                }
            }
            if due {
                spawn_check_updates(Arc::clone(&shared), false);
            }
        }
    });
}

// ---------------------------------------------------------------------------------------------
// Downloading and installing
// ---------------------------------------------------------------------------------------------

fn staged_dir() -> std::path::PathBuf {
    crate::config::app_data_dir().join("update")
}

fn staged_meta_path() -> std::path::PathBuf {
    staged_dir().join("staged.json")
}

fn staged_binary_path() -> std::path::PathBuf {
    staged_dir().join(if cfg!(target_os = "windows") { "NoLineLimit_update.exe" } else { "NoLineLimit_update" })
}

/// First bytes of an executable for this OS (rejects an HTML error page saved as the update).
pub fn looks_like_executable(head: &[u8]) -> bool {
    if head.len() < 4 {
        return false;
    }
    if cfg!(target_os = "windows") {
        return head.starts_with(b"MZ");
    }
    if cfg!(target_os = "macos") {
        let m = [head[0], head[1], head[2], head[3]];
        return matches!(
            m,
            [0xcf, 0xfa, 0xed, 0xfe] | [0xce, 0xfa, 0xed, 0xfe] | [0xfe, 0xed, 0xfa, 0xcf] | [0xfe, 0xed, 0xfa, 0xce] | [0xca, 0xfe, 0xba, 0xbe]
        );
    }
    head.starts_with(b"\x7fELF")
}

fn file_looks_executable(path: &std::path::Path) -> bool {
    use std::io::Read;
    let mut head = [0u8; 4];
    std::fs::File::open(path).and_then(|mut f| f.read_exact(&mut head)).is_ok() && looks_like_executable(&head)
}

/// Downloads `url` into `dest` (through `dest.part`), reporting progress, and checks the result.
async fn download_asset(
    shared: &Arc<StdMutex<SharedState>>,
    url: &str,
    dest: &std::path::Path,
    expected_size: u64,
) -> Result<u64, String> {
    if let Some(dir) = dest.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let part = dest.with_extension("part");
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(300))
        .build()
        .map_err(|e| e.to_string())?;
    let mut resp = client
        .get(url)
        .header("User-Agent", "NoLineLimit")
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("Download HTTP {}", resp.status()));
    }
    let total = resp.content_length().unwrap_or(expected_size);
    let mut downloaded: u64 = 0;
    let mut last_pct: u64 = 0;
    let mut file = std::fs::File::create(&part).map_err(|e| e.to_string())?;
    while let Some(chunk) = resp.chunk().await.map_err(|e| e.to_string())? {
        std::io::Write::write_all(&mut file, &chunk).map_err(|e| e.to_string())?;
        downloaded += chunk.len() as u64;
        if let Some(pct) = (downloaded * 100).checked_div(total) {
            let pct = pct.min(100);
            if pct != last_pct {
                last_pct = pct;
                if let Ok(mut st) = shared.lock() {
                    st.update_progress = Some(downloaded as f32 / total as f32);
                    st.wake_ui();
                }
            }
        }
    }
    std::io::Write::flush(&mut file).map_err(|e| e.to_string())?;
    drop(file);
    let bad = |msg: String| {
        let _ = std::fs::remove_file(&part);
        Err(msg)
    };
    if expected_size > 0 && downloaded != expected_size {
        return bad(format!("Download incomplete: {downloaded} of {expected_size} bytes"));
    }
    if downloaded < 64 * 1024 {
        return bad(format!("Downloaded file is too small ({downloaded} bytes)"));
    }
    if !file_looks_executable(&part) {
        return bad("Downloaded file is not a program for this system".to_string());
    }
    let _ = std::fs::remove_file(dest);
    std::fs::rename(&part, dest).map_err(|e| e.to_string())?;
    Ok(downloaded)
}

fn dev_refusal(vi: bool) -> String {
    crate::i18n::tr(
        vi,
        "This is a local dev run (cargo / run.bat): updates are not installed here. Download the release file to update.",
        "Đây là bản chạy từ mã nguồn (cargo / run.bat): không cài bản cập nhật ở đây. Tải file release để cập nhật.",
    )
    .to_string()
}

/// Downloads the release in the background and keeps it in the data folder until it is installed.
pub fn spawn_stage_update(shared: Arc<StdMutex<SharedState>>, info: ReleaseInfo) {
    if crate::build_env::is_dev() || info.asset_url.is_empty() {
        return;
    }
    {
        let Ok(mut st) = shared.lock() else {
            return;
        };
        if st.update_downloading {
            return;
        }
        st.update_downloading = true;
        st.update_progress = Some(0.0);
        st.update_error = None;
        st.log(LogLevel::Info, "UPD", format!("Downloading {} in the background...", info.tag_name));
    }
    std::thread::spawn(move || {
        let Ok(rt) = tokio::runtime::Builder::new_current_thread().enable_all().build() else {
            if let Ok(mut st) = shared.lock() {
                st.update_downloading = false;
                st.update_progress = None;
            }
            return;
        };
        let dest = staged_binary_path();
        let res = rt.block_on(download_asset(&shared, &info.asset_url, &dest, info.asset_size));
        let Ok(mut st) = shared.lock() else {
            return;
        };
        st.update_downloading = false;
        st.update_progress = None;
        match res {
            Ok(bytes) => {
                let meta = json!({
                    "tag": info.tag_name,
                    "stamp": info.asset_stamp,
                    "from_version": env!("CARGO_PKG_VERSION"),
                });
                if let Err(e) = std::fs::write(staged_meta_path(), meta.to_string()) {
                    st.log(LogLevel::Error, "UPD", format!("Could not save the downloaded update: {e}"));
                    st.wake_ui();
                    return;
                }
                st.update_ready = Some(StagedUpdate {
                    tag: info.tag_name.clone(),
                    path: dest,
                    stamp: info.asset_stamp.clone(),
                });
                st.log(
                    LogLevel::Success,
                    "UPD",
                    format!("Update {} downloaded ({bytes} bytes); it installs when NoLineLimit runs in the tray or starts next time", info.tag_name),
                );
                let vi = st.config.language == "vi";
                let body = if vi {
                    format!("Đã tải {}. NoLineLimit sẽ tự cài khi chạy nền hoặc lần mở sau.", info.tag_name)
                } else {
                    format!("{} is downloaded. NoLineLimit installs it while in the tray or next time it starts.", info.tag_name)
                };
                notify("NoLineLimit update downloaded", "NoLineLimit đã tải bản cập nhật", body, vi);
            }
            Err(e) => {
                st.update_error = Some(e.clone());
                st.log(LogLevel::Error, "UPD", format!("Background download failed: {e}"));
            }
        }
        st.wake_ui();
    });
}

/// Installs the downloaded update now and restarts (exits this process on success).
pub fn install_staged_update(shared: Arc<StdMutex<SharedState>>, background: bool) -> Result<(), String> {
    if crate::build_env::is_dev() {
        return Err(dev_refusal(false));
    }
    let staged = {
        let Ok(mut st) = shared.lock() else {
            return Err("state lock".to_string());
        };
        let Some(staged) = st.update_ready.clone() else {
            return Err("No downloaded update".to_string());
        };
        if !staged.path.exists() || !file_looks_executable(&staged.path) {
            st.update_ready = None;
            let _ = std::fs::remove_file(staged_meta_path());
            return Err("The downloaded update is missing or damaged; it will be downloaded again".to_string());
        }
        st.log(LogLevel::Info, "UPD", format!("Installing {} and restarting...", staged.tag));
        if !staged.stamp.is_empty() {
            st.config.last_release_stamp = staged.stamp.clone();
            save_launcher_config(&st.config);
        }
        staged
    };
    let _ = std::fs::remove_file(staged_meta_path());
    let cur_exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let args: &[&str] = if background { &["--background"] } else { &[] };
    apply_binary_update(&cur_exe, &staged.path, args)
}

#[derive(serde::Deserialize)]
struct StagedMeta {
    tag: String,
    #[serde(default)]
    stamp: String,
    from_version: String,
}

fn read_staged_meta() -> Option<StagedMeta> {
    let raw = std::fs::read_to_string(staged_meta_path()).ok()?;
    serde_json::from_str(&raw).ok()
}

fn clear_staged() {
    let _ = std::fs::remove_file(staged_meta_path());
    let _ = std::fs::remove_file(staged_binary_path());
}

/// The update downloaded by an earlier run, if it is still valid for this version.
pub fn load_staged_update() -> Option<StagedUpdate> {
    if crate::build_env::is_dev() {
        return None;
    }
    let meta = read_staged_meta()?;
    let path = staged_binary_path();
    if meta.from_version != env!("CARGO_PKG_VERSION") || !path.exists() || !file_looks_executable(&path) {
        clear_staged();
        return None;
    }
    Some(StagedUpdate { tag: meta.tag, path, stamp: meta.stamp })
}

/// Called first thing in `main`: installs an update that an earlier run downloaded, before the
/// window opens. Does nothing in a dev run or when automatic updates are off. Returns only when
/// nothing was installed.
pub fn apply_staged_update_on_start(start_hidden: bool) {
    if crate::build_env::is_dev() {
        return;
    }
    let Some(staged) = load_staged_update() else {
        // A finished install leaves the staged binary behind on some systems; tidy it up.
        if read_staged_meta().is_none() {
            let _ = std::fs::remove_file(staged_binary_path());
        }
        return;
    };
    let mut cfg = crate::config::LauncherConfig::default();
    if let Ok(raw) = std::fs::read_to_string(crate::config::config_path()) {
        if let Ok(c) = serde_json::from_str::<crate::config::LauncherConfig>(&raw) {
            cfg = c;
        }
    }
    if !cfg.auto_update {
        return;
    }
    if !staged.stamp.is_empty() {
        cfg.last_release_stamp = staged.stamp.clone();
        save_launcher_config(&cfg);
    }
    let _ = std::fs::remove_file(staged_meta_path());
    let Ok(cur_exe) = std::env::current_exe() else {
        return;
    };
    let args: &[&str] = if start_hidden { &["--background"] } else { &[] };
    let _ = apply_binary_update(&cur_exe, &staged.path, args);
}

/// "Update & Restart": installs the downloaded update, or downloads it now and installs it.
pub fn spawn_apply_update(shared: Arc<StdMutex<SharedState>>, asset_url: String, asset_stamp: String) {
    if asset_url.is_empty() {
        return;
    }
    if crate::build_env::is_dev() {
        if let Ok(mut st) = shared.lock() {
            let vi = st.config.language == "vi";
            st.update_error = Some(dev_refusal(vi));
            st.log(LogLevel::Warn, "UPD", "Dev run: update not installed (run the release file to update)");
            st.wake_ui();
        }
        return;
    }
    let (install_id, ready, expected_size, prev_stamp) = {
        let Ok(mut st) = shared.lock() else {
            return;
        };
        if st.update_downloading {
            return;
        }
        let ready = st.update_ready.as_ref().is_some_and(|r| r.stamp == asset_stamp && r.path.exists());
        let expected_size = st
            .update_info
            .as_ref()
            .filter(|i| i.asset_url == asset_url)
            .map(|i| i.asset_size)
            .unwrap_or(0);
        if !ready {
            st.update_downloading = true;
            st.update_progress = Some(0.0);
            st.update_error = None;
            st.log(LogLevel::Info, "UPD", format!("Downloading update from {asset_url}..."));
        }
        if st.config.install_id.is_empty() {
            st.config.install_id = generate_install_id();
            save_launcher_config(&st.config);
        }
        (st.config.install_id.clone(), ready, expected_size, st.config.last_release_stamp.clone())
    };
    std::thread::spawn(move || {
        if ready {
            if let Err(e) = install_staged_update(Arc::clone(&shared), false) {
                if let Ok(mut st) = shared.lock() {
                    st.update_error = Some(e.clone());
                    st.log(LogLevel::Error, "UPD", format!("Update failed: {e}"));
                    st.wake_ui();
                }
            }
            return;
        }
        let Ok(rt) = tokio::runtime::Builder::new_current_thread().enable_all().build() else {
            if let Ok(mut st) = shared.lock() {
                st.update_downloading = false;
                st.update_progress = None;
                st.wake_ui();
            }
            return;
        };
        let sh_inner = Arc::clone(&shared);
        let res: Result<(), String> = rt.block_on(async move {
            let cur_exe = std::env::current_exe().map_err(|e| e.to_string())?;
            // Next to the running file when that folder is writable (same drive: the swap is a rename).
            let update_name = if cfg!(target_os = "windows") { "NoLineLimit_update.exe" } else { ".NoLineLimit_update" };
            let new_exe = cur_exe
                .parent()
                .map(|p| p.join(update_name))
                .filter(|p| std::fs::File::create(p).is_ok())
                .unwrap_or_else(|| std::env::temp_dir().join(update_name));
            let downloaded = download_asset(&sh_inner, &asset_url, &new_exe, expected_size).await?;

            if let Ok(mut st) = sh_inner.lock() {
                st.log(LogLevel::Success, "UPD", format!("Downloaded update ({downloaded} bytes), applying..."));
                if !asset_stamp.is_empty() {
                    st.config.last_release_stamp = asset_stamp.clone();
                    save_launcher_config(&st.config);
                }
            }

            if WORKER_BASE_URL.is_empty() {
                // Telemetry disabled.
            } else if let Ok(ping_client) = reqwest::Client::builder()
                .timeout(Duration::from_secs(3))
                .build()
            {
                let payload = json!({
                    "id": install_id,
                    "stamp": asset_stamp,
                });
                let _ = ping_client
                    .post(format!("{WORKER_BASE_URL}/update-hit"))
                    .header("User-Agent", "NoLineLimit")
                    .json(&payload)
                    .send()
                    .await;
            }

            clear_staged();
            apply_binary_update(&cur_exe, &new_exe, &[])?;
            Ok(())
        });

        if let Err(e) = res {
            if let Ok(mut st) = shared.lock() {
                st.config.last_release_stamp = prev_stamp;
                save_launcher_config(&st.config);
                st.update_downloading = false;
                st.update_progress = None;
                st.update_error = Some(e.clone());
                st.log(LogLevel::Error, "UPD", format!("Update failed: {e}"));
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rel(tag: &str, draft: bool, pre: bool, body: &str) -> Value {
        json!({
            "tag_name": tag, "name": tag, "draft": draft, "prerelease": pre,
            "published_at": "2026-12-22T03:00:00Z", "body": body, "assets": []
        })
    }

    #[test]
    fn picks_latest_and_notes_newer_than_current() {
        let items = vec![
            rel("v1.0.8", true, false, "draft"),
            rel("v1.0.7", false, false, "## ✨ Mới\n- B"),
            rel("v1.1.0-beta", false, true, "beta"),
            rel("v1.0.6", false, false, "## ✨ Mới\n- A"),
            rel("v1.0.5", false, false, "old"),
        ];
        let (latest, newer, cur) = pick_releases(&items, (1, 0, 5));
        assert_eq!(latest.unwrap()["tag_name"], "v1.0.7");
        assert_eq!(newer.iter().map(|n| n.tag.as_str()).collect::<Vec<_>>(), vec!["v1.0.7", "v1.0.6"]);
        assert_eq!(cur.unwrap().body, "old");
        let (_, newer, cur) = pick_releases(&items, (1, 0, 7));
        assert!(newer.is_empty());
        assert_eq!(cur.unwrap().body, "## ✨ Mới\n- B");
    }

    #[test]
    fn release_body_keeps_notes_and_drops_github_extras() {
        let body = "## ✨ Mới\r\n- Tự chẩn đoán lỗi kết nối\r\n\r\n\r\n<!-- auto -->\r\n## 🐛 Sửa lỗi\r\n- Overlay không treo\r\n\r\n**Full Changelog**: https://github.com/x/y/compare/v1.0.5...v1.0.6\r\n";
        assert_eq!(
            clean_release_body(body),
            "## ✨ Mới\n- Tự chẩn đoán lỗi kết nối\n\n## 🐛 Sửa lỗi\n- Overlay không treo"
        );
    }

    #[test]
    fn html_page_is_not_an_executable() {
        assert!(!looks_like_executable(b"<!DOCTYPE html>"));
        assert!(!looks_like_executable(b"MZ"));
    }

    fn commit(sha: &str) -> PushCommitInfo {
        PushCommitInfo {
            sha: sha.to_string(),
            message: String::new(),
            date: String::new(),
        }
    }

    #[test]
    fn detects_push_update_by_embedded_sha() {
        let v = (0, 1, 4);
        let history = vec![commit("ccccccc"), commit("bbbbbbb"), commit("aaaaaaa")];
        assert!(is_push_update_available(
            v, v, "1111111", "bbbbbbb", None, &history, "2026-12-28T14:15:15Z", "2026-12-28T14:15:15Z"
        ));
        assert!(is_push_update_available(
            v, v, "aaaaaaa", "bbbbbbb", None, &history, "", "2026-12-28T14:15:15Z"
        ));
        assert!(!is_push_update_available(
            v, v, "bbbbbbb", "bbbbbbb", None, &history, "old", "new"
        ));
        assert!(!is_push_update_available(
            v, v, "ccccccc", "bbbbbbb", Some("ccccccc"), &history, "old", "new"
        ));
        assert!(!is_push_update_available(
            v, v, "ccccccc", "bbbbbbb", None, &history, "old", "new"
        ));
        assert!(is_push_update_available(
            v, v, "", "", None, &[], "old", "new"
        ));
        assert!(!is_push_update_available(
            v, (0, 1, 5), "1111111", "bbbbbbb", None, &history, "old", "new"
        ));
    }
}
