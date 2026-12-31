// Style settings that used to do nothing on screen: range drawings' colours, bars pattern /
// ghost feed candle colours, comment / price label border, and an unticked Background.
const H = require("../audit/harness.cjs");
const { o } = H;
const t = require("./tiny.cjs");

const draw = (sh) => { H.reset(); o.drawShape(sh, false, false); return H.get(); };
const strokeCols = (g) => new Set(g.strokes.map((s) => String(s.stroke).toLowerCase()).concat(g.strokeColors.map((c) => String(c).toLowerCase())));
const visibleFills = (g, col) => g.fills.filter((f) => String(f.fill).toLowerCase() === col && f.a !== 0).length;
// Harness: y = 600 - (price - 60) * 6, so a lower point (bigger y) has a lower price.
const P = (x, y) => ({ x, y, price: 60 + (600 - y) / 6, time: x });

for (const tool of ["measure", "datepricerange"]) {
  t.test(`${tool}: saved before the fix, it keeps the automatic colour`, () => {
    const down = { id: 1, tool, color: "#2962ff", fillColor: "#2962ff", lineWidth: 2, pts: [P(300, 200), P(500, 400)] };
    t.ok(strokeCols(draw(down)).has("#f23645"), "down range drawn red");
    const up = { id: 2, tool, color: "#9c27b0", pts: [P(300, 400), P(500, 200)] };
    const g = draw(up);
    t.ok(strokeCols(g).has("#2962ff") && !strokeCols(g).has("#9c27b0"), "up range drawn blue, not its stored colour");
  });

  t.test(`${tool}: own colours are drawn once automatic colour is off`, () => {
    const sh = { id: 3, tool, rangeCustomColor: true, color: "#ff9800", lineOpacity: 1, lineWidth: 2, fillColor: "#00ff00", fillOpacity: 0.3, pts: [P(300, 200), P(500, 400)] };
    let g = draw(sh);
    t.ok(strokeCols(g).has("#ff9800"), "line colour");
    t.ok(visibleFills(g, "#00ff00") > 0, "background colour");
    sh.showFill = false;
    g = draw(sh);
    t.eq(visibleFills(g, "#00ff00"), 0, "background off");
  });
}

t.test("range: leaving automatic colour starts from what is shown", () => {
  const sh = { id: 4, tool: "measure", color: "#2962ff", fillColor: "#aaaaaa", pts: [P(300, 200), P(500, 400)] };
  t.ok(o.fn.startRangeCustomStyle(sh), "switched");
  t.eq(sh.color, "#f23645", "line takes the drawn red");
  t.eq(sh.fillColor, "#f23645", "background takes the drawn red");
  t.eq(sh.fillOpacity, 0.2, "same opacity as before");
  t.eq(sh.lineWidth, 1, "same width as before");
  t.ok(!o.fn.startRangeCustomStyle(sh), "only once");
  t.ok(o.fn.rangeShapeStyle({ tool: "measure" }) === null, "no style while automatic");
});

for (const tool of ["barspattern", "ghostfeed"]) {
  t.test(`${tool}: candle colours come from its settings`, () => {
    const pts = tool === "ghostfeed" ? [P(300, 300), P(500, 250), P(700, 320)] : [P(100, 300), P(400, 300)];
    const sh = Object.assign(o.build(tool, pts), { barUpColor: "#111111", barDownColor: "#222222" });
    const g = draw(sh);
    const cols = strokeCols(g);
    t.ok(cols.has("#111111") || cols.has("#222222"), "custom colours used");
    t.ok(!cols.has("#26a69a") && !cols.has("#ef5350"), "defaults not used");
    const def = draw(o.build(tool, pts));
    const dc = strokeCols(def);
    t.ok(dc.has("#26a69a") || dc.has("#ef5350"), "defaults when unset");
  });
}

for (const tool of ["comment", "pricelabel"]) {
  t.test(`${tool}: border only when ticked, in its colour`, () => {
    const sh = Object.assign(o.build(tool, [P(400, 300)]), { color: "#abcdef", text: "Hi" });
    t.ok(!strokeCols(draw(sh)).has("#abcdef"), "no border by default (older labels look the same)");
    sh.showBorder = true;
    t.ok(strokeCols(draw(sh)).has("#abcdef"), "border drawn");
  });
}

for (const tool of ["circle", "ellipse", "triangle", "textnote", "note", "callout", "comment", "pricelabel", "signpost", "pricenote"]) {
  t.test(`${tool}: unticked Background hides the background`, () => {
    const pts = tool === "triangle" ? [P(300, 400), P(560, 220), P(460, 430)] : [P(300, 400), P(560, 220)];
    const sh = Object.assign(o.build(tool, pts), { fillColor: "#123457", fillOpacity: 0.5, showFill: true, text: "T" });
    t.ok(visibleFills(draw(sh), "#123457") > 0, "shown when ticked");
    sh.showFill = false;
    t.eq(visibleFills(draw(sh), "#123457"), 0, "hidden when unticked");
  });
}

t.test("templates saved before 1.0.9 do not repaint arrow marks or ranges", () => {
  const arrow = o.build("arrowdown", [P(400, 300)]);
  o.fn.applyTemplateProps(arrow, { color: "#2962ff", lineWidth: 2 });
  t.eq(arrow.color, "#f23645", "old arrow template keeps the mark red");
  o.fn.applyTemplateProps(arrow, { color: "#00ff00", arrowStyleV2: true, arrowLength: 40 });
  t.eq(arrow.color, "#00ff00", "new arrow template colour applied");
  t.eq(arrow.arrowLength, 40, "new arrow template length applied");
  const range = { id: 9, tool: "measure", rangeCustomColor: true, color: "#ff9800", pts: [P(300, 200), P(500, 400)] };
  o.fn.applyTemplateProps(range, { color: "#2962ff", fillColor: "#2962ff" });
  t.ok(range.rangeCustomColor === false, "old range template brings back the automatic colour");
  const saved = o.fn.extractTemplateProps(Object.assign({}, range, { rangeCustomColor: true }));
  o.fn.applyTemplateProps(range, saved);
  t.ok(range.rangeCustomColor === true, "a template with own colours keeps them");
});

t.done();
