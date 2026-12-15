import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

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
  "src/ui/sync_modal.js",
  "src/ui/tree_alert_modal.js",
  "src/draw/hit.js",
  "src/draw/render_helpers.js",
  "src/draw/render.js",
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
  "src/features/init.js",
];

const body = FILES.map((rel) => fs.readFileSync(path.join(rootDir, rel), "utf8")).join("\n");

const wrapped = `(() => {
  if (window.__TV_DRAW_PRO__) {
    window.__TV_DRAW_PRO__.toggle();
    return;
  }

  function startOverlay() {
    if (window.__TV_DRAW_PRO__) return;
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
});

const outDir = path.join(rootDir, "dist");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "overlay.bundle.js"), result.code, "utf8");
console.log(`Built dist/overlay.bundle.js (${result.code.length} bytes)`);
