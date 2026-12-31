function mapTvControl(el, clientX) {
  if (!el || typeof el.closest !== "function") return null;
  if (!el.closest('[data-name="menu-inner"], [role="menu"]')) {
    if (el.closest('[data-name="arrow"], [data-role="arrow"], [class*="arrow" i], [class*="Arrow"], [aria-haspopup], [aria-expanded]')) return null;
  }
  if (el.closest('[data-name="menu-inner"], [role="menu"]') && el.closest('[class*="favorite" i], [class*="star" i]')) {
    if (typeof syncTvFavorites === "function") {
      setTimeout(() => {
        if (syncTvFavorites() && typeof refreshFavBar === "function") refreshFavBar();
      }, 180);
    }
    return null;
  }

  const btn = el.closest('button, [role="button"], [role="menuitem"], [data-name^="LineTool"]') || el.closest('[data-name]');
  if (!btn) return null;

  const leftToolbar = btn.closest('[data-name="left-toolbar"], .layout__area--left, [class*="drawingToolbar"]');
  const inLeftToolbar = leftToolbar !== null;
  const inPopupOrFav = btn.closest('[class*="floating-toolbar" i], [class*="favorite" i], [data-name="favorite-drawings-toolbar"], [data-name="menu-inner"], [role="menu"], [class*="menuWrap"]') !== null;
  if (!inLeftToolbar && !inPopupOrFav) return null;

  if (inLeftToolbar && typeof clientX === "number") {
    const r = btn.getBoundingClientRect();
    if (r.width <= 22 || clientX >= r.right - 14) return null;
    const ltRect = leftToolbar.getBoundingClientRect();
    if (clientX >= ltRect.right - 12) return null;
  }

  const namedEl = el.closest('[data-name]') || btn.querySelector('[data-name]');
  const labeledEl = el.closest('[aria-label], [data-tooltip], [title]') || btn.querySelector('[aria-label], [data-tooltip], [title]');
  const candidates = [
    btn.getAttribute("aria-label"),
    btn.getAttribute("data-tooltip"),
    btn.getAttribute("title"),
    labeledEl && labeledEl.getAttribute("aria-label"),
    labeledEl && labeledEl.getAttribute("data-tooltip"),
    labeledEl && labeledEl.getAttribute("title"),
    namedEl && namedEl !== btn && namedEl.getAttribute("data-name"),
    btn.getAttribute("data-name"),
  ].filter(Boolean);
  if (btn.textContent) candidates.push(btn.textContent);

  const attrs = candidates
    .join(" ")
    .toLowerCase()
    .replace(/[_-]+/g, " ");

  if (attrs.includes("stay-in-drawing") || attrs.includes("stay in drawing") || attrs.includes("keep drawing") || attrs.includes("drawginmode")) return { action: "stay" };
  if (attrs.includes("strong-magnet") || attrs.includes("strong magnet")) return { action: "magnetStrong" };
  if (attrs.includes("weak-magnet") || attrs.includes("weak magnet")) return { action: "magnetWeak" };
  if (attrs.includes("magnet")) return { action: "magnet" };
  if (attrs.includes("lock-all") || attrs.includes("lock all drawing") || attrs.includes("lock drawings")) return { action: "lockAll" };
  if (attrs.includes("hide-all") || attrs.includes("hide all drawing")) return { action: "hideAll" };
  if (attrs.includes("remove-all") || attrs.includes("remove drawings") || attrs.includes("remove all drawing") || attrs.includes("remove objects")) return { action: "clearAll" };

  if (attrs.includes("cursor") || attrs.includes("crosshair") || attrs.includes("dot")) return { tool: "cursor", passThrough: true };
  if (attrs.includes("eraser")) return { tool: "eraser" };

  for (const c of candidates) {
    const toolId = mapTvToolId(c);
    if (toolId) return { tool: toolId };
  }

  return null;
}

function handleTvToolbarEvent(e) {
  if (state.nativeTvMode || isUiTarget(e.target)) return;
  const mapped = mapTvControl(e.target, e.clientX);
  if (!mapped) return;

  if (mapped.tool && mapped.passThrough) {
    if (e.type === "click") selectTool(mapped.tool);
    return;
  }

  e.stopImmediatePropagation();
  e.preventDefault();

  const inMenu = e.target.closest('[data-name="menu-inner"], [role="menu"]') !== null;

  if (e.type !== "click" && (inMenu || e.type !== "pointerdown")) return;
  if (inMenu && e.type !== "click") return;

  if (mapped.action === "stay") {
    if (e.type === "pointerdown") {
      state.config.stayInDrawingMode = !state.config.stayInDrawingMode;
      saveConfig();
      refreshStatus();
      nllLog(`Stay in drawing mode: ${state.config.stayInDrawingMode ? "on" : "off"}`);
    }
    return;
  }
  if (mapped.action === "magnetWeak") {
    if (e.type === "click" || e.type === "pointerdown") {
      state.magnet = true;
      state.magnetMode = "weak";
      refreshStatus();
      nllLog("Magnet: weak");
    }
    return;
  }
  if (mapped.action === "magnetStrong") {
    if (e.type === "click" || e.type === "pointerdown") {
      state.magnet = true;
      state.magnetMode = "strong";
      refreshStatus();
      nllLog("Magnet: strong");
    }
    return;
  }
  if (mapped.action === "magnet") {
    if (e.type === "pointerdown") {
      state.magnet = !state.magnet;
      if (!state.magnetMode) state.magnetMode = "weak";
      refreshStatus();
      nllLog(`Magnet: ${state.magnet ? state.magnetMode : "off"}`);
    }
    return;
  }
  if (mapped.action === "lockAll") {
    if (e.type === "pointerdown") {
      state.config.lockAll = !state.config.lockAll;
      saveConfig();
      refreshStatus();
      nllLog(`Lock all: ${state.config.lockAll ? "on" : "off"}`);
    }
    return;
  }
  if (mapped.action === "hideAll") {
    if (e.type === "pointerdown") {
      state.drawingsHidden = !state.drawingsHidden;
      refreshStatus();
    }
    return;
  }
  if (mapped.action === "clearAll") {
    if (e.type === "click") {
      if (confirm(`Remove all overlay drawings on ${state.ticker}?`)) {
        state.db[state.ticker] = [];
        state.selectedId = null;
        saveDb();
        refreshStatus();
        refreshPropBar();
        nllLog("Deleted 1 shape(s)");
      }
    }
    return;
  }
  if (mapped.tool) {
    const menu = e.target.closest('[data-name="menu-inner"], [role="menu"]');
    if (menu) {
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    }
    selectTool(mapped.tool);
  }
}

/** True while a shape is still being placed point by point (a multi-point draft or a Path). */
function isDrawingInProgress() {
  return !!(state.draft || state.pathDraft);
}

/** Toolbar actions that do not end a drawing, so they stay usable while one is in progress. */
const DRAW_GUARD_ALLOWED_ACTIONS = ["magnet", "magnetWeak", "magnetStrong", "stay"];

/** Whether a mapped TradingView toolbar control would end (or clash with) the drawing in progress. */
function blocksWhileDrawing(mapped) {
  if (!mapped) return false;
  if (mapped.action) return !DRAW_GUARD_ALLOWED_ACTIONS.includes(mapped.action);
  return !!mapped.tool;
}

let drawGuardHintAt = 0;
/**
 * While a drawing is in progress, a click on a favourite (the overlay's favourites bar, or
 * TradingView's favourites / drawing toolbar) used to switch tools: the half-drawn shape was left
 * behind and the click could start a new drawing as its point 1. Such clicks are swallowed until
 * the drawing is finished or cancelled (Esc / right-click).
 */
function drawGuardShouldBlock(e) {
  if (state.nativeTvMode || !isDrawingInProgress()) return false;
  const t = /** @type {any} */ (e.target);
  if (!t || typeof t.closest !== "function") return false;
  if (favBar.contains(t)) return !!t.closest("button[data-tid]");
  if (isUiTarget(t)) return false;
  if (t !== overlay && t !== axisOverlay) return blocksWhileDrawing(mapTvControl(t, e.clientX));
  // The overlay canvas can sit on top of a floating TradingView toolbar: look underneath it.
  if (typeof e.clientX !== "number" || typeof document.elementsFromPoint !== "function") return false;
  for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
    if (!el || el === overlay || el === axisOverlay) continue;
    if (!el.closest || !el.closest('[data-name="favorite-drawings-toolbar"], [class*="floating-toolbar" i], [data-name="left-toolbar"], .layout__area--left, [class*="drawingToolbar"]')) return false;
    return blocksWhileDrawing(mapTvControl(el, e.clientX));
  }
  return false;
}

function drawGuardEvent(e) {
  if (!drawGuardShouldBlock(e)) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  if ((e.type === "pointerdown" || e.type === "mousedown") && Date.now() - drawGuardHintAt > 1500) {
    drawGuardHintAt = Date.now();
    if (typeof showNotice === "function") showNotice(tr("drawGuardHint"), false);
    nllLog("Toolbar click ignored: drawing not finished");
  }
}

// Registered before the toolbar handler below, so it runs first in the capture phase.
for (const evtName of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
  window.addEventListener(evtName, drawGuardEvent, true);
}

for (const evtName of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
  window.addEventListener(evtName, handleTvToolbarEvent, true);
}

function selectTool(id) {
  if (!isToolEnabled(id)) id = "cursor";
  if (state.tool !== id) nllLog(`Tool: ${id}`);
  // Switching tools mid-drawing (keyboard shortcut, mode switch...) must not leave a half-drawn
  // shape behind: drop an unfinished draft; a Path keeps the points already placed.
  if (state.draft) {
    removeDraftShape();
    saveDb();
  }
  if (state.pathDraft) {
    finishPathDraft();
    saveDb();
  }
  state.tool = id;
  if (id !== "ruler") state.ruler = null;
  state.activeVariant = null;
  state.pathDraft = null;
  state.draft = null;
  state.drag = null;
  overlay.style.pointerEvents = state.nativeTvMode || id === "cursor" ? "none" : "auto";
  overlay.style.touchAction = state.nativeTvMode || id === "cursor" ? "auto" : "none";
  overlay.style.cursor = id === "cursor" ? "default" : id === "eraser" ? "not-allowed" : "crosshair";
  refreshStatus();
  if (typeof refreshFavBar === "function") refreshFavBar();
}

function setNativeTvMode(enabled) {
  state.nativeTvMode = !!enabled;
  state.selectedId = null;
  if (state.selectedIds) state.selectedIds.clear();
  selectTool("cursor");
  overlay.style.pointerEvents = "none";
  overlay.style.touchAction = "auto";
  refreshPropBar();
  refreshStatus();
}

function refreshStatus() {
  const toolLabel = state.nativeTvMode ? "TradingView" : trTool(state.tool);
  const count = getShapes().length;
  const activeCol = state.nativeTvMode ? "#ff9800" : state.tool === "cursor" ? "#e0e3eb" : "#5b9cf6";
  pillText.textContent = "";
  const toolSpan = document.createElement("span");
  toolSpan.style.color = activeCol;
  toolSpan.textContent = toolLabel;
  const countSpan = document.createElement("span");
  countSpan.className = "tvd-pill-sub";
  countSpan.textContent = ` (${count})`;
  pillText.append(toolSpan, countSpan);
  pillText.title = `${state.ticker} · ${count} ${tr("drawingsCountUnit")}`;
  modeSwitchBtn.textContent = state.nativeTvMode ? "TV" : "Overlay";
  modeSwitchBtn.style.background = state.nativeTvMode ? "rgba(255, 152, 0, 0.18)" : "rgba(41, 98, 255, 0.2)";
  modeSwitchBtn.style.color = state.nativeTvMode ? "#ff9800" : "#6897ff";
  pillMagBtn.classList.toggle("active", !!state.magnet);
  pillMagBtn.style.color = !state.magnet ? "#8a8f9b" : state.magnetMode === "strong" ? "#ff9800" : "#6897ff";
  pillMagBtn.style.background = !state.magnet ? "transparent" : state.magnetMode === "strong" ? "rgba(255, 152, 0, 0.18)" : "rgba(41, 98, 255, 0.2)";
  pillMagBtn.title = !state.magnet ? tr("magnetOff") : state.magnetMode === "strong" ? tr("magnetStrong") : tr("magnetWeak");
  stayToggleBtn.textContent = tr("stayBadge");
  stayToggleBtn.title = tr("stayMode");
  stayToggleBtn.style.background = state.config.stayInDrawingMode ? "rgba(41, 98, 255, 0.2)" : "transparent";
  stayToggleBtn.style.color = state.config.stayInDrawingMode ? "#6897ff" : "#8a8f9b";
  if (typeof pillHideBtn !== "undefined") {
    const hidden = !!state.drawingsHidden;
    pillHideBtn.classList.toggle("active", hidden);
    pillHideBtn.innerHTML = hidden ? EYE_OFF_SVG : EYE_OPEN_SVG;
    pillHideBtn.style.color = hidden ? "#f23645" : "#8a8f9b";
    pillHideBtn.style.background = hidden ? "rgba(242, 54, 69, 0.16)" : "transparent";
    pillHideBtn.title = hidden ? tr("showDrawings") : tr("hideDrawings");
  }
  if (typeof pillQrBtn !== "undefined" && typeof syncState !== "undefined") {
    const qrLive = !!(syncState.active && syncState.mode === "live");
    pillQrBtn.classList.toggle("active", qrLive);
    pillQrBtn.style.color = qrLive ? "#089981" : "#8a8f9b";
    pillQrBtn.style.background = qrLive ? "rgba(8, 153, 129, 0.18)" : "transparent";
    if (typeof pillSyncBackBtn !== "undefined") {
      const awayFromSync = !!(qrLive && syncState.ticker && !(typeof sameTicker === "function" ? sameTicker(state.ticker, syncState.ticker) : state.ticker === syncState.ticker));
      pillSyncBackBtn.style.display = awayFromSync ? "inline-flex" : "none";
      if (awayFromSync) {
        pillSyncBackBtn.textContent = `↩ ${syncState.ticker}`;
        pillSyncBackBtn.title = `${tr("qrBackToChart")}: ${syncState.ticker}`;
      }
    }
  }
  if (window.__TV_DRAW_MOBILE__) statusPill.style.display = "none";
  if (typeof window.tvDrawStateChanged === "function") {
    try {
      window.tvDrawStateChanged(JSON.stringify({
        tool: state.tool,
        visible: state.visible,
        nativeTvMode: state.nativeTvMode,
        magnet: state.magnet,
        magnetMode: state.magnetMode,
        stayInDrawingMode: !!state.config.stayInDrawingMode,
        lockAll: !!state.config.lockAll,
        drawingsHidden: !!state.drawingsHidden,
        ticker: state.ticker,
        count,
        syncActive: typeof syncState !== "undefined" ? !!(syncState.active && syncState.mode === "live") : false,
        syncTicker: typeof syncState !== "undefined" ? (syncState.ticker || "") : "",
        syncPeerConnected: typeof syncState !== "undefined" ? !!syncState.peerConnected : false,
      }));
    } catch {}
  }
}

