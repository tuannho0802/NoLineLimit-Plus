// Add-ons, phase 2: trade outcomes, journal stats, prop-firm guard, trade board, measure+.
const H = require("../audit/harness.cjs");
const X = H.o.fx;
const F = H.o.fn;
const t = require("./tiny.cjs");

// bars: [o,h,l,c] one minute apart from t=1000
const mk = (arr) => arr.map((b, i) => ({ t: 1000 + i * 60, o: b[0], h: b[1], l: b[2], c: b[3] }));
const L = { side: "long", entry: 100, stop: 90, target: 120, entryTime: 1000 };

t.test("Market long hits target", () => {
  const r = X.evaluateTrade(L, mk([[100, 105, 95, 104], [104, 121, 103, 118]]), {});
  t.eq(r.status, "win"); t.eq(r.r, 2);
});
t.test("Short hits stop", () => {
  const r = X.evaluateTrade({ side: "short", entry: 100, stop: 110, target: 80, entryTime: 1000 }, mk([[100, 111, 99, 108]]), {});
  t.eq(r.status, "loss"); t.eq(r.r, -1);
});
t.test("Same candle TP and SL follows the chosen policy", () => {
  const bars = mk([[100, 125, 85, 100]]);
  t.eq(X.evaluateTrade(L, bars, { sameCandle: "loss" }).status, "loss");
  t.eq(X.evaluateTrade(L, bars, { sameCandle: "win" }).status, "win");
  t.eq(X.evaluateTrade(L, bars, { sameCandle: "skip" }).status, "ambiguous");
});
t.test("Limit entry waits for price and can expire", () => {
  const lim = { ...L, entryType: "limit", expiryBars: 2 };
  t.eq(X.evaluateTrade(lim, mk([[105, 108, 102, 106], [106, 107, 103, 104], [104, 104, 99, 101]]), {}).status, "expired");
  const r = X.evaluateTrade({ ...lim, expiryBars: 0 }, mk([[105, 108, 102, 106], [104, 104, 99, 101], [101, 122, 100, 121]]), {});
  t.eq(r.status, "win"); t.eq(r.fillTime, 1060);
});
t.test("Break-even move and partial take-profit", () => {
  const be = X.evaluateTrade({ ...L, beAtR: 1 }, mk([[100, 111, 99, 110], [110, 110, 99, 99]]), {});
  t.eq(be.status, "be"); t.eq(be.r, 0);
  const pt = X.evaluateTrade({ ...L, partialAtR: 1, partialPct: 50 }, mk([[100, 111, 99, 110], [110, 110, 89, 89]]), {});
  t.eq(pt.status, "loss"); t.eq(pt.r, 0.5 * 1 + 0.5 * -1, "half banked at +1R, half stopped");
});
t.test("Time exit and still-open trades", () => {
  const te = X.evaluateTrade({ ...L, timeExitBars: 2 }, mk([[100, 103, 98, 102], [102, 106, 101, 105]]), {});
  t.eq(te.status, "timeexit"); t.eq(te.r, 0.5);
  const op = X.evaluateTrade(L, mk([[100, 103, 98, 102]]), {});
  t.eq(op.status, "open"); t.eq(op.r, 0.2);
  t.eq(X.evaluateTrade({ ...L, entryTime: 99999 }, mk([[100, 103, 98, 102]]), {}).status, "pending");
});

t.test("Journal statistics", () => {
  const trades = [2, -1, -1, 3, 0, -1].map((r, i) => ({ status: r === 0 ? "be" : r > 0 ? "win" : "loss", r, pnl: r * 100, exitTime: i, symbol: i % 2 ? "A" : "B" }));
  trades.push({ status: "open", r: 1 });
  const s = X.computeJournalStats(trades);
  t.eq(s.count, 6); t.eq(s.wins, 2); t.eq(s.losses, 3); t.eq(s.breakeven, 1);
  t.eq(s.totalR, 2); t.eq(s.profitFactor, 5 / 3);
  t.eq(s.expectancy, 2 / 6);
  t.eq(s.maxDdR, 2, "peak +2 then -1,-1");
  t.eq(s.maxLossStreak, 2); t.eq(s.maxWinStreak, 1);
  t.eq(s.totalPnl, 200); t.eq(s.open, 1);
  const g = X.groupTrades(trades.slice(0, 6), (x) => x.symbol);
  t.eq(g.get("A").length, 3);
});

