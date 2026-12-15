  function renderGeometryPanel(ctx, s, target) {
    ctx.addBorderOrLineRow(true);
    if (s.tool === "box") {
      ctx.addExtendRow();
    }
    ctx.addBackgroundRow();
    if (s.tool === "box") {
      ctx.addRow(tr("middleLineLabel"), (ctrl) => {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = target.showMidline !== false;
        cb.onchange = () => { target.showMidline = cb.checked; };
        ctrl.appendChild(cb);
        ctx.addColorInput(ctrl, target.midlineColor || target.color || state.config.color, target.midlineOpacity ?? 1, (c, op) => {
          target.midlineColor = c;
          target.midlineOpacity = op;
        });
        addLineWidthPicker(ctrl, target.midlineWidth || 1, (w) => { target.midlineWidth = w; });
        addLineStylePicker(ctrl, target.midlineStyle || "dash", (st) => { target.midlineStyle = st; });
      });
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
    ctx.addCheckRow(tr("elliottLabelsFade"), !!target.labelsFollowOpacity, (v) => { target.labelsFollowOpacity = v; }, tr("elliottLabelsFadeHelp"));
  }
  for (const t of ["elliott12345", "elliottabc", "elliottabcde", "elliottwxy", "elliottwxyxz"]) {
    SHAPE_STYLE_PANELS[t] = renderElliottPanel;
  }
  for (const t of ["sineline", "cyclic", "path", "brush", "highlighter"]) {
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
