  registerIndicator(
    {
      type: "bb",
      short: "BB",
      name: "Bollinger Bands",
      category: "volatility",
      defaults: {
        length: 20,
        mult: 2,
        source: "close",
        basisColor: "#ff6d00",
        upperColor: "#2962ff",
        lowerColor: "#2962ff",
        fillColor: "#2962ff",
        fillOpacity: 0.08,
        lineWidth: 1.5,
      },
      fields: [
        { key: "length", type: "number", min: 2, max: 1000, step: 1, label: "Length" },
        { key: "mult", type: "number", min: 0.1, max: 10, step: 0.1, label: "StdDev" },
        { key: "source", type: "source", label: "Source" },
        { key: "basisColor", type: "color", label: "Basis" },
        { key: "upperColor", type: "color", label: "Upper" },
        { key: "lowerColor", type: "color", label: "Lower" },
        { key: "fillColor", type: "color", label: "Fill" },
        { key: "fillOpacity", type: "number", min: 0, max: 0.5, step: 0.02, label: "Fill Opacity" },
        { key: "lineWidth", type: "number", min: 1, max: 5, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const src = pickSource(data, p.source);
      const L = Math.max(2, Math.round(p.length || 20));
      const mult = Number(p.mult) || 2;
      const basis = calcSMA(src, L);
      const upper = new Float64Array(n).fill(NaN);
      const lower = new Float64Array(n).fill(NaN);
      for (let i = L - 1; i < n; i++) {
        const m = basis[i];
        if (!Number.isFinite(m)) continue;
        let sumSq = 0;
        for (let j = 0; j < L; j++) {
          const d = src[i - j] - m;
          sumSq += d * d;
        }
        const sd = Math.sqrt(sumSq / L) * mult;
        upper[i] = m + sd;
        lower[i] = m - sd;
      }
      return { kind: "band", basis, upper, lower };
    }
  );

  registerIndicator(
    {
      type: "kc",
      short: "KC",
      name: "Keltner Channels",
      category: "volatility",
      defaults: {
        length: 20,
        mult: 2,
        atrLength: 10,
        basisColor: "#2962ff",
        upperColor: "#2962ff",
        lowerColor: "#2962ff",
        fillColor: "#2962ff",
        fillOpacity: 0.07,
        lineWidth: 1.5,
      },
      fields: [
        { key: "length", type: "number", min: 2, max: 1000, step: 1, label: "Length" },
        { key: "mult", type: "number", min: 0.1, max: 10, step: 0.1, label: "Multiplier" },
        { key: "atrLength", type: "number", min: 1, max: 500, step: 1, label: "ATR Length" },
        { key: "basisColor", type: "color", label: "Basis" },
        { key: "upperColor", type: "color", label: "Upper" },
        { key: "lowerColor", type: "color", label: "Lower" },
        { key: "fillColor", type: "color", label: "Fill" },
        { key: "fillOpacity", type: "number", min: 0, max: 0.5, step: 0.02, label: "Fill Opacity" },
        { key: "lineWidth", type: "number", min: 1, max: 5, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const L = Math.max(2, Math.round(p.length || 20));
      const atrL = Math.max(1, Math.round(p.atrLength || 10));
      const mult = Number(p.mult) || 2;
      const basis = calcEMA(data.c, L);
      const atr = calcRMA(calcTR(data), atrL);
      const upper = new Float64Array(n).fill(NaN);
      const lower = new Float64Array(n).fill(NaN);
      for (let i = 0; i < n; i++) {
        if (Number.isFinite(basis[i]) && Number.isFinite(atr[i])) {
          upper[i] = basis[i] + atr[i] * mult;
          lower[i] = basis[i] - atr[i] * mult;
        }
      }
      return { kind: "band", basis, upper, lower };
    }
  );

  registerIndicator(
    {
      type: "dc",
      short: "DC",
      name: "Donchian Channels",
      category: "volatility",
      defaults: {
        length: 20,
        basisColor: "#ff6d00",
        upperColor: "#2962ff",
        lowerColor: "#2962ff",
        fillColor: "#2962ff",
        fillOpacity: 0.07,
        lineWidth: 1.5,
      },
      fields: [
        { key: "length", type: "number", min: 2, max: 1000, step: 1, label: "Length" },
        { key: "basisColor", type: "color", label: "Basis" },
        { key: "upperColor", type: "color", label: "Upper" },
        { key: "lowerColor", type: "color", label: "Lower" },
        { key: "fillColor", type: "color", label: "Fill" },
        { key: "fillOpacity", type: "number", min: 0, max: 0.5, step: 0.02, label: "Fill Opacity" },
        { key: "lineWidth", type: "number", min: 1, max: 5, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const L = Math.max(2, Math.round(p.length || 20));
      const upper = new Float64Array(n).fill(NaN);
      const lower = new Float64Array(n).fill(NaN);
      const basis = new Float64Array(n).fill(NaN);
      for (let i = L - 1; i < n; i++) {
        let hi = -Infinity;
        let lo = Infinity;
        for (let j = 0; j < L; j++) {
          if (data.h[i - j] > hi) hi = data.h[i - j];
          if (data.l[i - j] < lo) lo = data.l[i - j];
        }
        if (Number.isFinite(hi) && Number.isFinite(lo)) {
          upper[i] = hi;
          lower[i] = lo;
          basis[i] = (hi + lo) * 0.5;
        }
      }
      return { kind: "band", basis, upper, lower };
    }
  );

  registerIndicator(
    {
      type: "envelope",
      short: "Env",
      name: "Moving Average Envelope",
      category: "volatility",
      defaults: { length: 20, percent: 5, source: "close", color: "#2962ff", fillOpacity: 0.06, lineWidth: 1.4 },
      fields: [
        { key: "length", type: "number", min: 2, max: 1000, step: 1, label: "Length" },
        { key: "percent", type: "number", min: 0.1, max: 50, step: 0.5, label: "Percent (%)" },
        { key: "source", type: "source", label: "Source" },
        { key: "color", type: "color", label: "Color" },
        { key: "fillOpacity", type: "number", min: 0, max: 0.4, step: 0.02, label: "Fill Opacity" },
        { key: "lineWidth", type: "number", min: 1, max: 5, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const basis = calcSMA(pickSource(data, p.source), Math.max(2, Math.round(p.length || 20)));
      const pct = (Number(p.percent) || 5) / 100;
      const upper = new Float64Array(n).fill(NaN);
      const lower = new Float64Array(n).fill(NaN);
      for (let i = 0; i < n; i++) {
        if (Number.isFinite(basis[i])) {
          upper[i] = basis[i] * (1 + pct);
          lower[i] = basis[i] * (1 - pct);
        }
      }
      return { kind: "band", basis, upper, lower };
    }
  );
