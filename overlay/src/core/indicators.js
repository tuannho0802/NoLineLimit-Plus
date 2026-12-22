  const IND_STORAGE_KEY = "tv_draw_indicators_v1";
  const IND_PALETTE = [
    "#2962ff",
    "#ff6d00",
    "#00bcd4",
    "#ab47bc",
    "#26a69a",
    "#f23645",
    "#fbc02d",
    "#ec407a",
    "#66bb6a",
    "#42a5f5",
  ];

  const INDICATOR_DEFS = [];
  const INDICATOR_DEF_MAP = Object.fromEntries(INDICATOR_DEFS.map((d) => [d.type, d]));
  const INDICATOR_CALC_MAP = {};

  function registerIndicator(def, calcFn) {
    if (!def || !def.type || typeof calcFn !== "function") return;
    if (!INDICATOR_DEF_MAP[def.type]) INDICATOR_DEFS.push(def);
    INDICATOR_DEF_MAP[def.type] = def;
    INDICATOR_CALC_MAP[def.type] = calcFn;
  }

  function loadIndicators() {
    try {
      const parsed = JSON.parse(localStorage.getItem(IND_STORAGE_KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  let indicators = loadIndicators();
  let indVersion = 1;
  let indCache = new Map();
  let indLiveValues = new Map();
  let indLegendHidden = false;

  function saveIndicators() {
    indVersion++;
    try {
      localStorage.setItem(IND_STORAGE_KEY, JSON.stringify(indicators));
    } catch {}
    if (typeof refreshIndicatorLegend === "function") refreshIndicatorLegend();
    if (typeof refreshStatus === "function") refreshStatus();
  }

  function nextIndicatorColor(type) {
    const sameCount = indicators.filter((x) => x.type === type).length;
    if (sameCount === 0) {
      const def = INDICATOR_DEF_MAP[type];
      if (def && def.defaults.color) return def.defaults.color;
    }
    return IND_PALETTE[indicators.length % IND_PALETTE.length];
  }

  function addIndicator(type, overrides) {
    if (type === "pine") {
      const inst = {
        id: `ind_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        type: "pine",
        visible: true,
        params: { ...(overrides || {}) },
      };
      indicators.push(inst);
      saveIndicators();
      return inst;
    }
    const def = INDICATOR_DEF_MAP[type];
    if (!def) return null;
    const params = { ...def.defaults };
    if ("color" in params && (!overrides || !overrides.color)) {
      params.color = nextIndicatorColor(type);
    }
    if (overrides && typeof overrides === "object") {
      Object.assign(params, overrides);
    }
    const inst = {
      id: `ind_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
      type,
      visible: true,
      params,
    };
    indicators.push(inst);
    saveIndicators();
    return inst;
  }

  function removeIndicator(id) {
    const before = indicators.length;
    indicators = indicators.filter((x) => x.id !== id);
    indCache.delete(id);
    indLiveValues.delete(id);
    if (indicators.length !== before) saveIndicators();
  }

  function toggleIndicatorVisibility(id) {
    const item = indicators.find((x) => x.id === id);
    if (!item) return;
    item.visible = !item.visible;
    saveIndicators();
  }

  function updateIndicatorParams(id, patch) {
    const item = indicators.find((x) => x.id === id);
    if (!item) return;
    Object.assign(item.params, patch);
    indCache.delete(id);
    saveIndicators();
  }

  function duplicateIndicator(id) {
    const item = indicators.find((x) => x.id === id);
    if (!item) return null;
    return addIndicator(item.type, { ...item.params, color: IND_PALETTE[indicators.length % IND_PALETTE.length] });
  }

  function indicatorSummaryTitle(inst) {
    if (inst.type === "pine") {
      return (inst.params && inst.params.name) || "Pine Script";
    }
    const def = INDICATOR_DEF_MAP[inst.type];
    const p = inst.params || {};
    if (!def) return inst.type;
    switch (inst.type) {
      case "ema":
      case "sma":
      case "wma":
      case "rma":
      case "hma":
      case "vwma":
        return `${def.short} ${p.length}`;
      case "bb":
        return `BB ${p.length} ${p.mult}`;
      case "kc":
        return `KC ${p.length} ${p.mult}`;
      case "dc":
        return `DC ${p.length}`;
      case "supertrend":
        return `Supertrend ${p.atrLength} ${p.factor}`;
      case "ichimoku":
        return `Ichimoku ${p.tenkan} ${p.kijun} ${p.senkouB}`;
      case "psar":
        return `SAR ${p.start} ${p.inc} ${p.max}`;
      case "linreg":
        return `LinReg ${p.length} ${p.mult}`;
      case "envelope":
        return `Env ${p.length} ${p.percent}%`;
      default:
        return def.short;
    }
  }

  function extractBarSeries(tv, maxCutIdx) {
    const bars = tv.series.bars();
    const firstIdx = bars.firstIndex();
    const rawLastIdx = bars.lastIndex();
    if (typeof firstIdx !== "number" || typeof rawLastIdx !== "number" || rawLastIdx < firstIdx) {
      return null;
    }
    const lastIdx = typeof maxCutIdx === "number" ? Math.min(rawLastIdx, maxCutIdx) : rawLastIdx;
    if (lastIdx < firstIdx) return null;
    const count = lastIdx - firstIdx + 1;
    const o = new Float64Array(count);
    const h = new Float64Array(count);
    const l = new Float64Array(count);
    const c = new Float64Array(count);
    const v = new Float64Array(count);
    const t = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      const idx = firstIdx + i;
      const b = bars.valueAt(idx);
      if (b && typeof b[4] === "number") {
        const rawT = typeof b[0] === "number" && b[0] > 1e8 ? b[0] : timeAtIndex(tv, idx);
        t[i] = typeof rawT === "number" && Number.isFinite(rawT) ? rawT : NaN;
        o[i] = b[1];
        h[i] = b[2];
        l[i] = b[3];
        c[i] = b[4];
        v[i] = typeof b[5] === "number" && Number.isFinite(b[5]) ? b[5] : 1;
      } else {
        t[i] = NaN;
        o[i] = NaN;
        h[i] = NaN;
        l[i] = NaN;
        c[i] = NaN;
        v[i] = 0;
      }
    }
    return { firstIdx, lastIdx, count, o, h, l, c, v, t };
  }

  function pickSource(data, src) {
    const n = data.count;
    if (src === "open") return data.o;
    if (src === "high") return data.h;
    if (src === "low") return data.l;
    if (src === "hl2") {
      const out = new Float64Array(n);
      for (let i = 0; i < n; i++) out[i] = (data.h[i] + data.l[i]) * 0.5;
      return out;
    }
    if (src === "hlc3") {
      const out = new Float64Array(n);
      for (let i = 0; i < n; i++) out[i] = (data.h[i] + data.l[i] + data.c[i]) / 3;
      return out;
    }
    if (src === "ohlc4") {
      const out = new Float64Array(n);
      for (let i = 0; i < n; i++) out[i] = (data.o[i] + data.h[i] + data.l[i] + data.c[i]) * 0.25;
      return out;
    }
    return data.c;
  }

  function calcSMA(src, len) {
    const n = src.length;
    const out = new Float64Array(n).fill(NaN);
    const L = Math.max(1, Math.round(len));
    let sum = 0;
    let valid = 0;
    for (let i = 0; i < n; i++) {
      const val = src[i];
      if (Number.isFinite(val)) {
        sum += val;
        valid++;
      }
      if (i >= L) {
        const old = src[i - L];
        if (Number.isFinite(old)) {
          sum -= old;
          valid--;
        }
      }
      if (i >= L - 1 && valid === L) out[i] = sum / L;
    }
    return out;
  }

  function calcEMA(src, len) {
    const n = src.length;
    const out = new Float64Array(n).fill(NaN);
    const L = Math.max(1, Math.round(len));
    const k = 2 / (L + 1);
    let sum = 0;
    let cnt = 0;
    let prev = NaN;
    for (let i = 0; i < n; i++) {
      const val = src[i];
      if (!Number.isFinite(val)) continue;
      if (!Number.isFinite(prev)) {
        sum += val;
        cnt++;
        if (cnt === L) {
          prev = sum / L;
          out[i] = prev;
        }
      } else {
        prev = val * k + prev * (1 - k);
        out[i] = prev;
      }
    }
    return out;
  }

  function calcWMA(src, len) {
    const n = src.length;
    const out = new Float64Array(n).fill(NaN);
    const L = Math.max(1, Math.round(len));
    const denom = (L * (L + 1)) / 2;
    for (let i = L - 1; i < n; i++) {
      let sum = 0;
      let ok = true;
      for (let j = 0; j < L; j++) {
        const v = src[i - L + 1 + j];
        if (!Number.isFinite(v)) {
          ok = false;
          break;
        }
        sum += v * (j + 1);
      }
      if (ok) out[i] = sum / denom;
    }
    return out;
  }

  function calcRMA(src, len) {
    const n = src.length;
    const out = new Float64Array(n).fill(NaN);
    const L = Math.max(1, Math.round(len));
    const alpha = 1 / L;
    let sum = 0;
    let cnt = 0;
    let prev = NaN;
    for (let i = 0; i < n; i++) {
      const val = src[i];
      if (!Number.isFinite(val)) continue;
      if (!Number.isFinite(prev)) {
        sum += val;
        cnt++;
        if (cnt === L) {
          prev = sum / L;
          out[i] = prev;
        }
      } else {
        prev = alpha * val + (1 - alpha) * prev;
        out[i] = prev;
      }
    }
    return out;
  }

  function calcHMA(src, len) {
    const L = Math.max(2, Math.round(len));
    const half = Math.max(1, Math.floor(L / 2));
    const sqrtL = Math.max(1, Math.round(Math.sqrt(L)));
    const wHalf = calcWMA(src, half);
    const wFull = calcWMA(src, L);
    const diff = new Float64Array(src.length).fill(NaN);
    for (let i = 0; i < src.length; i++) {
      if (Number.isFinite(wHalf[i]) && Number.isFinite(wFull[i])) {
        diff[i] = 2 * wHalf[i] - wFull[i];
      }
    }
    return calcWMA(diff, sqrtL);
  }

  function calcVWMA(src, vol, len) {
    const n = src.length;
    const out = new Float64Array(n).fill(NaN);
    const L = Math.max(1, Math.round(len));
    let sumPV = 0;
    let sumV = 0;
    for (let i = 0; i < n; i++) {
      if (Number.isFinite(src[i]) && Number.isFinite(vol[i])) {
        sumPV += src[i] * vol[i];
        sumV += vol[i];
      }
      if (i >= L) {
        if (Number.isFinite(src[i - L]) && Number.isFinite(vol[i - L])) {
          sumPV -= src[i - L] * vol[i - L];
          sumV -= vol[i - L];
        }
      }
      if (i >= L - 1 && sumV > 0) out[i] = sumPV / sumV;
    }
    return out;
  }

  function calcTR(data) {
    const n = data.count;
    const tr = new Float64Array(n).fill(NaN);
    for (let i = 0; i < n; i++) {
      if (!Number.isFinite(data.h[i]) || !Number.isFinite(data.l[i])) continue;
      const hl = data.h[i] - data.l[i];
      if (i === 0 || !Number.isFinite(data.c[i - 1])) {
        tr[i] = hl;
      } else {
        const pc = data.c[i - 1];
        tr[i] = Math.max(hl, Math.abs(data.h[i] - pc), Math.abs(data.l[i] - pc));
      }
    }
    return tr;
  }

  function calcIndicatorData(inst, data) {
    const p = inst.params || {};
    if (INDICATOR_CALC_MAP[inst.type]) return INDICATOR_CALC_MAP[inst.type](data, p, inst);
    if (inst.type === "pine" && typeof evalPineScript === "function") {
      const script = typeof pineScripts !== "undefined" ? pineScripts.find((s) => s.id === p.scriptId) : null;
      return evalPineScript((script && script.code) || p.code || "", data, p.inputs);
    }
    return null;
  }

  function strokeSeries(c2d, tv, values, firstIdx, visStart, visEnd, offset, color, width, dash) {
    c2d.save();
    c2d.strokeStyle = color;
    c2d.lineWidth = width || 1.5;
    c2d.lineJoin = "round";
    c2d.lineCap = "round";
    if (dash) c2d.setLineDash(dash);
    c2d.beginPath();
    let started = false;
    const iMin = Math.max(0, visStart - firstIdx - offset - 1);
    const iMax = Math.min(values.length - 1, visEnd - firstIdx - offset + 1);
    for (let i = iMin; i <= iMax; i++) {
      const val = values[i];
      if (!Number.isFinite(val)) {
        started = false;
        continue;
      }
      const x = tv.ts.indexToCoordinate(firstIdx + i + offset);
      const y = tv.ps.priceToCoordinate(val, tv.fv);
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        started = false;
        continue;
      }
      if (!started) {
        c2d.moveTo(x, y);
        started = true;
      } else {
        c2d.lineTo(x, y);
      }
    }
    c2d.stroke();
    c2d.restore();
  }

  function fillBetweenSeries(c2d, tv, upper, lower, firstIdx, visStart, visEnd, offset, color, opacity) {
    if (!opacity || opacity <= 0) return;
    const iMin = Math.max(0, visStart - firstIdx - offset - 1);
    const iMax = Math.min(upper.length - 1, visEnd - firstIdx - offset + 1);
    const ptsU = [];
    const ptsL = [];
    for (let i = iMin; i <= iMax; i++) {
      const u = upper[i];
      const l = lower[i];
      if (!Number.isFinite(u) || !Number.isFinite(l)) continue;
      const x = tv.ts.indexToCoordinate(firstIdx + i + offset);
      const yu = tv.ps.priceToCoordinate(u, tv.fv);
      const yl = tv.ps.priceToCoordinate(l, tv.fv);
      if (Number.isFinite(x) && Number.isFinite(yu) && Number.isFinite(yl)) {
        ptsU.push([x, yu]);
        ptsL.push([x, yl]);
      }
    }
    if (ptsU.length < 2) return;
    c2d.save();
    c2d.fillStyle = color;
    c2d.globalAlpha = opacity;
    c2d.beginPath();
    c2d.moveTo(ptsU[0][0], ptsU[0][1]);
    for (let i = 1; i < ptsU.length; i++) c2d.lineTo(ptsU[i][0], ptsU[i][1]);
    for (let i = ptsL.length - 1; i >= 0; i--) c2d.lineTo(ptsL[i][0], ptsL[i][1]);
    c2d.closePath();
    c2d.fill();
    c2d.restore();
  }

  function mapPineFgColor(col) {
    if (!col) return "#2962ff";
    const s = String(col).toLowerCase();
    const isLightChart = document.documentElement.classList.contains("theme-light");
    if (isLightChart && (s === "#d1d4dc" || s === "#d1d4dcff" || s === "#ffffff" || s === "#ffffffff")) {
      return "#131722";
    }
    return col;
  }

  function resolvePineX(tv, data, x, xloc, absIdx) {
    if (xloc === "bt" || xloc === "bar_time" || x > 1e11) {
      return timeToX(tv, x > 1e11 ? x / 1000 : x);
    }
    return tv.ts.indexToCoordinate(absIdx ? x : data.firstIdx + x);
  }

  function drawIndicatorSignals(c2d, tv, data, signals, visStart, visEnd) {
    c2d.save();
    c2d.font = `700 10px ${UI_FONT_STACK}`;
    c2d.textAlign = "center";
    for (const s of signals) {
      const isTime = s.xloc === "bt" || s.xloc === "bar_time" || s.idx > 1e11;
      let x;
      let price;
      if (isTime) {
        x = resolvePineX(tv, data, s.idx, s.xloc, false);
        price = Number.isFinite(s.y) ? s.y : NaN;
      } else {
        const barIdx = s.absIdx ? s.idx : data.firstIdx + s.idx;
        if (barIdx < visStart || barIdx > visEnd) continue;
        x = tv.ts.indexToCoordinate(barIdx);
        const relIdx = barIdx - data.firstIdx;
        price = Number.isFinite(s.y) ? s.y : (s.above ? data.h[relIdx] : data.l[relIdx]);
      }
      const y = tv.ps.priceToCoordinate(price, tv.fv);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      if (x < -40 || x > chartRect.width + 40) continue;
      if (s.char) {
        const spacing = tv.ts.barSpacing();
        const charSize = Math.max(4, Math.min(13, spacing * 1.45));
        c2d.fillStyle = mapPineFgColor(s.color || "#2962ff");
        if (charSize < 6) {
          c2d.beginPath();
          c2d.arc(x, s.above ? y - 4 : y + 4, 1.5, 0, Math.PI * 2);
          c2d.fill();
        } else {
          c2d.font = `600 ${charSize.toFixed(1)}px ${UI_FONT_STACK}`;
          c2d.textBaseline = s.above ? "bottom" : "top";
          c2d.fillText(s.char, x, s.above ? y - 3 : y + 3);
        }
        continue;
      }
      const ty = s.above ? y - 10 : y + 10;
      c2d.fillStyle = mapPineFgColor(s.color || "#2962ff");
      c2d.beginPath();
      if (s.above) {
        c2d.moveTo(x, y - 4);
        c2d.lineTo(x - 4, y - 9);
        c2d.lineTo(x + 4, y - 9);
      } else {
        c2d.moveTo(x, y + 4);
        c2d.lineTo(x - 4, y + 9);
        c2d.lineTo(x + 4, y + 9);
      }
      c2d.closePath();
      c2d.fill();
      if (s.text) {
        c2d.textBaseline = s.above ? "bottom" : "top";
        c2d.fillText(s.text, x, ty);
      }
    }
    c2d.restore();
  }

  function punchCandleMask(c2d, tv, data, visStart, visEnd) {
    const spacing = tv.ts.barSpacing();
    const bodyW = Math.max(1, Math.min(spacing * 0.82, spacing - 0.8));
    const halfBody = bodyW * 0.5;
    const wickW = Math.max(1, Math.min(2, spacing * 0.14));
    const halfWick = wickW * 0.5;
    const iMin = Math.max(0, visStart - data.firstIdx - 1);
    const iMax = Math.min(data.count - 1, visEnd - data.firstIdx + 1);
    c2d.save();
    c2d.globalCompositeOperation = "destination-out";
    c2d.fillStyle = "#000000";
    c2d.beginPath();
    for (let i = iMin; i <= iMax; i++) {
      const o = data.o[i];
      const h = data.h[i];
      const l = data.l[i];
      const c = data.c[i];
      if (!Number.isFinite(o) || !Number.isFinite(c)) continue;
      const x = tv.ts.indexToCoordinate(data.firstIdx + i);
      const yo = tv.ps.priceToCoordinate(o, tv.fv);
      const yh = tv.ps.priceToCoordinate(h, tv.fv);
      const yl = tv.ps.priceToCoordinate(l, tv.fv);
      const yc = tv.ps.priceToCoordinate(c, tv.fv);
      if (!Number.isFinite(x) || !Number.isFinite(yo) || !Number.isFinite(yc)) continue;
      if (Number.isFinite(yh) && Number.isFinite(yl)) {
        const wt = Math.min(yh, yl);
        const wh = Math.max(1, Math.abs(yl - yh));
        c2d.rect(x - halfWick, wt, wickW, wh);
      }
      const bt = Math.min(yo, yc);
      const bh = Math.max(1, Math.abs(yc - yo));
      c2d.rect(x - halfBody, bt, bodyW, bh);
    }
    c2d.fill();
    c2d.restore();
  }

  let lastHistReqKey = "";
  let lastHistReqAt = 0;
  let lastHistBarCount = 0;
  let histStallCount = 0;

  function ensureHistoricalBars(tv, barCount) {
    if (!tv || !tv.series || barCount >= 20000) return;
    if (typeof tv.series.requestMoreData !== "function") return;
    const key = `${state.ticker}|${lastFrameRes}`;
    if (key !== lastHistReqKey) {
      lastHistReqKey = key;
      lastHistBarCount = 0;
      histStallCount = 0;
      lastHistReqAt = performance.now();
      return;
    }
    if (histStallCount >= 2) return;
    if (typeof pineHostActiveScope !== "undefined" && pineHostActiveScope.size > 0) return;
    const now = performance.now();
    if (now - lastHistReqAt < 2200) return;
    try {
      if (typeof tv.series.isLoading === "function" && tv.series.isLoading()) return;
      if (typeof tv.series.requestMoreDataAvailable === "function" && !tv.series.requestMoreDataAvailable()) return;
      if (barCount <= lastHistBarCount) {
        histStallCount++;
        if (histStallCount >= 2) return;
      } else {
        histStallCount = 0;
      }
      lastHistBarCount = barCount;
      lastHistReqAt = now;
      tv.series.requestMoreData(2000);
    } catch {}
  }

  let barSeriesCacheKey = "";
  let barSeriesCacheVal = null;

  function getCachedBarSeries(tv, maxCutIdx) {
    try {
      const bars = tv && tv.series && typeof tv.series.bars === "function" ? tv.series.bars() : null;
      if (bars && typeof bars.firstIndex === "function" && typeof bars.lastIndex === "function") {
        const fi = bars.firstIndex();
        const li = bars.lastIndex();
        const effLi = maxCutIdx != null && Number.isFinite(maxCutIdx) ? Math.min(li, Math.floor(maxCutIdx)) : li;
        const lastBar = typeof bars.valueAt === "function" ? bars.valueAt(effLi) : null;
        const lastC = lastBar && lastBar.length > 4 ? lastBar[4] : NaN;
        const key = `${state.ticker}|${lastFrameRes}|${fi}|${effLi}|${lastC}`;
        if (barSeriesCacheVal && barSeriesCacheKey === key) return barSeriesCacheVal;
        const fresh = extractBarSeries(tv, maxCutIdx);
        if (fresh) {
          barSeriesCacheKey = key;
          barSeriesCacheVal = fresh;
        }
        return fresh;
      }
    } catch {}
    return extractBarSeries(tv, maxCutIdx);
  }

  function renderIndicators(tv) {
    indCtx.clearRect(0, 0, chartRect.width, chartRect.height);
    const active = indicators.filter((x) => x.visible);
    if (!active.length || !tv || !chartRect.width || !chartRect.height) return;

    let maxCutIdx = null;
    if (state.replay && state.replay.active && state.replay.cutTime != null) {
      maxCutIdx = timeToBarIndex(tv, state.replay.cutTime);
    }
    const data = getCachedBarSeries(tv, maxCutIdx);
    if (!data || data.count < 2) return;
    if (!state.replay || !state.replay.active) ensureHistoricalBars(tv, data.count);

    const visStart = Math.floor(tv.ts.coordinateToFloatIndex(0)) - 2;
    const visEnd = Math.ceil(tv.ts.coordinateToFloatIndex(chartRect.width)) + 2;
    const dataKey = `${state.ticker}|${lastFrameRes}|${data.firstIdx}|${data.lastIdx}|${data.c[data.count - 1]}`;

    for (const inst of active) {
      const cacheKey = `${dataKey}|${JSON.stringify(inst.params)}`;
      let entry = indCache.get(inst.id);
      if (!entry || entry.key !== cacheKey) {
        entry = { key: cacheKey, res: calcIndicatorData(inst, data) };
        indCache.set(inst.id, entry);
      }
      const res = entry.res;
      if (!res) continue;
      const p = inst.params || {};

      if (res.kind === "line") {
        strokeSeries(indCtx, tv, res.values, data.firstIdx, visStart, visEnd, res.offset || 0, p.color || "#2962ff", p.lineWidth || 1.8);
        const lastVal = res.values[data.count - 1];
        indLiveValues.set(inst.id, Number.isFinite(lastVal) ? [{ val: lastVal, color: p.color || "#2962ff" }] : []);
      } else if (res.kind === "band") {
        fillBetweenSeries(indCtx, tv, res.upper, res.lower, data.firstIdx, visStart, visEnd, 0, p.fillColor || p.upperColor || p.color || "#2962ff", p.fillOpacity ?? 0.08);
        strokeSeries(indCtx, tv, res.basis, data.firstIdx, visStart, visEnd, 0, p.basisColor || p.color || "#ff6d00", p.lineWidth || 1.5);
        strokeSeries(indCtx, tv, res.upper, data.firstIdx, visStart, visEnd, 0, p.upperColor || p.color || "#2962ff", p.lineWidth || 1.5);
        strokeSeries(indCtx, tv, res.lower, data.firstIdx, visStart, visEnd, 0, p.lowerColor || p.color || "#2962ff", p.lineWidth || 1.5);
        const lb = res.basis[data.count - 1];
        const lu = res.upper[data.count - 1];
        const ll = res.lower[data.count - 1];
        const vals = [];
        if (Number.isFinite(lb)) vals.push({ val: lb, color: p.basisColor || p.color || "#ff6d00" });
        if (Number.isFinite(lu)) vals.push({ val: lu, color: p.upperColor || p.color || "#2962ff" });
        if (Number.isFinite(ll)) vals.push({ val: ll, color: p.lowerColor || p.color || "#2962ff" });
        indLiveValues.set(inst.id, vals);
      } else if (res.kind === "vwap") {
        if (p.showBands) {
          fillBetweenSeries(indCtx, tv, res.upper, res.lower, data.firstIdx, visStart, visEnd, 0, p.bandColor || "#26a69a", p.fillOpacity ?? 0.06);
          strokeSeries(indCtx, tv, res.upper, data.firstIdx, visStart, visEnd, 0, p.bandColor || "#26a69a", Math.max(1, (p.lineWidth || 1.8) - 0.4), [4, 3]);
          strokeSeries(indCtx, tv, res.lower, data.firstIdx, visStart, visEnd, 0, p.bandColor || "#26a69a", Math.max(1, (p.lineWidth || 1.8) - 0.4), [4, 3]);
        }
        strokeSeries(indCtx, tv, res.values, data.firstIdx, visStart, visEnd, 0, p.color || "#2962ff", p.lineWidth || 1.8);
        const lv = res.values[data.count - 1];
        indLiveValues.set(inst.id, Number.isFinite(lv) ? [{ val: lv, color: p.color || "#2962ff" }] : []);
      } else if (res.kind === "supertrend") {
        const iMin = Math.max(0, visStart - data.firstIdx - 1);
        const iMax = Math.min(data.count - 1, visEnd - data.firstIdx + 1);
        indCtx.save();
        indCtx.lineWidth = p.lineWidth || 1.8;
        indCtx.lineJoin = "round";
        indCtx.lineCap = "round";
        for (let curD of [1, -1]) {
          indCtx.strokeStyle = curD === 1 ? (p.upColor || "#26a69a") : (p.downColor || "#f23645");
          indCtx.beginPath();
          let started = false;
          for (let i = iMin; i <= iMax; i++) {
            if (res.dir[i] !== curD || !Number.isFinite(res.values[i])) {
              started = false;
              continue;
            }
            const x = tv.ts.indexToCoordinate(data.firstIdx + i);
            const y = tv.ps.priceToCoordinate(res.values[i], tv.fv);
            if (!Number.isFinite(x) || !Number.isFinite(y)) {
              started = false;
              continue;
            }
            if (!started) {
              indCtx.moveTo(x, y);
              started = true;
            } else {
              indCtx.lineTo(x, y);
            }
          }
          indCtx.stroke();
        }
        indCtx.restore();
        const lv = res.values[data.count - 1];
        const ld = res.dir[data.count - 1];
        indLiveValues.set(inst.id, Number.isFinite(lv) ? [{ val: lv, color: ld === 1 ? (p.upColor || "#26a69a") : (p.downColor || "#f23645") }] : []);
      } else if (res.kind === "ichimoku") {
        const disp = res.disp || 26;
        const iMin = Math.max(0, visStart - data.firstIdx - disp - 1);
        const iMax = Math.min(data.count - 1, visEnd - data.firstIdx - disp + 1);
        if ((p.fillOpacity ?? 0.12) > 0) {
          indCtx.save();
          indCtx.globalAlpha = p.fillOpacity ?? 0.12;
          for (let i = iMin; i < iMax; i++) {
            const a0 = res.spanA[i];
            const b0 = res.spanB[i];
            const a1 = res.spanA[i + 1];
            const b1 = res.spanB[i + 1];
            if (!Number.isFinite(a0) || !Number.isFinite(b0) || !Number.isFinite(a1) || !Number.isFinite(b1)) continue;
            const x0 = tv.ts.indexToCoordinate(data.firstIdx + i + disp);
            const x1 = tv.ts.indexToCoordinate(data.firstIdx + i + 1 + disp);
            const ya0 = tv.ps.priceToCoordinate(a0, tv.fv);
            const yb0 = tv.ps.priceToCoordinate(b0, tv.fv);
            const ya1 = tv.ps.priceToCoordinate(a1, tv.fv);
            const yb1 = tv.ps.priceToCoordinate(b1, tv.fv);
            if (!Number.isFinite(x0) || !Number.isFinite(x1)) continue;
            indCtx.fillStyle = (a0 + a1) >= (b0 + b1) ? (p.bullCloud || "#26a69a") : (p.bearCloud || "#f23645");
            indCtx.beginPath();
            indCtx.moveTo(x0, ya0);
            indCtx.lineTo(x1, ya1);
            indCtx.lineTo(x1, yb1);
            indCtx.lineTo(x0, yb0);
            indCtx.closePath();
            indCtx.fill();
          }
          indCtx.restore();
        }
        const lw = p.lineWidth || 1.4;
        strokeSeries(indCtx, tv, res.tenkan, data.firstIdx, visStart, visEnd, 0, p.tenkanColor || "#2962ff", lw);
        strokeSeries(indCtx, tv, res.kijun, data.firstIdx, visStart, visEnd, 0, p.kijunColor || "#b71c1c", lw);
        strokeSeries(indCtx, tv, res.chikou, data.firstIdx, visStart, visEnd, -disp, p.chikouColor || "#43a047", lw);
        strokeSeries(indCtx, tv, res.spanA, data.firstIdx, visStart, visEnd, disp, p.bullCloud || "#26a69a", 1);
        strokeSeries(indCtx, tv, res.spanB, data.firstIdx, visStart, visEnd, disp, p.bearCloud || "#f23645", 1);
        const vals = [];
        if (Number.isFinite(res.tenkan[data.count - 1])) vals.push({ val: res.tenkan[data.count - 1], color: p.tenkanColor || "#2962ff" });
        if (Number.isFinite(res.kijun[data.count - 1])) vals.push({ val: res.kijun[data.count - 1], color: p.kijunColor || "#b71c1c" });
        indLiveValues.set(inst.id, vals);
      } else if (res.kind === "dots") {
        const iMin = Math.max(0, visStart - data.firstIdx - 1);
        const iMax = Math.min(data.count - 1, visEnd - data.firstIdx + 1);
        const r = p.dotSize || 2.5;
        indCtx.save();
        indCtx.fillStyle = p.color || "#2962ff";
        indCtx.beginPath();
        for (let i = iMin; i <= iMax; i++) {
          const val = res.values[i];
          if (!Number.isFinite(val)) continue;
          const x = tv.ts.indexToCoordinate(data.firstIdx + i);
          const y = tv.ps.priceToCoordinate(val, tv.fv);
          if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
          indCtx.moveTo(x + r, y);
          indCtx.arc(x, y, r, 0, Math.PI * 2);
        }
        indCtx.fill();
        indCtx.restore();
        const lv = res.values[data.count - 1];
        indLiveValues.set(inst.id, Number.isFinite(lv) ? [{ val: lv, color: p.color || "#2962ff" }] : []);
      } else if (res.kind === "pivots") {
        indCtx.save();
        indCtx.lineWidth = p.lineWidth || 1.2;
        indCtx.font = `600 10px ${UI_FONT_STACK}`;
        indCtx.textBaseline = "bottom";
        const levels = [
          ["P", p.color || "#fbc02d"],
          ["R1", p.resColor || "#f23645"],
          ["R2", p.resColor || "#f23645"],
          ["R3", p.resColor || "#f23645"],
          ["S1", p.supColor || "#26a69a"],
          ["S2", p.supColor || "#26a69a"],
          ["S3", p.supColor || "#26a69a"],
        ];
        for (const seg of res.sessions) {
          const sIdx = data.firstIdx + seg.start;
          const eIdx = data.firstIdx + seg.end;
          if (eIdx < visStart || sIdx > visEnd) continue;
          const x0 = tv.ts.indexToCoordinate(sIdx);
          const x1 = tv.ts.indexToCoordinate(eIdx);
          if (!Number.isFinite(x0) || !Number.isFinite(x1)) continue;
          for (const [key, col] of levels) {
            const y = tv.ps.priceToCoordinate(seg[key], tv.fv);
            if (!Number.isFinite(y) || y < -10 || y > chartRect.height + 10) continue;
            indCtx.strokeStyle = col;
            indCtx.beginPath();
            indCtx.moveTo(x0, y);
            indCtx.lineTo(x1, y);
            indCtx.stroke();
            if (p.showLabels !== false) {
              indCtx.fillStyle = col;
              indCtx.fillText(key, Math.max(4, x0 + 3), y - 2);
            }
          }
        }
        indCtx.restore();
        const lastSeg = res.sessions[res.sessions.length - 1];
        indLiveValues.set(inst.id, lastSeg ? [{ val: lastSeg.P, color: p.color || "#fbc02d" }] : []);
      } else if (res.kind === "linreg" && Number.isFinite(res.y0)) {
        const x0 = tv.ts.indexToCoordinate(data.firstIdx + res.start);
        const x1 = tv.ts.indexToCoordinate(data.firstIdx + res.end);
        const ym0 = tv.ps.priceToCoordinate(res.y0, tv.fv);
        const ym1 = tv.ps.priceToCoordinate(res.y1, tv.fv);
        const yu0 = tv.ps.priceToCoordinate(res.y0 + res.dev, tv.fv);
        const yu1 = tv.ps.priceToCoordinate(res.y1 + res.dev, tv.fv);
        const yl0 = tv.ps.priceToCoordinate(res.y0 - res.dev, tv.fv);
        const yl1 = tv.ps.priceToCoordinate(res.y1 - res.dev, tv.fv);
        if (Number.isFinite(x0) && Number.isFinite(x1)) {
          indCtx.save();
          if ((p.fillOpacity ?? 0.08) > 0) {
            indCtx.fillStyle = p.color || "#2962ff";
            indCtx.globalAlpha = p.fillOpacity ?? 0.08;
            indCtx.beginPath();
            indCtx.moveTo(x0, yu0);
            indCtx.lineTo(x1, yu1);
            indCtx.lineTo(x1, yl1);
            indCtx.lineTo(x0, yl0);
            indCtx.closePath();
            indCtx.fill();
          }
          indCtx.globalAlpha = 1;
          indCtx.strokeStyle = p.color || "#2962ff";
          indCtx.lineWidth = p.lineWidth || 1.5;
          indCtx.beginPath();
          indCtx.moveTo(x0, yu0);
          indCtx.lineTo(x1, yu1);
          indCtx.moveTo(x0, yl0);
          indCtx.lineTo(x1, yl1);
          indCtx.stroke();
          indCtx.setLineDash([4, 3]);
          indCtx.beginPath();
          indCtx.moveTo(x0, ym0);
          indCtx.lineTo(x1, ym1);
          indCtx.stroke();
          indCtx.restore();
        }
        indLiveValues.set(inst.id, [{ val: res.y1, color: p.color || "#2962ff" }]);
      } else if (res.kind === "composite") {
        const op = p.fillOpacity ?? 0.14;
        if (res.boxes && res.boxes.length) {
          indCtx.save();
          indCtx.font = `600 10px ${UI_FONT_STACK}`;
          indCtx.textBaseline = "top";
          for (const b of res.boxes) {
            const x0 = resolvePineX(tv, data, b.x0, b.xloc, b.absIdx);
            const x1 = resolvePineX(tv, data, b.x1, b.xloc, b.absIdx);
            const yt = tv.ps.priceToCoordinate(b.top, tv.fv);
            const yb = tv.ps.priceToCoordinate(b.bot, tv.fv);
            if (!Number.isFinite(x0) || !Number.isFinite(x1) || !Number.isFinite(yt) || !Number.isFinite(yb)) continue;
            if (Math.max(x0, x1) < 0 || Math.min(x0, x1) > chartRect.width) continue;
            const rx = Math.min(x0, x1);
            const rw = Math.max(2, Math.abs(x1 - x0));
            const ry = Math.min(yt, yb);
            const rh = Math.max(2, Math.abs(yb - yt));
            indCtx.fillStyle = b.color;
            indCtx.globalAlpha = op;
            indCtx.fillRect(rx, ry, rw, rh);
            indCtx.globalAlpha = Math.min(0.65, op * 2.5);
            indCtx.strokeStyle = b.color;
            indCtx.lineWidth = 1;
            indCtx.strokeRect(rx, ry, rw, rh);
            if (b.label) {
              indCtx.globalAlpha = 0.85;
              indCtx.fillText(b.label, rx + 4, ry + 3);
            }
          }
          indCtx.restore();
        }
        if (res.hlines && res.hlines.length) {
          indCtx.save();
          indCtx.lineWidth = p.lineWidth || 1.2;
          indCtx.setLineDash([4, 3]);
          indCtx.font = `600 10px ${UI_FONT_STACK}`;
          indCtx.textBaseline = "bottom";
          for (const hl of res.hlines) {
            const sIdx = data.firstIdx + hl.x0;
            const eIdx = data.firstIdx + hl.x1;
            if (eIdx < visStart || sIdx > visEnd) continue;
            const x0 = tv.ts.indexToCoordinate(sIdx);
            const x1 = tv.ts.indexToCoordinate(eIdx);
            const y = tv.ps.priceToCoordinate(hl.price, tv.fv);
            if (!Number.isFinite(x0) || !Number.isFinite(x1) || !Number.isFinite(y)) continue;
            indCtx.strokeStyle = hl.color;
            indCtx.beginPath();
            indCtx.moveTo(x0, y);
            indCtx.lineTo(x1, y);
            indCtx.stroke();
            if (hl.label) {
              indCtx.fillStyle = hl.color;
              indCtx.fillText(hl.label, (x0 + x1) * 0.5 - 10, y - 2);
            }
          }
          indCtx.restore();
        }
        if (res.signals && res.signals.length) {
          drawIndicatorSignals(indCtx, tv, data, res.signals, visStart, visEnd);
        }
        if (res.tables && res.tables.length) {
          const cw = indCtx.canvas.width / (window.devicePixelRatio || 1);
          const ch = indCtx.canvas.height / (window.devicePixelRatio || 1);
          const szMap = { tiny: 10, small: 12, normal: 14, large: 22, huge: 30, auto: 14 };
          indCtx.save();
          for (const tb of res.tables) {
            const pos = String(tb.position || "top_right").toLowerCase();
            const isTop = pos.startsWith("top");
            const isBot = pos.startsWith("bottom");
            const isLeft = pos.endsWith("left");
            const isRight = pos.endsWith("right");
            const rowH = [];
            let totalH = 0;
            for (const row of tb.rows) {
              let maxFs = 14;
              for (const cell of row) maxFs = Math.max(maxFs, szMap[cell.size] || 14);
              const h = maxFs + 10;
              rowH.push(h);
              totalH += h;
            }
            let curY = isTop ? 24 : isBot ? Math.max(24, ch - totalH - 28) : (ch - totalH) / 2;
            for (let ri = 0; ri < tb.rows.length; ri++) {
              const row = tb.rows[ri];
              const h = rowH[ri];
              for (const cell of row) {
                const fs = szMap[cell.size] || 14;
                indCtx.font = `600 ${fs}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
                const tw = indCtx.measureText(cell.text).width;
                const x = isLeft ? 20 : isRight ? cw - 20 : cw / 2;
                indCtx.textAlign = isLeft ? "left" : isRight ? "right" : "center";
                indCtx.textBaseline = "middle";
                if (cell.bgColor && !cell.bgColor.endsWith("00") && cell.bgColor !== "transparent") {
                  indCtx.fillStyle = cell.bgColor;
                  const bx = isLeft ? x - 6 : isRight ? x - tw - 6 : x - tw / 2 - 6;
                  indCtx.fillRect(bx, curY, tw + 12, h);
                }
                indCtx.fillStyle = cell.textColor || "#d1d4dc";
                indCtx.fillText(cell.text, x, curY + h / 2);
              }
              curY += h;
            }
          }
          indCtx.restore();
        }
        indLiveValues.set(inst.id, []);
      } else if (res.kind === "utbot") {
        const iMin = Math.max(0, visStart - data.firstIdx - 1);
        const iMax = Math.min(data.count - 1, visEnd - data.firstIdx + 1);
        indCtx.save();
        indCtx.lineWidth = p.lineWidth || 1.6;
        for (const curD of [1, -1]) {
          indCtx.strokeStyle = curD === 1 ? (p.upColor || "#26a69a") : (p.downColor || "#f23645");
          indCtx.beginPath();
          let started = false;
          for (let i = iMin; i <= iMax; i++) {
            if (res.dir[i] !== curD || !Number.isFinite(res.values[i])) {
              started = false;
              continue;
            }
            const x = tv.ts.indexToCoordinate(data.firstIdx + i);
            const y = tv.ps.priceToCoordinate(res.values[i], tv.fv);
            if (!Number.isFinite(x) || !Number.isFinite(y)) { started = false; continue; }
            if (!started) { indCtx.moveTo(x, y); started = true; } else indCtx.lineTo(x, y);
          }
          indCtx.stroke();
        }
        indCtx.restore();
        drawIndicatorSignals(indCtx, tv, data, res.signals, visStart, visEnd);
        const lv = res.values[data.count - 1];
        const ld = res.dir[data.count - 1];
        indLiveValues.set(inst.id, Number.isFinite(lv) ? [{ val: lv, color: ld === 1 ? (p.upColor || "#26a69a") : (p.downColor || "#f23645") }] : []);
      } else if (res.kind === "ribbon") {
        const total = res.lines.length;
        for (let k = 0; k < total; k++) {
          const t = total > 1 ? k / (total - 1) : 0;
          const col = t < 0.5 ? (p.fastColor || "#2962ff") : (p.slowColor || "#f23645");
          indCtx.save();
          indCtx.globalAlpha = 0.85 - t * 0.35;
          strokeSeries(indCtx, tv, res.lines[k], data.firstIdx, visStart, visEnd, 0, col, p.lineWidth || 1.3);
          indCtx.restore();
        }
        const f0 = res.lines[0][data.count - 1];
        const fN = res.lines[total - 1][data.count - 1];
        const vals = [];
        if (Number.isFinite(f0)) vals.push({ val: f0, color: p.fastColor || "#2962ff" });
        if (Number.isFinite(fN)) vals.push({ val: fN, color: p.slowColor || "#f23645" });
        indLiveValues.set(inst.id, vals);
      } else if (res.kind === "pine") {
        if (res.boxes && res.boxes.length) {
          indCtx.save();
          indCtx.font = `500 12px ${UI_FONT_STACK}`;
          indCtx.textAlign = "center";
          indCtx.textBaseline = "middle";
          for (const b of res.boxes) {
            const x0 = resolvePineX(tv, data, b.x0, b.xloc, b.absIdx);
            const x1 = resolvePineX(tv, data, b.x1, b.xloc, b.absIdx);
            const yt = tv.ps.priceToCoordinate(b.top, tv.fv);
            const yb = tv.ps.priceToCoordinate(b.bot, tv.fv);
            if (!Number.isFinite(x0) || !Number.isFinite(x1) || !Number.isFinite(yt) || !Number.isFinite(yb)) continue;
            if (Math.max(x0, x1) < 0 || Math.min(x0, x1) > chartRect.width) continue;
            const rx = Math.min(x0, x1);
            const rw = Math.max(2, Math.abs(x1 - x0));
            const ry = Math.min(yt, yb);
            const rh = Math.max(2, Math.abs(yb - yt));
            const op = b.opacity ?? 0.1;
            indCtx.fillStyle = b.color || "#2962ff";
            indCtx.globalAlpha = op;
            indCtx.fillRect(rx, ry, rw, rh);
            if (b.borderWidth > 0) {
              indCtx.globalAlpha = Math.min(0.8, op * 3);
              indCtx.strokeStyle = b.color || "#2962ff";
              indCtx.lineWidth = b.borderWidth;
              indCtx.strokeRect(rx, ry, rw, rh);
            }
            if (b.label) {
              indCtx.globalAlpha = 1;
              indCtx.fillStyle = mapPineFgColor(b.textColor || b.color || "#2962ff");
              indCtx.fillText(b.label, rx + rw * 0.5, ry + rh * 0.5);
            }
          }
          indCtx.restore();
        }
        if (res.lines && res.lines.length) {
          indCtx.save();
          indCtx.font = `500 11px ${UI_FONT_STACK}`;
          for (const ln of res.lines) {
            let x0 = resolvePineX(tv, data, ln.x0, ln.xloc, ln.absIdx);
            let x1 = resolvePineX(tv, data, ln.x1, ln.xloc, ln.absIdx);
            const y0 = tv.ps.priceToCoordinate(ln.y0, tv.fv);
            const y1 = tv.ps.priceToCoordinate(ln.y1, tv.fv);
            if (!Number.isFinite(x0) || !Number.isFinite(x1) || !Number.isFinite(y0) || !Number.isFinite(y1)) continue;
            if (ln.extend === "right" || ln.extend === "both") x1 = Math.max(x1, chartRect.width);
            if (ln.extend === "left" || ln.extend === "both") x0 = Math.min(x0, 0);
            if (Math.max(x0, x1) < 0 || Math.min(x0, x1) > chartRect.width) continue;
            const lnCol = mapPineFgColor(ln.color || "#2962ff");
            indCtx.strokeStyle = lnCol;
            indCtx.lineWidth = ln.width || 1;
            indCtx.setLineDash(ln.style === "dashed" ? [5, 4] : ln.style === "dotted" ? [2, 3] : []);
            indCtx.beginPath();
            indCtx.moveTo(x0, y0);
            indCtx.lineTo(x1, y1);
            indCtx.stroke();
            if (ln.label) {
              indCtx.setLineDash([]);
              indCtx.fillStyle = mapPineFgColor(ln.labelColor || lnCol);
              const parts = String(ln.label).split("\n");
              if (ln.labelPos === "right") {
                indCtx.textAlign = "left";
                indCtx.textBaseline = "middle";
                indCtx.fillText(parts[0], x1 + 5, y1);
              } else {
                indCtx.textAlign = "center";
                indCtx.textBaseline = "bottom";
                const cx = (x0 + x1) * 0.5;
                for (let li = 0; li < parts.length; li++) {
                  const dy = (parts.length - 1 - li) * 13;
                  indCtx.fillText(parts[li], cx, Math.min(y0, y1) - 4 - dy);
                }
              }
            }
          }
          indCtx.restore();
        }
        for (const fl of res.fills || []) {
          fillBetweenSeries(indCtx, tv, fl.upper, fl.lower, data.firstIdx, visStart, visEnd, 0, fl.color, 1);
        }
        for (const hl of res.hlines || []) {
          const y = tv.ps.priceToCoordinate(hl.price, tv.fv);
          if (Number.isFinite(y)) {
            indCtx.save();
            indCtx.strokeStyle = hl.color;
            indCtx.lineWidth = 1;
            indCtx.setLineDash([4, 3]);
            indCtx.beginPath();
            indCtx.moveTo(0, y);
            indCtx.lineTo(chartRect.width, y);
            indCtx.stroke();
            indCtx.restore();
          }
        }
        const liveVals = [];
        for (const pl of res.plots || []) {
          strokeSeries(indCtx, tv, pl.values, data.firstIdx, visStart, visEnd, pl.offset || 0, pl.color, pl.lineWidth || 1.8);
          const lv = pl.values[data.count - 1];
          if (Number.isFinite(lv)) liveVals.push({ val: lv, color: pl.color });
        }
        if (res.signals && res.signals.length) {
          drawIndicatorSignals(indCtx, tv, data, res.signals, visStart, visEnd);
        }
        indLiveValues.set(inst.id, liveVals);
      }
    }

    punchCandleMask(indCtx, tv, data, visStart, visEnd);
    if (typeof updateIndicatorLegendValues === "function") updateIndicatorLegendValues();
  }
