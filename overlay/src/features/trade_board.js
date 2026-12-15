  // ===== Add-on: trade board (every Long/Short across all symbols) =====

  const TB_DEFAULTS = { show: "active", sort: "time" }; // show: active | all | closed
  function tbCfg() {
    return featCfg("tradeBoard", TB_DEFAULTS);
  }

  /** Pure: board rows + totals from drawings and evaluated trade records. */
  function buildTradeBoard(db, store, show) {
    const rows = [];
    for (const [ticker, list] of Object.entries(db || {})) {
      if (!Array.isArray(list)) continue;
      for (const s of list) {
        if (!s || (s.tool !== "long" && s.tool !== "short") || !s.pts || !s.pts[1]) continue;
        const rec = store[s.id] || null;
        const status = rec ? rec.status : "unknown";
        const active = status === "open" || status === "pending" || status === "unknown";
        if (show === "active" && !active) continue;
        if (show === "closed" && active) continue;
        const entry = s.pts[0].price, stop = s.pts[1].price, rr = s.rrRatio || 2;
        const isLong = s.tool !== "short";
        const target = isLong ? entry + Math.abs(entry - stop) * rr : entry - Math.abs(entry - stop) * rr;
        rows.push({ id: s.id, ticker, side: isLong ? "long" : "short", entry, stop, target, rr, time: s.pts[0].time, status, r: rec ? rec.r : 0, risk: rec ? rec.riskMoney : null, pnl: rec ? rec.pnl : 0 });
      }
    }
    const open = rows.filter((r) => r.status === "open");
    const totals = {
      count: rows.length,
      open: open.length,
      pending: rows.filter((r) => r.status === "pending" || r.status === "unknown").length,
      openRisk: rows.filter((r) => r.status === "open" || r.status === "pending").reduce((s, r) => s + (r.risk || 0), 0),
      openR: open.reduce((s, r) => s + r.r, 0),
      openPnl: open.reduce((s, r) => s + (r.pnl || 0), 0),
    };
    return { rows, totals };
  }

  function goToSymbol(ticker) {
    try {
      const c = window.TradingViewApi && window.TradingViewApi.activeChart && window.TradingViewApi.activeChart();
      if (c && typeof c.setSymbol === "function") c.setSymbol(ticker);
    } catch {}
  }

  function renderTradeBoard(body, api) {
    const c = tbCfg();
    body.appendChild(row(tr("tbShow"), selectInput([["active", tr("tbActive")], ["closed", tr("tbClosed")], ["all", tr("jrAll")]], c.show, (v) => { c.show = v; saveFeatCfg(); api.refresh(); }),
      selectInput([["time", tr("amColTime")], ["symbol", tr("amColSymbol")], ["r", "R"]], c.sort, (v) => { c.sort = v; saveFeatCfg(); api.refresh(); })));
    const { rows, totals } = buildTradeBoard(state.db, tradeStore, c.show);
    if (c.sort === "symbol") rows.sort((a, b) => a.ticker.localeCompare(b.ticker));
    else if (c.sort === "r") rows.sort((a, b) => b.r - a.r);
    else rows.sort((a, b) => (b.time || 0) - (a.time || 0));
    const kpi = el("div", "display:flex;gap:14px;margin:6px 0 8px;flex-wrap:wrap;");
    const k = (l, v, col) => { const d = el("div", ""); d.appendChild(el("span", "color:#787b86;", l + " ")); d.appendChild(el("b", col ? `color:${col}` : "", v)); return d; };
    kpi.appendChild(k(tr("jrOpen"), String(totals.open)));
    kpi.appendChild(k(tr("jrPending"), String(totals.pending)));
    kpi.appendChild(k(tr("tbOpenRisk"), totals.openRisk.toFixed(2)));
    kpi.appendChild(k(tr("tbOpenR"), fmtR(totals.openR), totals.openR >= 0 ? "#089981" : "#f23645"));
    kpi.appendChild(k(tr("jrPnl"), totals.openPnl.toFixed(2), totals.openPnl >= 0 ? "#089981" : "#f23645"));
    body.appendChild(kpi);
    const d = (v) => (Math.abs(v) >= 100 ? v.toFixed(2) : v.toPrecision(6));
    const out = rows.map((r) => {
      const go = btn(r.ticker === state.ticker ? "◎" : "→", () => {
        if (r.ticker !== state.ticker) goToSymbol(r.ticker);
        else { state.selectedId = r.id; state.selectedIds.clear(); refreshStatus(); }
      });
      go.title = r.ticker === state.ticker ? tr("tbSelect") : tr("tbGo");
      const col = r.r > 0 ? "#089981" : r.r < 0 ? "#f23645" : "#d1d4dc";
      return [r.ticker, el("span", `color:${r.side === "long" ? "#089981" : "#f23645"}`, r.side === "long" ? "Long" : "Short"), d(r.entry), d(r.stop), d(r.target), r.rr.toFixed(2), tr("jrSt_" + r.status), el("span", `color:${col}`, fmtR(r.r)), r.risk != null ? r.risk.toFixed(2) : "—", go];
    });
    body.appendChild(out.length ? table([tr("amColSymbol"), "", "Entry", "SL", "TP", "R/R", tr("amColStatus"), "R", tr("tbRisk"), ""], out) : el("div", "color:#787b86;", tr("tbEmpty")));
    body.appendChild(el("div", "font-size:11.5px;color:#787b86;margin-top:8px;", tr("tbNote")));
  }

  registerFeaturePanel("tradeBoard", "board", "tbTitle", () => openFloatingPanel("board", tr("tbTitle"), renderTradeBoard, { width: 640, live: 2000 }));
