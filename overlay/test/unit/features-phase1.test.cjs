// Add-ons, phase 1: feature flags, alert gates/templates/catch-up, countdown math, shortcut conflicts.
const H = require("../audit/harness.cjs");
const X = H.o.fx;
const t = require("./tiny.cjs");
const utc = (y, m, d, h, mi = 0, s = 0) => Date.UTC(y, m - 1, d, h, mi, s);

t.test("Every add-on is off unless the launcher turned it on", () => {
  t.eq(X.feat("alertsMulti"), false, "off by default");
  t.eq(X.isToolEnabled("autofvg"), false, "add-on tool hidden while off");
  t.eq(X.isToolEnabled("trendline"), true, "normal tools unaffected");
  X.FEATURES.fvgOb = true;
  t.eq(X.isToolEnabled("autofvg"), true, "tool shows once enabled");
  delete X.FEATURES.fvgOb;
});

t.test("Alert gate: expiry, weekdays, sessions, cooldown, max per day, chain, quiet hours", () => {
  const now = utc(2026, 7, 1, 14);
  const ctx = { nowMs: now, firesToday: 0, lastFireMs: 0, sessionKeys: ["nyam"], weekday: 3, minuteOfDay: 600, requiredLastFireMs: 0 };
  t.eq(X.alertGate(null, ctx).allow, true, "no options = allowed");
  t.eq(X.alertGate({ expireAt: now - 1 }, ctx).reason, "expired");
  t.eq(X.alertGate({ weekdays: [1, 2] }, ctx).reason, "weekday");
  t.eq(X.alertGate({ weekdays: [3] }, ctx).allow, true);
  t.eq(X.alertGate({ sessions: ["london"] }, ctx).reason, "session");
  t.eq(X.alertGate({ sessions: ["london", "nyam"] }, ctx).allow, true);
  t.eq(X.alertGate({ cooldownMin: 10 }, { ...ctx, lastFireMs: now - 5 * 60000 }).reason, "cooldown");
  t.eq(X.alertGate({ cooldownMin: 10 }, { ...ctx, lastFireMs: now - 11 * 60000 }).allow, true);
  t.eq(X.alertGate({ maxPerDay: 2 }, { ...ctx, firesToday: 2 }).reason, "maxPerDay");
  t.eq(X.alertGate({ requiresId: 5, requiresWithinMin: 30 }, ctx).reason, "chain", "required alert never fired");
  t.eq(X.alertGate({ requiresId: 5, requiresWithinMin: 30 }, { ...ctx, requiredLastFireMs: now - 10 * 60000 }).allow, true);
  t.eq(X.alertGate({ quietFrom: "09:00", quietTo: "11:00" }, ctx).quiet, true, "10:00 is inside quiet hours");
  t.eq(X.alertGate({ quietFrom: "22:00", quietTo: "06:00" }, ctx).quiet, false, "overnight window");
  t.eq(X.alertGate({ quietFrom: "22:00", quietTo: "06:00" }, { ...ctx, minuteOfDay: 60 }).quiet, true);
});

t.test("Message template fills known variables and keeps unknown ones", () => {
  t.eq(X.formatAlertTemplate("{symbol} hit {level} @ {price} ({tf}) {foo}", { symbol: "XAUUSD", level: "0.618", price: 2400.5, tf: "15" }), "XAUUSD hit 0.618 @ 2400.5 (15) {foo}");
});

t.test("Catch-up finds a crossing in the bars missed while the symbol was closed", () => {
  const shape = { id: 1, tool: "hline", pts: [{ time: 0, price: 105 }], alert: { enabled: true, condition: "crossing" } };
  const bars = [100, 101, 102, 103, 104, 106, 107].map((c, i) => ({ t: 1000 + i * 60, c }));
  const found = X.findMissedAlerts([shape], bars, 1000 + 2 * 60);
  t.eq(found.length, 1, "one crossing");
  t.eq(found[0].price, 106);
  t.eq(X.findMissedAlerts([shape], bars, 1000 + 5 * 60).length, 0, "crossing happened before we left");
  t.eq(X.findMissedAlerts([{ ...shape, alert: { enabled: false } }], bars, 1000).length, 0, "disabled alerts skipped");
});

t.test("Candle countdown: intraday, daily and weekly closes", () => {
  const o = { dayCloseTz: "UTC", dayCloseTime: "00:00" };
  const now = utc(2026, 7, 1, 14, 7, 30); // Wednesday
  t.eq(X.nextCloseMs(now, 15, o), utc(2026, 7, 1, 14, 15), "15m");
  t.eq(X.nextCloseMs(now, 60, o), utc(2026, 7, 1, 15), "1h");
  t.eq(X.nextCloseMs(now, 240, o), utc(2026, 7, 1, 16), "4h");
  t.eq(X.nextCloseMs(now, 1440, o), utc(2026, 7, 2, 0), "1D");
  t.eq(X.nextCloseMs(now, 10080, o), utc(2026, 7, 6, 0), "1W closes Monday 00:00");
  const ny = { dayCloseTz: "America/New_York", dayCloseTime: "17:00" };
  t.eq(X.nextCloseMs(utc(2026, 7, 1, 20, 0, 0), 1440, ny), utc(2026, 7, 1, 21), "forex day closes 17:00 NY (21:00 UTC in summer)");
  t.eq(X.fmtLeft(65000, true), "01:05");
  t.eq(X.fmtLeft(3 * 3600000 + 5000, true), "3:00:05");
});

t.test("Session clock: current session end and next session start", () => {
  const sessions = [{ key: "a", name: "A", start: "02:00", end: "05:00" }, { key: "b", name: "B", start: "07:00", end: "10:00" }];
  const now = utc(2026, 1, 5, 3, 30); // 03:30 UTC
  const r = X.sessionClock(now, sessions, "UTC");
  t.eq(r.current.s.key, "a");
  t.eq(r.current.endsMs, utc(2026, 1, 5, 5));
  t.eq(r.next.s.key, "b");
  t.eq(r.next.startsMs, utc(2026, 1, 5, 7));
});

t.test("Shortcut conflicts: duplicates and TradingView keys", () => {
  const list = [{ id: "a", label: "A", combo: "Alt+H" }, { id: "b", label: "B", combo: "Ctrl+1" }, { id: "c", label: "C", combo: "ctrl+1" }, { id: "d", label: "D", combo: "" }];
  const c = X.shortcutConflicts(list, { "Alt+H": "TV: Horizontal line" });
  t.eq(c.a[0], "TV: Horizontal line");
  t.eq(c.b[0], "C");
  t.eq(c.c[0], "B");
  t.eq(c.d, undefined);
});

t.test("CSV quoting", () => {
  t.eq(X.toCsv([["a", "b,c", 'say "hi"']]), 'a,"b,c","say ""hi"""');
});

t.done();
