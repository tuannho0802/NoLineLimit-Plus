  const ANNOTATION_TEXT_FONT = UI_FONT_STACK;

  function formatAnnotationPrice(price) {
    if (price == null || !Number.isFinite(price)) return "0.00";
    const abs = Math.abs(price);
    const decimals = abs >= 100 ? 2 : abs >= 1 ? 4 : 6;
    return price.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  }

  function drawAxisPriceTag(py, price, bg) {
    if (price == null || !Number.isFinite(price)) return;
    if (py < -20 || py > chartRect.height + 20) return;
    const txt = formatAnnotationPrice(price);
    const y = Math.round(py) - 9;
    if (axisRect.width > 0) {
      axisCtx.save();
      axisCtx.globalAlpha = 1;
      axisCtx.setLineDash([]);
      axisCtx.font = `600 11px ${ANNOTATION_TEXT_FONT}`;
      const w = Math.max(axisRect.width - 2, Math.ceil(axisCtx.measureText(txt).width) + 10);
      axisCtx.fillStyle = bg;
      axisCtx.beginPath();
      axisCtx.roundRect(0, y, w, 18, [0, 3, 3, 0]);
      axisCtx.fill();
      axisCtx.fillStyle = "#ffffff";
      axisCtx.textBaseline = "middle";
      axisCtx.textAlign = "center";
      axisCtx.fillText(txt, w / 2, Math.round(py) + 0.5);
      axisCtx.restore();
      return;
    }
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    ctx.font = `600 11px ${ANNOTATION_TEXT_FONT}`;
    const tw = Math.ceil(ctx.measureText(txt).width) + 12;
    const x = chartRect.width - tw;
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(x, y, tw, 18, [2, 0, 0, 2]);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "middle";
    ctx.textAlign = "right";
    ctx.fillText(txt, chartRect.width - 5, Math.round(py) + 0.5);
    ctx.restore();
  }

  function resolveChartTimeZone() {
    try {
      const tv = frameTv || tvChart();
      const tz = tv?.c?.getTimezoneApi?.()?.timezone?.()?.id || tv?.model?.properties?.()?.timezone?.value?.();
      if (typeof tz === "string" && tz && tz !== "exchange") return tz;
    } catch {}
    return "UTC";
  }

  function formatAxisTime(timeSec) {
    if (timeSec == null || !Number.isFinite(timeSec)) return "";
    const d = new Date(timeSec * 1000);
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const pad = (n) => String(n).padStart(2, "0");
    const tz = resolveChartTimeZone();
    if (tz !== "UTC") {
      try {
        const parts = new Intl.DateTimeFormat("en-US", {
          timeZone: tz,
          weekday: "short",
          day: "2-digit",
          month: "short",
          year: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).formatToParts(d);
        const get = (type) => parts.find((p) => p.type === type)?.value || "";
        const dow = get("weekday");
        const day = get("day");
        const mon = get("month");
        const yr = get("year");
        const hh = get("hour") === "24" ? "00" : get("hour");
        const mm = get("minute");
        if (hh === "00" && mm === "00") return `${dow} ${day} ${mon} '${yr}`;
        return `${dow} ${day} ${mon} '${yr}  ${hh}:${mm}`;
      } catch {}
    }
    const dow = days[d.getUTCDay()];
    const day = pad(d.getUTCDate());
    const mon = months[d.getUTCMonth()];
    const yr = String(d.getUTCFullYear()).slice(-2);
    const hh = d.getUTCHours();
    const mm = d.getUTCMinutes();
    if (hh === 0 && mm === 0) return `${dow} ${day} ${mon} '${yr}`;
    return `${dow} ${day} ${mon} '${yr}  ${pad(hh)}:${pad(mm)}`;
  }

  function drawAxisTimeTag(px, timeSec, bg) {
    const txt = formatAxisTime(timeSec);
    if (!txt) return;
    if (px < -40 || px > chartRect.width + 40) return;
    const useTimeAxis = timeAxisRect.width > 0 && timeAxisRect.height > 0;
    const targetCtx = useTimeAxis ? timeAxisCtx : ctx;
    const maxW = useTimeAxis ? timeAxisRect.width : chartRect.width;
    targetCtx.save();
    targetCtx.globalAlpha = 1;
    targetCtx.setLineDash([]);
    targetCtx.font = `600 11px ${ANNOTATION_TEXT_FONT}`;
    const w = Math.ceil(targetCtx.measureText(txt).width) + 12;
    const h = useTimeAxis ? Math.max(18, Math.min(22, timeAxisRect.height - 2)) : 18;
    const x = Math.max(2, Math.min(maxW - w - 2, Math.round(px - w / 2)));
    const y = useTimeAxis ? Math.max(1, Math.round((timeAxisRect.height - h) / 2)) : chartRect.height - h;
    targetCtx.fillStyle = bg;
    targetCtx.beginPath();
    targetCtx.roundRect(x, y, w, h, 3);
    targetCtx.fill();
    targetCtx.fillStyle = "#ffffff";
    targetCtx.textBaseline = "middle";
    targetCtx.textAlign = "center";
    targetCtx.fillText(txt, x + w / 2, y + h / 2 + 0.5);
    targetCtx.restore();
  }

  function drawSelectionTimeAxisRef(shape, pts) {
    if (!shape || shape.tool === "hline" || !pts || !pts.length || !Array.isArray(shape.pts)) return;
    const indices = (shape.tool === "brush" || shape.tool === "highlighter")
      ? (pts.length > 1 ? [0, pts.length - 1] : [0])
      : pts.map((_, i) => i);
    const anchors = [];
    for (const i of indices) {
      const sp = pts[i];
      const cp = shape.pts[i];
      if (!sp || !cp || !Number.isFinite(sp.x) || !Number.isFinite(cp.time)) continue;
      anchors.push({ x: sp.x, time: cp.time });
    }
    if (!anchors.length) return;
    const useTimeAxis = timeAxisRect.width > 0 && timeAxisRect.height > 0;
    const targetCtx = useTimeAxis ? timeAxisCtx : ctx;
    const maxW = useTimeAxis ? timeAxisRect.width : chartRect.width;
    const bandY = useTimeAxis ? 0 : chartRect.height - 18;
    const bandH = useTimeAxis ? timeAxisRect.height : 18;
    if (anchors.length >= 2) {
      let minX = Infinity;
      let maxX = -Infinity;
      for (const a of anchors) {
        if (a.x < minX) minX = a.x;
        if (a.x > maxX) maxX = a.x;
      }
      const x1 = Math.max(0, Math.min(maxW, Math.round(minX)));
      const x2 = Math.max(0, Math.min(maxW, Math.round(maxX)));
      if (x2 > x1) {
        targetCtx.save();
        targetCtx.globalAlpha = 1;
        targetCtx.fillStyle = "rgba(41, 98, 255, 0.25)";
        targetCtx.fillRect(x1, bandY, x2 - x1, bandH);
        targetCtx.restore();
      }
    }
    const seen = new Set();
    for (const a of anchors) {
      const key = `${Math.round(a.x)}:${Math.round(a.time)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      drawAxisTimeTag(a.x, a.time, "#2962ff");
    }
  }

  function measureAnnotationText(shape, defaultSize, defaultColor, placeholder = "Add text") {
    const raw = shape.text || "";
    const isPlaceholder = !raw;
    const display = isPlaceholder ? placeholder : raw;
    const fSize = shape.fontSize || defaultSize || 14;
    const font = `${shape.italicText ? "italic " : ""}${shape.boldText ? "bold " : ""}${fSize}px ${ANNOTATION_TEXT_FONT}`;
    const lh = Math.ceil(fSize * 1.3);
    ctx.save();
    ctx.font = font;
    const lines = String(display).split("\n");
    const textW = Math.max(...lines.map((l) => ctx.measureText(l).width), isPlaceholder ? 48 : 24);
    ctx.restore();
    const textH = Math.max(lh, lines.length * lh);
    const textColor = shape.textColor || defaultColor || "#131722";
    return { raw, display, isPlaceholder, fSize, font, lh, lines, textW, textH, textColor };
  }

  function drawAnnotationLines(shape, info, x, y, w, align = "left") {
    if (shape._editingText) return;
    ctx.save();
    ctx.font = info.font;
    ctx.fillStyle = info.textColor;
    ctx.globalAlpha = info.isPlaceholder ? 0.78 : 1;
    ctx.textBaseline = "top";
    ctx.textAlign = /** @type {CanvasTextAlign} */ (align);
    const tx = align === "center" ? x + w / 2 : align === "right" ? x + w : x;
    for (let i = 0; i < info.lines.length; i++) {
      ctx.fillText(info.lines[i], tx, y + i * info.lh);
    }
    ctx.restore();
  }

  function traceRoundedBubbleWithTail(rx, ry, rw, rh, radius, tipX, tipY) {
    const r = Math.max(0, Math.min(radius, rw / 2, rh / 2));
    const cx = rx + rw / 2;
    const cy = ry + rh / 2;
    const inside = tipX >= rx && tipX <= rx + rw && tipY >= ry && tipY <= ry + rh;

    if (inside) {
      ctx.beginPath();
      ctx.roundRect(rx, ry, rw, rh, r);
      return;
    }

    const dx = tipX - cx;
    const dy = tipY - cy;
    const hw = Math.max(1, rw / 2);
    const hh = Math.max(1, rh / 2);
    let side = "bottom";
    if (Math.abs(dx) / hw > Math.abs(dy) / hh) {
      side = dx >= 0 ? "right" : "left";
    } else {
      side = dy >= 0 ? "bottom" : "top";
    }

    const baseHalf = Math.min(9, Math.max(5, Math.min(rw, rh) * 0.22));
    const clampX = (v) => Math.max(rx + r + baseHalf, Math.min(rx + rw - r - baseHalf, v));
    const clampY = (v) => Math.max(ry + r + baseHalf, Math.min(ry + rh - r - baseHalf, v));

    ctx.beginPath();
    ctx.moveTo(rx + r, ry);

    if (side === "top") {
      const tx = clampX(cx + dx * 0.35);
      ctx.lineTo(tx - baseHalf, ry);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(tx + baseHalf, ry);
    }
    ctx.lineTo(rx + rw - r, ry);
    ctx.arcTo(rx + rw, ry, rx + rw, ry + r, r);

    if (side === "right") {
      const ty = clampY(cy + dy * 0.35);
      ctx.lineTo(rx + rw, ty - baseHalf);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(rx + rw, ty + baseHalf);
    }
    ctx.lineTo(rx + rw, ry + rh - r);
    ctx.arcTo(rx + rw, ry + rh, rx + rw - r, ry + rh, r);

    if (side === "bottom") {
      const tx = clampX(cx + dx * 0.35);
      ctx.lineTo(tx + baseHalf, ry + rh);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(tx - baseHalf, ry + rh);
    }
    ctx.lineTo(rx + r, ry + rh);
    ctx.arcTo(rx, ry + rh, rx, ry + rh - r, r);

    if (side === "left") {
      const ty = clampY(cy + dy * 0.35);
      ctx.lineTo(rx, ty + baseHalf);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(rx, ty - baseHalf);
    }
    ctx.lineTo(rx, ry + r);
    ctx.arcTo(rx, ry, rx + r, ry, r);
    ctx.closePath();
  }

  function drawCalloutBubbleAndTail(rx, ry, rw, rh, radius, tipX, tipY, fillStyle, fillOp, strokeStyle, lineWidth) {
    ctx.save();
    traceRoundedBubbleWithTail(rx, ry, rw, rh, radius, tipX, tipY);
    if (fillOp > 0) {
      ctx.globalAlpha = fillOp;
      ctx.fillStyle = fillStyle;
      ctx.fill();
    }
    if (lineWidth > 0) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.lineJoin = "round";
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFiboShape(shape, rc) {
    const { a, b, col, fillCol, fillOp, lineOp } = rc;
    const lvls = (shape.fibLevels || state.config.fibLevels).slice().sort((m, n) => m - n);
    const x1 = shape.extendLeft ? 0 : Math.min(a.x, b.x);
    const x2 = shape.extendRight ? chartRect.width : Math.max(a.x, b.x);
    const yStart = shape.fibReverse ? a.y : b.y;
    const yEnd = shape.fibReverse ? b.y : a.y;
    if (shape.showFibTrendline !== false) {
      ctx.save();
      ctx.strokeStyle = shape.fibTrendColor || "#787b86";
      ctx.lineWidth = 1;
      setLineDash(shape.fibTrendStyle || "dash");
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }
    const oneCol = shape.fibOneColorVal || col;
    if (shape.showFill !== false && fillOp > 0 && lvls.length >= 2) {
      for (let i = 0; i < lvls.length - 1; i++) {
        const l0 = lvls[i], l1 = lvls[i + 1];
        const ya = yStart + l0 * (yEnd - yStart);
        const yb = yStart + l1 * (yEnd - yStart);
        const bCol = shape.fibOneColor ? oneCol : ((shape.fibColors && shape.fibColors[String(l0)]) || fillCol);
        ctx.fillStyle = bCol;
        ctx.globalAlpha = fillOp;
        ctx.fillRect(x1, Math.min(ya, yb), x2 - x1, Math.abs(yb - ya));
      }
    }
    ctx.globalAlpha = lineOp;
    ctx.lineWidth = shape.lineWidth || 1;
    setLineDash(shape.lineStyle || "solid");
    const fSize = shape.fontSize || 11;
    ctx.font = `${fSize}px ${UI_FONT_STACK}`;
    const pStart = shape.fibReverse ? shape.pts[0]?.price : shape.pts[1]?.price;
    const pEnd = shape.fibReverse ? shape.pts[1]?.price : shape.pts[0]?.price;
    const lblAlign = shape.fibLabelAlign || "left";
    const lblVAlign = shape.fibLabelVAlign || "top";
    const outsideLeft = lblVAlign === "middle" && lblAlign === "left" && !shape.extendLeft;
    const outsideRight = lblVAlign === "middle" && lblAlign === "right" && !shape.extendRight;
    shape._fibLevelTextRects = [];
    for (const l of lvls) {
      const y = yStart + l * (yEnd - yStart);
      const lCol = shape.fibOneColor ? oneCol : ((shape.fibColors && shape.fibColors[String(l)]) || col);
      const lvlKey = String(l);
      const customText = (shape.fibLevelTexts && shape.fibLevelTexts[lvlKey]) || "";
      const showFibText = shape.showFibText !== false;
      const showHint = showFibText && !customText && ((rc.isSelected && rc.isHovered && state.hoverFibLevel === lvlKey) || shape._editingFibLevel === lvlKey) && !rc.isDrafting && Math.abs(x2 - x1) >= 48;
      const hasMidText = showFibText && (customText || showHint) && (shape.fibTextVAlign || "top") === "middle";
      const tAlign = shape.fibTextAlign || "center";
      const tVAlign = shape.fibTextVAlign || "top";
      const tx = tAlign === "right" ? x2 - 6 : tAlign === "left" ? x1 + 6 : (x1 + x2) / 2;
      const display = customText || "+ Add text";
      const tw = hasMidText ? Math.max(ctx.measureText(display).width, 4) : 0;
      const lh = Math.ceil(fSize * 1.25);
      ctx.save();
      if (hasMidText) {
        const padX = 4, padY = 3;
        const gx = tAlign === "right" ? tx - tw - padX : tAlign === "left" ? tx - padX : tx - tw / 2 - padX;
        ctx.beginPath();
        ctx.rect(-5000, -5000, 10000 + chartRect.width, 10000 + chartRect.height);
        ctx.rect(gx, y - lh / 2 - padY, tw + padX * 2, lh + padY * 2);
        ctx.clip("evenodd");
      }
      ctx.strokeStyle = lCol;
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.lineTo(x2, y);
      ctx.stroke();
      ctx.restore();
      if (shape.showFibLevels !== false || shape.showFibPrices !== false) {
        const parts = [];
        if (shape.showFibLevels !== false) {
          parts.push(shape.fibFormat === "percent" ? `${(l * 100).toFixed(1)}%` : String(l));
        }
        if (shape.showFibPrices !== false && pStart != null && pEnd != null) {
          const pLvl = pStart + l * (pEnd - pStart);
          parts.push(`(${formatAnnotationPrice(pLvl)})`);
        }
        ctx.fillStyle = lCol;
        if (outsideLeft) {
          ctx.textAlign = "right";
          ctx.textBaseline = "middle";
          ctx.fillText(parts.join(" "), x1 - 6, y);
        } else if (outsideRight) {
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(parts.join(" "), x2 + 6, y);
        } else {
          ctx.textAlign = lblAlign;
          ctx.textBaseline = lblVAlign === "bottom" ? "top" : lblVAlign === "middle" ? "middle" : "bottom";
          const lx = lblAlign === "right" ? x2 - 4 : lblAlign === "center" ? (x1 + x2) / 2 : x1 + 4;
          const ly = lblVAlign === "bottom" ? y + 3 : lblVAlign === "middle" ? y : y - 3;
          ctx.fillText(parts.join(" "), lx, ly);
        }
      }
      if (showFibText && (customText || showHint)) {
        const ty = y;
        const hitW = Math.max(ctx.measureText(display).width, 48);
        const rx = tAlign === "right" ? tx - hitW - 6 : tAlign === "left" ? tx - 6 : tx - hitW / 2 - 6;
        const ry = tVAlign === "bottom" ? ty + 4 : tVAlign === "middle" ? ty - lh / 2 - 4 : ty - lh - 8;
        shape._fibLevelTextRects.push({
          lvl: lvlKey,
          x: rx,
          y: ry,
          w: hitW + 12,
          h: lh + 8,
          tx,
          ty,
          align: tAlign,
          vAlign: tVAlign,
          color: lCol,
        });
        if (shape._editingFibLevel !== lvlKey) {
          ctx.save();
          ctx.globalAlpha = customText ? 1 : 0.55;
          ctx.fillStyle = lCol;
          ctx.textAlign = tAlign;
          ctx.textBaseline = tVAlign === "bottom" ? "top" : tVAlign === "middle" ? "middle" : "bottom";
          const drawY = tVAlign === "bottom" ? ty + 6 : tVAlign === "middle" ? ty : ty - 6;
          ctx.fillText(display, tx, drawY);
          ctx.restore();
        }
      }
    }
    ctx.textAlign = "start";
    ctx.textBaseline = "alphabetic";
  }

  function drawLongShortShape(shape, rc) {
    const { a, b, lineOp, isHovered, isDrafting } = rc;
    const isLong = shape.tool === "long";
    const x = Math.min(a.x, b.x);
    const w = Math.max(Math.abs(b.x - a.x), 2);
    const riskPx = Math.max(Math.abs(b.y - a.y), 1);
    const rr = shape.rrRatio || 1;
    const tpPx = riskPx * rr;
    const tpY = isLong ? a.y - tpPx : a.y;
    const slY = isLong ? a.y : a.y - riskPx;
    const tCol = shape.targetColor || "#089981";
    const sCol = shape.stopColor || "#f23645";
    ctx.globalAlpha = shape.targetOpacity ?? 0.2;
    ctx.fillStyle = tCol;
    ctx.fillRect(x, tpY, w, tpPx);
    ctx.globalAlpha = shape.stopOpacity ?? 0.2;
    ctx.fillStyle = sCol;
    ctx.fillRect(x, slY, w, riskPx);
    ctx.globalAlpha = lineOp;
    ctx.strokeStyle = shape.lineColor || "#787b86";
    ctx.lineWidth = shape.lineWidth || 1;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(x, a.y);
    ctx.lineTo(x + w, a.y);
    ctx.stroke();
    const entryP = shape.pts[0]?.price;
    const slP = shape.pts[1]?.price;
    const spec = getSymbolSpec();
    const st = computePositionStats(shape, spec);
    const riskAbs = st ? st.dist : null;
    const tpAbs = st ? st.dist * rr : null;
    const pctTp = st ? st.targetPct : null;
    const pctSl = st ? st.stopPct : null;
    const tpTicks = st ? st.targetTicks : null;
    const slTicks = st ? st.stopTicks : null;
    const acct = shape.accountSize ?? 1000;
    const pd = (v) => (spec.tickSize > 0 ? Math.max(0, Math.min(8, Math.round(-Math.log10(spec.tickSize)))) : 2);
    const priceDigits = pd();
    const fmtP = (v) => v.toFixed(priceDigits);
    const money = (v) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString() : v.toFixed(2));
    const fSz = shape.fontSize || 12;
    const txtCol = shape.textColor || "#ffffff";
    const drawBadge = (cx, by, bg, lines, borderCol) => {
      ctx.font = `600 ${fSz}px ${UI_FONT_STACK}`;
      const maxW = Math.max(...lines.map((ln) => ctx.measureText(ln).width), 20);
      const padX = 10;
      const lh = fSz + 4;
      const bh = lines.length * lh + 8;
      const bw = maxW + padX * 2;
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(cx - bw / 2, by, bw, bh, 4);
      ctx.fill();
      if (borderCol) {
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.fillStyle = txtCol;
      ctx.textAlign = "center";
      lines.forEach((ln, idx) => {
        ctx.fillText(ln, cx, by + 4 + fSz + idx * lh - 1);
      });
      ctx.textAlign = "start";
    };
    if (shape.alwaysShowStats || isHovered || isDrafting) {
      const tpLabel = tpAbs != null
        ? (shape.compactStats
          ? `${fmtP(tpAbs)} (${pctTp.toFixed(2)}%)`
          : `Target: ${fmtP(tpAbs)} (${pctTp.toFixed(3)}%) ${tpTicks}, Amount: ${money(st.balanceAtTarget)}`)
        : "Target";
      const slLabel = riskAbs != null
        ? (shape.compactStats
          ? `${fmtP(riskAbs)} (${pctSl.toFixed(2)}%)`
          : `Stop: ${fmtP(riskAbs)} (${pctSl.toFixed(3)}%) ${slTicks}, Amount: ${money(st.balanceAtStop)}`)
        : "Stop";
      drawBadge(x + w / 2, isLong ? tpY - (fSz + 16) : tpY + tpPx + 4, tCol, [tpLabel]);
      drawBadge(x + w / 2, isLong ? slY + riskPx + 4 : slY - (fSz + 16), sCol, [slLabel]);
      const midLines = shape.compactStats
        ? [`R/R: ${rr.toFixed(2)} · ${formatQty(st, spec)}`]
        : [
          `Qty: ${formatQty(st, spec)}${st && st.limitedByLeverage ? " (leverage cap)" : st && st.riskCapped ? " (prop cap)" : ""}`,
          `Risk: ${st ? money(st.lossAtStop) : "-"}  Reward: ${st ? money(st.profitAtTarget) : "-"}`,
          `Risk/reward ratio: ${rr.toFixed(2)}`,
        ];
      drawBadge(x + w / 2, a.y - (midLines.length * (fSz + 4) + 8) / 2, tCol, midLines, "#ffffff");
    }
    if (shape.showEndpointPrices !== false && state.config.showPriceLabels && entryP != null && slP != null) {
      const tpP = isLong ? entryP + tpAbs : entryP - tpAbs;
      const tpScreenY = isLong ? tpY : tpY + tpPx;
      const slScreenY = isLong ? slY + riskPx : slY;
      for (const [py, pr, bg] of [[tpScreenY, tpP, tCol], [a.y, entryP, "#787b86"], [slScreenY, slP, sCol]]) {
        drawAxisPriceTag(py, pr, bg);
      }
    }
  }

  function drawSelectionHandles(shape, pts, a, b, isSelected) {
    if (shape.tool === "sessions" || shape.tool === "autolevels" || shape.tool === "autofvg") return; // chart-wide, no anchor to drag
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    ctx.fillStyle = "#131722";
    ctx.strokeStyle = isSelected ? "#2962ff" : "#787b86";
    ctx.lineWidth = 1.6;
    if (shape.tool === "table" && shape._tableHandles) {
      for (const h of shape._tableHandles) {
        ctx.beginPath();
        ctx.arc(h.x, h.y, isSelected ? 4.5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      return;
    }
    if (BOX_HANDLE_TOOLS.has(shape.tool)) {
      for (const h of getBoxHandleDefs(shape)) {
        ctx.beginPath();
        if (h.kind === "edge") {
          const sz = isSelected ? 8 : 6;
          ctx.roundRect(h.x - sz / 2, h.y - sz / 2, sz, sz, 2);
        } else {
          ctx.arc(h.x, h.y, isSelected ? 4.5 : 3.5, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.stroke();
      }
      return;
    }
    if (["channel", "flatchannel", "disjointchannel", "fibchannel"].includes(shape.tool) && pts.length >= 3) {
      const { p2a, p2b, m1, m2 } = getChannelGeometry(shape, a, b, pts[2]);
      for (const p of [a, b, p2a, p2b]) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, isSelected ? 4.5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      if (shape.tool === "channel" || shape.tool === "fibchannel") {
        const sz = isSelected ? 8 : 6;
        for (const m of [m1, m2]) {
          ctx.beginPath();
          ctx.roundRect(m.x - sz / 2, m.y - sz / 2, sz, sz, 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      return;
    }
    const handlePts = shape.tool === "regression" && shape._regHandles
      ? shape._regHandles
      : shape.tool === "sector" && shape._sectorHandles
        ? shape._sectorHandles
        : (shape.tool === "brush" || shape.tool === "highlighter")
          ? [pts[0], pts[pts.length - 1]]
          : pts.slice(0, 8);
    if (shape.tool === "regression" && shape._regCorners) {
      ctx.save();
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#2962ff";
      ctx.lineWidth = 1.4;
      for (const cp of shape._regCorners) {
        ctx.beginPath();
        ctx.arc(cp.x, cp.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
    if (shape.tool === "long" || shape.tool === "short") {
      const x = Math.min(a.x, b.x);
      const w = Math.max(Math.abs(b.x - a.x), 2);
      const riskPx = Math.max(Math.abs(b.y - a.y), 1);
      const tpPx = riskPx * (shape.rrRatio || 1);
      const isLong = shape.tool === "long";
      const tpY = isLong ? a.y - tpPx : a.y + tpPx;
      const slY = isLong ? a.y + riskPx : a.y - riskPx;
      const r = isSelected ? 4.5 : 3.5;
      ctx.beginPath();
      ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const sq = isSelected ? 4.5 : 3.5;
      for (const hp of [{ x: a.x, y: slY }, { x: a.x, y: tpY }, { x: x + w, y: a.y }]) {
        ctx.beginPath();
        ctx.roundRect(hp.x - sq, hp.y - sq, sq * 2, sq * 2, 2);
        ctx.fill();
        ctx.stroke();
      }
      return;
    }
    for (const p of handlePts) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, isSelected ? 4.5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

