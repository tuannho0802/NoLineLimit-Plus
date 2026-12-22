  function tvChart() {
    try {
      const c = window.TradingViewApi && window.TradingViewApi.activeChart && window.TradingViewApi.activeChart();
      if (!c || (c.hasModel && !c.hasModel())) return null;
      const model = c.chartModel();
      const series = model.mainSeries();
      const ts = model.timeScale();
      const ps = series.priceScale();
      const fv = series.firstValue();
      if (fv === null || fv === undefined || ts.isEmpty?.()) return null;
      return { c, model, series, ts, ps, fv };
    } catch {
      return null;
    }
  }

  function resolutionSeconds(res) {
    const s = String(res || "").toUpperCase();
    const n = parseInt(s, 10) || 1;
    if (/^\d+$/.test(s)) return n * 60;
    if (s.endsWith("S")) return n;
    if (s.endsWith("H")) return n * 3600;
    if (s.endsWith("D")) return n * 86400;
    if (s.endsWith("W")) return n * 604800;
    if (s.endsWith("M")) return n * 2592000;
    return 60;
  }

  function detectTicker() {
    const tv = tvChart();
    if (tv) {
      try {
        return tv.c.symbol();
      } catch {}
    }
    return state.ticker || "DEFAULT";
  }

  function timeAtIndex(tv, idx) {
    const t = tv.ts.indexToTimePoint(idx);
    return typeof t === "number" ? t : null;
  }

  /** Time (seconds) of a loaded bar, or null. */
  function barTimeAt(tv, bars, i) {
    const v = bars.valueAt(i);
    if (v && Number.isFinite(v[0])) return v[0];
    return timeAtIndex(tv, i);
  }

  /**
   * Index of the last loaded bar whose open time is <= t (binary search over the bars).
   * TradingView's timePointToIndex only knows times that exist on the current timeframe, so a
   * point made at 10:15 on M15 had no index on H1 and the drawing stayed at its old place.
   */
  function barIndexAtOrBefore(tv, t) {
    const bars = tv.series.bars();
    let lo = bars.firstIndex();
    let hi = bars.lastIndex();
    if (lo == null || hi == null || hi < lo) return null;
    const tLo = barTimeAt(tv, bars, lo);
    if (tLo === null || t < tLo) return null;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      const tm = barTimeAt(tv, bars, mid);
      if (tm !== null && tm <= t) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  function clampTimeToBarIndex(tv, t) {
    const bars = tv.series.bars();
    const firstIdx = bars.firstIndex();
    const lastIdx = bars.lastIndex();
    const firstT = timeAtIndex(tv, firstIdx);
    const lastT = timeAtIndex(tv, lastIdx);
    const sec = resolutionSeconds(tv.c.resolution());
    if (firstT !== null && t < firstT) {
      return { clamped: true, idx: firstIdx - (firstT - t) / sec, firstIdx, lastIdx, firstT, lastT, sec };
    }
    if (lastT !== null && t >= lastT + sec) {
      return { clamped: true, idx: lastIdx + (t - lastT) / sec, firstIdx, lastIdx, firstT, lastT, sec };
    }
    if (lastT !== null && t >= lastT) {
      return { clamped: false, idx: lastIdx, t0: lastT, firstIdx, lastIdx, firstT, lastT, sec };
    }
    const idx = barIndexAtOrBefore(tv, t);
    if (idx === null) return null;
    const t0 = barTimeAt(tv, bars, idx);
    return { clamped: false, idx, t0, firstIdx, lastIdx, firstT, lastT, sec };
  }

  function timeToX(tv, t, subBar = false) {
    const info = clampTimeToBarIndex(tv, t);
    if (!info) return null;
    const spacing = tv.ts.barSpacing();
    if (info.clamped) {
      if (subBar) {
        if (info.firstT !== null && t < info.firstT) {
          return tv.ts.indexToCoordinate(info.firstIdx) + ((t - info.firstT) / info.sec - 0.5) * spacing;
        }
        return tv.ts.indexToCoordinate(info.lastIdx) + ((t - info.lastT) / info.sec - 0.5) * spacing;
      }
      if (info.firstT !== null && t < info.firstT) {
        return tv.ts.indexToCoordinate(info.firstIdx) - Math.ceil((info.firstT - t) / info.sec) * spacing;
      }
      return tv.ts.indexToCoordinate(info.lastIdx) + Math.floor((t - info.lastT) / info.sec) * spacing;
    }
    if (!subBar) {
      return tv.ts.indexToCoordinate(info.idx);
    }
    const t1 = info.idx < info.lastIdx ? timeAtIndex(tv, info.idx + 1) : (info.t0 !== null ? info.t0 + info.sec : null);
    let frac = 0.5;
    if (info.t0 !== null && t1 !== null && t1 > info.t0) {
      frac = Math.max(0, Math.min(1, (t - info.t0) / (t1 - info.t0)));
    }
    return tv.ts.indexToCoordinate(info.idx) + (frac - 0.5) * spacing;
  }

  function xToTime(tv, x) {
    const fi = tv.ts.coordinateToFloatIndex(x);
    const shifted = fi + 0.5;
    const bars = tv.series.bars();
    const firstIdx = bars.firstIndex();
    const lastIdx = bars.lastIndex();
    const firstT = timeAtIndex(tv, firstIdx);
    const lastT = timeAtIndex(tv, lastIdx);
    const sec = resolutionSeconds(tv.c.resolution());
    if (lastT !== null && shifted >= lastIdx + 1) {
      return lastT + (shifted - lastIdx) * sec;
    }
    if (firstT !== null && shifted <= firstIdx) {
      return firstT - (firstIdx - shifted) * sec;
    }
    const idx = Math.floor(shifted);
    const frac = shifted - idx;
    const t0 = timeAtIndex(tv, idx);
    const t1 = idx < lastIdx ? timeAtIndex(tv, idx + 1) : (t0 !== null ? t0 + sec : null);
    if (t0 !== null && t1 !== null) return t0 + frac * (t1 - t0);
    if (t0 !== null) return t0 + frac * sec;
    if (firstT !== null) return firstT + (shifted - firstIdx) * sec;
    return null;
  }

  function timeToBarIndex(tv, t) {
    if (!tv || t == null || !Number.isFinite(t)) return null;
    const info = clampTimeToBarIndex(tv, t);
    return info ? Math.round(info.idx) : null;
  }

  function barIndexToTime(tv, barIdx) {
    if (!tv || barIdx == null || !Number.isFinite(barIdx)) return null;
    const idx = Math.round(barIdx);
    const bars = tv.series.bars();
    const firstIdx = bars.firstIndex();
    const lastIdx = bars.lastIndex();
    const sec = resolutionSeconds(tv.c.resolution());
    if (idx < firstIdx) {
      const firstT = timeAtIndex(tv, firstIdx);
      return firstT !== null ? firstT - (firstIdx - idx) * sec : null;
    }
    if (idx > lastIdx) {
      const lastT = timeAtIndex(tv, lastIdx);
      return lastT !== null ? lastT + (idx - lastIdx) * sec : null;
    }
    return timeAtIndex(tv, idx);
  }

  let frameTv = null;
  let lastScreenCache = new WeakMap();
  let childBarCache = new WeakMap();

  function detectBarAnchor(bar, price) {
    if (!bar || !Number.isFinite(price)) return null;
    const o = bar[1];
    const h = bar[2];
    const l = bar[3];
    const c = bar[4];
    if (!Number.isFinite(o) || !Number.isFinite(h) || !Number.isFinite(l) || !Number.isFinite(c)) return null;
    const range = Math.max(h - l, Math.abs(h) * 1e-6, 1e-9);
    const eps = range * 0.01;
    const dh = Math.abs(price - h);
    const dl = Math.abs(price - l);
    if (price >= h - eps && dh <= dl) return "h";
    if (price <= l + eps && dl <= dh) return "l";
    const dOpen = Math.abs(price - o);
    const dClose = Math.abs(price - c);
    if (dOpen <= eps && dOpen <= dClose) return "o";
    if (dClose <= eps) return "c";
    return null;
  }

  /** True when two prices are the same quote (values from different timeframes are identical). */
  function samePrice(a, b) {
    return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(1e-9, Math.abs(b) * 1e-7);
  }

  /**
   * Point made on a HIGHER timeframe, shown on a lower one: the lower-timeframe bar that made
   * that high / low / open / close. First an exact price match (robust to sessions that start
   * before the higher bar's time, e.g. forex days opening at 17:00 New York), searched inside the
   * higher bar and then half a bar around it; otherwise the bar whose range is closest.
   */
  function resolveChildBarIndex(tv, pt, info) {
    const cacheKey = `${info.sec}|${pt.time}|${pt.price}|${pt.tf}|${pt.anchor || ""}|${info.idx}|${info.firstIdx}|${info.lastIdx}|${info.firstT ?? ""}|${info.lastT ?? ""}`;
    const cached = childBarCache.get(pt);
    if (cached && cached.key === cacheKey) return cached.idx;
    const exact = findExactChildBar(tv, pt, info);
    if (exact !== null) {
      childBarCache.set(pt, { key: cacheKey, idx: exact });
      return exact;
    }

    let startIdx = info.idx;
    const tStart = timeAtIndex(tv, startIdx);
    if (tStart !== null && tStart < pt.time) startIdx += 1;
    const endTime = pt.time + pt.tf;
    let endIdx = startIdx - 1;
    for (let i = startIdx; i <= info.lastIdx; i++) {
      const t = timeAtIndex(tv, i);
      if (t === null || t >= endTime) break;
      endIdx = i;
    }

    let bestIdx = info.idx;
    if (endIdx >= startIdx) {
      const bars = tv.series.bars();
      if (pt.anchor === "o") {
        bestIdx = startIdx;
      } else if (pt.anchor === "c") {
        bestIdx = endIdx;
      } else if (pt.anchor === "h") {
        bestIdx = startIdx;
        let maxH = -Infinity;
        for (let i = startIdx; i <= endIdx; i++) {
          const bar = bars.valueAt(i);
          if (bar && Number.isFinite(bar[2]) && bar[2] > maxH) {
            maxH = bar[2];
            bestIdx = i;
          }
        }
      } else if (pt.anchor === "l") {
        bestIdx = startIdx;
        let minL = Infinity;
        for (let i = startIdx; i <= endIdx; i++) {
          const bar = bars.valueAt(i);
          if (bar && Number.isFinite(bar[3]) && bar[3] < minL) {
            minL = bar[3];
            bestIdx = i;
          }
        }
      } else {
        bestIdx = startIdx;
        let bestRangeDist = Infinity;
        let bestOhlcDist = Infinity;
        for (let i = startIdx; i <= endIdx; i++) {
          const bar = bars.valueAt(i);
          if (!bar) continue;
          const o = bar[1];
          const h = bar[2];
          const l = bar[3];
          const c = bar[4];
          if (!Number.isFinite(h) || !Number.isFinite(l)) continue;
          const rangeDist = pt.price > h ? pt.price - h : (pt.price < l ? l - pt.price : 0);
          const ohlcDist = Math.min(
            Math.abs(pt.price - o),
            Math.abs(pt.price - h),
            Math.abs(pt.price - l),
            Math.abs(pt.price - c)
          );
          if (rangeDist < bestRangeDist || (rangeDist === bestRangeDist && ohlcDist < bestOhlcDist)) {
            bestRangeDist = rangeDist;
            bestOhlcDist = ohlcDist;
            bestIdx = i;
          }
        }
      }
    }

    if (endIdx >= startIdx) {
      childBarCache.set(pt, { key: cacheKey, idx: bestIdx });
    }
    return bestIdx;
  }

  function findExactChildBar(tv, pt, info) {
    if (!pt.anchor || !Number.isFinite(pt.price)) return null;
    const field = { o: 1, h: 2, l: 3, c: 4 }[pt.anchor];
    if (!field) return null;
    const bars = tv.series.bars();
    const scan = (from, to) => {
      const i0 = barIndexAtOrBefore(tv, from);
      let start = i0 === null ? info.firstIdx : i0;
      const t0 = barTimeAt(tv, bars, start);
      if (t0 !== null && t0 < from) start += 1;
      const hits = [];
      for (let i = start; i <= info.lastIdx; i++) {
        const t = barTimeAt(tv, bars, i);
        if (t === null || t >= to) break;
        const bar = bars.valueAt(i);
        if (bar && samePrice(bar[field], pt.price)) hits.push({ i, t });
      }
      return hits;
    };
    const inBar = scan(pt.time, pt.time + pt.tf);
    const pick = (hits) => {
      if (!hits.length) return null;
      // Open → first, close → last, high/low → the first time it was reached.
      return pt.anchor === "c" ? hits[hits.length - 1].i : hits[0].i;
    };
    if (inBar.length) return pick(inBar);
    const around = scan(pt.time - pt.tf / 2, pt.time + pt.tf * 1.5);
    if (!around.length) return null;
    // Nearest to the higher bar.
    around.sort((a, b) => Math.abs(a.t - pt.time) - Math.abs(b.t - pt.time));
    return around[0].i;
  }

  /**
   * Point made on a LOWER timeframe, shown on a higher one: the bar that contains its time.
   * Exception: daily/weekly bars are stamped with a date while their session may open the evening
   * before (forex and gold open at 17:00 New York). A high/low/open/close made in that evening
   * belongs to the NEXT bar; it is recognised by the next bar having exactly that price.
   */
  function resolveParentBarIndex(tv, pt, info) {
    const bars = tv.series.bars();
    const idx = info.idx;
    const f = { o: 1, h: 2, l: 3, c: 4 }[pt.anchor || ""];
    if (!f || !Number.isFinite(pt.price) || idx >= info.lastIdx) return idx;
    const next = barTimeAt(tv, bars, idx + 1);
    if (next === null || next - pt.time > Math.min(info.sec / 2, 12 * 3600)) return idx;
    const cur = bars.valueAt(idx);
    const nxt = bars.valueAt(idx + 1);
    if (cur && samePrice(cur[f], pt.price)) return idx;
    if (nxt && samePrice(nxt[f], pt.price)) return idx + 1;
    return idx;
  }

  function toChartPt(sx, sy, opts) {
    const tv = frameTv || tvChart();
    if (!tv) return { time: null, price: null };
    const price = tv.ps.coordinateToPrice(sy, tv.fv);
    if (opts && opts.subBar) {
      return { time: xToTime(tv, sx), price };
    }
    const idx = Math.round(tv.ts.coordinateToFloatIndex(sx));
    const barTime = barIndexToTime(tv, idx);
    const sec = resolutionSeconds(tv.c.resolution());
    const pt = { time: barTime, price, tf: sec };
    const bar = tv.series.bars().valueAt(idx);
    if (bar) {
      const anchor = detectBarAnchor(bar, price);
      if (anchor) pt.anchor = anchor;
    }
    return pt;
  }

  function toScreenPt(pt, opts) {
    const tv = frameTv || tvChart();
    const subBar = Boolean(opts && typeof opts === "object" && opts.subBar);
    let res = "";
    if (tv) {
      try { res = String(tv.c.resolution()); } catch {}
    }
    if (tv && pt.time != null && pt.price != null) {
      let x;
      if (!subBar && pt.tf) {
        const info = clampTimeToBarIndex(tv, pt.time);
        if (info && !info.clamped && info.sec < pt.tf) {
          x = tv.ts.indexToCoordinate(resolveChildBarIndex(tv, pt, info));
        } else if (info && !info.clamped && info.sec > pt.tf) {
          x = tv.ts.indexToCoordinate(resolveParentBarIndex(tv, pt, info));
        } else {
          x = timeToX(tv, pt.time, false);
        }
      } else {
        x = timeToX(tv, pt.time, subBar);
      }
      const y = tv.ps.priceToCoordinate(pt.price, tv.fv);
      if (Number.isFinite(x) && Number.isFinite(y)) {
        const p = { x, y, res };
        lastScreenCache.set(pt, p);
        return { x, y };
      }
    }
    // While a new timeframe is loading, never fall back to a position from another timeframe.
    const last = lastScreenCache.get(pt);
    if (last && (!res || last.res === res)) return { x: last.x, y: last.y };
    return { x: -99999, y: -99999 };
  }

  function toShapeScreenPts(shape) {
    const subBar = Boolean(shape && (shape.tool === "brush" || shape.tool === "highlighter"));
    return subBar ? shape.pts.map((pt) => toScreenPt(pt, { subBar: true })) : shape.pts.map(toScreenPt);
  }

  function magnetPoint(sx, sy) {
    const tv = frameTv || tvChart();
    if (!tv) return null;
    const idx = Math.round(tv.ts.coordinateToFloatIndex(sx));
    const bar = tv.series.bars().valueAt(idx);
    if (!bar) return null;
    const bx = tv.ts.indexToCoordinate(idx);
    if (!Number.isFinite(bx)) return null;
    const ys = [bar[1], bar[2], bar[3], bar[4]]
      .map((p) => tv.ps.priceToCoordinate(p, tv.fv))
      .filter((y) => Number.isFinite(y));
    if (!ys.length) return null;
    const yHigh = Math.min(...ys);
    const yLow = Math.max(...ys);
    if (sy <= yHigh) return { x: bx, y: yHigh };
    if (sy >= yLow) return { x: bx, y: yLow };
    let bestY = ys[0];
    let bestDy = Math.abs(ys[0] - sy);
    for (let i = 1; i < ys.length; i++) {
      const dy = Math.abs(ys[i] - sy);
      if (dy < bestDy) {
        bestDy = dy;
        bestY = ys[i];
      }
    }
    return { x: bx, y: bestY };
  }

  function migrateLegacyShapes() {
    const tv = tvChart();
    if (!tv) return false;
    let changed = false;
    for (const key of Object.keys(state.db)) {
      const arr = state.db[key];
      if (!Array.isArray(arr)) continue;
      for (const s of arr) {
        if (!s || !Array.isArray(s.pts)) continue;
        for (const pt of s.pts) {
          if (pt.time === undefined && pt.x !== undefined) {
            pt.time = xToTime(tv, pt.x);
            if (pt.price == null) pt.price = tv.ps.coordinateToPrice((pt.yNorm || 0.5) * tv.ps.height(), tv.fv);
            delete pt.x;
            delete pt.yNorm;
            changed = true;
          }
        }
      }
    }
    const sym = detectTicker();
    for (const legacyKey of ["LIVE", "DEFAULT"]) {
      if (legacyKey !== sym && Array.isArray(state.db[legacyKey]) && state.db[legacyKey].length) {
        if (!Array.isArray(state.db[sym])) state.db[sym] = [];
        state.db[sym] = state.db[sym].concat(state.db[legacyKey]);
        delete state.db[legacyKey];
        changed = true;
      }
    }
    if (changed) saveDb();
    return true;
  }

  function mapTvApiNameToTool(name) {
    const n = String(name || "").toLowerCase();
    if (n.includes("elliott_impulse")) return "elliott12345";
    if (n.includes("elliott_correction")) return "elliottabc";
    if (n.includes("elliott_triangle")) return "elliottabcde";
    if (n.includes("elliott_double")) return "elliottwxy";
    if (n.includes("elliott_triple")) return "elliottwxyxz";
    if (n.includes("info_line")) return "infoline";
    if (n.includes("trend_angle")) return "trendangle";
    if (n.includes("horizontal_ray") || n.includes("horz_ray")) return "hray";
    if (n.includes("horizontal_line") || n.includes("horz_line")) return "hline";
    if (n.includes("vertical_line") || n.includes("vert_line")) return "vline";
    if (n.includes("cross_line")) return "cross";
    if (n.includes("extended")) return "ext";
    if (n.includes("ray")) return "ray";
    if (n.includes("trend_line")) return "trend";
    if (n.includes("flat")) return "flatchannel";
    if (n.includes("disjoint")) return "disjointchannel";
    if (n.includes("regression")) return "regression";
    if (n.includes("parallel_channel")) return "channel";
    if (n.includes("schiff_pitchfork_2") || n.includes("modified_schiff")) return "modschiff";
    if (n.includes("inside_pitchfork")) return "inside";
    if (n.includes("schiff")) return "schiff";
    if (n.includes("pitchfork")) return "pitchfork";
    if (n.includes("fib_trend_ext") || n.includes("fib_extension")) return "fibext";
    if (n.includes("fib_channel")) return "fibchannel";
    if (n.includes("fib_speed_resist_fan") || n.includes("fib_speed_resistance_fan")) return "fibfan";
    if (n.includes("fib_speed_resist_arcs") || n.includes("fib_speed_resistance_arcs")) return "fibarcs";
    if (n.includes("fib_circles")) return "fibcircles";
    if (n.includes("pitchfan")) return "pitchfan";
    if (n.includes("sine")) return "sineline";
    if (n.includes("time_cycles")) return "timecycles";
    if (n.includes("trend_based_fib_time") || n.includes("fib_time_ext")) return "fibtimeext";
    if (n.includes("fib_spiral")) return "fibspiral";
    if (n.includes("fib_wedge")) return "fibwedge";
    if (n.includes("fib_time")) return "fibtime";
    if (n.includes("fib")) return "fibo";
    if (n.includes("gannbox_fan") || n.includes("gann_fan")) return "gannfan";
    if (n.includes("gann")) return "gannbox";
    if (n.includes("cyclic")) return "cyclic";
    if (n.includes("xabcd") || n.includes("5points_pattern")) return "xabcd";
    if (n.includes("cypher")) return "cypher";
    if (n.includes("abcd")) return "abcd";
    if (n.includes("head_and_shoulders")) return "headshoulders";
    if (n.includes("three_drives")) return "threedrives";
    if (n.includes("sector")) return "sector";
    if (n.includes("anchored_vwap")) return "anchoredvwap";
    if (n.includes("bars_pattern")) return "barspattern";
    if (n.includes("ghost_feed")) return "ghostfeed";
    if (n.includes("pattern") || n.includes("elliott")) return "pattern";
    if (n.includes("long_position") || n.includes("risk_reward_long")) return "long";
    if (n.includes("short_position") || n.includes("risk_reward_short")) return "short";
    if (n.includes("date_and_price")) return "datepricerange";
    if (n.includes("date_range")) return "daterange";
    if (n.includes("price_range")) return "measure";
    if (n.includes("highlighter")) return "highlighter";
    if (n.includes("brush")) return "brush";
    if (n.includes("arrow_up")) return "arrowup";
    if (n.includes("arrow_down")) return "arrowdown";
    if (n.includes("arrow")) return "arrow";
    if (n.includes("triangle")) return "triangle";
    if (n.includes("circle")) return "circle";
    if (n.includes("ellipse")) return "ellipse";
    if (n.includes("rectangle") || n.includes("rect")) return "box";
    if (n.includes("path") || n.includes("polyline") || n.includes("curve")) return "path";
    if (n.includes("price_label")) return "pricelabel";
    if (n.includes("price_note")) return "pricenote";
    if (n.includes("text_note")) return "textnote";
    if (n.includes("signpost")) return "signpost";
    if (n.includes("flag")) return "flag";
    if (n.includes("comment")) return "comment";
    if (n.includes("callout")) return "callout";
    if (n.includes("table")) return "table";
    if (n.includes("note")) return "note";
    if (n.includes("text")) return "text";
    return "trend";
  }

  function importFromTradingView(removeOriginals = false) {
    const tv = tvChart();
    if (!tv) return { imported: 0, skipped: 0 };
    const all = tv.c.getAllShapes ? tv.c.getAllShapes() : [];
    const shapes = getShapes();
    const existingTvIds = new Set(shapes.map((s) => s.tvNativeId).filter(Boolean));
    let imported = 0;
    let skipped = 0;
    const toRemove = [];

    for (const item of all) {
      if (existingTvIds.has(item.id)) {
        skipped++;
        if (removeOriginals) toRemove.push(item.id);
        continue;
      }
      try {
        const sh = tv.c.getShapeById(item.id);
        if (!sh) continue;
        const rawPts = sh.getPoints ? sh.getPoints() : [];
        if (!rawPts || !rawPts.length) continue;
        const props = sh.getProperties ? sh.getProperties() : {};
        const tool = mapTvApiNameToTool(item.name);

        const pts = rawPts.map((p) => ({
          time: p.time ?? p.timestamp ?? null,
          price: p.price ?? null,
        }));
        if (pts.some((p) => p.time == null || p.price == null)) continue;

        const mapped = tvPropsToOverlayProps(props, tool) || {};
        let rrRatio = state.config.rrRatio;
        if ((tool === "long" || tool === "short") && typeof props.profitLevel === "number" && typeof props.stopLevel === "number" && props.stopLevel > 0) {
          rrRatio = Math.max(0.1, Number((props.profitLevel / props.stopLevel).toFixed(2)));
        }

        const baseShape = {
          id: Date.now() + Math.random(),
          tvNativeId: item.id,
          tool,
          color: state.config.color,
          fillColor: props.linecolor || props.color || state.config.fillColor,
          fillOpacity: state.config.fillOpacity,
          lineStyle: "solid",
          lineWidth: state.config.lineWidth,
          extendLeft: !!props.extendLeft,
          extendRight: !!props.extendRight,
          showMidline: props.showMidline !== false && props.middleLine !== false,
          showMidpoint: !!props.showMiddlePoint,
          leftEnd: props.leftEnd === 1 ? "arrow" : "normal",
          rightEnd: props.rightEnd === 1 ? "arrow" : "normal",
          text: props.text || "",
          textColor: "#d1d4dc",
          fontSize: 14,
          boldText: !!props.bold,
          italicText: !!props.italic,
          rrRatio,
          pts,
        };
        shapes.push(Object.assign(baseShape, mapped));
        imported++;
        if (removeOriginals) toRemove.push(item.id);
      } catch {}
    }

    if (removeOriginals) {
      for (const id of toRemove) {
        try { tv.c.removeEntity(id); } catch {}
      }
    }
    if (imported > 0) {
      saveDb();
      refreshStatus();
      refreshPropBar();
      overlayLog("success", "IMPORT", `Imported ${imported} drawing(s) from TradingView (skipped ${skipped})`);
    }
    return { imported, skipped };
  }

  const indOverlay = document.createElement("canvas");
  indOverlay.id = "tv-draw-ind-overlay";
  Object.assign(indOverlay.style, {
    position: "fixed",
    zIndex: "4",
    pointerEvents: "none",
    background: "transparent",
    left: "0px",
    top: "0px",
  });
  document.body.appendChild(indOverlay);
  const indCtx = indOverlay.getContext("2d");

  const overlay = document.createElement("canvas");
  overlay.id = "tv-draw-overlay";
  Object.assign(overlay.style, {
    position: "fixed",
    zIndex: "5",
    pointerEvents: "none",
    left: "0px",
    top: "0px",
  });
  document.body.appendChild(overlay);
  const ctx = overlay.getContext("2d");

  const axisOverlay = document.createElement("canvas");
  axisOverlay.id = "tv-draw-axis-overlay";
  Object.assign(axisOverlay.style, {
    position: "fixed",
    zIndex: "5",
    pointerEvents: "none",
    left: "0px",
    top: "0px",
  });
  document.body.appendChild(axisOverlay);
  const axisCtx = axisOverlay.getContext("2d");

  const timeAxisOverlay = document.createElement("canvas");
  timeAxisOverlay.id = "tv-draw-time-axis-overlay";
  Object.assign(timeAxisOverlay.style, {
    position: "fixed",
    zIndex: "5",
    pointerEvents: "none",
    left: "0px",
    top: "0px",
  });
  document.body.appendChild(timeAxisOverlay);
  const timeAxisCtx = timeAxisOverlay.getContext("2d");

  let chartPane = null;
  let axisPane = null;
  let timeAxisPane = null;
  let chartRect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  let axisRect = { left: 0, top: 0, width: 0, height: 0 };
  let timeAxisRect = { left: 0, top: 0, width: 0, height: 0 };
  let lastOverlayBox = "";
  let lastIndBox = "";
  let lastAxisBox = "";
  let lastTimeAxisBox = "";
  let lastPaneScanAt = 0;

  function isMatchingAxisRect(r, paneRect) {
    return (
      r.width >= 24 &&
      r.width <= 180 &&
      Math.abs(r.top - paneRect.top) <= 3 &&
      Math.abs(r.height - paneRect.height) <= 3 &&
      Math.abs(r.left - paneRect.right) <= 4
    );
  }

  function isMatchingTimeAxisRect(r, paneRect) {
    return (
      r.height >= 18 &&
      r.height <= 60 &&
      Math.abs(r.left - paneRect.left) <= 3 &&
      Math.abs(r.width - paneRect.width) <= 3 &&
      r.top >= paneRect.bottom - 2
    );
  }

  function scanCanvases() {
    const tv = frameTv || tvChart();
    const canvases = document.querySelectorAll("canvas");
    let w = 0;
    let h = 0;
    if (tv) {
      try {
        w = tv.ts.width();
        h = tv.model.panes()[0].height();
      } catch {}
    }
    let best = null;
    let bestArea = 0;
    let bestRect = null;
    /** @type {[HTMLCanvasElement, DOMRect][]} */
    const rects = [];
    for (const c of canvases) {
      if (c === overlay || c === axisOverlay || c === timeAxisOverlay || c === indOverlay) continue;
      const r = c.getBoundingClientRect();
      rects.push([c, r]);
      if (!bestRect && w && h && Math.abs(r.width - w) < 2 && Math.abs(r.height - h) < 2) {
        best = c;
        bestRect = r;
      } else if (!bestRect && r.width > 250 && r.height > 180 && r.width * r.height > bestArea) {
        bestArea = r.width * r.height;
        best = c;
      }
    }
    chartPane = best;
    if (!best) return { paneRect: null, axRect: null, taxRect: null };
    const paneRect = bestRect || best.getBoundingClientRect();
    let axCanvas = null;
    let axRect = null;
    let taxCanvas = null;
    let taxRect = null;
    for (const [c, r] of rects) {
      if (!axRect && isMatchingAxisRect(r, paneRect)) {
        axCanvas = c;
        axRect = r;
      }
      if (isMatchingTimeAxisRect(r, paneRect) && (!taxRect || r.top > taxRect.top)) {
        taxCanvas = c;
        taxRect = r;
      }
    }
    axisPane = axCanvas;
    timeAxisPane = taxCanvas;
    return { paneRect, axRect, taxRect };
  }

  function applyCanvasBox(el, c, r, prevKey, dpr) {
    const key = `${r.left}|${r.top}|${r.width}|${r.height}|${dpr}`;
    if (key !== prevKey) {
      el.style.left = `${r.left}px`;
      el.style.top = `${r.top}px`;
      el.style.width = `${r.width}px`;
      el.style.height = `${r.height}px`;
      const targetW = Math.round(r.width * dpr);
      const targetH = Math.round(r.height * dpr);
      if (el.width !== targetW || el.height !== targetH) {
        el.width = targetW;
        el.height = targetH;
      }
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    return key;
  }

  let boundsDirty = true;
  let observedChartPane = null;
  let observedAxisPane = null;
  let observedTimeAxisPane = null;
  const boundsObserver = typeof ResizeObserver !== "undefined"
    ? new ResizeObserver(() => { boundsDirty = true; })
    : null;
  window.addEventListener("resize", () => { boundsDirty = true; }, { passive: true });

  function observePaneBounds() {
    if (!boundsObserver) return;
    if (chartPane !== observedChartPane) {
      if (observedChartPane) try { boundsObserver.unobserve(observedChartPane); } catch {}
      observedChartPane = chartPane;
      if (observedChartPane) try { boundsObserver.observe(observedChartPane); } catch {}
    }
    if (axisPane !== observedAxisPane) {
      if (observedAxisPane) try { boundsObserver.unobserve(observedAxisPane); } catch {}
      observedAxisPane = axisPane;
      if (observedAxisPane) try { boundsObserver.observe(observedAxisPane); } catch {}
    }
    if (timeAxisPane !== observedTimeAxisPane) {
      if (observedTimeAxisPane) try { boundsObserver.unobserve(observedTimeAxisPane); } catch {}
      observedTimeAxisPane = timeAxisPane;
      if (observedTimeAxisPane) try { boundsObserver.observe(observedTimeAxisPane); } catch {}
    }
  }

  function syncOverlayBounds(force) {
    if (!force && !boundsDirty && chartPane && chartPane.isConnected && ((axisPane && timeAxisPane) || performance.now() - lastPaneScanAt <= 1000)) {
      return;
    }
    boundsDirty = false;
    let r = null;
    let ax = null;
    let tax = null;
    if (chartPane && chartPane.isConnected) {
      const cr = chartPane.getBoundingClientRect();
      if (cr.width > 100 && cr.height > 100) {
        r = cr;
        if (axisPane && axisPane.isConnected) {
          const ar = axisPane.getBoundingClientRect();
          if (isMatchingAxisRect(ar, r)) ax = ar;
          else axisPane = null;
        }
        if (timeAxisPane && timeAxisPane.isConnected) {
          const trRect = timeAxisPane.getBoundingClientRect();
          if (isMatchingTimeAxisRect(trRect, r)) tax = trRect;
          else timeAxisPane = null;
        }
      } else {
        chartPane = null;
      }
    }
    if (!r || ((!axisPane || !timeAxisPane) && performance.now() - lastPaneScanAt > 500)) {
      lastPaneScanAt = performance.now();
      const scanned = scanCanvases();
      r = scanned.paneRect;
      ax = scanned.axRect;
      tax = scanned.taxRect;
    }
    observePaneBounds();
    if (!r) return;
    chartRect = r;
    const dpr = window.devicePixelRatio || 1;
    lastIndBox = applyCanvasBox(indOverlay, indCtx, r, lastIndBox, dpr);
    lastOverlayBox = applyCanvasBox(overlay, ctx, r, lastOverlayBox, dpr);
    if (ax) {
      axisRect = ax;
      if (axisOverlay.style.display !== "block") axisOverlay.style.display = "block";
      lastAxisBox = applyCanvasBox(axisOverlay, axisCtx, ax, lastAxisBox, dpr);
    } else {
      axisRect = { left: r.right, top: r.top, width: 0, height: r.height };
      if (axisOverlay.style.display !== "none") axisOverlay.style.display = "none";
      lastAxisBox = "";
    }
    if (tax) {
      timeAxisRect = tax;
      if (timeAxisOverlay.style.display !== "block") timeAxisOverlay.style.display = "block";
      lastTimeAxisBox = applyCanvasBox(timeAxisOverlay, timeAxisCtx, tax, lastTimeAxisBox, dpr);
    } else {
      timeAxisRect = { left: r.left, top: r.bottom, width: r.width, height: 0 };
      if (timeAxisOverlay.style.display !== "none") timeAxisOverlay.style.display = "none";
      lastTimeAxisBox = "";
    }
  }

  function isInsideChart(clientX, clientY) {
    return (
      clientX >= chartRect.left &&
      clientX <= chartRect.right &&
      clientY >= chartRect.top &&
      clientY <= chartRect.bottom
    );
  }

