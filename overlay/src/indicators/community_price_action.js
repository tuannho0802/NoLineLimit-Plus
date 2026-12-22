  registerIndicator(
    {
      type: "insidebar",
      short: "IB",
      name: "Inside Bar",
      category: "community",
      author: "cma",
      boosts: "13.4 K",
      defaults: { color: "#fbc02d" },
      fields: [
        { key: "color", type: "color", label: "Marker Color" },
      ],
    },
    (data, p) => {
      const signals = [];
      for (let i = 1; i < data.count; i++) {
        if (data.h[i] <= data.h[i - 1] && data.l[i] >= data.l[i - 1]) {
          signals.push({ idx: i, above: true, color: p.color || "#fbc02d", text: "IB" });
        }
      }
      return { kind: "composite", boxes: [], hlines: [], signals: signals.slice(-80) };
    }
  );

  registerIndicator(
    {
      type: "engulfing",
      short: "Engulf",
      name: "Bullish & Bearish Engulfing",
      category: "community",
      author: "TradingView",
      boosts: "26.8 K",
      defaults: { bullColor: "#26a69a", bearColor: "#f23645" },
      fields: [
        { key: "bullColor", type: "color", label: "Bullish" },
        { key: "bearColor", type: "color", label: "Bearish" },
      ],
    },
    (data, p) => {
      const signals = [];
      for (let i = 1; i < data.count; i++) {
        const prevBear = data.c[i - 1] < data.o[i - 1];
        const prevBull = data.c[i - 1] > data.o[i - 1];
        const curBull = data.c[i] > data.o[i];
        const curBear = data.c[i] < data.o[i];
        if (prevBear && curBull && data.c[i] >= data.o[i - 1] && data.o[i] <= data.c[i - 1]) {
          signals.push({ idx: i, above: false, color: p.bullColor || "#26a69a", text: "BE" });
        } else if (prevBull && curBear && data.c[i] <= data.o[i - 1] && data.o[i] >= data.c[i - 1]) {
          signals.push({ idx: i, above: true, color: p.bearColor || "#f23645", text: "SE" });
        }
      }
      return { kind: "composite", boxes: [], hlines: [], signals: signals.slice(-80) };
    }
  );

  registerIndicator(
    {
      type: "srlevels",
      short: "S/R",
      name: "Support & Resistance Levels",
      category: "community",
      author: "LuxAlgo",
      boosts: "71.5 K",
      defaults: { leftBars: 15, rightBars: 15, resColor: "#f23645", supColor: "#26a69a", lineWidth: 1.5 },
      fields: [
        { key: "leftBars", type: "number", min: 3, max: 50, step: 1, label: "Left Bars" },
        { key: "rightBars", type: "number", min: 3, max: 50, step: 1, label: "Right Bars" },
        { key: "resColor", type: "color", label: "Resistance" },
        { key: "supColor", type: "color", label: "Support" },
        { key: "lineWidth", type: "number", min: 1, max: 4, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const lb = Math.max(3, Math.round(p.leftBars || 15));
      const rb = Math.max(3, Math.round(p.rightBars || 15));
      const hlines = [];
      for (let i = lb; i < n - rb; i++) {
        let isH = true;
        let isL = true;
        for (let j = 1; j <= lb; j++) {
          if (data.h[i] <= data.h[i - j]) isH = false;
          if (data.l[i] >= data.l[i - j]) isL = false;
        }
        for (let j = 1; j <= rb; j++) {
          if (data.h[i] < data.h[i + j]) isH = false;
          if (data.l[i] > data.l[i + j]) isL = false;
        }
        if (isH) hlines.push({ x0: i, x1: n - 1, price: data.h[i], color: p.resColor || "#f23645", label: "R" });
        if (isL) hlines.push({ x0: i, x1: n - 1, price: data.l[i], color: p.supColor || "#26a69a", label: "S" });
      }
      return { kind: "composite", boxes: [], hlines: hlines.slice(-14), signals: [] };
    }
  );

  registerIndicator(
    {
      type: "autofib",
      short: "AutoFib",
      name: "Auto Fibonacci Retracement",
      category: "community",
      author: "TradingView",
      boosts: "39.2 K",
      defaults: { lookback: 100, color: "#2962ff", lineWidth: 1.2 },
      fields: [
        { key: "lookback", type: "number", min: 20, max: 500, step: 10, label: "Lookback Bars" },
        { key: "color", type: "color", label: "Line Color" },
        { key: "lineWidth", type: "number", min: 1, max: 4, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const L = Math.min(n, Math.max(20, Math.round(p.lookback || 100)));
      const start = n - L;
      let hi = -Infinity;
      let lo = Infinity;
      let hiIdx = start;
      let loIdx = start;
      for (let i = start; i < n; i++) {
        if (data.h[i] > hi) { hi = data.h[i]; hiIdx = i; }
        if (data.l[i] < lo) { lo = data.l[i]; loIdx = i; }
      }
      const rng = hi - lo;
      if (!(rng > 0)) return { kind: "composite", boxes: [], hlines: [], signals: [] };
      const x0 = Math.min(hiIdx, loIdx);
      const bull = hiIdx > loIdx;
      const ratios = [
        [0, "#787b86"],
        [0.236, "#f23645"],
        [0.382, "#ff9800"],
        [0.5, "#26a69a"],
        [0.618, "#2962ff"],
        [0.786, "#ab47bc"],
        [1, "#787b86"],
      ];
      const hlines = ratios.map(([r, col]) => {
        const rv = Number(r);
        return {
          x0,
          x1: n - 1,
          price: bull ? hi - rng * rv : lo + rng * rv,
          color: String(col),
          label: String(r),
        };
      });
      return { kind: "composite", boxes: [], hlines, signals: [] };
    }
  );

  registerIndicator(
    {
      type: "orb",
      short: "ORB",
      name: "Opening Range Breakout",
      category: "community",
      author: "TradingView",
      boosts: "19.6 K",
      defaults: { color: "#fbc02d", fillOpacity: 0.08, lineWidth: 1.3 },
      fields: [
        { key: "color", type: "color", label: "Range Color" },
        { key: "fillOpacity", type: "number", min: 0.02, max: 0.3, step: 0.02, label: "Opacity" },
        { key: "lineWidth", type: "number", min: 1, max: 4, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => {
      const boxes = [];
      let curDay = -1, curBox = null;
      for (let i = 0; i < data.count; i++) {
        if (!Number.isFinite(data.t[i])) continue;
        const day = Math.floor(data.t[i] / 86400);
        if (day !== curDay) {
          if (curBox) boxes.push(curBox);
          curDay = day;
          curBox = { x0: i, x1: i, top: data.h[i], bot: data.l[i], color: p.color || "#fbc02d", label: "ORB" };
        } else if (curBox) {
          curBox.x1 = i;
        }
      }
      if (curBox) boxes.push(curBox);
      return { kind: "composite", boxes: boxes.slice(-20), hlines: [], signals: [] };
    }
  );

  registerIndicator(
    {
      type: "swings",
      short: "Swings",
      name: "Swing Highs & Lows (HH/HL/LH/LL)",
      category: "community",
      author: "Williams",
      boosts: "22.1 K",
      defaults: { length: 5, bullColor: "#26a69a", bearColor: "#f23645" },
      fields: [
        { key: "length", type: "number", min: 2, max: 30, step: 1, label: "Pivot Length" },
        { key: "bullColor", type: "color", label: "Bullish Label" },
        { key: "bearColor", type: "color", label: "Bearish Label" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const L = Math.max(2, Math.round(p.length || 5));
      const signals = [];
      let prevH = NaN, prevL = NaN;
      for (let i = L; i < n - L; i++) {
        let isH = true, isL = true;
        for (let j = 1; j <= L; j++) {
          if (data.h[i] <= data.h[i - j] || data.h[i] < data.h[i + j]) isH = false;
          if (data.l[i] >= data.l[i - j] || data.l[i] > data.l[i + j]) isL = false;
        }
        if (isH) {
          const lbl = !Number.isFinite(prevH) ? "H" : data.h[i] >= prevH ? "HH" : "LH";
          prevH = data.h[i];
          signals.push({ idx: i, above: true, color: p.bearColor || "#f23645", text: lbl });
        }
        if (isL) {
          const lbl = !Number.isFinite(prevL) ? "L" : data.l[i] >= prevL ? "HL" : "LL";
          prevL = data.l[i];
          signals.push({ idx: i, above: false, color: p.bullColor || "#26a69a", text: lbl });
        }
      }
      return { kind: "composite", boxes: [], hlines: [], signals: signals.slice(-80) };
    }
  );
