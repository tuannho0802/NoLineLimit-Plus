// Drawing points across timeframes: the same point must land on the right candle on M15, H1,
// H4 and D1, including sessions that open before midnight and times that don't exist on a TF.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const t = require("./tiny.cjs");

const src = fs.readFileSync(path.join(__dirname, "../../src/core/anchor.js"), "utf8");
const code = src.slice(0, src.indexOf("  function migrateLegacyShapes"));

// Minute bars of a synthetic market, then aggregated to any timeframe (sessionStart lets a "day"
// start at 22:00 UTC like forex).
const T0 = Date.UTC(2026, 11, 14, 0, 0) / 1000; // Mon 00:00 UTC
function minuteSeries(n) {
  const out = [];
  let p = 100;
  for (let i = 0; i < n; i++) {
    const o = p;
    p = p + Math.sin(i / 37) * 0.4 + Math.cos(i / 11) * 0.25;
    const h = Math.max(o, p) + 0.05 + ((i * 7919) % 13) / 100;
    const l = Math.min(o, p) - 0.05 - ((i * 104729) % 11) / 100;
    out.push([T0 + i * 60, +o.toFixed(5), +h.toFixed(5), +l.toFixed(5), +p.toFixed(5)]);
  }
  return out;
}
function aggregate(m1, sec, offset = 0) {
  const map = new Map();
  for (const b of m1) {
    const k = Math.floor((b[0] - offset) / sec) * sec + offset;
    const a = map.get(k);
    if (!a) map.set(k, [k, b[1], b[2], b[3], b[4]]);
    else { a[2] = Math.max(a[2], b[2]); a[3] = Math.min(a[3], b[3]); a[4] = b[4]; }
  }
  return [...map.values()].sort((x, y) => x[0] - y[0]);
}
function makeTv(bars, res) {
  return {
    c: { resolution: () => res },
    series: { bars: () => ({ firstIndex: () => 0, lastIndex: () => bars.length - 1, valueAt: (i) => bars[i] || null }) },
    ts: {
      indexToTimePoint: (i) => (bars[i] ? bars[i][0] : null),
      timePointToIndex: (tm) => { const i = bars.findIndex((b) => b[0] === tm); return i < 0 ? null : i; },
      indexToCoordinate: (i) => i * 10,
      coordinateToFloatIndex: (x) => x / 10,
      barSpacing: () => 10,
    },
    ps: { priceToCoordinate: (p) => 1000 - p * 5, coordinateToPrice: (y) => (1000 - y) / 5 },
    fv: 1,
  };
}
const ctx = { state: {}, window: {}, Math, Number, String, JSON, Object, Array, WeakMap, Map, Set, Infinity, NaN, isFinite, console };
vm.createContext(ctx);
vm.runInContext(code + "\nthis.api={clampTimeToBarIndex,toScreenPt,toChartPt,setTv:(tv)=>{frameTv=tv}};", ctx);
const A = ctx.api;

const m1 = minuteSeries(3 * 24 * 60);
const tfs = { M15: aggregate(m1, 900), H1: aggregate(m1, 3600), H4: aggregate(m1, 14400), D1: aggregate(m1, 86400) };
const RES = { M15: "15", H1: "60", H4: "240", D1: "1D" };
const SEC = { M15: 900, H1: 3600, H4: 14400, D1: 86400 };
const at = (tf) => { const tv = makeTv(tfs[tf], RES[tf]); A.setTv(tv); return tv; };
const barOfX = (x) => Math.round(x / 10);

t.test("A point made on M15 (10:15, inside an H1 bar) shows on the H1 bar of 10:00", () => {
  const tv = at("M15");
  const i15 = tfs.M15.findIndex((b) => b[0] === T0 + 10 * 3600 + 900);
  const b = tfs.M15[i15];
  const pt = A.toChartPt(i15 * 10, tv.ps.priceToCoordinate(b[2]));
  t.eq(pt.time, b[0]); t.eq(pt.anchor, "h");
  at("H1");
  const p = A.toScreenPt(pt);
  t.eq(tfs.H1[barOfX(p.x)][0], T0 + 10 * 3600, "H1 bar 10:00 (before: no index → stuck at the old place)");
  at("D1");
  t.eq(tfs.D1[barOfX(A.toScreenPt(pt).x)][0], T0, "D1 bar of that day");
});

