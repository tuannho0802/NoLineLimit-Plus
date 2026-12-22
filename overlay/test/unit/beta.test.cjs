// Beta add-ons: checklist scoring/tags/stats, timeframe colours, quick style keys, price format.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const t = require("./tiny.cjs");

const dir = path.join(__dirname, "../../src");
const src = ["core/sessions.js", "features/beta.js"].map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");

const hooks = { created: [], frame: [], panels: [], shortcuts: [] };
const on = new Set();
let curRes = "60";
const cfgStore = {};
const noop = () => {};
const base = {
  Math, JSON, Object, Array, Number, String, Set, Map, WeakMap, Date, Error, Boolean, Promise, RegExp, Intl, console, isFinite, parseFloat, parseInt, Infinity, NaN,
  I18N: { en: {}, vi: {} },
  state: { config: { language: "en" } },
  window: { addEventListener: noop },
  document: {},
  navigator: {},
  shapeCreatedHooks: hooks.created,
  frameHooks: hooks.frame,
  registerFeaturePanel: (...a) => hooks.panels.push(a),
  registerFeatureShortcut: (...a) => hooks.shortcuts.push(a),
  feat: (k) => on.has(k),
  featCfg: (k, d) => { cfgStore[k] = Object.assign({}, d, cfgStore[k] || {}); return cfgStore[k]; },
  getCurrentResolution: () => curRes,
};
base.tr = (k) => base.I18N.en[k] || k;
const g = new Proxy(base, { has: () => true, get: (o, k) => (k in o ? o[k] : k === Symbol.unscopables ? undefined : noop), set: (o, k, v) => { o[k] = v; return true; } });
vm.createContext(base);
vm.runInContext("with(__g){" + src + ";__o.fn={checklistScore,checklistTags,checklistStats,tfColorFor,parseToolList,nextLineStyle,stepLineWidth,fmtPriceByTick,TC_DEFAULT_RULES};}", Object.assign(base, { __g: g, __o: {} }));
const F = base.__o.fn;

t.test("Checklist score: complete, partial, required item missing", () => {
  const items = ["a", "b", "c", "d"];
  const full = F.checklistScore(items, [true, true, true, true], [false, false, false, false], 100);
  t.eq(full.ok, true, "all ticked");
  t.eq(full.done, 4);
  const part = F.checklistScore(items, [true, true, true, false], [], 75);
  t.eq(part.ok, true, "3/4 is enough at 75%");
  t.eq(F.checklistScore(items, [true, true, true, false], [], 100).ok, false, "3/4 is not enough at 100%");
  const req = F.checklistScore(items, [false, true, true, true], [true, false, false, false], 50);
  t.eq(req.ok, false, "a required item blocks completion");
  t.eq(req.requiredMissing, 1);
  t.eq(F.checklistScore([], [], [], 0).ok, false, "an empty checklist is never complete");
});

t.test("Checklist tags replace the old checklist tag and keep the others", () => {
  t.eq(JSON.stringify(F.checklistTags(["breakout", "checklist-miss"], { total: 3, ok: true })), JSON.stringify(["breakout", "checklist-ok"]));
  t.eq(JSON.stringify(F.checklistTags(undefined, { total: 2, ok: false })), JSON.stringify(["checklist-miss"]));
  t.eq(JSON.stringify(F.checklistTags(["x"], { total: 0, ok: false })), JSON.stringify(["x"]));
});

t.test("Checklist stats group closed trades by tag and skip practice/pending", () => {
  const st = F.checklistStats([
    { status: "win", r: 2, tags: ["checklist-ok"] },
    { status: "loss", r: -1, tags: ["checklist-ok"] },
    { status: "loss", r: -1, tags: ["checklist-miss"] },
    { status: "pending", r: 0, tags: ["checklist-miss"] },
    { status: "win", r: 3, tags: [], practice: true },
    { status: "be", r: 0, tags: [] },
  ]);
  t.eq(st.ok.n, 2); t.eq(st.ok.winRate, 0.5); t.eq(st.ok.avgR, 0.5);
  t.eq(st.miss.n, 1); t.eq(st.miss.winRate, 0);
  t.eq(st.none.n, 1); t.eq(st.none.avgR, 0);
});

