  const IND_FAV_KEY = "tv_draw_ind_favs_v1";

  function loadIndFavs() {
    try {
      const parsed = JSON.parse(localStorage.getItem(IND_FAV_KEY) || "[]");
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set();
    }
  }

  const indFavs = loadIndFavs();

  function toggleIndFav(type) {
    if (indFavs.has(type)) indFavs.delete(type);
    else indFavs.add(type);
    try {
      localStorage.setItem(IND_FAV_KEY, JSON.stringify([...indFavs]));
    } catch {}
  }

  const indLegend = document.createElement("div");
  indLegend.id = "tvd-ind-legend";
  Object.assign(indLegend.style, {
    position: "fixed",
    zIndex: "8",
    pointerEvents: "none",
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    fontFamily: UI_FONT_STACK,
    fontSize: "12px",
    lineHeight: "18px",
    userSelect: "none",
    background: "transparent",
  });
  document.body.appendChild(indLegend);

  const indLegendValueEls = new Map();
  const indLegendEyeBtns = new Map();
  const EYE_SPIN_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><path class="tvd-eye-spin" d="M12 9a3 3 0 1 1-2.6 4.5"/></svg>`;
  const CODE_BRACE_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4H7a2 2 0 0 0-2 2v4a2 2 0 0 1-2 2 2 2 0 0 1 2 2v4a2 2 0 0 0 2 2h1"/><path d="M16 4h1a2 2 0 0 1 2 2v4a2 2 0 0 0 2 2 2 2 0 0 0-2 2v4a2 2 0 0 1-2 2h-1"/></svg>`;

  function setIndicatorLoadingState(loading) {
    for (const [id, info] of indLegendEyeBtns.entries()) {
      info.btn.innerHTML = loading ? EYE_SPIN_SVG : (info.inst.visible ? ICONS.eyeOpen : ICONS.eyeOff);
      info.actions.style.display = loading || info.hovered ? "inline-flex" : "none";
    }
  }

  function syncIndicatorLegendPosition() {
    if (!chartRect || !chartRect.width || !state.visible || indLegendHidden || !indicators.length) {
      indLegend.style.display = "none";
      return;
    }
    indLegend.style.display = "flex";
    indLegend.style.left = `${Math.round(chartRect.left + 10)}px`;
    indLegend.style.top = `${Math.round(chartRect.top + 42)}px`;
    indLegend.style.maxWidth = `${Math.max(180, Math.round(chartRect.width * 0.55))}px`;
  }

  function formatIndVal(v) {
    if (!Number.isFinite(v)) return "∅";
    const abs = Math.abs(v);
    if (abs >= 1000) return v.toFixed(2);
    if (abs >= 1) return v.toFixed(4);
    return v.toFixed(6);
  }

  function updateIndicatorLegendValues() {
    for (const [id, el] of indLegendValueEls.entries()) {
      const vals = indLiveValues.get(id) || [];
      el.innerHTML = vals
        .map((x) => `<span style="color:${x.color};margin-left:5px;font-variant-numeric:tabular-nums;">${formatIndVal(x.val)}</span>`)
        .join("");
    }
  }

  function refreshIndicatorLegend() {
    indLegend.innerHTML = "";
    indLegendValueEls.clear();
    indLegendEyeBtns.clear();
    syncIndicatorLegendPosition();
    if (!indicators.length) return;

    for (const inst of indicators) {
      const row = document.createElement("div");
      Object.assign(row.style, {
        display: "inline-flex",
        alignItems: "center",
        gap: "4px",
        padding: "1px 6px",
        borderRadius: "4px",
        pointerEvents: "auto",
        width: "fit-content",
        color: inst.visible ? "var(--tvd-text)" : "var(--tvd-text-muted)",
        opacity: inst.visible ? "1" : "0.55",
        transition: "background 0.12s",
      });

      const title = document.createElement("span");
      title.textContent = indicatorSummaryTitle(inst);
      title.style.fontWeight = "500";
      row.appendChild(title);

      const valsWrap = document.createElement("span");
      indLegendValueEls.set(inst.id, valsWrap);
      row.appendChild(valsWrap);

      const actions = document.createElement("span");
      Object.assign(actions.style, {
        display: "none",
        alignItems: "center",
        gap: "2px",
        marginLeft: "6px",
      });

      const mkBtn = (svg, tip, onClick) => {
        const b = document.createElement("button");
        b.type = "button";
        b.title = tip;
        b.innerHTML = svg;
        Object.assign(b.style, {
          border: "none",
          background: "transparent",
          color: "var(--tvd-text-btn)",
          cursor: "pointer",
          padding: "2px 3px",
          borderRadius: "3px",
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
        });
        b.onmouseenter = () => { b.style.color = "var(--tvd-text-strong)"; b.style.background = "var(--tvd-bg-prop-hover)"; };
        b.onmouseleave = () => { b.style.color = "var(--tvd-text-btn)"; b.style.background = "transparent"; };
        b.onclick = (e) => {
          e.stopPropagation();
          onClick();
        };
        return b;
      };

      const isLoading = inst.type === "pine" && typeof pineHostActiveScope !== "undefined" && pineHostActiveScope.size > 0;
      const eyeBtn = mkBtn(isLoading ? EYE_SPIN_SVG : (inst.visible ? ICONS.eyeOpen : ICONS.eyeOff), tr("indToggleVis"), () => {
        toggleIndicatorVisibility(inst.id);
      });
      actions.appendChild(eyeBtn);
      actions.appendChild(
        mkBtn(ICONS.settings, tr("indSettings"), () => openIndicatorSettingsDialog(inst.id))
      );
      if (inst.type === "pine") {
        actions.appendChild(
          mkBtn(CODE_BRACE_SVG, tr("pineEdit"), () => {
            const script = typeof pineScripts !== "undefined" ? pineScripts.find((s) => s.id === inst.params.scriptId) : null;
            openPineEditorDialog(script || { id: null, name: inst.params.name || "Custom Script", code: inst.params.code || "" });
          })
        );
      }
      actions.appendChild(
        mkBtn(ICONS.trash, tr("remove"), () => removeIndicator(inst.id))
      );

      const eyeInfo = { btn: eyeBtn, actions, inst, hovered: false };
      if (inst.type === "pine") indLegendEyeBtns.set(inst.id, eyeInfo);
      if (isLoading) actions.style.display = "inline-flex";

      row.appendChild(actions);
      row.onmouseenter = () => {
        eyeInfo.hovered = true;
        row.style.background = "var(--tvd-bg-bar)";
        actions.style.display = "inline-flex";
      };
      row.onmouseleave = () => {
        eyeInfo.hovered = false;
        row.style.background = "transparent";
        const busy = inst.type === "pine" && typeof pineHostActiveScope !== "undefined" && pineHostActiveScope.size > 0;
        actions.style.display = busy ? "inline-flex" : "none";
      };
      indLegend.appendChild(row);
    }
    updateIndicatorLegendValues();
  }

  let indModalInstance = null;

  function closeIndicatorsModal() {
    if (indModalInstance) {
      const m = indModalInstance;
      indModalInstance = null;
      m.close();
    }
  }

  function indicatorPrimaryColor(inst) {
    const p = inst.params || {};
    return p.color || p.upperColor || p.upColor || p.tenkanColor || p.basisColor || "#2962ff";
  }

  let pineIdeModalInstance = null;

  function openPineEditorDialog(scriptObj, onSaved) {
    if (pineIdeModalInstance) {
      pineIdeModalInstance.close();
      pineIdeModalInstance = null;
    }
    let editing = scriptObj ? { ...scriptObj } : { id: null, name: PINE_TEMPLATES[0].name, code: PINE_TEMPLATES[0].code };
    let showExplorer = false;
    let showOutput = false;
    let isMaximized = false;

    const modal = new UIModal({
      id: "tvd-pine-ide-modal",
      title: `Pine Editor — ${editing.name || tr("pineNewScript")}`,
      onClose: () => {
        pineIdeModalInstance = null;
      },
    });
    modal.dialog.classList.add("tvd-pine-ide-dialog");
    modal.body.style.flexDirection = "column";
    pineIdeModalInstance = modal;

    const hdr = modal.dialog.querySelector(".tvd-ind-header");
    const hdrTitle = /** @type {HTMLElement | null} */ (modal.dialog.querySelector(".tvd-ind-title"));
    const hdrClose = modal.dialog.querySelector(".tvd-ind-close");
    if (hdr && hdrTitle) {
      hdr.classList.add("tvd-pine-titlebar");
      hdrTitle.style.fontSize = "15px";
      hdrTitle.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style="margin-right:8px;vertical-align:-2px;"><path d="M12 3L2 20h20L12 3zm0 5.2L17.4 17H6.6L12 8.2z"/></svg>`;
      const titleTxt = document.createElement("span");
      titleTxt.className = "tvd-pine-title-txt";
      titleTxt.textContent = `Pine Editor — ${editing.name || tr("pineNewScript")}`;
      hdrTitle.appendChild(titleTxt);
      const menuStrip = document.createElement("div");
      menuStrip.className = "tvd-pine-menubar";
      const mkMenu = (lbl, fn) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "tvd-pine-menu-btn";
        b.textContent = lbl;
        b.onclick = fn;
        return b;
      };
      menuStrip.append(
        mkMenu("Tìm", () => editor.openFind()),
        mkMenu("Xuất", () => {
          const blob = new Blob([editor.value], { type: "text/plain;charset=utf-8" });
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download = `${(nameInp.value.trim() || "script").replace(/\s+/g, "_")}.pine`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        })
      );
      hdr.insertBefore(menuStrip, hdrClose);

      let dockPill = null;
      const minBtn = document.createElement("button");
      minBtn.type = "button";
      minBtn.className = "tvd-ind-close";
      minBtn.title = "Minimize";
      minBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
      minBtn.onclick = () => {
        modal.el.style.display = "none";
        if (!dockPill) {
          dockPill = document.createElement("button");
          dockPill.type = "button";
          dockPill.className = "tvd-pine-dock";
          dockPill.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3L2 20h20L12 3z"/></svg>`;
          const dockLbl = document.createElement("span");
          dockLbl.textContent = `Pine Editor — ${nameInp.value || "Script"}`;
          dockPill.appendChild(dockLbl);
          dockPill.onclick = () => {
            modal.el.style.display = "flex";
            if (dockPill && dockPill.parentNode) dockPill.parentNode.removeChild(dockPill);
            dockPill = null;
            editor.focus();
          };
          document.body.appendChild(dockPill);
        }
      };
      hdr.insertBefore(minBtn, hdrClose);

      const maxBtn = document.createElement("button");
      maxBtn.type = "button";
      maxBtn.className = "tvd-ind-close";
      maxBtn.title = "Maximize / Restore";
      maxBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="4" width="16" height="16" rx="2"/></svg>`;
      maxBtn.onclick = () => {
        isMaximized = !isMaximized;
        modal.dialog.classList.toggle("maximized", isMaximized);
        if (isMaximized) {
          modal.dialog.style.position = "";
          modal.dialog.style.left = "";
          modal.dialog.style.top = "";
        }
      };
      hdr.insertBefore(maxBtn, hdrClose);
    }

    const bar = document.createElement("div");
    bar.className = "tvd-pine-ide-bar";

    const nameWrap = document.createElement("div");
    nameWrap.className = "tvd-pine-name-wrap";
    nameWrap.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`;
    const nameInp = document.createElement("input");
    nameInp.className = "tvd-pine-name";
    nameInp.type = "text";
    nameInp.placeholder = tr("pineNamePlaceholder");
    nameInp.value = editing.name || "";
    nameWrap.appendChild(nameInp);
    bar.appendChild(nameWrap);

    const tplSel = document.createElement("select");
    tplSel.className = "tvd-pine-select";
    const defOpt = document.createElement("option");
    defOpt.value = "";
    defOpt.textContent = tr("pineTemplates");
    tplSel.appendChild(defOpt);
    for (let i = 0; i < PINE_TEMPLATES.length; i++) {
      const o = document.createElement("option");
      o.value = String(i);
      o.textContent = PINE_TEMPLATES[i].name;
      tplSel.appendChild(o);
    }
    bar.appendChild(tplSel);

    const findBtn = document.createElement("button");
    findBtn.type = "button";
    findBtn.className = "tvd-pine-btn icon-lbl";
    findBtn.title = "Tìm & Thay thế (Ctrl+F)";
    findBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.5" y2="16.5"/></svg><span>Tìm</span>`;
    bar.appendChild(findBtn);

    const wrapBtn = document.createElement("button");
    wrapBtn.type = "button";
    wrapBtn.className = "tvd-pine-btn icon-lbl";
    wrapBtn.title = "Bật/tắt xuống dòng";
    wrapBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="3" y1="6" x2="21" y2="6"/><path d="M3 12h15a3 3 0 1 1 0 6h-4"/><polyline points="16 16 14 18 16 20"/></svg><span>Xuống dòng</span>`;
    bar.appendChild(wrapBtn);

    const status = document.createElement("div");
    status.className = "tvd-pine-ide-status";
    const statusLeft = document.createElement("button");
    statusLeft.type = "button";
    statusLeft.className = "tvd-pine-status-btn";
    const statusRight = document.createElement("span");
    status.append(statusLeft, statusRight);

    const logOutput = (msg) => {
      const line = document.createElement("div");
      line.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
      outputLog.appendChild(line);
      outputLog.scrollTop = outputLog.scrollHeight;
    };

    const updateTabLabel = () => {
      const nm = nameInp.value.trim() || "Untitled";
      tabNameEl.textContent = `${nm}.pine`;
      crumbEl.textContent = `Scripts  ›  ${nm}`;
      const tEl = modal.dialog.querySelector(".tvd-pine-title-txt");
      if (tEl) tEl.textContent = `Pine Editor — ${nm}`;
    };
    nameInp.oninput = updateTabLabel;

    const runSave = (addToChart, keepOpen) => {
      const saved = savePineScript({
        id: editing.id || null,
        name: nameInp.value.trim() || "Custom Pine Script",
        code: editor.value,
      });
      editing = { ...saved };
      if (addToChart) {
        addIndicator("pine", { scriptId: saved.id, name: saved.name });
      }
      if (typeof onSaved === "function") onSaved(saved);
      renderExplorer();
      logOutput(addToChart ? `Saved & added "${saved.name}" to chart.` : `Saved "${saved.name}" and refreshed chart.`);
      if (keepOpen) {
        statusLeft.innerHTML = `<span class="tvd-pine-dot ok"></span>Saved (${new Date().toLocaleTimeString()})`;
      } else {
        modal.close();
      }
    };

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "tvd-pine-btn icon-lbl";
    saveBtn.title = "Save & Update on chart (Ctrl+S)";
    saveBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/></svg><span>${tr("save")} (Ctrl+S)</span>`;
    saveBtn.onclick = () => runSave(false, true);
    bar.appendChild(saveBtn);

    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.className = "tvd-pine-btn accent";
    addBtn.textContent = `+ ${tr("pineSaveAndAdd")}`;
    addBtn.onclick = () => runSave(true, false);
    bar.appendChild(addBtn);

    modal.body.appendChild(bar);

    const tabStrip = document.createElement("div");
    tabStrip.className = "tvd-pine-tabstrip";
    const activeTabEl = document.createElement("div");
    activeTabEl.className = "tvd-pine-tab-active";
    const tabNameEl = document.createElement("span");
    activeTabEl.appendChild(tabNameEl);
    const crumbEl = document.createElement("span");
    crumbEl.className = "tvd-pine-crumb";
    tabStrip.append(activeTabEl, crumbEl);
    modal.body.appendChild(tabStrip);

    const workspace = document.createElement("div");
    workspace.className = "tvd-pine-workspace";
    modal.body.appendChild(workspace);

    const explorerEl = document.createElement("div");
    explorerEl.className = "tvd-pine-explorer";
    explorerEl.style.display = "none";
    workspace.appendChild(explorerEl);

    function renderExplorer() {
      explorerEl.innerHTML = `<div class="tvd-pine-exp-hdr">SCRIPTS</div>`;
      for (const sc of (typeof pineScripts !== "undefined" ? pineScripts : [])) {
        const row = document.createElement("button");
        row.type = "button";
        row.className = `tvd-pine-exp-item${editing.id === sc.id ? " active" : ""}`;
        row.textContent = `${sc.name}.pine`;
        row.onclick = () => {
          editing = { ...sc };
          nameInp.value = sc.name;
          editor.value = sc.code;
          updateTabLabel();
          renderExplorer();
        };
        explorerEl.appendChild(row);
      }
    }

    const editorCol = document.createElement("div");
    editorCol.className = "tvd-pine-editor-col";
    workspace.appendChild(editorCol);

    const outputPanel = document.createElement("div");
    outputPanel.className = "tvd-pine-output";
    outputPanel.style.display = "none";
    const outHdr = document.createElement("div");
    outHdr.className = "tvd-pine-output-hdr";
    outHdr.innerHTML = `<span>PROBLEMS / OUTPUT</span>`;
    const outClose = document.createElement("button");
    outClose.type = "button";
    outClose.className = "tvd-ide-find-btn";
    outClose.textContent = "✕";
    outClose.onclick = () => { showOutput = false; outputPanel.style.display = "none"; };
    outHdr.appendChild(outClose);
    const outputLog = document.createElement("div");
    outputLog.className = "tvd-pine-output-log";
    outputPanel.append(outHdr, outputLog);

    const renderProblems = (diags) => {
      const errs = diags.filter((d) => d.sev === "err").length;
      const warns = diags.filter((d) => d.sev === "warn").length;
      statusLeft.innerHTML = `<span class="tvd-pine-diag-pill err">⊗ ${errs}</span><span class="tvd-pine-diag-pill warn">⚠ ${warns}</span>`;
      outputLog.innerHTML = "";
      if (!diags.length) {
        outputLog.innerHTML = `<div style="color:var(--tvd-text-muted);padding:6px 0;">No problems detected.</div>`;
        return;
      }
      for (const d of diags) {
        const row = document.createElement("div");
        row.className = "tvd-pine-prob-row";
        const sevEl = document.createElement("span");
        sevEl.className = `tvd-ide-hover-sev ${d.sev === "err" ? "err" : "warn"}`;
        sevEl.textContent = d.sev === "err" ? "Error" : "Warn";
        const msgEl = document.createElement("span");
        msgEl.textContent = String(d.msg || "");
        const lnEl = document.createElement("span");
        lnEl.className = "tvd-ide-hover-ln";
        lnEl.textContent = `Ln ${d.line + 1}`;
        row.append(sevEl, msgEl, lnEl);
        row.onclick = () => editor.jumpToLine(d.line);
        outputLog.appendChild(row);
      }
    };

    const editor = new UICodeEditor({
      value: editing.code || "",
      placeholder: tr("pineCodePlaceholder"),
      onSave: () => runSave(false, true),
      onCursor: ({ ln, col, total }) => {
        statusRight.textContent = `Line ${ln}, Col ${col}  ·  ${total} lines  ·  Pine Script® v6`;
      },
      onDiags: renderProblems,
    }).mount(editorCol);
    editor.el.style.border = "none";
    editor.el.style.borderRadius = "0";
    editorCol.appendChild(outputPanel);

    statusLeft.onclick = () => {
      showOutput = !showOutput;
      outputPanel.style.display = showOutput ? "flex" : "none";
    };

    findBtn.onclick = () => editor.openFind();
    wrapBtn.onclick = () => {
      const on = editor.toggleWrap();
      wrapBtn.style.borderColor = on ? "var(--tvd-accent)" : "";
      wrapBtn.style.color = on ? "var(--tvd-text-strong)" : "";
    };

    tplSel.onchange = () => {
      const idx = parseInt(tplSel.value, 10);
      if (!Number.isNaN(idx) && PINE_TEMPLATES[idx]) {
        nameInp.value = PINE_TEMPLATES[idx].name;
        editor.value = PINE_TEMPLATES[idx].code;
        updateTabLabel();
      }
    };

    updateTabLabel();
    renderExplorer();
    renderProblems(editor.diags || []);
    modal.dialog.appendChild(status);

    modal.open();
    setTimeout(() => editor.focus(), 30);
  }

  function openIndicatorsModal(editId) {
    closeIndicatorsModal();
    let activeSection = editId ? "active" : "all";
    let selectedEditId = editId || null;
    let editingScript = null;
    let searchQuery = "";

    const modal = new UIModal({
      id: "tvd-ind-modal",
      title: tr("indModalTitle"),
      searchPlaceholder: `${tr("indSearchPlaceholder")}...`,
      onSearch: (q) => {
        searchQuery = q;
        renderMain();
      },
      onClose: () => {
        indModalInstance = null;
      },
    });
    indModalInstance = modal;

    const sidebar = new UINavSidebar((id) => {
      activeSection = id;
      editingScript = null;
      renderSidebar();
      renderMain();
    }).mount(modal.body);

    const main = document.createElement("div");
    main.className = "tvd-ind-main";
    modal.body.appendChild(main);

    const NAV_ICONS = {
      fav: ICONS.star,
      scripts: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
      active: ICONS.layers,
      all: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 17 9 11 13 15 21 7"/><polyline points="16 7 21 7 21 12"/></svg>`,
      trend: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M3 16c4-8 8-8 12-4s6-4 6-7"/></svg>`,
      volatility: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M3 8c5-3 13 3 18-1"/><path d="M3 16c5-3 13 3 18-1"/><path d="M3 12h18" stroke-dasharray="2 3"/></svg>`,
      volume: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><line x1="6" y1="20" x2="6" y2="12"/><line x1="12" y1="20" x2="12" y2="6"/><line x1="18" y1="20" x2="18" y2="10"/></svg>`,
      community: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>`,
    };

    function renderSidebar() {
      const builtInCount = INDICATOR_DEFS.filter((d) => d.category !== "community").length;
      const communityCount = INDICATOR_DEFS.filter((d) => d.category === "community").length;
      const scriptCount = typeof pineScripts !== "undefined" && pineScripts.length ? pineScripts.length : null;
      sidebar.render(
        [
          {
            label: tr("indSecPersonal"),
            items: [
              { id: "fav", icon: NAV_ICONS.fav, label: tr("indNavFav"), badge: indFavs.size || null },
              { id: "myscripts", icon: NAV_ICONS.scripts, label: tr("indNavMyScripts"), badge: scriptCount },
              { id: "active", icon: NAV_ICONS.active, label: tr("indTabActive"), badge: indicators.length },
            ],
          },
          {
            label: tr("indSecBuiltIn"),
            items: [
              { id: "all", icon: NAV_ICONS.all, label: tr("indNavTechnicals"), badge: builtInCount },
              { id: "trend", icon: NAV_ICONS.trend, label: tr("indNavTrend") },
              { id: "volatility", icon: NAV_ICONS.volatility, label: tr("indNavVolatility") },
              { id: "volume", icon: NAV_ICONS.volume, label: tr("indNavVolume") },
            ],
          },
          {
            label: tr("indSecCommunity"),
            items: [
              { id: "community", icon: NAV_ICONS.community, label: tr("indNavCommunity"), badge: communityCount },
            ],
          },
        ],
        activeSection
      );
    }

    function renderMain() {
      main.innerHTML = "";
      const q = searchQuery.trim().toLowerCase();

      if (activeSection === "myscripts") {
        if (editingScript) {
          const wrap = document.createElement("div");
          wrap.className = "tvd-pine-wrap";

          const bar = document.createElement("div");
          bar.className = "tvd-pine-toolbar";

          const nameInp = document.createElement("input");
          nameInp.className = "tvd-pine-name";
          nameInp.type = "text";
          nameInp.placeholder = tr("pineNamePlaceholder");
          nameInp.value = editingScript.name || "";
          bar.appendChild(nameInp);

          const tplSel = document.createElement("select");
          tplSel.className = "tvd-pine-select";
          const defOpt = document.createElement("option");
          defOpt.value = "";
          defOpt.textContent = tr("pineTemplates");
          tplSel.appendChild(defOpt);
          for (let i = 0; i < PINE_TEMPLATES.length; i++) {
            const o = document.createElement("option");
            o.value = String(i);
            o.textContent = PINE_TEMPLATES[i].name;
            tplSel.appendChild(o);
          }
          bar.appendChild(tplSel);
          wrap.appendChild(bar);

          const editor = new UICodeEditor({
            value: editingScript.code || "",
            placeholder: tr("pineCodePlaceholder"),
          }).mount(wrap);

          tplSel.onchange = () => {
            const idx = parseInt(tplSel.value, 10);
            if (!Number.isNaN(idx) && PINE_TEMPLATES[idx]) {
              nameInp.value = PINE_TEMPLATES[idx].name;
              editor.value = PINE_TEMPLATES[idx].code;
            }
          };

          const errEl = document.createElement("div");
          errEl.className = "tvd-pine-err";
          errEl.style.display = "none";
          wrap.appendChild(errEl);

          const footer = document.createElement("div");
          footer.className = "tvd-pine-footer";

          const backBtn = document.createElement("button");
          backBtn.type = "button";
          backBtn.className = "tvd-pine-btn";
          backBtn.textContent = tr("pineBack");
          backBtn.onclick = () => {
            editingScript = null;
            renderMain();
          };
          footer.appendChild(backBtn);

          const rightBtns = document.createElement("div");
          rightBtns.style.cssText = "display:flex;gap:8px;";

          const runSave = (addToChart) => {
            const check = compilePineScript(editor.value);
            if (!check.ok) {
              errEl.textContent = check.error;
              errEl.style.display = "block";
              return;
            }
            errEl.style.display = "none";
            const saved = savePineScript({
              id: editingScript.id || null,
              name: nameInp.value.trim() || "Custom Pine Script",
              code: editor.value,
            });
            if (addToChart) {
              addIndicator("pine", { scriptId: saved.id, name: saved.name });
            }
            editingScript = null;
            renderSidebar();
            renderMain();
          };

          const saveBtn = document.createElement("button");
          saveBtn.type = "button";
          saveBtn.className = "tvd-pine-btn";
          saveBtn.textContent = tr("save");
          saveBtn.onclick = () => runSave(false);
          rightBtns.appendChild(saveBtn);

          const addBtn = document.createElement("button");
          addBtn.type = "button";
          addBtn.className = "tvd-pine-btn pri";
          addBtn.textContent = tr("pineSaveAndAdd");
          addBtn.onclick = () => runSave(true);
          rightBtns.appendChild(addBtn);

          footer.appendChild(rightBtns);
          wrap.appendChild(footer);
          main.appendChild(wrap);
          setTimeout(() => editor.focus(), 20);
          return;
        }

        const colHead = document.createElement("div");
        colHead.className = "tvd-ind-col-head";
        const lbl = document.createElement("span");
        lbl.textContent = tr("indNavMyScripts");
        colHead.appendChild(lbl);

        const newBtn = document.createElement("button");
        newBtn.type = "button";
        newBtn.className = "tvd-pine-btn pri";
        newBtn.style.height = "26px";
        newBtn.textContent = `+ ${tr("pineNewScript")}`;
        newBtn.onclick = () => {
          openPineEditorDialog(null, () => {
            renderSidebar();
            renderMain();
          });
        };
        colHead.appendChild(newBtn);
        main.appendChild(colHead);

        const list = document.createElement("div");
        list.className = "tvd-ind-list";
        main.appendChild(list);

        const scripts = (typeof pineScripts !== "undefined" ? pineScripts : []).filter(
          (s) => !q || s.name.toLowerCase().includes(q)
        );
        if (!scripts.length) {
          const empty = document.createElement("div");
          empty.className = "tvd-ind-empty";
          empty.textContent = tr("pineEmpty");
          list.appendChild(empty);
          return;
        }

        for (const sc of scripts) {
          const row = document.createElement("div");
          row.className = "tvd-ind-row";
          row.onclick = () => {
            addIndicator("pine", { scriptId: sc.id, name: sc.name });
            renderSidebar();
            renderMain();
          };

          const nameEl = document.createElement("div");
          nameEl.className = "tvd-ind-name";
          nameEl.textContent = String(sc.name || "");
          const badgeEl = document.createElement("span");
          badgeEl.className = "tvd-ind-short";
          badgeEl.textContent = "Pine";
          nameEl.appendChild(badgeEl);
          row.appendChild(nameEl);

          const btns = document.createElement("div");
          btns.className = "tvd-ind-act-btns";

          const editBtn = document.createElement("button");
          editBtn.type = "button";
          editBtn.className = "tvd-ind-icon-btn";
          editBtn.title = tr("pineEdit");
          editBtn.innerHTML = ICONS.pencil;
          editBtn.onclick = (e) => {
            e.stopPropagation();
            openPineEditorDialog(sc, () => {
              renderSidebar();
              renderMain();
            });
          };
          btns.appendChild(editBtn);

          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "tvd-ind-icon-btn danger";
          delBtn.title = tr("remove");
          delBtn.innerHTML = ICONS.trash;
          delBtn.onclick = (e) => {
            e.stopPropagation();
            deletePineScript(sc.id);
            renderSidebar();
            renderMain();
          };
          btns.appendChild(delBtn);

          row.appendChild(btns);
          list.appendChild(row);
        }
        return;
      }

      if (activeSection === "active") {
        const colHead = document.createElement("div");
        colHead.className = "tvd-ind-col-head";
        const leftLbl = document.createElement("span");
        leftLbl.textContent = `${tr("indTabActive")} (${indicators.length})`;
        colHead.appendChild(leftLbl);
        if (indicators.length) {
          const clearBtn = document.createElement("button");
          clearBtn.className = "tvd-ind-clear-btn";
          clearBtn.textContent = tr("indClearAll");
          clearBtn.onclick = () => {
            indicators = [];
            indCache.clear();
            indLiveValues.clear();
            saveIndicators();
            renderSidebar();
            renderMain();
          };
          colHead.appendChild(clearBtn);
        }
        main.appendChild(colHead);

        const list = document.createElement("div");
        list.className = "tvd-ind-list";
        main.appendChild(list);

        const filtered = indicators.filter((inst) => {
          if (!q) return true;
          const def = INDICATOR_DEF_MAP[inst.type];
          return (
            indicatorSummaryTitle(inst).toLowerCase().includes(q) ||
            (def && def.name.toLowerCase().includes(q))
          );
        });

        if (!filtered.length) {
          const empty = document.createElement("div");
          empty.className = "tvd-ind-empty";
          empty.textContent = tr("indEmpty");
          list.appendChild(empty);
          return;
        }

        for (const inst of filtered) {
          const def = INDICATOR_DEF_MAP[inst.type];
          const isExpanded = selectedEditId === inst.id;
          const item = document.createElement("div");
          item.className = `tvd-ind-active-item${isExpanded ? " expanded" : ""}`;

          const row = document.createElement("div");
          row.className = "tvd-ind-row";
          row.onclick = () => {
            selectedEditId = isExpanded ? null : inst.id;
            renderMain();
          };

          const dot = document.createElement("span");
          dot.className = "tvd-ind-swatch-dot";
          dot.style.background = indicatorPrimaryColor(inst);
          dot.style.opacity = inst.visible ? "1" : "0.35";
          row.appendChild(dot);

          const name = document.createElement("div");
          name.className = "tvd-ind-name";
          name.style.opacity = inst.visible ? "1" : "0.5";
          name.textContent = indicatorSummaryTitle(inst);
          row.appendChild(name);

          const btns = document.createElement("div");
          btns.className = "tvd-ind-act-btns";

          const mkIconBtn = (svg, tip, cls, fn) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = `tvd-ind-icon-btn${cls ? ` ${cls}` : ""}`;
            b.title = tip;
            b.innerHTML = svg;
            b.onclick = (e) => {
              e.stopPropagation();
              fn();
            };
            return b;
          };

          btns.appendChild(mkIconBtn(inst.visible ? ICONS.eyeOpen : ICONS.eyeOff, tr("indToggleVis"), "", () => {
            toggleIndicatorVisibility(inst.id);
            renderMain();
          }));
          btns.appendChild(mkIconBtn(ICONS.settings, tr("indSettings"), isExpanded ? "active" : "", () => {
            selectedEditId = isExpanded ? null : inst.id;
            renderMain();
          }));
          btns.appendChild(mkIconBtn(ICONS.copy, tr("indDuplicate"), "", () => {
            duplicateIndicator(inst.id);
            renderSidebar();
            renderMain();
          }));
          btns.appendChild(mkIconBtn(ICONS.trash, tr("remove"), "danger", () => {
            removeIndicator(inst.id);
            renderSidebar();
            renderMain();
          }));
          row.appendChild(btns);
          item.appendChild(row);

          if (isExpanded) {
            new UIIndicatorSettingsPanel({
              inst,
              onTitleChange: (t) => { name.textContent = t; },
              onColorChange: (c) => { dot.style.background = c; },
              onEditCode: (script, code) => {
                openPineEditorDialog(script || { id: null, name: inst.params.name || "Custom Script", code }, () => {
                  renderSidebar();
                  renderMain();
                });
              },
            }).mount(item);
          }
          list.appendChild(item);
        }
        return;
      }

      const isCommunity = activeSection === "community";
      const colHead = document.createElement("div");
      colHead.className = "tvd-ind-col-head";
      if (isCommunity) {
        colHead.innerHTML = `<span style="padding-left:28px;">${tr("indColName")}</span><span style="display:flex;gap:14px;padding-right:34px;"><span style="width:96px;">${tr("indColAuthor")}</span><span style="width:48px;text-align:right;">${tr("indColBoosts")}</span></span>`;
      } else {
        colHead.innerHTML = `<span style="padding-left:28px;">${tr("indColName")}</span><span style="display:flex;gap:16px;padding-right:32px;"><span>${tr("indColType")}</span><span>${tr("indColActive")}</span></span>`;
      }
      main.appendChild(colHead);

      const list = document.createElement("div");
      list.className = "tvd-ind-list";
      main.appendChild(list);

      const filtered = INDICATOR_DEFS.filter((d) => {
        if (activeSection === "fav" && !indFavs.has(d.type)) return false;
        if (activeSection === "all" && d.category === "community") return false;
        if (activeSection === "community" && d.category !== "community") return false;
        if (activeSection === "trend" && d.category !== "trend") return false;
        if (activeSection === "volatility" && d.category !== "volatility") return false;
        if (activeSection === "volume" && d.category !== "volume" && d.category !== "levels") return false;
        if (!q) return true;
        return (
          d.name.toLowerCase().includes(q) ||
          d.short.toLowerCase().includes(q) ||
          d.type.includes(q) ||
          (d.author && d.author.toLowerCase().includes(q))
        );
      });

      if (!filtered.length) {
        const empty = document.createElement("div");
        empty.className = "tvd-ind-empty";
        empty.textContent = activeSection === "fav" ? tr("indEmptyFav") : tr("indEmptySearch");
        list.appendChild(empty);
        return;
      }

      for (const def of filtered) {
        const count = indicators.filter((x) => x.type === def.type).length;
        const row = document.createElement("div");
        row.className = "tvd-ind-row";

        const starBtn = document.createElement("button");
        starBtn.type = "button";
        starBtn.className = `tvd-ind-star${indFavs.has(def.type) ? " fav" : ""}`;
        starBtn.innerHTML = ICONS.star;
        starBtn.onclick = (e) => {
          e.stopPropagation();
          toggleIndFav(def.type);
          renderSidebar();
          renderMain();
        };
        row.appendChild(starBtn);

        const nameEl = document.createElement("div");
        nameEl.className = "tvd-ind-name";
        nameEl.innerHTML = `${def.name}<span class="tvd-ind-short">${def.short}</span>`;
        row.appendChild(nameEl);

        if (isCommunity) {
          const authEl = document.createElement("span");
          authEl.className = "tvd-ind-author";
          authEl.textContent = def.author || "Community";
          row.appendChild(authEl);

          const boostEl = document.createElement("span");
          boostEl.className = "tvd-ind-boosts";
          boostEl.textContent = count > 0 ? `×${count}` : (def.boosts || "");
          if (count > 0) boostEl.style.color = "var(--tvd-accent)";
          row.appendChild(boostEl);
        } else {
          const catEl = document.createElement("span");
          catEl.className = `tvd-ind-cat-pill ${def.category}`;
          catEl.textContent = def.category;
          row.appendChild(catEl);

          const countWrap = document.createElement("span");
          countWrap.style.cssText = "min-width:38px;display:inline-flex;justify-content:flex-end;";
          if (count > 0) {
            const pill = document.createElement("span");
            pill.className = "tvd-ind-count-pill";
            pill.textContent = `×${count}`;
            countWrap.appendChild(pill);
          }
          row.appendChild(countWrap);
        }

        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "tvd-ind-add-icon";
        addBtn.title = tr("addBtn");
        addBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
        addBtn.onclick = (e) => {
          e.stopPropagation();
          addIndicator(def.type);
          renderSidebar();
          renderMain();
        };
        row.appendChild(addBtn);

        row.onclick = () => {
          addIndicator(def.type);
          renderSidebar();
          renderMain();
        };
        list.appendChild(row);
      }
    }

    renderSidebar();
    renderMain();
    modal.open();
  }
