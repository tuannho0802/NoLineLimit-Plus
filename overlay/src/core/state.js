  const STORAGE_KEY = "tv_draw_pro_v1";
  const UI_STORAGE_KEY = "tv_draw_ui_v1";
  const CONFIG_STORAGE_KEY = "tv_draw_cfg_v1";
  const PRESETS_STORAGE_KEY = "tv_draw_tool_presets_v1";
  const UI_FONT_STACK = "'Inter', 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, sans-serif";

  function overlayLog(level, tag, msg) {
    try {
      if (typeof window.tvDrawLog === "function") {
        window.tvDrawLog(JSON.stringify({ level, tag, msg: String(msg) }));
      }
    } catch {}
  }

  window.addEventListener("error", (ev) => {
    const msg = ev.message || "unknown";
    if (msg.includes("ResizeObserver loop")) return;
    const loc = ev.filename ? ` (${ev.filename}:${ev.lineno || 0})` : "";
    overlayLog("error", "OVERLAY", `Uncaught error: ${msg}${loc}`);
  });

  window.addEventListener("unhandledrejection", (ev) => {
    const reason = ev.reason && ev.reason.message ? ev.reason.message : String(ev.reason || "unknown");
    overlayLog("error", "OVERLAY", `Unhandled rejection: ${reason}`);
  });

  function formatShortcutCombo(e) {
    const k = e.key;
    if (["Control", "Shift", "Alt", "Meta"].includes(k)) return null;
    const parts = [];
    if (e.ctrlKey) parts.push("Ctrl");
    if (e.altKey) parts.push("Alt");
    if (e.shiftKey) parts.push("Shift");
    if (e.metaKey) parts.push("Meta");
    parts.push(k.length === 1 ? k.toUpperCase() : k);
    return parts.join("+");
  }

  const DEFAULT_SHORTCUTS = {
    toggleMode: "Alt+Q",
    undo: "Ctrl+Z",
    redo: "Ctrl+Y",
    duplicate: "Ctrl+D",
    deleteSelected: "Delete",
    cancelDraw: "Escape",
    toggleStay: "",
    toggleMagnet: "",
    toggleLockAll: "",
    toggleHideAll: "",
    openSettings: "",
    journalSnapshot: "Alt+J",
  };

  const GENERAL_SHORTCUT_IDS = Object.keys(DEFAULT_SHORTCUTS);

  const DEFAULT_CONFIG = {
    telegramToken: "",
    telegramChatId: "",
    journalToTelegram: false,
    language: "en",
    autoStartExpanded: true,
    defaultMode: "overlay",
    color: "#2962ff",
    fillColor: "#2962ff",
    fillOpacity: 0.16,
    lineOpacity: 1.0,
    lineStyle: "solid",
    lineWidth: 2,
    rrRatio: 1.0,
    fontSize: 14,
    textColor: "#d1d4dc",
    boldText: false,
    extendLeft: false,
    extendRight: false,
    showMidline: true,
    showFibPrices: true,
    fibLevels: [0, 0.236, 0.382, 0.5, 0.618, 0.705, 0.786, 1],
    stayInDrawingMode: false,
    lockAll: false,
    showPriceLabels: true,
    blockTvAds: true,
    favorites: ["trend", "hline", "fibo", "box", "channel", "long", "short", "text"],
    shortcuts: { ...DEFAULT_SHORTCUTS },
  };

  const I18N = {};

  function tr(key) {
    const lang = state.config.language === "vi" ? "vi" : "en";
    return (I18N[lang] && I18N[lang][key]) || (I18N.en && I18N.en[key]) || key;
  }

  function trTool(id) {
    const k = `tool_${id}`;
    const v = tr(k);
    return v !== k ? v : (TOOL_NAMES[id] || id);
  }

  function loadConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(CONFIG_STORAGE_KEY) || "{}");
      const cfg = Object.assign({}, DEFAULT_CONFIG, saved);
      cfg.shortcuts = Object.assign({}, DEFAULT_SHORTCUTS, saved.shortcuts || {});
      cfg.stayInDrawingMode = false;
      return cfg;
    } catch {
      return { ...DEFAULT_CONFIG, shortcuts: { ...DEFAULT_SHORTCUTS } };
    }
  }

  function saveConfig() {
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(state.config));
    } catch {}
  }

  function loadUiState() {
    try {
      return JSON.parse(localStorage.getItem(UI_STORAGE_KEY) || "{}");
    } catch {
      return {};
    }
  }

  function saveUiState(patch) {
    try {
      const cur = loadUiState();
      localStorage.setItem(UI_STORAGE_KEY, JSON.stringify(Object.assign(cur, patch)));
    } catch {}
  }

  const initialConfig = loadConfig();
  const state = {
    visible: true,
    nativeTvMode: initialConfig.defaultMode === "tv",
    drawingsHidden: false,
    magnet: false,
    tool: "cursor",
    /** @type {{tool:string, variant:string}|null} Favourite variant in use (Elliott degree or template). */
    activeVariant: null,
    config: initialConfig,
    toolPresets: {},
    ticker: "DEFAULT",
    timeframe: "",
    tfMinutes: null,
    db: {},
    history: {},
    redoStack: {},
    selectedId: null,
    selectedIds: new Set(),
    clipboard: null,
    selectBox: null,
    hoverId: null,
    drag: null,
    draft: null,
    pathDraft: null,
    /** @type {{a:any, b:any, done:boolean}|null} TradingView-style ruler (not saved). */
    ruler: null,
    /** True while the drawing settings dialog is open (its OK button saves the tool defaults). */
    settingsModalOpen: false,
    replay: {
      active: false,
      picking: false,
      playing: false,
      cutTime: null,
      hoverIdx: null,
      speedIdx: 1,
      hideIndicators: true,
      timer: null,
    },
  };

  if (state.config.blockTvAds !== false) {
    try { localStorage.setItem("forcefeaturetoggle.tvd_paid_only_access", "false"); } catch {}
  }

  function loadDb() {
    try {
      const disk = window.__TV_DRAW_DISK_SEED__ && typeof window.__TV_DRAW_DISK_SEED__ === "object"
        ? window.__TV_DRAW_DISK_SEED__
        : null;
      const local = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      const diskTs = Number(disk && disk.__updatedAt) || 0;
      const localTs = Number(local && local.__updatedAt) || 0;
      const diskTickerTs = (disk && disk.__tickerUpdatedAt && typeof disk.__tickerUpdatedAt === "object")
        ? disk.__tickerUpdatedAt
        : {};
      const localTickerTs = (local && local.__tickerUpdatedAt && typeof local.__tickerUpdatedAt === "object")
        ? local.__tickerUpdatedAt
        : {};
      const merged = {};
      const mergedTickerTs = {};
      const allKeys = new Set([
        ...Object.keys(local || {}),
        ...Object.keys(disk || {}),
      ]);
      for (const k of allKeys) {
        if (k === "__updatedAt" || k === "__tickerUpdatedAt") continue;
        const inDisk = !!(disk && Object.prototype.hasOwnProperty.call(disk, k));
        const inLocal = !!(local && Object.prototype.hasOwnProperty.call(local, k));
        if (inDisk && !inLocal) {
          merged[k] = disk[k];
          mergedTickerTs[k] = Number(diskTickerTs[k]) || diskTs;
        } else if (inLocal && !inDisk) {
          merged[k] = local[k];
          mergedTickerTs[k] = Number(localTickerTs[k]) || localTs;
        } else {
          const dT = Number(diskTickerTs[k]) || diskTs;
          const lT = Number(localTickerTs[k]) || localTs;
          const useDisk = dT >= lT;
          merged[k] = useDisk ? disk[k] : local[k];
          mergedTickerTs[k] = useDisk ? dT : lT;
        }
      }
      // A time stamp without drawings in the launcher's copy marks a deleted symbol (removed in
      // another window or by a backup restore): this profile's older local copy does not bring it back.
      for (const k of Object.keys(diskTickerTs)) {
        if (k === "__updatedAt" || k === "__tickerUpdatedAt") continue;
        if (disk && Object.prototype.hasOwnProperty.call(disk, k)) continue;
        const tomb = Number(diskTickerTs[k]) || 0;
        if (!Object.prototype.hasOwnProperty.call(merged, k)) {
          mergedTickerTs[k] = tomb;
        } else if ((Number(localTickerTs[k]) || localTs) <= tomb) {
          delete merged[k];
          mergedTickerTs[k] = tomb;
        }
      }
      merged.__updatedAt = Math.max(diskTs, localTs);
      merged.__tickerUpdatedAt = mergedTickerTs;
      state.db = merged;
      if (disk && Object.keys(disk).length > 0) {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.db)); } catch {}
      }
    } catch {
      state.db = {};
    }
  }

  function pushHistory(customSnap) {
    const t = state.ticker;
    if (!state.history[t]) state.history[t] = [];
    const snap = customSnap || JSON.stringify(getShapes());
    const h = state.history[t];
    if (h.length && h[h.length - 1] === snap) return;
    h.push(snap);
    if (h.length > 60) h.shift();
    state.redoStack[t] = [];
    const hKeys = Object.keys(state.history);
    if (hKeys.length > 5) {
      for (const k of hKeys) {
        if (k !== t) {
          delete state.history[k];
          delete state.redoStack[k];
          if (Object.keys(state.history).length <= 5) break;
        }
      }
    }
  }

  function applyHistorySnapshot(snap) {
    try {
      const parsed = JSON.parse(snap);
      if (!Array.isArray(parsed)) return;
      state.db[state.ticker] = parsed;
      const validIds = new Set(parsed.map((s) => s.id));
      if (state.selectedId && !validIds.has(state.selectedId)) state.selectedId = null;
      state.selectedIds = new Set(Array.from(state.selectedIds).filter((id) => validIds.has(id)));
      saveDb();
      if (typeof refreshStatus === "function") refreshStatus();
      if (typeof refreshPropBar === "function") refreshPropBar();
    } catch {}
  }

  function undoAction() {
    const t = state.ticker;
    const h = state.history[t];
    if (!h || !h.length) return false;
    if (!state.redoStack[t]) state.redoStack[t] = [];
    state.redoStack[t].push(JSON.stringify(getShapes()));
    applyHistorySnapshot(h.pop());
    nllLog(`Undo (${getShapes().length} shapes)`);
    return true;
  }

  function redoAction() {
    const t = state.ticker;
    const r = state.redoStack[t];
    if (!r || !r.length) return false;
    if (!state.history[t]) state.history[t] = [];
    state.history[t].push(JSON.stringify(getShapes()));
    applyHistorySnapshot(r.pop());
    nllLog(`Redo (${getShapes().length} shapes)`);
    return true;
  }


  // Keys that belong to one drawing (position, content, links), never to a tool's default look.
  const PRESET_SKIP_KEYS = new Set([
    "id", "tool", "pts", "text", "locked", "visible", "timeframes", "name", "fromVariant",
    // Where a drawing shows (per timeframe) belongs to that drawing, not to the tool's next ones.
    "visRanges", "visIntervals", "visAllTimeframes",
    "layerId", "groupId", "alertId", "alerts", "journal", "note", "createdAt", "updatedAt", "symbol", "ticker",
  ]);

  function isPresetKey(k) {
    return !PRESET_SKIP_KEYS.has(k) && !k.startsWith("_");
  }

  function clonePresetVal(v) {
    if (Array.isArray(v)) return v.map(clonePresetVal);
    if (v && typeof v === "object") {
      const out = {};
      for (const k of Object.keys(v)) out[k] = clonePresetVal(v[k]);
      return out;
    }
    return v;
  }

  function rememberToolPreset(shape) {
    if (!shape || !shape.tool) return;
    const p = Object.assign({}, state.toolPresets[shape.tool] || {});
    for (const k of Object.keys(shape)) {
      if (!isPresetKey(k) || shape[k] === undefined || typeof shape[k] === "function") continue;
      p[k] = clonePresetVal(shape[k]);
    }
    state.toolPresets[shape.tool] = p;
    storeToolPresets();
  }

  /**
   * Drops points that sit on the previous one (a double-click to finish a Path adds the last point
   * two or three times). `project` maps a chart point to screen {x, y}; points closer than
   * `minPx` pixels, or with the same time and price, count as the same point.
   */
  function cleanPathPoints(pts, project, minPx = 3) {
    const out = [];
    let prevScr = null;
    for (const pt of pts || []) {
      if (!pt) continue;
      let scr = null;
      try {
        scr = project ? project(pt) : null;
      } catch {}
      const okScr = scr && Number.isFinite(scr.x) && Number.isFinite(scr.y) && scr.x > -9999;
      const last = out[out.length - 1];
      if (last) {
        const same = last.time === pt.time && Math.abs((last.price ?? 0) - (pt.price ?? 0)) <= Math.abs(pt.price ?? 0) * 1e-9;
        const near = okScr && prevScr && Math.hypot(scr.x - prevScr.x, scr.y - prevScr.y) < minPx;
        if (same || near) continue;
      }
      out.push(pt);
      if (okScr) prevScr = scr;
    }
    return out;
  }

  function rememberStyleOn() {
    try {
      return typeof feat === "function" && feat("rememberStyle");
    } catch {
      return false;
    }
  }

  /**
   * Saves the presets to localStorage and, with "Remember last drawing settings" on, into the
   * drawings database too (key __toolPresets) so the launcher keeps them on disk with the drawings
   * and TradingView Desktop and Web start from the same settings.
   */
  function storeToolPresets() {
    const savedAt = Date.now();
    try {
      localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(state.toolPresets));
      localStorage.setItem(PRESETS_STORAGE_KEY + "_at", String(savedAt));
    } catch {}
    if (rememberStyleOn() && state.db) {
      state.db.__toolPresets = { savedAt, presets: clonePresetVal(state.toolPresets) };
    }
  }

  /** Remembers the look of the drawings being edited (called on every save). */
  function autoRememberStyles() {
    if (!rememberStyleOn()) return;
    if (state.settingsModalOpen) return; // the settings dialog commits (or rolls back) on OK / Cancel
    const ids = new Set(state.selectedIds || []);
    if (state.selectedId) ids.add(state.selectedId);
    if (!ids.size) return;
    const list = typeof getShapes === "function" ? getShapes() : [];
    // Only a real change of look counts: compare with the drawing as it was before the edit (the
    // last undo snapshot), so selecting or moving an old drawing does not change the defaults.
    const prevById = lastSnapshotShapes();
    const before = JSON.stringify(state.toolPresets);
    for (const sh of list) {
      if (!sh || !ids.has(sh.id) || sh.fromVariant) continue;
      const prev = prevById.get(sh.id);
      if (!prev || styleSignature(prev) === styleSignature(sh)) continue;
      const p = Object.assign({}, state.toolPresets[sh.tool] || {});
      for (const k of Object.keys(sh)) {
        if (!isPresetKey(k) || sh[k] === undefined || typeof sh[k] === "function") continue;
        p[k] = clonePresetVal(sh[k]);
      }
      state.toolPresets[sh.tool] = p;
    }
    if (JSON.stringify(state.toolPresets) !== before) storeToolPresets();
  }

  function styleSignature(sh) {
    const out = {};
    for (const k of Object.keys(sh).sort()) {
      if (isPresetKey(k) && sh[k] !== undefined && typeof sh[k] !== "function") out[k] = sh[k];
    }
    return JSON.stringify(out);
  }

  let snapCache = { raw: "", map: new Map() };
  function lastSnapshotShapes() {
    const h = (state.history && state.history[state.ticker]) || [];
    const raw = h.length ? h[h.length - 1] : "";
    if (raw === snapCache.raw) return snapCache.map;
    const map = new Map();
    try {
      for (const sh of JSON.parse(raw || "[]")) if (sh && sh.id != null) map.set(sh.id, sh);
    } catch {}
    snapCache = { raw, map };
    return map;
  }

  /** Presets kept in the drawings database win when they are newer than the local copy. */
  function adoptDbToolPresets() {
    if (!rememberStyleOn()) return false;
    const rec = state.db && state.db.__toolPresets;
    if (!rec || typeof rec !== "object" || !rec.presets || typeof rec.presets !== "object") return false;
    let localAt = 0;
    try {
      localAt = Number(localStorage.getItem(PRESETS_STORAGE_KEY + "_at")) || 0;
    } catch {}
    if ((Number(rec.savedAt) || 0) <= localAt) return false;
    state.toolPresets = Object.assign({}, state.toolPresets, clonePresetVal(rec.presets));
    try {
      localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(state.toolPresets));
      localStorage.setItem(PRESETS_STORAGE_KEY + "_at", String(rec.savedAt));
    } catch {}
    return true;
  }

  // ---- Arrow mark up / down ----
  // Older versions always painted these green / red at one fixed size, whatever their colour
  // said (Settings showed the default line colour instead). Marks now use their own colour,
  // length and width. A mark without arrowStyleV2 was made by an older version: it takes the
  // colour it was really drawn with, so nothing changes on screen after the update.
  const ARROW_MARK_COLORS = { arrowup: "#089981", arrowdown: "#f23645" };
  const ARROW_MARK_DEFAULT_LENGTH = 22;
  const ARROW_MARK_DEFAULT_WIDTH = 14;
  const ARROW_MARK_MIN_SIZE = 6;
  const ARROW_MARK_MAX_SIZE = 200;

  function isArrowMarkTool(tool) {
    return tool === "arrowup" || tool === "arrowdown";
  }

  function clampArrowMarkSize(v, def) {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return def;
    return Math.round(Math.max(ARROW_MARK_MIN_SIZE, Math.min(ARROW_MARK_MAX_SIZE, n)));
  }

  /** Fills in what an arrow mark saved by an older version lacks. Returns true when it changed. */
  function ensureArrowMarkStyle(shape) {
    if (!shape || !isArrowMarkTool(shape.tool)) return false;
    let changed = false;
    if (shape.arrowStyleV2 !== true) {
      shape.color = ARROW_MARK_COLORS[shape.tool];
      shape.arrowStyleV2 = true;
      changed = true;
    }
    const len = clampArrowMarkSize(shape.arrowLength, ARROW_MARK_DEFAULT_LENGTH);
    const wid = clampArrowMarkSize(shape.arrowWidth, ARROW_MARK_DEFAULT_WIDTH);
    if (shape.arrowLength !== len) { shape.arrowLength = len; changed = true; }
    if (shape.arrowWidth !== wid) { shape.arrowWidth = wid; changed = true; }
    return changed;
  }

  /**
   * Outline of an arrow mark around its anchor `a` (screen px). With the default size it is the
   * shape older versions drew: head 14 wide, shaft 4 wide, 22 tall, anchor 10 px below the tip.
   */
  function getArrowMarkGeometry(shape, a) {
    const up = shape.tool === "arrowup";
    const L = clampArrowMarkSize(shape.arrowLength, ARROW_MARK_DEFAULT_LENGTH);
    const W = clampArrowMarkSize(shape.arrowWidth, ARROW_MARK_DEFAULT_WIDTH);
    const headLen = L * (14 / 22);
    const halfHead = W / 2;
    const halfShaft = Math.max(1, W * (2 / 14));
    const dir = up ? 1 : -1; // tip above the anchor for "up", below for "down"
    const tipY = a.y - dir * L * (10 / 22);
    const baseY = tipY + dir * headLen;
    const tailY = tipY + dir * L;
    const poly = [
      { x: a.x, y: tipY },
      { x: a.x - halfHead, y: baseY },
      { x: a.x - halfShaft, y: baseY },
      { x: a.x - halfShaft, y: tailY },
      { x: a.x + halfShaft, y: tailY },
      { x: a.x + halfShaft, y: baseY },
      { x: a.x + halfHead, y: baseY },
    ];
    return {
      poly,
      minX: a.x - halfHead,
      maxX: a.x + halfHead,
      minY: Math.min(tipY, tailY),
      maxY: Math.max(tipY, tailY),
    };
  }

  const ANNOTATION_DEFAULTS = {
    path: { rightEnd: "arrow" },
    arrowup: { color: ARROW_MARK_COLORS.arrowup, arrowLength: ARROW_MARK_DEFAULT_LENGTH, arrowWidth: ARROW_MARK_DEFAULT_WIDTH },
    arrowdown: { color: ARROW_MARK_COLORS.arrowdown, arrowLength: ARROW_MARK_DEFAULT_LENGTH, arrowWidth: ARROW_MARK_DEFAULT_WIDTH },
    text: { color: "#707070", fillColor: "#2962ff", fillOpacity: 0.25, fillBackground: false, drawBorder: false, fontSize: 16, textColor: "#d1d4dc", wordWrap: false, wordWrapWidth: 220 },
    textnote: { color: "#787b86", fillColor: "#ffffff", fillOpacity: 1, drawBackground: true, drawBorder: false, borderColor: "#ebebeb", textColor: "#131722", fontSize: 14, lineWidth: 1 },
    pricenote: { color: "#2962ff", fillColor: "#2962ff", fillOpacity: 1, textColor: "#ffffff", fontSize: 13, lineWidth: 1 },
    note: { color: "#2962ff", fillColor: "#ffffff", fillOpacity: 1, drawBackground: true, drawBorder: false, borderColor: "#ebebeb", textColor: "#131722", fontSize: 14 },
    table: { color: "#dbdbdb", fillColor: "#ffffff", fillOpacity: 1, textColor: "#131722", fontSize: 14, rowsCount: 3, colsCount: 3, horzAlign: "left" },
    callout: { color: "#0097a7", fillColor: "#0097a7", fillOpacity: 0.7, textColor: "#ffffff", fontSize: 14, lineWidth: 2, wordWrap: false, wordWrapWidth: 220 },
    comment: { color: "#2962ff", fillColor: "#2962ff", fillOpacity: 1, textColor: "#ffffff", fontSize: 15 },
    pricelabel: { color: "#2962ff", fillColor: "#2962ff", fillOpacity: 1, textColor: "#ffffff", fontSize: 14, boldText: true },
    signpost: { color: "#2962ff", fillColor: "#ffffff", fillOpacity: 1, textColor: "#131722", fontSize: 13 },
    flag: { color: "#2962ff", fillColor: "#2962ff", fillOpacity: 1 },
  };

  function buildShapeFromPreset(tool, pts, extra) {
    const p = clonePresetVal(state.toolPresets[tool] || {});
    const td = ANNOTATION_DEFAULTS[tool] || {};
    const s = Object.assign({}, td, p, {
      id: Date.now() + Math.random(),
      tool,
      color: p.color || td.color || state.config.color,
      fillColor: p.fillColor || td.fillColor || state.config.fillColor,
      fillOpacity: p.fillOpacity ?? td.fillOpacity ?? state.config.fillOpacity,
      lineOpacity: p.lineOpacity ?? state.config.lineOpacity,
      lineStyle: p.lineStyle || state.config.lineStyle,
      lineWidth: p.lineWidth || td.lineWidth || state.config.lineWidth,
      extendLeft: p.extendLeft ?? state.config.extendLeft,
      extendRight: p.extendRight ?? state.config.extendRight,
      showMidline: p.showMidline ?? state.config.showMidline,
      rrRatio: p.rrRatio || state.config.rrRatio,
      fontSize: p.fontSize || td.fontSize || state.config.fontSize,
      textColor: p.textColor || td.textColor || state.config.textColor,
      pts,
    });
    if (tool === "curve" || tool === "doublecurve") s.curveV2 = true;
    // Favourite variant picked for this tool: an Elliott degree or a saved style template.
    const av = state.activeVariant;
    if (av && av.tool === tool && av.variant) {
      if (av.variant.startsWith("deg:")) s.elliottDegree = av.variant.slice(4);
      else if (av.variant.startsWith("tpl:") && typeof loadTemplates === "function") {
        try {
          const tpl = (loadTemplates()[tool] || {})[av.variant.slice(4)];
          if (tpl && typeof applyTemplateProps === "function") applyTemplateProps(s, tpl);
        } catch {}
      }
      // A variant drawing keeps its own look and is not remembered as the tool's default.
      s.fromVariant = av.variant;
    }
    // Arrow marks: a remembered style or template from an older version (no arrowStyleV2) holds
    // the line colour that was never drawn, so the mark starts green / red as it always looked.
    ensureArrowMarkStyle(s);
    if (tool === "table" && !Array.isArray(s.cells)) {
      const rows = s.rowsCount || 3;
      const cols = s.colsCount || 3;
      s.cells = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ""));
      s.columnWidths = Array.from({ length: cols }, () => 96);
      s.rowHeights = Array.from({ length: rows }, () => 0);
    }
    if (extra) Object.assign(s, extra);
    onFeatureShapeCreated(s);
    return s;
  }

  let saveDbTimer = null;

  function saveDb() {
    if (saveDbTimer) {
      clearTimeout(saveDbTimer);
      saveDbTimer = null;
    }
    autoRememberStyles();
    const now = Date.now();
    state.db.__updatedAt = now;
    if (!state.db.__tickerUpdatedAt || typeof state.db.__tickerUpdatedAt !== "object") {
      state.db.__tickerUpdatedAt = {};
    }
    if (state.ticker) {
      state.db.__tickerUpdatedAt[state.ticker] = now;
    }
    const raw = JSON.stringify(state.db);
    try {
      localStorage.setItem(STORAGE_KEY, raw);
    } catch (e) {
      overlayLog("warn", "DISK", `localStorage save failed: ${e && e.message ? e.message : e}`);
    }
    if (typeof window.tvDrawBridge === "function") {
      try {
        window.tvDrawBridge(raw);
      } catch (e) {
        overlayLog("error", "DISK", `tvDrawBridge call failed: ${e && e.message ? e.message : e}`);
      }
    }
    if (typeof scheduleSyncPush === "function") {
      try {
        scheduleSyncPush();
      } catch {}
    }
  }

  function scheduleSaveDb(delayMs = 120) {
    if (saveDbTimer) clearTimeout(saveDbTimer);
    saveDbTimer = setTimeout(() => {
      saveDbTimer = null;
      saveDb();
    }, delayMs);
  }

  window.addEventListener("beforeunload", () => {
    if (saveDbTimer) saveDb();
  });

  window.addEventListener("storage", (e) => {
    if (e.key !== STORAGE_KEY || !e.newValue) return;
    try {
      const next = JSON.parse(e.newValue);
      if (!next || typeof next !== "object") return;
      const cur = /** @type {any} */ (state.db && typeof state.db === "object" ? state.db : {});
      const nextMap = next.__tickerUpdatedAt && typeof next.__tickerUpdatedAt === "object" ? next.__tickerUpdatedAt : {};
      const curMap = cur.__tickerUpdatedAt && typeof cur.__tickerUpdatedAt === "object" ? cur.__tickerUpdatedAt : {};
      const nextGlobal = Number(next.__updatedAt) || 0;
      const curGlobal = Number(cur.__updatedAt) || 0;
      const merged = { ...cur };
      const mergedMap = { ...curMap };
      for (const k of Object.keys(next)) {
        if (k === "__updatedAt" || k === "__tickerUpdatedAt") continue;
        if (!Array.isArray(next[k])) continue;
        const nTs = Number(nextMap[k]) || nextGlobal;
        const cTs = Number(curMap[k]) || curGlobal;
        if (!Array.isArray(cur[k]) || nTs >= cTs) {
          // The symbol on screen is updated in place: a drag or a drawing in progress in this
          // window holds references to its shapes (swapping them froze the drag).
          if (Array.isArray(cur[k]) && (k === state.ticker || cur[k] === cur[state.ticker])) {
            mergeShapesInPlace(cur[k], next[k]);
            merged[k] = cur[k];
          } else {
            merged[k] = next[k];
          }
          if (nTs) mergedMap[k] = nTs;
        }
      }
      merged.__updatedAt = Math.max(curGlobal, nextGlobal);
      merged.__tickerUpdatedAt = mergedMap;
      state.db = merged;
      const validIds = new Set(getShapes().map((s) => s.id));
      if (state.selectedId && !validIds.has(state.selectedId)) state.selectedId = null;
      state.selectedIds = new Set(Array.from(state.selectedIds).filter((id) => validIds.has(id)));
      if (typeof refreshStatus === "function") refreshStatus();
      if (typeof refreshPropBar === "function") refreshPropBar();
    } catch {}
  });

  /**
   * Drawings saved in another window (TradingView Desktop, another browser or Chrome profile),
   * pushed by the launcher after it merged them into drawings.json. Takes each symbol the launcher
   * has newer than this window (a stamp without drawings deletes it) and never saves back. The
   * symbol being drawn, dragged or edited right now is left for later (`waiting`: the launcher pushes
   * again). Returns the symbols taken (and those already the same) so the launcher knows what
   * this window now holds.
   */
  window.__nllApplyDiskDb = (disk) => {
    const res = { taken: [], same: [], changed: 0, waiting: false };
    if (!disk || typeof disk !== "object" || Array.isArray(disk)) return res;
    const cur = /** @type {any} */ (state.db && typeof state.db === "object" ? state.db : {});
    const curMap = cur.__tickerUpdatedAt && typeof cur.__tickerUpdatedAt === "object" ? cur.__tickerUpdatedAt : {};
    const diskMap = disk.__tickerUpdatedAt && typeof disk.__tickerUpdatedAt === "object" ? disk.__tickerUpdatedAt : {};
    const curGlobal = Number(cur.__updatedAt) || 0;
    const diskGlobal = Number(disk.__updatedAt) || 0;
    // Drawing, dragging or editing a drawing in the settings dialog holds references into the
    // current symbol's list: replacing it now would lose that edit.
    const busy = !!(state.drag || state.draft || state.pathDraft || state.settingsModalOpen);
    const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    let presets = false;
    for (const k of new Set([...Object.keys(disk), ...Object.keys(diskMap)])) {
      if (k === "__updatedAt" || k === "__tickerUpdatedAt") continue;
      const dTs = Number(diskMap[k]) || diskGlobal;
      const known = has(cur, k) || has(curMap, k);
      const cTs = known ? Number(curMap[k]) || curGlobal : 0;
      if (dTs <= cTs) {
        // Already the same here (e.g. a tab of this profile saved it): the launcher notes that too.
        if (has(disk, k) === has(cur, k) && JSON.stringify(cur[k]) === JSON.stringify(disk[k])) res.same.push(k);
        continue;
      }
      if (busy && k === state.ticker) {
        res.waiting = true;
        continue;
      }
      const next = has(disk, k) ? disk[k] : undefined;
      if (JSON.stringify(cur[k]) !== JSON.stringify(next)) {
        if (next === undefined) delete cur[k];
        else cur[k] = next;
        res.changed++;
        if (k === "__toolPresets") presets = true;
      }
      curMap[k] = dTs;
      res.taken.push(k);
    }
    if (!res.taken.length) return res;
    cur.__tickerUpdatedAt = curMap;
    cur.__updatedAt = Math.max(curGlobal, diskGlobal);
    state.db = cur;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cur)); } catch {}
    if (!res.changed) return res;
    if (presets && typeof adoptDbToolPresets === "function") adoptDbToolPresets();
    const validIds = new Set(getShapes().map((s) => s.id));
    if (state.selectedId && !validIds.has(state.selectedId)) state.selectedId = null;
    state.selectedIds = new Set(Array.from(state.selectedIds).filter((id) => validIds.has(id)));
    if (typeof refreshStatus === "function") refreshStatus();
    if (typeof refreshPropBar === "function") refreshPropBar();
    if (typeof renderOverlayNow === "function") renderOverlayNow(true);
    return res;
  };

  /**
   * Shapes the user is working on right now: the one being dragged (and the others of a
   * multi-selection drag), the draft being placed, a Path being drawn, the one in the settings
   * dialog. The interaction code holds references to these objects, so an update coming from
   * another window or from live sync must never swap them for new objects.
   */
  function busyShapes() {
    const out = new Set();
    const d = state.drag;
    if (d && d.shape) out.add(d.shape);
    if (d && Array.isArray(d.origAll)) for (const it of d.origAll) if (it && it.shape) out.add(it.shape);
    if (state.draft && state.draft.shape) out.add(state.draft.shape);
    if (state.pathDraft) out.add(state.pathDraft);
    try {
      if (state.settingsModalOpen && typeof modalCtx !== "undefined" && modalCtx && modalCtx.shape) out.add(modalCtx.shape);
    } catch {}
    return out;
  }

  /** Comparable form of a shape: runtime-only keys (`_...`) are left out. */
  function shapeSig(s) {
    if (!s || typeof s !== "object") return "";
    const o = {};
    for (const k of Object.keys(s).sort()) if (!k.startsWith("_") && typeof s[k] !== "function") o[k] = s[k];
    return JSON.stringify(o);
  }

  /**
   * Puts `next` (a list of shapes from another window or from live sync) into `arr` IN PLACE:
   * the array stays the same and a shape that already exists keeps its object (its fields are
   * updated), so a drag, a draft or an open dialog that holds a reference keeps working.
   * Shapes in `busyShapes()` and ids in `keepIds` keep their local version; `dropIds` are removed.
   * Returns true when anything changed.
   */
  function mergeShapesInPlace(arr, next, keepIds, dropIds) {
    if (!Array.isArray(arr) || !Array.isArray(next)) return false;
    const busy = busyShapes();
    const keep = keepIds instanceof Set ? keepIds : new Set();
    const drop = dropIds instanceof Set ? dropIds : new Set();
    const byId = new Map();
    for (const s of arr) if (s && s.id !== undefined && !byId.has(s.id)) byId.set(s.id, s);
    const out = [];
    const used = new Set();
    let changed = false;
    for (const r of next) {
      if (!r || typeof r !== "object" || used.has(r.id)) continue;
      used.add(r.id);
      if (drop.has(r.id)) { changed = true; continue; }
      const cur = byId.get(r.id);
      if (cur && (busy.has(cur) || keep.has(r.id))) { out.push(cur); continue; }
      if (cur) {
        if (shapeSig(cur) !== shapeSig(r)) {
          for (const k of Object.keys(cur)) if (!k.startsWith("_") && !(k in r)) delete cur[k];
          for (const k of Object.keys(r)) if (!k.startsWith("_")) cur[k] = r[k];
          changed = true;
        }
        out.push(cur);
      } else {
        out.push(r);
        changed = true;
      }
    }
    // Local shapes the incoming list does not have: kept only while in use or when asked to.
    let insertAt = 0;
    for (const s of arr) {
      if (!s || used.has(s.id)) {
        const i = out.indexOf(s);
        if (i !== -1) insertAt = i + 1;
        continue;
      }
      if (busy.has(s) || keep.has(s.id)) {
        out.splice(insertAt, 0, s);
        insertAt++;
        used.add(s.id);
      } else {
        changed = true;
      }
    }
    if (!changed && out.length === arr.length && out.every((s, i) => s === arr[i])) return false;
    arr.length = 0;
    for (const s of out) arr.push(s);
    return true;
  }

  function getShapes() {
    if (!Array.isArray(state.db[state.ticker])) state.db[state.ticker] = [];
    return state.db[state.ticker];
  }

  function getSelectedShape() {
    if (!state.selectedId) return null;
    return getShapes().find((s) => s.id === state.selectedId) || null;
  }

  function getSelectedShapes() {
    const shapes = getShapes();
    if (state.selectedIds.size > 0) {
      return shapes.filter((s) => state.selectedIds.has(s.id));
    }
    return state.selectedId ? shapes.filter((s) => s.id === state.selectedId) : [];
  }

  function clearSelection() {
    state.selectedId = null;
    state.selectedIds.clear();
  }

  function setSingleSelection(id) {
    state.selectedId = id;
    state.selectedIds.clear();
    if (id !== null && id !== undefined) state.selectedIds.add(id);
  }

  function getCurrentResolution() {
    try {
      const tv = typeof tvChart === "function" ? tvChart() : null;
      return tv && tv.c && tv.c.resolution ? String(tv.c.resolution() || "").toUpperCase() : "";
    } catch {
      return "";
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Visibility by timeframe, like TradingView's Visibility tab: each unit can be on or off, and
  // seconds / minutes / hours / days / weeks / months have a from-to range (e.g. hours 1-4 shows a
  // drawing on 1H, 2H, 3H and 4H only). Stored on the drawing as `visRanges`; a drawing without it
  // shows everywhere (or follows the older right-click interval list, `visIntervals`).
  // ---------------------------------------------------------------------------------------------
  const VIS_UNITS = [
    { key: "ticks", max: 0 },
    { key: "seconds", max: 59 },
    { key: "minutes", max: 59 },
    { key: "hours", max: 24 },
    { key: "days", max: 366 },
    { key: "weeks", max: 52 },
    { key: "months", max: 12 },
    { key: "ranges", max: 0 },
  ];

  /** TradingView resolution code -> { unit, value }: "1T", "15S", "5", "240" (= 4 hours), "1D", "W", "3M", "100R"... */
  function parseResolution(res) {
    const r = String(res === undefined || res === null ? "" : res).trim().toUpperCase();
    if (!r) return null;
    const m = r.match(/^(\d*)([TSHDWMR]?)$/);
    if (!m) return null;
    const n = m[1] === "" ? 1 : parseInt(m[1], 10);
    if (!Number.isFinite(n) || n <= 0) return null;
    switch (m[2]) {
      case "T": return { unit: "ticks", value: n };
      case "S": return { unit: "seconds", value: n };
      case "H": return { unit: "hours", value: n };
      case "D": return { unit: "days", value: n };
      case "W": return { unit: "weeks", value: n };
      case "M": return { unit: "months", value: n };
      case "R": return { unit: "ranges", value: n };
      default:
        if (m[1] === "") return null;
        // TradingView counts 60, 120, 240... minutes as hours (its Visibility tab does the same).
        if (n >= 60 && n % 60 === 0) return { unit: "hours", value: n / 60 };
        return { unit: "minutes", value: n };
    }
  }

  /** A complete, clamped copy of a `visRanges` value (missing units: on, full range). */
  function normalizeVisRanges(v) {
    const src = v && typeof v === "object" ? v : {};
    const out = {};
    for (const u of VIS_UNITS) {
      const cur = src[u.key];
      if (u.max === 0) {
        out[u.key] = { on: !(cur === false || (cur && typeof cur === "object" && cur.on === false)) };
        continue;
      }
      const o = cur && typeof cur === "object" ? cur : {};
      let min = Math.round(Number(o.min));
      let max = Math.round(Number(o.max));
      if (!Number.isFinite(min)) min = 1;
      if (!Number.isFinite(max)) max = u.max;
      min = Math.max(1, Math.min(u.max, min));
      max = Math.max(1, Math.min(u.max, max));
      if (min > max) [min, max] = [max, min];
      out[u.key] = { on: o.on !== false && cur !== false, min, max };
    }
    return out;
  }

  /** True when every unit is on over its full range (the same as having no rule at all). */
  function visRangesIsDefault(v) {
    const n = normalizeVisRanges(v);
    return VIS_UNITS.every((u) => n[u.key].on && (u.max === 0 || (n[u.key].min === 1 && n[u.key].max === u.max)));
  }

  /** Whether `visRanges` lets a drawing show on the resolution `res` (unknown resolutions: shown). */
  function visRangesAllowRes(v, res) {
    const p = parseResolution(res);
    if (!p) return true;
    const def = VIS_UNITS.find((u) => u.key === p.unit);
    const r = normalizeVisRanges(v)[p.unit];
    if (!def || !r) return true;
    if (!r.on) return false;
    if (def.max === 0) return true;
    // A full range also covers values past the unit's top (e.g. 90 minutes, 2-day bars of 400 days).
    if (r.min === 1 && r.max === def.max) return true;
    return p.value >= r.min && p.value <= r.max;
  }

  function isShapeVisible(s, currentRes) {
    if (!s || s.hidden) return false;
    const res0 = currentRes !== undefined ? currentRes : undefined;
    if (featureHidesShape(s, res0 !== undefined ? res0 : getCurrentResolution())) return false;
    if (s.visAllTimeframes === false) {
      const res = res0 !== undefined ? res0 : getCurrentResolution();
      if (!Array.isArray(s.visIntervals) || !s.visIntervals.length) return false;
      if (!(!!res && s.visIntervals.includes(res))) return false;
    }
    if (s.visRanges && typeof s.visRanges === "object") {
      const res = res0 !== undefined ? res0 : getCurrentResolution();
      if (!visRangesAllowRes(s.visRanges, res)) return false;
    }
    return true;
  }

  function cloneSelectedShapes() {
    const selected = getSelectedShapes();
    if (!selected.length) return;
    pushHistory();
    const newIds = [];
    for (const s of selected) {
      const copy = JSON.parse(JSON.stringify(s));
      copy.id = Date.now() + Math.random();
      copy.pts = copy.pts.map((p) => {
        const sp = toScreenPt(p);
        return toChartPt(sp.x + 18, sp.y + 16);
      });
      getShapes().push(copy);
      newIds.push(copy.id);
    }
    state.selectedIds = new Set(newIds);
    state.selectedId = newIds[0] || null;
    saveDb();
    refreshStatus();
    refreshPropBar();
  }

  function copySelectedShapes() {
    const selected = getSelectedShapes();
    if (!selected.length) return false;
    state.clipboard = selected.map((s) => JSON.parse(JSON.stringify(s)));
    return true;
  }

  function pasteClipboardShapes() {
    if (!Array.isArray(state.clipboard) || !state.clipboard.length) return false;
    pushHistory();
    const newIds = [];
    for (const src of state.clipboard) {
      const copy = JSON.parse(JSON.stringify(src));
      copy.id = Date.now() + Math.random();
      delete copy.hidden;
      copy.pts = copy.pts.map((p) => {
        const sp = toScreenPt(p);
        return toChartPt(sp.x + 18, sp.y + 16);
      });
      getShapes().push(copy);
      newIds.push(copy.id);
    }
    state.selectedIds = new Set(newIds);
    state.selectedId = newIds[0] || null;
    saveDb();
    refreshStatus();
    refreshPropBar();
    return true;
  }

  function toggleLockSelectedShapes() {
    const selected = getSelectedShapes();
    if (!selected.length) return;
    const nextLocked = !selected.every((x) => x.locked);
    for (const s of selected) s.locked = nextLocked;
    saveDb();
    refreshPropBar();
  }

  function hideSelectedShapes() {
    const selected = getSelectedShapes();
    if (!selected.length) return;
    pushHistory();
    for (const s of selected) s.hidden = true;
    clearSelection();
    saveDb();
    refreshStatus();
    refreshPropBar();
  }

  function deleteSelectedShapes() {
    const selected = getSelectedShapes();
    if (!selected.length) return;
    if (typeof syncBlocksEdit === "function" && syncBlocksEdit()) {
      if (typeof syncViewOnlyNotice === "function") syncViewOnlyNotice();
      return;
    }
    pushHistory();
    const delSet = new Set(selected.map((s) => s.id));
    state.db[state.ticker] = getShapes().filter((x) => !delSet.has(x.id));
    clearSelection();
    saveDb();
    refreshStatus();
    refreshPropBar();
    nllLog(`Deleted ${delSet.size} shape(s)`);
  }

  function getVisualOrderState(shapes, selectedSet) {
    if (!shapes.length || !selectedSet.size) return { canFront: false, canBack: false };
    const curRes = getCurrentResolution();
    const visible = shapes.filter((s) => isShapeVisible(s, curRes));
    const visSelCount = visible.reduce((acc, s) => acc + (selectedSet.has(s.id) ? 1 : 0), 0);
    const list = visSelCount > 0 ? visible : shapes;
    const n = visSelCount > 0 ? visSelCount : selectedSet.size;
    if (list.length <= n) return { canFront: false, canBack: false };
    const atFront = list.slice(-n).every((s) => selectedSet.has(s.id));
    const atBack = list.slice(0, n).every((s) => selectedSet.has(s.id));
    return { canFront: !atFront, canBack: !atBack };
  }

  function reorderSelectedShapes(direction, targetIds) {
    const shapes = getShapes();
    const selectedSet = targetIds ? new Set(targetIds) : new Set(getSelectedShapes().map((s) => s.id));
    if (!shapes.length || !selectedSet.size) return false;
    const ord = getVisualOrderState(shapes, selectedSet);
    if ((direction === "front" || direction === "forward") && !ord.canFront) return false;
    if ((direction === "back" || direction === "backward") && !ord.canBack) return false;
    pushHistory();
    const curRes = getCurrentResolution();
    const useVisible = shapes.some((s) => selectedSet.has(s.id) && isShapeVisible(s, curRes));
    const isPeer = (s) => !selectedSet.has(s.id) && (!useVisible || isShapeVisible(s, curRes));
    if (direction === "front") {
      state.db[state.ticker] = [
        ...shapes.filter((s) => !selectedSet.has(s.id)),
        ...shapes.filter((s) => selectedSet.has(s.id)),
      ];
    } else if (direction === "back") {
      state.db[state.ticker] = [
        ...shapes.filter((s) => selectedSet.has(s.id)),
        ...shapes.filter((s) => !selectedSet.has(s.id)),
      ];
    } else if (direction === "forward") {
      for (let i = shapes.length - 2; i >= 0; i--) {
        if (!selectedSet.has(shapes[i].id)) continue;
        let target = -1;
        for (let j = i + 1; j < shapes.length; j++) {
          if (isPeer(shapes[j])) {
            target = j;
            break;
          }
          if (selectedSet.has(shapes[j].id)) break;
        }
        if (target !== -1) {
          const [moved] = shapes.splice(i, 1);
          shapes.splice(target, 0, moved);
        }
      }
    } else if (direction === "backward") {
      for (let i = 1; i < shapes.length; i++) {
        if (!selectedSet.has(shapes[i].id)) continue;
        let target = -1;
        for (let j = i - 1; j >= 0; j--) {
          if (isPeer(shapes[j])) {
            target = j;
            break;
          }
          if (selectedSet.has(shapes[j].id)) break;
        }
        if (target !== -1) {
          const [moved] = shapes.splice(i, 1);
          shapes.splice(target, 0, moved);
        }
      }
    }
    saveDb();
    refreshPropBar();
    if (typeof renderObjectTreeModal === "function") renderObjectTreeModal();
    if (typeof renderOverlayNow === "function") renderOverlayNow();
    return true;
  }