t.test("Timeframe colour rules", () => {
  const R = F.TC_DEFAULT_RULES;
  t.eq(F.tfColorFor(1, R), "#787b86", "1m");
  t.eq(F.tfColorFor(15, R), "#2962ff", "15m");
  t.eq(F.tfColorFor(60, R), "#089981", "1h");
  t.eq(F.tfColorFor(240, R), "#ff9800", "4h");
  t.eq(F.tfColorFor(1440, R), "#f23645", "1D");
  t.eq(F.tfColorFor(10080, R), "#9c27b0", "1W falls to the catch-all rule");
  t.eq(F.tfColorFor(0, R), null, "unknown timeframe");
  t.eq(F.tfColorFor(30, [{ upTo: 15, color: "#1" }]), null, "no rule covers it");
});

t.test("Timeframe colour hook colours new drawings and skips listed tools", () => {
  on.add("betaTfColors");
  const run = (s) => { for (const fn of hooks.created) fn(s); return s; };
  curRes = "240";
  const line = run({ tool: "trendline", color: "#000", fillColor: "#111" });
  t.eq(line.color, "#ff9800"); t.eq(line.fillColor, "#ff9800");
  const lng = run({ tool: "long", color: "#000" });
  t.eq(lng.color, "#000", "Long/Short keep their colours");
  const tpl = run({ tool: "trendline", color: "#000", fromVariant: "tpl:x" });
  t.eq(tpl.color, "#000", "a template keeps its look");
  curRes = "1D";
  t.eq(run({ tool: "hline", color: "#000" }).color, "#f23645");
  on.delete("betaTfColors");
  t.eq(run({ tool: "hline", color: "#000" }).color, "#000", "off = no change");
});

t.test("Checklist hook only marks Long/Short while on", () => {
  const run = (s) => { for (const fn of hooks.created) fn(s); return s; };
  t.eq(run({ tool: "long" }).cklPending, undefined, "off");
  on.add("betaChecklist");
  t.eq(run({ tool: "short" }).cklPending, true);
  t.eq(run({ tool: "trendline" }).cklPending, undefined);
  on.delete("betaChecklist");
});

t.test("Quick style helpers", () => {
  t.eq(F.nextLineStyle("solid"), "dash");
  t.eq(F.nextLineStyle("dash"), "dot");
  t.eq(F.nextLineStyle("dot"), "solid");
  t.eq(F.nextLineStyle(undefined), "dash");
  t.eq(F.stepLineWidth(4, 1), 4); t.eq(F.stepLineWidth(1, -1), 1); t.eq(F.stepLineWidth(undefined, 1), 3);
  t.eq(F.parseToolList(" Long, short ;text ").join("|"), "long|short|text");
  t.eq(hooks.shortcuts.length, 4, "four shortcuts registered");
  t.eq(hooks.panels.length, 3, "three panels registered");
});

t.test("Price formatting by tick size", () => {
  t.eq(F.fmtPriceByTick(1.234567, 0.00001), "1.23457");
  t.eq(F.fmtPriceByTick(2400.123, 0.01), "2400.12");
  t.eq(F.fmtPriceByTick(5000.13, 0.25), "5000.25");
  t.eq(F.fmtPriceByTick(0.000012346, 1e-8), "0.00001235");
  t.eq(F.fmtPriceByTick(101.5, 1), "102");
  t.eq(F.fmtPriceByTick(NaN, 1), "");
});

t.test("Every Beta string has a Vietnamese translation", () => {
  const en = Object.keys(base.I18N.en), vi = new Set(Object.keys(base.I18N.vi));
  const missing = en.filter((k) => !vi.has(k));
  t.eq(missing.length, 0, "missing: " + missing.join(","));
  t.eq(base.I18N.en.ckDefaults.split("|").length, base.I18N.vi.ckDefaults.split("|").length, "same default checklist length");
});
t.done();
