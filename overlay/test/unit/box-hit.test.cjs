// Box and Gann box hit testing after the upstream merge (KuroHere/NoLineLimit 29fb62d):
// edges / lines grab the drawing; inside an empty one the chart stays draggable; a box with its
// background on is still grabbed inside (NoLineLimit-Plus behaviour).
const H = require("../audit/harness.cjs");
const { o } = H;
const t = require("./tiny.cjs");

const box = (extra) => Object.assign(o.build("box", [{ x: 100, y: 100 }, { x: 400, y: 300 }]), extra || {});

t.test("box: edges and midline are grabbed", () => {
  const sh = box({ showFill: false });
  t.ok(o.hitTest(sh, 250, 100), "top edge");
  t.ok(o.hitTest(sh, 250, 300), "bottom edge");
  t.ok(o.hitTest(sh, 100, 200), "left edge");
  t.ok(o.hitTest(sh, 400, 200), "right edge");
});

t.test("box without background: inside is not grabbed (chart can be dragged there)", () => {
  const sh = box({ showFill: false, showMidline: false });
  t.ok(!o.hitTest(sh, 250, 160), "inside, away from lines");
  t.ok(!o.hitTest(sh, 600, 500), "outside");
});

t.test("box with background: inside is grabbed as before", () => {
  const sh = box({ showFill: true, fillOpacity: 0.2, showMidline: false });
  t.ok(o.hitTest(sh, 250, 160), "inside a filled box");
  t.ok(!o.hitTest(sh, 600, 500), "outside");
});

t.test("Gann box: lines grabbed, empty cells not", () => {
  const sh = Object.assign(o.build("gannbox", [{ x: 100, y: 100 }, { x: 500, y: 500 }]), { showFill: false });
  t.ok(o.hitTest(sh, 300, 300), "on the diagonal / mid levels");
  t.ok(o.hitTest(sh, 250, 100), "top level line");
  t.ok(!o.hitTest(sh, 140, 430), "inside a cell, off every line");
});

t.done();