function refreshPropBar() {
  const s = getSelectedShape();
  if (!s || !state.visible || state.drawingsHidden) {
    propBar.style.display = "none";
    return;
  }
  propBar.style.display = "flex";
  // An arrow mark from an older version shows the colour it is drawn with, not the line default.
  ensureArrowMarkStyle(s);
  propColorSwatch.style.background = s.color || state.config.color;
  const hasFill = ["box", "circle", "ellipse", "triangle", "sector", "channel", "flatchannel", "disjointchannel", "regression", "fibo", "fibext", "fibchannel", "fibfan", "fibwedge", "gannbox", "pitchfork", "schiff", "modschiff", "inside", "xabcd", "cypher", "headshoulders", "threedrives", "long", "short", "text", "textnote", "pricenote", "note", "table", "callout", "comment", "pricelabel", "signpost"].includes(s.tool);
  propFillBtn.style.display = hasFill ? "inline-flex" : "none";
  propFillSwatch.style.background = s.fillColor || s.color || state.config.fillColor;
  propTextSwatch.style.background = s.textColor || "#d1d4dc";
  propWidthBtn.textContent = `— ${s.lineWidth || 2}px`;
  const st = s.lineStyle || "solid";
  propStyleBtn.textContent = st === "solid" ? "━━" : st === "dash" ? "╌╌" : "┄┄";
  // Arrow marks are filled shapes: line width / style do nothing (size is in their Settings).
  const filledMark = isArrowMarkTool(s.tool);
  propWidthBtn.style.display = filledMark ? "none" : "";
  propStyleBtn.style.display = filledMark ? "none" : "";
  propLockBtn.classList.toggle("active", !!s.locked);
}

function localXY(e) {
  return { x: e.clientX - chartRect.left, y: e.clientY - chartRect.top };
}

function clampToChart(x, y) {
  const w = chartRect.width || 1;
  const h = chartRect.height || 1;
  return {
    x: Math.max(0, Math.min(w, x)),
    y: Math.max(0, Math.min(h, y)),
  };
}

const TOOL_POINT_COUNTS = {
  channel: 3, flatchannel: 3, disjointchannel: 3, fibchannel: 3, fibtimeext: 3, fibwedge: 3,
  pitchfork: 3, schiff: 3, modschiff: 3, inside: 3, pitchfan: 3, fibext: 3, triangle: 3,
  sector: 3, curve: 3, arc: 3, rotatedrect: 3,
  abcd: 4, elliottabc: 4, elliottwxy: 4, doublecurve: 4,
  xabcd: 5, cypher: 5,
  elliott12345: 6, elliottabcde: 6, elliottwxyxz: 6,
  headshoulders: 7, threedrives: 7,
};

function applyMagnet(x, y, forceMagnet) {
  if (!state.magnet && !forceMagnet) return { x, y, snapped: false };
  const isStrong = (state.magnet && state.magnetMode === "strong") || (!state.magnet && forceMagnet);
  let bestX = x;
  let bestY = y;
  let snapped = false;
  const ohlc = magnetPoint(x, y);
  if (ohlc) {
    const d = Math.hypot(ohlc.x - x, ohlc.y - y);
    if (isStrong || d <= 32) {
      return { x: ohlc.x, y: ohlc.y, snapped: true };
    }
  }
  let bestPtDist = isStrong ? 28 : 18;
  for (const s of getShapes()) {
    if (state.drag && s === state.drag.shape) continue;
    if (state.draft && s === state.draft.shape) continue;
    for (const p of s.pts) {
      const sp = toScreenPt(p);
      const d = Math.hypot(sp.x - x, sp.y - y);
      if (d < bestPtDist) {
        bestPtDist = d;
        bestX = sp.x;
        bestY = sp.y;
        snapped = true;
      }
    }
  }
  return { x: bestX, y: bestY, snapped };
}

function snapXToCandle(x) {
  const tv = tvChart();
  if (!tv) return x;
  const idx = Math.round(tv.ts.coordinateToFloatIndex(x));
  const bx = tv.ts.indexToCoordinate(idx);
  return Number.isFinite(bx) ? bx : x;
}

function snapSignpostToCandle(sx, sy) {
  const tv = tvChart();
  if (!tv) return { x: sx, y: sy, snapped: false };
  try {
    const bars = tv.series.bars();
    let idx = Math.round(tv.ts.coordinateToFloatIndex(sx));
    let bar = bars.valueAt(idx);
    if (!bar) {
      const firstIdx = typeof bars.firstIndex === "function" ? bars.firstIndex() : null;
      const lastIdx = typeof bars.lastIndex === "function" ? bars.lastIndex() : null;
      if (firstIdx != null && idx < firstIdx) idx = firstIdx;
      else if (lastIdx != null && idx > lastIdx) idx = lastIdx;
      bar = bars.valueAt(idx);
    }
    if (!bar) return { x: snapXToCandle(sx), y: sy, snapped: false };
    const bx = tv.ts.indexToCoordinate(idx);
    const ys = [bar[1], bar[2], bar[3], bar[4]]
      .map((p) => tv.ps.priceToCoordinate(p, tv.fv))
      .filter((v) => Number.isFinite(v));
    if (!Number.isFinite(bx) || !ys.length) return { x: snapXToCandle(sx), y: sy, snapped: false };
    const yHigh = Math.min(...ys);
    return { x: bx, y: yHigh, snapped: true };
  } catch {
    return { x: snapXToCandle(sx), y: sy, snapped: false };
  }
}

function applyShiftSnap(anchor, rawX, rawY, mag, shiftKey, tool) {
  const mx = mag ? mag.x : rawX;
  const my = mag ? mag.y : rawY;
  const mSnapped = !!(mag && mag.snapped);
  if (!shiftKey || !["trend", "ray", "ext", "arrow", "infoline", "trendangle", "channel", "flatchannel", "disjointchannel", "fibchannel"].includes(tool)) {
    const fx = shiftKey && !mSnapped ? snapXToCandle(mx) : mx;
    return { x: fx, y: my, snapPt: mSnapped ? { x: fx, y: my } : null };
  }
  const dx = rawX - anchor.x;
  const dy = rawY - anchor.y;
  const len = Math.hypot(dx, dy);
  if (len < 2) return { x: rawX, y: rawY, snapPt: null };
  const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  if (Math.abs(Math.sin(ang)) < 0.01) {
    const hx = mSnapped ? mx : snapXToCandle(rawX);
    return { x: hx, y: anchor.y, snapPt: mSnapped ? { x: hx, y: anchor.y } : null };
  }
  if (Math.abs(Math.cos(ang)) < 0.01) {
    const vy = mSnapped ? my : rawY;
    return { x: anchor.x, y: vy, snapPt: mSnapped ? { x: anchor.x, y: vy } : null };
  }
  const sx = mSnapped ? mx : snapXToCandle(rawX);
  const sy = anchor.y + Math.sign(dy || 1) * Math.abs(sx - anchor.x);
  return { x: sx, y: sy, snapPt: mSnapped ? { x: sx, y: sy } : null };
}

function isChartAreaTarget(target) {
  if (!target || isUiTarget(target)) return false;
  if (
    target.closest(
      'button, [role="button"], [data-name="left-toolbar"], .layout__area--left, .layout__area--right, .layout__area--top, .layout__area--bottom, [data-name="menu-inner"], [role="menu"], [role="dialog"], [class*="floating-toolbar"], [class*="menuWrap"], [class*="popup"], [class*="toast"], [data-name*="legend" i], [class*="legend" i], [class*="sourcesWrapper" i], [class*="toggleButton" i], [data-name*="toggle" i], [aria-label*="drawing toolbar" i], [data-tooltip*="drawing toolbar" i]'
    )
  ) {
    return false;
  }
  return true;
}

function isTvSidebarToggleAt(clientX, clientY) {
  const els = document.elementsFromPoint(clientX, clientY);
  for (const el of els) {
    if (!el || el === overlay || el === axisOverlay || !el.closest || isUiTarget(el)) continue;
    if (
      el.closest(
        'button, [role="button"], [data-name*="legend" i], [class*="legend" i], [class*="sourcesWrapper" i], [class*="arrow" i], [class*="toggleButton" i], [data-name*="toggle-left" i], [aria-label*="drawing toolbar" i], [data-tooltip*="drawing toolbar" i], [data-name="left-toolbar"], .layout__area--left, [class*="drawingToolbar" i]'
      )
    ) {
      return true;
    }
  }
  return false;
}
function isUiTarget(target) {
  if (target && target.closest && target.closest(".tvd-inline-ta, .tvd-bar")) return true;
  return (
    statusPill.contains(target) ||
    favBar.contains(target) ||
    propBar.contains(target) ||
    popover.contains(target) ||
    ctxMenu.contains(target) ||
    ctxSubmenu.contains(target) ||
    modalBackdrop.contains(target)
  );
}

function removeDraftShape() {
  if (!state.draft) return;
  const arr = getShapes();
  const idx = arr.indexOf(state.draft.shape);
  if (idx !== -1) arr.splice(idx, 1);
  state.draft = null;
}

/** View-only member of a live sync room, on the room's symbol: drawings there can't be changed. */
function syncEditBlocked() {
  return typeof syncBlocksEdit === "function" && syncBlocksEdit();
}

function tryStartHandleOrPointDrag(shape, rawX, rawY, shapes, selectOnHit) {
  if (shape.locked || state.config.lockAll) return false;
  if (syncEditBlocked()) return false;
  const bh = hitTestBoxHandle(shape, rawX, rawY);
  if (bh) {
    if (selectOnHit) {
      setSingleSelection(shape.id);
      refreshPropBar();
    }
    if (shape.tool === "table" && shape._tableBounds) {
      state.drag = {
        mode: "tableHandle",
        shape,
        key: bh.key,
        origBounds: { ...shape._tableBounds },
        origColWidths: [...(shape._tableBounds.colWidths || [])],
        origRowHeights: [...(shape._tableBounds.rowHeights || [])],
        preDragSnap: JSON.stringify(shapes),
      };
    } else {
      const a = toScreenPt(shape.pts[0]);
      const b = toScreenPt(shape.pts[1] || shape.pts[0]);
      state.drag = {
        mode: "boxHandle",
        shape,
        key: bh.key,
        origChartMin: toChartPt(Math.min(a.x, b.x), Math.min(a.y, b.y)),
        origChartMax: toChartPt(Math.max(a.x, b.x), Math.max(a.y, b.y)),
        flipX: a.x > b.x,
        flipY: a.y > b.y,
        preDragSnap: JSON.stringify(shapes),
      };
    }
    setChartCursor(getBoxHandleCursor(bh.key));
    return true;
  }
  const ptIdx = hitTestPoint(shape, rawX, rawY);
  if (ptIdx === "tp" || ptIdx === "sl" || ptIdx === "lsWidth") {
    if (selectOnHit) {
      setSingleSelection(shape.id);
      refreshPropBar();
    }
    state.drag = { mode: ptIdx, shape, preDragSnap: JSON.stringify(shapes) };
    setChartCursor(ptIdx === "lsWidth" ? "ew-resize" : "ns-resize");
    return true;
  }
  const isParallelChannel = (shape.tool === "channel" || shape.tool === "fibchannel") && shape.pts.length >= 3;
  const isDisjoint = shape.tool === "disjointchannel" && shape.pts.length >= 3;
  if ((typeof ptIdx === "string" && ["p2a", "p2b", "m1", "m2"].includes(ptIdx)) || (isParallelChannel && (ptIdx === 0 || ptIdx === 1)) || (isDisjoint && ptIdx === 0)) {
    if (selectOnHit) {
      setSingleSelection(shape.id);
      refreshPropBar();
    }
    state.drag = {
      mode: "channelHandle",
      shape,
      key: ptIdx,
      origChartPts: shape.pts.map((p) => ({ ...p })),
      preDragSnap: JSON.stringify(shapes),
    };
    setChartCursor(ptIdx === "m1" || ptIdx === "m2" ? "ns-resize" : "grabbing");
    return true;
  }
  if (ptIdx !== -1) {
    if (selectOnHit) {
      setSingleSelection(shape.id);
      refreshPropBar();
    }
    setChartCursor("grabbing");
    state.drag = { mode: "pt", shape, ptIdx, preDragSnap: JSON.stringify(shapes) };
    return true;
  }
  return false;
}

