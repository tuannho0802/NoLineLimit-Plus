  registerIndicator(
    {
      type: "vwma",
      short: "VWMA",
      name: "Volume Weighted Moving Average",
      category: "volume",
      defaults: { length: 20, source: "close", color: "#42a5f5", lineWidth: 1.8 },
      fields: [
        { key: "length", type: "number", min: 1, max: 2000, step: 1, label: "Length" },
        { key: "source", type: "source", label: "Source" },
        { key: "color", type: "color", label: "Color" },
        { key: "lineWidth", type: "number", min: 1, max: 6, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => ({ kind: "line", values: calcVWMA(pickSource(data, p.source), data.v, p.length || 20), offset: 0 })
  );

  registerIndicator(
    {
      type: "vwap",
      short: "VWAP",
      name: "Volume Weighted Average Price",
      category: "volume",
      defaults: { color: "#2962ff", lineWidth: 1.8, showBands: false, bandMult: 1, bandColor: "#26a69a", fillOpacity: 0.06 },
      fields: [
        { key: "color", type: "color", label: "VWAP Color" },
        { key: "lineWidth", type: "number", min: 1, max: 5, step: 0.5, label: "Width" },
        { key: "showBands", type: "checkbox", label: "Show Bands" },
        { key: "bandMult", type: "number", min: 0.1, max: 6, step: 0.1, label: "Band Mult" },
        { key: "bandColor", type: "color", label: "Band Color" },
        { key: "fillOpacity", type: "number", min: 0, max: 0.4, step: 0.02, label: "Fill Opacity" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const vwap = new Float64Array(n).fill(NaN);
      const upper = new Float64Array(n).fill(NaN);
      const lower = new Float64Array(n).fill(NaN);
      const mult = Number(p.bandMult) || 1;
      let curDay = -1, sumPV = 0, sumV = 0, sumP2V = 0;
      for (let i = 0; i < n; i++) {
        if (!Number.isFinite(data.c[i])) continue;
        const day = Number.isFinite(data.t[i]) ? Math.floor(data.t[i] / 86400) : 0;
        if (day !== curDay) { curDay = day; sumPV = 0; sumV = 0; sumP2V = 0; }
        const hlc3 = (data.h[i] + data.l[i] + data.c[i]) / 3;
        const vol = Math.max(0.0001, data.v[i]);
        sumPV += hlc3 * vol;
        sumV += vol;
        sumP2V += hlc3 * hlc3 * vol;
        const val = sumPV / sumV;
        vwap[i] = val;
        if (p.showBands) {
          const sd = Math.sqrt(Math.max(0, sumP2V / sumV - val * val)) * mult;
          upper[i] = val + sd;
          lower[i] = val - sd;
        }
      }
      return { kind: "vwap", values: vwap, upper, lower };
    }
  );

  registerIndicator(
    {
      type: "pivots",
      short: "Pivots",
      name: "Pivot Points Standard",
      category: "levels",
      defaults: { color: "#fbc02d", resColor: "#f23645", supColor: "#26a69a", lineWidth: 1.2, showLabels: true },
      fields: [
        { key: "color", type: "color", label: "Pivot (P)" },
        { key: "resColor", type: "color", label: "Resistance" },
        { key: "supColor", type: "color", label: "Support" },
        { key: "lineWidth", type: "number", min: 1, max: 4, step: 0.5, label: "Width" },
        { key: "showLabels", type: "checkbox", label: "Show Labels" },
      ],
    },
    (data) => {
      const n = data.count;
      const sessions = [];
      let curDay = -1, dayH = -Infinity, dayL = Infinity, dayC = NaN, prevPiv = null, segStart = 0;
      for (let i = 0; i < n; i++) {
        if (!Number.isFinite(data.t[i])) continue;
        const day = Math.floor(data.t[i] / 86400);
        if (day !== curDay) {
          if (curDay !== -1 && prevPiv) sessions.push({ start: segStart, end: i - 1, ...prevPiv });
          if (curDay !== -1 && Number.isFinite(dayH) && Number.isFinite(dayL) && Number.isFinite(dayC)) {
            const P = (dayH + dayL + dayC) / 3;
            const rng = dayH - dayL;
            prevPiv = { P, R1: 2 * P - dayL, S1: 2 * P - dayH, R2: P + rng, S2: P - rng, R3: dayH + 2 * (P - dayL), S3: dayL - 2 * (dayH - P) };
          }
          curDay = day; segStart = i; dayH = data.h[i]; dayL = data.l[i]; dayC = data.c[i];
        } else {
          if (data.h[i] > dayH) dayH = data.h[i];
          if (data.l[i] < dayL) dayL = data.l[i];
          dayC = data.c[i];
        }
      }
      if (prevPiv) sessions.push({ start: segStart, end: n - 1, ...prevPiv });
      return { kind: "pivots", sessions };
    }
  );
