//! Actions requested by the overlay through the `tvDrawAction` CDP binding:
//! Telegram messages / photos and trade-journal snapshots saved to disk.
//! Network and file access happen here (not in the TradingView page), so the page's
//! content-security policy cannot block them.

use crate::config::app_data_dir;
use serde::Deserialize;
use std::path::PathBuf;
use std::time::Duration;

#[derive(Debug, Deserialize, Clone, Default)]
pub struct TelegramTarget {
    #[serde(default)]
    pub token: String,
    #[serde(default)]
    pub chat: String,
}

impl TelegramTarget {
    pub fn is_set(&self) -> bool {
        !self.token.trim().is_empty() && !self.chat.trim().is_empty()
    }
}

#[derive(Debug, Deserialize, Clone, Default)]
pub struct Clip {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(tag = "action", rename_all = "snake_case")]
pub enum ActionRequest {
    /// Plain text message (alerts, connection test).
    Telegram {
        #[serde(default)]
        req_id: String,
        telegram: TelegramTarget,
        text: String,
    },
    /// Screenshot of the chart + a markdown note, saved to the journal folder,
    /// optionally sent to Telegram as a photo with caption.
    Journal {
        #[serde(default)]
        req_id: String,
        #[serde(default)]
        clip: Option<Clip>,
        #[serde(default)]
        file_stem: String,
        #[serde(default)]
        markdown: String,
        #[serde(default)]
        caption: String,
        #[serde(default)]
        telegram: Option<TelegramTarget>,
        /// false = only send the photo to Telegram (alert screenshots), don't write files.
        #[serde(default = "default_true")]
        save: bool,
    },
    /// Background prices (Binance spot / USDⓈ-M futures), returned as JSON in the message.
    Prices {
        #[serde(default)]
        req_id: String,
        #[serde(default)]
        spot: Vec<String>,
        #[serde(default)]
        futures: Vec<String>,
    },
}

/// Last prices from Binance's public API (no key), for background alerts on crypto symbols.
pub async fn binance_prices(client: &reqwest::Client, spot: &[String], futures: &[String]) -> Result<String, String> {
    let clean = |v: &[String]| -> Vec<String> {
        v.iter()
            .map(|s| s.trim().to_ascii_uppercase())
            .filter(|s| !s.is_empty() && s.len() <= 20 && s.chars().all(|c| c.is_ascii_alphanumeric()))
            .take(200)
            .collect()
    };
    let spot = clean(spot);
    let futures = clean(futures);
    let mut out = serde_json::Map::new();
    let mut errors = Vec::new();
    for (list, url, prefix) in [
        (&spot, "https://api.binance.com/api/v3/ticker/price", ""),
        (&futures, "https://fapi.binance.com/fapi/v1/ticker/price", "F:"),
    ] {
        if list.is_empty() {
            continue;
        }
        match fetch_price_table(client, url).await {
            Ok(all) => {
                for sym in list {
                    if let Some(p) = all.get(sym) {
                        out.insert(format!("{prefix}{sym}"), serde_json::Value::from(*p));
                    }
                }
            }
            Err(e) => errors.push(e),
        }
    }
    if out.is_empty() && !errors.is_empty() {
        return Err(errors.join("; "));
    }
    Ok(serde_json::Value::Object(out).to_string())
}

async fn fetch_price_table(client: &reqwest::Client, url: &str) -> Result<std::collections::HashMap<String, f64>, String> {
    let resp = client.get(url).send().await.map_err(|e| format!("network error: {e}"))?;
    let status = resp.status();
    if !status.is_success() {
        return Err(format!("Binance {status}"));
    }
    let v: serde_json::Value = resp.json().await.map_err(|e| format!("bad response: {e}"))?;
    Ok(parse_price_table(&v))
}

pub fn parse_price_table(v: &serde_json::Value) -> std::collections::HashMap<String, f64> {
    let mut m = std::collections::HashMap::new();
    if let Some(arr) = v.as_array() {
        for it in arr {
            let sym = it.get("symbol").and_then(|s| s.as_str());
            let price = it.get("price").and_then(|p| p.as_str()).and_then(|p| p.parse::<f64>().ok());
            if let (Some(s), Some(p)) = (sym, price) {
                m.insert(s.to_string(), p);
            }
        }
    }
    m
}