overlay.addEventListener("contextmenu", (e) => {
  if (state.tool !== "cursor") {
    e.preventDefault();
    e.stopPropagation();
    removeDraftShape();
    selectTool("cursor");
  }
});

overlay.addEventListener("mousedown", (e) => {
  if (e.button === 2 && state.tool !== "cursor") {
    e.preventDefault();
    e.stopPropagation();
    removeDraftShape();
    selectTool("cursor");
    return;
  }
  if (e.button !== 0) return;
  closePopover();
  if (syncEditBlocked() && state.tool !== "ruler" && !state.draft && !state.pathDraft) {
    // A viewer's drawing would never reach the room and would vanish on its next update.
    if (typeof syncViewOnlyNotice === "function") syncViewOnlyNotice();
    selectTool("cursor");
    return;
  }
  const { x: rawX, y: rawY } = localXY(e);
  const mag = applyMagnet(rawX, rawY, e.ctrlKey || e.metaKey);
  const { x, y } = mag;
  const shapes = getShapes();

  if (state.tool === "eraser") {
    for (let i = shapes.length - 1; i >= 0; i--) {
      if (hitTest(shapes[i], x, y)) {
        pushHistory();
        const removedId = shapes[i].id;
        shapes.splice(i, 1);
        if (state.selectedId === removedId) state.selectedId = null;
        saveDb();
        refreshStatus();
        refreshPropBar();
        nllLog("Deleted 1 shape(s)");
        break;
      }
    }
    return;
  }

  if (state.tool === "ruler") {
    rulerDown(x, y);
    return;
  }

  if (state.tool === "path" || state.tool === "polyline" || state.tool === "pattern" || state.tool === "ghostfeed") {
    if (!state.pathDraft) {
      pushHistory();
      state.pathDraft = buildShapeFromPreset(state.tool, [toChartPt(x, y), toChartPt(x, y)]);
      shapes.push(state.pathDraft);
    } else {
      state.pathDraft.pts.push(toChartPt(x, y));
    }
    saveDb();
    refreshStatus();
    return;
  }

  if (state.tool === "long" || state.tool === "short") {
    pushHistory();
    const isLong = state.tool === "long";
    const defW = Math.max(100, Math.min(200, chartRect.width * 0.16));
    const defH = Math.max(40, Math.min(90, chartRect.height * 0.12));
    const p0 = toChartPt(x, y);
    const p1 = toChartPt(x + defW, isLong ? y + defH : y - defH);
    const s = buildShapeFromPreset(state.tool, [p0, p1], { rrRatio: 1 });
    shapes.push(s);
    setSingleSelection(s.id);
    saveDb();
    refreshStatus();
    refreshPropBar();
    if (!state.config.stayInDrawingMode) selectTool("cursor");
    return;
  }

  if (["hline", "hray", "vline", "cross", "arrowup", "arrowdown", "pricelabel", "anchoredvwap", "anchoredvp", "text", "note", "comment", "signpost", "flag", "table", "sessions", "autolevels", "autofvg"].includes(state.tool)) {
    pushHistory();
    const placePt = state.tool === "signpost" ? snapSignpostToCandle(rawX, rawY) : { x, y };
    const s = buildShapeFromPreset(state.tool, [toChartPt(placePt.x, placePt.y)]);
    if (s.tool === "table") s._activeCell = { r: 0, c: 0 };
    shapes.push(s);
    setSingleSelection(s.id);
    saveDb();
    refreshStatus();
    refreshPropBar();
    if (!state.config.stayInDrawingMode) selectTool("cursor");
    if (["text", "note", "comment", "signpost"].includes(s.tool)) {
      const cx = e.clientX;
      const cy = e.clientY;
      requestAnimationFrame(() => openInlineShapeTextEditor(s, cx, cy, { isNew: true }));
    }
    return;
  }

  if (state.draft) {
    const s = state.draft.shape;
    const reqPts = TOOL_POINT_COUNTS[s.tool] || 2;
    if (state.draft.step < reqPts - 1) {
      s.pts[state.draft.step] = toChartPt(x, y);
      s.pts[state.draft.step + 1] = toChartPt(x, y);
      state.draft.step += 1;
      return;
    }
    if (reqPts > 2) {
      s.pts[state.draft.step] = toChartPt(x, y);
    } else {
      const anchor = toScreenPt(s.pts[0]);
      const snapped = applyShiftSnap(anchor, rawX, rawY, mag, e.shiftKey, s.tool);
      s.pts[1] = toChartPt(snapped.x, snapped.y);
    }
    state.draft = null;
    saveDb();
    refreshStatus();
    refreshPropBar();
    if (!state.config.stayInDrawingMode) selectTool("cursor");
    if (["callout", "textnote"].includes(s.tool)) {
      const cx = e.clientX;
      const cy = e.clientY;
      requestAnimationFrame(() => openInlineShapeTextEditor(s, cx, cy, { isNew: true }));
    }
    return;
  }

  pushHistory();
  const isFreehand = state.tool === "brush" || state.tool === "highlighter";
  const pt = toChartPt(x, y, { subBar: isFreehand });
  const s = buildShapeFromPreset(state.tool, [pt, { ...pt }]);
  shapes.push(s);
  setSingleSelection(s.id);
  if (isFreehand) {
    state.drag = { mode: "new", shape: s };
  } else {
    state.draft = { shape: s, step: 1, startX: e.clientX, startY: e.clientY, startTime: Date.now(), moved: false };
  }
  refreshStatus();
  refreshPropBar();
});

/** Ends a Path / Polyline / Pattern draft: drops the preview point and doubled clicks. */
function finishPathDraft() {
  const d = state.pathDraft;
  if (!d) return;
  d.pts.pop();
  if (d.tool !== "ghostfeed") {
    d.pts = cleanPathPoints(d.pts, (pt) => toScreenPt(pt));
    if (d.pts.length < 2) {
      const arr = getShapes();
      const idx = arr.indexOf(d);
      if (idx !== -1) arr.splice(idx, 1);
    }
  }
}

overlay.addEventListener("dblclick", () => {
  if (state.pathDraft) {
    finishPathDraft();
    state.pathDraft = null;
    saveDb();
    refreshStatus();
    if (!state.config.stayInDrawingMode) selectTool("cursor");
  }
});

window.addEventListener(
  "mousedown",
  (e) => {
    if (state.draggingUiBar) return;
    const tgtNode = /** @type {Node | null} */ (e.target);
    if (popover.style.display === "block" && !popover.contains(tgtNode)) {
      closePopover();
    }
    if (ctxMenu.style.display === "block" && !ctxMenu.contains(tgtNode) && !ctxSubmenu.contains(tgtNode)) {
      closeShapeContextMenu();
    }
    if (!state.nativeTvMode && state.tool !== "cursor" && !isUiTarget(e.target) && !isInsideChart(e.clientX, e.clientY) && !mapTvControl(e.target, e.clientX)) {
      selectTool("cursor");
      return;
    }
    if (state.replay && state.replay.picking && e.button === 0 && isChartAreaTarget(e.target) && isInsideChart(e.clientX, e.clientY)) {
      const tv = tvChart();
      if (tv) {
        const { x: rawX } = localXY(e);
        const idx = Math.round(tv.ts.coordinateToFloatIndex(rawX));
        e.stopPropagation();
        e.preventDefault();
        setReplayCut(idx);
        return;
      }
    }
    if (state.nativeTvMode || state.tool !== "cursor" || e.button !== 0 || !state.visible || state.drawingsHidden) return;
    if (!isChartAreaTarget(e.target) || !isInsideChart(e.clientX, e.clientY)) return;

    const { x: rawX, y: rawY } = localXY(e);
    const isCtrl = e.ctrlKey || e.metaKey;
    const { x, y } = applyMagnet(rawX, rawY, isCtrl);
    const shapes = getShapes();

    if (isCtrl) {
      e.stopPropagation();
      e.preventDefault();
      const curRes = getCurrentResolution();
      for (let i = shapes.length - 1; i >= 0; i--) {
        if (!isShapeVisible(shapes[i], curRes)) continue;
        if (hitTest(shapes[i], rawX, rawY)) {
          const id = shapes[i].id;
          if (state.selectedIds.has(id)) {
            state.selectedIds.delete(id);
            if (state.selectedId === id) state.selectedId = Array.from(state.selectedIds)[0] || null;
          } else {
            state.selectedIds.add(id);
            state.selectedId = id;
          }
          refreshPropBar();
          return;
        }
      }
      state.selectBox = { startX: rawX, startY: rawY, curX: rawX, curY: rawY, baseIds: e.shiftKey ? new Set(state.selectedIds) : new Set() };
      if (!e.shiftKey) clearSelection();
      refreshPropBar();
      return;
    }

    const curRes = getCurrentResolution();
    const sel = getSelectedShape();
    if (sel && isShapeVisible(sel, curRes) && state.selectedIds.size <= 1 && tryStartHandleOrPointDrag(sel, rawX, rawY, shapes, false)) {
      e.stopPropagation();
      e.preventDefault();
      return;
    }

    const INLINE_TEXT_HINT_TOOLS = ["trend", "infoline", "box", "circle", "ellipse", "triangle", "channel", "flatchannel", "disjointchannel", "hline", "hray", "vline"];
    for (let i = shapes.length - 1; i >= 0; i--) {
      const hit = shapes[i];
      if (!isShapeVisible(hit, curRes)) continue;
      if (tryStartHandleOrPointDrag(hit, rawX, rawY, shapes, true)) {
        e.stopPropagation();
        e.preventDefault();
        return;
      }
      const addTextHit =
        !hit.locked &&
        !state.config.lockAll &&
        state.selectedIds.has(hit.id) &&
        (hit.text || state.hoverId === hit.id) &&
        INLINE_TEXT_HINT_TOOLS.includes(hit.tool) &&
        typeof hitTestShapeText === "function" &&
        hitTestShapeText(hit, rawX, rawY);
      if (addTextHit) {
        e.stopPropagation();
        e.preventDefault();
        openInlineShapeTextEditor(hit, e.clientX, e.clientY);
        return;
      }
      const fibTextHit =
        !hit.locked &&
        !state.config.lockAll &&
        hit.tool === "fibo" &&
        state.selectedIds.has(hit.id) &&
        hitTestFibLevelText(hit, rawX, rawY);
      if (fibTextHit) {
        e.stopPropagation();
        e.preventDefault();
        openInlineShapeTextEditor(hit, e.clientX, e.clientY, { fibLevel: fibTextHit.lvl });
        return;
      }
      if (hitTest(hit, rawX, rawY)) {
        e.stopPropagation();
        e.preventDefault();
        if (hit.tool === "table") {
          const cell = hitTestTableCell(hit, rawX, rawY);
          if (cell) hit._activeCell = cell;
        }
        if (e.altKey && ["trend", "infoline", "box", "circle", "ellipse", "triangle", "channel", "flatchannel", "disjointchannel", "hline", "hray", "vline", "text", "textnote", "pricenote", "note", "callout", "comment", "signpost", "table"].includes(hit.tool)) {
          setSingleSelection(hit.id);
          refreshPropBar();
          const cellOpts = hit.tool === "table" ? { row: hit._activeCell?.r ?? 0, col: hit._activeCell?.c ?? 0 } : undefined;
          openInlineShapeTextEditor(hit, e.clientX, e.clientY, cellOpts);
          return;
        }
        if (!state.selectedIds.has(hit.id)) {
          setSingleSelection(hit.id);
        } else {
          state.selectedId = hit.id;
        }
        refreshPropBar();
        const movingShapes = syncEditBlocked() ? [] : getSelectedShapes().filter((sh) => !sh.locked && !state.config.lockAll);
        if (syncEditBlocked() && typeof syncViewOnlyNotice === "function") syncViewOnlyNotice();
        if (movingShapes.length) {
          setChartCursor("grabbing");
          state.drag = {
            mode: "move",
            shape: hit,
            startX: rawX,
            startY: rawY,
            preDragSnap: JSON.stringify(shapes),
            origAll: movingShapes.map((sh) => ({ shape: sh, origScreenPts: toShapeScreenPts(sh) })),
          };
        }
        return;
      }
    }

    if (state.selectedId || state.selectedIds.size) {
      clearSelection();
      refreshPropBar();
    }
  },
  true
);

