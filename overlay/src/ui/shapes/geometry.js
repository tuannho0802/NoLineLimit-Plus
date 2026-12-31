  function renderGeometryPanel(ctx, s, target) {
    ctx.addBorderOrLineRow(true);
    if (s.tool === "box") {
      ctx.addExtendRow();
    }
    ctx.addBackgroundRow();
    if (s.tool === "box") {
      addMidlineRow(ctx, target, "dash");
    }
  }

  for (const t of ["box", "circle", "ellipse", "triangle", "xabcd", "cypher", "abcd", "headshoulders", "threedrives", "timecycles"]) {
    SHAPE_STYLE_PANELS[t] = renderGeometryPanel;
  }
  function renderElliottPanel(ctx, s, target) {
    ctx.addRow(tr("colorLabel"), (ctrl) => {
      ctx.addColorInput(ctrl, target.color || state.config.color, target.lineOpacity ?? 1, (c, op) => {
        target.color = c;
        target.lineOpacity = op;
      });
    });
    ctx.addRow(tr("elliottWave"), (ctrl) => {
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "tvd-checkbox";
      cb.checked = target.showWave !== false;
      cb.onchange = () => { target.showWave = cb.checked; };
      ctrl.appendChild(cb);
      addLineWidthPicker(ctrl, target.lineWidth || 2, (w) => { target.lineWidth = w; });
      addLineStylePicker(ctrl, target.lineStyle || "solid", (st) => { target.lineStyle = st; });
    });
    ctx.addRow(tr("elliottDegree"), (ctrl) => {
      ctx.addCustomSelect(
        ctrl,
        ELLIOTT_DEGREES.map((d) => ({ value: d.key, label: tr("elliottDeg_" + d.key) })),
        target.elliottDegree || ELLIOTT_DEFAULT_DEGREE,
        (v) => { target.elliottDegree = v; },
      );
    });
    ctx.addRow(tr("elliottLabels"), (ctrl) => {
      ctx.addColorInput(ctrl, target.labelColor || target.color || state.config.color, 1, (c) => { target.labelColor = c; });
      ctx.addCustomSelect(
        ctrl,
        [10, 12, 14, 16, 18, 20, 24, 28].map((n) => ({ value: String(n), label: String(n) })),
        String(target.labelFontSize || 16),
        (v) => { target.labelFontSize = Number(v); },
        "width:64px;"
      );
      const b = document.createElement("button");
      b.type = "button";
      b.className = "tvd-seg-btn" + (target.labelBold ? " active" : "");
      b.style.cssText = "font-weight:700;min-width:30px;";
      b.textContent = "B";
      b.title = tr("elliottLabelBold");
      b.onclick = () => { target.labelBold = !target.labelBold; b.classList.toggle("active", !!target.labelBold); };
      ctrl.appendChild(b);
    });
    ctx.addCheckRow(tr("labelsAvoidCandles"), target.avoidCandles !== false, (v) => { target.avoidCandles = v; }, tr("labelsAvoidCandlesHelp"));
    ctx.addCheckRow(tr("elliottStartLabel"), !!target.showStartLabel, (v) => { target.showStartLabel = v; }, tr("elliottStartLabelHelp"));
    ctx.addCheckRow(tr("elliottLabelsFade"), !!target.labelsFollowOpacity, (v) => { target.labelsFollowOpacity = v; }, tr("elliottLabelsFadeHelp"));
  }
  for (const t of ["elliott12345", "elliottabc", "elliottabcde", "elliottwxy", "elliottwxyxz"]) {
    SHAPE_STYLE_PANELS[t] = renderElliottPanel;
  }
  SHAPE_STYLE_PANELS.path = (ctx, s) => {
    ctx.addBorderOrLineRow(false);
    addLineEndsRow(ctx, s);
  };
  for (const t of ["sineline", "cyclic", "brush", "highlighter"]) {
    SHAPE_STYLE_PANELS[t] = (ctx) => ctx.addBorderOrLineRow(false);
  }
  for (const t of ["textnote", "pricenote", "callout"]) {
    SHAPE_STYLE_PANELS[t] = (ctx) => {
      ctx.addBorderOrLineRow(false);
      ctx.addBackgroundRow();
    };
  }
  // Comment / Price label have no line: their colour is the border, drawn when ticked
  // (off for labels saved before, so they look the same). Background is their main colour.
  for (const t of ["comment", "pricelabel"]) {
    SHAPE_STYLE_PANELS[t] = (ctx, s, target) => {
      ctx.addBackgroundRow();
      ctx.addRow(tr("borderLabel"), (ctrl) => {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = target.showBorder === true;
        cb.onchange = () => { target.showBorder = cb.checked; };
        ctrl.appendChild(cb);
        ctx.addColorInput(ctrl, target.color || state.config.color, target.lineOpacity ?? 1, (c, op) => {
          target.color = c;
          target.lineOpacity = op;
          target.showBorder = true;
          cb.checked = true;
        });
      });
    };
  }
  for (const t of ["note", "signpost", "flag"]) {
    SHAPE_STYLE_PANELS[t] = (ctx, s, target) => {
      ctx.addRow(tr("colorLabel"), (ctrl) => {
        ctx.addColorInput(ctrl, target.color || state.config.color, target.lineOpacity ?? 1, (c, op) => {
          target.color = c;
          target.lineOpacity = op;
        });
      });
      if (t !== "flag") ctx.addBackgroundRow();
    };
  }
  SHAPE_STYLE_PANELS.table = (ctx, s, target) => {
    ctx.addBorderOrLineRow(true);
    ctx.addBackgroundRow();
  };
  // Arrow mark up / down: colour, length and width (px). The mark is filled, so it has no line
  // width or style. ensureArrowMarkStyle shows an older mark with the colour it was drawn in.
  for (const t of ["arrowup", "arrowdown"]) {
    SHAPE_STYLE_PANELS[t] = (ctx, s, target) => {
      ensureArrowMarkStyle(target);
      ctx.addRow(tr("arrowColorLabel"), (ctrl) => {
        ctx.addColorInput(ctrl, target.color, target.lineOpacity ?? 1, (c, op) => {
          target.color = c;
          target.lineOpacity = op;
          target.arrowStyleV2 = true;
        });
      });
      const addSizeRow = (label, key, def) => {
        ctx.addRow(label, (ctrl) => {
          const inp = document.createElement("input");
          inp.type = "number";
          inp.min = String(ARROW_MARK_MIN_SIZE);
          inp.max = String(ARROW_MARK_MAX_SIZE);
          inp.step = "1";
          inp.className = "tvd-input";
          inp.style.flex = "1";
          inp.value = String(clampArrowMarkSize(target[key], def));
          inp.oninput = () => {
            const v = parseFloat(inp.value);
            if (Number.isFinite(v) && v > 0) target[key] = clampArrowMarkSize(v, def);
          };
          inp.onchange = () => {
            target[key] = clampArrowMarkSize(inp.value, def);
            inp.value = String(target[key]);
          };
          ctrl.appendChild(inp);
          const unit = document.createElement("span");
          unit.textContent = "px";
          unit.style.cssText = "opacity:0.65;font-size:12px;";
          ctrl.appendChild(unit);
        });
      };
      addSizeRow(tr("arrowLengthLabel"), "arrowLength", ARROW_MARK_DEFAULT_LENGTH);
      addSizeRow(tr("arrowWidthLabel"), "arrowWidth", ARROW_MARK_DEFAULT_WIDTH);
    };
  }
