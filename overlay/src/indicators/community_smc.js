  registerIndicator(
    {
      type: "eqhl",
      short: "EQH/EQL",
      name: "Equal Highs & Lows (Liquidity Pools)",
      category: "community",
      author: "LuxAlgo",
      boosts: "51.4 K",
      defaults: { swingLen: 5, tolAtr: 0.15, highColor: "#f23645", lowColor: "#26a69a", lineWidth: 1.3 },
      fields: [
        { key: "swingLen", type: "number", min: 2, max: 30, step: 1, label: "Swing Length" },
        { key: "tolAtr", type: "number", min: 0.05, max: 1, step: 0.05, label: "ATR Tolerance" },
        { key: "highColor", type: "color", label: "EQH Color" },
        { key: "lowColor", type: "color", label: "EQL Color" },
        { key: "lineWidth", type: "number", min: 1, max: 4, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const L = Math.max(2, Math.round(p.swingLen || 5));
      const atr = calcRMA(calcTR(data), 14);
      const tolMul = Number(p.tolAtr) || 0.15;
      const hlines = [];
      let lastH = null;
      let lastL = null;
      for (let i = L; i < n - L; i++) {
        let isH = true;
        let isL = true;
        for (let j = 1; j <= L; j++) {
          if (data.h[i] <= data.h[i - j] || data.h[i] < data.h[i + j]) isH = false;
          if (data.l[i] >= data.l[i - j] || data.l[i] > data.l[i + j]) isL = false;
        }
        const tol = Number.isFinite(atr[i]) ? atr[i] * tolMul : 0;
        if (isH) {
          if (lastH && Math.abs(data.h[i] - lastH.price) <= tol) {
            hlines.push({ x0: lastH.idx, x1: i, price: (data.h[i] + lastH.price) * 0.5, color: p.highColor || "#f23645", label: "EQH" });
          }
          lastH = { idx: i, price: data.h[i] };
        }
        if (isL) {
          if (lastL && Math.abs(data.l[i] - lastL.price) <= tol) {
            hlines.push({ x0: lastL.idx, x1: i, price: (data.l[i] + lastL.price) * 0.5, color: p.lowColor || "#26a69a", label: "EQL" });
          }
          lastL = { idx: i, price: data.l[i] };
        }
      }
      return { kind: "composite", boxes: [], hlines: hlines.slice(-40), signals: [] };
    }
  );

  registerIndicator(
    {
      type: "pwhl",
      short: "PWH/PWL",
      name: "Previous Week High & Low",
      category: "community",
      author: "ICT",
      boosts: "18.3 K",
      defaults: { highColor: "#ff9800", lowColor: "#00bcd4", lineWidth: 1.5 },
      fields: [
        { key: "highColor", type: "color", label: "PWH Color" },
        { key: "lowColor", type: "color", label: "PWL Color" },
        { key: "lineWidth", type: "number", min: 1, max: 4, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const hlines = [];
      let curWeek = -1;
      let wH = -Infinity;
      let wL = Infinity;
      let prevH = NaN;
      let prevL = NaN;
      let segStart = 0;
      for (let i = 0; i < n; i++) {
        if (!Number.isFinite(data.t[i])) continue;
        const wk = Math.floor((data.t[i] + 3 * 86400) / (7 * 86400));
        if (wk !== curWeek) {
          if (curWeek !== -1 && Number.isFinite(prevH)) {
            hlines.push({ x0: segStart, x1: i - 1, price: prevH, color: p.highColor || "#ff9800", label: "PWH" });
            hlines.push({ x0: segStart, x1: i - 1, price: prevL, color: p.lowColor || "#00bcd4", label: "PWL" });
          }
          if (curWeek !== -1) {
            prevH = wH;
            prevL = wL;
          }
          curWeek = wk;
          segStart = i;
          wH = data.h[i];
          wL = data.l[i];
        } else {
          if (data.h[i] > wH) wH = data.h[i];
          if (data.l[i] < wL) wL = data.l[i];
        }
      }
      if (Number.isFinite(prevH)) {
        hlines.push({ x0: segStart, x1: n - 1, price: prevH, color: p.highColor || "#ff9800", label: "PWH" });
        hlines.push({ x0: segStart, x1: n - 1, price: prevL, color: p.lowColor || "#00bcd4", label: "PWL" });
      }
      return { kind: "composite", boxes: [], hlines: hlines.slice(-30), signals: [] };
    }
  );

  registerIndicator(
    {
      type: "ote",
      short: "OTE",
      name: "ICT Optimal Trade Entry (0.62 - 0.79)",
      category: "community",
      author: "ICT",
      boosts: "34.7 K",
      defaults: { lookback: 60, color: "#fbc02d", fillOpacity: 0.14 },
      fields: [
        { key: "lookback", type: "number", min: 15, max: 300, step: 5, label: "Lookback Bars" },
        { key: "color", type: "color", label: "OTE Zone" },
        { key: "fillOpacity", type: "number", min: 0.04, max: 0.4, step: 0.02, label: "Opacity" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const L = Math.min(n, Math.max(10, Math.round(p.lookback || 60)));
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
      const bull = hiIdx > loIdx;
      const p62 = bull ? hi - rng * 0.618 : lo + rng * 0.618;
      const p705 = bull ? hi - rng * 0.705 : lo + rng * 0.705;
      const p79 = bull ? hi - rng * 0.786 : lo + rng * 0.786;
      const x0 = Math.min(hiIdx, loIdx);
      const col = p.color || "#fbc02d";
      return {
        kind: "composite",
        boxes: [{ x0, x1: n - 1, top: Math.max(p62, p79), bot: Math.min(p62, p79), color: col, label: "OTE 0.62-0.79" }],
        hlines: [{ x0, x1: n - 1, price: p705, color: col, label: "0.705" }],
        signals: [],
      };
    }
  );

  registerIndicator(
    {
      type: "breaker",
      short: "Breaker",
      name: "Breaker Blocks (Mitigated OB)",
      category: "community",
      author: "LuxAlgo",
      boosts: "29.1 K",
      defaults: { swingLen: 5, maxBoxes: 10, bullColor: "#2962ff", bearColor: "#ab47bc", fillOpacity: 0.14 },
      fields: [
        { key: "swingLen", type: "number", min: 2, max: 30, step: 1, label: "Swing Length" },
        { key: "maxBoxes", type: "number", min: 2, max: 30, step: 1, label: "Max Breakers" },
        { key: "bullColor", type: "color", label: "Bullish Breaker" },
        { key: "bearColor", type: "color", label: "Bearish Breaker" },
        { key: "fillOpacity", type: "number", min: 0.04, max: 0.4, step: 0.02, label: "Opacity" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const L = Math.max(2, Math.round(p.swingLen || 5));
      const maxBoxes = Math.max(2, Math.round(p.maxBoxes || 10));
      const boxes = [];
      let lastH = null;
      let lastL = null;
      for (let i = L; i < n - L; i++) {
        let isH = true;
        let isL = true;
        for (let j = 1; j <= L; j++) {
          if (data.h[i] <= data.h[i - j] || data.h[i] < data.h[i + j]) isH = false;
          if (data.l[i] >= data.l[i - j] || data.l[i] > data.l[i + j]) isL = false;
        }
        if (isH) lastH = { idx: i, top: data.h[i], bot: Math.min(data.o[i], data.c[i]), flipped: false };
        if (isL) lastL = { idx: i, top: Math.max(data.o[i], data.c[i]), bot: data.l[i], flipped: false };
        const k = i + L;
        if (lastH && !lastH.flipped && data.c[k] > lastH.top) {
          lastH.flipped = true;
          boxes.push({ x0: lastH.idx, x1: n - 1, top: lastH.top, bot: lastH.bot, color: p.bullColor || "#2962ff", label: "+BB" });
        }
        if (lastL && !lastL.flipped && data.c[k] < lastL.bot) {
          lastL.flipped = true;
          boxes.push({ x0: lastL.idx, x1: n - 1, top: lastL.top, bot: lastL.bot, color: p.bearColor || "#ab47bc", label: "-BB" });
        }
      }
      return { kind: "composite", boxes: boxes.slice(-maxBoxes), hlines: [], signals: [] };
    }
  );

  registerIndicator(
    {
      type: "smc",
      short: "SMC",
      name: "Smart Money Concepts (SMC) [BOS/OB]",
      category: "community",
      author: "LuxAlgo",
      boosts: "192 K",
      defaults: { swingLen: 5, maxBoxes: 12, bullColor: "#26a69a", bearColor: "#f23645", fillOpacity: 0.14 },
      fields: [
        { key: "swingLen", type: "number", min: 2, max: 50, step: 1, label: "Swing Length" },
        { key: "maxBoxes", type: "number", min: 2, max: 40, step: 1, label: "Max OB Zones" },
        { key: "bullColor", type: "color", label: "Bullish OB/BOS" },
        { key: "bearColor", type: "color", label: "Bearish OB/BOS" },
        { key: "fillOpacity", type: "number", min: 0.04, max: 0.4, step: 0.02, label: "Zone Opacity" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const L = Math.max(2, Math.round(p.swingLen || 5));
      const maxBoxes = Math.max(2, Math.round(p.maxBoxes || 12));
      const boxes = [];
      const hlines = [];
      let lastSwingH = null, lastSwingL = null, trend = 0;
      for (let i = L; i < n - L; i++) {
        let isH = true, isL = true;
        for (let j = 1; j <= L; j++) {
          if (data.h[i] <= data.h[i - j] || data.h[i] < data.h[i + j]) isH = false;
          if (data.l[i] >= data.l[i - j] || data.l[i] > data.l[i + j]) isL = false;
        }
        if (isH) lastSwingH = { idx: i, price: data.h[i], broken: false };
        if (isL) lastSwingL = { idx: i, price: data.l[i], broken: false };
        const k = i + L;
        if (lastSwingH && !lastSwingH.broken && data.c[k] > lastSwingH.price) {
          lastSwingH.broken = true;
          const label = trend === -1 ? "CHoCH" : "BOS";
          trend = 1;
          hlines.push({ x0: lastSwingH.idx, x1: k, price: lastSwingH.price, color: p.bullColor || "#26a69a", label });
          let obIdx = k - 1;
          for (let b = k - 1; b >= Math.max(0, lastSwingH.idx); b--) { if (data.c[b] < data.o[b]) { obIdx = b; break; } }
          boxes.push({ x0: obIdx, x1: n - 1, top: data.h[obIdx], bot: data.l[obIdx], color: p.bullColor || "#26a69a", label: "OB" });
        }
        if (lastSwingL && !lastSwingL.broken && data.c[k] < lastSwingL.price) {
          lastSwingL.broken = true;
          const label = trend === 1 ? "CHoCH" : "BOS";
          trend = -1;
          hlines.push({ x0: lastSwingL.idx, x1: k, price: lastSwingL.price, color: p.bearColor || "#f23645", label });
          let obIdx = k - 1;
          for (let b = k - 1; b >= Math.max(0, lastSwingL.idx); b--) { if (data.c[b] > data.o[b]) { obIdx = b; break; } }
          boxes.push({ x0: obIdx, x1: n - 1, top: data.h[obIdx], bot: data.l[obIdx], color: p.bearColor || "#f23645", label: "OB" });
        }
      }
      return { kind: "composite", boxes: boxes.slice(-maxBoxes), hlines: hlines.slice(-40), signals: [] };
    }
  );

  registerIndicator(
    {
      type: "fvg",
      short: "FVG",
      name: "Fair Value Gaps (ICT Imbalance)",
      category: "community",
      author: "ICT",
      boosts: "48.2 K",
      defaults: { maxBoxes: 18, bullColor: "#26a69a", bearColor: "#f23645", fillOpacity: 0.16, hideMitigated: true },
      fields: [
        { key: "maxBoxes", type: "number", min: 2, max: 60, step: 1, label: "Max Gaps" },
        { key: "bullColor", type: "color", label: "Bullish FVG" },
        { key: "bearColor", type: "color", label: "Bearish FVG" },
        { key: "fillOpacity", type: "number", min: 0.04, max: 0.45, step: 0.02, label: "Opacity" },
        { key: "hideMitigated", type: "checkbox", label: "Hide Filled" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const maxBoxes = Math.max(2, Math.round(p.maxBoxes || 18));
      const boxes = [];
      for (let i = 2; i < n; i++) {
        if (data.l[i] > data.h[i - 2]) {
          let endIdx = n - 1;
          if (p.hideMitigated !== false) {
            for (let j = i + 1; j < n; j++) { if (data.l[j] <= data.h[i - 2]) { endIdx = j; break; } }
          }
          boxes.push({ x0: i - 1, x1: endIdx, top: data.l[i], bot: data.h[i - 2], color: p.bullColor || "#26a69a", label: "" });
        } else if (data.h[i] < data.l[i - 2]) {
          let endIdx = n - 1;
          if (p.hideMitigated !== false) {
            for (let j = i + 1; j < n; j++) { if (data.h[j] >= data.l[i - 2]) { endIdx = j; break; } }
          }
          boxes.push({ x0: i - 1, x1: endIdx, top: data.l[i - 2], bot: data.h[i], color: p.bearColor || "#f23645", label: "" });
        }
      }
      return { kind: "composite", boxes: boxes.slice(-maxBoxes), hlines: [], signals: [] };
    }
  );

  registerIndicator(
    {
      type: "sessions",
      short: "Killzones",
      name: "Killzones & Trading Sessions",
      category: "community",
      author: "ICT",
      boosts: "31.5 K",
      defaults: { asiaColor: "#ab47bc", londonColor: "#2962ff", nyColor: "#ff9800", fillOpacity: 0.08 },
      fields: [
        { key: "asiaColor", type: "color", label: "Asia (00-08 UTC)" },
        { key: "londonColor", type: "color", label: "London (08-16 UTC)" },
        { key: "nyColor", type: "color", label: "New York (13-21 UTC)" },
        { key: "fillOpacity", type: "number", min: 0.02, max: 0.3, step: 0.02, label: "Opacity" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const boxes = [];
      const defs = [
        { name: "Asia", h0: 0, h1: 8, color: p.asiaColor || "#ab47bc" },
        { name: "London", h0: 8, h1: 16, color: p.londonColor || "#2962ff" },
        { name: "NY", h0: 13, h1: 21, color: p.nyColor || "#ff9800" },
      ];
      for (const s of defs) {
        let active = null;
        for (let i = 0; i < n; i++) {
          if (!Number.isFinite(data.t[i])) continue;
          const hr = Math.floor((data.t[i] % 86400) / 3600);
          if (hr >= s.h0 && hr < s.h1) {
            if (!active) active = { x0: i, x1: i, top: data.h[i], bot: data.l[i], color: s.color, label: s.name };
            else { active.x1 = i; if (data.h[i] > active.top) active.top = data.h[i]; if (data.l[i] < active.bot) active.bot = data.l[i]; }
          } else if (active) { boxes.push(active); active = null; }
        }
        if (active) boxes.push(active);
      }
      return { kind: "composite", boxes: boxes.slice(-30), hlines: [], signals: [] };
    }
  );

  registerIndicator(
    {
      type: "pdhl",
      short: "PDH/PDL",
      name: "Previous Day High & Low (Liquidity)",
      category: "community",
      author: "ICT",
      boosts: "27.4 K",
      defaults: { highColor: "#f23645", lowColor: "#26a69a", lineWidth: 1.4 },
      fields: [
        { key: "highColor", type: "color", label: "PDH Color" },
        { key: "lowColor", type: "color", label: "PDL Color" },
        { key: "lineWidth", type: "number", min: 1, max: 4, step: 0.5, label: "Width" },
      ],
    },
    (data, p) => {
      const n = data.count;
      const hlines = [];
      let curDay = -1, dH = -Infinity, dL = Infinity, prevH = NaN, prevL = NaN, segStart = 0;
      for (let i = 0; i < n; i++) {
        if (!Number.isFinite(data.t[i])) continue;
        const day = Math.floor(data.t[i] / 86400);
        if (day !== curDay) {
          if (curDay !== -1 && Number.isFinite(prevH)) {
            hlines.push({ x0: segStart, x1: i - 1, price: prevH, color: p.highColor || "#f23645", label: "PDH" });
            hlines.push({ x0: segStart, x1: i - 1, price: prevL, color: p.lowColor || "#26a69a", label: "PDL" });
          }
          if (curDay !== -1) { prevH = dH; prevL = dL; }
          curDay = day; segStart = i; dH = data.h[i]; dL = data.l[i];
        } else {
          if (data.h[i] > dH) dH = data.h[i];
          if (data.l[i] < dL) dL = data.l[i];
        }
      }
      if (Number.isFinite(prevH)) {
        hlines.push({ x0: segStart, x1: n - 1, price: prevH, color: p.highColor || "#f23645", label: "PDH" });
        hlines.push({ x0: segStart, x1: n - 1, price: prevL, color: p.lowColor || "#26a69a", label: "PDL" });
      }
      return { kind: "composite", boxes: [], hlines: hlines.slice(-40), signals: [] };
    }
  );