t.test("Prop status: daily limit, static and trailing drawdown, target, consistency", () => {
  const p = { initial: 100000, dailyLossPct: 5, dailyBase: "dayStart", maxLossPct: 10, ddType: "static", targetPct: 10, maxRiskPct: 1, consistencyPct: 40, capDailyFrac: 0.5, capTotalFrac: 0.25 };
  const st = X.computePropStatus(p, { balance: 103000, dayStart: 105000, peak: 106000, dayPnls: { a: 5000, b: -2000 }, tradingDays: 2 });
  t.eq(st.dailyLimit, 5250); t.eq(st.dailyUsed, 2000); t.eq(st.dailyLeft, 3250);
  t.eq(st.floor, 90000); t.eq(st.totalLeft, 13000);
  t.eq(Math.round(st.targetProgress), 30);
  t.eq(st.consistencyOk, false, "best day is 5000 of 3000 total");
  t.eq(X.propRiskCap(p, st), 1000, "1% of 100k is the smallest cap");
  const tr2 = X.computePropStatus({ ...p, ddType: "trailing" }, { balance: 103000, dayStart: 103000, peak: 106000, dayPnls: {}, tradingDays: 0 });
  t.eq(tr2.floor, 96000);
  const lock = X.computePropStatus({ ...p, ddType: "trailing_lock" }, { balance: 115000, dayStart: 115000, peak: 120000, dayPnls: {}, tradingDays: 0 });
  t.eq(lock.floor, 100000, "trailing stops at the starting balance");
  const hit = X.computePropStatus(p, { balance: 99000, dayStart: 105000, peak: 105000, dayPnls: {}, tradingDays: 0 });
  t.eq(hit.locked, true);
  t.eq(X.computePropStatus({ initial: 0 }, { balance: 1, dayStart: 1, peak: 1, dayPnls: {}, tradingDays: 0 }), null);
});

t.test("Prop day honours the reset time", () => {
  // 2026-07-01 22:00 UTC = 18:00 New York → already the next prop day with a 17:00 reset.
  t.eq(X.propDayKey(Date.UTC(2026, 6, 1, 22) / 1000, "America/New_York", "17:00"), "2026-07-02");
  t.eq(X.propDayKey(Date.UTC(2026, 6, 1, 20) / 1000, "America/New_York", "17:00"), "2026-07-01");
});

t.test("Position sizing respects the prop cap only for live sizing", () => {
  const shape = { tool: "long", pts: [{ price: 100 }, { price: 99 }], accountSize: 10000, riskVal: 2, riskType: "%", rrRatio: 2, leverage: 1000 };
  const spec = F.buildSymbolSpec("TEST", { minmov: 1, pricescale: 100, pointvalue: 1 });
  X.featureHooks.capRisk = () => 50;
  t.eq(F.computePositionStats(shape, spec).riskMoney, 50);
  t.eq(F.computePositionStats(shape, spec).riskCapped, true);
  t.eq(F.computePositionStats(shape, spec, { noCap: true }).riskMoney, 200);
  delete X.featureHooks.capRisk;
});

t.test("Trade board lists active trades across symbols", () => {
  const db = {
    A: [{ id: 1, tool: "long", pts: [{ price: 100, time: 5 }, { price: 90 }], rrRatio: 2 }, { id: 2, tool: "hline", pts: [{ price: 1 }] }],
    B: [{ id: 3, tool: "short", pts: [{ price: 50, time: 6 }, { price: 55 }], rrRatio: 1 }],
  };
  const store = { 1: { status: "open", r: 0.5, riskMoney: 100, pnl: 50 }, 3: { status: "win", r: 1, riskMoney: 10, pnl: 10 } };
  const a = X.buildTradeBoard(db, store, "active");
  t.eq(a.rows.length, 1); t.eq(a.rows[0].target, 120); t.eq(a.totals.openRisk, 100); t.eq(a.totals.openR, 0.5);
  t.eq(X.buildTradeBoard(db, store, "closed").rows[0].target, 45);
  t.eq(X.buildTradeBoard(db, store, "all").rows.length, 2);
});

t.test("Measure+ lines", () => {
  const lines = X.measurePlusLines({ p1: 1.1000, p2: 1.1050, t1: 0, t2: 5400, bars: 6, volume: 2500 }, { tick: 0.00001, pointValue: 1, contract: 100000, isForex: true, atr: 0.0025 },
    { price: true, pct: true, ticks: true, pips: true, perLot: true, atr: true, bars: true, duration: true, volume: true });
  t.eq(lines[0], "+0.00500 (+0.45%) 500 ticks");
  t.eq(lines[1], "50.0 pips · 500.00 / lot · 2.00× ATR");
  t.eq(lines[2], "6 bars · 1h 30m · Vol 2.5K");
  t.eq(X.computeAtr([{ h: 10, l: 9, c: 9.5 }, { h: 11, l: 9, c: 10 }, { h: 10.5, l: 10, c: 10.2 }], 2), 1.25);
});

t.done();
