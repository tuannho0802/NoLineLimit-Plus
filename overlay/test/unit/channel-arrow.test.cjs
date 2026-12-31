// Parallel channel: grabbed only on its two lines unless "Drag from inside" is on.
// Arrow mark up / down: own colour, length and width; marks saved by older versions keep their look.
const H = require("../audit/harness.cjs");
const { o } = H;
const t = require("./tiny.cjs");

const A = { x: 300, y: 400 }, B = { x: 560, y: 220 }, C = { x: 460, y: 430 };
const chan = (tool, extra) => Object.assign(o.build(tool, [{ ...A }, { ...B }, { ...C }]), { showFill: true, fillOpacity: 0.2, showMidline: true }, extra || {});
const mid = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });

for (const tool of ["channel", "flatchannel", "disjointchannel"]) {
  t.test(`${tool}: new drawing is grabbed on both lines only`, () => {
    const sh = chan(tool);
    t.ok(sh.channelDragInside !== true, "option off by default");
    const { p2a, p2b } = o.fn.getChannelGeometry(sh, A, B, C);
    const m1 = mid(A, B), m2 = mid(p2a, p2b);
    t.ok(o.hitTest(sh, m1.x, m1.y), "first line");
    t.ok(o.hitTest(sh, m2.x, m2.y), "second line");
    t.ok(o.hitTest(sh, A.x + 2, A.y + 3), "near the first line");
    const centre = mid(m1, m2);
    t.ok(!o.hitTest(sh, centre.x, centre.y), "middle line / centre is free");
    const q = { x: m1.x + (m2.x - m1.x) * 0.25, y: m1.y + (m2.y - m1.y) * 0.25 };
    t.ok(!o.hitTest(sh, q.x, q.y), "background between the lines is free");
    t.ok(!o.hitTest(sh, 900, 100), "outside");
  });

  t.test(`${tool}: "Drag from inside" on grabs the background and middle line again`, () => {
    const sh = chan(tool, { channelDragInside: true });
    const { p2a, p2b } = o.fn.getChannelGeometry(sh, A, B, C);
    const centre = mid(mid(A, B), mid(p2a, p2b));
    t.ok(o.hitTest(sh, centre.x, centre.y), "centre grabbed");
    t.ok(!o.hitTest(sh, 900, 100), "outside still free");
  });

  t.test(`${tool}: drawing saved before the option loads with it off`, () => {
    const saved = { id: 1, tool, color: "#2962ff", showFill: true, fillOpacity: 0.2, pts: [{ ...A }, { ...B }, { ...C }] };
    const { p2a, p2b } = o.fn.getChannelGeometry(saved, A, B, C);
    const centre = mid(mid(A, B), mid(p2a, p2b));
    t.ok(!o.hitTest(saved, centre.x, centre.y), "inside free");
    t.ok(o.hitTest(saved, mid(A, B).x, mid(A, B).y), "line grabbed");
  });
}

t.test("channel: extended lines are still grabbed when inside is off", () => {
  const sh = chan("channel", { extendRight: true });
  const dx = B.x - A.x, dy = B.y - A.y;
  t.ok(o.hitTest(sh, B.x + dx * 0.5, B.y + dy * 0.5), "extension of the first line");
});

t.test("fib channel keeps its grabbable inside", () => {
  const sh = chan("fibchannel");
  const { p2a, p2b } = o.fn.getChannelGeometry(sh, A, B, C);
  const q = mid(mid(A, B), mid(p2a, p2b));
  t.ok(o.hitTest(sh, q.x, q.y + 7), "inside fib channel");
});

