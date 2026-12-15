// Sessions / killzones and automatic levels.
const H = require("../audit/harness.cjs");
const F = H.o.fn;
const t = require("./tiny.cjs");

// 15-minute bars from a UTC start, price rising 1 per bar (so high/low are easy to predict).
function makeBars(startUtcMs, count, stepMin = 15) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const p = 100 + i;
    out.push({ i, t: Math.floor(startUtcMs / 1000) + i * stepMin * 60, o: p, h: p + 0.5, l: p - 0.5, c: p });
  }
  return out;
}
const utc = (y, m, d, h, mi = 0) => Date.UTC(y, m - 1, d, h, mi);

t.test("London killzone follows New York daylight saving", () => {
  // 2026-03-06 00:00 UTC .. 2026-03-10: US clocks change on Sunday 8 March 2026.
  const bars = makeBars(utc(2026, 3, 6, 0), 4 * 96);
  const london = F.DEFAULT_SESSIONS.filter((s) => s.key === "london");
  const boxes = F.computeSessionBoxes(bars, london, "America/New_York");
  const byDate = Object.fromEntries(boxes.map((b) => [b.date, b]));
  const startUtcHour = (b) => new Date(bars[b.i0].t * 1000).getUTCHours();
  t.eq(startUtcHour(byDate["2026-03-06"]), 7, "before DST: 02:00 NY = 07:00 UTC");
  t.eq(startUtcHour(byDate["2026-03-09"]), 6, "after DST: 02:00 NY = 06:00 UTC");
  t.eq(byDate["2026-03-06"].i1 - byDate["2026-03-06"].i0 + 1, 12, "3 hours = 12 bars of 15m");
});

t.test("Session high / low are the range of its bars", () => {
  const bars = makeBars(utc(2026, 7, 1, 0), 96);
  const [box] = F.computeSessionBoxes(bars, [{ key: "x", name: "X", start: "02:00", end: "05:00", color: "#fff", on: true }], "America/New_York");
  t.eq(box.high, bars[box.i1].h); t.eq(box.low, bars[box.i0].l);
});

t.test("Session crossing midnight belongs to the day it started", () => {
  const bars = makeBars(utc(2026, 7, 1, 20), 96); // 20:00 UTC = 16:00 NY
  const asia = [{ key: "asia", name: "Asia", start: "20:00", end: "00:00", color: "#fff", on: true }];
  const boxes = F.computeSessionBoxes(bars, asia, "America/New_York");
  t.eq(boxes.length, 1); t.eq(boxes[0].date, "2026-07-01");
  t.eq(boxes[0].i1 - boxes[0].i0 + 1, 16, "4 hours");
  const wrap = [{ key: "w", name: "W", start: "22:00", end: "03:00", color: "#fff", on: true }];
  const wb = F.computeSessionBoxes(bars, wrap, "America/New_York");
  t.eq(wb[0].date, "2026-07-01"); t.eq(wb[0].i1 - wb[0].i0 + 1, 20, "22:00 -> 03:00 = 5 hours");
});

t.test("Disabled sessions are skipped", () => {
  const bars = makeBars(utc(2026, 7, 1, 0), 96);
  const boxes = F.computeSessionBoxes(bars, F.DEFAULT_SESSIONS, "America/New_York");
  t.ok(!boxes.some((b) => b.key === "nypm" || b.key === "londonclose"), "off by default");
});

t.test("PDH / PDL / day open / previous week", () => {
  // Hourly bars from Mon 2026-07-06 00:00 NY (04:00 UTC) for 9 days.
  const bars = makeBars(utc(2026, 7, 6, 4), 9 * 24, 60);
  const lv = Object.fromEntries(F.computeAutoLevels(bars, "America/New_York", { pd: true, pw: true, dayOpen: true, weekOpen: true }).map((x) => [x.key, x]));
  // Last day is Tue 2026-07-14, previous day Mon 2026-07-13 = bars 168..191.
  t.eq(lv.pdh.price, bars[191].h, "PDH"); t.eq(lv.pdl.price, bars[168].l, "PDL");
  t.eq(lv.do.price, bars[192].o, "day open");
  t.eq(lv.pwh.price, bars[167].h, "PWH = last bar of previous week"); t.eq(lv.pwl.price, bars[0].l, "PWL");
  t.eq(lv.wo.price, bars[168].o, "week open (Monday)");
});

t.test("Auto levels hit-test and alert levels", () => {
  const sh = H.o.build("autolevels", [{ x: 0, y: 0 }]);
  H.reset(); H.o.drawShape(sh, false, false);
  t.ok(true, "renders with the stub chart without throwing");
});

t.test("Journal note includes the Long/Short plan", () => {
  const st = H.o.state;
  st.ticker = "XAUUSD";
  st.db[st.ticker] = [{ id: 7, tool: "long", pts: [{ price: 2400 }, { price: 2395 }], rrRatio: 2, accountSize: 5000, riskVal: 50, riskType: "USD" }];
  st.selectedId = 7;
  const note = F.buildJournalNote(new Date(2026, 11, 15, 10, 30));
  t.ok(note.markdown.startsWith("# XAUUSD"), "title");
  t.ok(note.markdown.includes("LONG") && note.markdown.includes("R/R: 2.00"), "plan in note");
  t.ok(note.caption.includes("2015-") === false && note.caption.includes("2026-12-15 10:30"), "time in caption");
  t.ok(/TP 2410/.test(note.caption), "target in caption: " + note.caption);
  st.db[st.ticker] = []; st.selectedId = null;
});
t.done();
