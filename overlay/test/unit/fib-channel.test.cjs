// Fib retracement handles/hit-test and parallel channel geometry.
const H = require("../audit/harness.cjs");
const { o } = H;
const F = o.fn;
const t = require("./tiny.cjs");
o.state.config.fibLevels = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618];

t.test("Fib retracement uses 2 anchor handles, not 8 box handles", () => {
  const fib = { tool: "fibo", pts: [{ x: 100, y: 400 }, { x: 300, y: 200 }] };
  t.ok(F.hitTestBoxHandle(fib, 100, 200) === null, "no box handles");
  t.ok(o.hitTestPoint(fib, 100, 400) === 0 && o.hitTestPoint(fib, 300, 200) === 1, "anchors at A and B");
});

t.test("Fib retracement hit-test covers extension levels", () => {
  const fib = { tool: "fibo", pts: [{ x: 100, y: 400 }, { x: 300, y: 200 }] };
  t.ok(o.hitTest(fib, 200, 523.6), "1.618 level");
  t.ok(!o.hitTest(fib, 200, 560), "empty space below");
  t.ok(o.hitTest(fib, 200, 300), "body");
  const ext = { ...fib, extendRight: true };
  t.ok(o.hitTest(ext, 900, 300), "extended level");
  t.ok(!o.hitTest(ext, 900, 262), "gap between extended levels");
  t.ok(F.shapeIntersectsBox(fib, 150, 160, 510, 530), "box select reaches 1.618");
});

t.test("Parallel channel width is constant", () => {
  const ch = { tool: "channel", pts: [{ x: 100, y: 200 }, { x: 300, y: 150 }, { x: 250, y: 280 }] };
  const off = F.getChannelOffset(ch, ...ch.pts);
  const g = F.getChannelGeometry(ch, ...ch.pts);
  t.ok(Math.abs(g.p2b.y - ch.pts[1].y - off) < 1e-9 && Math.abs(g.p2a.y - ch.pts[0].y - off) < 1e-9, "offset equal at both ends");
});

t.test("Channel extended part clickable only when extended", () => {
  const ch = { tool: "channel", pts: [{ x: 100, y: 200 }, { x: 300, y: 150 }, { x: 250, y: 280 }] };
  const y = 200 + (-50 / 200) * 700;
  t.ok(o.hitTest({ ...ch, extendRight: true }, 800, y) && !o.hitTest(ch, 800, y), "extendRight");
});

t.test("3-point tools draft A->B as a single line", () => {
  for (const tool of ["channel", "fibchannel", "pitchfork", "fibext", "triangle", "doublecurve"]) {
    const sh = { tool, pts: [{ x: 100, y: 100 }, { x: 300, y: 300 }] };
    o.state.draft = { shape: sh, step: 1 };
    H.reset(); o.drawShape(sh, false, false);
    t.eq(H.get().strokes.length, 1, tool);
  }
  o.state.draft = null;
});
t.done();
