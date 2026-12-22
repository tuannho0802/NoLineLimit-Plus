// TradingView-style Measure (ruler) label and drawing.
const H = require("../audit/harness.cjs");
const { o } = H;
const R = o.ruler;
const t = require("./tiny.cjs");

const VI = { bars: "thanh", vol: "Khối lượng", d: "n", h: "g", m: "p" };
const EN = { bars: "bars", vol: "Vol", d: "d", h: "h", m: "m" };
const ALL = { price: true, time: true, volume: true };

t.test("Label matches TradingView (gold, measuring down and left)", () => {
  const p1 = 3829.4;
  const m = { p1, p2: p1 - 57.824, bars: -171, dt: -(9 * 86400 + 14 * 3600), volume: 7.54e6 };
  const lines = R.rulerLabelLines(m, { tickSize: 0.001, minmove2: 10 }, ALL, VI);
  t.eq(lines[0], "\u221257.824 (\u22121.51%) \u22125,782.4");
  t.eq(lines[1], "\u2212171 thanh, \u22129n 14g");
  t.eq(lines[2], "Khối lượng 7.54M");
});

t.test("Up move, stock ticks, English units", () => {
  const m = { p1: 100, p2: 101.23, bars: 34, dt: 34 * 3600 + 300, volume: 1520 };
  const lines = R.rulerLabelLines(m, { tickSize: 0.01, minmove2: 0 }, ALL, EN);
  t.eq(lines[0], "1.23 (1.23%) 123");
  t.eq(lines[1], "34 bars, 1d 10h");
  t.eq(lines[2], "Vol 1.52K");
  t.eq(R.fmtDuration(65 * 60, EN), "1h 5m");
  t.eq(R.fmtDuration(300, EN), "5m");
});

t.test("Price range shows only the price line; no volume line without volume", () => {
  const m = { p1: 10, p2: 9, bars: 5, dt: 3600, volume: null };
  t.eq(R.rulerLabelLines(m, { tickSize: 0.01 }, { price: true, time: false, volume: false }, EN).length, 1);
  t.eq(R.rulerLabelLines(m, { tickSize: 0.01 }, ALL, EN).length, 2);
});

t.test("Box: fill, two arrows, label under the box when measuring down", () => {
  H.reset();
  R.drawMeasureBox(o.ctx, { x: 700, y: 100 }, { x: 100, y: 250 }, "ruler", ["a", "b", "c"]);
  const g = H.get();
  t.ok(g.fills.length >= 2, "box fill + label background");
  t.ok(g.texts.length === 3, "three label lines");
  t.ok(g.strokes.length >= 4, "two lines + two arrow heads");
});

t.done();
