  // ===== Add-on features: flags, settings, floating panels =====
  // Every add-on is OFF unless the NoLineLimit launcher turned it on (window.__NLL_FEATURES__,
  // updated live through window.__nllSetFeatures). Nothing here can be enabled from the overlay.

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
      try { fn(prev, FEATURES); } catch (e) { overlayLog("error", "FEATURE", String(e && e.message ? e.message : e)); }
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

  // Backup restore pushed by the launcher.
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

  // Tools that belong to an add-on are hidden while it is off.
  const FEATURE_TOOLS = { autofvg: "fvgOb" };
  function isToolEnabled(tid) {
    const k = FEATURE_TOOLS[tid];
    return !k || feat(k);
  }

  // Per-feature settings live in state.config.featureSettings[<key>].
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

  // ---- Generic hooks the core calls (each feature registers into them) ----
  const shapeHiders = [];
  const shapeCreatedHooks = [];
  const frameHooks = [];
  const tickerHooks = [];
  const keyHooks = [];
  // Optional single hooks filled by later add-ons (e.g. background prices, prop-firm sizing).
  /** @type {{ bgCovers?: (t:string)=>boolean, capRisk?: (riskMoney:number, shape:any)=>number|null, practiceCut?: (s:any)=>number|null }} */
  const featureHooks = {};

  const alphaHooks = [];
  function featureShapeAlpha(s) {
    let a = 1;
    for (const fn of alphaHooks) {
      try { a *= fn(s); } catch {}
    }
    return a;
  }

  function featureHidesShape(s, res) {
    for (const fn of shapeHiders) {
      try { if (fn(s, res)) return true; } catch {}
    }
    return false;
  }
  function onFeatureShapeCreated(s) {
    for (const fn of shapeCreatedHooks) {
      try { fn(s); } catch {}
    }
  }
  function runFeatureFrame(tv) {
    for (const fn of frameHooks) {
      try { fn(tv); } catch {}
    }
  }
  function onFeatureTickerChange(prev, next) {
    for (const fn of tickerHooks) {
      try { fn(prev, next); } catch {}
    }
  }
  function handleFeatureKeydown(e, combo) {
    for (const fn of keyHooks) {
      try { if (fn(e, combo)) return true; } catch {}
    }
    return false;
  }

  // ---- Floating panels ----
  const FEATURE_PANELS = []; // { key, id, label, open }
  function registerFeaturePanel(key, id, labelKey, open) {
    FEATURE_PANELS.push({ key, id, labelKey, open });
  }

  const openPanels = new Map();

  function openFloatingPanel(id, title, render, opts) {
    const o = Object.assign({ width: 420, live: 0 }, opts || {});
    let p = openPanels.get(id);
    if (p) {
      p.el.style.zIndex = String(nextPanelZ());
      p.refresh();
      return p;
    }
    const pos = featCfg("panelPos")[id] || { x: 80 + openPanels.size * 30, y: 90 + openPanels.size * 30 };
    const el = document.createElement("div");
    el.className = "tvd-feature-panel";
    el.style.cssText = `position:fixed;left:${pos.x}px;top:${pos.y}px;width:${o.width}px;max-height:70vh;display:flex;flex-direction:column;z-index:${nextPanelZ()};background:#1e222d;color:#d1d4dc;border:1px solid #363a45;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.45);font:12.5px ${UI_FONT_STACK};resize:both;overflow:hidden;min-width:260px;min-height:120px;`;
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
    el.appendChild(head);
    el.appendChild(body);
    document.body.appendChild(el);
    let timer = null;
    const api = {
      el,
      body,
      refresh() {
        const st = body.scrollTop;
        body.innerHTML = "";
        try { render(body, api); } catch (e) { body.textContent = String(e && e.message ? e.message : e); }
        body.scrollTop = st;
      },
      close() {
        if (timer) clearInterval(timer);
        el.remove();
        openPanels.delete(id);
      },
    };
    x.onclick = () => api.close();
    el.addEventListener("mousedown", () => { el.style.zIndex = String(nextPanelZ()); });
    // Drag by the header; remember the position.
    head.addEventListener("mousedown", (e) => {
      if (e.target === x) return;
      const sx = e.clientX - el.offsetLeft;
      const sy = e.clientY - el.offsetTop;
      const move = (ev) => {
        el.style.left = `${Math.max(0, Math.min(window.innerWidth - 80, ev.clientX - sx))}px`;
        el.style.top = `${Math.max(0, Math.min(window.innerHeight - 40, ev.clientY - sy))}px`;
      };
      const up = () => {
        window.removeEventListener("mousemove", move, true);
        window.removeEventListener("mouseup", up, true);
        const pp = featCfg("panelPos");
        pp[id] = { x: el.offsetLeft, y: el.offsetTop };
        saveFeatCfg();
      };
      window.addEventListener("mousemove", move, true);
      window.addEventListener("mouseup", up, true);
      e.preventDefault();
    });
    // Keys typed inside a panel must not reach TradingView / overlay shortcuts.
    el.addEventListener("keydown", (e) => e.stopPropagation());
    if (o.live > 0) timer = setInterval(() => { if (!el.contains(document.activeElement)) api.refresh(); }, o.live);
    openPanels.set(id, api);
    api.refresh();
    return api;
  }

  let panelZ = 2147483000;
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
  // "Remember last drawing settings" switched on: pick up the copy saved with the drawings
  // (newer one wins), then keep the presets there from now on.
  onFeaturesChanged((prev, next) => {
    if (next.rememberStyle === true && prev.rememberStyle !== true) {
      adoptDbToolPresets();
      storeToolPresets();
      scheduleSaveDb();
    }
  });

  // ---- Small DOM helpers for panels ----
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
    i.onchange = () => { const v = parseFloat(i.value); onChange(Number.isFinite(v) ? v : null); };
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
        if (c instanceof Node) td.appendChild(c); else td.textContent = c == null ? "" : String(c);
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
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function toCsv(rows) {
    const q = (v) => {
      const s = v == null ? "" : String(v);
      return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return rows.map((r) => r.map(q).join(",")).join("\n");
  }

  // ---- "⊕" launcher in the status pill: lists the panels of enabled add-ons ----
  let featureMenu = null;
  function refreshFeatureLauncher() {
    if (typeof pillPlusBtn === "undefined") return;
    const n = FEATURE_PANELS.filter((p) => feat(p.key)).length;
    const any = n > 0;
    pillPlusBtn.style.display = any ? "inline-flex" : "none";
    const cnt = pillPlusBtn.querySelector(".nll-addon-count");
    if (cnt) cnt.textContent = `${tr("addonsShort")} ${n}`;
    if (!any && featureMenu) { featureMenu.remove(); featureMenu = null; }
  }
  function toggleFeatureMenu(anchor) {
    if (featureMenu) { featureMenu.remove(); featureMenu = null; return; }
    featureMenu = el("div", `position:fixed;z-index:${nextPanelZ()};background:#1e222d;border:1px solid #363a45;border-radius:6px;padding:4px;box-shadow:0 6px 18px rgba(0,0,0,.4);font:12.5px ${UI_FONT_STACK};min-width:200px;`);
    const r = anchor.getBoundingClientRect();
    featureMenu.style.left = `${r.left}px`;
    featureMenu.style.top = `${r.bottom + 6}px`;
    for (const p of FEATURE_PANELS) {
      if (!feat(p.key)) continue;
      const it = el("div", "padding:6px 10px;border-radius:4px;cursor:pointer;color:#d1d4dc;", tr(p.labelKey));
      it.onmouseenter = () => { it.style.background = "#2a2e39"; };
      it.onmouseleave = () => { it.style.background = "transparent"; };
      it.onclick = () => { featureMenu.remove(); featureMenu = null; p.open(); };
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
    const d = new Date(tSec * 1000);
    const p = (n) => String(n).padStart(2, "0");
    const hm = `${p(d.getHours())}:${p(d.getMinutes())}`;
    return withDate ? `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${hm}` : hm;
  }
