// Long/Short position sizing against hand-computed examples.
const H = require("../audit/harness.cjs");
const F = H.o.fn;
const t = require("./tiny.cjs");
const close = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const mk = (tool, entry, stop, extra) => Object.assign({ tool, pts: [{ price: entry }, { price: stop }], rrRatio: 2 }, extra);

t.test("Symbol spec: tick size from minmov/pricescale, standard contracts", () => {
  const eur = F.buildSymbolSpec("OANDA:EURUSD", { minmov: 1, pricescale: 100000, pointvalue: 1, type: "forex" });
  t.ok(close(eur.tickSize, 0.00001) && eur.contract === 100000, "EURUSD");
  const xau = F.buildSymbolSpec("OANDA:XAUUSD", { minmov: 1, pricescale: 1000, pointvalue: 1, type: "commodity" });
  t.ok(close(xau.tickSize, 0.001) && xau.contract === 100, "XAUUSD 100 oz");
  const es = F.buildSymbolSpec("CME_MINI:ES1!", { minmov: 25, pricescale: 100, pointvalue: 50, type: "futures" });
  t.ok(close(es.tickSize, 0.25) && es.pointValue === 50 && es.contract === 1, "ES futures");
});

t.test("Forex: $10,000, 1% risk, 20 pip stop on EURUSD = 0.5 lot", () => {
  const spec = F.buildSymbolSpec("EURUSD", { minmov: 1, pricescale: 100000, pointvalue: 1, type: "forex" });
  const st = F.computePositionStats(mk("long", 1.1, 1.098, { accountSize: 10000, riskVal: 1 }), spec);
  t.ok(close(st.qty, 0.5), "qty " + st.qty);
  t.ok(close(st.lossAtStop, 100, 1e-3), "loss at stop = $100");
  t.ok(close(st.profitAtTarget, 200, 1e-3), "2R target = $200");
  t.eq(st.stopTicks, 200, "20 pips = 200 ticks of 0.00001");
  t.eq(F.formatQty(st, spec), "0.50 lot");
});

t.test("Gold: $5,000, $50 risk, $5 stop = 0.1 lot (10 oz)", () => {
  const spec = F.buildSymbolSpec("XAUUSD", { minmov: 1, pricescale: 100, pointvalue: 1 });
  const st = F.computePositionStats(mk("short", 2400, 2405, { accountSize: 5000, riskVal: 50, riskType: "USD" }), spec);
  t.ok(close(st.qty, 0.1), "qty " + st.qty);
  t.ok(close(st.target, 2390), "short target below entry");
  t.eq(F.formatQty(st, spec), "0.10 lot (10 oz)");
});

t.test("Futures: point value 50, 4 point stop, $1,000 risk = 5 contracts", () => {
  const spec = F.buildSymbolSpec("ES1!", { minmov: 25, pricescale: 100, pointvalue: 50, type: "futures" });
  const st = F.computePositionStats(mk("long", 5000, 4996, { accountSize: 100000, riskVal: 1000, riskType: "USD" }), spec);
  t.ok(close(st.qty, 5), "qty " + st.qty);
  t.eq(st.stopTicks, 16, "4 points = 16 ticks of 0.25");
});

t.test("Fees are counted inside the risk", () => {
  const spec = F.buildSymbolSpec("EURUSD", { minmov: 1, pricescale: 100000, pointvalue: 1, type: "forex" });
  const st = F.computePositionStats(mk("long", 1.1, 1.098, { accountSize: 10000, riskVal: 1, feePerLot: 7 }), spec);
  t.ok(st.lossAtStop <= 100 + 1e-9, "loss incl. fees never exceeds risk: " + st.lossAtStop);
  t.ok(close(st.qty, 0.48), "rounded down to 0.48 lot: " + st.qty);
});

t.test("Leverage caps the position like TradingView", () => {
  const spec = F.buildSymbolSpec("EURUSD", { minmov: 1, pricescale: 100000, pointvalue: 1, type: "forex" });
  const st = F.computePositionStats(mk("long", 1.1, 1.0999, { accountSize: 1000, riskVal: 10, leverage: 30 }), spec);
  t.ok(st.limitedByLeverage, "flagged");
  t.ok(st.notional <= 1000 * 30 + 1e-6, "notional within account x leverage: " + st.notional);
});

t.test("Manual lot size and tick override", () => {
  const spec = F.buildSymbolSpec("EURUSD", { minmov: 1, pricescale: 100000, pointvalue: 1, type: "forex" });
  const st = F.computePositionStats(mk("long", 1.1, 1.098, { accountSize: 10000, riskVal: 1, lotSizeMode: "manual", lotSize: 1, tickSizeOverride: 0.0001 }), spec);
  t.ok(close(st.qty, 50000), "units when lot size = 1: " + st.qty);
  t.eq(st.stopTicks, 20, "tick override");
});
t.done();
