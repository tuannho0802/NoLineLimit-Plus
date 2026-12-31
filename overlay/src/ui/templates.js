  const TEMPLATES_KEY = "tv_draw_templates_v1";
  function loadTemplates() {
    try { return JSON.parse(localStorage.getItem(TEMPLATES_KEY) || "{}"); } catch { return {}; }
  }
  function saveTemplates(tpls) {
    try { localStorage.setItem(TEMPLATES_KEY, JSON.stringify(tpls)); } catch {}
  }

  const TEMPLATE_SKIP_KEYS = new Set(["id", "tool", "pts", "points", "name", "locked", "hidden", "tf", "timeframe", "tfMinutes", "ticker"]);

  function extractTemplateProps(s) {
    const out = {};
    for (const [k, v] of Object.entries(s)) {
      if (TEMPLATE_SKIP_KEYS.has(k) || v === undefined) continue;
      if (k === "text" && !v) continue;
      out[k] = typeof v === "object" && v !== null ? JSON.parse(JSON.stringify(v)) : v;
    }
    return out;
  }

  function applyTemplateProps(s, tpl) {
    if (!s || !tpl) return;
    // Templates saved before 1.0.9 hold a colour that arrow marks never drew: keep the mark's own.
    const oldArrowTpl = isArrowMarkTool(s.tool) && tpl.arrowStyleV2 !== true;
    for (const [k, v] of Object.entries(tpl)) {
      if (TEMPLATE_SKIP_KEYS.has(k)) continue;
      if (k === "text" && !v) continue;
      if (oldArrowTpl && k === "color") continue;
      s[k] = typeof v === "object" && v !== null ? JSON.parse(JSON.stringify(v)) : v;
    }
    // A range template without its own colours stands for the automatic look it was saved with.
    if (isRangeTool(s.tool) && tpl.rangeCustomColor !== true) s.rangeCustomColor = false;
  }

  function openTemplateMenu(anchorEl, shapes, onApplied) {
    const list = (shapes || []).filter(Boolean);
    if (!list.length) return;
    const primary = list[0];
    const tool = primary.tool;

    const renderMenu = (mode, targetName) => {
      const tpls = loadTemplates();
      const toolTpls = tpls[tool] || {};
      popover.innerHTML = "";
      popover.style.maxHeight = "";
      popover.style.overflowY = "";
      popover.style.minWidth = "220px";

      if (mode === "save" || mode === "rename") {
        const box = document.createElement("div");
        box.style.cssText = "padding:6px;display:flex;gap:6px;align-items:center;";
        box.onclick = (ev) => ev.stopPropagation();
        const inp = document.createElement("input");
        inp.type = "text";
        inp.className = "tvd-input";
        inp.style.cssText = "flex:1;min-width:120px;font-size:12px;padding:4px 6px;";
        inp.placeholder = tr("templateNamePlaceholder");
        inp.value = mode === "rename" ? targetName : "";
        const okBtn = document.createElement("button");
        okBtn.type = "button";
        okBtn.className = "tvd-btn-pri";
        okBtn.style.cssText = "padding:4px 8px;font-size:11px;";
        okBtn.textContent = tr("save");

        const commit = () => {
          const name = inp.value.trim();
          if (!name) return;
          if (!tpls[tool]) tpls[tool] = {};
          if (mode === "rename") {
            if (name !== targetName && toolTpls[targetName]) {
              tpls[tool][name] = toolTpls[targetName];
              delete tpls[tool][targetName];
            }
          } else {
            tpls[tool][name] = extractTemplateProps(primary);
          }
          saveTemplates(tpls);
          renderMenu("list");
        };

        okBtn.onclick = commit;
        inp.onkeydown = (ev) => {
          ev.stopPropagation();
          if (ev.key === "Enter") commit();
          else if (ev.key === "Escape") renderMenu("list");
        };
        box.appendChild(inp);
        box.appendChild(okBtn);
        popover.appendChild(box);
        positionPopover(anchorEl);
        setTimeout(() => { inp.focus(); inp.select(); }, 0);
        return;
      }

      const mkItem = (label, fn) => {
        const item = document.createElement("div");
        item.className = "tvd-menu-item";
        item.textContent = label;
        item.onclick = (ev) => { ev.stopPropagation(); fn(); };
        popover.appendChild(item);
      };

      mkItem(tr("saveAs"), () => renderMenu("save"));

      mkItem(tr("saveAsDefault"), () => {
        const props = extractTemplateProps(primary);
        if (!tpls[tool]) tpls[tool] = {};
        tpls[tool].__default__ = props;
        saveTemplates(tpls);
        rememberToolPreset(primary);
        for (const k of ["color", "fillColor", "fillOpacity", "lineOpacity", "lineWidth", "lineStyle", "textColor", "fontSize", "showMidline", "rrRatio", "showPriceLabels"]) {
          if (props[k] !== undefined) state.config[k] = props[k];
        }
        saveConfig();
        closePopover();
      });

      mkItem(tr("applyDefaultTemplate"), () => {
        const savedDef = toolTpls.__default__;
        for (const sh of list) {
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
          }
          rememberToolPreset(sh);
        }
        if (onApplied) onApplied();
        closePopover();
      });

      const names = Object.keys(toolTpls).filter((n) => n !== "__default__");
      if (names.length) {
        const hr = document.createElement("div");
        hr.className = "tvd-tpl-divider";
        popover.appendChild(hr);
        const tplList = document.createElement("div");
        tplList.className = "tvd-tpl-list";
        tplList.addEventListener("wheel", (ev) => ev.stopPropagation(), { passive: true });
        for (const name of names) {
          const item = document.createElement("div");
          item.className = "tvd-menu-item tvd-tpl-row";
          const lbl = document.createElement("span");
          lbl.textContent = name;
          lbl.style.cssText = "flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
          const acts = document.createElement("span");
          acts.className = "tvd-tpl-actions";

          const renBtn = document.createElement("button");
          renBtn.type = "button";
          renBtn.className = "tvd-tpl-icon-btn";
          renBtn.title = tr("rename");
          renBtn.textContent = "✎";
          renBtn.onclick = (ev) => {
            ev.stopPropagation();
            renderMenu("rename", name);
          };

          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "tvd-tpl-icon-btn";
          delBtn.title = tr("delete");
          delBtn.textContent = "✕";
          delBtn.onclick = (ev) => {
            ev.stopPropagation();
            delete tpls[tool][name];
            saveTemplates(tpls);
            renderMenu("list");
          };

          acts.appendChild(renBtn);
          acts.appendChild(delBtn);
          item.appendChild(lbl);
          item.appendChild(acts);
          item.onclick = (ev) => {
            ev.stopPropagation();
            for (const sh of list) {
              applyTemplateProps(sh, toolTpls[name]);
              rememberToolPreset(sh);
            }
            nllLog(`Template applied: ${tool} / ${name}`);
            if (onApplied) onApplied();
            closePopover();
          };
          tplList.appendChild(item);
        }
        popover.appendChild(tplList);
      }
      positionPopover(anchorEl);
    };

    renderMenu("list");
    if (typeof window.__nllSyncCloudTemplates === "function") {
      window.__nllSyncCloudTemplates(tool).then((ok) => {
        if (ok && popover.style.display === "block") {
          setTimeout(() => {
            if (popover.style.display === "block") renderMenu("list");
          }, 500);
        }
      });
    }
  }

  propTplBtn.onclick = (e) => {
    e.stopPropagation();
    openTemplateMenu(propTplBtn, getSelectedShapes(), () => {
      saveDb();
      refreshPropBar();
    });
  };

