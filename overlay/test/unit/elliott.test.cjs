// Elliott wave labels, placement and opacity options.
const H = require("../audit/harness.cjs");
const { o } = H;
const F = o.fn;
const t = require("./tiny.cjs");

t.test("Degree labels", () => {
  const L = (tool, d) => F.getElliottLabels(tool, d).join(" ");
  t.eq(L("elliott12345", "minor"), "0 1 2 3 4 5");
  t.eq(L("elliott12345", undefined), "(0) (1) (2) (3) (4) (5)");
  t.eq(L("elliott12345", "primary"), "((0)) ((1)) ((2)) ((3)) ((4)) ((5))");
  t.eq(L("elliott12345", "cycle"), "0 I II III IV V");
  t.eq(L("elliottwxy", "minute"), "((0)) ((w)) ((x)) ((y))");
});

const pts = [{ x: 0, y: 500 }, { x: 100, y: 300 }, { x: 200, y: 450 }, { x: 300, y: 100 }, { x: 400, y: 250 }, { x: 500, y: 50 }];
const base = { tool: "elliott12345", pts, color: "#fff", lineOpacity: 0.3, elliottDegree: "minor" };

t.test("Labels stay opaque by default, above peaks / below troughs", () => {
  H.reset(); o.drawShape(base, false, false);
  const tx = H.get().texts;
  t.eq(tx.length, 6);
  t.ok(tx[1].p[1] < 300 && tx[2].p[1] > 450, "placement");
  t.ok(tx.every((x) => x.a === 1), "labels 100% while line is 30%");
});

t.test("Labels follow opacity when the option is on", () => {
  H.reset(); o.drawShape({ ...base, labelsFollowOpacity: true }, false, false);
  t.ok(H.get().texts.every((x) => x.a === 0.3), "labels 30%");
});

t.test("Wave toggle hides lines only", () => {
  H.reset(); o.drawShape({ ...base, showWave: false }, false, false);
  t.eq(H.get().strokes.length, 0); t.eq(H.get().texts.length, 6);
});
t.done();
