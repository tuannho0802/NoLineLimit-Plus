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
  for (const t of ["note", "comment", "pricelabel", "signpost", "flag"]) {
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
