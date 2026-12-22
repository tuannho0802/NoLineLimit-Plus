(() => {
  const NLL_BUILD = "765b0f344c38";
  if (window.__TV_DRAW_PRO__) {
    const running = window.__TV_DRAW_PRO__;
    if (running.build !== NLL_BUILD) {
      let tried = "";
      try {
        tried = sessionStorage.getItem("nll_reload_build") || "";
      } catch {
      }
      if (tried !== NLL_BUILD) {
        try {
          sessionStorage.setItem("nll_reload_build", NLL_BUILD);
        } catch {
        }
        try {
          if (typeof window.tvDrawLog === "function") window.tvDrawLog(JSON.stringify({ level: "warn", tag: "OVERLAY", msg: "Older overlay (" + (running.build || "old") + ") found; reloading the page to load " + NLL_BUILD }));
        } catch {
        }
        location.reload();
      }
      return;
    }
    if (typeof window.__nllSetFeatures === "function" && window.__NLL_FEATURES__) window.__nllSetFeatures(window.__NLL_FEATURES__);
    return;
  }
  function startOverlay() {
    if (window.__TV_DRAW_PRO__) return;
    const NLL_VERSION = "v1.0.6";
    const STORAGE_KEY = "tv_draw_pro_v1";
    const UI_STORAGE_KEY = "tv_draw_ui_v1";
    const CONFIG_STORAGE_KEY = "tv_draw_cfg_v1";
    const PRESETS_STORAGE_KEY = "tv_draw_tool_presets_v1";
    const UI_FONT_STACK = "-apple-system, BlinkMacSystemFont, 'Trebuchet MS', Roboto, Ubuntu, 'Segoe UI', sans-serif";
    function overlayLog(level, tag, msg) {
      try {
        if (typeof window.tvDrawLog === "function") {
          window.tvDrawLog(JSON.stringify({ level, tag, msg: String(msg) }));
        }
      } catch {
      }
    }
    window.addEventListener("error", (ev) => {
      const loc = ev.filename ? ` (${ev.filename}:${ev.lineno || 0})` : "";
      overlayLog("error", "OVERLAY", `Uncaught error: ${ev.message || "unknown"}${loc}`);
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
      journalSnapshot: "Alt+J"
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
      lineOpacity: 1,
      lineStyle: "solid",
      lineWidth: 2,
      rrRatio: 1,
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
      shortcuts: { ...DEFAULT_SHORTCUTS }
    };
    const I18N = {};
    function tr(key) {
      const lang = state.config.language === "vi" ? "vi" : "en";
      return I18N[lang] && I18N[lang][key] || I18N.en && I18N.en[key] || key;
    }
    function trTool(id) {
      const k = `tool_${id}`;
      const v = tr(k);
      return v !== k ? v : TOOL_NAMES[id] || id;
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
      } catch {
      }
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
      } catch {
      }
    }
    const state = {
      visible: true,
      nativeTvMode: loadConfig().defaultMode === "tv",
      drawingsHidden: false,
      magnet: false,
      tool: "cursor",
      /** @type {{tool:string, variant:string}|null} Favourite variant in use (Elliott degree or template). */
      activeVariant: null,
      config: loadConfig(),
      toolPresets: {},
      ticker: "DEFAULT",
      timeframe: "",
      tfMinutes: null,
      db: {},
      history: {},
      redoStack: {},
      selectedId: null,
      selectedIds: /* @__PURE__ */ new Set(),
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
        timer: null
      }
    };
    if (state.config.blockTvAds !== false) {
      try {
        localStorage.setItem("forcefeaturetoggle.tvd_paid_only_access", "false");
      } catch {
      }
    }
    function loadDb() {
      try {
        const disk = window.__TV_DRAW_DISK_SEED__ && typeof window.__TV_DRAW_DISK_SEED__ === "object" ? window.__TV_DRAW_DISK_SEED__ : null;
        const local = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
        const diskTs = Number(disk && disk.__updatedAt) || 0;
        const localTs = Number(local && local.__updatedAt) || 0;
        const diskHasData = !!(disk && Object.keys(disk).length > 0);
        const preferDisk = diskHasData && diskTs >= localTs;
        state.db = preferDisk ? Object.assign({}, local || {}, disk) : Object.assign({}, disk || {}, local || {});
        if (preferDisk) {
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state.db));
          } catch {
          }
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
      } catch {
      }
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
    const PRESET_SKIP_KEYS = /* @__PURE__ */ new Set([
      "id",
      "tool",
      "pts",
      "text",
      "locked",
      "visible",
      "timeframes",
      "name",
      "fromVariant",
      "layerId",
      "groupId",
      "alertId",
      "alerts",
      "journal",
      "note",
      "createdAt",
      "updatedAt",
      "symbol",
      "ticker"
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
        if (!isPresetKey(k) || shape[k] === void 0 || typeof shape[k] === "function") continue;
        p[k] = clonePresetVal(shape[k]);
      }
      state.toolPresets[shape.tool] = p;
      storeToolPresets();
    }
    function cleanPathPoints(pts, project, minPx = 3) {
      const out = [];
      let prevScr = null;
      for (const pt of pts || []) {
        if (!pt) continue;
        let scr = null;
        try {
          scr = project ? project(pt) : null;
        } catch {
        }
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
    function storeToolPresets() {
      const savedAt = Date.now();
      try {
        localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(state.toolPresets));
        localStorage.setItem(PRESETS_STORAGE_KEY + "_at", String(savedAt));
      } catch {
      }
      if (rememberStyleOn() && state.db) {
        state.db.__toolPresets = { savedAt, presets: clonePresetVal(state.toolPresets) };
      }
    }
    function autoRememberStyles() {
      if (!rememberStyleOn()) return;
      if (state.settingsModalOpen) return;
      const ids = new Set(state.selectedIds || []);
      if (state.selectedId) ids.add(state.selectedId);
      if (!ids.size) return;
      const list = typeof getShapes === "function" ? getShapes() : [];
      const prevById = lastSnapshotShapes();
      const before = JSON.stringify(state.toolPresets);
      for (const sh of list) {
        if (!sh || !ids.has(sh.id) || sh.fromVariant) continue;
        const prev = prevById.get(sh.id);
        if (!prev || styleSignature(prev) === styleSignature(sh)) continue;
        const p = Object.assign({}, state.toolPresets[sh.tool] || {});
        for (const k of Object.keys(sh)) {
          if (!isPresetKey(k) || sh[k] === void 0 || typeof sh[k] === "function") continue;
          p[k] = clonePresetVal(sh[k]);
        }
        state.toolPresets[sh.tool] = p;
      }
      if (JSON.stringify(state.toolPresets) !== before) storeToolPresets();
    }
    function styleSignature(sh) {
      const out = {};
      for (const k of Object.keys(sh).sort()) {
        if (isPresetKey(k) && sh[k] !== void 0 && typeof sh[k] !== "function") out[k] = sh[k];
      }
      return JSON.stringify(out);
    }
    let snapCache = { raw: "", map: /* @__PURE__ */ new Map() };
    function lastSnapshotShapes() {
      const h = state.history && state.history[state.ticker] || [];
      const raw = h.length ? h[h.length - 1] : "";
      if (raw === snapCache.raw) return snapCache.map;
      const map = /* @__PURE__ */ new Map();
      try {
        for (const sh of JSON.parse(raw || "[]")) if (sh && sh.id != null) map.set(sh.id, sh);
      } catch {
      }
      snapCache = { raw, map };
      return map;
    }
    function adoptDbToolPresets() {
      if (!rememberStyleOn()) return false;
      const rec = state.db && state.db.__toolPresets;
      if (!rec || typeof rec !== "object" || !rec.presets || typeof rec.presets !== "object") return false;
      let localAt = 0;
      try {
        localAt = Number(localStorage.getItem(PRESETS_STORAGE_KEY + "_at")) || 0;
      } catch {
      }
      if ((Number(rec.savedAt) || 0) <= localAt) return false;
      state.toolPresets = Object.assign({}, state.toolPresets, clonePresetVal(rec.presets));
      try {
        localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(state.toolPresets));
        localStorage.setItem(PRESETS_STORAGE_KEY + "_at", String(rec.savedAt));
      } catch {
      }
      return true;
    }
    const ANNOTATION_DEFAULTS = {
      path: { rightEnd: "arrow" },
      text: { color: "#707070", fillColor: "#2962ff", fillOpacity: 0.25, fillBackground: false, drawBorder: false, fontSize: 16, textColor: "#d1d4dc", wordWrap: false, wordWrapWidth: 220 },
      textnote: { color: "#787b86", fillColor: "#ffffff", fillOpacity: 1, drawBackground: true, drawBorder: false, borderColor: "#ebebeb", textColor: "#131722", fontSize: 14, lineWidth: 1 },
      pricenote: { color: "#2962ff", fillColor: "#2962ff", fillOpacity: 1, textColor: "#ffffff", fontSize: 13, lineWidth: 1 },
      note: { color: "#2962ff", fillColor: "#ffffff", fillOpacity: 1, drawBackground: true, drawBorder: false, borderColor: "#ebebeb", textColor: "#131722", fontSize: 14 },
      table: { color: "#dbdbdb", fillColor: "#ffffff", fillOpacity: 1, textColor: "#131722", fontSize: 14, rowsCount: 3, colsCount: 3, horzAlign: "left" },
      callout: { color: "#0097a7", fillColor: "#0097a7", fillOpacity: 0.7, textColor: "#ffffff", fontSize: 14, lineWidth: 2, wordWrap: false, wordWrapWidth: 220 },
      comment: { color: "#2962ff", fillColor: "#2962ff", fillOpacity: 1, textColor: "#ffffff", fontSize: 15 },
      pricelabel: { color: "#2962ff", fillColor: "#2962ff", fillOpacity: 1, textColor: "#ffffff", fontSize: 14, boldText: true },
      signpost: { color: "#2962ff", fillColor: "#ffffff", fillOpacity: 1, textColor: "#131722", fontSize: 13 },
      flag: { color: "#2962ff", fillColor: "#2962ff", fillOpacity: 1 }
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
        pts
      });
      if (tool === "curve" || tool === "doublecurve") s.curveV2 = true;
      const av = state.activeVariant;
      if (av && av.tool === tool && av.variant) {
        if (av.variant.startsWith("deg:")) s.elliottDegree = av.variant.slice(4);
        else if (av.variant.startsWith("tpl:") && typeof loadTemplates === "function") {
          try {
            const tpl = (loadTemplates()[tool] || {})[av.variant.slice(4)];
            if (tpl && typeof applyTemplateProps === "function") applyTemplateProps(s, tpl);
          } catch {
          }
        }
        s.fromVariant = av.variant;
      }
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
      state.db.__updatedAt = Date.now();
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
        } catch {
        }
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
        const nextTs = Number(next.__updatedAt) || 0;
        const curTs = Number(state.db && state.db.__updatedAt) || 0;
        if (nextTs && curTs && nextTs < curTs) return;
        state.db = next;
        const validIds = new Set(getShapes().map((s) => s.id));
        if (state.selectedId && !validIds.has(state.selectedId)) state.selectedId = null;
        state.selectedIds = new Set(Array.from(state.selectedIds).filter((id) => validIds.has(id)));
        if (typeof refreshStatus === "function") refreshStatus();
        if (typeof refreshPropBar === "function") refreshPropBar();
      } catch {
      }
    });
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
      if (id !== null && id !== void 0) state.selectedIds.add(id);
    }
    function getCurrentResolution() {
      try {
        const tv = typeof tvChart === "function" ? tvChart() : null;
        return tv && tv.c && tv.c.resolution ? String(tv.c.resolution() || "").toUpperCase() : "";
      } catch {
        return "";
      }
    }
    function isShapeVisible(s, currentRes) {
      if (!s || s.hidden) return false;
      if (featureHidesShape(s, currentRes !== void 0 ? currentRes : getCurrentResolution())) return false;
      if (s.visAllTimeframes === false) {
        const res = currentRes !== void 0 ? currentRes : getCurrentResolution();
        if (!Array.isArray(s.visIntervals) || !s.visIntervals.length) return false;
        return !!res && s.visIntervals.includes(res);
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
          ...shapes.filter((s) => selectedSet.has(s.id))
        ];
      } else if (direction === "back") {
        state.db[state.ticker] = [
          ...shapes.filter((s) => selectedSet.has(s.id)),
          ...shapes.filter((s) => !selectedSet.has(s.id))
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
    function mapTvLineStyle(v) {
      if (v === 1 || v === "dot") return "dot";
      if (v === 2 || v === "dash") return "dash";
      if (v === 0 || v === "solid") return "solid";
      return null;
    }
    function parseRgba(c) {
      if (typeof c !== "string") return null;
      const m = c.trim().match(/^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)$/i);
      if (!m) return null;
      return { rgb: `rgb(${m[1]}, ${m[2]}, ${m[3]})`, alpha: Math.max(0, Math.min(1, parseFloat(m[4]))) };
    }
    function hasRgbaAlphaZero(c) {
      const p = parseRgba(c);
      return p ? p.alpha === 0 : false;
    }
    function tvElliottDegreeToKey(v) {
      if (typeof ELLIOTT_DEGREES === "undefined" || v === void 0 || v === null) return null;
      if (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < ELLIOTT_DEGREES.length) return ELLIOTT_DEGREES[v].key;
      if (typeof v === "string") {
        const norm = v.toLowerCase().replace(/[^a-z]/g, "");
        const hit = ELLIOTT_DEGREES.find((d) => d.key === norm);
        if (hit) return hit.key;
      }
      return null;
    }
    function tvPropsToOverlayProps(obj, toolId) {
      if (!obj || typeof obj !== "object") return null;
      const p = {};
      const mainCol = obj.linecolor || obj.lineColor || obj.color || obj.borderColor || obj.bordercolor || obj.markerColor || obj.plateColor || obj.flagColor;
      if (mainCol) p.color = mainCol;
      const bgCol = obj.backgroundColor || obj.fillColor;
      const bgRgba = parseRgba(bgCol);
      if (bgCol) p.fillColor = bgRgba ? bgRgba.rgb : bgCol;
      if (typeof obj.fillBackground === "boolean") p.showFill = obj.fillBackground;
      else if (typeof obj.drawBackground === "boolean") p.showFill = obj.drawBackground;
      if (obj.fillBackground === false || obj.drawBackground === false) p.fillOpacity = 0;
      else if (bgRgba) p.fillOpacity = bgRgba.alpha;
      else if (typeof obj.backgroundTransparency === "number") p.fillOpacity = Math.max(0, Math.min(1, 1 - obj.backgroundTransparency / 100));
      else if (typeof obj.transparency === "number") p.fillOpacity = Math.max(0, Math.min(1, 1 - obj.transparency / 100));
      else if (obj.fillBackground === true || obj.drawBackground === true) p.fillOpacity = bgCol === "#ffffff" ? 1 : 0.2;
      if (typeof obj.showBorder === "boolean") {
        p.showBorder = obj.showBorder;
        p.lineOpacity = obj.showBorder ? 1 : 0;
      } else if (typeof obj.drawBorder === "boolean") {
        p.showBorder = obj.drawBorder;
        p.lineOpacity = obj.drawBorder ? 1 : 0;
      } else if (hasRgbaAlphaZero(mainCol)) {
        p.showBorder = false;
        p.lineOpacity = 0;
      } else if (mainCol) {
        p.showBorder = true;
        p.lineOpacity = 1;
      }
      const lw = typeof obj.linewidth === "number" ? obj.linewidth : obj.borderWidth;
      if (typeof lw === "number") p.lineWidth = Math.max(1, Math.min(4, lw));
      const ls = mapTvLineStyle(obj.linestyle !== void 0 ? obj.linestyle : obj.borderStyle);
      if (ls) p.lineStyle = ls;
      if (typeof obj.extendLeft === "boolean") p.extendLeft = obj.extendLeft;
      if (typeof obj.extendRight === "boolean") p.extendRight = obj.extendRight;
      if (obj.middleLine && typeof obj.middleLine === "object") {
        if (typeof obj.middleLine.showLine === "boolean") p.showMidline = obj.middleLine.showLine;
        if (obj.middleLine.lineColor) p.midlineColor = obj.middleLine.lineColor;
        if (typeof obj.middleLine.lineWidth === "number") p.midlineWidth = obj.middleLine.lineWidth;
        const ms = mapTvLineStyle(obj.middleLine.lineStyle);
        if (ms) p.midlineStyle = ms;
      } else {
        if (typeof obj.showMidline === "boolean") p.showMidline = obj.showMidline;
        else if (typeof obj.middleLine === "boolean") p.showMidline = obj.middleLine;
        if (obj.midlineColor || obj.middleLineColor) p.midlineColor = obj.midlineColor || obj.middleLineColor;
        const mw = obj.midlineWidth ?? obj.middleLineWidth;
        if (typeof mw === "number") p.midlineWidth = mw;
        const ms = mapTvLineStyle(obj.midlineStyle !== void 0 ? obj.midlineStyle : obj.middleLineStyle);
        if (ms) p.midlineStyle = ms;
      }
      if (typeof obj.text === "string") p.text = obj.text;
      if (typeof obj.showLabel === "boolean") p.showLabel = obj.showLabel;
      const fs = typeof obj.fontsize === "number" ? obj.fontsize : obj.fontSize;
      if (typeof fs === "number") p.fontSize = fs;
      if (typeof obj.bold === "boolean") p.boldText = obj.bold;
      if (typeof obj.italic === "boolean") p.italicText = obj.italic;
      if (obj.textcolor || obj.textColor || (["text", "callout", "comment", "pricelabel"].includes(toolId) ? obj.color : null)) {
        p.textColor = obj.textcolor || obj.textColor || obj.color;
      }
      if (obj.horzLabelsAlign || obj.textAlign || obj.horzAlign) p.textAlign = obj.horzLabelsAlign || obj.textAlign || obj.horzAlign;
      if (obj.vertLabelsAlign || obj.textVAlign) p.textVAlign = obj.vertLabelsAlign || obj.textVAlign;
      if (obj.borderColor || obj.bordercolor) p.borderColor = obj.borderColor || obj.bordercolor;
      if (obj.priceLabelBackgroundColor) p.priceLabelBackgroundColor = obj.priceLabelBackgroundColor;
      if (obj.priceLabelTextColor) p.priceLabelTextColor = obj.priceLabelTextColor;
      if (typeof obj.rowsCount === "number") p.rowsCount = obj.rowsCount;
      if (typeof obj.colsCount === "number") p.colsCount = obj.colsCount;
      if (Array.isArray(obj.cells)) p.cells = obj.cells;
      if (Array.isArray(obj.columnWidths)) p.columnWidths = obj.columnWidths;
      if (Array.isArray(obj.rowHeights)) p.rowHeights = obj.rowHeights;
      if (typeof obj.emoji === "string") p.emoji = obj.emoji;
      if (toolId === "fibo" || toolId === "fibext") {
        if (typeof obj.showPrices === "boolean") p.showFibPrices = obj.showPrices;
        if (typeof obj.showCoeffs === "boolean") p.showFibLevels = obj.showCoeffs;
        if (typeof obj.reverse === "boolean") p.fibReverse = obj.reverse;
        if (typeof obj.extendLines === "boolean") p.extendRight = obj.extendLines;
        if (typeof obj.extendLinesLeft === "boolean") p.extendLeft = obj.extendLinesLeft;
        if (obj.horzLabelsAlign) p.fibLabelAlign = obj.horzLabelsAlign;
        if (obj.trendline && typeof obj.trendline === "object") {
          if (typeof obj.trendline.visible === "boolean") p.showFibTrendline = obj.trendline.visible;
          if (obj.trendline.color) p.fibTrendColor = obj.trendline.color;
          const ts = mapTvLineStyle(obj.trendline.linestyle);
          if (ts) p.fibTrendStyle = ts;
        }
        const lvls = [];
        const cols = {};
        for (let i = 1; i <= 24; i++) {
          const lv = obj[`level${i}`];
          if (lv && typeof lv === "object" && typeof lv.coeff === "number" && lv.visible) {
            lvls.push(lv.coeff);
            if (lv.color) cols[String(lv.coeff)] = lv.color;
          }
        }
        if (lvls.length) {
          p.fibLevels = lvls;
          if (Object.keys(cols).length) p.fibColors = cols;
        }
      }
      if (["fibchannel", "fibtimeext", "fibwedge", "fibcircles", "fibarcs", "fibfan"].includes(toolId)) {
        const lvls = [];
        const cols = {};
        for (let i = 1; i <= 24; i++) {
          const lv = obj[`level${i}`] || obj[`hlevel${i}`];
          if (lv && typeof lv === "object" && typeof lv.coeff === "number" && lv.visible) {
            lvls.push(lv.coeff);
            if (lv.color) cols[String(lv.coeff)] = lv.color;
          }
        }
        if (lvls.length) {
          p.fibLevels = lvls;
          if (Object.keys(cols).length) p.fibColors = cols;
        }
        if (typeof obj.useOneColor === "boolean") p.fibOneColor = obj.useOneColor;
      }
      if (toolId && toolId.startsWith("elliott")) {
        const deg = tvElliottDegreeToKey(obj.degree);
        if (deg) p.elliottDegree = deg;
        if (typeof obj.showWave === "boolean") p.showWave = obj.showWave;
      }
      if (toolId === "gannbox") {
        if (typeof obj.reverse === "boolean") p.gannReverse = obj.reverse;
        if (typeof obj.showLeftLabels === "boolean") p.gannLeftLabels = obj.showLeftLabels;
        if (typeof obj.showRightLabels === "boolean") p.gannRightLabels = obj.showRightLabels;
        if (typeof obj.showTopLabels === "boolean") p.gannTopLabels = obj.showTopLabels;
        if (typeof obj.showBottomLabels === "boolean") p.gannBottomLabels = obj.showBottomLabels;
        if (typeof obj.fillHorzBackground === "boolean") p.gannPriceBg = obj.fillHorzBackground;
        if (typeof obj.horzTransparency === "number") p.gannPriceBgOpacity = Math.max(0, Math.min(1, 1 - obj.horzTransparency / 100));
        if (typeof obj.fillVertBackground === "boolean") p.gannTimeBg = obj.fillVertBackground;
        if (typeof obj.vertTransparency === "number") p.gannTimeBgOpacity = Math.max(0, Math.min(1, 1 - obj.vertTransparency / 100));
        if (obj.fans && typeof obj.fans === "object") {
          if (typeof obj.fans.visible === "boolean") p.gannAngles = obj.fans.visible;
          if (obj.fans.color) p.gannAnglesColor = obj.fans.color;
        }
        if (typeof obj.useOneColor === "boolean") p.gannOneColor = obj.useOneColor;
        if (obj.oneColor) p.gannOneColorVal = obj.oneColor;
        const pl = [];
        const pc = {};
        for (let i = 1; i <= 24; i++) {
          const lv = obj[`hlevel${i}`];
          if (lv && typeof lv.coeff === "number" && lv.visible) {
            pl.push(lv.coeff);
            if (lv.color) pc[String(lv.coeff)] = lv.color;
          }
        }
        if (Array.isArray(obj.priceLevels)) {
          for (const lv of obj.priceLevels) {
            if (lv && typeof lv.coeff === "number" && lv.visible !== false) {
              pl.push(lv.coeff);
              if (lv.color) pc[String(lv.coeff)] = lv.color;
            }
          }
        }
        if (pl.length) {
          p.gannPriceLevels = pl;
          if (Object.keys(pc).length) p.gannPriceColors = pc;
        }
        const tl = [];
        const tc = {};
        for (let i = 1; i <= 24; i++) {
          const lv = obj[`vlevel${i}`];
          if (lv && typeof lv.coeff === "number" && lv.visible) {
            tl.push(lv.coeff);
            if (lv.color) tc[String(lv.coeff)] = lv.color;
          }
        }
        if (Array.isArray(obj.timeLevels)) {
          for (const lv of obj.timeLevels) {
            if (lv && typeof lv.coeff === "number" && lv.visible !== false) {
              tl.push(lv.coeff);
              if (lv.color) tc[String(lv.coeff)] = lv.color;
            }
          }
        }
        if (tl.length) {
          p.gannTimeLevels = tl;
          if (Object.keys(tc).length) p.gannTimeColors = tc;
        }
      }
      return Object.keys(p).length ? p : null;
    }
    function nllLog(msg, level = "info") {
      overlayLog(level, "TV_SYNC", msg);
    }
    function saveCloudTemplate(toolId, name, content) {
      if (!toolId || !name || !content || typeof content !== "object") {
        nllLog(`Template skipped (${toolId}/${name}): invalid content (${typeof content})`);
        return false;
      }
      const mapped = tvPropsToOverlayProps(content, toolId);
      if (!mapped) {
        nllLog(`Template skipped (${toolId}/${name}): raw=${JSON.stringify(content).slice(0, 160)}`);
        return false;
      }
      let existing = {};
      try {
        existing = JSON.parse(localStorage.getItem("tv_draw_templates_v1") || "{}");
      } catch {
      }
      if (!existing[toolId]) existing[toolId] = {};
      const isNew = !existing[toolId][name];
      existing[toolId][name] = mapped;
      try {
        localStorage.setItem("tv_draw_templates_v1", JSON.stringify(existing));
      } catch {
      }
      if (isNew) nllLog(`Synced TV template: ${toolId} / ${name}`);
      return true;
    }
    (function installTvCloudTemplateHook() {
      if (window.__nllFetchHooked) return;
      window.__nllFetchHooked = true;
      const origFetch = typeof window.fetch === "function" ? window.fetch.bind(window) : null;
      const fetchedKeys = /* @__PURE__ */ new Set();
      let lastAuthHeader = "";
      let lastBaseOrigin = `${location.origin}/drawing-templates/`;
      let lastClient = "tradingview.com";
      let lastUser = "";
      let usePathApi = true;
      const TV_REVERSE_TOOL_MAP = {
        trend: "LineToolTrendLine",
        ray: "LineToolRay",
        ext: "LineToolExtended",
        arrow: "LineToolArrow",
        hline: "LineToolHorzLine",
        hray: "LineToolHorzRay",
        vline: "LineToolVertLine",
        cross: "LineToolCrossLine",
        fibo: "LineToolFibRetracement",
        fibext: "LineToolTrendBasedFibExtension",
        fibchannel: "LineToolFibChannel",
        fibfan: "LineToolFibSpeedResistanceFan",
        fibarcs: "LineToolFibSpeedResistanceArcs",
        fibcircles: "LineToolFibCircles",
        fibspiral: "LineToolFibSpiral",
        fibwedge: "LineToolFibWedge",
        fibtimeext: "LineToolTrendBasedFibTime",
        pitchfan: "LineToolPitchfan",
        sineline: "LineToolSineLine",
        timecycles: "LineToolTimeCycles",
        cyclic: "LineToolCircleLines",
        xabcd: "LineTool5PointsPattern",
        cypher: "LineToolCypherPattern",
        abcd: "LineToolABCD",
        headshoulders: "LineToolHeadAndShoulders",
        threedrives: "LineToolThreeDrivers",
        elliott12345: "LineToolElliottImpulse",
        elliottabc: "LineToolElliottCorrection",
        elliottabcde: "LineToolElliottTriangle",
        elliottwxy: "LineToolElliottDoubleCombo",
        elliottwxyxz: "LineToolElliottTripleCombo",
        sector: "LineToolSector",
        anchoredvwap: "LineToolAnchoredVWAP",
        barspattern: "LineToolBarsPattern",
        ghostfeed: "LineToolGhostFeed",
        forecast: "LineToolForecast",
        frvp: "LineToolFixedRangeVolumeProfile",
        anchoredvp: "LineToolAnchoredVolumeProfile",
        box: "LineToolRectangle",
        channel: "LineToolParallelChannel",
        flatchannel: "LineToolFlatBottom",
        disjointchannel: "LineToolDisjointAngle",
        regression: "LineToolRegressionTrend",
        pitchfork: "LineToolPitchfork",
        schiff: "LineToolSchiffPitchfork",
        modschiff: "LineToolSchiffPitchfork2",
        inside: "LineToolInsidePitchfork",
        gannbox: "LineToolGannSquare",
        gannfixed: "LineToolGannFixed",
        gannsquare: "LineToolGannComplex",
        gannfan: "LineToolGannFan",
        long: "LineToolRiskRewardLong",
        short: "LineToolRiskRewardShort",
        measure: "LineToolPriceRange",
        daterange: "LineToolDateRange",
        datepricerange: "LineToolDateAndPriceRange",
        brush: "LineToolBrush",
        path: "LineToolPath",
        text: "LineToolText"
      };
      function extractAuthFromHeaders(headers) {
        if (!headers) return "";
        if (typeof Headers !== "undefined" && headers instanceof Headers) {
          return headers.get("authorization") || "";
        }
        if (Array.isArray(headers)) {
          for (const pair of headers) {
            if (pair && pair[0] && String(pair[0]).toLowerCase() === "authorization" && pair[1]) {
              return String(pair[1]);
            }
          }
          return "";
        }
        return headers.Authorization || headers.authorization || "";
      }
      function detectAuthHeader() {
        return lastAuthHeader || "";
      }
      function parseTemplateUrl(reqUrl) {
        const u = new URL(reqUrl, location.origin);
        const pluralIdx = u.pathname.indexOf("/drawing-templates/");
        const singularIdx = u.pathname.indexOf("/drawing-template/");
        const marker = pluralIdx !== -1 ? "/drawing-templates/" : singularIdx !== -1 ? "/drawing-template/" : "";
        const idx = pluralIdx !== -1 ? pluralIdx : singularIdx;
        if (idx !== -1) {
          const prefix = u.pathname.slice(0, idx + marker.length);
          const rest = u.pathname.slice(idx + marker.length);
          const parts = rest.split("/").filter(Boolean);
          return {
            u,
            isPath: true,
            baseOrigin: `${u.origin}/drawing-templates/`,
            itemOrigin: `${u.origin}/drawing-template/`,
            tvTool: decodeURIComponent(parts[0] || ""),
            tplName: decodeURIComponent(u.searchParams.get("templateName") || u.searchParams.get("name") || parts[1] || "")
          };
        }
        return {
          u,
          isPath: false,
          baseOrigin: `${u.origin}${u.pathname}`,
          itemOrigin: `${u.origin}${u.pathname}`,
          tvTool: u.searchParams.get("tool") || "",
          tplName: u.searchParams.get("templateName") || u.searchParams.get("name") || ""
        };
      }
      function captureStorageParams(reqUrl) {
        try {
          const u = new URL(reqUrl, location.origin);
          if (u.hostname.includes("charts-storage") || u.pathname.includes("charts-storage")) {
            if (u.searchParams.get("client")) lastClient = u.searchParams.get("client");
            if (u.searchParams.get("user")) lastUser = u.searchParams.get("user");
          }
          if (u.pathname.includes("/drawing-templates/")) {
            const parsed = parseTemplateUrl(reqUrl);
            lastBaseOrigin = parsed.baseOrigin;
            usePathApi = true;
          } else if (u.pathname.includes("drawing_templates")) {
            lastBaseOrigin = `${u.origin}${u.pathname}`;
            usePathApi = false;
          }
        } catch {
        }
      }
      function fetchJsonWithAuth(url) {
        if (!origFetch) return Promise.resolve({ ok: false, status: 0, data: null });
        const auth = detectAuthHeader();
        const opts = auth ? { credentials: "include", headers: { Authorization: auth } } : { credentials: "include" };
        return origFetch(url, opts).catch((err) => {
          if (auth) return origFetch(url, { credentials: "include" });
          throw err;
        }).then(async (r) => {
          if (!r) return { ok: false, status: 0, data: null };
          if (!r.ok) return { ok: false, status: r.status, data: null };
          const data = await r.json().catch(() => null);
          return { ok: true, status: r.status, data };
        });
      }
      function handleTemplatePayload(reqUrl, data) {
        try {
          const parsed = parseTemplateUrl(reqUrl);
          captureStorageParams(reqUrl);
          const { u, isPath, tvTool, tplName } = parsed;
          const toolId = mapTvToolId(tvTool);
          if (!toolId) return;
          let payload = data && data.data !== void 0 ? data.data : data;
          if (payload && !Array.isArray(payload) && typeof payload === "object") {
            if (Array.isArray(payload.results)) payload = payload.results;
            else if (Array.isArray(payload.templates)) payload = payload.templates;
            else if (Array.isArray(payload.items)) payload = payload.items;
          }
          if (tplName && payload && typeof payload === "object" && !Array.isArray(payload)) {
            let parsedContent = payload.content || payload.template || payload;
            if (typeof parsedContent === "string") {
              try {
                parsedContent = JSON.parse(parsedContent);
              } catch {
              }
            }
            saveCloudTemplate(toolId, tplName, parsedContent);
          } else if (Array.isArray(payload)) {
            for (const item of payload) {
              const name = typeof item === "string" ? item : item && (item.name || item.title);
              if (!name) continue;
              if (item && typeof item === "object" && (item.content || item.template)) {
                let c = item.content || item.template;
                if (typeof c === "string") {
                  try {
                    c = JSON.parse(c);
                  } catch {
                  }
                }
                if (saveCloudTemplate(toolId, name, c)) continue;
              }
              const cacheKey = `${toolId}::${name}`;
              if (fetchedKeys.has(cacheKey)) continue;
              fetchedKeys.add(cacheKey);
              let itemUrlStr;
              if (isPath) {
                itemUrlStr = `${parsed.itemOrigin}${encodeURIComponent(tvTool)}/?templateName=${encodeURIComponent(name)}`;
              } else {
                const itemUrl = new URL(u.toString());
                itemUrl.searchParams.set("name", name);
                itemUrlStr = itemUrl.toString();
              }
              fetchJsonWithAuth(itemUrlStr).then((res) => {
                if (!res || !res.ok || !res.data) {
                  nllLog(`Template item (${toolId}/${name}): HTTP ${res ? res.status : 0}`);
                  return;
                }
                const d = res.data;
                const inner = d && d.data !== void 0 ? d.data : d;
                let c = inner && (inner.content || inner.template) ? inner.content || inner.template : inner;
                if (typeof c === "string") {
                  try {
                    c = JSON.parse(c);
                  } catch {
                  }
                }
                if (!c || typeof c === "object" && !Object.keys(c).length) return;
                saveCloudTemplate(toolId, name, c);
              }).catch((err) => {
                nllLog(`Template item (${toolId}/${name}) err: ${err && err.message ? err.message : err}`);
              });
            }
          } else if (payload && typeof payload === "object") {
            for (const [k, v] of Object.entries(payload)) {
              if (k === "status" || k === "ok" || k === "code") continue;
              let c = v && typeof v === "object" && (v.content || v.template) ? v.content || v.template : v;
              if (typeof c === "string") {
                try {
                  c = JSON.parse(c);
                } catch {
                }
              }
              if (c && typeof c === "object") {
                saveCloudTemplate(toolId, k, c);
              }
            }
          }
        } catch {
        }
      }
      function isTplUrl(url) {
        const l = String(url || "").toLowerCase();
        return l.includes("/drawing-template/") || l.includes("/drawing-templates/") || l.includes("drawing_templates");
      }
      function detectTvUserId() {
        if (lastUser) return lastUser;
        try {
          if (window.user && window.user.id) return String(window.user.id);
          if (window.initData && window.initData.user && window.initData.user.id) return String(window.initData.user.id);
          if (window.TV && window.TV.user && window.TV.user.id) return String(window.TV.user.id);
        } catch {
        }
        return "";
      }
      window.__nllSyncCloudTemplates = function(toolId) {
        const tvTool = TV_REVERSE_TOOL_MAP[toolId];
        if (!tvTool) return Promise.resolve(false);
        let syncUrl;
        if (usePathApi) {
          syncUrl = `${lastBaseOrigin}${encodeURIComponent(tvTool)}/`;
        } else {
          const uid = detectTvUserId();
          if (!uid) {
            nllLog(`Template sync (${toolId}): waiting for TV template request (no user ID yet)`);
            return Promise.resolve(false);
          }
          const u = new URL(lastBaseOrigin);
          u.searchParams.set("client", lastClient);
          u.searchParams.set("user", uid);
          u.searchParams.set("tool", tvTool);
          syncUrl = u.toString();
        }
        return fetchJsonWithAuth(syncUrl).then((res) => {
          if (!res || !res.ok || !res.data) {
            const code = res && res.status ? `HTTP ${res.status}` : "empty/blocked";
            nllLog(`Template sync (${toolId}): ${code}`);
            return false;
          }
          handleTemplatePayload(syncUrl, res.data);
          return true;
        }).catch((e) => {
          nllLog(`Template sync (${toolId}) error: ${e && e.message ? e.message : e}`);
          return false;
        });
      };
      const seenNetUrls = /* @__PURE__ */ new Set();
      const seenTvShapes = /* @__PURE__ */ new Map();
      function logNativeTvShapes() {
        try {
          const api = window.TradingViewApi;
          const chart = api && typeof api.activeChart === "function" ? api.activeChart() : null;
          if (!chart || typeof chart.getAllShapes !== "function" || typeof chart.getShapeById !== "function") return;
          for (const item of chart.getAllShapes() || []) {
            if (!item || !item.id) continue;
            const sh = chart.getShapeById(item.id);
            const props = sh && typeof sh.getProperties === "function" ? sh.getProperties() : null;
            const pts = sh && typeof sh.getPoints === "function" ? sh.getPoints() : null;
            const sig = JSON.stringify({ n: item.name, pts, props });
            if (seenTvShapes.get(item.id) === sig) continue;
            seenTvShapes.set(item.id, sig);
            nllLog(`TV native [${item.name}] pts=${pts ? pts.length : 0} props=${JSON.stringify(props || {}).slice(0, 4e3)}`);
          }
        } catch {
        }
      }
      if (origFetch) {
        window.fetch = function(input, init) {
          const reqUrl = typeof input === "string" ? input : input && /** @type {any} */
          input.url || "";
          const method = (init && init.method || typeof Request !== "undefined" && input instanceof Request && input.method || "GET").toUpperCase();
          captureStorageParams(reqUrl);
          const auth = extractAuthFromHeaders(init && init.headers) || (typeof Request !== "undefined" && input instanceof Request ? extractAuthFromHeaders(input.headers) : "");
          if (auth) lastAuthHeader = auth;
          const p = origFetch(input, init);
          if (method === "PUT" && reqUrl.includes("/sources")) {
            setTimeout(logNativeTvShapes, 250);
          }
          if (isTplUrl(reqUrl)) {
            const shortUrl = reqUrl.slice(0, 160);
            if (!seenNetUrls.has(shortUrl)) {
              seenNetUrls.add(shortUrl);
              nllLog(`TV fetch (${method}): ${shortUrl}`);
            }
            p.then((resp) => {
              if (!resp || !resp.ok) {
                nllLog(`TV fetch HTTP ${resp ? resp.status : "err"} (${shortUrl})`);
                return;
              }
              resp.clone().json().then((data) => handleTemplatePayload(reqUrl, data)).catch(() => {
              });
            }).catch(() => {
            });
          }
          return p;
        };
      }
      const origOpen = XMLHttpRequest.prototype.open;
      const origSetHeader = XMLHttpRequest.prototype.setRequestHeader;
      const origSend = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.open = function(method, url, ...rest) {
        this.__nllMethod = String(method || "GET").toUpperCase();
        this.__nllUrl = typeof url === "string" ? url : "";
        captureStorageParams(this.__nllUrl);
        return origOpen.apply(this, [method, url, ...rest]);
      };
      XMLHttpRequest.prototype.setRequestHeader = function(k, v) {
        if (String(k).toLowerCase() === "authorization" && v) lastAuthHeader = String(v);
        return origSetHeader.apply(this, arguments);
      };
      XMLHttpRequest.prototype.send = function(...args) {
        if (this.__nllUrl && isTplUrl(this.__nllUrl)) {
          const shortUrl = this.__nllUrl.slice(0, 160);
          if (!seenNetUrls.has(shortUrl)) {
            seenNetUrls.add(shortUrl);
            nllLog(`TV XHR (${this.__nllMethod || "GET"}): ${shortUrl}`);
          }
          this.addEventListener("load", function() {
            try {
              if (this.status >= 200 && this.status < 300 && this.responseText) {
                handleTemplatePayload(this.__nllUrl, JSON.parse(this.responseText));
              } else {
                nllLog(`TV XHR HTTP ${this.status} (${shortUrl})`);
              }
            } catch {
            }
          });
        }
        return origSend.apply(this, args);
      };
      if (window === window.top && location.pathname.includes("/chart")) {
        setTimeout(() => {
          const autoTools = ["trend", "box", "fibo", "gannbox", "fibext", "hline", "hray", "ray", "ext", "arrow", "channel", "long", "short", "text"];
          let idx = 0;
          const step = () => {
            if (idx >= autoTools.length) return;
            const tid = autoTools[idx++];
            window.__nllSyncCloudTemplates(tid).finally(() => {
              setTimeout(step, 160);
            });
          };
          step();
        }, 2500);
      }
    })();
    function syncTvTemplates() {
      let added = 0;
      let existing = {};
      try {
        existing = JSON.parse(localStorage.getItem("tv_draw_templates_v1") || "{}");
      } catch {
      }
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i) || "";
          const kl = k.toLowerCase();
          if (!kl.includes("template")) continue;
          if (kl === "tv_draw_templates_v1") continue;
          const raw = localStorage.getItem(k);
          if (!raw) continue;
          let parsed = null;
          try {
            parsed = JSON.parse(raw);
          } catch {
            continue;
          }
          if (!parsed || typeof parsed !== "object") continue;
          const keyTool = mapTvToolId(k);
          const entries = Array.isArray(parsed) ? parsed.map((it) => [it?.name, it?.content || it?.properties || it, mapTvToolId(it?.tool || it?.type || k)]) : Object.entries(parsed).map(([name, val]) => [name, val?.content || val?.properties || val, mapTvToolId(val?.tool || val?.type || k)]);
          for (const [name, content, tid] of entries) {
            const toolId = tid || keyTool;
            if (!name || !toolId || !content || typeof content !== "object") continue;
            const mapped = tvPropsToOverlayProps(content, toolId);
            if (!mapped) continue;
            if (!existing[toolId]) existing[toolId] = {};
            if (!existing[toolId][name]) {
              existing[toolId][name] = mapped;
              added++;
            }
          }
        }
        if (added > 0) {
          localStorage.setItem("tv_draw_templates_v1", JSON.stringify(existing));
        }
      } catch {
      }
      return added;
    }
    function syncTvPresets() {
      const TV_TOOL_MAP = {
        trendline: "trend",
        ray: "ray",
        extended: "ext",
        arrow: "arrow",
        horzline: "hline",
        horzray: "hray",
        vertline: "vline",
        crossline: "cross",
        fibretracement: "fibo",
        rectangle: "box",
        parallelchannel: "channel",
        riskrewardlong: "long",
        riskrewardshort: "short",
        pricerange: "measure",
        brush: "brush",
        path: "path",
        polyline: "polyline",
        curve: "curve",
        doublecurve: "doublecurve",
        arc: "arc",
        rotatedrectangle: "rotatedrect",
        text: "text",
        trendbasedfibextension: "fibext",
        fibchannel: "fibchannel",
        fibspeedresistancefan: "fibfan",
        fibspeedresistancearcs: "fibarcs",
        fibcircles: "fibcircles",
        fibwedge: "fibwedge",
        trendbasedfibtime: "fibtimeext",
        elliottimpulse: "elliott12345",
        elliottcorrection: "elliottabc",
        elliotttriangle: "elliottabcde",
        elliottdouble: "elliottwxy",
        elliotttriple: "elliottwxyxz"
      };
      const presets = {};
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i) || "";
          const kl = k.toLowerCase();
          for (const [tvKey, toolId] of Object.entries(TV_TOOL_MAP)) {
            if (!kl.includes(tvKey)) continue;
            const raw = localStorage.getItem(k);
            if (!raw) continue;
            try {
              const obj = JSON.parse(raw);
              const mapped = tvPropsToOverlayProps(obj, toolId);
              if (mapped) {
                presets[toolId] = Object.assign(presets[toolId] || {}, mapped);
              }
            } catch {
            }
          }
        }
      } catch {
      }
      let savedPresets = {};
      try {
        savedPresets = JSON.parse(localStorage.getItem(PRESETS_STORAGE_KEY) || "{}");
      } catch {
      }
      state.toolPresets = Object.assign({}, presets, savedPresets);
      if (typeof adoptDbToolPresets === "function") adoptDbToolPresets();
      syncTvTemplates();
      return Object.keys(state.toolPresets).length;
    }
    function mapTvToolId(raw) {
      const s = String(raw || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      if (!s) return null;
      if (s.includes("elliottimpulse")) return "elliott12345";
      if (s.includes("elliottcorrection")) return "elliottabc";
      if (s.includes("elliotttriangle")) return "elliottabcde";
      if (s.includes("elliottdouble")) return "elliottwxy";
      if (s.includes("elliotttriple")) return "elliottwxyxz";
      if (s.includes("infoline")) return "infoline";
      if (s.includes("trendangle")) return "trendangle";
      if (s.includes("horzray") || s.includes("horizontalray")) return "hray";
      if (s.includes("horzline") || s.includes("horizontalline")) return "hline";
      if (s.includes("vertline") || s.includes("verticalline")) return "vline";
      if (s.includes("crossline")) return "cross";
      if (s.includes("extended") || s === "linetoolextended") return "ext";
      if (s.includes("linetoolray") || s === "ray") return "ray";
      if (s.includes("trendline")) return "trend";
      if (s.includes("flattop") || s.includes("flatbottom") || s.includes("flatchannel")) return "flatchannel";
      if (s.includes("disjoint")) return "disjointchannel";
      if (s.includes("regression")) return "regression";
      if (s.includes("parallelchannel")) return "channel";
      if (s.includes("modifiedschiff") || s.includes("schiffpitchfork2") || s.includes("modschiff")) return "modschiff";
      if (s.includes("insidepitchfork") || s === "inside") return "inside";
      if (s.includes("schiff")) return "schiff";
      if (s.includes("pitchfork")) return "pitchfork";
      if (s.includes("fibextension") || s.includes("trendbasedfibextension")) return "fibext";
      if (s.includes("trendbasedfibtime") || s.includes("fibtimeext")) return "fibtimeext";
      if (s.includes("fibspiral")) return "fibspiral";
      if (s.includes("fibwedge")) return "fibwedge";
      if (s.includes("fibchannel")) return "fibchannel";
      if (s.includes("fibspeedresistancefan")) return "fibfan";
      if (s.includes("fibspeedresistancearcs")) return "fibarcs";
      if (s.includes("fibcircles")) return "fibcircles";
      if (s.includes("pitchfan")) return "pitchfan";
      if (s.includes("sineline")) return "sineline";
      if (s.includes("timecycles")) return "timecycles";
      if (s.includes("fibtimezone")) return "fibtime";
      if (s.includes("fib")) return "fibo";
      if (s.includes("gannfan")) return "gannfan";
      if (s.includes("gannfixed")) return "gannfixed";
      if (s.includes("ganncomplex")) return "gannsquare";
      if (s.includes("gann")) return "gannbox";
      if (s.includes("cyclic") || s.includes("circlelines")) return "cyclic";
      if (s.includes("xabcd") || s.includes("5pointspattern")) return "xabcd";
      if (s.includes("cypher")) return "cypher";
      if (s.includes("abcd")) return "abcd";
      if (s.includes("headandshoulders")) return "headshoulders";
      if (s.includes("threedrives") || s.includes("threedrivers") || s.includes("3divers")) return "threedrives";
      if (s.includes("sector")) return "sector";
      if (s.includes("anchoredvwap")) return "anchoredvwap";
      if (s.includes("barspattern")) return "barspattern";
      if (s.includes("ghostfeed")) return "ghostfeed";
      if (s.includes("forecast")) return "forecast";
      if (s.includes("fixedrangevolumeprofile")) return "frvp";
      if (s.includes("anchoredvolumeprofile") || s.includes("volumeprofile")) return "anchoredvp";
      if (s.includes("elliott") || s.includes("pattern")) return "pattern";
      if (s.includes("longposition") || s.includes("riskrewardlong")) return "long";
      if (s.includes("shortposition") || s.includes("riskrewardshort")) return "short";
      if (s.includes("dateandprice")) return "datepricerange";
      if (s.includes("daterange")) return "daterange";
      if (s.includes("pricerange")) return "measure";
      if (s.includes("measure") || s.includes("ruler")) return "ruler";
      if (s.includes("highlighter")) return "highlighter";
      if (s.includes("brush")) return "brush";
      if (s.includes("arrowmarkup")) return "arrowup";
      if (s.includes("arrowmarkdown")) return "arrowdown";
      if (s.includes("arrow")) return "arrow";
      if (s.includes("triangle")) return "triangle";
      if (s.includes("circle")) return "circle";
      if (s.includes("ellipse")) return "ellipse";
      if (s.includes("rotatedrectangle") || s.includes("rotatedrect")) return "rotatedrect";
      if (s.includes("rectangle") || s.includes("rect")) return "box";
      if (s.includes("doublecurve")) return "doublecurve";
      if (s.includes("curve")) return "curve";
      if (s.includes("arc")) return "arc";
      if (s.includes("polyline")) return "polyline";
      if (s.includes("path")) return "path";
      if (s.includes("pricelabel")) return "pricelabel";
      if (s.includes("pricenote")) return "pricenote";
      if (s.includes("textnote")) return "textnote";
      if (s.includes("signpost")) return "signpost";
      if (s.includes("flagmark") || s === "flag") return "flag";
      if (s.includes("comment")) return "comment";
      if (s.includes("callout")) return "callout";
      if (s.includes("table")) return "table";
      if (s.includes("note")) return "note";
      if (s.includes("text")) return "text";
      return null;
    }
    function syncTvFavorites() {
      const found = [];
      const addId = (id) => {
        if (id && id !== "cursor" && !found.includes(id)) found.push(id);
      };
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i) || "";
          if (!k.toLowerCase().includes("favoritedrawings")) continue;
          const arr = JSON.parse(localStorage.getItem(k) || "[]");
          if (Array.isArray(arr)) {
            for (const item of arr) addId(mapTvToolId(item));
          }
        }
      } catch {
      }
      try {
        const domBtns = document.querySelectorAll('[data-name="favorite-drawings-toolbar"] button, [data-name="favorite-drawings-toolbar"] [role="button"], [class*="floating-toolbar" i] button, [class*="favorite" i] [data-name]');
        for (const b of domBtns) {
          const raw = [b.getAttribute("data-name"), b.getAttribute("aria-label"), b.getAttribute("data-tooltip"), b.getAttribute("title")].join(" ");
          addId(mapTvToolId(raw));
        }
      } catch {
      }
      if (!found.length) return false;
      const variants = (state.config.favorites || []).filter((f) => String(f).includes("::"));
      state.config.favorites = found.concat(variants.filter((v) => !found.includes(v)));
      saveConfig();
      return true;
    }
    const ALERT_LINE_TOOLS = /* @__PURE__ */ new Set(["trend", "ray", "infoline", "ext", "trendangle", "hline", "hray", "cross"]);
    const ALERT_CHANNEL_TOOLS = /* @__PURE__ */ new Set(["channel", "flatchannel", "disjointchannel", "box", "long", "short", "measure", "datepricerange"]);
    function isAlertSupportedTool(tool) {
      return ALERT_LINE_TOOLS.has(tool) || ALERT_CHANNEL_TOOLS.has(tool) || tool === "autolevels" || tool === "autofvg";
    }
    function isAlertChannelTool(tool) {
      return ALERT_CHANNEL_TOOLS.has(tool);
    }
    function getShapeAlertBoundsAtTime(shape, t) {
      if (shape && shape.tool === "autolevels") {
        const lv = typeof getAutoLevelsForAlerts === "function" ? getAutoLevelsForAlerts(shape) : [];
        return lv.length ? { type: "levels", levels: lv } : null;
      }
      if (shape && shape.tool === "autofvg") {
        const lv = typeof getFvgAlertLevels === "function" ? getFvgAlertLevels(shape) : [];
        return lv.length ? { type: "levels", levels: lv } : null;
      }
      if (!shape || !Array.isArray(shape.pts) || !shape.pts.length) return null;
      const pts = shape.pts;
      const p0 = pts[0];
      const p1 = pts[1] || p0;
      const p2 = pts[2] || p1;
      if (shape.tool === "hline" || shape.tool === "cross") {
        return { type: "line", price: p0.price };
      }
      if (shape.tool === "hray") {
        if (t < p0.time) return null;
        return { type: "line", price: p0.price };
      }
      if (ALERT_LINE_TOOLS.has(shape.tool)) {
        if (p1.time === p0.time) return null;
        const minT = Math.min(p0.time, p1.time);
        const maxT = Math.max(p0.time, p1.time);
        if (shape.tool === "ray") {
          if (p1.time > p0.time && t < p0.time) return null;
          if (p1.time < p0.time && t > p0.time) return null;
        } else if (shape.tool !== "ext") {
          const leftExt = p0.time <= p1.time ? shape.extendLeft : shape.extendRight;
          const rightExt = p0.time <= p1.time ? shape.extendRight : shape.extendLeft;
          if (!leftExt && t < minT) return null;
          if (!rightExt && t > maxT) return null;
        }
        const price = p0.price + (p1.price - p0.price) * ((t - p0.time) / (p1.time - p0.time));
        return { type: "line", price };
      }
      if (shape.tool === "channel" || shape.tool === "flatchannel" || shape.tool === "disjointchannel") {
        if (p1.time === p0.time) return null;
        const minT = Math.min(p0.time, p1.time);
        const maxT = Math.max(p0.time, p1.time);
        const leftExt = p0.time <= p1.time ? shape.extendLeft : shape.extendRight;
        const rightExt = p0.time <= p1.time ? shape.extendRight : shape.extendLeft;
        if (!leftExt && t < minT) return null;
        if (!rightExt && t > maxT) return null;
        const slope = (p1.price - p0.price) / (p1.time - p0.time);
        const y1 = p0.price + slope * (t - p0.time);
        let y2 = p2.price;
        if (shape.tool === "channel") y2 = p2.price + slope * (t - p2.time);
        else if (shape.tool === "disjointchannel") y2 = p2.price - slope * (t - p2.time);
        return { type: "range", min: Math.min(y1, y2), max: Math.max(y1, y2) };
      }
      if (ALERT_CHANNEL_TOOLS.has(shape.tool)) {
        const minT = Math.min(p0.time, p1.time);
        const maxT = Math.max(p0.time, p1.time);
        if (t < minT || t > maxT) return null;
        if (shape.tool === "long" || shape.tool === "short") {
          const entry = p0.price;
          const sl = p1.price;
          const rr = shape.rrRatio ?? 1;
          const tp = entry + (entry - sl) * rr;
          return { type: "range", min: Math.min(sl, tp), max: Math.max(sl, tp) };
        }
        return { type: "range", min: Math.min(p0.price, p1.price), max: Math.max(p0.price, p1.price) };
      }
      return null;
    }
    let sharedAudioCtx = null;
    function playAlertSound(soundId) {
      if (!soundId || soundId === "silent") return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (!sharedAudioCtx) sharedAudioCtx = new AC();
        if (sharedAudioCtx.state === "suspended") sharedAudioCtx.resume().catch(() => {
        });
        const ac = sharedAudioCtx;
        const now = ac.currentTime;
        const tone = (freq, start, dur, type = "sine", peak = 0.16) => {
          const osc = ac.createOscillator();
          const gain = ac.createGain();
          osc.type = type;
          osc.frequency.setValueAtTime(freq, start);
          gain.gain.setValueAtTime(1e-4, start);
          gain.gain.exponentialRampToValueAtTime(peak, start + 0.015);
          gain.gain.exponentialRampToValueAtTime(1e-4, start + dur);
          osc.connect(gain);
          gain.connect(ac.destination);
          osc.start(start);
          osc.stop(start + dur + 0.02);
        };
        if (soundId === "chime") {
          tone(1046.5, now, 0.28, "sine", 0.15);
          tone(1318.5, now + 0.12, 0.42, "sine", 0.15);
        } else if (soundId === "ding") {
          tone(1174.66, now, 0.55, "triangle", 0.18);
        } else if (soundId === "pulse") {
          tone(784, now, 0.12, "sine", 0.14);
          tone(784, now + 0.16, 0.12, "sine", 0.14);
          tone(987.77, now + 0.32, 0.24, "sine", 0.16);
        } else if (soundId === "double") {
          tone(987.77, now, 0.14, "sine", 0.15);
          tone(987.77, now + 0.18, 0.16, "sine", 0.15);
        } else {
          tone(880, now, 0.22, "sine", 0.16);
        }
      } catch {
      }
    }
    let alertToastWrap = null;
    function showAlertToast(shape, price) {
      if (!alertToastWrap) {
        alertToastWrap = document.createElement("div");
        alertToastWrap.id = "tv-draw-alert-toasts";
        alertToastWrap.className = "tvd-alert-toast-wrap";
        document.body.appendChild(alertToastWrap);
      }
      const al = shape.alert || {};
      const card = document.createElement("div");
      card.className = "tvd-alert-toast";
      const hdr = document.createElement("div");
      hdr.className = "tvd-alert-toast-hdr";
      const title = document.createElement("div");
      title.className = "tvd-alert-toast-title";
      title.textContent = al.name || `${state.ticker} · ${trTool(shape.tool)}`;
      const timeEl = document.createElement("span");
      timeEl.className = "tvd-alert-toast-time";
      const d = /* @__PURE__ */ new Date();
      timeEl.textContent = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "tvd-alert-toast-close";
      closeBtn.textContent = "×";
      closeBtn.onclick = () => card.remove();
      hdr.appendChild(title);
      hdr.appendChild(timeEl);
      hdr.appendChild(closeBtn);
      const body = document.createElement("div");
      body.className = "tvd-alert-toast-msg";
      const priceStr = Number.isFinite(price) ? price.toPrecision(6).replace(/\.?0+$/, "") : "";
      body.textContent = al.message || `${state.ticker} ${trTool(shape.tool)} (${priceStr})`;
      card.appendChild(hdr);
      card.appendChild(body);
      alertToastWrap.appendChild(card);
      setTimeout(() => {
        if (card.parentNode) card.remove();
      }, 12e3);
    }
    const alertRuntime = /* @__PURE__ */ new Map();
    let lastAlertEvalMs = 0;
    let lastAlertBarIdx = null;
    function checkAlertCondition(cond, bounds, price, prevPrice, prevInside) {
      if (!bounds) return { matched: false, inside: false };
      if (bounds.type === "levels") {
        for (const lv of bounds.levels) {
          const r = checkAlertCondition(cond, { type: "line", price: lv.price }, price, prevPrice, prevInside);
          if (r.matched) return { matched: true, inside: false, detail: lv.label };
        }
        return { matched: false, inside: false };
      }
      if (bounds.type === "line") {
        const target = bounds.price;
        let matched2 = false;
        if (cond === "greater") matched2 = price > target;
        else if (cond === "less") matched2 = price < target;
        else if (prevPrice !== null && prevPrice !== void 0) {
          if (cond === "crossing_up") matched2 = prevPrice < target && price >= target;
          else if (cond === "crossing_down") matched2 = prevPrice > target && price <= target;
          else matched2 = prevPrice < target && price >= target || prevPrice > target && price <= target;
        }
        return { matched: matched2, inside: false };
      }
      const inside = price >= bounds.min && price <= bounds.max;
      let matched = false;
      if (cond === "inside") matched = inside;
      else if (cond === "outside") matched = !inside;
      else if (prevInside !== null && prevInside !== void 0) {
        if (cond === "entering") matched = !prevInside && inside;
        else if (cond === "exiting") matched = prevInside && !inside;
      }
      return { matched, inside };
    }
    function fireShapeAlert(shape, price, barIdx, now, detail) {
      const al = shape.alert;
      if (!al) return;
      const am = feat("alertsMulti");
      let quiet = false;
      if (am) {
        const g = alertsMultiBeforeFire(shape, now);
        if (!g.allow) return;
        quiet = !!g.quiet;
      }
      const rt = alertRuntime.get(shape.id) || {};
      if (al.trigger === "bar" || al.trigger === "bar_close") {
        if (rt.lastTriggeredBarIdx === barIdx) return;
        rt.lastTriggeredBarIdx = barIdx;
      } else if (al.trigger === "every") {
        if (rt.lastTriggeredMs && now - rt.lastTriggeredMs < 2e3) return;
        rt.lastTriggeredMs = now;
      } else {
        al.enabled = false;
        saveDb();
      }
      alertRuntime.set(shape.id, rt);
      overlayLog("info", "ALERT", `Triggered: ${state.ticker || "?"} ${shape.tool} (${al.condition || "cross"}) @ ${price}`);
      const ch = am ? alertChannels(shape, quiet) : { popup: al.showPopup !== false, sound: al.playSound !== false, telegram: al.telegram !== false, browser: !!al.browserNotif };
      const amText = am ? alertsMultiAfterFire(shape, price, detail, now, quiet) : "";
      if (ch.sound) playAlertSound(al.sound || "beep");
      if (ch.popup) showAlertToast(shape, price);
      if (ch.browser && typeof Notification !== "undefined" && Notification.permission === "granted") {
        try {
          new Notification(al.name || `${state.ticker} Alert`, { body: al.message || trTool(shape.tool) });
        } catch {
        }
      }
      if (ch.telegram && !(am && al.x && al.x.telegramPhoto) && typeof telegramTarget === "function" && telegramTarget()) {
        const label = detail ? ` · ${detail}` : "";
        if (amText && al.x && al.x.template) sendTelegramText(`🔔 ${amText}`);
        else sendTelegramText(`🔔 ${al.name || `${state.ticker} · ${trTool(shape.tool)}`}${label}
${al.message || ""}
${state.ticker} @ ${price}`).then((r) => {
          if (!r.ok) overlayLog("error", "TELEGRAM", r.message);
        });
      }
      if (al.webhookUrl && /^https?:\/\//i.test(al.webhookUrl)) {
        try {
          fetch(al.webhookUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ticker: state.ticker,
              tool: shape.tool,
              condition: al.condition,
              price,
              message: al.message || "",
              time: (/* @__PURE__ */ new Date()).toISOString()
            })
          }).catch(() => {
          });
        } catch {
        }
      }
    }
    function evaluateShapeAlerts(tv) {
      if (!tv) return;
      const now = Date.now();
      if (now - lastAlertEvalMs < 350) return;
      lastAlertEvalMs = now;
      let bars, lastIdx, curBar;
      try {
        bars = tv.series.bars();
        lastIdx = bars.lastIndex();
        curBar = bars.valueAt(lastIdx);
      } catch {
        return;
      }
      if (!curBar || !Number.isFinite(curBar[4])) return;
      const shapes = getShapes();
      const hasClosedBar = lastAlertBarIdx !== null && lastIdx > lastAlertBarIdx;
      const prevBar = hasClosedBar ? bars.valueAt(lastIdx - 1) : null;
      lastAlertBarIdx = lastIdx;
      const curTime = curBar[0];
      const curPrice = curBar[4];
      for (const s of shapes) {
        const al = s.alert;
        if (!al || !al.enabled || !isAlertSupportedTool(s.tool)) continue;
        let rt = alertRuntime.get(s.id);
        if (!rt) {
          rt = { prevPrice: curPrice, prevInside: null, lastTriggeredBarIdx: null, lastTriggeredMs: 0 };
          const initB = getShapeAlertBoundsAtTime(s, curTime);
          if (initB && initB.type === "range") rt.prevInside = curPrice >= initB.min && curPrice <= initB.max;
          alertRuntime.set(s.id, rt);
          continue;
        }
        if (feat("alertsMulti") && alertsMultiEvaluate(s, curPrice, prevBar ? prevBar[4] : NaN, hasClosedBar, curTime, lastIdx, now)) {
          rt.prevPrice = curPrice;
          continue;
        }
        if (al.trigger === "bar_close") {
          if (hasClosedBar && prevBar && Number.isFinite(prevBar[4])) {
            const bClose = getShapeAlertBoundsAtTime(s, prevBar[0]);
            const resClose = checkAlertCondition(al.condition, bClose, prevBar[4], rt.prevPrice, rt.prevInside);
            if (resClose.matched) fireShapeAlert(s, prevBar[4], lastIdx - 1, now, resClose.detail);
            rt.prevPrice = prevBar[4];
            rt.prevInside = resClose.inside;
          }
          continue;
        }
        const bounds = getShapeAlertBoundsAtTime(s, curTime);
        const res = checkAlertCondition(al.condition, bounds, curPrice, rt.prevPrice, rt.prevInside);
        if (res.matched) fireShapeAlert(s, curPrice, lastIdx, now, res.detail);
        rt.prevPrice = curPrice;
        rt.prevInside = res.inside;
      }
    }
    I18N.en = {
      settingsTitle: "NoLineLimit Settings",
      general: "General",
      defaults: "Defaults",
      shortcuts: "Shortcuts",
      dataSync: "Data & Sync",
      secApp: "Application",
      secBehavior: "Drawing Behavior",
      secStrokeFill: "Stroke & Fill",
      secGeneralShortcuts: "General Shortcuts",
      secShapeShortcuts: "Shape Shortcuts",
      secTvSync: "TradingView Sync",
      secBackup: "Backup & Reset",
      language: "Language",
      autoStart: "Expand toolbar on startup",
      defaultMode: "Default tool mode",
      modeOverlay: "Overlay (Custom)",
      modeTv: "TradingView Native",
      stayMode: "Stay in drawing mode",
      priceLabels: "Show price labels on axis",
      lineLabel: "Line",
      borderLabel: "Border",
      backgroundLabel: "Background",
      textLabel: "Text",
      rrRatioLabel: "Risk : Reward Ratio",
      middleLineLabel: "Middle line",
      shortcutHint: "Click a shortcut to record a new key combination. Press Backspace to clear.",
      pressKeys: "Press keys...",
      resetShortcuts: "Reset shortcuts",
      addBtn: "Add",
      allShapesAdded: "All shapes added",
      noShapeShortcuts: "No shape shortcuts yet. Click + to add one.",
      remove: "Remove",
      scToggleMode: "Toggle Overlay / TradingView",
      scUndo: "Undo",
      scRedo: "Redo",
      scDuplicate: "Duplicate selected",
      scDeleteSelected: "Delete selected",
      scCancelDraw: "Cancel / Deselect",
      scToggleStay: "Toggle Stay in drawing mode",
      scToggleMagnet: "Toggle Magnet",
      scToggleLockAll: "Lock / Unlock all drawings",
      scToggleHideAll: "Hide / Show all drawings",
      scOpenSettings: "Open Settings",
      syncPresets: "Sync TradingView Presets",
      migrateLegacy: "Migrate Legacy",
      exportJson: "Export JSON",
      importJson: "Import JSON",
      clearTicker: "Clear drawings on ticker",
      resetDefaults: "Reset Defaults",
      cancel: "Cancel",
      ok: "Ok",
      save: "Save",
      rename: "Rename",
      delete: "Delete",
      saveAs: "Save As...",
      saveAsDefault: "Save as Default",
      applyDefaultTemplate: "Apply Default Template",
      templateNamePlaceholder: "Template name...",
      templateBtn: "Template",
      openApp: "Open NoLineLimit",
      tabStyle: "Style",
      tabInputs: "Inputs",
      tabText: "Text",
      tabCoords: "Coordinates",
      tabVis: "Visibility",
      linesLabel: "Lines",
      stopColorLabel: "Stop color",
      targetColorLabel: "Target color",
      compactStatsLabel: "Compact stats mode",
      accountSizeLabel: "Account size",
      lotSizeLabel: "Lot size",
      riskLabel: "Risk",
      entryPriceLabel: "Entry price",
      leverageLabel: "Leverage",
      profitLevelHeader: "PROFIT LEVEL",
      stopLevelHeader: "STOP LEVEL",
      ticksLabel: "Ticks",
      priceLabel: "Price",
      removeSelected: "Remove selected",
      removeAll: "Remove all drawings",
      favoritesTitle: "Favorite tools",
      editFavorites: "Manage favorites",
      favAddVariant: "Add to favourites",
      favRemoveVariant: "Remove from favourites",
      grpLines: "LINES & CHANNELS",
      grpFibGann: "FIBONACCI & GANN",
      grpShapes: "SHAPES & BRUSH",
      grpTrading: "TRADING & MEASURE",
      grpAnnotation: "TEXT & ARROWS",
      visShowOnChart: "Show on chart",
      visLockShape: "Lock position",
      visAllTimeframes: "Show on all timeframes",
      helpDefaultMode: "Choose whether NoLineLimit overlay or TradingView native tools are active on startup.",
      helpAutoStart: "Automatically expand the main toolbar when TradingView loads.",
      helpStayMode: "Keep the active drawing tool selected after finishing a shape.",
      helpPriceLabels: "Display price tags on the right axis for line endpoints and positions.",
      blockTvAds: "Block TradingView popups & ads",
      helpBlockTvAds: "Automatically dismiss TradingView upgrade popups, paywalls, and ad banners.",
      replayTitle: "Bar Replay",
      replayPickHint: "Click a bar to start replay",
      replayJump: "Jump to bar",
      replayPlay: "Play (Space)",
      replayPause: "Pause (Space)",
      replayPrev: "Step back (←)",
      replayNext: "Step forward (→)",
      replayExit: "Exit Replay",
      replayHideIndi: "Hide future indicators (on) / candles only (off)",
      helpImportCopy: "Copy existing drawings from TradingView into NoLineLimit without deleting originals.",
      helpImportFree: "Move drawings from TradingView into NoLineLimit and remove originals to free TradingView slots.",
      helpSyncPresets: "Import your saved default colors and line styles from TradingView.",
      helpMigrate: "Convert older saved drawings into the current anchor format.",
      helpJsonBackup: "Export or restore all drawings and settings as a JSON file.",
      helpCompactStats: "Show shorter Risk/Reward and PnL badges on the chart.",
      helpAlwaysShowStats: "Keep stats badges visible even when the drawing is not selected.",
      extendLabel: "Extend",
      dontExtend: "Don't extend",
      extendLeft: "Extend left",
      extendRight: "Extend right",
      extendBoth: "Extend both",
      extendLeftLine: "Extend left line",
      extendRightLine: "Extend right line",
      lineEndsLabel: "Line ends",
      endNormal: "Normal",
      endArrow: "Arrow",
      middlePointLabel: "Middle point",
      statsLabel: "Stats",
      statsPosLabel: "Stats position",
      alwaysShowStats: "Always show stats",
      solid: "Solid",
      dashed: "Dashed",
      dotted: "Dotted",
      stayBadge: "Stay",
      fontAndStyle: "Font & Style",
      addTextPlaceholder: "Add text",
      textAlignment: "Text alignment",
      alignTop: "Top",
      alignMiddle: "Middle",
      alignBottom: "Bottom",
      alignLeft: "Left",
      alignCenter: "Center",
      alignRight: "Right",
      colorLabel: "Color",
      infoHeader: "INFO",
      statsHidden: "Hidden",
      statsSelected: "selected",
      statPrice: "Price range",
      statPercent: "Percent change",
      statBars: "Bars range",
      statAngle: "Angle",
      trendLineLabel: "Trend line",
      levelsLineLabel: "Levels line",
      useOneColor: "Use one color",
      reverseLabel: "Reverse",
      levelsLabel: "Levels",
      valuesLabel: "Values",
      percentLabel: "Percent",
      labelsLabel: "Labels",
      pricesLabel: "Prices",
      gannPriceLevels: "PRICE LEVELS",
      gannTimeLevels: "TIME LEVELS",
      leftLabels: "Left labels",
      rightLabels: "Right labels",
      topLabels: "Top labels",
      bottomLabels: "Bottom labels",
      anglesLabel: "Angles",
      coordPoint: "Price",
      coordBar: "Bar",
      coordPriceBar: "price, bar",
      importCopyBtn: "Import Copy",
      importFreeBtn: "Import & Free Slots",
      migrateBtn: "Migrate",
      tool_cursor: "Cursor",
      tool_trend: "Trend Line",
      tool_ray: "Ray",
      tool_ext: "Extended Line",
      tool_infoline: "Info Line",
      tool_trendangle: "Trend Angle",
      tool_hline: "Horizontal Line",
      tool_hray: "Horizontal Ray",
      tool_vline: "Vertical Line",
      tool_cross: "Cross Line",
      tool_channel: "Parallel Channel",
      tool_flatchannel: "Flat Top/Bottom",
      tool_disjointchannel: "Disjoint Channel",
      tool_regression: "Regression Trend",
      tool_pitchfork: "Pitchfork",
      tool_schiff: "Schiff Pitchfork",
      tool_modschiff: "Modified Schiff Pitchfork",
      tool_inside: "Inside Pitchfork",
      tool_fibo: "Fib Retracement",
      tool_fibext: "Trend-Based Fib Extension",
      tool_fibchannel: "Fib Channel",
      tool_fibfan: "Fib Speed Resistance Fan",
      tool_fibarcs: "Fib Speed Resistance Arcs",
      tool_fibcircles: "Fib Circles",
      tool_fibspiral: "Fib Spiral",
      tool_fibwedge: "Fib Wedge",
      tool_fibtimeext: "Trend-Based Fib Time",
      tool_pitchfan: "Pitchfan",
      tool_fibtime: "Fib Time Zone",
      tool_gannbox: "Gann Box",
      tool_gannfixed: "Gann Square Fixed",
      tool_gannsquare: "Gann Square",
      tool_gannfan: "Gann Fan",
      tool_cyclic: "Cyclic Lines",
      tool_timecycles: "Time Cycles",
      tool_sineline: "Sine Line",
      tool_pattern: "Pattern",
      tool_xabcd: "XABCD Pattern",
      tool_cypher: "Cypher Pattern",
      tool_abcd: "ABCD Pattern",
      tool_headshoulders: "Head and Shoulders",
      tool_threedrives: "Three Drives Pattern",
      tool_elliott12345: "Elliott Impulse Wave (12345)",
      tool_elliottabc: "Elliott Correction Wave (ABC)",
      tool_elliottabcde: "Elliott Triangle Wave (ABCDE)",
      tool_elliottwxy: "Elliott Double Combo (WXY)",
      tool_elliottwxyxz: "Elliott Triple Combo (WXYXZ)",
      tool_sector: "Sector",
      tool_anchoredvwap: "Anchored VWAP",
      tool_barspattern: "Bars Pattern",
      tool_ghostfeed: "Ghost Feed",
      tool_box: "Rectangle",
      tool_rotatedrect: "Rotated Rectangle",
      tool_circle: "Circle",
      tool_ellipse: "Ellipse",
      tool_triangle: "Triangle",
      tool_path: "Path",
      tool_polyline: "Polyline",
      tool_arc: "Arc",
      tool_curve: "Curve",
      tool_doublecurve: "Double Curve",
      tool_brush: "Brush",
      tool_highlighter: "Highlighter",
      tool_arrow: "Arrow",
      tool_arrowup: "Arrow Mark Up",
      tool_arrowdown: "Arrow Mark Down",
      tool_long: "Long Position",
      tool_short: "Short Position",
      tool_forecast: "Position Forecast",
      tool_frvp: "Fixed Range Volume Profile",
      tool_anchoredvp: "Anchored Volume Profile",
      tool_ruler: "Measure",
      rulerBars: "bars",
      rulerVol: "Vol",
      rulerD: "d",
      rulerH: "h",
      rulerM: "m",
      tool_measure: "Price Range",
      tool_daterange: "Date Range",
      tool_datepricerange: "Date and Price Range",
      tool_text: "Text",
      tool_textnote: "Text Note",
      tool_pricenote: "Price Note",
      tool_note: "Pin",
      tool_table: "Table",
      tool_callout: "Callout",
      tool_comment: "Comment",
      tool_pricelabel: "Price Label",
      tool_signpost: "Signpost",
      tool_flag: "Flag Mark",
      tool_eraser: "Eraser",
      captureBtn: "Take a snapshot",
      captureCopy: "Copy chart image",
      captureSave: "Save chart image",
      captureOpen: "Open image in new tab",
      captureCopied: "Copied!",
      captureSaved: "Saved!",
      modeSwitchTip: "Switch between Local Overlay (unlimited) and TradingView Native tools",
      magnetTip: "Magnet (Off / Weak / Strong)",
      magnetOff: "Magnet: Off",
      magnetWeak: "Magnet: Weak",
      magnetStrong: "Magnet: Strong",
      hideDrawings: "Hide Drawings",
      showDrawings: "Show Drawings",
      undoTip: "Undo (Ctrl+Z)",
      redoTip: "Redo (Ctrl+Y)",
      collapseToolbar: "Collapse Toolbar",
      templatesTitle: "Templates",
      lineColorTitle: "Line Color",
      bgColorTitle: "Background Color",
      textColorTitle: "Text Color",
      lineWidthTitle: "Line Width",
      lineStyleTitle: "Line Style",
      settingsBtnTitle: "Settings",
      cloneTitle: "Clone",
      lockTitle: "Lock",
      removeDelTitle: "Remove (Del)",
      addEditTextPlaceholder: "Add / edit text...",
      drawingsCountUnit: "drawings",
      replayIndiBadge: "Indi",
      upperDevLabel: "Upper Deviation",
      lowerDevLabel: "Lower Deviation",
      useUpperDevLabel: "Use Upper Deviation",
      useLowerDevLabel: "Use Lower Deviation",
      sourceLabel: "Source",
      baseLabel: "Base",
      upLabel: "Up",
      downLabel: "Down",
      extendLinesLabel: "Extend lines",
      counterclockwiseLabel: "Counterclockwise",
      mirroredLabel: "Mirrored",
      avgHeightPxLabel: "Avg Height (px)",
      variancePctLabel: "Variance (%)",
      widthBoxPctLabel: "Width (% of box)",
      placementLabel: "Placement",
      upVolumeLabel: "Up Volume",
      downVolumeLabel: "Down Volume",
      pocLabel: "POC",
      vahValLabel: "VAH / VAL (70% VA)",
      showStDevBandsLabel: "Show StDev Bands",
      bandsMultLabel: "Bands Multiplier",
      bandColorLabel: "Band Color",
      showInfoBadgesLabel: "Show Info Badges",
      qrShareBtn: "Quick Share QR",
      qrShareTitle: "QR Share & Sync",
      qrSubtitle: "Scan or share the link to sync chart drawings.",
      qrDescNote: "Scan this code with NoLineLimit Mobile or your phone camera to transfer drawings for this ticker. With 2-Way Sync, edits update on both devices.",
      qrTabShare: "Share QR",
      qrTabJoin: "Join Room",
      qrModeLive: "2-Way Sync",
      qrModeSnapshot: "Send Copy",
      qrModeLiveDesc: "Edits on desktop or phone update automatically.",
      qrModeSnapDesc: "Sends a one-time copy of current drawings (expires in 7 days).",
      qrGenerating: "Generating QR...",
      qrScanHint: "Scan with your phone camera or NoLineLimit Mobile",
      qrCopyLink: "Copy Link",
      qrCopied: "Copied",
      qrNewRoom: "New QR",
      qrStopSync: "Stop Sync",
      qrJoinDesc: "Paste a Room ID or sync link from another device to load its drawings onto this chart.",
      qrJoinPlaceholder: "Room ID or sync URL...",
      qrJoinBtn: "Sync Now",
      qrInvalidRoom: "Invalid Room ID or URL",
      qrReady: "Ready",
      qrSyncedVer: "Syncing",
      qrSyncing: "Syncing...",
      qrPeersTitle: "Connected",
      qrBackToChart: "Back to synced chart",
      qrAwayNotice: "Syncing {ticker} while viewing another chart",
      qrNickLabel: "Your name",
      qrNickPlaceholder: "Display name (optional)...",
      qrRoleHost: "Host",
      qrRoleEdit: "Can draw",
      qrRoleView: "View only",
      qrDefaultJoinRole: "New joiners",
      qrRoomOpen: "Open",
      qrRoomLocked: "Locked",
      qrKickBtn: "Kick",
      qrYouTag: "You",
      qrYourRole: "Your access",
      qrScopeAll: "All drawings",
      qrScopeSession: "This session only",
      qrScopeAllDesc: "Includes existing drawings on this chart and new ones.",
      qrScopeSessionDesc: "Keeps existing drawings private; shares only new drawings from now.",
      fcShowChange: "Show Price Change (%)",
      fcShowDuration: "Show Duration",
      fcShowPrice: "Show Price",
      fcShowTime: "Show Date / Time",
      fcShowStatus: "Show Status (Success / Failure)",
      fcShowArrow: "Show Arrowhead",
      fcSourceText: "Source text",
      fcSourceBg: "Source background",
      fcSourceBorder: "Source border",
      fcTargetText: "Target text",
      fcTargetBg: "Target background",
      fcTargetBorder: "Target border",
      fcSuccessText: "Success text",
      fcSuccessBg: "Success background",
      fcFailureText: "Failure text",
      fcFailureBg: "Failure background",
      qrDone: "Done",
      qrHelp: "Share current ticker drawings via QR code for NoLineLimit Mobile.",
      ctxVisualOrder: "Visual order",
      ctxBringToFront: "Bring to front",
      ctxSendToBack: "Send to back",
      ctxBringForward: "Bring forward",
      ctxSendBackward: "Send backward",
      ctxVisibilityIntervals: "Visibility on intervals",
      ctxAllIntervals: "All intervals",
      ctxCurrentIntervalOnly: "Current interval only",
      ctxObjectTree: "Object tree",
      ctxClone: "Clone",
      ctxCopy: "Copy",
      ctxPaste: "Paste",
      ctxLock: "Lock",
      ctxUnlock: "Unlock",
      ctxHide: "Hide",
      ctxShow: "Show",
      ctxRemove: "Remove",
      ctxSettings: "Settings...",
      objTreeTitle: "Object Tree",
      objTreeEmpty: "No drawings on this chart",
      objTreeShowAll: "Show all hidden",
      objTreeMoveUp: "Bring forward",
      objTreeMoveDown: "Send backward",
      ctxAddAlert: "Add alert on {tool}...",
      ctxEditAlert: "Edit alert on {tool}...",
      alertModalTitle: "Create Alert",
      alertModalEditTitle: "Edit Alert",
      alertCondition: "Condition",
      alertCondCrossing: "Crossing",
      alertCondCrossingUp: "Crossing Up",
      alertCondCrossingDown: "Crossing Down",
      alertCondGreater: "Greater Than",
      alertCondLess: "Less Than",
      alertCondEntering: "Entering Channel",
      alertCondExiting: "Exiting Channel",
      alertCondInside: "Inside Channel",
      alertCondOutside: "Outside Channel",
      alertTrigger: "Trigger",
      alertFreqOnce: "Only Once",
      alertFreqBar: "Once Per Bar",
      alertFreqBarClose: "Once Per Bar Close",
      alertFreqEvery: "Every Time",
      alertName: "Alert name",
      alertMessage: "Message",
      alertNotifications: "Notifications",
      alertShowPopup: "Show popup",
      alertPlaySound: "Play sound",
      alertSoundBeep: "Beep",
      alertSoundChime: "Chime",
      alertSoundDing: "Ding",
      alertSoundPulse: "Pulse",
      alertSoundDouble: "Double Beep",
      alertBrowserNotif: "Browser notification",
      alertWebhook: "Webhook URL",
      alertWebhookPlaceholder: "https://... (optional JSON POST)",
      alertCreateBtn: "Create",
      alertSaveBtn: "Save",
      alertDeleteBtn: "Delete alert",
      alertActiveBadge: "Active",
      elliottWave: "Wave",
      elliottDegree: "Degree",
      elliottLabelsFade: "Labels follow opacity",
      elliottLabelsFadeHelp: "When on, the wave labels fade with the color opacity. Off = labels stay fully visible (TradingView behaviour).",
      elliottLabels: "Labels",
      elliottLabelBold: "Bold",
      elliottStartLabel: "Label the starting point",
      elliottStartLabelHelp: "TradingView leaves the starting point (0) unlabelled.",
      labelsAvoidCandles: "Keep labels off the candles",
      labelsAvoidCandlesHelp: "Lifts a label above the highs (or below the lows) of the candles under it.",
      fillsCoverCandles: "Let filled zones cover candles",
      elliottDeg_supermillennium: "Supermillennium",
      elliottDeg_millennium: "Millennium",
      elliottDeg_submillennium: "Submillennium",
      elliottDeg_grandsupercycle: "Grand Supercycle",
      elliottDeg_supercycle: "Supercycle",
      elliottDeg_cycle: "Cycle",
      elliottDeg_primary: "Primary",
      elliottDeg_intermediate: "Intermediate",
      elliottDeg_minor: "Minor",
      elliottDeg_minute: "Minute",
      elliottDeg_minuette: "Minuette",
      elliottDeg_subminuette: "Subminuette",
      elliottDeg_micro: "Micro",
      elliottDeg_submicro: "Submicro",
      elliottDeg_miniscule: "Miniscule",
      secSyncServer: "Cloud sync server",
      syncServerLabel: "Sync server",
      syncServerHelp: "Where synced drawings are stored. Leave empty for the default server, or enter the URL of your own Cloudflare Worker (see worker/DEPLOY.md).",
      autoLabel: "Auto",
      manualLabel: "Manual",
      lotSizeHelp: "Units per lot. Auto uses the standard contract of the current symbol (forex 100,000 units, gold 100 oz, others 1). Click to switch to a manual value.",
      leverageHelp: "Caps the position at Account × Leverage, like TradingView. Use a large value to ignore leverage.",
      feePerLotLabel: "Fee per lot",
      feePerLotHelp: "Round-turn commission per lot in account currency. It is included in the risk, so the loss at stop equals your chosen risk.",
      tickSizeLabel: "Tick size",
      tickSizeHelp: "Taken from the symbol automatically. Enter a value only if your broker uses a different tick.",
      positionSizeLabel: "Position size",
      rewardLabel: "Reward",
      leverageCapped: "limited by leverage",
      specUnknown: "symbol spec not available, using defaults",
      launcherRequired: "This needs the NoLineLimit app (it runs the network/disk part).",
      actionTimeout: "No response from the NoLineLimit app.",
      telegramNotSet: "Set the Telegram bot token and chat ID in Settings > Data & Sync first.",
      secTelegram: "Telegram & trade journal",
      telegramTokenLabel: "Bot token",
      telegramTokenHelp: "Create a bot with @BotFather in Telegram and paste the token it gives you. Stored only on this computer.",
      telegramChatLabel: "Chat ID",
      telegramChatHelp: 'Your user or group ID. Send any message to your bot, then open https://api.telegram.org/bot<token>/getUpdates and copy "chat":{"id":...}.',
      telegramTest: "Test",
      telegramTestMessage: "Telegram is connected",
      telegramTestOk: "Test message sent to Telegram.",
      journalToTelegramLabel: "Send journal to Telegram",
      journalNow: "Take snapshot",
      journalHelp: 'Alt+J (changeable in Shortcuts) saves a chart screenshot + a note with the Long/Short details to the "journal" folder inside the app data folder.',
      scJournalSnapshot: "Journal snapshot",
      journalTime: "Time",
      journalSide: "Side",
      journalNotes: "Notes",
      journalSaving: "Taking journal snapshot…",
      journalSaved: "Journal saved.",
      alertTelegram: "Send to Telegram",
      tool_sessions: "Sessions / Killzones",
      tool_autolevels: "Auto Levels (PDH/PDL)",
      timezoneLabel: "Time zone",
      timezoneHelp: "Session times are wall-clock times in this zone; daylight saving is handled automatically.",
      sessionLabelsLabel: "Session names",
      opacityLabel: "Opacity",
      sessionsResetIct: "Reset to ICT killzones (New York time)",
      lvPdLabel: "Previous day high / low",
      lvPwLabel: "Previous week high / low",
      lvDayOpenLabel: "Day open",
      lvWeekOpenLabel: "Week open",
      autoLevelsHint: "Levels update automatically from the chart bars. Add an alert on this drawing to be notified when price crosses any of them."
    };
    I18N.vi = {
      settingsTitle: "Cài đặt NoLineLimit",
      general: "Cài đặt chung",
      defaults: "Mặc định nét vẽ",
      shortcuts: "Phím tắt",
      dataSync: "Dữ liệu & Đồng bộ",
      secApp: "Ứng dụng",
      secBehavior: "Hành vi vẽ",
      secStrokeFill: "Nét vẽ & Màu nền",
      secGeneralShortcuts: "Phím tắt chung",
      secShapeShortcuts: "Phím tắt công cụ vẽ",
      secTvSync: "Đồng bộ TradingView",
      secBackup: "Sao lưu & Đặt lại",
      language: "Ngôn ngữ",
      autoStart: "Tự mở thanh công cụ khi bật TradingView",
      defaultMode: "Chế độ mặc định",
      modeOverlay: "Overlay (Tùy chỉnh)",
      modeTv: "TradingView gốc",
      stayMode: "Giữ công cụ khi vẽ liên tiếp",
      priceLabels: "Hiện nhãn giá trên trục phải",
      lineLabel: "Đường nét",
      borderLabel: "Viền",
      backgroundLabel: "Màu nền",
      textLabel: "Chữ",
      rrRatioLabel: "Tỷ lệ Risk : Reward",
      middleLineLabel: "Đường giữa",
      shortcutHint: "Nhấn vào phím tắt để ghi tổ hợp mới. Nhấn Backspace để xóa.",
      pressKeys: "Nhấn tổ hợp phím...",
      resetShortcuts: "Khôi phục phím tắt",
      addBtn: "Thêm",
      allShapesAdded: "Đã thêm tất cả công cụ",
      noShapeShortcuts: "Chưa có phím tắt công cụ. Nhấn + để thêm.",
      remove: "Xóa",
      scToggleMode: "Chuyển Overlay / TradingView",
      scUndo: "Hoàn tác",
      scRedo: "Làm lại",
      scDuplicate: "Nhân bản đối tượng",
      scDeleteSelected: "Xóa đối tượng đang chọn",
      scCancelDraw: "Hủy / Bỏ chọn",
      scToggleStay: "Bật/tắt vẽ liên tục",
      scToggleMagnet: "Bật/tắt Nam châm",
      scToggleLockAll: "Khóa / Mở khóa tất cả",
      scToggleHideAll: "Ẩn / Hiện tất cả nét vẽ",
      scOpenSettings: "Mở Cài đặt",
      syncPresets: "Đồng bộ Preset TradingView",
      migrateLegacy: "Chuyển dữ liệu cũ",
      exportJson: "Xuất JSON",
      importJson: "Nhập JSON",
      clearTicker: "Xóa hết nét vẽ trên mã này",
      resetDefaults: "Khôi phục mặc định",
      cancel: "Hủy",
      ok: "Đồng ý",
      save: "Lưu",
      rename: "Đổi tên",
      delete: "Xóa",
      saveAs: "Lưu thành...",
      saveAsDefault: "Lưu làm mặc định",
      applyDefaultTemplate: "Áp dụng mặc định",
      templateNamePlaceholder: "Tên template...",
      templateBtn: "Mẫu",
      openApp: "Mở NoLineLimit",
      tabStyle: "Định dạng",
      tabInputs: "Đầu vào",
      tabText: "Văn bản",
      tabCoords: "Tọa độ",
      tabVis: "Hiển thị",
      linesLabel: "Đường kẻ",
      stopColorLabel: "Màu Cắt lỗ",
      targetColorLabel: "Màu Chốt lời",
      compactStatsLabel: "Chế độ thu gọn",
      accountSizeLabel: "Quy mô tài khoản",
      lotSizeLabel: "Khối lượng (Lot)",
      riskLabel: "Rủi ro",
      entryPriceLabel: "Giá vào lệnh",
      leverageLabel: "Đòn bẩy",
      profitLevelHeader: "MỨC CHỐT LỜI",
      stopLevelHeader: "MỨC CẮT LỖ",
      ticksLabel: "Ticks",
      priceLabel: "Giá",
      removeSelected: "Xóa đối tượng đang chọn",
      removeAll: "Xóa tất cả nét vẽ",
      favoritesTitle: "Công cụ yêu thích",
      editFavorites: "Quản lý yêu thích",
      favAddVariant: "Thêm vào yêu thích",
      favRemoveVariant: "Bỏ khỏi yêu thích",
      grpLines: "ĐƯỜNG KẺ & KÊNH",
      grpFibGann: "FIBONACCI & GANN",
      grpShapes: "HÌNH HỌC & CỌ VẼ",
      grpTrading: "GIAO DỊCH & ĐO LƯỜNG",
      grpAnnotation: "CHÚ THÍCH & MŨI TÊN",
      visShowOnChart: "Hiển thị trên biểu đồ",
      visLockShape: "Khóa vị trí nét vẽ",
      visAllTimeframes: "Hiển thị trên mọi khung thời gian",
      helpDefaultMode: "Chọn dùng công cụ Overlay của NoLineLimit hay TradingView gốc khi mới mở.",
      helpAutoStart: "Tự động mở rộng thanh công cụ chính khi tải TradingView.",
      helpStayMode: "Giữ nguyên công cụ đang chọn để vẽ liên tiếp nhiều hình.",
      helpPriceLabels: "Hiển thị thẻ giá ở trục phải cho các điểm neo và lệnh Long/Short.",
      blockTvAds: "Chặn popup & quảng cáo TradingView",
      helpBlockTvAds: "Tự động tắt các popup nâng cấp, paywall và banner quảng cáo của TradingView.",
      replayTitle: "Phát lại nến (Replay)",
      replayPickHint: "Bấm vào cây nến để bắt đầu phát lại",
      replayJump: "Chọn lại nến",
      replayPlay: "Chạy (Space)",
      replayPause: "Tạm dừng (Space)",
      replayPrev: "Lùi 1 nến (←)",
      replayNext: "Tiến 1 nến (→)",
      replayExit: "Thoát Replay",
      replayHideIndi: "Ẩn indicator tương lai (bật) / chỉ ẩn nến (tắt)",
      helpImportCopy: "Sao chép nét vẽ có sẵn từ TradingView sang NoLineLimit (vẫn giữ bản gốc).",
      helpImportFree: "Chuyển nét vẽ từ TradingView sang NoLineLimit và xóa bản gốc để giải phóng giới hạn vẽ.",
      helpSyncPresets: "Lấy màu sắc và kiểu nét mặc định bạn đã lưu trên TradingView.",
      helpMigrate: "Chuyển đổi dữ liệu nét vẽ phiên bản cũ sang định dạng neo giá mới.",
      helpJsonBackup: "Xuất hoặc khôi phục toàn bộ nét vẽ và cài đặt bằng file JSON.",
      helpCompactStats: "Hiển thị nhãn thông số Risk/Reward và PnL dạng rút gọn.",
      helpAlwaysShowStats: "Luôn hiển thị nhãn thông số kể cả khi không chọn hình.",
      extendLabel: "Mở rộng",
      dontExtend: "Không mở rộng",
      extendLeft: "Mở rộng trái",
      extendRight: "Mở rộng phải",
      extendBoth: "Mở rộng hai bên",
      extendLeftLine: "Kéo dài sang trái",
      extendRightLine: "Kéo dài sang phải",
      lineEndsLabel: "Đầu đường",
      endNormal: "Bình thường",
      endArrow: "Mũi tên",
      middlePointLabel: "Điểm giữa",
      statsLabel: "Thống kê",
      statsPosLabel: "Vị trí thống kê",
      alwaysShowStats: "Luôn hiện thống kê",
      solid: "Nét liền",
      dashed: "Nét đứt",
      dotted: "Nét chấm",
      stayBadge: "Giữ",
      fontAndStyle: "Phông & Kiểu chữ",
      addTextPlaceholder: "Nhập văn bản...",
      textAlignment: "Căn lề chữ",
      alignTop: "Trên",
      alignMiddle: "Giữa",
      alignBottom: "Dưới",
      alignLeft: "Trái",
      alignCenter: "Giữa",
      alignRight: "Phải",
      colorLabel: "Màu sắc",
      infoHeader: "THÔNG TIN",
      statsHidden: "Ẩn",
      statsSelected: "đã chọn",
      statPrice: "Khoảng giá",
      statPercent: "Phần trăm",
      statBars: "Số nến",
      statAngle: "Góc nghiêng",
      trendLineLabel: "Đường xu hướng",
      levelsLineLabel: "Đường các mức",
      useOneColor: "Dùng một màu",
      reverseLabel: "Đảo ngược",
      levelsLabel: "Các mức",
      valuesLabel: "Giá trị",
      percentLabel: "Phần trăm",
      labelsLabel: "Nhãn",
      pricesLabel: "Hiển thị giá",
      gannPriceLevels: "CÁC MỨC GIÁ",
      gannTimeLevels: "CÁC MỨC THỜI GIAN",
      leftLabels: "Nhãn bên trái",
      rightLabels: "Nhãn bên phải",
      topLabels: "Nhãn phía trên",
      bottomLabels: "Nhãn phía dưới",
      anglesLabel: "Đường góc",
      coordPoint: "Giá",
      coordBar: "Thanh",
      coordPriceBar: "giá, thanh",
      importCopyBtn: "Nhập bản sao",
      importFreeBtn: "Nhập & Xóa gốc",
      migrateBtn: "Chuyển đổi",
      tool_cursor: "Con trỏ",
      tool_trend: "Đường xu hướng",
      tool_ray: "Tia",
      tool_ext: "Đường mở rộng",
      tool_infoline: "Đường thông tin",
      tool_trendangle: "Góc xu hướng",
      tool_hline: "Đường ngang",
      tool_hray: "Tia ngang",
      tool_vline: "Đường dọc",
      tool_cross: "Đường chữ thập",
      tool_channel: "Kênh song song",
      tool_flatchannel: "Kênh phẳng trên/dưới",
      tool_disjointchannel: "Kênh phân kỳ",
      tool_regression: "Xu hướng hồi quy",
      tool_pitchfork: "Chĩa ba (Pitchfork)",
      tool_schiff: "Chĩa ba Schiff",
      tool_modschiff: "Schiff biến thể",
      tool_inside: "Chĩa ba trong",
      tool_fibo: "Thoái lui Fibonacci",
      tool_fibext: "Mở rộng Fibonacci",
      tool_fibchannel: "Kênh Fibonacci",
      tool_fibfan: "Quạt kháng cự Fibonacci",
      tool_fibarcs: "Vòng cung Fibonacci",
      tool_fibcircles: "Vòng tròn Fibonacci",
      tool_fibspiral: "Xoắn ốc Fibonacci",
      tool_fibwedge: "Nêm Fibonacci",
      tool_fibtimeext: "Thời gian Fibonacci theo xu hướng",
      tool_pitchfan: "Quạt Pitchfan",
      tool_fibtime: "Vùng thời gian Fibonacci",
      tool_gannbox: "Hộp Gann",
      tool_gannfixed: "Ô vuông Gann cố định",
      tool_gannsquare: "Ô vuông Gann",
      tool_gannfan: "Quạt Gann",
      tool_cyclic: "Đường chu kỳ",
      tool_timecycles: "Chu kỳ thời gian",
      tool_sineline: "Đường sin",
      tool_pattern: "Mẫu hình",
      tool_xabcd: "Mẫu hình XABCD",
      tool_cypher: "Mẫu hình Cypher",
      tool_abcd: "Mẫu hình ABCD",
      tool_headshoulders: "Vai Đầu Vai",
      tool_threedrives: "Mẫu hình Ba nhịp (Three Drives)",
      tool_elliott12345: "Sóng đẩy Elliott (12345)",
      tool_elliottabc: "Sóng điều chỉnh Elliott (ABC)",
      tool_elliottabcde: "Sóng tam giác Elliott (ABCDE)",
      tool_elliottwxy: "Sóng kép Elliott (WXY)",
      tool_elliottwxyxz: "Sóng ba Elliott (WXYXZ)",
      tool_sector: "Cung quạt (Sector)",
      tool_anchoredvwap: "Anchored VWAP",
      tool_barspattern: "Sao chép nến (Bars Pattern)",
      tool_ghostfeed: "Nến giả lập (Ghost Feed)",
      tool_box: "Hình chữ nhật",
      tool_rotatedrect: "Hình chữ nhật xoay",
      tool_circle: "Hình tròn",
      tool_ellipse: "Hình elip",
      tool_triangle: "Hình tam giác",
      tool_path: "Đường gấp khúc",
      tool_polyline: "Đa giác (Polyline)",
      tool_arc: "Cung tròn (Arc)",
      tool_curve: "Đường cong (Curve)",
      tool_doublecurve: "Đường cong kép",
      tool_brush: "Cọ vẽ",
      tool_highlighter: "Bút đánh dấu",
      tool_arrow: "Mũi tên",
      tool_arrowup: "Mũi tên lên",
      tool_arrowdown: "Mũi tên xuống",
      tool_long: "Lệnh Long",
      tool_short: "Lệnh Short",
      tool_forecast: "Dự báo vị thế (Forecast)",
      tool_frvp: "Volume Profile vùng cố định",
      tool_anchoredvp: "Volume Profile neo",
      tool_ruler: "Thước đo",
      rulerBars: "thanh",
      rulerVol: "Khối lượng",
      rulerD: "n",
      rulerH: "g",
      rulerM: "p",
      tool_measure: "Đo khoảng giá",
      tool_daterange: "Khoảng thời gian",
      tool_datepricerange: "Khoảng giá & thời gian",
      tool_text: "Văn bản",
      tool_textnote: "Ghi chú văn bản",
      tool_pricenote: "Ghi chú giá",
      tool_note: "Ghim ghi chú",
      tool_table: "Bảng",
      tool_callout: "Chú thích",
      tool_comment: "Bình luận",
      tool_pricelabel: "Nhãn giá",
      tool_signpost: "Biển chỉ dẫn",
      tool_flag: "Cờ đánh dấu",
      tool_eraser: "Tẩy",
      captureBtn: "Chụp ảnh biểu đồ",
      captureCopy: "Sao chép ảnh biểu đồ",
      captureSave: "Lưu ảnh biểu đồ",
      captureOpen: "Mở ảnh ở tab mới",
      captureCopied: "Đã sao chép!",
      captureSaved: "Đã lưu ảnh!",
      modeSwitchTip: "Chuyển giữa Overlay cục bộ (không giới hạn) và công cụ TradingView gốc",
      magnetTip: "Nam châm (Tắt / Yếu / Mạnh)",
      magnetOff: "Nam châm: Tắt",
      magnetWeak: "Nam châm: Yếu",
      magnetStrong: "Nam châm: Mạnh",
      hideDrawings: "Ẩn tất cả nét vẽ",
      showDrawings: "Hiện tất cả nét vẽ",
      undoTip: "Hoàn tác (Ctrl+Z)",
      redoTip: "Làm lại (Ctrl+Y)",
      collapseToolbar: "Thu gọn thanh công cụ",
      templatesTitle: "Mẫu",
      lineColorTitle: "Màu đường",
      bgColorTitle: "Màu nền",
      textColorTitle: "Màu chữ",
      lineWidthTitle: "Độ dày nét",
      lineStyleTitle: "Kiểu nét",
      settingsBtnTitle: "Cài đặt",
      cloneTitle: "Nhân bản",
      lockTitle: "Khóa",
      removeDelTitle: "Xóa (Del)",
      addEditTextPlaceholder: "Thêm / sửa chữ...",
      drawingsCountUnit: "nét vẽ",
      replayIndiBadge: "Chỉ báo",
      upperDevLabel: "Độ lệch trên",
      lowerDevLabel: "Độ lệch dưới",
      useUpperDevLabel: "Dùng độ lệch trên",
      useLowerDevLabel: "Dùng độ lệch dưới",
      sourceLabel: "Nguồn",
      baseLabel: "Đường cơ sở",
      upLabel: "Tăng",
      downLabel: "Giảm",
      extendLinesLabel: "Kéo dài đường",
      counterclockwiseLabel: "Ngược chiều kim đồng hồ",
      mirroredLabel: "Đối xứng",
      avgHeightPxLabel: "Chiều cao TB (px)",
      variancePctLabel: "Biên độ (%)",
      widthBoxPctLabel: "Chiều rộng (% khung)",
      placementLabel: "Vị trí",
      upVolumeLabel: "Khối lượng tăng",
      downVolumeLabel: "Khối lượng giảm",
      pocLabel: "POC",
      vahValLabel: "VAH / VAL (70% VA)",
      showStDevBandsLabel: "Hiện dải độ lệch chuẩn",
      bandsMultLabel: "Hệ số dải",
      bandColorLabel: "Màu dải",
      showInfoBadgesLabel: "Hiện nhãn thông tin",
      qrShareBtn: "Chia sẻ nhanh QR",
      qrShareTitle: "Chia sẻ & Đồng bộ QR",
      qrSubtitle: "Chia sẻ liên kết hoặc quét mã QR để đồng bộ dễ dàng hơn.",
      qrDescNote: "Quét mã QR bằng NoLineLimit Mobile hoặc camera điện thoại để chuyển nét vẽ trên mã này sang máy khác. Khi bật Đồng bộ 2 chiều, chỉnh sửa sẽ tự cập nhật qua lại.",
      qrTabShare: "Chia sẻ QR",
      qrTabJoin: "Nhập mã phòng",
      qrModeLive: "Đồng bộ 2 chiều",
      qrModeSnapshot: "Gửi 1 lần",
      qrModeLiveDesc: "Mọi chỉnh sửa trên máy tính hoặc điện thoại sẽ tự động đồng bộ.",
      qrModeSnapDesc: "Chỉ gửi bản sao nét vẽ hiện tại (tự hết hạn sau 7 ngày).",
      qrGenerating: "Đang tạo mã QR...",
      qrScanHint: "Quét bằng camera điện thoại hoặc app NoLineLimit Mobile",
      qrCopyLink: "Sao chép link",
      qrCopied: "Đã chép",
      qrNewRoom: "Tạo mã mới",
      qrStopSync: "Dừng đồng bộ",
      qrJoinDesc: "Dán Room ID hoặc đường dẫn đồng bộ từ thiết bị khác để tải nét vẽ về biểu đồ này.",
      qrJoinPlaceholder: "Dán Room ID hoặc link đồng bộ...",
      qrJoinBtn: "Đồng bộ ngay",
      qrInvalidRoom: "Room ID hoặc link không hợp lệ",
      qrReady: "Đã sẵn sàng",
      qrSyncedVer: "Đang đồng bộ",
      qrSyncing: "Đang đồng bộ...",
      qrPeersTitle: "Đang tham gia",
      qrBackToChart: "Về lại chart đang đồng bộ",
      qrAwayNotice: "Đang đồng bộ {ticker} (bạn đang xem mã khác)",
      qrNickLabel: "Tên của bạn",
      qrNickPlaceholder: "Nhập tên hiển thị (tùy chọn)...",
      qrRoleHost: "Chủ phòng",
      qrRoleEdit: "Được vẽ",
      qrRoleView: "Chỉ xem",
      qrDefaultJoinRole: "Người mới vào",
      qrRoomOpen: "Đang mở",
      qrRoomLocked: "Đã khóa",
      qrKickBtn: "Đuổi",
      qrYouTag: "Bạn",
      qrYourRole: "Quyền của bạn",
      qrScopeAll: "Cả nét vẽ cũ",
      qrScopeSession: "Chỉ phiên này",
      qrScopeAllDesc: "Chia sẻ toàn bộ nét vẽ cũ trên chart và các nét vẽ mới.",
      qrScopeSessionDesc: "Giữ riêng nét vẽ cũ, chỉ chia sẻ các hình được vẽ từ lúc tạo phòng.",
      fcShowChange: "Hiện chênh lệch giá (%)",
      fcShowDuration: "Hiện thời gian (Duration)",
      fcShowPrice: "Hiện mức giá",
      fcShowTime: "Hiện ngày / giờ",
      fcShowStatus: "Hiện trạng thái (Success / Failure)",
      fcShowArrow: "Hiện mũi tên cuối",
      fcSourceText: "Chữ điểm đầu",
      fcSourceBg: "Nền điểm đầu",
      fcSourceBorder: "Viền điểm đầu",
      fcTargetText: "Chữ mục tiêu",
      fcTargetBg: "Nền mục tiêu",
      fcTargetBorder: "Viền mục tiêu",
      fcSuccessText: "Chữ Success",
      fcSuccessBg: "Nền Success",
      fcFailureText: "Chữ Failure",
      fcFailureBg: "Nền Failure",
      qrDone: "Đóng",
      qrHelp: "Chia sẻ nét vẽ trên mã hiện tại qua mã QR để app trên ĐT quét và đồng bộ.",
      ctxVisualOrder: "Thứ tự hiển thị",
      ctxBringToFront: "Đưa lên trên cùng",
      ctxSendToBack: "Đưa xuống dưới cùng",
      ctxBringForward: "Đưa lên một lớp",
      ctxSendBackward: "Đưa xuống một lớp",
      ctxVisibilityIntervals: "Hiển thị trên khung thời gian",
      ctxAllIntervals: "Tất cả khung thời gian",
      ctxCurrentIntervalOnly: "Chỉ khung hiện tại",
      ctxObjectTree: "Cây đối tượng",
      ctxClone: "Nhân bản",
      ctxCopy: "Sao chép",
      ctxPaste: "Dán",
      ctxLock: "Khóa",
      ctxUnlock: "Mở khóa",
      ctxHide: "Ẩn",
      ctxShow: "Hiện",
      ctxRemove: "Xóa",
      ctxSettings: "Cài đặt...",
      objTreeTitle: "Cây đối tượng",
      objTreeEmpty: "Chưa có nét vẽ nào trên biểu đồ",
      objTreeShowAll: "Hiện tất cả nét ẩn",
      objTreeMoveUp: "Đưa lên một lớp",
      objTreeMoveDown: "Đưa xuống một lớp",
      ctxAddAlert: "Thêm cảnh báo trên {tool}...",
      ctxEditAlert: "Sửa cảnh báo trên {tool}...",
      alertModalTitle: "Tạo cảnh báo",
      alertModalEditTitle: "Sửa cảnh báo",
      alertCondition: "Điều kiện",
      alertCondCrossing: "Cắt qua (Crossing)",
      alertCondCrossingUp: "Cắt lên (Crossing Up)",
      alertCondCrossingDown: "Cắt xuống (Crossing Down)",
      alertCondGreater: "Lớn hơn (Greater Than)",
      alertCondLess: "Nhỏ hơn (Less Than)",
      alertCondEntering: "Đi vào kênh (Entering)",
      alertCondExiting: "Ra khỏi kênh (Exiting)",
      alertCondInside: "Nằm trong kênh (Inside)",
      alertCondOutside: "Nằm ngoài kênh (Outside)",
      alertTrigger: "Tần suất kích hoạt",
      alertFreqOnce: "Chỉ một lần (Only Once)",
      alertFreqBar: "Mỗi nến 1 lần (Once Per Bar)",
      alertFreqBarClose: "Khi đóng nến (Once Per Bar Close)",
      alertFreqEvery: "Mỗi lần chạm (Every Time)",
      alertName: "Tên cảnh báo",
      alertMessage: "Nội dung thông báo",
      alertNotifications: "Thông báo",
      alertShowPopup: "Hiện popup trên chart",
      alertPlaySound: "Phát âm thanh",
      alertSoundBeep: "Beep",
      alertSoundChime: "Chime (Chuông nhẹ)",
      alertSoundDing: "Ding",
      alertSoundPulse: "Pulse (Nhịp)",
      alertSoundDouble: "Double Beep",
      alertBrowserNotif: "Thông báo trình duyệt",
      alertWebhook: "Webhook URL",
      alertWebhookPlaceholder: "https://... (tùy chọn gửi JSON POST)",
      alertCreateBtn: "Tạo cảnh báo",
      alertSaveBtn: "Lưu",
      alertDeleteBtn: "Xóa cảnh báo",
      alertActiveBadge: "Đang bật",
      elliottWave: "Sóng",
      elliottDegree: "Độ",
      elliottLabelsFade: "Mốc đánh dấu mờ theo màu",
      elliottLabelsFadeHelp: "Bật: các số/chữ đánh dấu sóng mờ theo độ mờ của màu. Tắt: luôn hiện rõ (giống TradingView).",
      elliottLabels: "Nhãn",
      elliottLabelBold: "Chữ đậm",
      elliottStartLabel: "Ghi nhãn điểm bắt đầu",
      elliottStartLabelHelp: "TradingView không ghi nhãn điểm bắt đầu (0).",
      labelsAvoidCandles: "Nhãn không che nến",
      labelsAvoidCandlesHelp: "Đẩy nhãn lên trên đỉnh (hoặc xuống dưới đáy) của các nến nằm dưới nhãn.",
      fillsCoverCandles: "Cho phép vùng tô che nến",
      elliottDeg_supermillennium: "Siêu thiên niên kỷ (Supermillennium)",
      elliottDeg_millennium: "Thiên niên kỷ (Millennium)",
      elliottDeg_submillennium: "Tiểu thiên niên kỷ (Submillennium)",
      elliottDeg_grandsupercycle: "Đại siêu chu kỳ (Grand Supercycle)",
      elliottDeg_supercycle: "Siêu chu kỳ (Supercycle)",
      elliottDeg_cycle: "Chu kỳ (Cycle)",
      elliottDeg_primary: "Sơ cấp (Primary)",
      elliottDeg_intermediate: "Trung hạn (Intermediate)",
      elliottDeg_minor: "Nhỏ (Minor)",
      elliottDeg_minute: "Sóng nhỏ (Minute)",
      elliottDeg_minuette: "Sóng rất nhỏ (Minuette)",
      elliottDeg_subminuette: "Sóng siêu nhỏ (Subminuette)",
      elliottDeg_micro: "Vi mô (Micro)",
      elliottDeg_submicro: "Siêu vi mô (Submicro)",
      elliottDeg_miniscule: "Cực nhỏ (Miniscule)",
      secSyncServer: "Máy chủ đồng bộ",
      syncServerLabel: "Máy chủ đồng bộ",
      syncServerHelp: "Nơi lưu hình vẽ khi đồng bộ giữa các thiết bị. Để trống để dùng máy chủ mặc định, hoặc nhập URL Cloudflare Worker của riêng bạn (xem worker/DEPLOY.md).",
      autoLabel: "Tự động",
      manualLabel: "Thủ công",
      lotSizeHelp: "Số đơn vị mỗi lot. Tự động dùng hợp đồng chuẩn của mã đang xem (forex 100.000 đơn vị, vàng 100 oz, mã khác 1). Bấm để chuyển sang nhập tay.",
      leverageHelp: "Giới hạn vị thế ở mức Vốn × Đòn bẩy, giống TradingView. Đặt số lớn để bỏ qua đòn bẩy.",
      feePerLotLabel: "Phí mỗi lot",
      feePerLotHelp: "Phí giao dịch khứ hồi cho mỗi lot, theo tiền tài khoản. Phí được tính vào rủi ro để khoản lỗ khi chạm stop đúng bằng mức rủi ro bạn chọn.",
      tickSizeLabel: "Bước giá (tick)",
      tickSizeHelp: "Tự lấy theo mã đang xem. Chỉ nhập khi sàn của bạn dùng bước giá khác.",
      positionSizeLabel: "Khối lượng",
      rewardLabel: "Lợi nhuận",
      leverageCapped: "bị giới hạn bởi đòn bẩy",
      specUnknown: "không đọc được thông số mã, đang dùng mặc định",
      launcherRequired: "Cần chạy qua app NoLineLimit (app đảm nhận phần mạng/lưu file).",
      actionTimeout: "App NoLineLimit không phản hồi.",
      telegramNotSet: "Hãy nhập Bot token và Chat ID trong Cài đặt > Dữ liệu & Đồng bộ trước.",
      secTelegram: "Telegram & nhật ký giao dịch",
      telegramTokenLabel: "Bot token",
      telegramTokenHelp: "Tạo bot bằng @BotFather trên Telegram rồi dán token vào đây. Token chỉ lưu trên máy này.",
      telegramChatLabel: "Chat ID",
      telegramChatHelp: 'ID tài khoản hoặc nhóm nhận tin. Nhắn một tin bất kỳ cho bot, rồi mở https://api.telegram.org/bot<token>/getUpdates và chép số trong "chat":{"id":...}.',
      telegramTest: "Thử",
      telegramTestMessage: "Đã kết nối Telegram",
      telegramTestOk: "Đã gửi tin thử lên Telegram.",
      journalToTelegramLabel: "Gửi nhật ký lên Telegram",
      journalNow: "Chụp ngay",
      journalHelp: 'Alt+J (đổi được trong Phím tắt) lưu ảnh chart kèm ghi chú thông số Long/Short vào thư mục "journal" trong thư mục dữ liệu của app.',
      scJournalSnapshot: "Chụp nhật ký",
      journalTime: "Thời gian",
      journalSide: "Hướng",
      journalNotes: "Ghi chú",
      journalSaving: "Đang chụp nhật ký…",
      journalSaved: "Đã lưu nhật ký.",
      alertTelegram: "Gửi Telegram",
      tool_sessions: "Phiên giao dịch / Killzones",
      tool_autolevels: "Mức giá tự động (PDH/PDL)",
      timezoneLabel: "Múi giờ",
      timezoneHelp: "Giờ các phiên tính theo múi giờ này; giờ mùa hè được tự điều chỉnh.",
      sessionLabelsLabel: "Tên phiên",
      opacityLabel: "Độ mờ",
      sessionsResetIct: "Đặt lại killzone ICT (giờ New York)",
      lvPdLabel: "Đỉnh / đáy ngày trước",
      lvPwLabel: "Đỉnh / đáy tuần trước",
      lvDayOpenLabel: "Giá mở cửa ngày",
      lvWeekOpenLabel: "Giá mở cửa tuần",
      autoLevelsHint: "Các mức tự cập nhật theo nến. Đặt cảnh báo cho hình này để được báo khi giá cắt qua bất kỳ mức nào."
    };
    Object.assign(I18N.en, {
      featuresMenu: "Add-on panels",
      close: "Close",
      backupRestored: "Drawings restored from backup",
      exportCsv: "Export CSV",
      exportJson: "Export JSON",
      amPanelTitle: "Alerts — all symbols",
      amNote: "Alerts only run while that symbol is open on a chart. Alerts of other symbols are paused and are checked against the missed bars when you open the symbol again.",
      amNoteBg: "Alerts run while the symbol is open. Crypto symbols on Binance are also watched in the background (last price, about every 15 s).",
      amAdvanced: "Advanced (add-on)",
      amCondition: "Extra condition",
      amCondDefault: "Use the condition above",
      amCondTouch: "Touch (within ticks)",
      amCondHoldAbove: "Close above N bars",
      amCondHoldBelow: "Close below N bars",
      amTolTicks: "ticks",
      amHoldBars: "bars",
      amBars: "bars",
      amSessions: "Only during",
      amWeekdays: "Weekdays",
      amWeekdayNames: "Su,Mo,Tu,We,Th,Fr,Sa",
      amQuiet: "Quiet hours (popup only)",
      amLimits: "Limits",
      amCooldown: "cooldown min",
      amMaxDay: "max/day",
      amExpire: "Expires at",
      amChain: "Only after alert",
      amWithinMin: "within min",
      amSeverity: "Severity",
      amSevCustom: "Use settings above",
      amSevInfo: "Info",
      amSevImportant: "Important",
      amSevCritical: "Critical",
      amTemplate: "Message template",
      amTelegramPhoto: "Send chart screenshot to Telegram",
      amCatchUp: "missed at",
      amStExpired: "Expired",
      amStFired: "Fired",
      amStOff: "Off",
      amStRunning: "Running",
      amStBackground: "Background",
      amStPaused: "Paused (symbol not open)",
      amColSymbol: "Symbol",
      amColName: "Name",
      amColCond: "Condition",
      amColStatus: "Status",
      amColLast: "Last fired",
      amColOn: "On",
      amColTime: "Time",
      amColPrice: "Price",
      amColDetail: "Detail",
      amNone: "No alerts yet. Right-click a drawing → Add alert.",
      amHistory: "History",
      amNoHistory: "Nothing fired yet.",
      amClearHistory: "Clear history",
      amQuietShort: "quiet",
      amSettings: "Settings",
      amCatchUpMode: "Missed alerts on reopen",
      amCatchNotify: "Notify",
      amCatchLog: "Log only",
      amCatchIgnore: "Ignore",
      amShowNote: "Show the 'symbol must be open' note",
      amCh_popup: "popup",
      amCh_sound: "sound",
      amCh_telegram: "Telegram",
      amCh_browser: "system",
      cdPanelTitle: "Countdown clocks",
      cdCandle: "Candle",
      cdEnds: "ends",
      cdStarts: "starts",
      cdShowCurrent: "Current candle",
      cdOtherTfs: "Other timeframes",
      cdShowSession: "Session / killzone",
      cdWorld: "World clocks",
      cdDayClose: "Daily close (time zone, time)",
      cdLook: "Look",
      cdCorner: "Corner, offset X/Y",
      cdFont: "Font size",
      cdSeconds: "seconds",
      cdColors: "Text, warning, background",
      cdIntradayOnly: "Only on intraday charts",
      cdWarn: "Warnings",
      cdWarnSec: "Red when under (sec)",
      cdPreCandle: "Beep before candle close (sec, 0=off)",
      cdPreSession: "Notice before session (min, 0=off)",
      cdSound: "Sound",
      ssTitle: "Keyboard shortcuts",
      ssOpen: "Open this sheet",
      ssFilter: "Filter…",
      ssAction: "Action",
      ssKeys: "Keys",
      ssConflict: "Conflicts",
      ssHint: "Click a key to change it. Backspace clears, Esc cancels. ⚠ = also used by another action or by TradingView.",
      jrTitle: "Trade journal stats",
      jrTabStats: "Stats",
      jrTabTrades: "Trades",
      jrGroup: "Group",
      jrTrades: "Trades",
      jrWin: "Win rate",
      jrExp: "Expectancy",
      jrPnl: "P&L",
      jrTotal: "Total",
      jrMaxDd: "Max drawdown",
      jrStreaks: "Streaks",
      jrAvgWin: "Avg win",
      jrAvgLoss: "Avg loss",
      jrOpen: "Open",
      jrPending: "Pending",
      jrEquity: "Equity curve (R)",
      jrHistogram: "R distribution",
      jrHeatmap: "Weekday × hour (avg R)",
      jrBreakdown: "Breakdown",
      jrBy_symbol: "By symbol",
      jrBy_side: "By side",
      jrBy_session: "By session",
      jrBy_weekday: "By weekday",
      jrBy_hour: "By hour",
      jrBy_setup: "By setup",
      jrBy_tag: "By tag",
      jrRange: "Date range",
      jrFilter: "Filter",
      jrAllSymbols: "All symbols",
      jrAllTags: "All tags / setups",
      jrReal: "Real",
      jrPractice: "Practice",
      jrAll: "All",
      jrSendReport: "Send report to Telegram",
      jrReport: "Journal report",
      jrSent: "Sent",
      jrWeekly: "Weekly report",
      jrWeeklyOn: "Send to Telegram on",
      jrIncludePractice: "Include practice trades",
      jrSetup: "Setup",
      jrTags: "Tags",
      jrNote: "Note",
      jrEdit: "Edit trade",
      jrNoTrades: "No trades yet. Draw a Long/Short position; it is evaluated while its symbol is open.",
      jrPracticeFlag: "Practice trade",
      jrEntryType: "Entry",
      jrDefault: "Default",
      jrMarket: "Market (at drawing time)",
      jrLimit: "Limit (when price touches)",
      jrExpiry: "expires after bars",
      jrManage: "Management",
      jrPartial: "partial @R",
      jrTimeExit: "Exit after bars (0 = off)",
      jrManual: "Manual result",
      jrAuto: "Automatic",
      jrSameCandle: "TP and SL in the same candle",
      jrCustomFields: "Custom fields",
      jrNoteEval: "Outcomes are worked out from the chart's candles, so they need the symbol open (any timeframe; lower timeframes are more exact). Data stays on this computer.",
      jrSt_win: "Win",
      jrSt_loss: "Loss",
      jrSt_be: "Break-even",
      jrSt_timeexit: "Time exit",
      jrSt_open: "Open",
      jrSt_pending: "Pending",
      jrSt_expired: "Expired",
      jrSt_ambiguous: "Skip (unclear)",
      jrSt_invalid: "Invalid",
      jrSt_unknown: "Not checked",
      propTitle: "Prop-firm guard",
      propSetup: "Open the ⊕ menu → Prop-firm guard to enter your rules.",
      propLocked: "LOCKED",
      propLockedNew: "Prop limit reached — new trades break your rules today.",
      propBalance: "Balance",
      propDaily: "Daily left",
      propTotal: "Max loss left",
      propFloor: "floor",
      propTarget: "Target",
      propDays: "Trading days",
      propConsistency: "Best day share",
      propMaxRisk: "Max risk next trade",
      propViolation: "Prop rule",
      propV_daily: "daily loss limit reached",
      propV_total: "max loss reached",
      propV_consistency: "consistency rule broken",
      propName: "Profile name",
      propInitial: "Starting balance",
      propDailyPct: "Daily loss limit",
      propBaseDay: "of day-start balance",
      propBaseInitial: "of starting balance",
      propMaxPct: "Max loss",
      propDdStatic: "Static",
      propDdTrailing: "Trailing",
      propDdTrailLock: "Trailing, stops at start",
      propTargetPct: "Profit target",
      propMaxRiskPct: "Max risk per trade",
      propMinDays: "Min trading days",
      propConsistencyPct: "best day ≤",
      propReset: "Day resets at",
      propBalanceSrc: "Balance",
      propSource: "Source",
      propSrcManual: "I type it",
      propSrcJournal: "From journal trades",
      propDayStartBal: "Balance at day start",
      propPeak: "Highest balance",
      propStartDate: "Count trades from",
      propJournalNote: "Uses closed real trades from the journal add-on (P&L = R × risk of each drawing).",
      propGuard: "Guard",
      propAutoCap: "Cap Long/Short risk",
      propCapDaily: "× daily left",
      propCapTotal: "× total left",
      propColors: "Yellow / red at used",
      propLockMode: "Lock mode (warn on new trades)",
      propViolations: "Violations",
      tbTitle: "Trade board",
      tbShow: "Show",
      tbActive: "Open + pending",
      tbClosed: "Closed",
      tbOpenRisk: "Risk at stake",
      tbOpenR: "Open R",
      tbRisk: "Risk",
      tbSelect: "Select on chart",
      tbGo: "Open symbol",
      tbEmpty: "No Long/Short drawings.",
      tbNote: "Status and R update while the symbol is open. 'Not checked' = never opened since the add-on was on.",
      mpTitle: "Measure+",
      mpAtrLen: "ATR length",
      mp_price: "Price change",
      mp_pct: "Percent",
      mp_ticks: "Ticks",
      mp_pips: "Pips (forex)",
      mp_perLot: "Money per lot",
      mp_atr: "Multiple of ATR",
      mp_bars: "Bars",
      mp_duration: "Duration",
      mp_volume: "Volume",
      tool_autofvg: "Auto FVG / Order blocks",
      fvgShowFvg: "Fair value gaps",
      fvgShowOb: "Order blocks",
      fvgObBody: "Order block from candle bodies",
      fvgMinAtr: "Min gap (× ATR14)",
      fvgMitigation: "Mitigated when price",
      fvgMitTouch: "touches the zone",
      fvgMitMid: "reaches 50%",
      fvgMitFull: "fills the zone",
      fvgHideMitigated: "Hide mitigated zones",
      fvgLookback: "Look back (bars)",
      fvgMaxZones: "Max zones of each kind",
      fvgOpacity: "Fill opacity",
      fvgExtend: "Extend",
      fvgExtUntil: "until mitigated",
      fvgExtAlways: "to the right edge",
      fvgHint: "Zones come from the timeframe on screen. Alerts on this drawing watch the nearest live zones.",
      mtfTitle: "Timeframe rules",
      mtfMode: "New drawings show on",
      mtfAll: "All timeframes",
      mtfSameLower: "Their timeframe and lower",
      mtfSameOnly: "Only their timeframe",
      mtfDim: "Opacity on lower timeframes",
      mtfBadge: "Timeframe badge on lower TFs",
      mtfSelected: "Selected drawings",
      mtfSelectHint: "Select drawings to change their timeframe.",
      mtfOrigin: "Drawn on",
      mtfIgnore: "Ignore these rules",
      mtfNote: "Applies to drawings made while this add-on is on (older ones stay as they are unless you set their timeframe here).",
      lyTitle: "Layers",
      lyClean: "Clean chart",
      lyCleanToggle: "Toggle clean chart",
      lyCleanOn: "Clean chart on",
      lyCleanOff: "Clean chart off",
      lyCleanKeep: "Clean chart keeps",
      lyCleanKeepAlerts: "drawings with alerts, and tools:",
      lyLayers: "Layers",
      lyActive: "Active",
      lyVisible: "Visible",
      lyLocked: "Locked",
      lyKeepClean: "Keep in clean",
      lyMoveHere: "Move selection here",
      lyAdd: "Add layer",
      lyLayer: "Layer",
      lyNote: "New drawings go into the active layer. Drawings made before the add-on was on are in Main.",
      stTitle: "Setup templates",
      stTime: "Keep spacing in",
      stBars: "bars",
      stClock: "clock time",
      stPct: "% of price",
      stAbs: "price points",
      stSave: "Save selection",
      stName: "Name",
      stSaveBtn: "Save",
      stSelectFirst: "Select the drawings of the setup first.",
      stList: "Saved setups",
      stAtClick: "Place at click",
      stClickChart: "Click on the chart to place the setup.",
      stAtLast: "At last candle",
      stEmpty: "Nothing saved yet.",
      stImport: "Import JSON",
      stBadFile: "Not a setup file.",
      palTitle: "Colour palette",
      palApply: "Apply to selected drawings",
      palApplyBtn: "Apply",
      palDefault: "Default",
      palDefaultSet: "Default drawing colour set",
      palAdd: "Add colour",
      palColor: "Colour",
      palAlsoFill: "Also set fill colour",
      palKeys: "Shortcut prefix",
      palSelectFirst: "Select drawings first.",
      rpTitle: "Replay practice",
      rpAutoFlag: "Mark Long/Short drawn in replay as practice",
      rpHide: "Show results only when closed",
      rpActive: "Replay is running — results use only the candles shown.",
      rpInactive: "Start Replay (the replay bar) to practise.",
      rpSession: "This session",
      rpEmpty: "No practice trades yet.",
      rpClear: "Delete practice drawings on this symbol",
      rpNote: "Practice trades are kept apart from real ones in the journal (filter: Practice).",
      drPanelTitle: "Daily Telegram report",
      drTitle: "Daily report",
      drTime: "Send at",
      drWeekdays: "weekdays only",
      dr_journal: "Today's closed trades",
      dr_open: "Open trades",
      dr_prop: "Prop-firm status",
      dr_alerts: "Alerts fired today",
      dr_sessions: "Next session",
      dr_screenshot: "Attach a chart screenshot",
      drAlerts: "Alerts today",
      drNextSession: "Next",
      drPreview: "Preview",
      drSendNow: "Send now",
      bgTitle: "Background prices (crypto)",
      bgInterval: "Check every (sec)",
      bgBare: "Treat pairs without exchange as Binance",
      bgWatching: "Watched alerts",
      bgNone: "No alerts on Binance symbols outside the open chart.",
      bgLastOk: "Last check",
      bgNote: "Uses Binance's public last-price API through the launcher (no API key). Only line and channel alerts with the basic conditions; forex, gold, indices and stocks still need their chart open.",
      addonsShort: "Add-ons"
    });
    Object.assign(I18N.vi, {
      featuresMenu: "Bảng tính năng mở rộng",
      close: "Đóng",
      backupRestored: "Đã khôi phục bản vẽ từ bản sao lưu",
      exportCsv: "Xuất CSV",
      exportJson: "Xuất JSON",
      amPanelTitle: "Cảnh báo — mọi mã",
      amNote: "Cảnh báo chỉ chạy khi mã đó đang mở trên chart. Cảnh báo của mã khác bị tạm dừng và sẽ được dò lại trên các nến đã lỡ khi bạn mở lại mã.",
      amNoteBg: "Cảnh báo chạy khi mã đang mở. Mã crypto trên Binance còn được theo dõi nền (giá gần nhất, khoảng 15 giây/lần).",
      amAdvanced: "Nâng cao (tính năng mở rộng)",
      amCondition: "Điều kiện thêm",
      amCondDefault: "Dùng điều kiện phía trên",
      amCondTouch: "Chạm (trong N tick)",
      amCondHoldAbove: "Đóng cửa trên N nến",
      amCondHoldBelow: "Đóng cửa dưới N nến",
      amTolTicks: "tick",
      amHoldBars: "nến",
      amBars: "nến",
      amSessions: "Chỉ trong phiên",
      amWeekdays: "Ngày trong tuần",
      amWeekdayNames: "CN,T2,T3,T4,T5,T6,T7",
      amQuiet: "Giờ yên lặng (chỉ popup)",
      amLimits: "Giới hạn",
      amCooldown: "nghỉ (phút)",
      amMaxDay: "tối đa/ngày",
      amExpire: "Hết hạn lúc",
      amChain: "Chỉ sau cảnh báo",
      amWithinMin: "trong (phút)",
      amSeverity: "Mức độ",
      amSevCustom: "Theo cài đặt phía trên",
      amSevInfo: "Thông tin",
      amSevImportant: "Quan trọng",
      amSevCritical: "Khẩn cấp",
      amTemplate: "Mẫu tin nhắn",
      amTelegramPhoto: "Gửi ảnh chart qua Telegram",
      amCatchUp: "bị lỡ lúc",
      amStExpired: "Hết hạn",
      amStFired: "Đã kích hoạt",
      amStOff: "Tắt",
      amStRunning: "Đang chạy",
      amStBackground: "Chạy nền",
      amStPaused: "Tạm dừng (mã chưa mở)",
      amColSymbol: "Mã",
      amColName: "Tên",
      amColCond: "Điều kiện",
      amColStatus: "Trạng thái",
      amColLast: "Lần cuối",
      amColOn: "Bật",
      amColTime: "Thời gian",
      amColPrice: "Giá",
      amColDetail: "Chi tiết",
      amNone: "Chưa có cảnh báo. Chuột phải vào hình vẽ → Thêm cảnh báo.",
      amHistory: "Lịch sử",
      amNoHistory: "Chưa có cảnh báo nào kích hoạt.",
      amClearHistory: "Xoá lịch sử",
      amQuietShort: "yên lặng",
      amSettings: "Cài đặt",
      amCatchUpMode: "Cảnh báo bị lỡ khi mở lại mã",
      amCatchNotify: "Thông báo",
      amCatchLog: "Chỉ ghi lịch sử",
      amCatchIgnore: "Bỏ qua",
      amShowNote: "Hiện ghi chú 'mã phải đang mở'",
      amCh_popup: "popup",
      amCh_sound: "âm thanh",
      amCh_telegram: "Telegram",
      amCh_browser: "hệ thống",
      cdPanelTitle: "Đồng hồ đếm ngược",
      cdCandle: "Nến",
      cdEnds: "kết thúc",
      cdStarts: "bắt đầu",
      cdShowCurrent: "Nến hiện tại",
      cdOtherTfs: "Khung khác",
      cdShowSession: "Phiên / killzone",
      cdWorld: "Giờ thế giới",
      cdDayClose: "Đóng nến ngày (múi giờ, giờ)",
      cdLook: "Hiển thị",
      cdCorner: "Góc, lệch X/Y",
      cdFont: "Cỡ chữ",
      cdSeconds: "hiện giây",
      cdColors: "Chữ, cảnh báo, nền",
      cdIntradayOnly: "Chỉ ở khung trong ngày",
      cdWarn: "Cảnh báo sớm",
      cdWarnSec: "Đổi màu khi còn dưới (giây)",
      cdPreCandle: "Kêu trước khi đóng nến (giây, 0=tắt)",
      cdPreSession: "Báo trước phiên (phút, 0=tắt)",
      cdSound: "Âm thanh",
      ssTitle: "Phím tắt",
      ssOpen: "Mở bảng này",
      ssFilter: "Lọc…",
      ssAction: "Thao tác",
      ssKeys: "Phím",
      ssConflict: "Trùng",
      ssHint: "Bấm vào phím để đổi. Backspace để xoá, Esc để huỷ. ⚠ = trùng với thao tác khác hoặc với TradingView.",
      jrTitle: "Thống kê nhật ký lệnh",
      jrTabStats: "Thống kê",
      jrTabTrades: "Danh sách lệnh",
      jrGroup: "Nhóm",
      jrTrades: "Số lệnh",
      jrWin: "Tỉ lệ thắng",
      jrExp: "Kỳ vọng",
      jrPnl: "Lãi/lỗ",
      jrTotal: "Tổng",
      jrMaxDd: "Sụt giảm tối đa",
      jrStreaks: "Chuỗi thắng/thua",
      jrAvgWin: "TB lệnh thắng",
      jrAvgLoss: "TB lệnh thua",
      jrOpen: "Đang mở",
      jrPending: "Chờ khớp",
      jrEquity: "Đường vốn (R)",
      jrHistogram: "Phân bố R",
      jrHeatmap: "Thứ × giờ (R trung bình)",
      jrBreakdown: "Phân tích theo nhóm",
      jrBy_symbol: "Theo mã",
      jrBy_side: "Theo chiều",
      jrBy_session: "Theo phiên",
      jrBy_weekday: "Theo thứ",
      jrBy_hour: "Theo giờ",
      jrBy_setup: "Theo setup",
      jrBy_tag: "Theo tag",
      jrRange: "Khoảng ngày",
      jrFilter: "Lọc",
      jrAllSymbols: "Mọi mã",
      jrAllTags: "Mọi tag / setup",
      jrReal: "Thật",
      jrPractice: "Luyện tập",
      jrAll: "Tất cả",
      jrSendReport: "Gửi báo cáo qua Telegram",
      jrReport: "Báo cáo nhật ký",
      jrSent: "Đã gửi",
      jrWeekly: "Báo cáo hằng tuần",
      jrWeeklyOn: "Gửi Telegram vào",
      jrIncludePractice: "Tính cả lệnh luyện tập",
      jrSetup: "Setup",
      jrTags: "Tag",
      jrNote: "Ghi chú",
      jrEdit: "Sửa lệnh",
      jrNoTrades: "Chưa có lệnh. Vẽ Long/Short; lệnh được chấm khi mã của nó đang mở.",
      jrPracticeFlag: "Lệnh luyện tập",
      jrEntryType: "Vào lệnh",
      jrDefault: "Mặc định",
      jrMarket: "Thị trường (tại nến vẽ)",
      jrLimit: "Limit (khi giá chạm)",
      jrExpiry: "hết hạn sau (nến)",
      jrManage: "Quản lý lệnh",
      jrPartial: "chốt một phần @R",
      jrTimeExit: "Thoát sau N nến (0 = tắt)",
      jrManual: "Kết quả thủ công",
      jrAuto: "Tự động",
      jrSameCandle: "TP và SL cùng một nến",
      jrCustomFields: "Trường tuỳ chỉnh",
      jrNoteEval: "Kết quả được tính từ nến trên chart nên cần mở mã đó (khung nào cũng được; khung nhỏ chính xác hơn). Dữ liệu chỉ lưu trên máy này.",
      jrSt_win: "Thắng",
      jrSt_loss: "Thua",
      jrSt_be: "Hoà vốn",
      jrSt_timeexit: "Thoát theo thời gian",
      jrSt_open: "Đang mở",
      jrSt_pending: "Chờ khớp",
      jrSt_expired: "Hết hạn",
      jrSt_ambiguous: "Bỏ qua (không rõ)",
      jrSt_invalid: "Không hợp lệ",
      jrSt_unknown: "Chưa kiểm tra",
      propTitle: "Bảo vệ quỹ prop",
      propSetup: "Mở menu ⊕ → Bảo vệ quỹ prop để nhập luật quỹ.",
      propLocked: "KHOÁ",
      propLockedNew: "Đã chạm giới hạn quỹ — vào lệnh mới sẽ vi phạm luật hôm nay.",
      propBalance: "Số dư",
      propDaily: "Còn lỗ được hôm nay",
      propTotal: "Còn lỗ được tổng",
      propFloor: "đáy",
      propTarget: "Mục tiêu",
      propDays: "Ngày giao dịch",
      propConsistency: "Tỉ trọng ngày tốt nhất",
      propMaxRisk: "Rủi ro tối đa lệnh tới",
      propViolation: "Luật quỹ",
      propV_daily: "chạm giới hạn lỗ ngày",
      propV_total: "chạm giới hạn lỗ tổng",
      propV_consistency: "vi phạm luật đều đặn",
      propName: "Tên hồ sơ",
      propInitial: "Số dư ban đầu",
      propDailyPct: "Giới hạn lỗ ngày",
      propBaseDay: "theo số dư đầu ngày",
      propBaseInitial: "theo số dư ban đầu",
      propMaxPct: "Lỗ tối đa",
      propDdStatic: "Cố định",
      propDdTrailing: "Trượt theo đỉnh",
      propDdTrailLock: "Trượt, dừng ở mức ban đầu",
      propTargetPct: "Mục tiêu lợi nhuận",
      propMaxRiskPct: "Rủi ro tối đa mỗi lệnh",
      propMinDays: "Số ngày giao dịch tối thiểu",
      propConsistencyPct: "ngày tốt nhất ≤",
      propReset: "Ngày mới bắt đầu lúc",
      propBalanceSrc: "Số dư",
      propSource: "Nguồn",
      propSrcManual: "Tự nhập",
      propSrcJournal: "Từ nhật ký lệnh",
      propDayStartBal: "Số dư đầu ngày",
      propPeak: "Số dư cao nhất",
      propStartDate: "Tính lệnh từ ngày",
      propJournalNote: "Dùng các lệnh thật đã đóng trong nhật ký (lãi/lỗ = R × rủi ro của từng hình vẽ).",
      propGuard: "Bảo vệ",
      propAutoCap: "Giới hạn rủi ro Long/Short",
      propCapDaily: "× phần còn lại ngày",
      propCapTotal: "× phần còn lại tổng",
      propColors: "Vàng / đỏ khi đã dùng",
      propLockMode: "Chế độ khoá (cảnh báo khi vào lệnh mới)",
      propViolations: "Vi phạm",
      tbTitle: "Bảng lệnh",
      tbShow: "Hiện",
      tbActive: "Đang mở + chờ",
      tbClosed: "Đã đóng",
      tbOpenRisk: "Rủi ro đang chịu",
      tbOpenR: "R đang mở",
      tbRisk: "Rủi ro",
      tbSelect: "Chọn trên chart",
      tbGo: "Mở mã",
      tbEmpty: "Chưa có hình Long/Short.",
      tbNote: "Trạng thái và R cập nhật khi mã đang mở. 'Chưa kiểm tra' = chưa mở mã từ khi bật tính năng.",
      mpTitle: "Đo lường+",
      mpAtrLen: "Độ dài ATR",
      mp_price: "Chênh giá",
      mp_pct: "Phần trăm",
      mp_ticks: "Tick",
      mp_pips: "Pip (forex)",
      mp_perLot: "Tiền mỗi lot",
      mp_atr: "Bội số ATR",
      mp_bars: "Số nến",
      mp_duration: "Thời gian",
      mp_volume: "Khối lượng",
      tool_autofvg: "FVG / Order block tự động",
      fvgShowFvg: "Fair value gap (FVG)",
      fvgShowOb: "Order block (OB)",
      fvgObBody: "OB theo thân nến",
      fvgMinAtr: "Khoảng trống tối thiểu (× ATR14)",
      fvgMitigation: "Coi là đã lấp khi giá",
      fvgMitTouch: "chạm vùng",
      fvgMitMid: "tới 50%",
      fvgMitFull: "lấp hết vùng",
      fvgHideMitigated: "Ẩn vùng đã lấp",
      fvgLookback: "Quét lại (nến)",
      fvgMaxZones: "Số vùng tối đa mỗi loại",
      fvgOpacity: "Độ đậm nền",
      fvgExtend: "Kéo dài",
      fvgExtUntil: "tới khi bị lấp",
      fvgExtAlways: "tới mép phải",
      fvgHint: "Vùng được tính theo khung đang xem. Cảnh báo trên hình này theo dõi các vùng còn hiệu lực gần nhất.",
      mtfTitle: "Quy tắc đa khung",
      mtfMode: "Hình vẽ mới hiện ở",
      mtfAll: "Mọi khung",
      mtfSameLower: "Khung vẽ và khung nhỏ hơn",
      mtfSameOnly: "Chỉ khung đã vẽ",
      mtfDim: "Độ mờ ở khung nhỏ hơn",
      mtfBadge: "Nhãn khung ở khung nhỏ hơn",
      mtfSelected: "Hình đang chọn",
      mtfSelectHint: "Chọn hình để đổi khung của chúng.",
      mtfOrigin: "Vẽ ở khung",
      mtfIgnore: "Bỏ qua quy tắc này",
      mtfNote: "Áp dụng cho hình vẽ khi tính năng đang bật (hình cũ giữ nguyên trừ khi bạn đặt khung ở đây).",
      lyTitle: "Lớp hình vẽ",
      lyClean: "Chart sạch",
      lyCleanToggle: "Bật/tắt chart sạch",
      lyCleanOn: "Đã bật chart sạch",
      lyCleanOff: "Đã tắt chart sạch",
      lyCleanKeep: "Chart sạch vẫn giữ",
      lyCleanKeepAlerts: "hình có cảnh báo, và công cụ:",
      lyLayers: "Các lớp",
      lyActive: "Đang dùng",
      lyVisible: "Hiện",
      lyLocked: "Khoá",
      lyKeepClean: "Giữ khi sạch",
      lyMoveHere: "Chuyển hình chọn vào",
      lyAdd: "Thêm lớp",
      lyLayer: "Lớp",
      lyNote: "Hình mới vào lớp đang dùng. Hình vẽ trước khi bật tính năng nằm ở lớp Main.",
      stTitle: "Mẫu setup",
      stTime: "Giữ khoảng cách theo",
      stBars: "số nến",
      stClock: "thời gian thực",
      stPct: "% giá",
      stAbs: "điểm giá",
      stSave: "Lưu hình đang chọn",
      stName: "Tên",
      stSaveBtn: "Lưu",
      stSelectFirst: "Hãy chọn các hình của setup trước.",
      stList: "Setup đã lưu",
      stAtClick: "Đặt tại điểm click",
      stClickChart: "Click lên chart để đặt setup.",
      stAtLast: "Tại nến cuối",
      stEmpty: "Chưa lưu setup nào.",
      stImport: "Nhập JSON",
      stBadFile: "Không phải file setup.",
      palTitle: "Bảng màu",
      palApply: "Áp cho hình đang chọn",
      palApplyBtn: "Áp dụng",
      palDefault: "Mặc định",
      palDefaultSet: "Đã đặt màu vẽ mặc định",
      palAdd: "Thêm màu",
      palColor: "Màu",
      palAlsoFill: "Đổi cả màu nền",
      palKeys: "Tiền tố phím tắt",
      palSelectFirst: "Hãy chọn hình trước.",
      rpTitle: "Luyện tập với Replay",
      rpAutoFlag: "Đánh dấu Long/Short vẽ trong replay là luyện tập",
      rpHide: "Chỉ hiện kết quả khi lệnh đóng",
      rpActive: "Replay đang chạy — kết quả chỉ dùng các nến đang hiện.",
      rpInactive: "Bật Replay (thanh replay) để luyện tập.",
      rpSession: "Phiên luyện tập này",
      rpEmpty: "Chưa có lệnh luyện tập.",
      rpClear: "Xoá hình luyện tập của mã này",
      rpNote: "Lệnh luyện tập được tách khỏi lệnh thật trong nhật ký (bộ lọc: Luyện tập).",
      drPanelTitle: "Báo cáo Telegram hằng ngày",
      drTitle: "Báo cáo ngày",
      drTime: "Gửi lúc",
      drWeekdays: "chỉ ngày thường",
      dr_journal: "Lệnh đã đóng hôm nay",
      dr_open: "Lệnh đang mở",
      dr_prop: "Trạng thái quỹ prop",
      dr_alerts: "Cảnh báo hôm nay",
      dr_sessions: "Phiên tiếp theo",
      dr_screenshot: "Đính kèm ảnh chart",
      drAlerts: "Cảnh báo hôm nay",
      drNextSession: "Tiếp theo",
      drPreview: "Xem trước",
      drSendNow: "Gửi ngay",
      bgTitle: "Giá chạy nền (crypto)",
      bgInterval: "Kiểm tra mỗi (giây)",
      bgBare: "Coi cặp không có sàn là Binance",
      bgWatching: "Cảnh báo đang theo dõi",
      bgNone: "Không có cảnh báo nào trên mã Binance ngoài chart đang mở.",
      bgLastOk: "Lần kiểm tra cuối",
      bgNote: "Dùng API giá công khai của Binance qua launcher (không cần API key). Chỉ cảnh báo dạng đường/kênh với điều kiện cơ bản; forex, vàng, chỉ số và cổ phiếu vẫn cần mở chart.",
      addonsShort: "Mở rộng"
    });
    function tvChart() {
      try {
        const c = window.TradingViewApi && window.TradingViewApi.activeChart && window.TradingViewApi.activeChart();
        if (!c || c.hasModel && !c.hasModel()) return null;
        const model = c.chartModel();
        const series = model.mainSeries();
        const ts = model.timeScale();
        const ps = series.priceScale();
        const fv = series.firstValue();
        if (fv === null || fv === void 0 || ts.isEmpty?.()) return null;
        return { c, model, series, ts, ps, fv };
      } catch {
        return null;
      }
    }
    function resolutionSeconds(res) {
      const s = String(res || "").toUpperCase();
      const n = parseInt(s, 10) || 1;
      if (/^\d+$/.test(s)) return n * 60;
      if (s.endsWith("S")) return n;
      if (s.endsWith("H")) return n * 3600;
      if (s.endsWith("D")) return n * 86400;
      if (s.endsWith("W")) return n * 604800;
      if (s.endsWith("M")) return n * 2592e3;
      return 60;
    }
    function detectTicker() {
      const tv = tvChart();
      if (tv) {
        try {
          return tv.c.symbol();
        } catch {
        }
      }
      return state.ticker || "DEFAULT";
    }
    function timeAtIndex(tv, idx) {
      const t = tv.ts.indexToTimePoint(idx);
      return typeof t === "number" ? t : null;
    }
    function barTimeAt(tv, bars, i) {
      const v = bars.valueAt(i);
      if (v && Number.isFinite(v[0])) return v[0];
      return timeAtIndex(tv, i);
    }
    function barIndexAtOrBefore(tv, t) {
      const bars = tv.series.bars();
      let lo = bars.firstIndex();
      let hi = bars.lastIndex();
      if (lo == null || hi == null || hi < lo) return null;
      const tLo = barTimeAt(tv, bars, lo);
      if (tLo === null || t < tLo) return null;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        const tm = barTimeAt(tv, bars, mid);
        if (tm !== null && tm <= t) lo = mid;
        else hi = mid - 1;
      }
      return lo;
    }
    function clampTimeToBarIndex(tv, t) {
      const bars = tv.series.bars();
      const firstIdx = bars.firstIndex();
      const lastIdx = bars.lastIndex();
      const firstT = timeAtIndex(tv, firstIdx);
      const lastT = timeAtIndex(tv, lastIdx);
      const sec = resolutionSeconds(tv.c.resolution());
      if (firstT !== null && t < firstT) {
        return { clamped: true, idx: firstIdx - (firstT - t) / sec, firstIdx, lastIdx, firstT, lastT, sec };
      }
      if (lastT !== null && t >= lastT + sec) {
        return { clamped: true, idx: lastIdx + (t - lastT) / sec, firstIdx, lastIdx, firstT, lastT, sec };
      }
      if (lastT !== null && t >= lastT) {
        return { clamped: false, idx: lastIdx, t0: lastT, firstIdx, lastIdx, firstT, lastT, sec };
      }
      const idx = barIndexAtOrBefore(tv, t);
      if (idx === null) return null;
      const t0 = barTimeAt(tv, bars, idx);
      return { clamped: false, idx, t0, firstIdx, lastIdx, firstT, lastT, sec };
    }
    function timeToX(tv, t, subBar = false) {
      const info = clampTimeToBarIndex(tv, t);
      if (!info) return null;
      const spacing = tv.ts.barSpacing();
      if (info.clamped) {
        if (subBar) {
          if (info.firstT !== null && t < info.firstT) {
            return tv.ts.indexToCoordinate(info.firstIdx) + ((t - info.firstT) / info.sec - 0.5) * spacing;
          }
          return tv.ts.indexToCoordinate(info.lastIdx) + ((t - info.lastT) / info.sec - 0.5) * spacing;
        }
        if (info.firstT !== null && t < info.firstT) {
          return tv.ts.indexToCoordinate(info.firstIdx) - Math.ceil((info.firstT - t) / info.sec) * spacing;
        }
        return tv.ts.indexToCoordinate(info.lastIdx) + Math.floor((t - info.lastT) / info.sec) * spacing;
      }
      if (!subBar) {
        return tv.ts.indexToCoordinate(info.idx);
      }
      const t1 = info.idx < info.lastIdx ? timeAtIndex(tv, info.idx + 1) : info.t0 !== null ? info.t0 + info.sec : null;
      let frac = 0.5;
      if (info.t0 !== null && t1 !== null && t1 > info.t0) {
        frac = Math.max(0, Math.min(1, (t - info.t0) / (t1 - info.t0)));
      }
      return tv.ts.indexToCoordinate(info.idx) + (frac - 0.5) * spacing;
    }
    function xToTime(tv, x) {
      const fi = tv.ts.coordinateToFloatIndex(x);
      const shifted = fi + 0.5;
      const bars = tv.series.bars();
      const firstIdx = bars.firstIndex();
      const lastIdx = bars.lastIndex();
      const firstT = timeAtIndex(tv, firstIdx);
      const lastT = timeAtIndex(tv, lastIdx);
      const sec = resolutionSeconds(tv.c.resolution());
      if (lastT !== null && shifted >= lastIdx + 1) {
        return lastT + (shifted - lastIdx) * sec;
      }
      if (firstT !== null && shifted <= firstIdx) {
        return firstT - (firstIdx - shifted) * sec;
      }
      const idx = Math.floor(shifted);
      const frac = shifted - idx;
      const t0 = timeAtIndex(tv, idx);
      const t1 = idx < lastIdx ? timeAtIndex(tv, idx + 1) : t0 !== null ? t0 + sec : null;
      if (t0 !== null && t1 !== null) return t0 + frac * (t1 - t0);
      if (t0 !== null) return t0 + frac * sec;
      if (firstT !== null) return firstT + (shifted - firstIdx) * sec;
      return null;
    }
    function timeToBarIndex(tv, t) {
      if (!tv || t == null || !Number.isFinite(t)) return null;
      const info = clampTimeToBarIndex(tv, t);
      return info ? Math.round(info.idx) : null;
    }
    function barIndexToTime(tv, barIdx) {
      if (!tv || barIdx == null || !Number.isFinite(barIdx)) return null;
      const idx = Math.round(barIdx);
      const bars = tv.series.bars();
      const firstIdx = bars.firstIndex();
      const lastIdx = bars.lastIndex();
      const sec = resolutionSeconds(tv.c.resolution());
      if (idx < firstIdx) {
        const firstT = timeAtIndex(tv, firstIdx);
        return firstT !== null ? firstT - (firstIdx - idx) * sec : null;
      }
      if (idx > lastIdx) {
        const lastT = timeAtIndex(tv, lastIdx);
        return lastT !== null ? lastT + (idx - lastIdx) * sec : null;
      }
      return timeAtIndex(tv, idx);
    }
    let frameTv = null;
    let lastScreenCache = /* @__PURE__ */ new WeakMap();
    let childBarCache = /* @__PURE__ */ new WeakMap();
    function detectBarAnchor(bar, price) {
      if (!bar || !Number.isFinite(price)) return null;
      const o = bar[1];
      const h = bar[2];
      const l = bar[3];
      const c = bar[4];
      if (!Number.isFinite(o) || !Number.isFinite(h) || !Number.isFinite(l) || !Number.isFinite(c)) return null;
      const range = Math.max(h - l, Math.abs(h) * 1e-6, 1e-9);
      const eps = range * 0.01;
      const dh = Math.abs(price - h);
      const dl = Math.abs(price - l);
      if (price >= h - eps && dh <= dl) return "h";
      if (price <= l + eps && dl <= dh) return "l";
      const dOpen = Math.abs(price - o);
      const dClose = Math.abs(price - c);
      if (dOpen <= eps && dOpen <= dClose) return "o";
      if (dClose <= eps) return "c";
      return null;
    }
    function samePrice(a, b) {
      return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(1e-9, Math.abs(b) * 1e-7);
    }
    function resolveChildBarIndex(tv, pt, info) {
      const cacheKey = `${info.sec}|${pt.time}|${pt.price}|${pt.tf}|${pt.anchor || ""}|${info.firstIdx}|${info.lastIdx}|${info.lastT}`;
      const cached = childBarCache.get(pt);
      if (cached && cached.key === cacheKey) return cached.idx;
      const exact = findExactChildBar(tv, pt, info);
      if (exact !== null) {
        childBarCache.set(pt, { key: cacheKey, idx: exact });
        return exact;
      }
      let startIdx = info.idx;
      const tStart = timeAtIndex(tv, startIdx);
      if (tStart !== null && tStart < pt.time) startIdx += 1;
      const endTime = pt.time + pt.tf;
      let endIdx = startIdx - 1;
      for (let i = startIdx; i <= info.lastIdx; i++) {
        const t = timeAtIndex(tv, i);
        if (t === null || t >= endTime) break;
        endIdx = i;
      }
      let bestIdx = info.idx;
      if (endIdx >= startIdx) {
        const bars = tv.series.bars();
        if (pt.anchor === "o") {
          bestIdx = startIdx;
        } else if (pt.anchor === "c") {
          bestIdx = endIdx;
        } else if (pt.anchor === "h") {
          bestIdx = startIdx;
          let maxH = -Infinity;
          for (let i = startIdx; i <= endIdx; i++) {
            const bar = bars.valueAt(i);
            if (bar && Number.isFinite(bar[2]) && bar[2] > maxH) {
              maxH = bar[2];
              bestIdx = i;
            }
          }
        } else if (pt.anchor === "l") {
          bestIdx = startIdx;
          let minL = Infinity;
          for (let i = startIdx; i <= endIdx; i++) {
            const bar = bars.valueAt(i);
            if (bar && Number.isFinite(bar[3]) && bar[3] < minL) {
              minL = bar[3];
              bestIdx = i;
            }
          }
        } else {
          bestIdx = startIdx;
          let bestRangeDist = Infinity;
          let bestOhlcDist = Infinity;
          for (let i = startIdx; i <= endIdx; i++) {
            const bar = bars.valueAt(i);
            if (!bar) continue;
            const o = bar[1];
            const h = bar[2];
            const l = bar[3];
            const c = bar[4];
            if (!Number.isFinite(h) || !Number.isFinite(l)) continue;
            const rangeDist = pt.price > h ? pt.price - h : pt.price < l ? l - pt.price : 0;
            const ohlcDist = Math.min(
              Math.abs(pt.price - o),
              Math.abs(pt.price - h),
              Math.abs(pt.price - l),
              Math.abs(pt.price - c)
            );
            if (rangeDist < bestRangeDist || rangeDist === bestRangeDist && ohlcDist < bestOhlcDist) {
              bestRangeDist = rangeDist;
              bestOhlcDist = ohlcDist;
              bestIdx = i;
            }
          }
        }
      }
      childBarCache.set(pt, { key: cacheKey, idx: bestIdx });
      return bestIdx;
    }
    function findExactChildBar(tv, pt, info) {
      if (!pt.anchor || !Number.isFinite(pt.price)) return null;
      const field = { o: 1, h: 2, l: 3, c: 4 }[pt.anchor];
      if (!field) return null;
      const bars = tv.series.bars();
      const scan = (from, to) => {
        const i0 = barIndexAtOrBefore(tv, from);
        let start = i0 === null ? info.firstIdx : i0;
        const t0 = barTimeAt(tv, bars, start);
        if (t0 !== null && t0 < from) start += 1;
        const hits = [];
        for (let i = start; i <= info.lastIdx; i++) {
          const t = barTimeAt(tv, bars, i);
          if (t === null || t >= to) break;
          const bar = bars.valueAt(i);
          if (bar && samePrice(bar[field], pt.price)) hits.push({ i, t });
        }
        return hits;
      };
      const inBar = scan(pt.time, pt.time + pt.tf);
      const pick = (hits) => {
        if (!hits.length) return null;
        return pt.anchor === "c" ? hits[hits.length - 1].i : hits[0].i;
      };
      if (inBar.length) return pick(inBar);
      const around = scan(pt.time - pt.tf / 2, pt.time + pt.tf * 1.5);
      if (!around.length) return null;
      around.sort((a, b) => Math.abs(a.t - pt.time) - Math.abs(b.t - pt.time));
      return around[0].i;
    }
    function resolveParentBarIndex(tv, pt, info) {
      const bars = tv.series.bars();
      const idx = info.idx;
      const f = { o: 1, h: 2, l: 3, c: 4 }[pt.anchor || ""];
      if (!f || !Number.isFinite(pt.price) || idx >= info.lastIdx) return idx;
      const next = barTimeAt(tv, bars, idx + 1);
      if (next === null || next - pt.time > Math.min(info.sec / 2, 12 * 3600)) return idx;
      const cur = bars.valueAt(idx);
      const nxt = bars.valueAt(idx + 1);
      if (cur && samePrice(cur[f], pt.price)) return idx;
      if (nxt && samePrice(nxt[f], pt.price)) return idx + 1;
      return idx;
    }
    function toChartPt(sx, sy, opts) {
      const tv = frameTv || tvChart();
      if (!tv) return { time: null, price: null };
      const price = tv.ps.coordinateToPrice(sy, tv.fv);
      if (opts && opts.subBar) {
        return { time: xToTime(tv, sx), price };
      }
      const idx = Math.round(tv.ts.coordinateToFloatIndex(sx));
      const barTime = barIndexToTime(tv, idx);
      const sec = resolutionSeconds(tv.c.resolution());
      const pt = { time: barTime, price, tf: sec };
      const bar = tv.series.bars().valueAt(idx);
      if (bar) {
        const anchor = detectBarAnchor(bar, price);
        if (anchor) pt.anchor = anchor;
      }
      return pt;
    }
    function toScreenPt(pt, opts) {
      const tv = frameTv || tvChart();
      const subBar = Boolean(opts && typeof opts === "object" && opts.subBar);
      let res = "";
      if (tv) {
        try {
          res = String(tv.c.resolution());
        } catch {
        }
      }
      if (tv && pt.time != null && pt.price != null) {
        let x;
        if (!subBar && pt.tf) {
          const info = clampTimeToBarIndex(tv, pt.time);
          if (info && !info.clamped && info.sec < pt.tf) {
            x = tv.ts.indexToCoordinate(resolveChildBarIndex(tv, pt, info));
          } else if (info && !info.clamped && info.sec > pt.tf) {
            x = tv.ts.indexToCoordinate(resolveParentBarIndex(tv, pt, info));
          } else {
            x = timeToX(tv, pt.time, false);
          }
        } else {
          x = timeToX(tv, pt.time, subBar);
        }
        const y = tv.ps.priceToCoordinate(pt.price, tv.fv);
        if (Number.isFinite(x) && Number.isFinite(y)) {
          const p = { x, y, res };
          lastScreenCache.set(pt, p);
          return { x, y };
        }
      }
      const last = lastScreenCache.get(pt);
      if (last && (!res || last.res === res)) return { x: last.x, y: last.y };
      return { x: -99999, y: -99999 };
    }
    function toShapeScreenPts(shape) {
      const subBar = Boolean(shape && (shape.tool === "brush" || shape.tool === "highlighter"));
      return subBar ? shape.pts.map((pt) => toScreenPt(pt, { subBar: true })) : shape.pts.map(toScreenPt);
    }
    function magnetPoint(sx, sy) {
      const tv = frameTv || tvChart();
      if (!tv) return null;
      const idx = Math.round(tv.ts.coordinateToFloatIndex(sx));
      const bar = tv.series.bars().valueAt(idx);
      if (!bar) return null;
      const bx = tv.ts.indexToCoordinate(idx);
      if (!Number.isFinite(bx)) return null;
      const ys = [bar[1], bar[2], bar[3], bar[4]].map((p) => tv.ps.priceToCoordinate(p, tv.fv)).filter((y) => Number.isFinite(y));
      if (!ys.length) return null;
      const yHigh = Math.min(...ys);
      const yLow = Math.max(...ys);
      if (sy <= yHigh) return { x: bx, y: yHigh };
      if (sy >= yLow) return { x: bx, y: yLow };
      let bestY = ys[0];
      let bestDy = Math.abs(ys[0] - sy);
      for (let i = 1; i < ys.length; i++) {
        const dy = Math.abs(ys[i] - sy);
        if (dy < bestDy) {
          bestDy = dy;
          bestY = ys[i];
        }
      }
      return { x: bx, y: bestY };
    }
    function migrateLegacyShapes() {
      const tv = tvChart();
      if (!tv) return false;
      let changed = false;
      for (const key of Object.keys(state.db)) {
        const arr = state.db[key];
        if (!Array.isArray(arr)) continue;
        for (const s of arr) {
          if (!s || !Array.isArray(s.pts)) continue;
          for (const pt of s.pts) {
            if (pt.time === void 0 && pt.x !== void 0) {
              pt.time = xToTime(tv, pt.x);
              if (pt.price == null) pt.price = tv.ps.coordinateToPrice((pt.yNorm || 0.5) * tv.ps.height(), tv.fv);
              delete pt.x;
              delete pt.yNorm;
              changed = true;
            }
          }
        }
      }
      const sym = detectTicker();
      for (const legacyKey of ["LIVE", "DEFAULT"]) {
        if (legacyKey !== sym && Array.isArray(state.db[legacyKey]) && state.db[legacyKey].length) {
          if (!Array.isArray(state.db[sym])) state.db[sym] = [];
          state.db[sym] = state.db[sym].concat(state.db[legacyKey]);
          delete state.db[legacyKey];
          changed = true;
        }
      }
      if (changed) saveDb();
      return true;
    }
    function mapTvApiNameToTool(name) {
      const n = String(name || "").toLowerCase();
      if (n.includes("elliott_impulse")) return "elliott12345";
      if (n.includes("elliott_correction")) return "elliottabc";
      if (n.includes("elliott_triangle")) return "elliottabcde";
      if (n.includes("elliott_double")) return "elliottwxy";
      if (n.includes("elliott_triple")) return "elliottwxyxz";
      if (n.includes("info_line")) return "infoline";
      if (n.includes("trend_angle")) return "trendangle";
      if (n.includes("horizontal_ray") || n.includes("horz_ray")) return "hray";
      if (n.includes("horizontal_line") || n.includes("horz_line")) return "hline";
      if (n.includes("vertical_line") || n.includes("vert_line")) return "vline";
      if (n.includes("cross_line")) return "cross";
      if (n.includes("extended")) return "ext";
      if (n.includes("ray")) return "ray";
      if (n.includes("trend_line")) return "trend";
      if (n.includes("flat")) return "flatchannel";
      if (n.includes("disjoint")) return "disjointchannel";
      if (n.includes("regression")) return "regression";
      if (n.includes("parallel_channel")) return "channel";
      if (n.includes("schiff_pitchfork_2") || n.includes("modified_schiff")) return "modschiff";
      if (n.includes("inside_pitchfork")) return "inside";
      if (n.includes("schiff")) return "schiff";
      if (n.includes("pitchfork")) return "pitchfork";
      if (n.includes("fib_trend_ext") || n.includes("fib_extension")) return "fibext";
      if (n.includes("fib_channel")) return "fibchannel";
      if (n.includes("fib_speed_resist_fan") || n.includes("fib_speed_resistance_fan")) return "fibfan";
      if (n.includes("fib_speed_resist_arcs") || n.includes("fib_speed_resistance_arcs")) return "fibarcs";
      if (n.includes("fib_circles")) return "fibcircles";
      if (n.includes("pitchfan")) return "pitchfan";
      if (n.includes("sine")) return "sineline";
      if (n.includes("time_cycles")) return "timecycles";
      if (n.includes("trend_based_fib_time") || n.includes("fib_time_ext")) return "fibtimeext";
      if (n.includes("fib_spiral")) return "fibspiral";
      if (n.includes("fib_wedge")) return "fibwedge";
      if (n.includes("fib_time")) return "fibtime";
      if (n.includes("fib")) return "fibo";
      if (n.includes("gannbox_fan") || n.includes("gann_fan")) return "gannfan";
      if (n.includes("gann")) return "gannbox";
      if (n.includes("cyclic")) return "cyclic";
      if (n.includes("xabcd") || n.includes("5points_pattern")) return "xabcd";
      if (n.includes("cypher")) return "cypher";
      if (n.includes("abcd")) return "abcd";
      if (n.includes("head_and_shoulders")) return "headshoulders";
      if (n.includes("three_drives")) return "threedrives";
      if (n.includes("sector")) return "sector";
      if (n.includes("anchored_vwap")) return "anchoredvwap";
      if (n.includes("bars_pattern")) return "barspattern";
      if (n.includes("ghost_feed")) return "ghostfeed";
      if (n.includes("pattern") || n.includes("elliott")) return "pattern";
      if (n.includes("long_position") || n.includes("risk_reward_long")) return "long";
      if (n.includes("short_position") || n.includes("risk_reward_short")) return "short";
      if (n.includes("date_and_price")) return "datepricerange";
      if (n.includes("date_range")) return "daterange";
      if (n.includes("price_range")) return "measure";
      if (n.includes("highlighter")) return "highlighter";
      if (n.includes("brush")) return "brush";
      if (n.includes("arrow_up")) return "arrowup";
      if (n.includes("arrow_down")) return "arrowdown";
      if (n.includes("arrow")) return "arrow";
      if (n.includes("triangle")) return "triangle";
      if (n.includes("circle")) return "circle";
      if (n.includes("ellipse")) return "ellipse";
      if (n.includes("rectangle") || n.includes("rect")) return "box";
      if (n.includes("path") || n.includes("polyline") || n.includes("curve")) return "path";
      if (n.includes("price_label")) return "pricelabel";
      if (n.includes("price_note")) return "pricenote";
      if (n.includes("text_note")) return "textnote";
      if (n.includes("signpost")) return "signpost";
      if (n.includes("flag")) return "flag";
      if (n.includes("comment")) return "comment";
      if (n.includes("callout")) return "callout";
      if (n.includes("table")) return "table";
      if (n.includes("note")) return "note";
      if (n.includes("text")) return "text";
      return "trend";
    }
    function importFromTradingView(removeOriginals = false) {
      const tv = tvChart();
      if (!tv) return { imported: 0, skipped: 0 };
      const all = tv.c.getAllShapes ? tv.c.getAllShapes() : [];
      const shapes = getShapes();
      const existingTvIds = new Set(shapes.map((s) => s.tvNativeId).filter(Boolean));
      let imported = 0;
      let skipped = 0;
      const toRemove = [];
      for (const item of all) {
        if (existingTvIds.has(item.id)) {
          skipped++;
          if (removeOriginals) toRemove.push(item.id);
          continue;
        }
        try {
          const sh = tv.c.getShapeById(item.id);
          if (!sh) continue;
          const rawPts = sh.getPoints ? sh.getPoints() : [];
          if (!rawPts || !rawPts.length) continue;
          const props = sh.getProperties ? sh.getProperties() : {};
          const tool = mapTvApiNameToTool(item.name);
          const pts = rawPts.map((p) => ({
            time: p.time ?? p.timestamp ?? null,
            price: p.price ?? null
          }));
          if (pts.some((p) => p.time == null || p.price == null)) continue;
          const mapped = tvPropsToOverlayProps(props, tool) || {};
          let rrRatio = state.config.rrRatio;
          if ((tool === "long" || tool === "short") && typeof props.profitLevel === "number" && typeof props.stopLevel === "number" && props.stopLevel > 0) {
            rrRatio = Math.max(0.1, Number((props.profitLevel / props.stopLevel).toFixed(2)));
          }
          const baseShape = {
            id: Date.now() + Math.random(),
            tvNativeId: item.id,
            tool,
            color: state.config.color,
            fillColor: props.linecolor || props.color || state.config.fillColor,
            fillOpacity: state.config.fillOpacity,
            lineStyle: "solid",
            lineWidth: state.config.lineWidth,
            extendLeft: !!props.extendLeft,
            extendRight: !!props.extendRight,
            showMidline: props.showMidline !== false && props.middleLine !== false,
            showMidpoint: !!props.showMiddlePoint,
            leftEnd: props.leftEnd === 1 ? "arrow" : "normal",
            rightEnd: props.rightEnd === 1 ? "arrow" : "normal",
            text: props.text || "",
            textColor: "#d1d4dc",
            fontSize: 14,
            boldText: !!props.bold,
            italicText: !!props.italic,
            rrRatio,
            pts
          };
          shapes.push(Object.assign(baseShape, mapped));
          imported++;
          if (removeOriginals) toRemove.push(item.id);
        } catch {
        }
      }
      if (removeOriginals) {
        for (const id of toRemove) {
          try {
            tv.c.removeEntity(id);
          } catch {
          }
        }
      }
      if (imported > 0) {
        saveDb();
        refreshStatus();
        refreshPropBar();
        overlayLog("success", "IMPORT", `Imported ${imported} drawing(s) from TradingView (skipped ${skipped})`);
      }
      return { imported, skipped };
    }
    const overlay = document.createElement("canvas");
    overlay.id = "tv-draw-overlay";
    Object.assign(overlay.style, {
      position: "fixed",
      zIndex: "5",
      pointerEvents: "none",
      left: "0px",
      top: "0px"
    });
    document.body.appendChild(overlay);
    const ctx = overlay.getContext("2d");
    const axisOverlay = document.createElement("canvas");
    axisOverlay.id = "tv-draw-axis-overlay";
    Object.assign(axisOverlay.style, {
      position: "fixed",
      zIndex: "5",
      pointerEvents: "none",
      left: "0px",
      top: "0px"
    });
    document.body.appendChild(axisOverlay);
    const axisCtx = axisOverlay.getContext("2d");
    let chartPane = null;
    let axisPane = null;
    let chartRect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
    let axisRect = { left: 0, top: 0, width: 0, height: 0 };
    let lastOverlayBox = "";
    let lastAxisBox = "";
    let lastPaneScanAt = 0;
    function isMatchingAxisRect(r, paneRect) {
      return r.width >= 24 && r.width <= 180 && Math.abs(r.top - paneRect.top) <= 3 && Math.abs(r.height - paneRect.height) <= 3 && Math.abs(r.left - paneRect.right) <= 4;
    }
    function scanCanvases() {
      const tv = frameTv || tvChart();
      const canvases = document.querySelectorAll("canvas");
      let w = 0;
      let h = 0;
      if (tv) {
        try {
          w = tv.ts.width();
          h = tv.model.panes()[0].height();
        } catch {
        }
      }
      let best = null;
      let bestArea = 0;
      let bestRect = null;
      const rects = [];
      for (const c of canvases) {
        if (c === overlay || c === axisOverlay) continue;
        const r = c.getBoundingClientRect();
        rects.push([c, r]);
        if (!bestRect && w && h && Math.abs(r.width - w) < 2 && Math.abs(r.height - h) < 2) {
          best = c;
          bestRect = r;
        } else if (!bestRect && r.width > 250 && r.height > 180 && r.width * r.height > bestArea) {
          bestArea = r.width * r.height;
          best = c;
        }
      }
      chartPane = best;
      if (!best) return { paneRect: null, axRect: null };
      const paneRect = bestRect || best.getBoundingClientRect();
      let axCanvas = null;
      let axRect = null;
      for (const [c, r] of rects) {
        if (isMatchingAxisRect(r, paneRect)) {
          axCanvas = c;
          axRect = r;
          break;
        }
      }
      axisPane = axCanvas;
      return { paneRect, axRect };
    }
    function applyCanvasBox(el2, c, r, prevKey, dpr) {
      const key = `${r.left}|${r.top}|${r.width}|${r.height}|${dpr}`;
      if (key !== prevKey) {
        el2.style.left = `${r.left}px`;
        el2.style.top = `${r.top}px`;
        el2.style.width = `${r.width}px`;
        el2.style.height = `${r.height}px`;
        const targetW = Math.round(r.width * dpr);
        const targetH = Math.round(r.height * dpr);
        if (el2.width !== targetW || el2.height !== targetH) {
          el2.width = targetW;
          el2.height = targetH;
        }
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      return key;
    }
    function syncOverlayBounds() {
      let r = null;
      let ax = null;
      if (chartPane && chartPane.isConnected) {
        const cr = chartPane.getBoundingClientRect();
        if (cr.width > 100 && cr.height > 100) {
          r = cr;
          if (axisPane && axisPane.isConnected) {
            const ar = axisPane.getBoundingClientRect();
            if (isMatchingAxisRect(ar, r)) ax = ar;
            else axisPane = null;
          }
        } else {
          chartPane = null;
        }
      }
      if (!r || !axisPane && performance.now() - lastPaneScanAt > 500) {
        lastPaneScanAt = performance.now();
        const scanned = scanCanvases();
        r = scanned.paneRect;
        ax = scanned.axRect;
      }
      if (!r) return;
      chartRect = r;
      const dpr = window.devicePixelRatio || 1;
      lastOverlayBox = applyCanvasBox(overlay, ctx, r, lastOverlayBox, dpr);
      if (ax) {
        axisRect = ax;
        if (axisOverlay.style.display !== "block") axisOverlay.style.display = "block";
        lastAxisBox = applyCanvasBox(axisOverlay, axisCtx, ax, lastAxisBox, dpr);
      } else {
        axisRect = { left: r.right, top: r.top, width: 0, height: r.height };
        if (axisOverlay.style.display !== "none") axisOverlay.style.display = "none";
        lastAxisBox = "";
      }
    }
    function isInsideChart(clientX, clientY) {
      return clientX >= chartRect.left && clientX <= chartRect.right && clientY >= chartRect.top && clientY <= chartRect.bottom;
    }
    let symbolSpecCache = { key: "", spec: null };
    function getSymbolSpec() {
      const tv = typeof tvChart === "function" ? tvChart() : null;
      let info = null;
      let symbol = "";
      try {
        symbol = tv && tv.c && typeof tv.c.symbol === "function" ? String(tv.c.symbol() || "") : "";
        info = tv && tv.series && typeof tv.series.symbolInfo === "function" ? tv.series.symbolInfo() : null;
      } catch {
      }
      const key = symbol + "|" + (info ? `${info.minmov}/${info.pricescale}/${info.pointvalue}/${info.minmove2}` : "");
      if (symbolSpecCache.key === key && symbolSpecCache.spec) return symbolSpecCache.spec;
      const spec = buildSymbolSpec(symbol, info);
      symbolSpecCache = { key, spec };
      return spec;
    }
    function buildSymbolSpec(symbol, info) {
      const minmov = info && Number(info.minmov) > 0 ? Number(info.minmov) : 1;
      const pricescale = info && Number(info.pricescale) > 0 ? Number(info.pricescale) : 100;
      const pointValue = info && Number(info.pointvalue) > 0 ? Number(info.pointvalue) : 1;
      const type = String(info && info.type || "").toLowerCase();
      const name = String(symbol || info && (info.name || info.ticker) || "").toUpperCase();
      const bare = name.includes(":") ? name.split(":").pop() : name;
      let contract = 1;
      let unit = "";
      if (/^XAU/.test(bare)) {
        contract = 100;
        unit = "oz";
      } else if (/^XAG/.test(bare)) {
        contract = 5e3;
        unit = "oz";
      } else if (type === "forex" || /^[A-Z]{6}$/.test(bare)) {
        contract = 1e5;
        unit = "";
      }
      return {
        symbol: bare || "",
        type,
        tickSize: minmov / pricescale,
        // > 0 when the symbol shows fractional pips (forex, gold): pip = tickSize * minmove2.
        minmove2: info && Number(info.minmove2) > 0 ? Number(info.minmove2) : 0,
        pointValue,
        contract,
        contractUnit: unit,
        currency: info && (info.currency_code || info.currency_id) || "",
        known: !!info
      };
    }
    function tickSizeFor(shape, spec) {
      const o = Number(shape.tickSizeOverride);
      return o > 0 ? o : spec && spec.tickSize > 0 ? spec.tickSize : 0.01;
    }
    function lotSizeFor(shape, spec) {
      const o = Number(shape.lotSize);
      if (shape.lotSizeMode === "manual" && o > 0) return o;
      return spec && spec.contract > 0 ? spec.contract : 1;
    }
    function computePositionStats(shape, spec, opts) {
      const entry = shape.pts && shape.pts[0] ? shape.pts[0].price : null;
      const stop = shape.pts && shape.pts[1] ? shape.pts[1].price : null;
      if (entry == null || stop == null) return null;
      const isLong = shape.tool !== "short";
      const rr = shape.rrRatio || 2;
      const dist = Math.abs(entry - stop);
      const target = isLong ? entry + dist * rr : entry - dist * rr;
      const tick = tickSizeFor(shape, spec);
      const pv = spec && spec.pointValue > 0 ? spec.pointValue : 1;
      const lot = lotSizeFor(shape, spec);
      const account = shape.accountSize ?? 1e3;
      const riskVal = shape.riskVal ?? 25;
      let riskMoney = (shape.riskType || "%") === "%" ? account * riskVal / 100 : riskVal;
      let riskCapped = false;
      if (!(opts && opts.noCap) && typeof featureHooks !== "undefined" && featureHooks.capRisk) {
        const cap = featureHooks.capRisk(riskMoney, shape);
        if (cap != null && cap < riskMoney) {
          riskMoney = cap;
          riskCapped = true;
        }
      }
      const leverage = shape.leverage ?? 1e4;
      const fee = Math.max(0, Number(shape.feePerLot) || 0);
      const perLotLoss = dist * pv * lot + fee;
      const qtyRisk = perLotLoss > 0 ? riskMoney / perLotLoss : 0;
      const qtyLvg = entry > 0 ? account * leverage / entry * pv / lot : Infinity;
      let qty = Math.min(qtyRisk, qtyLvg);
      const step = Number(shape.qtyStep) > 0 ? Number(shape.qtyStep) : lot > 1 ? 0.01 : 0;
      if (step > 0) qty = Math.floor(qty / step + 1e-9) * step;
      const lossAtStop = qty * (dist * pv * lot + fee);
      const profitAtTarget = qty * (dist * rr * pv * lot - fee);
      return {
        isLong,
        entry,
        stop,
        target,
        rr,
        dist,
        tick,
        stopTicks: Math.round(dist / tick),
        targetTicks: Math.round(dist * rr / tick),
        stopPct: entry ? dist / entry * 100 : 0,
        targetPct: entry ? dist * rr / entry * 100 : 0,
        lot,
        pointValue: pv,
        fee,
        account,
        riskMoney,
        riskCapped,
        leverage,
        qty,
        units: qty * lot,
        limitedByLeverage: qtyLvg < qtyRisk,
        lossAtStop,
        profitAtTarget,
        balanceAtStop: account - lossAtStop,
        balanceAtTarget: account + profitAtTarget,
        notional: qty * lot * entry * pv
      };
    }
    function formatQty(stats, spec) {
      if (!stats) return "";
      const lots = stats.qty;
      const digits = lots >= 100 ? 0 : lots >= 1 ? 2 : 3;
      if (stats.lot > 1) {
        const lotDigits = lots >= 100 ? 0 : 2;
        const unit = spec && spec.contractUnit ? ` (${Math.round(stats.units).toLocaleString()} ${spec.contractUnit})` : "";
        return `${lots.toFixed(lotDigits)} lot${unit}`;
      }
      return lots.toFixed(digits);
    }
    const DEFAULT_SESSIONS = [
      { key: "asia", name: "Asia", start: "20:00", end: "00:00", color: "#9c27b0", on: true },
      { key: "london", name: "London", start: "02:00", end: "05:00", color: "#2962ff", on: true },
      { key: "nyam", name: "NY AM", start: "07:00", end: "10:00", color: "#089981", on: true },
      { key: "londonclose", name: "London Close", start: "10:00", end: "12:00", color: "#ff9800", on: false },
      { key: "nypm", name: "NY PM", start: "13:30", end: "16:00", color: "#f23645", on: false }
    ];
    const SESSION_TIMEZONES = ["America/New_York", "Europe/London", "Asia/Tokyo", "Asia/Ho_Chi_Minh", "UTC"];
    const tzFormatters = /* @__PURE__ */ new Map();
    function tzParts(tSec, tz) {
      let f = tzFormatters.get(tz);
      if (!f) {
        try {
          f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" });
        } catch {
          f = new Intl.DateTimeFormat("en-CA", { timeZone: "UTC", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" });
        }
        tzFormatters.set(tz, f);
      }
      const o = {};
      for (const p of f.formatToParts(new Date(tSec * 1e3))) o[p.type] = p.value;
      const hour = Number(o.hour) % 24;
      return { date: `${o.year}-${o.month}-${o.day}`, minutes: hour * 60 + Number(o.minute), weekday: o.weekday };
    }
    function hhmmToMin(s) {
      const m = /^(\d{1,2}):?(\d{2})$/.exec(String(s || "").trim());
      if (!m) return null;
      return Number(m[1]) % 24 * 60 + Number(m[2]);
    }
    function prevDate(dateStr) {
      const d = /* @__PURE__ */ new Date(dateStr + "T12:00:00Z");
      d.setUTCDate(d.getUTCDate() - 1);
      return d.toISOString().slice(0, 10);
    }
    function computeSessionBoxes(bars, sessions, tz) {
      const active = (sessions || []).filter((s) => s && s.on !== false).map((s) => ({ ...s, s0: hhmmToMin(s.start), s1: hhmmToMin(s.end) })).filter((s) => s.s0 !== null && s.s1 !== null && s.s0 !== s.s1);
      if (!active.length || !bars.length) return [];
      const open = /* @__PURE__ */ new Map();
      const out = [];
      for (const bar of bars) {
        const { date, minutes } = tzParts(bar.t, tz);
        for (const s of active) {
          const wraps = s.s1 <= s.s0;
          let inside;
          let sessDate = date;
          if (!wraps) inside = minutes >= s.s0 && minutes < s.s1;
          else if (minutes >= s.s0) inside = true;
          else if (minutes < s.s1) {
            inside = true;
            sessDate = prevDate(date);
          } else inside = false;
          if (!inside) continue;
          const id = s.key + "|" + sessDate;
          let box = open.get(id);
          if (!box) {
            box = { key: s.key, name: s.name, color: s.color, date: sessDate, i0: bar.i, i1: bar.i, high: bar.h, low: bar.l, open: bar.o, close: bar.c };
            open.set(id, box);
            out.push(box);
          } else {
            box.i1 = bar.i;
            if (bar.h > box.high) box.high = bar.h;
            if (bar.l < box.low) box.low = bar.l;
            box.close = bar.c;
          }
        }
      }
      return out;
    }
    function computeAutoLevels(bars, tz, opts) {
      const o = Object.assign({ pd: true, pw: true, dayOpen: true, weekOpen: false }, opts || {});
      if (!bars.length) return [];
      const days = [];
      let cur = null;
      for (const bar of bars) {
        const { date, weekday } = tzParts(bar.t, tz);
        if (!cur || cur.date !== date) {
          cur = { date, weekday, i0: bar.i, i1: bar.i, high: bar.h, low: bar.l, open: bar.o };
          days.push(cur);
        } else {
          cur.i1 = bar.i;
          if (bar.h > cur.high) cur.high = bar.h;
          if (bar.l < cur.low) cur.low = bar.l;
        }
      }
      const out = [];
      const today = days[days.length - 1];
      const yday = days.length >= 2 ? days[days.length - 2] : null;
      if (o.pd && yday) {
        out.push({ key: "pdh", label: "PDH", price: yday.high, i0: yday.i0 });
        out.push({ key: "pdl", label: "PDL", price: yday.low, i0: yday.i0 });
      }
      if (o.dayOpen && today) out.push({ key: "do", label: "Day Open", price: today.open, i0: today.i0 });
      const WD = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
      const weeks = [];
      for (const d of days) {
        const back = WD[d.weekday] ?? 0;
        const ws = /* @__PURE__ */ new Date(d.date + "T12:00:00Z");
        ws.setUTCDate(ws.getUTCDate() - back);
        const wk = ws.toISOString().slice(0, 10);
        const w = weeks[weeks.length - 1];
        if (!w || w.key !== wk) {
          weeks.push({ key: wk, i0: d.i0, high: d.high, low: d.low, open: d.open });
        } else {
          if (d.high > w.high) w.high = d.high;
          if (d.low < w.low) w.low = d.low;
        }
      }
      if (o.pw && weeks.length >= 2) {
        const pw = weeks[weeks.length - 2];
        out.push({ key: "pwh", label: "PWH", price: pw.high, i0: pw.i0 });
        out.push({ key: "pwl", label: "PWL", price: pw.low, i0: pw.i0 });
      }
      if (o.weekOpen && weeks.length) out.push({ key: "wo", label: "Week Open", price: weeks[weeks.length - 1].open, i0: weeks[weeks.length - 1].i0 });
      return out;
    }
    function resolutionMinutes(res) {
      const s = String(res || "").toUpperCase();
      if (!s) return 0;
      if (/^\d+$/.test(s)) return Number(s);
      const n = parseInt(s, 10) || 1;
      if (s.endsWith("S")) return n / 60;
      if (s.endsWith("H")) return n * 60;
      if (s.endsWith("D")) return n * 1440;
      if (s.endsWith("W")) return n * 10080;
      if (s.endsWith("M")) return n * 43200;
      return 0;
    }
    function readBars(tv, from, to) {
      const out = [];
      try {
        const bars = tv.series.bars();
        const first = Math.max(from, bars.firstIndex());
        const last = Math.min(to, bars.lastIndex());
        for (let i = first; i <= last; i++) {
          const v = bars.valueAt(i);
          if (!v || typeof v[2] !== "number") continue;
          out.push({ i, t: v[0], o: v[1], h: v[2], l: v[3], c: v[4] });
        }
      } catch {
      }
      return out;
    }
    const sessionCalcCache = /* @__PURE__ */ new WeakMap();
    const sessionHitCache = /* @__PURE__ */ new WeakMap();
    function autoLevelOptions(shape, resMin) {
      const intraday = resMin === 0 || resMin < 1440;
      const belowWeekly = resMin === 0 || resMin < 10080;
      return {
        pd: intraday && shape.lvPd !== false,
        dayOpen: intraday && shape.lvDayOpen !== false,
        pw: belowWeekly && shape.lvPw !== false,
        weekOpen: belowWeekly && !!shape.lvWeekOpen
      };
    }
    function getSessionToolData(shape, tv, width) {
      const resMin = resolutionMinutes(typeof getCurrentResolution === "function" ? getCurrentResolution() : "");
      const tz = shape.sessTz || "America/New_York";
      let bars;
      try {
        bars = tv.series.bars();
      } catch {
        return [];
      }
      const lastIdx = bars.lastIndex();
      const firstIdx = bars.firstIndex();
      let first;
      let last;
      if (shape.tool === "autolevels") {
        const per = resMin > 0 ? Math.ceil(15 * 1440 / resMin) : 3e3;
        first = Math.max(firstIdx, lastIdx - Math.min(per, 2e4));
        last = lastIdx;
      } else {
        const pad = resMin > 0 ? Math.ceil(1440 / resMin) : 300;
        first = Math.floor(tv.ts.coordinateToFloatIndex(0)) - 2 - pad;
        last = Math.min(lastIdx, Math.ceil(tv.ts.coordinateToFloatIndex(width)) + 2);
        if (last - first > 8e3) first = last - 8e3;
      }
      const lastBar = bars.valueAt(lastIdx) || [];
      const opts = shape.tool === "autolevels" ? autoLevelOptions(shape, resMin) : null;
      const key = [first, last, lastBar[0], lastBar[2], lastBar[3], tz, resMin, JSON.stringify(shape.sessions || null), JSON.stringify(opts)].join("|");
      const cached = sessionCalcCache.get(shape);
      if (cached && cached.key === key) return cached.data;
      const rows = readBars(tv, first, last);
      const data = shape.tool === "autolevels" ? computeAutoLevels(rows, tz, opts) : computeSessionBoxes(rows, shape.sessions || DEFAULT_SESSIONS, tz);
      sessionCalcCache.set(shape, { key, data });
      return data;
    }
    function getAutoLevelsForAlerts(shape) {
      const c = sessionCalcCache.get(shape);
      return c && Array.isArray(c.data) ? c.data : [];
    }
    const pendingActions = /* @__PURE__ */ new Map();
    let actionSeq = 0;
    window.__nllActionResult = (r) => {
      if (!r || !r.reqId) return;
      const p = pendingActions.get(r.reqId);
      if (!p) return;
      pendingActions.delete(r.reqId);
      clearTimeout(p.timer);
      p.resolve({ ok: !!r.ok, message: String(r.message || "") });
    };
    function launcherActionsAvailable() {
      return typeof window.tvDrawAction === "function";
    }
    function runLauncherAction(payload, timeoutMs = 3e4) {
      if (!launcherActionsAvailable()) {
        return Promise.resolve({ ok: false, message: tr("launcherRequired") });
      }
      const reqId = `a${Date.now().toString(36)}${(actionSeq++).toString(36)}`;
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          pendingActions.delete(reqId);
          resolve({ ok: false, message: tr("actionTimeout") });
        }, timeoutMs);
        pendingActions.set(reqId, { resolve, timer });
        try {
          window.tvDrawAction(JSON.stringify(Object.assign({ req_id: reqId }, payload)));
        } catch (e) {
          clearTimeout(timer);
          pendingActions.delete(reqId);
          resolve({ ok: false, message: String(e && e.message ? e.message : e) });
        }
      });
    }
    function telegramTarget() {
      const token = String(state.config.telegramToken || "").trim();
      const chat = String(state.config.telegramChatId || "").trim();
      return token && chat ? { token, chat } : null;
    }
    function sendTelegramText(text) {
      const t = telegramTarget();
      if (!t) return Promise.resolve({ ok: false, message: tr("telegramNotSet") });
      return runLauncherAction({ action: "telegram", telegram: t, text });
    }
    let noticeWrap = null;
    function showNotice(text, ok = true) {
      if (!noticeWrap) {
        noticeWrap = document.createElement("div");
        noticeWrap.className = "tvd-alert-toast-wrap";
        noticeWrap.style.bottom = "auto";
        noticeWrap.style.top = "64px";
        document.body.appendChild(noticeWrap);
      }
      const card = document.createElement("div");
      card.className = "tvd-alert-toast";
      card.style.borderLeft = `3px solid ${ok ? "#089981" : "#f23645"}`;
      const body = document.createElement("div");
      body.className = "tvd-alert-toast-msg";
      body.textContent = text;
      card.appendChild(body);
      noticeWrap.appendChild(card);
      setTimeout(() => {
        if (card.parentNode) card.remove();
      }, ok ? 5e3 : 9e3);
    }
    function pad2(n) {
      return String(n).padStart(2, "0");
    }
    function journalPositionShape() {
      const shapes = typeof getShapes === "function" ? getShapes() : [];
      const sel = typeof getSelectedShape === "function" ? getSelectedShape() : null;
      if (sel && (sel.tool === "long" || sel.tool === "short")) return sel;
      for (let i = shapes.length - 1; i >= 0; i--) {
        if (shapes[i].tool === "long" || shapes[i].tool === "short") return shapes[i];
      }
      return null;
    }
    function buildJournalNote(now) {
      const symbol = state.ticker || "";
      const res = typeof getCurrentResolution === "function" ? getCurrentResolution() : "";
      const when = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
      const lines = [`# ${symbol} ${res}`.trim(), "", `- ${tr("journalTime")}: ${when}`];
      const capLines = [`${symbol} ${res} · ${when}`];
      const pos = journalPositionShape();
      if (pos) {
        const spec = getSymbolSpec();
        const st = computePositionStats(pos, spec);
        if (st) {
          const d = Math.max(0, Math.min(8, Math.round(-Math.log10(st.tick))));
          const side = st.isLong ? "LONG" : "SHORT";
          lines.push(
            `- ${tr("journalSide")}: ${side}`,
            `- Entry: ${st.entry.toFixed(d)}`,
            `- Stop: ${st.stop.toFixed(d)}`,
            `- Target: ${st.target.toFixed(d)}`,
            `- R/R: ${st.rr.toFixed(2)}`,
            `- ${tr("positionSizeLabel")}: ${formatQty(st, spec)}`,
            `- ${tr("riskLabel")}: ${st.lossAtStop.toFixed(2)} · ${tr("rewardLabel")}: ${st.profitAtTarget.toFixed(2)}`
          );
          capLines.push(`${side} @ ${st.entry.toFixed(d)} · SL ${st.stop.toFixed(d)} · TP ${st.target.toFixed(d)} · R/R ${st.rr.toFixed(2)} · ${formatQty(st, spec)}`);
        }
      }
      lines.push("", `## ${tr("journalNotes")}`, "");
      return { markdown: lines.join("\n"), caption: capLines.join("\n"), when };
    }
    function journalClip() {
      const el2 = document.querySelector(".layout__area--center") || document.querySelector(".chart-container");
      if (!el2) return null;
      const r = el2.getBoundingClientRect();
      if (r.width < 50 || r.height < 50) return null;
      return { x: Math.max(0, r.left + window.scrollX), y: Math.max(0, r.top + window.scrollY), width: r.width, height: r.height };
    }
    async function takeJournalSnapshot() {
      const now = /* @__PURE__ */ new Date();
      const note = buildJournalNote(now);
      const stem = `${note.when.replace(/:/g, "-")} ${state.ticker || "chart"} ${typeof getCurrentResolution === "function" ? getCurrentResolution() : ""}`.trim();
      const t = state.config.journalToTelegram ? telegramTarget() : null;
      showNotice(tr("journalSaving"));
      const res = await runLauncherAction({
        action: "journal",
        clip: journalClip(),
        file_stem: stem,
        markdown: note.markdown,
        caption: note.caption,
        telegram: t
      }, 45e3);
      showNotice(res.ok ? `${tr("journalSaved")} ${res.message}` : res.message, res.ok);
      return res;
    }
    const FEATURES = Object.assign({}, window.__NLL_FEATURES__ || {});
    const featureListeners = [];
    function feat(key) {
      return FEATURES[key] === true;
    }
    function onFeaturesChanged(fn) {
      featureListeners.push(fn);
    }
    window.__nllSetFeatures = (next) => {
      const prev = Object.assign({}, FEATURES);
      for (const k of Object.keys(FEATURES)) delete FEATURES[k];
      Object.assign(FEATURES, next || {});
      for (const fn of featureListeners) {
        try {
          fn(prev, FEATURES);
        } catch (e) {
          overlayLog("error", "FEATURE", String(e && e.message ? e.message : e));
        }
      }
      refreshFeatureLauncher();
      if (typeof refreshFavBar === "function") refreshFavBar();
      if (!isToolEnabled(state.tool)) state.tool = "cursor";
      refreshStatus();
      logFeatureState("Add-ons updated");
    };
    function logFeatureState(prefix) {
      const on = Object.keys(FEATURES).filter((k) => FEATURES[k] === true);
      overlayLog("info", "ADDONS", `${prefix}: ${on.length ? on.join(", ") : "none"}`);
    }
    window.__nllRestoreDb = (db) => {
      if (!db || typeof db !== "object") return;
      pushHistory();
      state.db = db;
      state.selectedId = null;
      state.selectedIds.clear();
      saveDb();
      refreshStatus();
      refreshPropBar();
      if (typeof showNotice === "function") showNotice(tr("backupRestored"));
    };
    const FEATURE_TOOLS = { autofvg: "fvgOb" };
    function isToolEnabled(tid) {
      const k = FEATURE_TOOLS[tid];
      return !k || feat(k);
    }
    function featCfg(key, defaults) {
      if (!state.config.featureSettings || typeof state.config.featureSettings !== "object") state.config.featureSettings = {};
      const cur = state.config.featureSettings[key];
      const merged = Object.assign({}, defaults || {}, cur && typeof cur === "object" ? cur : {});
      state.config.featureSettings[key] = merged;
      return merged;
    }
    function saveFeatCfg() {
      if (typeof saveConfig === "function") saveConfig();
    }
    const shapeHiders = [];
    const shapeCreatedHooks = [];
    const frameHooks = [];
    const tickerHooks = [];
    const keyHooks = [];
    const featureHooks = {};
    const alphaHooks = [];
    function featureShapeAlpha(s) {
      let a = 1;
      for (const fn of alphaHooks) {
        try {
          a *= fn(s);
        } catch {
        }
      }
      return a;
    }
    function featureHidesShape(s, res) {
      for (const fn of shapeHiders) {
        try {
          if (fn(s, res)) return true;
        } catch {
        }
      }
      return false;
    }
    function onFeatureShapeCreated(s) {
      for (const fn of shapeCreatedHooks) {
        try {
          fn(s);
        } catch {
        }
      }
    }
    function runFeatureFrame(tv) {
      for (const fn of frameHooks) {
        try {
          fn(tv);
        } catch {
        }
      }
    }
    function onFeatureTickerChange(prev, next) {
      for (const fn of tickerHooks) {
        try {
          fn(prev, next);
        } catch {
        }
      }
    }
    function handleFeatureKeydown(e, combo) {
      for (const fn of keyHooks) {
        try {
          if (fn(e, combo)) return true;
        } catch {
        }
      }
      return false;
    }
    const FEATURE_PANELS = [];
    function registerFeaturePanel(key, id, labelKey, open) {
      FEATURE_PANELS.push({ key, id, labelKey, open });
    }
    const openPanels = /* @__PURE__ */ new Map();
    function openFloatingPanel(id, title, render, opts) {
      const o = Object.assign({ width: 420, live: 0 }, opts || {});
      let p = openPanels.get(id);
      if (p) {
        p.el.style.zIndex = String(nextPanelZ());
        p.refresh();
        return p;
      }
      const pos = featCfg("panelPos")[id] || { x: 80 + openPanels.size * 30, y: 90 + openPanels.size * 30 };
      const el2 = document.createElement("div");
      el2.className = "tvd-feature-panel";
      el2.style.cssText = `position:fixed;left:${pos.x}px;top:${pos.y}px;width:${o.width}px;max-height:70vh;display:flex;flex-direction:column;z-index:${nextPanelZ()};background:#1e222d;color:#d1d4dc;border:1px solid #363a45;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.45);font:12.5px ${UI_FONT_STACK};resize:both;overflow:hidden;min-width:260px;min-height:120px;`;
      const head = document.createElement("div");
      head.style.cssText = "display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid #2a2e39;cursor:move;user-select:none;font-weight:600;";
      const ttl = document.createElement("div");
      ttl.style.flex = "1";
      ttl.textContent = title;
      const x = document.createElement("button");
      x.className = "tvd-btn";
      x.textContent = "✕";
      x.title = tr("close");
      head.appendChild(ttl);
      head.appendChild(x);
      const body = document.createElement("div");
      body.style.cssText = "padding:10px;overflow:auto;flex:1;";
      el2.appendChild(head);
      el2.appendChild(body);
      document.body.appendChild(el2);
      let timer = null;
      const api = {
        el: el2,
        body,
        refresh() {
          const st = body.scrollTop;
          body.innerHTML = "";
          try {
            render(body, api);
          } catch (e) {
            body.textContent = String(e && e.message ? e.message : e);
          }
          body.scrollTop = st;
        },
        close() {
          if (timer) clearInterval(timer);
          el2.remove();
          openPanels.delete(id);
        }
      };
      x.onclick = () => api.close();
      el2.addEventListener("mousedown", () => {
        el2.style.zIndex = String(nextPanelZ());
      });
      head.addEventListener("mousedown", (e) => {
        if (e.target === x) return;
        const sx = e.clientX - el2.offsetLeft;
        const sy = e.clientY - el2.offsetTop;
        const move = (ev) => {
          el2.style.left = `${Math.max(0, Math.min(window.innerWidth - 80, ev.clientX - sx))}px`;
          el2.style.top = `${Math.max(0, Math.min(window.innerHeight - 40, ev.clientY - sy))}px`;
        };
        const up = () => {
          window.removeEventListener("mousemove", move, true);
          window.removeEventListener("mouseup", up, true);
          const pp = featCfg("panelPos");
          pp[id] = { x: el2.offsetLeft, y: el2.offsetTop };
          saveFeatCfg();
        };
        window.addEventListener("mousemove", move, true);
        window.addEventListener("mouseup", up, true);
        e.preventDefault();
      });
      el2.addEventListener("keydown", (e) => e.stopPropagation());
      if (o.live > 0) timer = setInterval(() => {
        if (!el2.contains(document.activeElement)) api.refresh();
      }, o.live);
      openPanels.set(id, api);
      api.refresh();
      return api;
    }
    let panelZ = 2147483e3;
    function nextPanelZ() {
      panelZ += 1;
      return panelZ;
    }
    function closePanelsForDisabledFeatures() {
      for (const p of FEATURE_PANELS) {
        if (!feat(p.key) && openPanels.has(p.id)) openPanels.get(p.id).close();
      }
    }
    onFeaturesChanged(() => closePanelsForDisabledFeatures());
    onFeaturesChanged((prev, next) => {
      if (next.rememberStyle === true && prev.rememberStyle !== true) {
        adoptDbToolPresets();
        storeToolPresets();
        scheduleSaveDb();
      }
    });
    function el(tag, css, text) {
      const n = document.createElement(tag);
      if (css) n.style.cssText = css;
      if (text != null) n.textContent = text;
      return n;
    }
    function btn(label, onClick, primary) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = primary ? "tvd-btn-pri" : "tvd-btn-sec";
      b.textContent = label;
      b.onclick = onClick;
      b.style.margin = "2px 4px 2px 0";
      return b;
    }
    function numInput(value, onChange, step, width) {
      const i = document.createElement("input");
      i.type = "number";
      i.className = "tvd-input";
      i.step = step || "any";
      i.value = value == null ? "" : String(value);
      i.style.width = `${width || 80}px`;
      i.onchange = () => {
        const v = parseFloat(i.value);
        onChange(Number.isFinite(v) ? v : null);
      };
      return i;
    }
    function textInput(value, onChange, width, placeholder) {
      const i = document.createElement("input");
      i.type = "text";
      i.className = "tvd-input";
      i.value = value == null ? "" : String(value);
      if (placeholder) i.placeholder = placeholder;
      i.style.width = `${width || 140}px`;
      i.onchange = () => onChange(i.value.trim());
      return i;
    }
    function checkInput(checked, onChange) {
      const c = document.createElement("input");
      c.type = "checkbox";
      c.className = "tvd-checkbox";
      c.checked = !!checked;
      c.onchange = () => onChange(c.checked);
      return c;
    }
    function selectInput(options, value, onChange) {
      const s = document.createElement("select");
      s.className = "tvd-input";
      for (const [v, label] of options) {
        const o = document.createElement("option");
        o.value = v;
        o.textContent = label;
        if (String(v) === String(value)) o.selected = true;
        s.appendChild(o);
      }
      s.onchange = () => onChange(s.value);
      return s;
    }
    function row(label, ...controls) {
      const r = el("div", "display:flex;align-items:center;gap:6px;margin:4px 0;flex-wrap:wrap;");
      if (label) r.appendChild(el("div", "min-width:150px;color:#b2b5be;", label));
      for (const c of controls) if (c) r.appendChild(c);
      return r;
    }
    function section(title) {
      return el("div", "margin:10px 0 4px;font-weight:600;color:#e0e3eb;border-top:1px solid #2a2e39;padding-top:8px;", title);
    }
    function table(headers, rows) {
      const t = el("table", "width:100%;border-collapse:collapse;font-size:12px;");
      const hr = el("tr");
      for (const h of headers) hr.appendChild(el("th", "text-align:left;color:#787b86;font-weight:600;padding:3px 4px;border-bottom:1px solid #2a2e39;white-space:nowrap;", h));
      t.appendChild(hr);
      for (const r of rows) {
        const tr_ = el("tr");
        for (const c of r) {
          const td = el("td", "padding:3px 4px;border-bottom:1px solid #22262f;white-space:nowrap;");
          if (c instanceof Node) td.appendChild(c);
          else td.textContent = c == null ? "" : String(c);
          tr_.appendChild(td);
        }
        t.appendChild(tr_);
      }
      return t;
    }
    function downloadText(name, text, mime) {
      const blob = new Blob([text], { type: mime || "text/plain" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        URL.revokeObjectURL(a.href);
        a.remove();
      }, 1e3);
    }
    function toCsv(rows) {
      const q = (v) => {
        const s = v == null ? "" : String(v);
        return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      return rows.map((r) => r.map(q).join(",")).join("\n");
    }
    let featureMenu = null;
    function refreshFeatureLauncher() {
      if (typeof pillPlusBtn === "undefined") return;
      const n = FEATURE_PANELS.filter((p) => feat(p.key)).length;
      const any = n > 0;
      pillPlusBtn.style.display = any ? "inline-flex" : "none";
      const cnt = pillPlusBtn.querySelector(".nll-addon-count");
      if (cnt) cnt.textContent = `${tr("addonsShort")} ${n}`;
      if (!any && featureMenu) {
        featureMenu.remove();
        featureMenu = null;
      }
    }
    function toggleFeatureMenu(anchor) {
      if (featureMenu) {
        featureMenu.remove();
        featureMenu = null;
        return;
      }
      featureMenu = el("div", `position:fixed;z-index:${nextPanelZ()};background:#1e222d;border:1px solid #363a45;border-radius:6px;padding:4px;box-shadow:0 6px 18px rgba(0,0,0,.4);font:12.5px ${UI_FONT_STACK};min-width:200px;`);
      const r = anchor.getBoundingClientRect();
      featureMenu.style.left = `${r.left}px`;
      featureMenu.style.top = `${r.bottom + 6}px`;
      for (const p of FEATURE_PANELS) {
        if (!feat(p.key)) continue;
        const it = el("div", "padding:6px 10px;border-radius:4px;cursor:pointer;color:#d1d4dc;", tr(p.labelKey));
        it.onmouseenter = () => {
          it.style.background = "#2a2e39";
        };
        it.onmouseleave = () => {
          it.style.background = "transparent";
        };
        it.onclick = () => {
          featureMenu.remove();
          featureMenu = null;
          p.open();
        };
        featureMenu.appendChild(it);
      }
      document.body.appendChild(featureMenu);
      setTimeout(() => {
        const off = (ev) => {
          if (featureMenu && !featureMenu.contains(ev.target) && ev.target !== anchor) {
            featureMenu.remove();
            featureMenu = null;
          }
          window.removeEventListener("mousedown", off, true);
        };
        window.addEventListener("mousedown", off, true);
      }, 0);
    }
    function fmtTime(tSec, withDate) {
      const d = new Date(tSec * 1e3);
      const p = (n) => String(n).padStart(2, "0");
      const hm = `${p(d.getHours())}:${p(d.getMinutes())}`;
      return withDate ? `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${hm}` : hm;
    }
    const QR_GF_EXP = new Uint8Array(512);
    const QR_GF_LOG = new Uint8Array(256);
    (() => {
      let x = 1;
      for (let i = 0; i < 255; i++) {
        QR_GF_EXP[i] = x;
        QR_GF_LOG[x] = i;
        x <<= 1;
        if (x & 256) x ^= 285;
      }
      for (let i = 255; i < 512; i++) QR_GF_EXP[i] = QR_GF_EXP[i - 255];
    })();
    function qrGfMul(a, b) {
      if (a === 0 || b === 0) return 0;
      return QR_GF_EXP[QR_GF_LOG[a] + QR_GF_LOG[b]];
    }
    function qrRsGenPoly(deg) {
      let poly = [1];
      for (let i = 0; i < deg; i++) {
        const next = new Array(poly.length + 1).fill(0);
        const factor = QR_GF_EXP[i];
        for (let j = 0; j < poly.length; j++) {
          next[j] ^= poly[j];
          next[j + 1] ^= qrGfMul(poly[j], factor);
        }
        poly = next;
      }
      return poly;
    }
    function qrRsCompute(data, ecLen) {
      const gen = qrRsGenPoly(ecLen);
      const res = new Uint8Array(data.length + ecLen);
      res.set(data, 0);
      for (let i = 0; i < data.length; i++) {
        const coef = res[i];
        if (coef !== 0) {
          for (let j = 0; j < gen.length; j++) {
            res[i + j] ^= qrGfMul(gen[j], coef);
          }
        }
      }
      return res.slice(data.length);
    }
    const QR_M_SPECS = [
      null,
      { ver: 1, dataBytes: 16, ecPerBlock: 10, blocks: [16], align: [] },
      { ver: 2, dataBytes: 28, ecPerBlock: 16, blocks: [28], align: [6, 18] },
      { ver: 3, dataBytes: 44, ecPerBlock: 26, blocks: [44], align: [6, 22] },
      { ver: 4, dataBytes: 64, ecPerBlock: 18, blocks: [32, 32], align: [6, 26] },
      { ver: 5, dataBytes: 86, ecPerBlock: 24, blocks: [43, 43], align: [6, 30] },
      { ver: 6, dataBytes: 108, ecPerBlock: 16, blocks: [27, 27, 27, 27], align: [6, 34] },
      { ver: 7, dataBytes: 124, ecPerBlock: 18, blocks: [31, 31, 31, 31], align: [6, 22, 38] }
    ];
    function qrFormatBits(mask) {
      const data = mask & 7;
      let rem = data << 10;
      const gen = 1335;
      for (let i = 14; i >= 10; i--) {
        if (rem & 1 << i) rem ^= gen << i - 10;
      }
      return (data << 10 | rem) ^ 21522;
    }
    function qrPenaltyScore(mat, n) {
      let score = 0;
      for (let r = 0; r < n; r++) {
        let run = 1;
        for (let c = 1; c < n; c++) {
          if (mat[r][c] === mat[r][c - 1]) {
            run++;
            if (run === 5) score += 3;
            else if (run > 5) score += 1;
          } else {
            run = 1;
          }
        }
      }
      for (let c = 0; c < n; c++) {
        let run = 1;
        for (let r = 1; r < n; r++) {
          if (mat[r][c] === mat[r - 1][c]) {
            run++;
            if (run === 5) score += 3;
            else if (run > 5) score += 1;
          } else {
            run = 1;
          }
        }
      }
      for (let r = 0; r < n - 1; r++) {
        for (let c = 0; c < n - 1; c++) {
          const v = mat[r][c];
          if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) score += 3;
        }
      }
      let dark = 0;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) if (mat[r][c]) dark++;
      }
      const pct = dark * 100 / (n * n);
      score += Math.floor(Math.abs(pct - 50) / 5) * 10;
      return score;
    }
    function encodeQrMatrix(text) {
      const bytes = new TextEncoder().encode(String(text || ""));
      let spec = null;
      for (let v = 1; v < QR_M_SPECS.length; v++) {
        if (bytes.length + 2 <= QR_M_SPECS[v].dataBytes) {
          spec = QR_M_SPECS[v];
          break;
        }
      }
      if (!spec) throw new Error("QR payload too long");
      const bits = [];
      const pushBits = (val, len) => {
        for (let i = len - 1; i >= 0; i--) bits.push(val >> i & 1);
      };
      pushBits(4, 4);
      pushBits(bytes.length, 8);
      for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);
      const maxBits = spec.dataBytes * 8;
      for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
      while (bits.length % 8 !== 0) bits.push(0);
      let padToggle = 0;
      while (bits.length < maxBits) {
        pushBits(padToggle ? 17 : 236, 8);
        padToggle ^= 1;
      }
      const dataCodewords = new Uint8Array(spec.dataBytes);
      for (let i = 0; i < spec.dataBytes; i++) {
        let b = 0;
        for (let j = 0; j < 8; j++) b = b << 1 | bits[i * 8 + j];
        dataCodewords[i] = b;
      }
      const dataBlocks = [];
      const ecBlocks = [];
      let offset = 0;
      for (const bLen of spec.blocks) {
        const slice = dataCodewords.slice(offset, offset + bLen);
        offset += bLen;
        dataBlocks.push(slice);
        ecBlocks.push(qrRsCompute(slice, spec.ecPerBlock));
      }
      const interleaved = [];
      const maxDataLen = Math.max(...spec.blocks);
      for (let i = 0; i < maxDataLen; i++) {
        for (const blk of dataBlocks) if (i < blk.length) interleaved.push(blk[i]);
      }
      for (let i = 0; i < spec.ecPerBlock; i++) {
        for (const blk of ecBlocks) interleaved.push(blk[i]);
      }
      const n = spec.ver * 4 + 17;
      const mat = Array.from({ length: n }, () => new Int8Array(n).fill(-1));
      const isFunc = Array.from({ length: n }, () => new Uint8Array(n));
      const setFunc = (r, c, v) => {
        if (r < 0 || r >= n || c < 0 || c >= n) return;
        mat[r][c] = v ? 1 : 0;
        isFunc[r][c] = 1;
      };
      const drawFinder = (r0, c0) => {
        for (let dr = -1; dr <= 7; dr++) {
          for (let dc = -1; dc <= 7; dc++) {
            const r = r0 + dr;
            const c = c0 + dc;
            if (r < 0 || r >= n || c < 0 || c >= n) continue;
            const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
            const dark = inBox && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
            setFunc(r, c, dark ? 1 : 0);
          }
        }
      };
      drawFinder(0, 0);
      drawFinder(0, n - 7);
      drawFinder(n - 7, 0);
      for (let i = 8; i < n - 8; i++) {
        setFunc(6, i, i % 2 === 0 ? 1 : 0);
        setFunc(i, 6, i % 2 === 0 ? 1 : 0);
      }
      if (spec.align.length >= 2) {
        for (const r of spec.align) {
          for (const c of spec.align) {
            if (isFunc[r][c]) continue;
            for (let dr = -2; dr <= 2; dr++) {
              for (let dc = -2; dc <= 2; dc++) {
                const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || dr === 0 && dc === 0;
                setFunc(r + dr, c + dc, dark ? 1 : 0);
              }
            }
          }
        }
      }
      setFunc(4 * spec.ver + 9, 8, 1);
      for (let i = 0; i <= 8; i++) {
        if (i !== 6) {
          if (!isFunc[8][i]) setFunc(8, i, 0);
          if (!isFunc[i][8]) setFunc(i, 8, 0);
        }
        if (i < 8) {
          if (!isFunc[8][n - 1 - i]) setFunc(8, n - 1 - i, 0);
          if (!isFunc[n - 1 - i][8]) setFunc(n - 1 - i, 8, 0);
        }
      }
      if (spec.ver >= 7) {
        let rem = spec.ver << 12;
        const gen = 7973;
        for (let i = 17; i >= 12; i--) {
          if (rem & 1 << i) rem ^= gen << i - 12;
        }
        const vbits = spec.ver << 12 | rem;
        for (let i = 0; i < 18; i++) {
          const bit = vbits >> i & 1;
          const a = Math.floor(i / 3);
          const b = n - 11 + i % 3;
          setFunc(a, b, bit);
          setFunc(b, a, bit);
        }
      }
      const totalBits = [];
      for (const cw of interleaved) {
        for (let b = 7; b >= 0; b--) totalBits.push(cw >> b & 1);
      }
      let bitIdx = 0;
      let dir = -1;
      for (let c = n - 1; c >= 1; c -= 2) {
        if (c === 6) c--;
        for (let step = 0; step < n; step++) {
          const r = dir === -1 ? n - 1 - step : step;
          for (let dx = 0; dx < 2; dx++) {
            const cc = c - dx;
            if (!isFunc[r][cc]) {
              mat[r][cc] = bitIdx < totalBits.length ? totalBits[bitIdx++] : 0;
            }
          }
        }
        dir = -dir;
      }
      let bestMask = 0;
      let bestScore = Infinity;
      let bestMat = null;
      for (let mask = 0; mask < 8; mask++) {
        const cand = mat.map((row2) => row2.slice());
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            if (isFunc[r][c]) continue;
            let inv = false;
            if (mask === 0) inv = (r + c) % 2 === 0;
            else if (mask === 1) inv = r % 2 === 0;
            else if (mask === 2) inv = c % 3 === 0;
            else if (mask === 3) inv = (r + c) % 3 === 0;
            else if (mask === 4) inv = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
            else if (mask === 5) inv = r * c % 2 + r * c % 3 === 0;
            else if (mask === 6) inv = (r * c % 2 + r * c % 3) % 2 === 0;
            else inv = ((r + c) % 2 + r * c % 3) % 2 === 0;
            if (inv) cand[r][c] ^= 1;
          }
        }
        const fbits = qrFormatBits(mask);
        for (let i = 0; i < 15; i++) {
          const bit = fbits >> i & 1;
          if (i < 6) cand[i][8] = bit;
          else if (i < 8) cand[i + 1][8] = bit;
          else cand[n - 15 + i][8] = bit;
          if (i < 8) cand[8][n - 1 - i] = bit;
          else if (i < 9) cand[8][15 - i] = bit;
          else cand[8][14 - i] = bit;
        }
        const sc = qrPenaltyScore(cand, n);
        if (sc < bestScore) {
          bestScore = sc;
          bestMask = mask;
          bestMat = cand;
        }
      }
      return bestMat;
    }
    function renderQrToCanvas(canvas, text, sizePx = 220) {
      const mat = encodeQrMatrix(text);
      const n = mat.length;
      const quiet = 4;
      const total = n + quiet * 2;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(sizePx * dpr);
      canvas.height = Math.round(sizePx * dpr);
      canvas.style.width = `${sizePx}px`;
      canvas.style.height = `${sizePx}px`;
      const ctx2 = canvas.getContext("2d");
      ctx2.fillStyle = "#ffffff";
      ctx2.fillRect(0, 0, canvas.width, canvas.height);
      ctx2.fillStyle = "#000000";
      const cell = canvas.width / total;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (mat[r][c]) {
            const x = Math.floor((c + quiet) * cell);
            const y = Math.floor((r + quiet) * cell);
            const w = Math.ceil((c + quiet + 1) * cell) - x;
            const h = Math.ceil((r + quiet + 1) * cell) - y;
            ctx2.fillRect(x, y, w, h);
          }
        }
      }
    }
    const DEFAULT_SYNC_SERVER = "https://nolinelimit-downloads.tv-draw-injector.workers.dev";
    function getSyncServer() {
      const custom = String(state.config && state.config.syncServerUrl || "").trim();
      return (/^https?:\/\//i.test(custom) ? custom : DEFAULT_SYNC_SERVER).replace(/\/+$/, "");
    }
    const SYNC_STORAGE_KEY = "tv_draw_sync_v1";
    const SYNC_CID_KEY = "tv_draw_sync_cid_v1";
    const SYNC_NICK_KEY = "tv_draw_sync_nick_v1";
    function getSyncClientId() {
      try {
        let cid = localStorage.getItem(SYNC_CID_KEY);
        if (!cid) {
          cid = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
          localStorage.setItem(SYNC_CID_KEY, cid);
        }
        return cid;
      } catch {
        return "cid_" + Math.random().toString(36).slice(2, 10);
      }
    }
    const syncClientId = getSyncClientId();
    function getSyncNickname() {
      try {
        return (localStorage.getItem(SYNC_NICK_KEY) || "").trim();
      } catch {
        return "";
      }
    }
    function setSyncNickname(name) {
      try {
        localStorage.setItem(SYNC_NICK_KEY, String(name || "").trim().slice(0, 24));
      } catch {
      }
    }
    function getSyncDeviceLabel() {
      const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
      if (typeof window !== "undefined" && window.__TV_DRAW_MOBILE__) {
        if (/android/i.test(ua)) return "Mobile · Android";
        if (/iphone|ipad|ipod/i.test(ua)) return "Mobile · iOS";
        return "Mobile";
      }
      if (/windows/i.test(ua)) return "Desktop · Windows";
      if (/macintosh|mac os/i.test(ua)) return "Desktop · macOS";
      if (/linux/i.test(ua)) return "Desktop · Linux";
      return "Desktop";
    }
    function getSyncClientLabel() {
      const nick = getSyncNickname();
      const dev = getSyncDeviceLabel();
      return nick ? `${nick} (${dev})` : dev;
    }
    function shortTicker(t) {
      const s = String(t || "").trim().toUpperCase();
      const idx = s.indexOf(":");
      return idx >= 0 ? s.slice(idx + 1) : s;
    }
    function sameTicker(a, b) {
      const sa = String(a || "").trim().toUpperCase();
      const sb = String(b || "").trim().toUpperCase();
      if (!sa || !sb) return false;
      return sa === sb || shortTicker(sa) === shortTicker(sb);
    }
    function switchToTicker(targetTicker) {
      if (!targetTicker || sameTicker(targetTicker, state.ticker)) return false;
      try {
        const c = window.TradingViewApi && window.TradingViewApi.activeChart && window.TradingViewApi.activeChart();
        if (c && typeof c.setSymbol === "function") {
          c.setSymbol(targetTicker);
          return true;
        }
      } catch {
      }
      return false;
    }
    let syncPollTimer = null;
    let syncPushTimer = null;
    let syncApplyingRemote = false;
    let onSyncStateChange = null;
    function loadSyncState() {
      try {
        const raw = JSON.parse(localStorage.getItem(SYNC_STORAGE_KEY) || "{}");
        return {
          active: !!raw.active,
          id: typeof raw.id === "string" ? raw.id : "",
          ticker: typeof raw.ticker === "string" ? raw.ticker : "",
          mode: raw.mode === "snapshot" ? "snapshot" : "live",
          version: Number(raw.version) || 0,
          updatedAt: Number(raw.updatedAt) || 0,
          url: typeof raw.url === "string" ? raw.url : "",
          hostToken: typeof raw.hostToken === "string" ? raw.hostToken : "",
          myRole: raw.myRole === "host" || raw.myRole === "edit" ? raw.myRole : "view",
          joinRole: raw.joinRole === "edit" ? "edit" : "view",
          shareScope: raw.shareScope === "session" ? "session" : "all",
          sessionBaseIds: Array.isArray(raw.sessionBaseIds) ? raw.sessionBaseIds : [],
          locked: !!raw.locked,
          peerConnected: !!raw.peerConnected,
          peers: Array.isArray(raw.peers) ? raw.peers : [],
          status: "idle",
          error: ""
        };
      } catch {
        return {
          active: false,
          id: "",
          ticker: "",
          mode: "live",
          version: 0,
          updatedAt: 0,
          url: "",
          hostToken: "",
          myRole: "view",
          joinRole: "view",
          shareScope: "all",
          sessionBaseIds: [],
          locked: false,
          peerConnected: false,
          peers: [],
          status: "idle",
          error: ""
        };
      }
    }
    const syncState = loadSyncState();
    function saveSyncState() {
      try {
        localStorage.setItem(
          SYNC_STORAGE_KEY,
          JSON.stringify({
            active: syncState.active,
            id: syncState.id,
            ticker: syncState.ticker,
            mode: syncState.mode,
            version: syncState.version,
            updatedAt: syncState.updatedAt,
            url: syncState.url,
            hostToken: syncState.hostToken,
            myRole: syncState.myRole,
            joinRole: syncState.joinRole,
            shareScope: syncState.shareScope,
            sessionBaseIds: Array.isArray(syncState.sessionBaseIds) ? syncState.sessionBaseIds : [],
            locked: !!syncState.locked,
            peerConnected: !!syncState.peerConnected,
            peers: Array.isArray(syncState.peers) ? syncState.peers : []
          })
        );
      } catch {
      }
      if (typeof onSyncStateChange === "function") onSyncStateChange();
    }
    function extractRoomId(raw) {
      const s = String(raw || "").trim();
      if (!s) return "";
      const mUrl = s.match(/\/sync\/([a-zA-Z0-9_-]{4,32})/);
      if (mUrl) return mUrl[1];
      const mQuery = s.match(/[?&]id=([a-zA-Z0-9_-]{4,32})/);
      if (mQuery) return mQuery[1];
      if (/^[a-zA-Z0-9_-]{4,32}$/.test(s)) return s;
      return "";
    }
    function stopSyncPolling() {
      if (syncPollTimer) {
        clearInterval(syncPollTimer);
        syncPollTimer = null;
      }
      if (syncPushTimer) {
        clearTimeout(syncPushTimer);
        syncPushTimer = null;
      }
    }
    function startSyncPolling() {
      stopSyncPolling();
      if (!syncState.active || syncState.mode !== "live" || !syncState.id) return;
      syncPollTimer = setInterval(() => {
        if (typeof document !== "undefined" && document.hidden) return;
        pollSyncRoom();
      }, 5e3);
    }
    if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden && syncState.active && syncState.mode === "live" && syncState.id) {
          pollSyncRoom();
        }
      });
    }
    function filterSessionShapes(shapes) {
      if (syncState.shareScope !== "session" || syncState.myRole !== "host") return shapes;
      const baseSet = new Set(Array.isArray(syncState.sessionBaseIds) ? syncState.sessionBaseIds : []);
      return (Array.isArray(shapes) ? shapes : []).filter((s) => s && !baseSet.has(s.id));
    }
    function mergeSessionShapes(targetTicker, remoteShapes) {
      if (syncState.shareScope !== "session" || syncState.myRole !== "host") return remoteShapes;
      const baseSet = new Set(Array.isArray(syncState.sessionBaseIds) ? syncState.sessionBaseIds : []);
      const localCur = Array.isArray(state.db[targetTicker]) ? state.db[targetTicker] : Array.isArray(state.db[state.ticker]) ? state.db[state.ticker] : [];
      const keptOld = localCur.filter((s) => s && baseSet.has(s.id));
      return [...keptOld, ...Array.isArray(remoteShapes) ? remoteShapes : []];
    }
    async function pollSyncRoom() {
      if (!syncState.active || syncState.mode !== "live" || !syncState.id) return;
      try {
        const res = await fetch(
          `${getSyncServer()}/sync/${encodeURIComponent(syncState.id)}?format=json&cid=${encodeURIComponent(syncClientId)}&clabel=${encodeURIComponent(getSyncClientLabel())}`,
          { cache: "no-store" }
        );
        if (res.status === 403) {
          const errData = await res.json().catch(() => ({}));
          stopSyncPolling();
          syncState.active = false;
          syncState.status = "error";
          syncState.error = errData.error || "Access denied";
          saveSyncState();
          return;
        }
        if (!res.ok) return;
        const data = await res.json();
        if (!data || !data.ok || !Array.isArray(data.shapes)) return;
        const peerNow = !!data.peerConnected;
        const peersNow = Array.isArray(data.peers) ? data.peers : syncState.peers;
        const myRoleNow = data.myRole || syncState.myRole;
        const joinRoleNow = data.joinRole === "edit" ? "edit" : "view";
        const lockedNow = !!data.locked;
        const metaChanged = JSON.stringify(peersNow) !== JSON.stringify(syncState.peers) || myRoleNow !== syncState.myRole || joinRoleNow !== syncState.joinRole || lockedNow !== syncState.locked;
        const remoteVer = Number(data.version) || 0;
        if (remoteVer > syncState.version) {
          syncApplyingRemote = true;
          try {
            if (typeof pushHistory === "function") pushHistory();
            const targetTicker = data.ticker || syncState.ticker || state.ticker;
            const mergedShapes = mergeSessionShapes(targetTicker, data.shapes);
            state.db[targetTicker] = mergedShapes;
            if (sameTicker(state.ticker, targetTicker) && state.ticker !== targetTicker) {
              state.db[state.ticker] = mergedShapes;
            }
            syncState.version = remoteVer;
            syncState.updatedAt = Number(data.updatedAt) || Date.now();
            syncState.peerConnected = peerNow || syncState.peerConnected;
            syncState.peers = peersNow;
            syncState.myRole = myRoleNow;
            syncState.joinRole = joinRoleNow;
            syncState.locked = lockedNow;
            syncState.status = "synced";
            syncState.error = "";
            saveDb();
            if (typeof refreshStatus === "function") refreshStatus();
            if (typeof refreshPropBar === "function") refreshPropBar();
            saveSyncState();
          } finally {
            syncApplyingRemote = false;
          }
        } else if (peerNow && !syncState.peerConnected || metaChanged) {
          if (peerNow) syncState.peerConnected = true;
          syncState.peers = peersNow;
          syncState.myRole = myRoleNow;
          syncState.joinRole = joinRoleNow;
          syncState.locked = lockedNow;
          saveSyncState();
        }
      } catch {
      }
    }
    async function createSyncShare(mode = "live", joinRole = "view", shareScope = "all") {
      syncState.status = "syncing";
      syncState.error = "";
      if (typeof onSyncStateChange === "function") onSyncStateChange();
      const scope = shareScope === "session" ? "session" : "all";
      const curShapes = getShapes();
      const baseIds = scope === "session" ? curShapes.map((s) => s && s.id).filter((id) => id !== void 0 && id !== null) : [];
      const initialShapes = scope === "session" ? [] : curShapes;
      try {
        const res = await fetch(`${getSyncServer()}/sync`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ticker: state.ticker,
            shapes: initialShapes,
            mode: mode === "snapshot" ? "snapshot" : "live",
            joinRole: joinRole === "edit" ? "edit" : "view",
            clientId: syncClientId,
            clientLabel: getSyncClientLabel()
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
        syncState.active = true;
        syncState.id = data.id;
        syncState.ticker = data.ticker;
        syncState.mode = data.mode;
        syncState.hostToken = data.hostToken || "";
        syncState.myRole = "host";
        syncState.joinRole = data.joinRole === "edit" ? "edit" : "view";
        syncState.shareScope = scope;
        syncState.sessionBaseIds = baseIds;
        syncState.locked = !!data.locked;
        syncState.version = Number(data.version) || 1;
        syncState.updatedAt = Number(data.updatedAt) || Date.now();
        syncState.url = data.url || `${getSyncServer()}/sync/${data.id}`;
        syncState.peerConnected = false;
        syncState.peers = Array.isArray(data.peers) ? data.peers : [];
        syncState.status = "synced";
        syncState.error = "";
        saveSyncState();
        overlayLog("success", "SYNC", `Created ${syncState.mode} room ${syncState.id} (${syncState.ticker}, role=${syncState.joinRole})`);
        if (syncState.mode === "live") startSyncPolling();
        else stopSyncPolling();
        return data;
      } catch (e) {
        syncState.status = "error";
        syncState.error = e && e.message ? e.message : String(e);
        overlayLog("error", "SYNC", `Create room failed: ${syncState.error}`);
        if (typeof onSyncStateChange === "function") onSyncStateChange();
        return null;
      }
    }
    async function joinSyncRoom(idOrUrl) {
      const id = extractRoomId(idOrUrl);
      if (!id) {
        syncState.status = "error";
        syncState.error = tr("qrInvalidRoom");
        if (typeof onSyncStateChange === "function") onSyncStateChange();
        return null;
      }
      syncState.status = "syncing";
      syncState.error = "";
      if (typeof onSyncStateChange === "function") onSyncStateChange();
      try {
        const res = await fetch(
          `${getSyncServer()}/sync/${encodeURIComponent(id)}?format=json&cid=${encodeURIComponent(syncClientId)}&clabel=${encodeURIComponent(getSyncClientLabel())}`,
          { cache: "no-store" }
        );
        const data = await res.json();
        if (!res.ok || !data.ok || !Array.isArray(data.shapes)) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }
        syncApplyingRemote = true;
        try {
          pushHistory();
          const targetTicker = data.ticker || state.ticker;
          state.db[targetTicker] = data.shapes;
          if (sameTicker(state.ticker, targetTicker) && state.ticker !== targetTicker) {
            state.db[state.ticker] = data.shapes;
          }
          syncState.active = data.mode === "live";
          syncState.id = data.id;
          syncState.ticker = targetTicker;
          syncState.mode = data.mode === "snapshot" ? "snapshot" : "live";
          syncState.hostToken = "";
          syncState.myRole = data.myRole || "view";
          syncState.joinRole = data.joinRole === "edit" ? "edit" : "view";
          syncState.shareScope = "all";
          syncState.sessionBaseIds = [];
          syncState.locked = !!data.locked;
          syncState.version = Number(data.version) || 1;
          syncState.updatedAt = Number(data.updatedAt) || Date.now();
          syncState.url = `${getSyncServer()}/sync/${data.id}`;
          syncState.peerConnected = data.mode === "live";
          syncState.peers = Array.isArray(data.peers) ? data.peers : [];
          syncState.status = "synced";
          syncState.error = "";
          saveDb();
          if (targetTicker && !sameTicker(targetTicker, state.ticker)) {
            switchToTicker(targetTicker);
          }
          if (typeof refreshStatus === "function") refreshStatus();
          if (typeof refreshPropBar === "function") refreshPropBar();
          saveSyncState();
          overlayLog("success", "SYNC", `Joined ${syncState.mode} room ${syncState.id} (${targetTicker}, ${data.shapes.length} shapes, role=${syncState.myRole})`);
          if (syncState.active) startSyncPolling();
          else stopSyncPolling();
          return data;
        } finally {
          syncApplyingRemote = false;
        }
      } catch (e) {
        syncState.status = "error";
        syncState.error = e && e.message ? e.message : String(e);
        overlayLog("error", "SYNC", `Join room ${id} failed: ${syncState.error}`);
        if (typeof onSyncStateChange === "function") onSyncStateChange();
        return null;
      }
    }
    async function manageSyncRoom(payload) {
      if (!syncState.id || !syncState.hostToken) return null;
      try {
        const res = await fetch(`${getSyncServer()}/sync/${encodeURIComponent(syncState.id)}/manage`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Host-Token": syncState.hostToken
          },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok || !data.ok) return null;
        syncState.joinRole = data.joinRole === "edit" ? "edit" : "view";
        syncState.locked = !!data.locked;
        if (Array.isArray(data.peers)) syncState.peers = data.peers;
        saveSyncState();
        return data;
      } catch {
        return null;
      }
    }
    function scheduleSyncPush() {
      if (syncApplyingRemote) return;
      if (!syncState.active || syncState.mode !== "live" || !syncState.id) return;
      if (syncState.myRole !== "host" && syncState.myRole !== "edit") return;
      if (!sameTicker(state.ticker, syncState.ticker)) return;
      if (syncPushTimer) clearTimeout(syncPushTimer);
      syncPushTimer = setTimeout(async () => {
        syncPushTimer = null;
        if (!syncState.active || syncState.mode !== "live" || !syncState.id) return;
        if (syncState.myRole !== "host" && syncState.myRole !== "edit") return;
        if (!sameTicker(state.ticker, syncState.ticker)) return;
        try {
          syncState.status = "syncing";
          if (typeof onSyncStateChange === "function") onSyncStateChange();
          const rawShapes = Array.isArray(state.db[state.ticker]) ? state.db[state.ticker] : Array.isArray(state.db[syncState.ticker]) ? state.db[syncState.ticker] : [];
          if (syncState.ticker !== state.ticker) state.db[syncState.ticker] = rawShapes;
          const shapesToPush = filterSessionShapes(rawShapes);
          const res = await fetch(`${getSyncServer()}/sync/${encodeURIComponent(syncState.id)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ticker: syncState.ticker,
              shapes: shapesToPush,
              mode: "live",
              clientId: syncClientId,
              clientLabel: getSyncClientLabel()
            })
          });
          const data = await res.json();
          if (res.ok && data.ok) {
            syncState.version = Math.max(syncState.version, Number(data.version) || syncState.version);
            syncState.updatedAt = Number(data.updatedAt) || Date.now();
            if (data.peerConnected) syncState.peerConnected = true;
            if (Array.isArray(data.peers)) syncState.peers = data.peers;
            if (data.myRole) syncState.myRole = data.myRole;
            syncState.status = "synced";
            syncState.error = "";
            saveSyncState();
          } else if (res.status === 403) {
            syncState.myRole = "view";
            syncState.status = "synced";
            saveSyncState();
          }
        } catch {
        }
      }, 1e3);
    }
    function stopSyncShare() {
      const prevId = syncState.id;
      stopSyncPolling();
      syncState.active = false;
      syncState.id = "";
      syncState.ticker = "";
      syncState.hostToken = "";
      syncState.myRole = "view";
      syncState.joinRole = "view";
      syncState.shareScope = "all";
      syncState.sessionBaseIds = [];
      syncState.locked = false;
      syncState.version = 0;
      syncState.updatedAt = 0;
      syncState.url = "";
      syncState.peerConnected = false;
      syncState.peers = [];
      syncState.status = "idle";
      syncState.error = "";
      saveSyncState();
      if (prevId) overlayLog("warn", "SYNC", `Left sync room ${prevId}`);
    }
    function backToSyncChart() {
      if (!syncState.ticker) return false;
      return switchToTicker(syncState.ticker);
    }
    if (syncState.active && syncState.mode === "live" && syncState.id) {
      startSyncPolling();
    }
    const styleEl = document.createElement("style");
    styleEl.id = "tv-draw-styles";
    styleEl.textContent = window.__TV_DRAW_CSS__ || "";
    document.head.appendChild(styleEl);
    function tvIcon(selectors, fallbackPaths, size = 18) {
      for (const sel of selectors) {
        const el2 = document.querySelector(sel);
        const svg = el2 ? el2.tagName === "svg" ? el2 : el2.querySelector("svg") : null;
        if (svg) {
          const clone = svg.cloneNode(true);
          clone.setAttribute("width", String(size));
          clone.setAttribute("height", String(size));
          clone.style.display = "block";
          return clone.outerHTML;
        }
      }
      return `<svg width="${size}" height="${size}" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">${fallbackPaths}</svg>`;
    }
    const ICONS = {
      logo: `<svg width="22" height="22" viewBox="0 0 28 28" fill="none"><defs><linearGradient id="nllg" x1="0" y1="0" x2="28" y2="28" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#3b82f6"/><stop offset="100%" stop-color="#1d4ed8"/></linearGradient></defs><rect x="2" y="2" width="24" height="24" rx="7" fill="url(#nllg)"/><path d="M7.5 19.5L11.5 11.5L16 16.5L20.5 8.5" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="7.5" cy="19.5" r="2.1" fill="#1d4ed8" stroke="#ffffff" stroke-width="1.3"/><circle cx="11.5" cy="11.5" r="2" fill="#1d4ed8" stroke="#ffffff" stroke-width="1.3"/><circle cx="16" cy="16.5" r="2" fill="#1d4ed8" stroke="#ffffff" stroke-width="1.3"/><circle cx="20.5" cy="8.5" r="2.1" fill="#1d4ed8" stroke="#ffffff" stroke-width="1.3"/></svg>`,
      drag: `<svg width="13" height="13" viewBox="0 0 28 28" fill="currentColor"><circle cx="11" cy="8" r="1.4"/><circle cx="17" cy="8" r="1.4"/><circle cx="11" cy="14" r="1.4"/><circle cx="17" cy="14" r="1.4"/><circle cx="11" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/></svg>`,
      template: `<svg width="18" height="18" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="5" y="5" width="7" height="7" rx="1"/><rect x="16" y="5" width="7" height="7" rx="1"/><rect x="5" y="16" width="7" height="7" rx="1"/><path d="M19.5 16v7M16 19.5h7"/></svg>`,
      pencil: `<svg width="17" height="17" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M17.5 6.5l4 4-11 11H6.5v-4l11-11z"/></svg>`,
      bucket: `<svg width="17" height="17" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M12 5l9 9-7 7-9-9 7-7z"/><path d="M22 18c0 2-1.5 3.5-1.5 3.5S19 20 19 18a1.5 1.5 0 013 0z"/></svg>`,
      textBtn: `<svg width="17" height="17" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M7 7h14M14 7v13M10 20h8"/></svg>`,
      lock: tvIcon(['[data-name="lock-all-drawings"] svg', '[aria-label*="Lock"] svg'], `<rect x="7" y="13" width="14" height="9" rx="1.5"/><path d="M10 13V9a4 4 0 018 0v4"/>`),
      undo: tvIcon(['[data-name="undo"] svg', '[aria-label*="Undo"] svg'], `<path d="M9 11H5V7"/><path d="M5 11a9 9 0 111.5 9.5"/>`),
      trash: tvIcon(['[data-name="remove-all-drawings"] svg', '[aria-label*="Remove"] svg'], `<polyline points="6 8 22 8"/><path d="M10 8V5h8v3"/><path d="M8 8l1 14h10l1-14"/>`),
      star: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><polygon points="12 2.5 14.9 8.6 21.5 9.5 16.7 14.1 17.9 20.7 12 17.5 6.1 20.7 7.3 14.1 2.5 9.5 9.1 8.6"/></svg>`,
      camera: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 6L10 4h4l1.5 2H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h3.5z"/><circle cx="12" cy="12.5" r="3.2"/></svg>`,
      settings: `<svg width="18" height="18" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.4"><polygon points="14,4 22.5,9 22.5,19 14,24 5.5,19 5.5,9"/><circle cx="14" cy="14" r="3.2"/></svg>`,
      clone: `<svg width="16" height="16" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="9" y="9" width="12" height="12" rx="1.5"/><path d="M7 19H6a1.5 1.5 0 01-1.5-1.5V6A1.5 1.5 0 016 4.5h11.5A1.5 1.5 0 0119 6v1"/></svg>`,
      more: `<svg width="17" height="17" viewBox="0 0 28 28" fill="currentColor"><circle cx="8" cy="14" r="1.4"/><circle cx="14" cy="14" r="1.4"/><circle cx="20" cy="14" r="1.4"/></svg>`,
      close: `<svg width="15" height="15" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="7" y1="7" x2="21" y2="21"/><line x1="21" y1="7" x2="7" y2="21"/></svg>`,
      layers: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/></svg>`,
      copy: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
      eyeOpen: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>`,
      eyeOff: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`,
      unlock: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.87-1"/></svg>`,
      tree: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>`,
      clock: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>`,
      arrowUp: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>`,
      arrowDown: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>`,
      alert: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5"/><path d="M5 3L2 6"/><path d="M22 6l-3-3"/></svg>`
    };
    function getToolIconSvg(toolId) {
      const map = {
        trend: [['[data-name*="TrendLine" i] svg', '[aria-label*="Trend line" i] svg', '[aria-label*="Trendline" i] svg'], `<line x1="8.4" y1="19.6" x2="19.6" y2="8.4"/><circle cx="7" cy="21" r="2"/><circle cx="21" cy="7" r="2"/>`],
        ray: [['[data-name*="LineToolRay" i] svg', '[aria-label="Ray" i] svg'], `<circle cx="7" cy="21" r="2"/><line x1="8.5" y1="19.5" x2="22" y2="6"/><circle cx="14.5" cy="13.5" r="2"/>`],
        infoline: [['[data-name*="InfoLine" i] svg', '[aria-label*="Info line" i] svg'], `<line x1="6.5" y1="19.5" x2="21.5" y2="8.5"/><circle cx="6.5" cy="19.5" r="1.8"/><circle cx="21.5" cy="8.5" r="1.8"/><rect x="11" y="6" width="6" height="4" rx="1"/>`],
        ext: [['[data-name*="Extended" i] svg', '[aria-label*="Extended line" i] svg'], `<line x1="4.5" y1="22.5" x2="23.5" y2="5.5"/><circle cx="10" cy="17.5" r="2"/><circle cx="18" cy="10.5" r="2"/>`],
        trendangle: [['[data-name*="TrendAngle" i] svg', '[aria-label*="Trend angle" i] svg'], `<line x1="7" y1="21" x2="23" y2="21"/><line x1="8.4" y1="19.6" x2="20" y2="8"/><circle cx="7" cy="21" r="2"/><circle cx="20" cy="8" r="2"/><path d="M14 21a7 7 0 00-2-5"/>`],
        hline: [['[data-name*="HorzLine" i] svg', '[aria-label*="Horizontal line" i] svg'], `<line x1="4" y1="14" x2="12" y2="14"/><line x1="16" y1="14" x2="24" y2="14"/><circle cx="14" cy="14" r="2"/>`],
        hray: [['[data-name*="HorzRay" i] svg', '[aria-label*="Horizontal ray" i] svg'], `<circle cx="7" cy="14" r="2"/><line x1="9" y1="14" x2="23.5" y2="14"/>`],
        vline: [['[data-name*="VertLine" i] svg', '[aria-label*="Vertical line" i] svg'], `<line x1="14" y1="4" x2="14" y2="12"/><line x1="14" y1="16" x2="14" y2="24"/><circle cx="14" cy="14" r="2"/>`],
        cross: [['[data-name*="CrossLine" i] svg', '[aria-label*="Crossline" i] svg'], `<line x1="4" y1="14" x2="12" y2="14"/><line x1="16" y1="14" x2="24" y2="14"/><line x1="14" y1="4" x2="14" y2="12"/><line x1="14" y1="16" x2="14" y2="24"/><circle cx="14" cy="14" r="2"/>`],
        channel: [['[data-name*="ParallelChannel" i] svg', '[aria-label*="Parallel channel" i] svg'], `<line x1="8" y1="16" x2="19" y2="6"/><line x1="9" y1="22" x2="20" y2="12"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="20.5" cy="5" r="1.8"/><circle cx="12.5" cy="19" r="1.8"/>`],
        flatchannel: [['[data-name*="FlatBottom" i] svg', '[aria-label*="Flat top" i] svg'], `<line x1="6" y1="9" x2="22" y2="13"/><line x1="6" y1="20" x2="22" y2="20"/><circle cx="6" cy="9" r="1.7"/><circle cx="22" cy="13" r="1.7"/><circle cx="14" cy="20" r="1.7"/>`],
        disjointchannel: [['[data-name*="DisjointAngle" i] svg', '[aria-label*="Disjoint channel" i] svg'], `<line x1="6" y1="10" x2="22" y2="6"/><line x1="6" y1="18" x2="22" y2="22"/><circle cx="6" cy="10" r="1.7"/><circle cx="22" cy="6" r="1.7"/><circle cx="14" cy="20" r="1.7"/>`],
        regression: [['[data-name*="RegressionTrend" i] svg', '[aria-label*="Regression trend" i] svg'], `<line x1="5" y1="14" x2="23" y2="7"/><line x1="5" y1="21" x2="23" y2="14"/><line x1="5" y1="17.5" x2="23" y2="10.5" stroke-dasharray="2 2"/>`],
        pitchfork: [['[data-name*="Pitchfork" i] svg', '[aria-label="Pitchfork" i] svg'], `<line x1="6" y1="22" x2="21" y2="7"/><line x1="10" y1="8" x2="20" y2="18"/><circle cx="6" cy="22" r="1.8"/><circle cx="11.5" cy="9.5" r="1.8"/><circle cx="18.5" cy="16.5" r="1.8"/>`],
        schiff: [['[data-name*="SchiffPitchfork" i] svg', '[aria-label="Schiff pitchfork" i] svg'], `<line x1="6" y1="15" x2="22" y2="7"/><line x1="11" y1="9" x2="20" y2="18"/><circle cx="6" cy="21" r="1.7"/><circle cx="11" cy="9" r="1.7"/><circle cx="20" cy="18" r="1.7"/>`],
        modschiff: [['[data-name*="SchiffPitchfork2" i] svg', '[aria-label*="Modified Schiff" i] svg'], `<line x1="8.5" y1="15" x2="22" y2="7"/><line x1="11" y1="9" x2="20" y2="18"/><circle cx="6" cy="21" r="1.7"/><circle cx="11" cy="9" r="1.7"/><circle cx="20" cy="18" r="1.7"/>`],
        inside: [['[data-name*="InsidePitchfork" i] svg', '[aria-label*="Inside pitchfork" i] svg'], `<line x1="8" y1="14" x2="22" y2="10"/><line x1="6" y1="9" x2="10" y2="19"/><circle cx="6" cy="9" r="1.7"/><circle cx="10" cy="19" r="1.7"/><circle cx="20" cy="10.5" r="1.7"/>`],
        fibo: [['[data-name*="FibRetracement" i] svg', '[aria-label*="Fib retracement" i] svg'], `<line x1="5" y1="7.5" x2="18.5" y2="7.5"/><line x1="22" y1="7.5" x2="23.5" y2="7.5"/><circle cx="20.2" cy="7.5" r="1.8"/><line x1="5" y1="12" x2="23.5" y2="12"/><line x1="5" y1="16.5" x2="23.5" y2="16.5"/><line x1="5" y1="21" x2="7.2" y2="21"/><line x1="10.8" y1="21" x2="23.5" y2="21"/><circle cx="9" cy="21" r="1.8"/>`],
        fibext: [['[data-name*="FibExtension" i] svg', '[aria-label*="Trend-based fib extension" i] svg'], `<polyline points="8.5 11.5 18.5 6.5 11.5 14"/><circle cx="7" cy="12.5" r="1.8"/><circle cx="20" cy="6" r="1.8"/><circle cx="10" cy="15" r="1.8"/><line x1="12" y1="15" x2="23.5" y2="15"/><line x1="6" y1="19" x2="23.5" y2="19"/><line x1="6" y1="23" x2="23.5" y2="23"/>`],
        fibchannel: [['[data-name*="FibChannel" i] svg', '[aria-label*="Fib channel" i] svg'], `<line x1="6" y1="18" x2="21" y2="8"/><line x1="6" y1="22" x2="21" y2="12"/><line x1="6" y1="13" x2="21" y2="4"/><circle cx="6" cy="18" r="1.6"/><circle cx="21" cy="8" r="1.6"/>`],
        fibfan: [['[data-name*="FibSpeedResistanceFan" i] svg', '[aria-label*="Fib speed resistance fan" i] svg'], `<rect x="6" y="7" width="16" height="14"/><line x1="6" y1="21" x2="22" y2="7"/><line x1="6" y1="21" x2="22" y2="13"/><line x1="6" y1="21" x2="14" y2="7"/>`],
        fibarcs: [['[data-name*="FibSpeedResistanceArcs" i] svg', '[aria-label*="Fib speed resistance arcs" i] svg'], `<line x1="6" y1="20" x2="18" y2="10"/><path d="M9 21a9 9 0 0112-8"/><path d="M12 21a6 6 0 018-5"/>`],
        fibcircles: [['[data-name*="FibCircles" i] svg', '[aria-label*="Fib circles" i] svg'], `<circle cx="14" cy="14" r="8"/><circle cx="14" cy="14" r="4.5"/><circle cx="14" cy="14" r="1.5"/>`],
        fibspiral: [['[data-name*="FibSpiral" i] svg', '[aria-label*="Fib spiral" i] svg'], `<path d="M14 14a2 2 0 012 2 4 4 0 01-4 4 6 6 0 01-6-6 8 8 0 018-8 10 10 0 0110 10"/>`],
        fibwedge: [['[data-name*="FibWedge" i] svg', '[aria-label*="Fib wedge" i] svg'], `<line x1="6" y1="21" x2="22" y2="8"/><line x1="6" y1="21" x2="22" y2="21"/><path d="M13 21a7 7 0 00-2.5-5.3"/><path d="M18 21a12 12 0 00-4.2-9.2"/>`],
        fibtimeext: [['[data-name*="TrendBasedFibTime" i] svg', '[aria-label*="Trend-based fib time" i] svg'], `<line x1="6" y1="5" x2="6" y2="23"/><line x1="12" y1="5" x2="12" y2="23"/><line x1="16" y1="5" x2="16" y2="23"/><line x1="22" y1="5" x2="22" y2="23"/><polyline points="6 14 12 9 16 17" stroke-width="1.2"/>`],
        sector: [['[data-name*="Sector" i] svg', '[aria-label="Sector" i] svg'], `<path d="M7 20L7 7a13 13 0 0113 13z"/>`],
        xabcd: [['[data-name*="5PointsPattern" i] svg', '[aria-label*="XABCD" i] svg'], `<polyline points="5 19 9.5 8 14.5 17 19.5 6 23.5 15"/>`],
        cypher: [['[data-name*="Cypher" i] svg', '[aria-label*="Cypher" i] svg'], `<polyline points="5 19 9.5 8 14.5 17 19.5 5 23.5 14"/>`],
        abcd: [['[data-name*="ABCD" i] svg', '[aria-label*="ABCD" i] svg'], `<polyline points="6 19 11 8 16 17 22 6"/>`],
        headshoulders: [['[data-name*="HeadAndShoulders" i] svg', '[aria-label*="Head and shoulders" i] svg'], `<polyline points="4 19 8 12 11 16 14 6 17 16 20 12 24 19"/>`],
        threedrives: [['[data-name*="ThreeDrives" i] svg', '[aria-label*="Three drives" i] svg'], `<polyline points="4 18 8 12 11 16 14 9 17 14 20 6 24 12"/>`],
        elliott12345: [['[data-name*="ElliottImpulse" i] svg', '[aria-label*="Elliott impulse" i] svg'], `<polyline points="4 23 8 15 11 19 15 12 18 16 24 10"/><text x="8" y="7.5" font-size="7" font-weight="600" fill="currentColor" stroke="none" text-anchor="middle" font-family="sans-serif">1</text><text x="20" y="7.5" font-size="7" font-weight="600" fill="currentColor" stroke="none" text-anchor="middle" font-family="sans-serif">5</text>`],
        elliottabc: [['[data-name*="ElliottCorrection" i] svg', '[aria-label*="Elliott correction" i] svg'], `<polyline points="5 12 11 22 16 16 23 24"/><text x="8" y="7.5" font-size="7" font-weight="600" fill="currentColor" stroke="none" text-anchor="middle" font-family="sans-serif">A</text><text x="20" y="7.5" font-size="7" font-weight="600" fill="currentColor" stroke="none" text-anchor="middle" font-family="sans-serif">C</text>`],
        elliottabcde: [['[data-name*="ElliottTriangle" i] svg', '[aria-label*="Elliott triangle" i] svg'], `<polyline points="4 11 8 22 12 14 16 21 20 16 24 19"/><text x="8" y="7.5" font-size="7" font-weight="600" fill="currentColor" stroke="none" text-anchor="middle" font-family="sans-serif">A</text><text x="20" y="7.5" font-size="7" font-weight="600" fill="currentColor" stroke="none" text-anchor="middle" font-family="sans-serif">E</text>`],
        elliottwxy: [['[data-name*="ElliottDouble" i] svg', '[aria-label*="Elliott double" i] svg'], `<polyline points="5 12 11 22 16 16 23 24"/><text x="8" y="7.5" font-size="7" font-weight="600" fill="currentColor" stroke="none" text-anchor="middle" font-family="sans-serif">W</text><text x="20" y="7.5" font-size="7" font-weight="600" fill="currentColor" stroke="none" text-anchor="middle" font-family="sans-serif">Y</text>`],
        elliottwxyxz: [['[data-name*="ElliottTriple" i] svg', '[aria-label*="Elliott triple" i] svg'], `<polyline points="4 11 8 22 12 15 16 23 20 17 24 24"/><text x="8" y="7.5" font-size="7" font-weight="600" fill="currentColor" stroke="none" text-anchor="middle" font-family="sans-serif">W</text><text x="20" y="7.5" font-size="7" font-weight="600" fill="currentColor" stroke="none" text-anchor="middle" font-family="sans-serif">Z</text>`],
        anchoredvwap: [['[data-name*="AnchoredVWAP" i] svg', '[aria-label*="Anchored VWAP" i] svg'], `<path d="M5 17c4-4 7-1 11-5s4-3 7-6"/><circle cx="5" cy="17" r="1.8"/>`],
        barspattern: [['[data-name*="BarsPattern" i] svg', '[aria-label*="Bars pattern" i] svg'], `<line x1="8" y1="8" x2="8" y2="20"/><line x1="14" y1="6" x2="14" y2="18"/><line x1="20" y1="10" x2="20" y2="22"/>`],
        ghostfeed: [['[data-name*="GhostFeed" i] svg', '[aria-label*="Ghost feed" i] svg'], `<line x1="8" y1="10" x2="8" y2="20" stroke-dasharray="2 2"/><line x1="14" y1="7" x2="14" y2="17" stroke-dasharray="2 2"/><line x1="20" y1="11" x2="20" y2="21" stroke-dasharray="2 2"/>`],
        pitchfan: [['[data-name*="Pitchfan" i] svg', '[aria-label*="Pitchfan" i] svg'], `<line x1="6" y1="21" x2="22" y2="7"/><line x1="6" y1="21" x2="22" y2="14"/><line x1="6" y1="21" x2="14" y2="6"/><circle cx="6" cy="21" r="1.7"/>`],
        fibtime: [['[data-name*="FibTime" i] svg', '[aria-label*="Fib time zone" i] svg'], `<line x1="7.5" y1="5" x2="7.5" y2="23"/><line x1="11.5" y1="5" x2="11.5" y2="23"/><line x1="16" y1="5" x2="16" y2="23"/><line x1="21" y1="5" x2="21" y2="23"/><circle cx="7.5" cy="11" r="1.8"/><circle cx="16" cy="17" r="1.8"/>`],
        gannbox: [['[data-name*="GannSquare" i] svg', '[aria-label*="Gann box" i] svg'], `<rect x="6" y="6" width="16" height="16"/><line x1="6" y1="11.3" x2="22" y2="11.3"/><line x1="6" y1="16.7" x2="22" y2="16.7"/><line x1="11.3" y1="6" x2="11.3" y2="22"/><line x1="16.7" y1="6" x2="16.7" y2="22"/><circle cx="6" cy="22" r="2" fill="#181a20"/><circle cx="22" cy="6" r="2" fill="#181a20"/>`],
        gannfixed: [['[data-name*="GannFixed" i] svg', '[aria-label*="Gann square fixed" i] svg'], `<rect x="6" y="6" width="16" height="16"/><path d="M6 22A16 16 0 0122 6"/><line x1="6" y1="22" x2="22" y2="6"/><line x1="6" y1="14" x2="22" y2="14"/>`],
        gannsquare: [['[data-name*="GannComplex" i] svg', '[aria-label="Gann square" i] svg'], `<rect x="6" y="6" width="16" height="16"/><path d="M6 22A16 16 0 0122 6"/><line x1="6" y1="22" x2="22" y2="6"/><line x1="14" y1="6" x2="14" y2="22"/>`],
        gannfan: [['[data-name*="GannFan" i] svg', '[aria-label*="Gann fan" i] svg'], `<line x1="7.5" y1="20.5" x2="22" y2="6"/><line x1="7.5" y1="20.5" x2="23" y2="13"/><line x1="7.5" y1="20.5" x2="14" y2="5"/><circle cx="6" cy="22" r="2"/><circle cx="17" cy="11" r="1.8"/>`],
        cyclic: [['[data-name*="Cyclic" i] svg', '[aria-label*="Cyclic lines" i] svg'], `<line x1="7.5" y1="5" x2="7.5" y2="23"/><line x1="14" y1="5" x2="14" y2="23"/><line x1="20.5" y1="5" x2="20.5" y2="23"/><circle cx="7.5" cy="14" r="1.8"/><circle cx="14" cy="14" r="1.8"/>`],
        timecycles: [['[data-name*="TimeCycles" i] svg', '[aria-label*="Time cycles" i] svg'], `<path d="M5 17a4.5 4.5 0 019 0"/><path d="M14 17a4.5 4.5 0 019 0"/><circle cx="5" cy="17" r="1.5"/><circle cx="14" cy="17" r="1.5"/>`],
        sineline: [['[data-name*="SineLine" i] svg', '[aria-label*="Sine line" i] svg'], `<path d="M5 14c3-7 6-7 9 0s6 7 9 0"/><circle cx="5" cy="14" r="1.5"/><circle cx="23" cy="14" r="1.5"/>`],
        box: [['[data-name*="Rectangle" i] svg', '[aria-label*="Rectangle" i] svg'], `<rect x="6.5" y="7.5" width="15" height="13"/><circle cx="6.5" cy="7.5" r="2" fill="#181a20"/><circle cx="21.5" cy="7.5" r="2" fill="#181a20"/><circle cx="6.5" cy="20.5" r="2" fill="#181a20"/><circle cx="21.5" cy="20.5" r="2" fill="#181a20"/>`],
        rotatedrect: [['[data-name*="RotatedRectangle" i] svg', '[aria-label*="Rotated rectangle" i] svg'], `<polygon points="14,5 22,13 14,21 6,13"/><circle cx="14" cy="5" r="1.8" fill="#181a20"/><circle cx="22" cy="13" r="1.8" fill="#181a20"/><circle cx="14" cy="21" r="1.8" fill="#181a20"/>`],
        circle: [['[data-name*="Circle" i] svg', '[aria-label*="Circle" i] svg'], `<circle cx="14" cy="14" r="8"/><circle cx="14" cy="6" r="1.8" fill="#181a20"/>`],
        ellipse: [['[data-name*="Ellipse" i] svg', '[aria-label*="Ellipse" i] svg'], `<ellipse cx="14" cy="14" rx="9" ry="5.5"/><circle cx="5" cy="14" r="1.8" fill="#181a20"/><circle cx="23" cy="14" r="1.8" fill="#181a20"/>`],
        triangle: [['[data-name*="Triangle" i] svg', '[aria-label*="Triangle" i] svg'], `<polygon points="14,6 22,21 6,21"/><circle cx="14" cy="6" r="1.8" fill="#181a20"/><circle cx="22" cy="21" r="1.8" fill="#181a20"/><circle cx="6" cy="21" r="1.8" fill="#181a20"/>`],
        arc: [['[data-name*="Arc" i] svg', '[aria-label="Arc" i] svg'], `<path d="M6 20A14 14 0 0 0 20 6"/><line x1="6" y1="20" x2="20" y2="6" stroke-dasharray="2 2"/><circle cx="6" cy="20" r="1.8" fill="#181a20"/><circle cx="20" cy="6" r="1.8" fill="#181a20"/>`],
        curve: [['[data-name*="Bezier" i] svg', '[data-name*="Curve" i] svg', '[aria-label="Curve" i] svg'], `<path d="M6 21Q9 8 22 7"/><circle cx="6" cy="21" r="1.8" fill="#181a20"/><circle cx="10" cy="10" r="1.8" fill="#181a20"/><circle cx="22" cy="7" r="1.8" fill="#181a20"/>`],
        doublecurve: [['[data-name*="DoubleCurve" i] svg', '[aria-label*="Double curve" i] svg'], `<path d="M6 21C6 11 22 17 22 7"/><circle cx="6" cy="21" r="1.8" fill="#181a20"/><circle cx="22" cy="7" r="1.8" fill="#181a20"/>`],
        path: [['[data-name*="Path" i] svg', '[aria-label="Path" i] svg'], `<polyline points="6 20 11 10 17 16 22 7"/><polyline points="18 7 22 7 22 11"/><circle cx="6" cy="20" r="1.8" fill="#181a20"/><circle cx="11" cy="10" r="1.8" fill="#181a20"/><circle cx="17" cy="16" r="1.8" fill="#181a20"/>`],
        polyline: [['[data-name*="Polyline" i] svg', '[aria-label="Polyline" i] svg'], `<polyline points="7 19 10 9 18 11 20 19 11 21"/><circle cx="7" cy="19" r="1.6" fill="#181a20"/><circle cx="10" cy="9" r="1.6" fill="#181a20"/><circle cx="18" cy="11" r="1.6" fill="#181a20"/><circle cx="20" cy="19" r="1.6" fill="#181a20"/>`],
        brush: [['[data-name*="Brush" i] svg', '[aria-label*="Brush" i] svg'], `<path d="M19 5l4 4-9.5 9.5c-1.5 1.5-4.5 2-6 1 .5-1.5 1-4.5 2.5-6L19 5z"/>`],
        highlighter: [['[data-name*="Highlighter" i] svg', '[aria-label*="Highlighter" i] svg'], `<path d="M16 5l7 7-9 9H7v-7l9-9z"/><line x1="5" y1="23" x2="23" y2="23"/>`],
        pattern: [['[data-name*="XABCD" i] svg', '[aria-label*="XABCD" i] svg'], `<polyline points="5 19 9.5 8 14.5 17 19.5 6 23.5 15"/><circle cx="5" cy="19" r="1.6" fill="#181a20"/><circle cx="9.5" cy="8" r="1.6" fill="#181a20"/><circle cx="14.5" cy="17" r="1.6" fill="#181a20"/><circle cx="19.5" cy="6" r="1.6" fill="#181a20"/>`],
        long: [['[data-name*="RiskRewardLong" i] svg', '[aria-label*="Long position" i] svg'], `<line x1="5.5" y1="7" x2="22.5" y2="7"/><line x1="5.5" y1="14" x2="22.5" y2="14"/><line x1="5.5" y1="21" x2="22.5" y2="21"/><circle cx="5.5" cy="7" r="1.8" fill="#181a20"/><circle cx="5.5" cy="21" r="1.8" fill="#181a20"/><path d="M12.5 10.5v5.5h3" stroke-width="1.4"/>`],
        short: [['[data-name*="RiskRewardShort" i] svg', '[aria-label*="Short position" i] svg'], `<line x1="5.5" y1="7" x2="22.5" y2="7"/><line x1="5.5" y1="14" x2="22.5" y2="14"/><line x1="5.5" y1="21" x2="22.5" y2="21"/><circle cx="5.5" cy="7" r="1.8" fill="#181a20"/><circle cx="5.5" cy="21" r="1.8" fill="#181a20"/><path d="M15.5 11.2c0-.7-.7-1-1.5-1s-1.5.4-1.5 1c0 1.4 3 1.1 3 2.6 0 .7-.7 1.2-1.5 1.2s-1.5-.4-1.5-1.1" stroke-width="1.3"/>`],
        forecast: [['[data-name*="Forecast" i] svg', '[aria-label*="Position forecast" i] svg'], `<path d="M6 19Q18 19 21 7"/><circle cx="6" cy="19" r="1.8"/><circle cx="21" cy="7" r="1.8"/>`],
        frvp: [['[data-name*="FixedRangeVolumeProfile" i] svg', '[aria-label*="Fixed range volume" i] svg'], `<line x1="6" y1="5" x2="6" y2="23"/><rect x="7" y="7" width="8" height="2.5"/><rect x="7" y="11" width="14" height="2.5"/><rect x="7" y="15" width="10" height="2.5"/><rect x="7" y="19" width="6" height="2.5"/>`],
        anchoredvp: [['[data-name*="AnchoredVolumeProfile" i] svg', '[aria-label*="Anchored volume" i] svg'], `<line x1="6" y1="5" x2="6" y2="23"/><circle cx="6" cy="14" r="2"/><rect x="14" y="7" width="8" height="2.5"/><rect x="10" y="11" width="12" height="2.5"/><rect x="13" y="15" width="9" height="2.5"/>`],
        ruler: [['[data-name="measure" i] svg', '[aria-label="Measure" i] svg'], `<rect x="4" y="10" width="20" height="8" rx="1" transform="rotate(-35 14 14)"/><line x1="9.3" y1="13.6" x2="10.8" y2="15.8"/><line x1="12.5" y1="11.4" x2="13.4" y2="12.7"/><line x1="15.7" y1="9.1" x2="17.2" y2="11.3"/><line x1="18.9" y1="6.9" x2="19.8" y2="8.2"/>`],
        measure: [['[data-name*="PriceRange" i] svg', '[aria-label*="Price range" i] svg'], `<line x1="14" y1="5" x2="14" y2="23"/><polyline points="10.5 8.5 14 5 17.5 8.5"/><polyline points="10.5 19.5 14 23 17.5 19.5"/>`],
        daterange: [['[data-name*="DateRange" i] svg', '[aria-label*="Date range" i] svg'], `<line x1="5" y1="14" x2="23" y2="14"/><polyline points="8.5 10.5 5 14 8.5 17.5"/><polyline points="19.5 10.5 23 14 19.5 17.5"/>`],
        sessions: [[], `<rect x="4" y="9" width="7" height="10" rx="1"/><rect x="13" y="6" width="5" height="8" rx="1"/><rect x="19.5" y="11" width="4.5" height="9" rx="1"/>`],
        autolevels: [[], `<line x1="4" y1="8" x2="24" y2="8" stroke-dasharray="3 2"/><line x1="4" y1="20" x2="24" y2="20" stroke-dasharray="3 2"/><polyline points="5 17 10 12 14 15 19 10 23 13"/>`],
        autofvg: [[], `<rect x="4" y="6" width="20" height="5" rx="1"/><rect x="4" y="17" width="14" height="5" rx="1" stroke-dasharray="3 2"/><line x1="8" y1="3" x2="8" y2="25"/>`],
        datepricerange: [['[data-name*="DateAndPrice" i] svg', '[aria-label*="Date and price" i] svg'], `<rect x="6" y="6" width="16" height="16"/><line x1="6" y1="22" x2="22" y2="6"/>`],
        text: [['[data-name*="LineToolText" i] svg', '[aria-label="Text" i] svg'], `<path d="M8 7h12M14 7v14M10.5 21h7"/>`],
        textnote: [['[data-name*="TextNote" i] svg', '[aria-label*="Text note" i] svg'], `<circle cx="6.5" cy="20.5" r="2"/><line x1="8" y1="19" x2="14" y2="13"/><rect x="13" y="6.5" width="10.5" height="8" rx="2"/>`],
        pricenote: [['[data-name*="PriceNote" i] svg', '[aria-label*="Price note" i] svg'], `<circle cx="6.5" cy="20.5" r="2"/><line x1="8" y1="19" x2="14" y2="13"/><rect x="13" y="7" width="10" height="7" rx="2"/><line x1="15.5" y1="10.5" x2="20.5" y2="10.5"/>`],
        note: [['[data-name*="LineToolNote" i] svg', '[aria-label="Note" i] svg'], `<path d="M14 23s-5.5-5.6-5.5-10a5.5 5.5 0 1111 0c0 4.4-5.5 10-5.5 10z"/><circle cx="14" cy="13" r="2"/>`],
        table: [['[data-name*="LineToolTable" i] svg', '[aria-label="Table" i] svg'], `<rect x="5.5" y="6.5" width="17" height="15" rx="1.5"/><line x1="5.5" y1="11.5" x2="22.5" y2="11.5"/><line x1="5.5" y1="16.5" x2="22.5" y2="16.5"/><line x1="11.5" y1="6.5" x2="11.5" y2="21.5"/><line x1="17" y1="6.5" x2="17" y2="21.5"/>`],
        callout: [['[data-name*="Callout" i] svg', '[aria-label*="Callout" i] svg'], `<path d="M5.5 6.5h17v11h-11l-4 4v-4h-2z"/>`],
        comment: [['[data-name*="LineToolComment" i] svg', '[aria-label="Comment" i] svg'], `<path d="M6 19.5V12a6 6 0 016-6h4a6 6 0 016 6v1.5a6 6 0 01-6 6H6z"/>`],
        pricelabel: [['[data-name*="PriceLabel" i] svg', '[aria-label*="Price label" i] svg'], `<path d="M5.5 14l5.5-5.5h11.5v11H11l-5.5-5.5z"/><circle cx="11" cy="14" r="1.5"/>`],
        signpost: [['[data-name*="Signpost" i] svg', '[aria-label*="Signpost" i] svg'], `<rect x="6.5" y="6.5" width="15" height="8.5" rx="2"/><line x1="14" y1="15" x2="14" y2="23"/>`],
        flag: [['[data-name*="FlagMark" i] svg', '[aria-label*="Flag" i] svg'], `<line x1="8.5" y1="6.5" x2="8.5" y2="22.5"/><path d="M8.5 7.5h11l-2.5 3.5 2.5 3.5h-11"/>`],
        arrow: [['[data-name*="LineToolArrow" i] svg', '[aria-label="Arrow" i] svg'], `<line x1="7" y1="21" x2="21" y2="7"/><polyline points="14.5 7 21 7 21 13.5"/>`],
        arrowup: [['[data-name*="ArrowMarkUp" i] svg', '[aria-label*="Arrow mark up" i] svg'], `<line x1="14" y1="22" x2="14" y2="6"/><polyline points="8.5 11.5 14 6 19.5 11.5"/>`],
        arrowdown: [['[data-name*="ArrowMarkDown" i] svg', '[aria-label*="Arrow mark down" i] svg'], `<line x1="14" y1="6" x2="14" y2="22"/><polyline points="8.5 16.5 14 22 19.5 16.5"/>`],
        eraser: [['[data-name*="Eraser" i] svg', '[aria-label*="Eraser" i] svg'], `<path d="M7 20.5h14M6.5 15.5l7-7 6 6-5 5H9l-2.5-4z"/>`]
      };
      const def = map[toolId];
      return def ? tvIcon(def[0], def[1], 17) : `<svg width="17" height="17" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.25"><circle cx="14" cy="14" r="5"/></svg>`;
    }
    const TOOL_GROUPS = [
      { key: "grpLines", tools: ["trend", "ray", "infoline", "ext", "trendangle", "hline", "hray", "vline", "cross", "channel", "flatchannel", "disjointchannel", "regression", "pitchfork", "schiff", "modschiff", "inside"] },
      { key: "grpFibGann", tools: ["fibo", "fibext", "fibchannel", "fibfan", "fibarcs", "fibcircles", "fibspiral", "fibwedge", "fibtimeext", "pitchfan", "fibtime", "gannbox", "gannfixed", "gannsquare", "gannfan", "cyclic", "timecycles", "sineline"] },
      { key: "grpShapes", tools: ["box", "rotatedrect", "circle", "ellipse", "triangle", "arc", "curve", "doublecurve", "sector", "path", "polyline", "brush", "highlighter", "xabcd", "cypher", "abcd", "headshoulders", "threedrives", "elliott12345", "elliottabc", "elliottabcde", "elliottwxy", "elliottwxyxz"] },
      { key: "grpTrading", tools: ["long", "short", "forecast", "anchoredvwap", "frvp", "anchoredvp", "barspattern", "ghostfeed", "ruler", "measure", "daterange", "datepricerange", "sessions", "autolevels", "autofvg"] },
      { key: "grpAnnotation", tools: ["text", "textnote", "pricenote", "note", "table", "callout", "comment", "pricelabel", "signpost", "flag", "arrow", "arrowup", "arrowdown", "eraser"] }
    ];
    const TOOL_NAMES = {
      cursor: "Cursor",
      trend: "Trendline",
      ray: "Ray",
      infoline: "Info line",
      ext: "Extended line",
      trendangle: "Trend angle",
      arrow: "Arrow",
      arrowup: "Arrow mark up",
      arrowdown: "Arrow mark down",
      hline: "Horizontal line",
      hray: "Horizontal ray",
      vline: "Vertical line",
      cross: "Crossline",
      fibo: "Fib retracement",
      fibext: "Trend-based fib extension",
      fibtime: "Fib time zone",
      gannbox: "Gann box",
      gannfixed: "Gann square fixed",
      gannsquare: "Gann square",
      gannfan: "Gann fan",
      box: "Rectangle",
      circle: "Circle",
      ellipse: "Ellipse",
      triangle: "Triangle",
      channel: "Parallel channel",
      flatchannel: "Flat top/bottom",
      disjointchannel: "Disjoint channel",
      regression: "Regression trend",
      pitchfork: "Pitchfork",
      schiff: "Schiff pitchfork",
      modschiff: "Modified Schiff pitchfork",
      inside: "Inside pitchfork",
      long: "Long position",
      short: "Short position",
      ruler: "Measure",
      measure: "Price range",
      daterange: "Date range",
      datepricerange: "Date and price range",
      sessions: "Sessions / Killzones",
      autolevels: "Auto levels (PDH/PDL)",
      autofvg: "Auto FVG / Order blocks",
      brush: "Brush",
      highlighter: "Highlighter",
      path: "Path",
      polyline: "Polyline",
      arc: "Arc",
      curve: "Curve",
      doublecurve: "Double curve",
      rotatedrect: "Rotated rectangle",
      pattern: "Pattern",
      xabcd: "XABCD pattern",
      cypher: "Cypher pattern",
      abcd: "ABCD pattern",
      headshoulders: "Head and shoulders",
      threedrives: "Three drives",
      elliott12345: "Elliott 1-2-3-4-5",
      elliottabc: "Elliott A-B-C",
      elliottabcde: "Elliott A-B-C-D-E",
      elliottwxy: "Elliott W-X-Y",
      elliottwxyxz: "Elliott W-X-Y-X-Z",
      fibspiral: "Fib spiral",
      fibwedge: "Fib wedge",
      fibtimeext: "Trend-based fib time",
      sector: "Sector",
      anchoredvwap: "Anchored VWAP",
      frvp: "Fixed range volume profile",
      anchoredvp: "Anchored volume profile",
      forecast: "Position forecast",
      barspattern: "Bars pattern",
      ghostfeed: "Ghost feed",
      cyclic: "Cyclic lines",
      text: "Text",
      textnote: "Text note",
      pricenote: "Price note",
      note: "Note",
      table: "Table",
      callout: "Callout",
      comment: "Comment",
      pricelabel: "Price label",
      signpost: "Signpost",
      flag: "Flag mark",
      eraser: "Eraser"
    };
    const TV_PALETTE = [
      "#ffffff",
      "#e0e3eb",
      "#d1d4dc",
      "#b2b5be",
      "#9598a1",
      "#787b86",
      "#5d606b",
      "#434651",
      "#2a2e39",
      "#000000",
      "#f23645",
      "#ff9800",
      "#ffeb3b",
      "#4caf50",
      "#089981",
      "#00bcd4",
      "#2962ff",
      "#673ab7",
      "#9c27b0",
      "#e91e63",
      "#fccbcd",
      "#ffe0b2",
      "#fff9c4",
      "#c8e6c9",
      "#b2dfdb",
      "#b2ebf2",
      "#bbd9fb",
      "#d1c4e9",
      "#e1bee7",
      "#f8bbd0",
      "#faa1a4",
      "#ffcc80",
      "#fff59d",
      "#a5d6a7",
      "#80cbc4",
      "#80deea",
      "#90bff9",
      "#b39ddb",
      "#ce93d8",
      "#f48fb1",
      "#f77c80",
      "#ffb74d",
      "#fff176",
      "#81c784",
      "#4db6ac",
      "#4dd0e1",
      "#5b9cf6",
      "#9575cd",
      "#ba68c8",
      "#f06292",
      "#f7525f",
      "#ffa726",
      "#ffee58",
      "#66bb6a",
      "#26a69a",
      "#26c6da",
      "#3179f5",
      "#7e57c2",
      "#ab47bc",
      "#ec407a",
      "#b22833",
      "#f57c00",
      "#fbc02d",
      "#388e3c",
      "#00695c",
      "#00838f",
      "#1848cc",
      "#4527a0",
      "#6a1b9a",
      "#ad1457",
      "#801922",
      "#e65100",
      "#f57f17",
      "#1b5e20",
      "#004d40",
      "#006064",
      "#0c3299",
      "#311b92",
      "#4a148c",
      "#880e4f"
    ];
    const uiSaved = loadUiState();
    const statusPill = document.createElement("div");
    statusPill.id = "tv-draw-status";
    statusPill.className = "tvd-bar";
    statusPill.style.left = uiSaved.pillLeft || "68px";
    statusPill.style.top = uiSaved.pillTop || "52px";
    const pillDrag = document.createElement("div");
    pillDrag.className = "tvd-drag";
    pillDrag.innerHTML = ICONS.drag;
    statusPill.appendChild(pillDrag);
    const pillText = document.createElement("span");
    pillText.className = "tvd-pill-text";
    statusPill.appendChild(pillText);
    const modeSwitchBtn = document.createElement("button");
    modeSwitchBtn.className = "tvd-prop-btn";
    modeSwitchBtn.style.cssText = "font-size:11px;font-weight:600;padding:0 7px;height:22px;border-radius:4px;";
    modeSwitchBtn.title = tr("modeSwitchTip");
    modeSwitchBtn.onclick = () => {
      if (typeof setNativeTvMode === "function") setNativeTvMode(!state.nativeTvMode);
      else {
        state.nativeTvMode = !state.nativeTvMode;
        if (state.nativeTvMode) {
          selectTool("cursor");
          state.selectedId = null;
          refreshPropBar();
        }
        refreshStatus();
      }
    };
    statusPill.appendChild(modeSwitchBtn);
    const mkSep = () => {
      const d = document.createElement("span");
      d.className = "tvd-sep";
      return d;
    };
    const sep1 = mkSep();
    statusPill.appendChild(sep1);
    const pillMagBtn = document.createElement("button");
    pillMagBtn.className = "tvd-btn";
    pillMagBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5v7a7 7 0 0 0 14 0V5"/><path d="M5 5h4v7a3 3 0 0 0 6 0V5h4"/><line x1="5" y1="9" x2="9" y2="9"/><line x1="15" y1="9" x2="19" y2="9"/></svg>`;
    pillMagBtn.title = tr("magnetTip");
    pillMagBtn.onclick = () => {
      if (!state.magnet) {
        state.magnet = true;
        state.magnetMode = "weak";
      } else if (state.magnetMode !== "strong") {
        state.magnetMode = "strong";
      } else {
        state.magnet = false;
      }
      refreshStatus();
    };
    statusPill.appendChild(pillMagBtn);
    const stayToggleBtn = document.createElement("button");
    stayToggleBtn.className = "tvd-prop-btn";
    stayToggleBtn.style.cssText = "font-size:11px;font-weight:600;padding:0 7px;height:24px;border-radius:5px;";
    stayToggleBtn.textContent = tr("stayBadge");
    stayToggleBtn.title = tr("stayMode");
    stayToggleBtn.onclick = () => {
      state.config.stayInDrawingMode = !state.config.stayInDrawingMode;
      refreshStatus();
    };
    statusPill.appendChild(stayToggleBtn);
    const EYE_OPEN_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
    const EYE_OFF_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
    const pillHideBtn = document.createElement("button");
    pillHideBtn.className = "tvd-btn";
    pillHideBtn.innerHTML = EYE_OPEN_SVG;
    pillHideBtn.title = tr("hideDrawings");
    pillHideBtn.onclick = () => {
      state.drawingsHidden = !state.drawingsHidden;
      refreshStatus();
      refreshPropBar();
    };
    statusPill.appendChild(pillHideBtn);
    const sep2 = mkSep();
    statusPill.appendChild(sep2);
    const pillUndo = document.createElement("button");
    pillUndo.className = "tvd-btn";
    pillUndo.innerHTML = ICONS.undo;
    pillUndo.title = tr("undoTip");
    pillUndo.onclick = () => {
      undoAction();
    };
    statusPill.appendChild(pillUndo);
    const pillRedo = document.createElement("button");
    pillRedo.className = "tvd-btn";
    pillRedo.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 15-6.7L21 13"/></svg>`;
    pillRedo.title = tr("redoTip");
    pillRedo.onclick = () => {
      redoAction();
    };
    statusPill.appendChild(pillRedo);
    const pillTrash = document.createElement("button");
    pillTrash.className = "tvd-btn danger";
    pillTrash.innerHTML = ICONS.trash;
    pillTrash.title = tr("removeSelected");
    pillTrash.onclick = (ev) => {
      ev.stopPropagation();
      const selShapes = getSelectedShapes();
      if (selShapes.length) {
        pushHistory();
        const delSet = new Set(selShapes.map((x) => x.id));
        state.db[state.ticker] = getShapes().filter((x) => !delSet.has(x.id));
        clearSelection();
        saveDb();
        refreshStatus();
        refreshPropBar();
        return;
      }
      popover.innerHTML = "";
      const count = getShapes().length;
      const item = document.createElement("div");
      item.className = "tvd-menu-item";
      item.style.color = count ? "#f23645" : "#6b707d";
      item.textContent = `${tr("removeAll")} (${count})`;
      item.onclick = (e2) => {
        e2.stopPropagation();
        if (!count) {
          closePopover();
          return;
        }
        pushHistory();
        state.db[state.ticker] = [];
        clearSelection();
        saveDb();
        refreshStatus();
        refreshPropBar();
        closePopover();
      };
      popover.appendChild(item);
      positionPopover(pillTrash);
    };
    statusPill.appendChild(pillTrash);
    const sep3 = mkSep();
    statusPill.appendChild(sep3);
    const pillStarBtn = document.createElement("button");
    pillStarBtn.className = "tvd-btn";
    pillStarBtn.innerHTML = ICONS.star;
    pillStarBtn.title = tr("favoritesTitle");
    statusPill.appendChild(pillStarBtn);
    const pillReplayBtn = document.createElement("button");
    pillReplayBtn.className = "tvd-btn";
    pillReplayBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 19 2 12 11 5 11 19"/><polygon points="22 19 13 12 22 5 22 19"/></svg>`;
    pillReplayBtn.title = tr("replayTitle");
    pillReplayBtn.onclick = () => {
      if (state.replay.active) stopReplay();
      else startReplayPick();
    };
    statusPill.appendChild(pillReplayBtn);
    function drawNllLogoIcon(tctx, x, y, size) {
      const s = size / 28;
      tctx.save();
      tctx.translate(x, y);
      tctx.scale(s, s);
      const grad = tctx.createLinearGradient(0, 0, 28, 28);
      grad.addColorStop(0, "#3b82f6");
      grad.addColorStop(1, "#1d4ed8");
      tctx.fillStyle = grad;
      tctx.beginPath();
      tctx.roundRect(2, 2, 24, 24, 7);
      tctx.fill();
      tctx.strokeStyle = "#ffffff";
      tctx.lineWidth = 2;
      tctx.lineCap = "round";
      tctx.lineJoin = "round";
      tctx.beginPath();
      tctx.moveTo(7.5, 19.5);
      tctx.lineTo(11.5, 11.5);
      tctx.lineTo(16, 16.5);
      tctx.lineTo(20.5, 8.5);
      tctx.stroke();
      const pts = [
        [7.5, 19.5, 2.1],
        [11.5, 11.5, 2],
        [16, 16.5, 2],
        [20.5, 8.5, 2.1]
      ];
      tctx.fillStyle = "#1d4ed8";
      tctx.lineWidth = 1.3;
      for (const [px, py, pr] of pts) {
        tctx.beginPath();
        tctx.arc(px, py, pr, 0, Math.PI * 2);
        tctx.fill();
        tctx.stroke();
      }
      tctx.restore();
    }
    function drawNllWatermark(tctx, rightX, centerY, scale, color, compact) {
      const ver = typeof NLL_VERSION === "string" && NLL_VERSION ? ` ${NLL_VERSION}` : "";
      const label = compact ? `NoLineLimit${ver}` : `NoLineLimit${ver} · github.com/KuroHere/NoLineLimit`;
      const fontSize = Math.round(10 * scale);
      const iconSize = Math.round(14 * scale);
      const gap = Math.round(5 * scale);
      tctx.save();
      tctx.font = `500 ${fontSize}px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif`;
      tctx.fillStyle = color;
      tctx.textAlign = "right";
      tctx.textBaseline = "middle";
      const textW = tctx.measureText(label).width;
      tctx.fillText(label, rightX, centerY);
      drawNllLogoIcon(tctx, rightX - textW - gap - iconSize, centerY - iconSize / 2, iconSize);
      tctx.restore();
    }
    function drawCaptureDomText(octx, rootEl, cRect, dpr, offsetY) {
      if (!rootEl) return;
      const skipBtnSel = '[data-name="legend-more-action"], [data-name="legend-settings-action"], [data-name="legend-delete-action"], [data-name="legend-hide-action"], [data-name="legend-source-action"], [class*="buttons-"], [class*="toggler-"], [class*="collapse"], [class*="status-"]';
      const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let node;
      while (node = walker.nextNode()) {
        const txt = node.nodeValue;
        if (!txt || !txt.trim()) continue;
        const el2 = node.parentElement;
        if (!el2 || el2.closest("#tvd-root") || el2.closest(skipBtnSel)) continue;
        const st = getComputedStyle(el2);
        if (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) < 0.05) continue;
        range.selectNodeContents(node);
        const r = range.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        if (r.right < cRect.left || r.left > cRect.right || r.bottom < cRect.top || r.top > cRect.bottom) continue;
        const fontSize = parseFloat(st.fontSize) || 12;
        octx.save();
        octx.font = `${st.fontStyle || "normal"} ${st.fontWeight || "400"} ${fontSize * dpr}px ${st.fontFamily || "-apple-system, BlinkMacSystemFont, sans-serif"}`;
        octx.fillStyle = st.color || "#d1d4dc";
        octx.textBaseline = "top";
        octx.fillText(txt.replace(/\s+/g, " "), (r.left - cRect.left) * dpr, (r.top - cRect.top) * dpr + offsetY);
        octx.restore();
      }
    }
    function drawCaptureDomOverlays(octx, container, cRect, dpr, offsetY) {
      const legendRoots = container.querySelectorAll('[data-name="legend"], [class*="legend-"]');
      const drawnRoots = [];
      for (const el2 of legendRoots) {
        if (el2.closest("#tvd-root")) continue;
        if (drawnRoots.some((p) => p.contains(el2))) continue;
        const r = el2.getBoundingClientRect();
        if (r.width < 20 || r.height < 10) continue;
        if (r.left - cRect.left > cRect.width * 0.6) continue;
        drawnRoots.push(el2);
        drawCaptureDomText(octx, el2, cRect, dpr, offsetY);
      }
      const badgeSelectors = '[class*="currency-"], [class*="unit-"], [data-name="price-axis-currency"], [class*="price-axis-top"] button, [class*="price-axis-top"] div';
      const badges = container.querySelectorAll(badgeSelectors);
      const drawnBadges = [];
      for (const el2 of badges) {
        if (el2.closest("#tvd-root")) continue;
        if (drawnBadges.some((p) => p.contains(el2))) continue;
        const txt = (el2.textContent || "").trim();
        if (!txt || txt.length > 12) continue;
        const r = el2.getBoundingClientRect();
        if (r.width < 14 || r.height < 12 || r.width > 120 || r.height > 40) continue;
        if (r.left < cRect.right - 140 || r.top > cRect.top + 80) continue;
        const st = getComputedStyle(el2);
        if (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) < 0.05) continue;
        drawnBadges.push(el2);
        const bx = (r.left - cRect.left) * dpr;
        const by = (r.top - cRect.top) * dpr + offsetY;
        const bw = r.width * dpr;
        const bh = r.height * dpr;
        if (st.backgroundColor && st.backgroundColor !== "rgba(0, 0, 0, 0)" && st.backgroundColor !== "transparent") {
          octx.save();
          octx.fillStyle = st.backgroundColor;
          const rad = (parseFloat(st.borderRadius) || 3) * dpr;
          octx.beginPath();
          octx.roundRect(bx, by, bw, bh, rad);
          octx.fill();
          octx.restore();
        }
        drawCaptureDomText(octx, el2, cRect, dpr, offsetY);
      }
    }
    function captureChartCanvas() {
      if (typeof renderOverlayNow === "function") {
        try {
          renderOverlayNow();
        } catch {
        }
      }
      const container = document.querySelector(".layout__area--center") || document.querySelector(".chart-container") || overlay.parentElement || document.body;
      const cRect = container.getBoundingClientRect();
      if (!cRect.width || !cRect.height) return null;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const headerH = 26;
      const headerPx = Math.round(headerH * dpr);
      const out = document.createElement("canvas");
      out.__nllComposited = true;
      out.width = Math.round(cRect.width * dpr);
      out.height = Math.round(cRect.height * dpr) + headerPx;
      const octx = out.getContext("2d");
      if (!octx) return null;
      const bg1 = getComputedStyle(container).backgroundColor;
      const bg2 = getComputedStyle(document.body).backgroundColor;
      const baseBg = bg1 && bg1 !== "rgba(0, 0, 0, 0)" && bg1 !== "transparent" ? bg1 : bg2 && bg2 !== "rgba(0, 0, 0, 0)" ? bg2 : "#131722";
      octx.fillStyle = baseBg;
      octx.fillRect(0, 0, out.width, out.height);
      octx.save();
      octx.fillStyle = "#131722";
      octx.fillRect(0, 0, out.width, headerPx);
      const now = /* @__PURE__ */ new Date();
      const tzOffMin = -now.getTimezoneOffset();
      const tzSign = tzOffMin >= 0 ? "+" : "-";
      const tzH = Math.floor(Math.abs(tzOffMin) / 60);
      const tzM = Math.abs(tzOffMin) % 60;
      const tzStr = `UTC${tzSign}${tzH}${tzM ? ":" + String(tzM).padStart(2, "0") : ""}`;
      const dateStr = now.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      });
      const tv = typeof tvChart === "function" ? tvChart() : null;
      const resStr = tv && tv.c && tv.c.resolution ? String(tv.c.resolution() || "") : "";
      const symStr = String(state.ticker || "").trim();
      const headerText = [symStr, resStr, `${dateStr} ${tzStr}`].filter(Boolean).join(" · ");
      octx.font = `500 ${11 * dpr}px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif`;
      octx.fillStyle = "#b2b5be";
      octx.textBaseline = "middle";
      octx.fillText(headerText, 10 * dpr, headerPx / 2);
      drawNllWatermark(octx, out.width - 10 * dpr, headerPx / 2, dpr, "#787b86", false);
      octx.restore();
      const canvases = Array.from(container.querySelectorAll("canvas")).filter((c) => c !== overlay && c !== axisOverlay);
      for (const c of canvases) {
        const r = c.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0 || !c.width || !c.height) continue;
        try {
          octx.drawImage(
            c,
            (r.left - cRect.left) * dpr,
            (r.top - cRect.top) * dpr + headerPx,
            r.width * dpr,
            r.height * dpr
          );
        } catch {
        }
      }
      const oRect = overlay.getBoundingClientRect();
      if (oRect.width > 0 && oRect.height > 0 && overlay.width && overlay.height) {
        try {
          octx.drawImage(
            overlay,
            (oRect.left - cRect.left) * dpr,
            (oRect.top - cRect.top) * dpr + headerPx,
            oRect.width * dpr,
            oRect.height * dpr
          );
        } catch {
        }
      }
      if (axisOverlay && axisOverlay.width && axisOverlay.height) {
        const aRect = axisOverlay.getBoundingClientRect();
        if (aRect.width > 0 && aRect.height > 0) {
          try {
            octx.drawImage(
              axisOverlay,
              (aRect.left - cRect.left) * dpr,
              (aRect.top - cRect.top) * dpr + headerPx,
              aRect.width * dpr,
              aRect.height * dpr
            );
          } catch {
          }
        }
      }
      try {
        drawCaptureDomOverlays(octx, container, cRect, dpr, headerPx);
      } catch {
      }
      return out;
    }
    function downloadCaptureCanvas(out) {
      const cleanTicker = String(state.ticker || "chart").replace(/[^a-zA-Z0-9_-]+/g, "_");
      const ts = (/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const a = document.createElement("a");
      a.href = out.toDataURL("image/png");
      a.download = `NoLineLimit_${cleanTicker}_${ts}.png`;
      a.click();
    }
    function flashCaptureStatus(msg) {
      const prev = pillText.textContent;
      pillText.textContent = msg;
      setTimeout(() => {
        if (pillText.textContent === msg) refreshStatus();
        else if (prev) refreshStatus();
      }, 1600);
    }
    const pillCamBtn = document.createElement("button");
    pillCamBtn.className = "tvd-btn";
    pillCamBtn.innerHTML = ICONS.camera;
    pillCamBtn.title = tr("captureBtn");
    pillCamBtn.onclick = (ev) => {
      ev.stopPropagation();
      popover.innerHTML = "";
      const actions = [
        {
          label: tr("captureCopy"),
          run: () => {
            const out = captureChartCanvas();
            if (!out) return;
            out.toBlob(async (blob) => {
              if (!blob) return;
              try {
                await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
                flashCaptureStatus(tr("captureCopied"));
              } catch {
                downloadCaptureCanvas(out);
                flashCaptureStatus(tr("captureSaved"));
              }
            }, "image/png");
          }
        },
        {
          label: tr("captureSave"),
          run: () => {
            const out = captureChartCanvas();
            if (!out) return;
            downloadCaptureCanvas(out);
            flashCaptureStatus(tr("captureSaved"));
          }
        },
        {
          label: tr("captureOpen"),
          run: () => {
            const out = captureChartCanvas();
            if (!out) return;
            out.toBlob((blob) => {
              if (!blob) return;
              const url = URL.createObjectURL(blob);
              window.open(url, "_blank");
              setTimeout(() => URL.revokeObjectURL(url), 6e4);
            }, "image/png");
          }
        }
      ];
      for (const act of actions) {
        const item = document.createElement("div");
        item.className = "tvd-menu-item";
        item.textContent = act.label;
        item.onclick = (e2) => {
          e2.stopPropagation();
          closePopover();
          act.run();
        };
        popover.appendChild(item);
      }
      positionPopover(pillCamBtn);
    };
    statusPill.appendChild(pillCamBtn);
    const pillQrBtn = document.createElement("button");
    pillQrBtn.className = "tvd-btn";
    pillQrBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3z"/><path d="M17 17h4v4h-4z"/><path d="M14 20h3"/><path d="M20 14v3"/></svg>`;
    pillQrBtn.title = tr("qrShareBtn");
    pillQrBtn.onclick = () => {
      if (typeof openQrShareModal === "function") openQrShareModal();
    };
    statusPill.appendChild(pillQrBtn);
    const pillPlusBtn = document.createElement("button");
    pillPlusBtn.className = "tvd-btn";
    pillPlusBtn.style.display = "none";
    pillPlusBtn.style.cssText += ";display:none;gap:4px;padding:0 8px;width:auto;min-width:0;white-space:nowrap;flex-shrink:0;align-items:center;color:#fff;background:#2962ff;border-radius:5px;font-weight:600;font-size:11.5px;";
    pillPlusBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M17.5 14v7M14 17.5h7"/></svg><span class="nll-addon-count"></span>`;
    pillPlusBtn.title = tr("featuresMenu");
    pillPlusBtn.onclick = () => toggleFeatureMenu(pillPlusBtn);
    statusPill.appendChild(pillPlusBtn);
    const pillSyncBackBtn = document.createElement("button");
    pillSyncBackBtn.className = "tvd-prop-btn";
    pillSyncBackBtn.style.cssText = "display:none;font-size:11px;font-weight:600;padding:0 8px;height:22px;border-radius:5px;color:#26c281;background:rgba(8,153,129,0.16);border:1px solid rgba(8,153,129,0.3);max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
    pillSyncBackBtn.onclick = () => {
      if (typeof backToSyncChart === "function") backToSyncChart();
    };
    statusPill.appendChild(pillSyncBackBtn);
    const pillCfg = document.createElement("button");
    pillCfg.className = "tvd-btn";
    pillCfg.innerHTML = ICONS.settings;
    pillCfg.title = tr("settingsTitle");
    pillCfg.onclick = () => openSettingsModal(null);
    statusPill.appendChild(pillCfg);
    const pillCollapseBtn = document.createElement("button");
    pillCollapseBtn.className = "tvd-btn";
    pillCollapseBtn.title = tr("collapseToolbar");
    pillCollapseBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
    statusPill.appendChild(pillCollapseBtn);
    const pillLogoBtn = document.createElement("button");
    pillLogoBtn.className = "tvd-logo-btn";
    pillLogoBtn.title = tr("openApp");
    pillLogoBtn.innerHTML = ICONS.logo;
    pillLogoBtn.style.display = "none";
    statusPill.insertBefore(pillLogoBtn, pillDrag.nextSibling);
    const favBar = document.createElement("div");
    favBar.id = "tv-draw-favbar";
    favBar.className = "tvd-bar";
    favBar.style.cssText = "display:none;padding:6px 10px;gap:4px;";
    const favDrag = document.createElement("div");
    favDrag.className = "tvd-drag";
    favDrag.innerHTML = ICONS.drag;
    document.body.appendChild(favBar);
    let favOpen = !!uiSaved.favOpen;
    let favHasCustomPos = !!(uiSaved.favLeft && uiSaved.favTop);
    if (favHasCustomPos) {
      favBar.style.left = uiSaved.favLeft;
      favBar.style.top = uiSaved.favTop;
    }
    let pillCollapsed = uiSaved.pillCollapsed !== void 0 ? !!uiSaved.pillCollapsed : !state.config.autoStartExpanded;
    const pillExpandedChildren = [pillText, modeSwitchBtn, sep1, pillMagBtn, stayToggleBtn, sep2, pillUndo, pillRedo, pillTrash, sep3, pillReplayBtn, pillCamBtn, pillQrBtn, pillCollapseBtn];
    function positionFavBar() {
      if (!favOpen) {
        favBar.style.display = "none";
        return;
      }
      favBar.style.display = "flex";
      if (favHasCustomPos) return;
      const r = statusPill.getBoundingClientRect();
      favBar.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - 320))}px`;
      favBar.style.top = `${Math.min(r.bottom + 6, window.innerHeight - 44)}px`;
    }
    const ELLIOTT_TOOL_IDS = ["elliott12345", "elliottabc", "elliottabcde", "elliottwxy", "elliottwxyxz"];
    const FAV_DEGREES = ["primary", "intermediate", "minor", "minute", "minuette", "subminuette", "cycle", "supercycle", "micro"];
    function parseFav(entry) {
      const s = String(entry || "");
      const k = s.indexOf("::");
      if (k < 0) return { tid: s, variant: null };
      return { tid: s.slice(0, k), variant: s.slice(k + 2) };
    }
    function favVariantLabel(tid, variant) {
      if (!variant) return "";
      if (variant.startsWith("deg:")) {
        const labels = getElliottLabels(tid, variant.slice(4));
        return labels[1] || variant.slice(4);
      }
      if (variant.startsWith("tpl:")) return variant.slice(4);
      return variant;
    }
    function favVariantTitle(tid, variant) {
      if (!variant) return trTool(tid);
      if (variant.startsWith("deg:")) {
        const k = "elliottDeg_" + variant.slice(4);
        const name = tr(k);
        return `${trTool(tid)} — ${name && name !== k ? name : variant.slice(4)}`;
      }
      return `${trTool(tid)} — ${variant.slice(4)}`;
    }
    function favIconHtml(tid, variant) {
      const base = getToolIconSvg(tid);
      if (!variant) return base;
      const lbl = favVariantLabel(tid, variant);
      const short = lbl.length > 5 ? lbl.slice(0, 4) + "…" : lbl;
      return `<span style="position:relative;display:inline-flex;">${base}<span style="position:absolute;right:-6px;bottom:-5px;font:600 8px/1 sans-serif;padding:1px 2px;border-radius:3px;background:var(--tvd-accent,#2962ff);color:#fff;white-space:nowrap;">${escapeFavText(short)}</span></span>`;
    }
    function escapeFavText(s) {
      return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    }
    function pickFavorite(entry) {
      const { tid, variant } = parseFav(entry);
      selectTool(tid);
      state.activeVariant = variant ? { tool: tid, variant } : null;
      refreshFavBar();
    }
    function refreshFavBar() {
      favBar.innerHTML = "";
      favBar.appendChild(favDrag);
      const favs = Array.isArray(state.config.favorites) ? state.config.favorites : [];
      let suppressFavClick = false;
      for (const entry of favs) {
        const { tid, variant } = parseFav(entry);
        if (!TOOL_NAMES[tid] || !isToolEnabled(tid)) continue;
        const b = document.createElement("button");
        b.type = "button";
        b.dataset.tid = entry;
        const isActive = state.tool === tid && (state.activeVariant && state.activeVariant.variant || null) === variant;
        b.className = "tvd-btn" + (isActive ? " active" : "");
        b.title = favVariantTitle(tid, variant);
        b.innerHTML = favIconHtml(tid, variant);
        b.onclick = () => {
          if (suppressFavClick) {
            suppressFavClick = false;
            return;
          }
          pickFavorite(entry);
        };
        b.addEventListener("mousedown", (e) => {
          if (e.button !== 0) return;
          let dragging = false;
          const holdTimer = setTimeout(() => {
            dragging = true;
            b.classList.add("tvd-fav-dragging");
            favBar.style.cursor = "grabbing";
          }, 180);
          const onMove = (me) => {
            if (!dragging) return;
            const items = Array.from(favBar.querySelectorAll("button[data-tid]"));
            for (const item of items) {
              if (item === b) continue;
              const r = item.getBoundingClientRect();
              const mid = r.left + r.width / 2;
              const bIdx = items.indexOf(b);
              const tIdx = items.indexOf(item);
              if (bIdx < tIdx && me.clientX > mid) {
                favBar.insertBefore(b, item.nextSibling);
                break;
              }
              if (bIdx > tIdx && me.clientX < mid) {
                favBar.insertBefore(b, item);
                break;
              }
            }
          };
          const onUp = () => {
            clearTimeout(holdTimer);
            window.removeEventListener("mousemove", onMove);
            window.removeEventListener("mouseup", onUp);
            b.classList.remove("tvd-fav-dragging");
            favBar.style.cursor = "";
            if (dragging) {
              suppressFavClick = true;
              const newOrder = Array.from(favBar.querySelectorAll("button[data-tid]")).map((el2) => (
                /** @type {HTMLElement} */
                el2.dataset.tid
              ));
              state.config.favorites = newOrder;
              saveConfig();
              refreshFavBar();
            }
          };
          window.addEventListener("mousemove", onMove);
          window.addEventListener("mouseup", onUp);
        });
        favBar.appendChild(b);
      }
      const favSep = document.createElement("div");
      favSep.className = "tvd-sep";
      favBar.appendChild(favSep);
      const addFavBtn = document.createElement("button");
      addFavBtn.type = "button";
      addFavBtn.className = "tvd-btn";
      addFavBtn.title = tr("editFavorites");
      addFavBtn.style.cssText = "font-size:18px;font-weight:600;color:var(--tvd-text);line-height:1;";
      addFavBtn.textContent = "+";
      addFavBtn.onclick = (ev) => {
        ev.stopPropagation();
        popover.innerHTML = "";
        popover.style.maxHeight = "340px";
        popover.style.minWidth = "230px";
        popover.style.overflowY = "auto";
        TOOL_GROUPS.forEach((grp, gi) => {
          const hdr = document.createElement("div");
          hdr.style.cssText = `font-size:10px;font-weight:700;color:#787b86;letter-spacing:0.6px;padding:${gi ? "8px" : "2px"} 8px 4px;${gi ? "margin-top:4px;border-top:1px solid rgba(255,255,255,0.07);" : ""}`;
          hdr.textContent = tr(grp.key);
          popover.appendChild(hdr);
          for (const tid of grp.tools) {
            if (!TOOL_NAMES[tid] || !isToolEnabled(tid)) continue;
            const row2 = document.createElement("label");
            row2.className = "tvd-menu-item";
            const cb = document.createElement("input");
            cb.type = "checkbox";
            cb.className = "tvd-checkbox";
            cb.checked = favs.includes(tid);
            cb.onchange = () => {
              const cur = new Set(state.config.favorites || []);
              if (cb.checked) cur.add(tid);
              else cur.delete(tid);
              state.config.favorites = Array.from(cur);
              saveConfig();
              refreshFavBar();
            };
            const ico = document.createElement("span");
            ico.style.cssText = "display:inline-flex;align-items:center;opacity:0.9;flex-shrink:0;";
            ico.innerHTML = getToolIconSvg(tid);
            row2.appendChild(cb);
            row2.appendChild(ico);
            row2.appendChild(document.createTextNode(trTool(tid)));
            popover.appendChild(row2);
            appendVariantRows(tid, favs);
          }
        });
        positionPopover(addFavBtn);
      };
      favBar.appendChild(addFavBtn);
      pillStarBtn.classList.toggle("active", favOpen);
      positionFavBar();
    }
    function appendVariantRows(tid, favs) {
      const variants = [];
      if (ELLIOTT_TOOL_IDS.includes(tid)) for (const d of FAV_DEGREES) variants.push(`deg:${d}`);
      try {
        const tpls = (typeof loadTemplates === "function" ? loadTemplates() : {})[tid] || {};
        for (const name of Object.keys(tpls)) variants.push(`tpl:${name}`);
      } catch {
      }
      if (!variants.length) return;
      const wrap = document.createElement("div");
      wrap.style.cssText = "display:flex;flex-wrap:wrap;gap:4px;padding:0 8px 6px 36px;";
      for (const v of variants) {
        const entry = `${tid}::${v}`;
        const on = favs.includes(entry);
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "tvd-seg-btn" + (on ? " active" : "");
        chip.style.cssText = "font-size:11px;padding:2px 6px;min-width:0;";
        chip.textContent = favVariantLabel(tid, v);
        chip.title = (on ? tr("favRemoveVariant") : tr("favAddVariant")) + ": " + favVariantTitle(tid, v);
        chip.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          const cur = (state.config.favorites || []).slice();
          const i = cur.indexOf(entry);
          if (i >= 0) cur.splice(i, 1);
          else cur.push(entry);
          state.config.favorites = cur;
          saveConfig();
          chip.classList.toggle("active", i < 0);
          refreshFavBar();
        };
        wrap.appendChild(chip);
      }
      popover.appendChild(wrap);
    }
    pillStarBtn.onclick = (ev) => {
      ev.stopPropagation();
      favOpen = !favOpen;
      if (favOpen && typeof syncTvFavorites === "function") syncTvFavorites();
      saveUiState({ favOpen });
      refreshFavBar();
    };
    function applyPillCollapsed(collapsed) {
      pillCollapsed = collapsed;
      saveUiState({ pillCollapsed: collapsed });
      for (const el2 of pillExpandedChildren) {
        el2.style.display = collapsed ? "none" : "";
      }
      pillLogoBtn.style.display = collapsed ? "inline-flex" : "none";
      pillDrag.style.order = collapsed ? "0" : "";
      pillLogoBtn.style.order = collapsed ? "1" : "";
      pillCfg.style.order = collapsed ? "2" : "";
      pillStarBtn.style.order = collapsed ? "3" : "";
      pillHideBtn.style.order = collapsed ? "4" : "";
      statusPill.style.padding = collapsed ? "2px" : "4px 8px";
      statusPill.style.borderRadius = collapsed ? "11px" : "8px";
      positionFavBar();
    }
    refreshFavBar();
    let logoDownPos = null;
    pillLogoBtn.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      logoDownPos = { x: e.clientX, y: e.clientY };
      const r = statusPill.getBoundingClientRect();
      statusPill.style.transform = "none";
      statusPill.style.left = `${r.left}px`;
      statusPill.style.top = `${r.top}px`;
      statusPill.style.bottom = "auto";
      const dragData = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      const onMove = (me) => {
        const maxX = Math.max(0, window.innerWidth - statusPill.offsetWidth);
        const maxY = Math.max(0, window.innerHeight - statusPill.offsetHeight);
        statusPill.style.left = `${Math.max(0, Math.min(maxX, me.clientX - dragData.dx))}px`;
        statusPill.style.top = `${Math.max(0, Math.min(maxY, me.clientY - dragData.dy))}px`;
      };
      const onUp = (ue) => {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        saveUiState({ pillLeft: statusPill.style.left, pillTop: statusPill.style.top });
        if (logoDownPos && Math.hypot(ue.clientX - logoDownPos.x, ue.clientY - logoDownPos.y) < 5) {
          applyPillCollapsed(false);
        }
        logoDownPos = null;
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    });
    pillCollapseBtn.onclick = () => applyPillCollapsed(true);
    applyPillCollapsed(pillCollapsed);
    document.body.appendChild(statusPill);
    positionFavBar();
    function makeDraggable(handleEl, boxEl, saveKeyPrefix) {
      let dragInfo = null;
      handleEl.addEventListener("mousedown", (e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();
        state.draggingUiBar = true;
        state.hoverId = null;
        const r = boxEl.getBoundingClientRect();
        boxEl.style.transform = "none";
        boxEl.style.left = `${r.left}px`;
        boxEl.style.top = `${r.top}px`;
        boxEl.style.bottom = "auto";
        dragInfo = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      });
      window.addEventListener("mousemove", (e) => {
        if (!dragInfo) return;
        e.stopPropagation();
        e.preventDefault();
        const maxX = Math.max(0, window.innerWidth - boxEl.offsetWidth);
        const maxY = Math.max(0, window.innerHeight - boxEl.offsetHeight);
        boxEl.style.left = `${Math.max(0, Math.min(maxX, e.clientX - dragInfo.dx))}px`;
        boxEl.style.top = `${Math.max(0, Math.min(maxY, e.clientY - dragInfo.dy))}px`;
        if (boxEl === statusPill) positionFavBar();
      }, true);
      window.addEventListener("mouseup", (e) => {
        if (!dragInfo) return;
        e.stopPropagation();
        dragInfo = null;
        state.draggingUiBar = false;
        if (saveKeyPrefix) {
          if (saveKeyPrefix === "fav") favHasCustomPos = true;
          saveUiState({ [`${saveKeyPrefix}Left`]: boxEl.style.left, [`${saveKeyPrefix}Top`]: boxEl.style.top });
        }
      }, true);
    }
    makeDraggable(pillDrag, statusPill, "pill");
    makeDraggable(favDrag, favBar, "fav");
    const propBar = document.createElement("div");
    propBar.id = "tv-draw-propbar";
    propBar.className = "tvd-bar";
    propBar.style.display = "none";
    propBar.style.left = uiSaved.propLeft || "68px";
    propBar.style.top = uiSaved.propTop || "90px";
    const propDrag = document.createElement("div");
    propDrag.className = "tvd-drag";
    propDrag.innerHTML = ICONS.drag;
    propBar.appendChild(propDrag);
    makeDraggable(propDrag, propBar, "prop");
    const propTplBtn = document.createElement("button");
    propTplBtn.className = "tvd-btn";
    propTplBtn.innerHTML = ICONS.template;
    propTplBtn.title = tr("templatesTitle");
    propBar.appendChild(propTplBtn);
    const propColorBtn = document.createElement("button");
    propColorBtn.className = "tvd-prop-btn";
    propColorBtn.style.cssText = "flex-direction:column;gap:1px;padding:2px 6px;height:28px;";
    propColorBtn.title = tr("lineColorTitle");
    const propColorIcon = document.createElement("span");
    propColorIcon.innerHTML = ICONS.pencil;
    propColorIcon.style.lineHeight = "1";
    const propColorSwatch = document.createElement("span");
    propColorSwatch.style.cssText = "width:16px;height:3px;border-radius:1px;display:block;";
    propColorBtn.appendChild(propColorIcon);
    propColorBtn.appendChild(propColorSwatch);
    propBar.appendChild(propColorBtn);
    const propFillBtn = document.createElement("button");
    propFillBtn.className = "tvd-prop-btn";
    propFillBtn.style.cssText = "flex-direction:column;gap:1px;padding:2px 6px;height:28px;";
    propFillBtn.title = tr("bgColorTitle");
    const propFillIcon = document.createElement("span");
    propFillIcon.innerHTML = ICONS.bucket;
    propFillIcon.style.lineHeight = "1";
    const propFillSwatch = document.createElement("span");
    propFillSwatch.style.cssText = "width:16px;height:3px;border-radius:1px;display:block;";
    propFillBtn.appendChild(propFillIcon);
    propFillBtn.appendChild(propFillSwatch);
    propBar.appendChild(propFillBtn);
    const propTextBtn = document.createElement("button");
    propTextBtn.className = "tvd-prop-btn";
    propTextBtn.style.cssText = "flex-direction:column;gap:1px;padding:2px 6px;height:28px;";
    propTextBtn.title = tr("textColorTitle");
    const propTextIcon = document.createElement("span");
    propTextIcon.innerHTML = ICONS.textBtn;
    propTextIcon.style.lineHeight = "1";
    const propTextSwatch = document.createElement("span");
    propTextSwatch.style.cssText = "width:16px;height:3px;border-radius:1px;display:block;background:#d1d4dc;";
    propTextBtn.appendChild(propTextIcon);
    propTextBtn.appendChild(propTextSwatch);
    propBar.appendChild(propTextBtn);
    const propWidthBtn = document.createElement("button");
    propWidthBtn.className = "tvd-prop-btn";
    propWidthBtn.title = tr("lineWidthTitle");
    propBar.appendChild(propWidthBtn);
    const propStyleBtn = document.createElement("button");
    propStyleBtn.className = "tvd-prop-btn";
    propStyleBtn.title = tr("lineStyleTitle");
    propBar.appendChild(propStyleBtn);
    const propSep = document.createElement("div");
    propSep.className = "tvd-sep";
    propBar.appendChild(propSep);
    const propCfgBtn = document.createElement("button");
    propCfgBtn.className = "tvd-btn";
    propCfgBtn.innerHTML = ICONS.settings;
    propCfgBtn.title = tr("settingsBtnTitle");
    propCfgBtn.onclick = () => {
      const s = getSelectedShape();
      if (s) openSettingsModal(s);
    };
    propBar.appendChild(propCfgBtn);
    const propCloneBtn = document.createElement("button");
    propCloneBtn.className = "tvd-btn";
    propCloneBtn.innerHTML = ICONS.clone;
    propCloneBtn.title = tr("cloneTitle");
    propCloneBtn.onclick = cloneSelectedShapes;
    propBar.appendChild(propCloneBtn);
    const propLockBtn = document.createElement("button");
    propLockBtn.className = "tvd-btn";
    propLockBtn.innerHTML = ICONS.lock;
    propLockBtn.title = tr("lockTitle");
    propLockBtn.onclick = toggleLockSelectedShapes;
    propBar.appendChild(propLockBtn);
    const propDelBtn = document.createElement("button");
    propDelBtn.className = "tvd-btn danger";
    propDelBtn.innerHTML = ICONS.trash;
    propDelBtn.title = tr("removeDelTitle");
    propDelBtn.onclick = deleteSelectedShapes;
    propBar.appendChild(propDelBtn);
    document.body.appendChild(propBar);
    const popover = document.createElement("div");
    popover.id = "tv-draw-popover";
    popover.className = "tvd-popover";
    document.body.appendChild(popover);
    function closePopover() {
      popover.style.display = "none";
      popover.style.maxHeight = "";
      popover.style.overflowY = "";
    }
    function positionPopover(anchorEl) {
      const r = anchorEl.getBoundingClientRect();
      popover.style.display = "block";
      const pr = popover.getBoundingClientRect();
      const pad = 8;
      const w = pr.width || 220;
      const h = pr.height || 180;
      const left = Math.max(pad, Math.min(r.left, window.innerWidth - w - pad));
      let top = r.bottom + 6;
      if (top + h > window.innerHeight - pad) {
        const aboveTop = r.top - h - 6;
        if (aboveTop >= pad || r.top > window.innerHeight - r.bottom) {
          top = Math.max(pad, aboveTop);
        } else {
          top = Math.max(pad, window.innerHeight - h - pad);
        }
      }
      popover.style.left = `${left}px`;
      popover.style.top = `${top}px`;
    }
    function hexToHsv(hex) {
      const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "");
      if (!m) return { h: 220, s: 0.84, v: 1 };
      const r = parseInt(m[1], 16) / 255;
      const g = parseInt(m[2], 16) / 255;
      const b = parseInt(m[3], 16) / 255;
      const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
      let h = 0;
      if (d !== 0) {
        if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
        else if (max === g) h = ((b - r) / d + 2) * 60;
        else h = ((r - g) / d + 4) * 60;
      }
      return { h, s: max === 0 ? 0 : d / max, v: max };
    }
    function hsvToHex(h, s, v) {
      const c = v * s;
      const x = c * (1 - Math.abs(h / 60 % 2 - 1));
      const m = v - c;
      let r = 0, g = 0, b = 0;
      if (h < 60) {
        r = c;
        g = x;
      } else if (h < 120) {
        r = x;
        g = c;
      } else if (h < 180) {
        g = c;
        b = x;
      } else if (h < 240) {
        g = x;
        b = c;
      } else if (h < 300) {
        r = x;
        b = c;
      } else {
        r = c;
        b = x;
      }
      const toHex = (n) => Math.round((n + m) * 255).toString(16).padStart(2, "0");
      return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
    }
    function showColorPopover(anchorEl, currentColor, currentOpacity, onPick) {
      popover.innerHTML = "";
      let curHex = /^#[0-9a-f]{6}$/i.test(currentColor || "") ? currentColor : "#2962ff";
      let curOp = currentOpacity !== void 0 ? Number(currentOpacity) : 1;
      let hsv = hexToHsv(curHex);
      const grid = document.createElement("div");
      grid.className = "tvd-color-grid";
      for (const c of TV_PALETTE) {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = "tvd-color-cell" + (c.toLowerCase() === curHex.toLowerCase() ? " selected" : "");
        cell.style.background = c;
        cell.onclick = (ev) => {
          ev.stopPropagation();
          curHex = c;
          onPick(c, curOp);
          closePopover();
        };
        grid.appendChild(cell);
      }
      popover.appendChild(grid);
      const opRow = document.createElement("div");
      opRow.style.cssText = "display:flex;align-items:center;gap:8px;margin-top:10px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.08);font-size:11px;color:#9598a1;";
      const opRange = document.createElement("input");
      opRange.type = "range";
      opRange.className = "tvd-alpha-slider";
      opRange.style.maxWidth = "none";
      opRange.min = "0";
      opRange.max = "100";
      opRange.value = String(Math.round(curOp * 100));
      opRange.style.setProperty("--tvd-alpha-color", curHex);
      const opLbl = document.createElement("span");
      opLbl.style.cssText = "min-width:34px;text-align:right;font-variant-numeric:tabular-nums;";
      opLbl.textContent = `${Math.round(curOp * 100)}%`;
      opRange.oninput = (ev) => {
        ev.stopPropagation();
        curOp = Number(opRange.value) / 100;
        opLbl.textContent = `${opRange.value}%`;
        onPick(curHex, curOp);
      };
      opRow.appendChild(opRange);
      opRow.appendChild(opLbl);
      popover.appendChild(opRow);
      const customRow = document.createElement("div");
      customRow.style.cssText = "display:flex;align-items:center;gap:6px;margin-top:8px;";
      const preview = document.createElement("span");
      preview.style.cssText = `width:26px;height:26px;border-radius:6px;border:1px solid rgba(255,255,255,0.16);background:${curHex};opacity:${curOp};flex-shrink:0;`;
      const hexInp = document.createElement("input");
      hexInp.type = "text";
      hexInp.className = "tvd-input";
      hexInp.style.cssText = "flex:1;height:26px;padding:0 8px;font-family:monospace;font-size:11px;";
      hexInp.value = curHex;
      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "tvd-btn-sec";
      toggleBtn.style.cssText = "width:26px;height:26px;padding:0;display:inline-flex;align-items:center;justify-content:center;font-size:14px;";
      toggleBtn.textContent = "+";
      const hsvPanel = document.createElement("div");
      hsvPanel.style.cssText = "display:none;margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.08);";
      const svBox = document.createElement("div");
      svBox.style.cssText = "position:relative;width:100%;height:112px;border-radius:7px;cursor:crosshair;overflow:hidden;border:1px solid rgba(255,255,255,0.1);";
      const svWhite = document.createElement("div");
      svWhite.style.cssText = "position:absolute;inset:0;background:linear-gradient(to right,#fff,transparent);";
      const svBlack = document.createElement("div");
      svBlack.style.cssText = "position:absolute;inset:0;background:linear-gradient(to top,#000,transparent);";
      const svThumb = document.createElement("div");
      svThumb.style.cssText = "position:absolute;width:12px;height:12px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 3px rgba(0,0,0,0.8);transform:translate(-50%,-50%);pointer-events:none;";
      svBox.appendChild(svWhite);
      svBox.appendChild(svBlack);
      svBox.appendChild(svThumb);
      const hueRange = document.createElement("input");
      hueRange.type = "range";
      hueRange.min = "0";
      hueRange.max = "360";
      hueRange.value = String(Math.round(hsv.h));
      hueRange.style.cssText = "width:100%;height:10px;margin-top:8px;-webkit-appearance:none;appearance:none;border-radius:999px;cursor:pointer;background:linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00);";
      const syncUi = (emit) => {
        svBox.style.background = `hsl(${hsv.h}, 100%, 50%)`;
        svThumb.style.left = `${hsv.s * 100}%`;
        svThumb.style.top = `${(1 - hsv.v) * 100}%`;
        curHex = hsvToHex(hsv.h, hsv.s, hsv.v);
        hexInp.value = curHex;
        preview.style.background = curHex;
        preview.style.opacity = String(curOp);
        opRange.style.setProperty("--tvd-alpha-color", curHex);
        if (emit) onPick(curHex, curOp);
      };
      const pickSv = (ev) => {
        const r = svBox.getBoundingClientRect();
        hsv.s = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
        hsv.v = Math.max(0, Math.min(1, 1 - (ev.clientY - r.top) / r.height));
        syncUi(true);
      };
      svBox.onmousedown = (ev) => {
        ev.stopPropagation();
        pickSv(ev);
        const onMove = (m) => pickSv(m);
        const onUp = () => {
          window.removeEventListener("mousemove", onMove, true);
          window.removeEventListener("mouseup", onUp, true);
        };
        window.addEventListener("mousemove", onMove, true);
        window.addEventListener("mouseup", onUp, true);
      };
      hueRange.oninput = (ev) => {
        ev.stopPropagation();
        hsv.h = Number(hueRange.value);
        syncUi(true);
      };
      hexInp.onchange = () => {
        const v = hexInp.value.trim();
        if (/^#[0-9a-f]{6}$/i.test(v)) {
          curHex = v;
          hsv = hexToHsv(v);
          hueRange.value = String(Math.round(hsv.h));
          syncUi(true);
        }
      };
      toggleBtn.onclick = (ev) => {
        ev.stopPropagation();
        const open = hsvPanel.style.display === "none";
        hsvPanel.style.display = open ? "block" : "none";
        toggleBtn.textContent = open ? "−" : "+";
        syncUi(false);
        positionPopover(anchorEl);
      };
      hsvPanel.appendChild(svBox);
      hsvPanel.appendChild(hueRange);
      customRow.appendChild(preview);
      customRow.appendChild(hexInp);
      customRow.appendChild(toggleBtn);
      popover.appendChild(customRow);
      popover.appendChild(hsvPanel);
      positionPopover(anchorEl);
    }
    function bindPropColorButton(btn2, colorKey, opacityKey, defaultOpacity, fallbackColorFn) {
      btn2.onclick = (e) => {
        e.stopPropagation();
        const selected = getSelectedShapes();
        if (!selected.length) return;
        const s = selected[0];
        let pushed = false;
        showColorPopover(btn2, fallbackColorFn(s), s[opacityKey] ?? defaultOpacity, (c, op) => {
          if (!pushed) {
            pushHistory();
            pushed = true;
          }
          for (const item of selected) {
            item[colorKey] = c;
            item[opacityKey] = op;
            rememberToolPreset(item);
          }
          scheduleSaveDb();
          refreshPropBar();
        });
      };
    }
    bindPropColorButton(propColorBtn, "color", "lineOpacity", 1, (s) => s.color || state.config.color);
    bindPropColorButton(propFillBtn, "fillColor", "fillOpacity", 0.16, (s) => s.fillColor || s.color || state.config.fillColor);
    propWidthBtn.onclick = (e) => {
      e.stopPropagation();
      const selected = getSelectedShapes();
      if (!selected.length) return;
      const s = selected[0];
      popover.innerHTML = "";
      for (const w of [1, 2, 3, 4]) {
        const item = document.createElement("div");
        item.className = "tvd-menu-item" + ((s.lineWidth || 2) === w ? " active" : "");
        item.innerHTML = `<span style="display:inline-block;width:48px;height:${w}px;background:#d1d4dc;border-radius:1px;"></span><span>${w}px</span>`;
        item.onclick = () => {
          pushHistory();
          for (const sh of selected) {
            sh.lineWidth = w;
            rememberToolPreset(sh);
          }
          saveDb();
          refreshPropBar();
          closePopover();
        };
        popover.appendChild(item);
      }
      positionPopover(propWidthBtn);
    };
    propStyleBtn.onclick = (e) => {
      e.stopPropagation();
      const selected = getSelectedShapes();
      if (!selected.length) return;
      const s = selected[0];
      popover.innerHTML = "";
      const styles = [
        { id: "solid", label: tr("solid"), border: "solid" },
        { id: "dash", label: tr("dashed"), border: "dashed" },
        { id: "dot", label: tr("dotted"), border: "dotted" }
      ];
      for (const st of styles) {
        const item = document.createElement("div");
        item.className = "tvd-menu-item" + ((s.lineStyle || "solid") === st.id ? " active" : "");
        item.innerHTML = `<span style="display:inline-block;width:48px;border-top:2px ${st.border} #d1d4dc;"></span><span>${st.label}</span>`;
        item.onclick = () => {
          pushHistory();
          for (const sh of selected) {
            sh.lineStyle = st.id;
            rememberToolPreset(sh);
          }
          saveDb();
          refreshPropBar();
          closePopover();
        };
        popover.appendChild(item);
      }
      positionPopover(propStyleBtn);
    };
    const tvdTooltip = document.createElement("div");
    tvdTooltip.className = "tvd-tooltip";
    document.body.appendChild(tvdTooltip);
    let tipTimer = null;
    let tipTarget = null;
    function hideTvdTooltip() {
      if (tipTimer) {
        clearTimeout(tipTimer);
        tipTimer = null;
      }
      tipTarget = null;
      tvdTooltip.style.display = "none";
    }
    function showTvdTooltip(el2) {
      const raw = el2.getAttribute("data-tvd-tip") || el2.getAttribute("title");
      if (!raw) return;
      if (el2.hasAttribute("title")) {
        el2.setAttribute("data-tvd-tip", raw);
        el2.removeAttribute("title");
      }
      tvdTooltip.innerHTML = "";
      const match = raw.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
      if (match && /^(Ctrl|Alt|Shift|Esc|Del|Backspace|Enter|[A-Z0-9])/i.test(match[2]) && match[2].length <= 18) {
        const labelSpan = document.createElement("span");
        labelSpan.textContent = match[1];
        const kbd = document.createElement("kbd");
        kbd.className = "tvd-tooltip-kbd";
        kbd.textContent = match[2];
        tvdTooltip.appendChild(labelSpan);
        tvdTooltip.appendChild(kbd);
      } else {
        tvdTooltip.textContent = raw;
      }
      tvdTooltip.style.display = "inline-flex";
      const r = el2.getBoundingClientRect();
      const tw = tvdTooltip.offsetWidth;
      const th = tvdTooltip.offsetHeight;
      let left = r.left + r.width / 2 - tw / 2;
      left = Math.max(8, Math.min(window.innerWidth - tw - 8, left));
      let top = r.bottom + 7;
      if (top + th > window.innerHeight - 8) {
        top = Math.max(8, r.top - th - 7);
      }
      tvdTooltip.style.left = `${Math.round(left)}px`;
      tvdTooltip.style.top = `${Math.round(top)}px`;
    }
    document.addEventListener("mouseover", (e) => {
      const et = (
        /** @type {any} */
        e.target
      );
      const t = et && et.closest ? et.closest("#tv-draw-status [title], #tv-draw-status [data-tvd-tip], #tv-draw-propbar [title], #tv-draw-propbar [data-tvd-tip], #tv-draw-favbar [title], #tv-draw-favbar [data-tvd-tip], #tv-draw-replaybar [title], #tv-draw-replaybar [data-tvd-tip], #tv-draw-modal [title], #tv-draw-modal [data-tvd-tip]") : null;
      if (!t) {
        if (tipTarget) hideTvdTooltip();
        return;
      }
      if (t === tipTarget) return;
      hideTvdTooltip();
      tipTarget = t;
      if (t.hasAttribute("title")) {
        t.setAttribute("data-tvd-tip", t.getAttribute("title") || "");
        t.removeAttribute("title");
      }
      tipTimer = setTimeout(() => showTvdTooltip(t), 240);
    }, true);
    document.addEventListener("mouseout", (e) => {
      if (tipTarget && e.relatedTarget && tipTarget.contains(e.relatedTarget)) return;
      if (tipTarget && (!e.relatedTarget || !/** @type {any} */
      e.relatedTarget.closest || /** @type {any} */
      e.relatedTarget.closest("[data-tvd-tip]") !== tipTarget)) {
        hideTvdTooltip();
      }
    }, true);
    document.addEventListener("mousedown", hideTvdTooltip, true);
    window.addEventListener("blur", hideTvdTooltip);
    const TEMPLATES_KEY = "tv_draw_templates_v1";
    function loadTemplates() {
      try {
        return JSON.parse(localStorage.getItem(TEMPLATES_KEY) || "{}");
      } catch {
        return {};
      }
    }
    function saveTemplates(tpls) {
      try {
        localStorage.setItem(TEMPLATES_KEY, JSON.stringify(tpls));
      } catch {
      }
    }
    const TEMPLATE_SKIP_KEYS = /* @__PURE__ */ new Set(["id", "tool", "pts", "points", "name", "locked", "hidden", "tf", "timeframe", "tfMinutes", "ticker"]);
    function extractTemplateProps(s) {
      const out = {};
      for (const [k, v] of Object.entries(s)) {
        if (TEMPLATE_SKIP_KEYS.has(k) || v === void 0) continue;
        if (k === "text" && !v) continue;
        out[k] = typeof v === "object" && v !== null ? JSON.parse(JSON.stringify(v)) : v;
      }
      return out;
    }
    function applyTemplateProps(s, tpl) {
      if (!s || !tpl) return;
      for (const [k, v] of Object.entries(tpl)) {
        if (TEMPLATE_SKIP_KEYS.has(k)) continue;
        if (k === "text" && !v) continue;
        s[k] = typeof v === "object" && v !== null ? JSON.parse(JSON.stringify(v)) : v;
      }
    }
    function openTemplateMenu(anchorEl, shapes, onApplied) {
      const list = (shapes || []).filter(Boolean);
      if (!list.length) return;
      const primary = list[0];
      const tool = primary.tool;
      const renderMenu = (mode, targetName) => {
        const tpls = loadTemplates();
        const toolTpls = tpls[tool] || {};
        popover.innerHTML = "";
        popover.style.maxHeight = "";
        popover.style.overflowY = "";
        popover.style.minWidth = "220px";
        if (mode === "save" || mode === "rename") {
          const box = document.createElement("div");
          box.style.cssText = "padding:6px;display:flex;gap:6px;align-items:center;";
          box.onclick = (ev) => ev.stopPropagation();
          const inp = document.createElement("input");
          inp.type = "text";
          inp.className = "tvd-input";
          inp.style.cssText = "flex:1;min-width:120px;font-size:12px;padding:4px 6px;";
          inp.placeholder = tr("templateNamePlaceholder");
          inp.value = mode === "rename" ? targetName : "";
          const okBtn = document.createElement("button");
          okBtn.type = "button";
          okBtn.className = "tvd-btn-pri";
          okBtn.style.cssText = "padding:4px 8px;font-size:11px;";
          okBtn.textContent = tr("save");
          const commit = () => {
            const name = inp.value.trim();
            if (!name) return;
            if (!tpls[tool]) tpls[tool] = {};
            if (mode === "rename") {
              if (name !== targetName && toolTpls[targetName]) {
                tpls[tool][name] = toolTpls[targetName];
                delete tpls[tool][targetName];
              }
            } else {
              tpls[tool][name] = extractTemplateProps(primary);
            }
            saveTemplates(tpls);
            renderMenu("list");
          };
          okBtn.onclick = commit;
          inp.onkeydown = (ev) => {
            ev.stopPropagation();
            if (ev.key === "Enter") commit();
            else if (ev.key === "Escape") renderMenu("list");
          };
          box.appendChild(inp);
          box.appendChild(okBtn);
          popover.appendChild(box);
          positionPopover(anchorEl);
          setTimeout(() => {
            inp.focus();
            inp.select();
          }, 0);
          return;
        }
        const mkItem = (label, fn) => {
          const item = document.createElement("div");
          item.className = "tvd-menu-item";
          item.textContent = label;
          item.onclick = (ev) => {
            ev.stopPropagation();
            fn();
          };
          popover.appendChild(item);
        };
        mkItem(tr("saveAs"), () => renderMenu("save"));
        mkItem(tr("saveAsDefault"), () => {
          const props = extractTemplateProps(primary);
          if (!tpls[tool]) tpls[tool] = {};
          tpls[tool].__default__ = props;
          saveTemplates(tpls);
          rememberToolPreset(primary);
          for (const k of ["color", "fillColor", "fillOpacity", "lineOpacity", "lineWidth", "lineStyle", "textColor", "fontSize", "showMidline", "rrRatio", "showPriceLabels"]) {
            if (props[k] !== void 0) state.config[k] = props[k];
          }
          saveConfig();
          closePopover();
        });
        mkItem(tr("applyDefaultTemplate"), () => {
          const savedDef = toolTpls.__default__;
          for (const sh of list) {
            if (savedDef) {
              applyTemplateProps(sh, savedDef);
            } else {
              applyTemplateProps(sh, {
                color: state.config.color,
                fillColor: state.config.fillColor,
                fillOpacity: state.config.fillOpacity,
                lineOpacity: state.config.lineOpacity,
                lineWidth: state.config.lineWidth,
                lineStyle: state.config.lineStyle,
                textColor: state.config.textColor,
                fontSize: state.config.fontSize,
                showMidline: state.config.showMidline,
                rrRatio: state.config.rrRatio,
                showPriceLabels: state.config.showPriceLabels
              });
            }
            rememberToolPreset(sh);
          }
          if (onApplied) onApplied();
          closePopover();
        });
        const names = Object.keys(toolTpls).filter((n) => n !== "__default__");
        if (names.length) {
          const hr = document.createElement("div");
          hr.className = "tvd-tpl-divider";
          popover.appendChild(hr);
          const tplList = document.createElement("div");
          tplList.className = "tvd-tpl-list";
          tplList.addEventListener("wheel", (ev) => ev.stopPropagation(), { passive: true });
          for (const name of names) {
            const item = document.createElement("div");
            item.className = "tvd-menu-item tvd-tpl-row";
            const lbl = document.createElement("span");
            lbl.textContent = name;
            lbl.style.cssText = "flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
            const acts = document.createElement("span");
            acts.className = "tvd-tpl-actions";
            const renBtn = document.createElement("button");
            renBtn.type = "button";
            renBtn.className = "tvd-tpl-icon-btn";
            renBtn.title = tr("rename");
            renBtn.textContent = "✎";
            renBtn.onclick = (ev) => {
              ev.stopPropagation();
              renderMenu("rename", name);
            };
            const delBtn = document.createElement("button");
            delBtn.type = "button";
            delBtn.className = "tvd-tpl-icon-btn";
            delBtn.title = tr("delete");
            delBtn.textContent = "✕";
            delBtn.onclick = (ev) => {
              ev.stopPropagation();
              delete tpls[tool][name];
              saveTemplates(tpls);
              renderMenu("list");
            };
            acts.appendChild(renBtn);
            acts.appendChild(delBtn);
            item.appendChild(lbl);
            item.appendChild(acts);
            item.onclick = (ev) => {
              ev.stopPropagation();
              for (const sh of list) {
                applyTemplateProps(sh, toolTpls[name]);
                rememberToolPreset(sh);
              }
              nllLog(`Template applied: ${tool} / ${name}`);
              if (onApplied) onApplied();
              closePopover();
            };
            tplList.appendChild(item);
          }
          popover.appendChild(tplList);
        }
        positionPopover(anchorEl);
      };
      renderMenu("list");
      if (typeof window.__nllSyncCloudTemplates === "function") {
        window.__nllSyncCloudTemplates(tool).then((ok) => {
          if (ok && popover.style.display === "block") {
            setTimeout(() => {
              if (popover.style.display === "block") renderMenu("list");
            }, 500);
          }
        });
      }
    }
    propTplBtn.onclick = (e) => {
      e.stopPropagation();
      openTemplateMenu(propTplBtn, getSelectedShapes(), () => {
        saveDb();
        refreshPropBar();
      });
    };
    const ctxMenu = document.createElement("div");
    ctxMenu.id = "tv-draw-ctx-menu";
    ctxMenu.className = "tvd-ctx-menu";
    document.body.appendChild(ctxMenu);
    const ctxSubmenu = document.createElement("div");
    ctxSubmenu.id = "tv-draw-ctx-submenu";
    ctxSubmenu.className = "tvd-ctx-submenu";
    document.body.appendChild(ctxSubmenu);
    let activeCtxSubRow = null;
    function hideCtxSubmenu() {
      ctxSubmenu.style.display = "none";
      ctxSubmenu.innerHTML = "";
      if (activeCtxSubRow) {
        activeCtxSubRow.classList.remove("open");
        activeCtxSubRow = null;
      }
    }
    function closeShapeContextMenu() {
      hideCtxSubmenu();
      ctxMenu.style.display = "none";
      ctxMenu.innerHTML = "";
    }
    function formatResLabel(res) {
      if (!res) return "";
      if (/^\d+$/.test(res)) {
        const m = parseInt(res, 10);
        return m >= 60 && m % 60 === 0 ? `${m / 60}H` : `${m}m`;
      }
      return res;
    }
    function addCtxItem(parent, opts) {
      const row2 = document.createElement("div");
      row2.className = "tvd-ctx-item" + (opts.disabled ? " disabled" : "") + (opts.danger ? " danger" : "");
      if (opts.checkable) {
        const chk = document.createElement("span");
        chk.className = "tvd-ctx-check";
        chk.textContent = opts.checked ? "✓" : "";
        row2.appendChild(chk);
      } else if (opts.icon !== void 0) {
        const ico = document.createElement("span");
        ico.className = "tvd-ctx-ico";
        ico.innerHTML = opts.icon || "";
        row2.appendChild(ico);
      }
      const lbl = document.createElement("span");
      lbl.className = "tvd-ctx-lbl";
      lbl.textContent = opts.label;
      row2.appendChild(lbl);
      if (opts.shortcut) {
        const sc = document.createElement("span");
        sc.className = "tvd-ctx-shortcut";
        sc.textContent = opts.shortcut;
        row2.appendChild(sc);
      }
      if (opts.hasSubmenu) {
        const arr = document.createElement("span");
        arr.className = "tvd-ctx-arrow";
        arr.textContent = "›";
        row2.appendChild(arr);
      }
      if (!opts.disabled) {
        row2.onmouseenter = () => {
          if (parent === ctxMenu) {
            if (opts.onHover) opts.onHover(row2);
            else hideCtxSubmenu();
          }
        };
        row2.onclick = (ev) => {
          ev.stopPropagation();
          if (opts.onClick) opts.onClick(row2);
        };
      }
      parent.appendChild(row2);
      return row2;
    }
    function addCtxSep(parent) {
      const sep = document.createElement("div");
      sep.className = "tvd-ctx-sep";
      parent.appendChild(sep);
    }
    function showCtxSubmenu(rowEl, buildFn) {
      hideCtxSubmenu();
      activeCtxSubRow = rowEl;
      rowEl.classList.add("open");
      buildFn(ctxSubmenu);
      ctxSubmenu.style.display = "block";
      const rr = rowEl.getBoundingClientRect();
      const sr = ctxSubmenu.getBoundingClientRect();
      const pad = 8;
      let left = rr.right + 2;
      if (left + sr.width > window.innerWidth - pad) {
        left = Math.max(pad, rr.left - sr.width - 2);
      }
      let top = rr.top - 4;
      if (top + sr.height > window.innerHeight - pad) {
        top = Math.max(pad, window.innerHeight - sr.height - pad);
      }
      ctxSubmenu.style.left = `${left}px`;
      ctxSubmenu.style.top = `${top}px`;
    }
    function openShapeContextMenu(clientX, clientY) {
      closePopover();
      closeShapeContextMenu();
      const selected = getSelectedShapes();
      if (!selected.length) return;
      const primary = getSelectedShape() || selected[0];
      const shapes = getShapes();
      const selectedSet = new Set(selected.map((s) => s.id));
      const ord = getVisualOrderState(shapes, selectedSet);
      const allLocked = selected.every((s) => !!s.locked);
      if (isAlertSupportedTool(primary.tool)) {
        const hasAl = !!(primary.alert && primary.alert.enabled);
        const tplKey = hasAl ? tr("ctxEditAlert") : tr("ctxAddAlert");
        addCtxItem(ctxMenu, {
          icon: ICONS.alert,
          label: tplKey.replace("{tool}", trTool(primary.tool).toLowerCase()),
          shortcut: "Alt+A",
          onClick: () => {
            closeShapeContextMenu();
            if (typeof openAlertModal === "function") openAlertModal(primary);
          }
        });
        addCtxSep(ctxMenu);
      }
      const buildTemplateSubmenu = (sub) => {
        sub.innerHTML = "";
        const tool = primary.tool;
        const tpls = loadTemplates();
        const toolTpls = tpls[tool] || {};
        addCtxItem(sub, {
          label: tr("saveAs"),
          onClick: () => {
            const rect = activeCtxSubRow ? activeCtxSubRow.getBoundingClientRect() : ctxMenu.getBoundingClientRect();
            closeShapeContextMenu();
            openTemplateMenu({ getBoundingClientRect: () => rect }, selected, () => {
              saveDb();
              refreshPropBar();
            });
          }
        });
        addCtxItem(sub, {
          label: tr("saveAsDefault"),
          onClick: () => {
            const props = extractTemplateProps(primary);
            if (!tpls[tool]) tpls[tool] = {};
            tpls[tool].__default__ = props;
            saveTemplates(tpls);
            rememberToolPreset(primary);
            for (const k of ["color", "fillColor", "fillOpacity", "lineOpacity", "lineWidth", "lineStyle", "textColor", "fontSize", "showMidline", "rrRatio", "showPriceLabels"]) {
              if (props[k] !== void 0) state.config[k] = props[k];
            }
            saveConfig();
            closeShapeContextMenu();
          }
        });
        addCtxItem(sub, {
          label: tr("applyDefaultTemplate"),
          onClick: () => {
            pushHistory();
            const savedDef = toolTpls.__default__;
            for (const sh of selected) {
              if (savedDef) {
                applyTemplateProps(sh, savedDef);
              } else {
                applyTemplateProps(sh, {
                  color: state.config.color,
                  fillColor: state.config.fillColor,
                  fillOpacity: state.config.fillOpacity,
                  lineOpacity: state.config.lineOpacity,
                  lineWidth: state.config.lineWidth,
                  lineStyle: state.config.lineStyle,
                  textColor: state.config.textColor,
                  fontSize: state.config.fontSize,
                  showMidline: state.config.showMidline,
                  rrRatio: state.config.rrRatio,
                  showPriceLabels: state.config.showPriceLabels
                });
              }
              rememberToolPreset(sh);
            }
            saveDb();
            refreshPropBar();
            closeShapeContextMenu();
          }
        });
        const names = Object.keys(toolTpls).filter((n) => n !== "__default__");
        if (names.length) {
          addCtxSep(sub);
          for (const name of names) {
            addCtxItem(sub, {
              label: name,
              onClick: () => {
                pushHistory();
                for (const sh of selected) {
                  applyTemplateProps(sh, toolTpls[name]);
                  rememberToolPreset(sh);
                }
                saveDb();
                refreshPropBar();
                closeShapeContextMenu();
              }
            });
          }
        }
      };
      addCtxItem(ctxMenu, {
        icon: ICONS.template,
        label: tr("templatesTitle"),
        hasSubmenu: true,
        onHover: (rowEl) => showCtxSubmenu(rowEl, buildTemplateSubmenu),
        onClick: (rowEl) => rowEl.onmouseenter()
      });
      addCtxItem(ctxMenu, {
        icon: ICONS.layers,
        label: tr("ctxVisualOrder"),
        hasSubmenu: true,
        onHover: (rowEl) => {
          showCtxSubmenu(rowEl, (sub) => {
            addCtxItem(sub, {
              label: tr("ctxBringToFront"),
              disabled: !ord.canFront,
              onClick: () => {
                reorderSelectedShapes("front");
                closeShapeContextMenu();
              }
            });
            addCtxItem(sub, {
              label: tr("ctxSendToBack"),
              disabled: !ord.canBack,
              onClick: () => {
                reorderSelectedShapes("back");
                closeShapeContextMenu();
              }
            });
            addCtxItem(sub, {
              label: tr("ctxBringForward"),
              disabled: !ord.canFront,
              onClick: () => {
                reorderSelectedShapes("forward");
                closeShapeContextMenu();
              }
            });
            addCtxItem(sub, {
              label: tr("ctxSendBackward"),
              disabled: !ord.canBack,
              onClick: () => {
                reorderSelectedShapes("backward");
                closeShapeContextMenu();
              }
            });
          });
        },
        onClick: (rowEl) => rowEl.onmouseenter()
      });
      const buildIntervalSubmenu = (sub) => {
        sub.innerHTML = "";
        const curRes = getCurrentResolution();
        const allVis = selected.every((s) => s.visAllTimeframes !== false);
        addCtxItem(sub, {
          checkable: true,
          checked: allVis,
          label: tr("ctxAllIntervals"),
          onClick: () => {
            pushHistory();
            for (const s of selected) {
              s.visAllTimeframes = true;
              delete s.visIntervals;
            }
            saveDb();
            closeShapeContextMenu();
          }
        });
        if (curRes) {
          addCtxItem(sub, {
            checkable: true,
            checked: !allVis && selected.every((s) => Array.isArray(s.visIntervals) && s.visIntervals.length === 1 && s.visIntervals[0] === curRes),
            label: `${tr("ctxCurrentIntervalOnly")} (${formatResLabel(curRes)})`,
            onClick: () => {
              pushHistory();
              for (const s of selected) {
                s.visAllTimeframes = false;
                s.visIntervals = [curRes];
              }
              saveDb();
              closeShapeContextMenu();
            }
          });
        }
        addCtxSep(sub);
        const intervals = [
          ["1", "1m"],
          ["3", "3m"],
          ["5", "5m"],
          ["15", "15m"],
          ["30", "30m"],
          ["60", "1H"],
          ["240", "4H"],
          ["1D", "1D"],
          ["1W", "1W"],
          ["1M", "1M"]
        ];
        if (curRes && !intervals.some(([r]) => r === curRes)) {
          intervals.unshift([curRes, formatResLabel(curRes)]);
        }
        for (const [resCode, resLabel] of intervals) {
          const isChecked = !allVis && selected.every((s) => Array.isArray(s.visIntervals) && s.visIntervals.includes(resCode));
          addCtxItem(sub, {
            checkable: true,
            checked: isChecked,
            label: resLabel,
            onClick: () => {
              pushHistory();
              for (const s of selected) {
                const cur = Array.isArray(s.visIntervals) ? [...s.visIntervals] : s.visAllTimeframes === false ? [] : [curRes].filter(Boolean);
                s.visAllTimeframes = false;
                const idx = cur.indexOf(resCode);
                if (idx >= 0) cur.splice(idx, 1);
                else cur.push(resCode);
                s.visIntervals = cur;
              }
              saveDb();
              buildIntervalSubmenu(sub);
            }
          });
        }
      };
      addCtxItem(ctxMenu, {
        icon: ICONS.clock,
        label: tr("ctxVisibilityIntervals"),
        hasSubmenu: true,
        onHover: (rowEl) => showCtxSubmenu(rowEl, buildIntervalSubmenu),
        onClick: (rowEl) => rowEl.onmouseenter()
      });
      addCtxItem(ctxMenu, {
        icon: ICONS.tree,
        label: tr("ctxObjectTree"),
        onClick: () => {
          closeShapeContextMenu();
          if (typeof openObjectTreeModal === "function") openObjectTreeModal();
        }
      });
      addCtxSep(ctxMenu);
      addCtxItem(ctxMenu, {
        icon: ICONS.clone,
        label: tr("ctxClone"),
        shortcut: state.config.shortcuts.duplicate || "Ctrl+D",
        onClick: () => {
          cloneSelectedShapes();
          closeShapeContextMenu();
        }
      });
      addCtxItem(ctxMenu, {
        icon: ICONS.copy,
        label: tr("ctxCopy"),
        shortcut: "Ctrl+C",
        onClick: () => {
          copySelectedShapes();
          closeShapeContextMenu();
        }
      });
      if (Array.isArray(state.clipboard) && state.clipboard.length) {
        addCtxItem(ctxMenu, {
          icon: "",
          label: tr("ctxPaste"),
          shortcut: "Ctrl+V",
          onClick: () => {
            pasteClipboardShapes();
            closeShapeContextMenu();
          }
        });
      }
      addCtxSep(ctxMenu);
      addCtxItem(ctxMenu, {
        icon: allLocked ? ICONS.unlock : ICONS.lock,
        label: allLocked ? tr("ctxUnlock") : tr("ctxLock"),
        onClick: () => {
          toggleLockSelectedShapes();
          closeShapeContextMenu();
        }
      });
      addCtxItem(ctxMenu, {
        icon: ICONS.eyeOff,
        label: tr("ctxHide"),
        onClick: () => {
          hideSelectedShapes();
          closeShapeContextMenu();
        }
      });
      addCtxItem(ctxMenu, {
        icon: ICONS.trash,
        label: tr("ctxRemove"),
        shortcut: "Del",
        danger: true,
        onClick: () => {
          deleteSelectedShapes();
          closeShapeContextMenu();
        }
      });
      addCtxSep(ctxMenu);
      addCtxItem(ctxMenu, {
        icon: ICONS.settings,
        label: tr("ctxSettings"),
        onClick: () => {
          closeShapeContextMenu();
          openSettingsModal(primary);
        }
      });
      ctxMenu.style.display = "block";
      const mr = ctxMenu.getBoundingClientRect();
      const pad = 8;
      const left = Math.max(pad, Math.min(clientX, window.innerWidth - mr.width - pad));
      const top = Math.max(pad, Math.min(clientY, window.innerHeight - mr.height - pad));
      ctxMenu.style.left = `${left}px`;
      ctxMenu.style.top = `${top}px`;
    }
    let activeInlineEditorCleanup = null;
    function openInlineShapeTextEditor(shape, clientX, clientY, opts) {
      if (!shape) return;
      if (activeInlineEditorCleanup) activeInlineEditorCleanup(true);
      const options = opts || {};
      const isTable = shape.tool === "table";
      const cellRow = isTable ? options.row ?? shape._activeCell?.r ?? 0 : 0;
      const cellCol = isTable ? options.col ?? shape._activeCell?.c ?? 0 : 0;
      if (isTable) shape._activeCell = { r: cellRow, c: cellCol };
      const preSnap = JSON.stringify(getShapes());
      const origText = isTable ? String(shape.cells && shape.cells[cellRow] && shape.cells[cellRow][cellCol] || "") : String(shape.text || "");
      shape._editingText = true;
      const fontFamily = UI_FONT_STACK;
      const fSize = shape.fontSize || (shape.tool === "text" ? 16 : shape.tool === "comment" ? 15 : shape.tool === "signpost" ? 13 : 14);
      const fWeight = shape.boldText ? "700" : "400";
      const fStyle = shape.italicText ? "italic" : "normal";
      const lhPx = Math.ceil(fSize * 1.3);
      const ta = document.createElement("textarea");
      ta.className = "tvd-inline-ta";
      ta.placeholder = isTable ? "" : "Add text";
      ta.value = origText;
      ta.rows = 1;
      ta.spellcheck = false;
      const isMultilineAnnotation = ["text", "textnote", "pricenote", "note", "callout", "comment", "signpost"].includes(shape.tool);
      const shouldRemoveIfEmpty = shape.tool === "text" || options.isNew && ["callout", "textnote", "comment", "signpost"].includes(shape.tool);
      ta.placeholder = "";
      const getEditBox = () => {
        const baseRect = typeof overlay !== "undefined" && overlay ? overlay.getBoundingClientRect() : chartRect;
        if (isTable && shape._tableCells) {
          const cr = shape._tableCells.find((c) => c.r === cellRow && c.c === cellCol);
          if (cr) {
            return {
              left: baseRect.left + cr.x + 6,
              top: baseRect.top + cr.y + 4,
              w: Math.max(36, cr.w - 12),
              h: Math.max(lhPx + 4, cr.h - 8),
              align: shape.horzAlign || shape.textAlign || "left",
              color: shape.textColor || "#131722"
            };
          }
        }
        if (shape._textEditRect) {
          const r = shape._textEditRect;
          if (r.tx != null && r.ty != null) {
            return {
              left: baseRect.left + r.tx,
              top: baseRect.top + r.ty,
              w: Math.max(52, r.w),
              h: Math.max(lhPx + 2, r.h),
              align: r.align || shape.textAlign || "center",
              vAlign: r.vAlign || shape.textVAlign || "top",
              rot: r.rot || 0,
              anchored: true,
              color: r.color || shape.textColor || "#d1d4dc"
            };
          }
          return {
            left: baseRect.left + r.x,
            top: baseRect.top + r.y,
            w: Math.max(52, r.w),
            h: Math.max(lhPx + 2, r.h),
            align: r.align || shape.textAlign || "left",
            rot: 0,
            anchored: false,
            color: r.color || shape.textColor || "#d1d4dc"
          };
        }
        return {
          left: Math.max(24, Math.min(clientX, window.innerWidth - 160)),
          top: Math.max(24, Math.min(clientY - lhPx / 2, window.innerHeight - 40)),
          w: 110,
          h: lhPx + 4,
          align: shape.textAlign || "left",
          rot: 0,
          anchored: false,
          color: shape.textColor || state.config.textColor || "#d1d4dc"
        };
      };
      const box0 = getEditBox();
      const activeCaretColor = box0.color === "#ffffff" ? "#ffffff" : "#2962ff";
      Object.assign(ta.style, {
        position: "fixed",
        left: `${box0.left}px`,
        top: `${box0.top}px`,
        width: `${box0.w}px`,
        height: `${box0.h}px`,
        transformOrigin: "0 0",
        transform: "none",
        zIndex: "100030",
        background: "transparent",
        color: box0.color,
        caretColor: !isTable && !origText ? "transparent" : activeCaretColor,
        border: "none",
        borderRadius: "0",
        padding: box0.anchored ? "2px 6px" : "0",
        margin: "0",
        textIndent: "0",
        letterSpacing: "normal",
        minWidth: "0",
        minHeight: "0",
        maxWidth: "none",
        maxHeight: "none",
        fontSize: `${fSize}px`,
        fontWeight: fWeight,
        fontStyle: fStyle,
        fontFamily,
        lineHeight: `${lhPx}px`,
        textAlign: box0.align,
        outline: "none",
        resize: "none",
        overflow: "hidden",
        whiteSpace: "pre",
        boxSizing: "border-box"
      });
      let ghost = null;
      if (!isTable) {
        ghost = document.createElement("div");
        ghost.style.cssText = ta.style.cssText;
        ghost.style.zIndex = "100029";
        ghost.style.pointerEvents = "none";
        ghost.style.opacity = "0.78";
        ghost.style.caretColor = "transparent";
        const labelNode = document.createTextNode("Add text");
        const caretNode = document.createElement("span");
        caretNode.className = "tvd-fake-caret";
        caretNode.style.background = activeCaretColor;
        ghost.appendChild(labelNode);
        ghost.appendChild(caretNode);
        ghost.style.display = origText ? "none" : "block";
      }
      const syncGhostVisibility = () => {
        if (!ghost) return;
        const empty = ta.value.length === 0;
        ghost.style.display = empty ? "block" : "none";
        ta.style.caretColor = empty ? "transparent" : activeCaretColor;
      };
      const measureCtx = document.createElement("canvas").getContext("2d");
      const syncLayout = () => {
        if (done) return;
        const lines = (ta.value || (!isTable ? "Add text" : " ")).split("\n");
        let maxW = 48;
        if (measureCtx) {
          measureCtx.font = `${fStyle} ${fWeight} ${fSize}px ${fontFamily}`;
          for (const l of lines) maxW = Math.max(maxW, Math.ceil(measureCtx.measureText(l).width));
        }
        const box = getEditBox();
        const w = isTable ? box.w : Math.max(box.w, maxW + 10);
        const h = Math.max(box.h, lines.length * lhPx + 2);
        ta.style.left = `${box.left}px`;
        ta.style.top = `${box.top}px`;
        ta.style.width = `${w}px`;
        ta.style.height = `${h}px`;
        if (box.anchored) {
          const padX = 6;
          const padY = 2;
          const boxW = w + padX * 2;
          const boxH = h + padY * 2;
          ta.style.width = `${boxW}px`;
          ta.style.height = `${boxH}px`;
          const bLeft = (box.align === "left" ? 0 : box.align === "right" ? -w : -w / 2) - padX;
          const bTop = (box.vAlign === "bottom" ? 6 : box.vAlign === "middle" ? -h / 2 : -6 - h) - padY;
          ta.style.transform = box.rot ? `rotate(${box.rot}rad) translate(${bLeft}px, ${bTop}px)` : `translate(${bLeft}px, ${bTop}px)`;
        } else {
          ta.style.transform = "none";
        }
        if (ghost) {
          ghost.style.left = ta.style.left;
          ghost.style.top = ta.style.top;
          ghost.style.width = ta.style.width;
          ghost.style.height = ta.style.height;
          ghost.style.transform = ta.style.transform;
        }
      };
      const syncLoop = () => {
        if (done) return;
        syncLayout();
        requestAnimationFrame(syncLoop);
      };
      ta.addEventListener("input", () => {
        if (isTable) {
          if (!Array.isArray(shape.cells)) shape.cells = [];
          if (!Array.isArray(shape.cells[cellRow])) shape.cells[cellRow] = [];
          shape.cells[cellRow][cellCol] = ta.value;
        } else {
          shape.text = ta.value;
        }
        syncGhostVisibility();
        syncLayout();
      });
      for (const evName of ["mousedown", "pointerdown", "dblclick"]) {
        ta.addEventListener(evName, (ev) => ev.stopPropagation());
      }
      if (ghost) document.body.appendChild(ghost);
      document.body.appendChild(ta);
      let done = false;
      syncLayout();
      requestAnimationFrame(syncLoop);
      setTimeout(() => {
        if (done) return;
        ta.focus();
        const len = ta.value.length;
        ta.setSelectionRange(len, len);
      }, 0);
      const commit = (save, nextCell = null) => {
        if (done) return;
        done = true;
        activeInlineEditorCleanup = null;
        delete shape._editingText;
        const rawVal = ta.value;
        const val = !isTable && !rawVal.trim() ? "" : rawVal;
        if (ghost) ghost.remove();
        ta.remove();
        if (!save) {
          if (isTable && shape.cells?.[cellRow]) shape.cells[cellRow][cellCol] = origText;
          else {
            shape.text = origText;
            if (shouldRemoveIfEmpty && !origText.trim()) {
              state.db[state.ticker] = getShapes().filter((x) => x.id !== shape.id);
              clearSelection();
              saveDb();
              refreshStatus();
            }
          }
          refreshPropBar();
          return;
        }
        if (!isTable && shouldRemoveIfEmpty && !val.trim()) {
          state.db[state.ticker] = getShapes().filter((x) => x.id !== shape.id);
          clearSelection();
          saveDb();
          refreshStatus();
          refreshPropBar();
          return;
        }
        if (val !== origText) {
          if (isTable) {
            if (!Array.isArray(shape.cells)) shape.cells = [];
            if (!Array.isArray(shape.cells[cellRow])) shape.cells[cellRow] = [];
            shape.cells[cellRow][cellCol] = val;
          } else {
            shape.text = val;
          }
          pushHistory(preSnap);
          saveDb();
          refreshPropBar();
        }
        if (nextCell && isTable) {
          setTimeout(() => openInlineShapeTextEditor(shape, clientX, clientY, nextCell), 0);
        }
      };
      activeInlineEditorCleanup = commit;
      ta.addEventListener("keydown", (ke) => {
        ke.stopPropagation();
        if (ke.key === "Escape") {
          ke.preventDefault();
          commit(false);
        } else if (ke.key === "Enter") {
          if (isTable) {
            if (!ke.shiftKey) {
              ke.preventDefault();
              if (ke.ctrlKey || ke.metaKey) {
                commit(true);
              } else {
                const rows = shape.rowsCount || shape.cells.length || 3;
                if (cellRow + 1 < rows) commit(true, { row: cellRow + 1, col: cellCol });
                else commit(true);
              }
            }
          } else if (isMultilineAnnotation) {
            if (ke.ctrlKey || ke.metaKey) {
              ke.preventDefault();
              commit(true);
            } else {
              requestAnimationFrame(syncLayout);
            }
          } else if (!ke.shiftKey) {
            ke.preventDefault();
            commit(true);
          }
        } else if (ke.key === "Tab" && isTable) {
          ke.preventDefault();
          const rows = shape.rowsCount || shape.cells.length || 3;
          const cols = shape.colsCount || shape.cells[0] && shape.cells[0].length || 3;
          const idx = cellRow * cols + cellCol + (ke.shiftKey ? -1 : 1);
          const total = rows * cols;
          const nextIdx = (idx + total) % total;
          commit(true, { row: Math.floor(nextIdx / cols), col: nextIdx % cols });
        }
      });
      ta.addEventListener("blur", () => commit(true));
    }
    propTextBtn.onclick = (e) => {
      e.stopPropagation();
      const selected = getSelectedShapes();
      if (!selected.length) return;
      const s = selected[0];
      showColorPopover(propTextBtn, s.textColor || "#d1d4dc", void 0, (c) => {
        pushHistory();
        for (const item of selected) {
          item.textColor = c;
          rememberToolPreset(item);
        }
        saveDb();
        refreshPropBar();
      });
      const txtWrap = document.createElement("div");
      txtWrap.style.cssText = "margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid #2e2e2e;";
      const txtInp = document.createElement("input");
      txtInp.type = "text";
      txtInp.className = "tvd-input";
      txtInp.placeholder = tr("addEditTextPlaceholder");
      txtInp.style.cssText = "width:100%;font-size:12px;";
      txtInp.value = s.text || "";
      const preSnap = JSON.stringify(getShapes());
      txtInp.oninput = () => {
        s.text = txtInp.value;
      };
      txtInp.onchange = () => {
        if (preSnap !== JSON.stringify(getShapes())) pushHistory(preSnap);
        saveDb();
      };
      txtInp.onkeydown = (ke) => {
        ke.stopPropagation();
        if (ke.key === "Enter") {
          if (preSnap !== JSON.stringify(getShapes())) pushHistory(preSnap);
          saveDb();
          closePopover();
        } else if (ke.key === "Escape") {
          closePopover();
        }
      };
      txtWrap.appendChild(txtInp);
      popover.prepend(txtWrap);
      setTimeout(() => txtInp.focus(), 0);
    };
    const REPLAY_SPEEDS = [
      { label: "0.5x", ms: 1e3 },
      { label: "1x", ms: 500 },
      { label: "2x", ms: 250 },
      { label: "4x", ms: 120 },
      { label: "8x", ms: 60 }
    ];
    const replayBar = document.createElement("div");
    replayBar.id = "tv-draw-replaybar";
    replayBar.className = "tvd-bar";
    replayBar.style.display = "none";
    replayBar.style.left = uiSaved.replayLeft || "50%";
    replayBar.style.top = uiSaved.replayTop || "calc(100% - 110px)";
    if (!uiSaved.replayLeft) replayBar.style.transform = "translateX(-50%)";
    const replayDrag = document.createElement("div");
    replayDrag.className = "tvd-drag";
    replayDrag.innerHTML = ICONS.drag;
    replayBar.appendChild(replayDrag);
    const replayJumpBtn = document.createElement("button");
    replayJumpBtn.className = "tvd-btn";
    replayJumpBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>`;
    replayJumpBtn.title = tr("replayJump");
    replayJumpBtn.onclick = () => startReplayPick();
    replayBar.appendChild(replayJumpBtn);
    const replayPrevBtn = document.createElement("button");
    replayPrevBtn.className = "tvd-btn";
    replayPrevBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="19 20 9 12 19 4 19 20"/><line x1="5" y1="19" x2="5" y2="5"/></svg>`;
    replayPrevBtn.title = tr("replayPrev");
    replayPrevBtn.onclick = () => stepReplay(-1);
    replayBar.appendChild(replayPrevBtn);
    const replayPlayBtn = document.createElement("button");
    replayPlayBtn.className = "tvd-btn";
    replayPlayBtn.onclick = () => toggleReplayPlay();
    replayBar.appendChild(replayPlayBtn);
    const replayNextBtn = document.createElement("button");
    replayNextBtn.className = "tvd-btn";
    replayNextBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" y1="5" x2="19" y2="19"/></svg>`;
    replayNextBtn.title = tr("replayNext");
    replayNextBtn.onclick = () => stepReplay(1);
    replayBar.appendChild(replayNextBtn);
    const replaySpeedBtn = document.createElement("button");
    replaySpeedBtn.className = "tvd-prop-btn";
    replaySpeedBtn.style.cssText = "font-size:11px;font-weight:600;padding:0 7px;height:22px;border-radius:4px;min-width:34px;";
    replaySpeedBtn.onclick = () => {
      state.replay.speedIdx = (state.replay.speedIdx + 1) % REPLAY_SPEEDS.length;
      if (state.replay.playing) {
        pauseReplay();
        playReplay();
      }
      refreshReplayBar();
    };
    replayBar.appendChild(replaySpeedBtn);
    const replayIndiBtn = document.createElement("button");
    replayIndiBtn.className = "tvd-prop-btn";
    replayIndiBtn.style.cssText = "font-size:11px;font-weight:600;padding:0 7px;height:22px;border-radius:4px;";
    replayIndiBtn.textContent = tr("replayIndiBadge");
    replayIndiBtn.title = tr("replayHideIndi");
    replayIndiBtn.onclick = () => {
      state.replay.hideIndicators = !state.replay.hideIndicators;
      refreshReplayBar();
    };
    replayBar.appendChild(replayIndiBtn);
    const replayInfo = document.createElement("span");
    replayInfo.style.cssText = "font-size:11px;color:#b2b5be;padding:0 6px;white-space:nowrap;font-variant-numeric:tabular-nums;";
    replayBar.appendChild(replayInfo);
    const replayCloseBtn = document.createElement("button");
    replayCloseBtn.className = "tvd-btn danger";
    replayCloseBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
    replayCloseBtn.title = tr("replayExit");
    replayCloseBtn.onclick = () => stopReplay();
    replayBar.appendChild(replayCloseBtn);
    document.body.appendChild(replayBar);
    makeDraggable(replayDrag, replayBar, "replay");
    function formatReplayTime(ts) {
      if (ts == null || !Number.isFinite(ts)) return "";
      const d = new Date(ts * 1e3);
      const pad = (n) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }
    function refreshReplayBar() {
      const r = state.replay;
      pillReplayBtn.classList.toggle("active", !!r.active);
      if (!r.active) {
        replayBar.style.display = "none";
        return;
      }
      replayBar.style.display = "flex";
      replayJumpBtn.classList.toggle("active", !!r.picking);
      replayPlayBtn.innerHTML = r.playing ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>` : `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>`;
      replayPlayBtn.title = r.playing ? tr("replayPause") : tr("replayPlay");
      replaySpeedBtn.textContent = REPLAY_SPEEDS[r.speedIdx]?.label || "1x";
      replayIndiBtn.classList.toggle("active", r.hideIndicators !== false);
      replayIndiBtn.style.textDecoration = r.hideIndicators !== false ? "none" : "line-through";
      if (r.picking) {
        replayInfo.textContent = tr("replayPickHint");
      } else if (r.cutTime != null) {
        replayInfo.textContent = formatReplayTime(r.cutTime);
      } else {
        replayInfo.textContent = "";
      }
    }
    function pauseReplay() {
      if (state.replay.timer) {
        clearInterval(state.replay.timer);
        state.replay.timer = null;
      }
      state.replay.playing = false;
    }
    function playReplay() {
      if (!state.replay.active || state.replay.cutTime == null) return;
      pauseReplay();
      state.replay.playing = true;
      const ms = REPLAY_SPEEDS[state.replay.speedIdx]?.ms || 500;
      state.replay.timer = setInterval(() => {
        if (!stepReplay(1)) {
          pauseReplay();
          refreshReplayBar();
        }
      }, ms);
      refreshReplayBar();
    }
    function toggleReplayPlay() {
      if (state.replay.picking || state.replay.cutTime == null) return;
      if (state.replay.playing) {
        pauseReplay();
        refreshReplayBar();
      } else {
        playReplay();
      }
    }
    function startReplayPick() {
      pauseReplay();
      state.replay.active = true;
      state.replay.picking = true;
      state.replay.hoverIdx = null;
      selectTool("cursor");
      refreshReplayBar();
    }
    function setReplayCut(idx) {
      const tv = tvChart();
      if (!tv) return;
      const bars = tv.series.bars();
      const firstIdx = bars.firstIndex();
      const lastIdx = bars.lastIndex();
      const clamped = Math.max(firstIdx, Math.min(lastIdx, Math.round(idx)));
      const t = timeAtIndex(tv, clamped);
      if (t == null) return;
      state.replay.active = true;
      state.replay.picking = false;
      state.replay.cutTime = t;
      state.replay.hoverIdx = null;
      refreshReplayBar();
    }
    function stepReplay(delta) {
      const tv = tvChart();
      if (!tv || state.replay.cutTime == null) return false;
      const bars = tv.series.bars();
      const firstIdx = bars.firstIndex();
      const lastIdx = bars.lastIndex();
      const curIdx = timeToBarIndex(tv, state.replay.cutTime);
      if (curIdx == null) return false;
      const next = Math.max(firstIdx, Math.min(lastIdx, curIdx + delta));
      if (next === curIdx && delta > 0 && next >= lastIdx) return false;
      const nextT = timeAtIndex(tv, next);
      if (nextT == null) return false;
      state.replay.cutTime = nextT;
      try {
        const cutX = tv.ts.indexToCoordinate(next);
        if (Number.isFinite(cutX) && (cutX > chartRect.width - 70 || cutX < 40)) {
          const curRight = tv.ts.coordinateToFloatIndex(chartRect.width);
          const curLeft = tv.ts.coordinateToFloatIndex(0);
          const span = Math.max(10, curRight - curLeft);
          if (typeof tv.c.setVisibleRange === "function") {
            const fromIdx = Math.round(next - span * 0.65);
            const toIdx = Math.round(next + span * 0.35);
            const fromT = timeAtIndex(tv, Math.max(firstIdx, fromIdx)) || timeAtIndex(tv, firstIdx);
            const toT = timeAtIndex(tv, Math.min(lastIdx, toIdx)) || timeAtIndex(tv, lastIdx);
            if (fromT && toT && toT > fromT) tv.c.setVisibleRange({ from: fromT, to: toT });
          }
        }
      } catch {
      }
      refreshReplayBar();
      return next < lastIdx || delta < 0;
    }
    function stopReplay() {
      pauseReplay();
      state.replay.active = false;
      state.replay.picking = false;
      state.replay.cutTime = null;
      state.replay.hoverIdx = null;
      refreshReplayBar();
    }
    const SHAPE_STYLE_PANELS = {};
    const SHAPE_INPUT_PANELS = {};
    function addLineEndsRow(ctx2, s) {
      ctx2.addRow(tr("lineEndsLabel"), (ctrl) => {
        const mkEndMenu = (key, isLeft) => {
          const btn2 = document.createElement("button");
          btn2.type = "button";
          btn2.className = "tvd-seg-btn";
          btn2.style.flex = "1";
          const normIcon = isLeft ? `<svg width="24" height="14" viewBox="0 0 24 14" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="6" cy="7" r="2.5"/><line x1="8.5" y1="7" x2="21" y2="7"/></svg>` : `<svg width="24" height="14" viewBox="0 0 24 14" fill="none" stroke="currentColor" stroke-width="1.5"><line x1="3" y1="7" x2="15.5" y2="7"/><circle cx="18" cy="7" r="2.5"/></svg>`;
          const arrIcon = isLeft ? `<svg width="24" height="14" viewBox="0 0 24 14" fill="none" stroke="currentColor" stroke-width="1.5"><line x1="6" y1="7" x2="21" y2="7"/><polyline points="10 3 5 7 10 11"/></svg>` : `<svg width="24" height="14" viewBox="0 0 24 14" fill="none" stroke="currentColor" stroke-width="1.5"><line x1="3" y1="7" x2="18" y2="7"/><polyline points="14 3 19 7 14 11"/></svg>`;
          const renderBtn = () => {
            const isArr = (s[key] || "normal") === "arrow";
            btn2.classList.toggle("active", isArr);
            btn2.innerHTML = isArr ? arrIcon : normIcon;
          };
          renderBtn();
          btn2.onclick = (ev) => {
            ev.stopPropagation();
            popover.innerHTML = "";
            for (const [val, lbl, ico] of [["normal", tr("endNormal"), normIcon], ["arrow", tr("endArrow"), arrIcon]]) {
              const item = document.createElement("div");
              item.className = "tvd-menu-item" + ((s[key] || "normal") === val ? " active" : "");
              item.innerHTML = `${ico}<span>${lbl}</span>`;
              item.onclick = () => {
                s[key] = val;
                renderBtn();
                closePopover();
              };
              popover.appendChild(item);
            }
            positionPopover(btn2);
          };
          ctrl.appendChild(btn2);
        };
        mkEndMenu("leftEnd", true);
        mkEndMenu("rightEnd", false);
      });
    }
    function addMidlineRow(ctx2, target, defaultStyle) {
      ctx2.addRow(tr("middleLineLabel"), (ctrl) => {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = target.showMidline !== false;
        cb.onchange = () => {
          target.showMidline = cb.checked;
        };
        ctrl.appendChild(cb);
        ctx2.addColorInput(ctrl, target.midlineColor || target.color || state.config.color, target.midlineOpacity ?? 1, (c, op) => {
          target.midlineColor = c;
          target.midlineOpacity = op;
        });
        addLineWidthPicker(ctrl, target.midlineWidth || 1, (w) => {
          target.midlineWidth = w;
        });
        addLineStylePicker(ctrl, target.midlineStyle || defaultStyle || "dash", (st) => {
          target.midlineStyle = st;
        });
      });
    }
    function renderLineFamilyPanel(ctx2, s, target) {
      ctx2.addBorderOrLineRow(false);
      if (["trend", "infoline", "channel"].includes(s.tool)) {
        ctx2.addExtendRow();
      }
      if (s.tool === "channel" || s.tool === "pitchfork") {
        ctx2.addBackgroundRow();
      }
      if (["channel", "flatchannel", "disjointchannel"].includes(s.tool)) {
        addMidlineRow(ctx2, target, "dash");
      }
      if (["hline", "hray"].includes(s.tool)) {
        ctx2.addCheckRow(tr("priceLabels"), s.showEndpointPrices !== false, (v) => {
          s.showEndpointPrices = v;
        });
        return;
      }
      if (["ray", "ext"].includes(s.tool)) {
        ctx2.addCheckRow(tr("priceLabels"), !!s.showEndpointPrices, (v) => {
          s.showEndpointPrices = v;
        });
        return;
      }
      if (!["trend", "infoline", "trendangle"].includes(s.tool)) return;
      addLineEndsRow(ctx2, s);
      ctx2.addCheckRow(tr("middlePointLabel"), !!s.showMidpoint, (v) => {
        s.showMidpoint = v;
      });
      ctx2.addCheckRow(tr("priceLabels"), !!s.showEndpointPrices, (v) => {
        s.showEndpointPrices = v;
      });
      const infoHdr = document.createElement("div");
      infoHdr.style.cssText = "font-size:11px;font-weight:700;color:#787b86;letter-spacing:0.6px;margin-top:6px;padding-top:8px;border-top:1px solid #2b2e38;";
      infoHdr.textContent = tr("infoHeader");
      ctx2.body.appendChild(infoHdr);
      ctx2.addRow(tr("statsLabel"), (ctrl) => {
        const btn2 = document.createElement("button");
        btn2.type = "button";
        btn2.className = "tvd-icon-select";
        btn2.style.flex = "1";
        const updateStatsLbl = () => {
          const flds = s.statsFields || [];
          btn2.innerHTML = `<span>${flds.length ? `${flds.length} ${tr("statsSelected")}` : tr("statsHidden")}</span><span style="opacity:0.65;font-size:10px;">▾</span>`;
        };
        updateStatsLbl();
        btn2.onclick = (ev) => {
          ev.stopPropagation();
          popover.innerHTML = "";
          for (const [fk, fl] of [["price", tr("statPrice")], ["percent", tr("statPercent")], ["bars", tr("statBars")], ["angle", tr("statAngle")]]) {
            const row2 = document.createElement("label");
            row2.className = "tvd-menu-item";
            const cb = document.createElement("input");
            cb.type = "checkbox";
            cb.className = "tvd-checkbox";
            cb.checked = (s.statsFields || []).includes(fk);
            cb.onchange = () => {
              const cur = new Set(s.statsFields || []);
              if (cb.checked) cur.add(fk);
              else cur.delete(fk);
              s.statsFields = Array.from(cur);
              s.showStats = s.statsFields.length > 0;
              updateStatsLbl();
            };
            row2.appendChild(cb);
            row2.appendChild(document.createTextNode(fl));
            popover.appendChild(row2);
          }
          positionPopover(btn2);
        };
        ctrl.appendChild(btn2);
      });
      ctx2.addRow(tr("statsPosLabel"), (ctrl) => {
        ctx2.addCustomSelect(
          ctrl,
          [
            { value: "left", label: tr("alignLeft") },
            { value: "center", label: tr("alignCenter") },
            { value: "right", label: tr("alignRight") }
          ],
          s.statsPos || "left",
          (v) => {
            s.statsPos = v;
          },
          "flex:1;"
        );
      });
      ctx2.addCheckRow(tr("alwaysShowStats"), !!s.alwaysShowStats, (v) => {
        s.alwaysShowStats = v;
      }, tr("helpAlwaysShowStats"));
    }
    for (const t of ["trend", "infoline", "trendangle", "ray", "ext", "hline", "hray", "vline", "cross", "channel", "flatchannel", "disjointchannel", "pitchfork", "schiff", "modschiff", "inside"]) {
      SHAPE_STYLE_PANELS[t] = renderLineFamilyPanel;
    }
    function renderRegressionInputs(ctx2, s) {
      const mkNum = (val, onCh) => {
        const inp = document.createElement("input");
        inp.type = "number";
        inp.step = "0.1";
        inp.className = "tvd-input";
        inp.style.flex = "1";
        inp.value = String(val);
        inp.oninput = () => {
          const v = parseFloat(inp.value);
          if (Number.isFinite(v)) onCh(v);
        };
        return inp;
      };
      ctx2.addRow(tr("upperDevLabel"), (ctrl) => {
        ctrl.appendChild(mkNum(s.regUpperDev ?? 2, (v) => {
          s.regUpperDev = v;
        }));
      });
      ctx2.addRow(tr("lowerDevLabel"), (ctrl) => {
        ctrl.appendChild(mkNum(s.regLowerDev ?? -2, (v) => {
          s.regLowerDev = v;
        }));
      });
      ctx2.addCheckRow(tr("useUpperDevLabel"), s.regUseUpper !== false, (v) => {
        s.regUseUpper = v;
      });
      ctx2.addCheckRow(tr("useLowerDevLabel"), s.regUseLower !== false, (v) => {
        s.regUseLower = v;
      });
      ctx2.addRow(tr("sourceLabel"), (ctrl) => {
        ctx2.addCustomSelect(
          ctrl,
          [
            { value: "open", label: "Open" },
            { value: "high", label: "High" },
            { value: "low", label: "Low" },
            { value: "close", label: "Close" },
            { value: "hl2", label: "HL2" },
            { value: "hlc3", label: "HLC3" },
            { value: "ohlc4", label: "OHLC4" }
          ],
          s.regSource || "open",
          (v) => {
            s.regSource = v;
          },
          "flex:1;"
        );
      });
    }
    function renderRegressionStyle(ctx2, s) {
      ctx2.addRow(tr("baseLabel"), (ctrl) => {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = s.regShowBase !== false;
        cb.onchange = () => {
          s.regShowBase = cb.checked;
        };
        ctrl.appendChild(cb);
        ctx2.addColorInput(ctrl, s.regBaseColor || "#f23645", void 0, (c) => {
          s.regBaseColor = c;
        });
      });
      ctx2.addRow(tr("upLabel"), (ctrl) => {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = s.regShowUp !== false;
        cb.onchange = () => {
          s.regShowUp = cb.checked;
        };
        ctrl.appendChild(cb);
        ctx2.addColorInput(ctrl, s.regUpColor || "#2962ff", void 0, (c) => {
          s.regUpColor = c;
        });
      });
      ctx2.addRow(tr("downLabel"), (ctrl) => {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = s.regShowDown !== false;
        cb.onchange = () => {
          s.regShowDown = cb.checked;
        };
        ctrl.appendChild(cb);
        ctx2.addColorInput(ctrl, s.regDownColor || "#2962ff", void 0, (c) => {
          s.regDownColor = c;
        });
      });
      ctx2.addCheckRow(tr("extendLinesLabel"), !!s.extendRight, (v) => {
        s.extendRight = v;
      });
      ctx2.addCheckRow("Pearson's R", s.regShowPearson !== false, (v) => {
        s.regShowPearson = v;
      });
    }
    SHAPE_INPUT_PANELS.regression = renderRegressionInputs;
    SHAPE_STYLE_PANELS.regression = renderRegressionStyle;
    function renderGeometryPanel(ctx2, s, target) {
      ctx2.addBorderOrLineRow(true);
      if (s.tool === "box") {
        ctx2.addExtendRow();
      }
      ctx2.addBackgroundRow();
      if (s.tool === "box") {
        addMidlineRow(ctx2, target, "dash");
      }
    }
    for (const t of ["box", "circle", "ellipse", "triangle", "xabcd", "cypher", "abcd", "headshoulders", "threedrives", "timecycles"]) {
      SHAPE_STYLE_PANELS[t] = renderGeometryPanel;
    }
    function renderElliottPanel(ctx2, s, target) {
      ctx2.addRow(tr("colorLabel"), (ctrl) => {
        ctx2.addColorInput(ctrl, target.color || state.config.color, target.lineOpacity ?? 1, (c, op) => {
          target.color = c;
          target.lineOpacity = op;
        });
      });
      ctx2.addRow(tr("elliottWave"), (ctrl) => {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = target.showWave !== false;
        cb.onchange = () => {
          target.showWave = cb.checked;
        };
        ctrl.appendChild(cb);
        addLineWidthPicker(ctrl, target.lineWidth || 2, (w) => {
          target.lineWidth = w;
        });
        addLineStylePicker(ctrl, target.lineStyle || "solid", (st) => {
          target.lineStyle = st;
        });
      });
      ctx2.addRow(tr("elliottDegree"), (ctrl) => {
        ctx2.addCustomSelect(
          ctrl,
          ELLIOTT_DEGREES.map((d) => ({ value: d.key, label: tr("elliottDeg_" + d.key) })),
          target.elliottDegree || ELLIOTT_DEFAULT_DEGREE,
          (v) => {
            target.elliottDegree = v;
          }
        );
      });
      ctx2.addRow(tr("elliottLabels"), (ctrl) => {
        ctx2.addColorInput(ctrl, target.labelColor || target.color || state.config.color, 1, (c) => {
          target.labelColor = c;
        });
        ctx2.addCustomSelect(
          ctrl,
          [10, 12, 14, 16, 18, 20, 24, 28].map((n) => ({ value: String(n), label: String(n) })),
          String(target.labelFontSize || 16),
          (v) => {
            target.labelFontSize = Number(v);
          },
          "width:64px;"
        );
        const b = document.createElement("button");
        b.type = "button";
        b.className = "tvd-seg-btn" + (target.labelBold ? " active" : "");
        b.style.cssText = "font-weight:700;min-width:30px;";
        b.textContent = "B";
        b.title = tr("elliottLabelBold");
        b.onclick = () => {
          target.labelBold = !target.labelBold;
          b.classList.toggle("active", !!target.labelBold);
        };
        ctrl.appendChild(b);
      });
      ctx2.addCheckRow(tr("labelsAvoidCandles"), target.avoidCandles !== false, (v) => {
        target.avoidCandles = v;
      }, tr("labelsAvoidCandlesHelp"));
      ctx2.addCheckRow(tr("elliottStartLabel"), !!target.showStartLabel, (v) => {
        target.showStartLabel = v;
      }, tr("elliottStartLabelHelp"));
      ctx2.addCheckRow(tr("elliottLabelsFade"), !!target.labelsFollowOpacity, (v) => {
        target.labelsFollowOpacity = v;
      }, tr("elliottLabelsFadeHelp"));
    }
    for (const t of ["elliott12345", "elliottabc", "elliottabcde", "elliottwxy", "elliottwxyxz"]) {
      SHAPE_STYLE_PANELS[t] = renderElliottPanel;
    }
    SHAPE_STYLE_PANELS.path = (ctx2, s) => {
      ctx2.addBorderOrLineRow(false);
      addLineEndsRow(ctx2, s);
    };
    for (const t of ["sineline", "cyclic", "brush", "highlighter"]) {
      SHAPE_STYLE_PANELS[t] = (ctx2) => ctx2.addBorderOrLineRow(false);
    }
    for (const t of ["textnote", "pricenote", "callout"]) {
      SHAPE_STYLE_PANELS[t] = (ctx2) => {
        ctx2.addBorderOrLineRow(false);
        ctx2.addBackgroundRow();
      };
    }
    for (const t of ["note", "comment", "pricelabel", "signpost", "flag"]) {
      SHAPE_STYLE_PANELS[t] = (ctx2, s, target) => {
        ctx2.addRow(tr("colorLabel"), (ctrl) => {
          ctx2.addColorInput(ctrl, target.color || state.config.color, target.lineOpacity ?? 1, (c, op) => {
            target.color = c;
            target.lineOpacity = op;
          });
        });
        if (t !== "flag") ctx2.addBackgroundRow();
      };
    }
    SHAPE_STYLE_PANELS.table = (ctx2, s, target) => {
      ctx2.addBorderOrLineRow(true);
      ctx2.addBackgroundRow();
    };
    function renderLevelGrid(ctx2, s, opts) {
      const { levelsKey, colorsKey, poolKey, defaultPool, defaultActive, oneColorFlag, margin } = opts;
      const pool = s[poolKey] ? s[poolKey].slice() : defaultPool.slice();
      const active = s[levelsKey] || defaultActive || pool;
      for (const lv of active) {
        if (!pool.includes(lv)) pool.push(lv);
      }
      s[poolKey] = pool;
      const grid = document.createElement("div");
      grid.style.cssText = `display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px 14px;margin:${margin};width:100%;`;
      pool.forEach((lvl, idx) => {
        let curLvl = lvl;
        const cell = document.createElement("div");
        const isChecked = active.includes(curLvl);
        cell.style.cssText = `display:flex;align-items:center;gap:8px;font-size:12px;width:100%;min-width:0;opacity:${isChecked ? "1" : "0.45"};transition:opacity 0.12s;`;
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = isChecked;
        cb.onchange = () => {
          cell.style.opacity = cb.checked ? "1" : "0.45";
          const cur = new Set(s[levelsKey] || active);
          if (cb.checked) cur.add(curLvl);
          else cur.delete(curLvl);
          s[levelsKey] = Array.from(cur).sort((x, y) => x - y);
        };
        const box = document.createElement("input");
        box.type = "number";
        box.step = "any";
        box.className = "tvd-input";
        box.style.cssText = "flex:1;min-width:0;width:0;padding:0 8px;";
        box.value = String(curLvl);
        box.onchange = () => {
          const nv = parseFloat(box.value);
          if (!Number.isFinite(nv) || nv === curLvl) {
            box.value = String(curLvl);
            return;
          }
          pool[idx] = nv;
          s[poolKey] = pool.slice();
          const cur = new Set(s[levelsKey] || active);
          const wasOn = cur.has(curLvl);
          cur.delete(curLvl);
          if (wasOn) cur.add(nv);
          s[levelsKey] = Array.from(cur).sort((x, y) => x - y);
          if (s[colorsKey] && s[colorsKey][String(curLvl)]) {
            s[colorsKey][String(nv)] = s[colorsKey][String(curLvl)];
            delete s[colorsKey][String(curLvl)];
          }
          curLvl = nv;
        };
        const lCol = s[colorsKey] && s[colorsKey][String(curLvl)] || s.color || state.config.color;
        cell.appendChild(cb);
        cell.appendChild(box);
        ctx2.addColorInput(cell, lCol, void 0, (c) => {
          if (!s[colorsKey]) s[colorsKey] = {};
          s[colorsKey][String(curLvl)] = c;
          s[oneColorFlag] = false;
        });
        grid.appendChild(cell);
      });
      ctx2.body.appendChild(grid);
    }
    function renderFibPanel(ctx2, s) {
      if (s.tool === "fibo" || s.tool === "fibext") {
        ctx2.addRow(tr("trendLineLabel"), (ctrl) => {
          const cb = document.createElement("input");
          cb.type = "checkbox";
          cb.className = "tvd-checkbox";
          cb.checked = s.showFibTrendline !== false;
          cb.onchange = () => {
            s.showFibTrendline = cb.checked;
          };
          ctrl.appendChild(cb);
          ctx2.addColorInput(ctrl, s.fibTrendColor || "#787b86", void 0, (c) => {
            s.fibTrendColor = c;
          });
          addLineStylePicker(ctrl, s.fibTrendStyle || "dash", (st) => {
            s.fibTrendStyle = st;
          });
        });
        ctx2.addRow(tr("levelsLineLabel"), (ctrl) => {
          addLineStylePicker(ctrl, s.lineStyle || "solid", (st) => {
            s.lineStyle = st;
          });
          addLineWidthPicker(ctrl, s.lineWidth || 1, (w) => {
            s.lineWidth = w;
          });
        });
        ctx2.addExtendRow();
      } else {
        ctx2.addBorderOrLineRow(false);
      }
      ctx2.addBackgroundRow();
      if (s.tool === "fibo" || s.tool === "fibext") {
        const basePool = s.tool === "fibext" ? toolLevelPool("fibext") : [0, 0.236, 0.382, 0.5, 0.618, 0.705, 0.786, 1, 1.272, 1.414, 1.618, 2.618, -0.236, -0.5];
        const allLvls = s.fibLevels || (s.tool === "fibext" ? TOOL_LEVEL_DEFAULTS.fibext.map((d) => d[0]) : state.config.fibLevels);
        renderLevelGrid(ctx2, s, {
          levelsKey: "fibLevels",
          colorsKey: "fibColors",
          poolKey: "fibPool",
          defaultPool: basePool,
          defaultActive: allLvls,
          oneColorFlag: "fibOneColor",
          margin: "6px 0"
        });
        ctx2.addCheckRow(tr("useOneColor"), !!s.fibOneColor, (v) => {
          s.fibOneColor = v;
        });
        ctx2.addCheckRow(tr("reverseLabel"), !!s.fibReverse, (v) => {
          s.fibReverse = v;
        });
        ctx2.addRow(tr("levelsLabel"), (ctrl) => {
          const cb = document.createElement("input");
          cb.type = "checkbox";
          cb.className = "tvd-checkbox";
          cb.checked = s.showFibLevels !== false;
          cb.onchange = () => {
            s.showFibLevels = cb.checked;
          };
          ctrl.appendChild(cb);
          ctx2.addCustomSelect(
            ctrl,
            [{ value: "values", label: tr("valuesLabel") }, { value: "percent", label: tr("percentLabel") }],
            s.fibFormat || "values",
            (v) => {
              s.fibFormat = v;
            },
            "flex:1;"
          );
        });
        ctx2.addRow(tr("labelsLabel"), (ctrl) => {
          ctx2.addCustomSelect(
            ctrl,
            [
              { value: "left", label: tr("alignLeft") },
              { value: "center", label: tr("alignCenter") },
              { value: "right", label: tr("alignRight") }
            ],
            s.fibLabelAlign || "left",
            (v) => {
              s.fibLabelAlign = v;
            },
            "flex:1;"
          );
        });
      }
      if (s.tool !== "fibo" && s.tool !== "fibext" && TOOL_LEVEL_DEFAULTS[s.tool]) {
        renderToolLevels(ctx2, s);
      }
      ctx2.addCheckRow(tr("pricesLabel"), s.showFibPrices !== false, (v) => {
        s.showFibPrices = v;
      });
    }
    function toolLevelPool(tool) {
      const vals = TOOL_LEVEL_DEFAULTS[tool].map((d) => d[0]).concat(TOOL_LEVEL_EXTRA_POOL[tool] || []);
      return Array.from(new Set(vals)).sort((x, y) => x - y);
    }
    function renderToolLevels(ctx2, s) {
      const defaults = TOOL_LEVEL_DEFAULTS[s.tool];
      if (!s.fibColors) {
        s.fibColors = {};
        for (const [l, c] of defaults) if (c) s.fibColors[String(l)] = c;
      }
      renderLevelGrid(ctx2, s, {
        levelsKey: "fibLevels",
        colorsKey: "fibColors",
        poolKey: "fibPool",
        defaultPool: toolLevelPool(s.tool),
        defaultActive: defaults.map((d) => d[0]),
        oneColorFlag: "fibOneColor",
        margin: "6px 0"
      });
      ctx2.addCheckRow(tr("useOneColor"), !!s.fibOneColor, (v) => {
        s.fibOneColor = v;
      });
    }
    function renderGannFanPanel(ctx2, s) {
      ctx2.addBorderOrLineRow(false);
      ctx2.addBackgroundRow();
      renderToolLevels(ctx2, s);
    }
    function renderGannBoxPanel(ctx2, s) {
      const defaultGannPool = [0, 0.25, 0.382, 0.5, 0.618, 0.75, 1];
      const addSec = (title) => {
        const h = document.createElement("div");
        h.style.cssText = "font-size:11px;font-weight:700;color:#787b86;letter-spacing:0.6px;margin:4px 0 2px;";
        h.textContent = title;
        ctx2.body.appendChild(h);
      };
      const addLevelGrid = (levelsKey, colorsKey, poolKey) => {
        renderLevelGrid(ctx2, s, {
          levelsKey,
          colorsKey,
          poolKey,
          defaultPool: defaultGannPool,
          oneColorFlag: "gannOneColor",
          margin: "4px 0"
        });
      };
      const addBgSliderRow = (enabledKey, opacityKey, defaultOn) => {
        ctx2.addRow(tr("backgroundLabel"), (ctrl) => {
          const cb = document.createElement("input");
          cb.type = "checkbox";
          cb.className = "tvd-checkbox";
          cb.checked = defaultOn ? s[enabledKey] !== false : !!s[enabledKey];
          cb.onchange = () => {
            s[enabledKey] = cb.checked;
          };
          const rng = document.createElement("input");
          rng.type = "range";
          rng.className = "tvd-alpha-slider";
          rng.min = "0";
          rng.max = "1";
          rng.step = "0.02";
          rng.value = String(s[opacityKey] ?? 0.12);
          rng.oninput = () => {
            s[opacityKey] = Number(rng.value);
            if (Number(rng.value) > 0) {
              s[enabledKey] = true;
              cb.checked = true;
            }
          };
          ctrl.appendChild(cb);
          ctrl.appendChild(rng);
        });
      };
      addSec(tr("gannPriceLevels"));
      addLevelGrid("gannPriceLevels", "gannPriceColors", "gannPricePool");
      ctx2.addCheckRow(tr("leftLabels"), !!s.gannLeftLabels, (v) => {
        s.gannLeftLabels = v;
      });
      ctx2.addCheckRow(tr("rightLabels"), s.gannRightLabels !== false, (v) => {
        s.gannRightLabels = v;
      });
      addBgSliderRow("gannPriceBg", "gannPriceBgOpacity", true);
      const sep = document.createElement("div");
      sep.style.cssText = "height:1px;background:#2b2e38;margin:6px 0;";
      ctx2.body.appendChild(sep);
      addSec(tr("gannTimeLevels"));
      addLevelGrid("gannTimeLevels", "gannTimeColors", "gannTimePool");
      ctx2.addCheckRow(tr("topLabels"), !!s.gannTopLabels, (v) => {
        s.gannTopLabels = v;
      });
      ctx2.addCheckRow(tr("bottomLabels"), s.gannBottomLabels !== false, (v) => {
        s.gannBottomLabels = v;
      });
      addBgSliderRow("gannTimeBg", "gannTimeBgOpacity", false);
      const sep22 = document.createElement("div");
      sep22.style.cssText = "height:1px;background:#2b2e38;margin:6px 0;";
      ctx2.body.appendChild(sep22);
      ctx2.addRow(tr("useOneColor"), (ctrl) => {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = !!s.gannOneColor;
        cb.onchange = () => {
          s.gannOneColor = cb.checked;
        };
        ctrl.appendChild(cb);
        ctx2.addColorInput(ctrl, s.gannOneColorVal || s.color || state.config.color, void 0, (c) => {
          s.gannOneColorVal = c;
          s.gannOneColor = true;
          cb.checked = true;
        });
      });
      ctx2.addRow(tr("anglesLabel"), (ctrl) => {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = s.gannAngles !== false;
        cb.onchange = () => {
          s.gannAngles = cb.checked;
        };
        ctrl.appendChild(cb);
        ctx2.addColorInput(ctrl, s.gannAnglesColor || s.color || state.config.color, void 0, (c) => {
          s.gannAnglesColor = c;
        });
      });
      ctx2.addCheckRow(tr("reverseLabel"), !!s.gannReverse, (v) => {
        s.gannReverse = v;
      });
    }
    for (const t of ["fibo", "fibext", "fibchannel", "fibfan", "fibarcs", "fibcircles", "fibwedge", "fibtimeext", "pitchfan"]) {
      SHAPE_STYLE_PANELS[t] = renderFibPanel;
    }
    SHAPE_STYLE_PANELS.fibspiral = (ctx2, s) => {
      ctx2.addBorderOrLineRow(false);
      ctx2.addCheckRow(tr("counterclockwiseLabel"), !!s.counterclockwise, (v) => {
        s.counterclockwise = v;
      });
    };
    for (const t of ["gannbox", "gannfixed", "gannsquare"]) {
      SHAPE_STYLE_PANELS[t] = renderGannBoxPanel;
    }
    SHAPE_STYLE_PANELS.gannfan = renderGannFanPanel;
    function renderLongShortInputs(ctx2, s) {
      const isLong = s.tool === "long";
      const mkNum = (val, step, onCh) => {
        const inp = document.createElement("input");
        inp.type = "number";
        inp.step = step || "any";
        inp.className = "tvd-input";
        inp.style.flex = "1";
        inp.value = val != null ? String(val) : "";
        inp.oninput = () => {
          const v = parseFloat(inp.value);
          if (Number.isFinite(v)) onCh(v);
        };
        return inp;
      };
      ctx2.addRow(tr("accountSizeLabel"), (ctrl) => {
        ctrl.appendChild(mkNum(s.accountSize ?? 1e3, "10", (v) => {
          if (v > 0) s.accountSize = v;
        }));
      });
      const spec = getSymbolSpec();
      ctx2.addRow(tr("lotSizeLabel"), (ctrl) => {
        const inp = mkNum(lotSizeFor(s, spec), "1", (v) => {
          if (v > 0) {
            s.lotSize = v;
            s.lotSizeMode = "manual";
            sel.textContent = tr("manualLabel");
          }
        });
        const sel = document.createElement("button");
        sel.type = "button";
        sel.className = "tvd-btn-sec";
        sel.style.cssText = "min-width:74px;";
        sel.textContent = s.lotSizeMode === "manual" ? tr("manualLabel") : tr("autoLabel");
        sel.title = tr("lotSizeHelp");
        sel.onclick = () => {
          s.lotSizeMode = s.lotSizeMode === "manual" ? "auto" : "manual";
          sel.textContent = s.lotSizeMode === "manual" ? tr("manualLabel") : tr("autoLabel");
          inp.value = String(lotSizeFor(s, spec));
        };
        ctrl.appendChild(inp);
        ctrl.appendChild(sel);
      }, tr("lotSizeHelp"));
      ctx2.addRow(tr("riskLabel"), (ctrl) => {
        ctrl.appendChild(mkNum(s.riskVal ?? 25, "1", (v) => {
          if (v >= 0) s.riskVal = v;
        }));
        ctx2.addCustomSelect(
          ctrl,
          [{ value: "%", label: "%" }, { value: "USD", label: "USD" }],
          s.riskType || "%",
          (v) => {
            s.riskType = v;
          },
          "min-width:74px;"
        );
      });
      ctx2.addRow(tr("entryPriceLabel"), (ctrl) => {
        const p0 = s.pts[0]?.price;
        ctrl.appendChild(mkNum(p0 != null ? Number(p0.toFixed(Math.max(0, Math.min(8, Math.round(-Math.log10(tickSizeFor(s, spec))))))) : "", "any", (v) => {
          if (s.pts[0]) s.pts[0].price = v;
        }));
      });
      ctx2.addRow(tr("leverageLabel"), (ctrl) => {
        ctrl.appendChild(mkNum(s.leverage ?? 1e4, "1", (v) => {
          if (v > 0) s.leverage = v;
        }));
      }, tr("leverageHelp"));
      ctx2.addRow(tr("feePerLotLabel"), (ctrl) => {
        ctrl.appendChild(mkNum(s.feePerLot ?? 0, "0.1", (v) => {
          if (v >= 0) s.feePerLot = v;
        }));
      }, tr("feePerLotHelp"));
      ctx2.addRow(tr("tickSizeLabel"), (ctrl) => {
        const inp = mkNum(s.tickSizeOverride ?? "", "any", (v) => {
          s.tickSizeOverride = v > 0 ? v : void 0;
        });
        inp.placeholder = String(spec.tickSize);
        ctrl.appendChild(inp);
      }, tr("tickSizeHelp"));
      {
        const st = computePositionStats(s, spec);
        if (st) {
          const info = document.createElement("div");
          info.style.cssText = "font-size:12px;color:#b2b5be;margin:4px 0 2px;line-height:1.5;";
          info.textContent = `${tr("positionSizeLabel")}: ${formatQty(st, spec)} · ${tr("riskLabel")}: ${st.lossAtStop.toFixed(2)} · ${tr("rewardLabel")}: ${st.profitAtTarget.toFixed(2)}` + (st.limitedByLeverage ? ` · ${tr("leverageCapped")}` : "") + (spec.known ? "" : ` · ${tr("specUnknown")}`);
          ctx2.body.appendChild(info);
        }
      }
      const addSec = (title) => {
        const h = document.createElement("div");
        h.style.cssText = "font-size:11px;font-weight:700;color:#787b86;letter-spacing:0.6px;margin:8px 0 2px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.08);";
        h.textContent = title;
        ctx2.body.appendChild(h);
      };
      const entryP = s.pts[0]?.price;
      const slP = s.pts[1]?.price;
      const rr = s.rrRatio || 2;
      const riskAbs = entryP != null && slP != null ? Math.abs(entryP - slP) : null;
      const tpAbs = riskAbs != null ? riskAbs * rr : null;
      const tpP = entryP != null && tpAbs != null ? isLong ? entryP + tpAbs : entryP - tpAbs : null;
      const tick = tickSizeFor(s, spec);
      const digits = Math.max(0, Math.min(8, Math.round(-Math.log10(tick))));
      addSec(tr("profitLevelHeader"));
      ctx2.addRow(tr("ticksLabel"), (ctrl) => {
        const tVal = tpAbs != null ? Math.round(tpAbs / tick) : "";
        ctrl.appendChild(mkNum(tVal, "1", (v) => {
          if (riskAbs && riskAbs > 0 && v > 0) s.rrRatio = Math.max(0.01, v * tick / riskAbs);
        }));
      });
      ctx2.addRow(tr("priceLabel"), (ctrl) => {
        ctrl.appendChild(mkNum(tpP != null ? Number(tpP.toFixed(digits)) : "", "any", (v) => {
          if (entryP != null && riskAbs && riskAbs > 0) {
            const dist = isLong ? v - entryP : entryP - v;
            if (dist > 0) s.rrRatio = Math.max(0.01, dist / riskAbs);
          }
        }));
      });
      addSec(tr("stopLevelHeader"));
      ctx2.addRow(tr("ticksLabel"), (ctrl) => {
        const sVal = riskAbs != null ? Math.round(riskAbs / tick) : "";
        ctrl.appendChild(mkNum(sVal, "1", (v) => {
          if (entryP != null && v > 0 && s.pts[1]) {
            s.pts[1].price = isLong ? entryP - v * tick : entryP + v * tick;
          }
        }));
      });
      ctx2.addRow(tr("priceLabel"), (ctrl) => {
        ctrl.appendChild(mkNum(slP != null ? Number(slP.toFixed(digits)) : "", "any", (v) => {
          if (s.pts[1]) s.pts[1].price = v;
        }));
      });
    }
    function renderLongShortStyle(ctx2, s) {
      ctx2.addRow(tr("linesLabel"), (ctrl) => {
        ctx2.addColorInput(ctrl, s.lineColor || "#787b86", s.lineOpacity ?? 1, (c, op) => {
          s.lineColor = c;
          s.lineOpacity = op;
        });
        addLineWidthPicker(ctrl, s.lineWidth || 1, (w) => {
          s.lineWidth = w;
        });
      });
      ctx2.addRow(tr("stopColorLabel"), (ctrl) => {
        ctx2.addColorInput(ctrl, s.stopColor || "#f23645", s.stopOpacity ?? 0.2, (c, op) => {
          s.stopColor = c;
          s.stopOpacity = op;
        });
      });
      ctx2.addRow(tr("targetColorLabel"), (ctrl) => {
        ctx2.addColorInput(ctrl, s.targetColor || "#089981", s.targetOpacity ?? 0.2, (c, op) => {
          s.targetColor = c;
          s.targetOpacity = op;
        });
      });
      ctx2.addRow(tr("textLabel"), (ctrl) => {
        ctx2.addColorInput(ctrl, s.textColor || "#ffffff", void 0, (c) => {
          s.textColor = c;
        });
        ctx2.addCustomSelect(
          ctrl,
          [10, 11, 12, 13, 14, 16].map((sz) => ({ value: sz, label: String(sz) })),
          s.fontSize || 12,
          (v) => {
            s.fontSize = Number(v);
          },
          "min-width:74px;"
        );
      });
      ctx2.addCheckRow(tr("priceLabels"), s.showEndpointPrices !== false, (v) => {
        s.showEndpointPrices = v;
      });
      const infoHdr = document.createElement("div");
      infoHdr.style.cssText = "font-size:11px;font-weight:700;color:#787b86;letter-spacing:0.6px;margin:6px 0 2px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.08);";
      infoHdr.textContent = tr("infoHeader");
      ctx2.body.appendChild(infoHdr);
      ctx2.addCheckRow(tr("compactStatsLabel"), !!s.compactStats, (v) => {
        s.compactStats = v;
      }, tr("helpCompactStats"));
      ctx2.addCheckRow(tr("alwaysShowStats"), !!s.alwaysShowStats, (v) => {
        s.alwaysShowStats = v;
      }, tr("helpAlwaysShowStats"));
    }
    function renderRangePanel(ctx2) {
      ctx2.addBorderOrLineRow(false);
      ctx2.addBackgroundRow();
    }
    SHAPE_INPUT_PANELS.long = renderLongShortInputs;
    SHAPE_INPUT_PANELS.short = renderLongShortInputs;
    SHAPE_STYLE_PANELS.long = renderLongShortStyle;
    SHAPE_STYLE_PANELS.short = renderLongShortStyle;
    SHAPE_INPUT_PANELS.barspattern = (ctx2, s) => {
      ctx2.addCheckRow(tr("mirroredLabel"), !!s.mirrored, (v) => {
        s.mirrored = v;
      });
    };
    SHAPE_INPUT_PANELS.ghostfeed = (ctx2, s) => {
      const mk = (val, min, max, onCh) => {
        const inp = document.createElement("input");
        inp.type = "number";
        inp.min = String(min);
        inp.max = String(max);
        inp.className = "tvd-input";
        inp.style.flex = "1";
        inp.value = String(val);
        inp.oninput = () => {
          const v = parseFloat(inp.value);
          if (Number.isFinite(v)) onCh(Math.max(min, Math.min(max, v)));
        };
        return inp;
      };
      ctx2.addRow(tr("avgHeightPxLabel"), (ctrl) => {
        ctrl.appendChild(mk(s.ghostAvgHeight ?? 14, 2, 100, (v) => {
          s.ghostAvgHeight = v;
        }));
      });
      ctx2.addRow(tr("variancePctLabel"), (ctrl) => {
        ctrl.appendChild(mk(s.ghostVariance ?? 50, 0, 100, (v) => {
          s.ghostVariance = v;
        }));
      });
    };
    function renderVolumeProfileStyle(ctx2, s) {
      ctx2.addRow(tr("widthBoxPctLabel"), (ctrl) => {
        const inp = document.createElement("input");
        inp.type = "number";
        inp.min = "5";
        inp.max = "100";
        inp.className = "tvd-input";
        inp.style.flex = "1";
        inp.value = String(s.vpWidth ?? 30);
        inp.oninput = () => {
          const v = parseFloat(inp.value);
          if (Number.isFinite(v)) s.vpWidth = Math.max(5, Math.min(100, v));
        };
        ctrl.appendChild(inp);
      });
      ctx2.addRow(tr("placementLabel"), (ctrl) => {
        ctx2.addCustomSelect(
          ctrl,
          [{ value: "left", label: tr("alignLeft") }, { value: "right", label: tr("alignRight") }],
          s.vpPlacement || (s.tool === "anchoredvp" ? "right" : "left"),
          (v) => {
            s.vpPlacement = v;
          },
          "flex:1;"
        );
      });
      ctx2.addRow(tr("upVolumeLabel"), (ctrl) => {
        ctx2.addColorInput(ctrl, s.vpUpColor || "#26c6da", s.vpOpacity ?? 0.65, (c, op) => {
          s.vpUpColor = c;
          s.vpOpacity = op;
        });
      });
      ctx2.addRow(tr("downVolumeLabel"), (ctrl) => {
        ctx2.addColorInput(ctrl, s.vpDownColor || "#ec407a", s.vpOpacity ?? 0.65, (c, op) => {
          s.vpDownColor = c;
          s.vpOpacity = op;
        });
      });
      ctx2.addRow(tr("pocLabel"), (ctrl) => {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = s.vpShowPoc !== false;
        cb.onchange = () => {
          s.vpShowPoc = cb.checked;
        };
        ctrl.appendChild(cb);
        ctx2.addColorInput(ctrl, s.vpPocColor || "#000000", void 0, (c) => {
          s.vpPocColor = c;
        });
        addLineWidthPicker(ctrl, s.vpPocWidth || 2, (w) => {
          s.vpPocWidth = w;
        });
      });
      ctx2.addCheckRow(tr("vahValLabel"), !!s.vpShowVa, (v) => {
        s.vpShowVa = v;
      });
      ctx2.addBackgroundRow();
    }
    SHAPE_INPUT_PANELS.anchoredvwap = (ctx2, s) => {
      ctx2.addRow(tr("sourceLabel"), (ctrl) => {
        ctx2.addCustomSelect(
          ctrl,
          [
            { value: "hlc3", label: "HLC3" },
            { value: "close", label: "Close" },
            { value: "hl2", label: "HL2" },
            { value: "ohlc4", label: "OHLC4" }
          ],
          s.vwapSource || "hlc3",
          (v) => {
            s.vwapSource = v;
          },
          "flex:1;"
        );
      });
      ctx2.addCheckRow(tr("showStDevBandsLabel"), s.vwapShowBands !== false, (v) => {
        s.vwapShowBands = v;
      });
      ctx2.addRow(tr("bandsMultLabel"), (ctrl) => {
        const inp = document.createElement("input");
        inp.type = "number";
        inp.step = "0.5";
        inp.min = "0.1";
        inp.max = "5";
        inp.className = "tvd-input";
        inp.style.flex = "1";
        inp.value = String(s.vwapMult ?? 1);
        inp.oninput = () => {
          const v = parseFloat(inp.value);
          if (Number.isFinite(v) && v > 0) s.vwapMult = v;
        };
        ctrl.appendChild(inp);
      });
    };
    SHAPE_STYLE_PANELS.anchoredvwap = (ctx2, s) => {
      ctx2.addBorderOrLineRow(false);
      ctx2.addRow(tr("bandColorLabel"), (ctrl) => {
        ctx2.addColorInput(ctrl, s.vwapBandColor || "#4caf50", s.fillOpacity ?? 0.08, (c, op) => {
          s.vwapBandColor = c;
          s.fillOpacity = op;
        });
      });
    };
    SHAPE_STYLE_PANELS.forecast = (ctx2, s) => {
      ctx2.addBorderOrLineRow(false);
      const baseCol = s.color || "#2962ff";
      const addFcColor = (label, key, fallback) => {
        ctx2.addRow(label, (ctrl) => {
          ctx2.addColorInput(ctrl, s[key] || fallback, void 0, (c) => {
            s[key] = c;
          });
        });
      };
      addFcColor(tr("fcSourceText"), "sourceTextColor", "#ffffff");
      addFcColor(tr("fcSourceBg"), "sourceBgColor", baseCol);
      addFcColor(tr("fcSourceBorder"), "sourceBorderColor", baseCol);
      addFcColor(tr("fcTargetText"), "targetTextColor", "#ffffff");
      addFcColor(tr("fcTargetBg"), "targetBgColor", baseCol);
      addFcColor(tr("fcTargetBorder"), "targetBorderColor", baseCol);
      addFcColor(tr("fcSuccessText"), "successTextColor", "#ffffff");
      addFcColor(tr("fcSuccessBg"), "successBgColor", "#089981");
      addFcColor(tr("fcFailureText"), "failureTextColor", "#ffffff");
      addFcColor(tr("fcFailureBg"), "failureBgColor", "#f23645");
      ctx2.addCheckRow(tr("fcShowArrow"), s.showForecastArrow !== false, (v) => {
        s.showForecastArrow = v;
      });
      ctx2.addCheckRow(tr("fcShowChange"), s.showForecastChange !== false, (v) => {
        s.showForecastChange = v;
      });
      ctx2.addCheckRow(tr("fcShowDuration"), s.showForecastDuration !== false, (v) => {
        s.showForecastDuration = v;
      });
      ctx2.addCheckRow(tr("fcShowPrice"), s.showForecastPrice !== false, (v) => {
        s.showForecastPrice = v;
      });
      ctx2.addCheckRow(tr("fcShowTime"), s.showForecastTime !== false, (v) => {
        s.showForecastTime = v;
      });
      ctx2.addCheckRow(tr("fcShowStatus"), s.showForecastStatus !== false, (v) => {
        s.showForecastStatus = v;
      });
    };
    SHAPE_STYLE_PANELS.sector = renderRangePanel;
    SHAPE_STYLE_PANELS.frvp = renderVolumeProfileStyle;
    SHAPE_STYLE_PANELS.anchoredvp = renderVolumeProfileStyle;
    SHAPE_STYLE_PANELS.ghostfeed = (ctx2) => ctx2.addBorderOrLineRow(false);
    SHAPE_STYLE_PANELS.barspattern = (ctx2) => ctx2.addBorderOrLineRow(false);
    for (const t of ["measure", "daterange", "datepricerange"]) {
      SHAPE_STYLE_PANELS[t] = renderRangePanel;
    }
    function addTzSelect(ctx2, s) {
      ctx2.addRow(tr("timezoneLabel"), (ctrl) => {
        ctx2.addCustomSelect(
          ctrl,
          SESSION_TIMEZONES.map((z) => ({ value: z, label: z.replace(/_/g, " ") })),
          s.sessTz || "America/New_York",
          (v) => {
            s.sessTz = v;
          },
          "flex:1;"
        );
      }, tr("timezoneHelp"));
    }
    SHAPE_INPUT_PANELS.sessions = (ctx2, s) => {
      if (!Array.isArray(s.sessions)) s.sessions = DEFAULT_SESSIONS.map((x) => ({ ...x }));
      addTzSelect(ctx2, s);
      for (const sess of s.sessions) {
        ctx2.addRow("", (ctrl) => {
          const cb = document.createElement("input");
          cb.type = "checkbox";
          cb.className = "tvd-checkbox";
          cb.checked = sess.on !== false;
          cb.onchange = () => {
            sess.on = cb.checked;
          };
          const name = document.createElement("input");
          name.type = "text";
          name.className = "tvd-input";
          name.style.cssText = "width:92px;";
          name.value = sess.name;
          name.onchange = () => {
            sess.name = name.value.trim() || sess.name;
          };
          const mkTime = (val, onCh) => {
            const t = document.createElement("input");
            t.type = "time";
            t.className = "tvd-input";
            t.style.cssText = "width:84px;";
            t.value = val;
            t.onchange = () => {
              if (/^\d{2}:\d{2}$/.test(t.value)) onCh(t.value);
            };
            return t;
          };
          ctrl.appendChild(cb);
          ctrl.appendChild(name);
          ctrl.appendChild(mkTime(sess.start, (v) => {
            sess.start = v;
          }));
          ctrl.appendChild(mkTime(sess.end, (v) => {
            sess.end = v;
          }));
          ctx2.addColorInput(ctrl, sess.color, void 0, (c) => {
            sess.color = c;
          });
        });
      }
      ctx2.addCheckRow(tr("sessionLabelsLabel"), s.sessLabels !== false, (v) => {
        s.sessLabels = v;
      });
      ctx2.addRow(tr("opacityLabel"), (ctrl) => {
        const rng = document.createElement("input");
        rng.type = "range";
        rng.className = "tvd-alpha-slider";
        rng.min = "0.02";
        rng.max = "0.6";
        rng.step = "0.02";
        rng.value = String(s.sessOpacity ?? 0.12);
        rng.oninput = () => {
          s.sessOpacity = Number(rng.value);
        };
        ctrl.appendChild(rng);
      });
      const reset = document.createElement("button");
      reset.type = "button";
      reset.className = "tvd-btn-sec";
      reset.textContent = tr("sessionsResetIct");
      reset.onclick = () => {
        s.sessions = DEFAULT_SESSIONS.map((x) => ({ ...x }));
        s.sessTz = "America/New_York";
        renderSettingsModal();
      };
      ctx2.body.appendChild(reset);
    };
    SHAPE_STYLE_PANELS.sessions = (ctx2, s) => SHAPE_INPUT_PANELS.sessions(ctx2, s);
    SHAPE_INPUT_PANELS.autolevels = (ctx2, s) => {
      addTzSelect(ctx2, s);
      const rows = [
        ["lvPd", tr("lvPdLabel"), true, ["pdh", "pdl"]],
        ["lvPw", tr("lvPwLabel"), true, ["pwh", "pwl"]],
        ["lvDayOpen", tr("lvDayOpenLabel"), true, ["do"]],
        ["lvWeekOpen", tr("lvWeekOpenLabel"), false, ["wo"]]
      ];
      for (const [key, label, defOn, colorKeys] of rows) {
        ctx2.addRow(label, (ctrl) => {
          const cb = document.createElement("input");
          cb.type = "checkbox";
          cb.className = "tvd-checkbox";
          cb.checked = defOn ? s[key] !== false : !!s[key];
          cb.onchange = () => {
            s[key] = cb.checked;
          };
          ctrl.appendChild(cb);
          for (const ck of colorKeys) {
            const def = /h$/.test(ck) ? "#089981" : /l$/.test(ck) ? "#f23645" : s.color || "#787b86";
            ctx2.addColorInput(ctrl, s.lvColors && s.lvColors[ck] || def, void 0, (c) => {
              s.lvColors = Object.assign({}, s.lvColors, { [ck]: c });
            });
          }
        });
      }
      const hint = document.createElement("div");
      hint.style.cssText = "font-size:11.5px;color:#787b86;margin-top:6px;line-height:1.45;";
      hint.textContent = tr("autoLevelsHint");
      ctx2.body.appendChild(hint);
    };
    SHAPE_STYLE_PANELS.autolevels = (ctx2, s) => {
      ctx2.addRow(tr("lineLabel"), (ctrl) => {
        addLineWidthPicker(ctrl, s.lineWidth || 1, (w) => {
          s.lineWidth = w;
        });
        addLineStylePicker(ctrl, s.lineStyle || "dash", (st) => {
          s.lineStyle = st;
        });
      });
    };
    const modalBackdrop = document.createElement("div");
    modalBackdrop.className = "tvd-modal-backdrop";
    const modal = document.createElement("div");
    modal.id = "tv-draw-modal";
    modal.className = "tvd-modal";
    modalBackdrop.appendChild(modal);
    document.body.appendChild(modalBackdrop);
    let modalCtx = null;
    function attachModalDrag(hdr) {
      hdr.addEventListener("mousedown", (e) => {
        if (e.button !== 0) return;
        if (e.target && e.target.closest("button, input, select, textarea")) return;
        e.preventDefault();
        const rect = modal.getBoundingClientRect();
        modal.style.position = "fixed";
        modal.style.margin = "0";
        modal.style.left = `${rect.left}px`;
        modal.style.top = `${rect.top}px`;
        const startX = e.clientX;
        const startY = e.clientY;
        const origX = rect.left;
        const origY = rect.top;
        const onMove = (ev) => {
          const nx = Math.max(8 - rect.width + 60, Math.min(window.innerWidth - 60, origX + ev.clientX - startX));
          const ny = Math.max(0, Math.min(window.innerHeight - 44, origY + ev.clientY - startY));
          modal.style.left = `${nx}px`;
          modal.style.top = `${ny}px`;
        };
        const onUp = () => {
          window.removeEventListener("mousemove", onMove, true);
          window.removeEventListener("mouseup", onUp, true);
        };
        window.addEventListener("mousemove", onMove, true);
        window.addEventListener("mouseup", onUp, true);
      });
    }
    function openSettingsModal(shape) {
      closePopover();
      modal.style.width = "";
      modal.style.position = "";
      modal.style.left = "";
      modal.style.top = "";
      modal.style.margin = "";
      state.settingsModalOpen = true;
      modalCtx = {
        shape: shape || null,
        backupShape: shape ? JSON.parse(JSON.stringify(shape)) : null,
        backupConfig: JSON.parse(JSON.stringify(state.config)),
        preModalShapesSnap: JSON.stringify(getShapes()),
        tab: shape ? shape.tool === "text" ? "text" : "style" : "general"
      };
      modalBackdrop.style.display = "flex";
      renderSettingsModal();
    }
    function closeSettingsModal(commit) {
      if (!modalCtx) return;
      if (!commit) {
        if (modalCtx.shape && modalCtx.backupShape) Object.assign(modalCtx.shape, modalCtx.backupShape);
        state.config = modalCtx.backupConfig;
      } else {
        if (modalCtx.shape) {
          rememberToolPreset(modalCtx.shape);
          if (modalCtx.preModalShapesSnap && modalCtx.preModalShapesSnap !== JSON.stringify(getShapes())) {
            pushHistory(modalCtx.preModalShapesSnap);
          }
        }
        saveConfig();
        saveDb();
      }
      modalCtx = null;
      state.settingsModalOpen = false;
      modalBackdrop.style.display = "none";
      refreshStatus();
      refreshPropBar();
    }
    function lineStyleIconSvg(styleId) {
      const dash = styleId === "dash" ? 'stroke-dasharray="5 3"' : styleId === "dot" ? 'stroke-dasharray="1.6 2.6"' : "";
      return `<svg width="26" height="12" viewBox="0 0 26 12" fill="none"><line x1="2" y1="6" x2="24" y2="6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" ${dash}/></svg>`;
    }
    function lineWidthIconSvg(w) {
      return `<svg width="22" height="12" viewBox="0 0 22 12" fill="none"><line x1="2" y1="6" x2="20" y2="6" stroke="currentColor" stroke-width="${w}" stroke-linecap="round"/></svg>`;
    }
    function addLineWidthPicker(ctrl, curVal, onChange) {
      let val = Number(curVal || 2);
      const btn2 = document.createElement("button");
      btn2.type = "button";
      btn2.className = "tvd-icon-select";
      btn2.style.minWidth = "72px";
      const renderBtn = () => {
        btn2.innerHTML = `<span style="display:inline-flex;align-items:center;gap:5px;">${lineWidthIconSvg(val)}<span>${val}px</span></span><span style="opacity:0.65;font-size:10px;">▾</span>`;
      };
      renderBtn();
      btn2.onclick = (ev) => {
        ev.stopPropagation();
        popover.innerHTML = "";
        for (const w of [1, 2, 3, 4]) {
          const it = document.createElement("div");
          it.className = "tvd-menu-item" + (val === w ? " active" : "");
          it.style.cssText = "display:flex;align-items:center;gap:8px;min-width:96px;";
          it.innerHTML = `${lineWidthIconSvg(w)}<span>${w}px</span>`;
          it.onclick = (e2) => {
            e2.stopPropagation();
            val = w;
            onChange(w);
            renderBtn();
            closePopover();
          };
          popover.appendChild(it);
        }
        positionPopover(btn2);
      };
      ctrl.appendChild(btn2);
    }
    function addLineStylePicker(ctrl, curVal, onChange) {
      let val = curVal || "solid";
      const btn2 = document.createElement("button");
      btn2.type = "button";
      btn2.className = "tvd-icon-select";
      btn2.style.minWidth = "56px";
      const renderBtn = () => {
        btn2.innerHTML = `<span style="display:inline-flex;align-items:center;">${lineStyleIconSvg(val)}</span><span style="opacity:0.65;font-size:10px;">▾</span>`;
      };
      renderBtn();
      btn2.onclick = (ev) => {
        ev.stopPropagation();
        popover.innerHTML = "";
        for (const [id, lbl] of [["solid", tr("solid")], ["dash", tr("dashed")], ["dot", tr("dotted")]]) {
          const it = document.createElement("div");
          it.className = "tvd-menu-item" + (val === id ? " active" : "");
          it.style.cssText = "display:flex;align-items:center;gap:8px;min-width:116px;";
          it.innerHTML = `${lineStyleIconSvg(id)}<span>${lbl}</span>`;
          it.onclick = (e2) => {
            e2.stopPropagation();
            val = id;
            onChange(id);
            renderBtn();
            closePopover();
          };
          popover.appendChild(it);
        }
        positionPopover(btn2);
      };
      ctrl.appendChild(btn2);
    }
    const tooltipEl = document.createElement("div");
    tooltipEl.className = "tvd-tooltip";
    document.body.appendChild(tooltipEl);
    function addHelpIcon(parentEl, helpText) {
      if (!helpText) return;
      const badge = document.createElement("span");
      badge.className = "tvd-help";
      badge.textContent = "?";
      badge.onmouseenter = () => {
        tooltipEl.textContent = helpText;
        tooltipEl.style.display = "block";
        const r = badge.getBoundingClientRect();
        tooltipEl.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - 252))}px`;
        tooltipEl.style.top = `${Math.max(8, r.top - tooltipEl.offsetHeight - 6)}px`;
      };
      badge.onmouseleave = () => {
        tooltipEl.style.display = "none";
      };
      parentEl.appendChild(badge);
    }
    function addCustomSelect(ctrl, opts, value, onChange, extraCss) {
      let cur = value;
      const btn2 = document.createElement("button");
      btn2.type = "button";
      btn2.className = "tvd-icon-select";
      btn2.style.cssText = extraCss || "flex:1;min-width:90px;";
      const renderLbl = () => {
        const found = opts.find((o) => String(o.value) === String(cur)) || opts[0];
        btn2.innerHTML = `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${found ? found.label : ""}</span><span style="opacity:0.65;font-size:10px;flex-shrink:0;">▾</span>`;
      };
      renderLbl();
      btn2.onclick = (ev) => {
        ev.stopPropagation();
        popover.innerHTML = "";
        popover.style.minWidth = `${Math.max(120, btn2.getBoundingClientRect().width)}px`;
        for (const o of opts) {
          const it = document.createElement("div");
          it.className = "tvd-menu-item" + (String(o.value) === String(cur) ? " active" : "");
          it.textContent = o.label;
          it.onclick = (e2) => {
            e2.stopPropagation();
            cur = o.value;
            onChange(o.value);
            renderLbl();
            closePopover();
          };
          popover.appendChild(it);
        }
        positionPopover(btn2);
      };
      ctrl.appendChild(btn2);
    }
    function renderGlobalGeneralTab(helpers) {
      const { addSection, addRow, addCheck, addSelect } = helpers;
      addSection(tr("secApp"));
      addRow(tr("language"), (ctrl) => {
        addSelect(
          ctrl,
          [
            { value: "vi", label: "Tiếng Việt" },
            { value: "en", label: "English" }
          ],
          state.config.language || "en",
          (v) => {
            state.config.language = v;
            saveConfig();
            refreshStatus();
            renderGlobalSettingsModal();
          }
        );
      });
      addRow(tr("defaultMode"), (ctrl) => {
        addSelect(
          ctrl,
          [
            { value: "overlay", label: tr("modeOverlay") },
            { value: "tv", label: tr("modeTv") }
          ],
          state.config.defaultMode || "overlay",
          (v) => {
            state.config.defaultMode = v;
            if (typeof setNativeTvMode === "function") setNativeTvMode(v === "tv");
            else state.nativeTvMode = v === "tv";
            saveConfig();
            refreshStatus();
          }
        );
      }, tr("helpDefaultMode"));
      addCheck(tr("autoStart"), state.config.autoStartExpanded !== false, (v) => {
        state.config.autoStartExpanded = v;
        saveConfig();
      }, tr("helpAutoStart"));
      addSection(tr("secBehavior"));
      addCheck(tr("stayMode"), !!state.config.stayInDrawingMode, (v) => {
        state.config.stayInDrawingMode = v;
        saveConfig();
      }, tr("helpStayMode"));
      addCheck(tr("priceLabels"), state.config.showPriceLabels !== false, (v) => {
        state.config.showPriceLabels = v;
        saveConfig();
      }, tr("helpPriceLabels"));
      addCheck(tr("blockTvAds"), state.config.blockTvAds !== false, (v) => {
        state.config.blockTvAds = v;
        saveConfig();
        if (typeof applyTvAdBlocker === "function") applyTvAdBlocker();
      }, tr("helpBlockTvAds"));
    }
    function renderGlobalDefaultsTab(helpers) {
      const { addSection, addRow, addCheck, addSelect } = helpers;
      addSection(tr("secStrokeFill"));
      addRow(tr("lineLabel"), (ctrl) => {
        let curCol = state.config.color || "#2962ff";
        const btn2 = document.createElement("button");
        btn2.type = "button";
        btn2.className = "tvd-swatch-btn";
        const box = document.createElement("span");
        box.className = "tvd-swatch";
        box.style.cssText = `width:100%;height:100%;background:${curCol};border-radius:4px;`;
        btn2.appendChild(box);
        btn2.onclick = (ev) => {
          ev.stopPropagation();
          showColorPopover(btn2, curCol, state.config.lineOpacity, (c, op) => {
            curCol = c;
            box.style.background = c;
            state.config.color = c;
            if (op !== void 0) state.config.lineOpacity = op;
            saveConfig();
          });
        };
        ctrl.appendChild(btn2);
        addLineWidthPicker(ctrl, state.config.lineWidth || 2, (w) => {
          state.config.lineWidth = w;
          saveConfig();
        });
        addLineStylePicker(ctrl, state.config.lineStyle || "solid", (st) => {
          state.config.lineStyle = st;
          saveConfig();
        });
      });
      addRow(tr("backgroundLabel"), (ctrl) => {
        let curCol = state.config.fillColor || "#2962ff";
        let curOp = state.config.fillOpacity ?? 0.2;
        const btn2 = document.createElement("button");
        btn2.type = "button";
        btn2.className = "tvd-swatch-btn";
        const box = document.createElement("span");
        box.className = "tvd-swatch";
        box.style.cssText = `width:100%;height:100%;background:${curCol};opacity:${curOp};border-radius:4px;`;
        btn2.appendChild(box);
        btn2.onclick = (ev) => {
          ev.stopPropagation();
          showColorPopover(btn2, curCol, curOp, (c, op) => {
            curCol = c;
            if (op !== void 0) curOp = op;
            box.style.background = c;
            box.style.opacity = String(curOp);
            state.config.fillColor = c;
            state.config.fillOpacity = curOp;
            saveConfig();
          });
        };
        ctrl.appendChild(btn2);
      });
      addRow(tr("textLabel"), (ctrl) => {
        let curCol = state.config.textColor || "#d1d4dc";
        const btn2 = document.createElement("button");
        btn2.type = "button";
        btn2.className = "tvd-swatch-btn";
        const box = document.createElement("span");
        box.className = "tvd-swatch";
        box.style.cssText = `width:100%;height:100%;background:${curCol};border-radius:4px;`;
        btn2.appendChild(box);
        btn2.onclick = (ev) => {
          ev.stopPropagation();
          showColorPopover(btn2, curCol, void 0, (c) => {
            curCol = c;
            box.style.background = c;
            state.config.textColor = c;
            saveConfig();
          });
        };
        ctrl.appendChild(btn2);
        addSelect(
          ctrl,
          [10, 11, 12, 14, 16, 18, 20, 24, 28, 32].map((sz) => ({ value: sz, label: `${sz}px` })),
          state.config.fontSize || 14,
          (v) => {
            state.config.fontSize = Number(v);
            saveConfig();
          }
        );
      });
      addRow(tr("rrRatioLabel"), (ctrl) => {
        const inp = document.createElement("input");
        inp.type = "number";
        inp.step = "0.1";
        inp.min = "0.1";
        inp.className = "tvd-input";
        inp.style.width = "84px";
        inp.value = String(state.config.rrRatio ?? 2);
        inp.onchange = () => {
          const val = parseFloat(inp.value);
          if (val > 0) {
            state.config.rrRatio = val;
            saveConfig();
          }
        };
        ctrl.appendChild(inp);
      });
      addCheck(tr("middleLineLabel"), state.config.showMidline !== false, (v) => {
        state.config.showMidline = v;
        saveConfig();
      });
      addCheck(tr("fillsCoverCandles"), state.config.fillsCoverCandles === true, (v) => {
        state.config.fillsCoverCandles = v;
        saveConfig();
      });
    }
    function renderGlobalShortcutsTab(helpers) {
      const { content, addSection, addRow } = helpers;
      addSection(tr("secGeneralShortcuts"));
      const hint = document.createElement("div");
      hint.style.cssText = "font-size:12px;color:#868993;margin-bottom:8px;";
      hint.textContent = tr("shortcutHint");
      content.appendChild(hint);
      const generalLabels = {
        toggleMode: tr("scToggleMode"),
        undo: tr("scUndo"),
        redo: tr("scRedo"),
        duplicate: tr("scDuplicate"),
        deleteSelected: tr("scDeleteSelected"),
        cancelDraw: tr("scCancelDraw"),
        toggleStay: tr("scToggleStay"),
        toggleMagnet: tr("scToggleMagnet"),
        toggleLockAll: tr("scToggleLockAll"),
        toggleHideAll: tr("scToggleHideAll"),
        openSettings: tr("scOpenSettings"),
        journalSnapshot: tr("scJournalSnapshot")
      };
      const addShortcutRow = (id, label, removable) => {
        addRow(label, (ctrl) => {
          const btn2 = document.createElement("button");
          btn2.type = "button";
          const isRec = modalCtx.recordingKey === id;
          btn2.className = "tvd-kbd" + (isRec ? " recording" : "");
          btn2.textContent = isRec ? tr("pressKeys") : state.config.shortcuts[id] || "—";
          btn2.onclick = () => {
            modalCtx.recordingKey = id;
            renderGlobalSettingsModal();
          };
          if (isRec) {
            const onKey = (ev) => {
              ev.preventDefault();
              ev.stopImmediatePropagation();
              if (ev.key === "Escape") {
                modalCtx.recordingKey = null;
                window.removeEventListener("keydown", onKey, true);
                renderGlobalSettingsModal();
                return;
              }
              if (ev.key === "Backspace" || ev.key === "Delete") {
                state.config.shortcuts[id] = "";
                modalCtx.recordingKey = null;
                window.removeEventListener("keydown", onKey, true);
                saveConfig();
                renderGlobalSettingsModal();
                return;
              }
              const combo = formatShortcutCombo(ev);
              if (!combo) return;
              state.config.shortcuts[id] = combo;
              modalCtx.recordingKey = null;
              window.removeEventListener("keydown", onKey, true);
              saveConfig();
              renderGlobalSettingsModal();
            };
            window.addEventListener("keydown", onKey, true);
            setTimeout(() => btn2.focus(), 0);
          }
          ctrl.appendChild(btn2);
          if (removable) {
            const rmBtn = document.createElement("button");
            rmBtn.type = "button";
            rmBtn.className = "tvd-tpl-icon-btn";
            rmBtn.title = tr("remove");
            rmBtn.textContent = "✕";
            rmBtn.onclick = () => {
              delete state.config.shortcuts[id];
              if (modalCtx.recordingKey === id) modalCtx.recordingKey = null;
              saveConfig();
              renderGlobalSettingsModal();
            };
            ctrl.appendChild(rmBtn);
          }
        });
      };
      for (const id of GENERAL_SHORTCUT_IDS) {
        addShortcutRow(id, generalLabels[id] || id, false);
      }
      const shapeHdr = document.createElement("div");
      shapeHdr.style.cssText = "display:flex;align-items:center;justify-content:space-between;margin:14px 0 6px;";
      const shapeSec = document.createElement("div");
      shapeSec.style.cssText = "font-size:11px;font-weight:700;color:#868993;text-transform:uppercase;letter-spacing:0.6px;";
      shapeSec.textContent = tr("secShapeShortcuts");
      const addShapeBtn = document.createElement("button");
      addShapeBtn.type = "button";
      addShapeBtn.className = "tvd-btn-sec";
      addShapeBtn.style.cssText = "padding:2px 8px;font-size:13px;line-height:1.2;display:inline-flex;align-items:center;gap:4px;";
      addShapeBtn.innerHTML = `<span style="font-size:15px;font-weight:700;">+</span><span>${tr("addBtn")}</span>`;
      addShapeBtn.onclick = (ev) => {
        ev.stopPropagation();
        popover.innerHTML = "";
        popover.style.maxHeight = "260px";
        popover.style.overflowY = "auto";
        const available = Object.keys(TOOL_NAMES).filter(
          (tid) => tid !== "cursor" && state.config.shortcuts[tid] === void 0 && isToolEnabled(tid)
        );
        if (!available.length) {
          const empty = document.createElement("div");
          empty.className = "tvd-menu-item";
          empty.style.color = "#868993";
          empty.textContent = tr("allShapesAdded");
          popover.appendChild(empty);
        } else {
          let shownGroup = 0;
          for (const grp of TOOL_GROUPS) {
            const grpTools = grp.tools.filter((tid) => available.includes(tid));
            if (!grpTools.length) continue;
            const hdr = document.createElement("div");
            hdr.style.cssText = `font-size:10px;font-weight:700;color:#787b86;letter-spacing:0.6px;padding:${shownGroup ? "8px" : "2px"} 8px 4px;${shownGroup ? "margin-top:4px;border-top:1px solid rgba(255,255,255,0.07);" : ""}`;
            hdr.textContent = tr(grp.key);
            popover.appendChild(hdr);
            shownGroup++;
            for (const tid of grpTools) {
              const it = document.createElement("div");
              it.className = "tvd-menu-item";
              it.innerHTML = `<span style="display:inline-flex;align-items:center;opacity:0.9;">${getToolIconSvg(tid)}</span><span>${trTool(tid)}</span>`;
              it.onclick = (e2) => {
                e2.stopPropagation();
                state.config.shortcuts[tid] = "";
                modalCtx.recordingKey = tid;
                saveConfig();
                closePopover();
                renderGlobalSettingsModal();
              };
              popover.appendChild(it);
            }
          }
        }
        positionPopover(addShapeBtn);
      };
      shapeHdr.appendChild(shapeSec);
      shapeHdr.appendChild(addShapeBtn);
      content.appendChild(shapeHdr);
      const addedShapeIds = Object.keys(state.config.shortcuts).filter(
        (id) => !GENERAL_SHORTCUT_IDS.includes(id) && TOOL_NAMES[id]
      );
      if (!addedShapeIds.length) {
        const emptyHint = document.createElement("div");
        emptyHint.style.cssText = "font-size:12px;color:#6b707d;padding:4px 0;";
        emptyHint.textContent = tr("noShapeShortcuts");
        content.appendChild(emptyHint);
      } else {
        for (const id of addedShapeIds) {
          addShortcutRow(id, trTool(id), true);
        }
      }
      const resetRow = document.createElement("div");
      resetRow.style.cssText = "margin-top:12px;";
      const resetScBtn = document.createElement("button");
      resetScBtn.type = "button";
      resetScBtn.className = "tvd-btn-sec";
      resetScBtn.textContent = tr("resetShortcuts");
      resetScBtn.onclick = () => {
        state.config.shortcuts = { ...DEFAULT_SHORTCUTS };
        modalCtx.recordingKey = null;
        saveConfig();
        renderGlobalSettingsModal();
      };
      resetRow.appendChild(resetScBtn);
      content.appendChild(resetRow);
    }
    function renderGlobalDataTab(helpers) {
      const { addSection, addRow } = helpers;
      const mkActionBtn = (label, cls, onClick) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = cls || "tvd-btn-sec";
        b.textContent = label;
        b.onclick = onClick;
        return b;
      };
      addSection(tr("secTelegram"));
      addRow(tr("telegramTokenLabel"), (ctrl) => {
        const inp = document.createElement("input");
        inp.type = "password";
        inp.className = "tvd-input";
        inp.style.cssText = "flex:1;min-width:0;";
        inp.placeholder = "123456789:AA...";
        inp.autocomplete = "off";
        inp.value = state.config.telegramToken || "";
        inp.onchange = () => {
          state.config.telegramToken = inp.value.trim();
        };
        ctrl.appendChild(inp);
      }, tr("telegramTokenHelp"));
      addRow(tr("telegramChatLabel"), (ctrl) => {
        const inp = document.createElement("input");
        inp.type = "text";
        inp.className = "tvd-input";
        inp.style.cssText = "flex:1;min-width:0;";
        inp.placeholder = "123456789";
        inp.value = state.config.telegramChatId || "";
        inp.onchange = () => {
          state.config.telegramChatId = inp.value.trim();
        };
        ctrl.appendChild(inp);
        const b = mkActionBtn(tr("telegramTest"), "tvd-btn-sec", async () => {
          b.disabled = true;
          const r = await sendTelegramText(`✅ NoLineLimit-Plus: ${tr("telegramTestMessage")} (${state.ticker || ""})`);
          b.disabled = false;
          showNotice(r.ok ? tr("telegramTestOk") : r.message, r.ok);
        });
        ctrl.appendChild(b);
      }, tr("telegramChatHelp"));
      addRow(tr("journalToTelegramLabel"), (ctrl) => {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = !!state.config.journalToTelegram;
        cb.onchange = () => {
          state.config.journalToTelegram = cb.checked;
        };
        ctrl.appendChild(cb);
        const b = mkActionBtn(tr("journalNow"), "tvd-btn-sec", () => {
          takeJournalSnapshot();
        });
        ctrl.appendChild(b);
      }, tr("journalHelp"));
      addSection(tr("secSyncServer"));
      addRow(tr("syncServerLabel"), (ctrl) => {
        const inp = document.createElement("input");
        inp.type = "url";
        inp.className = "tvd-input";
        inp.style.cssText = "flex:1;min-width:0;";
        inp.placeholder = DEFAULT_SYNC_SERVER;
        inp.value = state.config.syncServerUrl || "";
        inp.onchange = () => {
          const v = inp.value.trim();
          state.config.syncServerUrl = /^https?:\/\//i.test(v) ? v : "";
          inp.value = state.config.syncServerUrl;
        };
        ctrl.appendChild(inp);
      }, tr("syncServerHelp"));
      addSection(tr("secTvSync"));
      addRow(tr("importCopyBtn"), (ctrl) => {
        const b = mkActionBtn(tr("importCopyBtn"), "tvd-btn-sec", () => {
          if (typeof importFromTradingView === "function") {
            const res = importFromTradingView(false);
            b.textContent = `${tr("importCopyBtn")} (${res.imported})`;
          }
          refreshStatus();
        });
        b.style.flex = "1";
        ctrl.appendChild(b);
      }, tr("helpImportCopy"));
      addRow(tr("importFreeBtn"), (ctrl) => {
        const b = mkActionBtn(tr("importFreeBtn"), "tvd-btn-sec", () => {
          if (typeof importFromTradingView === "function") {
            const res = importFromTradingView(true);
            b.textContent = `${tr("importFreeBtn")} (${res.imported})`;
          }
          refreshStatus();
        });
        b.style.flex = "1";
        ctrl.appendChild(b);
      }, tr("helpImportFree"));
      addRow(tr("syncPresets"), (ctrl) => {
        const b = mkActionBtn(tr("syncPresets"), "tvd-btn-sec", () => {
          if (typeof syncTvPresets === "function") {
            const n = syncTvPresets();
            b.textContent = `${tr("syncPresets")} (${n})`;
          }
          refreshStatus();
        });
        b.style.flex = "1";
        ctrl.appendChild(b);
      }, tr("helpSyncPresets"));
      if (typeof migrateLegacyShapes === "function") {
        addRow(tr("migrateLegacy"), (ctrl) => {
          const b = mkActionBtn(tr("migrateBtn"), "tvd-btn-sec", () => {
            migrateLegacyShapes();
            refreshStatus();
          });
          b.style.flex = "1";
          ctrl.appendChild(b);
        }, tr("helpMigrate"));
      }
      addSection(tr("qrShareBtn"));
      addRow(tr("qrShareBtn"), (ctrl) => {
        const qrBtn = mkActionBtn(tr("qrShareBtn"), "tvd-btn-pri", () => {
          closeSettingsModal(true);
          openQrShareModal();
        });
        qrBtn.style.flex = "1";
        ctrl.appendChild(qrBtn);
      }, tr("qrHelp"));
      addSection(tr("secBackup"));
      addRow(tr("secBackup"), (ctrl) => {
        const expBtn = mkActionBtn(tr("exportJson"), "tvd-btn-sec", () => {
          const payload = JSON.stringify({ config: state.config, db: state.db }, null, 2);
          const blob = new Blob([payload], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = "nolinelimit-backup.json";
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1e3);
        });
        expBtn.style.flex = "1";
        const impBtn = mkActionBtn(tr("importJson"), "tvd-btn-sec", () => {
          const inp = document.createElement("input");
          inp.type = "file";
          inp.accept = "application/json,.json";
          inp.onchange = () => {
            const f = inp.files && inp.files[0];
            if (!f) return;
            const reader = new FileReader();
            reader.onload = () => {
              try {
                const parsed = JSON.parse(String(reader.result || "{}"));
                if (parsed.config) {
                  Object.assign(state.config, DEFAULT_CONFIG, parsed.config);
                  state.config.shortcuts = Object.assign({}, DEFAULT_SHORTCUTS, parsed.config.shortcuts || {});
                  saveConfig();
                }
                if (parsed.db && typeof parsed.db === "object") {
                  pushHistory();
                  state.db = parsed.db;
                  saveDb();
                }
                refreshStatus();
                renderGlobalSettingsModal();
              } catch (_) {
              }
            };
            reader.readAsText(f);
          };
          inp.click();
        });
        impBtn.style.flex = "1";
        ctrl.appendChild(expBtn);
        ctrl.appendChild(impBtn);
      }, tr("helpJsonBackup"));
      addRow(tr("clearTicker"), (ctrl) => {
        const clrBtn = mkActionBtn(`${tr("delete")} (${state.ticker})`, "tvd-btn-sec", () => {
          const arr = getShapes();
          if (!arr.length) return;
          pushHistory();
          arr.length = 0;
          state.selectedIds.clear();
          saveDb();
          refreshStatus();
        });
        clrBtn.style.cssText = "flex:1;color:#f23645;border-color:rgba(242,54,69,0.35);";
        ctrl.appendChild(clrBtn);
      });
    }
    function renderGlobalSettingsModal() {
      if (!modalCtx) return;
      modal.className = "tvd-modal tvd-modal-wide";
      modal.innerHTML = "";
      if (!state.config.shortcuts) state.config.shortcuts = { ...DEFAULT_SHORTCUTS };
      const L = (en, vi) => state.config.language === "vi" ? vi : en;
      const hdr = document.createElement("div");
      hdr.className = "tvd-modal-header";
      const ttlWrap = document.createElement("div");
      ttlWrap.className = "tvd-modal-title-wrap";
      const logoSpan = document.createElement("span");
      logoSpan.style.cssText = "display:inline-flex;align-items:center;flex-shrink:0;";
      logoSpan.innerHTML = ICONS.logo;
      const ttl = document.createElement("div");
      ttl.className = "tvd-modal-title";
      ttl.textContent = tr("settingsTitle");
      ttlWrap.appendChild(logoSpan);
      ttlWrap.appendChild(ttl);
      const xBtn = document.createElement("button");
      xBtn.className = "tvd-btn";
      xBtn.innerHTML = ICONS.close;
      xBtn.onclick = () => closeSettingsModal(false);
      hdr.appendChild(ttlWrap);
      hdr.appendChild(xBtn);
      attachModalDrag(hdr);
      modal.appendChild(hdr);
      const split = document.createElement("div");
      split.className = "tvd-split";
      const sidebar = document.createElement("div");
      sidebar.className = "tvd-sidebar";
      const navIcons = {
        general: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
        defaults: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>`,
        shortcuts: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8"/></svg>`,
        data: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>`
      };
      const navItems = [
        { id: "general", label: tr("general") },
        { id: "defaults", label: tr("defaults") },
        { id: "shortcuts", label: tr("shortcuts") },
        { id: "data", label: tr("dataSync") }
      ];
      for (const ni of navItems) {
        const btn2 = document.createElement("button");
        btn2.type = "button";
        btn2.className = "tvd-nav-item" + (modalCtx.tab === ni.id ? " active" : "");
        btn2.innerHTML = `<span style="display:inline-flex;align-items:center;opacity:0.85;">${navIcons[ni.id] || ""}</span><span>${ni.label}</span>`;
        btn2.onclick = () => {
          modalCtx.tab = ni.id;
          modalCtx.recordingKey = null;
          renderGlobalSettingsModal();
        };
        sidebar.appendChild(btn2);
      }
      split.appendChild(sidebar);
      const content = document.createElement("div");
      content.className = "tvd-content";
      const addRow = (labelText, buildCtrl, helpText) => {
        const row2 = document.createElement("div");
        row2.className = "tvd-row";
        const lbl = document.createElement("div");
        lbl.className = "tvd-row-label";
        const txt = document.createElement("span");
        txt.textContent = labelText;
        lbl.appendChild(txt);
        addHelpIcon(lbl, helpText);
        const ctrl = document.createElement("div");
        ctrl.className = "tvd-row-ctrl";
        buildCtrl(ctrl);
        row2.appendChild(lbl);
        row2.appendChild(ctrl);
        content.appendChild(row2);
      };
      const addSection = (titleText) => {
        const sec = document.createElement("div");
        sec.style.cssText = "font-size:11px;font-weight:700;color:#868993;text-transform:uppercase;letter-spacing:0.6px;margin:10px 0 6px;";
        sec.textContent = titleText;
        content.appendChild(sec);
      };
      const addCheck = (labelText, checked, onChange, helpText) => {
        const wrap = document.createElement("label");
        wrap.style.cssText = "display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px;color:#d1d4dc;padding:5px 0;";
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = !!checked;
        cb.onchange = () => onChange(cb.checked);
        const sp = document.createElement("span");
        sp.textContent = labelText;
        wrap.appendChild(cb);
        wrap.appendChild(sp);
        addHelpIcon(wrap, helpText);
        content.appendChild(wrap);
      };
      const addSelect = (ctrl, opts, value, onChange) => {
        addCustomSelect(ctrl, opts, value, onChange, "flex:1;min-width:120px;");
      };
      const tabHelpers = { content, addSection, addRow, addCheck, addSelect };
      if (modalCtx.tab === "general") renderGlobalGeneralTab(tabHelpers);
      else if (modalCtx.tab === "defaults") renderGlobalDefaultsTab(tabHelpers);
      else if (modalCtx.tab === "shortcuts") renderGlobalShortcutsTab(tabHelpers);
      else if (modalCtx.tab === "data") renderGlobalDataTab(tabHelpers);
      split.appendChild(content);
      modal.appendChild(split);
      const ftr = document.createElement("div");
      ftr.className = "tvd-modal-footer";
      const leftGrp = document.createElement("div");
      const resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "tvd-btn-sec";
      resetBtn.textContent = tr("resetDefaults");
      resetBtn.onclick = () => {
        Object.assign(state.config, JSON.parse(JSON.stringify(DEFAULT_CONFIG)));
        state.config.shortcuts = { ...DEFAULT_SHORTCUTS };
        saveConfig();
        refreshStatus();
        renderGlobalSettingsModal();
      };
      leftGrp.appendChild(resetBtn);
      const rightGrp = document.createElement("div");
      rightGrp.style.cssText = "display:flex;gap:8px;";
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "tvd-btn-sec";
      cancelBtn.textContent = tr("cancel");
      cancelBtn.onclick = () => closeSettingsModal(false);
      const okBtn = document.createElement("button");
      okBtn.type = "button";
      okBtn.className = "tvd-btn-pri";
      okBtn.textContent = tr("ok");
      okBtn.onclick = () => closeSettingsModal(true);
      rightGrp.appendChild(cancelBtn);
      rightGrp.appendChild(okBtn);
      ftr.appendChild(leftGrp);
      ftr.appendChild(rightGrp);
      modal.appendChild(ftr);
    }
    function renderSettingsModal() {
      if (!modalCtx) return;
      const s = modalCtx.shape;
      if (!s) {
        renderGlobalSettingsModal();
        return;
      }
      modal.className = "tvd-modal";
      const target = s;
      const title = trTool(s.tool);
      modal.innerHTML = "";
      const hdr = document.createElement("div");
      hdr.className = "tvd-modal-header";
      const titleWrap = document.createElement("div");
      titleWrap.className = "tvd-modal-title-wrap";
      const ttl = document.createElement("div");
      ttl.className = "tvd-modal-title";
      ttl.textContent = s.name || title;
      const renBtn = document.createElement("button");
      renBtn.type = "button";
      renBtn.className = "tvd-rename-btn";
      renBtn.title = tr("rename");
      renBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`;
      const startRename = () => {
        titleWrap.innerHTML = "";
        const inp = document.createElement("input");
        inp.type = "text";
        inp.className = "tvd-title-input";
        inp.value = s.name || "";
        inp.placeholder = title;
        let done = false;
        const finish = (commitName) => {
          if (done) return;
          done = true;
          if (commitName) {
            const val = inp.value.trim();
            if (val) s.name = val;
            else delete s.name;
          }
          titleWrap.innerHTML = "";
          ttl.textContent = s.name || title;
          titleWrap.appendChild(ttl);
          titleWrap.appendChild(renBtn);
        };
        inp.onkeydown = (ev) => {
          ev.stopPropagation();
          if (ev.key === "Enter") finish(true);
          else if (ev.key === "Escape") finish(false);
        };
        inp.onblur = () => finish(true);
        titleWrap.appendChild(inp);
        setTimeout(() => {
          inp.focus();
          inp.select();
        }, 0);
      };
      renBtn.onclick = (ev) => {
        ev.stopPropagation();
        startRename();
      };
      ttl.ondblclick = (ev) => {
        ev.stopPropagation();
        startRename();
      };
      titleWrap.appendChild(ttl);
      titleWrap.appendChild(renBtn);
      const xBtn = document.createElement("button");
      xBtn.className = "tvd-btn";
      xBtn.innerHTML = ICONS.close;
      xBtn.onclick = () => closeSettingsModal(false);
      hdr.appendChild(titleWrap);
      hdr.appendChild(xBtn);
      attachModalDrag(hdr);
      modal.appendChild(hdr);
      const tabs = document.createElement("div");
      tabs.className = "tvd-tabs";
      const hasInputs = s && typeof SHAPE_INPUT_PANELS !== "undefined" && SHAPE_INPUT_PANELS[s.tool];
      const tabDefs = [];
      if (hasInputs) tabDefs.push({ id: "inputs", label: tr("tabInputs") });
      if (!s || s.tool !== "text") tabDefs.push({ id: "style", label: tr("tabStyle") });
      if (s && ["trend", "infoline", "box", "circle", "ellipse", "triangle", "channel", "flatchannel", "disjointchannel", "hline", "hray", "vline", "text", "textnote", "pricenote", "note", "callout", "comment", "signpost"].includes(s.tool)) {
        tabDefs.push({ id: "text", label: tr("tabText") });
      }
      if (s && Array.isArray(s.pts) && s.pts.length) tabDefs.push({ id: "coords", label: tr("tabCoords") });
      tabDefs.push({ id: "vis", label: tr("tabVis") });
      for (const td of tabDefs) {
        const tb = document.createElement("button");
        tb.className = "tvd-tab" + (modalCtx.tab === td.id ? " active" : "");
        tb.textContent = td.label;
        tb.onclick = () => {
          modalCtx.tab = td.id;
          renderSettingsModal();
        };
        tabs.appendChild(tb);
      }
      modal.appendChild(tabs);
      const body = document.createElement("div");
      body.className = "tvd-modal-body";
      const addRow = (labelText, buildCtrl, helpText) => {
        const row2 = document.createElement("div");
        row2.className = "tvd-row";
        const lbl = document.createElement("div");
        lbl.className = "tvd-row-label";
        const txt = document.createElement("span");
        txt.textContent = labelText;
        lbl.appendChild(txt);
        addHelpIcon(lbl, helpText);
        const ctrl = document.createElement("div");
        ctrl.className = "tvd-row-ctrl";
        buildCtrl(ctrl);
        row2.appendChild(lbl);
        row2.appendChild(ctrl);
        body.appendChild(row2);
      };
      const addColorInput = (ctrl, colorVal, opVal, onUpdate) => {
        let curCol = colorVal || "#2962ff";
        let curOp = opVal;
        const btn2 = document.createElement("button");
        btn2.type = "button";
        btn2.className = "tvd-swatch-btn";
        const box = document.createElement("span");
        box.className = "tvd-swatch";
        box.style.cssText = `width:100%;height:100%;background:${curCol};opacity:${curOp ?? 1};border-radius:4px;`;
        btn2.appendChild(box);
        btn2.onclick = (ev) => {
          ev.stopPropagation();
          showColorPopover(btn2, curCol, curOp ?? 1, (c, op) => {
            curCol = c;
            curOp = op;
            box.style.background = c;
            if (op !== void 0) box.style.opacity = String(op);
            onUpdate(c, op);
          });
        };
        ctrl.appendChild(btn2);
      };
      const addCheckRow = (labelText, checked, onChange, helpText) => {
        addRow(labelText, (ctrl) => {
          const cb = document.createElement("input");
          cb.type = "checkbox";
          cb.className = "tvd-checkbox";
          cb.checked = !!checked;
          cb.onchange = () => onChange(cb.checked);
          ctrl.appendChild(cb);
        }, helpText);
      };
      const addBorderOrLineRow = (isBorder) => {
        addRow(isBorder ? tr("borderLabel") : tr("lineLabel"), (ctrl) => {
          if (isBorder) {
            const bCb = document.createElement("input");
            bCb.type = "checkbox";
            bCb.className = "tvd-checkbox";
            bCb.checked = target.showBorder !== false;
            bCb.onchange = () => {
              target.showBorder = bCb.checked;
            };
            ctrl.appendChild(bCb);
          }
          addColorInput(ctrl, target.color || state.config.color, target.lineOpacity ?? 1, (c, op) => {
            target.color = c;
            target.lineOpacity = op;
          });
          addLineWidthPicker(ctrl, target.lineWidth || 2, (w) => {
            target.lineWidth = w;
          });
          addLineStylePicker(ctrl, target.lineStyle || "solid", (st) => {
            target.lineStyle = st;
          });
        });
      };
      const addExtendRow = () => {
        addRow(tr("extendLabel"), (ctrl) => {
          const btn2 = document.createElement("button");
          btn2.type = "button";
          btn2.className = "tvd-icon-select";
          btn2.style.flex = "1";
          const updateExtLabel = () => {
            const l = !!target.extendLeft, r = !!target.extendRight;
            btn2.innerHTML = `<span>${l && r ? tr("extendBoth") : l ? tr("extendLeft") : r ? tr("extendRight") : tr("dontExtend")}</span><span style="opacity:0.65;font-size:10px;">▾</span>`;
          };
          updateExtLabel();
          btn2.onclick = (ev) => {
            ev.stopPropagation();
            popover.innerHTML = "";
            for (const [k, lbl] of [["extendLeft", tr("extendLeftLine")], ["extendRight", tr("extendRightLine")]]) {
              const row2 = document.createElement("label");
              row2.className = "tvd-menu-item";
              const cb = document.createElement("input");
              cb.type = "checkbox";
              cb.className = "tvd-checkbox";
              cb.checked = !!target[k];
              cb.onchange = () => {
                target[k] = cb.checked;
                updateExtLabel();
              };
              row2.appendChild(cb);
              row2.appendChild(document.createTextNode(lbl));
              popover.appendChild(row2);
            }
            positionPopover(btn2);
          };
          ctrl.appendChild(btn2);
        });
      };
      const addBackgroundRow = () => {
        addRow(tr("backgroundLabel"), (ctrl) => {
          const cb = document.createElement("input");
          cb.type = "checkbox";
          cb.className = "tvd-checkbox";
          cb.checked = target.showFill !== false && (target.fillOpacity ?? state.config.fillOpacity) > 0;
          cb.onchange = () => {
            target.showFill = cb.checked;
            if (cb.checked && !(target.fillOpacity > 0)) target.fillOpacity = 0.2;
          };
          ctrl.appendChild(cb);
          addColorInput(ctrl, target.fillColor || target.color || state.config.fillColor, target.fillOpacity ?? state.config.fillOpacity, (c, op) => {
            target.fillColor = c;
            target.fillOpacity = op;
            if (op > 0) target.showFill = true;
          });
        });
      };
      const fieldCtx = {
        body,
        addRow,
        addColorInput,
        addCheckRow,
        addBorderOrLineRow,
        addExtendRow,
        addBackgroundRow,
        addCustomSelect
      };
      if (modalCtx.tab === "inputs" && s && typeof SHAPE_INPUT_PANELS !== "undefined" && SHAPE_INPUT_PANELS[s.tool]) {
        SHAPE_INPUT_PANELS[s.tool](fieldCtx, s, target);
      } else if (modalCtx.tab === "style") {
        const panelRenderer = SHAPE_STYLE_PANELS[s.tool];
        if (panelRenderer) panelRenderer(fieldCtx, s, target);
        else addBorderOrLineRow(false);
      } else if (modalCtx.tab === "text" && s) {
        addRow(tr("fontAndStyle"), (ctrl) => {
          addColorInput(ctrl, s.textColor || "#d1d4dc", void 0, (c) => {
            s.textColor = c;
          });
          addCustomSelect(
            ctrl,
            [10, 12, 14, 16, 18, 20, 24].map((sz) => ({ value: sz, label: String(sz) })),
            s.fontSize || 14,
            (v) => {
              s.fontSize = Number(v);
            },
            "min-width:68px;"
          );
          const bBtn = document.createElement("button");
          bBtn.className = "tvd-btn-sec";
          bBtn.style.cssText = `height:30px;padding:0 11px;font-weight:700;${s.boldText ? "background:#434651;border-color:#5b5f6d;" : ""}`;
          bBtn.textContent = "B";
          bBtn.onclick = () => {
            s.boldText = !s.boldText;
            renderSettingsModal();
          };
          ctrl.appendChild(bBtn);
          const iBtn = document.createElement("button");
          iBtn.className = "tvd-btn-sec";
          iBtn.style.cssText = `height:30px;padding:0 12px;font-style:italic;${s.italicText ? "background:#434651;border-color:#5b5f6d;" : ""}`;
          iBtn.textContent = "I";
          iBtn.onclick = () => {
            s.italicText = !s.italicText;
            renderSettingsModal();
          };
          ctrl.appendChild(iBtn);
        });
        const ta = document.createElement("textarea");
        ta.className = "tvd-input";
        ta.placeholder = tr("addTextPlaceholder");
        ta.rows = 4;
        ta.style.cssText = "width:100%;height:auto;min-height:88px;padding:10px 12px;line-height:1.45;resize:vertical;border-radius:8px;border-color:#2962ff;";
        ta.value = s.text || "";
        ta.oninput = () => {
          s.text = ta.value;
        };
        body.appendChild(ta);
        if (s.tool !== "text") {
          addRow(tr("textAlignment"), (ctrl) => {
            addCustomSelect(
              ctrl,
              [["top", tr("alignTop")], ["middle", tr("alignMiddle")], ["bottom", tr("alignBottom")]].map(([v, l]) => ({ value: v, label: l })),
              s.textVAlign || (s.tool === "box" ? "middle" : "top"),
              (v) => {
                s.textVAlign = v;
              },
              "flex:1;min-width:86px;"
            );
            addCustomSelect(
              ctrl,
              [["left", tr("alignLeft")], ["center", tr("alignCenter")], ["right", tr("alignRight")]].map(([v, l]) => ({ value: v, label: l })),
              s.textAlign || "center",
              (v) => {
                s.textAlign = v;
              },
              "flex:1;min-width:86px;"
            );
          });
        }
      } else if (modalCtx.tab === "coords" && s) {
        const tv = tvChart();
        s.pts.forEach((pt, idx) => {
          addRow(`#${idx + 1} (${tr("coordPriceBar")})`, (ctrl) => {
            const priceInp = document.createElement("input");
            priceInp.type = "number";
            priceInp.step = "any";
            priceInp.className = "tvd-input";
            priceInp.style.flex = "1";
            priceInp.title = tr("coordPoint");
            priceInp.value = pt.price !== null && pt.price !== void 0 ? pt.price.toFixed(2) : "";
            priceInp.oninput = () => {
              const v = parseFloat(priceInp.value);
              if (Number.isFinite(v)) pt.price = v;
            };
            ctrl.appendChild(priceInp);
            const barInp = document.createElement("input");
            barInp.type = "number";
            barInp.step = "1";
            barInp.className = "tvd-input";
            barInp.style.width = "92px";
            barInp.title = tr("coordBar");
            const barIdx = tv && pt.time != null ? timeToBarIndex(tv, pt.time) : null;
            barInp.value = barIdx !== null && barIdx !== void 0 ? String(barIdx) : "";
            barInp.oninput = () => {
              const v = parseInt(barInp.value, 10);
              const curTv = tvChart();
              if (Number.isFinite(v) && curTv) {
                const t = barIndexToTime(curTv, v);
                if (t !== null) pt.time = t;
              }
            };
            ctrl.appendChild(barInp);
          });
        });
      } else {
        addCheckRow(tr("visShowOnChart"), !s.hidden, (v) => {
          s.hidden = !v;
        });
        addCheckRow(tr("visLockShape"), !!s.locked, (v) => {
          s.locked = v;
        });
        addCheckRow(tr("visAllTimeframes"), s.visAllTimeframes !== false, (v) => {
          s.visAllTimeframes = v;
        });
      }
      modal.appendChild(body);
      const ftr = document.createElement("div");
      ftr.className = "tvd-modal-footer";
      const leftGrp = document.createElement("div");
      const tplBtn = document.createElement("button");
      tplBtn.type = "button";
      tplBtn.className = "tvd-btn-sec";
      tplBtn.style.cssText = "display:inline-flex;align-items:center;gap:6px;";
      tplBtn.innerHTML = `<span>${tr("templateBtn")}</span><span>▾</span>`;
      tplBtn.onclick = (ev) => {
        ev.stopPropagation();
        openTemplateMenu(tplBtn, [s], () => renderSettingsModal());
      };
      leftGrp.appendChild(tplBtn);
      const rightGrp = document.createElement("div");
      rightGrp.style.cssText = "display:flex;gap:8px;";
      const cancelBtn = document.createElement("button");
      cancelBtn.className = "tvd-btn-sec";
      cancelBtn.textContent = tr("cancel");
      cancelBtn.onclick = () => closeSettingsModal(false);
      const okBtn = document.createElement("button");
      okBtn.className = "tvd-btn-pri";
      okBtn.textContent = tr("ok");
      okBtn.onclick = () => closeSettingsModal(true);
      rightGrp.appendChild(cancelBtn);
      rightGrp.appendChild(okBtn);
      ftr.appendChild(leftGrp);
      ftr.appendChild(rightGrp);
      modal.appendChild(ftr);
    }
    let qrModalOpen = false;
    let qrDesiredMode = "live";
    let qrDesiredScope = "all";
    let qrActiveTab = "share";
    function closeQrShareModal() {
      qrModalOpen = false;
      onSyncStateChange = null;
      modal.style.width = "";
      modalBackdrop.style.display = "none";
      if (typeof refreshStatus === "function") refreshStatus();
    }
    function openQrShareModal() {
      closePopover();
      modalCtx = null;
      qrModalOpen = true;
      qrActiveTab = "share";
      qrDesiredMode = syncState.active ? syncState.mode : "live";
      qrDesiredScope = syncState.active ? syncState.shareScope || "all" : "all";
      modal.style.position = "";
      modal.style.left = "";
      modal.style.top = "";
      modal.style.margin = "";
      modalBackdrop.style.display = "flex";
      onSyncStateChange = () => {
        if (qrModalOpen) renderQrShareModal();
        if (typeof refreshStatus === "function") refreshStatus();
      };
      renderQrShareModal();
      if (!syncState.active) {
        createSyncShare(qrDesiredMode, syncState.joinRole || "view", qrDesiredScope);
      }
    }
    function renderQrShareModal() {
      if (!qrModalOpen) return;
      modal.className = "tvd-modal";
      modal.style.width = "min(410px, calc(100vw - 24px))";
      modal.innerHTML = "";
      const hdr = document.createElement("div");
      hdr.className = "tvd-modal-header";
      hdr.style.cssText = "padding:14px 18px;align-items:flex-start;gap:12px;border-bottom:1px solid var(--tvd-sep);";
      const leftHdr = document.createElement("div");
      leftHdr.style.cssText = "display:flex;align-items:center;gap:11px;min-width:0;flex:1;";
      const iconBadge = document.createElement("div");
      iconBadge.style.cssText = "width:36px;height:36px;border-radius:10px;background:rgba(91,108,246,0.16);border:1px solid rgba(91,108,246,0.28);display:flex;align-items:center;justify-content:center;flex-shrink:0;color:#7b8cff;";
      iconBadge.innerHTML = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`;
      const titleCol = document.createElement("div");
      titleCol.style.cssText = "display:flex;flex-direction:column;gap:2px;min-width:0;";
      const titleRow = document.createElement("div");
      titleRow.style.cssText = "display:flex;align-items:center;gap:7px;flex-wrap:wrap;";
      const title = document.createElement("span");
      title.style.cssText = "font-size:14.5px;font-weight:700;color:var(--tvd-text-strong);";
      title.textContent = tr("qrShareTitle");
      const tickerBadge = document.createElement("span");
      tickerBadge.style.cssText = "font-size:10.5px;font-weight:600;padding:1px 6px;border-radius:5px;background:var(--tvd-bg-input);color:var(--tvd-text-muted);border:1px solid var(--tvd-border);max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
      const activeTicker = syncState.active && syncState.ticker ? syncState.ticker : state.ticker;
      const countSource = Array.isArray(state.db[state.ticker]) && sameTicker(state.ticker, activeTicker) ? state.db[state.ticker] : state.db[activeTicker];
      const activeShapesCount = Array.isArray(countSource) ? countSource.length : getShapes().length;
      tickerBadge.textContent = `${activeTicker} · ${activeShapesCount}`;
      titleRow.appendChild(title);
      titleRow.appendChild(tickerBadge);
      const sub = document.createElement("span");
      sub.style.cssText = "font-size:11.5px;color:var(--tvd-text-muted);line-height:1.35;";
      sub.textContent = tr("qrSubtitle");
      titleCol.appendChild(titleRow);
      titleCol.appendChild(sub);
      leftHdr.appendChild(iconBadge);
      leftHdr.appendChild(titleCol);
      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "tvd-modal-close";
      closeBtn.style.cssText = "width:28px;height:28px;border-radius:50%;background:var(--tvd-bg-input);border:1px solid var(--tvd-border);color:var(--tvd-text-muted);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;";
      closeBtn.innerHTML = ICONS.close;
      closeBtn.onclick = closeQrShareModal;
      hdr.appendChild(leftHdr);
      hdr.appendChild(closeBtn);
      attachModalDrag(hdr);
      modal.appendChild(hdr);
      const body = document.createElement("div");
      body.className = "tvd-modal-body";
      body.style.cssText = "display:flex;flex-direction:column;gap:12px;padding:14px 18px;";
      const noteBox = document.createElement("div");
      noteBox.style.cssText = "display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border-radius:10px;background:var(--tvd-bg-sidebar);border:1px solid var(--tvd-border);font-size:12px;line-height:1.48;color:var(--tvd-text-nav);";
      noteBox.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6c7cff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;margin-top:1px;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg><span>${tr("qrDescNote")}</span>`;
      body.appendChild(noteBox);
      const tabRow = document.createElement("div");
      tabRow.style.cssText = "display:flex;gap:8px;width:100%;";
      const tabDefs = [
        {
          id: "share",
          label: tr("qrTabShare"),
          icon: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3z"/><path d="M17 17h4v4h-4z"/></svg>`
        },
        {
          id: "join",
          label: tr("qrTabJoin"),
          icon: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>`
        }
      ];
      tabDefs.forEach((t) => {
        const active = qrActiveTab === t.id;
        const b = document.createElement("button");
        b.type = "button";
        b.style.cssText = `display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:7px 14px;border-radius:10px;font-size:12.5px;font-weight:600;cursor:pointer;transition:all 0.14s ease;border:1px solid ${active ? "#5b6cf6" : "var(--tvd-border)"};background:${active ? "#4e5ef0" : "var(--tvd-bg-input)"};color:${active ? "#ffffff" : "var(--tvd-text-nav)"};`;
        b.innerHTML = `${t.icon}<span>${t.label}</span>`;
        b.onclick = () => {
          if (qrActiveTab === t.id) return;
          qrActiveTab = t.id;
          renderQrShareModal();
        };
        tabRow.appendChild(b);
      });
      body.appendChild(tabRow);
      if (qrActiveTab === "share") {
        const qrCard = document.createElement("div");
        qrCard.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:11px;padding:16px 14px;border-radius:12px;background:var(--tvd-bg-sidebar);border:1px solid var(--tvd-border);";
        const frameOuter = document.createElement("div");
        frameOuter.style.cssText = "position:relative;padding:10px;display:inline-flex;align-items:center;justify-content:center;";
        const bracketPositions = [
          "top:0;left:0;border-top:2.5px solid #5b6cf6;border-left:2.5px solid #5b6cf6;border-top-left-radius:10px;",
          "top:0;right:0;border-top:2.5px solid #5b6cf6;border-right:2.5px solid #5b6cf6;border-top-right-radius:10px;",
          "bottom:0;left:0;border-bottom:2.5px solid #5b6cf6;border-left:2.5px solid #5b6cf6;border-bottom-left-radius:10px;",
          "bottom:0;right:0;border-bottom:2.5px solid #5b6cf6;border-right:2.5px solid #5b6cf6;border-bottom-right-radius:10px;"
        ];
        bracketPositions.forEach((posCss) => {
          const br = document.createElement("span");
          br.className = "tvd-qr-corner";
          br.style.cssText = `position:absolute;width:18px;height:18px;pointer-events:none;${posCss}`;
          frameOuter.appendChild(br);
        });
        const qrWrap = document.createElement("div");
        qrWrap.style.cssText = "position:relative;overflow:hidden;width:196px;height:196px;border-radius:12px;background:#ffffff;display:flex;align-items:center;justify-content:center;padding:8px;";
        if (syncState.url) {
          const canvas = document.createElement("canvas");
          try {
            renderQrToCanvas(canvas, syncState.url, 180);
            qrWrap.appendChild(canvas);
            const scanLine = document.createElement("div");
            scanLine.className = "tvd-qr-scan-line";
            qrWrap.appendChild(scanLine);
          } catch {
            qrWrap.textContent = syncState.url;
            qrWrap.style.cssText += "color:#131722;font-size:11px;padding:12px;word-break:break-all;";
          }
        } else {
          const spin = document.createElement("span");
          spin.style.cssText = "font-size:12px;color:#434651;text-align:center;padding:10px;";
          spin.textContent = syncState.status === "error" ? syncState.error : tr("qrGenerating");
          qrWrap.appendChild(spin);
        }
        frameOuter.appendChild(qrWrap);
        qrCard.appendChild(frameOuter);
        const hint = document.createElement("div");
        hint.style.cssText = "display:inline-flex;align-items:center;gap:6px;font-size:11.5px;color:var(--tvd-text-muted);text-align:center;";
        hint.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg><span>${tr("qrScanHint")}</span>`;
        qrCard.appendChild(hint);
        const statusPill2 = document.createElement("div");
        statusPill2.style.cssText = "display:inline-flex;align-items:center;gap:7px;padding:4px 12px;border-radius:999px;font-size:12px;font-weight:600;";
        if (syncState.status === "error") {
          statusPill2.style.cssText += "background:rgba(242,54,69,0.14);border:1px solid rgba(242,54,69,0.3);color:#f23645;";
          statusPill2.textContent = syncState.error;
        } else if (syncState.status === "syncing") {
          statusPill2.style.cssText += "background:rgba(91,108,246,0.16);border:1px solid rgba(91,108,246,0.3);color:#7b8cff;";
          statusPill2.textContent = tr("qrSyncing");
        } else if (syncState.id) {
          statusPill2.style.cssText += "background:rgba(8,153,129,0.14);border:1px solid rgba(8,153,129,0.28);color:#26c281;";
          const statusLabel = syncState.peerConnected ? `${tr("qrSyncedVer")} (v${syncState.version}) · ${syncState.id}` : `${tr("qrReady")} · ${syncState.id}`;
          statusPill2.innerHTML = `<span style="width:6px;height:6px;border-radius:50%;background:#26c281;"></span><span>${statusLabel}</span>`;
          const copyIdBtn = document.createElement("button");
          copyIdBtn.type = "button";
          copyIdBtn.title = tr("qrCopyLink");
          copyIdBtn.style.cssText = "display:inline-flex;align-items:center;justify-content:center;background:transparent;border:none;color:inherit;cursor:pointer;padding:0 2px;opacity:0.85;";
          copyIdBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;
          copyIdBtn.onclick = async () => {
            try {
              await navigator.clipboard.writeText(syncState.id);
            } catch {
            }
          };
          statusPill2.appendChild(copyIdBtn);
        }
        qrCard.appendChild(statusPill2);
        const peers = Array.isArray(syncState.peers) ? syncState.peers : [];
        if (syncState.active && syncState.mode === "live") {
          const secBox = document.createElement("div");
          secBox.style.cssText = "display:flex;flex-direction:column;gap:8px;width:100%;padding-top:8px;border-top:1px solid var(--tvd-border);";
          if (syncState.myRole === "host" && syncState.hostToken) {
            const ctrlRow = document.createElement("div");
            ctrlRow.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;color:var(--tvd-text-muted);";
            const joinRoleBtn = document.createElement("button");
            joinRoleBtn.type = "button";
            joinRoleBtn.className = "tvd-btn-sec";
            joinRoleBtn.style.cssText = "height:26px;padding:0 9px;font-size:11px;border-radius:7px;";
            const isJoinEdit = syncState.joinRole === "edit";
            joinRoleBtn.textContent = `${tr("qrDefaultJoinRole")}: ${isJoinEdit ? tr("qrRoleEdit") : tr("qrRoleView")}`;
            joinRoleBtn.onclick = () => {
              manageSyncRoom({ action: "setJoinRole", joinRole: isJoinEdit ? "view" : "edit" });
            };
            const lockBtn = document.createElement("button");
            lockBtn.type = "button";
            lockBtn.className = "tvd-btn-sec";
            lockBtn.style.cssText = `height:26px;padding:0 9px;font-size:11px;border-radius:7px;${syncState.locked ? "color:#ff9800;border-color:rgba(255,152,0,0.45);background:rgba(255,152,0,0.1);" : ""}`;
            lockBtn.textContent = syncState.locked ? tr("qrRoomLocked") : tr("qrRoomOpen");
            lockBtn.onclick = () => {
              manageSyncRoom({ action: "setLocked", locked: !syncState.locked });
            };
            ctrlRow.appendChild(joinRoleBtn);
            ctrlRow.appendChild(lockBtn);
            secBox.appendChild(ctrlRow);
          } else {
            const roleInfo = document.createElement("div");
            roleInfo.style.cssText = "display:flex;align-items:center;justify-content:center;font-size:11.5px;font-weight:600;";
            const canEdit = syncState.myRole === "edit";
            roleInfo.style.color = canEdit ? "#26c281" : "#ff9800";
            roleInfo.textContent = `${tr("qrYourRole")}: ${canEdit ? tr("qrRoleEdit") : tr("qrRoleView")}`;
            secBox.appendChild(roleInfo);
          }
          if (peers.length > 0) {
            const listWrap = document.createElement("div");
            listWrap.style.cssText = "display:flex;flex-direction:column;gap:5px;max-height:110px;overflow-y:auto;";
            peers.forEach((p) => {
              const row2 = document.createElement("div");
              row2.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 8px;border-radius:8px;background:var(--tvd-bg-input);border:1px solid var(--tvd-border);font-size:11px;";
              const leftP = document.createElement("span");
              leftP.style.cssText = "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--tvd-text-strong);";
              leftP.textContent = `${p.label || "Device"}${p.isSelf ? ` (${tr("qrYouTag")})` : ""}`;
              const rightP = document.createElement("div");
              rightP.style.cssText = "display:flex;align-items:center;gap:4px;flex-shrink:0;";
              const roleTag = document.createElement("span");
              const rLabel = p.role === "host" ? tr("qrRoleHost") : p.role === "edit" ? tr("qrRoleEdit") : tr("qrRoleView");
              const rCol = p.role === "host" ? "#7b8cff" : p.role === "edit" ? "#26c281" : "#9598a1";
              roleTag.style.cssText = `font-size:10.5px;font-weight:600;color:${rCol};padding:1px 5px;border-radius:5px;background:rgba(255,255,255,0.04);`;
              roleTag.textContent = rLabel;
              rightP.appendChild(roleTag);
              if (syncState.myRole === "host" && syncState.hostToken && !p.isSelf && p.cid) {
                const toggleBtn = document.createElement("button");
                toggleBtn.type = "button";
                toggleBtn.className = "tvd-btn-sec";
                toggleBtn.style.cssText = "height:20px;padding:0 6px;font-size:10px;border-radius:5px;";
                toggleBtn.textContent = p.role === "edit" ? tr("qrRoleView") : tr("qrRoleEdit");
                toggleBtn.onclick = () => {
                  manageSyncRoom({ action: "setPeerRole", targetCid: p.cid, role: p.role === "edit" ? "view" : "edit" });
                };
                const kickBtn = document.createElement("button");
                kickBtn.type = "button";
                kickBtn.className = "tvd-btn-sec";
                kickBtn.style.cssText = "height:20px;padding:0 6px;font-size:10px;border-radius:5px;color:#f23645;border-color:rgba(242,54,69,0.35);";
                kickBtn.textContent = tr("qrKickBtn");
                kickBtn.onclick = () => {
                  manageSyncRoom({ action: "kick", targetCid: p.cid });
                };
                rightP.appendChild(toggleBtn);
                rightP.appendChild(kickBtn);
              }
              row2.appendChild(leftP);
              row2.appendChild(rightP);
              listWrap.appendChild(row2);
            });
            secBox.appendChild(listWrap);
          }
          qrCard.appendChild(secBox);
        }
        if (syncState.active && syncState.mode === "live" && syncState.ticker && !sameTicker(state.ticker, syncState.ticker)) {
          const awayBar = document.createElement("div");
          awayBar.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;padding:7px 10px;border-radius:8px;background:rgba(8,153,129,0.12);border:1px solid rgba(8,153,129,0.28);font-size:11.5px;color:#26c281;";
          const awayTxt = document.createElement("span");
          awayTxt.style.cssText = "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
          awayTxt.textContent = tr("qrAwayNotice").replace("{ticker}", syncState.ticker);
          const backBtn = document.createElement("button");
          backBtn.type = "button";
          backBtn.className = "tvd-btn-sec";
          backBtn.style.cssText = "height:24px;padding:0 9px;font-size:11px;border-radius:6px;color:#26c281;border-color:rgba(8,153,129,0.45);flex-shrink:0;";
          backBtn.textContent = `↩ ${syncState.ticker}`;
          backBtn.onclick = () => {
            if (typeof backToSyncChart === "function") backToSyncChart();
            closeQrShareModal();
          };
          awayBar.appendChild(awayTxt);
          awayBar.appendChild(backBtn);
          qrCard.appendChild(awayBar);
        }
        body.appendChild(qrCard);
        const modeBox = document.createElement("div");
        modeBox.style.cssText = "display:flex;flex-direction:column;gap:7px;";
        const modeRow = document.createElement("div");
        modeRow.style.cssText = "display:flex;gap:8px;";
        [
          {
            id: "live",
            label: tr("qrModeLive"),
            icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>`
          },
          {
            id: "snapshot",
            label: tr("qrModeSnapshot"),
            icon: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`
          }
        ].forEach((m) => {
          const active = qrDesiredMode === m.id;
          const b = document.createElement("button");
          b.type = "button";
          b.style.cssText = `flex:1;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:7px 10px;border-radius:10px;font-size:12px;font-weight:600;cursor:pointer;transition:all 0.14s ease;border:1px solid ${active ? "rgba(91,108,246,0.55)" : "var(--tvd-border)"};background:${active ? "rgba(91,108,246,0.16)" : "var(--tvd-bg-input)"};color:${active ? "#9aa6ff" : "var(--tvd-text-nav)"};`;
          b.innerHTML = `${m.icon}<span>${m.label}</span>`;
          b.onclick = () => {
            if (qrDesiredMode === m.id && syncState.active && sameTicker(syncState.ticker, state.ticker)) return;
            qrDesiredMode = m.id;
            createSyncShare(qrDesiredMode, syncState.joinRole || "view", qrDesiredScope);
          };
          modeRow.appendChild(b);
        });
        const modeDesc = document.createElement("div");
        modeDesc.style.cssText = "display:flex;align-items:center;justify-content:center;gap:5px;font-size:11.5px;color:var(--tvd-text-muted);text-align:center;";
        modeDesc.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg><span>${qrDesiredMode === "live" ? tr("qrModeLiveDesc") : tr("qrModeSnapDesc")}</span>`;
        modeBox.appendChild(modeRow);
        modeBox.appendChild(modeDesc);
        body.appendChild(modeBox);
        if (!syncState.active || syncState.myRole === "host") {
          const scopeBox = document.createElement("div");
          scopeBox.style.cssText = "display:flex;flex-direction:column;gap:6px;";
          const scopeRow = document.createElement("div");
          scopeRow.style.cssText = "display:flex;gap:8px;";
          [
            { id: "all", label: tr("qrScopeAll") },
            { id: "session", label: tr("qrScopeSession") }
          ].forEach((sc) => {
            const active = qrDesiredScope === sc.id;
            const b = document.createElement("button");
            b.type = "button";
            b.style.cssText = `flex:1;padding:6px 10px;border-radius:10px;font-size:12px;font-weight:600;cursor:pointer;transition:all 0.14s ease;border:1px solid ${active ? "rgba(8,153,129,0.55)" : "var(--tvd-border)"};background:${active ? "rgba(8,153,129,0.14)" : "var(--tvd-bg-input)"};color:${active ? "#26c281" : "var(--tvd-text-nav)"};`;
            b.textContent = sc.label;
            b.onclick = () => {
              if (qrDesiredScope === sc.id && syncState.active && sameTicker(syncState.ticker, state.ticker)) return;
              qrDesiredScope = sc.id;
              createSyncShare(qrDesiredMode, syncState.joinRole || "view", qrDesiredScope);
            };
            scopeRow.appendChild(b);
          });
          const scopeDesc = document.createElement("div");
          scopeDesc.style.cssText = "font-size:11.5px;color:var(--tvd-text-muted);text-align:center;";
          scopeDesc.textContent = qrDesiredScope === "session" ? tr("qrScopeSessionDesc") : tr("qrScopeAllDesc");
          scopeBox.appendChild(scopeRow);
          scopeBox.appendChild(scopeDesc);
          body.appendChild(scopeBox);
        }
        if (syncState.url) {
          const actRow = document.createElement("div");
          actRow.style.cssText = "display:flex;gap:8px;width:100%;";
          const copyBtn = document.createElement("button");
          copyBtn.type = "button";
          copyBtn.className = "tvd-btn-sec";
          copyBtn.style.cssText = "flex:1;display:inline-flex;align-items:center;justify-content:center;gap:6px;";
          const copyLabel = `<span>${tr("qrCopyLink")}</span>`;
          copyBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>${copyLabel}`;
          copyBtn.onclick = async () => {
            try {
              await navigator.clipboard.writeText(syncState.url);
              copyBtn.textContent = tr("qrCopied");
              setTimeout(() => {
                if (qrModalOpen) renderQrShareModal();
              }, 1200);
            } catch {
            }
          };
          const newBtn = document.createElement("button");
          newBtn.type = "button";
          newBtn.className = "tvd-btn-sec";
          newBtn.style.cssText = "flex:1;display:inline-flex;align-items:center;justify-content:center;gap:6px;";
          newBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg><span>${tr("qrNewRoom")}</span>`;
          newBtn.onclick = () => createSyncShare(qrDesiredMode, syncState.joinRole || "view", qrDesiredScope);
          actRow.appendChild(copyBtn);
          actRow.appendChild(newBtn);
          body.appendChild(actRow);
        }
      } else {
        const nickRow = document.createElement("div");
        nickRow.style.cssText = "display:flex;flex-direction:column;gap:4px;width:100%;";
        const nickLbl = document.createElement("span");
        nickLbl.style.cssText = "font-size:11.5px;color:var(--tvd-text-muted);font-weight:600;";
        nickLbl.textContent = tr("qrNickLabel");
        const nickInp = document.createElement("input");
        nickInp.type = "text";
        nickInp.className = "tvd-input";
        nickInp.style.cssText = "width:100%;height:34px;font-size:12.5px;border-radius:9px;";
        nickInp.placeholder = tr("qrNickPlaceholder");
        nickInp.value = typeof getSyncNickname === "function" ? getSyncNickname() : "";
        nickInp.onchange = () => {
          if (typeof setSyncNickname === "function") setSyncNickname(nickInp.value);
        };
        nickRow.appendChild(nickLbl);
        nickRow.appendChild(nickInp);
        body.appendChild(nickRow);
        const joinDesc = document.createElement("div");
        joinDesc.style.cssText = "font-size:12px;line-height:1.48;color:var(--tvd-text-muted);";
        joinDesc.textContent = tr("qrJoinDesc");
        body.appendChild(joinDesc);
        const joinInp = document.createElement("input");
        joinInp.type = "text";
        joinInp.className = "tvd-input";
        joinInp.style.cssText = "width:100%;height:36px;font-size:13px;";
        joinInp.placeholder = tr("qrJoinPlaceholder");
        body.appendChild(joinInp);
        const joinBtn = document.createElement("button");
        joinBtn.type = "button";
        joinBtn.className = "tvd-btn-pri";
        joinBtn.style.cssText = "width:100%;height:36px;";
        joinBtn.textContent = tr("qrJoinBtn");
        joinBtn.onclick = async () => {
          if (typeof setSyncNickname === "function") setSyncNickname(nickInp.value);
          if (!joinInp.value.trim()) return;
          const res = await joinSyncRoom(joinInp.value.trim());
          if (res) {
            qrActiveTab = "share";
            renderQrShareModal();
          }
        };
        body.appendChild(joinBtn);
        if (syncState.status === "error") {
          const err = document.createElement("div");
          err.style.cssText = "font-size:12px;color:#f23645;text-align:center;";
          err.textContent = syncState.error;
          body.appendChild(err);
        }
      }
      modal.appendChild(body);
      const ftr = document.createElement("div");
      ftr.className = "tvd-modal-footer";
      ftr.style.cssText = "justify-content:space-between;padding:12px 18px;";
      const bothSyncing = !!(syncState.active && syncState.mode === "live" && syncState.peerConnected);
      const stopBtn = document.createElement("button");
      stopBtn.type = "button";
      stopBtn.className = "tvd-btn-sec";
      stopBtn.style.cssText = "display:inline-flex;align-items:center;gap:6px;border-radius:10px;color:#f23645;border-color:rgba(242,54,69,0.4);background:rgba(242,54,69,0.08);";
      stopBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="10" y1="15" x2="10" y2="9"/><line x1="14" y1="15" x2="14" y2="9"/></svg><span>${tr("qrStopSync")}</span>`;
      stopBtn.style.visibility = bothSyncing ? "visible" : "hidden";
      stopBtn.onclick = () => {
        stopSyncShare();
        closeQrShareModal();
      };
      const doneBtn = document.createElement("button");
      doneBtn.type = "button";
      doneBtn.className = "tvd-btn-pri";
      doneBtn.style.cssText = "border-radius:10px;padding:7px 18px;";
      doneBtn.textContent = tr("qrDone");
      doneBtn.onclick = closeQrShareModal;
      ftr.appendChild(stopBtn);
      ftr.appendChild(doneBtn);
      modal.appendChild(ftr);
    }
    let objectTreeOpen = false;
    function closeObjectTreeModal() {
      if (!objectTreeOpen) return;
      objectTreeOpen = false;
      modalBackdrop.style.display = "none";
      modal.style.width = "";
      modal.innerHTML = "";
    }
    function openObjectTreeModal() {
      closePopover();
      if (typeof closeShapeContextMenu === "function") closeShapeContextMenu();
      modalCtx = null;
      qrModalOpen = false;
      objectTreeOpen = true;
      modal.style.width = "420px";
      modal.style.position = "";
      modal.style.left = "";
      modal.style.top = "";
      modal.style.margin = "";
      modalBackdrop.style.display = "flex";
      renderObjectTreeModal();
    }
    function renderObjectTreeModal() {
      if (!objectTreeOpen) return;
      modal.className = "tvd-modal";
      modal.innerHTML = "";
      const hdr = document.createElement("div");
      hdr.className = "tvd-modal-header";
      const titleWrap = document.createElement("div");
      titleWrap.className = "tvd-modal-title-wrap";
      const title = document.createElement("div");
      title.className = "tvd-modal-title";
      const shapes = getShapes();
      title.textContent = `${tr("objTreeTitle")} (${shapes.length})`;
      titleWrap.appendChild(title);
      const xBtn = document.createElement("button");
      xBtn.className = "tvd-btn";
      xBtn.innerHTML = ICONS.close;
      xBtn.onclick = closeObjectTreeModal;
      hdr.appendChild(titleWrap);
      hdr.appendChild(xBtn);
      attachModalDrag(hdr);
      modal.appendChild(hdr);
      const body = document.createElement("div");
      body.className = "tvd-modal-body";
      body.style.padding = "12px 14px";
      if (!shapes.length) {
        const empty = document.createElement("div");
        empty.style.cssText = "padding:28px 12px;text-align:center;color:var(--tvd-text-muted);font-size:13px;";
        empty.textContent = tr("objTreeEmpty");
        body.appendChild(empty);
      } else {
        const list = document.createElement("div");
        list.className = "tvd-tree-list";
        for (let i = shapes.length - 1; i >= 0; i--) {
          const s = shapes[i];
          const isSel = s.id === state.selectedId || state.selectedIds.has(s.id);
          const row2 = document.createElement("div");
          row2.className = "tvd-tree-row" + (isSel ? " selected" : "") + (s.hidden ? " is-hidden" : "");
          const ico = document.createElement("span");
          ico.style.cssText = `width:20px;height:20px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;color:${s.color || state.config.color};`;
          ico.innerHTML = typeof getToolIconSvg === "function" ? getToolIconSvg(s.tool) : "";
          row2.appendChild(ico);
          const nameEl = document.createElement("div");
          nameEl.className = "tvd-tree-name";
          nameEl.textContent = trTool(s.tool);
          const snippet = (s.text || s.name || "").trim();
          if (snippet) {
            const sub = document.createElement("span");
            sub.className = "tvd-tree-sub";
            sub.textContent = snippet.length > 22 ? `${snippet.slice(0, 22)}...` : snippet;
            nameEl.appendChild(sub);
          }
          row2.appendChild(nameEl);
          const acts = document.createElement("div");
          acts.className = "tvd-tree-acts";
          const mkAct = (svgHtml, tip, disabled, onClick, isDanger) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "tvd-btn" + (isDanger ? " danger" : "");
            b.style.cssText = "width:24px;height:24px;";
            b.innerHTML = svgHtml;
            b.title = tip;
            if (disabled) b.disabled = true;
            b.onclick = (ev) => {
              ev.stopPropagation();
              onClick();
            };
            return b;
          };
          acts.appendChild(mkAct(ICONS.arrowUp, tr("objTreeMoveUp"), i === shapes.length - 1, () => {
            reorderSelectedShapes("forward", [s.id]);
            renderObjectTreeModal();
          }));
          acts.appendChild(mkAct(ICONS.arrowDown, tr("objTreeMoveDown"), i === 0, () => {
            reorderSelectedShapes("backward", [s.id]);
            renderObjectTreeModal();
          }));
          acts.appendChild(mkAct(s.locked ? ICONS.lock : ICONS.unlock, s.locked ? tr("ctxUnlock") : tr("ctxLock"), false, () => {
            s.locked = !s.locked;
            saveDb();
            refreshPropBar();
            renderObjectTreeModal();
          }));
          acts.appendChild(mkAct(s.hidden ? ICONS.eyeOff : ICONS.eyeOpen, s.hidden ? tr("ctxShow") : tr("ctxHide"), false, () => {
            pushHistory();
            s.hidden = !s.hidden;
            if (s.hidden) {
              state.selectedIds.delete(s.id);
              if (state.selectedId === s.id) state.selectedId = Array.from(state.selectedIds)[0] || null;
            }
            saveDb();
            refreshStatus();
            refreshPropBar();
            renderObjectTreeModal();
          }));
          acts.appendChild(mkAct(ICONS.settings, tr("settingsBtnTitle"), false, () => {
            closeObjectTreeModal();
            openSettingsModal(s);
          }));
          acts.appendChild(mkAct(ICONS.trash, tr("ctxRemove"), false, () => {
            pushHistory();
            state.db[state.ticker] = getShapes().filter((x) => x.id !== s.id);
            state.selectedIds.delete(s.id);
            if (state.selectedId === s.id) state.selectedId = Array.from(state.selectedIds)[0] || null;
            saveDb();
            refreshStatus();
            refreshPropBar();
            renderObjectTreeModal();
          }, true));
          row2.appendChild(acts);
          row2.onclick = (ev) => {
            if (s.hidden) return;
            if (ev.ctrlKey || ev.metaKey) {
              if (state.selectedIds.has(s.id)) {
                state.selectedIds.delete(s.id);
                if (state.selectedId === s.id) state.selectedId = Array.from(state.selectedIds)[0] || null;
              } else {
                state.selectedIds.add(s.id);
                state.selectedId = s.id;
              }
            } else {
              setSingleSelection(s.id);
            }
            refreshPropBar();
            renderObjectTreeModal();
          };
          list.appendChild(row2);
        }
        body.appendChild(list);
      }
      modal.appendChild(body);
      const ftr = document.createElement("div");
      ftr.className = "tvd-modal-footer";
      ftr.style.cssText = "justify-content:space-between;padding:10px 16px;";
      const hiddenCount = shapes.filter((s) => !!s.hidden).length;
      const showAllBtn = document.createElement("button");
      showAllBtn.type = "button";
      showAllBtn.className = "tvd-btn-sec";
      showAllBtn.textContent = `${tr("objTreeShowAll")} (${hiddenCount})`;
      showAllBtn.style.visibility = hiddenCount > 0 ? "visible" : "hidden";
      showAllBtn.onclick = () => {
        pushHistory();
        for (const s of shapes) delete s.hidden;
        saveDb();
        refreshStatus();
        refreshPropBar();
        renderObjectTreeModal();
      };
      const doneBtn = document.createElement("button");
      doneBtn.type = "button";
      doneBtn.className = "tvd-btn-pri";
      doneBtn.textContent = tr("qrDone");
      doneBtn.onclick = closeObjectTreeModal;
      ftr.appendChild(showAllBtn);
      ftr.appendChild(doneBtn);
      modal.appendChild(ftr);
    }
    let alertModalOpen = false;
    function closeAlertModal() {
      if (!alertModalOpen) return;
      alertModalOpen = false;
      modalBackdrop.style.display = "none";
      modal.style.width = "";
      modal.innerHTML = "";
    }
    function openAlertModal(shape) {
      if (!shape || !isAlertSupportedTool(shape.tool)) return;
      closePopover();
      if (typeof closeShapeContextMenu === "function") closeShapeContextMenu();
      modalCtx = null;
      qrModalOpen = false;
      objectTreeOpen = false;
      alertModalOpen = true;
      modal.style.width = "430px";
      modal.style.position = "";
      modal.style.left = "";
      modal.style.top = "";
      modal.style.margin = "";
      modalBackdrop.style.display = "flex";
      const isChannel = isAlertChannelTool(shape.tool);
      const existing = shape.alert || {};
      const draft = {
        enabled: true,
        condition: existing.condition || (isChannel ? "entering" : "crossing"),
        trigger: existing.trigger || "once",
        name: existing.name || `${state.ticker} · ${trTool(shape.tool)}`,
        message: existing.message || `${state.ticker} ${trTool(shape.tool)}`,
        showPopup: existing.showPopup !== false,
        playSound: existing.playSound !== false,
        sound: existing.sound || "beep",
        browserNotif: !!existing.browserNotif,
        webhookUrl: existing.webhookUrl || "",
        telegram: existing.telegram !== false,
        x: existing.x ? JSON.parse(JSON.stringify(existing.x)) : void 0
      };
      modal.className = "tvd-modal";
      modal.innerHTML = "";
      const hdr = document.createElement("div");
      hdr.className = "tvd-modal-header";
      const titleWrap = document.createElement("div");
      titleWrap.className = "tvd-modal-title-wrap";
      const title = document.createElement("div");
      title.className = "tvd-modal-title";
      title.textContent = existing.enabled ? tr("alertModalEditTitle") : tr("alertModalTitle");
      titleWrap.appendChild(title);
      const xBtn = document.createElement("button");
      xBtn.className = "tvd-btn";
      xBtn.innerHTML = ICONS.close;
      xBtn.onclick = closeAlertModal;
      hdr.appendChild(titleWrap);
      hdr.appendChild(xBtn);
      attachModalDrag(hdr);
      modal.appendChild(hdr);
      const body = document.createElement("div");
      body.className = "tvd-modal-body";
      body.style.paddingTop = "10px";
      const addField = (labelText, buildCtrl) => {
        const row2 = document.createElement("div");
        row2.className = "tvd-row";
        const lbl = document.createElement("div");
        lbl.className = "tvd-row-lbl";
        lbl.textContent = labelText;
        const ctrl = document.createElement("div");
        ctrl.className = "tvd-row-ctrl";
        ctrl.style.flex = "1";
        ctrl.style.justifyContent = "flex-end";
        buildCtrl(ctrl);
        row2.appendChild(lbl);
        row2.appendChild(ctrl);
        body.appendChild(row2);
      };
      const condOpts = isChannel ? [
        { value: "entering", label: tr("alertCondEntering") },
        { value: "exiting", label: tr("alertCondExiting") },
        { value: "inside", label: tr("alertCondInside") },
        { value: "outside", label: tr("alertCondOutside") }
      ] : [
        { value: "crossing", label: tr("alertCondCrossing") },
        { value: "crossing_up", label: tr("alertCondCrossingUp") },
        { value: "crossing_down", label: tr("alertCondCrossingDown") },
        { value: "greater", label: tr("alertCondGreater") },
        { value: "less", label: tr("alertCondLess") }
      ];
      addField(tr("alertCondition"), (ctrl) => {
        addCustomSelect(ctrl, condOpts, draft.condition, (v) => {
          draft.condition = v;
        }, "width:210px;");
      });
      const trigOpts = [
        { value: "once", label: tr("alertFreqOnce") },
        { value: "bar", label: tr("alertFreqBar") },
        { value: "bar_close", label: tr("alertFreqBarClose") },
        { value: "every", label: tr("alertFreqEvery") }
      ];
      addField(tr("alertTrigger"), (ctrl) => {
        addCustomSelect(ctrl, trigOpts, draft.trigger, (v) => {
          draft.trigger = v;
        }, "width:210px;");
      });
      addField(tr("alertName"), (ctrl) => {
        const inp = document.createElement("input");
        inp.type = "text";
        inp.className = "tvd-input";
        inp.style.width = "210px";
        inp.value = draft.name;
        inp.oninput = () => {
          draft.name = inp.value;
        };
        ctrl.appendChild(inp);
      });
      const msgLbl = document.createElement("div");
      msgLbl.className = "tvd-row-lbl";
      msgLbl.style.marginBottom = "6px";
      msgLbl.textContent = tr("alertMessage");
      body.appendChild(msgLbl);
      const msgTa = document.createElement("textarea");
      msgTa.className = "tvd-input";
      msgTa.style.cssText = "width:100%;height:56px;resize:vertical;padding:7px 9px;box-sizing:border-box;";
      msgTa.value = draft.message;
      msgTa.oninput = () => {
        draft.message = msgTa.value;
      };
      body.appendChild(msgTa);
      const notifHdr = document.createElement("div");
      notifHdr.className = "tvd-sec-title";
      notifHdr.textContent = tr("alertNotifications");
      body.appendChild(notifHdr);
      const addChk = (label, checked, onChange, extraBuilder) => {
        const row2 = document.createElement("div");
        row2.className = "tvd-row";
        const lblWrap = document.createElement("label");
        lblWrap.style.cssText = "display:inline-flex;align-items:center;gap:8px;cursor:pointer;font-size:12.5px;color:var(--tvd-text);";
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = !!checked;
        cb.onchange = () => onChange(cb.checked, cb);
        const sp = document.createElement("span");
        sp.textContent = label;
        lblWrap.appendChild(cb);
        lblWrap.appendChild(sp);
        row2.appendChild(lblWrap);
        if (extraBuilder) {
          const right2 = document.createElement("div");
          right2.style.cssText = "display:inline-flex;align-items:center;gap:6px;";
          extraBuilder(right2);
          row2.appendChild(right2);
        }
        body.appendChild(row2);
      };
      addChk(tr("alertShowPopup"), draft.showPopup, (v) => {
        draft.showPopup = v;
      });
      addChk(tr("alertPlaySound"), draft.playSound, (v) => {
        draft.playSound = v;
      }, (right2) => {
        const soundOpts = [
          { value: "beep", label: tr("alertSoundBeep") },
          { value: "chime", label: tr("alertSoundChime") },
          { value: "ding", label: tr("alertSoundDing") },
          { value: "pulse", label: tr("alertSoundPulse") },
          { value: "double", label: tr("alertSoundDouble") }
        ];
        addCustomSelect(right2, soundOpts, draft.sound, (v) => {
          draft.sound = v;
        }, "width:140px;");
        const testBtn = document.createElement("button");
        testBtn.type = "button";
        testBtn.className = "tvd-btn-sec";
        testBtn.style.cssText = "height:28px;padding:0 8px;font-size:11.5px;";
        testBtn.textContent = "▶";
        testBtn.onclick = () => playAlertSound(draft.sound);
        right2.appendChild(testBtn);
      });
      addChk(tr("alertBrowserNotif"), draft.browserNotif, (v, cb) => {
        if (v && typeof Notification !== "undefined" && Notification.permission === "default") {
          Notification.requestPermission().then((perm) => {
            draft.browserNotif = perm === "granted";
            cb.checked = draft.browserNotif;
          }).catch(() => {
            draft.browserNotif = false;
            cb.checked = false;
          });
        } else {
          draft.browserNotif = v;
        }
      });
      addChk(tr("alertTelegram"), draft.telegram, (v) => {
        draft.telegram = v;
      });
      addField(tr("alertWebhook"), (ctrl) => {
        const wh = document.createElement("input");
        wh.type = "text";
        wh.className = "tvd-input";
        wh.style.width = "210px";
        wh.placeholder = tr("alertWebhookPlaceholder");
        wh.value = draft.webhookUrl;
        wh.oninput = () => {
          draft.webhookUrl = wh.value.trim();
        };
        ctrl.appendChild(wh);
      });
      if (feat("alertsMulti")) renderAlertExtras(body, draft, shape, addField);
      modal.appendChild(body);
      const ftr = document.createElement("div");
      ftr.className = "tvd-modal-footer";
      ftr.style.justifyContent = "space-between";
      const left = document.createElement("div");
      if (existing.enabled) {
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "tvd-btn-sec";
        delBtn.style.cssText = "color:var(--tvd-danger);border-color:rgba(242,54,69,0.4);";
        delBtn.textContent = tr("alertDeleteBtn");
        delBtn.onclick = () => {
          pushHistory();
          delete shape.alert;
          alertRuntime.delete(shape.id);
          saveDb();
          closeAlertModal();
        };
        left.appendChild(delBtn);
      }
      const right = document.createElement("div");
      right.style.cssText = "display:flex;gap:8px;";
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "tvd-btn-sec";
      cancelBtn.textContent = tr("cancel");
      cancelBtn.onclick = closeAlertModal;
      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "tvd-btn-pri";
      saveBtn.textContent = existing.enabled ? tr("alertSaveBtn") : tr("alertCreateBtn");
      saveBtn.onclick = () => {
        pushHistory();
        shape.alert = draft;
        alertRuntime.delete(shape.id);
        saveDb();
        closeAlertModal();
      };
      right.appendChild(cancelBtn);
      right.appendChild(saveBtn);
      ftr.appendChild(left);
      ftr.appendChild(right);
      modal.appendChild(ftr);
    }
    function hitRadius(base) {
      const mobile = Boolean(window.__TV_DRAW_MOBILE__) || typeof navigator !== "undefined" && navigator.maxTouchPoints > 0 && window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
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
    const BOX_HANDLE_TOOLS = /* @__PURE__ */ new Set(["box", "ellipse", "gannbox", "gannfixed", "gannsquare", "measure", "daterange", "datepricerange"]);
    function getBoxHandleDefs(shape) {
      const pts = toShapeScreenPts(shape);
      const a = pts[0];
      const b = pts[1] || a;
      const minX = Math.min(a.x, b.x), maxX = Math.max(a.x, b.x);
      const minY = Math.min(a.y, b.y), maxY = Math.max(a.y, b.y);
      const midX = (minX + maxX) / 2, midY = (minY + maxY) / 2;
      return [
        { key: "nw", x: minX, y: minY, kind: "corner" },
        { key: "n", x: midX, y: minY, kind: "edge" },
        { key: "ne", x: maxX, y: minY, kind: "corner" },
        { key: "w", x: minX, y: midY, kind: "edge" },
        { key: "e", x: maxX, y: midY, kind: "edge" },
        { key: "sw", x: minX, y: maxY, kind: "corner" },
        { key: "s", x: midX, y: maxY, kind: "edge" },
        { key: "se", x: maxX, y: maxY, kind: "corner" }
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
    const SINGLE_PT_MOVE_TOOLS = /* @__PURE__ */ new Set(["text", "note", "comment", "pricelabel", "signpost", "flag", "table", "sessions", "autolevels", "autofvg"]);
    const BOX_BOUNDS_TOOLS = /* @__PURE__ */ new Set(["box", "ellipse", "measure", "daterange", "datepricerange", "gannbox", "gannfixed", "gannsquare"]);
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
        const lineYAtC = Math.abs(dx) > 1 ? a.y + dy * (c.x - a.x) / dx : a.y;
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
    function disjointChannelDrag(key, oa, ob, oc, x, y) {
      const p2aY = oc.y;
      const p2bY = oc.y - (ob.y - oa.y);
      if (key === 0) return { a: { x, y }, b: ob, c: { x, y: p2bY + ob.y - y } };
      if (key === 1) return { a: oa, b: { x, y }, c: oc };
      if (key === "p2a") {
        const slope2 = (p2bY - y) / (ob.x - x || 1e-6);
        return { a: { x, y: ob.y + slope2 * (ob.x - x) }, b: ob, c: { x, y } };
      }
      if (key === "p2b") {
        const slope2 = (y - p2aY) / (x - oa.x || 1e-6);
        return { a: oa, b: { x, y: oa.y - slope2 * (x - oa.x) }, c: oc };
      }
      return { a: oa, b: ob, c: oc };
    }
    function getChannelDrawSegments(shape, a, b, c) {
      const { p2a, p2b } = getChannelGeometry(shape, a, b, c);
      const ext = (p, q) => {
        const dx = q.x - p.x, dy = q.y - p.y;
        const k = 4e3 / (Math.hypot(dx, dy) || 1);
        return [
          shape.extendLeft ? { x: p.x - dx * k, y: p.y - dy * k } : p,
          shape.extendRight ? { x: q.x + dx * k, y: q.y + dy * k } : q
        ];
      };
      const [l1a, l1b] = ext(a, b);
      const [l2a, l2b] = ext(p2a, p2b);
      return { l1a, l1b, l2a, l2b, p2a, p2b };
    }
    function getChannelOffset(shape, a, b, c) {
      return getChannelGeometry(shape, a, b, c).p2a.y - a.y;
    }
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
        if (yi > sy !== yj > sy && sx < (xj - xi) * (sy - yi) / (yj - yi || 1e-9) + xi) inside = !inside;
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
          y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y
        });
      }
      return out;
    }
    function nearRay(sx, sy, o, dx, dy) {
      const k = 4e3 / (Math.hypot(dx, dy) || 1);
      return distToSegment(sx, sy, o.x, o.y, o.x + dx * k, o.y + dy * k) < HIT_TOL;
    }
    function angleWithin(ang, a1, sweep) {
      let d = Math.atan2(Math.sin(ang - a1), Math.cos(ang - a1));
      if (sweep < 0) {
        d = -d;
        sweep = -sweep;
      }
      return d >= -0.02 && d <= sweep + 0.02;
    }
    const TOOL_LEVEL_DEFAULTS = {
      fibext: [[0, null], [0.236, null], [0.382, null], [0.5, null], [0.618, null], [1, null], [1.618, null], [2.618, null]],
      fibchannel: [[0, null], [0.236, null], [0.382, null], [0.5, null], [0.618, null], [0.786, null], [1, null]],
      fibfan: [[0, "#808080"], [0.25, "#FF9800"], [0.382, "#00bcd4"], [0.5, "#4caf50"], [0.618, "#089981"], [0.75, "#2962FF"], [1, "#808080"]],
      fibarcs: [[0.236, "#F23645"], [0.382, "#FF9800"], [0.5, "#089981"], [0.618, "#4caf50"], [0.786, "#00bcd4"], [1, "#808080"], [1.618, "#2962FF"]],
      fibcircles: [[0.236, "#F23645"], [0.382, "#FF9800"], [0.5, "#089981"], [0.618, "#4caf50"], [0.786, "#00bcd4"], [1, "#808080"], [1.618, "#2962FF"]],
      fibwedge: [[0.236, null], [0.382, null], [0.5, null], [0.618, null], [0.786, null], [1, null]],
      fibtimeext: [[0, "#808080"], [0.382, "#F23645"], [0.618, "#4caf50"], [1, "#089981"], [1.382, "#00bcd4"], [1.618, "#808080"], [2, "#2962FF"], [2.382, "#e91e63"], [2.618, "#9c27b0"], [3, "#673ab7"]],
      gannfan: [[0.125, null], [0.25, null], [1 / 3, null], [0.5, null], [1, null], [2, null], [3, null], [4, null], [8, null]]
    };
    const TOOL_LEVEL_EXTRA_POOL = {
      fibext: [0.786, 1.272, 2, 3.618, 4.236],
      fibchannel: [1.272, 1.618, 2.618],
      fibfan: [0.786],
      fibarcs: [2.618],
      fibcircles: [2.618],
      fibwedge: [1.272, 1.618],
      fibtimeext: [4.236],
      gannfan: []
    };
    function getShapeLevels(shape) {
      const defs = TOOL_LEVEL_DEFAULTS[shape.tool];
      if (!defs) return [];
      const defCol = new Map(defs.map((d) => [d[0], d[1]]));
      const active = Array.isArray(shape.fibLevels) ? shape.fibLevels : defs.map((d) => d[0]);
      return active.filter((l) => Number.isFinite(l)).slice().sort((x, y) => x - y).map((l) => {
        const custom = shape.fibColors && shape.fibColors[String(l)];
        return { l, color: shape.fibOneColor ? null : custom || defCol.get(l) || null };
      });
    }
    function getCurveGeometry(shape, pts) {
      const a = pts[0];
      if (!shape.curveV2) {
        const cp = pts[1] || a;
        return { p0: a, cp, p2: pts[2] || cp };
      }
      const b = pts[1] || a;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      let c = pts[2];
      if (!c || c.x === b.x && c.y === b.y) c = mid;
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
      const r1 = { x: 27 * q1.x - 8 * a.x - b.x, y: 27 * q1.y - 8 * a.y - b.y };
      const r2 = { x: 27 * q2.x - a.x - 8 * b.x, y: 27 * q2.y - a.y - 8 * b.y };
      return {
        p0: a,
        p1: { x: (2 * r1.x - r2.x) / 18, y: (2 * r1.y - r2.y) / 18 },
        p2: { x: (2 * r2.x - r1.x) / 18, y: (2 * r2.y - r1.y) / 18 },
        p3: b
      };
    }
    function gannRatioLabel(r) {
      return r >= 1 ? `1/${Math.round(r)}` : `${Math.round(1 / r)}/1`;
    }
    const FIB_TIME_STEPS = [0, 1, 2, 3, 5, 8, 13, 21];
    function hitTestDrawnGeometry(shape, pts, a, b, sx, sy) {
      const fillOn = shape.showFill !== false && (shape.fillOpacity ?? state.config.fillOpacity) > 0;
      switch (shape.tool) {
        case "circle": {
          const r = Math.hypot(b.x - a.x, b.y - a.y);
          const d = Math.hypot(sx - a.x, sy - a.y);
          return Math.abs(d - r) < HIT_TOL || fillOn && d <= r;
        }
        case "triangle": {
          const c = pts[2] || { x: a.x, y: b.y };
          const poly = [a, b, c, a];
          return distToPolyline(sx, sy, poly) < HIT_TOL || fillOn && pointInPolygon(sx, sy, poly);
        }
        case "rotatedrect": {
          const c = pts[2] || { x: a.x, y: a.y + 40 };
          const dx = b.x - a.x, dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len, ny = dx / len;
          const h = (c.x - a.x) * nx + (c.y - a.y) * ny;
          const poly = [a, b, { x: b.x + nx * h, y: b.y + ny * h }, { x: a.x + nx * h, y: a.y + ny * h }, a];
          return distToPolyline(sx, sy, poly) < HIT_TOL || fillOn && pointInPolygon(sx, sy, poly);
        }
        case "arc": {
          const c = pts[2] || { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 30 };
          const cp = { x: 2 * c.x - (a.x + b.x) / 2, y: 2 * c.y - (a.y + b.y) / 2 };
          const poly = sampleQuad(a, cp, b);
          return distToPolyline(sx, sy, poly) < HIT_TOL || fillOn && pointInPolygon(sx, sy, poly);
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
            poly.push({ x, y: midY - amp * Math.sin((x - a.x) / period * Math.PI * 2 - Math.PI / 2) });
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
            const theta = i / 140 * Math.PI * 3.5;
            const r = baseR / phi * Math.exp(bCoef * theta);
            if (r > 2400) break;
            poly.push({ x: a.x + r * Math.cos(baseAng + theta), y: a.y + r * Math.sin(baseAng + theta) });
          }
          return distToPolyline(sx, sy, poly) < HIT_TOL;
        }
        case "fibarcs":
        case "fibcircles": {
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
          return Math.abs(nd - 1) * Math.min(rx, ry) < HIT_TOL || fillOn && nd <= 1;
        }
        case "fibwedge": {
          const c = pts[2] || { x: b.x, y: a.y + 60 };
          const ang1 = Math.atan2(b.y - a.y, b.x - a.x);
          const ang2 = Math.atan2(c.y - a.y, c.x - a.x);
          const r = Math.max(20, Math.hypot(b.x - a.x, b.y - a.y), Math.hypot(c.x - a.x, c.y - a.y));
          const sweep = Math.atan2(Math.sin(ang2 - ang1), Math.cos(ang2 - ang1));
          const d = Math.hypot(sx - a.x, sy - a.y);
          const ang = Math.atan2(sy - a.y, sx - a.x);
          if (d <= r + HIT_TOL && angleWithin(ang, ang1, sweep)) return true;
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
          { key: "lsWidth", hx: x + w, hy: a.y }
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
      if (shape.tool === "regression" && shape._regCorners) {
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
        const hits = typeof sessionHitCache !== "undefined" && sessionHitCache.get(shape) || [];
        if (shape.tool === "autolevels") return hits.some((h) => Math.abs(sy - h.y) < 6 && sx >= h.x0 - 6);
        return hits.some((h) => {
          const inX = sx >= h.x0 - 5 && sx <= h.x1 + 5;
          const inY = sy >= h.y0 - 5 && sy <= h.y1 + 5;
          const onEdge = inX && inY && (Math.abs(sx - h.x0) < 5 || Math.abs(sx - h.x1) < 5 || Math.abs(sy - h.y0) < 5 || Math.abs(sy - h.y1) < 5);
          const onLabel = h.labelW > 0 && sx >= h.x0 && sx <= h.x0 + h.labelW && sy >= h.y0 - 16 && sy <= h.y0;
          return onEdge || onLabel;
        });
      }
      const drawnHit = hitTestDrawnGeometry(shape, pts, a, b, sx, sy);
      if (drawnHit === true) return true;
      if (drawnHit === false) {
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
      if (shape.tool === "anchoredvwap" || shape.tool === "anchoredvp") return Math.hypot(sx - a.x, sy - a.y) < 18 || sx >= a.x - 6 && Math.abs(sy - a.y) < 36;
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
        return Math.abs(sx - a.x) < 70 && sy >= a.y - 44 && sy <= a.y + 10 || Math.abs(sx - b.x) < 95 && sy >= b.y - 10 && sy <= b.y + 72;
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
          const rk = 4e3 / (Math.hypot(rdx, rdy) || 1);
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
          tine1 = a;
          tine2 = b;
          mid = c;
        }
        const dx = mid.x - origin.x, dy = mid.y - origin.y;
        const k = 4e3 / (Math.hypot(dx, dy) || 1);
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
        const k = 4e3 / len;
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
      if (shape.tool === "cross") return a.x >= minX && a.x <= maxX || a.y >= minY && a.y <= maxY;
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
        if (hAlign === "left") {
          tx = leftPt.x + segDx * t;
          ty = leftPt.y + segDy * t;
        } else if (hAlign === "right") {
          tx = rightPt.x - segDx * t;
          ty = rightPt.y - segDy * t;
        } else {
          tx = (leftPt.x + rightPt.x) / 2;
          ty = (leftPt.y + rightPt.y) / 2;
        }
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
        ctx.rect(-5e3, -5e3, 1e4 + chartRect.width, 1e4 + chartRect.height);
        const padX = 4, padY = 3;
        const cos = Math.cos(lay.rot), sin = Math.sin(lay.rot);
        const corners = [
          [lay.boxLeft - padX, lay.boxTop - padY],
          [lay.boxLeft + lay.maxW + padX, lay.boxTop - padY],
          [lay.boxLeft + lay.maxW + padX, lay.boxTop + lay.totalH + padY],
          [lay.boxLeft - padX, lay.boxTop + lay.totalH + padY]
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
      const textCol = shape.textColor || state.toolPresets[shape.tool] && state.toolPresets[shape.tool].textColor || state.config.textColor || "#d1d4dc";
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
        color: textCol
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
    const ANNOTATION_TEXT_FONT = UI_FONT_STACK;
    function formatAnnotationPrice(price) {
      if (price == null || !Number.isFinite(price)) return "0.00";
      const abs = Math.abs(price);
      const decimals = abs >= 100 ? 2 : abs >= 1 ? 4 : 6;
      return price.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    }
    function drawAxisPriceTag(py, price, bg) {
      if (price == null || !Number.isFinite(price)) return;
      if (py < -20 || py > chartRect.height + 20) return;
      const txt = formatAnnotationPrice(price);
      const y = Math.round(py) - 9;
      if (axisRect.width > 0) {
        axisCtx.save();
        axisCtx.globalAlpha = 1;
        axisCtx.setLineDash([]);
        axisCtx.font = `600 11px ${ANNOTATION_TEXT_FONT}`;
        const w = Math.max(axisRect.width - 2, Math.ceil(axisCtx.measureText(txt).width) + 10);
        axisCtx.fillStyle = bg;
        axisCtx.beginPath();
        axisCtx.roundRect(0, y, w, 18, [0, 3, 3, 0]);
        axisCtx.fill();
        axisCtx.fillStyle = "#ffffff";
        axisCtx.textBaseline = "middle";
        axisCtx.textAlign = "center";
        axisCtx.fillText(txt, w / 2, Math.round(py) + 0.5);
        axisCtx.restore();
        return;
      }
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);
      ctx.font = `600 11px ${ANNOTATION_TEXT_FONT}`;
      const tw = Math.ceil(ctx.measureText(txt).width) + 12;
      const x = chartRect.width - tw;
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(x, y, tw, 18, [2, 0, 0, 2]);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textBaseline = "middle";
      ctx.textAlign = "right";
      ctx.fillText(txt, chartRect.width - 5, Math.round(py) + 0.5);
      ctx.restore();
    }
    function measureAnnotationText(shape, defaultSize, defaultColor, placeholder = "Add text") {
      const raw = shape.text || "";
      const isPlaceholder = !raw;
      const display = isPlaceholder ? placeholder : raw;
      const fSize = shape.fontSize || defaultSize || 14;
      const font = `${shape.italicText ? "italic " : ""}${shape.boldText ? "bold " : ""}${fSize}px ${ANNOTATION_TEXT_FONT}`;
      const lh = Math.ceil(fSize * 1.3);
      ctx.save();
      ctx.font = font;
      const lines = String(display).split("\n");
      const textW = Math.max(...lines.map((l) => ctx.measureText(l).width), isPlaceholder ? 48 : 24);
      ctx.restore();
      const textH = Math.max(lh, lines.length * lh);
      const textColor = shape.textColor || defaultColor || "#131722";
      return { raw, display, isPlaceholder, fSize, font, lh, lines, textW, textH, textColor };
    }
    function drawAnnotationLines(shape, info, x, y, w, align = "left") {
      if (shape._editingText) return;
      ctx.save();
      ctx.font = info.font;
      ctx.fillStyle = info.textColor;
      ctx.globalAlpha = info.isPlaceholder ? 0.78 : 1;
      ctx.textBaseline = "top";
      ctx.textAlign = /** @type {CanvasTextAlign} */
      align;
      const tx = align === "center" ? x + w / 2 : align === "right" ? x + w : x;
      for (let i = 0; i < info.lines.length; i++) {
        ctx.fillText(info.lines[i], tx, y + i * info.lh);
      }
      ctx.restore();
    }
    function traceRoundedBubbleWithTail(rx, ry, rw, rh, radius, tipX, tipY) {
      const r = Math.max(0, Math.min(radius, rw / 2, rh / 2));
      const cx = rx + rw / 2;
      const cy = ry + rh / 2;
      const inside = tipX >= rx && tipX <= rx + rw && tipY >= ry && tipY <= ry + rh;
      if (inside) {
        ctx.beginPath();
        ctx.roundRect(rx, ry, rw, rh, r);
        return;
      }
      const dx = tipX - cx;
      const dy = tipY - cy;
      const hw = Math.max(1, rw / 2);
      const hh = Math.max(1, rh / 2);
      let side = "bottom";
      if (Math.abs(dx) / hw > Math.abs(dy) / hh) {
        side = dx >= 0 ? "right" : "left";
      } else {
        side = dy >= 0 ? "bottom" : "top";
      }
      const baseHalf = Math.min(9, Math.max(5, Math.min(rw, rh) * 0.22));
      const clampX = (v) => Math.max(rx + r + baseHalf, Math.min(rx + rw - r - baseHalf, v));
      const clampY = (v) => Math.max(ry + r + baseHalf, Math.min(ry + rh - r - baseHalf, v));
      ctx.beginPath();
      ctx.moveTo(rx + r, ry);
      if (side === "top") {
        const tx = clampX(cx + dx * 0.35);
        ctx.lineTo(tx - baseHalf, ry);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(tx + baseHalf, ry);
      }
      ctx.lineTo(rx + rw - r, ry);
      ctx.arcTo(rx + rw, ry, rx + rw, ry + r, r);
      if (side === "right") {
        const ty = clampY(cy + dy * 0.35);
        ctx.lineTo(rx + rw, ty - baseHalf);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(rx + rw, ty + baseHalf);
      }
      ctx.lineTo(rx + rw, ry + rh - r);
      ctx.arcTo(rx + rw, ry + rh, rx + rw - r, ry + rh, r);
      if (side === "bottom") {
        const tx = clampX(cx + dx * 0.35);
        ctx.lineTo(tx + baseHalf, ry + rh);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(tx - baseHalf, ry + rh);
      }
      ctx.lineTo(rx + r, ry + rh);
      ctx.arcTo(rx, ry + rh, rx, ry + rh - r, r);
      if (side === "left") {
        const ty = clampY(cy + dy * 0.35);
        ctx.lineTo(rx, ty + baseHalf);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(rx, ty - baseHalf);
      }
      ctx.lineTo(rx, ry + r);
      ctx.arcTo(rx, ry, rx + r, ry, r);
      ctx.closePath();
    }
    function drawCalloutBubbleAndTail(rx, ry, rw, rh, radius, tipX, tipY, fillStyle, fillOp, strokeStyle, lineWidth) {
      ctx.save();
      traceRoundedBubbleWithTail(rx, ry, rw, rh, radius, tipX, tipY);
      if (fillOp > 0) {
        ctx.globalAlpha = fillOp;
        ctx.fillStyle = fillStyle;
        ctx.fill();
      }
      if (lineWidth > 0) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.lineJoin = "round";
        ctx.stroke();
      }
      ctx.restore();
    }
    function drawFiboShape(shape, rc) {
      const { a, b, col, fillCol, fillOp, lineOp } = rc;
      const lvls = (shape.fibLevels || state.config.fibLevels).slice().sort((m, n) => m - n);
      const x1 = shape.extendLeft ? 0 : Math.min(a.x, b.x);
      const x2 = shape.extendRight ? chartRect.width : Math.max(a.x, b.x);
      const yStart = shape.fibReverse ? a.y : b.y;
      const yEnd = shape.fibReverse ? b.y : a.y;
      if (shape.showFibTrendline !== false) {
        ctx.save();
        ctx.strokeStyle = shape.fibTrendColor || "#787b86";
        ctx.lineWidth = 1;
        setLineDash(shape.fibTrendStyle || "dash");
        ctx.globalAlpha = 0.8;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      }
      if (shape.showFill !== false && fillOp > 0 && lvls.length >= 2) {
        for (let i = 0; i < lvls.length - 1; i++) {
          const l0 = lvls[i], l1 = lvls[i + 1];
          const ya = yStart + l0 * (yEnd - yStart);
          const yb = yStart + l1 * (yEnd - yStart);
          const bCol = !shape.fibOneColor && shape.fibColors && shape.fibColors[String(l0)] ? shape.fibColors[String(l0)] : fillCol;
          ctx.fillStyle = bCol;
          ctx.globalAlpha = fillOp;
          ctx.fillRect(x1, Math.min(ya, yb), x2 - x1, Math.abs(yb - ya));
        }
      }
      ctx.globalAlpha = lineOp;
      ctx.lineWidth = shape.lineWidth || 1;
      setLineDash(shape.lineStyle || "solid");
      ctx.font = `11px ${UI_FONT_STACK}`;
      const pStart = shape.fibReverse ? shape.pts[0]?.price : shape.pts[1]?.price;
      const pEnd = shape.fibReverse ? shape.pts[1]?.price : shape.pts[0]?.price;
      const lblAlign = shape.fibLabelAlign || "left";
      ctx.textAlign = lblAlign;
      for (const l of lvls) {
        const y = yStart + l * (yEnd - yStart);
        const lCol = !shape.fibOneColor && shape.fibColors && shape.fibColors[String(l)] ? shape.fibColors[String(l)] : col;
        ctx.strokeStyle = lCol;
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(x2, y);
        ctx.stroke();
        if (shape.showFibLevels !== false || shape.showFibPrices !== false) {
          const parts = [];
          if (shape.showFibLevels !== false) {
            parts.push(shape.fibFormat === "percent" ? `${(l * 100).toFixed(1)}%` : String(l));
          }
          if (shape.showFibPrices !== false && pStart != null && pEnd != null) {
            const pLvl = pStart + l * (pEnd - pStart);
            parts.push(`(${pLvl.toFixed(2)})`);
          }
          ctx.fillStyle = lCol;
          const lx = lblAlign === "right" ? x2 - 4 : lblAlign === "center" ? (x1 + x2) / 2 : x1 + 4;
          ctx.fillText(parts.join(" "), lx, y - 4);
        }
      }
      ctx.textAlign = "start";
    }
    function drawLongShortShape(shape, rc) {
      const { a, b, lineOp, isHovered, isDrafting } = rc;
      const isLong = shape.tool === "long";
      const x = Math.min(a.x, b.x);
      const w = Math.max(Math.abs(b.x - a.x), 2);
      const riskPx = Math.max(Math.abs(b.y - a.y), 1);
      const rr = shape.rrRatio || 1;
      const tpPx = riskPx * rr;
      const tpY = isLong ? a.y - tpPx : a.y;
      const slY = isLong ? a.y : a.y - riskPx;
      const tCol = shape.targetColor || "#089981";
      const sCol = shape.stopColor || "#f23645";
      ctx.globalAlpha = shape.targetOpacity ?? 0.2;
      ctx.fillStyle = tCol;
      ctx.fillRect(x, tpY, w, tpPx);
      ctx.globalAlpha = shape.stopOpacity ?? 0.2;
      ctx.fillStyle = sCol;
      ctx.fillRect(x, slY, w, riskPx);
      ctx.globalAlpha = lineOp;
      ctx.strokeStyle = shape.lineColor || "#787b86";
      ctx.lineWidth = shape.lineWidth || 1;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x, a.y);
      ctx.lineTo(x + w, a.y);
      ctx.stroke();
      const entryP = shape.pts[0]?.price;
      const slP = shape.pts[1]?.price;
      const spec = getSymbolSpec();
      const st = computePositionStats(shape, spec);
      const riskAbs = st ? st.dist : null;
      const tpAbs = st ? st.dist * rr : null;
      const pctTp = st ? st.targetPct : null;
      const pctSl = st ? st.stopPct : null;
      const tpTicks = st ? st.targetTicks : null;
      const slTicks = st ? st.stopTicks : null;
      const acct = shape.accountSize ?? 1e3;
      const pd = (v) => spec.tickSize > 0 ? Math.max(0, Math.min(8, Math.round(-Math.log10(spec.tickSize)))) : 2;
      const priceDigits2 = pd();
      const fmtP = (v) => v.toFixed(priceDigits2);
      const money = (v) => Math.abs(v) >= 1e3 ? Math.round(v).toLocaleString() : v.toFixed(2);
      const fSz = shape.fontSize || 12;
      const txtCol = shape.textColor || "#ffffff";
      const drawBadge = (cx, by, bg, lines, borderCol) => {
        ctx.font = `600 ${fSz}px ${UI_FONT_STACK}`;
        const maxW = Math.max(...lines.map((ln) => ctx.measureText(ln).width), 20);
        const padX = 10;
        const lh = fSz + 4;
        const bh = lines.length * lh + 8;
        const bw = maxW + padX * 2;
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.roundRect(cx - bw / 2, by, bw, bh, 4);
        ctx.fill();
        if (borderCol) {
          ctx.strokeStyle = borderCol;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        ctx.fillStyle = txtCol;
        ctx.textAlign = "center";
        lines.forEach((ln, idx) => {
          ctx.fillText(ln, cx, by + 4 + fSz + idx * lh - 1);
        });
        ctx.textAlign = "start";
      };
      if (shape.alwaysShowStats || isHovered || isDrafting) {
        const tpLabel = tpAbs != null ? shape.compactStats ? `${fmtP(tpAbs)} (${pctTp.toFixed(2)}%)` : `Target: ${fmtP(tpAbs)} (${pctTp.toFixed(3)}%) ${tpTicks}, Amount: ${money(st.balanceAtTarget)}` : "Target";
        const slLabel = riskAbs != null ? shape.compactStats ? `${fmtP(riskAbs)} (${pctSl.toFixed(2)}%)` : `Stop: ${fmtP(riskAbs)} (${pctSl.toFixed(3)}%) ${slTicks}, Amount: ${money(st.balanceAtStop)}` : "Stop";
        drawBadge(x + w / 2, isLong ? tpY - (fSz + 16) : tpY + tpPx + 4, tCol, [tpLabel]);
        drawBadge(x + w / 2, isLong ? slY + riskPx + 4 : slY - (fSz + 16), sCol, [slLabel]);
        const midLines = shape.compactStats ? [`R/R: ${rr.toFixed(2)} · ${formatQty(st, spec)}`] : [
          `Qty: ${formatQty(st, spec)}${st && st.limitedByLeverage ? " (leverage cap)" : st && st.riskCapped ? " (prop cap)" : ""}`,
          `Risk: ${st ? money(st.lossAtStop) : "-"}  Reward: ${st ? money(st.profitAtTarget) : "-"}`,
          `Risk/reward ratio: ${rr.toFixed(2)}`
        ];
        drawBadge(x + w / 2, a.y - (midLines.length * (fSz + 4) + 8) / 2, tCol, midLines, "#ffffff");
      }
      if (shape.showEndpointPrices !== false && state.config.showPriceLabels && entryP != null && slP != null) {
        const tpP = isLong ? entryP + tpAbs : entryP - tpAbs;
        const tpScreenY = isLong ? tpY : tpY + tpPx;
        const slScreenY = isLong ? slY + riskPx : slY;
        for (const [py, pr, bg] of [[tpScreenY, tpP, tCol], [a.y, entryP, "#787b86"], [slScreenY, slP, sCol]]) {
          drawAxisPriceTag(py, pr, bg);
        }
      }
    }
    function drawSelectionHandles(shape, pts, a, b, isSelected) {
      if (shape.tool === "sessions" || shape.tool === "autolevels" || shape.tool === "autofvg") return;
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);
      ctx.fillStyle = "#131722";
      ctx.strokeStyle = isSelected ? "#2962ff" : "#787b86";
      ctx.lineWidth = 1.6;
      if (shape.tool === "table" && shape._tableHandles) {
        for (const h of shape._tableHandles) {
          ctx.beginPath();
          ctx.arc(h.x, h.y, isSelected ? 4.5 : 3.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        return;
      }
      if (BOX_HANDLE_TOOLS.has(shape.tool)) {
        for (const h of getBoxHandleDefs(shape)) {
          ctx.beginPath();
          if (h.kind === "edge") {
            const sz = isSelected ? 8 : 6;
            ctx.roundRect(h.x - sz / 2, h.y - sz / 2, sz, sz, 2);
          } else {
            ctx.arc(h.x, h.y, isSelected ? 4.5 : 3.5, 0, Math.PI * 2);
          }
          ctx.fill();
          ctx.stroke();
        }
        return;
      }
      if (["channel", "flatchannel", "disjointchannel", "fibchannel"].includes(shape.tool) && pts.length >= 3) {
        const { p2a, p2b, m1, m2 } = getChannelGeometry(shape, a, b, pts[2]);
        for (const p of [a, b, p2a, p2b]) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, isSelected ? 4.5 : 3.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        if (shape.tool === "channel" || shape.tool === "fibchannel") {
          const sz = isSelected ? 8 : 6;
          for (const m of [m1, m2]) {
            ctx.beginPath();
            ctx.roundRect(m.x - sz / 2, m.y - sz / 2, sz, sz, 2);
            ctx.fill();
            ctx.stroke();
          }
        }
        return;
      }
      const handlePts = shape.tool === "regression" && shape._regHandles ? shape._regHandles : shape.tool === "sector" && shape._sectorHandles ? shape._sectorHandles : shape.tool === "brush" || shape.tool === "highlighter" ? [pts[0], pts[pts.length - 1]] : pts.slice(0, 8);
      if (shape.tool === "regression" && shape._regCorners) {
        ctx.save();
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#2962ff";
        ctx.lineWidth = 1.4;
        for (const cp of shape._regCorners) {
          ctx.beginPath();
          ctx.arc(cp.x, cp.y, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
      if (shape.tool === "long" || shape.tool === "short") {
        const x = Math.min(a.x, b.x);
        const w = Math.max(Math.abs(b.x - a.x), 2);
        const riskPx = Math.max(Math.abs(b.y - a.y), 1);
        const tpPx = riskPx * (shape.rrRatio || 1);
        const isLong = shape.tool === "long";
        const tpY = isLong ? a.y - tpPx : a.y + tpPx;
        const slY = isLong ? a.y + riskPx : a.y - riskPx;
        const r = isSelected ? 4.5 : 3.5;
        ctx.beginPath();
        ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        const sq = isSelected ? 4.5 : 3.5;
        for (const hp of [{ x: a.x, y: slY }, { x: a.x, y: tpY }, { x: x + w, y: a.y }]) {
          ctx.beginPath();
          ctx.roundRect(hp.x - sq, hp.y - sq, sq * 2, sq * 2, 2);
          ctx.fill();
          ctx.stroke();
        }
        return;
      }
      for (const p of handlePts) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, isSelected ? 4.5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    const ELLIOTT_DEGREES = [
      { key: "supermillennium", num: "RU", wrap: 2 },
      { key: "millennium", num: "RU", wrap: 1 },
      { key: "submillennium", num: "RU", wrap: 0 },
      { key: "grandsupercycle", num: "RU", wrap: 2 },
      { key: "supercycle", num: "RU", wrap: 1 },
      { key: "cycle", num: "RU", wrap: 0 },
      { key: "primary", num: "AR", wrap: 2 },
      { key: "intermediate", num: "AR", wrap: 1 },
      { key: "minor", num: "AR", wrap: 0 },
      { key: "minute", num: "RL", wrap: 2 },
      { key: "minuette", num: "RL", wrap: 1 },
      { key: "subminuette", num: "RL", wrap: 0 },
      { key: "micro", num: "AR", wrap: 2 },
      { key: "submicro", num: "AR", wrap: 1 },
      { key: "miniscule", num: "AR", wrap: 0 }
    ];
    const ELLIOTT_DEFAULT_DEGREE = "intermediate";
    const ELLIOTT_TOKENS = {
      elliott12345: ["0", "1", "2", "3", "4", "5"],
      elliottabc: ["0", "A", "B", "C"],
      elliottabcde: ["0", "A", "B", "C", "D", "E"],
      elliottwxy: ["0", "W", "X", "Y"],
      elliottwxyxz: ["0", "W", "X", "Y", "X", "Z"]
    };
    const ROMAN = ["0", "I", "II", "III", "IV", "V"];
    function getElliottLabels(tool, degreeKey) {
      const deg = ELLIOTT_DEGREES.find((d) => d.key === degreeKey) || ELLIOTT_DEGREES.find((d) => d.key === ELLIOTT_DEFAULT_DEGREE);
      const wrap = (t) => deg.wrap === 2 ? `((${t}))` : deg.wrap === 1 ? `(${t})` : t;
      return (ELLIOTT_TOKENS[tool] || []).map((tok) => {
        if (tok === "0") return wrap("0");
        if (/^\d$/.test(tok)) {
          const n = Number(tok);
          if (deg.num === "RU") return wrap(ROMAN[n]);
          if (deg.num === "RL") return wrap(ROMAN[n].toLowerCase());
          return wrap(tok);
        }
        return wrap(deg.num === "AR" ? tok : tok.toLowerCase());
      });
    }
    function elliottLabelPos(pts, i, gap) {
      const p = pts[i];
      const prev = pts[i - 1];
      const next = pts[i + 1];
      let above;
      if (prev && next) above = p.y <= (prev.y + next.y) / 2;
      else if (next) above = p.y <= next.y;
      else if (prev) above = p.y <= prev.y;
      else above = true;
      return { x: p.x, y: above ? p.y - gap : p.y + gap, above };
    }
    function clearLabelOfCandles(shape, i, pos, halfW, gap, fontH) {
      if (shape.avoidCandles === false) return pos;
      try {
        const tv = frameTv || tvChart();
        if (!tv || !tv.series || !tv.ts || !tv.ps) return pos;
        const idx = Math.round(tv.ts.coordinateToFloatIndex(pos.x));
        if (!Number.isFinite(idx)) return pos;
        const bars = tv.series.bars();
        const first = bars.firstIndex();
        const last = bars.lastIndex();
        const bw = Math.abs(tv.ts.indexToCoordinate(idx + 1) - tv.ts.indexToCoordinate(idx)) || 6;
        const k = Math.min(60, Math.ceil((halfW + bw / 2) / bw));
        const cut = state.replay && state.replay.active ? state.replay.cutTime : null;
        const spans = [];
        for (let j = idx - k; j <= idx + k; j++) {
          if (j < first || j > last) continue;
          const v = bars.valueAt(j);
          if (!v) continue;
          if (cut != null && v[0] > cut) continue;
          const bx = tv.ts.indexToCoordinate(j);
          if (!Number.isFinite(bx) || Math.abs(bx - pos.x) > halfW + bw * 0.4) continue;
          const yH = tv.ps.priceToCoordinate(v[2], tv.fv);
          const yL = tv.ps.priceToCoordinate(v[3], tv.fv);
          if (!Number.isFinite(yH) || !Number.isFinite(yL)) continue;
          spans.push({ top: Math.min(yH, yL) - 1, bottom: Math.max(yH, yL) + 1 });
        }
        const h = fontH || 16;
        let y = pos.y;
        for (let n = 0; n < 40; n++) {
          const boxTop = pos.above ? y - h : y;
          const boxBottom = pos.above ? y : y + h;
          let hit = null;
          for (const sp of spans) {
            if (sp.bottom > boxTop && sp.top < boxBottom) {
              if (!hit) hit = sp;
              else if (pos.above ? sp.top < hit.top : sp.bottom > hit.bottom) hit = sp;
            }
          }
          if (!hit) break;
          y = pos.above ? hit.top - gap : hit.bottom + gap;
        }
        const maxY = chartRect.height || Infinity;
        if (pos.above) y = Math.max(h, y);
        else y = Math.min(maxY - h, y);
        return { x: pos.x, y, above: pos.above };
      } catch {
        return pos;
      }
    }
    const ZONE_TOOLS = /* @__PURE__ */ new Set([
      "box",
      "rotatedrect",
      "circle",
      "ellipse",
      "triangle",
      "arc",
      "sector",
      "curve",
      "doublecurve",
      "channel",
      "flatchannel",
      "disjointchannel",
      "regression",
      "pitchfork",
      "schiff",
      "modschiff",
      "inside",
      "fibo",
      "fibext",
      "fibchannel",
      "fibfan",
      "fibarcs",
      "fibcircles",
      "fibspiral",
      "fibwedge",
      "fibtimeext",
      "pitchfan",
      "fibtime",
      "gannbox",
      "gannfixed",
      "gannsquare",
      "gannfan",
      "timecycles",
      "xabcd",
      "cypher",
      "abcd",
      "headshoulders",
      "threedrives",
      "long",
      "short",
      "forecast",
      "measure",
      "daterange",
      "datepricerange",
      "sessions",
      "autofvg",
      "highlighter"
    ]);
    const CANDLE_CHART_TYPES = /* @__PURE__ */ new Set([0, 1, 8, 9, 12, 19]);
    let candleRectCache = { key: "", rects: [] };
    function visibleCandleRects(tv) {
      try {
        const chart = window.TradingViewApi && window.TradingViewApi.activeChart && window.TradingViewApi.activeChart();
        const type = chart && typeof chart.chartType === "function" ? chart.chartType() : null;
        if (type != null && !CANDLE_CHART_TYPES.has(Number(type))) return [];
      } catch {
      }
      const bars = tv.series.bars();
      const first = bars.firstIndex();
      const last = bars.lastIndex();
      const i0 = Math.max(first, Math.floor(tv.ts.coordinateToFloatIndex(0)) - 1);
      const i1 = Math.min(last, Math.ceil(tv.ts.coordinateToFloatIndex(chartRect.width)) + 1);
      if (!(i1 >= i0)) return [];
      const lv = bars.valueAt(last) || [];
      const cut = state.replay && state.replay.active ? state.replay.cutTime : null;
      const x0 = tv.ts.indexToCoordinate(i0);
      const key = [i0, i1, x0, tv.ts.indexToCoordinate(i0 + 1), tv.ps.priceToCoordinate(lv[4] || 1, tv.fv), tv.ps.priceToCoordinate((lv[4] || 1) * 1.01, tv.fv), lv[2], lv[3], cut, chartRect.width, chartRect.height].join("|");
      if (candleRectCache.key === key) return candleRectCache.rects;
      const bw = Math.abs(tv.ts.indexToCoordinate(i0 + 1) - x0) || 6;
      const half = Math.max(1, bw * 0.4);
      const rects = [];
      for (let j = i0; j <= i1 && rects.length < 5e3; j++) {
        const v = bars.valueAt(j);
        if (!v || !Number.isFinite(v[2]) || !Number.isFinite(v[3])) continue;
        if (cut != null && v[0] > cut) continue;
        const cx = tv.ts.indexToCoordinate(j);
        const yH = tv.ps.priceToCoordinate(v[2], tv.fv);
        const yL = tv.ps.priceToCoordinate(v[3], tv.fv);
        if (!Number.isFinite(cx) || !Number.isFinite(yH) || !Number.isFinite(yL)) continue;
        const top = Math.min(yH, yL) - 1;
        rects.push({ x: cx - half, y: top, w: half * 2, h: Math.abs(yL - yH) + 2 });
      }
      candleRectCache = { key, rects };
      return rects;
    }
    const ZONE_FILL_KEYS = ["fillOpacity", "targetOpacity", "stopOpacity", "sessOpacity", "zoneOpacity"];
    const ZONE_UNSET = {};
    let zoneSnapshot = null;
    function drawShapeClearOfCandles(shape, isSelected, isHovered) {
      const plain = () => drawShape(shape, isSelected, isHovered);
      if (!ZONE_TOOLS.has(shape.tool) || state.config.fillsCoverCandles === true) return plain();
      const canvas = ctx.canvas;
      if (!canvas || !canvas.width || typeof document === "undefined" || typeof ctx.getTransform !== "function") return plain();
      let rects;
      try {
        const tv = frameTv || tvChart();
        rects = tv && tv.series && tv.ts && tv.ps ? visibleCandleRects(tv) : [];
      } catch {
        rects = [];
      }
      if (!rects.length) return plain();
      if (!zoneSnapshot) zoneSnapshot = document.createElement("canvas");
      if (zoneSnapshot.width !== canvas.width || zoneSnapshot.height !== canvas.height) {
        zoneSnapshot.width = canvas.width;
        zoneSnapshot.height = canvas.height;
      }
      const sctx = zoneSnapshot.getContext("2d");
      if (!sctx) return plain();
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.clearRect(0, 0, canvas.width, canvas.height);
      sctx.drawImage(canvas, 0, 0);
      plain();
      const m = ctx.getTransform();
      ctx.save();
      ctx.beginPath();
      for (const r of rects) ctx.rect(r.x, r.y, r.w, r.h);
      ctx.clip();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "copy";
      ctx.drawImage(zoneSnapshot, 0, 0);
      ctx.restore();
      ctx.setTransform(m);
      const saved = {};
      for (const k of ZONE_FILL_KEYS) saved[k] = Object.prototype.hasOwnProperty.call(shape, k) ? shape[k] : ZONE_UNSET;
      try {
        for (const k of ZONE_FILL_KEYS) shape[k] = 0;
        drawShape(shape, isSelected, isHovered);
      } finally {
        for (const k of ZONE_FILL_KEYS) {
          if (saved[k] === ZONE_UNSET) delete shape[k];
          else shape[k] = saved[k];
        }
      }
    }
    function pathArrowBase(pts, tipIdx, step) {
      const tip = pts[tipIdx];
      for (let i = tipIdx + step; i >= 0 && i < pts.length; i += step) {
        if (Math.hypot(pts[i].x - tip.x, pts[i].y - tip.y) >= 2) return pts[i];
      }
      return null;
    }
    function drawOpenArrowHead(x1, y1, x2, y2, lineWidth) {
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const len = 8 + (lineWidth || 2) * 2.5;
      ctx.save();
      ctx.setLineDash([]);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(x2 - len * Math.cos(ang - Math.PI / 6), y2 - len * Math.sin(ang - Math.PI / 6));
      ctx.lineTo(x2, y2);
      ctx.lineTo(x2 - len * Math.cos(ang + Math.PI / 6), y2 - len * Math.sin(ang + Math.PI / 6));
      ctx.stroke();
      ctx.restore();
    }
    const DRAFT_LINE_FIRST_TOOLS = /* @__PURE__ */ new Set([
      "channel",
      "flatchannel",
      "disjointchannel",
      "fibchannel",
      "fibext",
      "fibtimeext",
      "fibwedge",
      "pitchfork",
      "schiff",
      "modschiff",
      "inside",
      "pitchfan",
      "triangle",
      "rotatedrect",
      "curve",
      "doublecurve",
      "arc"
    ]);
    function drawShape(shape, isSelected, isHovered) {
      const pts = toShapeScreenPts(shape);
      if (!pts.length) return;
      shape._hitRects = null;
      shape._textEditRect = null;
      const a = pts[0];
      const b = pts[1] || a;
      const col = shape.color || state.config.color;
      const fillCol = shape.fillColor || col;
      const featAlpha = featureShapeAlpha(shape);
      const fillOp = (shape.fillOpacity ?? state.config.fillOpacity) * featAlpha;
      const lineOp = (shape.lineOpacity ?? 1) * featAlpha;
      const isDrafting = state.draft && state.draft.shape === shape || state.drag && state.drag.mode === "new" && state.drag.shape === shape;
      const showTextHint = (isSelected && isHovered || shape._editingText) && !isDrafting;
      const rc = { pts, a, b, col, fillCol, fillOp, lineOp, showTextHint, isSelected, isHovered, isDrafting };
      ctx.save();
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineWidth = shape.lineWidth || 2;
      ctx.globalAlpha = lineOp;
      setLineDash(shape.lineStyle || "solid");
      if (isDrafting && pts.length < 3 && DRAFT_LINE_FIRST_TOOLS.has(shape.tool)) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        if (isSelected || isHovered) drawSelectionHandles(shape, pts, a, b, isSelected);
        ctx.restore();
        return;
      }
      switch (shape.tool) {
        case "trend": {
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          const k = 4e3 / len;
          const p1 = shape.extendLeft ? { x: a.x - dx * k, y: a.y - dy * k } : a;
          const p2 = shape.extendRight ? { x: b.x + dx * k, y: b.y + dy * k } : b;
          strokeLineWithTextGap(shape, p1.x, p1.y, p2.x, p2.y, (a.x + b.x) / 2, (a.y + b.y) / 2, Math.atan2(dy, dx), a, b, showTextHint);
          if (shape.leftEnd === "arrow") {
            ctx.setLineDash([]);
            drawArrowHead(b.x, b.y, a.x, a.y, col);
          }
          if (shape.rightEnd === "arrow") {
            ctx.setLineDash([]);
            drawArrowHead(a.x, a.y, b.x, b.y, col);
          }
          if (shape.showMidpoint) {
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.arc((a.x + b.x) / 2, (a.y + b.y) / 2, 3.5, 0, Math.PI * 2);
            ctx.fill();
          }
          if (shape.showStats || shape.alwaysShowStats && shape.statsFields?.length) {
            const pA = shape.pts[0]?.price, pB = shape.pts[1]?.price;
            if (pA != null && pB != null && (shape.alwaysShowStats || isSelected || isHovered)) {
              const diff = pB - pA;
              const pct = pA ? diff / pA * 100 : 0;
              const ang = -Math.atan2(dy, dx) * 180 / Math.PI;
              const flds = shape.statsFields || ["price", "percent", "angle"];
              const parts = [];
              if (flds.includes("price")) parts.push(`${diff >= 0 ? "+" : ""}${diff.toFixed(2)}`);
              if (flds.includes("percent")) parts.push(`(${pct.toFixed(2)}%)`);
              if (flds.includes("angle")) parts.push(`${ang.toFixed(1)}°`);
              if (flds.includes("bars") && shape.pts[0]?.time != null && shape.pts[1]?.time != null) {
                const mins = Math.round(Math.abs(shape.pts[1].time - shape.pts[0].time) / 60);
                parts.push(`${mins}m`);
              }
              if (parts.length) {
                ctx.font = "600 11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
                const pos = shape.statsPos || "left";
                const sx = pos === "right" ? b.x + 6 : pos === "center" ? (a.x + b.x) / 2 : a.x + 6;
                const sy = pos === "right" ? b.y - 8 : pos === "center" ? (a.y + b.y) / 2 - 12 : a.y - 8;
                ctx.fillText(parts.join(" "), sx, sy);
              }
            }
          }
          break;
        }
        case "ray":
        case "ext": {
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          const k = 4e3 / len;
          ctx.beginPath();
          ctx.moveTo(shape.tool === "ext" ? a.x - dx * k : a.x, shape.tool === "ext" ? a.y - dy * k : a.y);
          ctx.lineTo(b.x + dx * k, b.y + dy * k);
          ctx.stroke();
          break;
        }
        case "arrow":
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          ctx.setLineDash([]);
          drawArrowHead(a.x, a.y, b.x, b.y, col);
          break;
        case "hline":
          strokeLineWithTextGap(shape, 0, a.y, chartRect.width, a.y, chartRect.width * 0.5, a.y, 0, { x: 0, y: a.y }, { x: chartRect.width, y: a.y }, showTextHint);
          if (shape.showEndpointPrices !== false && state.config.showPriceLabels && shape.pts[0]?.price != null) {
            drawAxisPriceTag(a.y, shape.pts[0].price, col);
          }
          break;
        case "hray":
          strokeLineWithTextGap(shape, a.x, a.y, chartRect.width, a.y, Math.min(chartRect.width - 60, a.x + 80), a.y, 0, a, { x: chartRect.width, y: a.y }, showTextHint);
          if (shape.showEndpointPrices !== false && state.config.showPriceLabels && shape.pts[0]?.price != null) {
            drawAxisPriceTag(a.y, shape.pts[0].price, col);
          }
          break;
        case "vline":
          strokeLineWithTextGap(shape, a.x, 0, a.x, chartRect.height, a.x, chartRect.height * 0.3, -Math.PI / 2, null, null, showTextHint);
          break;
        case "cross":
          ctx.beginPath();
          ctx.moveTo(0, a.y);
          ctx.lineTo(chartRect.width, a.y);
          ctx.moveTo(a.x, 0);
          ctx.lineTo(a.x, chartRect.height);
          ctx.stroke();
          break;
        case "box": {
          const x = shape.extendLeft ? 0 : Math.min(a.x, b.x);
          const right = shape.extendRight ? chartRect.width : Math.max(a.x, b.x);
          const y = Math.min(a.y, b.y);
          const w = right - x;
          const h = Math.abs(b.y - a.y);
          if (shape.showFill !== false && fillOp > 0) {
            ctx.fillStyle = fillCol;
            ctx.globalAlpha = fillOp;
            ctx.fillRect(x, y, w, h);
          }
          if (shape.showBorder !== false && lineOp > 0) {
            ctx.globalAlpha = lineOp;
            ctx.strokeStyle = col;
            ctx.lineWidth = shape.lineWidth || 2;
            setLineDash(shape.lineStyle || "solid");
            ctx.strokeRect(x, y, w, h);
          }
          const hAlign = shape.textAlign || "center";
          const vAlign = shape.textVAlign || "middle";
          const hasTextOrHint = !!(shape.text || showTextHint);
          const boxTextShape = { ...shape, textAlign: hAlign, textVAlign: vAlign };
          if (shape.showMidline !== false) {
            ctx.save();
            ctx.strokeStyle = shape.midlineColor || col;
            ctx.lineWidth = shape.midlineWidth || 1;
            ctx.globalAlpha = shape.midlineOpacity ?? 1;
            setLineDash(shape.midlineStyle || "dash");
            if (hasTextOrHint && vAlign === "middle") {
              strokeLineWithTextGap(
                boxTextShape,
                x,
                y + h / 2,
                right,
                y + h / 2,
                x + w / 2,
                y + h / 2,
                0,
                { x, y: y + h / 2 },
                { x: right, y: y + h / 2 },
                showTextHint
              );
              shape._textEditRect = boxTextShape._textEditRect;
            } else {
              ctx.beginPath();
              ctx.moveTo(x, y + h / 2);
              ctx.lineTo(right, y + h / 2);
              ctx.stroke();
            }
            ctx.restore();
          }
          if (hasTextOrHint && (vAlign !== "middle" || shape.showMidline === false)) {
            const tx = hAlign === "left" ? x + 8 : hAlign === "right" ? right - 8 : x + w / 2;
            const ty = vAlign === "top" ? y : vAlign === "bottom" ? y + h : y + h / 2;
            drawShapeText(boxTextShape, tx, ty, 0, null, null, showTextHint);
            shape._textEditRect = boxTextShape._textEditRect;
          }
          break;
        }
        case "channel":
        case "flatchannel":
        case "disjointchannel": {
          const c = pts[2] || { x: b.x, y: a.y + 50 };
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const { p2a, p2b } = getChannelGeometry(shape, a, b, c);
          const len1 = Math.hypot(dx, dy) || 1;
          const len2 = Math.hypot(p2b.x - p2a.x, p2b.y - p2a.y) || 1;
          const k1 = 4e3 / len1;
          const k2 = 4e3 / len2;
          const l1a = shape.extendLeft ? { x: a.x - dx * k1, y: a.y - dy * k1 } : a;
          const l1b = shape.extendRight ? { x: b.x + dx * k1, y: b.y + dy * k1 } : b;
          const l2a = shape.extendLeft ? { x: p2a.x - (p2b.x - p2a.x) * k2, y: p2a.y - (p2b.y - p2a.y) * k2 } : p2a;
          const l2b = shape.extendRight ? { x: p2b.x + (p2b.x - p2a.x) * k2, y: p2b.y + (p2b.y - p2a.y) * k2 } : p2b;
          if (shape.showFill !== false && fillOp > 0) {
            ctx.save();
            ctx.fillStyle = fillCol;
            ctx.globalAlpha = fillOp;
            ctx.beginPath();
            ctx.moveTo(l1a.x, l1a.y);
            ctx.lineTo(l1b.x, l1b.y);
            ctx.lineTo(l2b.x, l2b.y);
            ctx.lineTo(l2a.x, l2a.y);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
          ctx.beginPath();
          ctx.moveTo(l1a.x, l1a.y);
          ctx.lineTo(l1b.x, l1b.y);
          ctx.moveTo(l2a.x, l2a.y);
          ctx.lineTo(l2b.x, l2b.y);
          ctx.stroke();
          const mLeft = { x: (l1a.x + l2a.x) / 2, y: (l1a.y + l2a.y) / 2 };
          const mRight = { x: (l1b.x + l2b.x) / 2, y: (l1b.y + l2b.y) / 2 };
          const cx = (a.x + b.x + p2a.x + p2b.x) / 4;
          const cy = (a.y + b.y + p2a.y + p2b.y) / 4;
          let rot = Math.atan2(mRight.y - mLeft.y, mRight.x - mLeft.x);
          if (rot > Math.PI / 2) rot -= Math.PI;
          else if (rot < -Math.PI / 2) rot += Math.PI;
          if (shape.showMidline !== false) {
            ctx.save();
            if (shape.text && typeof getShapeTextLayout === "function") {
              const lay = getShapeTextLayout(shape, cx, cy, rot, mLeft, mRight, false);
              if (lay) {
                ctx.beginPath();
                ctx.rect(0, 0, chartRect.width, chartRect.height);
                ctx.save();
                ctx.translate(lay.tx, lay.ty);
                ctx.rotate(lay.rot);
                ctx.rect(lay.boxLeft - 4, lay.boxTop - 2, lay.maxW + 8, lay.totalH + 4);
                ctx.restore();
                ctx.clip("evenodd");
              }
            }
            if (shape.midlineColor) ctx.strokeStyle = shape.midlineColor;
            if (shape.midlineWidth) ctx.lineWidth = shape.midlineWidth;
            if (shape.midlineOpacity !== void 0) ctx.globalAlpha = lineOp * shape.midlineOpacity;
            setLineDash(shape.midlineStyle || "dash");
            ctx.beginPath();
            ctx.moveTo(mLeft.x, mLeft.y);
            ctx.lineTo(mRight.x, mRight.y);
            ctx.stroke();
            ctx.restore();
          }
          drawShapeText(shape, cx, cy, rot, mLeft, mRight, showTextHint);
          break;
        }
        case "regression": {
          const tv = frameTv || tvChart();
          let drawn = false;
          shape._regHandles = null;
          shape._regCorners = null;
          shape._regEdges = null;
          shape._regBounds = null;
          if (isDrafting) {
            const ch = ctx.canvas.height;
            ctx.save();
            ctx.strokeStyle = "rgba(120, 123, 134, 0.75)";
            ctx.lineWidth = 1;
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(a.x, 0);
            ctx.lineTo(a.x, ch);
            ctx.moveTo(b.x, 0);
            ctx.lineTo(b.x, ch);
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
            ctx.restore();
            break;
          }
          if (tv && Number.isFinite(a.x) && Number.isFinite(b.x)) {
            const i0 = Math.round(tv.ts.coordinateToFloatIndex(a.x));
            const i1 = Math.round(tv.ts.coordinateToFloatIndex(b.x));
            if (Number.isFinite(i0) && Number.isFinite(i1)) {
              const sIdx = Math.min(i0, i1);
              const eIdx = Math.max(i0, i1);
              const src = shape.regSource || "open";
              const pickVal = (bar) => {
                if (!bar || typeof bar[1] !== "number") return null;
                if (src === "high") return bar[2];
                if (src === "low") return bar[3];
                if (src === "close") return bar[4];
                if (src === "hl2") return (bar[2] + bar[3]) / 2;
                if (src === "hlc3") return (bar[2] + bar[3] + bar[4]) / 3;
                if (src === "ohlc4") return (bar[1] + bar[2] + bar[3] + bar[4]) / 4;
                return bar[1];
              };
              const xs = [];
              const ys = [];
              for (let idx = sIdx; idx <= eIdx; idx++) {
                const val = pickVal(tv.series.bars().valueAt(idx));
                if (typeof val === "number" && Number.isFinite(val)) {
                  xs.push(idx - sIdx);
                  ys.push(val);
                }
              }
              if (xs.length >= 2) {
                const n = xs.length;
                let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
                for (let i = 0; i < n; i++) {
                  sx += xs[i];
                  sy += ys[i];
                  sxx += xs[i] * xs[i];
                  syy += ys[i] * ys[i];
                  sxy += xs[i] * ys[i];
                }
                const denomX = n * sxx - sx * sx;
                const denomY = n * syy - sy * sy;
                const slope = denomX ? (n * sxy - sx * sy) / denomX : 0;
                const intercept = (sy - slope * sx) / n;
                const pearsonR = denomX > 0 && denomY > 0 ? (n * sxy - sx * sy) / Math.sqrt(denomX * denomY) : 0;
                let sqErr = 0;
                for (let i = 0; i < n; i++) {
                  const err = ys[i] - (slope * xs[i] + intercept);
                  sqErr += err * err;
                }
                const stdDev = Math.sqrt(sqErr / n);
                const uDev = shape.regUpperDev ?? 2;
                const lDev = shape.regLowerDev ?? -2;
                const useU = shape.regUseUpper !== false;
                const useL = shape.regUseLower !== false;
                const pA = intercept;
                const pB = slope * (eIdx - sIdx) + intercept;
                const xStart = tv.ts.indexToCoordinate(sIdx);
                const xEnd = tv.ts.indexToCoordinate(eIdx);
                const yMidA = tv.ps.priceToCoordinate(pA, tv.fv);
                const yMidB = tv.ps.priceToCoordinate(pB, tv.fv);
                const yUpA = tv.ps.priceToCoordinate(pA + stdDev * uDev, tv.fv);
                const yUpB = tv.ps.priceToCoordinate(pB + stdDev * uDev, tv.fv);
                const yDnA = tv.ps.priceToCoordinate(pA + stdDev * lDev, tv.fv);
                const yDnB = tv.ps.priceToCoordinate(pB + stdDev * lDev, tv.fv);
                if ([xStart, xEnd, yMidA, yMidB, yUpA, yUpB, yDnA, yDnB].every(Number.isFinite)) {
                  const baseCol = shape.regBaseColor || "#f23645";
                  const upCol = shape.regUpColor || "#2962ff";
                  const dnCol = shape.regDownColor || "#2962ff";
                  const rdx = xEnd - xStart;
                  const rdy = yMidB - yMidA;
                  const rk = 4e3 / (Math.hypot(rdx, rdy) || 1);
                  const x1e = shape.extendLeft ? xStart - rdx * rk : xStart;
                  const x2e = shape.extendRight ? xEnd + rdx * rk : xEnd;
                  const dyL = shape.extendLeft ? -rdy * rk : 0;
                  const dyR = shape.extendRight ? rdy * rk : 0;
                  if (shape.showFill !== false) {
                    ctx.save();
                    ctx.globalAlpha = 0.22;
                    if (useU) {
                      ctx.fillStyle = upCol;
                      ctx.beginPath();
                      ctx.moveTo(x1e, yUpA + dyL);
                      ctx.lineTo(x2e, yUpB + dyR);
                      ctx.lineTo(x2e, yMidB + dyR);
                      ctx.lineTo(x1e, yMidA + dyL);
                      ctx.closePath();
                      ctx.fill();
                    }
                    if (useL) {
                      ctx.fillStyle = baseCol;
                      ctx.beginPath();
                      ctx.moveTo(x1e, yMidA + dyL);
                      ctx.lineTo(x2e, yMidB + dyR);
                      ctx.lineTo(x2e, yDnB + dyR);
                      ctx.lineTo(x1e, yDnA + dyL);
                      ctx.closePath();
                      ctx.fill();
                    }
                    ctx.restore();
                  }
                  ctx.save();
                  if (useU && shape.regShowUp !== false) {
                    ctx.strokeStyle = upCol;
                    ctx.beginPath();
                    ctx.moveTo(x1e, yUpA + dyL);
                    ctx.lineTo(x2e, yUpB + dyR);
                    ctx.stroke();
                  }
                  if (useL && shape.regShowDown !== false) {
                    ctx.strokeStyle = dnCol;
                    ctx.beginPath();
                    ctx.moveTo(x1e, yDnA + dyL);
                    ctx.lineTo(x2e, yDnB + dyR);
                    ctx.stroke();
                  }
                  if (shape.regShowBase !== false) {
                    ctx.strokeStyle = baseCol;
                    setLineDash("dash");
                    ctx.beginPath();
                    ctx.moveTo(x1e, yMidA + dyL);
                    ctx.lineTo(x2e, yMidB + dyR);
                    ctx.stroke();
                  }
                  if (shape.regShowPearson !== false) {
                    ctx.fillStyle = upCol;
                    ctx.font = "11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
                    ctx.fillText(pearsonR.toFixed(6), xStart, Math.max(yUpA, yDnA) + 14);
                  }
                  ctx.restore();
                  shape._regHandles = i0 <= i1 ? [{ x: xStart, y: yMidA }, { x: xEnd, y: yMidB }] : [{ x: xEnd, y: yMidB }, { x: xStart, y: yMidA }];
                  shape._regCorners = [
                    { x: xStart, y: yUpA },
                    { x: xEnd, y: yUpB },
                    { x: xStart, y: yDnA },
                    { x: xEnd, y: yDnB }
                  ];
                  shape._regEdges = i0 <= i1 ? [xStart, xEnd] : [xEnd, xStart];
                  shape._regBounds = {
                    minX: Math.min(xStart, xEnd),
                    maxX: Math.max(xStart, xEnd),
                    minY: Math.min(yUpA, yUpB, yDnA, yDnB),
                    maxY: Math.max(yUpA, yUpB, yDnA, yDnB)
                  };
                  drawn = true;
                }
              }
            }
          }
          if (!drawn) {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
          break;
        }
        case "fibo":
          drawFiboShape(shape, rc);
          break;
        case "long":
        case "short":
          drawLongShortShape(shape, rc);
          break;
        case "measure":
        case "daterange":
        case "datepricerange": {
          drawMeasureBox(ctx, a, b, shape.tool, rangeShapeLines(shape, frameTv || tvChart()));
          break;
        }
        case "infoline":
        case "trendangle": {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const ang = -Math.atan2(dy, dx) * 180 / Math.PI;
          if (shape.tool === "trendangle") {
            ctx.save();
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(a.x + Math.max(40, Math.abs(dx) * 0.5), a.y);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.arc(a.x, a.y, 24, dy < 0 ? Math.atan2(dy, dx) : 0, dy < 0 ? 0 : Math.atan2(dy, dx));
            ctx.stroke();
            ctx.fillText(`${ang.toFixed(1)}°`, a.x + 28, a.y + (dy < 0 ? -6 : 14));
            ctx.restore();
          } else {
            const p1 = shape.pts[0]?.price;
            const p2 = shape.pts[1]?.price;
            const diff = p1 != null && p2 != null ? p2 - p1 : 0;
            const pct = p1 ? diff / p1 * 100 : 0;
            const lbl = p1 != null && p2 != null ? `${diff >= 0 ? "+" : ""}${diff.toFixed(2)} (${pct.toFixed(2)}%) · ${ang.toFixed(1)}°` : `${ang.toFixed(1)}°`;
            ctx.font = "600 11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
            const tw = ctx.measureText(lbl).width + 12;
            ctx.fillStyle = "rgba(30,34,45,0.9)";
            ctx.beginPath();
            ctx.roundRect((a.x + b.x) / 2 - tw / 2, (a.y + b.y) / 2 - 22, tw, 18, 4);
            ctx.fill();
            ctx.fillStyle = col;
            ctx.fillText(lbl, (a.x + b.x) / 2 - tw / 2 + 6, (a.y + b.y) / 2 - 9);
          }
          break;
        }
        case "circle": {
          const rad = Math.hypot(b.x - a.x, b.y - a.y);
          ctx.fillStyle = fillCol;
          ctx.globalAlpha = fillOp;
          ctx.beginPath();
          ctx.arc(a.x, a.y, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = lineOp;
          ctx.beginPath();
          ctx.arc(a.x, a.y, rad, 0, Math.PI * 2);
          ctx.stroke();
          drawShapeText(shape, a.x, a.y, 0);
          break;
        }
        case "ellipse": {
          const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
          const rx = Math.max(4, Math.abs(b.x - a.x) / 2);
          const ry = Math.max(4, Math.abs(b.y - a.y) / 2);
          ctx.fillStyle = fillCol;
          ctx.globalAlpha = fillOp;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = lineOp;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
          drawShapeText(shape, cx, cy, 0);
          break;
        }
        case "triangle": {
          const c = pts[2] || { x: a.x, y: b.y };
          ctx.fillStyle = fillCol;
          ctx.globalAlpha = fillOp;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineTo(c.x, c.y);
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = lineOp;
          ctx.stroke();
          drawShapeText(shape, (a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, 0);
          break;
        }
        case "pitchfork":
        case "schiff":
        case "modschiff":
        case "inside": {
          const c = pts[2] || { x: b.x, y: b.y + 40 };
          let origin = a;
          let tine1 = b;
          let tine2 = c;
          let mid = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 };
          if (shape.tool === "schiff") {
            origin = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          } else if (shape.tool === "modschiff") {
            origin = { x: a.x, y: (a.y + b.y) / 2 };
          } else if (shape.tool === "inside") {
            origin = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            tine1 = a;
            tine2 = b;
            mid = c;
          }
          const dx = mid.x - origin.x;
          const dy = mid.y - origin.y;
          const len = Math.hypot(dx, dy) || 1;
          const k = 4e3 / len;
          if (shape.showFill !== false && fillOp > 0) {
            ctx.save();
            ctx.fillStyle = fillCol;
            ctx.globalAlpha = fillOp * 0.6;
            ctx.beginPath();
            ctx.moveTo(tine1.x, tine1.y);
            ctx.lineTo(tine1.x + dx * k, tine1.y + dy * k);
            ctx.lineTo(tine2.x + dx * k, tine2.y + dy * k);
            ctx.lineTo(tine2.x, tine2.y);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
          ctx.beginPath();
          ctx.moveTo(tine1.x, tine1.y);
          ctx.lineTo(tine2.x, tine2.y);
          ctx.moveTo(origin.x, origin.y);
          ctx.lineTo(mid.x + dx * k, mid.y + dy * k);
          ctx.moveTo(tine1.x, tine1.y);
          ctx.lineTo(tine1.x + dx * k, tine1.y + dy * k);
          ctx.moveTo(tine2.x, tine2.y);
          ctx.lineTo(tine2.x + dx * k, tine2.y + dy * k);
          ctx.stroke();
          break;
        }
        case "fibchannel": {
          const c = pts[2] || { x: b.x, y: a.y + 50 };
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const lineYAtC = Math.abs(dx) > 1 ? a.y + dy * (c.x - a.x) / dx : a.y;
          const dyOff = c.y - lineYAtC;
          const lvlObjs = getShapeLevels(shape);
          const lvls = lvlObjs.map((o) => o.l);
          const k = 4e3 / (Math.hypot(dx, dy) || 1);
          ctx.font = "11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
          for (let i = 0; i < lvls.length; i++) {
            const l = lvls[i];
            const oy = l * dyOff;
            const x1 = shape.extendLeft ? a.x - dx * k : a.x;
            const y1 = (shape.extendLeft ? a.y - dy * k : a.y) + oy;
            const x2 = shape.extendRight ? b.x + dx * k : b.x;
            const y2 = (shape.extendRight ? b.y + dy * k : b.y) + oy;
            if (i < lvls.length - 1 && shape.showFill !== false && fillOp > 0) {
              const oyNext = lvls[i + 1] * dyOff;
              ctx.save();
              ctx.fillStyle = fillCol;
              ctx.globalAlpha = fillOp * (i % 2 === 0 ? 0.9 : 0.5);
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.lineTo(x2, y2 - oy + oyNext);
              ctx.lineTo(x1, y1 - oy + oyNext);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }
            ctx.strokeStyle = lvlObjs[i].color || col;
            ctx.fillStyle = lvlObjs[i].color || col;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
            ctx.fillText(String(l), b.x + 6, b.y + oy + 4);
          }
          break;
        }
        case "fibfan": {
          const lvls = getShapeLevels(shape).map((o) => [o.l, o.color || col]);
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const xMin = Math.min(a.x, b.x);
          const yMin = Math.min(a.y, b.y);
          ctx.save();
          ctx.fillStyle = fillCol || "#2962ff";
          ctx.globalAlpha = 0.08;
          ctx.fillRect(xMin, yMin, Math.abs(dx), Math.abs(dy));
          ctx.globalAlpha = 0.7;
          ctx.strokeStyle = "rgba(21, 56, 153, 0.8)";
          ctx.lineWidth = 1;
          for (const [l] of lvls) {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y + dy * l);
            ctx.lineTo(b.x, a.y + dy * l);
            ctx.moveTo(a.x + dx * l, a.y);
            ctx.lineTo(a.x + dx * l, b.y);
            ctx.stroke();
          }
          ctx.restore();
          ctx.font = "11px sans-serif";
          for (const [l, lc] of lvls) {
            ctx.strokeStyle = lc;
            ctx.fillStyle = lc;
            if (l > 0) {
              for (const target of [{ x: b.x, y: a.y + dy * l }, { x: a.x + dx * l, y: b.y }]) {
                const rdx = target.x - a.x;
                const rdy = target.y - a.y;
                const rk = 4e3 / (Math.hypot(rdx, rdy) || 1);
                ctx.beginPath();
                ctx.moveTo(a.x, a.y);
                ctx.lineTo(a.x + rdx * rk, a.y + rdy * rk);
                ctx.stroke();
              }
            }
            ctx.fillText(String(l), b.x + 4, a.y + dy * l + 4);
          }
          break;
        }
        case "fibarcs":
        case "fibcircles": {
          const rad = Math.hypot(b.x - a.x, b.y - a.y);
          const lvls = getShapeLevels(shape).map((o) => [o.l, o.color || col]);
          ctx.save();
          ctx.strokeStyle = "#808080";
          setLineDash("dash");
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          ctx.restore();
          const isArc = shape.tool === "fibarcs";
          const center = isArc ? b : a;
          const startA = b.y >= a.y ? Math.PI : 0;
          const endA = b.y >= a.y ? Math.PI * 2 : Math.PI;
          ctx.font = "11px sans-serif";
          for (const [l, lc] of lvls) {
            const r = Math.max(2, rad * l);
            ctx.strokeStyle = lc;
            ctx.fillStyle = lc;
            ctx.beginPath();
            ctx.arc(center.x, center.y, r, isArc ? startA : 0, isArc ? endA : Math.PI * 2);
            ctx.stroke();
            ctx.fillText(String(l), center.x + 3, center.y + (isArc && b.y >= a.y ? -r - 3 : r + 11));
          }
          break;
        }
        case "pitchfan": {
          const c = pts[2] || { x: b.x, y: b.y + 40 };
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(c.x, c.y);
          ctx.stroke();
          const pLvls = [[0, "#F23645"], [0.5, "#00bcd4"], [1, "#2962FF"]];
          for (const [f, lc] of pLvls) {
            const tx = b.x + (c.x - b.x) * f;
            const ty = b.y + (c.y - b.y) * f;
            const rdx = tx - a.x;
            const rdy = ty - a.y;
            const rk = 4e3 / (Math.hypot(rdx, rdy) || 1);
            ctx.strokeStyle = lc;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(a.x + rdx * rk, a.y + rdy * rk);
            ctx.stroke();
          }
          break;
        }
        case "timecycles": {
          const step = Math.max(Math.abs(b.x - a.x), 12);
          const r = step / 2;
          const startX = Math.min(a.x, b.x) % step;
          ctx.save();
          ctx.strokeStyle = shape.color || "#159980";
          ctx.fillStyle = "rgba(106, 168, 79, 0.28)";
          for (let cx = startX; cx < chartRect.width + step; cx += step) {
            ctx.beginPath();
            ctx.arc(cx + r, a.y, r, Math.PI, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
          break;
        }
        case "gannfixed":
        case "gannsquare": {
          const x = Math.min(a.x, b.x);
          const y = Math.min(a.y, b.y);
          const w = Math.max(12, Math.abs(b.x - a.x));
          const h = Math.max(12, Math.abs(b.y - a.y));
          const fanRatios = [
            [1, 8, "#B39DDB"],
            [1, 4, "#808080"],
            [1, 3, "#FF9800"],
            [1, 2, "#00bcd4"],
            [1, 1, "#4caf50"],
            [2, 1, "#089981"],
            [3, 1, "#2962FF"],
            [4, 1, "#9c27b0"],
            [8, 1, "#F23645"]
          ];
          const arcFracs = [
            [0.25, "#FF9800"],
            [0.382, "#00bcd4"],
            [0.5, "#4caf50"],
            [0.618, "#089981"],
            [1, "#808080"]
          ];
          ctx.save();
          ctx.strokeStyle = shape.color || "#787b86";
          ctx.lineWidth = 1.2;
          ctx.strokeRect(x, y, w, h);
          for (const [f, fc] of arcFracs) {
            ctx.strokeStyle = fc;
            ctx.globalAlpha = 0.65;
            ctx.beginPath();
            ctx.ellipse(x, y + h, w * f, h * f, 0, -Math.PI / 2, 0);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(x + w * f, y);
            ctx.lineTo(x + w * f, y + h);
            ctx.moveTo(x, y + h * f);
            ctx.lineTo(x + w, y + h * f);
            ctx.stroke();
          }
          for (const [rx, ry, fc] of fanRatios) {
            ctx.strokeStyle = fc;
            ctx.globalAlpha = 0.8;
            ctx.beginPath();
            ctx.moveTo(x, y + h);
            if (rx >= ry) ctx.lineTo(x + w, y + h - h * ry / rx);
            else ctx.lineTo(x + w * rx / ry, y);
            ctx.stroke();
          }
          ctx.restore();
          break;
        }
        case "sineline": {
          const period = Math.max(Math.abs(b.x - a.x) * 2, 24);
          const amp = (b.y - a.y) / 2;
          const midY = (a.y + b.y) / 2;
          ctx.beginPath();
          for (let sx = 0; sx <= chartRect.width; sx += 3) {
            const phase = (sx - a.x) / period * Math.PI * 2 - Math.PI / 2;
            const sy = midY - amp * Math.sin(phase);
            if (sx === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          }
          ctx.stroke();
          break;
        }
        case "fibext": {
          const c = pts[2] || b;
          const lvls = getShapeLevels(shape);
          const x1 = Math.min(a.x, b.x, c.x), x2 = Math.max(a.x, b.x, c.x, c.x + 120);
          const span = b.y - a.y;
          ctx.font = "11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
          for (const { l, color: lc } of lvls) {
            const y = c.y + l * span;
            ctx.strokeStyle = lc || col;
            ctx.fillStyle = lc || col;
            ctx.beginPath();
            ctx.moveTo(c.x, y);
            ctx.lineTo(x2, y);
            ctx.stroke();
            ctx.fillText(String(l), c.x + 4, y - 3);
          }
          ctx.strokeStyle = col;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineTo(c.x, c.y);
          ctx.stroke();
          break;
        }
        case "fibtime": {
          const dx = b.x - a.x;
          const fibs = [0, 1, 2, 3, 5, 8, 13, 21];
          ctx.font = "11px sans-serif";
          for (const f of fibs) {
            const fx = a.x + dx * f;
            ctx.beginPath();
            ctx.moveTo(fx, 0);
            ctx.lineTo(fx, chartRect.height);
            ctx.stroke();
            ctx.fillText(String(f), fx + 3, 16);
          }
          break;
        }
        case "cyclic": {
          const step = Math.max(10, Math.abs(b.x - a.x));
          for (let cx = a.x; cx < chartRect.width; cx += step) {
            ctx.beginPath();
            ctx.moveTo(cx, 0);
            ctx.lineTo(cx, chartRect.height);
            ctx.stroke();
          }
          break;
        }
        case "gannbox": {
          const x1 = a.x, x2 = b.x;
          const yStart = shape.gannReverse ? b.y : a.y;
          const yEnd = shape.gannReverse ? a.y : b.y;
          const defLvls = [0, 0.25, 0.382, 0.5, 0.618, 0.75, 1];
          const pLvls = (shape.gannPriceLevels || defLvls).slice().sort((m, n) => m - n);
          const tLvls = (shape.gannTimeLevels || defLvls).slice().sort((m, n) => m - n);
          const oneCol = shape.gannOneColorVal || col;
          const pBgOp = shape.gannPriceBgOpacity ?? 0.12;
          const tBgOp = shape.gannTimeBgOpacity ?? 0.12;
          const stripRgbaAlpha = (c) => typeof c === "string" ? c.replace(/^rgba\(\s*(\d+\s*,\s*\d+\s*,\s*\d+)\s*,[^)]+\)$/i, "rgb($1)") : c;
          if (shape.gannPriceBg !== false && pBgOp > 0 && pLvls.length >= 2) {
            for (let i = 0; i < pLvls.length - 1; i++) {
              const l0 = pLvls[i], l1 = pLvls[i + 1];
              const py0 = yStart + l0 * (yEnd - yStart);
              const py1 = yStart + l1 * (yEnd - yStart);
              const lc = shape.gannOneColor ? oneCol : shape.gannPriceColors && (shape.gannPriceColors[String(l1)] || shape.gannPriceColors[String(l0)]) || col;
              ctx.fillStyle = stripRgbaAlpha(lc);
              ctx.globalAlpha = pBgOp;
              ctx.fillRect(Math.min(x1, x2), Math.min(py0, py1), Math.abs(x2 - x1), Math.abs(py1 - py0));
            }
          }
          if (shape.gannTimeBg && tBgOp > 0 && tLvls.length >= 2) {
            for (let i = 0; i < tLvls.length - 1; i++) {
              const l0 = tLvls[i], l1 = tLvls[i + 1];
              const px0 = x1 + l0 * (x2 - x1);
              const px1 = x1 + l1 * (x2 - x1);
              const lc = shape.gannOneColor ? oneCol : shape.gannTimeColors && (shape.gannTimeColors[String(l1)] || shape.gannTimeColors[String(l0)]) || col;
              ctx.fillStyle = stripRgbaAlpha(lc);
              ctx.globalAlpha = tBgOp;
              ctx.fillRect(Math.min(px0, px1), Math.min(yStart, yEnd), Math.abs(px1 - px0), Math.abs(yEnd - yStart));
            }
          }
          ctx.globalAlpha = lineOp;
          ctx.font = `11px ${UI_FONT_STACK}`;
          const xMin = Math.min(x1, x2), xMax = Math.max(x1, x2);
          const yMin = Math.min(yStart, yEnd), yMax = Math.max(yStart, yEnd);
          for (const l of pLvls) {
            const gy = yStart + l * (yEnd - yStart);
            const lc = shape.gannOneColor ? oneCol : shape.gannPriceColors && shape.gannPriceColors[String(l)] || col;
            ctx.strokeStyle = lc;
            ctx.fillStyle = lc;
            ctx.beginPath();
            ctx.moveTo(xMin, gy);
            ctx.lineTo(xMax, gy);
            ctx.stroke();
            if (shape.gannLeftLabels) {
              ctx.textAlign = "right";
              ctx.fillText(String(l), xMin - 6, gy + 4);
            }
            if (shape.gannRightLabels !== false) {
              ctx.textAlign = "left";
              ctx.fillText(String(l), xMax + 6, gy + 4);
            }
          }
          for (const l of tLvls) {
            const gx = x1 + l * (x2 - x1);
            const lc = shape.gannOneColor ? oneCol : shape.gannTimeColors && shape.gannTimeColors[String(l)] || col;
            ctx.strokeStyle = lc;
            ctx.fillStyle = lc;
            ctx.beginPath();
            ctx.moveTo(gx, yMin);
            ctx.lineTo(gx, yMax);
            ctx.stroke();
            ctx.textAlign = "center";
            if (shape.gannTopLabels) ctx.fillText(String(l), gx, yMin - 6);
            if (shape.gannBottomLabels !== false) ctx.fillText(String(l), gx, yMax + 14);
          }
          ctx.textAlign = "start";
          if (shape.gannAngles !== false) {
            ctx.strokeStyle = shape.gannOneColor ? oneCol : shape.gannAnglesColor || col;
            ctx.beginPath();
            ctx.moveTo(x1, yStart);
            ctx.lineTo(x2, yEnd);
            ctx.moveTo(x1, yEnd);
            ctx.lineTo(x2, yStart);
            ctx.stroke();
          }
          break;
        }
        case "gannfan": {
          const dx = b.x - a.x, dy = b.y - a.y;
          const k = 4e3 / (Math.hypot(dx, dy) || 1);
          const rays = getShapeLevels(shape).map((o) => ({ r: o.l, label: gannRatioLabel(o.l), color: o.color }));
          const ptsEnd = rays.map((ray) => ({
            ...ray,
            ex: a.x + dx * k,
            ey: a.y + dy * ray.r * k
          }));
          if (ptsEnd.length > 1 && shape.showFill !== false && fillOp > 0) {
            ctx.save();
            ctx.fillStyle = fillCol;
            ctx.globalAlpha = fillOp;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(ptsEnd[0].ex, ptsEnd[0].ey);
            ctx.lineTo(ptsEnd[ptsEnd.length - 1].ex, ptsEnd[ptsEnd.length - 1].ey);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
          ctx.save();
          ctx.font = "11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
          ctx.textAlign = "left";
          ctx.textBaseline = "bottom";
          ctx.strokeStyle = col;
          ctx.fillStyle = col;
          for (const ray of ptsEnd) {
            ctx.strokeStyle = ray.color || col;
            ctx.fillStyle = ray.color || col;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(ray.ex, ray.ey);
            ctx.stroke();
            const lx = a.x + dx * 0.55;
            const ly = a.y + dy * ray.r * 0.55;
            if (Number.isFinite(lx) && Number.isFinite(ly)) {
              ctx.fillText(ray.label, lx + 4, ly - 3);
            }
          }
          ctx.restore();
          break;
        }
        case "arrowup":
        case "arrowdown": {
          const up = shape.tool === "arrowup";
          ctx.fillStyle = up ? "#089981" : "#f23645";
          ctx.beginPath();
          if (up) {
            ctx.moveTo(a.x, a.y - 10);
            ctx.lineTo(a.x - 7, a.y + 4);
            ctx.lineTo(a.x - 2, a.y + 4);
            ctx.lineTo(a.x - 2, a.y + 12);
            ctx.lineTo(a.x + 2, a.y + 12);
            ctx.lineTo(a.x + 2, a.y + 4);
            ctx.lineTo(a.x + 7, a.y + 4);
          } else {
            ctx.moveTo(a.x, a.y + 10);
            ctx.lineTo(a.x - 7, a.y - 4);
            ctx.lineTo(a.x - 2, a.y - 4);
            ctx.lineTo(a.x - 2, a.y - 12);
            ctx.lineTo(a.x + 2, a.y - 12);
            ctx.lineTo(a.x + 2, a.y - 4);
            ctx.lineTo(a.x + 7, a.y - 4);
          }
          ctx.closePath();
          ctx.fill();
          break;
        }
        case "pricelabel": {
          const txt = formatAnnotationPrice(shape.pts[0]?.price);
          const fSize = shape.fontSize || 14;
          ctx.save();
          ctx.font = `700 ${fSize}px ${ANNOTATION_TEXT_FONT}`;
          const padX = 12;
          const padY = 6;
          const bw = Math.max(54, Math.ceil(ctx.measureText(txt).width) + padX * 2);
          const bh = fSize + padY * 2;
          const bx = a.x + 14;
          const by = a.y - bh - 12;
          const bg = shape.fillColor || col || "#2962ff";
          ctx.fillStyle = bg;
          ctx.globalAlpha = shape.fillOpacity ?? 1;
          const r = 5;
          ctx.beginPath();
          ctx.moveTo(bx + r, by);
          ctx.lineTo(bx + bw - r, by);
          ctx.arcTo(bx + bw, by, bx + bw, by + r, r);
          ctx.lineTo(bx + bw, by + bh - r);
          ctx.arcTo(bx + bw, by + bh, bx + bw - r, by + bh, r);
          ctx.lineTo(bx + 18, by + bh);
          ctx.lineTo(a.x, a.y);
          ctx.lineTo(bx + 3, by + bh - 2);
          ctx.arcTo(bx, by + bh, bx, by + bh - r, r);
          ctx.lineTo(bx, by + r);
          ctx.arcTo(bx, by, bx + r, by, r);
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.fillStyle = shape.textColor || "#ffffff";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(txt, bx + bw / 2, by + bh / 2 + 0.5);
          ctx.restore();
          shape._hitRects = [
            { x: bx, y: by, w: bw, h: bh },
            { x: a.x - 6, y: a.y - 6, w: 12, h: 12 }
          ];
          break;
        }
        case "callout": {
          const bPt = shape.pts.length >= 2 ? b : { x: a.x + 88, y: a.y - 46 };
          const info = measureAnnotationText(shape, 14, "#ffffff", "Add text");
          const padX = 12;
          const padY = 8;
          const rw = Math.max(82, Math.ceil(info.textW) + padX * 2);
          const rh = Math.max(32, Math.ceil(info.textH) + padY * 2);
          const rx = bPt.x - rw / 2;
          const ry = bPt.y - rh / 2;
          const bg = shape.fillColor || col || "#0097a7";
          const bgOp = shape.fillOpacity ?? 0.7;
          const brdCol = shape.borderColor || col || "#0097a7";
          const lw = shape.lineWidth ?? 2;
          drawCalloutBubbleAndTail(rx, ry, rw, rh, 8, a.x, a.y, bg, bgOp, brdCol, lw);
          drawAnnotationLines(shape, info, rx + padX, ry + padY, rw - padX * 2, shape.textAlign || "left");
          shape._hitRects = [
            { x: rx, y: ry, w: rw, h: rh },
            { x: a.x - 8, y: a.y - 8, w: 16, h: 16 }
          ];
          shape._textEditRect = {
            x: rx + padX,
            y: ry + padY,
            w: rw - padX * 2,
            h: rh - padY * 2,
            align: shape.textAlign || "left",
            font: info.font,
            fSize: info.fSize,
            lh: info.lh,
            color: info.textColor
          };
          break;
        }
        case "textnote": {
          const info = measureAnnotationText(shape, 14, "#131722", "Add text");
          const padX = 10;
          const padY = 7;
          const rw = Math.max(76, Math.ceil(info.textW) + padX * 2);
          const rh = Math.max(30, Math.ceil(info.textH) + padY * 2);
          const rx = b.x - 4;
          const ry = b.y - rh / 2;
          ctx.save();
          ctx.strokeStyle = col || "#787b86";
          ctx.lineWidth = shape.lineWidth || 1;
          setLineDash(shape.lineStyle || "solid");
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          ctx.setLineDash([]);
          if (shape.drawBackground !== false) {
            ctx.shadowColor = "rgba(0, 0, 0, 0.22)";
            ctx.shadowBlur = 8;
            ctx.shadowOffsetY = 2;
            ctx.fillStyle = shape.fillColor || "#ffffff";
            ctx.globalAlpha = shape.fillOpacity ?? 1;
            ctx.beginPath();
            ctx.roundRect(rx, ry, rw, rh, 6);
            ctx.fill();
            ctx.shadowColor = "transparent";
          }
          if (shape.drawBorder || isSelected || shape._editingText) {
            ctx.globalAlpha = 1;
            ctx.strokeStyle = isSelected || shape._editingText ? "#2962ff" : shape.borderColor || "#ebebeb";
            ctx.lineWidth = isSelected || shape._editingText ? 1.5 : 1;
            ctx.beginPath();
            ctx.roundRect(rx, ry, rw, rh, 6);
            ctx.stroke();
          }
          ctx.restore();
          drawAnnotationLines(shape, info, rx + padX, ry + padY, rw - padX * 2, shape.textAlign || "left");
          shape._hitRects = [{ x: rx, y: ry, w: rw, h: rh }];
          shape._textEditRect = {
            x: rx + padX,
            y: ry + padY,
            w: rw - padX * 2,
            h: rh - padY * 2,
            align: shape.textAlign || "left",
            font: info.font,
            fSize: info.fSize,
            lh: info.lh,
            color: info.textColor
          };
          break;
        }
        case "pricenote": {
          const priceTxt = formatAnnotationPrice(shape.pts[0]?.price ?? shape.pts[1]?.price);
          const pSize = 12;
          ctx.save();
          ctx.strokeStyle = col || "#2962ff";
          ctx.lineWidth = shape.lineWidth || 1;
          setLineDash(shape.lineStyle || "solid");
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.font = `700 ${pSize}px ${ANNOTATION_TEXT_FONT}`;
          const bw = Math.max(54, Math.ceil(ctx.measureText(priceTxt).width) + 18);
          const bh = 24;
          const bx = b.x - 4;
          const by = b.y - bh / 2;
          ctx.fillStyle = shape.priceLabelBackgroundColor || shape.fillColor || col || "#2962ff";
          ctx.beginPath();
          ctx.roundRect(bx, by, bw, bh, 5);
          ctx.fill();
          ctx.fillStyle = shape.priceLabelTextColor || "#ffffff";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(priceTxt, bx + bw / 2, by + bh / 2 + 0.5);
          ctx.restore();
          const rects = [{ x: bx, y: by, w: bw, h: bh }];
          if (shape.text || shape._editingText) {
            const info = measureAnnotationText(shape, 13, shape.textColor || col || "#2962ff", "Add text");
            const tx = bx + 2;
            const ty = by - info.textH - 6;
            drawAnnotationLines(shape, info, tx, ty, Math.max(bw, info.textW), "left");
            rects.push({ x: tx - 4, y: ty - 4, w: Math.max(bw, info.textW) + 8, h: info.textH + 8 });
            shape._textEditRect = {
              x: tx,
              y: ty,
              w: Math.max(90, info.textW + 12),
              h: info.textH,
              align: "left",
              font: info.font,
              fSize: info.fSize,
              lh: info.lh,
              color: info.textColor
            };
          } else {
            shape._textEditRect = {
              x: bx + 2,
              y: by - 22,
              w: Math.max(90, bw),
              h: 18,
              align: "left",
              font: `13px ${ANNOTATION_TEXT_FONT}`,
              fSize: 13,
              lh: 17,
              color: shape.textColor || col || "#2962ff"
            };
          }
          shape._hitRects = rects;
          break;
        }
        case "note": {
          const pinCol = shape.color || "#2962ff";
          ctx.save();
          ctx.fillStyle = pinCol;
          ctx.beginPath();
          ctx.arc(a.x, a.y - 16, 8, Math.PI * 0.85, Math.PI * 0.15, false);
          ctx.quadraticCurveTo(a.x + 8, a.y - 10, a.x, a.y - 3);
          ctx.quadraticCurveTo(a.x - 8, a.y - 10, a.x - 8 * Math.cos(Math.PI * 0.15), a.y - 16 + 8 * Math.sin(Math.PI * 0.15));
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.arc(a.x, a.y - 16, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.restore();
          const rects = [{ x: a.x - 10, y: a.y - 26, w: 20, h: 28 }];
          const showCard = isSelected || isHovered || shape._editingText || !!shape.text;
          if (showCard) {
            const info = measureAnnotationText(shape, 14, "#131722", "Add text");
            const padX = 12;
            const padY = 8;
            const cw = Math.max(120, Math.ceil(info.textW) + padX * 2);
            const ch = Math.max(34, Math.ceil(info.textH) + padY * 2);
            const cx = a.x - cw / 2;
            const cy = a.y - 36 - ch;
            ctx.save();
            ctx.shadowColor = "rgba(0, 0, 0, 0.24)";
            ctx.shadowBlur = 10;
            ctx.shadowOffsetY = 2;
            ctx.fillStyle = shape.fillColor || "#ffffff";
            ctx.globalAlpha = shape.fillOpacity ?? 1;
            const r = 6;
            ctx.beginPath();
            ctx.moveTo(cx + r, cy);
            ctx.lineTo(cx + cw - r, cy);
            ctx.arcTo(cx + cw, cy, cx + cw, cy + r, r);
            ctx.lineTo(cx + cw, cy + ch - r);
            ctx.arcTo(cx + cw, cy + ch, cx + cw - r, cy + ch, r);
            ctx.lineTo(a.x + 6, cy + ch);
            ctx.lineTo(a.x, cy + ch + 6);
            ctx.lineTo(a.x - 6, cy + ch);
            ctx.lineTo(cx + r, cy + ch);
            ctx.arcTo(cx, cy + ch, cx, cy + ch - r, r);
            ctx.lineTo(cx, cy + r);
            ctx.arcTo(cx, cy, cx + r, cy, r);
            ctx.closePath();
            ctx.fill();
            ctx.shadowColor = "transparent";
            ctx.globalAlpha = 1;
            if (shape.drawBorder || isSelected || shape._editingText) {
              ctx.strokeStyle = isSelected || shape._editingText ? "#2962ff" : shape.borderColor || "#ebebeb";
              ctx.lineWidth = isSelected || shape._editingText ? 1.5 : 1;
              ctx.stroke();
            }
            ctx.restore();
            drawAnnotationLines(shape, info, cx + padX, cy + padY, cw - padX * 2, shape.textAlign || "left");
            rects.push({ x: cx, y: cy, w: cw, h: ch + 6 });
            shape._textEditRect = {
              x: cx + padX,
              y: cy + padY,
              w: cw - padX * 2,
              h: ch - padY * 2,
              align: shape.textAlign || "left",
              font: info.font,
              fSize: info.fSize,
              lh: info.lh,
              color: info.textColor
            };
          }
          shape._hitRects = rects;
          break;
        }
        case "comment": {
          const info = measureAnnotationText(shape, 15, "#ffffff", "Add text");
          const padX = 14;
          const padY = 9;
          const rw = Math.max(88, Math.ceil(info.textW) + padX * 2);
          const rh = Math.max(36, Math.ceil(info.textH) + padY * 2);
          const rx = a.x;
          const ry = a.y - rh;
          const rad = Math.min(18, Math.floor(rh / 2));
          ctx.save();
          ctx.fillStyle = shape.fillColor || col || "#2962ff";
          ctx.globalAlpha = shape.fillOpacity ?? 1;
          ctx.beginPath();
          ctx.roundRect(rx, ry, rw, rh, [rad, rad, rad, 2]);
          ctx.fill();
          if (isSelected || shape._editingText) {
            ctx.globalAlpha = 1;
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
          ctx.restore();
          drawAnnotationLines(shape, info, rx + padX, ry + padY, rw - padX * 2, shape.textAlign || "left");
          shape._hitRects = [{ x: rx, y: ry, w: rw, h: rh }];
          shape._textEditRect = {
            x: rx + padX,
            y: ry + padY,
            w: rw - padX * 2,
            h: rh - padY * 2,
            align: shape.textAlign || "left",
            font: info.font,
            fSize: info.fSize,
            lh: info.lh,
            color: info.textColor
          };
          break;
        }
        case "signpost": {
          const info = measureAnnotationText(shape, 13, "#131722", "Add text");
          const padX = 12;
          const padY = 7;
          const rw = Math.max(82, Math.ceil(info.textW) + padX * 2);
          const rh = Math.max(28, Math.ceil(info.textH) + padY * 2);
          const stemH = shape.stemHeight || 64;
          const rx = a.x - rw / 2;
          const ry = a.y - stemH - rh;
          ctx.save();
          ctx.strokeStyle = "#787b86";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(a.x, ry + rh);
          ctx.stroke();
          ctx.shadowColor = "rgba(0, 0, 0, 0.22)";
          ctx.shadowBlur = 8;
          ctx.shadowOffsetY = 2;
          ctx.fillStyle = shape.fillColor || "#ffffff";
          ctx.beginPath();
          ctx.roundRect(rx, ry, rw, rh, 6);
          ctx.fill();
          ctx.shadowColor = "transparent";
          if (isSelected || shape._editingText) {
            ctx.strokeStyle = "#2962ff";
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
          ctx.fillStyle = "#b2b5be";
          ctx.strokeStyle = col || "#2962ff";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(a.x - 5, ry - 5, 10, 10, 2.5);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
          drawAnnotationLines(shape, info, rx + padX, ry + padY, rw - padX * 2, shape.textAlign || "left");
          shape._hitRects = [
            { x: rx, y: ry - 6, w: rw, h: rh + 6 },
            { x: a.x - 6, y: ry + rh, w: 12, h: stemH }
          ];
          shape._textEditRect = {
            x: rx + padX,
            y: ry + padY,
            w: rw - padX * 2,
            h: rh - padY * 2,
            align: shape.textAlign || "left",
            font: info.font,
            fSize: info.fSize,
            lh: info.lh,
            color: info.textColor
          };
          break;
        }
        case "flag": {
          const flagCol = col || "#2962ff";
          ctx.save();
          ctx.strokeStyle = "#787b86";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y - 4);
          ctx.lineTo(a.x, a.y - 26);
          ctx.stroke();
          ctx.fillStyle = flagCol;
          ctx.beginPath();
          ctx.moveTo(a.x + 1, a.y - 25);
          ctx.lineTo(a.x + 18, a.y - 25);
          ctx.lineTo(a.x + 14, a.y - 19.5);
          ctx.lineTo(a.x + 18, a.y - 14);
          ctx.lineTo(a.x + 1, a.y - 14);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          shape._hitRects = [{ x: a.x - 6, y: a.y - 28, w: 28, h: 32 }];
          break;
        }
        case "table": {
          const rows = Math.max(1, shape.rowsCount || (Array.isArray(shape.cells) ? shape.cells.length : 3));
          const cols = Math.max(1, shape.colsCount || (Array.isArray(shape.cells?.[0]) ? shape.cells[0].length : 3));
          if (!Array.isArray(shape.cells)) shape.cells = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ""));
          while (shape.cells.length < rows) shape.cells.push(Array.from({ length: cols }, () => ""));
          for (let r = 0; r < rows; r++) {
            if (!Array.isArray(shape.cells[r])) shape.cells[r] = [];
            while (shape.cells[r].length < cols) shape.cells[r].push("");
          }
          const fSize = shape.fontSize || 14;
          const lh = Math.ceil(fSize * 1.35);
          const font = `${shape.italicText ? "italic " : ""}${shape.boldText ? "bold " : ""}${fSize}px ${ANNOTATION_TEXT_FONT}`;
          const colWidths = Array.from({ length: cols }, (_, c) => Math.max(36, shape.columnWidths && shape.columnWidths[c] || 96));
          const padX = 8;
          const padY = 6;
          const rowHeights = Array.from({ length: rows }, (_, r) => {
            let maxLines = 1;
            for (let c = 0; c < cols; c++) {
              const val = String(shape.cells[r][c] || "");
              if (val) maxLines = Math.max(maxLines, val.split("\n").length);
            }
            const minH = maxLines * lh + padY * 2;
            return Math.max(minH, shape.rowHeights && shape.rowHeights[r] || 28);
          });
          const totalW = colWidths.reduce((s, w) => s + w, 0);
          const totalH = rowHeights.reduce((s, h) => s + h, 0);
          const x0 = a.x;
          const y0 = a.y;
          ctx.save();
          ctx.fillStyle = shape.fillColor || "#ffffff";
          ctx.globalAlpha = shape.fillOpacity ?? 1;
          ctx.fillRect(x0, y0, totalW, totalH);
          ctx.globalAlpha = 1;
          ctx.strokeStyle = shape.borderColor || shape.color || "#dbdbdb";
          ctx.lineWidth = 1;
          ctx.strokeRect(x0, y0, totalW, totalH);
          let curX = x0;
          const colXs = [x0];
          for (let c = 0; c < cols - 1; c++) {
            curX += colWidths[c];
            colXs.push(curX);
            ctx.beginPath();
            ctx.moveTo(curX, y0);
            ctx.lineTo(curX, y0 + totalH);
            ctx.stroke();
          }
          let curY = y0;
          const rowYs = [y0];
          for (let r = 0; r < rows - 1; r++) {
            curY += rowHeights[r];
            rowYs.push(curY);
            ctx.beginPath();
            ctx.moveTo(x0, curY);
            ctx.lineTo(x0 + totalW, curY);
            ctx.stroke();
          }
          const cellRects = [];
          ctx.font = font;
          ctx.fillStyle = shape.textColor || "#131722";
          ctx.textBaseline = "top";
          const align = shape.horzAlign || shape.textAlign || "left";
          ctx.textAlign = align;
          for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
              const cx = colXs[c];
              const cy = rowYs[r];
              const cw = colWidths[c];
              const ch = rowHeights[r];
              cellRects.push({ r, c, x: cx, y: cy, w: cw, h: ch });
              const isEditingCell = shape._editingText && shape._activeCell && shape._activeCell.r === r && shape._activeCell.c === c;
              if (!isEditingCell) {
                const val = String(shape.cells[r][c] || "");
                if (val) {
                  const lines = val.split("\n");
                  const tx = align === "center" ? cx + cw / 2 : align === "right" ? cx + cw - padX : cx + padX;
                  for (let li = 0; li < lines.length; li++) {
                    ctx.fillText(lines[li], tx, cy + padY + li * lh, cw - padX * 2);
                  }
                }
              }
            }
          }
          if (isSelected && shape._activeCell) {
            const ac = cellRects.find((cr) => cr.r === shape._activeCell.r && cr.c === shape._activeCell.c);
            if (ac) {
              ctx.strokeStyle = "#2962ff";
              ctx.lineWidth = 2;
              ctx.strokeRect(ac.x + 1, ac.y + 1, ac.w - 2, ac.h - 2);
            }
          }
          ctx.restore();
          shape._tableCells = cellRects;
          shape._tableBounds = { x: x0, y: y0, w: totalW, h: totalH, colWidths, rowHeights };
          shape._tableHandles = [
            { key: "nw", x: x0, y: y0 },
            { key: "ne", x: x0 + totalW, y: y0 },
            { key: "sw", x: x0, y: y0 + totalH },
            { key: "se", x: x0 + totalW, y: y0 + totalH }
          ];
          shape._hitRects = [{ x: x0, y: y0, w: totalW, h: totalH }];
          break;
        }
        case "highlighter":
          ctx.lineWidth = Math.max(12, (shape.lineWidth || 2) * 5);
          ctx.globalAlpha = 0.28;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
          ctx.stroke();
          break;
        case "fibtimeext": {
          const c = pts[2] || b;
          const dx = b.x - a.x;
          const lvls = getShapeLevels(shape).map((o) => [o.l, o.color || col]);
          ctx.save();
          ctx.strokeStyle = "#808080";
          setLineDash("dash");
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          ctx.restore();
          ctx.font = "11px sans-serif";
          for (const [l, lc] of lvls) {
            const tx = c.x + dx * l;
            ctx.strokeStyle = lc;
            ctx.fillStyle = lc;
            ctx.beginPath();
            ctx.moveTo(tx, 0);
            ctx.lineTo(tx, chartRect.height);
            ctx.stroke();
            ctx.fillText(String(l), tx + 4, 24);
          }
          break;
        }
        case "fibspiral": {
          const baseR = Math.max(8, Math.hypot(b.x - a.x, b.y - a.y));
          const baseAng = Math.atan2(b.y - a.y, b.x - a.x);
          const phi = 1.61803398875;
          const bCoef = Math.log(phi) / (Math.PI / 2);
          ctx.beginPath();
          for (let i = 0; i <= 140; i++) {
            const theta = i / 140 * Math.PI * 3.5;
            const r = baseR / phi * Math.exp(bCoef * theta);
            if (r > 2400) break;
            const px = a.x + r * Math.cos(baseAng + theta);
            const py = a.y + r * Math.sin(baseAng + theta);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
          break;
        }
        case "fibwedge": {
          const c = pts[2] || { x: b.x, y: a.y + 60 };
          const ang1 = Math.atan2(b.y - a.y, b.x - a.x);
          const ang2 = Math.atan2(c.y - a.y, c.x - a.x);
          const r = Math.max(20, Math.hypot(b.x - a.x, b.y - a.y), Math.hypot(c.x - a.x, c.y - a.y));
          const sweep = Math.atan2(Math.sin(ang2 - ang1), Math.cos(ang2 - ang1));
          const ccw = sweep < 0;
          ctx.save();
          ctx.fillStyle = fillCol || "#2962ff";
          ctx.globalAlpha = 0.1;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.arc(a.x, a.y, r, ang1, ang2, ccw);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          const e1 = { x: a.x + Math.cos(ang1) * r, y: a.y + Math.sin(ang1) * r };
          const e2 = { x: a.x + Math.cos(ang2) * r, y: a.y + Math.sin(ang2) * r };
          ctx.beginPath();
          ctx.moveTo(e1.x, e1.y);
          ctx.lineTo(a.x, a.y);
          ctx.lineTo(e2.x, e2.y);
          ctx.stroke();
          const wLvls = getShapeLevels(shape);
          ctx.font = "11px sans-serif";
          for (const { l, color: lc } of wLvls) {
            ctx.strokeStyle = lc || col;
            ctx.fillStyle = lc || col;
            ctx.beginPath();
            ctx.arc(a.x, a.y, r * l, ang1, ang2, ccw);
            ctx.stroke();
            const midA = ang1 + sweep * 0.5;
            ctx.fillText(String(l), a.x + Math.cos(midA) * r * l + 3, a.y + Math.sin(midA) * r * l);
          }
          break;
        }
        case "sector": {
          shape._sectorHandles = null;
          if (!pts[2]) {
            const r2 = Math.max(4, Math.hypot(b.x - a.x, b.y - a.y));
            ctx.save();
            ctx.strokeStyle = shape.color || "#787b86";
            ctx.lineWidth = shape.lineWidth || 1.5;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
            ctx.setLineDash([4, 4]);
            ctx.globalAlpha = 0.35;
            ctx.beginPath();
            ctx.arc(a.x, a.y, r2, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
            break;
          }
          const c = pts[2];
          const r = Math.max(12, Math.hypot(b.x - a.x, b.y - a.y));
          const ang1 = Math.atan2(b.y - a.y, b.x - a.x);
          const ang2 = Math.atan2(c.y - a.y, c.x - a.x);
          const sweep = Math.atan2(Math.sin(ang2 - ang1), Math.cos(ang2 - ang1));
          const ccw = sweep < 0;
          const cArc = { x: a.x + Math.cos(ang2) * r, y: a.y + Math.sin(ang2) * r };
          shape._sectorHandles = [a, b, cArc];
          const buildSectorPath = () => {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.arc(a.x, a.y, r, ang1, ang2, ccw);
            ctx.closePath();
          };
          if (shape.showFill !== false && fillOp > 0) {
            ctx.save();
            if (!shape.fillColor) {
              const grad = ctx.createLinearGradient(b.x, b.y, cArc.x, cArc.y);
              grad.addColorStop(0, "rgba(41, 98, 255, 0.35)");
              grad.addColorStop(1, "rgba(156, 39, 176, 0.35)");
              ctx.fillStyle = grad;
            } else {
              ctx.fillStyle = fillCol;
              ctx.globalAlpha = fillOp;
            }
            buildSectorPath();
            ctx.fill();
            ctx.restore();
          }
          ctx.save();
          ctx.strokeStyle = shape.color || "#787b86";
          ctx.lineWidth = shape.lineWidth || 1.5;
          buildSectorPath();
          ctx.stroke();
          ctx.restore();
          break;
        }
        case "forecast": {
          const kappa = 0.5522847498;
          const cp1 = { x: a.x + (b.x - a.x) * kappa, y: a.y };
          const cp2 = { x: b.x, y: b.y + (a.y - b.y) * kappa };
          const lineCol = col || "#2962ff";
          const lw = shape.lineWidth || 2;
          ctx.save();
          ctx.strokeStyle = lineCol;
          ctx.lineWidth = lw;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, b.x, b.y);
          ctx.stroke();
          if (shape.showForecastArrow !== false) {
            let tx = b.x - cp2.x;
            let ty = b.y - cp2.y;
            if (Math.hypot(tx, ty) < 0.5) {
              tx = b.x - a.x;
              ty = b.y - a.y;
            }
            const len = Math.hypot(tx, ty);
            if (len >= 1) {
              const ang = Math.atan2(ty, tx);
              const headLen = Math.max(8, lw * 3.5);
              const spread = 0.42;
              ctx.fillStyle = lineCol;
              ctx.beginPath();
              ctx.moveTo(b.x, b.y);
              ctx.lineTo(b.x - headLen * Math.cos(ang - spread), b.y - headLen * Math.sin(ang - spread));
              ctx.lineTo(b.x - headLen * Math.cos(ang + spread), b.y - headLen * Math.sin(ang + spread));
              ctx.closePath();
              ctx.fill();
            }
          }
          const p0 = shape.pts[0]?.price;
          const p1 = shape.pts[1]?.price;
          const t0 = shape.pts[0]?.time;
          const t1 = shape.pts[1]?.time;
          const fmtDt = (sec) => {
            if (sec == null || !Number.isFinite(sec)) return "";
            const d = new Date(sec * 1e3);
            const pad = (n) => String(n).padStart(2, "0");
            return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
          };
          const fmtDur = (s0, s1) => {
            if (s0 == null || s1 == null) return "";
            const mins = Math.max(0, Math.round(Math.abs(s1 - s0) / 60));
            const days = Math.floor(mins / 1440);
            const hrs = Math.floor(mins % 1440 / 60);
            const rem = mins % 60;
            if (days > 0) return `${days}d ${hrs}h`;
            if (hrs > 0) return `${hrs}h ${rem}m`;
            return `${rem}m`;
          };
          const fmtP = (v) => v != null && Number.isFinite(v) ? v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : "0.00";
          const badgeBg = col || "#2962ff";
          const srcTextCol = shape.sourceTextColor || "#ffffff";
          const srcBgCol = shape.sourceBgColor || badgeBg;
          const srcBorderCol = shape.sourceBorderColor || srcBgCol;
          const tgtTextCol = shape.targetTextColor || "#ffffff";
          const tgtBgCol = shape.targetBgColor || badgeBg;
          const tgtBorderCol = shape.targetBorderColor || tgtBgCol;
          const sucTextCol = shape.successTextColor || "#ffffff";
          const sucBgCol = shape.successBgColor || "#089981";
          const failTextCol = shape.failureTextColor || "#ffffff";
          const failBgCol = shape.failureBgColor || "#f23645";
          const showChange = shape.showForecastChange !== false;
          const showDur = shape.showForecastDuration !== false;
          const showPrice = shape.showForecastPrice !== false;
          const showTime = shape.showForecastTime !== false;
          const showStatus = shape.showForecastStatus !== false;
          const sLine1 = showPrice ? fmtP(p0) : "";
          const sLine2 = showTime ? fmtDt(t0) : "";
          const sLines = [sLine1, sLine2].filter(Boolean);
          if (sLines.length > 0) {
            ctx.font = "600 11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
            const sw1 = sLine1 ? ctx.measureText(sLine1).width : 0;
            ctx.font = "500 10px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
            const sw2 = sLine2 ? ctx.measureText(sLine2).width : 0;
            const sw = Math.max(sw1, sw2) + 14;
            const sh = sLines.length === 2 ? 32 : 20;
            const sx0 = a.x - 6;
            const sy0 = a.y - sh - 10;
            ctx.fillStyle = srcBgCol;
            ctx.beginPath();
            ctx.roundRect(sx0, sy0, sw, sh, 4);
            ctx.fill();
            if (srcBorderCol && srcBorderCol !== srcBgCol) {
              ctx.strokeStyle = srcBorderCol;
              ctx.lineWidth = 1;
              ctx.stroke();
            }
            ctx.fillStyle = srcTextCol;
            if (sLine1 && sLine2) {
              ctx.font = "600 11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
              ctx.fillText(sLine1, sx0 + 7, sy0 + 13);
              ctx.font = "500 10px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
              ctx.fillText(sLine2, sx0 + 7, sy0 + 26);
            } else {
              ctx.font = sLine1 ? "600 11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif" : "500 10px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
              ctx.fillText(sLines[0], sx0 + 7, sy0 + 13.5);
            }
          }
          const diff = p0 != null && p1 != null ? p1 - p0 : 0;
          const pct = p0 ? diff / p0 * 100 : 0;
          const dur = fmtDur(t0, t1);
          const changeStr = showChange ? `${diff >= 0 ? "+" : ""}${diff.toFixed(2)} (${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%)` : "";
          const durStr = showDur && dur ? changeStr ? `in ${dur}` : dur : "";
          const tLine1 = [changeStr, durStr].filter(Boolean).join(" ");
          const tLine2 = [showPrice ? fmtP(p1) : "", showTime && t1 != null ? fmtDt(t1) : ""].filter(Boolean).join("  ");
          const tLines = [tLine1, tLine2].filter(Boolean);
          ctx.font = "600 11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
          const w1 = tLine1 ? ctx.measureText(tLine1).width : 0;
          ctx.font = "500 10px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
          const w2 = tLine2 ? ctx.measureText(tLine2).width : 0;
          let tw = tLines.length > 0 ? Math.max(w1, w2) + 16 : 0;
          const th = tLines.length === 2 ? 34 : tLines.length === 1 ? 20 : 0;
          const ty0 = b.y + 10;
          if (tLines.length > 0) {
            const tx0 = b.x - tw / 2;
            ctx.fillStyle = tgtBgCol;
            ctx.beginPath();
            ctx.roundRect(tx0, ty0, tw, th, 4);
            ctx.fill();
            if (tgtBorderCol && tgtBorderCol !== tgtBgCol) {
              ctx.strokeStyle = tgtBorderCol;
              ctx.lineWidth = 1;
              ctx.stroke();
            }
            ctx.fillStyle = tgtTextCol;
            if (tLine1 && tLine2) {
              ctx.font = "600 11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
              ctx.fillText(tLine1, tx0 + 8, ty0 + 14);
              ctx.font = "500 10px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
              ctx.fillText(tLine2, tx0 + 8, ty0 + 28);
            } else {
              ctx.font = tLine1 ? "600 11px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif" : "500 10px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
              ctx.fillText(tLines[0], tx0 + 8, ty0 + 14);
            }
          }
          if (showStatus) {
            let statusText = "IN PROGRESS";
            let statusCol = "#787b86";
            let statusTxtCol = "#ffffff";
            const tv = frameTv || tvChart();
            if (tv && p0 != null && p1 != null && Number.isFinite(a.x) && Number.isFinite(b.x)) {
              const i0 = Math.round(tv.ts.coordinateToFloatIndex(a.x));
              const i1 = Math.round(tv.ts.coordinateToFloatIndex(b.x));
              const bars = tv.series.bars();
              const lastIdx = bars.lastIndex();
              const loIdx = Math.min(i0, i1);
              const hiIdx = Math.max(i0, i1);
              const bullish = p1 >= p0;
              let hitTarget = false;
              if (Number.isFinite(loIdx) && Number.isFinite(hiIdx) && Number.isFinite(lastIdx)) {
                const checkEnd = Math.min(hiIdx, lastIdx);
                for (let idx = loIdx + 1; idx <= checkEnd; idx++) {
                  const bar = bars.valueAt(idx);
                  if (!bar || typeof bar[2] !== "number" || typeof bar[3] !== "number") continue;
                  if (bullish ? bar[2] >= p1 : bar[3] <= p1) {
                    hitTarget = true;
                    break;
                  }
                }
                if (hitTarget) {
                  statusText = "SUCCESS";
                  statusCol = sucBgCol;
                  statusTxtCol = sucTextCol;
                } else if (lastIdx >= hiIdx) {
                  statusText = "FAILURE";
                  statusCol = failBgCol;
                  statusTxtCol = failTextCol;
                }
              }
            }
            ctx.font = "700 10px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif";
            const stW = ctx.measureText(statusText).width;
            const swBox = Math.max(tw, stW + 20);
            const sxBox = b.x - swBox / 2;
            const syBox = tLines.length > 0 ? ty0 + th + 3 : ty0;
            ctx.fillStyle = statusCol;
            ctx.beginPath();
            ctx.roundRect(sxBox, syBox, swBox, 18, 4);
            ctx.fill();
            ctx.fillStyle = statusTxtCol;
            ctx.fillText(statusText, sxBox + (swBox - stW) / 2, syBox + 12.5);
          }
          ctx.restore();
          break;
        }
        case "anchoredvp":
        case "frvp": {
          const tv = frameTv || tvChart();
          const isAnc = shape.tool === "anchoredvp";
          const x = isAnc ? a.x : Math.min(a.x, b.x);
          const w = isAnc ? Math.max(40, chartRect.width - a.x) : Math.max(12, Math.abs(b.x - a.x));
          const yTop = Math.min(a.y, b.y);
          const yBot = Math.max(a.y, b.y);
          let drawn = false;
          shape._vpBox = null;
          if (tv && Number.isFinite(a.x) && (isAnc || Number.isFinite(b.x))) {
            const i0 = Math.round(tv.ts.coordinateToFloatIndex(a.x));
            const bars = tv.series.bars();
            const i1 = isAnc ? bars.lastIndex() : Math.round(tv.ts.coordinateToFloatIndex(b.x));
            const sIdx = Math.min(i0, i1);
            const eIdx = Math.max(i0, i1);
            const rangeBars = [];
            let minP = Infinity;
            let maxP = -Infinity;
            for (let idx = sIdx; idx <= Math.min(eIdx, sIdx + 1500); idx++) {
              const bar = bars.valueAt(idx);
              if (!bar || typeof bar[2] !== "number" || typeof bar[3] !== "number") continue;
              if (bar[3] < minP) minP = bar[3];
              if (bar[2] > maxP) maxP = bar[2];
              rangeBars.push(bar);
            }
            if (rangeBars.length && maxP > minP) {
              const bins = 28;
              const upVol = new Array(bins).fill(0);
              const dnVol = new Array(bins).fill(0);
              const span = maxP - minP;
              for (const bar of rangeBars) {
                const mid = (bar[2] + bar[3]) / 2;
                const bi = Math.max(0, Math.min(bins - 1, Math.floor((mid - minP) / span * bins)));
                const vol = typeof bar[5] === "number" && bar[5] > 0 ? bar[5] : 1;
                if (bar[4] >= bar[1]) upVol[bi] += vol;
                else dnVol[bi] += vol;
              }
              let maxVol = 0;
              let pocIdx = 0;
              for (let i = 0; i < bins; i++) {
                const tot = upVol[i] + dnVol[i];
                if (tot > maxVol) {
                  maxVol = tot;
                  pocIdx = i;
                }
              }
              if (maxVol > 0) {
                const lastX = isAnc ? tv.ts.indexToCoordinate(i1) || chartRect.width : x + w;
                const profW = Math.max(30, Math.abs(lastX - x));
                const vpPct = Math.max(0.05, Math.min(1, (shape.vpWidth ?? 30) / 100));
                const maxBarW = profW * vpPct;
                const alignRight = (shape.vpPlacement || (isAnc ? "right" : "left")) === "right";
                const upCol = shape.vpUpColor || "#26c6da";
                const dnCol = shape.vpDownColor || "#ec407a";
                const vpOp = shape.vpOpacity ?? 0.65;
                const pTopY = tv.ps.priceToCoordinate(maxP, tv.fv);
                const pBotY = tv.ps.priceToCoordinate(minP, tv.fv);
                const rowH = Math.max(2, Math.abs(pBotY - pTopY) / bins);
                ctx.save();
                if (shape.showFill !== false && shape.fillColor) {
                  ctx.globalAlpha = fillOp;
                  ctx.fillStyle = fillCol;
                  ctx.fillRect(x, Math.min(pTopY, pBotY), profW, Math.max(rowH, Math.abs(pBotY - pTopY)));
                }
                for (let i = 0; i < bins; i++) {
                  const pLow = minP + i / bins * span;
                  const pHigh = minP + (i + 1) / bins * span;
                  const ry1 = tv.ps.priceToCoordinate(pHigh, tv.fv);
                  const ry2 = tv.ps.priceToCoordinate(pLow, tv.fv);
                  const y0 = Math.min(ry1, ry2);
                  const h0 = Math.max(1.5, Math.abs(ry2 - ry1) - 1);
                  const uW = upVol[i] / maxVol * maxBarW;
                  const dW = dnVol[i] / maxVol * maxBarW;
                  ctx.globalAlpha = vpOp;
                  if (alignRight) {
                    ctx.fillStyle = upCol;
                    ctx.fillRect(lastX - uW - dW, y0, uW, h0);
                    ctx.fillStyle = dnCol;
                    ctx.fillRect(lastX - dW, y0, dW, h0);
                  } else {
                    ctx.fillStyle = upCol;
                    ctx.fillRect(x, y0, uW, h0);
                    ctx.fillStyle = dnCol;
                    ctx.fillRect(x + uW, y0, dW, h0);
                  }
                }
                if (shape.vpShowPoc !== false) {
                  const pocP = minP + (pocIdx + 0.5) / bins * span;
                  const pocY = tv.ps.priceToCoordinate(pocP, tv.fv);
                  if (Number.isFinite(pocY)) {
                    ctx.globalAlpha = 0.9;
                    ctx.strokeStyle = shape.vpPocColor || "#000000";
                    ctx.lineWidth = shape.vpPocWidth || 2;
                    ctx.beginPath();
                    ctx.moveTo(x, pocY);
                    ctx.lineTo(lastX, pocY);
                    ctx.stroke();
                  }
                }
                if (shape.vpShowVa) {
                  const totalVol = upVol.reduce((acc, v, idx) => acc + v + dnVol[idx], 0);
                  let vaVol = upVol[pocIdx] + dnVol[pocIdx];
                  let lo = pocIdx;
                  let hi = pocIdx;
                  while (vaVol < totalVol * 0.7 && (lo > 0 || hi < bins - 1)) {
                    const vLo = lo > 0 ? upVol[lo - 1] + dnVol[lo - 1] : -1;
                    const vHi = hi < bins - 1 ? upVol[hi + 1] + dnVol[hi + 1] : -1;
                    if (vHi >= vLo) {
                      hi++;
                      vaVol += vHi;
                    } else {
                      lo--;
                      vaVol += vLo;
                    }
                  }
                  const vahY = tv.ps.priceToCoordinate(minP + (hi + 1) / bins * span, tv.fv);
                  const valY = tv.ps.priceToCoordinate(minP + lo / bins * span, tv.fv);
                  ctx.globalAlpha = 0.85;
                  ctx.strokeStyle = "#2962ff";
                  ctx.lineWidth = 1.2;
                  ctx.setLineDash([3, 3]);
                  for (const vy of [vahY, valY]) {
                    if (!Number.isFinite(vy)) continue;
                    ctx.beginPath();
                    ctx.moveTo(x, vy);
                    ctx.lineTo(lastX, vy);
                    ctx.stroke();
                  }
                }
                ctx.globalAlpha = isSelected || isHovered ? 0.55 : 0.22;
                ctx.strokeStyle = col || "#37a6ef";
                ctx.lineWidth = 1;
                ctx.setLineDash([4, 4]);
                ctx.strokeRect(x, Math.min(pTopY, pBotY), profW, Math.max(rowH, Math.abs(pBotY - pTopY)));
                ctx.restore();
                shape._vpBox = {
                  minX: Math.min(x, x + profW),
                  maxX: Math.max(x, x + profW),
                  minY: Math.min(pTopY, pBotY),
                  maxY: Math.min(pTopY, pBotY) + Math.max(rowH, Math.abs(pBotY - pTopY))
                };
                drawn = true;
              }
            }
          }
          if (!drawn) {
            ctx.save();
            ctx.globalAlpha = 0.35;
            ctx.strokeStyle = col;
            ctx.strokeRect(x, yTop, w, Math.max(16, yBot - yTop));
            ctx.restore();
          }
          break;
        }
        case "anchoredvwap": {
          const tv = frameTv || tvChart();
          let drawn = false;
          shape._vwapHit = null;
          if (tv && Number.isFinite(a.x)) {
            const startIdx = Math.round(tv.ts.coordinateToFloatIndex(a.x));
            const bars = tv.series.bars();
            const lastIdx = bars.lastIndex();
            if (Number.isFinite(startIdx) && Number.isFinite(lastIdx) && lastIdx >= startIdx) {
              let sumPV = 0;
              let sumP2V = 0;
              let sumV = 0;
              const vwapPts = [];
              const upPts = [];
              const dnPts = [];
              const vSrc = shape.vwapSource || "hlc3";
              const vMult = shape.vwapMult ?? 1;
              const showBands = shape.vwapShowBands !== false;
              for (let idx = startIdx; idx <= lastIdx; idx++) {
                const bar = bars.valueAt(idx);
                if (!bar || typeof bar[2] !== "number" || typeof bar[3] !== "number" || typeof bar[4] !== "number") continue;
                const srcP = vSrc === "close" ? bar[4] : vSrc === "hl2" ? (bar[2] + bar[3]) / 2 : vSrc === "ohlc4" ? (bar[1] + bar[2] + bar[3] + bar[4]) / 4 : (bar[2] + bar[3] + bar[4]) / 3;
                const vol = typeof bar[5] === "number" && bar[5] > 0 ? bar[5] : 1;
                sumPV += srcP * vol;
                sumP2V += srcP * srcP * vol;
                sumV += vol;
                const vwap = sumPV / sumV;
                const variance = Math.max(0, sumP2V / sumV - vwap * vwap);
                const sd = Math.sqrt(variance) * vMult;
                const vx = tv.ts.indexToCoordinate(idx);
                const vy = tv.ps.priceToCoordinate(vwap, tv.fv);
                const vyU = tv.ps.priceToCoordinate(vwap + sd, tv.fv);
                const vyD = tv.ps.priceToCoordinate(vwap - sd, tv.fv);
                if (Number.isFinite(vx) && Number.isFinite(vy)) {
                  vwapPts.push({ x: vx, y: vy });
                  if (showBands && Number.isFinite(vyU) && Number.isFinite(vyD)) {
                    upPts.push({ x: vx, y: vyU });
                    dnPts.push({ x: vx, y: vyD });
                  }
                }
              }
              if (vwapPts.length) {
                if (showBands && upPts.length >= 2) {
                  const bandCol = shape.vwapBandColor || "#4caf50";
                  ctx.save();
                  ctx.fillStyle = bandCol;
                  ctx.globalAlpha = shape.fillOpacity ?? 0.08;
                  ctx.beginPath();
                  upPts.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y));
                  for (let k = dnPts.length - 1; k >= 0; k--) ctx.lineTo(dnPts[k].x, dnPts[k].y);
                  ctx.closePath();
                  ctx.fill();
                  ctx.strokeStyle = bandCol;
                  ctx.lineWidth = 1;
                  ctx.globalAlpha = 0.7;
                  ctx.beginPath();
                  upPts.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y));
                  ctx.stroke();
                  ctx.beginPath();
                  dnPts.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y));
                  ctx.stroke();
                  ctx.restore();
                }
                ctx.beginPath();
                vwapPts.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y));
                ctx.stroke();
                const bandOn = showBands && upPts.length >= 2;
                shape._vwapHit = {
                  lines: bandOn ? [vwapPts, upPts, dnPts] : [vwapPts],
                  band: bandOn ? upPts.concat(dnPts.slice().reverse()) : null
                };
                drawn = true;
              }
            }
          }
          if (!drawn) {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(chartRect.width, a.y);
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(a.x, a.y, 4, 0, Math.PI * 2);
          ctx.fillStyle = col;
          ctx.fill();
          break;
        }
        case "barspattern": {
          const tv = frameTv || tvChart();
          shape._bpBounds = null;
          let barsList = !isDrafting && Array.isArray(shape.patternBars) && shape.patternBars.length ? shape.patternBars : null;
          if (!barsList && tv && Number.isFinite(a.x) && Number.isFinite(b.x)) {
            const i0 = Math.round(tv.ts.coordinateToFloatIndex(a.x));
            const i1 = Math.round(tv.ts.coordinateToFloatIndex(b.x));
            const sIdx = Math.min(i0, i1);
            const eIdx = Math.max(i0, i1);
            const baseBar = tv.series.bars().valueAt(sIdx);
            if (baseBar && typeof baseBar[1] === "number") {
              const baseP = baseBar[1];
              const captured = [];
              for (let idx = sIdx; idx <= Math.min(eIdx, sIdx + 250); idx++) {
                const bar = tv.series.bars().valueAt(idx);
                if (!bar || typeof bar[1] !== "number") continue;
                captured.push({
                  dIdx: idx - sIdx,
                  dO: bar[1] - baseP,
                  dH: bar[2] - baseP,
                  dL: bar[3] - baseP,
                  dC: bar[4] - baseP
                });
              }
              barsList = captured;
              if (!isDrafting && captured.length) shape.patternBars = captured;
            }
          }
          if (barsList && barsList.length && tv && Number.isFinite(a.x)) {
            const leftPt = a.x <= b.x ? shape.pts[0] : shape.pts[1] || shape.pts[0];
            const leftScreen = a.x <= b.x ? a : b;
            const anchorIdx = Math.round(tv.ts.coordinateToFloatIndex(leftScreen.x));
            const anchorP = leftPt?.price ?? 0;
            const sign = shape.mirrored ? -1 : 1;
            let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
            ctx.save();
            ctx.globalAlpha = lineOp * 0.72;
            const barW = Math.max(2, Math.min(8, Math.abs((tv.ts.indexToCoordinate(anchorIdx + 1) || leftScreen.x + 6) - (tv.ts.indexToCoordinate(anchorIdx) || leftScreen.x)) * 0.6));
            for (const pb of barsList) {
              const bx = tv.ts.indexToCoordinate(anchorIdx + pb.dIdx);
              const o = tv.ps.priceToCoordinate(anchorP + sign * pb.dO, tv.fv);
              const h = tv.ps.priceToCoordinate(anchorP + sign * pb.dH, tv.fv);
              const l = tv.ps.priceToCoordinate(anchorP + sign * pb.dL, tv.fv);
              const c = tv.ps.priceToCoordinate(anchorP + sign * pb.dC, tv.fv);
              if (![bx, o, h, l, c].every(Number.isFinite)) continue;
              const hi = Math.min(h, l);
              const lo = Math.max(h, l);
              if (bx < minX) minX = bx;
              if (bx > maxX) maxX = bx;
              if (hi < minY) minY = hi;
              if (lo > maxY) maxY = lo;
              const up = c <= o;
              ctx.strokeStyle = up ? "#26a69a" : "#ef5350";
              ctx.fillStyle = up ? "#26a69a" : "#ef5350";
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(bx, hi);
              ctx.lineTo(bx, lo);
              ctx.stroke();
              ctx.fillRect(bx - barW / 2, Math.min(o, c), barW, Math.max(1.5, Math.abs(c - o)));
            }
            if (Number.isFinite(minX)) {
              shape._bpBounds = { minX, maxX, minY, maxY };
              if (isSelected || isHovered || isDrafting) {
                ctx.globalAlpha = 0.4;
                ctx.strokeStyle = col || "#2962ff";
                ctx.setLineDash([4, 4]);
                ctx.strokeRect(minX - 4, minY - 4, Math.max(8, maxX - minX + 8), Math.max(8, maxY - minY + 8));
              }
            }
            ctx.restore();
          }
          break;
        }
        case "ghostfeed": {
          const tv = frameTv || tvChart();
          if (isSelected || isHovered || isDrafting) {
            ctx.save();
            ctx.globalAlpha = 0.45;
            ctx.strokeStyle = col || "#787b86";
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
            ctx.stroke();
            ctx.restore();
          }
          let seed = 2166136261;
          const idStr = String(shape.id || "gf");
          for (let k = 0; k < idStr.length; k++) {
            seed ^= idStr.charCodeAt(k);
            seed = Math.imul(seed, 16777619);
          }
          const nextRand = () => {
            seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
            return seed / 4294967296;
          };
          const avgH = shape.ghostAvgHeight ?? 14;
          const variance = (shape.ghostVariance ?? 50) / 100;
          ctx.save();
          ctx.globalAlpha = lineOp * 0.65;
          let walkY = pts[0].y;
          for (let seg = 0; seg < pts.length - 1; seg++) {
            const p0 = pts[seg];
            const p1 = pts[seg + 1];
            let stepsList = [];
            if (tv && Number.isFinite(p0.x) && Number.isFinite(p1.x)) {
              const i0 = Math.round(tv.ts.coordinateToFloatIndex(p0.x));
              const i1 = Math.round(tv.ts.coordinateToFloatIndex(p1.x));
              const span = Math.abs(i1 - i0);
              if (span >= 1) {
                const count = Math.min(span, 300);
                const dir = i1 >= i0 ? 1 : -1;
                for (let s = 0; s <= count; s++) {
                  const idx = i0 + dir * s;
                  const bx = tv.ts.indexToCoordinate(idx);
                  if (Number.isFinite(bx)) stepsList.push({ x: bx, t: s / count });
                }
              }
            }
            if (!stepsList.length) {
              const dx = p1.x - p0.x;
              const count = Math.max(1, Math.min(180, Math.round(Math.abs(dx) / 8)));
              for (let s = 0; s <= count; s++) {
                stepsList.push({ x: p0.x + dx * s / count, t: s / count });
              }
            }
            const barW = stepsList.length >= 2 ? Math.max(2, Math.min(7, Math.abs(stepsList[1].x - stepsList[0].x) * 0.62)) : 4;
            for (let s = 0; s < stepsList.length; s++) {
              const st = stepsList[s];
              const yTrend = p0.y + (p1.y - p0.y) * st.t;
              const open = walkY;
              const pull = (yTrend - open) * (0.28 + st.t * 0.22);
              const jitter = (nextRand() - 0.5) * avgH * (0.6 + variance * 1.4);
              const close = s === stepsList.length - 1 ? p1.y : open + pull + jitter;
              const wickUp = (0.15 + nextRand() * 0.65) * avgH * (0.4 + variance * 0.8);
              const wickDn = (0.15 + nextRand() * 0.65) * avgH * (0.4 + variance * 0.8);
              const hi = Math.min(open, close) - wickUp;
              const lo = Math.max(open, close) + wickDn;
              const up = close <= open;
              ctx.strokeStyle = up ? "#26a69a" : "#ef5350";
              ctx.fillStyle = up ? "#26a69a" : "#ef5350";
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(st.x, hi);
              ctx.lineTo(st.x, lo);
              ctx.stroke();
              ctx.fillRect(st.x - barW / 2, Math.min(open, close), barW, Math.max(1.5, Math.abs(close - open)));
              walkY = close;
            }
          }
          ctx.restore();
          break;
        }
        case "curve": {
          const g = getCurveGeometry(shape, pts);
          ctx.beginPath();
          ctx.moveTo(g.p0.x, g.p0.y);
          ctx.quadraticCurveTo(g.cp.x, g.cp.y, g.p2.x, g.p2.y);
          ctx.stroke();
          break;
        }
        case "doublecurve": {
          const g = getDoubleCurveGeometry(shape, pts);
          ctx.beginPath();
          ctx.moveTo(g.p0.x, g.p0.y);
          ctx.bezierCurveTo(g.p1.x, g.p1.y, g.p2.x, g.p2.y, g.p3.x, g.p3.y);
          ctx.stroke();
          break;
        }
        case "arc": {
          const a2 = pts[0];
          const b2 = pts[1] || a2;
          const c = pts[2] || { x: (a2.x + b2.x) / 2, y: (a2.y + b2.y) / 2 - 30 };
          const cp = { x: 2 * c.x - (a2.x + b2.x) / 2, y: 2 * c.y - (a2.y + b2.y) / 2 };
          ctx.beginPath();
          ctx.moveTo(a2.x, a2.y);
          ctx.quadraticCurveTo(cp.x, cp.y, b2.x, b2.y);
          if (shape.showFill !== false && fillOp > 0) {
            ctx.save();
            ctx.fillStyle = fillCol;
            ctx.globalAlpha = fillOp;
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
          ctx.beginPath();
          ctx.moveTo(a2.x, a2.y);
          ctx.quadraticCurveTo(cp.x, cp.y, b2.x, b2.y);
          ctx.stroke();
          break;
        }
        case "rotatedrect": {
          const a2 = pts[0];
          const b2 = pts[1] || a2;
          const c = pts[2] || { x: a2.x, y: a2.y + 40 };
          const dx = b2.x - a2.x;
          const dy = b2.y - a2.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len;
          const ny = dx / len;
          const h = (c.x - a2.x) * nx + (c.y - a2.y) * ny;
          const p3 = { x: b2.x + nx * h, y: b2.y + ny * h };
          const p4 = { x: a2.x + nx * h, y: a2.y + ny * h };
          ctx.beginPath();
          ctx.moveTo(a2.x, a2.y);
          ctx.lineTo(b2.x, b2.y);
          ctx.lineTo(p3.x, p3.y);
          ctx.lineTo(p4.x, p4.y);
          ctx.closePath();
          if (shape.showFill !== false && fillOp > 0) {
            ctx.save();
            ctx.fillStyle = fillCol;
            ctx.globalAlpha = fillOp;
            ctx.fill();
            ctx.restore();
          }
          ctx.stroke();
          break;
        }
        case "brush": {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
          ctx.stroke();
          break;
        }
        case "path": {
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
          ctx.stroke();
          if (pts.length >= 2) {
            const lw = shape.lineWidth || 2;
            const n = pts.length;
            if (shape.leftEnd === "arrow") {
              const from = pathArrowBase(pts, 0, 1);
              if (from) drawOpenArrowHead(from.x, from.y, pts[0].x, pts[0].y, lw);
            }
            if (shape.rightEnd === "arrow") {
              const from = pathArrowBase(pts, n - 1, -1);
              if (from) drawOpenArrowHead(from.x, from.y, pts[n - 1].x, pts[n - 1].y, lw);
            }
          }
          break;
        }
        case "elliott12345":
        case "elliottabc":
        case "elliottabcde":
        case "elliottwxy":
        case "elliottwxyxz": {
          if (shape.showWave !== false) {
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
            ctx.stroke();
          }
          const labels = getElliottLabels(shape.tool, shape.elliottDegree);
          const fontPx = shape.labelFontSize || 16;
          ctx.save();
          ctx.setLineDash([]);
          ctx.globalAlpha = shape.labelsFollowOpacity ? lineOp : 1;
          ctx.fillStyle = shape.labelColor || col;
          ctx.font = `${shape.labelBold ? "bold " : ""}${fontPx}px ${typeof UI_FONT_STACK !== "undefined" ? UI_FONT_STACK : "sans-serif"}`;
          ctx.textAlign = "center";
          const gap = Math.max(8, fontPx * 0.6);
          for (let i = 0; i < pts.length; i++) {
            if (i === 0 && !shape.showStartLabel) continue;
            const lbl = labels[i];
            if (!lbl) continue;
            const halfW = ctx.measureText(lbl).width / 2 + 2;
            const pos = clearLabelOfCandles(shape, i, elliottLabelPos(pts, i, gap), halfW, gap * 0.5, fontPx * 1.2);
            ctx.textBaseline = pos.above ? "bottom" : "top";
            ctx.fillText(lbl, pos.x, pos.y);
          }
          ctx.restore();
          break;
        }
        case "sessions": {
          const tv = frameTv || tvChart();
          const hits = [];
          sessionHitCache.set(shape, hits);
          const resMin = resolutionMinutes(getCurrentResolution());
          if (!tv || resMin >= 1440) break;
          const boxes = getSessionToolData(shape, tv, chartRect.width);
          const bw = Math.abs(tv.ts.indexToCoordinate(1) - tv.ts.indexToCoordinate(0)) || 6;
          const op = shape.sessOpacity ?? 0.12;
          ctx.setLineDash([]);
          ctx.lineWidth = 1;
          ctx.font = `600 11px ${UI_FONT_STACK}`;
          ctx.textBaseline = "bottom";
          for (const bx of boxes) {
            const x0 = tv.ts.indexToCoordinate(bx.i0) - bw / 2;
            const x1 = tv.ts.indexToCoordinate(bx.i1) + bw / 2;
            if (!Number.isFinite(x0) || !Number.isFinite(x1) || x1 < 0 || x0 > chartRect.width) continue;
            const yH = tv.ps.priceToCoordinate(bx.high, tv.fv);
            const yL = tv.ps.priceToCoordinate(bx.low, tv.fv);
            const y0 = Math.min(yH, yL);
            const h = Math.max(1, Math.abs(yL - yH));
            ctx.globalAlpha = op;
            ctx.fillStyle = bx.color;
            ctx.fillRect(x0, y0, x1 - x0, h);
            ctx.globalAlpha = Math.min(1, op * 5);
            ctx.strokeStyle = bx.color;
            ctx.strokeRect(x0, y0, x1 - x0, h);
            let labelW = 0;
            if (shape.sessLabels !== false) {
              ctx.globalAlpha = 0.95;
              ctx.fillStyle = bx.color;
              ctx.fillText(bx.name, x0 + 3, y0 - 3);
              labelW = ctx.measureText(bx.name).width + 6;
            }
            hits.push({ x0, y0, x1, y1: y0 + h, labelW });
          }
          ctx.textBaseline = "alphabetic";
          break;
        }
        case "autofvg": {
          drawAutoFvg(ctx, shape, col);
          break;
        }
        case "autolevels": {
          const tv = frameTv || tvChart();
          const hits = [];
          sessionHitCache.set(shape, hits);
          if (!tv) break;
          const levels = getSessionToolData(shape, tv, chartRect.width);
          ctx.font = `600 11px ${UI_FONT_STACK}`;
          ctx.textBaseline = "middle";
          ctx.lineWidth = shape.lineWidth || 1;
          for (const lv of levels) {
            const y = tv.ps.priceToCoordinate(lv.price, tv.fv);
            if (!Number.isFinite(y)) continue;
            const xs = Math.max(0, tv.ts.indexToCoordinate(lv.i0));
            const lc = shape.lvColors && shape.lvColors[lv.key] || (/h$/.test(lv.key) ? "#089981" : /l$/.test(lv.key) ? "#f23645" : col);
            ctx.strokeStyle = lc;
            ctx.fillStyle = lc;
            setLineDash(shape.lineStyle || "dash");
            ctx.beginPath();
            ctx.moveTo(xs, y);
            ctx.lineTo(chartRect.width, y);
            ctx.stroke();
            ctx.setLineDash([]);
            const txt = `${lv.label} ${formatAnnotationPrice(lv.price)}`;
            const tw = ctx.measureText(txt).width;
            ctx.fillText(txt, chartRect.width - tw - 70, y - 8);
            if (state.config.showPriceLabels && shape.showEndpointPrices !== false) drawAxisPriceTag(y, lv.price, lc);
            hits.push({ y, x0: xs, x1: chartRect.width });
          }
          ctx.textBaseline = "alphabetic";
          break;
        }
        case "polyline":
        case "pattern":
        case "xabcd":
        case "cypher":
        case "abcd":
        case "headshoulders":
        case "threedrives": {
          const PATTERN_META = {
            pattern: { labels: ["X", "A", "B", "C", "D", "E"], tris: [] },
            xabcd: { labels: ["X", "A", "B", "C", "D"], tris: [[0, 1, 2], [2, 3, 4]] },
            cypher: { labels: ["X", "A", "B", "C", "D"], tris: [[0, 1, 2], [2, 3, 4]] },
            abcd: { labels: ["A", "B", "C", "D"], tris: [] },
            headshoulders: { labels: ["", "LS", "", "H", "", "RS", ""], tris: [[0, 1, 2], [2, 3, 4], [4, 5, 6]] },
            threedrives: { labels: ["", "1", "", "2", "", "3", ""], tris: [] }
          };
          const meta = PATTERN_META[shape.tool];
          if (meta && meta.tris.length && shape.showFill !== false && fillOp > 0) {
            ctx.save();
            ctx.fillStyle = fillCol;
            ctx.globalAlpha = fillOp;
            for (const [i0, i1, i2] of meta.tris) {
              if (pts[i0] && pts[i1] && pts[i2]) {
                ctx.beginPath();
                ctx.moveTo(pts[i0].x, pts[i0].y);
                ctx.lineTo(pts[i1].x, pts[i1].y);
                ctx.lineTo(pts[i2].x, pts[i2].y);
                ctx.closePath();
                ctx.fill();
              }
            }
            ctx.restore();
          }
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
          ctx.stroke();
          if (meta) {
            ctx.save();
            ctx.setLineDash([]);
            ctx.globalAlpha = 1;
            ctx.font = `bold 12px ${typeof UI_FONT_STACK !== "undefined" ? UI_FONT_STACK : "sans-serif"}`;
            ctx.textAlign = "center";
            for (let i = 0; i < pts.length; i++) {
              const lbl = meta.labels[i];
              if (!lbl) continue;
              const halfW = ctx.measureText(lbl).width / 2 + 2;
              const pos = clearLabelOfCandles(shape, i, elliottLabelPos(pts, i, 7), halfW, 4, 14);
              ctx.textBaseline = pos.above ? "bottom" : "top";
              ctx.fillText(lbl, pos.x, pos.y);
            }
            ctx.restore();
          }
          break;
        }
        case "text": {
          const info = measureAnnotationText(shape, 16, shape.color || state.config.textColor || "#d1d4dc", "Add text");
          const padX = 8;
          const padY = 5;
          const rw = Math.max(68, Math.ceil(info.textW) + padX * 2);
          const rh = Math.max(26, Math.ceil(info.textH) + padY * 2);
          const align = shape.textAlign || "left";
          const rx = align === "center" ? a.x - rw / 2 : align === "right" ? a.x - rw : a.x;
          const ry = a.y - rh / 2;
          ctx.save();
          if (shape.fillBackground || shape.showFill && (shape.fillOpacity ?? 0) > 0) {
            ctx.fillStyle = shape.fillColor || "#2962ff";
            ctx.globalAlpha = shape.fillOpacity ?? 0.25;
            ctx.beginPath();
            ctx.roundRect(rx, ry, rw, rh, 4);
            ctx.fill();
          }
          if (shape.drawBorder || shape.showBorder || isSelected || shape._editingText) {
            ctx.globalAlpha = 1;
            ctx.strokeStyle = isSelected || shape._editingText ? "#2962ff" : shape.borderColor || shape.color || "#707070";
            ctx.lineWidth = isSelected || shape._editingText ? 1.4 : 1;
            ctx.beginPath();
            ctx.roundRect(rx, ry, rw, rh, 4);
            ctx.stroke();
          }
          ctx.restore();
          drawAnnotationLines(shape, info, rx + padX, ry + padY, rw - padX * 2, align);
          shape._hitRects = [{ x: rx, y: ry, w: rw, h: rh }];
          shape._textEditRect = {
            x: rx + padX,
            y: ry + padY,
            w: rw - padX * 2,
            h: rh - padY * 2,
            align,
            font: info.font,
            fSize: info.fSize,
            lh: info.lh,
            color: info.textColor
          };
          break;
        }
      }
      if (shape.showEndpointPrices && state.config.showPriceLabels && !["hline", "hray", "long", "short"].includes(shape.tool)) {
        for (let i = 0; i < Math.min(2, pts.length); i++) {
          drawAxisPriceTag(pts[i].y, shape.pts[i]?.price, col);
        }
      }
      if (shape.alert && shape.alert.enabled) {
        const bx = shape.tool === "hline" ? Math.max(24, chartRect.width - 36) : (a.x + b.x) / 2;
        const by = shape.tool === "hline" ? a.y - 14 : Math.min(a.y, b.y) - 14;
        ctx.save();
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = "#1e222d";
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(bx, by, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = "#f0f3fa";
        ctx.lineWidth = 1.4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(bx, by - 4);
        ctx.lineTo(bx, by);
        ctx.lineTo(bx + 3, by + 2);
        ctx.stroke();
        ctx.restore();
      }
      if (isSelected || isHovered) {
        drawSelectionHandles(shape, pts, a, b, isSelected);
      }
      ctx.restore();
    }
    const RULER_UP = "#2962ff";
    const RULER_DOWN = "#f23645";
    const MINUS = "−";
    function fmtSigned(v, digits) {
      const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
      return (v < 0 ? MINUS : "") + s;
    }
    function priceDigits(spec) {
      const t = spec && spec.tickSize > 0 ? spec.tickSize : 0.01;
      for (let d = 0; d <= 10; d++) if (Math.abs(Math.round(t * 10 ** d) - t * 10 ** d) < 1e-9) return d;
      return 2;
    }
    function fmtVolume(v) {
      const a = Math.abs(v);
      if (a >= 1e9) return (v / 1e9).toFixed(2) + "B";
      if (a >= 1e6) return (v / 1e6).toFixed(2) + "M";
      if (a >= 1e3) return (v / 1e3).toFixed(2) + "K";
      return String(Math.round(v));
    }
    function fmtDuration(sec, u) {
      const sign = sec < 0 ? MINUS : "";
      const mins = Math.round(Math.abs(sec) / 60);
      const d = Math.floor(mins / 1440), h = Math.floor(mins % 1440 / 60), m = mins % 60;
      if (d) return `${sign}${d}${u.d}${h ? ` ${h}${u.h}` : ""}`;
      if (h) return `${sign}${h}${u.h}${m ? ` ${m}${u.m}` : ""}`;
      return `${sign}${m}${u.m}`;
    }
    function rulerLabelLines(m, spec, what, words) {
      const out = [];
      if (what.price && m.p1 != null && m.p2 != null) {
        const diff = m.p2 - m.p1;
        const digits = priceDigits(spec);
        const tick = spec && spec.tickSize > 0 ? spec.tickSize : 0;
        let line = fmtSigned(diff, digits);
        if (m.p1 !== 0) line += ` (${fmtSigned(diff / m.p1 * 100, 2)}%)`;
        if (tick > 0) {
          const mm2 = spec.minmove2 > 0 ? spec.minmove2 : 0;
          line += " " + (mm2 ? fmtSigned(diff / (tick * mm2), 1) : fmtSigned(Math.round(diff / tick), 0));
        }
        out.push(line);
      }
      if (what.time && m.bars != null) {
        let line = `${fmtSigned(m.bars, 0)} ${words.bars}`;
        if (m.dt != null) line += `, ${fmtDuration(m.dt, words)}`;
        out.push(line);
      }
      if (what.volume && m.volume != null && m.volume > 0) out.push(`${words.vol} ${fmtVolume(m.volume)}`);
      return out;
    }
    function rulerWords() {
      return { bars: tr("rulerBars"), vol: tr("rulerVol"), d: tr("rulerD"), h: tr("rulerH"), m: tr("rulerM") };
    }
    function rulerMeasure(tv, p1, p2) {
      const m = { p1: p1.price ?? null, p2: p2.price ?? null, bars: null, dt: null, volume: null };
      if (p1.time == null || p2.time == null) return m;
      m.dt = p2.time - p1.time;
      if (!tv) return m;
      try {
        const i1 = timeToBarIndex(tv, p1.time), i2 = timeToBarIndex(tv, p2.time);
        if (Number.isFinite(i1) && Number.isFinite(i2)) {
          m.bars = Math.round(i2 - i1);
          const bars = tv.series.bars();
          const lo = Math.max(Math.min(i1, i2), bars.firstIndex()), hi = Math.min(Math.max(i1, i2), bars.lastIndex());
          let v = 0, any = false;
          for (let i = lo; i <= hi && hi - lo < 2e4; i++) {
            const b = bars.valueAt(i);
            if (b && typeof b[5] === "number") {
              v += b[5];
              any = true;
            }
          }
          if (any) m.volume = v;
        }
      } catch {
      }
      return m;
    }
    function drawArrowLine(c, x1, y1, x2, y2) {
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len < 6) return;
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const hl = 6;
      c.beginPath();
      c.moveTo(x2 - hl * Math.cos(ang - Math.PI / 6), y2 - hl * Math.sin(ang - Math.PI / 6));
      c.lineTo(x2, y2);
      c.lineTo(x2 - hl * Math.cos(ang + Math.PI / 6), y2 - hl * Math.sin(ang + Math.PI / 6));
      c.stroke();
    }
    function drawMeasureBox(c, a, b, kind, lines, colorOverride) {
      const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
      const w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y);
      const down = b.y > a.y;
      const col = colorOverride || (kind === "daterange" ? RULER_UP : down ? RULER_DOWN : RULER_UP);
      c.save();
      c.setLineDash([]);
      c.lineCap = "butt";
      c.lineJoin = "miter";
      c.fillStyle = col;
      c.globalAlpha = 0.2;
      c.fillRect(x, y, w, h);
      c.globalAlpha = 1;
      c.strokeStyle = col;
      c.lineWidth = 1;
      const midX = Math.round(x + w / 2) + 0.5, midY = Math.round(y + h / 2) + 0.5;
      if (kind === "measure") {
        c.beginPath();
        c.moveTo(x, Math.round(a.y) + 0.5);
        c.lineTo(x + w, Math.round(a.y) + 0.5);
        c.moveTo(x, Math.round(b.y) + 0.5);
        c.lineTo(x + w, Math.round(b.y) + 0.5);
        c.stroke();
      } else if (kind === "daterange") {
        c.beginPath();
        c.moveTo(Math.round(a.x) + 0.5, y);
        c.lineTo(Math.round(a.x) + 0.5, y + h);
        c.moveTo(Math.round(b.x) + 0.5, y);
        c.lineTo(Math.round(b.x) + 0.5, y + h);
        c.stroke();
      } else if (kind === "datepricerange") {
        c.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w), Math.round(h));
      }
      if (kind !== "daterange") drawArrowLine(c, midX, a.y, midX, b.y);
      if (kind !== "measure") drawArrowLine(c, a.x, midY, b.x, midY);
      if (lines.length) {
        const fs = 12;
        c.font = `${fs}px -apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif`;
        const lh = fs + 5;
        const tw = Math.max(...lines.map((l) => c.measureText(l).width)) + 16;
        const th = lines.length * lh + 8;
        const below = kind === "daterange" ? true : down;
        let px = x + w / 2 - tw / 2;
        const maxX = typeof chartRect !== "undefined" && chartRect.width ? chartRect.width - tw - 2 : px;
        px = Math.max(2, Math.min(px, maxX));
        const py = below ? y + h + 8 : y - th - 8;
        c.fillStyle = col;
        c.beginPath();
        c.roundRect(px, py, tw, th, 4);
        c.fill();
        c.fillStyle = "#ffffff";
        c.textAlign = "center";
        c.textBaseline = "middle";
        lines.forEach((l, i) => c.fillText(l, px + tw / 2, py + 4 + lh * i + lh / 2));
      }
      c.restore();
    }
    function measureWhat(kind) {
      if (kind === "measure") return { price: true, time: false, volume: false };
      if (kind === "daterange") return { price: false, time: true, volume: true };
      return { price: true, time: true, volume: true };
    }
    function rangeShapeLines(shape, tv) {
      const p1 = shape.pts[0], p2 = shape.pts[1];
      if (!p1 || !p2) return [];
      const spec = getSymbolSpec();
      const lines = rulerLabelLines(rulerMeasure(tv, p1, p2), spec, measureWhat(shape.tool), rulerWords());
      if (typeof feat === "function" && feat("measurePlus") && typeof measurePlusExtraLine === "function") {
        const extra = measurePlusExtraLine(shape, tv);
        if (extra) lines.push(extra);
      }
      return lines;
    }
    function rulerDown(x, y) {
      const r = state.ruler;
      if (!r || r.done) {
        if (r && r.done) {
          state.ruler = null;
          selectTool("cursor");
          return;
        }
        const p = toChartPt(x, y);
        state.ruler = { a: p, b: Object.assign({}, p), done: false };
        return;
      }
      r.b = toChartPt(x, y);
      r.done = true;
    }
    function rulerMove(x, y) {
      const r = state.ruler;
      if (r && !r.done) r.b = toChartPt(x, y);
    }
    function clearRuler() {
      if (!state.ruler) return false;
      state.ruler = null;
      return true;
    }
    function drawRuler(tv) {
      const r = state.ruler;
      if (!r) return;
      const a = toScreenPt(r.a), b = toScreenPt(r.b);
      if (!a || !b || a.x < -9999 || b.x < -9999) return;
      const lines = rulerLabelLines(rulerMeasure(tv, r.a, r.b), getSymbolSpec(), measureWhat("ruler"), rulerWords());
      drawMeasureBox(ctx, a, b, "ruler", lines);
    }
    function mapTvControl(el2, clientX) {
      if (!el2 || typeof el2.closest !== "function") return null;
      if (!el2.closest('[data-name="menu-inner"], [role="menu"]')) {
        if (el2.closest('[data-name="arrow"], [data-role="arrow"], [class*="arrow" i], [class*="Arrow"], [aria-haspopup], [aria-expanded]')) return null;
      }
      if (el2.closest('[data-name="menu-inner"], [role="menu"]') && el2.closest('[class*="favorite" i], [class*="star" i]')) {
        if (typeof syncTvFavorites === "function") {
          setTimeout(() => {
            if (syncTvFavorites() && typeof refreshFavBar === "function") refreshFavBar();
          }, 180);
        }
        return null;
      }
      const btn2 = el2.closest('button, [role="button"], [role="menuitem"], [data-name^="LineTool"]') || el2.closest("[data-name]");
      if (!btn2) return null;
      const leftToolbar = btn2.closest('[data-name="left-toolbar"], .layout__area--left, [class*="drawingToolbar"]');
      const inLeftToolbar = leftToolbar !== null;
      const inPopupOrFav = btn2.closest('[class*="floating-toolbar" i], [class*="favorite" i], [data-name="favorite-drawings-toolbar"], [data-name="menu-inner"], [role="menu"], [class*="menuWrap"]') !== null;
      if (!inLeftToolbar && !inPopupOrFav) return null;
      if (inLeftToolbar && typeof clientX === "number") {
        const r = btn2.getBoundingClientRect();
        if (r.width <= 22 || clientX >= r.right - 14) return null;
        const ltRect = leftToolbar.getBoundingClientRect();
        if (clientX >= ltRect.right - 12) return null;
      }
      const namedEl = el2.closest("[data-name]") || btn2.querySelector("[data-name]");
      const labeledEl = el2.closest("[aria-label], [data-tooltip], [title]") || btn2.querySelector("[aria-label], [data-tooltip], [title]");
      const candidates = [
        btn2.getAttribute("aria-label"),
        btn2.getAttribute("data-tooltip"),
        btn2.getAttribute("title"),
        labeledEl && labeledEl.getAttribute("aria-label"),
        labeledEl && labeledEl.getAttribute("data-tooltip"),
        labeledEl && labeledEl.getAttribute("title"),
        namedEl && namedEl !== btn2 && namedEl.getAttribute("data-name"),
        btn2.getAttribute("data-name")
      ].filter(Boolean);
      if (btn2.textContent) candidates.push(btn2.textContent);
      const attrs = candidates.join(" ").toLowerCase().replace(/[_-]+/g, " ");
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
    for (const evtName of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
      window.addEventListener(evtName, handleTvToolbarEvent, true);
    }
    function selectTool(id) {
      if (!isToolEnabled(id)) id = "cursor";
      if (state.tool !== id) nllLog(`Tool: ${id}`);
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
      pillText.innerHTML = `<span style="color:${activeCol}">${toolLabel}</span> <span class="tvd-pill-sub">(${count})</span>`;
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
            syncTicker: typeof syncState !== "undefined" ? syncState.ticker || "" : "",
            syncPeerConnected: typeof syncState !== "undefined" ? !!syncState.peerConnected : false
          }));
        } catch {
        }
      }
    }
    function refreshPropBar() {
      const s = getSelectedShape();
      if (!s || !state.visible || state.drawingsHidden) {
        propBar.style.display = "none";
        return;
      }
      propBar.style.display = "flex";
      propColorSwatch.style.background = s.color || state.config.color;
      const hasFill = ["box", "circle", "ellipse", "triangle", "sector", "channel", "flatchannel", "disjointchannel", "regression", "fibo", "fibext", "fibchannel", "fibfan", "fibwedge", "gannbox", "pitchfork", "schiff", "modschiff", "inside", "xabcd", "cypher", "headshoulders", "threedrives", "long", "short", "text", "textnote", "pricenote", "note", "table", "callout", "comment", "pricelabel", "signpost"].includes(s.tool);
      propFillBtn.style.display = hasFill ? "inline-flex" : "none";
      propFillSwatch.style.background = s.fillColor || s.color || state.config.fillColor;
      propTextSwatch.style.background = s.textColor || "#d1d4dc";
      propWidthBtn.textContent = `— ${s.lineWidth || 2}px`;
      const st = s.lineStyle || "solid";
      propStyleBtn.textContent = st === "solid" ? "━━" : st === "dash" ? "╌╌" : "┄┄";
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
        y: Math.max(0, Math.min(h, y))
      };
    }
    const TOOL_POINT_COUNTS = {
      channel: 3,
      flatchannel: 3,
      disjointchannel: 3,
      fibchannel: 3,
      fibtimeext: 3,
      fibwedge: 3,
      pitchfork: 3,
      schiff: 3,
      modschiff: 3,
      inside: 3,
      pitchfan: 3,
      fibext: 3,
      triangle: 3,
      sector: 3,
      curve: 3,
      arc: 3,
      rotatedrect: 3,
      abcd: 4,
      elliottabc: 4,
      elliottwxy: 4,
      doublecurve: 4,
      xabcd: 5,
      cypher: 5,
      elliott12345: 6,
      elliottabcde: 6,
      elliottwxyxz: 6,
      headshoulders: 7,
      threedrives: 7
    };
    function applyMagnet(x, y, forceMagnet) {
      if (!state.magnet && !forceMagnet) return { x, y, snapped: false };
      const isStrong = state.magnet && state.magnetMode === "strong" || !state.magnet && forceMagnet;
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
        const ys = [bar[1], bar[2], bar[3], bar[4]].map((p) => tv.ps.priceToCoordinate(p, tv.fv)).filter((v) => Number.isFinite(v));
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
      if (target.closest(
        'button, [role="button"], [data-name="left-toolbar"], .layout__area--left, .layout__area--right, .layout__area--top, .layout__area--bottom, [data-name="menu-inner"], [role="menu"], [role="dialog"], [class*="floating-toolbar"], [class*="menuWrap"], [class*="popup"], [class*="toast"], [data-name*="legend" i], [class*="legend" i], [class*="sourcesWrapper" i], [class*="toggleButton" i], [data-name*="toggle" i], [aria-label*="drawing toolbar" i], [data-tooltip*="drawing toolbar" i]'
      )) {
        return false;
      }
      return true;
    }
    function isTvSidebarToggleAt(clientX, clientY) {
      const els = document.elementsFromPoint(clientX, clientY);
      for (const el2 of els) {
        if (!el2 || el2 === overlay || el2 === axisOverlay || !el2.closest || isUiTarget(el2)) continue;
        if (el2.closest(
          'button, [role="button"], [data-name*="legend" i], [class*="legend" i], [class*="sourcesWrapper" i], [class*="arrow" i], [class*="toggleButton" i], [data-name*="toggle-left" i], [aria-label*="drawing toolbar" i], [data-tooltip*="drawing toolbar" i], [data-name="left-toolbar"], .layout__area--left, [class*="drawingToolbar" i]'
        )) {
          return true;
        }
      }
      return false;
    }
    function isUiTarget(target) {
      if (target && target.closest && target.closest(".tvd-inline-ta, .tvd-bar")) return true;
      return statusPill.contains(target) || favBar.contains(target) || propBar.contains(target) || popover.contains(target) || ctxMenu.contains(target) || ctxSubmenu.contains(target) || modalBackdrop.contains(target);
    }
    function removeDraftShape() {
      if (!state.draft) return;
      const arr = getShapes();
      const idx = arr.indexOf(state.draft.shape);
      if (idx !== -1) arr.splice(idx, 1);
      state.draft = null;
    }
    function tryStartHandleOrPointDrag(shape, rawX, rawY, shapes, selectOnHit) {
      if (shape.locked || state.config.lockAll) return false;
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
            origColWidths: [...shape._tableBounds.colWidths || []],
            origRowHeights: [...shape._tableBounds.rowHeights || []],
            preDragSnap: JSON.stringify(shapes)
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
            preDragSnap: JSON.stringify(shapes)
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
      if (["p2a", "p2b", "m1", "m2"].includes(ptIdx) || isParallelChannel && (ptIdx === 0 || ptIdx === 1) || isDisjoint && ptIdx === 0) {
        if (selectOnHit) {
          setSingleSelection(shape.id);
          refreshPropBar();
        }
        state.drag = {
          mode: "channelHandle",
          shape,
          key: ptIdx,
          origChartPts: shape.pts.map((p) => ({ ...p })),
          preDragSnap: JSON.stringify(shapes)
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
        const s2 = buildShapeFromPreset(state.tool, [p0, p1], { rrRatio: 1 });
        shapes.push(s2);
        setSingleSelection(s2.id);
        saveDb();
        refreshStatus();
        refreshPropBar();
        if (!state.config.stayInDrawingMode) selectTool("cursor");
        return;
      }
      if (["hline", "hray", "vline", "cross", "arrowup", "arrowdown", "pricelabel", "anchoredvwap", "anchoredvp", "text", "note", "comment", "signpost", "flag", "table", "sessions", "autolevels", "autofvg"].includes(state.tool)) {
        pushHistory();
        const placePt = state.tool === "signpost" ? snapSignpostToCandle(rawX, rawY) : { x, y };
        const s2 = buildShapeFromPreset(state.tool, [toChartPt(placePt.x, placePt.y)]);
        if (s2.tool === "table") s2._activeCell = { r: 0, c: 0 };
        shapes.push(s2);
        setSingleSelection(s2.id);
        saveDb();
        refreshStatus();
        refreshPropBar();
        if (!state.config.stayInDrawingMode) selectTool("cursor");
        if (["text", "note", "comment", "signpost"].includes(s2.tool)) {
          const cx = e.clientX;
          const cy = e.clientY;
          requestAnimationFrame(() => openInlineShapeTextEditor(s2, cx, cy, { isNew: true }));
        }
        return;
      }
      if (state.draft) {
        const s2 = state.draft.shape;
        const reqPts = TOOL_POINT_COUNTS[s2.tool] || 2;
        if (state.draft.step < reqPts - 1) {
          s2.pts[state.draft.step] = toChartPt(x, y);
          s2.pts[state.draft.step + 1] = toChartPt(x, y);
          state.draft.step += 1;
          return;
        }
        if (reqPts > 2) {
          s2.pts[state.draft.step] = toChartPt(x, y);
        } else {
          const anchor = toScreenPt(s2.pts[0]);
          const snapped = applyShiftSnap(anchor, rawX, rawY, mag, e.shiftKey, s2.tool);
          s2.pts[1] = toChartPt(snapped.x, snapped.y);
        }
        state.draft = null;
        saveDb();
        refreshStatus();
        refreshPropBar();
        if (!state.config.stayInDrawingMode) selectTool("cursor");
        if (["callout", "textnote"].includes(s2.tool)) {
          const cx = e.clientX;
          const cy = e.clientY;
          requestAnimationFrame(() => openInlineShapeTextEditor(s2, cx, cy, { isNew: true }));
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
        if (popover.style.display === "block" && !popover.contains(
          /** @type {Node} */
          e.target
        )) {
          closePopover();
        }
        if (ctxMenu.style.display === "block" && !ctxMenu.contains(
          /** @type {Node} */
          e.target
        ) && !ctxSubmenu.contains(
          /** @type {Node} */
          e.target
        )) {
          closeShapeContextMenu();
        }
        if (!state.nativeTvMode && state.tool !== "cursor" && !isUiTarget(e.target) && !isInsideChart(e.clientX, e.clientY) && !mapTvControl(e.target, e.clientX)) {
          selectTool("cursor");
          return;
        }
        if (state.replay && state.replay.picking && e.button === 0 && isChartAreaTarget(e.target) && isInsideChart(e.clientX, e.clientY)) {
          const tv = tvChart();
          if (tv) {
            const { x: rawX2 } = localXY(e);
            const idx = Math.round(tv.ts.coordinateToFloatIndex(rawX2));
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
          const curRes2 = getCurrentResolution();
          for (let i = shapes.length - 1; i >= 0; i--) {
            if (!isShapeVisible(shapes[i], curRes2)) continue;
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
          state.selectBox = { startX: rawX, startY: rawY, curX: rawX, curY: rawY, baseIds: e.shiftKey ? new Set(state.selectedIds) : /* @__PURE__ */ new Set() };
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
          const addTextHit = !hit.locked && !state.config.lockAll && state.selectedIds.has(hit.id) && (hit.text || state.hoverId === hit.id) && INLINE_TEXT_HINT_TOOLS.includes(hit.tool) && typeof hitTestShapeText === "function" && hitTestShapeText(hit, rawX, rawY);
          if (addTextHit) {
            e.stopPropagation();
            e.preventDefault();
            openInlineShapeTextEditor(hit, e.clientX, e.clientY);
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
              const cellOpts = hit.tool === "table" ? { row: hit._activeCell?.r ?? 0, col: hit._activeCell?.c ?? 0 } : void 0;
              openInlineShapeTextEditor(hit, e.clientX, e.clientY, cellOpts);
              return;
            }
            if (!state.selectedIds.has(hit.id)) {
              setSingleSelection(hit.id);
            } else {
              state.selectedId = hit.id;
            }
            refreshPropBar();
            const movingShapes = getSelectedShapes().filter((sh) => !sh.locked && !state.config.lockAll);
            if (movingShapes.length) {
              setChartCursor("grabbing");
              state.drag = {
                mode: "move",
                shape: hit,
                startX: rawX,
                startY: rawY,
                preDragSnap: JSON.stringify(shapes),
                origAll: movingShapes.map((sh) => ({ shape: sh, origScreenPts: toShapeScreenPts(sh) }))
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
          if (hitTest(sh, x, y) || textHit) {
            e.stopPropagation();
            e.preventDefault();
            const hit = sh;
            setSingleSelection(hit.id);
            refreshPropBar();
            if (hit.tool === "table") {
              const cell = hitTestTableCell(hit, rawX, rawY) || { r: 0, c: 0 };
              hit._activeCell = cell;
              openInlineShapeTextEditor(hit, e.clientX, e.clientY, { row: cell.r, col: cell.c });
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
      cursorStyleEl.textContent = cur ? `.chart-gui-wrapper, .chart-gui-wrapper *, .layout__area--center canvas { cursor: ${cur} !important; }` : "";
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
        const isShapeTextVisible = sh.text || state.selectedIds.has(sh.id) && state.hoverId === sh.id;
        if (isShapeTextVisible && typeof hitTestShapeText === "function" && hitTestShapeText(sh, sx, sy) && !["text", "textnote", "pricenote", "note", "callout", "comment", "signpost"].includes(sh.tool)) {
          return { hoverId: sh.id, cursor: sh.locked || state.config.lockAll ? "default" : "text" };
        }
        if (hitTest(sh, sx, sy)) {
          return { hoverId: sh.id, cursor: sh.locked || state.config.lockAll ? "pointer" : "grab" };
        }
      }
      return { hoverId: null, cursor: "" };
    }
    window.addEventListener(
      "mousemove",
      (e) => {
        if (state.draggingUiBar) {
          state.hoverId = null;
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
          if (draftElapsed > 150 && draftDist > 14 || draftDist > 48) {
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
              const evs = (
                /** @type {any} */
                e.getCoalescedEvents ? (
                  /** @type {any} */
                  e.getCoalescedEvents()
                ) : [e]
              );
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
              const oldTpP = oldEntryP != null && slP != null ? isLong ? oldEntryP + Math.abs(oldEntryP - slP) * rr : oldEntryP - Math.abs(oldEntryP - slP) * rr : null;
              const riskPx = Math.max(Math.abs(bOld.y - aOld.y), 1);
              const tpY = isLong ? aOld.y - riskPx * rr : aOld.y + riskPx * rr;
              const slY = isLong ? aOld.y + riskPx : aOld.y - riskPx;
              ny = isLong ? Math.max(tpY + 2, Math.min(slY - 2, ny)) : Math.max(slY + 2, Math.min(tpY - 2, ny));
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
          setChartCursor(hover.cursor);
        } else {
          state.hoverId = null;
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
        if (e.target && /** @type {HTMLElement} */
        (e.target.tagName === "INPUT" || /** @type {HTMLElement} */
        e.target.tagName === "TEXTAREA" || /** @type {HTMLElement} */
        e.target.isContentEditable)) {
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
        if (matchSc("redo") || (e.ctrlKey || e.metaKey) && k === "z" && e.shiftKey) {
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
          const target = (
            /** @type {any} */
            e.target
          );
          if (!target || !target.closest) return;
          if (target.closest('[data-name="take-a-snapshot"], [aria-label*="snapshot" i]')) {
            snapshotMenuOpenUntil = Date.now() + 1e4;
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
          if (e.code === "KeyS" && (e.altKey || e.ctrlKey && e.shiftKey)) {
            snapshotPendingUntil = Date.now() + 4500;
          }
        },
        true
      );
      function refineCanvasOffset(tctx, targetCanvas, dx, dy, dw, dh) {
        if (!chartPane) return { dx, dy };
        let cctx = null;
        try {
          cctx = chartPane.getContext("2d");
        } catch {
        }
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
                sad += Math.abs(sData[si] - tData[ti]) + Math.abs(sData[si + 1] - tData[ti + 1]) + Math.abs(sData[si + 2] - tData[ti + 2]);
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
          if (cr.width >= 24 && cr.width <= 180 && Math.abs(cr.top - oRect.top) <= 3 && Math.abs(cr.height - oRect.height) <= 3 && Math.abs(cr.right - oRect.left) <= 4) {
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
        const scale = Math.abs(rawScale - dpr) < 0.05 ? dpr : Math.abs(rawScale - 1) < 0.05 ? 1 : rawScale;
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
          } catch {
          }
        }
        if (typeof renderOverlayNow === "function") {
          try {
            renderOverlayNow();
          } catch {
          }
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
        } catch {
        }
      }
      const origToDataURL = HTMLCanvasElement.prototype.toDataURL;
      HTMLCanvasElement.prototype.toDataURL = function(...args) {
        compositeOverlayOnto(this);
        return origToDataURL.apply(this, args);
      };
      const origToBlob = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function(...args) {
        compositeOverlayOnto(this);
        return origToBlob.apply(this, args);
      };
      if (typeof OffscreenCanvas !== "undefined" && OffscreenCanvas.prototype.convertToBlob) {
        const origConvertToBlob = OffscreenCanvas.prototype.convertToBlob;
        OffscreenCanvas.prototype.convertToBlob = function(...args) {
          compositeOverlayOnto(this);
          return origConvertToBlob.apply(this, args);
        };
      }
    })();
    const TV_AD_STYLE_ID = "tvd-block-ads-style";
    const TV_PAYWALL_FLAG = "tvd_paid_only_access";
    const TV_SAFE_DIALOGS = /* @__PURE__ */ new Set([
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
      "rename-dialog"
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
      } catch {
      }
    }
    function hideTvAdElement(el2) {
      if (!el2 || el2.closest("#tvd-root, [class*='tvd-'], [id^='tvd-']") || el2.id && el2.id.startsWith("tvd-")) return;
      if (el2.id === "overlap-manager-root" || el2.getAttribute("data-name") === "overlap-manager-root") return;
      const closeBtn = el2.querySelector('button[data-name="close"], button[aria-label="Close" i], [data-role="close-button"], [class*="close" i]');
      if (closeBtn && typeof closeBtn.click === "function") closeBtn.click();
      let target = el2;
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
      el2.style.setProperty("display", "none", "important");
    }
    let lastAdScanAt = 0;
    let lastConnRestoreAt = 0;
    function findRestoreConnectionBtn(el2) {
      const btns = el2.querySelectorAll("button, [role='button']");
      for (const b of btns) {
        const t = (b.textContent || "").trim().toLowerCase();
        if (/restore connection|reconnect|khôi phục kết nối/.test(t)) return b;
      }
      return null;
    }
    function dismissTvPopupsAndAds(force) {
      if (state.config.blockTvAds === false || document.hidden) return;
      const now = performance.now();
      if (!force && now - lastAdScanAt < 1500) return;
      lastAdScanAt = now;
      const nodes = document.querySelectorAll('[role="dialog"], [data-dialog-name], [data-name*="dialog" i], [data-role="toast-container"] > *, [class*="toast" i], [class*="promo" i], [class*="banner" i], [class*="adBadge" i], [class*="ad-badge" i]');
      for (const el2 of nodes) {
        if (el2.closest("#tvd-root, [class*='tvd-'], [id^='tvd-']") || el2.id && el2.id.startsWith("tvd-")) continue;
        const dn = (el2.getAttribute("data-dialog-name") || el2.getAttribute("data-name") || "").toLowerCase();
        if (TV_SAFE_DIALOGS.has(dn)) continue;
        const rawTxt = (el2.textContent || "").trim();
        const restoreBtn = findRestoreConnectionBtn(el2);
        if (restoreBtn || /closed this connection|exceeded your plan.?s limits|khôi phục kết nối/i.test(rawTxt)) {
          el2.style.removeProperty("display");
          if (restoreBtn && document.hasFocus() && now - lastConnRestoreAt > 15e3) {
            lastConnRestoreAt = now;
            restoreBtn.click();
          }
          continue;
        }
        const isPromoAttr = /gopro|go-pro|trial|promo|upgrade|paywall|paid-only|black-friday|cyber-monday|special-offer|upsell|toast-ad/.test(dn);
        const hasPromoLink = !!el2.querySelector('a[href*="/pricing"], a[href*="/gopro"], a[href*="/black-friday"], a[href*="/cyber-monday"]');
        const hasAdIframe = !!el2.querySelector('iframe[src*="doubleclick"], iframe[src*="googlesyndication"], iframe[src*="adservice"], iframe[id*="google_ads"], iframe[title*="ad" i]');
        const isToast = el2.matches('[data-role="toast-container"] > *, [class*="toast" i]');
        let isEmptyAdToast = false;
        if (isToast && rawTxt.length <= 3 && el2.querySelector('button, [role="button"], [class*="close" i]')) {
          const r = el2.getBoundingClientRect();
          if (r.width >= 140 && r.height >= 50) isEmptyAdToast = true;
        }
        let isPromoText = false;
        if (!isPromoAttr && !hasPromoLink && !hasAdIframe && !isEmptyAdToast) {
          const txt = rawTxt.toLowerCase();
          if (txt.length > 0 && txt.length < 1500) {
            isPromoText = /desktop paid-only|paid-only access|30-day free trial|try free for 30 days|upgrade to a paid plan|more indicators per chart|unlock all features|black friday|cyber monday|get 30 days free|look first\s*\/\s*then leap|create a free account|join for free/.test(txt);
          }
        }
        if (!isPromoAttr && !hasPromoLink && !hasAdIframe && !isEmptyAdToast && !isPromoText) continue;
        hideTvAdElement(el2);
      }
      try {
        const snap = document.evaluate(
          './/text()[normalize-space(.)="AD" or normalize-space(.)="Ad" or normalize-space(.)="ad" or normalize-space(.)="Sponsored"]',
          document.body,
          null,
          XPathResult.UNORDERED_NODE_SNAPSHOT_TYPE,
          null
        );
        for (let i = 0; i < snap.snapshotLength; i++) {
          let cur = snap.snapshotItem(i).parentElement;
          let card = null;
          for (let depth = 0; cur && depth < 10; depth++) {
            if (cur === document.body || cur.id === "tvd-root" || cur.classList.contains("layout__area--center")) break;
            const r = cur.getBoundingClientRect();
            if (r.width >= 160 && r.width <= 680 && r.height >= 50 && r.height <= 360 && cur.querySelector("button, a[href]")) {
              card = cur;
            }
            cur = cur.parentElement;
          }
          if (card) hideTvAdElement(card);
        }
      } catch {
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
          '[class*="toast" i]:has(iframe[src*="googlesyndication"])'
        ].join(",") + "{display:none!important;}";
        (document.head || document.documentElement).appendChild(st);
      }
      dismissTvPopupsAndAds(true);
    }
    loadDb();
    try {
      syncTvPresets();
    } catch {
    }
    try {
      if (typeof syncTvFavorites === "function" && syncTvFavorites() && typeof refreshFavBar === "function") refreshFavBar();
    } catch {
    }
    try {
      applyTvAdBlocker();
    } catch {
    }
    let legacyMigrated = migrateLegacyShapes();
    state.ticker = detectTicker();
    refreshStatus();
    if (typeof MutationObserver !== "undefined" && document.body) {
      let adCheckQueued = false;
      const adObs = new MutationObserver(() => {
        if (state.config.blockTvAds === false || document.hidden || adCheckQueued) return;
        adCheckQueued = true;
        setTimeout(() => {
          adCheckQueued = false;
          dismissTvPopupsAndAds();
        }, 500);
      });
      adObs.observe(document.body, { childList: true, subtree: true });
    }
    window.addEventListener("focus", () => {
      dismissTvPopupsAndAds(true);
    });
    setInterval(() => {
      if (document.hidden) return;
      if (!legacyMigrated) legacyMigrated = migrateLegacyShapes();
      dismissTvPopupsAndAds();
      const t = detectTicker();
      if (t !== state.ticker) {
        const prevTicker = state.ticker;
        state.ticker = t;
        onFeatureTickerChange(prevTicker, t);
        state.selectedId = null;
        if (typeof syncState !== "undefined" && syncState.active && syncState.ticker && typeof sameTicker === "function" && sameTicker(t, syncState.ticker) && t !== syncState.ticker && Array.isArray(state.db[syncState.ticker])) {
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
      } catch {
      }
      const el2 = document.querySelector(".layout__area--center") || document.body;
      const c = getComputedStyle(el2).backgroundColor;
      return c && c !== "rgba(0, 0, 0, 0)" && c !== "transparent" ? c : "#131722";
    }
    function drawReplayMask() {
      if (!state.replay || !state.replay.active || !frameTv) return;
      const targetIdx = state.replay.picking ? state.replay.hoverIdx : state.replay.cutTime != null ? timeToBarIndex(frameTv, state.replay.cutTime) : null;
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
          const ys = [bar[1], bar[2], bar[3], bar[4]].map((p) => frameTv.ps.priceToCoordinate(p, frameTv.fv)).filter((y) => Number.isFinite(y));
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
    function renderOverlayNow() {
      if (!state.visible || state.drawingsHidden) {
        if (!wasOverlayCleared) {
          ctx.clearRect(0, 0, chartRect.width, chartRect.height);
          if (axisRect.width > 0) axisCtx.clearRect(0, 0, axisRect.width, axisRect.height);
          wasOverlayCleared = true;
        }
        return;
      }
      wasOverlayCleared = false;
      frameTv = tvChart();
      if (frameTv) {
        try {
          evaluateShapeAlerts(frameTv);
        } catch {
        }
      }
      if (!legacyMigrated && frameTv) legacyMigrated = migrateLegacyShapes();
      syncOverlayBounds();
      ctx.clearRect(0, 0, chartRect.width, chartRect.height);
      if (axisRect.width > 0) axisCtx.clearRect(0, 0, axisRect.width, axisRect.height);
      try {
        drawReplayMask();
      } catch {
      }
      const frameRes = frameTv && frameTv.c && frameTv.c.resolution ? String(frameTv.c.resolution() || "").toUpperCase() : "";
      for (const s of getShapes()) {
        if (!isShapeVisible(s, frameRes)) continue;
        try {
          drawShapeClearOfCandles(s, s.id === state.selectedId || state.selectedIds.has(s.id), s.id === state.hoverId);
        } catch (e) {
          try {
            ctx.restore();
          } catch {
          }
          reportRenderError(`shape ${s.tool}`, e);
        }
      }
      try {
        runFeatureFrame(frameTv);
      } catch (e) {
        reportRenderError("add-ons", e);
      }
      try {
        drawRuler(frameTv);
      } catch (e) {
        reportRenderError("ruler", e);
      }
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
    const renderErrors = { count: 0, last: "", seen: /* @__PURE__ */ new Set() };
    function reportRenderError(where, e) {
      const msg = `${where}: ${e && e.message ? e.message : e}`;
      renderErrors.count++;
      renderErrors.last = msg;
      if (renderErrors.seen.has(msg) || renderErrors.seen.size > 50) return;
      renderErrors.seen.add(msg);
      try {
        overlayLog("error", "RENDER", msg + (e && e.stack ? ` | ${String(e.stack).split("\n").slice(1, 3).join(" ").trim()}` : ""));
      } catch {
      }
    }
    let lastFrameAt = 0;
    function frame() {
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
    requestAnimationFrame(frame);
    window.__TV_DRAW_PRO__ = {
      build: typeof NLL_BUILD !== "undefined" ? NLL_BUILD : "",
      /** Read by the launcher to check the overlay is alive and drawing on a chart. */
      health: () => {
        let chart = false;
        try {
          chart = !!tvChart();
        } catch {
        }
        return {
          version: typeof NLL_VERSION !== "undefined" ? NLL_VERSION : "",
          build: typeof NLL_BUILD !== "undefined" ? NLL_BUILD : "",
          chart,
          shapes: (() => {
            try {
              return getShapes().length;
            } catch {
              return -1;
            }
          })(),
          frameAgoMs: lastFrameAt ? Date.now() - lastFrameAt : -1,
          hidden: !!document.hidden,
          renderErrors: renderErrors.count,
          lastError: renderErrors.last
        };
      },
      toggle: () => {
        state.visible = !state.visible;
        statusPill.style.display = state.visible && !window.__TV_DRAW_MOBILE__ ? "flex" : "none";
        overlay.style.display = state.visible ? "block" : "none";
        axisOverlay.style.display = state.visible && axisRect.width > 0 ? "block" : "none";
        if (!state.visible) {
          propBar.style.display = "none";
          closePopover();
        } else {
          refreshPropBar();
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
      openQrShare: () => {
        if (typeof openQrShareModal === "function") openQrShareModal();
      },
      openQrModal: () => {
        if (typeof openQrShareModal === "function") openQrShareModal();
      },
      createSyncShare: (mode) => typeof createSyncShare === "function" ? createSyncShare(mode) : null,
      joinSyncRoom: (idOrUrl) => typeof joinSyncRoom === "function" ? joinSyncRoom(idOrUrl) : null,
      stopSyncShare: () => {
        if (typeof stopSyncShare === "function") stopSyncShare();
      },
      backToSyncChart: () => typeof backToSyncChart === "function" ? backToSyncChart() : false,
      getSyncState: () => typeof syncState !== "undefined" ? { ...syncState } : null,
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
        count: getShapes().length
      })
    };
    (() => {
      let touchSession = null;
      let lastTap = { time: 0, x: 0, y: 0 };
      function emitMouse(target, type, clientX, clientY) {
        const evt = new MouseEvent(type, {
          bubbles: true,
          cancelable: true,
          clientX,
          clientY,
          button: 0,
          buttons: type === "mouseup" ? 0 : 1
        });
        target.dispatchEvent(evt);
      }
      function hasInteractiveShapeAt(clientX, clientY) {
        const rect = overlay.getBoundingClientRect();
        const sx = clientX - rect.left;
        const sy = clientY - rect.top;
        const shapes = getShapes();
        const curRes = getCurrentResolution();
        const sel = getSelectedShape();
        if (sel && isShapeVisible(sel, curRes) && !sel.locked && !state.config.lockAll) {
          if (hitTestBoxHandle(sel, sx, sy) || hitTestPoint(sel, sx, sy) !== -1) return sel;
        }
        for (let i = shapes.length - 1; i >= 0; i--) {
          const sh = shapes[i];
          if (!isShapeVisible(sh, curRes)) continue;
          if (!sh.locked && !state.config.lockAll) {
            if (hitTestBoxHandle(sh, sx, sy) || hitTestPoint(sh, sx, sy) !== -1) return sh;
          }
          if (hitTest(sh, sx, sy)) return sh;
        }
        return null;
      }
      function clearTouchTimers() {
        if (touchSession && touchSession.longPressTimer) {
          clearTimeout(touchSession.longPressTimer);
          touchSession.longPressTimer = null;
        }
      }
      let savedTouchCss = null;
      function lockTouchScroll() {
        if (savedTouchCss) return;
        const docEl = document.documentElement;
        savedTouchCss = {
          touchAction: docEl.style.touchAction,
          overscrollBehavior: docEl.style.overscrollBehavior
        };
        docEl.style.touchAction = "none";
        docEl.style.overscrollBehavior = "none";
      }
      function unlockTouchScroll() {
        if (!savedTouchCss) return;
        const docEl = document.documentElement;
        docEl.style.touchAction = savedTouchCss.touchAction;
        docEl.style.overscrollBehavior = savedTouchCss.overscrollBehavior;
        savedTouchCss = null;
      }
      function cancelTouchSession() {
        if (!touchSession) return;
        clearTouchTimers();
        unlockTouchScroll();
        if (touchSession.captured && !(touchSession.isDrawMode && state.draft)) {
          emitMouse(window, "mouseup", touchSession.lastX, touchSession.lastY);
        }
        touchSession = null;
      }
      window.addEventListener(
        "touchstart",
        (e) => {
          if (state.nativeTvMode || !state.visible || state.drawingsHidden) return;
          if (modalCtx || popover.contains(
            /** @type {Node} */
            e.target
          ) || isUiTarget(e.target)) return;
          if (e.touches.length > 1) {
            cancelTouchSession();
            return;
          }
          const t = e.touches[0];
          if (!t || !isChartAreaTarget(e.target) || !isInsideChart(t.clientX, t.clientY)) return;
          const isDrawMode = state.tool !== "cursor";
          const hitShape = isDrawMode ? null : hasInteractiveShapeAt(t.clientX, t.clientY);
          const shouldCapture = isDrawMode || Boolean(hitShape);
          touchSession = {
            id: t.identifier,
            startX: t.clientX,
            startY: t.clientY,
            lastX: t.clientX,
            lastY: t.clientY,
            startTime: Date.now(),
            moved: false,
            captured: shouldCapture,
            isDrawMode,
            hitShape,
            longPressed: false,
            longPressTimer: null
          };
          if (shouldCapture) {
            lockTouchScroll();
            e.preventDefault();
            e.stopPropagation();
            emitMouse(isDrawMode ? overlay : window, "mousedown", t.clientX, t.clientY);
            if (state.pathDraft || hitShape) {
              touchSession.longPressTimer = setTimeout(() => {
                if (!touchSession || touchSession.moved) return;
                touchSession.longPressed = true;
                if (state.pathDraft) {
                  emitMouse(overlay, "dblclick", touchSession.lastX, touchSession.lastY);
                } else if (touchSession.hitShape) {
                  setSingleSelection(touchSession.hitShape.id);
                  refreshPropBar();
                  openSettingsModal(touchSession.hitShape);
                }
              }, 480);
            }
          }
        },
        { passive: false, capture: true }
      );
      window.addEventListener(
        "touchmove",
        (e) => {
          if (!touchSession) return;
          if (e.touches.length > 1) {
            cancelTouchSession();
            return;
          }
          const t = Array.from(e.touches).find((item) => item.identifier === touchSession.id) || e.touches[0];
          if (!t) return;
          touchSession.lastX = t.clientX;
          touchSession.lastY = t.clientY;
          if (Math.hypot(t.clientX - touchSession.startX, t.clientY - touchSession.startY) > 8) {
            touchSession.moved = true;
            clearTouchTimers();
          }
          if (touchSession.captured) {
            e.preventDefault();
            e.stopPropagation();
            emitMouse(window, "mousemove", t.clientX, t.clientY);
          }
        },
        { passive: false, capture: true }
      );
      window.addEventListener(
        "touchend",
        (e) => {
          if (!touchSession) return;
          const session = touchSession;
          clearTouchTimers();
          unlockTouchScroll();
          touchSession = null;
          if (session.captured) {
            e.preventDefault();
            e.stopPropagation();
            if (!session.longPressed) {
              emitMouse(window, "mouseup", session.lastX, session.lastY);
              if (!session.isDrawMode && !session.moved) {
                const now = Date.now();
                if (now - lastTap.time < 320 && Math.hypot(session.lastX - lastTap.x, session.lastY - lastTap.y) < 24) {
                  emitMouse(window, "dblclick", session.lastX, session.lastY);
                  lastTap.time = 0;
                } else {
                  lastTap = { time: now, x: session.lastX, y: session.lastY };
                }
              }
            }
          } else if (!session.moved && Date.now() - session.startTime < 260) {
            if (state.selectedId || state.selectedIds.size) {
              clearSelection();
              refreshPropBar();
            }
          }
        },
        { passive: false, capture: true }
      );
      window.addEventListener("touchcancel", cancelTouchSession, { capture: true });
    })();
    const ALERT_HISTORY_KEY = "nll_alert_history_v1";
    const ALERT_SEEN_KEY = "nll_alert_seen_v1";
    const AM_DEFAULTS = {
      catchUp: "notify",
      // notify | log | ignore
      showNote: true,
      channels: {
        info: { popup: true, sound: false, telegram: false, browser: false },
        important: { popup: true, sound: true, telegram: true, browser: false },
        critical: { popup: true, sound: true, telegram: true, browser: true }
      }
    };
    function amCfg() {
      return featCfg("alertsMulti", AM_DEFAULTS);
    }
    function loadJsonLS(key, def) {
      try {
        const v = JSON.parse(localStorage.getItem(key) || "null");
        return v == null ? def : v;
      } catch {
        return def;
      }
    }
    function saveJsonLS(key, v) {
      try {
        localStorage.setItem(key, JSON.stringify(v));
      } catch {
      }
    }
    let alertHistory = loadJsonLS(ALERT_HISTORY_KEY, []);
    const lastSeenBarTime = loadJsonLS(ALERT_SEEN_KEY, {});
    function recordAlertHistory(entry) {
      alertHistory.push(entry);
      if (alertHistory.length > 1e3) alertHistory = alertHistory.slice(-1e3);
      saveJsonLS(ALERT_HISTORY_KEY, alertHistory);
    }
    function hhmmNow(d) {
      return d.getHours() * 60 + d.getMinutes();
    }
    function inWindow(minNow, from, to) {
      const f = hhmmToMin(from), t = hhmmToMin(to);
      if (f == null || t == null || f === t) return false;
      return f < t ? minNow >= f && minNow < t : minNow >= f || minNow < t;
    }
    function activeSessionConfig() {
      for (const list of Object.values(state.db || {})) {
        if (!Array.isArray(list)) continue;
        const s = list.find((x) => x && x.tool === "sessions");
        if (s) return { sessions: s.sessions || DEFAULT_SESSIONS, tz: s.sessTz || "America/New_York" };
      }
      return { sessions: DEFAULT_SESSIONS, tz: "America/New_York" };
    }
    function currentSessionKeys(nowMs) {
      const { sessions, tz } = activeSessionConfig();
      const { minutes } = tzParts(nowMs / 1e3, tz);
      const out = [];
      for (const s of sessions) {
        const a = hhmmToMin(s.start), b = hhmmToMin(s.end);
        if (a == null || b == null || a === b) continue;
        const inside = a < b ? minutes >= a && minutes < b : minutes >= a || minutes < b;
        if (inside) out.push(s.key);
      }
      return out;
    }
    function alertGate(x, ctx2) {
      if (!x) return { allow: true, quiet: false };
      if (x.expireAt && ctx2.nowMs > x.expireAt) return { allow: false, reason: "expired" };
      if (Array.isArray(x.weekdays) && x.weekdays.length && !x.weekdays.includes(ctx2.weekday)) return { allow: false, reason: "weekday" };
      if (Array.isArray(x.sessions) && x.sessions.length && !x.sessions.some((k) => ctx2.sessionKeys.includes(k))) return { allow: false, reason: "session" };
      if (x.cooldownMin > 0 && ctx2.lastFireMs && ctx2.nowMs - ctx2.lastFireMs < x.cooldownMin * 6e4) return { allow: false, reason: "cooldown" };
      if (x.maxPerDay > 0 && ctx2.firesToday >= x.maxPerDay) return { allow: false, reason: "maxPerDay" };
      if (x.requiresId) {
        const win = (x.requiresWithinMin > 0 ? x.requiresWithinMin : 60) * 6e4;
        if (!ctx2.requiredLastFireMs || ctx2.nowMs - ctx2.requiredLastFireMs > win) return { allow: false, reason: "chain" };
      }
      const quiet = !!(x.quietFrom && x.quietTo && inWindow(ctx2.minuteOfDay, x.quietFrom, x.quietTo));
      return { allow: true, quiet };
    }
    function lastFireOf(shapeId) {
      for (let i = alertHistory.length - 1; i >= 0; i--) if (alertHistory[i].shapeId === shapeId && !alertHistory[i].blocked) return alertHistory[i].ms;
      return 0;
    }
    function firesTodayOf(shapeId, nowMs) {
      const d0 = new Date(nowMs);
      d0.setHours(0, 0, 0, 0);
      return alertHistory.filter((h) => h.shapeId === shapeId && !h.blocked && h.ms >= d0.getTime()).length;
    }
    function alertsMultiBeforeFire(shape, nowMs) {
      const x = shape.alert && shape.alert.x;
      const d = new Date(nowMs);
      const res = alertGate(x, {
        nowMs,
        firesToday: firesTodayOf(shape.id, nowMs),
        lastFireMs: lastFireOf(shape.id),
        sessionKeys: x && x.sessions && x.sessions.length ? currentSessionKeys(nowMs) : [],
        weekday: d.getDay(),
        minuteOfDay: hhmmNow(d),
        requiredLastFireMs: x && x.requiresId ? lastFireOf(x.requiresId) : 0
      });
      if (!res.allow && res.reason === "expired" && shape.alert.enabled) {
        shape.alert.enabled = false;
        saveDb();
      }
      return res;
    }
    function formatAlertTemplate(tpl, vars) {
      return String(tpl || "").replace(/\{(\w+)\}/g, (m, k) => vars[k] != null ? String(vars[k]) : m);
    }
    function alertChannels(shape, quiet) {
      const al = shape.alert || {};
      const x = al.x || {};
      let ch = { popup: al.showPopup !== false, sound: al.playSound !== false, telegram: al.telegram !== false, browser: !!al.browserNotif };
      if (x.severity && amCfg().channels[x.severity]) ch = Object.assign({}, amCfg().channels[x.severity]);
      if (quiet) ch = { popup: ch.popup, sound: false, telegram: false, browser: false };
      return ch;
    }
    function alertsMultiAfterFire(shape, price, detail, nowMs, quiet) {
      const al = shape.alert || {};
      const x = al.x || {};
      const vars = { symbol: state.ticker, price, level: detail || "", tf: getCurrentResolution(), time: fmtTime(nowMs / 1e3, true), name: al.name || "", tool: trTool(shape.tool) };
      const text = x.template ? formatAlertTemplate(x.template, vars) : `${al.name || state.ticker} ${detail ? "· " + detail : ""}`.trim();
      recordAlertHistory({ ms: nowMs, ticker: state.ticker, shapeId: shape.id, tool: shape.tool, name: al.name || "", price, detail: detail || "", severity: x.severity || "", quiet: !!quiet, text });
      if (x.telegramPhoto && !quiet && typeof telegramTarget === "function" && telegramTarget() && alertChannels(shape, quiet).telegram) {
        runLauncherAction({
          action: "journal",
          clip: journalClip(),
          file_stem: `alert ${fmtTime(nowMs / 1e3, true).replace(/:/g, "-")} ${state.ticker}`,
          markdown: "",
          save: false,
          caption: `🔔 ${text}
${state.ticker} @ ${price}`,
          telegram: telegramTarget()
        }, 45e3);
      }
      return text;
    }
    const holdState = /* @__PURE__ */ new Map();
    function alertsMultiEvaluate(s, curPrice, prevClose, hasClosedBar, curTime, lastIdx, now) {
      const x = s.alert && s.alert.x;
      if (!x || !x.cond) return false;
      const bounds = getShapeAlertBoundsAtTime(s, curTime);
      if (!bounds) return true;
      const levels = bounds.type === "levels" ? bounds.levels.map((l) => ({ price: l.price, label: l.label })) : bounds.type === "line" ? [{ price: bounds.price, label: "" }] : [{ price: bounds.min, label: "min" }, { price: bounds.max, label: "max" }];
      if (x.cond === "touch") {
        const tick = tickSizeFor({}, getSymbolSpec());
        const tol = Math.max(1, x.tolTicks || 0) * tick;
        const hit = levels.find((l) => Math.abs(curPrice - l.price) <= tol);
        if (hit) fireShapeAlert(s, curPrice, lastIdx, now, hit.label || "touch");
        return true;
      }
      if ((x.cond === "hold_above" || x.cond === "hold_below") && hasClosedBar && Number.isFinite(prevClose)) {
        const n = Math.max(1, x.holdBars || 2);
        const ok = levels.some((l) => x.cond === "hold_above" ? prevClose > l.price : prevClose < l.price);
        const c = ok ? (holdState.get(s.id) || 0) + 1 : 0;
        holdState.set(s.id, c);
        if (c === n) fireShapeAlert(s, prevClose, lastIdx - 1, now, `${n} ${tr("amBars")}`);
      }
      return true;
    }
    let catchUpPending = null;
    function rememberLastBar(tv) {
      try {
        const bars = tv.series.bars();
        const v = bars.valueAt(bars.lastIndex());
        if (v && state.ticker) lastSeenBarTime[state.ticker] = v[0];
      } catch {
      }
    }
    tickerHooks.push((prev, next) => {
      if (!feat("alertsMulti")) return;
      saveJsonLS(ALERT_SEEN_KEY, lastSeenBarTime);
      catchUpPending = { ticker: next, since: lastSeenBarTime[next] || 0, at: Date.now() };
    });
    function findMissedAlerts(shapes, bars, since) {
      const out = [];
      for (const s of shapes) {
        const al = s.alert;
        if (!al || !al.enabled || !isAlertSupportedTool(s.tool)) continue;
        let prev = null;
        let prevInside = null;
        for (const b of bars) {
          if (b.t <= since) {
            prev = b.c;
            continue;
          }
          if (prev == null) {
            prev = b.c;
            continue;
          }
          const bounds = getShapeAlertBoundsAtTime(s, b.t);
          const res = checkAlertCondition(al.condition, bounds, b.c, prev, prevInside);
          if (bounds && bounds.type === "range" && prevInside === null) prevInside = prev >= bounds.min && prev <= bounds.max;
          if (res.matched) {
            out.push({ shape: s, price: b.c, time: b.t, detail: res.detail || "" });
            break;
          }
          prevInside = res.inside;
          prev = b.c;
        }
      }
      return out;
    }
    function runCatchUp(tv) {
      if (!catchUpPending || catchUpPending.ticker !== state.ticker) return;
      if (Date.now() - catchUpPending.at < 1500) return;
      const since = catchUpPending.since;
      catchUpPending = null;
      const mode = amCfg().catchUp;
      if (!since || mode === "ignore") return;
      let bars = [];
      try {
        const b = tv.series.bars();
        bars = readBars(tv, Math.max(b.firstIndex(), b.lastIndex() - 5e3), b.lastIndex() - 1);
      } catch {
        return;
      }
      for (const m of findMissedAlerts(getShapes(), bars, since)) {
        const detail = `${tr("amCatchUp")} ${fmtTime(m.time)}${m.detail ? " · " + m.detail : ""}`;
        if (mode === "notify") fireShapeAlert(m.shape, m.price, -1, Date.now(), detail);
        else recordAlertHistory({ ms: Date.now(), ticker: state.ticker, shapeId: m.shape.id, tool: m.shape.tool, name: m.shape.alert && m.shape.alert.name || "", price: m.price, detail, severity: "", quiet: true, text: detail });
      }
    }
    frameHooks.push((tv) => {
      if (!feat("alertsMulti") || !tv) return;
      rememberLastBar(tv);
      runCatchUp(tv);
    });
    setInterval(() => {
      if (feat("alertsMulti")) saveJsonLS(ALERT_SEEN_KEY, lastSeenBarTime);
    }, 3e4);
    function renderAlertExtras(body, draft, shape, addField) {
      draft.x = Object.assign({}, draft.x || {});
      const x = draft.x;
      if (amCfg().showNote) {
        body.appendChild(el("div", "font-size:11.5px;color:#f0b90b;margin:8px 0 4px;line-height:1.45;", feat("backgroundPrices") ? tr("amNoteBg") : tr("amNote")));
      }
      body.appendChild(el("div", "font-weight:600;margin:10px 0 4px;color:#e0e3eb;", tr("amAdvanced")));
      addField(tr("amCondition"), (c) => {
        c.appendChild(selectInput([["", tr("amCondDefault")], ["touch", tr("amCondTouch")], ["hold_above", tr("amCondHoldAbove")], ["hold_below", tr("amCondHoldBelow")]], x.cond || "", (v) => {
          x.cond = v;
        }));
        c.appendChild(el("span", "color:#787b86;", tr("amTolTicks")));
        c.appendChild(numInput(x.tolTicks ?? 5, (v) => {
          x.tolTicks = v;
        }, "1", 56));
        c.appendChild(el("span", "color:#787b86;", tr("amHoldBars")));
        c.appendChild(numInput(x.holdBars ?? 2, (v) => {
          x.holdBars = v;
        }, "1", 50));
      });
      addField(tr("amSessions"), (c) => {
        const cur = new Set(x.sessions || []);
        for (const s of activeSessionConfig().sessions) {
          const lb = el("label", "display:inline-flex;align-items:center;gap:3px;margin-right:6px;");
          lb.appendChild(checkInput(cur.has(s.key), (v) => {
            if (v) cur.add(s.key);
            else cur.delete(s.key);
            x.sessions = Array.from(cur);
          }));
          lb.appendChild(document.createTextNode(s.name));
          c.appendChild(lb);
        }
      });
      addField(tr("amWeekdays"), (c) => {
        const cur = new Set(x.weekdays || []);
        tr("amWeekdayNames").split(",").forEach((nm, i) => {
          const lb = el("label", "display:inline-flex;align-items:center;gap:2px;margin-right:4px;");
          lb.appendChild(checkInput(cur.has(i), (v) => {
            if (v) cur.add(i);
            else cur.delete(i);
            x.weekdays = Array.from(cur).sort();
          }));
          lb.appendChild(document.createTextNode(nm));
          c.appendChild(lb);
        });
      });
      addField(tr("amQuiet"), (c) => {
        const mk = (val, set) => {
          const t = document.createElement("input");
          t.type = "time";
          t.className = "tvd-input";
          t.value = val || "";
          t.onchange = () => set(t.value);
          return t;
        };
        c.appendChild(mk(x.quietFrom, (v) => {
          x.quietFrom = v;
        }));
        c.appendChild(el("span", "color:#787b86;", "→"));
        c.appendChild(mk(x.quietTo, (v) => {
          x.quietTo = v;
        }));
      });
      addField(tr("amLimits"), (c) => {
        c.appendChild(el("span", "color:#787b86;", tr("amCooldown")));
        c.appendChild(numInput(x.cooldownMin ?? "", (v) => {
          x.cooldownMin = v || 0;
        }, "1", 56));
        c.appendChild(el("span", "color:#787b86;", tr("amMaxDay")));
        c.appendChild(numInput(x.maxPerDay ?? "", (v) => {
          x.maxPerDay = v || 0;
        }, "1", 50));
      });
      addField(tr("amExpire"), (c) => {
        const t = document.createElement("input");
        t.type = "datetime-local";
        t.className = "tvd-input";
        if (x.expireAt) {
          const d = new Date(x.expireAt - (/* @__PURE__ */ new Date()).getTimezoneOffset() * 6e4);
          t.value = d.toISOString().slice(0, 16);
        }
        t.onchange = () => {
          x.expireAt = t.value ? new Date(t.value).getTime() : 0;
        };
        c.appendChild(t);
      });
      addField(tr("amChain"), (c) => {
        const opts = [["", "—"]];
        for (const s of getShapes()) if (s.id !== shape.id && s.alert) opts.push([String(s.id), s.alert.name || trTool(s.tool)]);
        c.appendChild(selectInput(opts, x.requiresId ? String(x.requiresId) : "", (v) => {
          const found = getShapes().find((s) => String(s.id) === v);
          x.requiresId = found ? found.id : 0;
        }));
        c.appendChild(el("span", "color:#787b86;", tr("amWithinMin")));
        c.appendChild(numInput(x.requiresWithinMin ?? 60, (v) => {
          x.requiresWithinMin = v || 60;
        }, "1", 56));
      });
      addField(tr("amSeverity"), (c) => {
        c.appendChild(selectInput([["", tr("amSevCustom")], ["info", tr("amSevInfo")], ["important", tr("amSevImportant")], ["critical", tr("amSevCritical")]], x.severity || "", (v) => {
          x.severity = v;
        }));
      });
      addField(tr("amTemplate"), (c) => {
        c.appendChild(textInput(x.template || "", (v) => {
          x.template = v;
        }, 230, "{symbol} {level} @ {price} ({tf}, {time})"));
      });
      addField(tr("amTelegramPhoto"), (c) => {
        c.appendChild(checkInput(x.telegramPhoto, (v) => {
          x.telegramPhoto = v;
        }));
      });
    }
    function alertStatus(ticker, s) {
      const al = s.alert;
      const x = al.x || {};
      if (x.expireAt && Date.now() > x.expireAt) return tr("amStExpired");
      if (!al.enabled) return lastFireOf(s.id) ? tr("amStFired") : tr("amStOff");
      if (ticker === state.ticker) return tr("amStRunning");
      if (feat("backgroundPrices") && featureHooks.bgCovers && featureHooks.bgCovers(ticker)) return tr("amStBackground");
      return tr("amStPaused");
    }
    function renderAlertsPanel(body, api) {
      const rows = [];
      for (const [ticker, list] of Object.entries(state.db || {})) {
        if (!Array.isArray(list)) continue;
        for (const s of list) {
          if (!s || !s.alert) continue;
          const last = lastFireOf(s.id);
          const toggle = checkInput(s.alert.enabled, (v) => {
            s.alert.enabled = v;
            saveDb();
            api.refresh();
          });
          rows.push([ticker, s.alert.name || trTool(s.tool), s.alert.x && s.alert.x.cond || s.alert.condition || "", alertStatus(ticker, s), last ? fmtTime(last / 1e3, true) : "", toggle]);
        }
      }
      body.appendChild(el("div", "font-size:11.5px;color:#787b86;margin-bottom:6px;", feat("backgroundPrices") ? tr("amNoteBg") : tr("amNote")));
      body.appendChild(rows.length ? table([tr("amColSymbol"), tr("amColName"), tr("amColCond"), tr("amColStatus"), tr("amColLast"), tr("amColOn")], rows) : el("div", "color:#787b86;", tr("amNone")));
      body.appendChild(section(tr("amHistory")));
      const hist = alertHistory.slice(-60).reverse();
      body.appendChild(hist.length ? table([tr("amColTime"), tr("amColSymbol"), tr("amColName"), tr("amColPrice"), tr("amColDetail")], hist.map((h) => [fmtTime(h.ms / 1e3, true), h.ticker, h.name, h.price, h.detail + (h.quiet ? " (" + tr("amQuietShort") + ")" : "")])) : el("div", "color:#787b86;", tr("amNoHistory")));
      body.appendChild(el("div", "margin-top:8px;"));
      body.appendChild(btn(tr("exportCsv"), () => {
        downloadText("alert-history.csv", toCsv([["time", "symbol", "name", "tool", "price", "detail", "severity", "quiet"], ...alertHistory.map((h) => [new Date(h.ms).toISOString(), h.ticker, h.name, h.tool, h.price, h.detail, h.severity, h.quiet ? 1 : 0])]), "text/csv");
      }));
      body.appendChild(btn(tr("amClearHistory"), () => {
        alertHistory = [];
        saveJsonLS(ALERT_HISTORY_KEY, alertHistory);
        api.refresh();
      }));
      const cfg = amCfg();
      body.appendChild(section(tr("amSettings")));
      body.appendChild(row(tr("amCatchUpMode"), selectInput([["notify", tr("amCatchNotify")], ["log", tr("amCatchLog")], ["ignore", tr("amCatchIgnore")]], cfg.catchUp, (v) => {
        cfg.catchUp = v;
        saveFeatCfg();
      })));
      body.appendChild(row(tr("amShowNote"), checkInput(cfg.showNote, (v) => {
        cfg.showNote = v;
        saveFeatCfg();
      })));
      for (const sev of ["info", "important", "critical"]) {
        const ch = cfg.channels[sev];
        const mk = (k) => {
          const lb = el("label", "display:inline-flex;gap:3px;align-items:center;margin-right:6px;");
          lb.appendChild(checkInput(ch[k], (v) => {
            ch[k] = v;
            saveFeatCfg();
          }));
          lb.appendChild(document.createTextNode(tr("amCh_" + k)));
          return lb;
        };
        body.appendChild(row(tr("amSev" + sev[0].toUpperCase() + sev.slice(1)), mk("popup"), mk("sound"), mk("telegram"), mk("browser")));
      }
    }
    registerFeaturePanel("alertsMulti", "alerts", "amPanelTitle", () => openFloatingPanel("alerts", tr("amPanelTitle"), renderAlertsPanel, { width: 560, live: 3e3 }));
    const CD_DEFAULTS = {
      showCurrent: true,
      otherTfs: "15,60,240",
      // comma list of TradingView resolutions
      showSession: true,
      worldClocks: "",
      // e.g. "New York=America/New_York,London=Europe/London"
      corner: "br",
      // tl | tr | bl | br
      offsetX: 70,
      offsetY: 34,
      fontSize: 12,
      color: "#d1d4dc",
      bg: "rgba(19,23,34,0.82)",
      warnColor: "#f23645",
      warnSec: 30,
      preAlertCandleSec: 0,
      // beep N seconds before the current candle closes (0 = off)
      preAlertSessionMin: 0,
      // notice N minutes before a session/killzone opens (0 = off)
      preAlertSound: "chime",
      intradayOnly: false,
      showSeconds: true,
      dayCloseTz: "UTC",
      dayCloseTime: "00:00"
    };
    function cdCfg() {
      return featCfg("countdown", CD_DEFAULTS);
    }
    function nextCloseMs(nowMs, resMin, opts) {
      if (!(resMin > 0)) return null;
      const o = opts || {};
      const tz = o.dayCloseTz || "UTC";
      const anchor = hhmmToMin(o.dayCloseTime || "00:00") || 0;
      const p = tzParts(nowMs / 1e3, tz);
      const curSec = p.minutes * 60 + new Date(nowMs).getUTCSeconds();
      let sinceAnchor = curSec - anchor * 60;
      if (sinceAnchor < 0) sinceAnchor += 86400;
      const periodSec = Math.round(resMin * 60);
      if (resMin < 1440) {
        const left = periodSec - sinceAnchor % periodSec;
        const toAnchor = 86400 - sinceAnchor;
        return nowMs + Math.min(left, toAnchor) * 1e3;
      }
      if (resMin === 1440) return nowMs + (86400 - sinceAnchor) * 1e3;
      if (resMin === 10080) {
        const dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(String(p.weekday).slice(0, 3));
        let days = (8 - (dow < 0 ? 1 : dow)) % 7;
        if (sinceAnchor >= 0 && days === 0) days = 7;
        return nowMs + ((days - 1) * 86400 + (86400 - sinceAnchor)) * 1e3;
      }
      return null;
    }
    function sessionClock(nowMs, sessions, tz) {
      const { minutes } = tzParts(nowMs / 1e3, tz);
      const sec = new Date(nowMs).getUTCSeconds();
      let current = null;
      let next = null;
      for (const s of sessions || []) {
        if (!s || s.on === false) continue;
        const a = hhmmToMin(s.start), b = hhmmToMin(s.end);
        if (a == null || b == null || a === b) continue;
        const inside = a < b ? minutes >= a && minutes < b : minutes >= a || minutes < b;
        if (inside) {
          let left = b - minutes;
          if (left <= 0) left += 1440;
          const endsMs = nowMs + (left * 60 - sec) * 1e3;
          if (!current || endsMs < current.endsMs) current = { s, endsMs };
        }
        let until = a - minutes;
        if (until <= 0) until += 1440;
        const startsMs = nowMs + (until * 60 - sec) * 1e3;
        if (!next || startsMs < next.startsMs) next = { s, startsMs };
      }
      return { current, next };
    }
    function fmtLeft(ms, withSec) {
      const t = Math.max(0, Math.round(ms / 1e3));
      const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60;
      const p = (n) => String(n).padStart(2, "0");
      if (!withSec) return h ? `${h}:${p(m)}` : `${m}m`;
      return h ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
    }
    function tfLabel(res) {
      const m = resolutionMinutes(res);
      if (m >= 10080) return "1W";
      if (m >= 1440) return `${m / 1440}D`;
      if (m >= 60) return `${m / 60}h`;
      return `${m}m`;
    }
    let cdEl = null;
    const cdFired = /* @__PURE__ */ new Set();
    function cdPosition() {
      const c = cdCfg();
      const clip = journalClip() || { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
      const s = cdEl.style;
      s.left = s.right = s.top = s.bottom = "auto";
      if (c.corner[1] === "l") s.left = `${clip.x + c.offsetX}px`;
      else s.right = `${Math.max(0, window.innerWidth - (clip.x + clip.width) + c.offsetX)}px`;
      if (c.corner[0] === "t") s.top = `${clip.y + c.offsetY}px`;
      else s.bottom = `${Math.max(0, window.innerHeight - (clip.y + clip.height) + c.offsetY)}px`;
    }
    function cdTick() {
      if (!feat("countdown")) {
        if (cdEl) {
          cdEl.remove();
          cdEl = null;
        }
        return;
      }
      const c = cdCfg();
      const now = Date.now();
      const res = getCurrentResolution();
      const resMin = resolutionMinutes(res);
      if (c.intradayOnly && !(resMin > 0 && resMin < 1440)) {
        if (cdEl) cdEl.style.display = "none";
        return;
      }
      if (!cdEl) {
        cdEl = el("div", `position:fixed;z-index:2147482990;pointer-events:none;border-radius:6px;padding:5px 8px;font-variant-numeric:tabular-nums;line-height:1.5;font-family:${UI_FONT_STACK};`);
        document.body.appendChild(cdEl);
      }
      cdEl.style.display = "block";
      cdEl.style.background = c.bg;
      cdEl.style.color = c.color;
      cdEl.style.fontSize = `${c.fontSize}px`;
      cdPosition();
      const lines = [];
      const line = (label, ms, warnable) => {
        const left = ms - now;
        const warn = warnable && c.warnSec > 0 && left <= c.warnSec * 1e3;
        lines.push(`<div><span style="opacity:.7">${escapeHtml(label)}</span> <b style="color:${warn ? c.warnColor : "inherit"}">${fmtLeft(left, c.showSeconds)}</b></div>`);
      };
      const opts = { dayCloseTz: c.dayCloseTz, dayCloseTime: c.dayCloseTime };
      if (c.showCurrent && resMin > 0) {
        const ms = nextCloseMs(now, resMin, opts);
        if (ms) {
          line(`${tr("cdCandle")} ${tfLabel(res)}`, ms, true);
          if (c.preAlertCandleSec > 0) {
            const key = `c${ms}`;
            if (ms - now <= c.preAlertCandleSec * 1e3 && !cdFired.has(key)) {
              cdFired.add(key);
              playAlertSound(c.preAlertSound);
            }
          }
        }
      }
      for (const r of String(c.otherTfs || "").split(",").map((x) => x.trim()).filter(Boolean)) {
        const m = resolutionMinutes(r);
        if (!(m > 0) || m === resMin) continue;
        const ms = nextCloseMs(now, m, opts);
        if (ms) line(tfLabel(r), ms, false);
      }
      if (c.showSession) {
        const sc = activeSessionConfig();
        const { current, next } = sessionClock(now, sc.sessions, sc.tz);
        if (current) line(`${current.s.name} ${tr("cdEnds")}`, current.endsMs, false);
        if (next) {
          line(`${next.s.name} ${tr("cdStarts")}`, next.startsMs, false);
          if (c.preAlertSessionMin > 0) {
            const key = `s${next.s.key}${Math.round(next.startsMs / 6e4)}`;
            if (next.startsMs - now <= c.preAlertSessionMin * 6e4 && !cdFired.has(key)) {
              cdFired.add(key);
              playAlertSound(c.preAlertSound);
              showNotice(`${next.s.name} ${tr("cdStarts")} ${fmtLeft(next.startsMs - now, false)}`);
            }
          }
        }
      }
      for (const part of String(c.worldClocks || "").split(",").map((x) => x.trim()).filter(Boolean)) {
        const [name, tz] = part.includes("=") ? part.split("=") : [part.split("/").pop(), part];
        try {
          const t = new Intl.DateTimeFormat("en-GB", { timeZone: tz.trim(), hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(now));
          lines.push(`<div><span style="opacity:.7">${escapeHtml(name.trim())}</span> <b>${t}</b></div>`);
        } catch {
        }
      }
      if (cdFired.size > 200) cdFired.clear();
      cdEl.innerHTML = lines.join("") || "";
      cdEl.style.display = lines.length ? "block" : "none";
    }
    function escapeHtml(s) {
      return String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
    }
    setInterval(() => {
      try {
        cdTick();
      } catch {
      }
    }, 500);
    function renderCountdownPanel(body) {
      const c = cdCfg();
      const set = (k) => (v) => {
        c[k] = v;
        saveFeatCfg();
        cdTick();
      };
      body.appendChild(row(tr("cdShowCurrent"), checkInput(c.showCurrent, set("showCurrent"))));
      body.appendChild(row(tr("cdOtherTfs"), textInput(c.otherTfs, set("otherTfs"), 160, "15,60,240,1D")));
      body.appendChild(row(tr("cdShowSession"), checkInput(c.showSession, set("showSession"))));
      body.appendChild(row(tr("cdWorld"), textInput(c.worldClocks, set("worldClocks"), 260, "NY=America/New_York,LDN=Europe/London")));
      body.appendChild(row(tr("cdDayClose"), selectInput(SESSION_TIMEZONES.map((z) => [z, z]), c.dayCloseTz, set("dayCloseTz")), textInput(c.dayCloseTime, set("dayCloseTime"), 60, "00:00")));
      body.appendChild(section(tr("cdLook")));
      body.appendChild(row(tr("cdCorner"), selectInput([["tl", "↖"], ["tr", "↗"], ["bl", "↙"], ["br", "↘"]], c.corner, set("corner")), numInput(c.offsetX, set("offsetX"), "1", 56), numInput(c.offsetY, set("offsetY"), "1", 56)));
      body.appendChild(row(tr("cdFont"), numInput(c.fontSize, set("fontSize"), "1", 56), checkInput(c.showSeconds, set("showSeconds")), el("span", "", tr("cdSeconds"))));
      const color = (k) => {
        const i = document.createElement("input");
        i.type = "color";
        i.value = /^#/.test(c[k]) ? c[k] : "#131722";
        i.onchange = () => set(k)(i.value);
        return i;
      };
      body.appendChild(row(tr("cdColors"), color("color"), color("warnColor"), textInput(c.bg, set("bg"), 150)));
      body.appendChild(row(tr("cdIntradayOnly"), checkInput(c.intradayOnly, set("intradayOnly"))));
      body.appendChild(section(tr("cdWarn")));
      body.appendChild(row(tr("cdWarnSec"), numInput(c.warnSec, set("warnSec"), "1", 60)));
      body.appendChild(row(tr("cdPreCandle"), numInput(c.preAlertCandleSec, set("preAlertCandleSec"), "1", 60)));
      body.appendChild(row(tr("cdPreSession"), numInput(c.preAlertSessionMin, set("preAlertSessionMin"), "1", 60)));
      body.appendChild(row(tr("cdSound"), selectInput([["beep", "beep"], ["chime", "chime"], ["ding", "ding"], ["silent", "—"]], c.preAlertSound, set("preAlertSound"))));
    }
    registerFeaturePanel("countdown", "countdown", "cdPanelTitle", () => openFloatingPanel("countdown", tr("cdPanelTitle"), renderCountdownPanel, { width: 430 }));
    const TV_SHORTCUTS = {
      "Alt+H": "TV: Horizontal line",
      "Alt+V": "TV: Vertical line",
      "Alt+C": "TV: Cross line",
      "Alt+T": "TV: Trend line",
      "Alt+F": "TV: Fib retracement",
      "Alt+R": "TV: Reset chart",
      "Alt+A": "TV: Add alert",
      "Alt+I": "TV: Invert scale",
      "Alt+L": "TV: Log scale",
      "Alt+P": "TV: Percent scale",
      "Alt+S": "TV: Screenshot",
      "Alt+W": "TV: Add to watchlist",
      "Alt+G": "TV: Go to date",
      "Ctrl+K": "TV: Search",
      "Ctrl+S": "TV: Save layout",
      "Ctrl+Z": "TV: Undo",
      "Ctrl+Y": "TV: Redo",
      "Ctrl+C": "TV: Copy",
      "Ctrl+V": "TV: Paste",
      "Shift+F": "TV: Toggle fullscreen",
      "Alt+Shift+H": "TV: Horizontal ray",
      "Alt+Shift+R": "TV: Rectangle",
      "Ctrl+Alt+H": "TV: Hide drawings"
    };
    const SS_DEFAULTS = { openKey: "Ctrl+/" };
    function ssCfg() {
      return featCfg("shortcutSheet", SS_DEFAULTS);
    }
    const FEATURE_SHORTCUTS = [];
    function registerFeatureShortcut(key, id, labelKey, cfgFn, field, run) {
      FEATURE_SHORTCUTS.push({ key, id, labelKey, run, get: () => cfgFn()[field] || "", set: (v) => {
        cfgFn()[field] = v;
        saveFeatCfg();
      } });
    }
    function combosEqual(a, b) {
      return !!a && !!b && String(a).toLowerCase() === String(b).toLowerCase();
    }
    function collectShortcuts() {
      const out = [];
      const sc = state.config.shortcuts || {};
      for (const id of Object.keys(sc)) {
        const isGeneral = GENERAL_SHORTCUT_IDS.includes(id);
        if (!isGeneral && !TOOL_NAMES[id]) continue;
        if (!isGeneral && !isToolEnabled(id)) continue;
        const k = "sc" + id[0].toUpperCase() + id.slice(1);
        const label = isGeneral ? tr(k) !== k ? tr(k) : id : trTool(id);
        out.push({ id, label, combo: sc[id] || "", set: (v) => {
          state.config.shortcuts[id] = v;
          saveConfig();
        } });
      }
      for (const f of FEATURE_SHORTCUTS) if (feat(f.key)) out.push({ id: f.id, label: tr(f.labelKey), combo: f.get(), set: f.set });
      out.push({ id: "__sheet", label: tr("ssOpen"), combo: ssCfg().openKey, set: (v) => {
        ssCfg().openKey = v;
        saveFeatCfg();
      } });
      return out;
    }
    function shortcutConflicts(list, tvMap) {
      const res = {};
      for (const a of list) {
        if (!a.combo) continue;
        const msgs = [];
        for (const b of list) if (b !== a && combosEqual(a.combo, b.combo)) msgs.push(b.label);
        for (const [k, v] of Object.entries(tvMap || {})) if (combosEqual(k, a.combo)) msgs.push(v);
        if (msgs.length) res[a.id] = msgs;
      }
      return res;
    }
    let ssFilter = "";
    let ssRecording = null;
    function renderShortcutSheet(body, api) {
      const f = textInput(ssFilter, () => {
      }, 240, tr("ssFilter"));
      f.oninput = () => {
        ssFilter = f.value;
        api.refresh();
        setTimeout(() => {
          const n = api.body.querySelector("input");
          if (n) {
            n.focus();
            n.setSelectionRange(n.value.length, n.value.length);
          }
        }, 0);
      };
      body.appendChild(f);
      const list = collectShortcuts();
      const conf = shortcutConflicts(list, TV_SHORTCUTS);
      const q = ssFilter.trim().toLowerCase();
      const rows = [];
      for (const s of list) {
        if (q && !(s.label.toLowerCase().includes(q) || s.combo.toLowerCase().includes(q))) continue;
        const k = el("button", "", ssRecording === s.id ? tr("pressKeys") : s.combo || "—");
        k.className = "tvd-kbd" + (ssRecording === s.id ? " recording" : "");
        k.onclick = () => {
          ssRecording = s.id;
          api.refresh();
          const onKey = (ev) => {
            ev.preventDefault();
            ev.stopImmediatePropagation();
            window.removeEventListener("keydown", onKey, true);
            if (ev.key === "Backspace" || ev.key === "Delete") s.set("");
            else if (ev.key !== "Escape") {
              const c = formatShortcutCombo(ev);
              if (c) s.set(c);
            }
            ssRecording = null;
            api.refresh();
          };
          window.addEventListener("keydown", onKey, true);
        };
        const warn = conf[s.id] ? el("span", "color:#f0b90b;", "⚠ " + conf[s.id].join(", ")) : el("span", "color:#4caf50;", "✓");
        rows.push([s.label, k, warn]);
      }
      body.appendChild(el("div", "height:6px;"));
      body.appendChild(table([tr("ssAction"), tr("ssKeys"), tr("ssConflict")], rows));
      body.appendChild(el("div", "font-size:11.5px;color:#787b86;margin-top:8px;", tr("ssHint")));
    }
    function openShortcutSheet() {
      openFloatingPanel("shortcuts", tr("ssTitle"), renderShortcutSheet, { width: 520 });
    }
    keyHooks.push((e, combo) => {
      if (!feat("shortcutSheet")) return false;
      if (combo && combosEqual(combo, ssCfg().openKey)) {
        const p = openPanels.get("shortcuts");
        if (p) p.close();
        else openShortcutSheet();
        return true;
      }
      return false;
    });
    keyHooks.push((e, combo) => {
      if (!combo) return false;
      for (const f of FEATURE_SHORTCUTS) {
        if (feat(f.key) && combosEqual(combo, f.get()) && typeof f.run === "function") {
          f.run();
          return true;
        }
      }
      return false;
    });
    registerFeaturePanel("shortcutSheet", "shortcuts", "ssTitle", openShortcutSheet);
    const TRADES_KEY = "nll_trades_v1";
    const JR_DEFAULTS = {
      sameCandle: "loss",
      // loss | win | skip  (TP and SL inside one candle)
      entryType: "market",
      // default for new trades
      expiryBars: 0,
      beAtR: 0,
      partialAtR: 0,
      partialPct: 50,
      timeExitBars: 0,
      customFields: "",
      // comma list, e.g. "Emotion,Mistake"
      weeklyReport: false,
      weeklyDay: 1,
      weeklyTime: "08:00",
      weeklyLastSent: "",
      includePractice: false
    };
    function jrCfg() {
      return featCfg("journalStats", JR_DEFAULTS);
    }
    let tradeStore = loadJsonLS(TRADES_KEY, {});
    function saveTrades() {
      saveJsonLS(TRADES_KEY, tradeStore);
    }
    function evaluateTrade(tr_, bars, opts) {
      const long = tr_.side !== "short";
      const risk = Math.abs(tr_.entry - tr_.stop);
      if (!(risk > 0)) return { status: "invalid", r: 0 };
      const sgn = long ? 1 : -1;
      const rOf = (price) => (price - tr_.entry) * sgn / risk;
      const after = bars.filter((b) => b.t >= tr_.entryTime);
      if (!after.length) return { status: "pending", r: 0 };
      let fill = -1;
      if ((tr_.entryType || "market") === "market") fill = 0;
      else {
        for (let i = 0; i < after.length; i++) {
          if (tr_.expiryBars > 0 && i >= tr_.expiryBars) return { status: "expired", r: 0, exitTime: after[i].t };
          if (after[i].l <= tr_.entry && after[i].h >= tr_.entry) {
            fill = i;
            break;
          }
        }
        if (fill < 0) return { status: "pending", r: 0 };
      }
      let stop = tr_.stop;
      let remaining = 1;
      let realized = 0;
      let partialDone = false;
      let beDone = false;
      let mfe = 0, mae = 0;
      const same = opts && opts.sameCandle || "loss";
      for (let i = fill; i < after.length; i++) {
        const b = after[i];
        const favour = long ? b.h : b.l;
        const adverse = long ? b.l : b.h;
        mfe = Math.max(mfe, rOf(favour));
        mae = Math.min(mae, rOf(adverse));
        const hitStop = long ? b.l <= stop : b.h >= stop;
        const hitTarget = long ? b.h >= tr_.target : b.l <= tr_.target;
        if (hitStop && hitTarget) {
          if (same === "skip") return { status: "ambiguous", r: 0, fillTime: after[fill].t, exitTime: b.t, mfeR: mfe, maeR: mae };
          if (same === "win") return done("win", tr_.target, b);
          return done(beDone && stop === tr_.entry ? "be" : "loss", stop, b);
        }
        if (hitStop) return done(beDone && stop === tr_.entry ? "be" : "loss", stop, b);
        if (hitTarget) return done("win", tr_.target, b);
        if (tr_.partialAtR > 0 && !partialDone && rOf(favour) >= tr_.partialAtR) {
          const part = Math.max(0, Math.min(100, tr_.partialPct || 50)) / 100;
          realized += part * tr_.partialAtR;
          remaining -= part;
          partialDone = true;
        }
        if (tr_.beAtR > 0 && !beDone && rOf(favour) >= tr_.beAtR) {
          stop = tr_.entry;
          beDone = true;
        }
        if (tr_.timeExitBars > 0 && i - fill + 1 >= tr_.timeExitBars) return done("timeexit", b.c, b);
      }
      const last = after[after.length - 1];
      return { status: "open", r: realized + remaining * rOf(last.c), fillTime: after[fill].t, mfeR: mfe, maeR: mae };
      function done(status, price, b) {
        return { status, r: realized + remaining * rOf(price), fillTime: after[fill].t, exitTime: b.t, exitPrice: price, mfeR: mfe, maeR: mae };
      }
    }
    const CLOSED = /* @__PURE__ */ new Set(["win", "loss", "be", "timeexit"]);
    function computeJournalStats(trades) {
      const closed = trades.filter((t) => CLOSED.has(t.status)).sort((a, b) => (a.exitTime || 0) - (b.exitTime || 0));
      const wins = closed.filter((t) => t.r > 1e-4);
      const losses = closed.filter((t) => t.r < -1e-4);
      const sum = (a, k) => a.reduce((s, t) => s + (Number(t[k]) || 0), 0);
      const grossWin = sum(wins, "r");
      const grossLoss = -sum(losses, "r");
      const equity = [];
      let cum = 0, peak = 0, maxDd = 0, cumMoney = 0, peakMoney = 0, maxDdMoney = 0;
      let ws = 0, ls = 0, maxWs = 0, maxLs = 0;
      for (const t of closed) {
        cum += t.r;
        cumMoney += Number(t.pnl) || 0;
        equity.push(cum);
        peak = Math.max(peak, cum);
        maxDd = Math.max(maxDd, peak - cum);
        peakMoney = Math.max(peakMoney, cumMoney);
        maxDdMoney = Math.max(maxDdMoney, peakMoney - cumMoney);
        if (t.r > 1e-4) {
          ws++;
          ls = 0;
        } else if (t.r < -1e-4) {
          ls++;
          ws = 0;
        } else {
          ws = 0;
          ls = 0;
        }
        maxWs = Math.max(maxWs, ws);
        maxLs = Math.max(maxLs, ls);
      }
      const n = closed.length;
      return {
        count: n,
        wins: wins.length,
        losses: losses.length,
        breakeven: n - wins.length - losses.length,
        winRate: n ? wins.length / n : 0,
        avgWinR: wins.length ? grossWin / wins.length : 0,
        avgLossR: losses.length ? -grossLoss / losses.length : 0,
        expectancy: n ? cum / n : 0,
        profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : 0,
        totalR: cum,
        totalPnl: cumMoney,
        maxDdR: maxDd,
        maxDdMoney,
        maxWinStreak: maxWs,
        maxLossStreak: maxLs,
        equity,
        open: trades.filter((t) => t.status === "open").length,
        pending: trades.filter((t) => t.status === "pending").length
      };
    }
    function groupTrades(trades, keyFn) {
      const m = /* @__PURE__ */ new Map();
      for (const t of trades) {
        const k = keyFn(t);
        if (k == null || k === "") continue;
        for (const kk of Array.isArray(k) ? k : [k]) {
          if (!m.has(kk)) m.set(kk, []);
          m.get(kk).push(t);
        }
      }
      return m;
    }
    function tradeFromShape(s, spec) {
      const st = computePositionStats(s, spec, { noCap: true });
      if (!st || !s.pts[0] || s.pts[0].time == null) return null;
      const c = jrCfg();
      const jx = s.jx || {};
      return {
        side: st.isLong ? "long" : "short",
        entry: st.entry,
        stop: st.stop,
        target: st.target,
        rr: st.rr,
        entryTime: s.pts[0].time,
        entryType: jx.entryType || c.entryType,
        expiryBars: jx.expiryBars ?? c.expiryBars,
        beAtR: jx.beAtR ?? c.beAtR,
        partialAtR: jx.partialAtR ?? c.partialAtR,
        partialPct: jx.partialPct ?? c.partialPct,
        timeExitBars: jx.timeExitBars ?? c.timeExitBars,
        riskMoney: st.riskMoney
      };
    }
    function sessionKeyAt(tSec) {
      const keys = currentSessionKeys(tSec * 1e3);
      return keys[0] || "";
    }
    let lastJournalEval = 0;
    function evaluateCurrentTrades(tv, force) {
      const now = Date.now();
      if (!force && now - lastJournalEval < 2e3) return;
      lastJournalEval = now;
      const shapes = getShapes().filter((s) => s.tool === "long" || s.tool === "short");
      if (!shapes.length) return;
      let bars;
      try {
        const b = tv.series.bars();
        const minT = Math.min(...shapes.map((s) => s.pts[0] && s.pts[0].time || Infinity));
        let from = b.lastIndex() - 2e4;
        const idx = timeToBarIndex(tv, minT);
        if (Number.isFinite(idx)) from = Math.max(b.firstIndex(), Math.floor(idx) - 1);
        bars = readBars(tv, Math.max(b.firstIndex(), from), b.lastIndex());
      } catch {
        return;
      }
      const spec = getSymbolSpec();
      let changed = false;
      for (const s of shapes) {
        const trd = tradeFromShape(s, spec);
        if (!trd) continue;
        const jx = s.jx || {};
        const cut = featureHooks.practiceCut ? featureHooks.practiceCut(s) : null;
        let res = evaluateTrade(trd, cut != null ? bars.filter((b) => b.t <= cut) : bars, { sameCandle: jrCfg().sameCandle });
        if (jx.manual && jx.manual.status) res = Object.assign({}, res, { status: jx.manual.status, r: Number(jx.manual.r) || 0, manual: true });
        const rec = {
          id: s.id,
          symbol: state.ticker,
          side: trd.side,
          entry: trd.entry,
          stop: trd.stop,
          target: trd.target,
          rr: trd.rr,
          entryTime: trd.entryTime,
          status: res.status,
          r: Math.round(res.r * 1e3) / 1e3,
          pnl: Math.round(res.r * trd.riskMoney * 100) / 100,
          riskMoney: trd.riskMoney,
          exitTime: res.exitTime || null,
          fillTime: res.fillTime || null,
          mfeR: res.mfeR ?? null,
          maeR: res.maeR ?? null,
          tags: jx.tags || [],
          setup: jx.setup || "",
          note: jx.note || "",
          practice: !!jx.practice,
          custom: jx.custom || {},
          session: sessionKeyAt(trd.entryTime),
          manual: !!res.manual
        };
        const prev = tradeStore[s.id];
        if (!prev || JSON.stringify(prev) !== JSON.stringify(rec)) {
          tradeStore[s.id] = rec;
          changed = true;
        }
      }
      const ids = new Set(shapes.map((s) => String(s.id)));
      for (const [id, r] of Object.entries(tradeStore)) {
        if (r.symbol === state.ticker && !ids.has(String(id))) {
          delete tradeStore[id];
          changed = true;
        }
      }
      if (changed) saveTrades();
    }
    frameHooks.push((tv) => {
      if (tv && (feat("journalStats") || feat("tradeBoard") || feat("propRisk") || feat("dailyReport") || feat("replayPractice"))) evaluateCurrentTrades(tv, false);
    });
    const jrFilter = { from: "", to: "", symbol: "", tag: "", side: "", kind: "real", group: "symbol" };
    function filteredTrades() {
      const f = jrFilter;
      const fromMs = f.from ? (/* @__PURE__ */ new Date(f.from + "T00:00:00")).getTime() / 1e3 : -Infinity;
      const toMs = f.to ? (/* @__PURE__ */ new Date(f.to + "T23:59:59")).getTime() / 1e3 : Infinity;
      return Object.values(tradeStore).filter((t) => {
        if (f.kind === "real" && t.practice) return false;
        if (f.kind === "practice" && !t.practice) return false;
        if (t.entryTime < fromMs || t.entryTime > toMs) return false;
        if (f.symbol && t.symbol !== f.symbol) return false;
        if (f.tag && !(t.tags || []).includes(f.tag) && t.setup !== f.tag) return false;
        if (f.side && t.side !== f.side) return false;
        return true;
      });
    }
    const GROUPS = {
      symbol: (t) => t.symbol,
      side: (t) => t.side,
      session: (t) => t.session || "—",
      weekday: (t) => tr("amWeekdayNames").split(",")[new Date(t.entryTime * 1e3).getDay()],
      hour: (t) => String(new Date(t.entryTime * 1e3).getHours()).padStart(2, "0") + "h",
      setup: (t) => t.setup || "—",
      tag: (t) => t.tags && t.tags.length ? t.tags : ["—"]
    };
    function drawEquity(cv, values) {
      const c = cv.getContext("2d");
      const W = cv.width, H = cv.height;
      c.clearRect(0, 0, W, H);
      if (values.length < 2) {
        c.fillStyle = "#787b86";
        c.font = "12px sans-serif";
        c.fillText("—", 8, 20);
        return;
      }
      const all = [0, ...values];
      const mn = Math.min(...all), mx = Math.max(...all);
      const y = (v) => H - 8 - (v - mn) / (mx - mn || 1) * (H - 16);
      c.strokeStyle = "#363a45";
      c.beginPath();
      c.moveTo(0, y(0));
      c.lineTo(W, y(0));
      c.stroke();
      c.strokeStyle = "#2962ff";
      c.lineWidth = 2;
      c.beginPath();
      all.forEach((v, i) => {
        const x = i / (all.length - 1) * (W - 4) + 2;
        if (i) c.lineTo(x, y(v));
        else c.moveTo(x, y(v));
      });
      c.stroke();
    }
    function drawHistogram(cv, rs) {
      const c = cv.getContext("2d");
      const W = cv.width, H = cv.height;
      c.clearRect(0, 0, W, H);
      const bins = /* @__PURE__ */ new Map();
      for (const r of rs) {
        const k = Math.max(-3, Math.min(5, Math.floor(r * 2) / 2));
        bins.set(k, (bins.get(k) || 0) + 1);
      }
      const keys = [];
      for (let k = -3; k <= 5; k += 0.5) keys.push(k);
      const mx = Math.max(1, ...bins.values());
      const bw = W / keys.length;
      c.font = "9px sans-serif";
      keys.forEach((k, i) => {
        const v = bins.get(k) || 0;
        const h = v / mx * (H - 18);
        c.fillStyle = k < 0 ? "#f23645" : "#089981";
        c.fillRect(i * bw + 1, H - 12 - h, bw - 2, h);
        if (Number.isInteger(k)) {
          c.fillStyle = "#787b86";
          c.fillText(String(k), i * bw + 2, H - 2);
        }
      });
    }
    function drawHeatmap(cv, trades) {
      const c = cv.getContext("2d");
      const W = cv.width, H = cv.height;
      c.clearRect(0, 0, W, H);
      const cell = /* @__PURE__ */ new Map();
      for (const t of trades) {
        const d = new Date(t.entryTime * 1e3);
        const k = d.getDay() * 24 + d.getHours();
        const v = cell.get(k) || { s: 0, n: 0 };
        v.s += t.r;
        v.n++;
        cell.set(k, v);
      }
      const cw = (W - 24) / 24, ch = (H - 12) / 7;
      const days = tr("amWeekdayNames").split(",");
      c.font = "9px sans-serif";
      for (let d = 0; d < 7; d++) {
        c.fillStyle = "#787b86";
        c.fillText(days[d], 0, d * ch + ch * 0.7);
        for (let h = 0; h < 24; h++) {
          const v = cell.get(d * 24 + h);
          if (!v) {
            c.fillStyle = "#1a1e29";
          } else {
            const a = Math.min(1, Math.abs(v.s / v.n) / 2) * 0.85 + 0.15;
            c.fillStyle = v.s >= 0 ? `rgba(8,153,129,${a})` : `rgba(242,54,69,${a})`;
          }
          c.fillRect(24 + h * cw, d * ch, cw - 1, ch - 1);
        }
      }
      for (let h = 0; h < 24; h += 3) {
        c.fillStyle = "#787b86";
        c.fillText(String(h), 24 + h * cw, H - 1);
      }
    }
    function fmtR(v) {
      return `${v >= 0 ? "+" : ""}${v.toFixed(2)}R`;
    }
    function statsTable(groups) {
      const rows = [];
      for (const [k, list] of groups) {
        const s = computeJournalStats(list);
        if (!s.count) continue;
        rows.push([k, s.count, `${(s.winRate * 100).toFixed(0)}%`, fmtR(s.expectancy), Number.isFinite(s.profitFactor) ? s.profitFactor.toFixed(2) : "∞", fmtR(s.totalR), s.totalPnl.toFixed(2)]);
      }
      rows.sort((a, b) => parseFloat(String(b[5])) - parseFloat(String(a[5])));
      return table([tr("jrGroup"), tr("jrTrades"), tr("jrWin"), tr("jrExp"), "PF", "R", tr("jrPnl")], rows);
    }
    function journalSummaryText(trades, title) {
      const s = computeJournalStats(trades);
      const pf = Number.isFinite(s.profitFactor) ? s.profitFactor.toFixed(2) : "∞";
      return [
        title,
        `${tr("jrTrades")}: ${s.count} (W ${s.wins} / L ${s.losses} / BE ${s.breakeven})`,
        `${tr("jrWin")}: ${(s.winRate * 100).toFixed(1)}% · ${tr("jrExp")}: ${fmtR(s.expectancy)} · PF ${pf}`,
        `${tr("jrTotal")}: ${fmtR(s.totalR)} · ${s.totalPnl.toFixed(2)}`,
        `${tr("jrMaxDd")}: ${s.maxDdR.toFixed(2)}R · ${tr("jrStreaks")}: +${s.maxWinStreak} / -${s.maxLossStreak}`
      ].join("\n");
    }
    function lastNDays(n, includePractice) {
      const since = Date.now() / 1e3 - n * 86400;
      return Object.values(tradeStore).filter((t) => (includePractice || !t.practice) && (t.exitTime || t.entryTime) >= since);
    }
    setInterval(() => {
      if (!feat("journalStats")) return;
      const c = jrCfg();
      if (!c.weeklyReport) return;
      const d = /* @__PURE__ */ new Date();
      const stamp = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
      if (d.getDay() !== Number(c.weeklyDay) || c.weeklyLastSent === stamp) return;
      if (d.getHours() * 60 + d.getMinutes() < (hhmmToMin(c.weeklyTime) || 0)) return;
      c.weeklyLastSent = stamp;
      saveFeatCfg();
      sendTelegramText(journalSummaryText(lastNDays(7, c.includePractice), `📒 ${tr("jrWeekly")}`));
    }, 6e4);
    let jrTab = "stats";
    function renderJournalPanel(body, api) {
      const tabs = el("div", "display:flex;gap:4px;margin-bottom:8px;");
      for (const [k, lbl] of [["stats", tr("jrTabStats")], ["trades", tr("jrTabTrades")], ["settings", tr("amSettings")]]) {
        const b = btn(lbl, () => {
          jrTab = k;
          api.refresh();
        }, jrTab === k);
        tabs.appendChild(b);
      }
      body.appendChild(tabs);
      if (jrTab === "stats") renderJrStats(body, api);
      else if (jrTab === "trades") renderJrTrades(body, api);
      else renderJrSettings(body, api);
    }
    function renderJrFilters(body, api) {
      const f = jrFilter;
      const date = (v, set) => {
        const i = document.createElement("input");
        i.type = "date";
        i.className = "tvd-input";
        i.value = v;
        i.onchange = () => {
          set(i.value);
          api.refresh();
        };
        return i;
      };
      const symbols = Array.from(new Set(Object.values(tradeStore).map((t) => t.symbol))).sort();
      const tags = Array.from(new Set(Object.values(tradeStore).flatMap((t) => [...t.tags || [], t.setup].filter(Boolean)))).sort();
      body.appendChild(row(tr("jrRange"), date(f.from, (v) => {
        f.from = v;
      }), el("span", "", "→"), date(f.to, (v) => {
        f.to = v;
      })));
      body.appendChild(row(
        tr("jrFilter"),
        selectInput([["", tr("jrAllSymbols")], ...symbols.map((s) => [s, s])], f.symbol, (v) => {
          f.symbol = v;
          api.refresh();
        }),
        selectInput([["", tr("jrAllTags")], ...tags.map((s) => [s, s])], f.tag, (v) => {
          f.tag = v;
          api.refresh();
        }),
        selectInput([["", "Long+Short"], ["long", "Long"], ["short", "Short"]], f.side, (v) => {
          f.side = v;
          api.refresh();
        }),
        selectInput([["real", tr("jrReal")], ["practice", tr("jrPractice")], ["all", tr("jrAll")]], f.kind, (v) => {
          f.kind = v;
          api.refresh();
        })
      ));
    }
    function renderJrStats(body, api) {
      renderJrFilters(body, api);
      const trades = filteredTrades();
      const s = computeJournalStats(trades);
      const pf = Number.isFinite(s.profitFactor) ? s.profitFactor.toFixed(2) : "∞";
      const kpi = el("div", "display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:8px 0;");
      const box = (label, val, col) => {
        const b = el("div", "background:#131722;border-radius:6px;padding:6px 8px;");
        b.appendChild(el("div", "color:#787b86;font-size:11px;", label));
        b.appendChild(el("div", `font-weight:700;font-size:15px;color:${col || "#e0e3eb"};`, val));
        return b;
      };
      kpi.appendChild(box(tr("jrTrades"), `${s.count}`));
      kpi.appendChild(box(tr("jrWin"), `${(s.winRate * 100).toFixed(1)}%`));
      kpi.appendChild(box(tr("jrExp"), fmtR(s.expectancy), s.expectancy >= 0 ? "#089981" : "#f23645"));
      kpi.appendChild(box("Profit factor", pf));
      kpi.appendChild(box(tr("jrTotal"), fmtR(s.totalR), s.totalR >= 0 ? "#089981" : "#f23645"));
      kpi.appendChild(box(tr("jrPnl"), s.totalPnl.toFixed(2), s.totalPnl >= 0 ? "#089981" : "#f23645"));
      kpi.appendChild(box(tr("jrMaxDd"), `${s.maxDdR.toFixed(2)}R`));
      kpi.appendChild(box(tr("jrStreaks"), `+${s.maxWinStreak} / -${s.maxLossStreak}`));
      kpi.appendChild(box(tr("jrAvgWin"), fmtR(s.avgWinR)));
      kpi.appendChild(box(tr("jrAvgLoss"), fmtR(s.avgLossR)));
      kpi.appendChild(box(tr("jrOpen"), `${s.open}`));
      kpi.appendChild(box(tr("jrPending"), `${s.pending}`));
      body.appendChild(kpi);
      const closed = trades.filter((t) => CLOSED.has(t.status));
      body.appendChild(section(tr("jrEquity")));
      const cv1 = document.createElement("canvas");
      cv1.width = 520;
      cv1.height = 120;
      cv1.style.width = "100%";
      body.appendChild(cv1);
      drawEquity(cv1, s.equity);
      body.appendChild(section(tr("jrHistogram")));
      const cv2 = document.createElement("canvas");
      cv2.width = 520;
      cv2.height = 90;
      cv2.style.width = "100%";
      body.appendChild(cv2);
      drawHistogram(cv2, closed.map((t) => t.r));
      body.appendChild(section(tr("jrHeatmap")));
      const cv3 = document.createElement("canvas");
      cv3.width = 520;
      cv3.height = 110;
      cv3.style.width = "100%";
      body.appendChild(cv3);
      drawHeatmap(cv3, closed);
      body.appendChild(section(tr("jrBreakdown")));
      body.appendChild(row("", selectInput(Object.keys(GROUPS).map((k) => [k, tr("jrBy_" + k)]), jrFilter.group, (v) => {
        jrFilter.group = v;
        api.refresh();
      })));
      body.appendChild(statsTable(groupTrades(trades, GROUPS[jrFilter.group] || GROUPS.symbol)));
      body.appendChild(el("div", "margin-top:8px;"));
      body.appendChild(btn(tr("exportCsv"), () => exportTrades("csv")));
      body.appendChild(btn(tr("exportJson"), () => exportTrades("json")));
      body.appendChild(btn(tr("jrSendReport"), () => sendTelegramText(journalSummaryText(trades, `📒 ${tr("jrReport")}`)).then((r) => showNotice(r.ok ? tr("jrSent") : r.message, r.ok))));
    }
    function exportTrades(kind) {
      const list = filteredTrades();
      if (kind === "json") {
        downloadText("trades.json", JSON.stringify(list, null, 2), "application/json");
        return;
      }
      const fields = jrCfg().customFields.split(",").map((x) => x.trim()).filter(Boolean);
      const head = ["symbol", "side", "entry_time", "entry", "stop", "target", "rr", "status", "r", "pnl", "risk", "exit_time", "mfe_r", "mae_r", "session", "setup", "tags", "practice", "note", ...fields];
      const iso = (t) => t ? new Date(t * 1e3).toISOString() : "";
      downloadText("trades.csv", toCsv([head, ...list.map((t) => [t.symbol, t.side, iso(t.entryTime), t.entry, t.stop, t.target, t.rr, t.status, t.r, t.pnl, t.riskMoney, iso(t.exitTime), t.mfeR, t.maeR, t.session, t.setup, (t.tags || []).join("|"), t.practice ? 1 : 0, t.note, ...fields.map((f) => (t.custom || {})[f] || "")])]), "text/csv");
    }
    function findShapeById(id) {
      for (const list of Object.values(state.db || {})) {
        if (!Array.isArray(list)) continue;
        const s = list.find((x) => x && String(x.id) === String(id));
        if (s) return s;
      }
      return null;
    }
    let jrEditId = null;
    function renderJrTrades(body, api) {
      renderJrFilters(body, api);
      const trades = filteredTrades().sort((a, b) => b.entryTime - a.entryTime);
      const rows = trades.slice(0, 200).map((t) => {
        const e = btn("✎", () => {
          jrEditId = t.id;
          api.refresh();
        });
        const col = t.r > 0 ? "#089981" : t.r < 0 ? "#f23645" : "#d1d4dc";
        return [fmtTime(t.entryTime, true), t.symbol, t.side, tr("jrSt_" + t.status) + (t.manual ? "*" : ""), el("span", `color:${col}`, fmtR(t.r)), (t.pnl || 0).toFixed(2), t.setup || (t.tags || []).join(", "), e];
      });
      body.appendChild(rows.length ? table([tr("amColTime"), tr("amColSymbol"), "", tr("amColStatus"), "R", tr("jrPnl"), tr("jrSetup"), ""], rows) : el("div", "color:#787b86;margin-top:8px;", tr("jrNoTrades")));
      const s = jrEditId != null ? findShapeById(jrEditId) : null;
      if (!s) return;
      const jx = s.jx = s.jx || {};
      const save = () => {
        saveDb();
        const rec = tradeStore[s.id];
        if (rec) {
          rec.tags = jx.tags || [];
          rec.setup = jx.setup || "";
          rec.note = jx.note || "";
          rec.practice = !!jx.practice;
          rec.custom = jx.custom || {};
          saveTrades();
        }
      };
      body.appendChild(section(`${tr("jrEdit")} — ${(tradeStore[s.id] || {}).symbol || ""} ${fmtTime(s.pts[0].time, true)}`));
      body.appendChild(row(tr("jrSetup"), textInput(jx.setup || "", (v) => {
        jx.setup = v;
        save();
      }, 200)));
      body.appendChild(row(tr("jrTags"), textInput((jx.tags || []).join(", "), (v) => {
        jx.tags = v.split(",").map((x) => x.trim()).filter(Boolean);
        save();
      }, 240, "A+, FOMO, news")));
      body.appendChild(row(tr("jrNote"), textInput(jx.note || "", (v) => {
        jx.note = v;
        save();
      }, 300)));
      for (const f of jrCfg().customFields.split(",").map((x) => x.trim()).filter(Boolean)) {
        body.appendChild(row(f, textInput((jx.custom || {})[f] || "", (v) => {
          jx.custom = Object.assign({}, jx.custom, { [f]: v });
          save();
        }, 200)));
      }
      body.appendChild(row(tr("jrPracticeFlag"), checkInput(jx.practice, (v) => {
        jx.practice = v;
        save();
      })));
      body.appendChild(row(
        tr("jrEntryType"),
        selectInput([["", tr("jrDefault")], ["market", tr("jrMarket")], ["limit", tr("jrLimit")]], jx.entryType || "", (v) => {
          jx.entryType = v || void 0;
          save();
        }),
        el("span", "color:#787b86;", tr("jrExpiry")),
        numInput(jx.expiryBars ?? "", (v) => {
          jx.expiryBars = v == null ? void 0 : v;
          save();
        }, "1", 56)
      ));
      body.appendChild(row(
        tr("jrManage"),
        el("span", "color:#787b86;", "BE @R"),
        numInput(jx.beAtR ?? "", (v) => {
          jx.beAtR = v == null ? void 0 : v;
          save();
        }, "0.1", 56),
        el("span", "color:#787b86;", tr("jrPartial")),
        numInput(jx.partialAtR ?? "", (v) => {
          jx.partialAtR = v == null ? void 0 : v;
          save();
        }, "0.1", 56),
        numInput(jx.partialPct ?? "", (v) => {
          jx.partialPct = v == null ? void 0 : v;
          save();
        }, "1", 50),
        el("span", "", "%")
      ));
      body.appendChild(row(tr("jrTimeExit"), numInput(jx.timeExitBars ?? "", (v) => {
        jx.timeExitBars = v == null ? void 0 : v;
        save();
      }, "1", 56)));
      const m = jx.manual || {};
      body.appendChild(row(
        tr("jrManual"),
        selectInput([["", tr("jrAuto")], ["win", tr("jrSt_win")], ["loss", tr("jrSt_loss")], ["be", tr("jrSt_be")], ["timeexit", tr("jrSt_timeexit")]], m.status || "", (v) => {
          jx.manual = v ? { status: v, r: m.r ?? 0 } : void 0;
          save();
          api.refresh();
        }),
        m.status ? numInput(m.r ?? 0, (v) => {
          jx.manual = { status: m.status, r: v || 0 };
          save();
        }, "0.1", 70) : null,
        m.status ? el("span", "", "R") : null
      ));
      body.appendChild(btn(tr("close"), () => {
        jrEditId = null;
        api.refresh();
      }));
    }
    function renderJrSettings(body, _api) {
      const c = jrCfg();
      const set = (k) => (v) => {
        c[k] = v;
        saveFeatCfg();
      };
      body.appendChild(row(tr("jrSameCandle"), selectInput([["loss", tr("jrSt_loss")], ["win", tr("jrSt_win")], ["skip", tr("jrSt_ambiguous")]], c.sameCandle, set("sameCandle"))));
      body.appendChild(row(tr("jrEntryType"), selectInput([["market", tr("jrMarket")], ["limit", tr("jrLimit")]], c.entryType, set("entryType")), el("span", "color:#787b86;", tr("jrExpiry")), numInput(c.expiryBars, set("expiryBars"), "1", 56)));
      body.appendChild(row(tr("jrManage"), el("span", "color:#787b86;", "BE @R"), numInput(c.beAtR, set("beAtR"), "0.1", 56), el("span", "color:#787b86;", tr("jrPartial")), numInput(c.partialAtR, set("partialAtR"), "0.1", 56), numInput(c.partialPct, set("partialPct"), "1", 50), el("span", "", "%")));
      body.appendChild(row(tr("jrTimeExit"), numInput(c.timeExitBars, set("timeExitBars"), "1", 56)));
      body.appendChild(row(tr("jrCustomFields"), textInput(c.customFields, set("customFields"), 240, "Emotion,Mistake")));
      body.appendChild(section(tr("jrWeekly")));
      body.appendChild(row(tr("jrWeeklyOn"), checkInput(c.weeklyReport, set("weeklyReport")), selectInput(tr("amWeekdayNames").split(",").map((n, i) => [String(i), n]), String(c.weeklyDay), (v) => set("weeklyDay")(Number(v))), textInput(c.weeklyTime, set("weeklyTime"), 60, "08:00")));
      body.appendChild(row(tr("jrIncludePractice"), checkInput(c.includePractice, set("includePractice"))));
      body.appendChild(el("div", "font-size:11.5px;color:#787b86;margin-top:8px;", tr("jrNoteEval")));
    }
    registerFeaturePanel("journalStats", "journal", "jrTitle", () => openFloatingPanel("journal", tr("jrTitle"), renderJournalPanel, { width: 600 }));
    const PROP_DEFAULTS = {
      name: "",
      initial: 0,
      // starting balance
      dailyLossPct: 0,
      // e.g. 5
      dailyBase: "dayStart",
      // dayStart | initial
      maxLossPct: 0,
      // e.g. 10
      ddType: "static",
      // static | trailing | trailing_lock (trailing stops at the initial balance)
      targetPct: 0,
      maxRiskPct: 0,
      // per trade, of initial balance
      minDays: 0,
      consistencyPct: 0,
      // best day must stay under X% of total profit (0 = off)
      resetTz: "America/New_York",
      resetTime: "17:00",
      source: "manual",
      // manual | journal
      manualBalance: 0,
      manualDayStart: 0,
      startDate: "",
      // journal mode: count trades from this date
      peak: 0,
      autoCap: true,
      capDailyFrac: 0.5,
      // at most this share of what is left today
      capTotalFrac: 0.25,
      warnPct: 50,
      // colour yellow when this much of a limit is used
      dangerPct: 80,
      lockMode: true,
      corner: "tl",
      violations: []
    };
    function propCfg() {
      return featCfg("propRisk", PROP_DEFAULTS);
    }
    function propDayKey(tSec, tz, resetTime) {
      const shift = (1440 - (hhmmToMin(resetTime) || 0)) % 1440 * 60;
      return tzParts(tSec + shift, tz).date;
    }
    function computePropStatus(p, b) {
      const initial = Number(p.initial) || 0;
      if (!(initial > 0)) return null;
      const out = { balance: b.balance, dayStart: b.dayStart };
      const dBase = p.dailyBase === "initial" ? initial : b.dayStart;
      out.dailyLimit = (Number(p.dailyLossPct) || 0) > 0 ? dBase * p.dailyLossPct / 100 : Infinity;
      out.dailyUsed = Math.max(0, b.dayStart - b.balance);
      out.dailyLeft = out.dailyLimit - out.dailyUsed;
      const maxLoss = (Number(p.maxLossPct) || 0) > 0 ? initial * p.maxLossPct / 100 : Infinity;
      let floor = initial - maxLoss;
      if (p.ddType === "trailing" || p.ddType === "trailing_lock") {
        floor = Math.max(initial, b.peak) - maxLoss;
        if (p.ddType === "trailing_lock") floor = Math.min(floor, initial);
      }
      out.floor = floor;
      out.totalLeft = b.balance - floor;
      out.totalUsedPct = Number.isFinite(maxLoss) ? Math.max(0, (maxLoss - out.totalLeft) / maxLoss) * 100 : 0;
      out.dailyUsedPct = Number.isFinite(out.dailyLimit) && out.dailyLimit > 0 ? out.dailyUsed / out.dailyLimit * 100 : 0;
      const target = (Number(p.targetPct) || 0) > 0 ? initial * p.targetPct / 100 : 0;
      out.target = target;
      out.targetProgress = target > 0 ? Math.max(0, (b.balance - initial) / target) * 100 : 0;
      out.tradingDays = b.tradingDays;
      const profits = Object.values(b.dayPnls || {});
      const total = profits.reduce((s, v) => s + v, 0);
      const best = profits.length ? Math.max(...profits) : 0;
      out.bestDayShare = total > 0 ? best / total * 100 : 0;
      out.consistencyOk = !(p.consistencyPct > 0) || total <= 0 || out.bestDayShare <= p.consistencyPct;
      out.maxRiskTrade = (Number(p.maxRiskPct) || 0) > 0 ? initial * p.maxRiskPct / 100 : Infinity;
      out.locked = out.dailyLeft <= 0 || out.totalLeft <= 0;
      return out;
    }
    function propRiskCap(p, st) {
      if (!st) return Infinity;
      return Math.max(0, Math.min(st.maxRiskTrade, st.dailyLeft * (p.capDailyFrac || 1), st.totalLeft * (p.capTotalFrac || 1)));
    }
    function propBalances() {
      const p = propCfg();
      const initial = Number(p.initial) || 0;
      if (p.source === "manual") {
        const balance = Number(p.manualBalance) || initial;
        const dayStart2 = Number(p.manualDayStart) || balance;
        if (balance > (p.peak || 0)) {
          p.peak = balance;
          saveFeatCfg();
        }
        return { balance, dayStart: dayStart2, peak: Math.max(p.peak || 0, balance), dayPnls: {}, tradingDays: 0 };
      }
      const since = p.startDate ? (/* @__PURE__ */ new Date(p.startDate + "T00:00:00")).getTime() / 1e3 : 0;
      const closed = Object.values(tradeStore).filter((t) => !t.practice && t.exitTime && t.exitTime >= since && CLOSED.has(t.status)).sort((a, b) => a.exitTime - b.exitTime);
      const today = propDayKey(Date.now() / 1e3, p.resetTz, p.resetTime);
      let bal = initial, peak = initial, dayStart = initial;
      const dayPnls = {};
      for (const t of closed) {
        const k = propDayKey(t.exitTime, p.resetTz, p.resetTime);
        if (k === today && dayPnls[k] === void 0) dayStart = bal;
        dayPnls[k] = (dayPnls[k] || 0) + (t.pnl || 0);
        bal += t.pnl || 0;
        peak = Math.max(peak, bal);
      }
      if (dayPnls[today] === void 0) dayStart = bal;
      return { balance: bal, dayStart, peak, dayPnls, tradingDays: Object.keys(dayPnls).length };
    }
    function currentPropStatus() {
      return computePropStatus(propCfg(), propBalances());
    }
    featureHooks.capRisk = (riskMoney) => {
      if (!feat("propRisk")) return null;
      const p = propCfg();
      if (!p.autoCap) return null;
      const st = currentPropStatus();
      const cap = propRiskCap(p, st);
      return Number.isFinite(cap) && cap < riskMoney ? cap : null;
    };
    function logViolation(kind) {
      const p = propCfg();
      const day = propDayKey(Date.now() / 1e3, p.resetTz, p.resetTime);
      if (p.violations.some((v) => v.day === day && v.kind === kind)) return;
      p.violations.push({ day, kind, at: Date.now() });
      if (p.violations.length > 200) p.violations = p.violations.slice(-200);
      saveFeatCfg();
      showNotice(`${tr("propViolation")}: ${tr("propV_" + kind)}`, false);
    }
    shapeCreatedHooks.push((s) => {
      if (!feat("propRisk") || !s || s.tool !== "long" && s.tool !== "short") return;
      const p = propCfg();
      const st = currentPropStatus();
      if (p.lockMode && st && st.locked) showNotice(tr("propLockedNew"), false);
    });
    let propEl = null;
    function levelColor(usedPct, p) {
      return usedPct >= p.dangerPct ? "#f23645" : usedPct >= p.warnPct ? "#f0b90b" : "#089981";
    }
    function propTick() {
      if (!feat("propRisk")) {
        if (propEl) {
          propEl.remove();
          propEl = null;
        }
        return;
      }
      const p = propCfg();
      const st = currentPropStatus();
      if (!propEl) {
        propEl = el("div", `position:fixed;z-index:2147482990;pointer-events:none;border-radius:6px;padding:6px 9px;background:rgba(19,23,34,0.88);color:#d1d4dc;font:12px ${UI_FONT_STACK};line-height:1.55;font-variant-numeric:tabular-nums;`);
        document.body.appendChild(propEl);
      }
      const clip = journalClip() || { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
      const s = propEl.style;
      s.left = s.right = s.top = s.bottom = "auto";
      if (p.corner[1] === "l") s.left = `${clip.x + 60}px`;
      else s.right = `${window.innerWidth - clip.x - clip.width + 70}px`;
      if (p.corner[0] === "t") s.top = `${clip.y + 40}px`;
      else s.bottom = `${window.innerHeight - clip.y - clip.height + 40}px`;
      if (!st) {
        propEl.innerHTML = `<b>${escapeHtml(tr("propTitle"))}</b><div style="opacity:.7">${escapeHtml(tr("propSetup"))}</div>`;
        return;
      }
      const m = (v) => Number.isFinite(v) ? v.toFixed(2) : "—";
      const lines = [`<b>${escapeHtml(p.name || tr("propTitle"))}</b>${st.locked && p.lockMode ? ` <b style="color:#f23645">${escapeHtml(tr("propLocked"))}</b>` : ""}`];
      lines.push(`<div><span style="opacity:.7">${escapeHtml(tr("propBalance"))}</span> ${m(st.balance)}</div>`);
      if (Number.isFinite(st.dailyLimit)) lines.push(`<div><span style="opacity:.7">${escapeHtml(tr("propDaily"))}</span> <b style="color:${levelColor(st.dailyUsedPct, p)}">${m(st.dailyLeft)}</b> / ${m(st.dailyLimit)}</div>`);
      if (Number.isFinite(st.floor)) lines.push(`<div><span style="opacity:.7">${escapeHtml(tr("propTotal"))}</span> <b style="color:${levelColor(st.totalUsedPct, p)}">${m(st.totalLeft)}</b> (${escapeHtml(tr("propFloor"))} ${m(st.floor)})</div>`);
      if (st.target > 0) lines.push(`<div><span style="opacity:.7">${escapeHtml(tr("propTarget"))}</span> ${st.targetProgress.toFixed(0)}%</div>`);
      if (p.minDays > 0) lines.push(`<div><span style="opacity:.7">${escapeHtml(tr("propDays"))}</span> ${st.tradingDays}/${p.minDays}</div>`);
      if (p.consistencyPct > 0) lines.push(`<div><span style="opacity:.7">${escapeHtml(tr("propConsistency"))}</span> <b style="color:${st.consistencyOk ? "#089981" : "#f23645"}">${st.bestDayShare.toFixed(0)}%</b> / ${p.consistencyPct}%</div>`);
      if (p.autoCap) {
        const cap = propRiskCap(p, st);
        lines.push(`<div><span style="opacity:.7">${escapeHtml(tr("propMaxRisk"))}</span> ${m(cap)}</div>`);
      }
      propEl.innerHTML = lines.join("");
      if (st.dailyLeft <= 0) logViolation("daily");
      if (st.totalLeft <= 0) logViolation("total");
      if (!st.consistencyOk) logViolation("consistency");
    }
    setInterval(() => {
      try {
        propTick();
      } catch {
      }
    }, 1e3);
    function renderPropPanel(body, api) {
      const p = propCfg();
      const set = (k) => (v) => {
        p[k] = v;
        saveFeatCfg();
        propTick();
      };
      body.appendChild(row(tr("propName"), textInput(p.name, set("name"), 180, "FTMO 100k")));
      body.appendChild(row(tr("propInitial"), numInput(p.initial || "", set("initial"), "any", 110)));
      body.appendChild(row(tr("propDailyPct"), numInput(p.dailyLossPct || "", set("dailyLossPct"), "0.1", 60), el("span", "", "%"), selectInput([["dayStart", tr("propBaseDay")], ["initial", tr("propBaseInitial")]], p.dailyBase, set("dailyBase"))));
      body.appendChild(row(tr("propMaxPct"), numInput(p.maxLossPct || "", set("maxLossPct"), "0.1", 60), el("span", "", "%"), selectInput([["static", tr("propDdStatic")], ["trailing", tr("propDdTrailing")], ["trailing_lock", tr("propDdTrailLock")]], p.ddType, set("ddType"))));
      body.appendChild(row(tr("propTargetPct"), numInput(p.targetPct || "", set("targetPct"), "0.1", 60), el("span", "", "%")));
      body.appendChild(row(tr("propMaxRiskPct"), numInput(p.maxRiskPct || "", set("maxRiskPct"), "0.1", 60), el("span", "", "%")));
      body.appendChild(row(tr("propMinDays"), numInput(p.minDays || "", set("minDays"), "1", 60), el("span", "color:#787b86;", tr("propConsistencyPct")), numInput(p.consistencyPct || "", set("consistencyPct"), "1", 60), el("span", "", "%")));
      body.appendChild(row(tr("propReset"), selectInput(SESSION_TIMEZONES.map((z) => [z, z]), p.resetTz, set("resetTz")), textInput(p.resetTime, set("resetTime"), 60, "17:00")));
      body.appendChild(section(tr("propBalanceSrc")));
      body.appendChild(row(tr("propSource"), selectInput([["manual", tr("propSrcManual")], ["journal", tr("propSrcJournal")]], p.source, (v) => {
        set("source")(v);
        api.refresh();
      })));
      if (p.source === "manual") {
        body.appendChild(row(tr("propBalance"), numInput(p.manualBalance || "", set("manualBalance"), "any", 110)));
        body.appendChild(row(tr("propDayStartBal"), numInput(p.manualDayStart || "", set("manualDayStart"), "any", 110)));
        body.appendChild(row(tr("propPeak"), numInput(p.peak || "", set("peak"), "any", 110)));
      } else {
        const d = document.createElement("input");
        d.type = "date";
        d.className = "tvd-input";
        d.value = p.startDate;
        d.onchange = () => set("startDate")(d.value);
        body.appendChild(row(tr("propStartDate"), d));
        body.appendChild(el("div", "font-size:11.5px;color:#787b86;", tr("propJournalNote")));
      }
      body.appendChild(section(tr("propGuard")));
      body.appendChild(row(tr("propAutoCap"), checkInput(p.autoCap, set("autoCap")), el("span", "color:#787b86;", tr("propCapDaily")), numInput(p.capDailyFrac, set("capDailyFrac"), "0.05", 56), el("span", "color:#787b86;", tr("propCapTotal")), numInput(p.capTotalFrac, set("capTotalFrac"), "0.05", 56)));
      body.appendChild(row(tr("propColors"), numInput(p.warnPct, set("warnPct"), "1", 50), el("span", "", "% / "), numInput(p.dangerPct, set("dangerPct"), "1", 50), el("span", "", "%")));
      body.appendChild(row(tr("propLockMode"), checkInput(p.lockMode, set("lockMode"))));
      body.appendChild(row(tr("cdCorner"), selectInput([["tl", "↖"], ["tr", "↗"], ["bl", "↙"], ["br", "↘"]], p.corner, set("corner"))));
      body.appendChild(section(tr("propViolations")));
      body.appendChild(p.violations.length ? table([tr("amColTime"), ""], p.violations.slice(-30).reverse().map((v) => [v.day, tr("propV_" + v.kind)])) : el("div", "color:#787b86;", "—"));
      if (p.violations.length) body.appendChild(btn(tr("amClearHistory"), () => {
        p.violations = [];
        saveFeatCfg();
        api.refresh();
      }));
    }
    registerFeaturePanel("propRisk", "prop", "propTitle", () => openFloatingPanel("prop", tr("propTitle"), renderPropPanel, { width: 470 }));
    const TB_DEFAULTS = { show: "active", sort: "time" };
    function tbCfg() {
      return featCfg("tradeBoard", TB_DEFAULTS);
    }
    function buildTradeBoard(db, store, show) {
      const rows = [];
      for (const [ticker, list] of Object.entries(db || {})) {
        if (!Array.isArray(list)) continue;
        for (const s of list) {
          if (!s || s.tool !== "long" && s.tool !== "short" || !s.pts || !s.pts[1]) continue;
          const rec = store[s.id] || null;
          const status = rec ? rec.status : "unknown";
          const active = status === "open" || status === "pending" || status === "unknown";
          if (show === "active" && !active) continue;
          if (show === "closed" && active) continue;
          const entry = s.pts[0].price, stop = s.pts[1].price, rr = s.rrRatio || 2;
          const isLong = s.tool !== "short";
          const target = isLong ? entry + Math.abs(entry - stop) * rr : entry - Math.abs(entry - stop) * rr;
          rows.push({ id: s.id, ticker, side: isLong ? "long" : "short", entry, stop, target, rr, time: s.pts[0].time, status, r: rec ? rec.r : 0, risk: rec ? rec.riskMoney : null, pnl: rec ? rec.pnl : 0 });
        }
      }
      const open = rows.filter((r) => r.status === "open");
      const totals = {
        count: rows.length,
        open: open.length,
        pending: rows.filter((r) => r.status === "pending" || r.status === "unknown").length,
        openRisk: rows.filter((r) => r.status === "open" || r.status === "pending").reduce((s, r) => s + (r.risk || 0), 0),
        openR: open.reduce((s, r) => s + r.r, 0),
        openPnl: open.reduce((s, r) => s + (r.pnl || 0), 0)
      };
      return { rows, totals };
    }
    function goToSymbol(ticker) {
      try {
        const c = window.TradingViewApi && window.TradingViewApi.activeChart && window.TradingViewApi.activeChart();
        if (c && typeof c.setSymbol === "function") c.setSymbol(ticker);
      } catch {
      }
    }
    function renderTradeBoard(body, api) {
      const c = tbCfg();
      body.appendChild(row(
        tr("tbShow"),
        selectInput([["active", tr("tbActive")], ["closed", tr("tbClosed")], ["all", tr("jrAll")]], c.show, (v) => {
          c.show = v;
          saveFeatCfg();
          api.refresh();
        }),
        selectInput([["time", tr("amColTime")], ["symbol", tr("amColSymbol")], ["r", "R"]], c.sort, (v) => {
          c.sort = v;
          saveFeatCfg();
          api.refresh();
        })
      ));
      const { rows, totals } = buildTradeBoard(state.db, tradeStore, c.show);
      if (c.sort === "symbol") rows.sort((a, b) => a.ticker.localeCompare(b.ticker));
      else if (c.sort === "r") rows.sort((a, b) => b.r - a.r);
      else rows.sort((a, b) => (b.time || 0) - (a.time || 0));
      const kpi = el("div", "display:flex;gap:14px;margin:6px 0 8px;flex-wrap:wrap;");
      const k = (l, v, col) => {
        const d2 = el("div", "");
        d2.appendChild(el("span", "color:#787b86;", l + " "));
        d2.appendChild(el("b", col ? `color:${col}` : "", v));
        return d2;
      };
      kpi.appendChild(k(tr("jrOpen"), String(totals.open)));
      kpi.appendChild(k(tr("jrPending"), String(totals.pending)));
      kpi.appendChild(k(tr("tbOpenRisk"), totals.openRisk.toFixed(2)));
      kpi.appendChild(k(tr("tbOpenR"), fmtR(totals.openR), totals.openR >= 0 ? "#089981" : "#f23645"));
      kpi.appendChild(k(tr("jrPnl"), totals.openPnl.toFixed(2), totals.openPnl >= 0 ? "#089981" : "#f23645"));
      body.appendChild(kpi);
      const d = (v) => Math.abs(v) >= 100 ? v.toFixed(2) : v.toPrecision(6);
      const out = rows.map((r) => {
        const go = btn(r.ticker === state.ticker ? "◎" : "→", () => {
          if (r.ticker !== state.ticker) goToSymbol(r.ticker);
          else {
            state.selectedId = r.id;
            state.selectedIds.clear();
            refreshStatus();
          }
        });
        go.title = r.ticker === state.ticker ? tr("tbSelect") : tr("tbGo");
        const col = r.r > 0 ? "#089981" : r.r < 0 ? "#f23645" : "#d1d4dc";
        return [r.ticker, el("span", `color:${r.side === "long" ? "#089981" : "#f23645"}`, r.side === "long" ? "Long" : "Short"), d(r.entry), d(r.stop), d(r.target), r.rr.toFixed(2), tr("jrSt_" + r.status), el("span", `color:${col}`, fmtR(r.r)), r.risk != null ? r.risk.toFixed(2) : "—", go];
      });
      body.appendChild(out.length ? table([tr("amColSymbol"), "", "Entry", "SL", "TP", "R/R", tr("amColStatus"), "R", tr("tbRisk"), ""], out) : el("div", "color:#787b86;", tr("tbEmpty")));
      body.appendChild(el("div", "font-size:11.5px;color:#787b86;margin-top:8px;", tr("tbNote")));
    }
    registerFeaturePanel("tradeBoard", "board", "tbTitle", () => openFloatingPanel("board", tr("tbTitle"), renderTradeBoard, { width: 640, live: 2e3 }));
    const MP_DEFAULTS = {
      price: true,
      pct: true,
      ticks: true,
      pips: false,
      bars: true,
      duration: true,
      perLot: true,
      atr: true,
      atrLen: 14,
      volume: false,
      fontSize: 11
    };
    function mpCfg() {
      return featCfg("measurePlus", MP_DEFAULTS);
    }
    function computeAtr(bars, len) {
      if (!bars || bars.length < 2) return 0;
      const n = Math.min(len, bars.length - 1);
      let sum = 0;
      for (let i = bars.length - n; i < bars.length; i++) {
        const b = bars[i], p = bars[i - 1];
        sum += Math.max(b.h - b.l, Math.abs(b.h - p.c), Math.abs(b.l - p.c));
      }
      return sum / n;
    }
    function measurePlusLines(m, env, cfg) {
      const out = [];
      const c = cfg || MP_DEFAULTS;
      if (m.p1 != null && m.p2 != null) {
        const diff = m.p2 - m.p1;
        const digits = env.tick > 0 ? Math.max(0, Math.min(8, Math.round(-Math.log10(env.tick)))) : 2;
        const a = [];
        if (c.price) a.push(`${diff >= 0 ? "+" : ""}${diff.toFixed(digits)}`);
        if (c.pct && m.p1 !== 0) a.push(`(${diff >= 0 ? "+" : ""}${(diff / m.p1 * 100).toFixed(2)}%)`);
        if (c.ticks && env.tick > 0) a.push(`${Math.round(diff / env.tick)} ticks`);
        if (a.length) out.push(a.join(" "));
        const b = [];
        if (c.pips && env.isForex && env.tick > 0) b.push(`${(diff / (env.tick * 10)).toFixed(1)} pips`);
        if (c.perLot) b.push(`${(diff * env.pointValue * env.contract).toFixed(2)} / lot`);
        if (c.atr && env.atr > 0) b.push(`${(Math.abs(diff) / env.atr).toFixed(2)}× ATR`);
        if (b.length) out.push(b.join(" · "));
      }
      const t = [];
      if (c.bars && m.bars != null) t.push(`${m.bars} bars`);
      if (c.duration && m.t1 != null && m.t2 != null) {
        const mins = Math.round(Math.abs(m.t2 - m.t1) / 60);
        const d = Math.floor(mins / 1440), h = Math.floor(mins % 1440 / 60), mi = mins % 60;
        t.push(d ? `${d}d ${h}h` : h ? `${h}h ${mi}m` : `${mi}m`);
      }
      if (c.volume && m.volume != null) t.push(`Vol ${m.volume >= 1e6 ? (m.volume / 1e6).toFixed(2) + "M" : m.volume >= 1e3 ? (m.volume / 1e3).toFixed(1) + "K" : Math.round(m.volume)}`);
      if (t.length) out.push(t.join(" · "));
      return out;
    }
    const mpAtrCache = { key: "", atr: 0 };
    function measureEnv(tv) {
      const spec = getSymbolSpec();
      let atr = 0;
      const c = mpCfg();
      if (c.atr && tv) {
        try {
          const b = tv.series.bars();
          const last = b.lastIndex();
          const lv = b.valueAt(last) || [];
          const key = `${state.ticker}|${getCurrentResolution()}|${last}|${lv[2]}|${lv[3]}|${c.atrLen}`;
          if (mpAtrCache.key !== key) {
            mpAtrCache.key = key;
            mpAtrCache.atr = computeAtr(readBars(tv, last - c.atrLen - 1, last), c.atrLen);
          }
          atr = mpAtrCache.atr;
        } catch {
        }
      }
      return { tick: spec.tickSize, pointValue: spec.pointValue || 1, contract: spec.contract || 1, isForex: spec.contract === 1e5, atr };
    }
    function measureInfo(shape, tv) {
      const p1 = shape.pts[0]?.price ?? null, p2 = shape.pts[1]?.price ?? null;
      const t1 = shape.pts[0]?.time ?? null, t2 = shape.pts[1]?.time ?? null;
      let bars = null, volume = null;
      if (tv && t1 != null && t2 != null) {
        try {
          const i1 = timeToBarIndex(tv, Math.min(t1, t2)), i2 = timeToBarIndex(tv, Math.max(t1, t2));
          if (Number.isFinite(i1) && Number.isFinite(i2)) {
            bars = Math.round(i2 - i1);
            if (mpCfg().volume) {
              const b = tv.series.bars();
              let v = 0;
              for (let i = Math.round(i1); i <= Math.round(i2); i++) {
                const x = b.valueAt(i);
                if (x && typeof x[5] === "number") v += x[5];
              }
              volume = v;
            }
          }
        } catch {
        }
      }
      return { p1: shape.tool === "daterange" ? null : p1, p2: shape.tool === "daterange" ? null : p2, t1: shape.tool === "measure" ? null : t1, t2: shape.tool === "measure" ? null : t2, bars: shape.tool === "measure" ? null : bars, volume: shape.tool === "measure" ? null : volume };
    }
    function measurePlusExtraLine(shape, tv) {
      if (shape.tool === "daterange") return "";
      const c = Object.assign({}, mpCfg(), { price: false, pct: false, ticks: false, bars: false, duration: false, volume: false });
      const lines = measurePlusLines(measureInfo(shape, tv), measureEnv(tv), c);
      return lines.join(" · ");
    }
    function drawMeasurePlusLabel(ctx2, shape, x, y, w, h, up, col) {
      const tv = frameTv || tvChart();
      const lines = measurePlusLines(measureInfo(shape, tv), measureEnv(tv), mpCfg());
      if (!lines.length) return false;
      const fs = mpCfg().fontSize || 11;
      ctx2.font = `600 ${fs}px ${UI_FONT_STACK}`;
      const tw = Math.max(...lines.map((l) => ctx2.measureText(l).width)) + 16;
      const lh = fs + 5;
      const th = lines.length * lh + 8;
      const px = x + w / 2 - tw / 2;
      const py = up ? y - th - 6 : y + h + 6;
      ctx2.fillStyle = col;
      ctx2.beginPath();
      ctx2.roundRect(px, py, tw, th, 4);
      ctx2.fill();
      ctx2.fillStyle = "#ffffff";
      ctx2.textAlign = "center";
      lines.forEach((l, i) => ctx2.fillText(l, px + tw / 2, py + 4 + lh * (i + 1) - 4));
      ctx2.textAlign = "left";
      return true;
    }
    function renderMeasurePanel(body) {
      const c = mpCfg();
      const set = (k) => (v) => {
        c[k] = v;
        saveFeatCfg();
      };
      for (const k of ["price", "pct", "ticks", "pips", "perLot", "atr", "bars", "duration", "volume"]) body.appendChild(row(tr("mp_" + k), checkInput(c[k], set(k))));
      body.appendChild(row(tr("mpAtrLen"), numInput(c.atrLen, set("atrLen"), "1", 56)));
      body.appendChild(row(tr("cdFont"), numInput(c.fontSize, set("fontSize"), "1", 56)));
    }
    registerFeaturePanel("measurePlus", "measure", "mpTitle", () => openFloatingPanel("measure", tr("mpTitle"), renderMeasurePanel, { width: 340 }));
    function detectFvgOb(bars, o) {
      const opt = Object.assign({ fvgShow: true, obShow: true, minAtr: 0.1, mitigation: "full", obBody: false, maxZones: 30 }, o || {});
      const zones = [];
      if (!bars || bars.length < 3) return zones;
      const tr_ = bars.map((b, i) => i ? Math.max(b.h - b.l, Math.abs(b.h - bars[i - 1].c), Math.abs(b.l - bars[i - 1].c)) : b.h - b.l);
      const atrAt = (i) => {
        const n = Math.min(14, i + 1);
        let s = 0;
        for (let k = i - n + 1; k <= i; k++) s += tr_[k];
        return s / n;
      };
      for (let i = 2; i < bars.length; i++) {
        const a = bars[i - 2], c = bars[i];
        const minSize = (opt.minAtr || 0) * atrAt(i);
        let dir = null, top = 0, bottom = 0;
        if (a.h < c.l && c.l - a.h >= minSize) {
          dir = "bull";
          bottom = a.h;
          top = c.l;
        } else if (a.l > c.h && a.l - c.h >= minSize) {
          dir = "bear";
          top = a.l;
          bottom = c.h;
        }
        if (!dir) continue;
        if (opt.fvgShow) zones.push({ type: "fvg", dir, i0: bars[i - 1].i, idx: i, top, bottom, i1: null, mitigated: false });
        if (opt.obShow) {
          for (let k = i - 1; k >= Math.max(0, i - 6); k--) {
            const b = bars[k];
            const opposite = dir === "bull" ? b.c < b.o : b.c > b.o;
            if (!opposite) continue;
            const hi = opt.obBody ? Math.max(b.o, b.c) : b.h;
            const lo = opt.obBody ? Math.min(b.o, b.c) : b.l;
            if (!zones.some((z) => z.type === "ob" && z.i0 === b.i)) zones.push({ type: "ob", dir, i0: b.i, idx: k, top: hi, bottom: lo, i1: null, mitigated: false });
            break;
          }
        }
      }
      for (const z of zones) {
        const level = opt.mitigation === "touch" ? z.dir === "bull" ? z.top : z.bottom : opt.mitigation === "mid" ? (z.top + z.bottom) / 2 : z.dir === "bull" ? z.bottom : z.top;
        const start = z.type === "fvg" ? z.idx + 1 : z.idx + 2;
        for (let k = start; k < bars.length; k++) {
          const b = bars[k];
          const hit = z.dir === "bull" ? b.l <= level : b.h >= level;
          if (hit) {
            z.i1 = b.i;
            z.mitigated = true;
            break;
          }
        }
      }
      const live = zones.sort((x, y) => y.i0 - x.i0);
      return live.slice(0, Math.max(1, opt.maxZones || 30) * 3);
    }
    const fvgCache = /* @__PURE__ */ new WeakMap();
    function getFvgZones(shape, tv) {
      let b;
      try {
        b = tv.series.bars();
      } catch {
        return [];
      }
      const last = b.lastIndex();
      const lb = Math.max(50, Math.min(5e3, shape.lookback || 500));
      const lv = b.valueAt(last) || [];
      const key = [last, lv[0], lv[2], lv[3], lb, shape.fvgShow, shape.obShow, shape.minAtr, shape.mitigation, shape.obBody, shape.maxZones, shape.hideMitigated].join("|");
      const c = fvgCache.get(shape);
      if (c && c.key === key) return c.zones;
      const rows = readBars(tv, Math.max(b.firstIndex(), last - lb), last);
      let zones = detectFvgOb(rows, { fvgShow: shape.fvgShow !== false, obShow: shape.obShow !== false, minAtr: shape.minAtr ?? 0.1, mitigation: shape.mitigation || "full", obBody: !!shape.obBody, maxZones: shape.maxZones || 10 });
      if (shape.hideMitigated !== false) zones = zones.filter((z) => !z.mitigated);
      const max = shape.maxZones || 10;
      const fv = zones.filter((z) => z.type === "fvg").slice(0, max);
      const ob = zones.filter((z) => z.type === "ob").slice(0, max);
      zones = fv.concat(ob);
      fvgCache.set(shape, { key, zones });
      return zones;
    }
    function drawAutoFvg(ctx2, shape, col) {
      const tv = frameTv || tvChart();
      const hits = [];
      sessionHitCache.set(shape, hits);
      if (!tv) return;
      const zones = getFvgZones(shape, tv);
      const bw = Math.abs(tv.ts.indexToCoordinate(1) - tv.ts.indexToCoordinate(0)) || 6;
      const op = shape.zoneOpacity ?? 0.18;
      ctx2.setLineDash([]);
      ctx2.lineWidth = 1;
      ctx2.font = `600 10px ${UI_FONT_STACK}`;
      ctx2.textBaseline = "top";
      for (const z of zones) {
        const x0 = tv.ts.indexToCoordinate(z.i0) - bw / 2;
        const x1 = z.i1 != null && shape.extend !== "always" ? tv.ts.indexToCoordinate(z.i1) + bw / 2 : chartRect.width;
        if (!Number.isFinite(x0) || x1 < 0 || x0 > chartRect.width) continue;
        const yT = tv.ps.priceToCoordinate(z.top, tv.fv);
        const yB = tv.ps.priceToCoordinate(z.bottom, tv.fv);
        const y0 = Math.min(yT, yB), h = Math.max(1, Math.abs(yB - yT));
        const c = z.type === "fvg" ? z.dir === "bull" ? shape.bullColor || "#089981" : shape.bearColor || "#f23645" : z.dir === "bull" ? shape.obBullColor || "#2962ff" : shape.obBearColor || "#ff9800";
        ctx2.globalAlpha = z.mitigated ? op * 0.5 : op;
        ctx2.fillStyle = c;
        ctx2.fillRect(x0, y0, x1 - x0, h);
        ctx2.globalAlpha = z.mitigated ? 0.4 : 0.85;
        ctx2.strokeStyle = c;
        ctx2.strokeRect(x0, y0, x1 - x0, h);
        const lbl = z.type === "fvg" ? "FVG" : "OB";
        ctx2.fillStyle = c;
        ctx2.fillText(lbl, x0 + 3, y0 + 2);
        hits.push({ x0, y0, x1, y1: y0 + h, labelW: ctx2.measureText(lbl).width + 6, zone: z });
      }
      ctx2.globalAlpha = 1;
      ctx2.textBaseline = "alphabetic";
    }
    function getFvgAlertLevels(shape) {
      const c = fvgCache.get(shape);
      if (!c) return [];
      const out = [];
      for (const z of c.zones.filter((x) => !x.mitigated).slice(0, 6)) {
        const name = `${z.type === "fvg" ? "FVG" : "OB"} ${z.dir}`;
        out.push({ price: z.dir === "bull" ? z.top : z.bottom, label: name });
      }
      return out;
    }
    SHAPE_INPUT_PANELS.autofvg = (ctx2, s) => {
      const chk = (key, label, defOn) => ctx2.addRow(label, (ctrl) => {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = defOn ? s[key] !== false : !!s[key];
        cb.onchange = () => {
          s[key] = cb.checked;
        };
        ctrl.appendChild(cb);
      });
      const num = (key, label, def, step) => ctx2.addRow(label, (ctrl) => {
        ctrl.appendChild(numInput(s[key] ?? def, (v) => {
          s[key] = v == null ? def : v;
        }, step, 70));
      });
      chk("fvgShow", tr("fvgShowFvg"), true);
      chk("obShow", tr("fvgShowOb"), true);
      chk("obBody", tr("fvgObBody"), false);
      num("minAtr", tr("fvgMinAtr"), 0.1, "0.05");
      ctx2.addRow(tr("fvgMitigation"), (ctrl) => ctrl.appendChild(selectInput([["touch", tr("fvgMitTouch")], ["mid", tr("fvgMitMid")], ["full", tr("fvgMitFull")]], s.mitigation || "full", (v) => {
        s.mitigation = v;
      })));
      chk("hideMitigated", tr("fvgHideMitigated"), true);
      num("lookback", tr("fvgLookback"), 500, "50");
      num("maxZones", tr("fvgMaxZones"), 10, "1");
      const hint = document.createElement("div");
      hint.style.cssText = "font-size:11.5px;color:#787b86;margin-top:6px;line-height:1.45;";
      hint.textContent = tr("fvgHint");
      ctx2.body.appendChild(hint);
    };
    SHAPE_STYLE_PANELS.autofvg = (ctx2, s) => {
      for (const [key, label, def] of [["bullColor", "FVG ↑", "#089981"], ["bearColor", "FVG ↓", "#f23645"], ["obBullColor", "OB ↑", "#2962ff"], ["obBearColor", "OB ↓", "#ff9800"]]) {
        ctx2.addRow(label, (ctrl) => ctx2.addColorInput(ctrl, s[key] || def, void 0, (c) => {
          s[key] = c;
        }));
      }
      ctx2.addRow(tr("fvgOpacity"), (ctrl) => ctrl.appendChild(numInput(s.zoneOpacity ?? 0.18, (v) => {
        s.zoneOpacity = v ?? 0.18;
      }, "0.02", 70)));
      ctx2.addRow(tr("fvgExtend"), (ctrl) => ctrl.appendChild(selectInput([["until", tr("fvgExtUntil")], ["always", tr("fvgExtAlways")]], s.extend || "until", (v) => {
        s.extend = v;
      })));
    };
    shapeHiders.push((s) => s.tool === "autofvg" && !feat("fvgOb"));
    const MTF_DEFAULTS = { mode: "sameAndLower", dimLower: 0.65, badge: true, badgeSize: 10 };
    function mtfCfg() {
      return featCfg("mtf", MTF_DEFAULTS);
    }
    function mtfRule(originRes, res, cfg) {
      const o = resolutionMinutes(originRes), r = resolutionMinutes(res);
      if (!(o > 0) || !(r > 0)) return { show: true, alpha: 1, lower: false };
      const mode = cfg.mode || "sameAndLower";
      if (mode === "sameOnly" && o !== r) return { show: false, alpha: 1, lower: false };
      if (mode === "sameAndLower" && r > o) return { show: false, alpha: 1, lower: false };
      const lower = r < o;
      return { show: true, alpha: lower ? Math.max(0.1, Math.min(1, cfg.dimLower ?? 1)) : 1, lower };
    }
    shapeCreatedHooks.push((s) => {
      if (feat("mtf") && s && !s.originRes) s.originRes = getCurrentResolution();
    });
    shapeHiders.push((s, res) => {
      if (!feat("mtf") || !s.originRes || s.mtfIgnore) return false;
      return !mtfRule(s.originRes, res, mtfCfg()).show;
    });
    alphaHooks.push((s) => {
      if (!feat("mtf") || !s.originRes || s.mtfIgnore) return 1;
      return mtfRule(s.originRes, getCurrentResolution(), mtfCfg()).alpha;
    });
    frameHooks.push(() => {
      if (!feat("mtf") || !mtfCfg().badge) return;
      const res = getCurrentResolution();
      const c = mtfCfg();
      ctx.save();
      ctx.font = `700 ${c.badgeSize}px ${UI_FONT_STACK}`;
      ctx.textBaseline = "bottom";
      for (const s of getShapes()) {
        if (!s.originRes || s.mtfIgnore || !isShapeVisible(s, res)) continue;
        if (!mtfRule(s.originRes, res, c).lower) continue;
        const pts = toShapeScreenPts(s);
        if (!pts.length) continue;
        const lbl = tfLabel(s.originRes);
        const w = ctx.measureText(lbl).width + 6;
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = s.color || "#2962ff";
        ctx.fillRect(pts[0].x + 4, pts[0].y - c.badgeSize - 6, w, c.badgeSize + 4);
        ctx.fillStyle = "#ffffff";
        ctx.fillText(lbl, pts[0].x + 7, pts[0].y - 3);
      }
      ctx.restore();
    });
    function renderMtfPanel(body, api) {
      const c = mtfCfg();
      const set = (k) => (v) => {
        c[k] = v;
        saveFeatCfg();
      };
      body.appendChild(row(tr("mtfMode"), selectInput([["all", tr("mtfAll")], ["sameAndLower", tr("mtfSameLower")], ["sameOnly", tr("mtfSameOnly")]], c.mode, set("mode"))));
      body.appendChild(row(tr("mtfDim"), numInput(c.dimLower, set("dimLower"), "0.05", 60)));
      body.appendChild(row(tr("mtfBadge"), checkInput(c.badge, set("badge")), numInput(c.badgeSize, set("badgeSize"), "1", 50)));
      const sel = getSelectedShapes();
      body.appendChild(section(tr("mtfSelected")));
      if (!sel.length) body.appendChild(el("div", "color:#787b86;", tr("mtfSelectHint")));
      else {
        const first = sel[0];
        body.appendChild(row(tr("mtfOrigin"), selectInput([["", "—"], ...["1", "5", "15", "30", "60", "240", "1D", "1W"].map((r) => [r, tfLabel(r)])], first.originRes || "", (v) => {
          for (const s of sel) s.originRes = v || void 0;
          saveDb();
          api.refresh();
        })));
        body.appendChild(row(tr("mtfIgnore"), checkInput(first.mtfIgnore, (v) => {
          for (const s of sel) s.mtfIgnore = v;
          saveDb();
        })));
      }
      body.appendChild(el("div", "font-size:11.5px;color:#787b86;margin-top:8px;", tr("mtfNote")));
    }
    registerFeaturePanel("mtf", "mtf", "mtfTitle", () => openFloatingPanel("mtf", tr("mtfTitle"), renderMtfPanel, { width: 400, live: 1500 }));
    const LY_DEFAULTS = {
      layers: [{ id: "main", name: "Main", visible: true, locked: false, keepClean: false }],
      active: "main",
      clean: false,
      cleanKey: "Alt+C",
      cleanKeepAlerts: true,
      cleanKeepTools: "long,short"
      // tool ids that stay visible in clean mode
    };
    function lyCfg() {
      return featCfg("layers", LY_DEFAULTS);
    }
    function layerOf(s) {
      return s.layer || "main";
    }
    function findLayer(id) {
      return lyCfg().layers.find((l) => l.id === id) || null;
    }
    function layerHides(s, cfg) {
      const l = cfg.layers.find((x) => x.id === (s.layer || "main"));
      if (l && !l.visible) return true;
      if (cfg.clean) {
        if (l && l.keepClean) return false;
        if (cfg.cleanKeepAlerts && s.alert && s.alert.enabled) return false;
        const keep = String(cfg.cleanKeepTools || "").split(",").map((x) => x.trim()).filter(Boolean);
        if (keep.includes(s.tool)) return false;
        return true;
      }
      return false;
    }
    shapeCreatedHooks.push((s) => {
      if (feat("layers") && s && !s.layer) {
        const c = lyCfg();
        s.layer = c.active;
        const l = findLayer(c.active);
        if (l && l.locked) s.locked = true;
      }
    });
    shapeHiders.push((s) => feat("layers") && layerHides(s, lyCfg()));
    function toggleCleanChart() {
      const c = lyCfg();
      c.clean = !c.clean;
      saveFeatCfg();
      showNotice(c.clean ? tr("lyCleanOn") : tr("lyCleanOff"));
      const p = openPanels.get("layers");
      if (p) p.refresh();
    }
    registerFeatureShortcut("layers", "__clean", "lyCleanToggle", lyCfg, "cleanKey", toggleCleanChart);
    function applyLayerLock(l) {
      for (const list of Object.values(state.db || {})) {
        if (!Array.isArray(list)) continue;
        for (const s of list) if (s && layerOf(s) === l.id) s.locked = !!l.locked;
      }
      saveDb();
    }
    function countInLayer(id) {
      let n = 0;
      for (const list of Object.values(state.db || {})) if (Array.isArray(list)) {
        for (const s of list) if (s && layerOf(s) === id) n++;
      }
      return n;
    }
    function renderLayersPanel(body, api) {
      const c = lyCfg();
      body.appendChild(row(tr("lyClean"), checkInput(c.clean, (v) => {
        c.clean = v;
        saveFeatCfg();
      }), el("span", "color:#787b86;", c.cleanKey || "—")));
      body.appendChild(row(tr("lyCleanKeep"), checkInput(c.cleanKeepAlerts, (v) => {
        c.cleanKeepAlerts = v;
        saveFeatCfg();
      }), el("span", "", tr("lyCleanKeepAlerts")), textInput(c.cleanKeepTools, (v) => {
        c.cleanKeepTools = v;
        saveFeatCfg();
      }, 140, "long,short")));
      body.appendChild(section(tr("lyLayers")));
      const rows = c.layers.map((l) => {
        const active = el("input", "");
        active.type = "radio";
        active.name = "nll-layer-active";
        active.checked = c.active === l.id;
        active.onchange = () => {
          c.active = l.id;
          saveFeatCfg();
        };
        const name = textInput(l.name, (v) => {
          l.name = v || l.name;
          saveFeatCfg();
        }, 120);
        const vis = checkInput(l.visible, (v) => {
          l.visible = v;
          saveFeatCfg();
        });
        const lock = checkInput(l.locked, (v) => {
          l.locked = v;
          saveFeatCfg();
          applyLayerLock(l);
        });
        const keep = checkInput(l.keepClean, (v) => {
          l.keepClean = v;
          saveFeatCfg();
        });
        const move = btn(tr("lyMoveHere"), () => {
          const sel = getSelectedShapes();
          for (const s of sel) {
            s.layer = l.id;
            s.locked = !!l.locked;
          }
          saveDb();
          api.refresh();
        });
        const del = l.id === "main" ? el("span", "") : btn("✕", () => {
          for (const list of Object.values(state.db || {})) if (Array.isArray(list)) {
            for (const s of list) if (s && s.layer === l.id) s.layer = "main";
          }
          c.layers = c.layers.filter((x) => x !== l);
          if (c.active === l.id) c.active = "main";
          saveDb();
          saveFeatCfg();
          api.refresh();
        });
        return [active, name, vis, lock, keep, String(countInLayer(l.id)), move, del];
      });
      body.appendChild(table([tr("lyActive"), tr("amColName"), tr("lyVisible"), tr("lyLocked"), tr("lyKeepClean"), "#", "", ""], rows));
      body.appendChild(btn(tr("lyAdd"), () => {
        const id = "l" + Date.now().toString(36);
        c.layers.push({ id, name: `${tr("lyLayer")} ${c.layers.length + 1}`, visible: true, locked: false, keepClean: false });
        saveFeatCfg();
        api.refresh();
      }));
      body.appendChild(el("div", "font-size:11.5px;color:#787b86;margin-top:8px;", tr("lyNote")));
    }
    registerFeaturePanel("layers", "layers", "lyTitle", () => openFloatingPanel("layers", tr("lyTitle"), renderLayersPanel, { width: 560 }));
    const ST_DEFAULTS = { list: [], timeMode: "bars", priceMode: "pct" };
    function stCfg() {
      return featCfg("setupTemplates", ST_DEFAULTS);
    }
    function makeSetupTemplate(shapes, anchor, o) {
      const barSec = Math.max(1, (o.resMin || 1) * 60);
      return shapes.map((s) => {
        const copy = JSON.parse(JSON.stringify(s));
        delete copy.id;
        delete copy.alert;
        delete copy.jx;
        delete copy.layer;
        delete copy.originRes;
        delete copy._hitRects;
        delete copy._textEditRect;
        copy.pts = (s.pts || []).map((p) => ({
          dt: o.timeMode === "time" ? p.time - anchor.time : (p.time - anchor.time) / barSec,
          dp: o.priceMode === "abs" ? p.price - anchor.price : anchor.price ? (p.price - anchor.price) / anchor.price : 0
        }));
        return copy;
      });
    }
    function placeSetupTemplate(items, anchor, o) {
      const barSec = Math.max(1, (o.resMin || 1) * 60);
      return items.map((it) => {
        const s = JSON.parse(JSON.stringify(it));
        s.pts = it.pts.map((p) => ({
          time: Math.round(anchor.time + (o.timeMode === "time" ? p.dt : p.dt * barSec)),
          price: o.priceMode === "abs" ? anchor.price + p.dp : anchor.price * (1 + p.dp)
        }));
        return s;
      });
    }
    function lastBarAnchor() {
      const tv = tvChart();
      if (!tv) return null;
      try {
        const b = tv.series.bars();
        const v = b.valueAt(b.lastIndex());
        return v ? { time: v[0], price: v[4] } : null;
      } catch {
        return null;
      }
    }
    function stampTemplate(tpl, anchor) {
      const c = stCfg();
      const resMin = resolutionMinutes(getCurrentResolution()) || 1;
      const placed = placeSetupTemplate(tpl.items, anchor, { resMin, timeMode: tpl.timeMode || c.timeMode, priceMode: tpl.priceMode || c.priceMode });
      pushHistory();
      const ids = [];
      for (const s of placed) {
        s.id = Date.now() + Math.random();
        onFeatureShapeCreated(s);
        getShapes().push(s);
        ids.push(s.id);
      }
      state.selectedIds = new Set(ids);
      state.selectedId = ids[0] || null;
      saveDb();
      refreshStatus();
    }
    let pendingStamp = null;
    window.addEventListener("mousedown", (e) => {
      if (!pendingStamp || e.button !== 0) return;
      const x = e.clientX - chartRect.left, y = e.clientY - chartRect.top;
      if (x < 0 || y < 0 || x > chartRect.width || y > chartRect.height) return;
      const tpl = pendingStamp;
      pendingStamp = null;
      e.preventDefault();
      e.stopImmediatePropagation();
      const p = toChartPt(x, y);
      if (p && p.time != null) stampTemplate(tpl, { time: p.time, price: p.price });
    }, true);
    function renderSetupPanel(body, api) {
      const c = stCfg();
      body.appendChild(row(
        tr("stTime"),
        selectInput([["bars", tr("stBars")], ["time", tr("stClock")]], c.timeMode, (v) => {
          c.timeMode = v;
          saveFeatCfg();
        }),
        selectInput([["pct", tr("stPct")], ["abs", tr("stAbs")]], c.priceMode, (v) => {
          c.priceMode = v;
          saveFeatCfg();
        })
      ));
      const name = textInput("", () => {
      }, 180, tr("stName"));
      body.appendChild(row(tr("stSave"), name, btn(tr("stSaveBtn"), () => {
        const sel = getSelectedShapes().filter((s) => s.pts && s.pts.length);
        if (!sel.length) {
          showNotice(tr("stSelectFirst"), false);
          return;
        }
        const anchor = sel[0].pts[0];
        const resMin = resolutionMinutes(getCurrentResolution()) || 1;
        c.list.push({ id: Date.now().toString(36), name: name.value.trim() || `Setup ${c.list.length + 1}`, timeMode: c.timeMode, priceMode: c.priceMode, items: makeSetupTemplate(sel, anchor, { resMin, timeMode: c.timeMode, priceMode: c.priceMode }) });
        saveFeatCfg();
        api.refresh();
      }, true)));
      body.appendChild(section(tr("stList")));
      const rows = c.list.map((t) => [
        t.name,
        String(t.items.length),
        btn(tr("stAtClick"), () => {
          pendingStamp = t;
          showNotice(tr("stClickChart"));
        }),
        btn(tr("stAtLast"), () => {
          const a = lastBarAnchor();
          if (a) stampTemplate(t, a);
        }),
        btn("✕", () => {
          c.list = c.list.filter((x) => x !== t);
          saveFeatCfg();
          api.refresh();
        })
      ]);
      body.appendChild(rows.length ? table([tr("amColName"), "#", "", "", ""], rows) : el("div", "color:#787b86;", tr("stEmpty")));
      body.appendChild(el("div", "margin-top:8px;"));
      body.appendChild(btn(tr("exportJson"), () => downloadText("setup-templates.json", JSON.stringify(c.list, null, 2), "application/json")));
      const imp = document.createElement("input");
      imp.type = "file";
      imp.accept = ".json,application/json";
      imp.style.display = "none";
      imp.onchange = () => {
        const f = imp.files && imp.files[0];
        if (!f) return;
        f.text().then((txt) => {
          try {
            const arr = JSON.parse(txt);
            if (Array.isArray(arr)) {
              for (const t of arr) if (t && Array.isArray(t.items)) c.list.push(t);
              saveFeatCfg();
              api.refresh();
            }
          } catch {
            showNotice(tr("stBadFile"), false);
          }
        });
      };
      body.appendChild(imp);
      body.appendChild(btn(tr("stImport"), () => imp.click()));
    }
    registerFeaturePanel("setupTemplates", "setups", "stTitle", () => openFloatingPanel("setups", tr("stTitle"), renderSetupPanel, { width: 480 }));
    const PAL_DEFAULTS = {
      colors: [
        { name: "Support", color: "#089981" },
        { name: "Resistance", color: "#f23645" },
        { name: "HTF level", color: "#ff9800" },
        { name: "Liquidity", color: "#9c27b0" },
        { name: "Note", color: "#2962ff" }
      ],
      alsoFill: true,
      keyPrefix: "Alt+Shift"
    };
    function palCfg() {
      return featCfg("colorPalette", PAL_DEFAULTS);
    }
    function applyPaletteColor(color) {
      const sel = getSelectedShapes();
      if (!sel.length) {
        showNotice(tr("palSelectFirst"), false);
        return;
      }
      pushHistory();
      for (const s of sel) {
        s.color = color;
        if (palCfg().alsoFill) s.fillColor = color;
      }
      saveDb();
    }
    keyHooks.push((e, combo) => {
      if (!feat("colorPalette") || !combo) return false;
      const pre = String(palCfg().keyPrefix || "").trim();
      if (!pre) return false;
      const m = new RegExp(`^${pre.replace(/[+]/g, "\\+")}\\+([1-9])$`, "i").exec(combo);
      if (!m) return false;
      const c = palCfg().colors[Number(m[1]) - 1];
      if (!c) return false;
      applyPaletteColor(c.color);
      return true;
    });
    function renderPalettePanel(body, api) {
      const c = palCfg();
      const grid = el("div", "display:flex;flex-direction:column;gap:4px;");
      c.colors.forEach((p, i) => {
        const r = el("div", "display:flex;align-items:center;gap:6px;");
        const sw = el("button", `width:28px;height:22px;border-radius:4px;border:1px solid #363a45;background:${p.color};cursor:pointer;`);
        sw.title = tr("palApply");
        sw.onclick = () => applyPaletteColor(p.color);
        const ci = document.createElement("input");
        ci.type = "color";
        ci.value = p.color;
        ci.onchange = () => {
          p.color = ci.value;
          saveFeatCfg();
          api.refresh();
        };
        r.appendChild(sw);
        r.appendChild(el("span", "color:#787b86;width:18px;", i < 9 ? String(i + 1) : ""));
        r.appendChild(textInput(p.name, (v) => {
          p.name = v;
          saveFeatCfg();
        }, 150));
        r.appendChild(ci);
        r.appendChild(btn(tr("palApplyBtn"), () => applyPaletteColor(p.color)));
        r.appendChild(btn(tr("palDefault"), () => {
          state.config.color = p.color;
          saveConfig();
          showNotice(tr("palDefaultSet"));
        }));
        r.appendChild(btn("✕", () => {
          c.colors.splice(i, 1);
          saveFeatCfg();
          api.refresh();
        }));
        grid.appendChild(r);
      });
      body.appendChild(grid);
      body.appendChild(el("div", "margin-top:6px;"));
      body.appendChild(btn(tr("palAdd"), () => {
        const sel = getSelectedShape();
        c.colors.push({ name: `${tr("palColor")} ${c.colors.length + 1}`, color: sel && sel.color || state.config.color || "#2962ff" });
        saveFeatCfg();
        api.refresh();
      }));
      body.appendChild(row(tr("palAlsoFill"), checkInput(c.alsoFill, (v) => {
        c.alsoFill = v;
        saveFeatCfg();
      })));
      body.appendChild(row(tr("palKeys"), textInput(c.keyPrefix, (v) => {
        c.keyPrefix = v;
        saveFeatCfg();
      }, 110, "Alt+Shift"), el("span", "color:#787b86;", "+1…9")));
    }
    registerFeaturePanel("colorPalette", "palette", "palTitle", () => openFloatingPanel("palette", tr("palTitle"), renderPalettePanel, { width: 480 }));
    const RP_DEFAULTS = { autoFlag: true, hideUntilClosed: false };
    function rpCfg() {
      return featCfg("replayPractice", RP_DEFAULTS);
    }
    let practiceSession = 0;
    let replayWasActive = false;
    frameHooks.push(() => {
      const active = !!(state.replay && state.replay.active);
      if (active && !replayWasActive) practiceSession = Date.now();
      replayWasActive = active;
    });
    shapeCreatedHooks.push((s) => {
      if (!feat("replayPractice") || !rpCfg().autoFlag || !s || s.tool !== "long" && s.tool !== "short") return;
      if (!state.replay || !state.replay.active || state.replay.cutTime == null) return;
      s.jx = Object.assign({}, s.jx, { practice: true, practiceSession: practiceSession || Date.now() });
    });
    featureHooks.practiceCut = (s) => {
      if (!s.jx || !s.jx.practice) return null;
      if (state.replay && state.replay.active && state.replay.cutTime != null) return state.replay.cutTime;
      return null;
    };
    function renderPracticePanel(body, api) {
      const c = rpCfg();
      body.appendChild(row(tr("rpAutoFlag"), checkInput(c.autoFlag, (v) => {
        c.autoFlag = v;
        saveFeatCfg();
      })));
      body.appendChild(row(tr("rpHide"), checkInput(c.hideUntilClosed, (v) => {
        c.hideUntilClosed = v;
        saveFeatCfg();
        api.refresh();
      })));
      const active = !!(state.replay && state.replay.active);
      body.appendChild(el("div", `margin:6px 0;color:${active ? "#089981" : "#787b86"};`, active ? tr("rpActive") : tr("rpInactive")));
      const ids = /* @__PURE__ */ new Set();
      for (const s of getShapes()) if (s.jx && s.jx.practice && (!practiceSession || s.jx.practiceSession === practiceSession)) ids.add(String(s.id));
      const trades = Object.values(tradeStore).filter((t) => ids.has(String(t.id)));
      const shown = c.hideUntilClosed ? trades.filter((t) => CLOSED.has(t.status)) : trades;
      const st = computeJournalStats(trades);
      body.appendChild(section(tr("rpSession")));
      body.appendChild(el("div", "", `${tr("jrTrades")}: ${st.count} · ${tr("jrWin")}: ${(st.winRate * 100).toFixed(0)}% · ${tr("jrTotal")}: ${fmtR(st.totalR)} · ${tr("jrOpen")}: ${st.open}`));
      const rows = shown.sort((a, b) => a.entryTime - b.entryTime).map((t) => [fmtTime(t.entryTime, true), t.side, tr("jrSt_" + t.status), fmtR(t.r)]);
      body.appendChild(rows.length ? table([tr("amColTime"), "", tr("amColStatus"), "R"], rows) : el("div", "color:#787b86;margin-top:6px;", tr("rpEmpty")));
      body.appendChild(el("div", "margin-top:8px;"));
      body.appendChild(btn(tr("rpClear"), () => {
        pushHistory();
        const list = getShapes();
        for (let i = list.length - 1; i >= 0; i--) if (list[i].jx && list[i].jx.practice) list.splice(i, 1);
        saveDb();
        api.refresh();
      }));
      body.appendChild(el("div", "font-size:11.5px;color:#787b86;margin-top:8px;", tr("rpNote")));
    }
    registerFeaturePanel("replayPractice", "practice", "rpTitle", () => openFloatingPanel("practice", tr("rpTitle"), renderPracticePanel, { width: 440, live: 1500 }));
    const DR_DEFAULTS = { time: "21:00", weekdaysOnly: true, journal: true, prop: true, alerts: true, open: true, sessions: true, screenshot: false, lastSent: "" };
    function drCfg() {
      return featCfg("dailyReport", DR_DEFAULTS);
    }
    function buildDailyReport(now) {
      const c = drCfg();
      const d = new Date(now);
      const lines = [`🗓 ${tr("drTitle")} ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`];
      const dayStart = new Date(d);
      dayStart.setHours(0, 0, 0, 0);
      const since = dayStart.getTime() / 1e3;
      if (c.journal) {
        const today = Object.values(tradeStore).filter((t) => !t.practice && (t.exitTime || 0) >= since);
        const s = computeJournalStats(today);
        lines.push("", `📒 ${tr("jrTrades")}: ${s.count} · W ${s.wins} / L ${s.losses} · ${fmtR(s.totalR)} · ${s.totalPnl.toFixed(2)}`);
      }
      if (c.open) {
        const { totals } = buildTradeBoard(state.db, tradeStore, "active");
        lines.push(`📌 ${tr("jrOpen")}: ${totals.open} · ${tr("jrPending")}: ${totals.pending} · ${tr("tbOpenRisk")}: ${totals.openRisk.toFixed(2)}`);
      }
      if (c.prop && feat("propRisk")) {
        const st = currentPropStatus();
        if (st) lines.push(`🛡 ${tr("propBalance")}: ${st.balance.toFixed(2)} · ${tr("propDaily")}: ${Number.isFinite(st.dailyLeft) ? st.dailyLeft.toFixed(2) : "—"} · ${tr("propTotal")}: ${Number.isFinite(st.totalLeft) ? st.totalLeft.toFixed(2) : "—"}${st.target > 0 ? ` · ${tr("propTarget")} ${st.targetProgress.toFixed(0)}%` : ""}`);
      }
      if (c.alerts) {
        const fired = alertHistory.filter((h) => h.ms >= dayStart.getTime());
        lines.push(`🔔 ${tr("drAlerts")}: ${fired.length}`);
        for (const h of fired.slice(-5)) lines.push(`  · ${fmtTime(h.ms / 1e3)} ${h.ticker} ${h.name || h.tool} @ ${h.price}`);
      }
      if (c.sessions) {
        const sc = activeSessionConfig();
        const tomorrow = sessionClock(now, sc.sessions, sc.tz);
        if (tomorrow.next) lines.push(`⏰ ${tr("drNextSession")}: ${tomorrow.next.s.name} ${tr("cdStarts")} ${fmtLeft(tomorrow.next.startsMs - now, false)}`);
      }
      return lines.join("\n");
    }
    function sendDailyReport() {
      const text = buildDailyReport(Date.now());
      if (drCfg().screenshot && typeof telegramTarget === "function" && telegramTarget()) {
        return runLauncherAction({ action: "journal", clip: journalClip(), file_stem: "daily", markdown: "", save: false, caption: text, telegram: telegramTarget() }, 45e3);
      }
      return sendTelegramText(text);
    }
    setInterval(() => {
      if (!feat("dailyReport")) return;
      const c = drCfg();
      const d = /* @__PURE__ */ new Date();
      if (c.weekdaysOnly && (d.getDay() === 0 || d.getDay() === 6)) return;
      const stamp = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
      if (c.lastSent === stamp) return;
      if (d.getHours() * 60 + d.getMinutes() < (hhmmToMin(c.time) ?? 1260)) return;
      c.lastSent = stamp;
      saveFeatCfg();
      sendDailyReport();
    }, 6e4);
    function renderDailyPanel(body) {
      const c = drCfg();
      const set = (k) => (v) => {
        c[k] = v;
        saveFeatCfg();
      };
      body.appendChild(row(tr("drTime"), textInput(c.time, set("time"), 60, "21:00"), checkInput(c.weekdaysOnly, set("weekdaysOnly")), el("span", "", tr("drWeekdays"))));
      for (const k of ["journal", "open", "prop", "alerts", "sessions", "screenshot"]) body.appendChild(row(tr("dr_" + k), checkInput(c[k], set(k))));
      const pre = el("pre", "white-space:pre-wrap;background:#131722;border-radius:6px;padding:8px;font-size:11.5px;margin-top:8px;", buildDailyReport(Date.now()));
      body.appendChild(section(tr("drPreview")));
      body.appendChild(pre);
      body.appendChild(btn(tr("drSendNow"), () => sendDailyReport().then((r) => showNotice(r.ok ? tr("jrSent") : r.message, r.ok)), true));
      if (!telegramTarget()) body.appendChild(el("div", "color:#f0b90b;font-size:11.5px;margin-top:6px;", tr("telegramNotSet")));
    }
    registerFeaturePanel("dailyReport", "daily", "drPanelTitle", () => openFloatingPanel("daily", tr("drPanelTitle"), renderDailyPanel, { width: 440 }));
    const BG_DEFAULTS = { intervalSec: 15, includeBare: true };
    function bgCfg() {
      return featCfg("backgroundPrices", BG_DEFAULTS);
    }
    function binanceSymbolFor(ticker, includeBare) {
      const t = String(ticker || "").toUpperCase().trim();
      let ex = "", sym = t;
      if (t.includes(":")) [ex, sym] = t.split(":");
      let market = "spot";
      if (/\.P$/.test(sym)) {
        market = "futures";
        sym = sym.slice(0, -2);
      }
      if (/PERP$/.test(sym)) {
        market = "futures";
        sym = sym.slice(0, -4);
      }
      if (!/^[A-Z0-9]{5,20}$/.test(sym)) return null;
      const quote = /(USDT|USDC|FDUSD|BUSD|BTC|ETH|BNB|TRY|EUR)$/.test(sym);
      if (!quote) return null;
      if (ex) return ex === "BINANCE" ? { market, symbol: sym } : null;
      return includeBare ? { market, symbol: sym } : null;
    }
    featureHooks.bgCovers = (ticker) => !!binanceSymbolFor(ticker, bgCfg().includeBare) && ticker !== state.ticker;
    const bgRuntime = /* @__PURE__ */ new Map();
    let bgBusy = false;
    let bgLast = 0;
    let bgStatus = { at: 0, ok: true, message: "", count: 0 };
    function bgWatchList() {
      const out = [];
      for (const [ticker, list] of Object.entries(state.db || {})) {
        if (ticker === state.ticker || !Array.isArray(list)) continue;
        const m = binanceSymbolFor(ticker, bgCfg().includeBare);
        if (!m) continue;
        for (const s of list) if (s && s.alert && s.alert.enabled && isAlertSupportedTool(s.tool) && s.tool !== "autolevels" && s.tool !== "autofvg") out.push({ ticker, m, s });
      }
      return out;
    }
    function fireInBackground(ticker, s, price, detail) {
      const saved = state.ticker;
      const savedPhoto = s.alert.x && s.alert.x.telegramPhoto;
      if (savedPhoto) s.alert.x.telegramPhoto = false;
      try {
        state.ticker = ticker;
        fireShapeAlert(s, price, -1, Date.now(), detail ? `${detail} · ${tr("amStBackground")}` : tr("amStBackground"));
      } finally {
        state.ticker = saved;
        if (savedPhoto) s.alert.x.telegramPhoto = true;
      }
    }
    async function bgPoll() {
      if (!feat("backgroundPrices") || bgBusy) return;
      const now = Date.now();
      if (now - bgLast < Math.max(5, bgCfg().intervalSec || 15) * 1e3) return;
      bgLast = now;
      const watch = bgWatchList();
      if (!watch.length) return;
      const spot = Array.from(new Set(watch.filter((w) => w.m.market === "spot").map((w) => w.m.symbol)));
      const futures = Array.from(new Set(watch.filter((w) => w.m.market === "futures").map((w) => w.m.symbol)));
      bgBusy = true;
      try {
        const r = await runLauncherAction({ action: "prices", spot, futures }, 2e4);
        bgStatus = { at: Date.now(), ok: r.ok, message: r.ok ? "" : r.message, count: 0 };
        if (!r.ok) return;
        let prices = {};
        try {
          prices = JSON.parse(r.message);
        } catch {
          return;
        }
        const nowSec = Math.floor(Date.now() / 1e3);
        for (const { ticker, m, s } of watch) {
          const price = prices[(m.market === "futures" ? "F:" : "") + m.symbol];
          if (!Number.isFinite(price)) continue;
          bgStatus.count++;
          const rt = bgRuntime.get(s.id);
          const bounds = getShapeAlertBoundsAtTime(s, nowSec);
          if (!rt) {
            bgRuntime.set(s.id, { prev: price, prevInside: bounds && bounds.type === "range" ? price >= bounds.min && price <= bounds.max : null });
            continue;
          }
          const res = checkAlertCondition(s.alert.condition, bounds, price, rt.prev, rt.prevInside);
          if (res.matched) fireInBackground(ticker, s, price, res.detail);
          rt.prev = price;
          rt.prevInside = res.inside;
        }
      } finally {
        bgBusy = false;
      }
    }
    setInterval(() => {
      bgPoll();
    }, 2e3);
    tickerHooks.push(() => bgRuntime.clear());
    function renderBgPanel(body) {
      const c = bgCfg();
      body.appendChild(row(tr("bgInterval"), numInput(c.intervalSec, (v) => {
        c.intervalSec = Math.max(5, v || 15);
        saveFeatCfg();
      }, "1", 60)));
      body.appendChild(row(tr("bgBare"), checkInput(c.includeBare, (v) => {
        c.includeBare = v;
        saveFeatCfg();
      })));
      const w = bgWatchList();
      body.appendChild(section(tr("bgWatching")));
      body.appendChild(w.length ? table([tr("amColSymbol"), "Binance", tr("amColName")], w.map((x) => [x.ticker, `${x.m.market === "futures" ? "USDⓈ-M " : ""}${x.m.symbol}`, x.s.alert.name || trTool(x.s.tool)])) : el("div", "color:#787b86;", tr("bgNone")));
      if (bgStatus.at) body.appendChild(el("div", `margin-top:6px;color:${bgStatus.ok ? "#089981" : "#f23645"};`, bgStatus.ok ? `${tr("bgLastOk")} ${fmtTime(bgStatus.at / 1e3)} (${bgStatus.count})` : bgStatus.message));
      body.appendChild(el("div", "font-size:11.5px;color:#787b86;margin-top:8px;", tr("bgNote")));
    }
    registerFeaturePanel("backgroundPrices", "bgprices", "bgTitle", () => openFloatingPanel("bgprices", tr("bgTitle"), renderBgPanel, { width: 440, live: 3e3 }));
    refreshFeatureLauncher();
    if (typeof refreshFavBar === "function") refreshFavBar();
    overlayLog("info", "OVERLAY", `Overlay build ${typeof NLL_BUILD !== "undefined" ? NLL_BUILD : "dev"} loaded`);
    logFeatureState("Add-ons on");
  }
  if (document.body && document.head) {
    startOverlay();
  } else {
    window.addEventListener("DOMContentLoaded", startOverlay, { once: true });
  }
})();
