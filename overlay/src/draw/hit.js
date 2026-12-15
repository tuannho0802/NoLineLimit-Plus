  function hitRadius(base) {
    const mobile =
      Boolean(window.__TV_DRAW_MOBILE__) ||
      (typeof navigator !== "undefined" &&
        navigator.maxTouchPoints > 0 &&
        window.matchMedia &&
        window.matchMedia("(pointer: coarse)").matches);
    return mobile ? base + 10 : base;
  }

  function setLineDash(style) {
    if (style === "dash") ctx.setLineDash([6, 4]);
    else if (style === "dot") ctx.setLineDash([2, 3]);
    else ctx.setLineDash([]);
  }

  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * dx + (py - y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  const BOX_HANDLE_TOOLS = new Set(["box", "ellipse", "gannbox", "gannfixed", "gannsquare", "measure", "daterange", "datepricerange"]);

  function getBoxHandleDefs(shape) {
    const pts = toShapeScreenPts(shape);
    const a = pts[0];
    const b = pts[1] || a;
    const minX = Math.min(a.x, b.x), maxX = Math.max(a.x, b.x);
    const minY = Math.min(a.y, b.y), maxY = Math.max(a.y, b.y);
    const midX = (minX + maxX) / 2, midY = (minY + maxY) / 2;
    return [
      { key: "nw", x: minX, y: minY, kind: "corner" },
      { key: "n",  x: midX, y: minY, kind: "edge" },
      { key: "ne", x: maxX, y: minY, kind: "corner" },
      { key: "w",  x: minX, y: midY, kind: "edge" },
      { key: "e",  x: maxX, y: midY, kind: "edge" },
      { key: "sw", x: minX, y: maxY, kind: "corner" },
      { key: "s",  x: midX, y: maxY, kind: "edge" },
      { key: "se", x: maxX, y: maxY, kind: "corner" },
    ];
  }

  function hitTestBoxHandle(shape, sx, sy) {
    if (shape.tool === "table" && shape._tableHandles) {
      for (const h of shape._tableHandles) {
        if (Math.hypot(sx - h.x, sy - h.y) <= hitRadius(10)) return h;
      }
      return null;
    }
    if (!BOX_HANDLE_TOOLS.has(shape.tool)) return null;
    for (const h of getBoxHandleDefs(shape)) {
      if (Math.hypot(sx - h.x, sy - h.y) <= hitRadius(10)) return h;
    }
    return null;
  }

  function hitTestTableCell(shape, sx, sy) {
    if (shape.tool !== "table" || !shape._tableCells) return null;
    for (const cell of shape._tableCells) {
      if (sx >= cell.x && sx <= cell.x + cell.w && sy >= cell.y && sy <= cell.y + cell.h) {
        return { r: cell.r, c: cell.c };
      }
    }
    return null;
  }

  const SINGLE_PT_MOVE_TOOLS = new Set(["text", "note", "comment", "pricelabel", "signpost", "flag", "table"]);

  const BOX_BOUNDS_TOOLS = new Set(["box", "ellipse", "measure", "daterange", "datepricerange", "gannbox", "gannfixed", "gannsquare"]);

  function getLongShortBounds(a, b, rrRatio, isLong) {
    const x = Math.min(a.x, b.x);
    const w = Math.max(Math.abs(b.x - a.x), 2);
    const riskPx = Math.max(Math.abs(b.y - a.y), 1);
    const tpPx = riskPx * (rrRatio || 1);
    const topY = isLong ? a.y - tpPx : a.y - riskPx;
    const botY = isLong ? a.y + riskPx : a.y + tpPx;
    return { x, w, riskPx, tpPx, topY, botY };
  }

  function getChannelGeometry(shape, a, b, c) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    let p2a, p2b;
    if (shape.tool === "channel" || shape.tool === "fibchannel") {
      const lineYAtC = Math.abs(dx) > 1 ? a.y + (dy * (c.x - a.x)) / dx : a.y;
      const dyOff = c.y - lineYAtC;
      p2a = { x: a.x, y: a.y + dyOff };
      p2b = { x: b.x, y: b.y + dyOff };
    } else {
      p2a = { x: a.x, y: c.y };
      p2b = { x: b.x, y: shape.tool === "flatchannel" ? c.y : c.y - dy };
    }
    const m1 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const m2 = { x: (p2a.x + p2b.x) / 2, y: (p2a.y + p2b.y) / 2 };
    return { p2a, p2b, m1, m2 };
  }

  // Line segments as actually drawn (including extendLeft / extendRight), so hit-testing
  // matches what the user sees on screen.
  function getChannelDrawSegments(shape, a, b, c) {
    const { p2a, p2b } = getChannelGeometry(shape, a, b, c);
    const ext = (p, q) => {
      const dx = q.x - p.x, dy = q.y - p.y;
      const k = 4000 / (Math.hypot(dx, dy) || 1);
      return [
        shape.extendLeft ? { x: p.x - dx * k, y: p.y - dy * k } : p,
        shape.extendRight ? { x: q.x + dx * k, y: q.y + dy * k } : q,
      ];
    };
    const [l1a, l1b] = ext(a, b);
    const [l2a, l2b] = ext(p2a, p2b);
    return { l1a, l1b, l2a, l2b, p2a, p2b };
  }

  // Vertical offset between the two lines of a parallel channel (screen px).
  function getChannelOffset(shape, a, b, c) {
    return getChannelGeometry(shape, a, b, c).p2a.y - a.y;
  }

  // ---- Geometry helpers shared by the "hit what you see" tests below ----
  const HIT_TOL = 8;
  function distToPolyline(sx, sy, poly) {
    let best = Infinity;
    for (let i = 0; i < poly.length - 1; i++) {
      const d = distToSegment(sx, sy, poly[i].x, poly[i].y, poly[i + 1].x, poly[i + 1].y);
      if (d < best) best = d;
    }
    return best;
  }
  function pointInPolygon(sx, sy, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
      if ((yi > sy) !== (yj > sy) && sx < ((xj - xi) * (sy - yi)) / (yj - yi || 1e-9) + xi) inside = !inside;
    }
    return inside;
  }
  function sampleQuad(p0, p1, p2, n = 32) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      out.push({ x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x, y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y });
    }
    return out;
  }
  function sampleCubic(p0, p1, p2, p3, n = 40) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      out.push({
        x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
        y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
      });
    }
    return out;
  }
  function nearRay(sx, sy, o, dx, dy) {
    const k = 4000 / (Math.hypot(dx, dy) || 1);
    return distToSegment(sx, sy, o.x, o.y, o.x + dx * k, o.y + dy * k) < HIT_TOL;
  }
  function angleWithin(ang, a1, sweep) {
    let d = Math.atan2(Math.sin(ang - a1), Math.cos(ang - a1));
    if (sweep < 0) { d = -d; sweep = -sweep; }
    return d >= -0.02 && d <= sweep + 0.02;
  }
  const FIB_TIME_STEPS = [0, 1, 2, 3, 5, 8, 13, 21];
  const FIB_TIME_EXT_LEVELS = [0, 0.382, 0.618, 1, 1.382, 1.618, 2, 2.382, 2.618, 3];
  const FIB_FAN_LEVELS = [0, 0.25, 0.382, 0.5, 0.618, 0.75, 1];
  const FIB_CIRCLE_LEVELS = [0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618];
  const GANN_FAN_RATIOS = [8, 4, 3, 2, 1, 0.5, 1 / 3, 0.25, 0.125];

  // Hit-test that mirrors what render.js actually draws. Returns true/false when the tool is
  // handled here, or null to fall through to the generic tests.
  function hitTestDrawnGeometry(shape, pts, a, b, sx, sy) {
    const fillOn = shape.showFill !== false && (shape.fillOpacity ?? state.config.fillOpacity) > 0;
    switch (shape.tool) {
      case "circle": {
        const r = Math.hypot(b.x - a.x, b.y - a.y);
        const d = Math.hypot(sx - a.x, sy - a.y);
        return Math.abs(d - r) < HIT_TOL || (fillOn && d <= r);
      }
      case "triangle": {
        const c = pts[2] || { x: a.x, y: b.y };
        const poly = [a, b, c, a];
        return distToPolyline(sx, sy, poly) < HIT_TOL || (fillOn && pointInPolygon(sx, sy, poly));
      }
      case "rotatedrect": {
        const c = pts[2] || { x: a.x, y: a.y + 40 };
        const dx = b.x - a.x, dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        const h = (c.x - a.x) * nx + (c.y - a.y) * ny;
        const poly = [a, b, { x: b.x + nx * h, y: b.y + ny * h }, { x: a.x + nx * h, y: a.y + ny * h }, a];
        return distToPolyline(sx, sy, poly) < HIT_TOL || (fillOn && pointInPolygon(sx, sy, poly));
      }
      case "arc": {
        const c = pts[2] || { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 30 };
        const cp = { x: 2 * c.x - (a.x + b.x) / 2, y: 2 * c.y - (a.y + b.y) / 2 };
        const poly = sampleQuad(a, cp, b);
        return distToPolyline(sx, sy, poly) < HIT_TOL || (fillOn && pointInPolygon(sx, sy, poly));
      }
      case "curve": {
        const cp = pts[1] || a;
        const end = pts[2] || cp;
        return distToPolyline(sx, sy, sampleQuad(a, cp, end)) < HIT_TOL;
      }
      case "doublecurve": {
        const cp1 = pts[1] || a, cp2 = pts[2] || cp1, end = pts[3] || cp2;
        return distToPolyline(sx, sy, sampleCubic(a, cp1, cp2, end)) < HIT_TOL;
      }
      case "trendangle": {
        if (distToSegment(sx, sy, a.x, a.y, b.x, b.y) < HIT_TOL) return true;
        const dx = b.x - a.x;
        if (Math.abs(sy - a.y) < HIT_TOL && sx >= a.x - 4 && sx <= a.x + Math.max(40, Math.abs(dx) * 0.5) + 4) return true;
        return Math.abs(Math.hypot(sx - a.x, sy - a.y) - 24) < 5;
      }
      case "fibtime": {
        const dx = b.x - a.x;
        return FIB_TIME_STEPS.some((f) => Math.abs(sx - (a.x + dx * f)) < HIT_TOL);
      }
      case "cyclic": {
        const step = Math.max(10, Math.abs(b.x - a.x));
        if (sx < a.x - HIT_TOL) return false;
        const k = Math.round((sx - a.x) / step);
        return Math.abs(sx - (a.x + k * step)) < HIT_TOL;
      }
      case "fibtimeext": {
        const c = pts[2] || b;
        const dx = b.x - a.x;
        if (distToSegment(sx, sy, a.x, a.y, b.x, b.y) < HIT_TOL) return true;
        return FIB_TIME_EXT_LEVELS.some((l) => Math.abs(sx - (c.x + dx * l)) < HIT_TOL);
      }
      case "timecycles": {
        const step = Math.max(Math.abs(b.x - a.x), 12);
        const r = step / 2;
        const startX = Math.min(a.x, b.x) % step;
        if (sy > a.y + HIT_TOL) return false;
        const k = Math.floor((sx - startX) / step);
        for (const kk of [k - 1, k, k + 1]) {
          const cx = startX + kk * step + r;
          if (Math.abs(Math.hypot(sx - cx, sy - a.y) - r) < HIT_TOL) return true;
        }
        return false;
      }
      case "sineline": {
        const period = Math.max(Math.abs(b.x - a.x) * 2, 24);
        const amp = (b.y - a.y) / 2;
        const midY = (a.y + b.y) / 2;
        const poly = [];
        for (let x = sx - 24; x <= sx + 24; x += 2) {
          poly.push({ x, y: midY - amp * Math.sin(((x - a.x) / period) * Math.PI * 2 - Math.PI / 2) });
        }
        return distToPolyline(sx, sy, poly) < HIT_TOL;
      }
      case "fibspiral": {
        const baseR = Math.max(8, Math.hypot(b.x - a.x, b.y - a.y));
        const baseAng = Math.atan2(b.y - a.y, b.x - a.x);
        const phi = 1.61803398875;
        const bCoef = Math.log(phi) / (Math.PI / 2);
        const poly = [];
        for (let i = 0; i <= 140; i++) {
          const theta = (i / 140) * Math.PI * 3.5;
          const r = (baseR / phi) * Math.exp(bCoef * theta);
          if (r > 2400) break;
          poly.push({ x: a.x + r * Math.cos(baseAng + theta), y: a.y + r * Math.sin(baseAng + theta) });
        }
        return distToPolyline(sx, sy, poly) < HIT_TOL;
      }
      case "fibarcs":
      case "fibcircles": {
        // Only the rings (and the dashed trend line) are clickable, not the whole disc.
        if (distToSegment(sx, sy, a.x, a.y, b.x, b.y) < HIT_TOL) return true;
        const rad = Math.hypot(b.x - a.x, b.y - a.y);
        const isArc = shape.tool === "fibarcs";
        const center = isArc ? b : a;
        if (isArc && (b.y >= a.y ? sy > center.y + HIT_TOL : sy < center.y - HIT_TOL)) return false;
        const d = Math.hypot(sx - center.x, sy - center.y);
        return FIB_CIRCLE_LEVELS.some((l) => Math.abs(d - Math.max(2, rad * l)) < HIT_TOL);
      }
      case "ellipse": {
        const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        const rx = Math.max(4, Math.abs(b.x - a.x) / 2);
        const ry = Math.max(4, Math.abs(b.y - a.y) / 2);
        const nd = Math.hypot((sx - cx) / rx, (sy - cy) / ry);
        return Math.abs(nd - 1) * Math.min(rx, ry) < HIT_TOL || (fillOn && nd <= 1);
      }
      case "fibwedge": {
        const c = pts[2] || { x: b.x, y: a.y + 60 };
        const ang1 = Math.atan2(b.y - a.y, b.x - a.x);
        const ang2 = Math.atan2(c.y - a.y, c.x - a.x);
        const r = Math.max(20, Math.hypot(b.x - a.x, b.y - a.y), Math.hypot(c.x - a.x, c.y - a.y));
        const sweep = Math.atan2(Math.sin(ang2 - ang1), Math.cos(ang2 - ang1));
        const d = Math.hypot(sx - a.x, sy - a.y);
        const ang = Math.atan2(sy - a.y, sx - a.x);
        if (d <= r + HIT_TOL && angleWithin(ang, ang1, sweep)) return true; // filled sector
        const e1 = { x: a.x + Math.cos(ang1) * r, y: a.y + Math.sin(ang1) * r };
        const e2 = { x: a.x + Math.cos(ang2) * r, y: a.y + Math.sin(ang2) * r };
        return distToSegment(sx, sy, a.x, a.y, e1.x, e1.y) < HIT_TOL || distToSegment(sx, sy, a.x, a.y, e2.x, e2.y) < HIT_TOL;
      }
      case "fibfan": {
        const dx = b.x - a.x, dy = b.y - a.y;
        const inBox = sx >= Math.min(a.x, b.x) - HIT_TOL && sx <= Math.max(a.x, b.x) + HIT_TOL && sy >= Math.min(a.y, b.y) - HIT_TOL && sy <= Math.max(a.y, b.y) + HIT_TOL;
        if (inBox) return true;
        for (const l of FIB_FAN_LEVELS) {
          if (l <= 0) continue;
          if (nearRay(sx, sy, a, dx, dy * l) || nearRay(sx, sy, a, dx * l, dy)) return true;
        }
        return false;
      }
      case "gannfan": {
        const dx = b.x - a.x, dy = b.y - a.y;
        return GANN_FAN_RATIOS.some((r) => nearRay(sx, sy, a, dx, dy * r));
      }
      default:
        return null;
    }
  }

  const FIBEXT_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 1, 1.618, 2.618];

  // Fib retracement geometry, mirroring drawFiboShape(): level 0 sits on point B, level 1 on point A.
  function getFiboGeometry(shape, a, b) {
    const lvls = (shape.fibLevels || state.config.fibLevels || [0, 1]).slice().sort((m, n) => m - n);
    const xa = Math.min(a.x, b.x);
    const xb = Math.max(a.x, b.x);
    const x1 = shape.extendLeft ? 0 : xa;
    const x2 = shape.extendRight ? chartRect.width : xb;
    const yStart = shape.fibReverse ? a.y : b.y;
    const yEnd = shape.fibReverse ? b.y : a.y;
    const levels = lvls.map((l) => ({ l, y: yStart + l * (yEnd - yStart) }));
    const ys = levels.length ? levels.map((lv) => lv.y) : [a.y, b.y];
    return { xa, xb, x1, x2, levels, yMin: Math.min(...ys), yMax: Math.max(...ys) };
  }

  function hitTestPoint(shape, sx, sy) {
    if (SINGLE_PT_MOVE_TOOLS.has(shape.tool)) return -1;
    if (shape.tool === "regression" && shape._regHandles) {
      for (let i = 0; i < shape._regHandles.length; i++) {
        const hp = shape._regHandles[i];
        if (Math.hypot(sx - hp.x, sy - hp.y) <= hitRadius(12)) return i;
      }
      return -1;
    }
    if (shape.tool === "sector" && shape._sectorHandles) {
      for (let i = 0; i < shape._sectorHandles.length; i++) {
        const hp = shape._sectorHandles[i];
        if (Math.hypot(sx - hp.x, sy - hp.y) <= hitRadius(12)) return i;
      }
      return -1;
    }
    const pts = toShapeScreenPts(shape);
    const ptR = hitRadius(10);
    if (["channel", "flatchannel", "disjointchannel", "fibchannel"].includes(shape.tool) && pts.length >= 3) {
      const a = pts[0], b = pts[1], c = pts[2];
      const { p2a, p2b, m1, m2 } = getChannelGeometry(shape, a, b, c);
      if (shape.tool === "channel" || shape.tool === "fibchannel") {
        if (Math.hypot(sx - m1.x, sy - m1.y) <= ptR) return "m1";
        if (Math.hypot(sx - m2.x, sy - m2.y) <= ptR) return "m2";
      }
      if (Math.hypot(sx - a.x, sy - a.y) <= ptR) return 0;
      if (Math.hypot(sx - b.x, sy - b.y) <= ptR) return 1;
      if (Math.hypot(sx - p2a.x, sy - p2a.y) <= ptR) return "p2a";
      if (Math.hypot(sx - p2b.x, sy - p2b.y) <= ptR) return "p2b";
      return -1;
    }
    if (shape.tool === "long" || shape.tool === "short") {
      const a = pts[0];
      const b = pts[1] || a;
      const { x, w, riskPx, tpPx } = getLongShortBounds(a, b, shape.rrRatio, shape.tool === "long");
      const isLong = shape.tool === "long";
      const tpY = isLong ? a.y - tpPx : a.y + tpPx;
      const slY = isLong ? a.y + riskPx : a.y - riskPx;
      const candidates = [
        { key: 0, hx: a.x, hy: a.y },
        { key: "sl", hx: a.x, hy: slY },
        { key: "tp", hx: a.x, hy: tpY },
        { key: "lsWidth", hx: x + w, hy: a.y },
      ];
      let bestKey = -1;
      let bestDist = ptR;
      for (const c of candidates) {
        const d = Math.hypot(sx - c.hx, sy - c.hy);
        if (d <= bestDist) {
          bestDist = d;
          bestKey = c.key;
        }
      }
      return bestKey;
    }
    for (let i = 0; i < pts.length; i++) {
      if (Math.hypot(sx - pts[i].x, sy - pts[i].y) <= ptR) return i;
    }
    return -1;
  }

  function hitTest(shape, sx, sy) {
    const pts = toShapeScreenPts(shape);
    if (!pts.length) return false;
    const a = pts[0];
    const b = pts[1] || a;
    if (shape.tool === "regression" && shape._regBounds) {
      const rb = shape._regBounds;
      return sx >= rb.minX - 6 && sx <= rb.maxX + 6 && sy >= rb.minY - 6 && sy <= rb.maxY + 6;
    }
    if (shape.tool === "fibo") {
      const g = getFiboGeometry(shape, a, b);
      if (shape.showFibTrendline !== false && distToSegment(sx, sy, a.x, a.y, b.x, b.y) < 8) return true;
      for (const lv of g.levels) {
        if (Math.abs(sy - lv.y) < 6 && sx >= g.x1 - 6 && sx <= g.x2 + 6) return true;
      }
      // Body (background between the outermost levels) is grabbable within the anchor span.
      if (shape.showFill !== false && sx >= g.xa - 6 && sx <= g.xb + 6 && sy >= g.yMin - 6 && sy <= g.yMax + 6) return true;
      return Math.hypot(sx - a.x, sy - a.y) < 10 || Math.hypot(sx - b.x, sy - b.y) < 10;
    }
    if (shape.tool === "fibext" && pts.length >= 3) {
      const c = pts[2];
      const span = b.y - a.y;
      const x2 = Math.max(a.x, b.x, c.x, c.x + 120);
      for (const l of FIBEXT_LEVELS) {
        const ly = c.y + l * span;
        if (Math.abs(sy - ly) < 6 && sx >= c.x - 6 && sx <= x2 + 6) return true;
      }
    }
    const drawnHit = hitTestDrawnGeometry(shape, pts, a, b, sx, sy);
    if (drawnHit === true) return true;
    if (drawnHit === false) {
      // Circle / triangle can carry text: keep it clickable.
      if ((shape.tool === "circle" || shape.tool === "triangle" || shape.tool === "ellipse") && (shape.text || shape.id === state.hoverId || shape.id === state.selectedId)) {
        return hitTestShapeText(shape, sx, sy);
      }
      return false;
    }
    if (BOX_BOUNDS_TOOLS.has(shape.tool)) {
      const minX = Math.min(a.x, b.x) - 6;
      const maxX = Math.max(a.x, b.x) + 6;
      const minY = Math.min(a.y, b.y) - 6;
      const maxY = Math.max(a.y, b.y) + 6;
      return sx >= minX && sx <= maxX && sy >= minY && sy <= maxY;
    }
    if (shape.tool === "long" || shape.tool === "short") {
      const ls = getLongShortBounds(a, b, shape.rrRatio, shape.tool === "long");
      return sx >= ls.x - 6 && sx <= ls.x + ls.w + 6 && sy >= ls.topY - 6 && sy <= ls.botY + 6;
    }
    if (shape.tool === "hline") return Math.abs(sy - a.y) < 8;
    if (shape.tool === "hray") return Math.abs(sy - a.y) < 8 && sx >= a.x - 6;
    if (shape.tool === "vline" || shape.tool === "fibtime" || shape.tool === "cyclic" || shape.tool === "fibtimeext") return Math.abs(sx - a.x) < 10 || Math.abs(sx - b.x) < 10;
    if (shape.tool === "anchoredvwap" || shape.tool === "anchoredvp") return Math.hypot(sx - a.x, sy - a.y) < 18 || (sx >= a.x - 6 && Math.abs(sy - a.y) < 36);
    if (shape.tool === "sector") {
      const c = pts[2] || { x: b.x, y: b.y + 40 };
      const r = Math.max(12, Math.hypot(b.x - a.x, b.y - a.y));
      const d = Math.hypot(sx - a.x, sy - a.y);
      if (d > r + 8) return false;
      if (d <= 10) return true;
      const ang1 = Math.atan2(b.y - a.y, b.x - a.x);
      const ang2 = Math.atan2(c.y - a.y, c.x - a.x);
      const sweep = Math.atan2(Math.sin(ang2 - ang1), Math.cos(ang2 - ang1));
      const angP = Math.atan2(sy - a.y, sx - a.x);
      const rel = Math.atan2(Math.sin(angP - ang1), Math.cos(angP - ang1));
      if (sweep >= 0) return rel >= -0.08 && rel <= sweep + 0.08;
      return rel <= 0.08 && rel >= sweep - 0.08;
    }
    if (shape.tool === "ghostfeed") {
      for (let i = 0; i < pts.length - 1; i++) {
        if (distToSegment(sx, sy, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y) < 26) return true;
      }
      return Math.hypot(sx - a.x, sy - a.y) < 18;
    }
    if (shape.tool === "barspattern" && shape._bpBounds) {
      const bb = shape._bpBounds;
      return sx >= bb.minX - 10 && sx <= bb.maxX + 10 && sy >= bb.minY - 10 && sy <= bb.maxY + 10;
    }
    if (shape.tool === "forecast") {
      const kappa = 0.5522847498;
      const cp1 = { x: a.x + (b.x - a.x) * kappa, y: a.y };
      const cp2 = { x: b.x, y: b.y + (a.y - b.y) * kappa };
      let px = a.x, py = a.y;
      for (let t = 1; t <= 16; t++) {
        const u = t / 16;
        const m = 1 - u;
        const nx = m * m * m * a.x + 3 * m * m * u * cp1.x + 3 * m * u * u * cp2.x + u * u * u * b.x;
        const ny = m * m * m * a.y + 3 * m * m * u * cp1.y + 3 * m * u * u * cp2.y + u * u * u * b.y;
        if (distToSegment(sx, sy, px, py, nx, ny) < 12) return true;
        px = nx;
        py = ny;
      }
      return (Math.abs(sx - a.x) < 70 && sy >= a.y - 44 && sy <= a.y + 10) || (Math.abs(sx - b.x) < 95 && sy >= b.y - 10 && sy <= b.y + 72);
    }
    if (shape.tool === "frvp") {
      const minX = Math.min(a.x, b.x) - 8, maxX = Math.max(a.x, b.x) + 8;
      const minY = Math.min(a.y, b.y) - 8, maxY = Math.max(a.y, b.y) + 8;
      return sx >= minX && sx <= maxX && sy >= minY && sy <= maxY;
    }
    if (shape.tool === "fibspiral" || shape.tool === "fibwedge" || shape.tool === "barspattern") {
      const c = pts[2] || b;
      const minX = Math.min(a.x, b.x, c.x) - 16, maxX = Math.max(a.x, b.x, c.x) + 16;
      const minY = Math.min(a.y, b.y, c.y) - 16, maxY = Math.max(a.y, b.y, c.y) + 16;
      return sx >= minX && sx <= maxX && sy >= minY && sy <= maxY;
    }
    if (shape.tool === "cross") return Math.abs(sx - a.x) < 8 || Math.abs(sy - a.y) < 8;
    if (["text", "textnote", "pricenote", "note", "table", "callout", "comment", "pricelabel", "signpost", "flag"].includes(shape.tool)) {
      if (shape._hitRects) {
        for (const r of shape._hitRects) {
          if (sx >= r.x - 6 && sx <= r.x + r.w + 6 && sy >= r.y - 6 && sy <= r.y + r.h + 6) return true;
        }
      }
      if (["textnote", "pricenote", "callout"].includes(shape.tool) && pts.length >= 2) {
        if (distToSegment(sx, sy, a.x, a.y, b.x, b.y) < 10) return true;
      }
      return Math.hypot(sx - a.x, sy - a.y) < 24;
    }
    if (["arrowup", "arrowdown"].includes(shape.tool)) return Math.hypot(sx - a.x, sy - a.y) < 32;
    if (["channel", "flatchannel", "disjointchannel", "fibchannel"].includes(shape.tool)) {
      const c = pts[2] || { x: b.x, y: a.y + 50 };
      const { l1a, l1b, l2a, l2b, p2a, p2b } = getChannelDrawSegments(shape, a, b, c);
      if (distToSegment(sx, sy, l1a.x, l1a.y, l1b.x, l1b.y) < 8 || distToSegment(sx, sy, l2a.x, l2a.y, l2b.x, l2b.y) < 8) return true;
      // Inside the channel band itself (not its bounding box).
      const band = [a, b, p2b, p2a, a];
      return pointInPolygon(sx, sy, band) || distToPolyline(sx, sy, band) < HIT_TOL;
    }
    if (["fibfan", "fibarcs", "fibcircles", "sineline", "timecycles"].includes(shape.tool)) {
      if (shape.tool === "fibarcs" || shape.tool === "fibcircles") {
        const r = Math.hypot(b.x - a.x, b.y - a.y);
        const center = shape.tool === "fibarcs" ? b : a;
        return Math.hypot(sx - center.x, sy - center.y) <= r * 1.65 + 8;
      }
      if (shape.tool === "timecycles") return Math.abs(sy - a.y) < 40;
      const minX = Math.min(a.x, b.x) - 10, maxX = Math.max(a.x, b.x) + 10;
      const minY = Math.min(a.y, b.y) - 10, maxY = Math.max(a.y, b.y) + 10;
      return sx >= minX && sx <= maxX && sy >= minY && sy <= maxY;
    }
    if (shape.tool === "pitchfan") {
      const c = pts[2] || { x: b.x, y: b.y + 40 };
      for (const f of [0, 0.5, 1]) {
        const tx = b.x + (c.x - b.x) * f, ty = b.y + (c.y - b.y) * f;
        const rdx = tx - a.x, rdy = ty - a.y;
        const rk = 4000 / (Math.hypot(rdx, rdy) || 1);
        if (distToSegment(sx, sy, a.x, a.y, a.x + rdx * rk, a.y + rdy * rk) < 8) return true;
      }
      return distToSegment(sx, sy, b.x, b.y, c.x, c.y) < 8;
    }
    if (shape.tool === "regression") {
      const minX = Math.min(a.x, b.x) - 6, maxX = Math.max(a.x, b.x) + 6;
      const minY = Math.min(a.y, b.y) - 40, maxY = Math.max(a.y, b.y) + 40;
      return sx >= minX && sx <= maxX && sy >= minY && sy <= maxY;
    }
    if (["pitchfork", "schiff", "modschiff", "inside"].includes(shape.tool)) {
      const c = pts[2] || { x: b.x, y: b.y + 40 };
      let origin = a, tine1 = b, tine2 = c, mid = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 };
      if (shape.tool === "schiff") origin = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      else if (shape.tool === "modschiff") origin = { x: a.x, y: (a.y + b.y) / 2 };
      else if (shape.tool === "inside") {
        origin = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        tine1 = a; tine2 = b; mid = c;
      }
      const dx = mid.x - origin.x, dy = mid.y - origin.y;
      const k = 4000 / (Math.hypot(dx, dy) || 1);
      if (distToSegment(sx, sy, tine1.x, tine1.y, tine2.x, tine2.y) < 8) return true;
      if (distToSegment(sx, sy, origin.x, origin.y, mid.x + dx * k, mid.y + dy * k) < 8) return true;
      if (distToSegment(sx, sy, tine1.x, tine1.y, tine1.x + dx * k, tine1.y + dy * k) < 8) return true;
      if (distToSegment(sx, sy, tine2.x, tine2.y, tine2.x + dx * k, tine2.y + dy * k) < 8) return true;
      return false;
    }
    if (shape.tool === "ray" || shape.tool === "ext") {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const k = 4000 / len;
      const p1 = shape.tool === "ext" ? { x: a.x - dx * k, y: a.y - dy * k } : a;
      const p2 = { x: b.x + dx * k, y: b.y + dy * k };
      return distToSegment(sx, sy, p1.x, p1.y, p2.x, p2.y) < 8;
    }
    for (let i = 0; i < pts.length - 1; i++) {
      if (distToSegment(sx, sy, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y) < 8) return true;
    }
    if (["trend", "infoline", "box", "circle", "ellipse", "triangle", "channel", "hline", "hray", "vline"].includes(shape.tool)) {
      if ((shape.text || shape.id === state.hoverId || shape.id === state.selectedId) && hitTestShapeText(shape, sx, sy)) {
        return true;
      }
    }
    return false;
  }

  function shapeIntersectsBox(shape, minX, maxX, minY, maxY) {
    const pts = toShapeScreenPts(shape);
    if (!pts.length) return false;
    const a = pts[0];
    const b = pts[1] || a;
    if (shape.tool === "hline") return a.y >= minY && a.y <= maxY;
    if (shape.tool === "hray") return a.y >= minY && a.y <= maxY && maxX >= a.x;
    if (shape.tool === "vline") return a.x >= minX && a.x <= maxX;
    if (shape.tool === "cross") return (a.x >= minX && a.x <= maxX) || (a.y >= minY && a.y <= maxY);
    if (shape.tool === "regression" && shape._regBounds) {
      const rb = shape._regBounds;
      return rb.maxX >= minX && rb.minX <= maxX && rb.maxY >= minY && rb.minY <= maxY;
    }
    if (shape.tool === "fibo") {
      const g = getFiboGeometry(shape, a, b);
      return g.xb >= minX && g.xa <= maxX && g.yMax >= minY && g.yMin <= maxY;
    }
    if (shape.tool === "circle") {
      const r = Math.hypot(b.x - a.x, b.y - a.y);
      return a.x + r >= minX && a.x - r <= maxX && a.y + r >= minY && a.y - r <= maxY;
    }
    if (BOX_BOUNDS_TOOLS.has(shape.tool)) {
      const sx1 = Math.min(a.x, b.x), sx2 = Math.max(a.x, b.x);
      const sy1 = Math.min(a.y, b.y), sy2 = Math.max(a.y, b.y);
      return sx2 >= minX && sx1 <= maxX && sy2 >= minY && sy1 <= maxY;
    }
    if (shape.tool === "long" || shape.tool === "short") {
      const ls = getLongShortBounds(a, b, shape.rrRatio, shape.tool === "long");
      return ls.x + ls.w >= minX && ls.x <= maxX && ls.botY >= minY && ls.topY <= maxY;
    }
    if (shape._hitRects && shape._hitRects.length) {
      for (const r of shape._hitRects) {
        if (r.x + r.w >= minX && r.x <= maxX && r.y + r.h >= minY && r.y <= maxY) return true;
      }
    }
    for (const p of pts) {
      if (p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY) return true;
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const p1 = pts[i], p2 = pts[i + 1];
      for (let k = 1; k <= 10; k++) {
        const t = k / 11;
        const sx = p1.x + (p2.x - p1.x) * t;
        const sy = p1.y + (p2.y - p1.y) * t;
        if (sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) return true;
      }
    }
    return false;
  }

  function drawArrowHead(x1, y1, x2, y2, col) {
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const len = 10;
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - len * Math.cos(ang - Math.PI / 6), y2 - len * Math.sin(ang - Math.PI / 6));
    ctx.lineTo(x2 - len * Math.cos(ang + Math.PI / 6), y2 - len * Math.sin(ang + Math.PI / 6));
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  }

  function getShapeTextLayout(shape, cx, cy, angleRad = 0, pStart = null, pEnd = null, showPlaceholder = false) {
    const raw = shape.text || (showPlaceholder ? "+ Add text" : "");
    if (!raw) return null;
    const hAlign = shape.textAlign || "center";
    const vAlign = shape.textVAlign || "top";
    let tx = cx, ty = cy;
    if (pStart && pEnd) {
      const leftPt = pStart.x <= pEnd.x ? pStart : pEnd;
      const rightPt = pStart.x <= pEnd.x ? pEnd : pStart;
      const segDx = rightPt.x - leftPt.x;
      const segDy = rightPt.y - leftPt.y;
      const segLen = Math.hypot(segDx, segDy);
      const t = segLen > 1 ? Math.min(0.25, 10 / segLen) : 0;
      if (hAlign === "left") { tx = leftPt.x + segDx * t; ty = leftPt.y + segDy * t; }
      else if (hAlign === "right") { tx = rightPt.x - segDx * t; ty = rightPt.y - segDy * t; }
      else { tx = (leftPt.x + rightPt.x) / 2; ty = (leftPt.y + rightPt.y) / 2; }
    }
    let rot = angleRad || 0;
    if (rot > Math.PI / 2 || rot < -Math.PI / 2) rot += Math.PI;
    const fSize = shape.fontSize || 14;
    const font = `${shape.italicText ? "italic " : ""}${shape.boldText ? "bold " : ""}${fSize}px ${UI_FONT_STACK}`;
    ctx.save();
    ctx.font = font;
    const lines = String(raw).split("\n");
    const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width), 4);
    ctx.restore();
    const lh = fSize * 1.25;
    const totalH = lines.length * lh;
    const yOff = vAlign === "bottom" ? 6 : vAlign === "middle" ? 0 : -6;
    const boxLeft = hAlign === "left" ? 0 : hAlign === "right" ? -maxW : -maxW / 2;
    const boxTop = vAlign === "bottom" ? yOff : vAlign === "middle" ? -totalH / 2 : yOff - totalH;
    return { raw, isPlaceholder: !shape.text, hAlign, vAlign, tx, ty, rot, fSize, font, lines, lh, yOff, boxLeft, boxTop, maxW, totalH };
  }

  function strokeLineWithTextGap(shape, x1, y1, x2, y2, cx, cy, angleRad, pStart, pEnd, showPlaceholder) {
    const lay = getShapeTextLayout(shape, cx, cy, angleRad, pStart, pEnd, showPlaceholder);
    ctx.save();
    if (lay && lay.vAlign === "middle") {
      ctx.beginPath();
      ctx.rect(-5000, -5000, 10000 + chartRect.width, 10000 + chartRect.height);
      const padX = 4, padY = 3;
      const cos = Math.cos(lay.rot), sin = Math.sin(lay.rot);
      const corners = [
        [lay.boxLeft - padX, lay.boxTop - padY],
        [lay.boxLeft + lay.maxW + padX, lay.boxTop - padY],
        [lay.boxLeft + lay.maxW + padX, lay.boxTop + lay.totalH + padY],
        [lay.boxLeft - padX, lay.boxTop + lay.totalH + padY],
      ].map(([lx, ly]) => [lay.tx + lx * cos - ly * sin, lay.ty + lx * sin + ly * cos]);
      ctx.moveTo(corners[0][0], corners[0][1]);
      for (let i = 1; i < 4; i++) ctx.lineTo(corners[i][0], corners[i][1]);
      ctx.closePath();
      ctx.clip("evenodd");
    }
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
    if (lay) drawShapeTextLayout(shape, lay);
  }

  function drawShapeTextLayout(shape, lay) {
    const textCol = shape.textColor || (state.toolPresets[shape.tool] && state.toolPresets[shape.tool].textColor) || state.config.textColor || "#d1d4dc";
    shape._textEditRect = {
      x: lay.tx + lay.boxLeft,
      y: lay.ty + lay.boxTop,
      w: lay.maxW,
      h: lay.totalH,
      tx: lay.tx,
      ty: lay.ty,
      rot: lay.rot || 0,
      boxLeft: lay.boxLeft,
      boxTop: lay.boxTop,
      align: lay.hAlign,
      vAlign: lay.vAlign,
      font: lay.font,
      fSize: lay.fSize,
      lh: lay.lh,
      color: textCol,
    };
    if (shape._editingText) return;
    ctx.save();
    ctx.translate(lay.tx, lay.ty);
    if (lay.rot) ctx.rotate(lay.rot);
    ctx.setLineDash([]);
    ctx.globalAlpha = lay.isPlaceholder ? 0.78 : 1;
    ctx.font = lay.font;
    ctx.fillStyle = textCol;
    ctx.textAlign = lay.hAlign;
    ctx.textBaseline = lay.vAlign === "bottom" ? "top" : lay.vAlign === "middle" ? "middle" : "bottom";
    lay.lines.forEach((line, i) => {
      const dy = lay.vAlign === "bottom" ? lay.yOff + i * lay.lh : lay.vAlign === "middle" ? (i - (lay.lines.length - 1) / 2) * lay.lh : lay.yOff - (lay.lines.length - 1 - i) * lay.lh;
      ctx.fillText(line, 0, dy);
    });
    ctx.restore();
  }

  function drawShapeText(shape, cx, cy, angleRad = 0, pStart = null, pEnd = null, showPlaceholder = false) {
    const lay = getShapeTextLayout(shape, cx, cy, angleRad, pStart, pEnd, showPlaceholder);
    if (lay) drawShapeTextLayout(shape, lay);
  }

  function hitTestShapeText(shape, sx, sy) {
    const pts = toShapeScreenPts(shape);
    if (!pts.length) return false;
    if (["text", "textnote", "pricenote", "note", "callout", "comment", "signpost"].includes(shape.tool)) {
      return hitTest(shape, sx, sy);
    }
    const a = pts[0];
    const b = pts[1] || a;
    let lay = null;
    if (shape.tool === "trend" || shape.tool === "infoline") {
      lay = getShapeTextLayout(shape, (a.x + b.x) / 2, (a.y + b.y) / 2, Math.atan2(b.y - a.y, b.x - a.x), a, b, true);
    } else if (shape.tool === "hline") {
      lay = getShapeTextLayout(shape, chartRect.width * 0.5, a.y, 0, { x: 0, y: a.y }, { x: chartRect.width, y: a.y }, true);
    } else if (shape.tool === "hray") {
      lay = getShapeTextLayout(shape, Math.min(chartRect.width - 60, a.x + 80), a.y, 0, a, { x: chartRect.width, y: a.y }, true);
    } else if (shape.tool === "vline") {
      lay = getShapeTextLayout(shape, a.x, chartRect.height * 0.3, -Math.PI / 2, null, null, true);
    } else if (shape.tool === "box") {
      const x = shape.extendLeft ? 0 : Math.min(a.x, b.x);
      const right = shape.extendRight ? chartRect.width : Math.max(a.x, b.x);
      const y = Math.min(a.y, b.y);
      const w = right - x;
      const h = Math.abs(b.y - a.y);
      const hAlign = shape.textAlign || "center";
      const vAlign = shape.textVAlign || "middle";
      const boxShape = { ...shape, textAlign: hAlign, textVAlign: vAlign };
      if (vAlign === "middle") {
        lay = getShapeTextLayout(boxShape, x + w / 2, y + h / 2, 0, { x, y: y + h / 2 }, { x: right, y: y + h / 2 }, true);
      } else {
        const tx = hAlign === "left" ? x + 8 : hAlign === "right" ? right - 8 : x + w / 2;
        const ty = vAlign === "top" ? y : y + h;
        lay = getShapeTextLayout(boxShape, tx, ty, 0, null, null, true);
      }
    } else if (shape.tool === "circle") {
      lay = getShapeTextLayout(shape, a.x, a.y, 0, null, null, true);
    } else if (shape.tool === "ellipse") {
      lay = getShapeTextLayout(shape, (a.x + b.x) / 2, (a.y + b.y) / 2, 0, null, null, true);
    } else if (shape.tool === "triangle") {
      const c = pts[2] || { x: a.x, y: b.y };
      lay = getShapeTextLayout(shape, (a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, 0, null, null, true);
    } else if (["channel", "flatchannel", "disjointchannel"].includes(shape.tool)) {
      const c = pts[2] || { x: b.x, y: a.y + 50 };
      const { p2a, p2b } = getChannelGeometry(shape, a, b, c);
      const mLeft = { x: (a.x + p2a.x) / 2, y: (a.y + p2a.y) / 2 };
      const mRight = { x: (b.x + p2b.x) / 2, y: (b.y + p2b.y) / 2 };
      const cx = (a.x + b.x + p2a.x + p2b.x) / 4;
      const cy = (a.y + b.y + p2a.y + p2b.y) / 4;
      let rot = Math.atan2(mRight.y - mLeft.y, mRight.x - mLeft.x);
      if (rot > Math.PI / 2) rot -= Math.PI;
      else if (rot < -Math.PI / 2) rot += Math.PI;
      lay = getShapeTextLayout(shape, cx, cy, rot, mLeft, mRight, true);
    }
    if (!lay) return false;
    const dx = sx - lay.tx;
    const dy = sy - lay.ty;
    const cos = Math.cos(-lay.rot);
    const sin = Math.sin(-lay.rot);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    return lx >= lay.boxLeft - 14 && lx <= lay.boxLeft + lay.maxW + 14 && ly >= lay.boxTop - 10 && ly <= lay.boxTop + lay.totalH + 10;
  }