fn default_true() -> bool {
    true
}

pub fn http_client() -> reqwest::Client {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(20))
        .build()
        .unwrap_or_else(|_| reqwest::Client::new())
}

fn telegram_url(token: &str, method: &str) -> String {
    format!("https://api.telegram.org/bot{}/{}", token.trim(), method)
}

async fn telegram_result(resp: Result<reqwest::Response, reqwest::Error>) -> Result<(), String> {
    let resp = resp.map_err(|e| format!("network error: {e}"))?;
    let status = resp.status();
    let body = resp.text().await.unwrap_or_default();
    if status.is_success() {
        return Ok(());
    }
    // Telegram returns {"ok":false,"description":"..."}; surface the description.
    let desc = serde_json::from_str::<serde_json::Value>(&body)
        .ok()
        .and_then(|v| v.get("description").and_then(|d| d.as_str()).map(str::to_string))
        .unwrap_or(body);
    Err(format!("Telegram {status}: {desc}"))
}

pub async fn telegram_send_message(client: &reqwest::Client, t: &TelegramTarget, text: &str) -> Result<(), String> {
    let text: String = text.chars().take(4000).collect();
    let resp = client
        .post(telegram_url(&t.token, "sendMessage"))
        .form(&[("chat_id", t.chat.trim()), ("text", text.as_str()), ("disable_web_page_preview", "true")])
        .send()
        .await;
    telegram_result(resp).await
}

/// Builds a multipart/form-data body by hand (avoids an extra reqwest feature).
pub fn build_multipart(boundary: &str, fields: &[(&str, &str)], file_field: &str, file_name: &str, mime: &str, data: &[u8]) -> Vec<u8> {
    let mut body = Vec::with_capacity(data.len() + 512);
    for (k, v) in fields {
        body.extend_from_slice(format!("--{boundary}\r\nContent-Disposition: form-data; name=\"{k}\"\r\n\r\n{v}\r\n").as_bytes());
    }
    body.extend_from_slice(
        format!("--{boundary}\r\nContent-Disposition: form-data; name=\"{file_field}\"; filename=\"{file_name}\"\r\nContent-Type: {mime}\r\n\r\n").as_bytes(),
    );
    body.extend_from_slice(data);
    body.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());
    body
}

pub async fn telegram_send_photo(client: &reqwest::Client, t: &TelegramTarget, caption: &str, png: &[u8]) -> Result<(), String> {
    let caption: String = caption.chars().take(1000).collect();
    let boundary = "----NoLineLimitPlusBoundary7MA4YWxkTrZu0gW";
    let body = build_multipart(boundary, &[("chat_id", t.chat.trim()), ("caption", caption.as_str())], "photo", "chart.png", "image/png", png);
    let resp = client
        .post(telegram_url(&t.token, "sendPhoto"))
        .header("Content-Type", format!("multipart/form-data; boundary={boundary}"))
        .body(body)
        .send()
        .await;
    telegram_result(resp).await
}

/// Standard base64 decoder (CDP screenshots arrive base64-encoded).
pub fn b64_decode(input: &str) -> Option<Vec<u8>> {
    fn val(c: u8) -> Option<u32> {
        match c {
            b'A'..=b'Z' => Some((c - b'A') as u32),
            b'a'..=b'z' => Some((c - b'a' + 26) as u32),
            b'0'..=b'9' => Some((c - b'0' + 52) as u32),
            b'+' => Some(62),
            b'/' => Some(63),
            _ => None,
        }
    }
    let clean: Vec<u8> = input.bytes().filter(|c| !c.is_ascii_whitespace()).collect();
    let mut out = Vec::with_capacity(clean.len() * 3 / 4);
    let mut buf = 0u32;
    let mut bits = 0u32;
    for &c in &clean {
        if c == b'=' {
            break;
        }
        buf = (buf << 6) | val(c)?;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((buf >> bits) as u8);
            buf &= (1 << bits) - 1;
        }
    }
    Some(out)
}

