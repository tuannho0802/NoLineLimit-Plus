  // ---- Trading sessions / ICT killzones + automatic levels (pure helpers) ----
  // Times are wall-clock times in an IANA time zone, so daylight-saving changes are handled
  // by Intl (e.g. "America/New_York" moves between UTC-5 and UTC-4 automatically).

  // ICT forex killzones, New York time.
  const DEFAULT_SESSIONS = [
    { key: "asia", name: "Asia", start: "20:00", end: "00:00", color: "#9c27b0", on: true },
    { key: "london", name: "London", start: "02:00", end: "05:00", color: "#2962ff", on: true },
    { key: "nyam", name: "NY AM", start: "07:00", end: "10:00", color: "#089981", on: true },
    { key: "londonclose", name: "London Close", start: "10:00", end: "12:00", color: "#ff9800", on: false },
    { key: "nypm", name: "NY PM", start: "13:30", end: "16:00", color: "#f23645", on: false },
  ];
  const SESSION_TIMEZONES = ["America/New_York", "Europe/London", "Asia/Tokyo", "Asia/Ho_Chi_Minh", "UTC"];

  const tzFormatters = new Map();
  function tzParts(tSec, tz) {
    let f = tzFormatters.get(tz);
    if (!f) {
      try {
        f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" });
      } catch {
        f = new Intl.DateTimeFormat("en-CA", { timeZone: "UTC", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" });
      }
      tzFormatters.set(tz, f);
    }
    const o = {};
    for (const p of f.formatToParts(new Date(tSec * 1000))) o[p.type] = p.value;
    const hour = Number(o.hour) % 24;
    return { date: `${o.year}-${o.month}-${o.day}`, minutes: hour * 60 + Number(o.minute), weekday: o.weekday };
  }

  function hhmmToMin(s) {
    const m = /^(\d{1,2}):?(\d{2})$/.exec(String(s || "").trim());
    if (!m) return null;
    return (Number(m[1]) % 24) * 60 + Number(m[2]);
  }

  function prevDate(dateStr) {
    const d = new Date(dateStr + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() - 1);
    return d.toISOString().slice(0, 10);
  }

  // bars: [{ i, t (unix sec, bar open), h, l, o, c }] in time order.
  // Returns [{ key, name, color, date, i0, i1, high, low, open, close }].
  function computeSessionBoxes(bars, sessions, tz) {
    const active = (sessions || []).filter((s) => s && s.on !== false)
      .map((s) => ({ ...s, s0: hhmmToMin(s.start), s1: hhmmToMin(s.end) }))
      .filter((s) => s.s0 !== null && s.s1 !== null && s.s0 !== s.s1);
    if (!active.length || !bars.length) return [];
    const open = new Map();
    const out = [];
    for (const bar of bars) {
      const { date, minutes } = tzParts(bar.t, tz);
      for (const s of active) {
        const wraps = s.s1 <= s.s0; // e.g. 20:00 -> 00:00 or 22:00 -> 03:00
        let inside;
        let sessDate = date;
        if (!wraps) inside = minutes >= s.s0 && minutes < s.s1;
        else if (minutes >= s.s0) inside = true;
        else if (minutes < s.s1) { inside = true; sessDate = prevDate(date); }
        else inside = false;
        if (!inside) continue;
        const id = s.key + "|" + sessDate;
        let box = open.get(id);
        if (!box) {
          box = { key: s.key, name: s.name, color: s.color, date: sessDate, i0: bar.i, i1: bar.i, high: bar.h, low: bar.l, open: bar.o, close: bar.c };
          open.set(id, box);
          out.push(box);
        } else {
          box.i1 = bar.i;
          if (bar.h > box.high) box.high = bar.h;
          if (bar.l < box.low) box.low = bar.l;
          box.close = bar.c;
        }
      }
    }
    return out;
  }

  // Previous day / week high-low, and today's open, from intraday bars (time zone aware).
  // Returns [{ key, label, price, i0 }] where i0 is the first bar the level applies to.
  function computeAutoLevels(bars, tz, opts) {
    const o = Object.assign({ pd: true, pw: true, dayOpen: true, weekOpen: false }, opts || {});
    if (!bars.length) return [];
    const days = [];
    let cur = null;
    for (const bar of bars) {
      const { date, weekday } = tzParts(bar.t, tz);
      if (!cur || cur.date !== date) {
        cur = { date, weekday, i0: bar.i, i1: bar.i, high: bar.h, low: bar.l, open: bar.o };
        days.push(cur);
      } else {
        cur.i1 = bar.i;
        if (bar.h > cur.high) cur.high = bar.h;
        if (bar.l < cur.low) cur.low = bar.l;
      }
    }
    const out = [];
    const today = days[days.length - 1];
    const yday = days.length >= 2 ? days[days.length - 2] : null;
    if (o.pd && yday) {
      out.push({ key: "pdh", label: "PDH", price: yday.high, i0: yday.i0 });
      out.push({ key: "pdl", label: "PDL", price: yday.low, i0: yday.i0 });
    }
    if (o.dayOpen && today) out.push({ key: "do", label: "Day Open", price: today.open, i0: today.i0 });
    // Weeks start on Monday in the chosen zone (works even when Monday has no bars).
    const WD = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
    const weeks = [];
    for (const d of days) {
      const back = WD[d.weekday] ?? 0;
      const ws = new Date(d.date + "T12:00:00Z");
      ws.setUTCDate(ws.getUTCDate() - back);
      const wk = ws.toISOString().slice(0, 10);
      const w = weeks[weeks.length - 1];
      if (!w || w.key !== wk) {
        weeks.push({ key: wk, i0: d.i0, high: d.high, low: d.low, open: d.open });
      } else {
        if (d.high > w.high) w.high = d.high;
        if (d.low < w.low) w.low = d.low;
      }
    }
    if (o.pw && weeks.length >= 2) {
      const pw = weeks[weeks.length - 2];
      out.push({ key: "pwh", label: "PWH", price: pw.high, i0: pw.i0 });
      out.push({ key: "pwl", label: "PWL", price: pw.low, i0: pw.i0 });
    }
    if (o.weekOpen && weeks.length) out.push({ key: "wo", label: "Week Open", price: weeks[weeks.length - 1].open, i0: weeks[weeks.length - 1].i0 });
    return out;
  }

  function resolutionMinutes(res) {
    const s = String(res || "").toUpperCase();
    if (!s) return 0;
    if (/^\d+$/.test(s)) return Number(s);
    const n = parseInt(s, 10) || 1;
    if (s.endsWith("S")) return n / 60;
    if (s.endsWith("H")) return n * 60;
    if (s.endsWith("D")) return n * 1440;
    if (s.endsWith("W")) return n * 10080;
    if (s.endsWith("M")) return n * 43200;
    return 0;
  }

  // Reads bars [from..to] from the TradingView series (index, time, OHLC).
  function readBars(tv, from, to) {
    const out = [];
    try {
      const bars = tv.series.bars();
      const first = Math.max(from, bars.firstIndex());
      const last = Math.min(to, bars.lastIndex());
      for (let i = first; i <= last; i++) {
        const v = bars.valueAt(i);
        if (!v || typeof v[2] !== "number") continue;
        out.push({ i, t: v[0], o: v[1], h: v[2], l: v[3], c: v[4] });
      }
    } catch {}
    return out;
  }

  // Per-shape caches kept out of the saved drawing data.
  const sessionCalcCache = new WeakMap();
  const sessionHitCache = new WeakMap();

  function autoLevelOptions(shape, resMin) {
    const intraday = resMin === 0 || resMin < 1440;
    const belowWeekly = resMin === 0 || resMin < 10080;
    return {
      pd: intraday && shape.lvPd !== false,
      dayOpen: intraday && shape.lvDayOpen !== false,
      pw: belowWeekly && shape.lvPw !== false,
      weekOpen: belowWeekly && !!shape.lvWeekOpen,
    };
  }

  // Sessions boxes or auto levels for the visible chart, cached until the view / data changes.
  function getSessionToolData(shape, tv, width) {
    const resMin = resolutionMinutes(typeof getCurrentResolution === "function" ? getCurrentResolution() : "");
    const tz = shape.sessTz || "America/New_York";
    let bars;
    try { bars = tv.series.bars(); } catch { return []; }
    const lastIdx = bars.lastIndex();
    const firstIdx = bars.firstIndex();
    let first;
    let last;
    if (shape.tool === "autolevels") {
      const per = resMin > 0 ? Math.ceil((15 * 1440) / resMin) : 3000;
      first = Math.max(firstIdx, lastIdx - Math.min(per, 20000));
      last = lastIdx;
    } else {
      // Pad one day to the left so a session that started off-screen still gets its full range.
      const pad = resMin > 0 ? Math.ceil(1440 / resMin) : 300;
      first = Math.floor(tv.ts.coordinateToFloatIndex(0)) - 2 - pad;
      last = Math.min(lastIdx, Math.ceil(tv.ts.coordinateToFloatIndex(width)) + 2);
      if (last - first > 8000) first = last - 8000;
    }
    const lastBar = bars.valueAt(lastIdx) || [];
    const opts = shape.tool === "autolevels" ? autoLevelOptions(shape, resMin) : null;
    const key = [first, last, lastBar[0], lastBar[2], lastBar[3], tz, resMin, JSON.stringify(shape.sessions || null), JSON.stringify(opts)].join("|");
    const cached = sessionCalcCache.get(shape);
    if (cached && cached.key === key) return cached.data;
    const rows = readBars(tv, first, last);
    const data = shape.tool === "autolevels"
      ? computeAutoLevels(rows, tz, opts)
      : computeSessionBoxes(rows, shape.sessions || DEFAULT_SESSIONS, tz);
    sessionCalcCache.set(shape, { key, data });
    return data;
  }

  // Current auto-level prices (used by alerts); empty until the shape has been drawn once.
  function getAutoLevelsForAlerts(shape) {
    const c = sessionCalcCache.get(shape);
    return c && Array.isArray(c.data) ? c.data : [];
  }