t.test("Highs and lows made on H4/D1 go to the exact lower-TF candle, and back again", () => {
  for (const [hi, lo] of [["H4", "M15"], ["D1", "H1"], ["D1", "M15"], ["H1", "M15"]]) {
    const tv = at(hi);
    for (const k of [2, 5, 9]) {
      const bars = tfs[hi];
      if (!bars[k]) continue;
      for (const [field, f] of [["h", 2], ["l", 3]]) {
        const pt = A.toChartPt(k * 10, tv.ps.priceToCoordinate(bars[k][f]));
        t.eq(pt.anchor, field);
        at(lo);
        const j = barOfX(A.toScreenPt(pt).x);
        const child = tfs[lo][j];
        t.ok(child[0] >= bars[k][0] && child[0] < bars[k][0] + SEC[hi], `${hi}→${lo} ${field}: inside the ${hi} bar`);
        t.eq(child[f], bars[k][f], `${hi}→${lo} ${field}: the candle that made it`);
        at(hi);
        t.eq(barOfX(A.toScreenPt(pt).x), k, `${lo}→${hi} ${field}: back on the same bar`);
      }
    }
  }
});

t.test("Switching TF many times never drifts", () => {
  const tv = at("H1");
  const pt = A.toChartPt(30 * 10, tv.ps.priceToCoordinate(tfs.H1[30][3]));
  const seen = new Set();
  for (let n = 0; n < 20; n++) for (const tf of ["M15", "H4", "D1", "H1"]) { at(tf); seen.add(tf + ":" + A.toScreenPt(pt).x); }
  t.eq(seen.size, 4, "one position per timeframe");
});

t.test("Forex-style day that opens at 22:00 UTC", () => {
  const off = 22 * 3600;
  tfs.D1fx = aggregate(m1, 86400, off);
  tfs.H1fx = aggregate(m1, 3600);
  // Day bar k covers [22:00 prev day, 22:00). Its high may be made between 22:00 and 24:00.
  const day = tfs.D1fx[1];
  const idxHigh = tfs.H1fx.findIndex((b) => b[0] >= day[0] && b[0] < day[0] + 86400 && b[2] === day[2]);
  const tvD = makeTv(tfs.D1fx, "1D"); A.setTv(tvD);
  const pt = A.toChartPt(1 * 10, tvD.ps.priceToCoordinate(day[2]));
  A.setTv(makeTv(tfs.H1fx, "60"));
  t.eq(barOfX(A.toScreenPt(pt).x), idxHigh, "D1 high → the H1 candle that made it");
  // The day's high made at 23:00 UTC (the evening session of the NEXT forex day), on a chart
  // whose day bars are stamped at 00:00: it belongs to the next day bar.
  const spikeMin = m1.findIndex((b) => b[0] === T0 + 23 * 3600 + 600);
  const m1b = m1.map((b) => b.slice());
  m1b[spikeMin][2] = 150;
  const h1b = aggregate(m1b, 3600);
  const stamped = aggregate(m1b, 86400, off).map((b) => [b[0] + 2 * 3600, b[1], b[2], b[3], b[4]]);
  const i23 = h1b.findIndex((b) => b[0] === T0 + 23 * 3600);
  const tvH = makeTv(h1b, "60"); A.setTv(tvH);
  const p2 = A.toChartPt(i23 * 10, tvH.ps.priceToCoordinate(150));
  t.eq(p2.anchor, "h");
  A.setTv(makeTv(stamped, "1D"));
  t.eq(stamped[barOfX(A.toScreenPt(p2).x)][2], 150, "on the day bar whose high it is (the next one)");
  // An ordinary point (not that day's extreme) stays on the bar that contains its time.
  const i10 = h1b.findIndex((b) => b[0] === T0 + 10 * 3600);
  A.setTv(tvH);
  const p3 = A.toChartPt(i10 * 10, tvH.ps.priceToCoordinate(h1b[i10][2]));
  A.setTv(makeTv(stamped, "1D"));
  t.eq(stamped[barOfX(A.toScreenPt(p3).x)][0], T0, "10:00 stays on its own day");
});

t.test("While another timeframe is loading, no stale position from the old TF", () => {
  const tv = at("H1");
  const pt = A.toChartPt(20 * 10, tv.ps.priceToCoordinate(tfs.H1[20][2]));
  A.toScreenPt(pt);
  A.setTv({ ...makeTv([], "240"), series: { bars: () => ({ firstIndex: () => null, lastIndex: () => null, valueAt: () => null }) } });
  t.eq(A.toScreenPt(pt).x, -99999);
});

t.done();