const fillOf = (sh) => {
  H.reset();
  o.drawShape(sh, false, false);
  const f = H.get().fills.filter((x) => x.path && x.path.length);
  return f[f.length - 1];
};
const bbox = (fill) => {
  const xs = fill.path.flatMap((s) => [s[0][0], s[1][0]]), ys = fill.path.flatMap((s) => [s[0][1], s[1][1]]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
};

t.test("arrow marks: new ones start green / red with the default size", () => {
  const up = o.build("arrowup", [{ x: 500, y: 300 }]);
  const dn = o.build("arrowdown", [{ x: 500, y: 300 }]);
  t.eq(up.color, "#089981", "up colour");
  t.eq(dn.color, "#f23645", "down colour");
  t.eq(up.arrowLength, 22, "length");
  t.eq(up.arrowWidth, 14, "width");
  t.ok(up.arrowStyleV2 === true && dn.arrowStyleV2 === true, "marked as new style");
});

t.test("arrow marks: the chosen colour is what gets drawn", () => {
  const sh = Object.assign(o.build("arrowdown", [{ x: 500, y: 300 }]), { color: "#2962ff" });
  t.eq(fillOf(sh).fill, "#2962ff", "fill colour");
  const up = Object.assign(o.build("arrowup", [{ x: 500, y: 300 }]), { color: "#ff9800" });
  t.eq(fillOf(up).fill, "#ff9800", "up fill colour");
});

t.test("arrow marks: default size draws the same outline as before", () => {
  const up = bbox(fillOf(o.build("arrowup", [{ x: 500, y: 300 }])));
  t.eq(up.minY, 290, "tip 10 px above anchor");
  t.eq(up.maxY, 312, "tail 12 px below anchor");
  t.eq(up.minX, 493, "head left");
  t.eq(up.maxX, 507, "head right");
  const dn = bbox(fillOf(o.build("arrowdown", [{ x: 500, y: 300 }])));
  t.eq(dn.minY, 288, "down tail");
  t.eq(dn.maxY, 310, "down tip");
});

t.test("arrow marks: length and width change the drawn size", () => {
  const sh = Object.assign(o.build("arrowup", [{ x: 500, y: 300 }]), { arrowLength: 60, arrowWidth: 40 });
  const bb = bbox(fillOf(sh));
  t.ok(Math.abs(bb.maxY - bb.minY - 60) < 0.01, "height 60");
  t.ok(Math.abs(bb.maxX - bb.minX - 40) < 0.01, "width 40");
  t.ok(o.hitTest(sh, 500, bb.maxY - 1), "tail end of a long arrow is grabbed");
  t.ok(o.hitTest(sh, bb.minX + 1, bb.minY + 60 * 14 / 22 - 1), "head corner grabbed");
  t.ok(!o.hitTest(sh, 600, 300), "empty space next to it is not");
});

t.test("arrow marks: sizes are clamped and bad values fall back to defaults", () => {
  const sh = Object.assign(o.build("arrowup", [{ x: 500, y: 300 }]), { arrowLength: "abc", arrowWidth: 5000 });
  const bb = bbox(fillOf(sh));
  t.ok(Math.abs(bb.maxY - bb.minY - 22) < 0.01, "bad length -> 22");
  t.ok(Math.abs(bb.maxX - bb.minX - 200) < 0.01, "huge width -> 200");
});

t.test("arrow marks saved by an older version keep their look", () => {
  const old = { id: 7, tool: "arrowdown", color: "#2962ff", lineWidth: 2, pts: [{ x: 500, y: 300 }] };
  const f = fillOf(old);
  t.eq(f.fill, "#f23645", "still drawn red");
  t.eq(old.color, "#f23645", "settings now show the drawn colour");
  t.eq(old.arrowLength, 22, "length filled in");
  t.eq(old.arrowWidth, 14, "width filled in");
  t.ok(old.arrowStyleV2 === true, "upgraded once");
  old.color = "#2962ff";
  t.eq(fillOf(old).fill, "#2962ff", "after the upgrade a new colour sticks");
});

t.test("arrow marks: remembered style from an older version does not turn new marks blue", () => {
  const prev = o.state.toolPresets;
  o.state.toolPresets = Object.assign({}, prev, { arrowdown: { color: "#2962ff", lineWidth: 2 } });
  t.eq(o.build("arrowdown", [{ x: 1, y: 1 }]).color, "#f23645", "legacy preset colour ignored");
  o.state.toolPresets = Object.assign({}, prev, { arrowdown: { color: "#ff00ff", arrowStyleV2: true, arrowLength: 40 } });
  const sh = o.build("arrowdown", [{ x: 1, y: 1 }]);
  t.eq(sh.color, "#ff00ff", "new-style preset colour kept");
  t.eq(sh.arrowLength, 40, "preset length kept");
  o.state.toolPresets = prev;
});

t.test("arrow marks imported from TradingView take its arrow colour", () => {
  const p = o.fn.tvPropsToOverlayProps({ arrowColor: "#123456" }, "arrowup");
  t.eq(p && p.color, "#123456", "arrowColor");
  t.ok(p && p.arrowStyleV2 === true, "marked new style");
});

t.done();