window.addEventListener(
  "dblclick",
  (e) => {
    if (state.nativeTvMode || state.tool !== "cursor" || !state.visible || state.drawingsHidden) return;
    if (!isChartAreaTarget(e.target) || !isInsideChart(e.clientX, e.clientY)) return;
    const { x: rawX, y: rawY } = localXY(e);
    const mag = applyMagnet(rawX, rawY, e.ctrlKey || e.metaKey);
    const x = mag.x;
    const y = mag.y;
    const shapes = getShapes();
    for (let i = shapes.length - 1; i >= 0; i--) {
      const sh = shapes[i];
      const textHit = ["trend", "infoline", "box", "circle", "ellipse", "triangle", "channel", "flatchannel", "disjointchannel", "hline", "hray", "vline", "text", "textnote", "pricenote", "note", "callout", "comment", "signpost"].includes(sh.tool) && hitTestShapeText(sh, rawX, rawY);
      const fibTextHit = sh.tool === "fibo" ? hitTestFibLevelText(sh, rawX, rawY) : null;
      if (hitTest(sh, x, y) || textHit || fibTextHit) {
        e.stopPropagation();
        e.preventDefault();
        const hit = sh;
        setSingleSelection(hit.id);
        refreshPropBar();
        if (hit.tool === "table") {
          const cell = hitTestTableCell(hit, rawX, rawY) || { r: 0, c: 0 };
          hit._activeCell = cell;
          openInlineShapeTextEditor(hit, e.clientX, e.clientY, { row: cell.r, col: cell.c });
        } else if (fibTextHit) {
          openInlineShapeTextEditor(hit, e.clientX, e.clientY, { fibLevel: fibTextHit.lvl });
        } else if (textHit) {
          openInlineShapeTextEditor(hit, e.clientX, e.clientY);
        } else {
          openSettingsModal(hit);
        }
        return;
      }
    }
  },
  true
);

const cursorStyleEl = document.createElement("style");
cursorStyleEl.id = "tvd-cursor-style";
document.head.appendChild(cursorStyleEl);
let lastChartCursor = "";

function setChartCursor(cur) {
  if (cur === lastChartCursor) return;
  lastChartCursor = cur;
  cursorStyleEl.textContent = cur
    ? `.chart-gui-wrapper, .chart-gui-wrapper *, .layout__area--center canvas { cursor: ${cur} !important; }`
    : "";
}

function getBoxHandleCursor(key) {
  if (key === "nw" || key === "se") return "nwse-resize";
  if (key === "ne" || key === "sw") return "nesw-resize";
  if (key === "n" || key === "s") return "ns-resize";
  if (key === "w" || key === "e") return "ew-resize";
  return "pointer";
}

function getPointCursor(shape, ptIdx) {
  if (ptIdx === "tp" || ptIdx === "sl" || shape.tool === "hline" || shape.tool === "hray") return "ns-resize";
  if (ptIdx === "lsWidth") return "ew-resize";
  if (shape.tool === "vline" || shape.tool === "daterange") return "ew-resize";
  return "pointer";
}

function resolveHoverState(shapes, sx, sy) {
  const curRes = getCurrentResolution();
  const sel = getSelectedShape();
  if (sel && isShapeVisible(sel, curRes) && state.selectedIds.size <= 1 && !sel.locked && !state.config.lockAll) {
    const bh = hitTestBoxHandle(sel, sx, sy);
    if (bh) return { hoverId: sel.id, cursor: getBoxHandleCursor(bh.key) };
    const ptIdx = hitTestPoint(sel, sx, sy);
    if (ptIdx !== -1) return { hoverId: sel.id, cursor: getPointCursor(sel, ptIdx) };
  }
  for (let i = shapes.length - 1; i >= 0; i--) {
    const sh = shapes[i];
    if (!isShapeVisible(sh, curRes)) continue;
    if (!sh.locked && !state.config.lockAll) {
      const bh = hitTestBoxHandle(sh, sx, sy);
      if (bh) return { hoverId: sh.id, cursor: getBoxHandleCursor(bh.key) };
      const ptIdx = hitTestPoint(sh, sx, sy);
      if (ptIdx !== -1) return { hoverId: sh.id, cursor: getPointCursor(sh, ptIdx) };
    }
    const isShapeTextVisible = sh.text || (state.selectedIds.has(sh.id) && state.hoverId === sh.id);
    if (sh.tool === "fibo") {
      const ft = hitTestFibLevelText(sh, sx, sy);
      if (ft && (state.selectedIds.has(sh.id) || (sh.fibLevelTexts && sh.fibLevelTexts[ft.lvl]))) {
        return { hoverId: sh.id, hoverFibLevel: ft.lvl, cursor: sh.locked || state.config.lockAll ? "default" : "text" };
      }
      if (hitTest(sh, sx, sy)) {
        const fl = state.selectedIds.has(sh.id) ? hitTestFibLevelLine(sh, sx, sy) : null;
        return { hoverId: sh.id, hoverFibLevel: fl, cursor: sh.locked || state.config.lockAll ? "pointer" : "grab" };
      }
      continue;
    }
    if (isShapeTextVisible && typeof hitTestShapeText === "function" && hitTestShapeText(sh, sx, sy) && !["text", "textnote", "pricenote", "note", "callout", "comment", "signpost"].includes(sh.tool)) {
      return { hoverId: sh.id, hoverFibLevel: null, cursor: sh.locked || state.config.lockAll ? "default" : "text" };
    }
    if (hitTest(sh, sx, sy)) {
      return { hoverId: sh.id, hoverFibLevel: null, cursor: sh.locked || state.config.lockAll ? "pointer" : "grab" };
    }
  }
  return { hoverId: null, hoverFibLevel: null, cursor: "" };
}

