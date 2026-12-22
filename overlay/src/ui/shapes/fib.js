  function renderLevelGrid(ctx, s, opts) {
    const { levelsKey, colorsKey, poolKey, defaultPool, defaultActive, oneColorFlag, margin } = opts;
    const pool = (s[poolKey] ? s[poolKey].slice() : defaultPool.slice());
    const active = (s[levelsKey] || defaultActive || pool).slice();
    for (const lv of active) {
      if (!pool.includes(lv)) pool.push(lv);
    }
    const slots = pool.map((lvl) => ({ val: lvl, checked: active.includes(lvl) }));
    s[poolKey] = pool;
    const syncLevels = () => {
      s[poolKey] = slots.map((sl) => sl.val);
      const activeSet = new Set();
      for (const sl of slots) {
        if (sl.checked && Number.isFinite(sl.val)) activeSet.add(sl.val);
      }
      s[levelsKey] = Array.from(activeSet).sort((x, y) => x - y);
    };
    const grid = document.createElement("div");
    grid.style.cssText = `display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px 14px;margin:${margin};width:100%;`;
    slots.forEach((slot) => {
      const cell = document.createElement("div");
      cell.style.cssText = `display:flex;align-items:center;gap:8px;font-size:12px;width:100%;min-width:0;opacity:${slot.checked ? "1" : "0.45"};transition:opacity 0.12s;`;
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "tvd-checkbox";
      cb.checked = slot.checked;
      cb.onchange = () => {
        slot.checked = cb.checked;
        cell.style.opacity = slot.checked ? "1" : "0.45";
        syncLevels();
      };
      const box = document.createElement("input");
      box.type = "number";
      box.step = "any";
      box.className = "tvd-input";
      box.style.cssText = "flex:1;min-width:0;width:0;padding:0 8px;";
      box.value = String(slot.val);
      const applyBoxValue = (restoreInvalid) => {
        const raw = box.value.trim();
        const nv = raw === "" ? NaN : parseFloat(raw);
        if (!Number.isFinite(nv)) {
          if (restoreInvalid) box.value = String(slot.val);
          return;
        }
        if (nv === slot.val) return;
        const prev = slot.val;
        slot.val = nv;
        if (s[colorsKey] && s[colorsKey][String(prev)]) {
          if (!s[colorsKey][String(nv)]) s[colorsKey][String(nv)] = s[colorsKey][String(prev)];
          const stillUsed = slots.some((sl) => sl.val === prev);
          if (!stillUsed) delete s[colorsKey][String(prev)];
        }
        syncLevels();
      };
      box.oninput = () => applyBoxValue(false);
      box.onchange = () => applyBoxValue(true);
      const lCol = (s[colorsKey] && s[colorsKey][String(slot.val)]) || s.color || state.config.color;
      cell.appendChild(cb);
      cell.appendChild(box);
      ctx.addColorInput(cell, lCol, undefined, (c) => {
        if (!s[colorsKey]) s[colorsKey] = {};
        s[colorsKey][String(slot.val)] = c;
        s[oneColorFlag] = false;
      });
      grid.appendChild(cell);
    });
    ctx.body.appendChild(grid);
  }

  function renderFibPanel(ctx, s) {
    if (s.tool === "fibo" || s.tool === "fibext") {
      ctx.addRow(tr("trendLineLabel"), (ctrl) => {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = s.showFibTrendline !== false;
        cb.onchange = () => { s.showFibTrendline = cb.checked; };
        ctrl.appendChild(cb);
        ctx.addColorInput(ctrl, s.fibTrendColor || "#787b86", undefined, (c) => { s.fibTrendColor = c; });
        addLineStylePicker(ctrl, s.fibTrendStyle || "dash", (st) => { s.fibTrendStyle = st; });
      });
      ctx.addRow(tr("levelsLineLabel"), (ctrl) => {
        addLineStylePicker(ctrl, s.lineStyle || "solid", (st) => { s.lineStyle = st; });
        addLineWidthPicker(ctrl, s.lineWidth || 1, (w) => { s.lineWidth = w; });
      });
      ctx.addExtendRow();
    } else {
      ctx.addBorderOrLineRow(false);
      ctx.addBackgroundRow();
    }

    if (s.tool === "fibo" || s.tool === "fibext") {
      const basePool = s.tool === "fibext"
        ? toolLevelPool("fibext")
        : [0, 0.236, 0.382, 0.5, 0.618, 0.705, 0.786, 1, 1.272, 1.414, 1.618, 2.618, -0.236, -0.5];
      const allLvls = s.fibLevels || (s.tool === "fibext" ? TOOL_LEVEL_DEFAULTS.fibext.map((d) => d[0]) : state.config.fibLevels);
      renderLevelGrid(ctx, s, {
        levelsKey: "fibLevels",
        colorsKey: "fibColors",
        poolKey: "fibPool",
        defaultPool: basePool,
        defaultActive: allLvls,
        oneColorFlag: "fibOneColor",
        margin: "6px 0",
      });

      ctx.addRow(tr("useOneColor"), (ctrl) => {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = !!s.fibOneColor;
        cb.onchange = () => { s.fibOneColor = cb.checked; };
        ctrl.appendChild(cb);
        ctx.addColorInput(ctrl, s.fibOneColorVal || s.color || state.config.color, undefined, (c) => {
          s.fibOneColorVal = c;
          s.fibOneColor = true;
          cb.checked = true;
        });
      });

      ctx.addRow(tr("backgroundLabel"), (ctrl) => {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = s.showFill !== false && (s.fillOpacity ?? state.config.fillOpacity) > 0;
        cb.onchange = () => {
          s.showFill = cb.checked;
          if (cb.checked && (s.fillOpacity ?? 0) === 0) {
            s.fillOpacity = 0.12;
            rng.value = "0.12";
          }
        };
        const rng = document.createElement("input");
        rng.type = "range";
        rng.className = "tvd-alpha-slider";
        rng.min = "0";
        rng.max = "1";
        rng.step = "0.02";
        rng.value = String(s.showFill === false ? 0 : (s.fillOpacity ?? state.config.fillOpacity ?? 0.12));
        rng.oninput = () => {
          s.fillOpacity = Number(rng.value);
          s.showFill = Number(rng.value) > 0;
          cb.checked = s.showFill;
        };
        ctrl.appendChild(cb);
        ctrl.appendChild(rng);
      });

      ctx.addCheckRow(tr("reverseLabel"), !!s.fibReverse, (v) => { s.fibReverse = v; });
      ctx.addCheckRow(tr("pricesLabel"), s.showFibPrices !== false, (v) => { s.showFibPrices = v; });

      ctx.addRow(tr("levelsLabel"), (ctrl) => {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = s.showFibLevels !== false;
        cb.onchange = () => { s.showFibLevels = cb.checked; };
        ctrl.appendChild(cb);
        ctx.addCustomSelect(
          ctrl,
          [{ value: "values", label: tr("valuesLabel") }, { value: "percent", label: tr("percentLabel") }],
          s.fibFormat || "values",
          (v) => { s.fibFormat = v; },
          "flex:1;"
        );
      });

      ctx.addRow(tr("labelsLabel"), (ctrl) => {
        ctx.addCustomSelect(
          ctrl,
          [
            { value: "left", label: tr("alignLeft") },
            { value: "center", label: tr("alignCenter") },
            { value: "right", label: tr("alignRight") },
          ],
          s.fibLabelAlign || "left",
          (v) => { s.fibLabelAlign = v; },
          "flex:1;"
        );
        ctx.addCustomSelect(
          ctrl,
          [
            { value: "top", label: tr("alignTop") },
            { value: "middle", label: tr("alignMiddle") },
            { value: "bottom", label: tr("alignBottom") },
          ],
          s.fibLabelVAlign || "top",
          (v) => { s.fibLabelVAlign = v; },
          "flex:1;"
        );
      });

      ctx.addRow(tr("tabText"), (ctrl) => {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = s.showFibText !== false;
        cb.onchange = () => { s.showFibText = cb.checked; };
        ctrl.appendChild(cb);
        ctx.addCustomSelect(
          ctrl,
          [
            { value: "left", label: tr("alignLeft") },
            { value: "center", label: tr("alignCenter") },
            { value: "right", label: tr("alignRight") },
          ],
          s.fibTextAlign || "center",
          (v) => { s.fibTextAlign = v; },
          "flex:1;"
        );
        ctx.addCustomSelect(
          ctrl,
          [
            { value: "top", label: tr("alignTop") },
            { value: "middle", label: tr("alignMiddle") },
            { value: "bottom", label: tr("alignBottom") },
          ],
          s.fibTextVAlign || "top",
          (v) => { s.fibTextVAlign = v; },
          "flex:1;"
        );
      });

      ctx.addRow(tr("fontSizeLabel"), (ctrl) => {
        ctx.addCustomSelect(
          ctrl,
          [10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 40].map((sz) => ({ value: String(sz), label: String(sz) })),
          String(s.fontSize || 11),
          (v) => { s.fontSize = Number(v); },
          "width:88px;"
        );
      });
    } else {
      if (TOOL_LEVEL_DEFAULTS[s.tool]) {
        renderToolLevels(ctx, s);
      }
      ctx.addCheckRow(tr("pricesLabel"), s.showFibPrices !== false, (v) => { s.showFibPrices = v; });
    }
  }

  function toolLevelPool(tool) {
    const vals = TOOL_LEVEL_DEFAULTS[tool].map((d) => d[0]).concat(TOOL_LEVEL_EXTRA_POOL[tool] || []);
    return Array.from(new Set(vals)).sort((x, y) => x - y);
  }

  // Level grid (toggle / edit value / color) for Fib channel, fan, arcs, circles, wedge, time ext, Gann fan.
  function renderToolLevels(ctx, s) {
    const defaults = TOOL_LEVEL_DEFAULTS[s.tool];
    // Seed per-level colors so the swatches show the real default colors.
    if (!s.fibColors) {
      s.fibColors = {};
      for (const [l, c] of defaults) if (c) s.fibColors[String(l)] = c;
    }
    renderLevelGrid(ctx, s, {
      levelsKey: "fibLevels",
      colorsKey: "fibColors",
      poolKey: "fibPool",
      defaultPool: toolLevelPool(s.tool),
      defaultActive: defaults.map((d) => d[0]),
      oneColorFlag: "fibOneColor",
      margin: "6px 0",
    });
    ctx.addCheckRow(tr("useOneColor"), !!s.fibOneColor, (v) => { s.fibOneColor = v; });
  }

  function renderGannFanPanel(ctx, s) {
    ctx.addBorderOrLineRow(false);
    ctx.addBackgroundRow();
    renderToolLevels(ctx, s);
  }

  function renderGannBoxPanel(ctx, s) {
    const defaultGannPool = [0, 0.25, 0.382, 0.5, 0.618, 0.75, 1];
    const addSec = (title) => {
      const h = document.createElement("div");
      h.style.cssText = "font-size:11px;font-weight:700;color:#787b86;letter-spacing:0.6px;margin:4px 0 2px;";
      h.textContent = title;
      ctx.body.appendChild(h);
    };
    const addLevelGrid = (levelsKey, colorsKey, poolKey) => {
      renderLevelGrid(ctx, s, {
        levelsKey,
        colorsKey,
        poolKey,
        defaultPool: defaultGannPool,
        oneColorFlag: "gannOneColor",
        margin: "4px 0",
      });
    };
    const addBgSliderRow = (enabledKey, opacityKey, defaultOn) => {
      ctx.addRow(tr("backgroundLabel"), (ctrl) => {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = defaultOn ? s[enabledKey] !== false : !!s[enabledKey];
        cb.onchange = () => { s[enabledKey] = cb.checked; };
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
    ctx.addCheckRow(tr("leftLabels"), !!s.gannLeftLabels, (v) => { s.gannLeftLabels = v; });
    ctx.addCheckRow(tr("rightLabels"), s.gannRightLabels !== false, (v) => { s.gannRightLabels = v; });
    addBgSliderRow("gannPriceBg", "gannPriceBgOpacity", true);

    const sep = document.createElement("div");
    sep.style.cssText = "height:1px;background:#2b2e38;margin:6px 0;";
    ctx.body.appendChild(sep);

    addSec(tr("gannTimeLevels"));
    addLevelGrid("gannTimeLevels", "gannTimeColors", "gannTimePool");
    ctx.addCheckRow(tr("topLabels"), !!s.gannTopLabels, (v) => { s.gannTopLabels = v; });
    ctx.addCheckRow(tr("bottomLabels"), s.gannBottomLabels !== false, (v) => { s.gannBottomLabels = v; });
    addBgSliderRow("gannTimeBg", "gannTimeBgOpacity", false);

    const sep2 = document.createElement("div");
    sep2.style.cssText = "height:1px;background:#2b2e38;margin:6px 0;";
    ctx.body.appendChild(sep2);

    ctx.addRow(tr("useOneColor"), (ctrl) => {
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "tvd-checkbox";
      cb.checked = !!s.gannOneColor;
      cb.onchange = () => { s.gannOneColor = cb.checked; };
      ctrl.appendChild(cb);
      ctx.addColorInput(ctrl, s.gannOneColorVal || s.color || state.config.color, undefined, (c) => {
        s.gannOneColorVal = c;
        s.gannOneColor = true;
        cb.checked = true;
      });
    });

    ctx.addRow(tr("anglesLabel"), (ctrl) => {
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "tvd-checkbox";
      cb.checked = s.gannAngles !== false;
      cb.onchange = () => { s.gannAngles = cb.checked; };
      ctrl.appendChild(cb);
      ctx.addColorInput(ctrl, s.gannAnglesColor || s.color || state.config.color, undefined, (c) => {
        s.gannAnglesColor = c;
      });
    });

    ctx.addCheckRow(tr("reverseLabel"), !!s.gannReverse, (v) => { s.gannReverse = v; });
  }

  for (const t of ["fibo", "fibext", "fibchannel", "fibfan", "fibarcs", "fibcircles", "fibwedge", "fibtimeext", "pitchfan"]) {
    SHAPE_STYLE_PANELS[t] = renderFibPanel;
  }
  SHAPE_STYLE_PANELS.fibtime = (ctx, s) => {
    ctx.addBorderOrLineRow(false);
    const defaultPool = [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144];
    const defaultActive = [0, 1, 2, 3, 5, 8, 13, 21];
    renderLevelGrid(ctx, s, {
      levelsKey: "fibTimeLevels",
      colorsKey: "fibTimeColors",
      poolKey: "fibTimePool",
      defaultPool,
      defaultActive,
      oneColorFlag: "fibTimeOneColor",
      margin: "6px 0",
    });
    ctx.addCheckRow(tr("useOneColor"), !!s.fibTimeOneColor, (v) => { s.fibTimeOneColor = v; });
    ctx.addCheckRow(tr("levelsLabel"), s.showFibLevels !== false, (v) => { s.showFibLevels = v; });
  };
  SHAPE_STYLE_PANELS.fibspiral = (ctx, s) => {
    ctx.addBorderOrLineRow(false);
    ctx.addCheckRow(tr("counterclockwiseLabel"), !!s.counterclockwise, (v) => { s.counterclockwise = v; });
  };
  for (const t of ["gannbox", "gannfixed", "gannsquare"]) {
    SHAPE_STYLE_PANELS[t] = renderGannBoxPanel;
  }
  SHAPE_STYLE_PANELS.gannfan = renderGannFanPanel;
