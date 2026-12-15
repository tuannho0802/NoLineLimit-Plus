  // ===== Add-on: background prices for alerts on crypto symbols (Binance public API) =====
  // Only symbols that map to Binance (BINANCE:XXX, or a bare crypto pair) are covered. Other
  // markets (forex, gold, indices, stocks) still need their chart open.

  const BG_DEFAULTS = { intervalSec: 15, includeBare: true };
  function bgCfg() {
    return featCfg("backgroundPrices", BG_DEFAULTS);
  }

  /** Pure: TradingView ticker → { market:"spot"|"futures", symbol } or null. */
  function binanceSymbolFor(ticker, includeBare) {
    const t = String(ticker || "").toUpperCase().trim();
    let ex = "", sym = t;
    if (t.includes(":")) [ex, sym] = t.split(":");
    let market = "spot";
    if (/\.P$/.test(sym)) { market = "futures"; sym = sym.slice(0, -2); }
    if (/PERP$/.test(sym)) { market = "futures"; sym = sym.slice(0, -4); }
    if (!/^[A-Z0-9]{5,20}$/.test(sym)) return null;
    const quote = /(USDT|USDC|FDUSD|BUSD|BTC|ETH|BNB|TRY|EUR)$/.test(sym);
    if (!quote) return null;
    if (ex) return ex === "BINANCE" ? { market, symbol: sym } : null;
    return includeBare ? { market, symbol: sym } : null;
  }

  featureHooks.bgCovers = (ticker) => !!binanceSymbolFor(ticker, bgCfg().includeBare) && ticker !== state.ticker;

  const bgRuntime = new Map(); // shape id → { prev, prevInside }
  let bgBusy = false;
  let bgLast = 0;
  let bgStatus = { at: 0, ok: true, message: "", count: 0 };

  function bgWatchList() {
    const out = [];
    for (const [ticker, list] of Object.entries(state.db || {})) {
      if (ticker === state.ticker || !Array.isArray(list)) continue;
      const m = binanceSymbolFor(ticker, bgCfg().includeBare);
      if (!m) continue;
      for (const s of list) if (s && s.alert && s.alert.enabled && isAlertSupportedTool(s.tool) && s.tool !== "autolevels" && s.tool !== "autofvg") out.push({ ticker, m, s });
    }
    return out;
  }

  function fireInBackground(ticker, s, price, detail) {
    const saved = state.ticker;
    const savedPhoto = s.alert.x && s.alert.x.telegramPhoto;
    if (savedPhoto) s.alert.x.telegramPhoto = false; // the screenshot would show another chart
    try {
      state.ticker = ticker;
      fireShapeAlert(s, price, -1, Date.now(), detail ? `${detail} · ${tr("amStBackground")}` : tr("amStBackground"));
    } finally {
      state.ticker = saved;
      if (savedPhoto) s.alert.x.telegramPhoto = true;
    }
  }

  async function bgPoll() {
    if (!feat("backgroundPrices") || bgBusy) return;
    const now = Date.now();
    if (now - bgLast < Math.max(5, bgCfg().intervalSec || 15) * 1000) return;
    bgLast = now;
    const watch = bgWatchList();
    if (!watch.length) return;
    const spot = Array.from(new Set(watch.filter((w) => w.m.market === "spot").map((w) => w.m.symbol)));
    const futures = Array.from(new Set(watch.filter((w) => w.m.market === "futures").map((w) => w.m.symbol)));
    bgBusy = true;
    try {
      const r = await runLauncherAction({ action: "prices", spot, futures }, 20000);
      bgStatus = { at: Date.now(), ok: r.ok, message: r.ok ? "" : r.message, count: 0 };
      if (!r.ok) return;
      let prices = {};
      try { prices = JSON.parse(r.message); } catch { return; }
      const nowSec = Math.floor(Date.now() / 1000);
      for (const { ticker, m, s } of watch) {
        const price = prices[(m.market === "futures" ? "F:" : "") + m.symbol];
        if (!Number.isFinite(price)) continue;
        bgStatus.count++;
        const rt = bgRuntime.get(s.id);
        const bounds = getShapeAlertBoundsAtTime(s, nowSec);
        if (!rt) {
          bgRuntime.set(s.id, { prev: price, prevInside: bounds && bounds.type === "range" ? price >= bounds.min && price <= bounds.max : null });
          continue;
        }
        const res = checkAlertCondition(s.alert.condition, bounds, price, rt.prev, rt.prevInside);
        if (res.matched) fireInBackground(ticker, s, price, res.detail);
        rt.prev = price;
        rt.prevInside = res.inside;
      }
    } finally {
      bgBusy = false;
    }
  }
  setInterval(() => { bgPoll(); }, 2000);
  // Prices from the time the symbol was open are stale; start fresh after a symbol switch.
  tickerHooks.push(() => bgRuntime.clear());

  function renderBgPanel(body) {
    const c = bgCfg();
    body.appendChild(row(tr("bgInterval"), numInput(c.intervalSec, (v) => { c.intervalSec = Math.max(5, v || 15); saveFeatCfg(); }, "1", 60)));
    body.appendChild(row(tr("bgBare"), checkInput(c.includeBare, (v) => { c.includeBare = v; saveFeatCfg(); })));
    const w = bgWatchList();
    body.appendChild(section(tr("bgWatching")));
    body.appendChild(w.length ? table([tr("amColSymbol"), "Binance", tr("amColName")], w.map((x) => [x.ticker, `${x.m.market === "futures" ? "USDⓈ-M " : ""}${x.m.symbol}`, x.s.alert.name || trTool(x.s.tool)])) : el("div", "color:#787b86;", tr("bgNone")));
    if (bgStatus.at) body.appendChild(el("div", `margin-top:6px;color:${bgStatus.ok ? "#089981" : "#f23645"};`, bgStatus.ok ? `${tr("bgLastOk")} ${fmtTime(bgStatus.at / 1000)} (${bgStatus.count})` : bgStatus.message));
    body.appendChild(el("div", "font-size:11.5px;color:#787b86;margin-top:8px;", tr("bgNote")));
  }
  registerFeaturePanel("backgroundPrices", "bgprices", "bgTitle", () => openFloatingPanel("bgprices", tr("bgTitle"), renderBgPanel, { width: 440, live: 3000 }));