/// Keeps letters, digits, space, '.', '_' and '-' so the name is safe on every OS.
pub fn sanitize_file_stem(s: &str) -> String {
    let cleaned: String = s
        .chars()
        .map(|c| if c.is_alphanumeric() || c == ' ' || c == '.' || c == '_' || c == '-' { c } else { '_' })
        .collect();
    let trimmed = cleaned.trim().trim_matches('.').to_string();
    let limited: String = trimmed.chars().take(120).collect();
    if limited.is_empty() { "journal".to_string() } else { limited }
}

pub fn journal_dir() -> PathBuf {
    let d = app_data_dir().join("journal");
    let _ = std::fs::create_dir_all(&d);
    d
}

/// Writes <stem>.png and <stem>.md into the journal folder; returns the PNG path.
pub async fn save_journal(stem: &str, png: &[u8], markdown: &str) -> Result<PathBuf, String> {
    let dir = journal_dir();
    let stem = sanitize_file_stem(stem);
    let mut png_path = dir.join(format!("{stem}.png"));
    let mut n = 2;
    while png_path.exists() {
        png_path = dir.join(format!("{stem} ({n}).png"));
        n += 1;
    }
    tokio::fs::write(&png_path, png).await.map_err(|e| format!("save image failed: {e}"))?;
    if !markdown.trim().is_empty() {
        let md_path = png_path.with_extension("md");
        let img_name = png_path.file_name().map(|f| f.to_string_lossy().to_string()).unwrap_or_default();
        let md = format!("{markdown}\n\n![chart](<{img_name}>)\n");
        tokio::fs::write(&md_path, md).await.map_err(|e| format!("save note failed: {e}"))?;
    }
    Ok(png_path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn base64_roundtrip_known_values() {
        assert_eq!(b64_decode("TWFu").unwrap(), b"Man");
        assert_eq!(b64_decode("TWE=").unwrap(), b"Ma");
        assert_eq!(b64_decode("TQ==").unwrap(), b"M");
        assert_eq!(b64_decode("iVBORw0KGgo=").unwrap(), [0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]);
        assert!(b64_decode("@@@@").is_none());
    }

    #[test]
    fn multipart_body_layout() {
        let body = build_multipart("B", &[("chat_id", "42")], "photo", "chart.png", "image/png", b"PNGDATA");
        let s = String::from_utf8_lossy(&body);
        assert!(s.starts_with("--B\r\nContent-Disposition: form-data; name=\"chat_id\"\r\n\r\n42\r\n"));
        assert!(s.contains("name=\"photo\"; filename=\"chart.png\"\r\nContent-Type: image/png\r\n\r\nPNGDATA\r\n--B--\r\n"));
    }

    #[test]
    fn file_stem_is_safe() {
        assert_eq!(sanitize_file_stem("2026-12-15 10-30 OANDA:XAUUSD 1h"), "2026-12-15 10-30 OANDA_XAUUSD 1h");
        assert_eq!(sanitize_file_stem("../../etc/passwd"), "_.._etc_passwd");
        assert_eq!(sanitize_file_stem(""), "journal");
    }

    #[test]
    fn parses_action_requests() {
        let a: ActionRequest = serde_json::from_str(r#"{"action":"telegram","req_id":"1","telegram":{"token":"t","chat":"c"},"text":"hi"}"#).unwrap();
        assert!(matches!(a, ActionRequest::Telegram { .. }));
        let j: ActionRequest = serde_json::from_str(r#"{"action":"journal","clip":{"x":0,"y":0,"width":10,"height":10},"file_stem":"x"}"#).unwrap();
        match j {
            ActionRequest::Journal { clip, telegram, .. } => {
                assert!(clip.is_some());
                assert!(telegram.is_none());
            }
            _ => panic!("wrong variant"),
        }
    }

    #[test]
    fn parses_binance_price_table() {
        let v: serde_json::Value = serde_json::from_str(r#"[{"symbol":"BTCUSDT","price":"64000.10"},{"symbol":"X","price":"bad"}]"#).unwrap();
        let m = parse_price_table(&v);
        assert_eq!(m.get("BTCUSDT"), Some(&64000.10));
        assert!(m.get("X").is_none());
        let r: ActionRequest = serde_json::from_str(r#"{"action":"prices","req_id":"a","spot":["BTCUSDT"]}"#).unwrap();
        assert!(matches!(r, ActionRequest::Prices { .. }));
    }
}
