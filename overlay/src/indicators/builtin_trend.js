  registerIndicator(
    {
      type: "ema",
      short: "EMA",
      name: "Moving Average Exponential",
      category: "trend",
      defaults: { length: 20, source: "close", offset: 0, color: "#2962ff", lineWidth: 1.8 },
      fields: [
        { key: "length", type: "number", min: 1, max: 2000, step: 1, label: "Length" },
        { key: "source", type: "source", label: "Source" },
        { key: "offset", type: "number", min: -500, max: 500, step: 1, label: "Offset" },
        { key: "color", type: "color", label: "Color" },
        { key: "lineWidth", type: "number", min: 1, max: 6, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => ({ kind: "line", values: calcEMA(pickSource(data, p.source), p.length || 20), offset: Math.round(p.offset || 0) })
  );

  registerIndicator(
    {
      type: "sma",
      short: "SMA",
      name: "Moving Average Simple",
      category: "trend",
      defaults: { length: 50, source: "close", offset: 0, color: "#ff6d00", lineWidth: 1.8 },
      fields: [
        { key: "length", type: "number", min: 1, max: 2000, step: 1, label: "Length" },
        { key: "source", type: "source", label: "Source" },
        { key: "offset", type: "number", min: -500, max: 500, step: 1, label: "Offset" },
        { key: "color", type: "color", label: "Color" },
        { key: "lineWidth", type: "number", min: 1, max: 6, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => ({ kind: "line", values: calcSMA(pickSource(data, p.source), p.length || 50), offset: Math.round(p.offset || 0) })
  );

  registerIndicator(
    {
      type: "wma",
      short: "WMA",
      name: "Moving Average Weighted",
      category: "trend",
      defaults: { length: 20, source: "close", offset: 0, color: "#00bcd4", lineWidth: 1.8 },
      fields: [
        { key: "length", type: "number", min: 1, max: 2000, step: 1, label: "Length" },
        { key: "source", type: "source", label: "Source" },
        { key: "offset", type: "number", min: -500, max: 500, step: 1, label: "Offset" },
        { key: "color", type: "color", label: "Color" },
        { key: "lineWidth", type: "number", min: 1, max: 6, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => ({ kind: "line", values: calcWMA(pickSource(data, p.source), p.length || 20), offset: Math.round(p.offset || 0) })
  );

  registerIndicator(
    {
      type: "rma",
      short: "SMMA",
      name: "Smoothed Moving Average (RMA)",
      category: "trend",
      defaults: { length: 14, source: "close", offset: 0, color: "#ab47bc", lineWidth: 1.8 },
      fields: [
        { key: "length", type: "number", min: 1, max: 2000, step: 1, label: "Length" },
        { key: "source", type: "source", label: "Source" },
        { key: "offset", type: "number", min: -500, max: 500, step: 1, label: "Offset" },
        { key: "color", type: "color", label: "Color" },
        { key: "lineWidth", type: "number", min: 1, max: 6, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => ({ kind: "line", values: calcRMA(pickSource(data, p.source), p.length || 14), offset: Math.round(p.offset || 0) })
  );

  registerIndicator(
    {
      type: "hma",
      short: "HMA",
      name: "Hull Moving Average",
      category: "trend",
      defaults: { length: 20, source: "close", color: "#26a69a", lineWidth: 1.8 },
      fields: [
        { key: "length", type: "number", min: 2, max: 2000, step: 1, label: "Length" },
        { key: "source", type: "source", label: "Source" },
        { key: "color", type: "color", label: "Color" },
        { key: "lineWidth", type: "number", min: 1, max: 6, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => ({ kind: "line", values: calcHMA(pickSource(data, p.source), p.length || 20), offset: 0 })
  );

  registerIndicator(
    {
      type: "supertrend",
      short: "Supertrend",
      name: "Supertrend",
      category: "trend",
      defaults: { atrLength: 10, factor: 3, upColor: "#26a69a", downColor: "#f23645", lineWidth: 1.8, fillOpacity: 0.08 },
      fields: [
        { key: "atrLength", type: "number", min: 1, max: 500, step: 1, label: "ATR Length" },
        { key: "factor", type: "number", min: 0.5, max: 20, step: 0.1, label: "Factor" },
        { key: "upColor", type: "color", label: "Up Trend" },
        { key: "downColor", type: "color", label: "Down Trend" },
        { key: "lineWidth", type: "number", min: 1, max: 5, step: 0.5, label: "Width" },
        { key: "fillOpacity", type: "number", min: 0, max: 0.4, step: 0.02, label: "Fill Opacity" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const atrL = Math.max(1, Math.round(p.atrLength || 10));
      const factor = Number(p.factor) || 3;
      const atr = calcRMA(calcTR(data), atrL);
      const line = new Float64Array(n).fill(NaN);
      const dir = new Int8Array(n);
      let prevUp = NaN;
      let prevDn = NaN;
      let prevDir = 1;
      for (let i = 0; i < n; i++) {
        if (!Number.isFinite(atr[i]) || !Number.isFinite(data.c[i])) continue;
        const hl2 = (data.h[i] + data.l[i]) * 0.5;
        let upperBand = hl2 + factor * atr[i];
        let lowerBand = hl2 - factor * atr[i];
        if (Number.isFinite(prevUp) && !(lowerBand > prevUp || data.c[i - 1] < prevUp)) lowerBand = prevUp;
        if (Number.isFinite(prevDn) && !(upperBand < prevDn || data.c[i - 1] > prevDn)) upperBand = prevDn;
        let curDir = prevDir;
        if (curDir === -1 && data.c[i] > prevDn) curDir = 1;
        else if (curDir === 1 && data.c[i] < prevUp) curDir = -1;
        prevUp = lowerBand;
        prevDn = upperBand;
        prevDir = curDir;
        dir[i] = curDir;
        line[i] = curDir === 1 ? lowerBand : upperBand;
      }
      return { kind: "supertrend", values: line, dir };
    }
  );

  registerIndicator(
    {
      type: "ichimoku",
      short: "Ichimoku",
      name: "Ichimoku Cloud",
      category: "trend",
      defaults: {
        tenkan: 9,
        kijun: 26,
        senkouB: 52,
        displacement: 26,
        tenkanColor: "#2962ff",
        kijunColor: "#b71c1c",
        chikouColor: "#43a047",
        bullCloud: "#26a69a",
        bearCloud: "#f23645",
        fillOpacity: 0.12,
        lineWidth: 1.4,
      },
      fields: [
        { key: "tenkan", type: "number", min: 1, max: 200, step: 1, label: "Conversion (Tenkan)" },
        { key: "kijun", type: "number", min: 1, max: 300, step: 1, label: "Base (Kijun)" },
        { key: "senkouB", type: "number", min: 1, max: 500, step: 1, label: "Span B" },
        { key: "displacement", type: "number", min: 0, max: 200, step: 1, label: "Displacement" },
        { key: "tenkanColor", type: "color", label: "Conversion" },
        { key: "kijunColor", type: "color", label: "Base" },
        { key: "chikouColor", type: "color", label: "Lagging" },
        { key: "bullCloud", type: "color", label: "Bull Cloud" },
        { key: "bearCloud", type: "color", label: "Bear Cloud" },
        { key: "fillOpacity", type: "number", min: 0, max: 0.4, step: 0.02, label: "Cloud Opacity" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const tL = Math.max(1, Math.round(p.tenkan || 9));
      const kL = Math.max(1, Math.round(p.kijun || 26));
      const bL = Math.max(1, Math.round(p.senkouB || 52));
      const disp = Math.max(0, Math.round(p.displacement ?? 26));
      const donchMid = (L) => {
        const out = new Float64Array(n).fill(NaN);
        for (let i = L - 1; i < n; i++) {
          let hi = -Infinity;
          let lo = Infinity;
          for (let j = 0; j < L; j++) {
            if (data.h[i - j] > hi) hi = data.h[i - j];
            if (data.l[i - j] < lo) lo = data.l[i - j];
          }
          out[i] = (hi + lo) * 0.5;
        }
        return out;
      };
      const tenkan = donchMid(tL);
      const kijun = donchMid(kL);
      const spanA = new Float64Array(n).fill(NaN);
      for (let i = 0; i < n; i++) {
        if (Number.isFinite(tenkan[i]) && Number.isFinite(kijun[i])) spanA[i] = (tenkan[i] + kijun[i]) * 0.5;
      }
      return { kind: "ichimoku", tenkan, kijun, chikou: data.c, spanA, spanB: donchMid(bL), disp };
    }
  );

  registerIndicator(
    {
      type: "psar",
      short: "SAR",
      name: "Parabolic SAR",
      category: "trend",
      defaults: { start: 0.02, inc: 0.02, max: 0.2, color: "#2962ff", dotSize: 2.5 },
      fields: [
        { key: "start", type: "number", min: 0.001, max: 0.5, step: 0.005, label: "Start" },
        { key: "inc", type: "number", min: 0.001, max: 0.5, step: 0.005, label: "Increment" },
        { key: "max", type: "number", min: 0.01, max: 1, step: 0.01, label: "Max Value" },
        { key: "color", type: "color", label: "Color" },
        { key: "dotSize", type: "number", min: 1, max: 6, step: 0.5, label: "Dot Size" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const start = Number(p.start) || 0.02;
      const inc = Number(p.inc) || 0.02;
      const maxAf = Number(p.max) || 0.2;
      const sar = new Float64Array(n).fill(NaN);
      if (n < 2) return { kind: "dots", values: sar };
      let bull = data.c[1] >= data.c[0];
      let af = start;
      let ep = bull ? data.h[0] : data.l[0];
      let cur = bull ? data.l[0] : data.h[0];
      sar[0] = cur;
      for (let i = 1; i < n; i++) {
        const hi = data.h[i];
        const lo = data.l[i];
        if (!Number.isFinite(hi) || !Number.isFinite(lo)) continue;
        cur = cur + af * (ep - cur);
        if (bull) {
          cur = i >= 2 ? Math.min(cur, data.l[i - 1], data.l[i - 2]) : Math.min(cur, data.l[i - 1]);
          if (lo < cur) { bull = false; cur = ep; ep = lo; af = start; }
          else if (hi > ep) { ep = hi; af = Math.min(maxAf, af + inc); }
        } else {
          cur = i >= 2 ? Math.max(cur, data.h[i - 1], data.h[i - 2]) : Math.max(cur, data.h[i - 1]);
          if (hi > cur) { bull = true; cur = ep; ep = hi; af = start; }
          else if (lo < ep) { ep = lo; af = Math.min(maxAf, af + inc); }
        }
        sar[i] = cur;
      }
      return { kind: "dots", values: sar };
    }
  );

  registerIndicator(
    {
      type: "linreg",
      short: "LinReg",
      name: "Linear Regression Channel",
      category: "trend",
      defaults: { length: 100, mult: 2, source: "close", color: "#2962ff", fillOpacity: 0.08, lineWidth: 1.5 },
      fields: [
        { key: "length", type: "number", min: 5, max: 1000, step: 1, label: "Length" },
        { key: "mult", type: "number", min: 0.1, max: 6, step: 0.1, label: "Deviation" },
        { key: "source", type: "source", label: "Source" },
        { key: "color", type: "color", label: "Color" },
        { key: "fillOpacity", type: "number", min: 0, max: 0.4, step: 0.02, label: "Fill Opacity" },
        { key: "lineWidth", type: "number", min: 1, max: 5, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const src = pickSource(data, p.source);
      const L = Math.max(5, Math.min(n, Math.round(p.length || 100)));
      const mult = Number(p.mult) || 2;
      const start = n - L;
      let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0, cnt = 0;
      for (let i = 0; i < L; i++) {
        const y = src[start + i];
        if (!Number.isFinite(y)) continue;
        sumX += i; sumY += y; sumXY += i * y; sumX2 += i * i; cnt++;
      }
      const denom = cnt * sumX2 - sumX * sumX;
      if (!denom) return { kind: "linreg", start, end: n - 1, y0: NaN, y1: NaN, dev: 0 };
      const slope = (cnt * sumXY - sumX * sumY) / denom;
      const intercept = (sumY - slope * sumX) / cnt;
      let sumSq = 0;
      for (let i = 0; i < L; i++) {
        const y = src[start + i];
        if (!Number.isFinite(y)) continue;
        const d = y - (intercept + slope * i);
        sumSq += d * d;
      }
      return { kind: "linreg", start, end: n - 1, y0: intercept, y1: intercept + slope * (L - 1), dev: Math.sqrt(sumSq / cnt) * mult };
    }
  );
