// Timeframe visibility (Visibility tab ranges): resolution parsing and the show/hide rule.
const fs = require("fs");
const path = require("path");
const t = require("./tiny.cjs");

const src = fs.readFileSync(path.join(__dirname, "../../src/core/state.js"), "utf8");
const start = src.indexOf("  const VIS_UNITS = [");
const end = src.indexOf("  function isShapeVisible(");
const iEnd = src.indexOf("\n  }\n", end) + 4;
if (start < 0 || end < 0) throw new Error("visibility code not found");
const code = src.slice(start, iEnd);
const m = new Function(
  "featureHidesShape", "getCurrentResolution",
  code + "\nreturn { VIS_UNITS, parseResolution, normalizeVisRanges, visRangesIsDefault, visRangesAllowRes, isShapeVisible };"
)(() => false, () => "60");

const off = { on: false };
const only = (unit, min, max) => {
  const v = m.normalizeVisRanges(null);
  for (const u of m.VIS_UNITS) v[u.key].on = u.key === unit;
  if (min !== undefined) { v[unit].min = min; v[unit].max = max; }
  return v;
};

t.test("TradingView resolution codes map to units", () => {
  t.eq(JSON.stringify(m.parseResolution("1T")), JSON.stringify({ unit: "ticks", value: 1 }));
  t.eq(JSON.stringify(m.parseResolution("15S")), JSON.stringify({ unit: "seconds", value: 15 }));
  t.eq(JSON.stringify(m.parseResolution("5")), JSON.stringify({ unit: "minutes", value: 5 }));
  t.eq(JSON.stringify(m.parseResolution("60")), JSON.stringify({ unit: "hours", value: 1 }));
  t.eq(JSON.stringify(m.parseResolution("240")), JSON.stringify({ unit: "hours", value: 4 }));
  t.eq(JSON.stringify(m.parseResolution("90")), JSON.stringify({ unit: "minutes", value: 90 }));
  t.eq(JSON.stringify(m.parseResolution("D")), JSON.stringify({ unit: "days", value: 1 }));
  t.eq(JSON.stringify(m.parseResolution("1D")), JSON.stringify({ unit: "days", value: 1 }));
  t.eq(JSON.stringify(m.parseResolution("2W")), JSON.stringify({ unit: "weeks", value: 2 }));
  t.eq(JSON.stringify(m.parseResolution("3M")), JSON.stringify({ unit: "months", value: 3 }));
  t.eq(JSON.stringify(m.parseResolution("100R")), JSON.stringify({ unit: "ranges", value: 100 }));
  t.eq(m.parseResolution(""), null);
  t.eq(m.parseResolution("abc"), null);
});

t.test("defaults: everything shown, normalised and clamped", () => {
  t.eq(m.visRangesIsDefault(null), true);
  t.eq(m.visRangesIsDefault({ hours: { on: true, min: 1, max: 24 } }), true);
  t.eq(m.visRangesIsDefault({ hours: { on: true, min: 2, max: 24 } }), false);
  t.eq(m.visRangesIsDefault({ ticks: off }), false);
  const n = m.normalizeVisRanges({ hours: { on: true, min: 30, max: -4 }, minutes: false });
  t.eq(n.hours.min, 1);
  t.eq(n.hours.max, 24);
  t.eq(n.minutes.on, false);
  t.eq(n.days.max, 366);
});

t.test("hours 1-4 only: shown on 1H-4H, hidden elsewhere", () => {
  const v = only("hours", 1, 4);
  for (const r of ["60", "120", "180", "240"]) t.eq(m.visRangesAllowRes(v, r), true, r);
  for (const r of ["1", "15", "480", "1D", "1W", "1M", "1T", "10S", "100R"]) t.eq(m.visRangesAllowRes(v, r), false, r);
  t.eq(m.visRangesAllowRes(v, ""), true, "unknown resolution: shown");
});

t.test("full range of a unit also covers values past its top", () => {
  const v = only("minutes");
  t.eq(m.visRangesAllowRes(v, "90"), true);
  t.eq(m.visRangesAllowRes(v, "45"), true);
  t.eq(m.visRangesAllowRes(v, "60"), false, "60 counts as 1 hour");
});

t.test("isShapeVisible combines hidden, old interval list and ranges", () => {
  const s = { id: 1, visRanges: only("days", 1, 7) };
  t.eq(m.isShapeVisible(s, "1D"), true);
  t.eq(m.isShapeVisible(s, "60"), false);
  t.eq(m.isShapeVisible({ id: 2 }, "60"), true);
  t.eq(m.isShapeVisible({ id: 3, hidden: true }, "60"), false);
  t.eq(m.isShapeVisible({ id: 4, visAllTimeframes: false, visIntervals: ["60"] }, "60"), true);
  t.eq(m.isShapeVisible({ id: 5, visAllTimeframes: false, visIntervals: ["60"] }, "1D"), false);
  t.eq(m.isShapeVisible({ id: 6 }), true, "no resolution argument uses the chart's");
});

t.done();
