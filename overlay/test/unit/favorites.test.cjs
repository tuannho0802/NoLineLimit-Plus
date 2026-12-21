// Favourite variants (Elliott degree / template) and TradingView favourite mapping.
const fs = require("fs");
const path = require("path");
const H = require("../audit/harness.cjs");
const { o } = H;
const t = require("./tiny.cjs");

const src = fs.readFileSync(path.join(__dirname, "../../src/core/tv_sync.js"), "utf8");
const mapTvToolId = new Function(src.match(/function mapTvToolId[\s\S]*?\n  }\n/)[0] + ";return mapTvToolId")();

t.test("TradingView favourites keep every Elliott variant apart", () => {
  t.eq(mapTvToolId("Elliott Impulse Wave (12345)"), "elliott12345");
  t.eq(mapTvToolId("Elliott Correction Wave (ABC)"), "elliottabc");
  t.eq(mapTvToolId("Elliott Triangle Wave (ABCDE)"), "elliottabcde");
  t.eq(mapTvToolId("Elliott Double Combo Wave (WXY)"), "elliottwxy");
  t.eq(mapTvToolId("Elliott Triple Combo Wave (WXYXZ)"), "elliottwxyxz");
  t.eq(mapTvToolId("LineToolElliottTriangle"), "elliottabcde");
  t.eq(mapTvToolId("ABCD Pattern"), "abcd");
});

t.test("Degree variant is applied only to its own tool", () => {
  const pts = [{ time: 1, price: 1 }, { time: 2, price: 2 }];
  o.state.activeVariant = { tool: "elliott12345", variant: "deg:minute" };
  t.eq(o.build("elliott12345", pts).elliottDegree, "minute");
  const other = o.build("elliottabc", pts);
  t.ok(other.elliottDegree === undefined || other.elliottDegree !== "minute");
  o.state.activeVariant = null;
  const plain = o.build("elliott12345", pts);
  t.ok(plain.elliottDegree !== "minute");
});
t.done();