window.addEventListener(
  "mousemove",
  (e) => {
    if (state.draggingUiBar) {
      state.hoverId = null;
      state.hoverFibLevel = null;
      state.magnetSnap = null;
      setChartCursor("");
      return;
    }
    const raw = localXY(e);
    const rawX = raw.x;
    const rawY = raw.y;
    const clamped = clampToChart(rawX, rawY);
    if (state.replay && state.replay.picking) {
      const tv = tvChart();
      if (tv) {
        const bars = tv.series.bars();
        const idx = Math.max(bars.firstIndex(), Math.min(bars.lastIndex(), Math.round(tv.ts.coordinateToFloatIndex(clamped.x))));
        state.replay.hoverIdx = idx;
        setChartCursor("col-resize");
      }
      return;
    }
    const mag = applyMagnet(clamped.x, clamped.y, e.ctrlKey || e.metaKey);
    const x = mag.x;
    const y = mag.y;
    if (state.selectBox) {
      state.magnetSnap = null;
      state.selectBox.curX = rawX;
      state.selectBox.curY = rawY;
      const minX = Math.min(state.selectBox.startX, rawX);
      const maxX = Math.max(state.selectBox.startX, rawX);
      const minY = Math.min(state.selectBox.startY, rawY);
      const maxY = Math.max(state.selectBox.startY, rawY);
      const nextSet = new Set(state.selectBox.baseIds);
      for (const sh of getShapes()) {
        if (shapeIntersectsBox(sh, minX, maxX, minY, maxY)) nextSet.add(sh.id);
      }
      state.selectedIds = nextSet;
      state.selectedId = Array.from(nextSet)[0] || null;
      return;
    }
    if (state.ruler && !state.ruler.done) {
      state.magnetSnap = mag.snapped ? { x, y } : null;
      rulerMove(x, y);
      return;
    }
    if (state.pathDraft) {
      state.magnetSnap = mag.snapped ? { x, y } : null;
      const pts = state.pathDraft.pts;
      pts[pts.length - 1] = toChartPt(e.shiftKey ? snapXToCandle(x) : x, y);
      return;
    }
    if (state.draft) {
      const s = state.draft.shape;
      state.magnetSnap = mag.snapped ? { x, y } : null;
      const draftDist = Math.hypot(e.clientX - state.draft.startX, e.clientY - state.draft.startY);
      const draftElapsed = Date.now() - (state.draft.startTime || 0);
      if ((draftElapsed > 150 && draftDist > 14) || draftDist > 48) {
        state.draft.moved = true;
      }
      const reqPts = TOOL_POINT_COUNTS[s.tool] || 2;
      if (reqPts > 2 && state.draft.step >= 2) {
        s.pts[state.draft.step] = toChartPt(e.shiftKey ? snapXToCandle(x) : x, y);
      } else {
        const anchor = toScreenPt(s.pts[0]);
        const snapped = applyShiftSnap(anchor, clamped.x, clamped.y, mag, e.shiftKey, s.tool);
        state.magnetSnap = snapped.snapPt;
        s.pts[1] = toChartPt(snapped.x, snapped.y);
      }
      return;
    }
    if (state.drag) {
      const s = state.drag.shape;
      if (state.drag.mode === "new") {
        if (s.tool === "brush" || s.tool === "highlighter") {
          state.magnetSnap = null;
          const evs = /** @type {any} */ (e).getCoalescedEvents ? /** @type {any} */ (e).getCoalescedEvents() : [e];
          for (const ce of evs) {
            const lp = clampToChart(ce.clientX - chartRect.left, ce.clientY - chartRect.top);
            const lastPt = s.pts[s.pts.length - 1];
            if (lastPt) {
              const lsp = toScreenPt(lastPt, { subBar: true });
              if (Math.hypot(lp.x - lsp.x, lp.y - lsp.y) < 2.5) continue;
            }
            s.pts.push(toChartPt(lp.x, lp.y, { subBar: true }));
          }
        } else {
          const anchor = toScreenPt(s.pts[0]);
          const snapped = applyShiftSnap(anchor, clamped.x, clamped.y, mag, e.shiftKey, s.tool);
          state.magnetSnap = snapped.snapPt;
          s.pts[1] = toChartPt(snapped.x, snapped.y);
        }
      } else if (state.drag.mode === "tp") {
        state.magnetSnap = mag.snapped ? { x, y } : null;
        const a = toScreenPt(s.pts[0]);
        const b = toScreenPt(s.pts[1] || s.pts[0]);
        const riskPx = Math.max(Math.abs(b.y - a.y), 1);
        const tpPx = s.tool === "long" ? Math.max(2, a.y - y) : Math.max(2, y - a.y);
        s.rrRatio = Math.max(0.01, tpPx / riskPx);
      } else if (state.drag.mode === "sl") {
        state.magnetSnap = mag.snapped ? { x, y } : null;
        const a = toScreenPt(s.pts[0]);
        const b = toScreenPt(s.pts[1] || s.pts[0]);
        const entryP = s.pts[0]?.price;
        const oldSlP = s.pts[1]?.price;
        const oldTpDist = entryP != null && oldSlP != null ? Math.abs(entryP - oldSlP) * (s.rrRatio || 1) : null;
        const slY = s.tool === "long" ? Math.max(a.y + 2, y) : Math.min(a.y - 2, y);
        s.pts[1] = toChartPt(b.x, slY);
        const newSlP = s.pts[1]?.price;
        if (oldTpDist != null && oldTpDist > 0 && entryP != null && newSlP != null) {
          const newRisk = Math.abs(entryP - newSlP);
          if (newRisk > 0) {
            s.rrRatio = Math.max(0.01, oldTpDist / newRisk);
          }
        }
      } else if (state.drag.mode === "lsWidth") {
        state.magnetSnap = null;
        const a = toScreenPt(s.pts[0]);
        const b = toScreenPt(s.pts[1] || s.pts[0]);
        const nx = Math.max(a.x + 8, x);
        s.pts[1] = toChartPt(nx, b.y);
      } else if (state.drag.mode === "tableHandle") {
        state.magnetSnap = null;
        const ob = state.drag.origBounds;
        const k = state.drag.key;
        let nx = ob.x;
        let ny = ob.y;
        let nw = ob.w;
        let nh = ob.h;
        if (k.includes("e")) nw = Math.max(90, rawX - ob.x);
        if (k.includes("w")) {
          const right = ob.x + ob.w;
          nx = Math.min(rawX, right - 90);
          nw = right - nx;
        }
        if (k.includes("s")) nh = Math.max(48, rawY - ob.y);
        if (k.includes("n")) {
          const bot = ob.y + ob.h;
          ny = Math.min(rawY, bot - 48);
          nh = bot - ny;
        }
        const scaleX = nw / Math.max(1, ob.w);
        const scaleY = nh / Math.max(1, ob.h);
        s.columnWidths = state.drag.origColWidths.map((w) => Math.max(32, Math.round(w * scaleX)));
        s.rowHeights = state.drag.origRowHeights.map((h) => Math.max(24, Math.round(h * scaleY)));
        s.pts[0] = toChartPt(nx, ny);
      } else if (state.drag.mode === "boxHandle") {
        state.magnetSnap = mag.snapped ? { x, y } : null;
        const cMin = toScreenPt(state.drag.origChartMin);
        const cMax = toScreenPt(state.drag.origChartMax);
        let x1 = cMin.x;
        let x2 = cMax.x;
        let y1 = cMin.y;
        let y2 = cMax.y;
        const k = state.drag.key;
        if (k.includes("w")) x1 = e.shiftKey ? snapXToCandle(x) : x;
        if (k.includes("e")) x2 = e.shiftKey ? snapXToCandle(x) : x;
        if (k.includes("n")) y1 = y;
        if (k.includes("s")) y2 = y;
        const ax = state.drag.flipX ? x2 : x1;
        const bx = state.drag.flipX ? x1 : x2;
        const ay = state.drag.flipY ? y2 : y1;
        const by = state.drag.flipY ? y1 : y2;
        s.pts[0] = toChartPt(ax, ay);
        s.pts[1] = toChartPt(bx, by);
      } else if (state.drag.mode === "channelHandle") {
        const [oa, ob, oc] = state.drag.origChartPts.map(toScreenPt);
        const key = state.drag.key;
        state.magnetSnap = mag.snapped ? { x, y } : null;
        if (s.tool === "channel" || s.tool === "fibchannel") {
          // TradingView-style parallel channel:
          //  - corner handles rotate/stretch their own line around the opposite corner,
          //    the other line follows so the channel width stays the same;
          //  - middle handles move one line only, changing the width.
          // The third point is always re-anchored at A's x so the width never drifts.
          // Width from the original points re-projected now, so it stays right while the chart scrolls.
          const off = getChannelOffset(s, oa, ob, oc);
          const setChannel = (na, nb, dyOff) => {
            s.pts[0] = toChartPt(na.x, na.y);
            s.pts[1] = toChartPt(nb.x, nb.y);
            s.pts[2] = toChartPt(na.x, na.y + dyOff);
          };
          if (key === 0 || key === 1) {
            const snapped = applyShiftSnap(key === 0 ? ob : oa, clamped.x, clamped.y, mag, e.shiftKey, s.tool);
            state.magnetSnap = snapped.snapPt;
            const np = { x: snapped.x, y: snapped.y };
            if (key === 0) setChannel(np, ob, off);
            else setChannel(oa, np, off);
          } else if (key === "p2a" || key === "p2b") {
            const other = key === "p2a" ? { x: ob.x, y: ob.y + off } : { x: oa.x, y: oa.y + off };
            const snapped = applyShiftSnap(other, clamped.x, clamped.y, mag, e.shiftKey, s.tool);
            state.magnetSnap = snapped.snapPt;
            const np = { x: snapped.x, y: snapped.y - off };
            if (key === "p2a") setChannel(np, ob, off);
            else setChannel(oa, np, off);
          } else if (key === "m1") {
            const deltaY = y - (oa.y + ob.y) / 2;
            setChannel({ x: oa.x, y: oa.y + deltaY }, { x: ob.x, y: ob.y + deltaY }, off - deltaY);
          } else if (key === "m2") {
            setChannel(oa, ob, y - (oa.y + ob.y) / 2);
          }
        } else if ((key === 0 || key === 1) && s.tool !== "disjointchannel") {
          s.pts[key] = toChartPt(x, y);
        } else if (s.tool === "flatchannel") {
          if (key === "p2a") {
            s.pts[0] = toChartPt(x, oa.y);
            s.pts[2] = toChartPt(x, y);
          } else if (key === "p2b") {
            s.pts[1] = toChartPt(x, ob.y);
            s.pts[2] = toChartPt(x, y);
          }
        } else if (s.tool === "disjointchannel") {
          const r = disjointChannelDrag(key, oa, ob, oc, x, y);
          s.pts[0] = toChartPt(r.a.x, r.a.y);
          s.pts[1] = toChartPt(r.b.x, r.b.y);
          s.pts[2] = toChartPt(r.c.x, r.c.y);
        }
        setChartCursor(key === "m1" || key === "m2" ? "ns-resize" : "grabbing");
      } else if (state.drag.mode === "pt") {
        let nx = x, ny = y;
        if ((s.tool === "long" || s.tool === "short") && state.drag.ptIdx === 0 && s.pts.length >= 2) {
          state.magnetSnap = mag.snapped ? { x, y } : null;
          const isLong = s.tool === "long";
          const aOld = toScreenPt(s.pts[0]);
          const bOld = toScreenPt(s.pts[1]);
          const oldEntryP = s.pts[0]?.price;
          const slP = s.pts[1]?.price;
          const rr = s.rrRatio || 1;
          const oldTpP = oldEntryP != null && slP != null
            ? (isLong ? oldEntryP + Math.abs(oldEntryP - slP) * rr : oldEntryP - Math.abs(oldEntryP - slP) * rr)
            : null;
          const riskPx = Math.max(Math.abs(bOld.y - aOld.y), 1);
          const tpY = isLong ? aOld.y - riskPx * rr : aOld.y + riskPx * rr;
          const slY = isLong ? aOld.y + riskPx : aOld.y - riskPx;
          ny = isLong
            ? Math.max(tpY + 2, Math.min(slY - 2, ny))
            : Math.max(slY + 2, Math.min(tpY - 2, ny));
          s.pts[0] = toChartPt(nx, ny);
          const newEntryP = s.pts[0]?.price;
          if (oldTpP != null && newEntryP != null && slP != null) {
            const newRisk = Math.abs(newEntryP - slP);
            const newTpDist = Math.abs(oldTpP - newEntryP);
            if (newRisk > 0 && newTpDist > 0) {
              s.rrRatio = Math.max(0.01, newTpDist / newRisk);
            }
          }
          setChartCursor("grabbing");
        } else {
          if (s.pts.length >= 2 && (state.drag.ptIdx === 0 || state.drag.ptIdx === 1)) {
            const anchor = toScreenPt(s.pts[state.drag.ptIdx === 0 ? 1 : 0]);
            const snapped = applyShiftSnap(anchor, clamped.x, clamped.y, mag, e.shiftKey, s.tool);
            state.magnetSnap = snapped.snapPt;
            nx = snapped.x;
            ny = snapped.y;
          } else {
            state.magnetSnap = mag.snapped ? { x, y } : null;
            if (e.shiftKey) nx = snapXToCandle(x);
          }
          s.pts[state.drag.ptIdx] = toChartPt(nx, ny);
          if (s.tool === "barspattern") s.patternBars = null;
          setChartCursor("grabbing");
        }
      } else if (state.drag.mode === "move") {
        const dx = rawX - state.drag.startX;
        const dy = rawY - state.drag.startY;
        const moveItems = state.drag.origAll || [{ shape: s, origScreenPts: state.drag.origScreenPts }];
        const forceMag = e.ctrlKey || e.metaKey;
        if (moveItems.length === 1 && moveItems[0].origScreenPts.length === 1 && moveItems[0].shape.tool === "signpost") {
          const p0 = moveItems[0].origScreenPts[0];
          const snappedPt = snapSignpostToCandle(p0.x + dx, p0.y + dy);
          state.magnetSnap = snappedPt.snapped ? { x: snappedPt.x, y: snappedPt.y } : null;
          moveItems[0].shape.pts = [toChartPt(snappedPt.x, snappedPt.y)];
        } else if (moveItems.length === 1 && moveItems[0].origScreenPts.length === 1 && (state.magnet || forceMag)) {
          const p0 = moveItems[0].origScreenPts[0];
          const clampedPt = clampToChart(p0.x + dx, p0.y + dy);
          const snappedPt = applyMagnet(clampedPt.x, clampedPt.y, forceMag);
          state.magnetSnap = snappedPt.snapped ? { x: snappedPt.x, y: snappedPt.y } : null;
          moveItems[0].shape.pts = [toChartPt(snappedPt.x, snappedPt.y)];
        } else {
          state.magnetSnap = null;
          const tv = e.shiftKey ? tvChart() : null;
          const dBars = tv ? Math.round(tv.ts.coordinateToFloatIndex(rawX)) - Math.round(tv.ts.coordinateToFloatIndex(state.drag.startX)) : null;
          for (const item of moveItems) {
            const isFreehand = item.shape.tool === "brush" || item.shape.tool === "highlighter";
            item.shape.pts = item.origScreenPts.map((p) => {
              let nx = p.x + dx;
              if (tv && dBars !== null) {
                const bx = tv.ts.indexToCoordinate(Math.round(tv.ts.coordinateToFloatIndex(p.x)) + dBars);
                if (Number.isFinite(bx)) nx = bx;
              }
              return toChartPt(nx, p.y + dy, { subBar: isFreehand });
            });
          }
        }
        setChartCursor("grabbing");
      }
      return;
    }
    if (state.nativeTvMode || state.tool === "cursor") {
      if (overlay.style.pointerEvents !== "none") overlay.style.pointerEvents = "none";
    } else {
      overlay.style.pointerEvents = isTvSidebarToggleAt(e.clientX, e.clientY) ? "none" : "auto";
    }
    if (!state.nativeTvMode && state.tool !== "cursor" && isInsideChart(e.clientX, e.clientY)) {
      if (state.tool === "signpost") {
        const sp = snapSignpostToCandle(rawX, rawY);
        state.magnetSnap = sp.snapped ? { x: sp.x, y: sp.y } : null;
      } else {
        state.magnetSnap = mag.snapped ? { x, y } : null;
      }
    } else {
      state.magnetSnap = null;
    }
    if (!state.nativeTvMode && state.tool === "cursor" && state.visible && !state.drawingsHidden && isInsideChart(e.clientX, e.clientY) && !isUiTarget(e.target)) {
      const hover = resolveHoverState(getShapes(), rawX, rawY);
      state.hoverId = hover.hoverId;
      state.hoverFibLevel = hover.hoverFibLevel ?? null;
      setChartCursor(hover.cursor);
    } else {
      state.hoverId = null;
      state.hoverFibLevel = null;
      setChartCursor("");
    }
  },
  true
);

window.addEventListener(
  "mouseup",
  () => {
    setChartCursor("");
    state.magnetSnap = null;
    if (state.selectBox) {
      state.selectBox = null;
      refreshPropBar();
      return;
    }
    // Press at A, drag, release at B: anchor B for 3+ point tools (like TradingView),
    // then the next point follows the mouse until the next click.
    if (state.draft && state.draft.moved && state.draft.step === 1 && TOOL_POINT_COUNTS[state.draft.shape.tool] > 2) {
      const s = state.draft.shape;
      s.pts[2] = { ...s.pts[1] };
      state.draft.step = 2;
      return;
    }
    if (state.draft && state.draft.moved && !(TOOL_POINT_COUNTS[state.draft.shape.tool] > 2)) {
      const doneShape = state.draft.shape;
      state.draft = null;
      saveDb();
      refreshStatus();
      refreshPropBar();
      if (!state.config.stayInDrawingMode) selectTool("cursor");
      if (["callout", "textnote"].includes(doneShape.tool)) {
        requestAnimationFrame(() => openInlineShapeTextEditor(doneShape, 0, 0, { isNew: true }));
      }
      return;
    }
    if (!state.drag) return;
    const mode = state.drag.mode;
    const preDragSnap = state.drag.preDragSnap;
    state.drag = null;
    if (preDragSnap && preDragSnap !== JSON.stringify(getShapes())) {
      pushHistory(preDragSnap);
    }
    saveDb();
    refreshStatus();
    refreshPropBar();
    if (mode === "new" && !state.config.stayInDrawingMode) {
      selectTool("cursor");
    }
  },
  true
);

window.addEventListener(
  "contextmenu",
  (e) => {
    if (state.nativeTvMode || state.tool !== "cursor" || !state.visible || state.drawingsHidden) return;
    if (isUiTarget(e.target) || !isChartAreaTarget(e.target) || !isInsideChart(e.clientX, e.clientY)) {
      closeShapeContextMenu();
      return;
    }
    const { x: rawX, y: rawY } = localXY(e);
    const shapes = getShapes();
    const curRes = getCurrentResolution();
    for (let i = shapes.length - 1; i >= 0; i--) {
      const hit = shapes[i];
      if (!isShapeVisible(hit, curRes)) continue;
      if (hitTest(hit, rawX, rawY)) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (!state.selectedIds.has(hit.id)) {
          setSingleSelection(hit.id);
          refreshPropBar();
        }
        openShapeContextMenu(e.clientX, e.clientY);
        return;
      }
    }
    closeShapeContextMenu();
  },
  true
);

