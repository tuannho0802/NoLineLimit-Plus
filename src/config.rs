use crate::platform::set_os_autostart;
use serde::{Deserialize, Serialize};
use std::collections::hash_map::RandomState;
use std::hash::{BuildHasher, Hasher};
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(default)]
pub struct LauncherConfig {
    pub cdp_port: u16,
    pub auto_inject: bool,
    pub auto_launch_tv: bool,
    pub auto_launch_tv_on_os_boot: bool,
    pub auto_start_os: bool,
    pub language: String,
    pub custom_tv_path: String,
    pub last_release_stamp: String,
    /// Download and install new releases by itself (packaged builds only; a dev run never installs).
    pub auto_update: bool,
    /// Hours between background update checks (1..=168).
    pub update_check_hours: u32,
    pub install_id: String,
    pub install_reported: bool,
    /// Optional add-on features. All OFF by default; enabled only from the launcher window.
    pub features: FeatureFlags,
    /// Hours between automatic backups of drawings.json (when the backup feature is on).
    pub backup_every_hours: u32,
    /// How many backups to keep (pinned backups are never pruned).
    pub backup_keep: u32,
    /// Back up every `backup_every_hours`.
    pub backup_interval: bool,
    /// Back up after every change to the drawings (once edits settle for `backup_change_delay_secs`).
    pub backup_on_change: bool,
    pub backup_change_delay_secs: u32,
    /// Delete unpinned backups older than this many days (0 = keep regardless of age).
    pub backup_keep_days: u32,
    /// "Open Web" uses: "profile" = NoLineLimit's own browser profile (log in once, remembered),
    /// "own" = the browser the user already uses (Chrome 144+ remote-debugging switch).
    pub web_mode: String,
    /// Optional user-data directory to look for DevToolsActivePort in ("own" mode).
    pub own_browser_dir: String,
    /// The first-run "create shortcuts?" window was answered (created or skipped), so it is not
    /// shown again. Missing in older configs: they get the question once after updating.
    pub shortcut_prompt_done: bool,
}

/// Add-on features pushed to the overlay as `window.__NLL_FEATURES__` (camelCase keys).
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(default, rename_all = "camelCase")]
pub struct FeatureFlags {
    pub alerts_multi: bool,
    pub countdown: bool,
    pub auto_backup: bool,
    pub shortcut_sheet: bool,
    pub prop_risk: bool,
    pub journal_stats: bool,
    pub trade_board: bool,
    pub measure_plus: bool,
    pub fvg_ob: bool,
    pub mtf: bool,
    pub layers: bool,
    pub setup_templates: bool,
    pub replay_practice: bool,
    pub daily_report: bool,
    pub color_palette: bool,
    pub background_prices: bool,
    /// Remember the last settings of each drawing tool and use them for the next drawing.
    pub remember_style: bool,
    /// Beta: pre-trade checklist on Long/Short drawings.
    pub beta_checklist: bool,
    /// Beta: colour new drawings by the chart's timeframe.
    pub beta_tf_colors: bool,
    /// Beta: line style / width keys and copy price under the cursor.
    pub beta_quick_keys: bool,
}

impl FeatureFlags {
    pub fn to_json(&self) -> String {
        serde_json::to_string(self).unwrap_or_else(|_| "{}".to_string())
    }
}

impl Default for LauncherConfig {
    fn default() -> Self {
        Self {
            cdp_port: 9222,
            auto_inject: true,
            auto_launch_tv: false,
            auto_launch_tv_on_os_boot: false,
            auto_start_os: true,
            language: "vi".to_string(),
            custom_tv_path: String::new(),
            last_release_stamp: String::new(),
            auto_update: true,
            update_check_hours: 6,
            install_id: String::new(),
            install_reported: false,
            features: FeatureFlags::default(),
            backup_every_hours: 6,
            backup_keep: 20,
            backup_interval: true,
            backup_on_change: false,
            backup_change_delay_secs: 3,
            backup_keep_days: 0,
            web_mode: "profile".to_string(),
            own_browser_dir: String::new(),
            shortcut_prompt_done: false,
        }
    }
}

pub fn generate_install_id() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let pid = std::process::id();
    let mut h1 = RandomState::new().build_hasher();
    h1.write_u128(nanos);
    h1.write_u32(pid);
    let mut h2 = RandomState::new().build_hasher();
    h2.write_u64(h1.finish());
    h2.write_u128(nanos.wrapping_add(1));
    format!("{:016x}{:016x}", h1.finish(), h2.finish())
}

