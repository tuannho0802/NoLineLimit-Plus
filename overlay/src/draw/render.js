  // Elliott wave degrees, largest to smallest (same 15 as TradingView).
  // Notation follows the standard Frost & Prechter scheme TradingView uses:
  //   group style: roman upper (I II III), arabic (1 2 3) or roman lower (i ii iii)
  //   wrap: "((x))" (circled degree), "(x)" or bare x.
  const ELLIOTT_DEGREES = [
    { key: "supermillennium", num: "RU", wrap: 2 },
    { key: "millennium", num: "RU", wrap: 1 },
    { key: "submillennium", num: "RU", wrap: 0 },
    { key: "grandsupercycle", num: "RU", wrap: 2 },
    { key: "supercycle", num: "RU", wrap: 1 },
    { key: "cycle", num: "RU", wrap: 0 },
    { key: "primary", num: "AR", wrap: 2 },
    { key: "intermediate", num: "AR", wrap: 1 },
    { key: "minor", num: "AR", wrap: 0 },
    { key: "minute", num: "RL", wrap: 2 },
    { key: "minuette", num: "RL", wrap: 1 },
    { key: "subminuette", num: "RL", wrap: 0 },
    { key: "micro", num: "AR", wrap: 2 },
    { key: "submicro", num: "AR", wrap: 1 },
    { key: "miniscule", num: "AR", wrap: 0 },
  ];
  const ELLIOTT_DEFAULT_DEGREE = "intermediate";
  const ELLIOTT_TOKENS = {
    elliott12345: ["0", "1", "2", "3", "4", "5"],
    elliottabc: ["0", "A", "B", "C"],
    elliottabcde: ["0", "A", "B", "C", "D", "E"],
    elliottwxy: ["0", "W", "X", "Y"],
    elliottwxyxz: ["0", "W", "X", "Y", "X", "Z"],
  };
  const ROMAN = ["0", "I", "II", "III", "IV", "V"];

  function getElliottLabels(tool, degreeKey) {
    const deg = ELLIOTT_DEGREES.find((d) => d.key === degreeKey) || ELLIOTT_DEGREES.find((d) => d.key === ELLIOTT_DEFAULT_DEGREE);
    const wrap = (t) => (deg.wrap === 2 ? `((${t}))` : deg.wrap === 1 ? `(${t})` : t);
    return (ELLIOTT_TOKENS[tool] || []).map((tok) => {
      if (tok === "0") return wrap("0");
      if (/^\d$/.test(tok)) {
        const n = Number(tok);
        if (deg.num === "RU") return wrap(ROMAN[n]);
        if (deg.num === "RL") return wrap(ROMAN[n].toLowerCase());
        return wrap(tok);
      }
      // Letters: uppercase for arabic-numbered degrees (Primary..Minor), lowercase otherwise.
      return wrap(deg.num === "AR" ? tok : tok.toLowerCase());
    });
  }

  /**
   * Where an Elliott label goes: above a peak, below a trough (decided against the neighbours,
   * like TradingView). The first point looks at the next one, the last at the previous one.
   */
  function elliottLabelPos(pts, i, gap) {
    const p = pts[i];
    const prev = pts[i - 1];
    const next = pts[i + 1];
    let above;
    if (prev && next) above = p.y <= (prev.y + next.y) / 2;
    else if (next) above = p.y <= next.y;
    else if (prev) above = p.y <= prev.y;
    else above = true;
    return { x: p.x, y: above ? p.y - gap : p.y + gap, above };
  }

  /**
   * Keeps a point label (wave / pattern letters) off the candles. The label stays where it is
   * unless its box actually overlaps a candle (high..low); then it is moved just past that candle,
   * away from the point (up for labels above, down for labels below), repeating until clear.
   * Candles that do not touch the label are ignored, so a wave drawn above or below price keeps
   * its labels next to the points. Bars hidden by Replay are ignored. The label never leaves the
   * chart area. Without chart data the position is unchanged.
   */
  function clearLabelOfCandles(shape, i, pos, halfW, gap, fontH) {
    if (shape.avoidCandles === false) return pos;
    try {
      const tv = frameTv || tvChart();
      if (!tv || !tv.series || !tv.ts || !tv.ps) return pos;
      const idx = Math.round(tv.ts.coordinateToFloatIndex(pos.x));
      if (!Number.isFinite(idx)) return pos;
      const bars = tv.series.bars();
      const first = bars.firstIndex();
      const last = bars.lastIndex();
      const bw = Math.abs(tv.ts.indexToCoordinate(idx + 1) - tv.ts.indexToCoordinate(idx)) || 6;
      const k = Math.min(60, Math.ceil((halfW + bw / 2) / bw));
      const cut = state.replay && state.replay.active ? state.replay.cutTime : null;
      const spans = [];
      for (let j = idx - k; j <= idx + k; j++) {
        if (j < first || j > last) continue;
        const v = bars.valueAt(j);
        if (!v) continue;
        if (cut != null && v[0] > cut) continue;
        const bx = tv.ts.indexToCoordinate(j);
        if (!Number.isFinite(bx) || Math.abs(bx - pos.x) > halfW + bw * 0.4) continue;
        const yH = tv.ps.priceToCoordinate(v[2], tv.fv);
        const yL = tv.ps.priceToCoordinate(v[3], tv.fv);
        if (!Number.isFinite(yH) || !Number.isFinite(yL)) continue;
        spans.push({ top: Math.min(yH, yL) - 1, bottom: Math.max(yH, yL) + 1 });
      }
      const h = fontH || 16;
      let y = pos.y;
      for (let n = 0; n < 40; n++) {
        const boxTop = pos.above ? y - h : y;
        const boxBottom = pos.above ? y : y + h;
        let hit = null;
        for (const sp of spans) {
          if (sp.bottom > boxTop && sp.top < boxBottom) {
            if (!hit) hit = sp;
            else if (pos.above ? sp.top < hit.top : sp.bottom > hit.bottom) hit = sp;
          }
        }
        if (!hit) break;
        y = pos.above ? hit.top - gap : hit.bottom + gap;
      }
      const maxY = chartRect.height || Infinity;
      if (pos.above) y = Math.max(h, y);
      else y = Math.min(maxY - h, y);
      return { x: pos.x, y, above: pos.above };
    } catch {
      return pos;
    }
  }

  // ---- Filled zones never hide candles -------------------------------------------------------
  // The overlay canvas sits above TradingView's chart, so a box / channel / fib fill would paint
  // over the candles (fully when its opacity is high). For these tools the fill is removed again
  // over every visible candle, then the outline and text are drawn on top. Candles therefore stay
  // visible through any fill, on Desktop and Web. Turn off in Settings ("Fills may cover candles").
  const ZONE_TOOLS = new Set([
    "box", "rotatedrect", "circle", "ellipse", "triangle", "arc", "sector", "curve", "doublecurve",
    "channel", "flatchannel", "disjointchannel", "regression", "pitchfork", "schiff", "modschiff", "inside",
    "fibo", "fibext", "fibchannel", "fibfan", "fibarcs", "fibcircles", "fibspiral", "fibwedge", "fibtimeext",
    "pitchfan", "fibtime", "gannbox", "gannfixed", "gannsquare", "gannfan", "timecycles",
    "xabcd", "cypher", "abcd", "headshoulders", "threedrives",
    "long", "short", "forecast", "measure", "daterange", "datepricerange", "sessions", "autofvg", "highlighter",
  ]);
  // TradingView chart types that draw candles/bars (bars, candles, heikin ashi, hollow, hi-lo, volume candles).
  const CANDLE_CHART_TYPES = new Set([0, 1, 8, 9, 12, 19]);

  let candleRectCache = { key: "", rects: [] };
  function visibleCandleRects(tv) {
    try {
      const chart = window.TradingViewApi && window.TradingViewApi.activeChart && window.TradingViewApi.activeChart();
      const type = chart && typeof chart.chartType === "function" ? chart.chartType() : null;
      if (type != null && !CANDLE_CHART_TYPES.has(Number(type))) return [];
    } catch {}
    const bars = tv.series.bars();
    const first = bars.firstIndex();
    const last = bars.lastIndex();
    const i0 = Math.max(first, Math.floor(tv.ts.coordinateToFloatIndex(0)) - 1);
    const i1 = Math.min(last, Math.ceil(tv.ts.coordinateToFloatIndex(chartRect.width)) + 1);
    if (!(i1 >= i0)) return [];
    const lv = bars.valueAt(last) || [];
    const cut = state.replay && state.replay.active ? state.replay.cutTime : null;
    const x0 = tv.ts.indexToCoordinate(i0);
    const key = [i0, i1, x0, tv.ts.indexToCoordinate(i0 + 1), tv.ps.priceToCoordinate(lv[4] || 1, tv.fv), tv.ps.priceToCoordinate((lv[4] || 1) * 1.01, tv.fv), lv[2], lv[3], cut, chartRect.width, chartRect.height].join("|");
    if (candleRectCache.key === key) return candleRectCache.rects;
    const bw = Math.abs(tv.ts.indexToCoordinate(i0 + 1) - x0) || 6;
    const half = Math.max(1, bw * 0.4);
    const rects = [];
    for (let j = i0; j <= i1 && rects.length < 5000; j++) {
      const v = bars.valueAt(j);
      if (!v || !Number.isFinite(v[2]) || !Number.isFinite(v[3])) continue;
      if (cut != null && v[0] > cut) continue;
      const cx = tv.ts.indexToCoordinate(j);
      const yH = tv.ps.priceToCoordinate(v[2], tv.fv);
      const yL = tv.ps.priceToCoordinate(v[3], tv.fv);
      if (!Number.isFinite(cx) || !Number.isFinite(yH) || !Number.isFinite(yL)) continue;
      const top = Math.min(yH, yL) - 1;
      rects.push({ x: cx - half, y: top, w: half * 2, h: Math.abs(yL - yH) + 2 });
    }
    candleRectCache = { key, rects };
    return rects;
  }

  // Opacity fields that paint zone fills (general fill, Long/Short, sessions, FVG zones).
  const ZONE_FILL_KEYS = ["fillOpacity", "targetOpacity", "stopOpacity", "sessOpacity", "zoneOpacity"];
  const ZONE_UNSET = {};
  let zoneSnapshot = null;
  /**
   * Draws a shape so that its fill does not cover candles: snapshot the canvas, draw the shape,
   * put the snapshot back over the candle rectangles, then redraw the shape without fill.
   */
  // Bars pattern / Ghost feed candles: own up / down colours (Style tab), TradingView's by default.
  const BAR_UP_DEFAULT = "#26a69a";
  const BAR_DOWN_DEFAULT = "#ef5350";

  /**
   * Comment / Price label border: drawn only when "Border" is ticked (showBorder === true), so
   * labels saved before the option existed look the same. Strokes the current path.
   */
  function strokeAnnotationBorder(shape) {
    if (shape.showBorder !== true) return;
    ctx.save();
    ctx.setLineDash([]);
    ctx.globalAlpha = shape.lineOpacity ?? 1;
    ctx.strokeStyle = shape.color || state.config.color;
    ctx.lineWidth = Math.max(1, Math.min(4, Number(shape.lineWidth) || 1));
    ctx.stroke();
    ctx.restore();
  }

  /** Background opacity of a label-type drawing: 0 when its Background is unticked. */
  function annotationFillAlpha(shape, def) {
    if (shape.showFill === false || shape.drawBackground === false) return 0;
    return shape.fillOpacity ?? def;
  }

  function drawShapeClearOfCandles(shape, isSelected, isHovered) {
    const plain = () => drawShape(shape, isSelected, isHovered);
    if (!ZONE_TOOLS.has(shape.tool) || state.config.fillsCoverCandles === true) return plain();
    const canvas = ctx.canvas;
    if (!canvas || !canvas.width || typeof document === "undefined" || typeof ctx.getTransform !== "function") return plain();
    let rects;
    try {
      const tv = frameTv || tvChart();
      rects = tv && tv.series && tv.ts && tv.ps ? visibleCandleRects(tv) : [];
    } catch {
      rects = [];
    }
    if (!rects.length) return plain();
    if (!zoneSnapshot) zoneSnapshot = document.createElement("canvas");
    if (zoneSnapshot.width !== canvas.width || zoneSnapshot.height !== canvas.height) {
      zoneSnapshot.width = canvas.width;
      zoneSnapshot.height = canvas.height;
    }
    const sctx = zoneSnapshot.getContext("2d");
    if (!sctx) return plain();
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, canvas.width, canvas.height);
    sctx.drawImage(canvas, 0, 0);
    plain();
    const m = ctx.getTransform();
    ctx.save();
    ctx.beginPath();
    for (const r of rects) ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(zoneSnapshot, 0, 0);
    ctx.restore();
    ctx.setTransform(m);
    // Outline, levels, labels and text back on top, with every fill switched off. The shape itself
    // is used (not a copy) so per-shape caches stay warm; the values are put back afterwards.
    const saved = {};
    for (const k of ZONE_FILL_KEYS) saved[k] = Object.prototype.hasOwnProperty.call(shape, k) ? shape[k] : ZONE_UNSET;
    try {
      for (const k of ZONE_FILL_KEYS) shape[k] = 0;
      drawShape(shape, isSelected, isHovered);
    } finally {
      for (const k of ZONE_FILL_KEYS) {
        if (saved[k] === ZONE_UNSET) delete shape[k];
        else shape[k] = saved[k];
      }
    }
  }

  /** Open "V" arrow head (TradingView Path / arrow line ends), scaled with the line width. */
  /** First point, walking from `tipIdx` in `step` direction, that is at least 2 px from the tip. */
  function pathArrowBase(pts, tipIdx, step) {
    const tip = pts[tipIdx];
    for (let i = tipIdx + step; i >= 0 && i < pts.length; i += step) {
      if (Math.hypot(pts[i].x - tip.x, pts[i].y - tip.y) >= 2) return pts[i];
    }
    return null;
  }

  function drawOpenArrowHead(x1, y1, x2, y2, lineWidth) {
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const len = 8 + (lineWidth || 2) * 2.5;
    ctx.save();
    ctx.setLineDash([]);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x2 - len * Math.cos(ang - Math.PI / 6), y2 - len * Math.sin(ang - Math.PI / 6));
    ctx.lineTo(x2, y2);
    ctx.lineTo(x2 - len * Math.cos(ang + Math.PI / 6), y2 - len * Math.sin(ang + Math.PI / 6));
    ctx.stroke();
    ctx.restore();
  }

  const DRAFT_LINE_FIRST_TOOLS = new Set([
    "channel", "flatchannel", "disjointchannel", "fibchannel", "fibext", "fibtimeext", "fibwedge",
    "pitchfork", "schiff", "modschiff", "inside", "pitchfan", "triangle", "rotatedrect", "curve", "doublecurve", "arc",
  ]);

  function drawShape(shape, isSelected, isHovered) {
    const pts = toShapeScreenPts(shape);
    if (!pts.length) return;
    shape._hitRects = null;
    shape._textEditRect = null;
    const a = pts[0];
    const b = pts[1] || a;
    const col = shape.color || state.config.color;
    const fillCol = shape.fillColor || col;
    const featAlpha = featureShapeAlpha(shape);
    // "Background" unticked (showFill false) hides the fill on every tool, not only on some.
    const fillOp = shape.showFill === false ? 0 : (shape.fillOpacity ?? state.config.fillOpacity) * featAlpha;
    const lineOp = (shape.lineOpacity ?? 1) * featAlpha;
    const isDrafting = (state.draft && state.draft.shape === shape) || (state.drag && state.drag.mode === "new" && state.drag.shape === shape);
    const showTextHint = ((isSelected && isHovered) || shape._editingText) && !isDrafting;
    const rc = { pts, a, b, col, fillCol, fillOp, lineOp, showTextHint, isSelected, isHovered, isDrafting };

    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = shape.lineWidth || 2;
    ctx.globalAlpha = lineOp;
    setLineDash(shape.lineStyle || "solid");

    // TradingView-style drafting for 3-point tools: while only A is anchored and B follows the
    // mouse, show just the A-B line. The channel / fib levels / fork appear after B is clicked.
    if (isDrafting && pts.length < 3 && DRAFT_LINE_FIRST_TOOLS.has(shape.tool)) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      if (isSelected || isHovered) drawSelectionHandles(shape, pts, a, b, isSelected);
      ctx.restore();
      return;
    }

    switch (shape.tool) {
      case "trend": {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const k = 4000 / len;
        const p1 = shape.extendLeft ? { x: a.x - dx * k, y: a.y - dy * k } : a;
        const p2 = shape.extendRight ? { x: b.x + dx * k, y: b.y + dy * k } : b;
        strokeLineWithTextGap(shape, p1.x, p1.y, p2.x, p2.y, (a.x + b.x) / 2, (a.y + b.y) / 2, Math.atan2(dy, dx), a, b, showTextHint);
        if (shape.leftEnd === "arrow") {
          ctx.setLineDash([]);
          drawArrowHead(b.x, b.y, a.x, a.y, col);
        }
        if (shape.rightEnd === "arrow") {
          ctx.setLineDash([]);
          drawArrowHead(a.x, a.y, b.x, b.y, col);
        }
        if (shape.showMidpoint) {
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc((a.x + b.x) / 2, (a.y + b.y) / 2, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
        if (shape.showStats || (shape.alwaysShowStats && shape.statsFields?.length)) {
          const pA = shape.pts[0]?.price, pB = shape.pts[1]?.price;
          if (pA != null && pB != null && (shape.alwaysShowStats || isSelected || isHovered)) {
            const diff = pB - pA;
            const pct = pA ? (diff / pA) * 100 : 0;
            const ang = (-Math.atan2(dy, dx) * 180) / Math.PI;
            const flds = shape.statsFields || ["price", "percent", "angle"];
            const parts = [];
            if (flds.includes("price")) parts.push(`${diff >= 0 ? "+" : ""}${diff.toFixed(2)}`);
            if (flds.includes("percent")) parts.push(`(${pct.toFixed(2)}%)`);
            if (flds.includes("angle")) parts.push(`${ang.toFixed(1)}°`);
            if (flds.includes("bars") && shape.pts[0]?.time != null && shape.pts[1]?.time != null) {
              const mins = Math.round(Math.abs(shape.pts[1].time - shape.pts[0].time) / 60);
              parts.push(`${mins}m`);
            }
            if (parts.length) {
              ctx.font = "600 11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
              const pos = shape.statsPos || "left";
              const sx = pos === "right" ? b.x + 6 : pos === "center" ? (a.x + b.x) / 2 : a.x + 6;
              const sy = pos === "right" ? b.y - 8 : pos === "center" ? (a.y + b.y) / 2 - 12 : a.y - 8;
              ctx.fillText(parts.join(" "), sx, sy);
            }
          }
        }
        break;
      }

      case "ray":
      case "ext": {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const k = 4000 / len;
        ctx.beginPath();
        ctx.moveTo(shape.tool === "ext" ? a.x - dx * k : a.x, shape.tool === "ext" ? a.y - dy * k : a.y);
        ctx.lineTo(b.x + dx * k, b.y + dy * k);
        ctx.stroke();
        break;
      }

      case "arrow":
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.setLineDash([]);
        drawArrowHead(a.x, a.y, b.x, b.y, col);
        break;

      case "hline":
        strokeLineWithTextGap(shape, 0, a.y, chartRect.width, a.y, chartRect.width * 0.5, a.y, 0, { x: 0, y: a.y }, { x: chartRect.width, y: a.y }, showTextHint);
        if (shape.showEndpointPrices !== false && state.config.showPriceLabels && shape.pts[0]?.price != null) {
          drawAxisPriceTag(a.y, shape.pts[0].price, col);
        }
        break;

      case "hray":
        strokeLineWithTextGap(shape, a.x, a.y, chartRect.width, a.y, Math.min(chartRect.width - 60, a.x + 80), a.y, 0, a, { x: chartRect.width, y: a.y }, showTextHint);
        if (shape.showEndpointPrices !== false && state.config.showPriceLabels && shape.pts[0]?.price != null) {
          drawAxisPriceTag(a.y, shape.pts[0].price, col);
        }
        break;

      case "vline":
        strokeLineWithTextGap(shape, a.x, 0, a.x, chartRect.height, a.x, chartRect.height * 0.3, -Math.PI / 2, null, null, showTextHint);
        if (shape.showTime !== false && shape.pts[0]?.time != null) {
          drawAxisTimeTag(a.x, shape.pts[0].time, col);
        }
        break;

      case "cross":
        ctx.beginPath();
        ctx.moveTo(0, a.y);
        ctx.lineTo(chartRect.width, a.y);
        ctx.moveTo(a.x, 0);
        ctx.lineTo(a.x, chartRect.height);
        ctx.stroke();
        break;

      case "box": {
        const x = shape.extendLeft ? 0 : Math.min(a.x, b.x);
        const right = shape.extendRight ? chartRect.width : Math.max(a.x, b.x);
        const y = Math.min(a.y, b.y);
        const w = right - x;
        const h = Math.abs(b.y - a.y);
        if (shape.showFill !== false && fillOp > 0) {
          ctx.fillStyle = fillCol;
          ctx.globalAlpha = fillOp;
          ctx.fillRect(x, y, w, h);
        }
        if (shape.showBorder !== false && lineOp > 0) {
          ctx.globalAlpha = lineOp;
          ctx.strokeStyle = col;
          ctx.lineWidth = shape.lineWidth || 2;
          setLineDash(shape.lineStyle || "solid");
          ctx.strokeRect(x, y, w, h);
        }
        const hAlign = shape.textAlign || "center";
        const vAlign = shape.textVAlign || "middle";
        const hasTextOrHint = !!(shape.text || showTextHint);
        const boxTextShape = { ...shape, textAlign: hAlign, textVAlign: vAlign };
        if (shape.showMidline !== false) {
          ctx.save();
          ctx.strokeStyle = shape.midlineColor || col;
          ctx.lineWidth = shape.midlineWidth || 1;
          ctx.globalAlpha = shape.midlineOpacity ?? 1;
          setLineDash(shape.midlineStyle || "dash");
          if (hasTextOrHint && vAlign === "middle") {
            strokeLineWithTextGap(
              boxTextShape,
              x, y + h / 2, right, y + h / 2,
              x + w / 2, y + h / 2, 0,
              { x, y: y + h / 2 }, { x: right, y: y + h / 2 },
              showTextHint
            );
            shape._textEditRect = boxTextShape._textEditRect;
          } else {
            ctx.beginPath();
            ctx.moveTo(x, y + h / 2);
            ctx.lineTo(right, y + h / 2);
            ctx.stroke();
          }
          ctx.restore();
        }
        if (hasTextOrHint && (vAlign !== "middle" || shape.showMidline === false)) {
          const tx = hAlign === "left" ? x + 8 : hAlign === "right" ? right - 8 : x + w / 2;
          const ty = vAlign === "top" ? y : vAlign === "bottom" ? y + h : y + h / 2;
          drawShapeText(boxTextShape, tx, ty, 0, null, null, showTextHint);
          shape._textEditRect = boxTextShape._textEditRect;
        }
        break;
      }

      case "channel":
      case "flatchannel":
      case "disjointchannel": {
        const c = pts[2] || { x: b.x, y: a.y + 50 };
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const { p2a, p2b } = getChannelGeometry(shape, a, b, c);
        const len1 = Math.hypot(dx, dy) || 1;
        const len2 = Math.hypot(p2b.x - p2a.x, p2b.y - p2a.y) || 1;
        const k1 = 4000 / len1;
        const k2 = 4000 / len2;
        const l1a = shape.extendLeft ? { x: a.x - dx * k1, y: a.y - dy * k1 } : a;
        const l1b = shape.extendRight ? { x: b.x + dx * k1, y: b.y + dy * k1 } : b;
        const l2a = shape.extendLeft ? { x: p2a.x - (p2b.x - p2a.x) * k2, y: p2a.y - (p2b.y - p2a.y) * k2 } : p2a;
        const l2b = shape.extendRight ? { x: p2b.x + (p2b.x - p2a.x) * k2, y: p2b.y + (p2b.y - p2a.y) * k2 } : p2b;

        if (shape.showFill !== false && fillOp > 0) {
          ctx.save();
          ctx.fillStyle = fillCol;
          ctx.globalAlpha = fillOp;
          ctx.beginPath();
          ctx.moveTo(l1a.x, l1a.y);
          ctx.lineTo(l1b.x, l1b.y);
          ctx.lineTo(l2b.x, l2b.y);
          ctx.lineTo(l2a.x, l2a.y);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.beginPath();
        ctx.moveTo(l1a.x, l1a.y);
        ctx.lineTo(l1b.x, l1b.y);
        ctx.moveTo(l2a.x, l2a.y);
        ctx.lineTo(l2b.x, l2b.y);
        ctx.stroke();
        const mLeft = { x: (l1a.x + l2a.x) / 2, y: (l1a.y + l2a.y) / 2 };
        const mRight = { x: (l1b.x + l2b.x) / 2, y: (l1b.y + l2b.y) / 2 };
        const cx = (a.x + b.x + p2a.x + p2b.x) / 4;
        const cy = (a.y + b.y + p2a.y + p2b.y) / 4;
        let rot = Math.atan2(mRight.y - mLeft.y, mRight.x - mLeft.x);
        if (rot > Math.PI / 2) rot -= Math.PI;
        else if (rot < -Math.PI / 2) rot += Math.PI;
        if (shape.showMidline !== false) {
          ctx.save();
          if (shape.text && typeof getShapeTextLayout === "function") {
            const lay = getShapeTextLayout(shape, cx, cy, rot, mLeft, mRight, false);
            if (lay) {
              ctx.beginPath();
              ctx.rect(0, 0, chartRect.width, chartRect.height);
              ctx.save();
              ctx.translate(lay.tx, lay.ty);
              ctx.rotate(lay.rot);
              ctx.rect(lay.boxLeft - 4, lay.boxTop - 2, lay.maxW + 8, lay.totalH + 4);
              ctx.restore();
              ctx.clip("evenodd");
            }
          }
          if (shape.midlineColor) ctx.strokeStyle = shape.midlineColor;
          if (shape.midlineWidth) ctx.lineWidth = shape.midlineWidth;
          if (shape.midlineOpacity !== undefined) ctx.globalAlpha = lineOp * shape.midlineOpacity;
          setLineDash(shape.midlineStyle || "dash");
          ctx.beginPath();
          ctx.moveTo(mLeft.x, mLeft.y);
          ctx.lineTo(mRight.x, mRight.y);
          ctx.stroke();
          ctx.restore();
        }
        drawShapeText(shape, cx, cy, rot, mLeft, mRight, showTextHint);
        break;
      }

      case "regression": {
        const tv = frameTv || tvChart();
        let drawn = false;
        shape._regHandles = null;
        shape._regCorners = null;
        shape._regEdges = null;
        shape._regBounds = null;
        if (isDrafting) {
          const ch = ctx.canvas.height;
          ctx.save();
          ctx.strokeStyle = "rgba(120, 123, 134, 0.75)";
          ctx.lineWidth = 1;
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(a.x, 0);
          ctx.lineTo(a.x, ch);
          ctx.moveTo(b.x, 0);
          ctx.lineTo(b.x, ch);
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          ctx.restore();
          break;
        }
        if (tv && Number.isFinite(a.x) && Number.isFinite(b.x)) {
          const i0 = Math.round(tv.ts.coordinateToFloatIndex(a.x));
          const i1 = Math.round(tv.ts.coordinateToFloatIndex(b.x));
          if (Number.isFinite(i0) && Number.isFinite(i1)) {
            const sIdx = Math.min(i0, i1);
            const eIdx = Math.max(i0, i1);
            const src = shape.regSource || "open";
            const pickVal = (bar) => {
              if (!bar || typeof bar[1] !== "number") return null;
              if (src === "high") return bar[2];
              if (src === "low") return bar[3];
              if (src === "close") return bar[4];
              if (src === "hl2") return (bar[2] + bar[3]) / 2;
              if (src === "hlc3") return (bar[2] + bar[3] + bar[4]) / 3;
              if (src === "ohlc4") return (bar[1] + bar[2] + bar[3] + bar[4]) / 4;
              return bar[1];
            };
            const xs = [];
            const ys = [];
            for (let idx = sIdx; idx <= eIdx; idx++) {
              const val = pickVal(tv.series.bars().valueAt(idx));
              if (typeof val === "number" && Number.isFinite(val)) {
                xs.push(idx - sIdx);
                ys.push(val);
              }
            }
            if (xs.length >= 2) {
              const n = xs.length;
              let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
              for (let i = 0; i < n; i++) {
                sx += xs[i];
                sy += ys[i];
                sxx += xs[i] * xs[i];
                syy += ys[i] * ys[i];
                sxy += xs[i] * ys[i];
              }
              const denomX = n * sxx - sx * sx;
              const denomY = n * syy - sy * sy;
              const slope = denomX ? (n * sxy - sx * sy) / denomX : 0;
              const intercept = (sy - slope * sx) / n;
              const pearsonR = denomX > 0 && denomY > 0 ? (n * sxy - sx * sy) / Math.sqrt(denomX * denomY) : 0;
              let sqErr = 0;
              for (let i = 0; i < n; i++) {
                const err = ys[i] - (slope * xs[i] + intercept);
                sqErr += err * err;
              }
              const stdDev = Math.sqrt(sqErr / n);
              const uDev = shape.regUpperDev ?? 2;
              const lDev = shape.regLowerDev ?? -2;
              const useU = shape.regUseUpper !== false;
              const useL = shape.regUseLower !== false;
              const pA = intercept;
              const pB = slope * (eIdx - sIdx) + intercept;
              const xStart = tv.ts.indexToCoordinate(sIdx);
              const xEnd = tv.ts.indexToCoordinate(eIdx);
              const yMidA = tv.ps.priceToCoordinate(pA, tv.fv);
              const yMidB = tv.ps.priceToCoordinate(pB, tv.fv);
              const yUpA = tv.ps.priceToCoordinate(pA + stdDev * uDev, tv.fv);
              const yUpB = tv.ps.priceToCoordinate(pB + stdDev * uDev, tv.fv);
              const yDnA = tv.ps.priceToCoordinate(pA + stdDev * lDev, tv.fv);
              const yDnB = tv.ps.priceToCoordinate(pB + stdDev * lDev, tv.fv);
              if ([xStart, xEnd, yMidA, yMidB, yUpA, yUpB, yDnA, yDnB].every(Number.isFinite)) {
                const baseCol = shape.regBaseColor || "#f23645";
                const upCol = shape.regUpColor || "#2962ff";
                const dnCol = shape.regDownColor || "#2962ff";
                const rdx = xEnd - xStart;
                const rdy = yMidB - yMidA;
                const rk = 4000 / (Math.hypot(rdx, rdy) || 1);
                const x1e = shape.extendLeft ? xStart - rdx * rk : xStart;
                const x2e = shape.extendRight ? xEnd + rdx * rk : xEnd;
                const dyL = shape.extendLeft ? -rdy * rk : 0;
                const dyR = shape.extendRight ? rdy * rk : 0;
                if (shape.showFill !== false) {
                  ctx.save();
                  ctx.globalAlpha = 0.22;
                  if (useU) {
                    ctx.fillStyle = upCol;
                    ctx.beginPath();
                    ctx.moveTo(x1e, yUpA + dyL);
                    ctx.lineTo(x2e, yUpB + dyR);
                    ctx.lineTo(x2e, yMidB + dyR);
                    ctx.lineTo(x1e, yMidA + dyL);
                    ctx.closePath();
                    ctx.fill();
                  }
                  if (useL) {
                    ctx.fillStyle = baseCol;
                    ctx.beginPath();
                    ctx.moveTo(x1e, yMidA + dyL);
                    ctx.lineTo(x2e, yMidB + dyR);
                    ctx.lineTo(x2e, yDnB + dyR);
                    ctx.lineTo(x1e, yDnA + dyL);
                    ctx.closePath();
                    ctx.fill();
                  }
                  ctx.restore();
                }
                ctx.save();
                if (useU && shape.regShowUp !== false) {
                  ctx.strokeStyle = upCol;
                  ctx.beginPath();
                  ctx.moveTo(x1e, yUpA + dyL);
                  ctx.lineTo(x2e, yUpB + dyR);
                  ctx.stroke();
                }
                if (useL && shape.regShowDown !== false) {
                  ctx.strokeStyle = dnCol;
                  ctx.beginPath();
                  ctx.moveTo(x1e, yDnA + dyL);
                  ctx.lineTo(x2e, yDnB + dyR);
                  ctx.stroke();
                }
                if (shape.regShowBase !== false) {
                  ctx.strokeStyle = baseCol;
                  setLineDash("dash");
                  ctx.beginPath();
                  ctx.moveTo(x1e, yMidA + dyL);
                  ctx.lineTo(x2e, yMidB + dyR);
                  ctx.stroke();
                }
                if (shape.regShowPearson !== false) {
                  ctx.fillStyle = upCol;
                  ctx.font = "11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
                  ctx.fillText(pearsonR.toFixed(6), xStart, Math.max(yUpA, yDnA) + 14);
                }
                ctx.restore();
                shape._regHandles = i0 <= i1
                  ? [{ x: xStart, y: yMidA }, { x: xEnd, y: yMidB }]
                  : [{ x: xEnd, y: yMidB }, { x: xStart, y: yMidA }];
                shape._regCorners = [
                  { x: xStart, y: yUpA },
                  { x: xEnd, y: yUpB },
                  { x: xStart, y: yDnA },
                  { x: xEnd, y: yDnB },
                ];
                shape._regEdges = i0 <= i1 ? [xStart, xEnd] : [xEnd, xStart];
                shape._regBounds = {
                  minX: Math.min(xStart, xEnd),
                  maxX: Math.max(xStart, xEnd),
                  minY: Math.min(yUpA, yUpB, yDnA, yDnB),
                  maxY: Math.max(yUpA, yUpB, yDnA, yDnB),
                };
                drawn = true;
              }
            }
          }
        }
        if (!drawn) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        break;
      }

      case "fibo":
        drawFiboShape(shape, rc);
        break;

      case "long":
      case "short":
        drawLongShortShape(shape, rc);
        break;

      case "measure":
      case "daterange":
      case "datepricerange": {
        // TradingView look: fill, edge lines, arrows from start to end, label under / over the box.
        drawMeasureBox(ctx, a, b, shape.tool, rangeShapeLines(shape, frameTv || tvChart()), null, rangeShapeStyle(shape));
        break;
      }

      case "infoline":
      case "trendangle": {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const ang = (-Math.atan2(dy, dx) * 180) / Math.PI;
        if (shape.tool === "trendangle") {
          ctx.save();
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(a.x + Math.max(40, Math.abs(dx) * 0.5), a.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(a.x, a.y, 24, dy < 0 ? Math.atan2(dy, dx) : 0, dy < 0 ? 0 : Math.atan2(dy, dx));
          ctx.stroke();
          ctx.fillText(`${ang.toFixed(1)}°`, a.x + 28, a.y + (dy < 0 ? -6 : 14));
          ctx.restore();
        } else {
          const p1 = shape.pts[0]?.price;
          const p2 = shape.pts[1]?.price;
          const diff = p1 != null && p2 != null ? p2 - p1 : 0;
          const pct = p1 ? (diff / p1) * 100 : 0;
          const lbl = p1 != null && p2 != null ? `${diff >= 0 ? "+" : ""}${diff.toFixed(2)} (${pct.toFixed(2)}%) · ${ang.toFixed(1)}°` : `${ang.toFixed(1)}°`;
          ctx.font = "600 11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
          const tw = ctx.measureText(lbl).width + 12;
          ctx.fillStyle = "rgba(30,34,45,0.9)";
          ctx.beginPath();
          ctx.roundRect((a.x + b.x) / 2 - tw / 2, (a.y + b.y) / 2 - 22, tw, 18, 4);
          ctx.fill();
          ctx.fillStyle = col;
          ctx.fillText(lbl, (a.x + b.x) / 2 - tw / 2 + 6, (a.y + b.y) / 2 - 9);
        }
        break;
      }

      case "circle": {
        const rad = Math.hypot(b.x - a.x, b.y - a.y);
        ctx.fillStyle = fillCol;
        ctx.globalAlpha = fillOp;
        ctx.beginPath();
        ctx.arc(a.x, a.y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = lineOp;
        ctx.beginPath();
        ctx.arc(a.x, a.y, rad, 0, Math.PI * 2);
        ctx.stroke();
        drawShapeText(shape, a.x, a.y, 0);
        break;
      }

      case "ellipse": {
        const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        const rx = Math.max(4, Math.abs(b.x - a.x) / 2);
        const ry = Math.max(4, Math.abs(b.y - a.y) / 2);
        ctx.fillStyle = fillCol;
        ctx.globalAlpha = fillOp;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = lineOp;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        drawShapeText(shape, cx, cy, 0);
        break;
      }

      case "triangle": {
        const c = pts[2] || { x: a.x, y: b.y };
        ctx.fillStyle = fillCol;
        ctx.globalAlpha = fillOp;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = lineOp;
        ctx.stroke();
        drawShapeText(shape, (a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, 0);
        break;
      }

      case "pitchfork":
      case "schiff":
      case "modschiff":
      case "inside": {
        const c = pts[2] || { x: b.x, y: b.y + 40 };
        let origin = a;
        let tine1 = b;
        let tine2 = c;
        let mid = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 };
        if (shape.tool === "schiff") {
          origin = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        } else if (shape.tool === "modschiff") {
          origin = { x: a.x, y: (a.y + b.y) / 2 };
        } else if (shape.tool === "inside") {
          origin = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          tine1 = a;
          tine2 = b;
          mid = c;
        }
        const dx = mid.x - origin.x;
        const dy = mid.y - origin.y;
        const len = Math.hypot(dx, dy) || 1;
        const k = 4000 / len;
        if (shape.showFill !== false && fillOp > 0) {
          ctx.save();
          ctx.fillStyle = fillCol;
          ctx.globalAlpha = fillOp * 0.6;
          ctx.beginPath();
          ctx.moveTo(tine1.x, tine1.y);
          ctx.lineTo(tine1.x + dx * k, tine1.y + dy * k);
          ctx.lineTo(tine2.x + dx * k, tine2.y + dy * k);
          ctx.lineTo(tine2.x, tine2.y);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.beginPath();
        ctx.moveTo(tine1.x, tine1.y);
        ctx.lineTo(tine2.x, tine2.y);
        ctx.moveTo(origin.x, origin.y);
        ctx.lineTo(mid.x + dx * k, mid.y + dy * k);
        ctx.moveTo(tine1.x, tine1.y);
        ctx.lineTo(tine1.x + dx * k, tine1.y + dy * k);
        ctx.moveTo(tine2.x, tine2.y);
        ctx.lineTo(tine2.x + dx * k, tine2.y + dy * k);
        ctx.stroke();
        break;
      }

      case "fibchannel": {
        const c = pts[2] || { x: b.x, y: a.y + 50 };
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const lineYAtC = Math.abs(dx) > 1 ? a.y + (dy * (c.x - a.x)) / dx : a.y;
        const dyOff = c.y - lineYAtC;
        const lvlObjs = getShapeLevels(shape);
        const lvls = lvlObjs.map((o) => o.l);
        const k = 4000 / (Math.hypot(dx, dy) || 1);
        ctx.font = "11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
        for (let i = 0; i < lvls.length; i++) {
          const l = lvls[i];
          const oy = l * dyOff;
          const x1 = shape.extendLeft ? a.x - dx * k : a.x;
          const y1 = (shape.extendLeft ? a.y - dy * k : a.y) + oy;
          const x2 = shape.extendRight ? b.x + dx * k : b.x;
          const y2 = (shape.extendRight ? b.y + dy * k : b.y) + oy;
          if (i < lvls.length - 1 && shape.showFill !== false && fillOp > 0) {
            const oyNext = lvls[i + 1] * dyOff;
            ctx.save();
            ctx.fillStyle = fillCol;
            ctx.globalAlpha = fillOp * (i % 2 === 0 ? 0.9 : 0.5);
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.lineTo(x2, y2 - oy + oyNext);
            ctx.lineTo(x1, y1 - oy + oyNext);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
          ctx.strokeStyle = lvlObjs[i].color || col;
          ctx.fillStyle = lvlObjs[i].color || col;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.fillText(String(l), b.x + 6, b.y + oy + 4);
        }
        break;
      }

      case "fibfan": {
        /** @type {[number, string][]} */
        const lvls = getShapeLevels(shape).map((o) => [o.l, o.color || col]);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const xMin = Math.min(a.x, b.x);
        const yMin = Math.min(a.y, b.y);
        ctx.save();
        ctx.fillStyle = fillCol || "#2962ff";
        ctx.globalAlpha = 0.08;
        ctx.fillRect(xMin, yMin, Math.abs(dx), Math.abs(dy));
        ctx.globalAlpha = 0.7;
        ctx.strokeStyle = "rgba(21, 56, 153, 0.8)";
        ctx.lineWidth = 1;
        for (const [l] of lvls) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y + dy * l);
          ctx.lineTo(b.x, a.y + dy * l);
          ctx.moveTo(a.x + dx * l, a.y);
          ctx.lineTo(a.x + dx * l, b.y);
          ctx.stroke();
        }
        ctx.restore();
        ctx.font = "11px sans-serif";
        for (const [l, lc] of lvls) {
          ctx.strokeStyle = lc;
          ctx.fillStyle = lc;
          if (l > 0) {
            for (const target of [{ x: b.x, y: a.y + dy * l }, { x: a.x + dx * l, y: b.y }]) {
              const rdx = target.x - a.x;
              const rdy = target.y - a.y;
              const rk = 4000 / (Math.hypot(rdx, rdy) || 1);
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(a.x + rdx * rk, a.y + rdy * rk);
              ctx.stroke();
            }
          }
          ctx.fillText(String(l), b.x + 4, a.y + dy * l + 4);
        }
        break;
      }

      case "fibarcs":
      case "fibcircles": {
        const rad = Math.hypot(b.x - a.x, b.y - a.y);
        /** @type {[number, string][]} */
        const lvls = getShapeLevels(shape).map((o) => [o.l, o.color || col]);
        ctx.save();
        ctx.strokeStyle = "#808080";
        setLineDash("dash");
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
        const isArc = shape.tool === "fibarcs";
        const center = isArc ? b : a;
        const startA = b.y >= a.y ? Math.PI : 0;
        const endA = b.y >= a.y ? Math.PI * 2 : Math.PI;
        ctx.font = "11px sans-serif";
        for (const [l, lc] of lvls) {
          const r = Math.max(2, rad * l);
          ctx.strokeStyle = lc;
          ctx.fillStyle = lc;
          ctx.beginPath();
          ctx.arc(center.x, center.y, r, isArc ? startA : 0, isArc ? endA : Math.PI * 2);
          ctx.stroke();
          ctx.fillText(String(l), center.x + 3, center.y + (isArc && b.y >= a.y ? -r - 3 : r + 11));
        }
        break;
      }

      case "pitchfan": {
        const c = pts[2] || { x: b.x, y: b.y + 40 };
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.stroke();
        /** @type {[number, string][]} */
        const pLvls = [[0, "#F23645"], [0.5, "#00bcd4"], [1, "#2962FF"]];
        for (const [f, lc] of pLvls) {
          const tx = b.x + (c.x - b.x) * f;
          const ty = b.y + (c.y - b.y) * f;
          const rdx = tx - a.x;
          const rdy = ty - a.y;
          const rk = 4000 / (Math.hypot(rdx, rdy) || 1);
          ctx.strokeStyle = lc;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(a.x + rdx * rk, a.y + rdy * rk);
          ctx.stroke();
        }
        break;
      }

      case "timecycles": {
        const step = Math.max(Math.abs(b.x - a.x), 12);
        const r = step / 2;
        const startX = Math.min(a.x, b.x) % step;
        ctx.save();
        ctx.strokeStyle = shape.color || "#159980";
        ctx.fillStyle = "rgba(106, 168, 79, 0.28)";
        for (let cx = startX; cx < chartRect.width + step; cx += step) {
          ctx.beginPath();
          ctx.arc(cx + r, a.y, r, Math.PI, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
        break;
      }

      case "gannfixed":
      case "gannsquare": {
        const x = Math.min(a.x, b.x);
        const y = Math.min(a.y, b.y);
        const w = Math.max(12, Math.abs(b.x - a.x));
        const h = Math.max(12, Math.abs(b.y - a.y));
        /** @type {[number, number, string][]} */
        const fanRatios = [
          [1, 8, "#B39DDB"], [1, 4, "#808080"], [1, 3, "#FF9800"], [1, 2, "#00bcd4"],
          [1, 1, "#4caf50"], [2, 1, "#089981"], [3, 1, "#2962FF"], [4, 1, "#9c27b0"], [8, 1, "#F23645"],
        ];
        /** @type {[number, string][]} */
        const arcFracs = [
          [0.25, "#FF9800"], [0.382, "#00bcd4"], [0.5, "#4caf50"], [0.618, "#089981"], [1, "#808080"],
        ];
        ctx.save();
        ctx.strokeStyle = shape.color || "#787b86";
        ctx.lineWidth = 1.2;
        ctx.strokeRect(x, y, w, h);
        for (const [f, fc] of arcFracs) {
          ctx.strokeStyle = fc;
          ctx.globalAlpha = 0.65;
          ctx.beginPath();
          ctx.ellipse(x, y + h, w * f, h * f, 0, -Math.PI / 2, 0);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(x + w * f, y);
          ctx.lineTo(x + w * f, y + h);
          ctx.moveTo(x, y + h * f);
          ctx.lineTo(x + w, y + h * f);
          ctx.stroke();
        }
        for (const [rx, ry, fc] of fanRatios) {
          ctx.strokeStyle = fc;
          ctx.globalAlpha = 0.8;
          ctx.beginPath();
          ctx.moveTo(x, y + h);
          if (rx >= ry) ctx.lineTo(x + w, y + h - (h * ry) / rx);
          else ctx.lineTo(x + (w * rx) / ry, y);
          ctx.stroke();
        }
        ctx.restore();
        break;
      }

      case "sineline": {
        const period = Math.max(Math.abs(b.x - a.x) * 2, 24);
        const amp = (b.y - a.y) / 2;
        const midY = (a.y + b.y) / 2;
        ctx.beginPath();
        for (let sx = 0; sx <= chartRect.width; sx += 3) {
          const phase = ((sx - a.x) / period) * Math.PI * 2 - Math.PI / 2;
          const sy = midY - amp * Math.sin(phase);
          if (sx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        break;
      }

      case "fibext": {
        const c = pts[2] || b;
        const lvls = getShapeLevels(shape);
        const x1 = Math.min(a.x, b.x, c.x), x2 = Math.max(a.x, b.x, c.x, c.x + 120);
        const span = b.y - a.y;
        ctx.font = "11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
        for (const { l, color: lc } of lvls) {
          const y = c.y + l * span;
          ctx.strokeStyle = lc || col;
          ctx.fillStyle = lc || col;
          ctx.beginPath();
          ctx.moveTo(c.x, y);
          ctx.lineTo(x2, y);
          ctx.stroke();
          ctx.fillText(String(l), c.x + 4, y - 3);
        }
        ctx.strokeStyle = col;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.stroke();
        break;
      }

      case "fibtime": {
        const dx = b.x - a.x;
        const fibs = Array.isArray(shape.fibTimeLevels) ? shape.fibTimeLevels : [0, 1, 2, 3, 5, 8, 13, 21];
        ctx.font = "11px sans-serif";
        for (const f of fibs) {
          const fx = a.x + dx * f;
          const lc = shape.fibTimeOneColor ? col : ((shape.fibTimeColors && shape.fibTimeColors[String(f)]) || col);
          ctx.strokeStyle = lc;
          ctx.fillStyle = lc;
          ctx.beginPath();
          ctx.moveTo(fx, 0);
          ctx.lineTo(fx, chartRect.height);
          ctx.stroke();
          if (shape.showFibLevels !== false) {
            ctx.fillText(String(f), fx + 3, 16);
          }
        }
        break;
      }

      case "cyclic": {
        const step = Math.max(10, Math.abs(b.x - a.x));
        for (let cx = a.x; cx < chartRect.width; cx += step) {
          ctx.beginPath();
          ctx.moveTo(cx, 0);
          ctx.lineTo(cx, chartRect.height);
          ctx.stroke();
        }
        break;
      }

      case "gannbox": {
        const x1 = a.x, x2 = b.x;
        const yStart = shape.gannReverse ? b.y : a.y;
        const yEnd = shape.gannReverse ? a.y : b.y;
        const defLvls = [0, 0.25, 0.382, 0.5, 0.618, 0.75, 1];
        const pLvls = (shape.gannPriceLevels || defLvls).slice().sort((m, n) => m - n);
        const tLvls = (shape.gannTimeLevels || defLvls).slice().sort((m, n) => m - n);
        const oneCol = shape.gannOneColorVal || col;
        const pBgOp = shape.gannPriceBgOpacity ?? 0.12;
        const tBgOp = shape.gannTimeBgOpacity ?? 0.12;

        const stripRgbaAlpha = (c) => (typeof c === "string" ? c.replace(/^rgba\(\s*(\d+\s*,\s*\d+\s*,\s*\d+)\s*,[^)]+\)$/i, "rgb($1)") : c);
        if (shape.gannPriceBg !== false && pBgOp > 0 && pLvls.length >= 2) {
          for (let i = 0; i < pLvls.length - 1; i++) {
            const l0 = pLvls[i], l1 = pLvls[i + 1];
            const py0 = yStart + l0 * (yEnd - yStart);
            const py1 = yStart + l1 * (yEnd - yStart);
            const lc = shape.gannOneColor ? oneCol : ((shape.gannPriceColors && (shape.gannPriceColors[String(l1)] || shape.gannPriceColors[String(l0)])) || col);
            ctx.fillStyle = stripRgbaAlpha(lc);
            ctx.globalAlpha = pBgOp;
            ctx.fillRect(Math.min(x1, x2), Math.min(py0, py1), Math.abs(x2 - x1), Math.abs(py1 - py0));
          }
        }
        if (shape.gannTimeBg && tBgOp > 0 && tLvls.length >= 2) {
          for (let i = 0; i < tLvls.length - 1; i++) {
            const l0 = tLvls[i], l1 = tLvls[i + 1];
            const px0 = x1 + l0 * (x2 - x1);
            const px1 = x1 + l1 * (x2 - x1);
            const lc = shape.gannOneColor ? oneCol : ((shape.gannTimeColors && (shape.gannTimeColors[String(l1)] || shape.gannTimeColors[String(l0)])) || col);
            ctx.fillStyle = stripRgbaAlpha(lc);
            ctx.globalAlpha = tBgOp;
            ctx.fillRect(Math.min(px0, px1), Math.min(yStart, yEnd), Math.abs(px1 - px0), Math.abs(yEnd - yStart));
          }
        }

        ctx.globalAlpha = lineOp;
        ctx.font = `11px ${UI_FONT_STACK}`;
        const xMin = Math.min(x1, x2), xMax = Math.max(x1, x2);
        const yMin = Math.min(yStart, yEnd), yMax = Math.max(yStart, yEnd);
        for (const l of pLvls) {
          const gy = yStart + l * (yEnd - yStart);
          const lc = shape.gannOneColor ? oneCol : ((shape.gannPriceColors && shape.gannPriceColors[String(l)]) || col);
          ctx.strokeStyle = lc;
          ctx.fillStyle = lc;
          ctx.beginPath();
          ctx.moveTo(xMin, gy);
          ctx.lineTo(xMax, gy);
          ctx.stroke();
          if (shape.gannLeftLabels) {
            ctx.textAlign = "right";
            ctx.fillText(String(l), xMin - 6, gy + 4);
          }
          if (shape.gannRightLabels !== false) {
            ctx.textAlign = "left";
            ctx.fillText(String(l), xMax + 6, gy + 4);
          }
        }
        for (const l of tLvls) {
          const gx = x1 + l * (x2 - x1);
          const lc = shape.gannOneColor ? oneCol : ((shape.gannTimeColors && shape.gannTimeColors[String(l)]) || col);
          ctx.strokeStyle = lc;
          ctx.fillStyle = lc;
          ctx.beginPath();
          ctx.moveTo(gx, yMin);
          ctx.lineTo(gx, yMax);
          ctx.stroke();
          ctx.textAlign = "center";
          if (shape.gannTopLabels) ctx.fillText(String(l), gx, yMin - 6);
          if (shape.gannBottomLabels !== false) ctx.fillText(String(l), gx, yMax + 14);
        }
        ctx.textAlign = "start";
        if (shape.gannAngles !== false) {
          ctx.strokeStyle = shape.gannOneColor ? oneCol : (shape.gannAnglesColor || col);
          ctx.beginPath();
          ctx.moveTo(x1, yStart);
          ctx.lineTo(x2, yEnd);
          ctx.moveTo(x1, yEnd);
          ctx.lineTo(x2, yStart);
          ctx.stroke();
        }
        break;
      }

      case "gannfan": {
        const dx = b.x - a.x, dy = b.y - a.y;
        const k = 4000 / (Math.hypot(dx, dy) || 1);
        const rays = getShapeLevels(shape).map((o) => ({ r: o.l, label: gannRatioLabel(o.l), color: o.color }));
        const ptsEnd = rays.map((ray) => ({
          ...ray,
          ex: a.x + dx * k,
          ey: a.y + dy * ray.r * k,
        }));
        if (ptsEnd.length > 1 && shape.showFill !== false && fillOp > 0) {
          ctx.save();
          ctx.fillStyle = fillCol;
          ctx.globalAlpha = fillOp;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(ptsEnd[0].ex, ptsEnd[0].ey);
          ctx.lineTo(ptsEnd[ptsEnd.length - 1].ex, ptsEnd[ptsEnd.length - 1].ey);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.save();
        ctx.font = "11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "bottom";
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        for (const ray of ptsEnd) {
          ctx.strokeStyle = ray.color || col;
          ctx.fillStyle = ray.color || col;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(ray.ex, ray.ey);
          ctx.stroke();
          const lx = a.x + dx * 0.55;
          const ly = a.y + dy * ray.r * 0.55;
          if (Number.isFinite(lx) && Number.isFinite(ly)) {
            ctx.fillText(ray.label, lx + 4, ly - 3);
          }
        }
        ctx.restore();
        break;
      }

      case "arrowup":
      case "arrowdown": {
        // Own colour (Style tab / toolbar), length and width; old marks are upgraded once.
        ensureArrowMarkStyle(shape);
        const g = getArrowMarkGeometry(shape, a);
        ctx.fillStyle = shape.color || col;
        ctx.beginPath();
        ctx.moveTo(g.poly[0].x, g.poly[0].y);
        for (let i = 1; i < g.poly.length; i++) ctx.lineTo(g.poly[i].x, g.poly[i].y);
        ctx.closePath();
        ctx.fill();
        break;
      }

      case "pricelabel": {
        const txt = formatAnnotationPrice(shape.pts[0]?.price);
        const fSize = shape.fontSize || 14;
        ctx.save();
        ctx.font = `700 ${fSize}px ${ANNOTATION_TEXT_FONT}`;
        const padX = 12;
        const padY = 6;
        const bw = Math.max(54, Math.ceil(ctx.measureText(txt).width) + padX * 2);
        const bh = fSize + padY * 2;
        const bx = a.x + 14;
        const by = a.y - bh - 12;
        const bg = shape.fillColor || col || "#2962ff";
        ctx.fillStyle = bg;
        ctx.globalAlpha = annotationFillAlpha(shape, 1);
        const r = 5;
        ctx.beginPath();
        ctx.moveTo(bx + r, by);
        ctx.lineTo(bx + bw - r, by);
        ctx.arcTo(bx + bw, by, bx + bw, by + r, r);
        ctx.lineTo(bx + bw, by + bh - r);
        ctx.arcTo(bx + bw, by + bh, bx + bw - r, by + bh, r);
        ctx.lineTo(bx + 18, by + bh);
        ctx.lineTo(a.x, a.y);
        ctx.lineTo(bx + 3, by + bh - 2);
        ctx.arcTo(bx, by + bh, bx, by + bh - r, r);
        ctx.lineTo(bx, by + r);
        ctx.arcTo(bx, by, bx + r, by, r);
        ctx.closePath();
        ctx.fill();
        strokeAnnotationBorder(shape);
        ctx.globalAlpha = 1;
        ctx.fillStyle = shape.textColor || "#ffffff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(txt, bx + bw / 2, by + bh / 2 + 0.5);
        ctx.restore();
        shape._hitRects = [
          { x: bx, y: by, w: bw, h: bh },
          { x: a.x - 6, y: a.y - 6, w: 12, h: 12 },
        ];
        break;
      }

      case "callout": {
        const bPt = shape.pts.length >= 2 ? b : { x: a.x + 88, y: a.y - 46 };
        const info = measureAnnotationText(shape, 14, "#ffffff", "Add text");
        const padX = 12;
        const padY = 8;
        const rw = Math.max(82, Math.ceil(info.textW) + padX * 2);
        const rh = Math.max(32, Math.ceil(info.textH) + padY * 2);
        const rx = bPt.x - rw / 2;
        const ry = bPt.y - rh / 2;
        const bg = shape.fillColor || col || "#0097a7";
        const bgOp = annotationFillAlpha(shape, 0.7);
        const brdCol = shape.borderColor || col || "#0097a7";
        const lw = shape.lineWidth ?? 2;
        drawCalloutBubbleAndTail(rx, ry, rw, rh, 8, a.x, a.y, bg, bgOp, brdCol, lw);
        drawAnnotationLines(shape, info, rx + padX, ry + padY, rw - padX * 2, shape.textAlign || "left");
        shape._hitRects = [
          { x: rx, y: ry, w: rw, h: rh },
          { x: a.x - 8, y: a.y - 8, w: 16, h: 16 },
        ];
        shape._textEditRect = {
          x: rx + padX,
          y: ry + padY,
          w: rw - padX * 2,
          h: rh - padY * 2,
          align: shape.textAlign || "left",
          font: info.font,
          fSize: info.fSize,
          lh: info.lh,
          color: info.textColor,
        };
        break;
      }

      case "textnote": {
        const info = measureAnnotationText(shape, 14, "#131722", "Add text");
        const padX = 10;
        const padY = 7;
        const rw = Math.max(76, Math.ceil(info.textW) + padX * 2);
        const rh = Math.max(30, Math.ceil(info.textH) + padY * 2);
        const rx = b.x - 4;
        const ry = b.y - rh / 2;
        ctx.save();
        ctx.strokeStyle = col || "#787b86";
        ctx.lineWidth = shape.lineWidth || 1;
        setLineDash(shape.lineStyle || "solid");
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.setLineDash([]);
        if (annotationFillAlpha(shape, 1) > 0) {
          ctx.shadowColor = "rgba(0, 0, 0, 0.22)";
          ctx.shadowBlur = 8;
          ctx.shadowOffsetY = 2;
          ctx.fillStyle = shape.fillColor || "#ffffff";
          ctx.globalAlpha = annotationFillAlpha(shape, 1);
          ctx.beginPath();
          ctx.roundRect(rx, ry, rw, rh, 6);
          ctx.fill();
          ctx.shadowColor = "transparent";
        }
        if (shape.drawBorder || isSelected || shape._editingText) {
          ctx.globalAlpha = 1;
          ctx.strokeStyle = (isSelected || shape._editingText) ? "#2962ff" : (shape.borderColor || "#ebebeb");
          ctx.lineWidth = (isSelected || shape._editingText) ? 1.5 : 1;
          ctx.beginPath();
          ctx.roundRect(rx, ry, rw, rh, 6);
          ctx.stroke();
        }
        ctx.restore();
        drawAnnotationLines(shape, info, rx + padX, ry + padY, rw - padX * 2, shape.textAlign || "left");
        shape._hitRects = [{ x: rx, y: ry, w: rw, h: rh }];
        shape._textEditRect = {
          x: rx + padX,
          y: ry + padY,
          w: rw - padX * 2,
          h: rh - padY * 2,
          align: shape.textAlign || "left",
          font: info.font,
          fSize: info.fSize,
          lh: info.lh,
          color: info.textColor,
        };
        break;
      }

      case "pricenote": {
        const priceTxt = formatAnnotationPrice(shape.pts[0]?.price ?? shape.pts[1]?.price);
        const pSize = 12;
        ctx.save();
        ctx.strokeStyle = col || "#2962ff";
        ctx.lineWidth = shape.lineWidth || 1;
        setLineDash(shape.lineStyle || "solid");
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = `700 ${pSize}px ${ANNOTATION_TEXT_FONT}`;
        const bw = Math.max(54, Math.ceil(ctx.measureText(priceTxt).width) + 18);
        const bh = 24;
        const bx = b.x - 4;
        const by = b.y - bh / 2;
        ctx.fillStyle = shape.priceLabelBackgroundColor || shape.fillColor || col || "#2962ff";
        const pnPrevAlpha = ctx.globalAlpha;
        ctx.globalAlpha = pnPrevAlpha * annotationFillAlpha(shape, 1);
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 5);
        ctx.fill();
        ctx.globalAlpha = pnPrevAlpha;
        ctx.fillStyle = shape.priceLabelTextColor || "#ffffff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(priceTxt, bx + bw / 2, by + bh / 2 + 0.5);
        ctx.restore();
        const rects = [{ x: bx, y: by, w: bw, h: bh }];
        if (shape.text || shape._editingText) {
          const info = measureAnnotationText(shape, 13, shape.textColor || col || "#2962ff", "Add text");
          const tx = bx + 2;
          const ty = by - info.textH - 6;
          drawAnnotationLines(shape, info, tx, ty, Math.max(bw, info.textW), "left");
          rects.push({ x: tx - 4, y: ty - 4, w: Math.max(bw, info.textW) + 8, h: info.textH + 8 });
          shape._textEditRect = {
            x: tx,
            y: ty,
            w: Math.max(90, info.textW + 12),
            h: info.textH,
            align: "left",
            font: info.font,
            fSize: info.fSize,
            lh: info.lh,
            color: info.textColor,
          };
        } else {
          shape._textEditRect = {
            x: bx + 2,
            y: by - 22,
            w: Math.max(90, bw),
            h: 18,
            align: "left",
            font: `13px ${ANNOTATION_TEXT_FONT}`,
            fSize: 13,
            lh: 17,
            color: shape.textColor || col || "#2962ff",
          };
        }
        shape._hitRects = rects;
        break;
      }

      case "note": {
        const pinCol = shape.color || "#2962ff";
        ctx.save();
        ctx.fillStyle = pinCol;
        ctx.beginPath();
        ctx.arc(a.x, a.y - 16, 8, Math.PI * 0.85, Math.PI * 0.15, false);
        ctx.quadraticCurveTo(a.x + 8, a.y - 10, a.x, a.y - 3);
        ctx.quadraticCurveTo(a.x - 8, a.y - 10, a.x - 8 * Math.cos(Math.PI * 0.15), a.y - 16 + 8 * Math.sin(Math.PI * 0.15));
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(a.x, a.y - 16, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.restore();
        const rects = [{ x: a.x - 10, y: a.y - 26, w: 20, h: 28 }];
        const showCard = isSelected || isHovered || shape._editingText || !!shape.text;
        if (showCard) {
          const info = measureAnnotationText(shape, 14, "#131722", "Add text");
          const padX = 12;
          const padY = 8;
          const cw = Math.max(120, Math.ceil(info.textW) + padX * 2);
          const ch = Math.max(34, Math.ceil(info.textH) + padY * 2);
          const cx = a.x - cw / 2;
          const cy = a.y - 36 - ch;
          ctx.save();
          ctx.shadowColor = "rgba(0, 0, 0, 0.24)";
          ctx.shadowBlur = 10;
          ctx.shadowOffsetY = 2;
          ctx.fillStyle = shape.fillColor || "#ffffff";
          ctx.globalAlpha = annotationFillAlpha(shape, 1);
          const r = 6;
          ctx.beginPath();
          ctx.moveTo(cx + r, cy);
          ctx.lineTo(cx + cw - r, cy);
          ctx.arcTo(cx + cw, cy, cx + cw, cy + r, r);
          ctx.lineTo(cx + cw, cy + ch - r);
          ctx.arcTo(cx + cw, cy + ch, cx + cw - r, cy + ch, r);
          ctx.lineTo(a.x + 6, cy + ch);
          ctx.lineTo(a.x, cy + ch + 6);
          ctx.lineTo(a.x - 6, cy + ch);
          ctx.lineTo(cx + r, cy + ch);
          ctx.arcTo(cx, cy + ch, cx, cy + ch - r, r);
          ctx.lineTo(cx, cy + r);
          ctx.arcTo(cx, cy, cx + r, cy, r);
          ctx.closePath();
          ctx.fill();
          ctx.shadowColor = "transparent";
          ctx.globalAlpha = 1;
          if (shape.drawBorder || isSelected || shape._editingText) {
            ctx.strokeStyle = (isSelected || shape._editingText) ? "#2962ff" : (shape.borderColor || "#ebebeb");
            ctx.lineWidth = (isSelected || shape._editingText) ? 1.5 : 1;
            ctx.stroke();
          }
          ctx.restore();
          drawAnnotationLines(shape, info, cx + padX, cy + padY, cw - padX * 2, shape.textAlign || "left");
          rects.push({ x: cx, y: cy, w: cw, h: ch + 6 });
          shape._textEditRect = {
            x: cx + padX,
            y: cy + padY,
            w: cw - padX * 2,
            h: ch - padY * 2,
            align: shape.textAlign || "left",
            font: info.font,
            fSize: info.fSize,
            lh: info.lh,
            color: info.textColor,
          };
        }
        shape._hitRects = rects;
        break;
      }

      case "comment": {
        const info = measureAnnotationText(shape, 15, "#ffffff", "Add text");
        const padX = 14;
        const padY = 9;
        const rw = Math.max(88, Math.ceil(info.textW) + padX * 2);
        const rh = Math.max(36, Math.ceil(info.textH) + padY * 2);
        const rx = a.x;
        const ry = a.y - rh;
        const rad = Math.min(18, Math.floor(rh / 2));
        ctx.save();
        ctx.fillStyle = shape.fillColor || col || "#2962ff";
        ctx.globalAlpha = annotationFillAlpha(shape, 1);
        ctx.beginPath();
        ctx.roundRect(rx, ry, rw, rh, [rad, rad, rad, 2]);
        ctx.fill();
        strokeAnnotationBorder(shape);
        if (isSelected || shape._editingText) {
          ctx.globalAlpha = 1;
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.restore();
        drawAnnotationLines(shape, info, rx + padX, ry + padY, rw - padX * 2, shape.textAlign || "left");
        shape._hitRects = [{ x: rx, y: ry, w: rw, h: rh }];
        shape._textEditRect = {
          x: rx + padX,
          y: ry + padY,
          w: rw - padX * 2,
          h: rh - padY * 2,
          align: shape.textAlign || "left",
          font: info.font,
          fSize: info.fSize,
          lh: info.lh,
          color: info.textColor,
        };
        break;
      }

      case "signpost": {
        const info = measureAnnotationText(shape, 13, "#131722", "Add text");
        const padX = 12;
        const padY = 7;
        const rw = Math.max(82, Math.ceil(info.textW) + padX * 2);
        const rh = Math.max(28, Math.ceil(info.textH) + padY * 2);
        const stemH = shape.stemHeight || 64;
        const rx = a.x - rw / 2;
        const ry = a.y - stemH - rh;
        ctx.save();
        ctx.strokeStyle = "#787b86";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(a.x, ry + rh);
        ctx.stroke();
        ctx.shadowColor = "rgba(0, 0, 0, 0.22)";
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 2;
        ctx.fillStyle = shape.fillColor || "#ffffff";
        const spPrevAlpha = ctx.globalAlpha;
        ctx.globalAlpha = spPrevAlpha * annotationFillAlpha(shape, 1);
        ctx.beginPath();
        ctx.roundRect(rx, ry, rw, rh, 6);
        ctx.fill();
        ctx.globalAlpha = spPrevAlpha;
        ctx.shadowColor = "transparent";
        if (isSelected || shape._editingText) {
          ctx.strokeStyle = "#2962ff";
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        ctx.fillStyle = "#b2b5be";
        ctx.strokeStyle = col || "#2962ff";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(a.x - 5, ry - 5, 10, 10, 2.5);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        drawAnnotationLines(shape, info, rx + padX, ry + padY, rw - padX * 2, shape.textAlign || "left");
        shape._hitRects = [
          { x: rx, y: ry - 6, w: rw, h: rh + 6 },
          { x: a.x - 6, y: ry + rh, w: 12, h: stemH },
        ];
        shape._textEditRect = {
          x: rx + padX,
          y: ry + padY,
          w: rw - padX * 2,
          h: rh - padY * 2,
          align: shape.textAlign || "left",
          font: info.font,
          fSize: info.fSize,
          lh: info.lh,
          color: info.textColor,
        };
        break;
      }

      case "flag": {
        const flagCol = col || "#2962ff";
        ctx.save();
        ctx.strokeStyle = "#787b86";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y - 4);
        ctx.lineTo(a.x, a.y - 26);
        ctx.stroke();
        ctx.fillStyle = flagCol;
        ctx.beginPath();
        ctx.moveTo(a.x + 1, a.y - 25);
        ctx.lineTo(a.x + 18, a.y - 25);
        ctx.lineTo(a.x + 14, a.y - 19.5);
        ctx.lineTo(a.x + 18, a.y - 14);
        ctx.lineTo(a.x + 1, a.y - 14);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        shape._hitRects = [{ x: a.x - 6, y: a.y - 28, w: 28, h: 32 }];
        break;
      }

      case "table": {
        const rows = Math.max(1, shape.rowsCount || (Array.isArray(shape.cells) ? shape.cells.length : 3));
        const cols = Math.max(1, shape.colsCount || (Array.isArray(shape.cells?.[0]) ? shape.cells[0].length : 3));
        if (!Array.isArray(shape.cells)) shape.cells = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ""));
        while (shape.cells.length < rows) shape.cells.push(Array.from({ length: cols }, () => ""));
        for (let r = 0; r < rows; r++) {
          if (!Array.isArray(shape.cells[r])) shape.cells[r] = [];
          while (shape.cells[r].length < cols) shape.cells[r].push("");
        }
        const fSize = shape.fontSize || 14;
        const lh = Math.ceil(fSize * 1.35);
        const font = `${shape.italicText ? "italic " : ""}${shape.boldText ? "bold " : ""}${fSize}px ${ANNOTATION_TEXT_FONT}`;
        const colWidths = Array.from({ length: cols }, (_, c) => Math.max(36, (shape.columnWidths && shape.columnWidths[c]) || 96));
        const padX = 8;
        const padY = 6;
        const rowHeights = Array.from({ length: rows }, (_, r) => {
          let maxLines = 1;
          for (let c = 0; c < cols; c++) {
            const val = String(shape.cells[r][c] || "");
            if (val) maxLines = Math.max(maxLines, val.split("\n").length);
          }
          const minH = maxLines * lh + padY * 2;
          return Math.max(minH, (shape.rowHeights && shape.rowHeights[r]) || 28);
        });
        const totalW = colWidths.reduce((s, w) => s + w, 0);
        const totalH = rowHeights.reduce((s, h) => s + h, 0);
        const x0 = a.x;
        const y0 = a.y;

        ctx.save();
        ctx.fillStyle = shape.fillColor || "#ffffff";
        ctx.globalAlpha = shape.fillOpacity ?? 1;
        ctx.fillRect(x0, y0, totalW, totalH);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = shape.borderColor || shape.color || "#dbdbdb";
        ctx.lineWidth = 1;
        ctx.strokeRect(x0, y0, totalW, totalH);

        let curX = x0;
        const colXs = [x0];
        for (let c = 0; c < cols - 1; c++) {
          curX += colWidths[c];
          colXs.push(curX);
          ctx.beginPath();
          ctx.moveTo(curX, y0);
          ctx.lineTo(curX, y0 + totalH);
          ctx.stroke();
        }
        let curY = y0;
        const rowYs = [y0];
        for (let r = 0; r < rows - 1; r++) {
          curY += rowHeights[r];
          rowYs.push(curY);
          ctx.beginPath();
          ctx.moveTo(x0, curY);
          ctx.lineTo(x0 + totalW, curY);
          ctx.stroke();
        }

        const cellRects = [];
        ctx.font = font;
        ctx.fillStyle = shape.textColor || "#131722";
        ctx.textBaseline = "top";
        const align = shape.horzAlign || shape.textAlign || "left";
        ctx.textAlign = align;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const cx = colXs[c];
            const cy = rowYs[r];
            const cw = colWidths[c];
            const ch = rowHeights[r];
            cellRects.push({ r, c, x: cx, y: cy, w: cw, h: ch });
            const isEditingCell = shape._editingText && shape._activeCell && shape._activeCell.r === r && shape._activeCell.c === c;
            if (!isEditingCell) {
              const val = String(shape.cells[r][c] || "");
              if (val) {
                const lines = val.split("\n");
                const tx = align === "center" ? cx + cw / 2 : align === "right" ? cx + cw - padX : cx + padX;
                for (let li = 0; li < lines.length; li++) {
                  ctx.fillText(lines[li], tx, cy + padY + li * lh, cw - padX * 2);
                }
              }
            }
          }
        }

        if (isSelected && shape._activeCell) {
          const ac = cellRects.find((cr) => cr.r === shape._activeCell.r && cr.c === shape._activeCell.c);
          if (ac) {
            ctx.strokeStyle = "#2962ff";
            ctx.lineWidth = 2;
            ctx.strokeRect(ac.x + 1, ac.y + 1, ac.w - 2, ac.h - 2);
          }
        }
        ctx.restore();

        shape._tableCells = cellRects;
        shape._tableBounds = { x: x0, y: y0, w: totalW, h: totalH, colWidths, rowHeights };
        shape._tableHandles = [
          { key: "nw", x: x0, y: y0 },
          { key: "ne", x: x0 + totalW, y: y0 },
          { key: "sw", x: x0, y: y0 + totalH },
          { key: "se", x: x0 + totalW, y: y0 + totalH },
        ];
        shape._hitRects = [{ x: x0, y: y0, w: totalW, h: totalH }];
        break;
      }

      case "highlighter":
        ctx.lineWidth = Math.max(12, (shape.lineWidth || 2) * 5);
        ctx.globalAlpha = 0.28;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
        break;

      case "fibtimeext": {
        const c = pts[2] || b;
        const dx = b.x - a.x;
        /** @type {[number, string][]} */
        const lvls = getShapeLevels(shape).map((o) => [o.l, o.color || col]);
        ctx.save();
        ctx.strokeStyle = "#808080";
        setLineDash("dash");
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
        ctx.font = "11px sans-serif";
        for (const [l, lc] of lvls) {
          const tx = c.x + dx * l;
          ctx.strokeStyle = lc;
          ctx.fillStyle = lc;
          ctx.beginPath();
          ctx.moveTo(tx, 0);
          ctx.lineTo(tx, chartRect.height);
          ctx.stroke();
          ctx.fillText(String(l), tx + 4, 24);
        }
        break;
      }

      case "fibspiral": {
        const baseR = Math.max(8, Math.hypot(b.x - a.x, b.y - a.y));
        const baseAng = Math.atan2(b.y - a.y, b.x - a.x);
        const phi = 1.61803398875;
        const bCoef = Math.log(phi) / (Math.PI / 2);
        ctx.beginPath();
        for (let i = 0; i <= 140; i++) {
          const theta = (i / 140) * Math.PI * 3.5;
          const r = (baseR / phi) * Math.exp(bCoef * theta);
          if (r > 2400) break;
          const px = a.x + r * Math.cos(baseAng + theta);
          const py = a.y + r * Math.sin(baseAng + theta);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        break;
      }

      case "fibwedge": {
        const c = pts[2] || { x: b.x, y: a.y + 60 };
        const ang1 = Math.atan2(b.y - a.y, b.x - a.x);
        const ang2 = Math.atan2(c.y - a.y, c.x - a.x);
        const r = Math.max(20, Math.hypot(b.x - a.x, b.y - a.y), Math.hypot(c.x - a.x, c.y - a.y));
        const sweep = Math.atan2(Math.sin(ang2 - ang1), Math.cos(ang2 - ang1));
        const ccw = sweep < 0;
        ctx.save();
        ctx.fillStyle = fillCol || "#2962ff";
        ctx.globalAlpha = shape.showFill === false ? 0 : 0.1;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.arc(a.x, a.y, r, ang1, ang2, ccw);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        const e1 = { x: a.x + Math.cos(ang1) * r, y: a.y + Math.sin(ang1) * r };
        const e2 = { x: a.x + Math.cos(ang2) * r, y: a.y + Math.sin(ang2) * r };
        ctx.beginPath();
        ctx.moveTo(e1.x, e1.y);
        ctx.lineTo(a.x, a.y);
        ctx.lineTo(e2.x, e2.y);
        ctx.stroke();
        const wLvls = getShapeLevels(shape);
        ctx.font = "11px sans-serif";
        for (const { l, color: lc } of wLvls) {
          ctx.strokeStyle = lc || col;
          ctx.fillStyle = lc || col;
          ctx.beginPath();
          ctx.arc(a.x, a.y, r * l, ang1, ang2, ccw);
          ctx.stroke();
          const midA = ang1 + sweep * 0.5;
          ctx.fillText(String(l), a.x + Math.cos(midA) * r * l + 3, a.y + Math.sin(midA) * r * l);
        }
        break;
      }

      case "sector": {
        shape._sectorHandles = null;
        if (!pts[2]) {
          const r = Math.max(4, Math.hypot(b.x - a.x, b.y - a.y));
          ctx.save();
          ctx.strokeStyle = shape.color || "#787b86";
          ctx.lineWidth = shape.lineWidth || 1.5;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          ctx.setLineDash([4, 4]);
          ctx.globalAlpha = 0.35;
          ctx.beginPath();
          ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          break;
        }
        const c = pts[2];
        const r = Math.max(12, Math.hypot(b.x - a.x, b.y - a.y));
        const ang1 = Math.atan2(b.y - a.y, b.x - a.x);
        const ang2 = Math.atan2(c.y - a.y, c.x - a.x);
        const sweep = Math.atan2(Math.sin(ang2 - ang1), Math.cos(ang2 - ang1));
        const ccw = sweep < 0;
        const cArc = { x: a.x + Math.cos(ang2) * r, y: a.y + Math.sin(ang2) * r };
        shape._sectorHandles = [a, b, cArc];
        const buildSectorPath = () => {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.arc(a.x, a.y, r, ang1, ang2, ccw);
          ctx.closePath();
        };
        if (shape.showFill !== false && fillOp > 0) {
          ctx.save();
          if (!shape.fillColor) {
            const grad = ctx.createLinearGradient(b.x, b.y, cArc.x, cArc.y);
            grad.addColorStop(0, "rgba(41, 98, 255, 0.35)");
            grad.addColorStop(1, "rgba(156, 39, 176, 0.35)");
            ctx.fillStyle = grad;
          } else {
            ctx.fillStyle = fillCol;
            ctx.globalAlpha = fillOp;
          }
          buildSectorPath();
          ctx.fill();
          ctx.restore();
        }
        ctx.save();
        ctx.strokeStyle = shape.color || "#787b86";
        ctx.lineWidth = shape.lineWidth || 1.5;
        buildSectorPath();
        ctx.stroke();
        ctx.restore();
        break;
      }

      case "forecast": {
        const kappa = 0.5522847498;
        const cp1 = { x: a.x + (b.x - a.x) * kappa, y: a.y };
        const cp2 = { x: b.x, y: b.y + (a.y - b.y) * kappa };
        const lineCol = col || "#2962ff";
        const lw = shape.lineWidth || 2;
        ctx.save();
        ctx.strokeStyle = lineCol;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, b.x, b.y);
        ctx.stroke();

        if (shape.showForecastArrow !== false) {
          let tx = b.x - cp2.x;
          let ty = b.y - cp2.y;
          if (Math.hypot(tx, ty) < 0.5) {
            tx = b.x - a.x;
            ty = b.y - a.y;
          }
          const len = Math.hypot(tx, ty);
          if (len >= 1) {
            const ang = Math.atan2(ty, tx);
            const headLen = Math.max(8, lw * 3.5);
            const spread = 0.42;
            ctx.fillStyle = lineCol;
            ctx.beginPath();
            ctx.moveTo(b.x, b.y);
            ctx.lineTo(b.x - headLen * Math.cos(ang - spread), b.y - headLen * Math.sin(ang - spread));
            ctx.lineTo(b.x - headLen * Math.cos(ang + spread), b.y - headLen * Math.sin(ang + spread));
            ctx.closePath();
            ctx.fill();
          }
        }

        const p0 = shape.pts[0]?.price;
        const p1 = shape.pts[1]?.price;
        const t0 = shape.pts[0]?.time;
        const t1 = shape.pts[1]?.time;
        const fmtDt = (sec) => {
          if (sec == null || !Number.isFinite(sec)) return "";
          const d = new Date(sec * 1000);
          const pad = (n) => String(n).padStart(2, "0");
          return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
        };
        const fmtDur = (s0, s1) => {
          if (s0 == null || s1 == null) return "";
          const mins = Math.max(0, Math.round(Math.abs(s1 - s0) / 60));
          const days = Math.floor(mins / 1440);
          const hrs = Math.floor((mins % 1440) / 60);
          const rem = mins % 60;
          if (days > 0) return `${days}d ${hrs}h`;
          if (hrs > 0) return `${hrs}h ${rem}m`;
          return `${rem}m`;
        };
        const fmtP = (v) => (v != null && Number.isFinite(v) ? v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : "0.00");

        const badgeBg = col || "#2962ff";
        const srcTextCol = shape.sourceTextColor || "#ffffff";
        const srcBgCol = shape.sourceBgColor || badgeBg;
        const srcBorderCol = shape.sourceBorderColor || srcBgCol;
        const tgtTextCol = shape.targetTextColor || "#ffffff";
        const tgtBgCol = shape.targetBgColor || badgeBg;
        const tgtBorderCol = shape.targetBorderColor || tgtBgCol;
        const sucTextCol = shape.successTextColor || "#ffffff";
        const sucBgCol = shape.successBgColor || "#089981";
        const failTextCol = shape.failureTextColor || "#ffffff";
        const failBgCol = shape.failureBgColor || "#f23645";
        const showChange = shape.showForecastChange !== false;
        const showDur = shape.showForecastDuration !== false;
        const showPrice = shape.showForecastPrice !== false;
        const showTime = shape.showForecastTime !== false;
        const showStatus = shape.showForecastStatus !== false;

        const sLine1 = showPrice ? fmtP(p0) : "";
        const sLine2 = showTime ? fmtDt(t0) : "";
        const sLines = [sLine1, sLine2].filter(Boolean);
        if (sLines.length > 0) {
          ctx.font = "600 11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
          const sw1 = sLine1 ? ctx.measureText(sLine1).width : 0;
          ctx.font = "500 10px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
          const sw2 = sLine2 ? ctx.measureText(sLine2).width : 0;
          const sw = Math.max(sw1, sw2) + 14;
          const sh = sLines.length === 2 ? 32 : 20;
          const sx0 = a.x - 6;
          const sy0 = a.y - sh - 10;
          ctx.fillStyle = srcBgCol;
          ctx.beginPath();
          ctx.roundRect(sx0, sy0, sw, sh, 4);
          ctx.fill();
          if (srcBorderCol && srcBorderCol !== srcBgCol) {
            ctx.strokeStyle = srcBorderCol;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
          ctx.fillStyle = srcTextCol;
          if (sLine1 && sLine2) {
            ctx.font = "600 11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
            ctx.fillText(sLine1, sx0 + 7, sy0 + 13);
            ctx.font = "500 10px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
            ctx.fillText(sLine2, sx0 + 7, sy0 + 26);
          } else {
            ctx.font = sLine1
              ? "600 11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif"
              : "500 10px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
            ctx.fillText(sLines[0], sx0 + 7, sy0 + 13.5);
          }
        }

        const diff = p0 != null && p1 != null ? p1 - p0 : 0;
        const pct = p0 ? (diff / p0) * 100 : 0;
        const dur = fmtDur(t0, t1);
        const changeStr = showChange ? `${diff >= 0 ? "+" : ""}${diff.toFixed(2)} (${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%)` : "";
        const durStr = showDur && dur ? (changeStr ? `in ${dur}` : dur) : "";
        const tLine1 = [changeStr, durStr].filter(Boolean).join(" ");
        const tLine2 = [showPrice ? fmtP(p1) : "", showTime && t1 != null ? fmtDt(t1) : ""].filter(Boolean).join("  ");
        const tLines = [tLine1, tLine2].filter(Boolean);

        ctx.font = "600 11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
        const w1 = tLine1 ? ctx.measureText(tLine1).width : 0;
        ctx.font = "500 10px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
        const w2 = tLine2 ? ctx.measureText(tLine2).width : 0;
        let tw = tLines.length > 0 ? Math.max(w1, w2) + 16 : 0;
        const th = tLines.length === 2 ? 34 : tLines.length === 1 ? 20 : 0;
        const ty0 = b.y + 10;

        if (tLines.length > 0) {
          const tx0 = b.x - tw / 2;
          ctx.fillStyle = tgtBgCol;
          ctx.beginPath();
          ctx.roundRect(tx0, ty0, tw, th, 4);
          ctx.fill();
          if (tgtBorderCol && tgtBorderCol !== tgtBgCol) {
            ctx.strokeStyle = tgtBorderCol;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
          ctx.fillStyle = tgtTextCol;
          if (tLine1 && tLine2) {
            ctx.font = "600 11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
            ctx.fillText(tLine1, tx0 + 8, ty0 + 14);
            ctx.font = "500 10px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
            ctx.fillText(tLine2, tx0 + 8, ty0 + 28);
          } else {
            ctx.font = tLine1
              ? "600 11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif"
              : "500 10px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
            ctx.fillText(tLines[0], tx0 + 8, ty0 + 14);
          }
        }

        if (showStatus) {
          let statusText = "IN PROGRESS";
          let statusCol = "#787b86";
          let statusTxtCol = "#ffffff";
          const tv = frameTv || tvChart();
          if (tv && p0 != null && p1 != null && Number.isFinite(a.x) && Number.isFinite(b.x)) {
            const i0 = Math.round(tv.ts.coordinateToFloatIndex(a.x));
            const i1 = Math.round(tv.ts.coordinateToFloatIndex(b.x));
            const bars = tv.series.bars();
            const lastIdx = bars.lastIndex();
            const loIdx = Math.min(i0, i1);
            const hiIdx = Math.max(i0, i1);
            const bullish = p1 >= p0;
            let hitTarget = false;
            if (Number.isFinite(loIdx) && Number.isFinite(hiIdx) && Number.isFinite(lastIdx)) {
              const checkEnd = Math.min(hiIdx, lastIdx);
              for (let idx = loIdx + 1; idx <= checkEnd; idx++) {
                const bar = bars.valueAt(idx);
                if (!bar || typeof bar[2] !== "number" || typeof bar[3] !== "number") continue;
                if (bullish ? bar[2] >= p1 : bar[3] <= p1) {
                  hitTarget = true;
                  break;
                }
              }
              if (hitTarget) {
                statusText = "SUCCESS";
                statusCol = sucBgCol;
                statusTxtCol = sucTextCol;
              } else if (lastIdx >= hiIdx) {
                statusText = "FAILURE";
                statusCol = failBgCol;
                statusTxtCol = failTextCol;
              }
            }
          }
          ctx.font = "700 10px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
          const stW = ctx.measureText(statusText).width;
          const swBox = Math.max(tw, stW + 20);
          const sxBox = b.x - swBox / 2;
          const syBox = tLines.length > 0 ? ty0 + th + 3 : ty0;
          ctx.fillStyle = statusCol;
          ctx.beginPath();
          ctx.roundRect(sxBox, syBox, swBox, 18, 4);
          ctx.fill();
          ctx.fillStyle = statusTxtCol;
          ctx.fillText(statusText, sxBox + (swBox - stW) / 2, syBox + 12.5);
        }
        ctx.restore();
        break;
      }

      case "anchoredvp":
      case "frvp": {
        const tv = frameTv || tvChart();
        const isAnc = shape.tool === "anchoredvp";
        const x = isAnc ? a.x : Math.min(a.x, b.x);
        const w = isAnc ? Math.max(40, chartRect.width - a.x) : Math.max(12, Math.abs(b.x - a.x));
        const yTop = Math.min(a.y, b.y);
        const yBot = Math.max(a.y, b.y);
        let drawn = false;
        shape._vpBox = null;
        if (tv && Number.isFinite(a.x) && (isAnc || Number.isFinite(b.x))) {
          const i0 = Math.round(tv.ts.coordinateToFloatIndex(a.x));
          const bars = tv.series.bars();
          const i1 = isAnc ? bars.lastIndex() : Math.round(tv.ts.coordinateToFloatIndex(b.x));
          const sIdx = Math.min(i0, i1);
          const eIdx = Math.max(i0, i1);
          const rangeBars = [];
          let minP = Infinity;
          let maxP = -Infinity;
          for (let idx = sIdx; idx <= Math.min(eIdx, sIdx + 1500); idx++) {
            const bar = bars.valueAt(idx);
            if (!bar || typeof bar[2] !== "number" || typeof bar[3] !== "number") continue;
            if (bar[3] < minP) minP = bar[3];
            if (bar[2] > maxP) maxP = bar[2];
            rangeBars.push(bar);
          }
          if (rangeBars.length && maxP > minP) {
            const bins = 28;
            const upVol = new Array(bins).fill(0);
            const dnVol = new Array(bins).fill(0);
            const span = maxP - minP;
            for (const bar of rangeBars) {
              const mid = (bar[2] + bar[3]) / 2;
              const bi = Math.max(0, Math.min(bins - 1, Math.floor(((mid - minP) / span) * bins)));
              const vol = typeof bar[5] === "number" && bar[5] > 0 ? bar[5] : 1;
              if (bar[4] >= bar[1]) upVol[bi] += vol;
              else dnVol[bi] += vol;
            }
            let maxVol = 0;
            let pocIdx = 0;
            for (let i = 0; i < bins; i++) {
              const tot = upVol[i] + dnVol[i];
              if (tot > maxVol) {
                maxVol = tot;
                pocIdx = i;
              }
            }
            if (maxVol > 0) {
              const lastX = isAnc ? (tv.ts.indexToCoordinate(i1) || chartRect.width) : x + w;
              const profW = Math.max(30, Math.abs(lastX - x));
              const vpPct = Math.max(0.05, Math.min(1, (shape.vpWidth ?? 30) / 100));
              const maxBarW = profW * vpPct;
              const alignRight = (shape.vpPlacement || (isAnc ? "right" : "left")) === "right";
              const upCol = shape.vpUpColor || "#26c6da";
              const dnCol = shape.vpDownColor || "#ec407a";
              const vpOp = shape.vpOpacity ?? 0.65;
              const pTopY = tv.ps.priceToCoordinate(maxP, tv.fv);
              const pBotY = tv.ps.priceToCoordinate(minP, tv.fv);
              const rowH = Math.max(2, Math.abs(pBotY - pTopY) / bins);
              ctx.save();
              if (shape.showFill !== false && shape.fillColor) {
                ctx.globalAlpha = fillOp;
                ctx.fillStyle = fillCol;
                ctx.fillRect(x, Math.min(pTopY, pBotY), profW, Math.max(rowH, Math.abs(pBotY - pTopY)));
              }
              for (let i = 0; i < bins; i++) {
                const pLow = minP + (i / bins) * span;
                const pHigh = minP + ((i + 1) / bins) * span;
                const ry1 = tv.ps.priceToCoordinate(pHigh, tv.fv);
                const ry2 = tv.ps.priceToCoordinate(pLow, tv.fv);
                const y0 = Math.min(ry1, ry2);
                const h0 = Math.max(1.5, Math.abs(ry2 - ry1) - 1);
                const uW = (upVol[i] / maxVol) * maxBarW;
                const dW = (dnVol[i] / maxVol) * maxBarW;
                ctx.globalAlpha = vpOp;
                if (alignRight) {
                  ctx.fillStyle = upCol;
                  ctx.fillRect(lastX - uW - dW, y0, uW, h0);
                  ctx.fillStyle = dnCol;
                  ctx.fillRect(lastX - dW, y0, dW, h0);
                } else {
                  ctx.fillStyle = upCol;
                  ctx.fillRect(x, y0, uW, h0);
                  ctx.fillStyle = dnCol;
                  ctx.fillRect(x + uW, y0, dW, h0);
                }
              }
              if (shape.vpShowPoc !== false) {
                const pocP = minP + ((pocIdx + 0.5) / bins) * span;
                const pocY = tv.ps.priceToCoordinate(pocP, tv.fv);
                if (Number.isFinite(pocY)) {
                  ctx.globalAlpha = 0.9;
                  ctx.strokeStyle = shape.vpPocColor || "#000000";
                  ctx.lineWidth = shape.vpPocWidth || 2;
                  ctx.beginPath();
                  ctx.moveTo(x, pocY);
                  ctx.lineTo(lastX, pocY);
                  ctx.stroke();
                }
              }
              if (shape.vpShowVa) {
                const totalVol = upVol.reduce((acc, v, idx) => acc + v + dnVol[idx], 0);
                let vaVol = upVol[pocIdx] + dnVol[pocIdx];
                let lo = pocIdx;
                let hi = pocIdx;
                while (vaVol < totalVol * 0.7 && (lo > 0 || hi < bins - 1)) {
                  const vLo = lo > 0 ? upVol[lo - 1] + dnVol[lo - 1] : -1;
                  const vHi = hi < bins - 1 ? upVol[hi + 1] + dnVol[hi + 1] : -1;
                  if (vHi >= vLo) { hi++; vaVol += vHi; }
                  else { lo--; vaVol += vLo; }
                }
                const vahY = tv.ps.priceToCoordinate(minP + ((hi + 1) / bins) * span, tv.fv);
                const valY = tv.ps.priceToCoordinate(minP + (lo / bins) * span, tv.fv);
                ctx.globalAlpha = 0.85;
                ctx.strokeStyle = "#2962ff";
                ctx.lineWidth = 1.2;
                ctx.setLineDash([3, 3]);
                for (const vy of [vahY, valY]) {
                  if (!Number.isFinite(vy)) continue;
                  ctx.beginPath();
                  ctx.moveTo(x, vy);
                  ctx.lineTo(lastX, vy);
                  ctx.stroke();
                }
              }
              ctx.globalAlpha = isSelected || isHovered ? 0.55 : 0.22;
              ctx.strokeStyle = col || "#37a6ef";
              ctx.lineWidth = 1;
              ctx.setLineDash([4, 4]);
              ctx.strokeRect(x, Math.min(pTopY, pBotY), profW, Math.max(rowH, Math.abs(pBotY - pTopY)));
              ctx.restore();
              // Profile box as drawn (price range of the bars, not the anchor rectangle).
              shape._vpBox = {
                minX: Math.min(x, x + profW),
                maxX: Math.max(x, x + profW),
                minY: Math.min(pTopY, pBotY),
                maxY: Math.min(pTopY, pBotY) + Math.max(rowH, Math.abs(pBotY - pTopY)),
              };
              drawn = true;
            }
          }
        }
        if (!drawn) {
          ctx.save();
          ctx.globalAlpha = 0.35;
          ctx.strokeStyle = col;
          ctx.strokeRect(x, yTop, w, Math.max(16, yBot - yTop));
          ctx.restore();
        }
        break;
      }

      case "anchoredvwap": {
        const tv = frameTv || tvChart();
        let drawn = false;
        shape._vwapHit = null;
        if (tv && Number.isFinite(a.x)) {
          const startIdx = Math.round(tv.ts.coordinateToFloatIndex(a.x));
          const bars = tv.series.bars();
          const lastIdx = bars.lastIndex();
          if (Number.isFinite(startIdx) && Number.isFinite(lastIdx) && lastIdx >= startIdx) {
            let sumPV = 0;
            let sumP2V = 0;
            let sumV = 0;
            const vwapPts = [];
            const upPts = [];
            const dnPts = [];
            const vSrc = shape.vwapSource || "hlc3";
            const vMult = shape.vwapMult ?? 1;
            const showBands = shape.vwapShowBands !== false;
            for (let idx = startIdx; idx <= lastIdx; idx++) {
              const bar = bars.valueAt(idx);
              if (!bar || typeof bar[2] !== "number" || typeof bar[3] !== "number" || typeof bar[4] !== "number") continue;
              const srcP = vSrc === "close" ? bar[4] : vSrc === "hl2" ? (bar[2] + bar[3]) / 2 : vSrc === "ohlc4" ? (bar[1] + bar[2] + bar[3] + bar[4]) / 4 : (bar[2] + bar[3] + bar[4]) / 3;
              const vol = typeof bar[5] === "number" && bar[5] > 0 ? bar[5] : 1;
              sumPV += srcP * vol;
              sumP2V += srcP * srcP * vol;
              sumV += vol;
              const vwap = sumPV / sumV;
              const variance = Math.max(0, sumP2V / sumV - vwap * vwap);
              const sd = Math.sqrt(variance) * vMult;
              const vx = tv.ts.indexToCoordinate(idx);
              const vy = tv.ps.priceToCoordinate(vwap, tv.fv);
              const vyU = tv.ps.priceToCoordinate(vwap + sd, tv.fv);
              const vyD = tv.ps.priceToCoordinate(vwap - sd, tv.fv);
              if (Number.isFinite(vx) && Number.isFinite(vy)) {
                vwapPts.push({ x: vx, y: vy });
                if (showBands && Number.isFinite(vyU) && Number.isFinite(vyD)) {
                  upPts.push({ x: vx, y: vyU });
                  dnPts.push({ x: vx, y: vyD });
                }
              }
            }
            if (vwapPts.length) {
              if (showBands && upPts.length >= 2) {
                const bandCol = shape.vwapBandColor || "#4caf50";
                ctx.save();
                ctx.fillStyle = bandCol;
                ctx.globalAlpha = shape.fillOpacity ?? 0.08;
                ctx.beginPath();
                upPts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
                for (let k = dnPts.length - 1; k >= 0; k--) ctx.lineTo(dnPts[k].x, dnPts[k].y);
                ctx.closePath();
                ctx.fill();
                ctx.strokeStyle = bandCol;
                ctx.lineWidth = 1;
                ctx.globalAlpha = 0.7;
                ctx.beginPath();
                upPts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
                ctx.stroke();
                ctx.beginPath();
                dnPts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
                ctx.stroke();
                ctx.restore();
              }
              ctx.beginPath();
              vwapPts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
              ctx.stroke();
              // Cache what was drawn so hit-testing follows the VWAP line / bands.
              const bandOn = showBands && upPts.length >= 2;
              shape._vwapHit = {
                lines: bandOn ? [vwapPts, upPts, dnPts] : [vwapPts],
                band: bandOn ? upPts.concat(dnPts.slice().reverse()) : null,
              };
              drawn = true;
            }
          }
        }
        if (!drawn) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(chartRect.width, a.y);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(a.x, a.y, 4, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        break;
      }

      case "barspattern": {
        const tv = frameTv || tvChart();
        shape._bpBounds = null;
        let barsList = !isDrafting && Array.isArray(shape.patternBars) && shape.patternBars.length ? shape.patternBars : null;
        if (!barsList && tv && Number.isFinite(a.x) && Number.isFinite(b.x)) {
          const i0 = Math.round(tv.ts.coordinateToFloatIndex(a.x));
          const i1 = Math.round(tv.ts.coordinateToFloatIndex(b.x));
          const sIdx = Math.min(i0, i1);
          const eIdx = Math.max(i0, i1);
          const baseBar = tv.series.bars().valueAt(sIdx);
          if (baseBar && typeof baseBar[1] === "number") {
            const baseP = baseBar[1];
            const captured = [];
            for (let idx = sIdx; idx <= Math.min(eIdx, sIdx + 250); idx++) {
              const bar = tv.series.bars().valueAt(idx);
              if (!bar || typeof bar[1] !== "number") continue;
              captured.push({
                dIdx: idx - sIdx,
                dO: bar[1] - baseP,
                dH: bar[2] - baseP,
                dL: bar[3] - baseP,
                dC: bar[4] - baseP,
              });
            }
            barsList = captured;
            if (!isDrafting && captured.length) shape.patternBars = captured;
          }
        }
        if (barsList && barsList.length && tv && Number.isFinite(a.x)) {
          const leftPt = a.x <= b.x ? shape.pts[0] : (shape.pts[1] || shape.pts[0]);
          const leftScreen = a.x <= b.x ? a : b;
          const anchorIdx = Math.round(tv.ts.coordinateToFloatIndex(leftScreen.x));
          const anchorP = leftPt?.price ?? 0;
          const sign = shape.mirrored ? -1 : 1;
          let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
          ctx.save();
          ctx.globalAlpha = lineOp * 0.72;
          const barW = Math.max(2, Math.min(8, Math.abs((tv.ts.indexToCoordinate(anchorIdx + 1) || leftScreen.x + 6) - (tv.ts.indexToCoordinate(anchorIdx) || leftScreen.x)) * 0.6));
          for (const pb of barsList) {
            const bx = tv.ts.indexToCoordinate(anchorIdx + pb.dIdx);
            const o = tv.ps.priceToCoordinate(anchorP + sign * pb.dO, tv.fv);
            const h = tv.ps.priceToCoordinate(anchorP + sign * pb.dH, tv.fv);
            const l = tv.ps.priceToCoordinate(anchorP + sign * pb.dL, tv.fv);
            const c = tv.ps.priceToCoordinate(anchorP + sign * pb.dC, tv.fv);
            if (![bx, o, h, l, c].every(Number.isFinite)) continue;
            const hi = Math.min(h, l);
            const lo = Math.max(h, l);
            if (bx < minX) minX = bx;
            if (bx > maxX) maxX = bx;
            if (hi < minY) minY = hi;
            if (lo > maxY) maxY = lo;
            const up = c <= o;
            const barCol = up ? shape.barUpColor || BAR_UP_DEFAULT : shape.barDownColor || BAR_DOWN_DEFAULT;
            ctx.strokeStyle = barCol;
            ctx.fillStyle = barCol;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(bx, hi);
            ctx.lineTo(bx, lo);
            ctx.stroke();
            ctx.fillRect(bx - barW / 2, Math.min(o, c), barW, Math.max(1.5, Math.abs(c - o)));
          }
          if (Number.isFinite(minX)) {
            shape._bpBounds = { minX, maxX, minY, maxY };
            if (isSelected || isHovered || isDrafting) {
              ctx.globalAlpha = 0.4;
              ctx.strokeStyle = col || "#2962ff";
              ctx.setLineDash([4, 4]);
              ctx.strokeRect(minX - 4, minY - 4, Math.max(8, maxX - minX + 8), Math.max(8, maxY - minY + 8));
            }
          }
          ctx.restore();
        }
        break;
      }

      case "ghostfeed": {
        const tv = frameTv || tvChart();
        if (isSelected || isHovered || isDrafting) {
          ctx.save();
          ctx.globalAlpha = 0.45;
          ctx.strokeStyle = col || "#787b86";
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.stroke();
          ctx.restore();
        }
        let seed = 2166136261;
        const idStr = String(shape.id || "gf");
        for (let k = 0; k < idStr.length; k++) {
          seed ^= idStr.charCodeAt(k);
          seed = Math.imul(seed, 16777619);
        }
        const nextRand = () => {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          return seed / 4294967296;
        };
        const avgH = shape.ghostAvgHeight ?? 14;
        const variance = (shape.ghostVariance ?? 50) / 100;
        ctx.save();
        ctx.globalAlpha = lineOp * 0.65;
        let walkY = pts[0].y;
        for (let seg = 0; seg < pts.length - 1; seg++) {
          const p0 = pts[seg];
          const p1 = pts[seg + 1];
          let stepsList = [];
          if (tv && Number.isFinite(p0.x) && Number.isFinite(p1.x)) {
            const i0 = Math.round(tv.ts.coordinateToFloatIndex(p0.x));
            const i1 = Math.round(tv.ts.coordinateToFloatIndex(p1.x));
            const span = Math.abs(i1 - i0);
            if (span >= 1) {
              const count = Math.min(span, 300);
              const dir = i1 >= i0 ? 1 : -1;
              for (let s = 0; s <= count; s++) {
                const idx = i0 + dir * s;
                const bx = tv.ts.indexToCoordinate(idx);
                if (Number.isFinite(bx)) stepsList.push({ x: bx, t: s / count });
              }
            }
          }
          if (!stepsList.length) {
            const dx = p1.x - p0.x;
            const count = Math.max(1, Math.min(180, Math.round(Math.abs(dx) / 8)));
            for (let s = 0; s <= count; s++) {
              stepsList.push({ x: p0.x + (dx * s) / count, t: s / count });
            }
          }
          const barW = stepsList.length >= 2
            ? Math.max(2, Math.min(7, Math.abs(stepsList[1].x - stepsList[0].x) * 0.62))
            : 4;
          for (let s = 0; s < stepsList.length; s++) {
            const st = stepsList[s];
            const yTrend = p0.y + (p1.y - p0.y) * st.t;
            const open = walkY;
            const pull = (yTrend - open) * (0.28 + st.t * 0.22);
            const jitter = (nextRand() - 0.5) * avgH * (0.6 + variance * 1.4);
            const close = s === stepsList.length - 1 ? p1.y : open + pull + jitter;
            const wickUp = (0.15 + nextRand() * 0.65) * avgH * (0.4 + variance * 0.8);
            const wickDn = (0.15 + nextRand() * 0.65) * avgH * (0.4 + variance * 0.8);
            const hi = Math.min(open, close) - wickUp;
            const lo = Math.max(open, close) + wickDn;
            const up = close <= open;
            const barCol = up ? shape.barUpColor || BAR_UP_DEFAULT : shape.barDownColor || BAR_DOWN_DEFAULT;
            ctx.strokeStyle = barCol;
            ctx.fillStyle = barCol;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(st.x, hi);
            ctx.lineTo(st.x, lo);
            ctx.stroke();
            ctx.fillRect(st.x - barW / 2, Math.min(open, close), barW, Math.max(1.5, Math.abs(close - open)));
            walkY = close;
          }
        }
        ctx.restore();
        break;
      }

      case "curve": {
        const g = getCurveGeometry(shape, pts);
        ctx.beginPath();
        ctx.moveTo(g.p0.x, g.p0.y);
        ctx.quadraticCurveTo(g.cp.x, g.cp.y, g.p2.x, g.p2.y);
        ctx.stroke();
        break;
      }

      case "doublecurve": {
        const g = getDoubleCurveGeometry(shape, pts);
        ctx.beginPath();
        ctx.moveTo(g.p0.x, g.p0.y);
        ctx.bezierCurveTo(g.p1.x, g.p1.y, g.p2.x, g.p2.y, g.p3.x, g.p3.y);
        ctx.stroke();
        break;
      }

      case "arc": {
        const a = pts[0];
        const b = pts[1] || a;
        const c = pts[2] || { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 30 };
        const cp = { x: 2 * c.x - (a.x + b.x) / 2, y: 2 * c.y - (a.y + b.y) / 2 };
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(cp.x, cp.y, b.x, b.y);
        if (shape.showFill !== false && fillOp > 0) {
          ctx.save();
          ctx.fillStyle = fillCol;
          ctx.globalAlpha = fillOp;
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(cp.x, cp.y, b.x, b.y);
        ctx.stroke();
        break;
      }

      case "rotatedrect": {
        const a = pts[0];
        const b = pts[1] || a;
        const c = pts[2] || { x: a.x, y: a.y + 40 };
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const h = (c.x - a.x) * nx + (c.y - a.y) * ny;
        const p3 = { x: b.x + nx * h, y: b.y + ny * h };
        const p4 = { x: a.x + nx * h, y: a.y + ny * h };
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.lineTo(p4.x, p4.y);
        ctx.closePath();
        if (shape.showFill !== false && fillOp > 0) {
          ctx.save();
          ctx.fillStyle = fillCol;
          ctx.globalAlpha = fillOp;
          ctx.fill();
          ctx.restore();
        }
        ctx.stroke();
        break;
      }

      case "brush": {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
        break;
      }

      case "path": {
        // TradingView "Path": connected segments with an open arrow at the end (Line ends option).
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
        if (pts.length >= 2) {
          const lw = shape.lineWidth || 2;
          // The arrow follows the last segment that has a length: doubled end points (double-click,
          // the preview point under the cursor, two points on one candle) would leave it pointing
          // at a random angle.
          const n = pts.length;
          if (shape.leftEnd === "arrow") {
            const from = pathArrowBase(pts, 0, 1);
            if (from) drawOpenArrowHead(from.x, from.y, pts[0].x, pts[0].y, lw);
          }
          if (shape.rightEnd === "arrow") {
            const from = pathArrowBase(pts, n - 1, -1);
            if (from) drawOpenArrowHead(from.x, from.y, pts[n - 1].x, pts[n - 1].y, lw);
          }
        }
        break;
      }

      case "elliott12345":
      case "elliottabc":
      case "elliottabcde":
      case "elliottwxy":
      case "elliottwxyxz": {
        // TradingView-style Elliott wave: wave line + degree-formatted labels placed above peaks /
        // below troughs. Like TradingView, the starting point has no label unless asked for.
        if (shape.showWave !== false) {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
          ctx.stroke();
        }
        const labels = getElliottLabels(shape.tool, shape.elliottDegree);
        const fontPx = shape.labelFontSize || 16;
        ctx.save();
        ctx.setLineDash([]);
        ctx.globalAlpha = shape.labelsFollowOpacity ? lineOp : 1;
        ctx.fillStyle = shape.labelColor || col;
        ctx.font = `${shape.labelBold ? "bold " : ""}${fontPx}px ${typeof UI_FONT_STACK !== "undefined" ? UI_FONT_STACK : "sans-serif"}`;
        ctx.textAlign = "center";
        const gap = Math.max(8, fontPx * 0.6);
        for (let i = 0; i < pts.length; i++) {
          if (i === 0 && !shape.showStartLabel) continue;
          const lbl = labels[i];
          if (!lbl) continue;
          const halfW = ctx.measureText(lbl).width / 2 + 2;
          const pos = clearLabelOfCandles(shape, i, elliottLabelPos(pts, i, gap), halfW, gap * 0.5, fontPx * 1.2);
          ctx.textBaseline = pos.above ? "bottom" : "top";
          ctx.fillText(lbl, pos.x, pos.y);
        }
        ctx.restore();
        break;
      }

      case "sessions": {
        const tv = frameTv || tvChart();
        const hits = [];
        sessionHitCache.set(shape, hits);
        const resMin = resolutionMinutes(getCurrentResolution());
        if (!tv || resMin >= 1440) break; // killzones only make sense intraday
        const boxes = getSessionToolData(shape, tv, chartRect.width);
        const bw = Math.abs(tv.ts.indexToCoordinate(1) - tv.ts.indexToCoordinate(0)) || 6;
        const op = shape.sessOpacity ?? 0.12;
        ctx.setLineDash([]);
        ctx.lineWidth = 1;
        ctx.font = `600 11px ${UI_FONT_STACK}`;
        ctx.textBaseline = "bottom";
        for (const bx of boxes) {
          const x0 = tv.ts.indexToCoordinate(bx.i0) - bw / 2;
          const x1 = tv.ts.indexToCoordinate(bx.i1) + bw / 2;
          if (!Number.isFinite(x0) || !Number.isFinite(x1) || x1 < 0 || x0 > chartRect.width) continue;
          const yH = tv.ps.priceToCoordinate(bx.high, tv.fv);
          const yL = tv.ps.priceToCoordinate(bx.low, tv.fv);
          const y0 = Math.min(yH, yL);
          const h = Math.max(1, Math.abs(yL - yH));
          ctx.globalAlpha = op;
          ctx.fillStyle = bx.color;
          ctx.fillRect(x0, y0, x1 - x0, h);
          ctx.globalAlpha = Math.min(1, op * 5);
          ctx.strokeStyle = bx.color;
          ctx.strokeRect(x0, y0, x1 - x0, h);
          let labelW = 0;
          if (shape.sessLabels !== false) {
            ctx.globalAlpha = 0.95;
            ctx.fillStyle = bx.color;
            ctx.fillText(bx.name, x0 + 3, y0 - 3);
            labelW = ctx.measureText(bx.name).width + 6;
          }
          hits.push({ x0, y0, x1, y1: y0 + h, labelW });
        }
        ctx.textBaseline = "alphabetic";
        break;
      }

      case "autofvg": {
        drawAutoFvg(ctx, shape, col);
        break;
      }

      case "autolevels": {
        const tv = frameTv || tvChart();
        const hits = [];
        sessionHitCache.set(shape, hits);
        if (!tv) break;
        const levels = getSessionToolData(shape, tv, chartRect.width);
        ctx.font = `600 11px ${UI_FONT_STACK}`;
        ctx.textBaseline = "middle";
        ctx.lineWidth = shape.lineWidth || 1;
        for (const lv of levels) {
          const y = tv.ps.priceToCoordinate(lv.price, tv.fv);
          if (!Number.isFinite(y)) continue;
          const xs = Math.max(0, tv.ts.indexToCoordinate(lv.i0));
          const lc = (shape.lvColors && shape.lvColors[lv.key]) || (/h$/.test(lv.key) ? "#089981" : /l$/.test(lv.key) ? "#f23645" : col);
          ctx.strokeStyle = lc;
          ctx.fillStyle = lc;
          setLineDash(shape.lineStyle || "dash");
          ctx.beginPath();
          ctx.moveTo(xs, y);
          ctx.lineTo(chartRect.width, y);
          ctx.stroke();
          ctx.setLineDash([]);
          const txt = `${lv.label} ${formatAnnotationPrice(lv.price)}`;
          const tw = ctx.measureText(txt).width;
          ctx.fillText(txt, chartRect.width - tw - 70, y - 8);
          if (state.config.showPriceLabels && shape.showEndpointPrices !== false) drawAxisPriceTag(y, lv.price, lc);
          hits.push({ y, x0: xs, x1: chartRect.width });
        }
        ctx.textBaseline = "alphabetic";
        break;
      }

      case "polyline":
      case "pattern":
      case "xabcd":
      case "cypher":
      case "abcd":
      case "headshoulders":
      case "threedrives": {
        const PATTERN_META = {
          pattern: { labels: ["X", "A", "B", "C", "D", "E"], tris: [] },
          xabcd: { labels: ["X", "A", "B", "C", "D"], tris: [[0, 1, 2], [2, 3, 4]] },
          cypher: { labels: ["X", "A", "B", "C", "D"], tris: [[0, 1, 2], [2, 3, 4]] },
          abcd: { labels: ["A", "B", "C", "D"], tris: [] },
          headshoulders: { labels: ["", "LS", "", "H", "", "RS", ""], tris: [[0, 1, 2], [2, 3, 4], [4, 5, 6]] },
          threedrives: { labels: ["", "1", "", "2", "", "3", ""], tris: [] },
        };
        const meta = PATTERN_META[shape.tool];
        if (meta && meta.tris.length && shape.showFill !== false && fillOp > 0) {
          ctx.save();
          ctx.fillStyle = fillCol;
          ctx.globalAlpha = fillOp;
          for (const [i0, i1, i2] of meta.tris) {
            if (pts[i0] && pts[i1] && pts[i2]) {
              ctx.beginPath();
              ctx.moveTo(pts[i0].x, pts[i0].y);
              ctx.lineTo(pts[i1].x, pts[i1].y);
              ctx.lineTo(pts[i2].x, pts[i2].y);
              ctx.closePath();
              ctx.fill();
            }
          }
          ctx.restore();
        }
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
        if (meta) {
          // Letters above peaks / below troughs, kept off the candles (was: up-right of every point).
          ctx.save();
          ctx.setLineDash([]);
          ctx.globalAlpha = 1;
          ctx.font = `bold 12px ${typeof UI_FONT_STACK !== "undefined" ? UI_FONT_STACK : "sans-serif"}`;
          ctx.textAlign = "center";
          for (let i = 0; i < pts.length; i++) {
            const lbl = meta.labels[i];
            if (!lbl) continue;
            const halfW = ctx.measureText(lbl).width / 2 + 2;
            const pos = clearLabelOfCandles(shape, i, elliottLabelPos(pts, i, 7), halfW, 4, 14);
            ctx.textBaseline = pos.above ? "bottom" : "top";
            ctx.fillText(lbl, pos.x, pos.y);
          }
          ctx.restore();
        }
        break;
      }

      case "text": {
        const info = measureAnnotationText(shape, 16, shape.color || state.config.textColor || "#d1d4dc", "Add text");
        const padX = 8;
        const padY = 5;
        const rw = Math.max(68, Math.ceil(info.textW) + padX * 2);
        const rh = Math.max(26, Math.ceil(info.textH) + padY * 2);
        const align = shape.textAlign || "left";
        const rx = align === "center" ? a.x - rw / 2 : align === "right" ? a.x - rw : a.x;
        const ry = a.y - rh / 2;
        ctx.save();
        if (shape.fillBackground || (shape.showFill && (shape.fillOpacity ?? 0) > 0)) {
          ctx.fillStyle = shape.fillColor || "#2962ff";
          ctx.globalAlpha = shape.fillOpacity ?? 0.25;
          ctx.beginPath();
          ctx.roundRect(rx, ry, rw, rh, 4);
          ctx.fill();
        }
        if (shape.drawBorder || shape.showBorder || isSelected || shape._editingText) {
          ctx.globalAlpha = 1;
          ctx.strokeStyle = (isSelected || shape._editingText) ? "#2962ff" : (shape.borderColor || shape.color || "#707070");
          ctx.lineWidth = (isSelected || shape._editingText) ? 1.4 : 1;
          ctx.beginPath();
          ctx.roundRect(rx, ry, rw, rh, 4);
          ctx.stroke();
        }
        ctx.restore();
        drawAnnotationLines(shape, info, rx + padX, ry + padY, rw - padX * 2, align);
        shape._hitRects = [{ x: rx, y: ry, w: rw, h: rh }];
        shape._textEditRect = {
          x: rx + padX,
          y: ry + padY,
          w: rw - padX * 2,
          h: rh - padY * 2,
          align,
          font: info.font,
          fSize: info.fSize,
          lh: info.lh,
          color: info.textColor,
        };
        break;
      }
    }

    if (shape.showEndpointPrices && state.config.showPriceLabels && !["hline", "hray", "long", "short"].includes(shape.tool)) {
      for (let i = 0; i < Math.min(2, pts.length); i++) {
        drawAxisPriceTag(pts[i].y, shape.pts[i]?.price, col);
      }
    }
    if (shape.alert && shape.alert.enabled) {
      const bx = shape.tool === "hline" ? Math.max(24, chartRect.width - 36) : ((a.x + b.x) / 2);
      const by = shape.tool === "hline" ? a.y - 14 : (Math.min(a.y, b.y) - 14);
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = "#1e222d";
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(bx, by, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "#f0f3fa";
      ctx.lineWidth = 1.4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(bx, by - 4);
      ctx.lineTo(bx, by);
      ctx.lineTo(bx + 3, by + 2);
      ctx.stroke();
      ctx.restore();
    }
    if (isSelected || isDrafting) {
      drawSelectionTimeAxisRef(shape, pts);
    }
    if (isSelected || isHovered) {
      drawSelectionHandles(shape, pts, a, b, isSelected);
    }
    ctx.restore();
  }

