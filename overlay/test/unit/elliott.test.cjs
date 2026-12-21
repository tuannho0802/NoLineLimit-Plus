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
t.test("Wave and pattern labels never sit on candles", () => {
  // tvStub: bar i at x = i*10, high/low = c±3 with c = 100+10·sin(i/6); y = 600-(p-60)*6.
  const bar = (i) => { const c = 100 + 10 * Math.sin(i / 6); return { t: 1.7e9 + i * 3600, h: c + 3, l: c - 3 }; };
  const y = (p) => 600 - (p - 60) * 6;
  const P = (i, price) => ({ x: i * 10, y: y(price), time: bar(i).t, price });
  // Points placed at the candle CLOSE (inside the candles), so a naive label would overlap them.
  const close = (i) => 100 + 10 * Math.sin(i / 6);
  const wave = { tool: "elliott12345", color: "#2962ff", elliottDegree: "minor",
    pts: [P(2, close(2)), P(9, close(9)), P(18, close(18)), P(28, close(28)), P(37, close(37)), P(47, close(47))] };
  H.reset(); o.drawShape(wave, false, false);
  // Label box (stub font: 7 px per character, 16 px * 1.2 tall) must not overlap any candle it spans.
  const overlaps = (tx, above) => {
    const halfW = String(tx.txt).length * 3.5 + 2;
    const top = above ? tx.p[1] - 19.2 : tx.p[1], bottom = above ? tx.p[1] : tx.p[1] + 19.2;
    for (let j = 0; j < 100; j++) {
      if (Math.abs(j * 10 - tx.p[0]) > halfW + 3) continue;
      if (y(bar(j).l) > top && y(bar(j).h) < bottom) return true;
    }
    return false;
  };
  const tx0 = H.get().texts;
  tx0.forEach((tx, k) => {
    const pp = wave.pts, i = k + 1;
    const above = pp[i + 1] ? pp[i].y <= (pp[i - 1].y + pp[i + 1].y) / 2 : pp[i].y <= pp[i - 1].y;
    t.ok(!overlaps(tx, above), `label ${tx.txt} does not overlap a candle`);
  });
  H.reset(); o.drawShape({ ...wave, avoidCandles: false }, false, false);
  t.ok(H.get().texts.some((tx) => { const i = Math.round(tx.p[0] / 10); return tx.p[1] > y(bar(i).h) && tx.p[1] < y(bar(i).l); }), "option off: old placement");
  const abcd = { tool: "abcd", color: "#2962ff", pts: [P(5, close(5)), P(14, close(14)), P(24, close(24)), P(33, close(33))] };
  H.reset(); o.drawShape(abcd, false, false);
  const tx = H.get().texts;
  t.eq(tx.map((x) => x.txt).join(""), "ABCD");
  for (const l of tx) {
    const i = Math.round(l.p[0] / 10);
    t.ok(l.p[1] <= y(bar(i).h) - 1 || l.p[1] >= y(bar(i).l) + 1, `pattern ${l.txt} clear of its candle`);
  }
});

t.test("Labels stay next to their points when the candles are elsewhere (the (ii)/(iv) bug)", () => {
  const y = (p) => 600 - (p - 60) * 6;
  const bar = (i) => 1.7e9 + i * 3600;
  // Wave drawn ABOVE price (candles are 87..113, the wave is 135..160), minuette degree like the report.
  const prices = [135, 160, 145, 158, 140, 159];
  const idx = [10, 20, 28, 36, 44, 52];
  const wave = { tool: "elliott12345", elliottDegree: "minuette", color: "#000",
    pts: idx.map((i, k) => ({ x: i * 10, y: y(prices[k]), time: bar(i), price: prices[k] })) };
  H.reset(); o.drawShape(wave, false, false);
  const tx = H.get().texts;
  t.eq(tx.map((x) => x.txt).join(" "), "(i) (ii) (iii) (iv) (v)", "all five labels drawn");
  for (let k = 0; k < tx.length; k++) {
    const p = wave.pts[k + 1];
    t.ok(Math.abs(tx[k].p[1] - p.y) < 30, `${tx[k].txt} stays next to its point (dy=${(tx[k].p[1] - p.y).toFixed(1)})`);
  }
  // Same wave dropped onto the candles: labels move only as far as needed and stay on the chart.
  const low = { ...wave, pts: wave.pts.map((p, k) => ({ ...p, y: y(prices[k] - 50), price: prices[k] - 50 })) };
  H.reset(); o.drawShape(low, false, false);
  for (const l of H.get().texts) t.ok(l.p[1] >= 0 && l.p[1] <= 600, `${l.txt} still inside the chart`);
});

t.test("Filled zones: drawn in two passes only when candles are under them", () => {
  t.ok(typeof o.drawShapeClearOfCandles === "function");
  const box = { tool: "box", pts: [{ x: 100, y: 100 }, { x: 300, y: 300 }], fillOpacity: 1 };
  H.reset(); o.drawShapeClearOfCandles(box, false, false);
  t.ok(H.get().fills.length > 0, "falls back to a normal draw without a real canvas");
  t.eq(box.fillOpacity, 1, "shape left untouched");
});
t.done();
