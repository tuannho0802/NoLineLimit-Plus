  // ---- Instrument spec + position sizing (Long / Short tools, journal) ----
  // Formulas follow TradingView's documented Long/Short Position tool:
  //   QtyRisk = RiskSize / ((Entry - Stop) * PointValue) / LotSize
  //   QtyLvg  = (AccountSize * Leverage / Entry) * PointValue / LotSize
  //   Qty     = min(QtyRisk, QtyLvg)
  // plus an optional round-turn fee per lot, counted inside the risk.

  let symbolSpecCache = { key: "", spec: null };

  // Reads tick size / point value from the active TradingView symbol.
  function getSymbolSpec() {
    const tv = typeof tvChart === "function" ? tvChart() : null;
    let info = null;
    let symbol = "";
    try {
      symbol = tv && tv.c && typeof tv.c.symbol === "function" ? String(tv.c.symbol() || "") : "";
      info = tv && tv.series && typeof tv.series.symbolInfo === "function" ? tv.series.symbolInfo() : null;
    } catch {}
    const key = symbol + "|" + (info ? `${info.minmov}/${info.pricescale}/${info.pointvalue}/${info.minmove2}` : "");
    if (symbolSpecCache.key === key && symbolSpecCache.spec) return symbolSpecCache.spec;
    const spec = buildSymbolSpec(symbol, info);
    symbolSpecCache = { key, spec };
    return spec;
  }

  function buildSymbolSpec(symbol, info) {
    const minmov = info && Number(info.minmov) > 0 ? Number(info.minmov) : 1;
    const pricescale = info && Number(info.pricescale) > 0 ? Number(info.pricescale) : 100;
    const pointValue = info && Number(info.pointvalue) > 0 ? Number(info.pointvalue) : 1;
    const type = String((info && info.type) || "").toLowerCase();
    const name = String(symbol || (info && (info.name || info.ticker)) || "").toUpperCase();
    const bare = name.includes(":") ? name.split(":").pop() : name;
    // Standard contract (units per lot) used when the user has not set Lot size.
    let contract = 1;
    let unit = "";
    if (/^XAU/.test(bare)) { contract = 100; unit = "oz"; }
    else if (/^XAG/.test(bare)) { contract = 5000; unit = "oz"; }
    else if (type === "forex" || /^[A-Z]{6}$/.test(bare)) { contract = 100000; unit = ""; }
    return {
      symbol: bare || "",
      type,
      tickSize: minmov / pricescale,
      // > 0 when the symbol shows fractional pips (forex, gold): pip = tickSize * minmove2.
      minmove2: info && Number(info.minmove2) > 0 ? Number(info.minmove2) : 0,
      pointValue,
      contract,
      contractUnit: unit,
      currency: (info && (info.currency_code || info.currency_id)) || "",
      known: !!info,
    };
  }

  function tickSizeFor(shape, spec) {
    const o = Number(shape.tickSizeOverride);
    return o > 0 ? o : (spec && spec.tickSize > 0 ? spec.tickSize : 0.01);
  }

  function lotSizeFor(shape, spec) {
    const o = Number(shape.lotSize);
    if (shape.lotSizeMode === "manual" && o > 0) return o;
    return spec && spec.contract > 0 ? spec.contract : 1;
  }

  // Pure calculation, screen-independent. Returns null when entry/stop are missing.
  function computePositionStats(shape, spec, opts) {
    const entry = shape.pts && shape.pts[0] ? shape.pts[0].price : null;
    const stop = shape.pts && shape.pts[1] ? shape.pts[1].price : null;
    if (entry == null || stop == null) return null;
    const isLong = shape.tool !== "short";
    const rr = shape.rrRatio || 2;
    const dist = Math.abs(entry - stop);
    const target = isLong ? entry + dist * rr : entry - dist * rr;
    const tick = tickSizeFor(shape, spec);
    const pv = spec && spec.pointValue > 0 ? spec.pointValue : 1;
    const lot = lotSizeFor(shape, spec);
    const account = shape.accountSize ?? 1000;
    const riskVal = shape.riskVal ?? 25;
    let riskMoney = (shape.riskType || "%") === "%" ? (account * riskVal) / 100 : riskVal;
    // Add-on (prop-firm guard) may lower the risk of new trades.
    let riskCapped = false;
    if (!(opts && opts.noCap) && typeof featureHooks !== "undefined" && featureHooks.capRisk) {
      const cap = featureHooks.capRisk(riskMoney, shape);
      if (cap != null && cap < riskMoney) { riskMoney = cap; riskCapped = true; }
    }
    const leverage = shape.leverage ?? 10000;
    const fee = Math.max(0, Number(shape.feePerLot) || 0); // round-turn, per lot, account currency

    const perLotLoss = dist * pv * lot + fee;
    const qtyRisk = perLotLoss > 0 ? riskMoney / perLotLoss : 0;
    const qtyLvg = entry > 0 ? ((account * leverage) / entry) * pv / lot : Infinity;
    let qty = Math.min(qtyRisk, qtyLvg);
    const step = Number(shape.qtyStep) > 0 ? Number(shape.qtyStep) : (lot > 1 ? 0.01 : 0);
    if (step > 0) qty = Math.floor(qty / step + 1e-9) * step; // never round risk up

    const lossAtStop = qty * (dist * pv * lot + fee);
    const profitAtTarget = qty * (dist * rr * pv * lot - fee);
    return {
      isLong, entry, stop, target, rr,
      dist, tick,
      stopTicks: Math.round(dist / tick),
      targetTicks: Math.round((dist * rr) / tick),
      stopPct: entry ? (dist / entry) * 100 : 0,
      targetPct: entry ? ((dist * rr) / entry) * 100 : 0,
      lot, pointValue: pv, fee, account, riskMoney, riskCapped, leverage,
      qty,
      units: qty * lot,
      limitedByLeverage: qtyLvg < qtyRisk,
      lossAtStop,
      profitAtTarget,
      balanceAtStop: account - lossAtStop,
      balanceAtTarget: account + profitAtTarget,
      notional: qty * lot * entry * pv,
    };
  }

  function formatQty(stats, spec) {
    if (!stats) return "";
    const lots = stats.qty;
    const digits = lots >= 100 ? 0 : lots >= 1 ? 2 : 3;
    if (stats.lot > 1) {
      const lotDigits = lots >= 100 ? 0 : 2;
      const unit = spec && spec.contractUnit ? ` (${Math.round(stats.units).toLocaleString()} ${spec.contractUnit})` : "";
      return `${lots.toFixed(lotDigits)} lot${unit}`;
    }
    return lots.toFixed(digits);
  }
