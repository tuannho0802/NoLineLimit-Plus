// Path arrow after a double-click, and "Remember last drawing settings".
const H = require("../audit/harness.cjs");
const { o } = H;
const S = o.style;
const t = require("./tiny.cjs");

t.test("Doubled end points are dropped when a Path is finished", () => {
  const pts = [
    { time: 100, price: 10 }, { time: 200, price: 12 }, { time: 300, price: 11 },
    { time: 300, price: 11 }, { time: 300, price: 11.0000001 },
  ];
  const proj = (p) => ({ x: p.time, y: 1000 - p.price * 10 });
  const out = S.cleanPathPoints(pts, proj);
  t.eq(out.length, 3);
  t.eq(out[2].time, 300);
  // Two distinct points closer than 3 px collapse too; real segments stay.
  t.eq(S.cleanPathPoints([{ time: 1, price: 1 }, { time: 2, price: 1 }], (p) => ({ x: p.time, y: 0 })).length, 1);
  t.eq(S.cleanPathPoints([{ time: 1, price: 1 }, { time: 9, price: 1 }], (p) => ({ x: p.time, y: 0 })).length, 2);
});

t.test("Arrow follows the last segment with a length", () => {
  const scr = [{ x: 0, y: 100 }, { x: 50, y: 50 }, { x: 100, y: 100 }, { x: 100, y: 100 }, { x: 100.5, y: 100 }];
  const base = S.pathArrowBase(scr, scr.length - 1, -1);
  t.eq(base.x, 50, "uses the 50,50 point, not the doubled end");
  t.eq(S.pathArrowBase([{ x: 5, y: 5 }, { x: 5, y: 5 }], 1, -1), null, "no direction -> no arrow");
  t.eq(S.pathArrowBase(scr, 0, 1).x, 50);
});

t.test("Remember last drawing settings: only real style edits, only when on", () => {
  const st = o.state;
  st.ticker = "TEST";
  st.db = { TEST: [] };
  st.history = {};
  st.toolPresets = {};
  const shp = { id: 1, tool: "fibo", pts: [{ time: 1, price: 1 }, { time: 2, price: 2 }], color: "#111111", lineWidth: 1, text: "hello", _hitRects: [1] };
  S.getShapes().push(shp);
  st.selectedId = 1;
  st.selectedIds = new Set([1]);

  // Off: nothing is remembered automatically.
  S.pushHistory();
  shp.color = "#ff0000";
  S.saveDb();
  t.eq(st.toolPresets.fibo, undefined, "off by default");

  o.FEATURES.rememberStyle = true;
  // Moving only (no style change) does not touch the defaults.
  S.pushHistory();
  shp.pts[0].price = 5;
  S.saveDb();
  t.eq(st.toolPresets.fibo, undefined, "a move is not a style change");

  S.pushHistory();
  shp.lineWidth = 3;
  S.saveDb();
  t.eq(st.toolPresets.fibo.lineWidth, 3);
  t.eq(st.toolPresets.fibo.color, "#ff0000");
  t.eq(st.toolPresets.fibo.text, undefined, "text is per drawing");
  t.eq(st.toolPresets.fibo.pts, undefined);
  t.eq(st.toolPresets.fibo._hitRects, undefined, "runtime keys are never saved");
  t.eq(st.db.__toolPresets.presets.fibo.lineWidth, 3, "kept with the drawings for the launcher");

  const next = o.build("fibo", [{ time: 3, price: 3 }, { time: 4, price: 4 }]);
  t.eq(next.lineWidth, 3, "next drawing uses the last settings");
  t.eq(next.color, "#ff0000");

  // Variant drawings do not overwrite the defaults.
  const v = { id: 2, tool: "fibo", pts: [], color: "#00ff00", lineWidth: 1, fromVariant: "tpl:x" };
  S.getShapes().push(v);
  st.selectedId = 2;
  st.selectedIds = new Set([2]);
  S.pushHistory();
  v.lineWidth = 7;
  S.saveDb();
  t.eq(st.toolPresets.fibo.lineWidth, 3);

  // A newer copy in the drawings file (other app / browser) is adopted.
  st.db.__toolPresets = { savedAt: Date.now() + 10000, presets: { trend: { color: "#abcdef" } } };
  t.ok(S.adoptDbToolPresets());
  t.eq(st.toolPresets.trend.color, "#abcdef");
  t.eq(st.toolPresets.fibo.lineWidth, 3, "other tools kept");
  o.FEATURES.rememberStyle = false;
});
t.done();
