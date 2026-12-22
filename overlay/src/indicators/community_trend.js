  registerIndicator(
    {
      type: "chandelier",
      short: "CE",
      name: "Chandelier Exit",
      category: "community",
      author: "everget",
      boosts: "53.2 K",
      defaults: { atrPeriod: 22, mult: 3, upColor: "#26a69a", downColor: "#f23645", lineWidth: 1.6 },
      fields: [
        { key: "atrPeriod", type: "number", min: 2, max: 200, step: 1, label: "ATR Period" },
        { key: "mult", type: "number", min: 0.5, max: 10, step: 0.1, label: "ATR Multiplier" },
        { key: "upColor", type: "color", label: "Long Stop" },
        { key: "downColor", type: "color", label: "Short Stop" },
        { key: "lineWidth", type: "number", min: 1, max: 4, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const L = Math.max(2, Math.round(p.atrPeriod || 22));
      const mult = Number(p.mult) || 3;
      const atr = calcRMA(calcTR(data), L);
      const values = new Float64Array(n).fill(NaN);
      const dir = new Int8Array(n);
      const signals = [];
      let longStop = NaN;
      let shortStop = NaN;
      let curDir = 1;
      for (let i = L; i < n; i++) {
        if (!Number.isFinite(atr[i])) continue;
        let hh = -Infinity;
        let ll = Infinity;
        for (let j = 0; j < L; j++) {
          if (data.h[i - j] > hh) hh = data.h[i - j];
          if (data.l[i - j] < ll) ll = data.l[i - j];
        }
        let ls = hh - atr[i] * mult;
        let ss = ll + atr[i] * mult;
        if (Number.isFinite(longStop) && data.c[i - 1] > longStop) ls = Math.max(ls, longStop);
        if (Number.isFinite(shortStop) && data.c[i - 1] < shortStop) ss = Math.min(ss, shortStop);
        const prevDir = curDir;
        if (data.c[i] > shortStop) curDir = 1;
        else if (data.c[i] < longStop) curDir = -1;
        if (curDir === 1 && prevDir === -1) signals.push({ idx: i, above: false, color: p.upColor || "#26a69a", text: "Buy" });
        if (curDir === -1 && prevDir === 1) signals.push({ idx: i, above: true, color: p.downColor || "#f23645", text: "Sell" });
        longStop = ls;
        shortStop = ss;
        dir[i] = curDir;
        values[i] = curDir === 1 ? ls : ss;
      }
      return { kind: "utbot", values, dir, signals };
    }
  );

  registerIndicator(
    {
      type: "halftrend",
      short: "HalfTrend",
      name: "HalfTrend",
      category: "community",
      author: "everget",
      boosts: "38.9 K",
      defaults: { amplitude: 2, upColor: "#2962ff", downColor: "#f23645", lineWidth: 2 },
      fields: [
        { key: "amplitude", type: "number", min: 1, max: 20, step: 1, label: "Amplitude" },
        { key: "upColor", type: "color", label: "Up Trend" },
        { key: "downColor", type: "color", label: "Down Trend" },
        { key: "lineWidth", type: "number", min: 1, max: 5, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const amp = Math.max(1, Math.round(p.amplitude || 2));
      const highMa = calcSMA(data.h, amp);
      const lowMa = calcSMA(data.l, amp);
      const values = new Float64Array(n).fill(NaN);
      const dir = new Int8Array(n);
      const signals = [];
      let trend = 1;
      let maxLow = -Infinity;
      let minHigh = Infinity;
      for (let i = amp; i < n; i++) {
        let hi = -Infinity;
        let lo = Infinity;
        for (let j = 0; j < amp; j++) {
          if (data.h[i - j] > hi) hi = data.h[i - j];
          if (data.l[i - j] < lo) lo = data.l[i - j];
        }
        const prevTrend = trend;
        if (trend === 1) {
          maxLow = Math.max(lo, maxLow);
          if (highMa[i] < maxLow && data.c[i] < data.l[i - 1]) {
            trend = -1;
            minHigh = hi;
          }
        } else {
          minHigh = Math.min(hi, minHigh);
          if (lowMa[i] > minHigh && data.c[i] > data.h[i - 1]) {
            trend = 1;
            maxLow = lo;
          }
        }
        if (trend === 1 && prevTrend === -1) signals.push({ idx: i, above: false, color: p.upColor || "#2962ff", text: "" });
        if (trend === -1 && prevTrend === 1) signals.push({ idx: i, above: true, color: p.downColor || "#f23645", text: "" });
        dir[i] = trend;
        values[i] = trend === 1 ? maxLow : minHigh;
      }
      return { kind: "utbot", values, dir, signals };
    }
  );

  registerIndicator(
    {
      type: "nadaraya",
      short: "NWE",
      name: "Nadaraya-Watson Envelope",
      category: "community",
      author: "LuxAlgo",
      boosts: "86.4 K",
      defaults: { bandwidth: 8, mult: 3, basisColor: "#2962ff", upperColor: "#f23645", lowerColor: "#26a69a", fillColor: "#2962ff", fillOpacity: 0.06, lineWidth: 1.6 },
      fields: [
        { key: "bandwidth", type: "number", min: 2, max: 30, step: 1, label: "Bandwidth (h)" },
        { key: "mult", type: "number", min: 0.5, max: 8, step: 0.2, label: "Multiplier" },
        { key: "upperColor", type: "color", label: "Upper Band" },
        { key: "lowerColor", type: "color", label: "Lower Band" },
        { key: "lineWidth", type: "number", min: 1, max: 4, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const h = Math.max(2, Number(p.bandwidth) || 8);
      const mult = Number(p.mult) || 3;
      const win = Math.min(n, 220);
      const start = n - win;
      const basis = new Float64Array(n).fill(NaN);
      const upper = new Float64Array(n).fill(NaN);
      const lower = new Float64Array(n).fill(NaN);
      let sae = 0;
      for (let i = start; i < n; i++) {
        let sumW = 0;
        let sumWC = 0;
        for (let j = start; j < n; j++) {
          const d = (i - j) / h;
          const w = Math.exp(-0.5 * d * d);
          sumW += w;
          sumWC += data.c[j] * w;
        }
        basis[i] = sumW ? sumWC / sumW : data.c[i];
        sae += Math.abs(data.c[i] - basis[i]);
      }
      const mae = (sae / win) * mult;
      for (let i = start; i < n; i++) {
        upper[i] = basis[i] + mae;
        lower[i] = basis[i] - mae;
      }
      return { kind: "band", basis, upper, lower };
    }
  );

  registerIndicator(
    {
      type: "slingshot",
      short: "SlingShot",
      name: "CM SlingShot System",
      category: "community",
      author: "ChrisMoody",
      boosts: "44.6 K",
      defaults: { fastLen: 38, slowLen: 62, basisColor: "#fbc02d", upperColor: "#26a69a", lowerColor: "#f23645", fillColor: "#26a69a", fillOpacity: 0.1, lineWidth: 1.6 },
      fields: [
        { key: "fastLen", type: "number", min: 5, max: 200, step: 1, label: "Fast EMA" },
        { key: "slowLen", type: "number", min: 10, max: 300, step: 1, label: "Slow EMA" },
        { key: "upperColor", type: "color", label: "Fast Color" },
        { key: "lowerColor", type: "color", label: "Slow Color" },
        { key: "lineWidth", type: "number", min: 1, max: 4, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => {
      const fast = calcEMA(data.c, p.fastLen || 38);
      const slow = calcEMA(data.c, p.slowLen || 62);
      const mid = new Float64Array(data.count).fill(NaN);
      for (let i = 0; i < data.count; i++) {
        if (Number.isFinite(fast[i]) && Number.isFinite(slow[i])) mid[i] = (fast[i] + slow[i]) * 0.5;
      }
      return { kind: "band", basis: mid, upper: fast, lower: slow };
    }
  );

  registerIndicator(
    {
      type: "utbot",
      short: "UT Bot",
      name: "UT Bot Alerts",
      category: "community",
      author: "QuantNomad",
      boosts: "64.1 K",
      defaults: { keyValue: 1, atrPeriod: 10, upColor: "#26a69a", downColor: "#f23645", lineWidth: 1.6 },
      fields: [
        { key: "keyValue", type: "number", min: 0.5, max: 10, step: 0.5, label: "Key Value (Sens)" },
        { key: "atrPeriod", type: "number", min: 1, max: 100, step: 1, label: "ATR Period" },
        { key: "upColor", type: "color", label: "Buy / Up" },
        { key: "downColor", type: "color", label: "Sell / Down" },
        { key: "lineWidth", type: "number", min: 1, max: 4, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const a = Number(p.keyValue) || 1;
      const atr = calcRMA(calcTR(data), Math.max(1, Math.round(p.atrPeriod || 10)));
      const stop = new Float64Array(n).fill(NaN);
      const dir = new Int8Array(n);
      const signals = [];
      let prevStop = NaN, prevPos = 0;
      for (let i = 1; i < n; i++) {
        if (!Number.isFinite(atr[i]) || !Number.isFinite(data.c[i])) continue;
        const nLoss = a * atr[i];
        const src = data.c[i];
        const pSrc = data.c[i - 1];
        let curStop = !Number.isFinite(prevStop)
          ? src - nLoss
          : src > prevStop && pSrc > prevStop
            ? Math.max(prevStop, src - nLoss)
            : src < prevStop && pSrc < prevStop
              ? Math.min(prevStop, src + nLoss)
              : src > prevStop
                ? src - nLoss
                : src + nLoss;
        let pos = prevPos;
        if (pSrc < prevStop && src > prevStop) pos = 1;
        else if (pSrc > prevStop && src < prevStop) pos = -1;
        if (pos === 1 && prevPos !== 1) signals.push({ idx: i, above: false, color: p.upColor || "#26a69a", text: "BUY" });
        else if (pos === -1 && prevPos !== -1) signals.push({ idx: i, above: true, color: p.downColor || "#f23645", text: "SELL" });
        stop[i] = curStop;
        dir[i] = pos || 1;
        prevStop = curStop;
        prevPos = pos;
      }
      return { kind: "utbot", values: stop, dir, signals };
    }
  );

  registerIndicator(
    {
      type: "emaribbon",
      short: "Ribbon",
      name: "EMA Ribbon (8 EMAs)",
      category: "community",
      author: "CryptoFace",
      boosts: "42.8 K",
      defaults: { startLen: 20, step: 5, fastColor: "#2962ff", slowColor: "#f23645", lineWidth: 1.3 },
      fields: [
        { key: "startLen", type: "number", min: 5, max: 100, step: 1, label: "Start EMA" },
        { key: "step", type: "number", min: 1, max: 30, step: 1, label: "Step" },
        { key: "fastColor", type: "color", label: "Fast Color" },
        { key: "slowColor", type: "color", label: "Slow Color" },
        { key: "lineWidth", type: "number", min: 1, max: 3, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => {
      const startLen = Math.max(2, Math.round(p.startLen || 20));
      const step = Math.max(1, Math.round(p.step || 5));
      const lines = [];
      for (let k = 0; k < 8; k++) lines.push(calcEMA(data.c, startLen + k * step));
      return { kind: "ribbon", lines };
    }
  );
