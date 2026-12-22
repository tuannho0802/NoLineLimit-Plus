import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";
import { createHash } from "node:crypto";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
// App version shown in the overlay: Cargo.toml (stamped from package.json on release builds),
// falling back to the root package.json. Keep them equal with: node scripts/version.mjs set X.Y.Z
let appVersion = "";
try {
  const cargoToml = fs.readFileSync(path.join(rootDir, "..", "Cargo.toml"), "utf8");
  const m = cargoToml.match(/^version\s*=\s*"([^"]+)"/m);
  if (m && m[1]) appVersion = m[1];
} catch {}
if (!appVersion) {
  try {
    appVersion = JSON.parse(fs.readFileSync(path.join(rootDir, "..", "package.json"), "utf8")).version || "";
  } catch {}
}
if (!appVersion) appVersion = "0.0.0";

const FILES = [
  "src/core/state.js",
  "src/core/tv_sync.js",
  "src/core/alerts.js",
  "src/i18n/en.js",
  "src/i18n/vi.js",
  "src/i18n/features_en.js",
  "src/i18n/features_vi.js",
  "src/core/anchor.js",
  "src/core/trade_math.js",
  "src/core/sessions.js",
  "src/core/actions.js",
  "src/features/core.js",
  "src/core/indicators.js",
  "src/indicators/builtin_trend.js",
  "src/indicators/builtin_volatility.js",
  "src/indicators/builtin_volume.js",
  "src/indicators/community_smc.js",
  "src/indicators/community_trend.js",
  "src/indicators/community_price_action.js",
  "src/core/pine_engine.js",
  "src/core/qr.js",
  "src/core/sync.js",
  "src/ui/styles.js",
  "src/ui/tools.js",
  "src/ui/bars.js",
  "src/ui/templates.js",
  "src/ui/context_menu.js",
  "src/ui/replay_bar.js",
  "src/ui/shapes/lines.js",
  "src/ui/shapes/geometry.js",
  "src/ui/shapes/fib.js",
  "src/ui/shapes/trading.js",
  "src/ui/modal.js",
  "src/ui/components.js",
  "src/ui/sync_modal.js",
  "src/ui/tree_alert_modal.js",
  "src/ui/indicator_modal.js",
  "src/draw/hit.js",
  "src/draw/render_helpers.js",
  "src/draw/render.js",
  "src/draw/ruler.js",
  "src/core/events.js",
  "src/core/touch.js",
  "src/features/alerts_multi.js",
  "src/features/countdown.js",
  "src/features/shortcut_sheet.js",
  "src/features/journal.js",
  "src/features/prop.js",
  "src/features/trade_board.js",
  "src/features/measure_plus.js",
  "src/features/fvg_ob.js",
  "src/features/mtf_layers.js",
  "src/features/setups_palette.js",
  "src/features/practice_report.js",
  "src/features/bg_prices.js",
  "src/features/beta.js",
  "src/features/init.js",
];

// Normalise Windows line endings (git autocrlf) so every machine builds the same bundle and id.
const body = FILES.map((rel) => fs.readFileSync(path.join(rootDir, rel), "utf8").replace(/\r\n/g, "\n")).join("\n");

// Build id: lets a freshly injected bundle notice that an older overlay is still running in the
// page (launcher updated without reloading TradingView) and reload the page once to swap it.
const BUILD = createHash("sha256").update(appVersion + "\n" + body).digest("hex").slice(0, 12);

const wrapped = `(() => {
  const NLL_BUILD = "${BUILD}";
  if (window.__TV_DRAW_PRO__) {
    const running = window.__TV_DRAW_PRO__;
    if (running.build !== NLL_BUILD) {
      let tried = "";
      try { tried = sessionStorage.getItem("nll_reload_build") || ""; } catch {}
      if (tried !== NLL_BUILD) {
        try { sessionStorage.setItem("nll_reload_build", NLL_BUILD); } catch {}
        try { if (typeof window.tvDrawLog === "function") window.tvDrawLog(JSON.stringify({ level: "warn", tag: "OVERLAY", msg: "Older overlay (" + (running.build || "old") + ") found; reloading the page to load " + NLL_BUILD })); } catch {}
        location.reload();
      }
      return;
    }
    // Same overlay already running (the launcher re-attached): just re-sync the add-on switches.
    if (typeof window.__nllSetFeatures === "function" && window.__NLL_FEATURES__) window.__nllSetFeatures(window.__NLL_FEATURES__);
    return;
  }

  function startOverlay() {
    if (window.__TV_DRAW_PRO__) return;
    const NLL_VERSION = "v${appVersion}";
${body}
  }

  if (document.body && document.head) {
    startOverlay();
  } else {
    window.addEventListener("DOMContentLoaded", startOverlay, { once: true });
  }
})();
`;

const result = transformSync(wrapped, {
  loader: "js",
  target: "es2020",
  charset: "utf8",
  minify: true,
});

const outDir = path.join(rootDir, "dist");
fs.mkdirSync(outDir, { recursive: true });
// Minifying renames NLL_BUILD, so put the id on a first-line comment: the launcher reads it from
// there (src/cdp.rs overlay_build) to tell an outdated overlay from the current one.
fs.writeFileSync(path.join(outDir, "overlay.bundle.js"), `// NLL_BUILD = "${BUILD}"\n` + result.code, "utf8");
console.log(`Build ${BUILD} · Built dist/overlay.bundle.js (${result.code.length} bytes)`);
