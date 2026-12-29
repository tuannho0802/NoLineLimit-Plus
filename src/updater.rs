use crate::config::{generate_install_id, save_launcher_config};
use crate::platform::{apply_binary_update, show_notification};
use crate::state::{LogLevel, PushCommitInfo, ReleaseInfo, SharedState};
use serde_json::{json, Value};
use std::sync::{Arc, Mutex as StdMutex};
use std::time::Duration;

const WORKER_BASE_URL: &str = "https://nolinelimit-downloads.tv-draw-injector.workers.dev";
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
        .get("https://github.com/KuroHere/NoLineLimit/releases/latest")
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
        let dl_url = format!("https://github.com/KuroHere/NoLineLimit/releases/download/{tag_name}/{want}");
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
        .get("https://api.github.com/repos/KuroHere/NoLineLimit/commits?sha=main&per_page=8")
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
        .get("https://github.com/KuroHere/NoLineLimit/commits/main.atom")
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
        .get("https://api.github.com/repos/KuroHere/NoLineLimit/actions/workflows/release.yml/runs?branch=main&per_page=6")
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

fn notify_update_available(tag: &str, vi: bool) {
    let title = crate::i18n::tr(
        vi,
        "NoLineLimit Update Available",
        "NoLineLimit có bản cập nhật mới",
    );
    let body = if vi {
        format!("Phiên bản {tag} đã sẵn sàng. Mở NoLineLimit để cập nhật.")
    } else {
        format!("New version {tag} is available. Open NoLineLimit to update.")
    };

    show_notification(title, &body);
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
        if manual {
            st.log(LogLevel::Info, "UPD", "Checking GitHub Releases for updates...");
        } else {
            st.log(LogLevel::Debug, "UPD", "Background update check started");
        }
        st.config.last_release_stamp.clone()
    };
    std::thread::spawn(move || {
        let Ok(rt) = tokio::runtime::Builder::new_current_thread().enable_all().build() else {
            if let Ok(mut st) = shared.lock() {
                st.update_checking = false;
                st.wake_ui();
            }
            return;
        };
        let res: Result<ReleaseInfo, String> = rt.block_on(async move {
            let client = reqwest::Client::builder()
                .timeout(Duration::from_secs(10))
                .build()
                .map_err(|e| e.to_string())?;
            let resp = client
                .get("https://api.github.com/repos/KuroHere/NoLineLimit/releases/latest")
                .header("User-Agent", "NoLineLimit")
                .header("Accept", "application/vnd.github+json")
                .send()
                .await
                .map_err(|e| e.to_string())?;
            let (tag_name, release_name, body, published_at, asset_url, asset_stamp) = if resp.status().as_u16() == 403 || resp.status().as_u16() == 429 {
                let (t, b, p, u, s) = fallback_web_release(&client).await?;
                (t.clone(), t, b, p, u, s)
            } else if !resp.status().is_success() {
                return Err(format!("HTTP {}", resp.status()));
            } else {
                let val: Value = resp.json().await.map_err(|e| e.to_string())?;
                let tag_name = val.get("tag_name").and_then(|v| v.as_str()).unwrap_or("v0.1.0").to_string();
                let release_name = val
                    .get("name")
                    .and_then(|v| v.as_str())
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or(&tag_name)
                    .to_string();
                let body = val.get("body").and_then(|v| v.as_str()).unwrap_or("").to_string();
                let published_at = val
                    .get("published_at")
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .chars()
                    .take(10)
                    .collect::<String>();

                let mut asset_url = String::new();
                let mut asset_stamp = String::new();
                if let Some(assets) = val.get("assets").and_then(|v| v.as_array()) {
                    for want in expected_asset_names() {
                        if let Some(a) = assets.iter().find(|a| a.get("name").and_then(|n| n.as_str()) == Some(*want)) {
                            asset_url = a.get("browser_download_url").and_then(|u| u.as_str()).unwrap_or("").to_string();
                            asset_stamp = a.get("updated_at").and_then(|u| u.as_str()).unwrap_or("").to_string();
                            break;
                        }
                    }
                }
                (tag_name, release_name, body, published_at, asset_url, asset_stamp)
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

            let cur_ver = parse_semver(env!("CARGO_PKG_VERSION"));
            let rem_ver = parse_semver(&tag_name);
            let is_push_update = is_push_update_available(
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
                release_sha,
                building_sha,
                update_available,
                is_push_update,
                push_changes,
            })
        });

        if let Ok(mut st) = shared.lock() {
            st.update_checking = false;
            match res {
                Ok(mut info) => {
                    if let Some(ref prev) = st.update_info {
                        if info.body.is_empty() && info.tag_name == prev.tag_name && !prev.body.is_empty() {
                            info.body = prev.body.clone();
                        }
                        if info.push_changes.is_empty() && !prev.push_changes.is_empty() {
                            info.push_changes = prev.push_changes.clone();
                        }
                    }
                    if st.config.last_release_stamp.is_empty() && !info.asset_stamp.is_empty() {
                        st.config.last_release_stamp = info.asset_stamp.clone();
                        save_launcher_config(&st.config);
                    }
                    if info.update_available {
                        let ver_label = if info.is_push_update && !info.release_sha.is_empty() {
                            format!("{} ({})", info.tag_name, info.release_sha)
                        } else {
                            info.tag_name.clone()
                        };
                        st.log(LogLevel::Success, "UPD", format!("Update available: {ver_label}"));
                        if !manual {
                            let vi = st.config.language == "vi";
                            notify_update_available(&ver_label, vi);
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
    });
}

pub fn spawn_apply_update(shared: Arc<StdMutex<SharedState>>, asset_url: String, asset_stamp: String) {
    if asset_url.is_empty() {
        return;
    }
    let (install_id, prev_stamp) = {
        let Ok(mut st) = shared.lock() else {
            return;
        };
        if st.update_downloading {
            return;
        }
        st.update_downloading = true;
        st.update_progress = Some(0.0);
        st.update_error = None;
        st.log(LogLevel::Info, "UPD", format!("Downloading update from {asset_url}..."));
        if st.config.install_id.is_empty() {
            st.config.install_id = generate_install_id();
            save_launcher_config(&st.config);
        }
        (st.config.install_id.clone(), st.config.last_release_stamp.clone())
    };
    std::thread::spawn(move || {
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
            let update_name = if cfg!(target_os = "windows") {
                "NoLineLimit_update.exe"
            } else {
                ".NoLineLimit_update"
            };
            let new_exe = cur_exe
                .parent()
                .map(|p| p.join(update_name))
                .filter(|p| std::fs::File::create(p).is_ok())
                .unwrap_or_else(|| std::env::temp_dir().join(update_name));

            let client = reqwest::Client::builder()
                .timeout(Duration::from_secs(120))
                .build()
                .map_err(|e| e.to_string())?;
            let mut resp = client
                .get(&asset_url)
                .header("User-Agent", "NoLineLimit")
                .send()
                .await
                .map_err(|e| e.to_string())?;
            if !resp.status().is_success() {
                return Err(format!("Download HTTP {}", resp.status()));
            }
            let total = resp.content_length().unwrap_or(0);
            let mut downloaded: u64 = 0;
            let mut last_pct: u64 = 0;
            let mut header_buf = [0u8; 4];
            let mut header_len: usize = 0;
            let mut file = std::fs::File::create(&new_exe).map_err(|e| e.to_string())?;
            while let Some(chunk) = resp.chunk().await.map_err(|e| e.to_string())? {
                if header_len < header_buf.len() {
                    let take = (header_buf.len() - header_len).min(chunk.len());
                    header_buf[header_len..header_len + take].copy_from_slice(&chunk[..take]);
                    header_len += take;
                }
                std::io::Write::write_all(&mut file, &chunk).map_err(|e| e.to_string())?;
                downloaded += chunk.len() as u64;
                if let Some(pct) = (downloaded * 100).checked_div(total) {
                    let pct = pct.min(100);
                    if pct != last_pct {
                        last_pct = pct;
                        if let Ok(mut st) = sh_inner.lock() {
                            st.update_progress = Some(downloaded as f32 / total as f32);
                            st.wake_ui();
                        }
                    }
                }
            }
            std::io::Write::flush(&mut file).map_err(|e| e.to_string())?;
            drop(file);

            let valid_magic = if cfg!(target_os = "windows") {
                header_len >= 2 && &header_buf[..2] == b"MZ"
            } else if cfg!(target_os = "linux") {
                header_len >= 4 && &header_buf[..4] == b"\x7fELF"
            } else {
                header_len >= 4
                    && matches!(
                        header_buf,
                        [0xcf, 0xfa, 0xed, 0xfe]
                            | [0xfe, 0xed, 0xfa, 0xcf]
                            | [0xca, 0xfe, 0xba, 0xbe]
                            | [0xbe, 0xba, 0xfe, 0xca]
                    )
            };
            if downloaded < 64 * 1024 || !valid_magic {
                let _ = std::fs::remove_file(&new_exe);
                return Err("Downloaded file is not a valid executable".to_string());
            }

            if let Ok(mut st) = sh_inner.lock() {
                st.log(LogLevel::Success, "UPD", format!("Downloaded update ({downloaded} bytes), applying..."));
                if !asset_stamp.is_empty() {
                    st.config.last_release_stamp = asset_stamp.clone();
                    save_launcher_config(&st.config);
                }
            }

            let payload = json!({
                "id": install_id,
                "stamp": asset_stamp,
            });
            let _ = client
                .post(format!("{WORKER_BASE_URL}/update-hit"))
                .timeout(Duration::from_secs(3))
                .header("User-Agent", "NoLineLimit")
                .json(&payload)
                .send()
                .await;

            apply_binary_update(&cur_exe, &new_exe)?;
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
