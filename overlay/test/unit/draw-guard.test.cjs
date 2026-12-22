// While a shape is still being drawn, clicks on favourites / toolbar tools must not switch tools.
const fs = require("fs");
const path = require("path");
const t = require("./tiny.cjs");

const src = fs.readFileSync(path.join(__dirname, "../../src/core/events.js"), "utf8");
const grab = (re) => {
  const m = src.match(re);
  if (!m) throw new Error("not found: " + re);
  return m[0];
};
const code = [
  grab(/function isDrawingInProgress\(\)[\s\S]*?\n}\n/),
  grab(/const DRAW_GUARD_ALLOWED_ACTIONS = [^\n]*\n/),
  grab(/function blocksWhileDrawing\(mapped\)[\s\S]*?\n}\n/),
  grab(/function drawGuardShouldBlock\(e\)[\s\S]*?\n}\n/),
].join("\n");

function make(env) {
  return new Function(
    "state", "favBar", "overlay", "axisOverlay", "isUiTarget", "mapTvControl", "document",
    code + "\nreturn { isDrawingInProgress, blocksWhileDrawing, drawGuardShouldBlock };"
  )(env.state, env.favBar, env.overlay, env.axisOverlay, env.isUiTarget, env.mapTvControl, env.document);
}

// Minimal element: `closest` answers for the selectors listed in `matches`.
const el = (name, matches = []) => ({
  name,
  closest: (sel) => (matches.some((m) => sel.includes(m)) ? {} : null),
});

const favBtn = el("fav", ["button[data-tid]"]);
const favHandle = el("favHandle");
const tvFavTool = el("tvFav");
const tvMagnet = el("tvMagnet");
const chart = el("chart");
const overlay = el("overlay");
const axisOverlay = el("axis");
const floatingTool = el("floatingTool", ["favorite-drawings-toolbar"]);

function envFor(state, under = []) {
  return {
    state,
    favBar: { contains: (n) => n === favBtn || n === favHandle },
    overlay,
    axisOverlay,
    isUiTarget: (n) => n === favBtn || n === favHandle,
    mapTvControl: (n) =>
      n === tvFavTool || n === floatingTool ? { tool: "trendline" } : n === tvMagnet ? { action: "magnetWeak" } : null,
    document: { elementsFromPoint: () => [overlay, ...under] },
  };
}

const ev = (target) => ({ target, clientX: 10, clientY: 10, type: "pointerdown" });

t.test("nothing is blocked when no drawing is in progress", () => {
  const g = make(envFor({ draft: null, pathDraft: null }));
  t.eq(g.isDrawingInProgress(), false);
  t.eq(g.drawGuardShouldBlock(ev(favBtn)), false);
  t.eq(g.drawGuardShouldBlock(ev(tvFavTool)), false);
});

t.test("multi-point draft blocks favourites and toolbar tools", () => {
  const state = { draft: { step: 2, shape: { tool: "xabcd" } }, pathDraft: null };
  const g = make(envFor(state));
  t.eq(g.drawGuardShouldBlock(ev(favBtn)), true, "overlay favourite");
  t.eq(g.drawGuardShouldBlock(ev(tvFavTool)), true, "TradingView favourite");
  t.eq(g.drawGuardShouldBlock(ev(favHandle)), false, "drag handle of the bar");
  t.eq(g.drawGuardShouldBlock(ev(tvMagnet)), false, "magnet stays usable");
  t.eq(g.drawGuardShouldBlock(ev(chart)), false, "chart clicks place points");
});

t.test("native TradingView mode is never blocked", () => {
  const g = make(envFor({ draft: { step: 1, shape: {} }, pathDraft: null, nativeTvMode: true }));
  t.eq(g.drawGuardShouldBlock(ev(tvFavTool)), false);
});

t.test("path drafts count as in progress", () => {
  const g = make(envFor({ draft: null, pathDraft: { pts: [] } }));
  t.eq(g.drawGuardShouldBlock(ev(favBtn)), true);
});

t.test("a toolbar under the overlay canvas is blocked, the chart under it is not", () => {
  const state = { draft: { step: 2, shape: { tool: "pitchfork" } }, pathDraft: null };
  t.eq(make(envFor(state, [floatingTool])).drawGuardShouldBlock(ev(overlay)), true);
  t.eq(make(envFor(state, [chart])).drawGuardShouldBlock(ev(overlay)), false);
});

t.test("only tool changes and destructive actions are blocked", () => {
  const g = make(envFor({}));
  t.eq(g.blocksWhileDrawing(null), false);
  t.eq(g.blocksWhileDrawing({ tool: "cursor", passThrough: true }), true);
  t.eq(g.blocksWhileDrawing({ action: "clearAll" }), true);
  t.eq(g.blocksWhileDrawing({ action: "stay" }), false);
});
t.done();
