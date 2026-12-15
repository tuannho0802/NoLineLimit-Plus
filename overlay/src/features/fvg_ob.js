  // ===== Add-on: automatic Fair Value Gaps and Order Blocks (tool "autofvg") =====
  // Shape options: fvgShow, obShow, minAtr (min size as a fraction of ATR14), mitigation
  // ("touch" | "mid" | "full"), hideMitigated, obBody (use candle bodies), lookback (bars),
  // maxZones, bullColor, bearColor, obBullColor, obBearColor, zoneOpacity, extend.

  /**
   * Pure detection.
   * @param {{i:number,t:number,o:number,h:number,l:number,c:number}[]} bars
   * @param {any} o options
   * @returns {{type:string, dir:string, i0:number, i1:number|null, top:number, bottom:number, mitigated:boolean}[]}
   */
  function detectFvgOb(bars, o) {
    const opt = Object.assign({ fvgShow: true, obShow: true, minAtr: 0.1, mitigation: "full", obBody: false, maxZones: 30 }, o || {});
    const zones = [];
    if (!bars || bars.length < 3) return zones;
    // ATR(14) as a rolling simple average of true range.
    const tr_ = bars.map((b, i) => (i ? Math.max(b.h - b.l, Math.abs(b.h - bars[i - 1].c), Math.abs(b.l - bars[i - 1].c)) : b.h - b.l));
    const atrAt = (i) => {
      const n = Math.min(14, i + 1);
      let s = 0;
      for (let k = i - n + 1; k <= i; k++) s += tr_[k];
      return s / n;
    };
    for (let i = 2; i < bars.length; i++) {
      const a = bars[i - 2], c = bars[i];
      const minSize = (opt.minAtr || 0) * atrAt(i);
      let dir = null, top = 0, bottom = 0;
      if (a.h < c.l && c.l - a.h >= minSize) { dir = "bull"; bottom = a.h; top = c.l; }
      else if (a.l > c.h && a.l - c.h >= minSize) { dir = "bear"; top = a.l; bottom = c.h; }
      if (!dir) continue;
      if (opt.fvgShow) zones.push({ type: "fvg", dir, i0: bars[i - 1].i, idx: i, top, bottom, i1: null, mitigated: false });
      if (opt.obShow) {
        // Last opposite-colour candle before the displacement.
        for (let k = i - 1; k >= Math.max(0, i - 6); k--) {
          const b = bars[k];
          const opposite = dir === "bull" ? b.c < b.o : b.c > b.o;
          if (!opposite) continue;
          const hi = opt.obBody ? Math.max(b.o, b.c) : b.h;
          const lo = opt.obBody ? Math.min(b.o, b.c) : b.l;
          if (!zones.some((z) => z.type === "ob" && z.i0 === b.i)) zones.push({ type: "ob", dir, i0: b.i, idx: k, top: hi, bottom: lo, i1: null, mitigated: false });
          break;
        }
      }
    }
    // Mitigation: scan later bars.
    for (const z of zones) {
      const level = opt.mitigation === "touch" ? (z.dir === "bull" ? z.top : z.bottom) : opt.mitigation === "mid" ? (z.top + z.bottom) / 2 : z.dir === "bull" ? z.bottom : z.top;
      const start = z.type === "fvg" ? z.idx + 1 : z.idx + 2;
      for (let k = start; k < bars.length; k++) {
        const b = bars[k];
        const hit = z.dir === "bull" ? b.l <= level : b.h >= level;
        if (hit) { z.i1 = b.i; z.mitigated = true; break; }
      }
    }
    const live = zones.sort((x, y) => y.i0 - x.i0);
    return live.slice(0, Math.max(1, opt.maxZones || 30) * 3);
  }

  const fvgCache = new WeakMap();
  function getFvgZones(shape, tv) {
    let b;
    try { b = tv.series.bars(); } catch { return []; }
    const last = b.lastIndex();
    const lb = Math.max(50, Math.min(5000, shape.lookback || 500));
    const lv = b.valueAt(last) || [];
    const key = [last, lv[0], lv[2], lv[3], lb, shape.fvgShow, shape.obShow, shape.minAtr, shape.mitigation, shape.obBody, shape.maxZones, shape.hideMitigated].join("|");
    const c = fvgCache.get(shape);
    if (c && c.key === key) return c.zones;
    const rows = readBars(tv, Math.max(b.firstIndex(), last - lb), last);
    let zones = detectFvgOb(rows, { fvgShow: shape.fvgShow !== false, obShow: shape.obShow !== false, minAtr: shape.minAtr ?? 0.1, mitigation: shape.mitigation || "full", obBody: !!shape.obBody, maxZones: shape.maxZones || 10 });
    if (shape.hideMitigated !== false) zones = zones.filter((z) => !z.mitigated);
    const max = shape.maxZones || 10;
    const fv = zones.filter((z) => z.type === "fvg").slice(0, max);
    const ob = zones.filter((z) => z.type === "ob").slice(0, max);
    zones = fv.concat(ob);
    fvgCache.set(shape, { key, zones });
    return zones;
  }

  function drawAutoFvg(ctx, shape, col) {
    const tv = frameTv || tvChart();
    const hits = [];
    sessionHitCache.set(shape, hits);
    if (!tv) return;
    const zones = getFvgZones(shape, tv);
    const bw = Math.abs(tv.ts.indexToCoordinate(1) - tv.ts.indexToCoordinate(0)) || 6;
    const op = shape.zoneOpacity ?? 0.18;
    ctx.setLineDash([]);
    ctx.lineWidth = 1;
    ctx.font = `600 10px ${UI_FONT_STACK}`;
    ctx.textBaseline = "top";
    for (const z of zones) {
      const x0 = tv.ts.indexToCoordinate(z.i0) - bw / 2;
      const x1 = z.i1 != null && shape.extend !== "always" ? tv.ts.indexToCoordinate(z.i1) + bw / 2 : chartRect.width;
      if (!Number.isFinite(x0) || x1 < 0 || x0 > chartRect.width) continue;
      const yT = tv.ps.priceToCoordinate(z.top, tv.fv);
      const yB = tv.ps.priceToCoordinate(z.bottom, tv.fv);
      const y0 = Math.min(yT, yB), h = Math.max(1, Math.abs(yB - yT));
      const c = z.type === "fvg"
        ? (z.dir === "bull" ? shape.bullColor || "#089981" : shape.bearColor || "#f23645")
        : (z.dir === "bull" ? shape.obBullColor || "#2962ff" : shape.obBearColor || "#ff9800");
      ctx.globalAlpha = z.mitigated ? op * 0.5 : op;
      ctx.fillStyle = c;
      ctx.fillRect(x0, y0, x1 - x0, h);
      ctx.globalAlpha = z.mitigated ? 0.4 : 0.85;
      ctx.strokeStyle = c;
      ctx.strokeRect(x0, y0, x1 - x0, h);
      const lbl = z.type === "fvg" ? "FVG" : "OB";
      ctx.fillStyle = c;
      ctx.fillText(lbl, x0 + 3, y0 + 2);
      hits.push({ x0, y0, x1, y1: y0 + h, labelW: ctx.measureText(lbl).width + 6, zone: z });
    }
    ctx.globalAlpha = 1;
    ctx.textBaseline = "alphabetic";
  }

  /** Alert levels for the newest live zones (edges). */
  function getFvgAlertLevels(shape) {
    const c = fvgCache.get(shape);
    if (!c) return [];
    const out = [];
    for (const z of c.zones.filter((x) => !x.mitigated).slice(0, 6)) {
      const name = `${z.type === "fvg" ? "FVG" : "OB"} ${z.dir}`;
      out.push({ price: z.dir === "bull" ? z.top : z.bottom, label: name });
    }
    return out;
  }

  // Shape settings dialog.
  SHAPE_INPUT_PANELS.autofvg = (ctx, s) => {
    const chk = (key, label, defOn) => ctx.addRow(label, (ctrl) => {
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "tvd-checkbox";
      cb.checked = defOn ? s[key] !== false : !!s[key];
      cb.onchange = () => { s[key] = cb.checked; };
      ctrl.appendChild(cb);
    });
    const num = (key, label, def, step) => ctx.addRow(label, (ctrl) => {
      ctrl.appendChild(numInput(s[key] ?? def, (v) => { s[key] = v == null ? def : v; }, step, 70));
    });
    chk("fvgShow", tr("fvgShowFvg"), true);
    chk("obShow", tr("fvgShowOb"), true);
    chk("obBody", tr("fvgObBody"), false);
    num("minAtr", tr("fvgMinAtr"), 0.1, "0.05");
    ctx.addRow(tr("fvgMitigation"), (ctrl) => ctrl.appendChild(selectInput([["touch", tr("fvgMitTouch")], ["mid", tr("fvgMitMid")], ["full", tr("fvgMitFull")]], s.mitigation || "full", (v) => { s.mitigation = v; })));
    chk("hideMitigated", tr("fvgHideMitigated"), true);
    num("lookback", tr("fvgLookback"), 500, "50");
    num("maxZones", tr("fvgMaxZones"), 10, "1");
    const hint = document.createElement("div");
    hint.style.cssText = "font-size:11.5px;color:#787b86;margin-top:6px;line-height:1.45;";
    hint.textContent = tr("fvgHint");
    ctx.body.appendChild(hint);
  };
  SHAPE_STYLE_PANELS.autofvg = (ctx, s) => {
    for (const [key, label, def] of [["bullColor", "FVG ↑", "#089981"], ["bearColor", "FVG ↓", "#f23645"], ["obBullColor", "OB ↑", "#2962ff"], ["obBearColor", "OB ↓", "#ff9800"]]) {
      ctx.addRow(label, (ctrl) => ctx.addColorInput(ctrl, s[key] || def, undefined, (c) => { s[key] = c; }));
    }
    ctx.addRow(tr("fvgOpacity"), (ctrl) => ctrl.appendChild(numInput(s.zoneOpacity ?? 0.18, (v) => { s.zoneOpacity = v ?? 0.18; }, "0.02", 70)));
    ctx.addRow(tr("fvgExtend"), (ctrl) => ctrl.appendChild(selectInput([["until", tr("fvgExtUntil")], ["always", tr("fvgExtAlways")]], s.extend || "until", (v) => { s.extend = v; })));
  };

  // Existing zones drawings are hidden while the add-on is off.
  shapeHiders.push((s) => s.tool === "autofvg" && !feat("fvgOb"));
