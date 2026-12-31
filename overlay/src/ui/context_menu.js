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
    const row = document.createElement("div");
    row.className = "tvd-ctx-item" + (opts.disabled ? " disabled" : "") + (opts.danger ? " danger" : "");
    if (opts.checkable) {
      const chk = document.createElement("span");
      chk.className = "tvd-ctx-check";
      chk.textContent = opts.checked ? "✓" : "";
      row.appendChild(chk);
    } else if (opts.icon !== undefined) {
      const ico = document.createElement("span");
      ico.className = "tvd-ctx-ico";
      ico.innerHTML = opts.icon || "";
      row.appendChild(ico);
    }
    const lbl = document.createElement("span");
    lbl.className = "tvd-ctx-lbl";
    lbl.textContent = opts.label;
    row.appendChild(lbl);
    if (opts.shortcut) {
      const sc = document.createElement("span");
      sc.className = "tvd-ctx-shortcut";
      sc.textContent = opts.shortcut;
      row.appendChild(sc);
    }
    if (opts.hasSubmenu) {
      const arr = document.createElement("span");
      arr.className = "tvd-ctx-arrow";
      arr.textContent = "›";
      row.appendChild(arr);
    }
    if (!opts.disabled) {
      row.onmouseenter = () => {
        if (parent === ctxMenu) {
          if (opts.onHover) opts.onHover(row);
          else hideCtxSubmenu();
        }
      };
      row.onclick = (ev) => {
        ev.stopPropagation();
        if (opts.onClick) opts.onClick(row);
      };
    }
    parent.appendChild(row);
    return row;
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
        },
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
        },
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
            if (props[k] !== undefined) state.config[k] = props[k];
          }
          saveConfig();
          closeShapeContextMenu();
        },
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
                showPriceLabels: state.config.showPriceLabels,
              });
              // These tools' defaults are not the general line colour.
              if (isArrowMarkTool(sh.tool)) {
                Object.assign(sh, { color: ARROW_MARK_COLORS[sh.tool], arrowLength: ARROW_MARK_DEFAULT_LENGTH, arrowWidth: ARROW_MARK_DEFAULT_WIDTH, arrowStyleV2: true });
              } else if (isRangeTool(sh.tool)) {
                sh.rangeCustomColor = false;
              }
            }
            rememberToolPreset(sh);
          }
          saveDb();
          refreshPropBar();
          closeShapeContextMenu();
        },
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
            },
          });
        }
      }
    };

    addCtxItem(ctxMenu, {
      icon: ICONS.template,
      label: tr("templatesTitle"),
      hasSubmenu: true,
      onHover: (rowEl) => showCtxSubmenu(rowEl, buildTemplateSubmenu),
      onClick: (rowEl) => rowEl.onmouseenter(),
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
            onClick: () => { reorderSelectedShapes("front"); closeShapeContextMenu(); },
          });
          addCtxItem(sub, {
            label: tr("ctxSendToBack"),
            disabled: !ord.canBack,
            onClick: () => { reorderSelectedShapes("back"); closeShapeContextMenu(); },
          });
          addCtxItem(sub, {
            label: tr("ctxBringForward"),
            disabled: !ord.canFront,
            onClick: () => { reorderSelectedShapes("forward"); closeShapeContextMenu(); },
          });
          addCtxItem(sub, {
            label: tr("ctxSendBackward"),
            disabled: !ord.canBack,
            onClick: () => { reorderSelectedShapes("backward"); closeShapeContextMenu(); },
          });
        });
      },
      onClick: (rowEl) => rowEl.onmouseenter(),
    });

    const buildIntervalSubmenu = (sub) => {
      sub.innerHTML = "";
      const curRes = getCurrentResolution();
      const allVis = selected.every((s) => s.visAllTimeframes !== false && !s.visRanges);
      addCtxItem(sub, {
        checkable: true,
        checked: allVis,
        label: tr("ctxAllIntervals"),
        onClick: () => {
          pushHistory();
          for (const s of selected) {
            s.visAllTimeframes = true;
            delete s.visIntervals;
            delete s.visRanges;
          }
          saveDb();
          closeShapeContextMenu();
        },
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
              delete s.visRanges;
            }
            saveDb();
            closeShapeContextMenu();
          },
        });
      }
      addCtxSep(sub);
      const intervals = [
        ["1", "1m"], ["3", "3m"], ["5", "5m"], ["15", "15m"], ["30", "30m"],
        ["60", "1H"], ["240", "4H"], ["1D", "1D"], ["1W", "1W"], ["1M", "1M"],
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
              const cur = Array.isArray(s.visIntervals) ? [...s.visIntervals] : (s.visAllTimeframes === false ? [] : [curRes].filter(Boolean));
              s.visAllTimeframes = false;
              const idx = cur.indexOf(resCode);
              if (idx >= 0) cur.splice(idx, 1);
              else cur.push(resCode);
              s.visIntervals = cur;
              delete s.visRanges;
            }
            saveDb();
            buildIntervalSubmenu(sub);
          },
        });
      }
    };

    addCtxItem(ctxMenu, {
      icon: ICONS.clock,
      label: tr("ctxVisibilityIntervals"),
      hasSubmenu: true,
      onHover: (rowEl) => showCtxSubmenu(rowEl, buildIntervalSubmenu),
      onClick: (rowEl) => rowEl.onmouseenter(),
    });

    addCtxItem(ctxMenu, {
      icon: ICONS.tree,
      label: tr("ctxObjectTree"),
      onClick: () => {
        closeShapeContextMenu();
        if (typeof openObjectTreeModal === "function") openObjectTreeModal();
      },
    });

    addCtxSep(ctxMenu);

    addCtxItem(ctxMenu, {
      icon: ICONS.clone,
      label: tr("ctxClone"),
      shortcut: state.config.shortcuts.duplicate || "Ctrl+D",
      onClick: () => {
        cloneSelectedShapes();
        closeShapeContextMenu();
      },
    });

    addCtxItem(ctxMenu, {
      icon: ICONS.copy,
      label: tr("ctxCopy"),
      shortcut: "Ctrl+C",
      onClick: () => {
        copySelectedShapes();
        closeShapeContextMenu();
      },
    });

    if (Array.isArray(state.clipboard) && state.clipboard.length) {
      addCtxItem(ctxMenu, {
        icon: "",
        label: tr("ctxPaste"),
        shortcut: "Ctrl+V",
        onClick: () => {
          pasteClipboardShapes();
          closeShapeContextMenu();
        },
      });
    }

    addCtxSep(ctxMenu);

    addCtxItem(ctxMenu, {
      icon: allLocked ? ICONS.unlock : ICONS.lock,
      label: allLocked ? tr("ctxUnlock") : tr("ctxLock"),
      onClick: () => {
        toggleLockSelectedShapes();
        closeShapeContextMenu();
      },
    });

    addCtxItem(ctxMenu, {
      icon: ICONS.eyeOff,
      label: tr("ctxHide"),
      onClick: () => {
        hideSelectedShapes();
        closeShapeContextMenu();
      },
    });

    addCtxItem(ctxMenu, {
      icon: ICONS.trash,
      label: tr("ctxRemove"),
      shortcut: "Del",
      danger: true,
      onClick: () => {
        deleteSelectedShapes();
        closeShapeContextMenu();
      },
    });

    addCtxSep(ctxMenu);

    addCtxItem(ctxMenu, {
      icon: ICONS.settings,
      label: tr("ctxSettings"),
      onClick: () => {
        closeShapeContextMenu();
        openSettingsModal(primary);
      },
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
    const fibLevel = shape.tool === "fibo" && options.fibLevel != null ? String(options.fibLevel) : null;
    const cellRow = isTable ? (options.row ?? shape._activeCell?.r ?? 0) : 0;
    const cellCol = isTable ? (options.col ?? shape._activeCell?.c ?? 0) : 0;
    if (isTable) shape._activeCell = { r: cellRow, c: cellCol };

    const preSnap = JSON.stringify(getShapes());
    const origText = isTable
      ? String((shape.cells && shape.cells[cellRow] && shape.cells[cellRow][cellCol]) || "")
      : fibLevel != null
        ? String((shape.fibLevelTexts && shape.fibLevelTexts[fibLevel]) || "")
        : String(shape.text || "");
    shape._editingText = true;
    if (fibLevel != null) shape._editingFibLevel = fibLevel;

    const fontFamily = UI_FONT_STACK;
    const fSize = fibLevel != null
      ? (shape.fontSize || 11)
      : (shape.fontSize || (shape.tool === "text" ? 16 : shape.tool === "comment" ? 15 : shape.tool === "signpost" ? 13 : 14));
    const fWeight = shape.boldText ? "700" : "400";
    const fStyle = shape.italicText ? "italic" : "normal";
    const lhPx = Math.ceil(fSize * 1.25);

    const ta = document.createElement("textarea");
    ta.className = "tvd-inline-ta";
    ta.placeholder = isTable ? "" : "Add text";
    ta.value = origText;
    ta.rows = 1;
    ta.spellcheck = false;

    const isMultilineAnnotation = ["text", "textnote", "pricenote", "note", "callout", "comment", "signpost"].includes(shape.tool);
    const shouldRemoveIfEmpty = shape.tool === "text" || (options.isNew && ["callout", "textnote", "comment", "signpost"].includes(shape.tool));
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
            color: shape.textColor || "#131722",
          };
        }
      }
      if (fibLevel != null && shape._fibLevelTextRects) {
        const fr = shape._fibLevelTextRects.find((r) => String(r.lvl) === fibLevel);
        if (fr) {
          return {
            left: baseRect.left + fr.tx,
            top: baseRect.top + fr.ty,
            w: Math.max(52, fr.w),
            h: Math.max(lhPx + 2, fr.h),
            align: fr.align || "center",
            vAlign: fr.vAlign || "top",
            rot: 0,
            anchored: true,
            color: fr.color || shape.color || "#d1d4dc",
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
            color: r.color || shape.textColor || "#d1d4dc",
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
          color: r.color || shape.textColor || "#d1d4dc",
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
        color: shape.textColor || state.config.textColor || "#d1d4dc",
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
      boxSizing: "border-box",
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
      const w = isTable ? box.w : (box.anchored ? maxW + 4 : Math.max(box.w, maxW + 10));
      const h = box.anchored ? lines.length * lhPx : Math.max(box.h, lines.length * lhPx + 2);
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
      } else if (fibLevel != null) {
        if (!shape.fibLevelTexts) shape.fibLevelTexts = {};
        if (ta.value) shape.fibLevelTexts[fibLevel] = ta.value;
        else delete shape.fibLevelTexts[fibLevel];
      } else {
        shape.text = ta.value;
      }
      syncGhostVisibility();
      if (typeof renderOverlayNow === "function") renderOverlayNow(true);
      syncLayout();
    });
    for (const evName of ["mousedown", "pointerdown", "dblclick"]) {
      ta.addEventListener(evName, (ev) => ev.stopPropagation());
    }

    if (ghost) document.body.appendChild(ghost);
    document.body.appendChild(ta);
    let done = false;
    if (typeof renderOverlayNow === "function") renderOverlayNow(true);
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
      delete shape._editingFibLevel;
      const rawVal = ta.value;
      const val = !isTable && !rawVal.trim() ? "" : rawVal;
      if (ghost) ghost.remove();
      ta.remove();
      if (!save) {
        if (isTable && shape.cells?.[cellRow]) shape.cells[cellRow][cellCol] = origText;
        else if (fibLevel != null) {
          if (!shape.fibLevelTexts) shape.fibLevelTexts = {};
          if (origText) shape.fibLevelTexts[fibLevel] = origText;
          else delete shape.fibLevelTexts[fibLevel];
        } else {
          shape.text = origText;
          if (shouldRemoveIfEmpty && !origText.trim()) {
            state.db[state.ticker] = getShapes().filter((x) => x.id !== shape.id);
            clearSelection();
            saveDb();
            refreshStatus();
          }
        }
        refreshPropBar();
        if (typeof renderOverlayNow === "function") renderOverlayNow(true);
        return;
      }
      if (!isTable && shouldRemoveIfEmpty && !val.trim()) {
        state.db[state.ticker] = getShapes().filter((x) => x.id !== shape.id);
        clearSelection();
        saveDb();
        refreshStatus();
        refreshPropBar();
        if (typeof renderOverlayNow === "function") renderOverlayNow(true);
        return;
      }
      if (val !== origText) {
        if (isTable) {
          if (!Array.isArray(shape.cells)) shape.cells = [];
          if (!Array.isArray(shape.cells[cellRow])) shape.cells[cellRow] = [];
          shape.cells[cellRow][cellCol] = val;
        } else if (fibLevel != null) {
          if (!shape.fibLevelTexts) shape.fibLevelTexts = {};
          if (val) shape.fibLevelTexts[fibLevel] = val;
          else delete shape.fibLevelTexts[fibLevel];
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
      if (typeof renderOverlayNow === "function") renderOverlayNow(true);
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
        const cols = shape.colsCount || (shape.cells[0] && shape.cells[0].length) || 3;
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
    showColorPopover(propTextBtn, s.textColor || "#d1d4dc", undefined, (c) => {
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

