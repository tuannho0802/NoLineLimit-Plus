  // ===== Add-on: richer Measure / Date & Price range labels =====

  const MP_DEFAULTS = {
    price: true,
    pct: true,
    ticks: true,
    pips: false,
    bars: true,
    duration: true,
    perLot: true,
    atr: true,
    atrLen: 14,
    volume: false,
    fontSize: 11,
  };
  function mpCfg() {
    return featCfg("measurePlus", MP_DEFAULTS);
  }

  /** Pure ATR (simple average of true range) over bars ending at the last bar. */
  function computeAtr(bars, len) {
    if (!bars || bars.length < 2) return 0;
    const n = Math.min(len, bars.length - 1);
    let sum = 0;
    for (let i = bars.length - n; i < bars.length; i++) {
      const b = bars[i], p = bars[i - 1];
      sum += Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c));
    }
    return sum / n;
  }

  /**
   * Pure: label lines for a measure.
   * @param {{p1:number|null,p2:number|null,t1:number|null,t2:number|null,bars:number|null,volume:number|null}} m
   * @param {{tick:number,pointValue:number,contract:number,isForex:boolean,atr:number}} env
   */
  function measurePlusLines(m, env, cfg) {
    const out = [];
    const c = cfg || MP_DEFAULTS;
    if (m.p1 != null && m.p2 != null) {
      const diff = m.p2 - m.p1;
      const digits = env.tick > 0 ? Math.max(0, Math.min(8, Math.round(-Math.log10(env.tick)))) : 2;
      const a = [];
      if (c.price) a.push(`${diff >= 0 ? "+" : ""}${diff.toFixed(digits)}`);
      if (c.pct && m.p1 !== 0) a.push(`(${diff >= 0 ? "+" : ""}${((diff / m.p1) * 100).toFixed(2)}%)`);
      if (c.ticks && env.tick > 0) a.push(`${Math.round(diff / env.tick)} ticks`);
      if (a.length) out.push(a.join(" "));
      const b = [];
      if (c.pips && env.isForex && env.tick > 0) b.push(`${(diff / (env.tick * 10)).toFixed(1)} pips`);
      if (c.perLot) b.push(`${(diff * env.pointValue * env.contract).toFixed(2)} / lot`);
      if (c.atr && env.atr > 0) b.push(`${(Math.abs(diff) / env.atr).toFixed(2)}× ATR`);
      if (b.length) out.push(b.join(" · "));
    }
    const t = [];
    if (c.bars && m.bars != null) t.push(`${m.bars} bars`);
    if (c.duration && m.t1 != null && m.t2 != null) {
      const mins = Math.round(Math.abs(m.t2 - m.t1) / 60);
      const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), mi = mins % 60;
      t.push(d ? `${d}d ${h}h` : h ? `${h}h ${mi}m` : `${mi}m`);
    }
    if (c.volume && m.volume != null) t.push(`Vol ${m.volume >= 1e6 ? (m.volume / 1e6).toFixed(2) + "M" : m.volume >= 1e3 ? (m.volume / 1e3).toFixed(1) + "K" : Math.round(m.volume)}`);
    if (t.length) out.push(t.join(" · "));
    return out;
  }

  const mpAtrCache = { key: "", atr: 0 };
  function measureEnv(tv) {
    const spec = getSymbolSpec();
    let atr = 0;
    const c = mpCfg();
    if (c.atr && tv) {
      try {
        const b = tv.series.bars();
        const last = b.lastIndex();
        const lv = b.valueAt(last) || [];
        const key = `${state.ticker}|${getCurrentResolution()}|${last}|${lv[2]}|${lv[3]}|${c.atrLen}`;
        if (mpAtrCache.key !== key) { mpAtrCache.key = key; mpAtrCache.atr = computeAtr(readBars(tv, last - c.atrLen - 1, last), c.atrLen); }
        atr = mpAtrCache.atr;
      } catch {}
    }
    return { tick: spec.tickSize, pointValue: spec.pointValue || 1, contract: spec.contract || 1, isForex: spec.contract === 100000, atr };
  }

  function measureInfo(shape, tv) {
    const p1 = shape.pts[0]?.price ?? null, p2 = shape.pts[1]?.price ?? null;
    const t1 = shape.pts[0]?.time ?? null, t2 = shape.pts[1]?.time ?? null;
    let bars = null, volume = null;
    if (tv && t1 != null && t2 != null) {
      try {
        const i1 = timeToBarIndex(tv, Math.min(t1, t2)), i2 = timeToBarIndex(tv, Math.max(t1, t2));
        if (Number.isFinite(i1) && Number.isFinite(i2)) {
          bars = Math.round(i2 - i1);
          if (mpCfg().volume) {
            const b = tv.series.bars();
            let v = 0;
            for (let i = Math.round(i1); i <= Math.round(i2); i++) { const x = b.valueAt(i); if (x && typeof x[5] === "number") v += x[5]; }
            volume = v;
          }
        }
      } catch {}
    }
    return { p1: shape.tool === "daterange" ? null : p1, p2: shape.tool === "daterange" ? null : p2, t1: shape.tool === "measure" ? null : t1, t2: shape.tool === "measure" ? null : t2, bars: shape.tool === "measure" ? null : bars, volume: shape.tool === "measure" ? null : volume };
  }

  /** The add-on's extra line (pips / per lot / ATR) shown under the TradingView label, or "". */
  function measurePlusExtraLine(shape, tv) {
    if (shape.tool === "daterange") return "";
    const c = Object.assign({}, mpCfg(), { price: false, pct: false, ticks: false, bars: false, duration: false, volume: false });
    const lines = measurePlusLines(measureInfo(shape, tv), measureEnv(tv), c);
    return lines.join(" · ");
  }

  // Called from the renderer when the add-on is on; draws a multi-line label. Returns true if drawn.
  function drawMeasurePlusLabel(ctx, shape, x, y, w, h, up, col) {
    const tv = frameTv || tvChart();
    const lines = measurePlusLines(measureInfo(shape, tv), measureEnv(tv), mpCfg());
    if (!lines.length) return false;
    const fs = mpCfg().fontSize || 11;
    ctx.font = `600 ${fs}px ${UI_FONT_STACK}`;
    const tw = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 16;
    const lh = fs + 5;
    const th = lines.length * lh + 8;
    const px = x + w / 2 - tw / 2;
    const py = up ? y - th - 6 : y + h + 6;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.roundRect(px, py, tw, th, 4);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    lines.forEach((l, i) => ctx.fillText(l, px + tw / 2, py + 4 + lh * (i + 1) - 4));
    ctx.textAlign = "left";
    return true;
  }

  function renderMeasurePanel(body) {
    const c = mpCfg();
    const set = (k) => (v) => { c[k] = v; saveFeatCfg(); };
    for (const k of ["price", "pct", "ticks", "pips", "perLot", "atr", "bars", "duration", "volume"]) body.appendChild(row(tr("mp_" + k), checkInput(c[k], set(k))));
    body.appendChild(row(tr("mpAtrLen"), numInput(c.atrLen, set("atrLen"), "1", 56)));
    body.appendChild(row(tr("cdFont"), numInput(c.fontSize, set("fontSize"), "1", 56)));
  }
  registerFeaturePanel("measurePlus", "measure", "mpTitle", () => openFloatingPanel("measure", tr("mpTitle"), renderMeasurePanel, { width: 340 }));
