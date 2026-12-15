// Curve, Disjoint channel and TradingView template import.
const H = require("../audit/harness.cjs");
const { o } = H;
const F = o.fn;
const t = require("./tiny.cjs");
const near = (p, q, tol = 0.5) => Math.hypot(p.x - q.x, p.y - q.y) < tol;

t.test("New Curve: A and B are the ends, 3rd point lies on the curve", () => {
  const sh = o.build("curve", [{ x: 100, y: 300 }, { x: 500, y: 300 }, { x: 300, y: 150 }]);
  t.ok(sh.curveV2 === true, "new curves flagged");
  const g = F.getCurveGeometry(sh, sh.pts);
  t.ok(near(g.p0, sh.pts[0]) && near(g.p2, sh.pts[1]), "ends are A and B");
  const mid = { x: 0.25 * g.p0.x + 0.5 * g.cp.x + 0.25 * g.p2.x, y: 0.25 * g.p0.y + 0.5 * g.cp.y + 0.25 * g.p2.y };
  t.ok(near(mid, sh.pts[2]), "curve passes through bend point");
  t.ok(o.hitTest(sh, 300, 150), "bend point clickable");
});

t.test("Old Curve drawings keep their shape", () => {
  const old = { tool: "curve", pts: [{ x: 100, y: 300 }, { x: 300, y: 100 }, { x: 500, y: 300 }] };
  const g = F.getCurveGeometry(old, old.pts);
  t.ok(near(g.cp, old.pts[1]) && near(g.p2, old.pts[2]), "legacy [A, control, B]");
});

t.test("New Double Curve passes through both bend points", () => {
  const sh = o.build("doublecurve", [{ x: 100, y: 300 }, { x: 700, y: 300 }, { x: 300, y: 150 }, { x: 500, y: 450 }]);
  const g = F.getDoubleCurveGeometry(sh, sh.pts);
  const at = (u) => { const v = 1 - u; return { x: v ** 3 * g.p0.x + 3 * v * v * u * g.p1.x + 3 * v * u * u * g.p2.x + u ** 3 * g.p3.x, y: v ** 3 * g.p0.y + 3 * v * v * u * g.p1.y + 3 * v * u * u * g.p2.y + u ** 3 * g.p3.y }; };
  t.ok(near(at(1 / 3), sh.pts[2]) && near(at(2 / 3), sh.pts[3]), "S-curve through both points");
});

t.test("Curve draft: A->B shows a straight line first", () => {
  const sh = o.build("curve", [{ x: 100, y: 300 }, { x: 500, y: 200 }]);
  o.state.draft = { shape: sh, step: 1 };
  H.reset(); o.drawShape(sh, false, false); o.state.draft = null;
  t.eq(H.get().strokes.length, 1, "single segment");
});

t.test("Disjoint channel: dragging a corner keeps the opposite end fixed", () => {
  const sh = { tool: "disjointchannel" };
  const oa = { x: 100, y: 200 }, ob = { x: 400, y: 100 }, oc = { x: 100, y: 400 };
  const before = F.getChannelGeometry(sh, oa, ob, oc);
  for (const [key, x, y] of [[0, 80, 260], ["p2a", 120, 470], ["p2b", 430, 520]]) {
    const r = F.disjointChannelDrag(key, oa, ob, oc, x, y);
    const g = F.getChannelGeometry(sh, r.a, r.b, r.c);
    const dragged = key === 0 ? r.a : key === "p2a" ? g.p2a : g.p2b;
    t.ok(near(dragged, { x, y }), `${key}: corner follows cursor`);
    if (key === 0 || key === "p2a") t.ok(near(r.b, ob) && near(g.p2b, before.p2b), `${key}: right corners fixed`);
    else t.ok(near(r.a, oa) && near(g.p2a, before.p2a), `${key}: left corners fixed`);
    t.ok(Math.abs((g.p2b.y - g.p2a.y) + (r.b.y - r.a.y)) < 0.5, `${key}: still mirrored`);
  }
});

t.test("TradingView template import: Elliott degree + wave, fib levels", () => {
  const e = F.tvPropsToOverlayProps({ color: "#fff", degree: 8, showWave: false }, "elliott12345");
  t.eq(e.elliottDegree, "minor"); t.eq(e.showWave, false);
  const e2 = F.tvPropsToOverlayProps({ color: "#fff", degree: "Intermediate" }, "elliottabc");
  t.eq(e2.elliottDegree, "intermediate");
  const fc = F.tvPropsToOverlayProps({ color: "#fff", level1: { coeff: 0, color: "#111", visible: true }, level2: { coeff: 0.5, color: "#222", visible: true }, level3: { coeff: 1, visible: false } }, "fibchannel");
  t.eq(JSON.stringify(fc.fibLevels), "[0,0.5]"); t.eq(fc.fibColors["0.5"], "#222");
});
t.done();
