  // ===== TradingView-style Measure (ruler) and price / date range labels =====
  // Ruler: click a start point, move, click the end point; it stays until the next click or Esc
  // (like TradingView) and is never saved with the drawings. The same label and arrows are used by
  // the Price range / Date range / Date and price range drawings.

  const RULER_UP = "#2962ff";
  const RULER_DOWN = "#f23645";
  const MINUS = "\u2212";

  function fmtSigned(v, digits) {
    const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
    return (v < 0 ? MINUS : "") + s;
  }

  function priceDigits(spec) {
    const t = spec && spec.tickSize > 0 ? spec.tickSize : 0.01;
    // Digits of the tick (0.25 -> 2, 0.001 -> 3).
    for (let d = 0; d <= 10; d++) if (Math.abs(Math.round(t * 10 ** d) - t * 10 ** d) < 1e-9) return d;
    return 2;
  }

  function fmtVolume(v) {
    const a = Math.abs(v);
    if (a >= 1e9) return (v / 1e9).toFixed(2) + "B";
    if (a >= 1e6) return (v / 1e6).toFixed(2) + "M";
    if (a >= 1e3) return (v / 1e3).toFixed(2) + "K";
    return String(Math.round(v));
  }

  /** "9d 14h" / "14h 5m" / "5m" (signed), with the language's units. */
  function fmtDuration(sec, u) {
    const sign = sec < 0 ? MINUS : "";
    const mins = Math.round(Math.abs(sec) / 60);
    const d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
    if (d) return `${sign}${d}${u.d}${h ? ` ${h}${u.h}` : ""}`;
    if (h) return `${sign}${h}${u.h}${m ? ` ${m}${u.m}` : ""}`;
    return `${sign}${m}${u.m}`;
  }

  /**
   * Pure: TradingView measure label.
   * m: {p1, p2, bars, dt (seconds, end - start), volume}; spec: {tickSize, minmove2};
   * what: {price, time, volume}; words: {bars, vol, d, h, m}.
   */
  function rulerLabelLines(m, spec, what, words) {
    const out = [];
    if (what.price && m.p1 != null && m.p2 != null) {
      const diff = m.p2 - m.p1;
      const digits = priceDigits(spec);
      const tick = spec && spec.tickSize > 0 ? spec.tickSize : 0;
      let line = fmtSigned(diff, digits);
      if (m.p1 !== 0) line += ` (${fmtSigned((diff / m.p1) * 100, 2)}%)`;
      if (tick > 0) {
        // Symbols with fractional pips (minmove2, e.g. forex, gold) count pips with one decimal.
        const mm2 = spec.minmove2 > 0 ? spec.minmove2 : 0;
        line += " " + (mm2 ? fmtSigned(diff / (tick * mm2), 1) : fmtSigned(Math.round(diff / tick), 0));
      }
      out.push(line);
    }
    if (what.time && m.bars != null) {
      let line = `${fmtSigned(m.bars, 0)} ${words.bars}`;
      if (m.dt != null) line += `, ${fmtDuration(m.dt, words)}`;
      out.push(line);
    }
    if (what.volume && m.volume != null && m.volume > 0) out.push(`${words.vol} ${fmtVolume(m.volume)}`);
    return out;
  }

  function rulerWords() {
    return { bars: tr("rulerBars"), vol: tr("rulerVol"), d: tr("rulerD"), h: tr("rulerH"), m: tr("rulerM") };
  }

  /** Bars, time and volume between two chart points (signed by direction). */
  function rulerMeasure(tv, p1, p2) {
    const m = { p1: p1.price ?? null, p2: p2.price ?? null, bars: null, dt: null, volume: null };
    if (p1.time == null || p2.time == null) return m;
    m.dt = p2.time - p1.time;
    if (!tv) return m;
    try {
      const i1 = timeToBarIndex(tv, p1.time), i2 = timeToBarIndex(tv, p2.time);
      if (Number.isFinite(i1) && Number.isFinite(i2)) {
        m.bars = Math.round(i2 - i1);
        const bars = tv.series.bars();
        const lo = Math.max(Math.min(i1, i2), bars.firstIndex()), hi = Math.min(Math.max(i1, i2), bars.lastIndex());
        let v = 0, any = false;
        for (let i = lo; i <= hi && hi - lo < 20000; i++) {
          const b = bars.valueAt(i);
          if (b && typeof b[5] === "number") { v += b[5]; any = true; }
        }
        if (any) m.volume = v;
      }
    } catch {}
    return m;
  }

  function drawArrowLine(c, x1, y1, x2, y2) {
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 6) return;
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const hl = 6;
    c.beginPath();
    c.moveTo(x2 - hl * Math.cos(ang - Math.PI / 6), y2 - hl * Math.sin(ang - Math.PI / 6));
    c.lineTo(x2, y2);
    c.lineTo(x2 - hl * Math.cos(ang + Math.PI / 6), y2 - hl * Math.sin(ang + Math.PI / 6));
    c.stroke();
  }

  const RANGE_TOOLS = new Set(["measure", "daterange", "datepricerange"]);
  function isRangeTool(tool) {
    return RANGE_TOOLS.has(tool);
  }

  /** The automatic colour a saved range drawing shows (down = end price below start price). */
  function rangeDrawnColor(shape) {
    if (shape.tool === "daterange") return RULER_UP;
    const p1 = shape.pts && shape.pts[0], p2 = shape.pts && shape.pts[1];
    const down = !!(p1 && p2 && p1.price != null && p2.price != null && p2.price < p1.price);
    return down ? RULER_DOWN : RULER_UP;
  }

  /**
   * Switches a range drawing from the automatic colour to its own colours, starting from what it
   * shows now (so nothing jumps), before the user's change is applied. Returns true if it switched.
   */
  function startRangeCustomStyle(shape) {
    if (!shape || !isRangeTool(shape.tool) || shape.rangeCustomColor === true) return false;
    const c = rangeDrawnColor(shape);
    Object.assign(shape, { color: c, lineOpacity: 1, lineWidth: 1, lineStyle: "solid", fillColor: c, fillOpacity: 0.2, showFill: true, rangeCustomColor: true });
    return true;
  }

  /** Automatic range colour, as TradingView: blue, red when a price range points down. */
  function rangeAutoColor(kind, a, b) {
    return kind === "daterange" ? RULER_UP : b.y > a.y ? RULER_DOWN : RULER_UP;
  }

  /**
   * Own look of a Price / Date / Date-and-price range drawing, or null for the automatic one.
   * Drawings saved before these settings worked have no rangeCustomColor and stay automatic.
   */
  function rangeShapeStyle(shape) {
    if (!shape || shape.rangeCustomColor !== true) return null;
    return {
      line: shape.color || RULER_UP,
      lineAlpha: shape.lineOpacity ?? 1,
      lineWidth: Math.max(1, Math.min(4, Number(shape.lineWidth) || 1)),
      lineStyle: shape.lineStyle || "solid",
      fill: shape.showFill === false ? null : shape.fillColor || shape.color || RULER_UP,
      fillAlpha: shape.fillOpacity ?? 0.2,
    };
  }

  /**
   * Draws the TradingView measure look between screen points a (start) and b (end).
   * kind: "ruler" | "measure" (price range) | "daterange" | "datepricerange".
   * style (optional, from rangeShapeStyle): line / background colour, opacity, width and style.
   */
  function drawMeasureBox(c, a, b, kind, lines, colorOverride, style) {
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
    const w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
    const down = b.y > a.y;
    const col = (style && style.line) || colorOverride || rangeAutoColor(kind, a, b);
    const fillCol = style ? style.fill : col;
    c.save();
    c.setLineDash([]);
    c.lineCap = "butt";
    c.lineJoin = "miter";
    if (fillCol) {
      c.fillStyle = fillCol;
      c.globalAlpha = style ? style.fillAlpha : 0.2;
      c.fillRect(x, y, w, h);
    }
    c.globalAlpha = style ? style.lineAlpha : 1;
    c.strokeStyle = col;
    c.lineWidth = style ? style.lineWidth : 1;
    if (style && style.lineStyle === "dash") c.setLineDash([6, 4]);
    else if (style && style.lineStyle === "dot") c.setLineDash([2, 3]);
    const midX = Math.round(x + w / 2) + 0.5, midY = Math.round(y + h / 2) + 0.5;
    if (kind === "measure") {
      c.beginPath();
      c.moveTo(x, Math.round(a.y) + 0.5); c.lineTo(x + w, Math.round(a.y) + 0.5);
      c.moveTo(x, Math.round(b.y) + 0.5); c.lineTo(x + w, Math.round(b.y) + 0.5);
      c.stroke();
    } else if (kind === "daterange") {
      c.beginPath();
      c.moveTo(Math.round(a.x) + 0.5, y); c.lineTo(Math.round(a.x) + 0.5, y + h);
      c.moveTo(Math.round(b.x) + 0.5, y); c.lineTo(Math.round(b.x) + 0.5, y + h);
      c.stroke();
    } else if (kind === "datepricerange") {
      c.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w), Math.round(h));
    }
    c.setLineDash([]);
    if (kind !== "daterange") drawArrowLine(c, midX, a.y, midX, b.y);
    if (kind !== "measure") drawArrowLine(c, a.x, midY, b.x, midY);

    if (lines.length) {
      const fs = 12;
      c.font = `${fs}px -apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif`;
      const lh = fs + 5;
      const tw = Math.max(...lines.map((l) => c.measureText(l).width)) + 16;
      const th = lines.length * lh + 8;
      // Below the box when measuring down, above when measuring up (date range: below).
      const below = kind === "daterange" ? true : down;
      let px = x + w / 2 - tw / 2;
      const maxX = (typeof chartRect !== "undefined" && chartRect.width) ? chartRect.width - tw - 2 : px;
      px = Math.max(2, Math.min(px, maxX));
      const py = below ? y + h + 8 : y - th - 8;
      c.globalAlpha = 1;
      c.fillStyle = col;
      c.beginPath();
      c.roundRect(px, py, tw, th, 4);
      c.fill();
      c.fillStyle = "#ffffff";
      c.textAlign = "center";
      c.textBaseline = "middle";
      lines.forEach((l, i) => c.fillText(l, px + tw / 2, py + 4 + lh * i + lh / 2));
    }
    c.restore();
  }

  function measureWhat(kind) {
    if (kind === "measure") return { price: true, time: false, volume: false };
    if (kind === "daterange") return { price: false, time: true, volume: true };
    return { price: true, time: true, volume: true };
  }

  /** Label lines for a saved Price / Date / Date-and-price range drawing (plus add-on extras). */
  function rangeShapeLines(shape, tv) {
    const p1 = shape.pts[0], p2 = shape.pts[1];
    if (!p1 || !p2) return [];
    const spec = getSymbolSpec();
    const lines = rulerLabelLines(rulerMeasure(tv, p1, p2), spec, measureWhat(shape.tool), rulerWords());
    if (typeof feat === "function" && feat("measurePlus") && typeof measurePlusExtraLine === "function") {
      const extra = measurePlusExtraLine(shape, tv);
      if (extra) lines.push(extra);
    }
    return lines;
  }

  // ---- The ruler itself (not a drawing) ----
  function rulerDown(x, y) {
    const r = state.ruler;
    if (!r || r.done) {
      if (r && r.done) {
        // Third click: remove it and go back to the cursor, like TradingView.
        state.ruler = null;
        selectTool("cursor");
        return;
      }
      const p = toChartPt(x, y);
      state.ruler = { a: p, b: Object.assign({}, p), done: false };
      return;
    }
    r.b = toChartPt(x, y);
    r.done = true;
  }

  function rulerMove(x, y) {
    const r = state.ruler;
    if (r && !r.done) r.b = toChartPt(x, y);
  }

  function clearRuler() {
    if (!state.ruler) return false;
    state.ruler = null;
    return true;
  }

  function drawRuler(tv) {
    const r = state.ruler;
    if (!r) return;
    const a = toScreenPt(r.a), b = toScreenPt(r.b);
    if (!a || !b || a.x < -9999 || b.x < -9999) return;
    const lines = rulerLabelLines(rulerMeasure(tv, r.a, r.b), getSymbolSpec(), measureWhat("ruler"), rulerWords());
    drawMeasureBox(ctx, a, b, "ruler", lines);
  }
