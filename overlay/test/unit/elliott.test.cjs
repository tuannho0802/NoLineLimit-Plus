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
  t.eq(tx.length, 5, "start point unlabelled, like TradingView");
  t.eq(tx.map((x) => x.txt).join(" "), "1 2 3 4 5");
  t.ok(tx[0].p[1] < 300 && tx[1].p[1] > 450, "placement");
  t.ok(tx.every((x) => x.a === 1), "labels 100% while line is 30%");
});

t.test("Labels follow opacity when the option is on", () => {
  H.reset(); o.drawShape({ ...base, labelsFollowOpacity: true }, false, false);
  t.ok(H.get().texts.every((x) => x.a === 0.3), "labels 30%");
});

t.test("Wave toggle hides lines only", () => {
  H.reset(); o.drawShape({ ...base, showWave: false }, false, false);
  t.eq(H.get().strokes.length, 0); t.eq(H.get().texts.length, 5);
});

t.test("Start label, label colour, size and weight options", () => {
  H.reset(); o.drawShape({ ...base, showStartLabel: true }, false, false);
  const tx = H.get().texts;
  t.eq(tx.length, 6);
  t.ok(tx[0].p[1] > 500, "start point (a low) labelled below");
  H.reset(); o.drawShape({ ...base, labelColor: "#ff0000", labelFontSize: 20, labelBold: true }, false, false);
  const st = H.get().texts[0];
  t.eq(st.fill, "#ff0000");
  t.ok(/^bold 20px/.test(st.font), "bold 20px");
  H.reset(); o.drawShape(base, false, false);
  t.ok(/^16px/.test(H.get().texts[0].font), "regular weight by default");
});

t.test("Path ends with an open arrow; Brush has none", () => {
  const pp = [{ x: 0, y: 300 }, { x: 100, y: 200 }, { x: 200, y: 250 }];
  H.reset(); o.drawShape({ tool: "path", pts: pp, rightEnd: "arrow" }, false, false);
  t.eq(H.get().strokes.length, 4, "2 segments + 2 arrow strokes");
  t.eq(H.get().texts.length, 0, "no wave labels on a path");
  H.reset(); o.drawShape({ tool: "path", pts: pp }, false, false);
  t.eq(H.get().strokes.length, 2, "old paths without the option keep no arrow");
  H.reset(); o.drawShape({ tool: "brush", pts: pp }, false, false);
  t.eq(H.get().strokes.length, 2);
  t.eq(o.build("path", pp).rightEnd, "arrow", "new paths get the arrow");
});

t.test("Parallel channel middle line: toggle and own style", () => {
  const ch = { tool: "channel", pts: [{ x: 100, y: 200 }, { x: 300, y: 150 }, { x: 250, y: 280 }], showFill: false };
  H.reset(); o.drawShape(ch, false, false);
  const withMid = H.get().strokes.length;
  H.reset(); o.drawShape({ ...ch, showMidline: false }, false, false);
  t.eq(H.get().strokes.length, withMid - 1, "middle line hidden");
  H.reset(); o.drawShape({ ...ch, midlineColor: "#00ff00", midlineWidth: 3 }, false, false);
  const mid = H.get().strokes[H.get().strokes.length - 1];
  t.eq(mid.stroke, "#00ff00"); t.eq(mid.w, 3);
});
t.done();
