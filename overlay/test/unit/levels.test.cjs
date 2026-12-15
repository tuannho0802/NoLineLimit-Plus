// Custom Fib/Gann levels drive both rendering and hit-testing.
const H = require("../audit/harness.cjs");
const { o } = H;
const t = require("./tiny.cjs");

t.test("Fib Extension draws the user's levels, not a fixed list", () => {
  const sh = o.build("fibext", [{ x: 300, y: 400 }, { x: 500, y: 200 }, { x: 600, y: 350 }]);
  sh.fibLevels = [0, 3.618];
  H.reset(); o.drawShape(sh, false, false);
  const texts = H.get().texts.map((x) => x.txt);
  t.ok(texts.includes("3.618") && !texts.includes("0.618"), "labels: " + texts.join(","));
  t.ok(o.hitTest(sh, 700, 350 + 3.618 * -200), "custom 3.618 level clickable");
  t.ok(!o.hitTest(sh, 700, 350 + 0.618 * -200), "removed 0.618 level not clickable");
});

t.test("Per-level colors apply", () => {
  const sh = o.build("fibtimeext", [{ x: 300, y: 400 }, { x: 400, y: 200 }, { x: 450, y: 350 }]);
  sh.fibLevels = [1]; sh.fibColors = { 1: "#abcdef" };
  H.reset(); o.drawShape(sh, false, false);
  t.ok(H.get().strokeColors.includes("#abcdef"), "level stroke uses custom color");
});

t.test("All levels switched off does not crash", () => {
  for (const tool of ["fibext", "fibchannel", "fibfan", "fibarcs", "fibcircles", "fibwedge", "fibtimeext", "gannfan"]) {
    const sh = o.build(tool, [{ x: 300, y: 400 }, { x: 500, y: 200 }, { x: 600, y: 350 }]);
    sh.fibLevels = [];
    H.reset(); o.drawShape(sh, false, false);
    o.hitTest(sh, 400, 300);
  }
  t.ok(true, "rendered every tool with zero levels");
});

t.test("Gann Fan labels follow ratios", () => {
  const sh = o.build("gannfan", [{ x: 300, y: 400 }, { x: 500, y: 200 }]);
  sh.fibLevels = [0.5, 2];
  H.reset(); o.drawShape(sh, false, false);
  const texts = H.get().texts.map((x) => x.txt).sort();
  t.eq(texts.join(","), "1/2,2/1");
});
t.done();