window.addEventListener(
  "keydown",
  (e) => {
    if (!e.isTrusted) return;
    if (e.key === "Escape") {
      if (ctxMenu.style.display === "block") closeShapeContextMenu();
      if (typeof closeObjectTreeModal === "function" && objectTreeOpen) closeObjectTreeModal();
      if (typeof closeAlertModal === "function" && alertModalOpen) closeAlertModal();
    }
    const keyTarget = /** @type {HTMLElement | null} */ (e.target);
    if (keyTarget && (keyTarget.tagName === "INPUT" || keyTarget.tagName === "TEXTAREA" || keyTarget.isContentEditable)) {
      if (e.key === "Escape" && modalCtx) closeSettingsModal(false);
      return;
    }
    const sc = state.config.shortcuts || DEFAULT_SHORTCUTS;
    const combo = formatShortcutCombo(e);
    const matchSc = (id) => combo && sc[id] && combo.toLowerCase() === sc[id].toLowerCase();
    if (!state.nativeTvMode && handleFeatureKeydown(e, combo)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }

    if (matchSc("toggleMode")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      setNativeTvMode(!state.nativeTvMode);
      return;
    }
    if (state.nativeTvMode) return;

    if (matchSc("openSettings")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      openSettingsModal(null);
      return;
    }
    if (matchSc("journalSnapshot")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      takeJournalSnapshot();
      return;
    }
    if (matchSc("toggleStay")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      state.config.stayInDrawingMode = !state.config.stayInDrawingMode;
      saveConfig();
      refreshStatus();
      return;
    }
    if (matchSc("toggleMagnet")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      state.magnet = !state.magnet;
      refreshStatus();
      return;
    }
    if (matchSc("toggleLockAll")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      state.config.lockAll = !state.config.lockAll;
      saveConfig();
      refreshStatus();
      return;
    }
    if (matchSc("toggleHideAll")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      state.drawingsHidden = !state.drawingsHidden;
      refreshStatus();
      return;
    }
    if (matchSc("cancelDraw") || e.key === "Escape") {
      if (modalCtx) {
        closeSettingsModal(false);
        return;
      }
      if (clearRuler() && state.tool === "ruler") {
        selectTool("cursor");
        return;
      }
      if (state.replay && state.replay.picking) {
        if (state.replay.cutTime != null) {
          state.replay.picking = false;
          refreshReplayBar();
        } else {
          stopReplay();
        }
        return;
      }
      removeDraftShape();
      state.selectBox = null;
      if (state.pathDraft && state.pathDraft.tool === "ghostfeed" && state.pathDraft.pts.length >= 3) {
        state.pathDraft.pts.pop();
        state.pathDraft = null;
        saveDb();
      } else {
        if (state.pathDraft) {
          const arr = getShapes();
          const idx = arr.indexOf(state.pathDraft);
          if (idx !== -1) arr.splice(idx, 1);
        }
        state.pathDraft = null;
      }
      clearSelection();
      refreshPropBar();
      selectTool("cursor");
      return;
    }
    if (state.replay && state.replay.active && !state.replay.picking && state.replay.cutTime != null && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.code === "Space") {
        e.preventDefault();
        e.stopImmediatePropagation();
        toggleReplayPlay();
        return;
      }
      if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && !state.selectedId && !state.selectedIds.size) {
        e.preventDefault();
        e.stopImmediatePropagation();
        stepReplay(e.key === "ArrowRight" ? 1 : -1);
        return;
      }
    }
    if ((matchSc("deleteSelected") || e.key === "Backspace") && (state.selectedId || state.selectedIds.size)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      deleteSelectedShapes();
      return;
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.key.toLowerCase() === "a") {
      const sel = getSelectedShape();
      if (sel && isAlertSupportedTool(sel.tool) && typeof openAlertModal === "function") {
        e.preventDefault();
        e.stopImmediatePropagation();
        openAlertModal(sel);
        return;
      }
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
      const ck = e.key.toLowerCase();
      if (ck === "c" && (state.selectedId || state.selectedIds.size)) {
        if (copySelectedShapes()) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
      }
      if (ck === "v" && Array.isArray(state.clipboard) && state.clipboard.length) {
        if (pasteClipboardShapes()) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
      }
    }
    if (matchSc("undo")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      undoAction();
      return;
    }
    const k = e.key.toLowerCase();
    if (matchSc("redo") || ((e.ctrlKey || e.metaKey) && k === "z" && e.shiftKey)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      redoAction();
      return;
    }
    if (matchSc("duplicate") && state.selectedId) {
      e.preventDefault();
      e.stopImmediatePropagation();
      propCloneBtn.click();
      return;
    }
    if (combo) {
      for (const [toolId, bound] of Object.entries(sc)) {
        if (GENERAL_SHORTCUT_IDS.includes(toolId) || !bound) continue;
        if (combo.toLowerCase() === bound.toLowerCase()) {
          e.preventDefault();
          e.stopImmediatePropagation();
          selectTool(toolId);
          return;
        }
      }
    }
  },
  true
);

(function installTvSnapshotHook() {
  if (HTMLCanvasElement.prototype.__nllHooked) return;
  HTMLCanvasElement.prototype.__nllHooked = true;
  let snapshotPendingUntil = 0;
  let snapshotMenuOpenUntil = 0;

  document.addEventListener(
    "pointerdown",
    (e) => {
      const target = /** @type {Element | null} */ (e.target);
      if (!target || !target.closest) return;
      if (target.closest('[data-name="take-a-snapshot"], [aria-label*="snapshot" i]')) {
        snapshotMenuOpenUntil = Date.now() + 10000;
        snapshotPendingUntil = Date.now() + 4500;
      } else if (Date.now() < snapshotMenuOpenUntil) {
        snapshotPendingUntil = Date.now() + 4500;
      }
    },
    true
  );

  document.addEventListener(
    "keydown",
    (e) => {
      if (e.code === "KeyS" && (e.altKey || (e.ctrlKey && e.shiftKey))) {
        snapshotPendingUntil = Date.now() + 4500;
      }
    },
    true
  );

  function refineCanvasOffset(tctx, targetCanvas, dx, dy, dw, dh) {
    if (!chartPane) return { dx, dy };
    let cctx = null;
    try { cctx = chartPane.getContext("2d"); } catch {}
    if (!cctx || !chartPane.width || !chartPane.height) return { dx, dy };
    const ratioX = dw / chartPane.width;
    const ratioY = dh / chartPane.height;
    if (Math.abs(ratioX - 1) > 0.08 || Math.abs(ratioY - 1) > 0.08) return { dx, dy };
    const pw = 40;
    const ph = 40;
    const candidates = [];
    for (const fx of [0.28, 0.44, 0.6, 0.76]) {
      for (const fy of [0.3, 0.5, 0.7]) {
        const sx = Math.floor(chartPane.width * fx - pw / 2);
        const sy = Math.floor(chartPane.height * fy - ph / 2);
        if (sx < 0 || sy < 0 || sx + pw > chartPane.width || sy + ph > chartPane.height) continue;
        try {
          const data = cctx.getImageData(sx, sy, pw, ph).data;
          let score = 0;
          const r0 = data[0], g0 = data[1], b0 = data[2];
          for (let i = 0; i < data.length; i += 16) {
            score += Math.abs(data[i] - r0) + Math.abs(data[i + 1] - g0) + Math.abs(data[i + 2] - b0);
          }
          if (score >= 400) candidates.push({ sx, sy, data, score });
        } catch {
          return { dx, dy };
        }
      }
    }
    if (!candidates.length) return { dx, dy };
    candidates.sort((a, b) => b.score - a.score);
    const searchX = 16;
    const searchY = 24;
    const patches = [];
    for (const c of candidates) {
      if (patches.length >= 3) break;
      const estX = Math.round(dx + c.sx * ratioX);
      const estY = Math.round(dy + c.sy * ratioY);
      const x0 = estX - searchX;
      const y0 = estY - searchY;
      const tw = pw + searchX * 2;
      const th = ph + searchY * 2;
      if (x0 < 0 || y0 < 0 || x0 + tw > targetCanvas.width || y0 + th > targetCanvas.height) continue;
      try {
        const tData = tctx.getImageData(x0, y0, tw, th).data;
        patches.push({ sData: c.data, tData, tw });
      } catch {
        return { dx, dy };
      }
    }
    if (!patches.length) return { dx, dy };
    const evalPatches = (ox, oy, step, limit) => {
      let sad = 0;
      const txBase = ox + searchX;
      const tyBase = oy + searchY;
      for (let k = 0; k < patches.length; k++) {
        const p = patches[k];
        const sData = p.sData;
        const tData = p.tData;
        const tw = p.tw;
        for (let py = 0; py < ph; py += step) {
          const sRow = py * pw;
          const tRow = (tyBase + py) * tw + txBase;
          for (let px = 0; px < pw; px += step) {
            const si = (sRow + px) * 4;
            const ti = (tRow + px) * 4;
            sad +=
              Math.abs(sData[si] - tData[ti]) +
              Math.abs(sData[si + 1] - tData[ti + 1]) +
              Math.abs(sData[si + 2] - tData[ti + 2]);
            if (sad >= limit) return sad;
          }
        }
      }
      return sad;
    };
    const coarseSamples = patches.length * Math.ceil(pw / 2) * Math.ceil(ph / 2);
    const baseCoarseSad = evalPatches(0, 0, 2, Infinity);
    if (baseCoarseSad <= coarseSamples * 3 * 1.5) return { dx, dy };
    let bestSad = baseCoarseSad;
    let bestOx = 0;
    let bestOy = 0;
    for (let oy = -searchY; oy <= searchY; oy++) {
      for (let ox = -searchX; ox <= searchX; ox++) {
        const sad = evalPatches(ox, oy, 2, bestSad);
        if (sad < bestSad) {
          bestSad = sad;
          bestOx = ox;
          bestOy = oy;
        }
      }
    }
    const fx0 = Math.max(-searchX, bestOx - 1);
    const fx1 = Math.min(searchX, bestOx + 1);
    const fy0 = Math.max(-searchY, bestOy - 1);
    const fy1 = Math.min(searchY, bestOy + 1);
    const baseFineSad = evalPatches(0, 0, 1, Infinity);
    let bestFineSad = baseFineSad;
    let fineOx = 0;
    let fineOy = 0;
    for (let oy = fy0; oy <= fy1; oy++) {
      for (let ox = fx0; ox <= fx1; ox++) {
        const sad = evalPatches(ox, oy, 1, bestFineSad);
        if (sad < bestFineSad) {
          bestFineSad = sad;
          fineOx = ox;
          fineOy = oy;
        }
      }
    }
    const fineSamples = patches.length * pw * ph;
    if (bestFineSad >= fineSamples * 3 * 14 || bestFineSad >= baseFineSad * 0.85) {
      return { dx, dy };
    }
    return { dx: dx + fineOx, dy: dy + fineOy };
  }

  function compositeOverlayOnto(targetCanvas) {
    if (!state.visible || state.drawingsHidden) return;
    if (!overlay || targetCanvas === overlay || targetCanvas.__nllComposited) return;
    if ("isConnected" in targetCanvas && targetCanvas.isConnected) return;
    if (Date.now() > snapshotPendingUntil) return;
    if (!chartRect.width || !chartRect.height || !overlay.width || !overlay.height) return;
    if (targetCanvas.width < chartRect.width * 0.8 || targetCanvas.height < chartRect.height * 0.8) return;
    const tctx = targetCanvas.getContext && targetCanvas.getContext("2d");
    if (!tctx) return;
    const oRect = overlay.getBoundingClientRect();
    if (!oRect.width || !oRect.height) return;
    let leftAxisWidth = 0;
    let topPaneTop = oRect.top;
    let bottomPaneBottom = oRect.bottom;
    for (const c of document.querySelectorAll("canvas")) {
      if (c === overlay || c === axisOverlay) continue;
      const cr = c.getBoundingClientRect();
      if (!cr.width || !cr.height) continue;
      if (
        cr.width >= 24 &&
        cr.width <= 180 &&
        Math.abs(cr.top - oRect.top) <= 3 &&
        Math.abs(cr.height - oRect.height) <= 3 &&
        Math.abs(cr.right - oRect.left) <= 4
      ) {
        leftAxisWidth = cr.width;
      }
      if (Math.abs(cr.left - oRect.left) <= 2 && Math.abs(cr.width - oRect.width) <= 2) {
        if (cr.top < topPaneTop) topPaneTop = cr.top;
        if (cr.bottom > bottomPaneBottom) bottomPaneBottom = cr.bottom;
      }
    }
    const rightAxisWidth = axisRect && axisRect.width ? axisRect.width : 0;
    const contentWidth = leftAxisWidth + oRect.width + rightAxisWidth;
    const contentHeight = Math.max(oRect.height, bottomPaneBottom - topPaneTop);
    const dpr = window.devicePixelRatio || 1;
    const rawScale = targetCanvas.width / contentWidth;
    const scale = Math.abs(rawScale - dpr) < 0.05 ? dpr : (Math.abs(rawScale - 1) < 0.05 ? 1 : rawScale);
    const extraH = targetCanvas.height / scale - contentHeight;
    let topOffsetPx = 0;
    if (extraH > 10) {
      topOffsetPx = Math.round((extraH >= 50 ? 27 : extraH * 0.4) * scale);
      try {
        const scanX = Math.floor(targetCanvas.width * 0.85);
        const startY = Math.max(2, Math.floor(14 * scale));
        const maxScanY = Math.min(Math.ceil(70 * scale), targetCanvas.height - 1);
        const img = tctx.getImageData(scanX, 0, 1, maxScanY).data;
        const baseIdx = 2 * 4;
        const r0 = img[baseIdx], g0 = img[baseIdx + 1], b0 = img[baseIdx + 2];
        for (let py = startY; py < maxScanY; py++) {
          const idx = py * 4;
          if (Math.abs(img[idx] - r0) + Math.abs(img[idx + 1] - g0) + Math.abs(img[idx + 2] - b0) > 4) {
            topOffsetPx = py;
            break;
          }
        }
      } catch {}
    }
    if (typeof renderOverlayNow === "function") {
      try { renderOverlayNow(); } catch {}
    }
    const baseDx = leftAxisWidth * scale;
    const baseDy = (oRect.top - topPaneTop) * scale + topOffsetPx;
    const dw = oRect.width * scale;
    const dh = oRect.height * scale;
    const refined = refineCanvasOffset(tctx, targetCanvas, baseDx, baseDy, dw, dh);
    try {
      tctx.save();
      tctx.setTransform(1, 0, 0, 1, 0, 0);
      tctx.drawImage(overlay, refined.dx, refined.dy, dw, dh);
      if (typeof drawNllWatermark === "function") {
        if (topOffsetPx >= 18 * scale) {
          drawNllWatermark(tctx, targetCanvas.width - 10 * scale, topOffsetPx / 2, scale, "rgba(178, 181, 190, 0.78)", false);
        } else {
          drawNllWatermark(tctx, refined.dx + dw - 8 * scale, refined.dy + dh - 12 * scale, scale, "rgba(120, 123, 134, 0.65)", true);
        }
      }
      tctx.restore();
      targetCanvas.__nllComposited = true;
      snapshotPendingUntil = 0;
      snapshotMenuOpenUntil = 0;
    } catch {}
  }

  const origToDataURL = HTMLCanvasElement.prototype.toDataURL;
  HTMLCanvasElement.prototype.toDataURL = function (...args) {
    compositeOverlayOnto(this);
    return origToDataURL.apply(this, args);
  };

  const origToBlob = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function (...args) {
    compositeOverlayOnto(this);
    return origToBlob.apply(this, args);
  };

  if (typeof OffscreenCanvas !== "undefined" && OffscreenCanvas.prototype.convertToBlob) {
    const origConvertToBlob = OffscreenCanvas.prototype.convertToBlob;
    OffscreenCanvas.prototype.convertToBlob = function (...args) {
      compositeOverlayOnto(this);
      return origConvertToBlob.apply(this, args);
    };
  }
})();

