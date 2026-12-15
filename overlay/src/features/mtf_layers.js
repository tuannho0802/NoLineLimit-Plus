  // ===== Add-ons: multi-timeframe rules, layers + clean chart =====

  // ---------- Multi-timeframe rules ----------
  const MTF_DEFAULTS = { mode: "sameAndLower", dimLower: 0.65, badge: true, badgeSize: 10 };
  function mtfCfg() {
    return featCfg("mtf", MTF_DEFAULTS);
  }

  /** Pure: should a drawing made on originRes show on res, and with what opacity. */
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
    const set = (k) => (v) => { c[k] = v; saveFeatCfg(); };
    body.appendChild(row(tr("mtfMode"), selectInput([["all", tr("mtfAll")], ["sameAndLower", tr("mtfSameLower")], ["sameOnly", tr("mtfSameOnly")]], c.mode, set("mode"))));
    body.appendChild(row(tr("mtfDim"), numInput(c.dimLower, set("dimLower"), "0.05", 60)));
    body.appendChild(row(tr("mtfBadge"), checkInput(c.badge, set("badge")), numInput(c.badgeSize, set("badgeSize"), "1", 50)));
    const sel = getSelectedShapes();
    body.appendChild(section(tr("mtfSelected")));
    if (!sel.length) body.appendChild(el("div", "color:#787b86;", tr("mtfSelectHint")));
    else {
      const first = sel[0];
      body.appendChild(row(tr("mtfOrigin"), selectInput([["", "—"], ...["1", "5", "15", "30", "60", "240", "1D", "1W"].map((r) => [r, tfLabel(r)])], first.originRes || "", (v) => { for (const s of sel) s.originRes = v || undefined; saveDb(); api.refresh(); })));
      body.appendChild(row(tr("mtfIgnore"), checkInput(first.mtfIgnore, (v) => { for (const s of sel) s.mtfIgnore = v; saveDb(); })));
    }
    body.appendChild(el("div", "font-size:11.5px;color:#787b86;margin-top:8px;", tr("mtfNote")));
  }
  registerFeaturePanel("mtf", "mtf", "mtfTitle", () => openFloatingPanel("mtf", tr("mtfTitle"), renderMtfPanel, { width: 400, live: 1500 }));

  // ---------- Layers + clean chart ----------
  const LY_DEFAULTS = {
    layers: [{ id: "main", name: "Main", visible: true, locked: false, keepClean: false }],
    active: "main",
    clean: false,
    cleanKey: "Alt+C",
    cleanKeepAlerts: true,
    cleanKeepTools: "long,short", // tool ids that stay visible in clean mode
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

  /** Pure: hide rule for layers + clean mode. */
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
    for (const list of Object.values(state.db || {})) if (Array.isArray(list)) for (const s of list) if (s && layerOf(s) === id) n++;
    return n;
  }

  function renderLayersPanel(body, api) {
    const c = lyCfg();
    body.appendChild(row(tr("lyClean"), checkInput(c.clean, (v) => { c.clean = v; saveFeatCfg(); }), el("span", "color:#787b86;", c.cleanKey || "—")));
    body.appendChild(row(tr("lyCleanKeep"), checkInput(c.cleanKeepAlerts, (v) => { c.cleanKeepAlerts = v; saveFeatCfg(); }), el("span", "", tr("lyCleanKeepAlerts")), textInput(c.cleanKeepTools, (v) => { c.cleanKeepTools = v; saveFeatCfg(); }, 140, "long,short")));
    body.appendChild(section(tr("lyLayers")));
    const rows = c.layers.map((l) => {
      const active = el("input", "");
      active.type = "radio";
      active.name = "nll-layer-active";
      active.checked = c.active === l.id;
      active.onchange = () => { c.active = l.id; saveFeatCfg(); };
      const name = textInput(l.name, (v) => { l.name = v || l.name; saveFeatCfg(); }, 120);
      const vis = checkInput(l.visible, (v) => { l.visible = v; saveFeatCfg(); });
      const lock = checkInput(l.locked, (v) => { l.locked = v; saveFeatCfg(); applyLayerLock(l); });
      const keep = checkInput(l.keepClean, (v) => { l.keepClean = v; saveFeatCfg(); });
      const move = btn(tr("lyMoveHere"), () => {
        const sel = getSelectedShapes();
        for (const s of sel) { s.layer = l.id; s.locked = !!l.locked; }
        saveDb();
        api.refresh();
      });
      const del = l.id === "main" ? el("span", "") : btn("✕", () => {
        for (const list of Object.values(state.db || {})) if (Array.isArray(list)) for (const s of list) if (s && s.layer === l.id) s.layer = "main";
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
