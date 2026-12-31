  function renderLongShortInputs(ctx, s) {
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

    ctx.addRow(tr("accountSizeLabel"), (ctrl) => {
      ctrl.appendChild(mkNum(s.accountSize ?? 1000, "10", (v) => { if (v > 0) s.accountSize = v; }));
    });
    const spec = getSymbolSpec();
    ctx.addRow(tr("lotSizeLabel"), (ctrl) => {
      // Auto = standard contract of the current symbol (forex 100,000, XAU 100 oz, ...).
      const inp = mkNum(lotSizeFor(s, spec), "1", (v) => { if (v > 0) { s.lotSize = v; s.lotSizeMode = "manual"; sel.textContent = tr("manualLabel"); } });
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
    ctx.addRow(tr("riskLabel"), (ctrl) => {
      ctrl.appendChild(mkNum(s.riskVal ?? 25, "1", (v) => { if (v >= 0) s.riskVal = v; }));
      ctx.addCustomSelect(
        ctrl,
        [{ value: "%", label: "%" }, { value: "USD", label: "USD" }],
        s.riskType || "%",
        (v) => { s.riskType = v; },
        "min-width:74px;"
      );
    });
    ctx.addRow(tr("entryPriceLabel"), (ctrl) => {
      const p0 = s.pts[0]?.price;
      ctrl.appendChild(mkNum(p0 != null ? Number(p0.toFixed(Math.max(0, Math.min(8, Math.round(-Math.log10(tickSizeFor(s, spec))))))) : "", "any", (v) => {
        if (s.pts[0]) s.pts[0].price = v;
      }));
    });
    ctx.addRow(tr("leverageLabel"), (ctrl) => {
      ctrl.appendChild(mkNum(s.leverage ?? 10000, "1", (v) => { if (v > 0) s.leverage = v; }));
    }, tr("leverageHelp"));
    ctx.addRow(tr("feePerLotLabel"), (ctrl) => {
      ctrl.appendChild(mkNum(s.feePerLot ?? 0, "0.1", (v) => { if (v >= 0) s.feePerLot = v; }));
    }, tr("feePerLotHelp"));
    ctx.addRow(tr("tickSizeLabel"), (ctrl) => {
      const inp = mkNum(s.tickSizeOverride ?? "", "any", (v) => { s.tickSizeOverride = v > 0 ? v : undefined; });
      inp.placeholder = String(spec.tickSize);
      ctrl.appendChild(inp);
    }, tr("tickSizeHelp"));
    {
      const st = computePositionStats(s, spec);
      if (st) {
        const info = document.createElement("div");
        info.style.cssText = "font-size:12px;color:#b2b5be;margin:4px 0 2px;line-height:1.5;";
        info.textContent = `${tr("positionSizeLabel")}: ${formatQty(st, spec)} · ${tr("riskLabel")}: ${st.lossAtStop.toFixed(2)} · ${tr("rewardLabel")}: ${st.profitAtTarget.toFixed(2)}` +
          (st.limitedByLeverage ? ` · ${tr("leverageCapped")}` : "") +
          (spec.known ? "" : ` · ${tr("specUnknown")}`);
        ctx.body.appendChild(info);
      }
    }

    const addSec = (title) => {
      const h = document.createElement("div");
      h.style.cssText = "font-size:11px;font-weight:700;color:#787b86;letter-spacing:0.6px;margin:8px 0 2px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.08);";
      h.textContent = title;
      ctx.body.appendChild(h);
    };

    const entryP = s.pts[0]?.price;
    const slP = s.pts[1]?.price;
    const rr = s.rrRatio || 2;
    const riskAbs = entryP != null && slP != null ? Math.abs(entryP - slP) : null;
    const tpAbs = riskAbs != null ? riskAbs * rr : null;
    const tpP = entryP != null && tpAbs != null ? (isLong ? entryP + tpAbs : entryP - tpAbs) : null;
    const tick = tickSizeFor(s, spec);
    const digits = Math.max(0, Math.min(8, Math.round(-Math.log10(tick))));

    addSec(tr("profitLevelHeader"));
    ctx.addRow(tr("ticksLabel"), (ctrl) => {
      const tVal = tpAbs != null ? Math.round(tpAbs / tick) : "";
      ctrl.appendChild(mkNum(tVal, "1", (v) => {
        if (riskAbs && riskAbs > 0 && v > 0) s.rrRatio = Math.max(0.01, (v * tick) / riskAbs);
      }));
    });
    ctx.addRow(tr("priceLabel"), (ctrl) => {
      ctrl.appendChild(mkNum(tpP != null ? Number(tpP.toFixed(digits)) : "", "any", (v) => {
        if (entryP != null && riskAbs && riskAbs > 0) {
          const dist = isLong ? v - entryP : entryP - v;
          if (dist > 0) s.rrRatio = Math.max(0.01, dist / riskAbs);
        }
      }));
    });

    addSec(tr("stopLevelHeader"));
    ctx.addRow(tr("ticksLabel"), (ctrl) => {
      const sVal = riskAbs != null ? Math.round(riskAbs / tick) : "";
      ctrl.appendChild(mkNum(sVal, "1", (v) => {
        if (entryP != null && v > 0 && s.pts[1]) {
          s.pts[1].price = isLong ? entryP - v * tick : entryP + v * tick;
        }
      }));
    });
    ctx.addRow(tr("priceLabel"), (ctrl) => {
      ctrl.appendChild(mkNum(slP != null ? Number(slP.toFixed(digits)) : "", "any", (v) => {
        if (s.pts[1]) s.pts[1].price = v;
      }));
    });
  }

  function renderLongShortStyle(ctx, s) {
    ctx.addRow(tr("linesLabel"), (ctrl) => {
      ctx.addColorInput(ctrl, s.lineColor || "#787b86", s.lineOpacity ?? 1, (c, op) => {
        s.lineColor = c;
        s.lineOpacity = op;
      });
      addLineWidthPicker(ctrl, s.lineWidth || 1, (w) => { s.lineWidth = w; });
    });
    ctx.addRow(tr("stopColorLabel"), (ctrl) => {
      ctx.addColorInput(ctrl, s.stopColor || "#f23645", s.stopOpacity ?? 0.2, (c, op) => {
        s.stopColor = c;
        s.stopOpacity = op;
      });
    });
    ctx.addRow(tr("targetColorLabel"), (ctrl) => {
      ctx.addColorInput(ctrl, s.targetColor || "#089981", s.targetOpacity ?? 0.2, (c, op) => {
        s.targetColor = c;
        s.targetOpacity = op;
      });
    });
    ctx.addRow(tr("textLabel"), (ctrl) => {
      ctx.addColorInput(ctrl, s.textColor || "#ffffff", undefined, (c) => { s.textColor = c; });
      ctx.addCustomSelect(
        ctrl,
        [10, 11, 12, 13, 14, 16].map((sz) => ({ value: sz, label: String(sz) })),
        s.fontSize || 12,
        (v) => { s.fontSize = Number(v); },
        "min-width:74px;"
      );
    });
    ctx.addCheckRow(tr("priceLabels"), s.showEndpointPrices !== false, (v) => { s.showEndpointPrices = v; });

    const infoHdr = document.createElement("div");
    infoHdr.style.cssText = "font-size:11px;font-weight:700;color:#787b86;letter-spacing:0.6px;margin:6px 0 2px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.08);";
    infoHdr.textContent = tr("infoHeader");
    ctx.body.appendChild(infoHdr);

    ctx.addCheckRow(tr("compactStatsLabel"), !!s.compactStats, (v) => { s.compactStats = v; }, tr("helpCompactStats"));
    ctx.addCheckRow(tr("alwaysShowStats"), !!s.alwaysShowStats, (v) => { s.alwaysShowStats = v; }, tr("helpAlwaysShowStats"));
  }

  function renderRangePanel(ctx) {
    ctx.addBorderOrLineRow(false);
    ctx.addBackgroundRow();
  }

  SHAPE_INPUT_PANELS.long = renderLongShortInputs;
  SHAPE_INPUT_PANELS.short = renderLongShortInputs;
  SHAPE_STYLE_PANELS.long = renderLongShortStyle;
  SHAPE_STYLE_PANELS.short = renderLongShortStyle;
  SHAPE_INPUT_PANELS.barspattern = (ctx, s) => {
    ctx.addCheckRow(tr("mirroredLabel"), !!s.mirrored, (v) => { s.mirrored = v; });
  };
  SHAPE_INPUT_PANELS.ghostfeed = (ctx, s) => {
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
    ctx.addRow(tr("avgHeightPxLabel"), (ctrl) => {
      ctrl.appendChild(mk(s.ghostAvgHeight ?? 14, 2, 100, (v) => { s.ghostAvgHeight = v; }));
    });
    ctx.addRow(tr("variancePctLabel"), (ctrl) => {
      ctrl.appendChild(mk(s.ghostVariance ?? 50, 0, 100, (v) => { s.ghostVariance = v; }));
    });
  };
  function renderVolumeProfileStyle(ctx, s) {
    ctx.addRow(tr("widthBoxPctLabel"), (ctrl) => {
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
    ctx.addRow(tr("placementLabel"), (ctrl) => {
      ctx.addCustomSelect(
        ctrl,
        [{ value: "left", label: tr("alignLeft") }, { value: "right", label: tr("alignRight") }],
        s.vpPlacement || (s.tool === "anchoredvp" ? "right" : "left"),
        (v) => { s.vpPlacement = v; },
        "flex:1;"
      );
    });
    ctx.addRow(tr("upVolumeLabel"), (ctrl) => {
      ctx.addColorInput(ctrl, s.vpUpColor || "#26c6da", s.vpOpacity ?? 0.65, (c, op) => {
        s.vpUpColor = c;
        s.vpOpacity = op;
      });
    });
    ctx.addRow(tr("downVolumeLabel"), (ctrl) => {
      ctx.addColorInput(ctrl, s.vpDownColor || "#ec407a", s.vpOpacity ?? 0.65, (c, op) => {
        s.vpDownColor = c;
        s.vpOpacity = op;
      });
    });
    ctx.addRow(tr("pocLabel"), (ctrl) => {
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "tvd-checkbox";
      cb.checked = s.vpShowPoc !== false;
      cb.onchange = () => { s.vpShowPoc = cb.checked; };
      ctrl.appendChild(cb);
      ctx.addColorInput(ctrl, s.vpPocColor || "#000000", undefined, (c) => { s.vpPocColor = c; });
      addLineWidthPicker(ctrl, s.vpPocWidth || 2, (w) => { s.vpPocWidth = w; });
    });
    ctx.addCheckRow(tr("vahValLabel"), !!s.vpShowVa, (v) => { s.vpShowVa = v; });
    ctx.addBackgroundRow();
  }

  SHAPE_INPUT_PANELS.anchoredvwap = (ctx, s) => {
    ctx.addRow(tr("sourceLabel"), (ctrl) => {
      ctx.addCustomSelect(
        ctrl,
        [
          { value: "hlc3", label: "HLC3" },
          { value: "close", label: "Close" },
          { value: "hl2", label: "HL2" },
          { value: "ohlc4", label: "OHLC4" },
        ],
        s.vwapSource || "hlc3",
        (v) => { s.vwapSource = v; },
        "flex:1;"
      );
    });
    ctx.addCheckRow(tr("showStDevBandsLabel"), s.vwapShowBands !== false, (v) => { s.vwapShowBands = v; });
    ctx.addRow(tr("bandsMultLabel"), (ctrl) => {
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
  SHAPE_STYLE_PANELS.anchoredvwap = (ctx, s) => {
    ctx.addBorderOrLineRow(false);
    ctx.addRow(tr("bandColorLabel"), (ctrl) => {
      ctx.addColorInput(ctrl, s.vwapBandColor || "#4caf50", s.fillOpacity ?? 0.08, (c, op) => {
        s.vwapBandColor = c;
        s.fillOpacity = op;
      });
    });
  };
  SHAPE_STYLE_PANELS.forecast = (ctx, s) => {
    ctx.addBorderOrLineRow(false);
    const baseCol = s.color || "#2962ff";
    const addFcColor = (label, key, fallback) => {
      ctx.addRow(label, (ctrl) => {
        ctx.addColorInput(ctrl, s[key] || fallback, undefined, (c) => { s[key] = c; });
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
    ctx.addCheckRow(tr("fcShowArrow"), s.showForecastArrow !== false, (v) => { s.showForecastArrow = v; });
    ctx.addCheckRow(tr("fcShowChange"), s.showForecastChange !== false, (v) => { s.showForecastChange = v; });
    ctx.addCheckRow(tr("fcShowDuration"), s.showForecastDuration !== false, (v) => { s.showForecastDuration = v; });
    ctx.addCheckRow(tr("fcShowPrice"), s.showForecastPrice !== false, (v) => { s.showForecastPrice = v; });
    ctx.addCheckRow(tr("fcShowTime"), s.showForecastTime !== false, (v) => { s.showForecastTime = v; });
    ctx.addCheckRow(tr("fcShowStatus"), s.showForecastStatus !== false, (v) => { s.showForecastStatus = v; });
  };
  SHAPE_STYLE_PANELS.sector = renderRangePanel;
  SHAPE_STYLE_PANELS.frvp = renderVolumeProfileStyle;
  SHAPE_STYLE_PANELS.anchoredvp = renderVolumeProfileStyle;
  // Bars pattern / Ghost feed: the candles' own colours (the line colour only outlines a selected one).
  function renderBarsColorPanel(ctx, s, target) {
    ctx.addRow(tr("barUpColorLabel"), (ctrl) => {
      ctx.addColorInput(ctrl, target.barUpColor || BAR_UP_DEFAULT, undefined, (c) => { target.barUpColor = c; });
    });
    ctx.addRow(tr("barDownColorLabel"), (ctrl) => {
      ctx.addColorInput(ctrl, target.barDownColor || BAR_DOWN_DEFAULT, undefined, (c) => { target.barDownColor = c; });
    });
  }
  SHAPE_STYLE_PANELS.ghostfeed = renderBarsColorPanel;
  SHAPE_STYLE_PANELS.barspattern = renderBarsColorPanel;

  // Price / Date / Date-and-price range. "Automatic colour" is the TradingView look (blue, red
  // when pointing down) that older versions always drew; changing a colour, width or style turns
  // it off, starting from the colour the drawing shows (startRangeCustomStyle in ruler.js).
  function renderRangeDrawingPanel(ctx, s, target) {
    const auto = target.rangeCustomColor !== true;
    const shown = auto ? rangeDrawnColor(target) : null;
    ctx.addCheckRow(tr("rangeAutoColorLabel"), auto, (v) => {
      if (v) target.rangeCustomColor = false;
      else startRangeCustomStyle(target);
      renderSettingsModal();
    }, tr("helpRangeAutoColor"));
    ctx.addRow(tr("lineLabel"), (ctrl) => {
      ctx.addColorInput(ctrl, shown || target.color, auto ? 1 : target.lineOpacity ?? 1, (c, op) => {
        startRangeCustomStyle(target);
        target.color = c;
        target.lineOpacity = op;
      });
      addLineWidthPicker(ctrl, auto ? 1 : target.lineWidth || 1, (w) => {
        startRangeCustomStyle(target);
        target.lineWidth = w;
      });
      addLineStylePicker(ctrl, auto ? "solid" : target.lineStyle || "solid", (st) => {
        startRangeCustomStyle(target);
        target.lineStyle = st;
      });
    });
    ctx.addRow(tr("backgroundLabel"), (ctrl) => {
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "tvd-checkbox";
      cb.checked = auto || target.showFill !== false;
      cb.onchange = () => {
        startRangeCustomStyle(target);
        target.showFill = cb.checked;
      };
      ctrl.appendChild(cb);
      ctx.addColorInput(ctrl, shown || target.fillColor || target.color, auto ? 0.2 : target.fillOpacity ?? 0.2, (c, op) => {
        startRangeCustomStyle(target);
        target.fillColor = c;
        target.fillOpacity = op;
        target.showFill = true;
        cb.checked = true;
      });
    });
  }
  for (const t of ["measure", "daterange", "datepricerange"]) {
    SHAPE_STYLE_PANELS[t] = renderRangeDrawingPanel;
  }

  // ---- Sessions / killzones ----
  function addTzSelect(ctx, s) {
    ctx.addRow(tr("timezoneLabel"), (ctrl) => {
      ctx.addCustomSelect(
        ctrl,
        SESSION_TIMEZONES.map((z) => ({ value: z, label: z.replace(/_/g, " ") })),
        s.sessTz || "America/New_York",
        (v) => { s.sessTz = v; },
        "flex:1;",
      );
    }, tr("timezoneHelp"));
  }

  SHAPE_INPUT_PANELS.sessions = (ctx, s) => {
    if (!Array.isArray(s.sessions)) s.sessions = DEFAULT_SESSIONS.map((x) => ({ ...x }));
    addTzSelect(ctx, s);
    for (const sess of s.sessions) {
      ctx.addRow("", (ctrl) => {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = sess.on !== false;
        cb.onchange = () => { sess.on = cb.checked; };
        const name = document.createElement("input");
        name.type = "text";
        name.className = "tvd-input";
        name.style.cssText = "width:92px;";
        name.value = sess.name;
        name.onchange = () => { sess.name = name.value.trim() || sess.name; };
        const mkTime = (val, onCh) => {
          const t = document.createElement("input");
          t.type = "time";
          t.className = "tvd-input";
          t.style.cssText = "width:84px;";
          t.value = val;
          t.onchange = () => { if (/^\d{2}:\d{2}$/.test(t.value)) onCh(t.value); };
          return t;
        };
        ctrl.appendChild(cb);
        ctrl.appendChild(name);
        ctrl.appendChild(mkTime(sess.start, (v) => { sess.start = v; }));
        ctrl.appendChild(mkTime(sess.end, (v) => { sess.end = v; }));
        ctx.addColorInput(ctrl, sess.color, undefined, (c) => { sess.color = c; });
      });
    }
    ctx.addCheckRow(tr("sessionLabelsLabel"), s.sessLabels !== false, (v) => { s.sessLabels = v; });
    ctx.addRow(tr("opacityLabel"), (ctrl) => {
      const rng = document.createElement("input");
      rng.type = "range";
      rng.className = "tvd-alpha-slider";
      rng.min = "0.02";
      rng.max = "0.6";
      rng.step = "0.02";
      rng.value = String(s.sessOpacity ?? 0.12);
      rng.oninput = () => { s.sessOpacity = Number(rng.value); };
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
    ctx.body.appendChild(reset);
  };
  SHAPE_STYLE_PANELS.sessions = (ctx, s) => SHAPE_INPUT_PANELS.sessions(ctx, s);

  // ---- Automatic levels (PDH/PDL, PWH/PWL, opens) ----
  SHAPE_INPUT_PANELS.autolevels = (ctx, s) => {
    addTzSelect(ctx, s);
    const rows = [
      ["lvPd", tr("lvPdLabel"), true, ["pdh", "pdl"]],
      ["lvPw", tr("lvPwLabel"), true, ["pwh", "pwl"]],
      ["lvDayOpen", tr("lvDayOpenLabel"), true, ["do"]],
      ["lvWeekOpen", tr("lvWeekOpenLabel"), false, ["wo"]],
    ];
    for (const [key, label, defOn, colorKeys] of rows) {
      ctx.addRow(label, (ctrl) => {
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.className = "tvd-checkbox";
        cb.checked = defOn ? s[key] !== false : !!s[key];
        cb.onchange = () => { s[key] = cb.checked; };
        ctrl.appendChild(cb);
        for (const ck of colorKeys) {
          const def = /h$/.test(ck) ? "#089981" : /l$/.test(ck) ? "#f23645" : (s.color || "#787b86");
          ctx.addColorInput(ctrl, (s.lvColors && s.lvColors[ck]) || def, undefined, (c) => {
            s.lvColors = Object.assign({}, s.lvColors, { [ck]: c });
          });
        }
      });
    }
    const hint = document.createElement("div");
    hint.style.cssText = "font-size:11.5px;color:#787b86;margin-top:6px;line-height:1.45;";
    hint.textContent = tr("autoLevelsHint");
    ctx.body.appendChild(hint);
  };
  SHAPE_STYLE_PANELS.autolevels = (ctx, s) => {
    ctx.addRow(tr("lineLabel"), (ctrl) => {
      addLineWidthPicker(ctrl, s.lineWidth || 1, (w) => { s.lineWidth = w; });
      addLineStylePicker(ctrl, s.lineStyle || "dash", (st) => { s.lineStyle = st; });
    });
  };
