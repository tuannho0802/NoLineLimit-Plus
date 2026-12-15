// Add-ons, phase 3: FVG/OB detection, timeframe rules, layers, setup templates, Binance mapping.
const H = require("../audit/harness.cjs");
const X = H.o.fx;
const t = require("./tiny.cjs");
const mk = (arr) => arr.map((b, i) => ({ i, t: i * 60, o: b[0], h: b[1], l: b[2], c: b[3] }));

t.test("Bullish FVG, its order block, and mitigation", () => {
  const bars = mk([
    [100, 101, 99, 100.5],
    [100.5, 101, 99.5, 99.8], // down candle → order block
    [99.8, 106, 99.7, 105.5], // displacement
    [105.5, 108, 103, 107], // low 103 > high of bar 1 (101) → FVG 101..103
    [107, 109, 106, 108],
  ]);
  const z = X.detectFvgOb(bars, { minAtr: 0, mitigation: "full" });
  const fvg = z.find((x) => x.type === "fvg");
  t.eq(fvg.dir, "bull"); t.eq(fvg.bottom, 101); t.eq(fvg.top, 103); t.eq(fvg.mitigated, false);
  const ob = z.find((x) => x.type === "ob");
  t.eq(ob.i0, 1); t.eq(ob.top, 101); t.eq(ob.bottom, 99.5);
  const filled = X.detectFvgOb(bars.concat(mk([[108, 108, 100.5, 101]]).map((b) => ({ ...b, i: 5, t: 300 }))), { minAtr: 0, mitigation: "full", obShow: false });
  t.eq(filled[0].mitigated, true); t.eq(filled[0].i1, 5);
  const touch = X.detectFvgOb(bars.concat([{ i: 5, t: 300, o: 107, h: 107, l: 102.5, c: 104 }]), { minAtr: 0, mitigation: "touch", obShow: false });
  t.eq(touch[0].mitigated, true, "touching the top counts in touch mode");
  const mid = X.detectFvgOb(bars.concat([{ i: 5, t: 300, o: 107, h: 107, l: 102.5, c: 104 }]), { minAtr: 0, mitigation: "mid", obShow: false });
  t.eq(mid[0].mitigated, false, "102.5 has not reached the 102 midpoint");
});

t.test("Bearish FVG and the minimum size filter", () => {
  const bars = mk([[110, 111, 109, 110], [110, 110.5, 104, 104.5], [104.5, 105, 100, 101], [101, 102, 99, 100]]);
  const z = X.detectFvgOb(bars, { minAtr: 0, obShow: false });
  const first = z.find((x) => x.i0 === 1);
  t.eq(first.dir, "bear"); t.eq(first.top, 109); t.eq(first.bottom, 105);
  t.eq(z.length, 2, "a second gap between bars 1 and 3");
  t.eq(X.detectFvgOb(bars, { minAtr: 5, obShow: false }).length, 0, "tiny gaps ignored");
});

t.test("Timeframe rules", () => {
  const cfg = { mode: "sameAndLower", dimLower: 0.5 };
  t.eq(X.mtfRule("240", "15", cfg).show, true);
  t.eq(X.mtfRule("240", "15", cfg).alpha, 0.5);
  t.eq(X.mtfRule("15", "240", cfg).show, false);
  t.eq(X.mtfRule("1D", "1D", cfg).alpha, 1);
  t.eq(X.mtfRule("60", "15", { mode: "sameOnly" }).show, false);
  t.eq(X.mtfRule("15", "240", { mode: "all", dimLower: 0.5 }).show, true);
});

t.test("Layers and clean chart", () => {
  const cfg = { layers: [{ id: "main", visible: true }, { id: "htf", visible: false }, { id: "keep", visible: true, keepClean: true }], clean: false, cleanKeepAlerts: true, cleanKeepTools: "long,short" };
  t.eq(X.layerHides({ tool: "hline" }, cfg), false);
  t.eq(X.layerHides({ tool: "hline", layer: "htf" }, cfg), true);
  cfg.clean = true;
  t.eq(X.layerHides({ tool: "hline" }, cfg), true);
  t.eq(X.layerHides({ tool: "long" }, cfg), false);
  t.eq(X.layerHides({ tool: "hline", alert: { enabled: true } }, cfg), false);
  t.eq(X.layerHides({ tool: "hline", layer: "keep" }, cfg), false);
});

t.test("Setup template round trip (bars and % of price)", () => {
  const shapes = [{ id: 1, tool: "long", pts: [{ time: 6000, price: 100 }, { time: 6000, price: 98 }], alert: { enabled: true } },
    { id: 2, tool: "hline", pts: [{ time: 6900, price: 105 }] }];
  const tpl = X.makeSetupTemplate(shapes, { time: 6000, price: 100 }, { resMin: 15, timeMode: "bars", priceMode: "pct" });
  t.eq(tpl[0].id, undefined); t.eq(tpl[0].alert, undefined);
  t.eq(tpl[1].pts[0].dt, 1, "900 s = 1 bar of 15 m");
  const placed = X.placeSetupTemplate(tpl, { time: 100000, price: 200 }, { resMin: 60, timeMode: "bars", priceMode: "pct" });
  t.eq(placed[1].pts[0].time, 103600, "1 bar of 1 h");
  t.eq(placed[0].pts[1].price, 196); t.eq(placed[1].pts[0].price, 210);
  const abs = X.placeSetupTemplate(X.makeSetupTemplate(shapes, { time: 6000, price: 100 }, { resMin: 15, timeMode: "time", priceMode: "abs" }), { time: 0, price: 50 }, { resMin: 60, timeMode: "time", priceMode: "abs" });
  t.eq(abs[1].pts[0].time, 900); t.eq(abs[1].pts[0].price, 55);
});

t.test("Binance symbol mapping", () => {
  t.eq(JSON.stringify(X.binanceSymbolFor("BINANCE:BTCUSDT", true)), '{"market":"spot","symbol":"BTCUSDT"}');
  t.eq(JSON.stringify(X.binanceSymbolFor("BINANCE:ETHUSDT.P", true)), '{"market":"futures","symbol":"ETHUSDT"}');
  t.eq(X.binanceSymbolFor("OANDA:XAUUSD", true), null);
  t.eq(X.binanceSymbolFor("BYBIT:BTCUSDT", true), null);
  t.eq(X.binanceSymbolFor("SOLUSDT", true).symbol, "SOLUSDT");
  t.eq(X.binanceSymbolFor("SOLUSDT", false), null);
  t.eq(X.binanceSymbolFor("EURUSD", true), null);
});

t.test("Daily report text", () => {
  const txt = X.buildDailyReport(Date.UTC(2026, 6, 1, 20));
  t.ok(txt.split("\n")[0].includes("2026-07-0"), "dated title");
  t.ok(txt.includes("W 0 / L 0"), "journal line");
});

t.done();
