  function closeObjectTreeModal() {
    if (!objectTreeOpen) return;
    objectTreeOpen = false;
    modalBackdrop.style.display = "none";
    modal.style.width = "";
    modal.innerHTML = "";
  }

  function openObjectTreeModal() {
    closePopover();
    if (typeof closeShapeContextMenu === "function") closeShapeContextMenu();
    modalCtx = null;
    qrModalOpen = false;
    objectTreeOpen = true;
    modal.style.width = "420px";
    modal.style.position = "";
    modal.style.left = "";
    modal.style.top = "";
    modal.style.margin = "";
    modalBackdrop.style.display = "flex";
    renderObjectTreeModal();
  }

  function renderObjectTreeModal() {
    if (!objectTreeOpen) return;
    modal.className = "tvd-modal";
    modal.innerHTML = "";

    const hdr = document.createElement("div");
    hdr.className = "tvd-modal-header";
    const titleWrap = document.createElement("div");
    titleWrap.className = "tvd-modal-title-wrap";
    const title = document.createElement("div");
    title.className = "tvd-modal-title";
    const shapes = getShapes();
    title.textContent = `${tr("objTreeTitle")} (${shapes.length})`;
    titleWrap.appendChild(title);
    const xBtn = document.createElement("button");
    xBtn.className = "tvd-btn";
    xBtn.innerHTML = ICONS.close;
    xBtn.onclick = closeObjectTreeModal;
    hdr.appendChild(titleWrap);
    hdr.appendChild(xBtn);
    attachModalDrag(hdr);
    modal.appendChild(hdr);

    const body = document.createElement("div");
    body.className = "tvd-modal-body";
    body.style.padding = "12px 14px";

    if (!shapes.length) {
      const empty = document.createElement("div");
      empty.style.cssText = "padding:28px 12px;text-align:center;color:var(--tvd-text-muted);font-size:13px;";
      empty.textContent = tr("objTreeEmpty");
      body.appendChild(empty);
    } else {
      const list = document.createElement("div");
      list.className = "tvd-tree-list";
      for (let i = shapes.length - 1; i >= 0; i--) {
        const s = shapes[i];
        const isSel = s.id === state.selectedId || state.selectedIds.has(s.id);
        const row = document.createElement("div");
        row.className = "tvd-tree-row" + (isSel ? " selected" : "") + (s.hidden ? " is-hidden" : "");

        const ico = document.createElement("span");
        ico.style.cssText = `width:20px;height:20px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;color:${s.color || state.config.color};`;
        ico.innerHTML = typeof getToolIconSvg === "function" ? getToolIconSvg(s.tool) : "";
        row.appendChild(ico);

        const nameEl = document.createElement("div");
        nameEl.className = "tvd-tree-name";
        nameEl.textContent = trTool(s.tool);
        const snippet = (s.text || s.name || "").trim();
        if (snippet) {
          const sub = document.createElement("span");
          sub.className = "tvd-tree-sub";
          sub.textContent = snippet.length > 22 ? `${snippet.slice(0, 22)}...` : snippet;
          nameEl.appendChild(sub);
        }
        row.appendChild(nameEl);

        const acts = document.createElement("div");
        acts.className = "tvd-tree-acts";

        const mkAct = (svgHtml, tip, disabled, onClick, isDanger) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "tvd-btn" + (isDanger ? " danger" : "");
          b.style.cssText = "width:24px;height:24px;";
          b.innerHTML = svgHtml;
          b.title = tip;
          if (disabled) b.disabled = true;
          b.onclick = (ev) => {
            ev.stopPropagation();
            onClick();
          };
          return b;
        };

        acts.appendChild(mkAct(ICONS.arrowUp, tr("objTreeMoveUp"), i === shapes.length - 1, () => {
          reorderSelectedShapes("forward", [s.id]);
          renderObjectTreeModal();
        }));
        acts.appendChild(mkAct(ICONS.arrowDown, tr("objTreeMoveDown"), i === 0, () => {
          reorderSelectedShapes("backward", [s.id]);
          renderObjectTreeModal();
        }));
        acts.appendChild(mkAct(s.locked ? ICONS.lock : ICONS.unlock, s.locked ? tr("ctxUnlock") : tr("ctxLock"), false, () => {
          s.locked = !s.locked;
          saveDb();
          refreshPropBar();
          renderObjectTreeModal();
        }));
        acts.appendChild(mkAct(s.hidden ? ICONS.eyeOff : ICONS.eyeOpen, s.hidden ? tr("ctxShow") : tr("ctxHide"), false, () => {
          pushHistory();
          s.hidden = !s.hidden;
          if (s.hidden) {
            state.selectedIds.delete(s.id);
            if (state.selectedId === s.id) state.selectedId = Array.from(state.selectedIds)[0] || null;
          }
          saveDb();
          refreshStatus();
          refreshPropBar();
          renderObjectTreeModal();
        }));
        acts.appendChild(mkAct(ICONS.settings, tr("settingsBtnTitle"), false, () => {
          closeObjectTreeModal();
          openSettingsModal(s);
        }));
        acts.appendChild(mkAct(ICONS.trash, tr("ctxRemove"), false, () => {
          pushHistory();
          state.db[state.ticker] = getShapes().filter((x) => x.id !== s.id);
          state.selectedIds.delete(s.id);
          if (state.selectedId === s.id) state.selectedId = Array.from(state.selectedIds)[0] || null;
          saveDb();
          refreshStatus();
          refreshPropBar();
          renderObjectTreeModal();
        }, true));

        row.appendChild(acts);
        row.onclick = (ev) => {
          if (s.hidden) return;
          if (ev.ctrlKey || ev.metaKey) {
            if (state.selectedIds.has(s.id)) {
              state.selectedIds.delete(s.id);
              if (state.selectedId === s.id) state.selectedId = Array.from(state.selectedIds)[0] || null;
            } else {
              state.selectedIds.add(s.id);
              state.selectedId = s.id;
            }
          } else {
            setSingleSelection(s.id);
          }
          refreshPropBar();
          renderObjectTreeModal();
        };
        list.appendChild(row);
      }
      body.appendChild(list);
    }

    modal.appendChild(body);

    const ftr = document.createElement("div");
    ftr.className = "tvd-modal-footer";
    ftr.style.cssText = "justify-content:space-between;padding:10px 16px;";
    const hiddenCount = shapes.filter((s) => !!s.hidden).length;
    const showAllBtn = document.createElement("button");
    showAllBtn.type = "button";
    showAllBtn.className = "tvd-btn-sec";
    showAllBtn.textContent = `${tr("objTreeShowAll")} (${hiddenCount})`;
    showAllBtn.style.visibility = hiddenCount > 0 ? "visible" : "hidden";
    showAllBtn.onclick = () => {
      pushHistory();
      for (const s of shapes) delete s.hidden;
      saveDb();
      refreshStatus();
      refreshPropBar();
      renderObjectTreeModal();
    };
    const doneBtn = document.createElement("button");
    doneBtn.type = "button";
    doneBtn.className = "tvd-btn-pri";
    doneBtn.textContent = tr("qrDone");
    doneBtn.onclick = closeObjectTreeModal;
    ftr.appendChild(showAllBtn);
    ftr.appendChild(doneBtn);
    modal.appendChild(ftr);
  }

  let alertModalOpen = false;

  function closeAlertModal() {
    if (!alertModalOpen) return;
    alertModalOpen = false;
    modalBackdrop.style.display = "none";
    modal.style.width = "";
    modal.innerHTML = "";
  }

  function openAlertModal(shape) {
    if (!shape || !isAlertSupportedTool(shape.tool)) return;
    closePopover();
    if (typeof closeShapeContextMenu === "function") closeShapeContextMenu();
    modalCtx = null;
    qrModalOpen = false;
    objectTreeOpen = false;
    alertModalOpen = true;
    modal.style.width = "430px";
    modal.style.position = "";
    modal.style.left = "";
    modal.style.top = "";
    modal.style.margin = "";
    modalBackdrop.style.display = "flex";

    const isChannel = isAlertChannelTool(shape.tool);
    const existing = shape.alert || {};
    const draft = {
      enabled: true,
      condition: existing.condition || (isChannel ? "entering" : "crossing"),
      trigger: existing.trigger || "once",
      name: existing.name || `${state.ticker} · ${trTool(shape.tool)}`,
      message: existing.message || `${state.ticker} ${trTool(shape.tool)}`,
      showPopup: existing.showPopup !== false,
      playSound: existing.playSound !== false,
      sound: existing.sound || "beep",
      browserNotif: !!existing.browserNotif,
      webhookUrl: existing.webhookUrl || "",
      telegram: existing.telegram !== false,
      x: existing.x ? JSON.parse(JSON.stringify(existing.x)) : undefined,
    };

    modal.className = "tvd-modal";
    modal.innerHTML = "";
    const hdr = document.createElement("div");
    hdr.className = "tvd-modal-header";
    const titleWrap = document.createElement("div");
    titleWrap.className = "tvd-modal-title-wrap";
    const title = document.createElement("div");
    title.className = "tvd-modal-title";
    title.textContent = existing.enabled ? tr("alertModalEditTitle") : tr("alertModalTitle");
    titleWrap.appendChild(title);
    const xBtn = document.createElement("button");
    xBtn.className = "tvd-btn";
    xBtn.innerHTML = ICONS.close;
    xBtn.onclick = closeAlertModal;
    hdr.appendChild(titleWrap);
    hdr.appendChild(xBtn);
    attachModalDrag(hdr);
    modal.appendChild(hdr);

    const body = document.createElement("div");
    body.className = "tvd-modal-body";
    body.style.paddingTop = "10px";

    const addField = (labelText, buildCtrl) => {
      const row = document.createElement("div");
      row.className = "tvd-row";
      const lbl = document.createElement("div");
      lbl.className = "tvd-row-lbl";
      lbl.textContent = labelText;
      const ctrl = document.createElement("div");
      ctrl.className = "tvd-row-ctrl";
      ctrl.style.flex = "1";
      ctrl.style.justifyContent = "flex-end";
      buildCtrl(ctrl);
      row.appendChild(lbl);
      row.appendChild(ctrl);
      body.appendChild(row);
    };

    const condOpts = isChannel
      ? [
          { value: "entering", label: tr("alertCondEntering") },
          { value: "exiting", label: tr("alertCondExiting") },
          { value: "inside", label: tr("alertCondInside") },
          { value: "outside", label: tr("alertCondOutside") },
        ]
      : [
          { value: "crossing", label: tr("alertCondCrossing") },
          { value: "crossing_up", label: tr("alertCondCrossingUp") },
          { value: "crossing_down", label: tr("alertCondCrossingDown") },
          { value: "greater", label: tr("alertCondGreater") },
          { value: "less", label: tr("alertCondLess") },
        ];
    addField(tr("alertCondition"), (ctrl) => {
      addCustomSelect(ctrl, condOpts, draft.condition, (v) => { draft.condition = v; }, "width:210px;");
    });

    const trigOpts = [
      { value: "once", label: tr("alertFreqOnce") },
      { value: "bar", label: tr("alertFreqBar") },
      { value: "bar_close", label: tr("alertFreqBarClose") },
      { value: "every", label: tr("alertFreqEvery") },
    ];
    addField(tr("alertTrigger"), (ctrl) => {
      addCustomSelect(ctrl, trigOpts, draft.trigger, (v) => { draft.trigger = v; }, "width:210px;");
    });

    addField(tr("alertName"), (ctrl) => {
      const inp = document.createElement("input");
      inp.type = "text";
      inp.className = "tvd-input";
      inp.style.width = "210px";
      inp.value = draft.name;
      inp.oninput = () => { draft.name = inp.value; };
      ctrl.appendChild(inp);
    });

    const msgLbl = document.createElement("div");
    msgLbl.className = "tvd-row-lbl";
    msgLbl.style.marginBottom = "6px";
    msgLbl.textContent = tr("alertMessage");
    body.appendChild(msgLbl);
    const msgTa = document.createElement("textarea");
    msgTa.className = "tvd-input";
    msgTa.style.cssText = "width:100%;height:56px;resize:vertical;padding:7px 9px;box-sizing:border-box;";
    msgTa.value = draft.message;
    msgTa.oninput = () => { draft.message = msgTa.value; };
    body.appendChild(msgTa);

    const notifHdr = document.createElement("div");
    notifHdr.className = "tvd-sec-title";
    notifHdr.textContent = tr("alertNotifications");
    body.appendChild(notifHdr);

    const addChk = (label, checked, onChange, extraBuilder) => {
      const row = document.createElement("div");
      row.className = "tvd-row";
      const lblWrap = document.createElement("label");
      lblWrap.style.cssText = "display:inline-flex;align-items:center;gap:8px;cursor:pointer;font-size:12.5px;color:var(--tvd-text);";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.className = "tvd-checkbox";
      cb.checked = !!checked;
      cb.onchange = () => onChange(cb.checked, cb);
      const sp = document.createElement("span");
      sp.textContent = label;
      lblWrap.appendChild(cb);
      lblWrap.appendChild(sp);
      row.appendChild(lblWrap);
      if (extraBuilder) {
        const right = document.createElement("div");
        right.style.cssText = "display:inline-flex;align-items:center;gap:6px;";
        extraBuilder(right);
        row.appendChild(right);
      }
      body.appendChild(row);
    };

    addChk(tr("alertShowPopup"), draft.showPopup, (v) => { draft.showPopup = v; });
    addChk(tr("alertPlaySound"), draft.playSound, (v) => { draft.playSound = v; }, (right) => {
      const soundOpts = [
        { value: "beep", label: tr("alertSoundBeep") },
        { value: "chime", label: tr("alertSoundChime") },
        { value: "ding", label: tr("alertSoundDing") },
        { value: "pulse", label: tr("alertSoundPulse") },
        { value: "double", label: tr("alertSoundDouble") },
      ];
      addCustomSelect(right, soundOpts, draft.sound, (v) => { draft.sound = v; }, "width:140px;");
      const testBtn = document.createElement("button");
      testBtn.type = "button";
      testBtn.className = "tvd-btn-sec";
      testBtn.style.cssText = "height:28px;padding:0 8px;font-size:11.5px;";
      testBtn.textContent = "▶";
      testBtn.onclick = () => playAlertSound(draft.sound);
      right.appendChild(testBtn);
    });
    addChk(tr("alertBrowserNotif"), draft.browserNotif, (v, cb) => {
      if (v && typeof Notification !== "undefined" && Notification.permission === "default") {
        Notification.requestPermission().then((perm) => {
          draft.browserNotif = perm === "granted";
          cb.checked = draft.browserNotif;
        }).catch(() => { draft.browserNotif = false; cb.checked = false; });
      } else {
        draft.browserNotif = v;
      }
    });

    addChk(tr("alertTelegram"), draft.telegram, (v) => { draft.telegram = v; });

    addField(tr("alertWebhook"), (ctrl) => {
      const wh = document.createElement("input");
      wh.type = "text";
      wh.className = "tvd-input";
      wh.style.width = "210px";
      wh.placeholder = tr("alertWebhookPlaceholder");
      wh.value = draft.webhookUrl;
      wh.oninput = () => { draft.webhookUrl = wh.value.trim(); };
      ctrl.appendChild(wh);
    });

    if (feat("alertsMulti")) renderAlertExtras(body, draft, shape, addField);
    modal.appendChild(body);

    const ftr = document.createElement("div");
    ftr.className = "tvd-modal-footer";
    ftr.style.justifyContent = "space-between";
    const left = document.createElement("div");
    if (existing.enabled) {
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "tvd-btn-sec";
      delBtn.style.cssText = "color:var(--tvd-danger);border-color:rgba(242,54,69,0.4);";
      delBtn.textContent = tr("alertDeleteBtn");
      delBtn.onclick = () => {
        pushHistory();
        delete shape.alert;
        alertRuntime.delete(shape.id);
        saveDb();
        closeAlertModal();
      };
      left.appendChild(delBtn);
    }
    const right = document.createElement("div");
    right.style.cssText = "display:flex;gap:8px;";
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "tvd-btn-sec";
    cancelBtn.textContent = tr("cancel");
    cancelBtn.onclick = closeAlertModal;
    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.className = "tvd-btn-pri";
    saveBtn.textContent = existing.enabled ? tr("alertSaveBtn") : tr("alertCreateBtn");
    saveBtn.onclick = () => {
      pushHistory();
      shape.alert = draft;
      alertRuntime.delete(shape.id);
      saveDb();
      closeAlertModal();
    };
    right.appendChild(cancelBtn);
    right.appendChild(saveBtn);
    ftr.appendChild(left);
    ftr.appendChild(right);
    modal.appendChild(ftr);
  }