const TV_AD_STYLE_ID = "tvd-block-ads-style";
const TV_PAYWALL_FLAG = "tvd_paid_only_access";
const TV_SAFE_DIALOGS = new Set([
  "chart-settings-dialog",
  "indicators-dialog",
  "symbol-search-dialog",
  "legend-settings-dialog",
  "source-properties-dialog",
  "save-layout-dialog",
  "load-layout-dialog",
  "alerts-dialog",
  "object-tree-dialog",
  "confirm-dialog",
  "rename-dialog",
]);

function syncTvPaywallFlag(enabled) {
  try {
    const ft = window.TradingView && window.TradingView.FeatureToggle;
    if (enabled) {
      localStorage.setItem(`forcefeaturetoggle.${TV_PAYWALL_FLAG}`, "false");
      if (ft && typeof ft.disableFeature === "function") ft.disableFeature(TV_PAYWALL_FLAG);
    } else {
      if (ft && typeof ft.resetFeature === "function") ft.resetFeature(TV_PAYWALL_FLAG);
      else localStorage.removeItem(`forcefeaturetoggle.${TV_PAYWALL_FLAG}`);
    }
  } catch {}
}

function hideTvAdElement(el) {
  if (!el || el.closest("#tvd-root, [class*='tvd-'], [id^='tvd-']") || (el.id && el.id.startsWith("tvd-"))) return;
  if (el.id === "overlap-manager-root" || el.getAttribute("data-name") === "overlap-manager-root") return;
  const closeBtn = el.querySelector('button[data-name="close"], button[aria-label="Close" i], [data-role="close-button"], [class*="close" i]');
  if (closeBtn && typeof closeBtn.click === "function") closeBtn.click();
  let target = el;
  for (let depth = 0; depth < 6; depth++) {
    const p = target.parentElement;
    if (!p || p === document.body || p === document.documentElement) break;
    if (p.id === "overlap-manager-root" || p.getAttribute("data-name") === "overlap-manager-root") break;
    if (p.childElementCount > 1) break;
    if (p.querySelector(".layout__area--center, .chart-container, canvas")) break;
    const r = p.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || r.width > 720 || r.height > 420) break;
    target = p;
  }
  target.style.setProperty("display", "none", "important");
  el.style.setProperty("display", "none", "important");
}

let lastAdScanAt = 0;
let lastConnRestoreAt = 0;

function findRestoreConnectionBtn(el) {
  const btns = el.querySelectorAll("button, [role='button']");
  for (const b of btns) {
    const t = (b.textContent || "").trim().toLowerCase();
    if (/restore connection|reconnect|khôi phục kết nối|kết nối lại/.test(t)) return b;
  }
  return null;
}

function dismissTvPopupsAndAds(force) {
  if (state.config.blockTvAds === false || document.hidden) return;
  const now = performance.now();
  if (!force && now - lastAdScanAt < 800) return;
  lastAdScanAt = now;
  const nodes = document.querySelectorAll('[role="dialog"], [data-dialog-name], [data-name*="dialog" i], [data-role="toast-container"] > *, [class*="toast" i], [class*="promo" i], [class*="banner" i], [class*="adBadge" i], [class*="ad-badge" i]');
  for (const el of nodes) {
    if (el.closest("#tvd-root, [class*='tvd-'], [id^='tvd-']") || (el.id && el.id.startsWith("tvd-"))) continue;
    const dn = (el.getAttribute("data-dialog-name") || el.getAttribute("data-name") || "").toLowerCase();
    if (TV_SAFE_DIALOGS.has(dn)) continue;
    const rawTxt = (el.textContent || "").trim();
    const restoreBtn = findRestoreConnectionBtn(el);
    if (restoreBtn || /closed this connection|exceeded your plan.?s limits|khôi phục kết nối/i.test(rawTxt)) {
      if (el instanceof HTMLElement) el.style.setProperty("display", "none", "important");
      const wrap = el.closest('[data-name="overlap-manager-root"] > *, #overlap-manager-root > *');
      if (wrap instanceof HTMLElement && !wrap.querySelector(".layout__area--center, .chart-container, canvas")) {
        wrap.style.setProperty("display", "none", "important");
      }
      if (restoreBtn && document.hasFocus() && now - lastConnRestoreAt > 3000) {
        lastConnRestoreAt = now;
        restoreBtn.click();
      }
      continue;
    }
    const isPromoAttr = /gopro|go-pro|trial|promo|upgrade|paywall|paid-only|black-friday|cyber-monday|special-offer|upsell|toast-ad|announce|whats-new|whatsnew|survey|feedback|marketing|desktop-app/.test(dn);
    const hasPromoLink = !!el.querySelector('a[href*="/pricing"], a[href*="/gopro"], a[href*="/black-friday"], a[href*="/cyber-monday"]');
    const hasAdIframe = !!el.querySelector('iframe[src*="doubleclick"], iframe[src*="googlesyndication"], iframe[src*="adservice"], iframe[id*="google_ads"], iframe[title*="ad" i]');
    const isToast = el.matches('[data-role="toast-container"] > *, [class*="toast" i]');
    const closeBtn = el.querySelector('button[data-name="close"], button[aria-label="Close" i], [data-role="close-button"], [class*="close" i]');
    const isDismissibleToast = isToast && !!closeBtn;
    let isPromoText = false;
    if (!isPromoAttr && !hasPromoLink && !hasAdIframe && !isDismissibleToast) {
      const txt = rawTxt.toLowerCase();
      if (txt.length > 0 && txt.length < 1500) {
        isPromoText = /desktop paid-only|paid-only access|30-day free trial|try free for 30 days|upgrade to a paid plan|more indicators per chart|unlock all features|black friday|cyber monday|get 30 days free|look first\s*\/\s*then leap|create a free account|join for free/.test(txt);
      }
    }
    if (!isPromoAttr && !hasPromoLink && !hasAdIframe && !isDismissibleToast && !isPromoText) continue;
    hideTvAdElement(el);
  }
}

function applyTvAdBlocker() {
  const enabled = state.config.blockTvAds !== false;
  syncTvPaywallFlag(enabled);
  const existing = document.getElementById(TV_AD_STYLE_ID);
  if (!enabled) {
    if (existing) existing.remove();
    return;
  }
  if (!existing && (document.head || document.documentElement)) {
    const st = document.createElement("style");
    st.id = TV_AD_STYLE_ID;
    st.textContent = [
      '[data-dialog-name*="trial" i]',
      '[data-dialog-name*="promo" i]',
      '[data-dialog-name*="paywall" i]',
      '[data-name="toast-ad"]',
      '[class*="toast-ad" i]',
      '[class*="promoBanner" i]',
      '[class*="promo-banner" i]',
      '[class*="adBanner" i]',
      '[class*="ad-banner" i]',
      '[class*="upgradeBanner" i]',
      '[class*="upgrade-banner" i]',
      '[class*="trialBanner" i]',
      '[class*="trial-banner" i]',
      'iframe[src*="doubleclick"]',
      'iframe[src*="googlesyndication"]',
      '[data-role="toast-container"] > *:has(iframe[src*="doubleclick"])',
      '[data-role="toast-container"] > *:has(iframe[src*="googlesyndication"])',
      '[class*="toast" i]:has(iframe[src*="doubleclick"])',
      '[class*="toast" i]:has(iframe[src*="googlesyndication"])',
    ].join(",") + "{display:none!important;}";
    (document.head || document.documentElement).appendChild(st);
  }
  dismissTvPopupsAndAds(true);
}

loadDb();
try { syncTvPresets(); } catch {}
try { if (typeof syncTvFavorites === "function" && syncTvFavorites() && typeof refreshFavBar === "function") refreshFavBar(); } catch {}
try { applyTvAdBlocker(); } catch {}
let legacyMigrated = migrateLegacyShapes();
state.ticker = detectTicker();
refreshStatus();

if (typeof MutationObserver !== "undefined" && document.body) {
  let adCheckQueued = false;
  const adObs = new MutationObserver((mutations) => {
    if (state.config.blockTvAds === false || document.hidden || adCheckQueued) return;
    let hasElementAdded = false;
    for (const m of mutations) {
      if (m.addedNodes && m.addedNodes.length > 0) {
        hasElementAdded = true;
        break;
      }
    }
    if (!hasElementAdded) return;
    adCheckQueued = true;
    setTimeout(() => {
      adCheckQueued = false;
      dismissTvPopupsAndAds();
    }, 250);
  });
  adObs.observe(document.body, { childList: true });
  const overlapRoot = document.getElementById("overlap-manager-root");
  if (overlapRoot) adObs.observe(overlapRoot, { childList: true, subtree: true });
}

window.addEventListener("focus", () => {
  dismissTvPopupsAndAds(true);
});

setInterval(() => {
  if (document.hidden || !state.visible) return;
  if (!legacyMigrated) legacyMigrated = migrateLegacyShapes();
  const t = detectTicker();
  if (t !== state.ticker) {
    const prevTicker = state.ticker;
    state.ticker = t;
    onFeatureTickerChange(prevTicker, t);
    state.selectedId = null;
    if (
      typeof syncState !== "undefined" &&
      syncState.active &&
      syncState.ticker &&
      typeof sameTicker === "function" &&
      sameTicker(t, syncState.ticker) &&
      t !== syncState.ticker &&
      Array.isArray(state.db[syncState.ticker])
    ) {
      state.db[t] = state.db[syncState.ticker];
    }
    refreshStatus();
    refreshPropBar();
  }
}, 400);

function getChartBgColor(tv) {
  try {
    const bg = tv.model.properties().childs().paneProperties.childs().background.value();
    if (bg && typeof bg === "string") return bg;
  } catch {}
  const el = document.querySelector(".layout__area--center") || document.body;
  const c = getComputedStyle(el).backgroundColor;
  return c && c !== "rgba(0, 0, 0, 0)" && c !== "transparent" ? c : "#131722";
}

