  // ===== Add-ons: setup templates (groups of drawings) and the named colour palette =====

  // ---------- Setup templates ----------
  const ST_DEFAULTS = { list: [], timeMode: "bars", priceMode: "pct" };
  function stCfg() {
    return featCfg("setupTemplates", ST_DEFAULTS);
  }

  /**
   * Pure: turn drawings into a template relative to an anchor point.
   * @param {any[]} shapes
   * @param {{time:number, price:number}} anchor
   * @param {{resMin:number, timeMode:string, priceMode:string}} o
   */
  function makeSetupTemplate(shapes, anchor, o) {
    const barSec = Math.max(1, (o.resMin || 1) * 60);
    return shapes.map((s) => {
      const copy = JSON.parse(JSON.stringify(s));
      delete copy.id; delete copy.alert; delete copy.jx; delete copy.layer; delete copy.originRes; delete copy._hitRects; delete copy._textEditRect;
      copy.pts = (s.pts || []).map((p) => ({
        dt: o.timeMode === "time" ? p.time - anchor.time : (p.time - anchor.time) / barSec,
        dp: o.priceMode === "abs" ? p.price - anchor.price : anchor.price ? (p.price - anchor.price) / anchor.price : 0,
      }));
      return copy;
    });
  }

  /** Pure: place a template at a new anchor. */
  function placeSetupTemplate(items, anchor, o) {
    const barSec = Math.max(1, (o.resMin || 1) * 60);
    return items.map((it) => {
      const s = JSON.parse(JSON.stringify(it));
      s.pts = it.pts.map((p) => ({
        time: Math.round(anchor.time + (o.timeMode === "time" ? p.dt : p.dt * barSec)),
        price: o.priceMode === "abs" ? anchor.price + p.dp : anchor.price * (1 + p.dp),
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
    } catch { return null; }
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
    body.appendChild(row(tr("stTime"), selectInput([["bars", tr("stBars")], ["time", tr("stClock")]], c.timeMode, (v) => { c.timeMode = v; saveFeatCfg(); }),
      selectInput([["pct", tr("stPct")], ["abs", tr("stAbs")]], c.priceMode, (v) => { c.priceMode = v; saveFeatCfg(); })));
    const name = textInput("", () => {}, 180, tr("stName"));
    body.appendChild(row(tr("stSave"), name, btn(tr("stSaveBtn"), () => {
      const sel = getSelectedShapes().filter((s) => s.pts && s.pts.length);
      if (!sel.length) { showNotice(tr("stSelectFirst"), false); return; }
      const anchor = sel[0].pts[0];
      const resMin = resolutionMinutes(getCurrentResolution()) || 1;
      c.list.push({ id: Date.now().toString(36), name: name.value.trim() || `Setup ${c.list.length + 1}`, timeMode: c.timeMode, priceMode: c.priceMode, items: makeSetupTemplate(sel, anchor, { resMin, timeMode: c.timeMode, priceMode: c.priceMode }) });
      saveFeatCfg();
      api.refresh();
    }, true)));
    body.appendChild(section(tr("stList")));
    const rows = c.list.map((t) => [t.name, String(t.items.length),
      btn(tr("stAtClick"), () => { pendingStamp = t; showNotice(tr("stClickChart")); }),
      btn(tr("stAtLast"), () => { const a = lastBarAnchor(); if (a) stampTemplate(t, a); }),
      btn("✕", () => { c.list = c.list.filter((x) => x !== t); saveFeatCfg(); api.refresh(); })]);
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
          if (Array.isArray(arr)) { for (const t of arr) if (t && Array.isArray(t.items)) c.list.push(t); saveFeatCfg(); api.refresh(); }
        } catch { showNotice(tr("stBadFile"), false); }
      });
    };
    body.appendChild(imp);
    body.appendChild(btn(tr("stImport"), () => imp.click()));
  }
  registerFeaturePanel("setupTemplates", "setups", "stTitle", () => openFloatingPanel("setups", tr("stTitle"), renderSetupPanel, { width: 480 }));

  // ---------- Named colour palette ----------
  const PAL_DEFAULTS = {
    colors: [
      { name: "Support", color: "#089981" },
      { name: "Resistance", color: "#f23645" },
      { name: "HTF level", color: "#ff9800" },
      { name: "Liquidity", color: "#9c27b0" },
      { name: "Note", color: "#2962ff" },
    ],
    alsoFill: true,
    keyPrefix: "Alt+Shift",
  };
  function palCfg() {
    return featCfg("colorPalette", PAL_DEFAULTS);
  }

  function applyPaletteColor(color) {
    const sel = getSelectedShapes();
    if (!sel.length) { showNotice(tr("palSelectFirst"), false); return; }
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
      ci.onchange = () => { p.color = ci.value; saveFeatCfg(); api.refresh(); };
      r.appendChild(sw);
      r.appendChild(el("span", "color:#787b86;width:18px;", i < 9 ? String(i + 1) : ""));
      r.appendChild(textInput(p.name, (v) => { p.name = v; saveFeatCfg(); }, 150));
      r.appendChild(ci);
      r.appendChild(btn(tr("palApplyBtn"), () => applyPaletteColor(p.color)));
      r.appendChild(btn(tr("palDefault"), () => { state.config.color = p.color; saveConfig(); showNotice(tr("palDefaultSet")); }));
      r.appendChild(btn("✕", () => { c.colors.splice(i, 1); saveFeatCfg(); api.refresh(); }));
      grid.appendChild(r);
    });
    body.appendChild(grid);
    body.appendChild(el("div", "margin-top:6px;"));
    body.appendChild(btn(tr("palAdd"), () => {
      const sel = getSelectedShape();
      c.colors.push({ name: `${tr("palColor")} ${c.colors.length + 1}`, color: (sel && sel.color) || state.config.color || "#2962ff" });
      saveFeatCfg();
      api.refresh();
    }));
    body.appendChild(row(tr("palAlsoFill"), checkInput(c.alsoFill, (v) => { c.alsoFill = v; saveFeatCfg(); })));
    body.appendChild(row(tr("palKeys"), textInput(c.keyPrefix, (v) => { c.keyPrefix = v; saveFeatCfg(); }, 110, "Alt+Shift"), el("span", "color:#787b86;", "+1…9")));
  }
  registerFeaturePanel("colorPalette", "palette", "palTitle", () => openFloatingPanel("palette", tr("palTitle"), renderPalettePanel, { width: 480 }));