pub fn app_data_dir() -> PathBuf {
    static APP_DATA_DIR: std::sync::OnceLock<PathBuf> = std::sync::OnceLock::new();
    APP_DATA_DIR
        .get_or_init(|| {
            let base = dirs::data_dir()
                .unwrap_or_else(|| std::env::current_dir().unwrap_or_else(|_| PathBuf::from(".")));
            let dir = base.join("NoLineLimit");
            let _ = std::fs::create_dir_all(&dir);
            dir
        })
        .clone()
}

pub fn storage_path() -> PathBuf {
    let p = app_data_dir().join("drawings.json");
    if !p.exists() {
        let legacy = std::env::current_dir()
            .unwrap_or_else(|_| PathBuf::from("."))
            .join("tv-drawings.json");
        if legacy.exists() {
            let _ = std::fs::copy(&legacy, &p);
        }
    }
    p
}

pub fn config_path() -> PathBuf {
    app_data_dir().join("launcher_config.json")
}

pub fn load_launcher_config() -> LauncherConfig {
    let path = config_path();
    if let Ok(raw) = std::fs::read_to_string(&path) {
        if let Ok(cfg) = serde_json::from_str::<LauncherConfig>(&raw) {
            if cfg.auto_start_os {
                let _ = set_os_autostart(true);
            }
            return cfg;
        }
    }
    let cfg = LauncherConfig::default();
    save_launcher_config(&cfg);
    if cfg.auto_start_os {
        let _ = set_os_autostart(true);
    }
    cfg
}

static CONFIG_SAVE_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

pub fn save_launcher_config(cfg: &LauncherConfig) {
    let _guard = CONFIG_SAVE_LOCK.lock().unwrap_or_else(|e| e.into_inner());
    if let Ok(txt) = serde_json::to_string_pretty(cfg) {
        let path = config_path();
        let tmp = path.with_extension("json.tmp");
        if std::fs::write(&tmp, &txt).is_ok() && std::fs::rename(&tmp, &path).is_err() {
            let _ = std::fs::write(&path, &txt);
            let _ = std::fs::remove_file(&tmp);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn features_default_off_and_old_configs_load() {
        let f = FeatureFlags::default();
        assert_eq!(f.to_json().matches("true").count(), 0, "every feature starts disabled");
        // A config written by an older version (no `features` key) still loads, all off.
        let old = r#"{"cdp_port":9222,"auto_inject":true,"language":"vi"}"#;
        let cfg: LauncherConfig = serde_json::from_str(old).unwrap();
        assert_eq!(cfg.features, FeatureFlags::default());
        assert_eq!(cfg.backup_keep, 20);
        // Automatic updates are on for configs written before the setting existed.
        assert!(cfg.auto_update);
        assert_eq!(cfg.update_check_hours, 6);
    }

    #[test]
    fn shortcut_prompt_flag_defaults_off_and_round_trips() {
        assert!(!LauncherConfig::default().shortcut_prompt_done);
        // Configs written before the flag existed load, and will ask once.
        let old = r#"{"cdp_port":9222,"auto_inject":true,"language":"vi","web_mode":"own"}"#;
        let cfg: LauncherConfig = serde_json::from_str(old).unwrap();
        assert!(!cfg.shortcut_prompt_done);
        assert_eq!(cfg.web_mode, "own");
        let done = LauncherConfig { shortcut_prompt_done: true, ..Default::default() };
        let txt = serde_json::to_string(&done).unwrap();
        assert!(txt.contains("\"shortcut_prompt_done\":true"));
        let back: LauncherConfig = serde_json::from_str(&txt).unwrap();
        assert!(back.shortcut_prompt_done);
        assert_eq!(back, done);
    }

    #[test]
    fn features_json_uses_camel_case() {
        let f = FeatureFlags { alerts_multi: true, prop_risk: true, ..Default::default() };
        let v: serde_json::Value = serde_json::from_str(&f.to_json()).unwrap();
        assert_eq!(v["alertsMulti"], true);
        assert_eq!(v["propRisk"], true);
        assert_eq!(v["countdown"], false);
        assert_eq!(v["rememberStyle"], false);
    }

    #[test]
    fn beta_features_default_off_and_use_camel_case() {
        let cfg: LauncherConfig = serde_json::from_str(r#"{"features":{"countdown":true}}"#).unwrap();
        assert!(!cfg.features.beta_checklist && !cfg.features.beta_tf_colors && !cfg.features.beta_quick_keys);
        let f = FeatureFlags { beta_checklist: true, beta_tf_colors: true, beta_quick_keys: true, ..Default::default() };
        let v: serde_json::Value = serde_json::from_str(&f.to_json()).unwrap();
        assert_eq!(v["betaChecklist"], true);
        assert_eq!(v["betaTfColors"], true);
        assert_eq!(v["betaQuickKeys"], true);
    }
}
