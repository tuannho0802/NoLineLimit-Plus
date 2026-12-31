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

  function hitTestFibLevelText(shape, sx, sy) {
    if (shape.tool !== "fibo" || !shape._fibLevelTextRects) return null;
    for (const r of shape._fibLevelTextRects) {
      if (sx >= r.x && sx <= r.x + r.w && sy >= r.y && sy <= r.y + r.h) {
        return r;
      }
    }
    return null;
  }

  function hitTestFibLevelLine(shape, sx, sy) {
    if (shape.tool !== "fibo") return null;
    const textHit = hitTestFibLevelText(shape, sx, sy);
    if (textHit) return String(textHit.lvl);
    const pts = toShapeScreenPts(shape);
    if (pts.length < 2) return null;
    const a = pts[0], b = pts[1];
    const x1 = shape.extendLeft ? 0 : Math.min(a.x, b.x);
    const x2 = shape.extendRight ? chartRect.width : Math.max(a.x, b.x);
    if (sx < x1 - 6 || sx > x2 + 6) return null;
    const yStart = shape.fibReverse ? a.y : b.y;
    const yEnd = shape.fibReverse ? b.y : a.y;
    const lvls = shape.fibLevels || state.config.fibLevels;
    let bestLvl = null;
    let bestDist = 8;
    for (const l of lvls) {
      const y = yStart + l * (yEnd - yStart);
      const d = Math.abs(sy - y);
      if (d <= bestDist) {
        bestDist = d;
        bestLvl = String(l);
      }
    }
    return bestLvl;
  }

  const SINGLE_PT_MOVE_TOOLS = new Set(["text", "note", "comment", "pricelabel", "signpost", "flag", "table", "sessions", "autolevels", "autofvg"]);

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

  // Disjoint (mirrored) channel drag: the two corners at the opposite end stay put and both
  // lines pivot around them, so no other corner jumps. Screen coords in/out.
  function disjointChannelDrag(key, oa, ob, oc, x, y) {
    const p2aY = oc.y;
    const p2bY = oc.y - (ob.y - oa.y);
    if (key === 0) return { a: { x, y }, b: ob, c: { x, y: p2bY + ob.y - y } };
    if (key === 1) return { a: oa, b: { x, y }, c: oc };
    if (key === "p2a") {
      const slope2 = (p2bY - y) / ((ob.x - x) || 1e-6);
      return { a: { x, y: ob.y + slope2 * (ob.x - x) }, b: ob, c: { x, y } };
    }
    if (key === "p2b") {
      const slope2 = (y - p2aY) / ((x - oa.x) || 1e-6);
      return { a: oa, b: { x, y: oa.y - slope2 * (x - oa.x) }, c: oc };
    }
    return { a: oa, b: ob, c: oc };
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

  // Parallel channel, flat top/bottom and disjoint channel are grabbed only on their two lines
  // unless "Drag from inside" (channelDragInside) is on in the drawing's Style settings.
  // Drawings saved before the option existed have no value and get the new default (off).
  const CHANNEL_INSIDE_OPTION_TOOLS = new Set(["channel", "flatchannel", "disjointchannel"]);
  function channelDragsInside(shape) {
    if (!shape || !CHANNEL_INSIDE_OPTION_TOOLS.has(shape.tool)) return true;
    return shape.channelDragInside === true;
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
  // ---- Per-tool levels (shared by render, hit-test and the settings panel) ----
  // Each entry: [level, defaultColor|null]. null = use the shape's line color.
  // Users can toggle / edit / recolor levels: shape.fibLevels (active), shape.fibColors, shape.fibOneColor.
  const TOOL_LEVEL_DEFAULTS = {
    fibext: [[0, null], [0.236, null], [0.382, null], [0.5, null], [0.618, null], [1, null], [1.618, null], [2.618, null]],
    fibchannel: [[0, null], [0.236, null], [0.382, null], [0.5, null], [0.618, null], [0.786, null], [1, null]],
    fibfan: [[0, "#808080"], [0.25, "#FF9800"], [0.382, "#00bcd4"], [0.5, "#4caf50"], [0.618, "#089981"], [0.75, "#2962FF"], [1, "#808080"]],
    fibarcs: [[0.236, "#F23645"], [0.382, "#FF9800"], [0.5, "#089981"], [0.618, "#4caf50"], [0.786, "#00bcd4"], [1, "#808080"], [1.618, "#2962FF"]],
    fibcircles: [[0.236, "#F23645"], [0.382, "#FF9800"], [0.5, "#089981"], [0.618, "#4caf50"], [0.786, "#00bcd4"], [1, "#808080"], [1.618, "#2962FF"]],
    fibwedge: [[0.236, null], [0.382, null], [0.5, null], [0.618, null], [0.786, null], [1, null]],
    fibtimeext: [[0, "#808080"], [0.382, "#F23645"], [0.618, "#4caf50"], [1, "#089981"], [1.382, "#00bcd4"], [1.618, "#808080"], [2, "#2962FF"], [2.382, "#e91e63"], [2.618, "#9c27b0"], [3, "#673ab7"]],
    gannfan: [[0.125, null], [0.25, null], [1 / 3, null], [0.5, null], [1, null], [2, null], [3, null], [4, null], [8, null]],
  };
  // Extra values offered (unticked) in the settings grid.
  const TOOL_LEVEL_EXTRA_POOL = {
    fibext: [0.786, 1.272, 2, 3.618, 4.236],
    fibchannel: [1.272, 1.618, 2.618],
    fibfan: [0.786],
    fibarcs: [2.618],
    fibcircles: [2.618],
    fibwedge: [1.272, 1.618],
    fibtimeext: [4.236],
    gannfan: [],
  };
  function getShapeLevels(shape) {
    const defs = TOOL_LEVEL_DEFAULTS[shape.tool];
    if (!defs) return [];
    const defCol = new Map(defs.map((d) => [d[0], d[1]]));
    const active = Array.isArray(shape.fibLevels) ? shape.fibLevels : defs.map((d) => d[0]);
    return active
      .filter((l) => Number.isFinite(l))
      .slice()
      .sort((x, y) => x - y)
      .map((l) => {
        const custom = shape.fibColors && shape.fibColors[String(l)];
        return { l, color: shape.fibOneColor ? null : custom || defCol.get(l) || null };
      });
  }
  // Curve / Double Curve geometry.
  // New drawings (shape.curveV2): click A, click B, then the bend point(s) lie ON the curve,
  // like TradingView. Older drawings stored [A, control, B] and keep rendering unchanged.
  function getCurveGeometry(shape, pts) {
    const a = pts[0];
    if (!shape.curveV2) {
      const cp = pts[1] || a;
      return { p0: a, cp, p2: pts[2] || cp };
    }
    const b = pts[1] || a;
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    let c = pts[2];
    if (!c || (c.x === b.x && c.y === b.y)) c = mid;
    return { p0: a, cp: { x: 2 * c.x - mid.x, y: 2 * c.y - mid.y }, p2: b };
  }
  function getDoubleCurveGeometry(shape, pts) {
    const a = pts[0];
    if (!shape.curveV2) {
      const cp1 = pts[1] || a, cp2 = pts[2] || cp1;
      return { p0: a, p1: cp1, p2: cp2, p3: pts[3] || cp2 };
    }
    const b = pts[1] || a;
    const lerp = (t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    const same = (p, q) => p && q && p.x === q.x && p.y === q.y;
    const q1 = pts[2] && !same(pts[2], b) ? pts[2] : lerp(1 / 3);
    const q2 = pts[3] && !same(pts[3], q1) ? pts[3] : lerp(2 / 3);
    // Cubic through A, q1 (t=1/3), q2 (t=2/3), B.
    const r1 = { x: 27 * q1.x - 8 * a.x - b.x, y: 27 * q1.y - 8 * a.y - b.y };
    const r2 = { x: 27 * q2.x - a.x - 8 * b.x, y: 27 * q2.y - a.y - 8 * b.y };
    return {
      p0: a,
      p1: { x: (2 * r1.x - r2.x) / 18, y: (2 * r1.y - r2.y) / 18 },
      p2: { x: (2 * r2.x - r1.x) / 18, y: (2 * r2.y - r1.y) / 18 },
      p3: b,
    };
  }

  function gannRatioLabel(r) {
    return r >= 1 ? `1/${Math.round(r)}` : `${Math.round(1 / r)}/1`;
  }

  const FIB_TIME_STEPS = [0, 1, 2, 3, 5, 8, 13, 21];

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
        const g = getCurveGeometry(shape, pts);
        return distToPolyline(sx, sy, sampleQuad(g.p0, g.cp, g.p2)) < HIT_TOL;
      }
      case "doublecurve": {
        const g = getDoubleCurveGeometry(shape, pts);
        return distToPolyline(sx, sy, sampleCubic(g.p0, g.p1, g.p2, g.p3)) < HIT_TOL;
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
        return getShapeLevels(shape).some(({ l }) => Math.abs(sx - (c.x + dx * l)) < HIT_TOL);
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
        return getShapeLevels(shape).some(({ l }) => Math.abs(d - Math.max(2, rad * l)) < HIT_TOL);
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
        if (angleWithin(ang, ang1, sweep) && getShapeLevels(shape).some(({ l }) => Math.abs(d - r * l) < HIT_TOL)) return true;
        const e1 = { x: a.x + Math.cos(ang1) * r, y: a.y + Math.sin(ang1) * r };
        const e2 = { x: a.x + Math.cos(ang2) * r, y: a.y + Math.sin(ang2) * r };
        return distToSegment(sx, sy, a.x, a.y, e1.x, e1.y) < HIT_TOL || distToSegment(sx, sy, a.x, a.y, e2.x, e2.y) < HIT_TOL;
      }
      case "fibfan": {
        const dx = b.x - a.x, dy = b.y - a.y;
        const inBox = sx >= Math.min(a.x, b.x) - HIT_TOL && sx <= Math.max(a.x, b.x) + HIT_TOL && sy >= Math.min(a.y, b.y) - HIT_TOL && sy <= Math.max(a.y, b.y) + HIT_TOL;
        if (inBox) return true;
        for (const { l } of getShapeLevels(shape)) {
          if (l <= 0) continue;
          if (nearRay(sx, sy, a, dx, dy * l) || nearRay(sx, sy, a, dx * l, dy)) return true;
        }
        return false;
      }
      case "gannfan": {
        const dx = b.x - a.x, dy = b.y - a.y;
        return getShapeLevels(shape).some(({ l }) => nearRay(sx, sy, a, dx, dy * l));
      }
      default:
        return null;
    }
  }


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

  /** @returns {any} point index, handle key ("p2a", "tp", ...), -1 or null */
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
      /** @type {number | string} */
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
    if (shape.tool === "regression" && shape._regCorners) {
      // Channel quad as drawn: [upA, upB, dnA, dnB] -> upA, upB, dnB, dnA.
      const [uA, uB, dA, dB] = shape._regCorners;
      const quad = [uA, uB, dB, dA, uA];
      return pointInPolygon(sx, sy, quad) || distToPolyline(sx, sy, quad) < HIT_TOL;
    }
    if (shape.tool === "regression" && shape._regBounds) {
      const rb = shape._regBounds;
      return sx >= rb.minX - 6 && sx <= rb.maxX + 6 && sy >= rb.minY - 6 && sy <= rb.maxY + 6;
    }
    if (shape.tool === "anchoredvwap" && shape._vwapHit) {
      if (Math.hypot(sx - a.x, sy - a.y) < 18) return true;
      if (shape._vwapHit.lines.some((ln) => distToPolyline(sx, sy, ln) < HIT_TOL)) return true;
      return !!(shape._vwapHit.band && pointInPolygon(sx, sy, shape._vwapHit.band));
    }
    if ((shape.tool === "anchoredvp" || shape.tool === "frvp") && shape._vpBox) {
      const bx = shape._vpBox;
      if (Math.hypot(sx - a.x, sy - a.y) < 18) return true;
      return sx >= bx.minX - 6 && sx <= bx.maxX + 6 && sy >= bx.minY - 6 && sy <= bx.maxY + 6;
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
      for (const { l } of getShapeLevels(shape)) {
        const ly = c.y + l * span;
        if (Math.abs(sy - ly) < 6 && sx >= c.x - 6 && sx <= x2 + 6) return true;
      }
    }
    if (shape.tool === "sessions" || shape.tool === "autolevels" || shape.tool === "autofvg") {
      const hits = (typeof sessionHitCache !== "undefined" && sessionHitCache.get(shape)) || [];
      if (shape.tool === "autolevels") return hits.some((h) => Math.abs(sy - h.y) < 6 && sx >= h.x0 - 6);
      // Session boxes: border and label only, so the chart can still be dragged inside them.
      return hits.some((h) => {
        const inX = sx >= h.x0 - 5 && sx <= h.x1 + 5;
        const inY = sy >= h.y0 - 5 && sy <= h.y1 + 5;
        const onEdge = inX && inY && (Math.abs(sx - h.x0) < 5 || Math.abs(sx - h.x1) < 5 || Math.abs(sy - h.y0) < 5 || Math.abs(sy - h.y1) < 5);
        const onLabel = h.labelW > 0 && sx >= h.x0 && sx <= h.x0 + h.labelW && sy >= h.y0 - 16 && sy <= h.y0;
        return onEdge || onLabel;
      });
    }
    // From upstream (KuroHere/NoLineLimit 29fb62d): a box and a Gann box are grabbed by what is
    // drawn (edges, midline, levels, text), so the chart can still be dragged inside an empty one.
    // Kept here: a box or Gann box with its background on is also grabbed inside, as before.
    if (shape.tool === "box" || shape.tool === "gannbox") {
      const fillOn = shape.showFill !== false && (shape.fillOpacity ?? state.config.fillOpacity) > 0;
      if (fillOn) {
        const x0 = shape.tool === "box" && shape.extendLeft ? 0 : Math.min(a.x, b.x);
        const x1 = shape.tool === "box" && shape.extendRight ? chartRect.width : Math.max(a.x, b.x);
        if (sx >= x0 - 6 && sx <= x1 + 6 && sy >= Math.min(a.y, b.y) - 6 && sy <= Math.max(a.y, b.y) + 6) return true;
      }
    }
    if (shape.tool === "box") {
      const x = shape.extendLeft ? 0 : Math.min(a.x, b.x);
      const right = shape.extendRight ? chartRect.width : Math.max(a.x, b.x);
      const yTop = Math.min(a.y, b.y);
      const yBot = Math.max(a.y, b.y);
      const midY = (yTop + yBot) / 2;
      const tol = 8;
      const midOp = shape.midlineOpacity ?? 1;
      const hasMidline = shape.showMidline !== false && midOp > 0;
      if (distToSegment(sx, sy, x, yTop, right, yTop) <= tol) return true;
      if (distToSegment(sx, sy, x, yBot, right, yBot) <= tol) return true;
      if (!shape.extendLeft && distToSegment(sx, sy, x, yTop, x, yBot) <= tol) return true;
      if (!shape.extendRight && distToSegment(sx, sy, right, yTop, right, yBot) <= tol) return true;
      if (hasMidline && distToSegment(sx, sy, x, midY, right, midY) <= tol) return true;
      if ((shape.text || shape.id === state.hoverId || shape.id === state.selectedId) && hitTestShapeText(shape, sx, sy)) {
        return true;
      }
      return false;
    }
    if (shape.tool === "gannbox") {
      const x1 = a.x, x2 = b.x;
      const xMin = Math.min(x1, x2), xMax = Math.max(x1, x2);
      const yStart = shape.gannReverse ? b.y : a.y;
      const yEnd = shape.gannReverse ? a.y : b.y;
      const yMin = Math.min(yStart, yEnd), yMax = Math.max(yStart, yEnd);
      const defLvls = [0, 0.25, 0.382, 0.5, 0.618, 0.75, 1];
      const pLvls = shape.gannPriceLevels || defLvls;
      const tLvls = shape.gannTimeLevels || defLvls;
      const tol = 6;
      let hasAnyLine = false;
      if (pLvls.length > 0) {
        hasAnyLine = true;
        if (sx >= xMin - tol && sx <= xMax + tol) {
          for (const l of pLvls) {
            const gy = yStart + l * (yEnd - yStart);
            if (Math.abs(sy - gy) <= tol) return true;
          }
        }
      }
      if (tLvls.length > 0) {
        hasAnyLine = true;
        if (sy >= yMin - tol && sy <= yMax + tol) {
          for (const l of tLvls) {
            const gx = x1 + l * (x2 - x1);
            if (Math.abs(sx - gx) <= tol) return true;
          }
        }
      }
      if (shape.gannAngles !== false) {
        hasAnyLine = true;
        if (distToSegment(sx, sy, x1, yStart, x2, yEnd) <= tol) return true;
        if (distToSegment(sx, sy, x1, yEnd, x2, yStart) <= tol) return true;
      }
      if (!hasAnyLine) {
        if (distToSegment(sx, sy, xMin, yMin, xMax, yMin) <= tol) return true;
        if (distToSegment(sx, sy, xMin, yMax, xMax, yMax) <= tol) return true;
        if (distToSegment(sx, sy, xMin, yMin, xMin, yMax) <= tol) return true;
        if (distToSegment(sx, sy, xMax, yMin, xMax, yMax) <= tol) return true;
      }
      return false;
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
    if (shape.tool === "fibo") {
      if (distToSegment(sx, sy, a.x, a.y, b.x, b.y) < 8) return true;
      const x1 = shape.extendLeft ? 0 : Math.min(a.x, b.x);
      const x2 = shape.extendRight ? chartRect.width : Math.max(a.x, b.x);
      if (sx >= x1 - 6 && sx <= x2 + 6) {
        const yStart = shape.fibReverse ? a.y : b.y;
        const yEnd = shape.fibReverse ? b.y : a.y;
        const lvls = shape.fibLevels || state.config.fibLevels;
        for (const l of lvls) {
          const y = yStart + l * (yEnd - yStart);
          if (Math.abs(sy - y) <= 6) return true;
        }
      }
      return false;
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
    if (["arrowup", "arrowdown"].includes(shape.tool)) {
      if (Math.hypot(sx - a.x, sy - a.y) < 32) return true;
      // A longer / wider mark is grabbed anywhere on it, not just near its anchor.
      const g = getArrowMarkGeometry(shape, a);
      return sx >= g.minX - 6 && sx <= g.maxX + 6 && sy >= g.minY - 6 && sy <= g.maxY + 6;
    }
    if (["channel", "flatchannel", "disjointchannel", "fibchannel"].includes(shape.tool)) {
      const c = pts[2] || { x: b.x, y: a.y + 50 };
      const { l1a, l1b, l2a, l2b, p2a, p2b } = getChannelDrawSegments(shape, a, b, c);
      if (distToSegment(sx, sy, l1a.x, l1a.y, l1b.x, l1b.y) < 8 || distToSegment(sx, sy, l2a.x, l2a.y, l2b.x, l2b.y) < 8) return true;
      // Parallel channel family: by default only the two lines grab it, so the band between
      // them (background, middle line) stays free for dragging the chart.
      if (!channelDragsInside(shape)) {
        // Its text label stays grabbable, as on the other line tools.
        return !!((shape.text || shape.id === state.hoverId || shape.id === state.selectedId) && hitTestShapeText(shape, sx, sy));
      }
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