function drawReplayMask() {
  if (!state.replay || !state.replay.active || !frameTv) return;
  const targetIdx = state.replay.picking
    ? state.replay.hoverIdx
    : (state.replay.cutTime != null ? timeToBarIndex(frameTv, state.replay.cutTime) : null);
  if (targetIdx == null) return;
  const barX = frameTv.ts.indexToCoordinate(targetIdx);
  if (!Number.isFinite(barX)) return;
  const spacing = frameTv.ts.barSpacing();
  const cutX = barX + spacing * 0.5;
  ctx.save();
  if (state.replay.picking && cutX < chartRect.width) {
    const maskX = Math.max(0, cutX);
    ctx.fillStyle = "rgba(41, 98, 255, 0.08)";
    ctx.fillRect(maskX, 0, chartRect.width - maskX, chartRect.height);
  } else if (!state.replay.picking && state.replay.hideIndicators !== false && cutX < chartRect.width) {
    const maskX = Math.max(0, cutX);
    ctx.fillStyle = getChartBgColor(frameTv);
    ctx.fillRect(maskX, 0, chartRect.width - maskX, chartRect.height);
  } else if (!state.replay.picking) {
    const bars = frameTv.series.bars();
    const bg = getChartBgColor(frameTv);
    const firstVis = Math.max(targetIdx + 1, Math.floor(frameTv.ts.coordinateToFloatIndex(0)) - 1);
    const lastVis = Math.min(bars.lastIndex(), Math.ceil(frameTv.ts.coordinateToFloatIndex(chartRect.width)) + 1);
    const halfW = spacing * 0.55;
    ctx.fillStyle = bg;
    for (let idx = firstVis; idx <= lastVis; idx++) {
      const bar = bars.valueAt(idx);
      if (!bar) continue;
      const bx = frameTv.ts.indexToCoordinate(idx);
      if (!Number.isFinite(bx)) continue;
      const ys = [bar[1], bar[2], bar[3], bar[4]]
        .map((p) => frameTv.ps.priceToCoordinate(p, frameTv.fv))
        .filter((y) => Number.isFinite(y));
      if (!ys.length) continue;
      const yTop = Math.max(0, Math.min(...ys) - 2);
      const yBot = Math.min(chartRect.height, Math.max(...ys) + 2);
      if (yBot > yTop) {
        ctx.fillRect(bx - halfW, yTop, halfW * 2 + 1, yBot - yTop);
      }
    }
  }
  if (cutX >= 0 && cutX <= chartRect.width) {
    ctx.beginPath();
    ctx.setLineDash([5, 4]);
    ctx.moveTo(cutX, 0);
    ctx.lineTo(cutX, chartRect.height);
    ctx.strokeStyle = state.replay.picking ? "#2962ff" : "rgba(41, 98, 255, 0.55)";
    ctx.lineWidth = state.replay.picking ? 1.5 : 1;
    ctx.stroke();
  }
  if (!state.replay.picking) {
    const bar = frameTv.series.bars().valueAt(targetIdx);
    if (bar && Number.isFinite(bar[4])) {
      const py = frameTv.ps.priceToCoordinate(bar[4], frameTv.fv);
      if (Number.isFinite(py)) {
        const lineStart = Math.max(0, cutX);
        if (lineStart < chartRect.width) {
          ctx.beginPath();
          ctx.setLineDash([2, 3]);
          ctx.moveTo(lineStart, py);
          ctx.lineTo(chartRect.width, py);
          ctx.strokeStyle = "rgba(41, 98, 255, 0.45)";
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        if (typeof drawAxisPriceTag === "function") drawAxisPriceTag(py, bar[4], "#2962ff");
      }
    }
  }
  ctx.restore();
}

let wasOverlayCleared = false;
let lastRenderSig = "";
let lastRenderAt = 0;
let lastFrameRes = "";
let lastResChangeAt = 0;

function computeViewportSig(tv, shapes, frameRes) {
  let timeStr = "";
  let priceStr = "";
  if (tv) {
    try {
      const x0 = tv.ts.indexToCoordinate(0);
      const spacing = tv.ts.barSpacing();
      const bars = tv.series.bars();
      const firstIdx = bars ? bars.firstIndex() : "";
      const lastIdx = bars ? bars.lastIndex() : "";
      const firstT = typeof firstIdx === "number" ? timeAtIndex(tv, firstIdx) : "";
      const lastT = typeof lastIdx === "number" ? timeAtIndex(tv, lastIdx) : "";
      const xLast = typeof lastIdx === "number" ? tv.ts.indexToCoordinate(lastIdx) : NaN;
      timeStr = `${Number.isFinite(x0) ? x0.toFixed(2) : ""}|${Number.isFinite(xLast) ? xLast.toFixed(2) : ""}|${Number.isFinite(spacing) ? spacing.toFixed(3) : ""}|${firstIdx}|${lastIdx}|${firstT ?? ""}|${lastT ?? ""}`;
    } catch {}
    try {
      const h = chartRect.height || 500;
      const pTop = tv.ps.coordinateToPrice ? tv.ps.coordinateToPrice(0, tv.fv) : tv.ps.priceToCoordinate(tv.fv, tv.fv);
      const pBot = tv.ps.coordinateToPrice ? tv.ps.coordinateToPrice(h, tv.fv) : tv.ps.priceToCoordinate(tv.fv * 1.01 + 1, tv.fv);
      priceStr = `${tv.fv}|${Number.isFinite(pTop) ? pTop.toFixed(6) : ""},${Number.isFinite(pBot) ? pBot.toFixed(6) : ""}`;
    } catch {}
  }
  return `${chartRect.left}|${chartRect.top}|${chartRect.width}|${chartRect.height}|${timeStr}|${priceStr}|${frameRes}|${state.ticker}|${shapes.length}|${state.db.__updatedAt || 0}|${state.selectedId || ""}|${state.selectedIds.size}|${state.hoverId || ""}|${state.hoverFibLevel || ""}|${state.replay.active ? 1 : 0}|${state.replay.cutTime || 0}|${indVersion}|${state.drawingsHidden ? 1 : 0}`;
}

function renderOverlayNow(force) {
  if (!state.visible) {
    if (!wasOverlayCleared) {
      ctx.clearRect(0, 0, chartRect.width, chartRect.height);
      indCtx.clearRect(0, 0, chartRect.width, chartRect.height);
      if (axisRect.width > 0) axisCtx.clearRect(0, 0, axisRect.width, axisRect.height);
      if (timeAxisRect.height > 0) timeAxisCtx.clearRect(0, 0, timeAxisRect.width, timeAxisRect.height);
      if (typeof syncIndicatorLegendPosition === "function") syncIndicatorLegendPosition();
      wasOverlayCleared = true;
      lastRenderSig = "";
    }
    return;
  }
  wasOverlayCleared = false;
  frameTv = tvChart();
  if (frameTv) {
    try { evaluateShapeAlerts(frameTv); } catch {}
  }
  if (!legacyMigrated && frameTv) legacyMigrated = migrateLegacyShapes();
  syncOverlayBounds(force);
  const shapes = getShapes();
  const frameRes = frameTv && frameTv.c && frameTv.c.resolution ? String(frameTv.c.resolution() || "").toUpperCase() : "";
  const interactive = !!(state.drag || state.draft || state.pathDraft || state.selectBox || state.magnetSnap || state.replay.picking || modalCtx);
  const now = performance.now();
  if (frameRes && frameRes !== lastFrameRes) {
    lastFrameRes = frameRes;
    lastResChangeAt = now;
  }
  const settlingRes = now - lastResChangeAt < 2500;
  const sig = computeViewportSig(frameTv, shapes, frameRes);
  if (!force && !interactive && !settlingRes && sig === lastRenderSig) {
    frameTv = null;
    return;
  }
  lastRenderSig = sig;
  lastRenderAt = now;
  ctx.clearRect(0, 0, chartRect.width, chartRect.height);
  if (axisRect.width > 0) axisCtx.clearRect(0, 0, axisRect.width, axisRect.height);
  if (timeAxisRect.height > 0) timeAxisCtx.clearRect(0, 0, timeAxisRect.width, timeAxisRect.height);
  if (typeof renderIndicators === "function") {
    try { renderIndicators(frameTv); } catch {}
  }
  if (typeof syncIndicatorLegendPosition === "function") syncIndicatorLegendPosition();
  try { drawReplayMask(); } catch {}
  if (!state.drawingsHidden) {
    for (const s of shapes) {
      if (!isShapeVisible(s, frameRes)) continue;
      // One broken drawing must never stop the others (or the whole render loop).
      try {
        drawShapeClearOfCandles(s, s.id === state.selectedId || state.selectedIds.has(s.id), s.id === state.hoverId);
      } catch (e) {
        try { ctx.restore(); } catch {}
        reportRenderError(`shape ${s.tool}`, e);
      }
    }
  }
  try { runFeatureFrame(frameTv); } catch (e) { reportRenderError("add-ons", e); }
  try { drawRuler(frameTv); } catch (e) { reportRenderError("ruler", e); }
  if (state.magnetSnap) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(state.magnetSnap.x, state.magnetSnap.y, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(41, 98, 255, 0.22)";
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = "#2962ff";
    ctx.stroke();
    ctx.restore();
  }
  if (state.selectBox) {
    const bx = Math.min(state.selectBox.startX, state.selectBox.curX);
    const by = Math.min(state.selectBox.startY, state.selectBox.curY);
    const bw = Math.abs(state.selectBox.curX - state.selectBox.startX);
    const bh = Math.abs(state.selectBox.curY - state.selectBox.startY);
    ctx.save();
    ctx.fillStyle = "rgba(41, 98, 255, 0.12)";
    ctx.strokeStyle = "#2962ff";
    ctx.lineWidth = 1;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeRect(bx, by, bw, bh);
    ctx.restore();
  }
  frameTv = null;
}

// Render errors are sent to the launcher log once per kind (not 60 times a second), and counted
// for the launcher's health check (window.__TV_DRAW_PRO__.health()).
const renderErrors = { count: 0, last: "", seen: new Set() };
function reportRenderError(where, e) {
  const msg = `${where}: ${e && e.message ? e.message : e}`;
  renderErrors.count++;
  renderErrors.last = msg;
  if (renderErrors.seen.has(msg) || renderErrors.seen.size > 50) return;
  renderErrors.seen.add(msg);
  try { overlayLog("error", "RENDER", msg + (e && e.stack ? ` | ${String(e.stack).split("\n").slice(1, 3).join(" ").trim()}` : "")); } catch {}
}
let lastFrameAt = 0;
// The loop stops while the overlay is hidden (Alt+H) and restarts from toggle() via ensureRafLoop().
let rafRunning = false;
function frame() {
  if (!state.visible) {
    rafRunning = false;
    try {
      renderOverlayNow();
    } catch (e) {
      frameTv = null;
      reportRenderError("frame", e);
    }
    lastFrameAt = Date.now();
    return;
  }
  if (!document.hidden) {
    try {
      renderOverlayNow();
    } catch (e) {
      frameTv = null;
      reportRenderError("frame", e);
    }
  }
  lastFrameAt = Date.now();
  requestAnimationFrame(frame);
}
function ensureRafLoop() {
  if (!rafRunning) {
    rafRunning = true;
    requestAnimationFrame(frame);
  }
}
ensureRafLoop();
if (typeof refreshIndicatorLegend === "function") refreshIndicatorLegend();

window.__TV_DRAW_PRO__ = {
  build: typeof NLL_BUILD !== "undefined" ? NLL_BUILD : "",
  /** Read by the launcher to check the overlay is alive and drawing on a chart. */
  health: () => {
    let chart = false;
    try { chart = !!tvChart(); } catch {}
    return {
      version: typeof NLL_VERSION !== "undefined" ? NLL_VERSION : "",
      build: typeof NLL_BUILD !== "undefined" ? NLL_BUILD : "",
      chart,
      shapes: (() => { try { return getShapes().length; } catch { return -1; } })(),
      // -1 while the overlay is hidden on purpose, so the launcher does not report a stalled loop.
      frameAgoMs: rafRunning && lastFrameAt ? Date.now() - lastFrameAt : -1,
      hidden: !!document.hidden,
      renderErrors: renderErrors.count,
      lastError: renderErrors.last,
    };
  },
  toggle: () => {
    state.visible = !state.visible;
    statusPill.style.display = state.visible && !window.__TV_DRAW_MOBILE__ ? "flex" : "none";
    overlay.style.display = state.visible ? "block" : "none";
    indOverlay.style.display = state.visible ? "block" : "none";
    axisOverlay.style.display = state.visible && axisRect.width > 0 ? "block" : "none";
    timeAxisOverlay.style.display = state.visible && timeAxisRect.height > 0 ? "block" : "none";
    if (typeof syncIndicatorLegendPosition === "function") syncIndicatorLegendPosition();
    if (!state.visible) {
      propBar.style.display = "none";
      closePopover();
    } else {
      refreshPropBar();
      ensureRafLoop();
    }
    refreshStatus();
  },
  selectTool: (id) => {
    selectTool(id || "cursor");
  },
  undo: () => {
    undoAction();
  },
  redo: () => {
    redoAction();
  },
  toggleMagnet: () => {
    if (!state.magnet) {
      state.magnet = true;
      state.magnetMode = "weak";
    } else if (state.magnetMode !== "strong") {
      state.magnetMode = "strong";
    } else {
      state.magnet = false;
    }
    refreshStatus();
  },
  toggleStay: () => {
    state.config.stayInDrawingMode = !state.config.stayInDrawingMode;
    saveConfig();
    refreshStatus();
  },
  toggleLockAll: () => {
    state.config.lockAll = !state.config.lockAll;
    saveConfig();
    refreshStatus();
  },
  toggleHideAll: () => {
    state.drawingsHidden = !state.drawingsHidden;
    refreshStatus();
    refreshPropBar();
  },
  openSettings: () => {
    openSettingsModal(getSelectedShape());
  },
  journalSnapshot: () => {
    takeJournalSnapshot();
  },
  openIndicators: () => {
    if (typeof openIndicatorsModal === "function") openIndicatorsModal();
  },
  addIndicator: (type, overrides) => (typeof addIndicator === "function" ? addIndicator(type, overrides) : null),
  removeIndicator: (id) => {
    if (typeof removeIndicator === "function") removeIndicator(id);
  },
  getIndicators: () => (Array.isArray(indicators) ? indicators.slice() : []),
  openQrShare: () => {
    if (typeof openQrShareModal === "function") openQrShareModal();
  },
  openQrModal: () => {
    if (typeof openQrShareModal === "function") openQrShareModal();
  },
  createSyncShare: (mode) => (typeof createSyncShare === "function" ? createSyncShare(mode) : null),
  joinSyncRoom: (idOrUrl) => (typeof joinSyncRoom === "function" ? joinSyncRoom(idOrUrl) : null),
  stopSyncShare: () => {
    if (typeof stopSyncShare === "function") stopSyncShare();
  },
  backToSyncChart: () => (typeof backToSyncChart === "function" ? backToSyncChart() : false),
  getSyncState: () => (typeof syncState !== "undefined" ? { ...syncState } : null),
  exportDrawings: () => JSON.stringify(state.db),
  importDrawings: (raw) => {
    try {
      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return false;
      pushHistory();
      for (const [k, v] of Object.entries(parsed)) {
        if (Array.isArray(v)) state.db[k] = v;
      }
      saveDb();
      refreshStatus();
      refreshPropBar();
      return true;
    } catch {
      return false;
    }
  },
  getState: () => ({
    tool: state.tool,
    visible: state.visible,
    nativeTvMode: state.nativeTvMode,
    magnet: state.magnet,
    magnetMode: state.magnetMode,
    stayInDrawingMode: !!state.config.stayInDrawingMode,
    lockAll: !!state.config.lockAll,
    drawingsHidden: !!state.drawingsHidden,
    selectedId: state.selectedId,
    ticker: state.ticker,
    count: getShapes().length,
  }),
};

