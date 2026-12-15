  // ===== Add-on: trade journal statistics (outcomes of Long/Short drawings) =====
  // Each Long/Short drawing is a trade. Its outcome is evaluated against the chart's bars while
  // its symbol is open, and the result is kept in localStorage so stats cover every symbol.
  // Per-trade options live in shape.jx: { entryType, expiryBars, beAtR, partialAtR, partialPct,
  // timeExitBars, tags[], setup, note, practice, manual:{status,r}, custom:{} }.

  const TRADES_KEY = "nll_trades_v1";
  const JR_DEFAULTS = {
    sameCandle: "loss", // loss | win | skip  (TP and SL inside one candle)
    entryType: "market", // default for new trades
    expiryBars: 0,
    beAtR: 0,
    partialAtR: 0,
    partialPct: 50,
    timeExitBars: 0,
    customFields: "", // comma list, e.g. "Emotion,Mistake"
    weeklyReport: false,
    weeklyDay: 1,
    weeklyTime: "08:00",
    weeklyLastSent: "",
    includePractice: false,
  };
  function jrCfg() {
    return featCfg("journalStats", JR_DEFAULTS);
  }

  let tradeStore = loadJsonLS(TRADES_KEY, {});
  function saveTrades() {
    saveJsonLS(TRADES_KEY, tradeStore);
  }

  /**
   * Pure outcome evaluation.
   * @param {{ side:string, entry:number, stop:number, target:number, entryTime:number,
   *   entryType?:string, expiryBars?:number, beAtR?:number, partialAtR?:number, partialPct?:number,
   *   timeExitBars?:number }} tr_
   * @param {{t:number,o:number,h:number,l:number,c:number}[]} bars  bars in time order
   * @param {{ sameCandle?: string }} opts
   */
  function evaluateTrade(tr_, bars, opts) {
    const long = tr_.side !== "short";
    const risk = Math.abs(tr_.entry - tr_.stop);
    if (!(risk > 0)) return { status: "invalid", r: 0 };
    const sgn = long ? 1 : -1;
    const rOf = (price) => ((price - tr_.entry) * sgn) / risk;
    const after = bars.filter((b) => b.t >= tr_.entryTime);
    if (!after.length) return { status: "pending", r: 0 };
    let fill = -1;
    if ((tr_.entryType || "market") === "market") fill = 0;
    else {
      for (let i = 0; i < after.length; i++) {
        if (tr_.expiryBars > 0 && i >= tr_.expiryBars) return { status: "expired", r: 0, exitTime: after[i].t };
        if (after[i].l <= tr_.entry && after[i].h >= tr_.entry) { fill = i; break; }
      }
      if (fill < 0) return { status: "pending", r: 0 };
    }
    let stop = tr_.stop;
    let remaining = 1;
    let realized = 0;
    let partialDone = false;
    let beDone = false;
    let mfe = 0, mae = 0;
    const same = (opts && opts.sameCandle) || "loss";
    for (let i = fill; i < after.length; i++) {
      const b = after[i];
      const favour = long ? b.h : b.l;
      const adverse = long ? b.l : b.h;
      mfe = Math.max(mfe, rOf(favour));
      mae = Math.min(mae, rOf(adverse));
      const hitStop = long ? b.l <= stop : b.h >= stop;
      const hitTarget = long ? b.h >= tr_.target : b.l <= tr_.target;
      if (hitStop && hitTarget) {
        if (same === "skip") return { status: "ambiguous", r: 0, fillTime: after[fill].t, exitTime: b.t, mfeR: mfe, maeR: mae };
        if (same === "win") return done("win", tr_.target, b);
        return done(beDone && stop === tr_.entry ? "be" : "loss", stop, b);
      }
      if (hitStop) return done(beDone && stop === tr_.entry ? "be" : "loss", stop, b);
      if (hitTarget) return done("win", tr_.target, b);
      if (tr_.partialAtR > 0 && !partialDone && rOf(favour) >= tr_.partialAtR) {
        const part = Math.max(0, Math.min(100, tr_.partialPct || 50)) / 100;
        realized += part * tr_.partialAtR;
        remaining -= part;
        partialDone = true;
      }
      if (tr_.beAtR > 0 && !beDone && rOf(favour) >= tr_.beAtR) {
        stop = tr_.entry;
        beDone = true;
      }
      if (tr_.timeExitBars > 0 && i - fill + 1 >= tr_.timeExitBars) return done("timeexit", b.c, b);
    }
    const last = after[after.length - 1];
    return { status: "open", r: realized + remaining * rOf(last.c), fillTime: after[fill].t, mfeR: mfe, maeR: mae };

    function done(status, price, b) {
      return { status, r: realized + remaining * rOf(price), fillTime: after[fill].t, exitTime: b.t, exitPrice: price, mfeR: mfe, maeR: mae };
    }
  }

  const CLOSED = new Set(["win", "loss", "be", "timeexit"]);

  /** Pure statistics over closed trades. */
  function computeJournalStats(trades) {
    const closed = trades.filter((t) => CLOSED.has(t.status)).sort((a, b) => (a.exitTime || 0) - (b.exitTime || 0));
    const wins = closed.filter((t) => t.r > 0.0001);
    const losses = closed.filter((t) => t.r < -0.0001);
    const sum = (a, k) => a.reduce((s, t) => s + (Number(t[k]) || 0), 0);
    const grossWin = sum(wins, "r");
    const grossLoss = -sum(losses, "r");
    const equity = [];
    let cum = 0, peak = 0, maxDd = 0, cumMoney = 0, peakMoney = 0, maxDdMoney = 0;
    let ws = 0, ls = 0, maxWs = 0, maxLs = 0;
    for (const t of closed) {
      cum += t.r;
      cumMoney += Number(t.pnl) || 0;
      equity.push(cum);
      peak = Math.max(peak, cum);
      maxDd = Math.max(maxDd, peak - cum);
      peakMoney = Math.max(peakMoney, cumMoney);
      maxDdMoney = Math.max(maxDdMoney, peakMoney - cumMoney);
      if (t.r > 0.0001) { ws++; ls = 0; } else if (t.r < -0.0001) { ls++; ws = 0; } else { ws = 0; ls = 0; }
      maxWs = Math.max(maxWs, ws);
      maxLs = Math.max(maxLs, ls);
    }
    const n = closed.length;
    return {
      count: n,
      wins: wins.length,
      losses: losses.length,
      breakeven: n - wins.length - losses.length,
      winRate: n ? wins.length / n : 0,
      avgWinR: wins.length ? grossWin / wins.length : 0,
      avgLossR: losses.length ? -grossLoss / losses.length : 0,
      expectancy: n ? cum / n : 0,
      profitFactor: grossLoss > 0 ? grossWin / grossLoss : (grossWin > 0 ? Infinity : 0),
      totalR: cum,
      totalPnl: cumMoney,
      maxDdR: maxDd,
      maxDdMoney,
      maxWinStreak: maxWs,
      maxLossStreak: maxLs,
      equity,
      open: trades.filter((t) => t.status === "open").length,
      pending: trades.filter((t) => t.status === "pending").length,
    };
  }

  function groupTrades(trades, keyFn) {
    const m = new Map();
    for (const t of trades) {
      const k = keyFn(t);
      if (k == null || k === "") continue;
      for (const kk of Array.isArray(k) ? k : [k]) {
        if (!m.has(kk)) m.set(kk, []);
        m.get(kk).push(t);
      }
    }
    return m;
  }

  // ---- Live evaluation of the current symbol's Long/Short drawings ----
  function tradeFromShape(s, spec) {
    const st = computePositionStats(s, spec, { noCap: true });
    if (!st || !s.pts[0] || s.pts[0].time == null) return null;
    const c = jrCfg();
    const jx = s.jx || {};
    return {
      side: st.isLong ? "long" : "short",
      entry: st.entry, stop: st.stop, target: st.target, rr: st.rr,
      entryTime: s.pts[0].time,
      entryType: jx.entryType || c.entryType,
      expiryBars: jx.expiryBars ?? c.expiryBars,
      beAtR: jx.beAtR ?? c.beAtR,
      partialAtR: jx.partialAtR ?? c.partialAtR,
      partialPct: jx.partialPct ?? c.partialPct,
      timeExitBars: jx.timeExitBars ?? c.timeExitBars,
      riskMoney: st.riskMoney,
    };
  }

  function sessionKeyAt(tSec) {
    const keys = currentSessionKeys(tSec * 1000);
    return keys[0] || "";
  }

  let lastJournalEval = 0;
  function evaluateCurrentTrades(tv, force) {
    const now = Date.now();
    if (!force && now - lastJournalEval < 2000) return;
    lastJournalEval = now;
    const shapes = getShapes().filter((s) => s.tool === "long" || s.tool === "short");
    if (!shapes.length) return;
    let bars;
    try {
      const b = tv.series.bars();
      const minT = Math.min(...shapes.map((s) => (s.pts[0] && s.pts[0].time) || Infinity));
      let from = b.lastIndex() - 20000;
      const idx = timeToBarIndex(tv, minT);
      if (Number.isFinite(idx)) from = Math.max(b.firstIndex(), Math.floor(idx) - 1);
      bars = readBars(tv, Math.max(b.firstIndex(), from), b.lastIndex());
    } catch { return; }
    const spec = getSymbolSpec();
    let changed = false;
    for (const s of shapes) {
      const trd = tradeFromShape(s, spec);
      if (!trd) continue;
      const jx = s.jx || {};
      const cut = featureHooks.practiceCut ? featureHooks.practiceCut(s) : null;
      let res = evaluateTrade(trd, cut != null ? bars.filter((b) => b.t <= cut) : bars, { sameCandle: jrCfg().sameCandle });
      if (jx.manual && jx.manual.status) res = Object.assign({}, res, { status: jx.manual.status, r: Number(jx.manual.r) || 0, manual: true });
      const rec = {
        id: s.id, symbol: state.ticker, side: trd.side, entry: trd.entry, stop: trd.stop, target: trd.target, rr: trd.rr,
        entryTime: trd.entryTime, status: res.status, r: Math.round(res.r * 1000) / 1000, pnl: Math.round(res.r * trd.riskMoney * 100) / 100,
        riskMoney: trd.riskMoney, exitTime: res.exitTime || null, fillTime: res.fillTime || null, mfeR: res.mfeR ?? null, maeR: res.maeR ?? null,
        tags: jx.tags || [], setup: jx.setup || "", note: jx.note || "", practice: !!jx.practice, custom: jx.custom || {},
        session: sessionKeyAt(trd.entryTime), manual: !!res.manual,
      };
      const prev = tradeStore[s.id];
      if (!prev || JSON.stringify(prev) !== JSON.stringify(rec)) { tradeStore[s.id] = rec; changed = true; }
    }
    // Drop records of deleted drawings of this symbol.
    const ids = new Set(shapes.map((s) => String(s.id)));
    for (const [id, r] of Object.entries(tradeStore)) {
      if (r.symbol === state.ticker && !ids.has(String(id))) { delete tradeStore[id]; changed = true; }
    }
    if (changed) saveTrades();
  }

  frameHooks.push((tv) => {
    if (tv && (feat("journalStats") || feat("tradeBoard") || feat("propRisk") || feat("dailyReport") || feat("replayPractice"))) evaluateCurrentTrades(tv, false);
  });

  // ---- Filters ----
  const jrFilter = { from: "", to: "", symbol: "", tag: "", side: "", kind: "real", group: "symbol" };
  function filteredTrades() {
    const f = jrFilter;
    const fromMs = f.from ? new Date(f.from + "T00:00:00").getTime() / 1000 : -Infinity;
    const toMs = f.to ? new Date(f.to + "T23:59:59").getTime() / 1000 : Infinity;
    return Object.values(tradeStore).filter((t) => {
      if (f.kind === "real" && t.practice) return false;
      if (f.kind === "practice" && !t.practice) return false;
      if (t.entryTime < fromMs || t.entryTime > toMs) return false;
      if (f.symbol && t.symbol !== f.symbol) return false;
      if (f.tag && !(t.tags || []).includes(f.tag) && t.setup !== f.tag) return false;
      if (f.side && t.side !== f.side) return false;
      return true;
    });
  }

  const GROUPS = {
    symbol: (t) => t.symbol,
    side: (t) => t.side,
    session: (t) => t.session || "—",
    weekday: (t) => tr("amWeekdayNames").split(",")[new Date(t.entryTime * 1000).getDay()],
    hour: (t) => String(new Date(t.entryTime * 1000).getHours()).padStart(2, "0") + "h",
    setup: (t) => t.setup || "—",
    tag: (t) => (t.tags && t.tags.length ? t.tags : ["—"]),
  };

  // ---- Charts (plain canvas) ----
  function drawEquity(cv, values) {
    const c = cv.getContext("2d");
    const W = cv.width, H = cv.height;
    c.clearRect(0, 0, W, H);
    if (values.length < 2) { c.fillStyle = "#787b86"; c.font = "12px sans-serif"; c.fillText("—", 8, 20); return; }
    const all = [0, ...values];
    const mn = Math.min(...all), mx = Math.max(...all);
    const y = (v) => H - 8 - ((v - mn) / (mx - mn || 1)) * (H - 16);
    c.strokeStyle = "#363a45";
    c.beginPath(); c.moveTo(0, y(0)); c.lineTo(W, y(0)); c.stroke();
    c.strokeStyle = "#2962ff";
    c.lineWidth = 2;
    c.beginPath();
    all.forEach((v, i) => { const x = (i / (all.length - 1)) * (W - 4) + 2; if (i) c.lineTo(x, y(v)); else c.moveTo(x, y(v)); });
    c.stroke();
  }
  function drawHistogram(cv, rs) {
    const c = cv.getContext("2d");
    const W = cv.width, H = cv.height;
    c.clearRect(0, 0, W, H);
    const bins = new Map();
    for (const r of rs) { const k = Math.max(-3, Math.min(5, Math.floor(r * 2) / 2)); bins.set(k, (bins.get(k) || 0) + 1); }
    const keys = []; for (let k = -3; k <= 5; k += 0.5) keys.push(k);
    const mx = Math.max(1, ...bins.values());
    const bw = W / keys.length;
    c.font = "9px sans-serif";
    keys.forEach((k, i) => {
      const v = bins.get(k) || 0;
      const h = (v / mx) * (H - 18);
      c.fillStyle = k < 0 ? "#f23645" : "#089981";
      c.fillRect(i * bw + 1, H - 12 - h, bw - 2, h);
      if (Number.isInteger(k)) { c.fillStyle = "#787b86"; c.fillText(String(k), i * bw + 2, H - 2); }
    });
  }
  function drawHeatmap(cv, trades) {
    const c = cv.getContext("2d");
    const W = cv.width, H = cv.height;
    c.clearRect(0, 0, W, H);
    const cell = new Map();
    for (const t of trades) { const d = new Date(t.entryTime * 1000); const k = d.getDay() * 24 + d.getHours(); const v = cell.get(k) || { s: 0, n: 0 }; v.s += t.r; v.n++; cell.set(k, v); }
    const cw = (W - 24) / 24, ch = (H - 12) / 7;
    const days = tr("amWeekdayNames").split(",");
    c.font = "9px sans-serif";
    for (let d = 0; d < 7; d++) {
      c.fillStyle = "#787b86"; c.fillText(days[d], 0, d * ch + ch * 0.7);
      for (let h = 0; h < 24; h++) {
        const v = cell.get(d * 24 + h);
        if (!v) { c.fillStyle = "#1a1e29"; } else { const a = Math.min(1, Math.abs(v.s / v.n) / 2) * 0.85 + 0.15; c.fillStyle = v.s >= 0 ? `rgba(8,153,129,${a})` : `rgba(242,54,69,${a})`; }
        c.fillRect(24 + h * cw, d * ch, cw - 1, ch - 1);
      }
    }
    for (let h = 0; h < 24; h += 3) { c.fillStyle = "#787b86"; c.fillText(String(h), 24 + h * cw, H - 1); }
  }

  function fmtR(v) {
    return `${v >= 0 ? "+" : ""}${v.toFixed(2)}R`;
  }
  function statsTable(groups) {
    const rows = [];
    for (const [k, list] of groups) {
      const s = computeJournalStats(list);
      if (!s.count) continue;
      rows.push([k, s.count, `${(s.winRate * 100).toFixed(0)}%`, fmtR(s.expectancy), Number.isFinite(s.profitFactor) ? s.profitFactor.toFixed(2) : "∞", fmtR(s.totalR), s.totalPnl.toFixed(2)]);
    }
    rows.sort((a, b) => parseFloat(String(b[5])) - parseFloat(String(a[5])));
    return table([tr("jrGroup"), tr("jrTrades"), tr("jrWin"), tr("jrExp"), "PF", "R", tr("jrPnl")], rows);
  }

  function journalSummaryText(trades, title) {
    const s = computeJournalStats(trades);
    const pf = Number.isFinite(s.profitFactor) ? s.profitFactor.toFixed(2) : "∞";
    return [
      title,
      `${tr("jrTrades")}: ${s.count} (W ${s.wins} / L ${s.losses} / BE ${s.breakeven})`,
      `${tr("jrWin")}: ${(s.winRate * 100).toFixed(1)}% · ${tr("jrExp")}: ${fmtR(s.expectancy)} · PF ${pf}`,
      `${tr("jrTotal")}: ${fmtR(s.totalR)} · ${s.totalPnl.toFixed(2)}`,
      `${tr("jrMaxDd")}: ${s.maxDdR.toFixed(2)}R · ${tr("jrStreaks")}: +${s.maxWinStreak} / -${s.maxLossStreak}`,
    ].join("\n");
  }

  // ---- Weekly Telegram report ----
  function lastNDays(n, includePractice) {
    const since = Date.now() / 1000 - n * 86400;
    return Object.values(tradeStore).filter((t) => (includePractice || !t.practice) && (t.exitTime || t.entryTime) >= since);
  }
  setInterval(() => {
    if (!feat("journalStats")) return;
    const c = jrCfg();
    if (!c.weeklyReport) return;
    const d = new Date();
    const stamp = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    if (d.getDay() !== Number(c.weeklyDay) || c.weeklyLastSent === stamp) return;
    if (d.getHours() * 60 + d.getMinutes() < (hhmmToMin(c.weeklyTime) || 0)) return;
    c.weeklyLastSent = stamp;
    saveFeatCfg();
    sendTelegramText(journalSummaryText(lastNDays(7, c.includePractice), `📒 ${tr("jrWeekly")}`));
  }, 60000);

  // ---- Panel ----
  let jrTab = "stats";
  function renderJournalPanel(body, api) {
    const tabs = el("div", "display:flex;gap:4px;margin-bottom:8px;");
    for (const [k, lbl] of [["stats", tr("jrTabStats")], ["trades", tr("jrTabTrades")], ["settings", tr("amSettings")]]) {
      const b = btn(lbl, () => { jrTab = k; api.refresh(); }, jrTab === k);
      tabs.appendChild(b);
    }
    body.appendChild(tabs);
    if (jrTab === "stats") renderJrStats(body, api);
    else if (jrTab === "trades") renderJrTrades(body, api);
    else renderJrSettings(body, api);
  }

  function renderJrFilters(body, api) {
    const f = jrFilter;
    const date = (v, set) => { const i = document.createElement("input"); i.type = "date"; i.className = "tvd-input"; i.value = v; i.onchange = () => { set(i.value); api.refresh(); }; return i; };
    const symbols = Array.from(new Set(Object.values(tradeStore).map((t) => t.symbol))).sort();
    const tags = Array.from(new Set(Object.values(tradeStore).flatMap((t) => [...(t.tags || []), t.setup].filter(Boolean)))).sort();
    body.appendChild(row(tr("jrRange"), date(f.from, (v) => { f.from = v; }), el("span", "", "→"), date(f.to, (v) => { f.to = v; })));
    body.appendChild(row(tr("jrFilter"),
      selectInput([["", tr("jrAllSymbols")], ...symbols.map((s) => [s, s])], f.symbol, (v) => { f.symbol = v; api.refresh(); }),
      selectInput([["", tr("jrAllTags")], ...tags.map((s) => [s, s])], f.tag, (v) => { f.tag = v; api.refresh(); }),
      selectInput([["", "Long+Short"], ["long", "Long"], ["short", "Short"]], f.side, (v) => { f.side = v; api.refresh(); }),
      selectInput([["real", tr("jrReal")], ["practice", tr("jrPractice")], ["all", tr("jrAll")]], f.kind, (v) => { f.kind = v; api.refresh(); })));
  }

  function renderJrStats(body, api) {
    renderJrFilters(body, api);
    const trades = filteredTrades();
    const s = computeJournalStats(trades);
    const pf = Number.isFinite(s.profitFactor) ? s.profitFactor.toFixed(2) : "∞";
    const kpi = el("div", "display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:8px 0;");
    const box = (label, val, col) => { const b = el("div", "background:#131722;border-radius:6px;padding:6px 8px;"); b.appendChild(el("div", "color:#787b86;font-size:11px;", label)); b.appendChild(el("div", `font-weight:700;font-size:15px;color:${col || "#e0e3eb"};`, val)); return b; };
    kpi.appendChild(box(tr("jrTrades"), `${s.count}`));
    kpi.appendChild(box(tr("jrWin"), `${(s.winRate * 100).toFixed(1)}%`));
    kpi.appendChild(box(tr("jrExp"), fmtR(s.expectancy), s.expectancy >= 0 ? "#089981" : "#f23645"));
    kpi.appendChild(box("Profit factor", pf));
    kpi.appendChild(box(tr("jrTotal"), fmtR(s.totalR), s.totalR >= 0 ? "#089981" : "#f23645"));
    kpi.appendChild(box(tr("jrPnl"), s.totalPnl.toFixed(2), s.totalPnl >= 0 ? "#089981" : "#f23645"));
    kpi.appendChild(box(tr("jrMaxDd"), `${s.maxDdR.toFixed(2)}R`));
    kpi.appendChild(box(tr("jrStreaks"), `+${s.maxWinStreak} / -${s.maxLossStreak}`));
    kpi.appendChild(box(tr("jrAvgWin"), fmtR(s.avgWinR)));
    kpi.appendChild(box(tr("jrAvgLoss"), fmtR(s.avgLossR)));
    kpi.appendChild(box(tr("jrOpen"), `${s.open}`));
    kpi.appendChild(box(tr("jrPending"), `${s.pending}`));
    body.appendChild(kpi);
    const closed = trades.filter((t) => CLOSED.has(t.status));
    body.appendChild(section(tr("jrEquity")));
    const cv1 = document.createElement("canvas"); cv1.width = 520; cv1.height = 120; cv1.style.width = "100%"; body.appendChild(cv1); drawEquity(cv1, s.equity);
    body.appendChild(section(tr("jrHistogram")));
    const cv2 = document.createElement("canvas"); cv2.width = 520; cv2.height = 90; cv2.style.width = "100%"; body.appendChild(cv2); drawHistogram(cv2, closed.map((t) => t.r));
    body.appendChild(section(tr("jrHeatmap")));
    const cv3 = document.createElement("canvas"); cv3.width = 520; cv3.height = 110; cv3.style.width = "100%"; body.appendChild(cv3); drawHeatmap(cv3, closed);
    body.appendChild(section(tr("jrBreakdown")));
    body.appendChild(row("", selectInput(Object.keys(GROUPS).map((k) => [k, tr("jrBy_" + k)]), jrFilter.group, (v) => { jrFilter.group = v; api.refresh(); })));
    body.appendChild(statsTable(groupTrades(trades, GROUPS[jrFilter.group] || GROUPS.symbol)));
    body.appendChild(el("div", "margin-top:8px;"));
    body.appendChild(btn(tr("exportCsv"), () => exportTrades("csv")));
    body.appendChild(btn(tr("exportJson"), () => exportTrades("json")));
    body.appendChild(btn(tr("jrSendReport"), () => sendTelegramText(journalSummaryText(trades, `📒 ${tr("jrReport")}`)).then((r) => showNotice(r.ok ? tr("jrSent") : r.message, r.ok))));
  }

  function exportTrades(kind) {
    const list = filteredTrades();
    if (kind === "json") { downloadText("trades.json", JSON.stringify(list, null, 2), "application/json"); return; }
    const fields = jrCfg().customFields.split(",").map((x) => x.trim()).filter(Boolean);
    const head = ["symbol", "side", "entry_time", "entry", "stop", "target", "rr", "status", "r", "pnl", "risk", "exit_time", "mfe_r", "mae_r", "session", "setup", "tags", "practice", "note", ...fields];
    const iso = (t) => (t ? new Date(t * 1000).toISOString() : "");
    downloadText("trades.csv", toCsv([head, ...list.map((t) => [t.symbol, t.side, iso(t.entryTime), t.entry, t.stop, t.target, t.rr, t.status, t.r, t.pnl, t.riskMoney, iso(t.exitTime), t.mfeR, t.maeR, t.session, t.setup, (t.tags || []).join("|"), t.practice ? 1 : 0, t.note, ...fields.map((f) => (t.custom || {})[f] || "")])]), "text/csv");
  }

  function findShapeById(id) {
    for (const list of Object.values(state.db || {})) {
      if (!Array.isArray(list)) continue;
      const s = list.find((x) => x && String(x.id) === String(id));
      if (s) return s;
    }
    return null;
  }

  let jrEditId = null;
  function renderJrTrades(body, api) {
    renderJrFilters(body, api);
    const trades = filteredTrades().sort((a, b) => b.entryTime - a.entryTime);
    const rows = trades.slice(0, 200).map((t) => {
      const e = btn("✎", () => { jrEditId = t.id; api.refresh(); });
      const col = t.r > 0 ? "#089981" : t.r < 0 ? "#f23645" : "#d1d4dc";
      return [fmtTime(t.entryTime, true), t.symbol, t.side, tr("jrSt_" + t.status) + (t.manual ? "*" : ""), el("span", `color:${col}`, fmtR(t.r)), (t.pnl || 0).toFixed(2), t.setup || (t.tags || []).join(", "), e];
    });
    body.appendChild(rows.length ? table([tr("amColTime"), tr("amColSymbol"), "", tr("amColStatus"), "R", tr("jrPnl"), tr("jrSetup"), ""], rows) : el("div", "color:#787b86;margin-top:8px;", tr("jrNoTrades")));
    const s = jrEditId != null ? findShapeById(jrEditId) : null;
    if (!s) return;
    /** @type {any} */
    const jx = (s.jx = s.jx || {});
    const save = () => { saveDb(); const rec = tradeStore[s.id]; if (rec) { rec.tags = jx.tags || []; rec.setup = jx.setup || ""; rec.note = jx.note || ""; rec.practice = !!jx.practice; rec.custom = jx.custom || {}; saveTrades(); } };
    body.appendChild(section(`${tr("jrEdit")} — ${(tradeStore[s.id] || {}).symbol || ""} ${fmtTime(s.pts[0].time, true)}`));
    body.appendChild(row(tr("jrSetup"), textInput(jx.setup || "", (v) => { jx.setup = v; save(); }, 200)));
    body.appendChild(row(tr("jrTags"), textInput((jx.tags || []).join(", "), (v) => { jx.tags = v.split(",").map((x) => x.trim()).filter(Boolean); save(); }, 240, "A+, FOMO, news")));
    body.appendChild(row(tr("jrNote"), textInput(jx.note || "", (v) => { jx.note = v; save(); }, 300)));
    for (const f of jrCfg().customFields.split(",").map((x) => x.trim()).filter(Boolean)) {
      body.appendChild(row(f, textInput((jx.custom || {})[f] || "", (v) => { jx.custom = Object.assign({}, jx.custom, { [f]: v }); save(); }, 200)));
    }
    body.appendChild(row(tr("jrPracticeFlag"), checkInput(jx.practice, (v) => { jx.practice = v; save(); })));
    body.appendChild(row(tr("jrEntryType"), selectInput([["", tr("jrDefault")], ["market", tr("jrMarket")], ["limit", tr("jrLimit")]], jx.entryType || "", (v) => { jx.entryType = v || undefined; save(); }),
      el("span", "color:#787b86;", tr("jrExpiry")), numInput(jx.expiryBars ?? "", (v) => { jx.expiryBars = v == null ? undefined : v; save(); }, "1", 56)));
    body.appendChild(row(tr("jrManage"), el("span", "color:#787b86;", "BE @R"), numInput(jx.beAtR ?? "", (v) => { jx.beAtR = v == null ? undefined : v; save(); }, "0.1", 56),
      el("span", "color:#787b86;", tr("jrPartial")), numInput(jx.partialAtR ?? "", (v) => { jx.partialAtR = v == null ? undefined : v; save(); }, "0.1", 56), numInput(jx.partialPct ?? "", (v) => { jx.partialPct = v == null ? undefined : v; save(); }, "1", 50), el("span", "", "%")));
    body.appendChild(row(tr("jrTimeExit"), numInput(jx.timeExitBars ?? "", (v) => { jx.timeExitBars = v == null ? undefined : v; save(); }, "1", 56)));
    const m = jx.manual || {};
    body.appendChild(row(tr("jrManual"), selectInput([["", tr("jrAuto")], ["win", tr("jrSt_win")], ["loss", tr("jrSt_loss")], ["be", tr("jrSt_be")], ["timeexit", tr("jrSt_timeexit")]], m.status || "", (v) => { jx.manual = v ? { status: v, r: m.r ?? 0 } : undefined; save(); api.refresh(); }),
      m.status ? numInput(m.r ?? 0, (v) => { jx.manual = { status: m.status, r: v || 0 }; save(); }, "0.1", 70) : null, m.status ? el("span", "", "R") : null));
    body.appendChild(btn(tr("close"), () => { jrEditId = null; api.refresh(); }));
  }

  function renderJrSettings(body, _api) {
    const c = jrCfg();
    const set = (k) => (v) => { c[k] = v; saveFeatCfg(); };
    body.appendChild(row(tr("jrSameCandle"), selectInput([["loss", tr("jrSt_loss")], ["win", tr("jrSt_win")], ["skip", tr("jrSt_ambiguous")]], c.sameCandle, set("sameCandle"))));
    body.appendChild(row(tr("jrEntryType"), selectInput([["market", tr("jrMarket")], ["limit", tr("jrLimit")]], c.entryType, set("entryType")), el("span", "color:#787b86;", tr("jrExpiry")), numInput(c.expiryBars, set("expiryBars"), "1", 56)));
    body.appendChild(row(tr("jrManage"), el("span", "color:#787b86;", "BE @R"), numInput(c.beAtR, set("beAtR"), "0.1", 56), el("span", "color:#787b86;", tr("jrPartial")), numInput(c.partialAtR, set("partialAtR"), "0.1", 56), numInput(c.partialPct, set("partialPct"), "1", 50), el("span", "", "%")));
    body.appendChild(row(tr("jrTimeExit"), numInput(c.timeExitBars, set("timeExitBars"), "1", 56)));
    body.appendChild(row(tr("jrCustomFields"), textInput(c.customFields, set("customFields"), 240, "Emotion,Mistake")));
    body.appendChild(section(tr("jrWeekly")));
    body.appendChild(row(tr("jrWeeklyOn"), checkInput(c.weeklyReport, set("weeklyReport")), selectInput(tr("amWeekdayNames").split(",").map((n, i) => [String(i), n]), String(c.weeklyDay), (v) => set("weeklyDay")(Number(v))), textInput(c.weeklyTime, set("weeklyTime"), 60, "08:00")));
    body.appendChild(row(tr("jrIncludePractice"), checkInput(c.includePractice, set("includePractice"))));
    body.appendChild(el("div", "font-size:11.5px;color:#787b86;margin-top:8px;", tr("jrNoteEval")));
  }

  registerFeaturePanel("journalStats", "journal", "jrTitle", () => openFloatingPanel("journal", tr("jrTitle"), renderJournalPanel, { width: 600 }));
