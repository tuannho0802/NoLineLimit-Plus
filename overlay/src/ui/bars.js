  const uiSaved = loadUiState();
  const statusPill = document.createElement("div");
  statusPill.id = "tv-draw-status";
  statusPill.className = "tvd-bar";
  statusPill.style.left = uiSaved.pillLeft || "68px";
  statusPill.style.top = uiSaved.pillTop || "52px";

  const pillDrag = document.createElement("div");
  pillDrag.className = "tvd-drag";
  pillDrag.innerHTML = ICONS.drag;
  statusPill.appendChild(pillDrag);

  const pillText = document.createElement("span");
  pillText.className = "tvd-pill-text";
  statusPill.appendChild(pillText);

  const modeSwitchBtn = document.createElement("button");
  modeSwitchBtn.className = "tvd-prop-btn";
  modeSwitchBtn.style.cssText = "font-size:11px;font-weight:600;padding:0 7px;height:22px;border-radius:4px;";
  modeSwitchBtn.title = tr("modeSwitchTip");
  modeSwitchBtn.onclick = () => {
    if (typeof setNativeTvMode === "function") setNativeTvMode(!state.nativeTvMode);
    else {
      state.nativeTvMode = !state.nativeTvMode;
      if (state.nativeTvMode) {
        selectTool("cursor");
        state.selectedId = null;
        refreshPropBar();
      }
      refreshStatus();
    }
  };
  statusPill.appendChild(modeSwitchBtn);

  const mkSep = () => {
    const d = document.createElement("span");
    d.className = "tvd-sep";
    return d;
  };
  const sep1 = mkSep();
  statusPill.appendChild(sep1);

  const pillMagBtn = document.createElement("button");
  pillMagBtn.className = "tvd-btn";
  pillMagBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5v7a7 7 0 0 0 14 0V5"/><path d="M5 5h4v7a3 3 0 0 0 6 0V5h4"/><line x1="5" y1="9" x2="9" y2="9"/><line x1="15" y1="9" x2="19" y2="9"/></svg>`;
  pillMagBtn.title = tr("magnetTip");
  pillMagBtn.onclick = () => {
    if (!state.magnet) {
      state.magnet = true;
      state.magnetMode = "weak";
    } else if (state.magnetMode !== "strong") {
      state.magnetMode = "strong";
    } else {
      state.magnet = false;
    }
    refreshStatus();
  };
  statusPill.appendChild(pillMagBtn);

  const stayToggleBtn = document.createElement("button");
  stayToggleBtn.className = "tvd-btn";
  stayToggleBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>`;
  stayToggleBtn.title = tr("stayMode");
  stayToggleBtn.onclick = () => {
    state.config.stayInDrawingMode = !state.config.stayInDrawingMode;
    refreshStatus();
  };
  statusPill.appendChild(stayToggleBtn);

  const EYE_OPEN_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
  const EYE_OFF_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
  const pillHideBtn = document.createElement("button");
  pillHideBtn.className = "tvd-btn";
  pillHideBtn.innerHTML = EYE_OPEN_SVG;
  pillHideBtn.title = tr("hideDrawings");
  pillHideBtn.onclick = () => {
    state.drawingsHidden = !state.drawingsHidden;
    refreshStatus();
    refreshPropBar();
  };
  statusPill.appendChild(pillHideBtn);

  const sep2 = mkSep();
  statusPill.appendChild(sep2);

  const pillUndo = document.createElement("button");
  pillUndo.className = "tvd-btn";
  pillUndo.innerHTML = ICONS.undo;
  pillUndo.title = tr("undoTip");
  pillUndo.onclick = () => {
    undoAction();
  };
  statusPill.appendChild(pillUndo);

  const pillRedo = document.createElement("button");
  pillRedo.className = "tvd-btn";
  pillRedo.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 15-6.7L21 13"/></svg>`;
  pillRedo.title = tr("redoTip");
  pillRedo.onclick = () => {
    redoAction();
  };
  statusPill.appendChild(pillRedo);

  const pillTrash = document.createElement("button");
  pillTrash.className = "tvd-btn danger";
  pillTrash.innerHTML = ICONS.trash;
  pillTrash.title = tr("removeSelected");
  pillTrash.onclick = (ev) => {
    ev.stopPropagation();
    const selShapes = getSelectedShapes();
    if (selShapes.length) {
      pushHistory();
      const delSet = new Set(selShapes.map((x) => x.id));
      state.db[state.ticker] = getShapes().filter((x) => !delSet.has(x.id));
      clearSelection();
      saveDb();
      refreshStatus();
      refreshPropBar();
      return;
    }
    popover.innerHTML = "";
    const count = getShapes().length;
    const item = document.createElement("div");
    item.className = "tvd-menu-item";
    item.style.color = count ? "#f23645" : "#6b707d";
    item.textContent = `${tr("removeAll")} (${count})`;
    item.onclick = (e2) => {
      e2.stopPropagation();
      if (!count) { closePopover(); return; }
      pushHistory();
      state.db[state.ticker] = [];
      clearSelection();
      saveDb();
      refreshStatus();
      refreshPropBar();
      closePopover();
    };
    popover.appendChild(item);
    positionPopover(pillTrash);
  };
  statusPill.appendChild(pillTrash);

  const sep3 = mkSep();
  statusPill.appendChild(sep3);

  const pillStarBtn = document.createElement("button");
  pillStarBtn.className = "tvd-btn";
  pillStarBtn.innerHTML = ICONS.star;
  pillStarBtn.title = tr("favoritesTitle");
  statusPill.appendChild(pillStarBtn);

  const pillReplayBtn = document.createElement("button");
  pillReplayBtn.className = "tvd-btn";
  pillReplayBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 19 2 12 11 5 11 19"/><polygon points="22 19 13 12 22 5 22 19"/></svg>`;
  pillReplayBtn.title = tr("replayTitle");
  pillReplayBtn.onclick = () => {
    if (state.replay.active) stopReplay();
    else startReplayPick();
  };
  statusPill.appendChild(pillReplayBtn);

  const pillIndBtn = document.createElement("button");
  pillIndBtn.className = "tvd-btn";
  pillIndBtn.innerHTML = `<span style="font-size:12px;font-weight:700;font-style:italic;letter-spacing:-0.4px;font-family:Georgia,serif;">fx</span>`;
  pillIndBtn.title = tr("indBtnTip");
  pillIndBtn.onclick = () => {
    if (typeof openIndicatorsModal === "function") openIndicatorsModal();
  };
  statusPill.appendChild(pillIndBtn);

  function drawNllLogoIcon(tctx, x, y, size) {
    const s = size / 28;
    tctx.save();
    tctx.translate(x, y);
    tctx.scale(s, s);
    const grad = tctx.createLinearGradient(0, 0, 28, 28);
    grad.addColorStop(0, "#3b82f6");
    grad.addColorStop(1, "#1d4ed8");
    tctx.fillStyle = grad;
    tctx.beginPath();
    tctx.roundRect(2, 2, 24, 24, 7);
    tctx.fill();
    tctx.strokeStyle = "#ffffff";
    tctx.lineWidth = 2;
    tctx.lineCap = "round";
    tctx.lineJoin = "round";
    tctx.beginPath();
    tctx.moveTo(7.5, 19.5);
    tctx.lineTo(11.5, 11.5);
    tctx.lineTo(16, 16.5);
    tctx.lineTo(20.5, 8.5);
    tctx.stroke();
    const pts = [
      [7.5, 19.5, 2.1],
      [11.5, 11.5, 2],
      [16, 16.5, 2],
      [20.5, 8.5, 2.1],
    ];
    tctx.fillStyle = "#1d4ed8";
    tctx.lineWidth = 1.3;
    for (const [px, py, pr] of pts) {
      tctx.beginPath();
      tctx.arc(px, py, pr, 0, Math.PI * 2);
      tctx.fill();
      tctx.stroke();
    }
    tctx.restore();
  }

  function drawNllWatermark(tctx, rightX, centerY, scale, color, compact) {
    const ver = typeof NLL_VERSION === "string" && NLL_VERSION ? ` ${NLL_VERSION}` : "";
    const label = compact ? `NoLineLimit${ver}` : `NoLineLimit${ver} · github.com/KuroHere/NoLineLimit`;
    const fontSize = Math.round(10 * scale);
    const iconSize = Math.round(14 * scale);
    const gap = Math.round(5 * scale);
    tctx.save();
    tctx.font = `500 ${fontSize}px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif`;
    tctx.fillStyle = color;
    tctx.textAlign = "right";
    tctx.textBaseline = "middle";
    const textW = tctx.measureText(label).width;
    tctx.fillText(label, rightX, centerY);
    drawNllLogoIcon(tctx, rightX - textW - gap - iconSize, centerY - iconSize / 2, iconSize);
    tctx.restore();
  }

  function drawCaptureDomText(octx, rootEl, cRect, dpr, offsetY) {
    if (!rootEl) return;
    const skipBtnSel = '[data-name="legend-more-action"], [data-name="legend-settings-action"], [data-name="legend-delete-action"], [data-name="legend-hide-action"], [data-name="legend-source-action"], [class*="buttons-"], [class*="toggler-"], [class*="collapse"], [class*="status-"]';
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let node;
    while ((node = walker.nextNode())) {
      const txt = node.nodeValue;
      if (!txt || !txt.trim()) continue;
      const el = node.parentElement;
      if (!el || el.closest("#tvd-root") || el.closest(skipBtnSel)) continue;
      const st = getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) < 0.05) continue;
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      if (r.right < cRect.left || r.left > cRect.right || r.bottom < cRect.top || r.top > cRect.bottom) continue;
      const fontSize = parseFloat(st.fontSize) || 12;
      octx.save();
      octx.font = `${st.fontStyle || "normal"} ${st.fontWeight || "400"} ${fontSize * dpr}px ${st.fontFamily || "-apple-system, BlinkMacSystemFont, sans-serif"}`;
      octx.fillStyle = st.color || "#d1d4dc";
      octx.textBaseline = "top";
      octx.fillText(txt.replace(/\s+/g, " "), (r.left - cRect.left) * dpr, (r.top - cRect.top) * dpr + offsetY);
      octx.restore();
    }
  }

  function drawCaptureDomOverlays(octx, container, cRect, dpr, offsetY) {
    const legendRoots = container.querySelectorAll('[data-name="legend"], [class*="legend-"]');
    const drawnRoots = [];
    for (const el of legendRoots) {
      if (el.closest("#tvd-root")) continue;
      if (drawnRoots.some((p) => p.contains(el))) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 20 || r.height < 10) continue;
      if (r.left - cRect.left > cRect.width * 0.6) continue;
      drawnRoots.push(el);
      drawCaptureDomText(octx, el, cRect, dpr, offsetY);
    }

    const badgeSelectors = '[class*="currency-"], [class*="unit-"], [data-name="price-axis-currency"], [class*="price-axis-top"] button, [class*="price-axis-top"] div';
    const badges = container.querySelectorAll(badgeSelectors);
    const drawnBadges = [];
    for (const el of badges) {
      if (el.closest("#tvd-root")) continue;
      if (drawnBadges.some((p) => p.contains(el))) continue;
      const txt = (el.textContent || "").trim();
      if (!txt || txt.length > 12) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 14 || r.height < 12 || r.width > 120 || r.height > 40) continue;
      if (r.left < cRect.right - 140 || r.top > cRect.top + 80) continue;
      const st = getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) < 0.05) continue;
      drawnBadges.push(el);
      const bx = (r.left - cRect.left) * dpr;
      const by = (r.top - cRect.top) * dpr + offsetY;
      const bw = r.width * dpr;
      const bh = r.height * dpr;
      if (st.backgroundColor && st.backgroundColor !== "rgba(0, 0, 0, 0)" && st.backgroundColor !== "transparent") {
        octx.save();
        octx.fillStyle = st.backgroundColor;
        const rad = (parseFloat(st.borderRadius) || 3) * dpr;
        octx.beginPath();
        octx.roundRect(bx, by, bw, bh, rad);
        octx.fill();
        octx.restore();
      }
      drawCaptureDomText(octx, el, cRect, dpr, offsetY);
    }
  }

  function captureChartCanvas() {
    if (typeof renderOverlayNow === "function") {
      try { renderOverlayNow(); } catch {}
    }
    const container =
      document.querySelector(".layout__area--center") ||
      document.querySelector(".chart-container") ||
      overlay.parentElement ||
      document.body;
    const cRect = container.getBoundingClientRect();
    if (!cRect.width || !cRect.height) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const headerH = 26;
    const headerPx = Math.round(headerH * dpr);
    const out = document.createElement("canvas");
    out.__nllComposited = true;
    out.width = Math.round(cRect.width * dpr);
    out.height = Math.round(cRect.height * dpr) + headerPx;
    const octx = out.getContext("2d");
    if (!octx) return null;
    const bg1 = getComputedStyle(container).backgroundColor;
    const bg2 = getComputedStyle(document.body).backgroundColor;
    const baseBg = bg1 && bg1 !== "rgba(0, 0, 0, 0)" && bg1 !== "transparent" ? bg1 : (bg2 && bg2 !== "rgba(0, 0, 0, 0)" ? bg2 : "#131722");
    octx.fillStyle = baseBg;
    octx.fillRect(0, 0, out.width, out.height);

    octx.save();
    octx.fillStyle = "#131722";
    octx.fillRect(0, 0, out.width, headerPx);
    const now = new Date();
    const tzOffMin = -now.getTimezoneOffset();
    const tzSign = tzOffMin >= 0 ? "+" : "-";
    const tzH = Math.floor(Math.abs(tzOffMin) / 60);
    const tzM = Math.abs(tzOffMin) % 60;
    const tzStr = `UTC${tzSign}${tzH}${tzM ? ":" + String(tzM).padStart(2, "0") : ""}`;
    const dateStr = now.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const tv = typeof tvChart === "function" ? tvChart() : null;
    const resStr = tv && tv.c && tv.c.resolution ? String(tv.c.resolution() || "") : "";
    const symStr = String(state.ticker || "").trim();
    const headerText = [symStr, resStr, `${dateStr} ${tzStr}`].filter(Boolean).join(" · ");
    octx.font = `500 ${11 * dpr}px -apple-system, BlinkMacSystemFont, 'Trebuchet MS', sans-serif`;
    octx.fillStyle = "#b2b5be";
    octx.textBaseline = "middle";
    octx.fillText(headerText, 10 * dpr, headerPx / 2);
    drawNllWatermark(octx, out.width - 10 * dpr, headerPx / 2, dpr, "#787b86", false);
    octx.restore();

    const canvases = Array.from(container.querySelectorAll("canvas")).filter((c) => c !== overlay && c !== axisOverlay);
    for (const c of canvases) {
      const r = c.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0 || !c.width || !c.height) continue;
      try {
        octx.drawImage(
          c,
          (r.left - cRect.left) * dpr,
          (r.top - cRect.top) * dpr + headerPx,
          r.width * dpr,
          r.height * dpr
        );
      } catch {}
    }
    const oRect = overlay.getBoundingClientRect();
    if (oRect.width > 0 && oRect.height > 0 && overlay.width && overlay.height) {
      try {
        octx.drawImage(
          overlay,
          (oRect.left - cRect.left) * dpr,
          (oRect.top - cRect.top) * dpr + headerPx,
          oRect.width * dpr,
          oRect.height * dpr
        );
      } catch {}
    }
    if (axisOverlay && axisOverlay.width && axisOverlay.height) {
      const aRect = axisOverlay.getBoundingClientRect();
      if (aRect.width > 0 && aRect.height > 0) {
        try {
          octx.drawImage(
            axisOverlay,
            (aRect.left - cRect.left) * dpr,
            (aRect.top - cRect.top) * dpr + headerPx,
            aRect.width * dpr,
            aRect.height * dpr
          );
        } catch {}
      }
    }
    try {
      drawCaptureDomOverlays(octx, container, cRect, dpr, headerPx);
    } catch {}
    return out;
  }

  function downloadCaptureCanvas(out) {
    const cleanTicker = String(state.ticker || "chart").replace(/[^a-zA-Z0-9_-]+/g, "_");
    const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const a = document.createElement("a");
    a.href = out.toDataURL("image/png");
    a.download = `NoLineLimit_${cleanTicker}_${ts}.png`;
    a.click();
  }

  function flashCaptureStatus(msg) {
    const prev = pillText.textContent;
    pillText.textContent = msg;
    setTimeout(() => {
      if (pillText.textContent === msg) refreshStatus();
      else if (prev) refreshStatus();
    }, 1600);
  }

  const pillCamBtn = document.createElement("button");
  pillCamBtn.className = "tvd-btn";
  pillCamBtn.innerHTML = ICONS.camera;
  pillCamBtn.title = tr("captureBtn");
  pillCamBtn.onclick = (ev) => {
    ev.stopPropagation();
    popover.innerHTML = "";
    const actions = [
      {
        label: tr("captureCopy"),
        run: () => {
          const out = captureChartCanvas();
          if (!out) return;
          out.toBlob(async (blob) => {
            if (!blob) return;
            try {
              await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
              flashCaptureStatus(tr("captureCopied"));
            } catch {
              downloadCaptureCanvas(out);
              flashCaptureStatus(tr("captureSaved"));
            }
          }, "image/png");
        },
      },
      {
        label: tr("captureSave"),
        run: () => {
          const out = captureChartCanvas();
          if (!out) return;
          downloadCaptureCanvas(out);
          flashCaptureStatus(tr("captureSaved"));
        },
      },
      {
        label: tr("captureOpen"),
        run: () => {
          const out = captureChartCanvas();
          if (!out) return;
          out.toBlob((blob) => {
            if (!blob) return;
            const url = URL.createObjectURL(blob);
            window.open(url, "_blank");
            setTimeout(() => URL.revokeObjectURL(url), 60000);
          }, "image/png");
        },
      },
    ];
    for (const act of actions) {
      const item = document.createElement("div");
      item.className = "tvd-menu-item";
      item.textContent = act.label;
      item.onclick = (e2) => {
        e2.stopPropagation();
        closePopover();
        act.run();
      };
      popover.appendChild(item);
    }
    positionPopover(pillCamBtn);
  };
  statusPill.appendChild(pillCamBtn);

  const pillQrBtn = document.createElement("button");
  pillQrBtn.className = "tvd-btn";
  pillQrBtn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3z"/><path d="M17 17h4v4h-4z"/><path d="M14 20h3"/><path d="M20 14v3"/></svg>`;
  pillQrBtn.title = tr("qrShareBtn");
  pillQrBtn.onclick = () => {
    if (typeof openQrShareModal === "function") openQrShareModal();
  };
  statusPill.appendChild(pillQrBtn);

  // Add-on panels (only visible when at least one add-on is enabled in the launcher).
  const pillPlusBtn = document.createElement("button");
  pillPlusBtn.className = "tvd-btn";
  pillPlusBtn.style.display = "none";
  pillPlusBtn.style.cssText += ";display:none;gap:4px;padding:0 8px;width:auto;min-width:0;white-space:nowrap;flex-shrink:0;align-items:center;color:#fff;background:#2962ff;border-radius:5px;font-weight:600;font-size:11.5px;";
  pillPlusBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M17.5 14v7M14 17.5h7"/></svg><span class="nll-addon-count"></span>`;
  pillPlusBtn.title = tr("featuresMenu");
  pillPlusBtn.onclick = () => toggleFeatureMenu(pillPlusBtn);
  statusPill.appendChild(pillPlusBtn);

  const pillSyncBackBtn = document.createElement("button");
  pillSyncBackBtn.className = "tvd-prop-btn";
  pillSyncBackBtn.style.cssText = "display:none;font-size:11px;font-weight:600;padding:0 8px;height:22px;border-radius:5px;color:#26c281;background:rgba(8,153,129,0.16);border:1px solid rgba(8,153,129,0.3);max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
  pillSyncBackBtn.onclick = () => {
    if (typeof backToSyncChart === "function") backToSyncChart();
  };
  statusPill.appendChild(pillSyncBackBtn);

  const pillCfg = document.createElement("button");
  pillCfg.className = "tvd-btn";
  pillCfg.innerHTML = ICONS.settings;
  pillCfg.title = tr("settingsTitle");
  pillCfg.onclick = () => openSettingsModal(null);
  statusPill.appendChild(pillCfg);

  const pillCollapseBtn = document.createElement("button");
  pillCollapseBtn.className = "tvd-btn";
  pillCollapseBtn.title = tr("collapseToolbar");
  pillCollapseBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>`;
  const sep4 = mkSep();
  statusPill.appendChild(sep4);
  statusPill.appendChild(pillTrash);
  statusPill.appendChild(pillCfg);
  statusPill.appendChild(pillCollapseBtn);
  statusPill.insertBefore(pillStarBtn, sep2);

  const pillLogoBtn = document.createElement("button");
  pillLogoBtn.className = "tvd-logo-btn";
  pillLogoBtn.title = tr("openApp");
  pillLogoBtn.innerHTML = ICONS.logo;
  pillLogoBtn.style.display = "none";
  statusPill.insertBefore(pillLogoBtn, pillDrag.nextSibling);

  const favBar = document.createElement("div");
  favBar.id = "tv-draw-favbar";
  favBar.className = "tvd-bar";
  favBar.style.cssText = "display:none;padding:6px 10px;gap:4px;";
  const favDrag = document.createElement("div");
  favDrag.className = "tvd-drag";
  favDrag.innerHTML = ICONS.drag;
  document.body.appendChild(favBar);

  let favOpen = !!uiSaved.favOpen;
  let favHasCustomPos = !!(uiSaved.favLeft && uiSaved.favTop);
  if (favHasCustomPos) {
    favBar.style.left = uiSaved.favLeft;
    favBar.style.top = uiSaved.favTop;
  }
  let pillCollapsed = uiSaved.pillCollapsed !== undefined ? !!uiSaved.pillCollapsed : !state.config.autoStartExpanded;
  const pillExpandedChildren = [pillText, modeSwitchBtn, sep1, pillMagBtn, stayToggleBtn, sep2, pillUndo, pillRedo, sep3, pillReplayBtn, pillCamBtn, pillQrBtn, sep4, pillTrash, pillCollapseBtn];

  function positionFavBar() {
    if (!favOpen) {
      favBar.style.display = "none";
      return;
    }
    favBar.style.display = "flex";
    if (favHasCustomPos) return;
    const r = statusPill.getBoundingClientRect();
    favBar.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - 320))}px`;
    favBar.style.top = `${Math.min(r.bottom + 6, window.innerHeight - 44)}px`;
  }

  // ---- Favourite variants ------------------------------------------------------------------
  // A favourite is a tool id ("fibo") or a tool with a variant: "elliott12345::deg:minor" (Elliott
  // degree) or "fibo::tpl:My levels" (a saved style template). Picking a variant selects the tool
  // and applies the variant to every drawing made until another tool is picked.
  const ELLIOTT_TOOL_IDS = ["elliott12345", "elliottabc", "elliottabcde", "elliottwxy", "elliottwxyxz"];
  const FAV_DEGREES = ["primary", "intermediate", "minor", "minute", "minuette", "subminuette", "cycle", "supercycle", "micro"];

  function parseFav(entry) {
    const s = String(entry || "");
    const k = s.indexOf("::");
    if (k < 0) return { tid: s, variant: null };
    return { tid: s.slice(0, k), variant: s.slice(k + 2) };
  }

  function favVariantLabel(tid, variant) {
    if (!variant) return "";
    if (variant.startsWith("deg:")) {
      const labels = getElliottLabels(tid, variant.slice(4));
      return labels[1] || variant.slice(4);
    }
    if (variant.startsWith("tpl:")) return variant.slice(4);
    return variant;
  }

  function favVariantTitle(tid, variant) {
    if (!variant) return trTool(tid);
    if (variant.startsWith("deg:")) {
      const k = "elliottDeg_" + variant.slice(4);
      const name = tr(k);
      return `${trTool(tid)} — ${name && name !== k ? name : variant.slice(4)}`;
    }
    return `${trTool(tid)} — ${variant.slice(4)}`;
  }

  function favIconHtml(tid, variant) {
    const base = getToolIconSvg(tid);
    if (!variant) return base;
    const lbl = favVariantLabel(tid, variant);
    const short = lbl.length > 5 ? lbl.slice(0, 4) + "…" : lbl;
    return `<span style="position:relative;display:inline-flex;">${base}<span style="position:absolute;right:-6px;bottom:-5px;font:600 8px/1 sans-serif;padding:1px 2px;border-radius:3px;background:var(--tvd-accent,#2962ff);color:#fff;white-space:nowrap;">${escapeFavText(short)}</span></span>`;
  }

  function escapeFavText(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function pickFavorite(entry) {
    const { tid, variant } = parseFav(entry);
    selectTool(tid);
    state.activeVariant = variant ? { tool: tid, variant } : null;
    refreshFavBar();
  }

  function refreshFavBar() {
    favBar.innerHTML = "";
    favBar.appendChild(favDrag);
    const favs = Array.isArray(state.config.favorites) ? state.config.favorites : [];
    let suppressFavClick = false;
    for (const entry of favs) {
      const { tid, variant } = parseFav(entry);
      if (!TOOL_NAMES[tid] || !isToolEnabled(tid)) continue;
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.tid = entry;
      const isActive = state.tool === tid && ((state.activeVariant && state.activeVariant.variant) || null) === variant;
      b.className = "tvd-btn" + (isActive ? " active" : "");
      b.title = favVariantTitle(tid, variant);
      b.innerHTML = favIconHtml(tid, variant);
      b.onclick = () => {
        if (suppressFavClick) {
          suppressFavClick = false;
          return;
        }
        pickFavorite(entry);
      };
      b.addEventListener("mousedown", (e) => {
        if (e.button !== 0) return;
        let dragging = false;
        const holdTimer = setTimeout(() => {
          dragging = true;
          b.classList.add("tvd-fav-dragging");
          favBar.style.cursor = "grabbing";
        }, 180);
        const onMove = (me) => {
          if (!dragging) return;
          const items = Array.from(favBar.querySelectorAll("button[data-tid]"));
          for (const item of items) {
            if (item === b) continue;
            const r = item.getBoundingClientRect();
            const mid = r.left + r.width / 2;
            const bIdx = items.indexOf(b);
            const tIdx = items.indexOf(item);
            if (bIdx < tIdx && me.clientX > mid) {
              favBar.insertBefore(b, item.nextSibling);
              break;
            }
            if (bIdx > tIdx && me.clientX < mid) {
              favBar.insertBefore(b, item);
              break;
            }
          }
        };
        const onUp = () => {
          clearTimeout(holdTimer);
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
          b.classList.remove("tvd-fav-dragging");
          favBar.style.cursor = "";
          if (dragging) {
            suppressFavClick = true;
            const newOrder = Array.from(favBar.querySelectorAll("button[data-tid]")).map((el) => el.getAttribute("data-tid"));
            state.config.favorites = newOrder;
            saveConfig();
            refreshFavBar();
          }
        };
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
      });
      favBar.appendChild(b);
    }
    const favSep = document.createElement("div");
    favSep.className = "tvd-sep";
    favBar.appendChild(favSep);
    const addFavBtn = document.createElement("button");
    addFavBtn.type = "button";
    addFavBtn.className = "tvd-btn";
    addFavBtn.title = tr("editFavorites");
    addFavBtn.style.cssText = "font-size:18px;font-weight:600;color:var(--tvd-text);line-height:1;";
    addFavBtn.textContent = "+";
    addFavBtn.onclick = (ev) => {
      ev.stopPropagation();
      popover.innerHTML = "";
      popover.style.maxHeight = "340px";
      popover.style.minWidth = "230px";
      popover.style.overflowY = "auto";
      TOOL_GROUPS.forEach((grp, gi) => {
        const hdr = document.createElement("div");
        hdr.style.cssText = `font-size:10px;font-weight:700;color:#787b86;letter-spacing:0.6px;padding:${gi ? "8px" : "2px"} 8px 4px;${gi ? "margin-top:4px;border-top:1px solid rgba(255,255,255,0.07);" : ""}`;
        hdr.textContent = tr(grp.key);
        popover.appendChild(hdr);
        for (const tid of grp.tools) {
          if (!TOOL_NAMES[tid] || !isToolEnabled(tid)) continue;
          const row = document.createElement("label");
          row.className = "tvd-menu-item";
          const cb = document.createElement("input");
          cb.type = "checkbox";
          cb.className = "tvd-checkbox";
          cb.checked = favs.includes(tid);
          cb.onchange = () => {
            const cur = new Set(state.config.favorites || []);
            if (cb.checked) cur.add(tid);
            else cur.delete(tid);
            state.config.favorites = Array.from(cur);
            saveConfig();
            refreshFavBar();
          };
          const ico = document.createElement("span");
          ico.style.cssText = "display:inline-flex;align-items:center;opacity:0.9;flex-shrink:0;";
          ico.innerHTML = getToolIconSvg(tid);
          row.appendChild(cb);
          row.appendChild(ico);
          row.appendChild(document.createTextNode(trTool(tid)));
          popover.appendChild(row);
          appendVariantRows(tid, favs);
        }
      });
      positionPopover(addFavBtn);
    };
    favBar.appendChild(addFavBtn);
    pillStarBtn.classList.toggle("active", favOpen);
    positionFavBar();
  }

  /** Sub-rows in the "+" menu: Elliott degrees and saved style templates of a tool. */
  function appendVariantRows(tid, favs) {
    const variants = [];
    if (ELLIOTT_TOOL_IDS.includes(tid)) for (const d of FAV_DEGREES) variants.push(`deg:${d}`);
    try {
      const tpls = (typeof loadTemplates === "function" ? loadTemplates() : {})[tid] || {};
      for (const name of Object.keys(tpls)) variants.push(`tpl:${name}`);
    } catch {}
    if (!variants.length) return;
    const wrap = document.createElement("div");
    wrap.style.cssText = "display:flex;flex-wrap:wrap;gap:4px;padding:0 8px 6px 36px;";
    for (const v of variants) {
      const entry = `${tid}::${v}`;
      const on = favs.includes(entry);
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "tvd-seg-btn" + (on ? " active" : "");
      chip.style.cssText = "font-size:11px;padding:2px 6px;min-width:0;";
      chip.textContent = favVariantLabel(tid, v);
      chip.title = (on ? tr("favRemoveVariant") : tr("favAddVariant")) + ": " + favVariantTitle(tid, v);
      chip.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const cur = (state.config.favorites || []).slice();
        const i = cur.indexOf(entry);
        if (i >= 0) cur.splice(i, 1);
        else cur.push(entry);
        state.config.favorites = cur;
        saveConfig();
        chip.classList.toggle("active", i < 0);
        refreshFavBar();
      };
      wrap.appendChild(chip);
    }
    popover.appendChild(wrap);
  }

  pillStarBtn.onclick = (ev) => {
    ev.stopPropagation();
    favOpen = !favOpen;
    if (favOpen && typeof syncTvFavorites === "function") syncTvFavorites();
    saveUiState({ favOpen });
    refreshFavBar();
  };

  function applyPillCollapsed(collapsed) {
    pillCollapsed = collapsed;
    saveUiState({ pillCollapsed: collapsed });
    for (const el of pillExpandedChildren) {
      el.style.display = collapsed ? "none" : "";
    }
    pillLogoBtn.style.display = collapsed ? "inline-flex" : "none";
    pillDrag.style.order = collapsed ? "0" : "";
    pillLogoBtn.style.order = collapsed ? "1" : "";
    pillHideBtn.style.order = collapsed ? "2" : "";
    pillStarBtn.style.order = collapsed ? "3" : "";
    pillCfg.style.order = collapsed ? "4" : "";
    statusPill.style.padding = collapsed ? "2px" : "4px 8px";
    statusPill.style.borderRadius = collapsed ? "11px" : "8px";
    positionFavBar();
  }
  refreshFavBar();

  let logoDownPos = null;
  pillLogoBtn.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    logoDownPos = { x: e.clientX, y: e.clientY };
    const r = statusPill.getBoundingClientRect();
    statusPill.style.transform = "none";
    statusPill.style.left = `${r.left}px`;
    statusPill.style.top = `${r.top}px`;
    statusPill.style.bottom = "auto";
    const dragData = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    const onMove = (me) => {
      const maxX = Math.max(0, window.innerWidth - statusPill.offsetWidth);
      const maxY = Math.max(0, window.innerHeight - statusPill.offsetHeight);
      statusPill.style.left = `${Math.max(0, Math.min(maxX, me.clientX - dragData.dx))}px`;
      statusPill.style.top = `${Math.max(0, Math.min(maxY, me.clientY - dragData.dy))}px`;
    };
    const onUp = (ue) => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      saveUiState({ pillLeft: statusPill.style.left, pillTop: statusPill.style.top });
      if (logoDownPos && Math.hypot(ue.clientX - logoDownPos.x, ue.clientY - logoDownPos.y) < 5) {
        applyPillCollapsed(false);
      }
      logoDownPos = null;
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  });

  pillCollapseBtn.onclick = () => applyPillCollapsed(true);
  applyPillCollapsed(pillCollapsed);

  document.body.appendChild(statusPill);
  positionFavBar();

  function makeDraggable(handleEl, boxEl, saveKeyPrefix) {
    let dragInfo = null;
    handleEl.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      e.preventDefault();
      state.draggingUiBar = true;
      state.hoverId = null;
      const r = boxEl.getBoundingClientRect();
      boxEl.style.transform = "none";
      boxEl.style.left = `${r.left}px`;
      boxEl.style.top = `${r.top}px`;
      boxEl.style.bottom = "auto";
      dragInfo = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    });
    window.addEventListener("mousemove", (e) => {
      if (!dragInfo) return;
      e.stopPropagation();
      e.preventDefault();
      const maxX = Math.max(0, window.innerWidth - boxEl.offsetWidth);
      const maxY = Math.max(0, window.innerHeight - boxEl.offsetHeight);
      boxEl.style.left = `${Math.max(0, Math.min(maxX, e.clientX - dragInfo.dx))}px`;
      boxEl.style.top = `${Math.max(0, Math.min(maxY, e.clientY - dragInfo.dy))}px`;
      if (boxEl === statusPill) positionFavBar();
    }, true);
    window.addEventListener("mouseup", (e) => {
      if (!dragInfo) return;
      e.stopPropagation();
      dragInfo = null;
      state.draggingUiBar = false;
      if (saveKeyPrefix) {
        if (saveKeyPrefix === "fav") favHasCustomPos = true;
        saveUiState({ [`${saveKeyPrefix}Left`]: boxEl.style.left, [`${saveKeyPrefix}Top`]: boxEl.style.top });
      }
    }, true);
  }
  makeDraggable(pillDrag, statusPill, "pill");
  makeDraggable(favDrag, favBar, "fav");

  const propBar = document.createElement("div");
  propBar.id = "tv-draw-propbar";
  propBar.className = "tvd-bar";
  propBar.style.display = "none";
  propBar.style.left = uiSaved.propLeft || "68px";
  propBar.style.top = uiSaved.propTop || "90px";

  const propDrag = document.createElement("div");
  propDrag.className = "tvd-drag";
  propDrag.innerHTML = ICONS.drag;
  propBar.appendChild(propDrag);
  makeDraggable(propDrag, propBar, "prop");

  const propTplBtn = document.createElement("button");
  propTplBtn.className = "tvd-btn";
  propTplBtn.innerHTML = ICONS.template;
  propTplBtn.title = tr("templatesTitle");
  propBar.appendChild(propTplBtn);

  const propColorBtn = document.createElement("button");
  propColorBtn.className = "tvd-prop-btn";
  propColorBtn.style.cssText = "flex-direction:column;gap:1px;padding:2px 6px;height:28px;";
  propColorBtn.title = tr("lineColorTitle");
  const propColorIcon = document.createElement("span");
  propColorIcon.innerHTML = ICONS.pencil;
  propColorIcon.style.lineHeight = "1";
  const propColorSwatch = document.createElement("span");
  propColorSwatch.style.cssText = "width:16px;height:3px;border-radius:1px;display:block;";
  propColorBtn.appendChild(propColorIcon);
  propColorBtn.appendChild(propColorSwatch);
  propBar.appendChild(propColorBtn);

  const propFillBtn = document.createElement("button");
  propFillBtn.className = "tvd-prop-btn";
  propFillBtn.style.cssText = "flex-direction:column;gap:1px;padding:2px 6px;height:28px;";
  propFillBtn.title = tr("bgColorTitle");
  const propFillIcon = document.createElement("span");
  propFillIcon.innerHTML = ICONS.bucket;
  propFillIcon.style.lineHeight = "1";
  const propFillSwatch = document.createElement("span");
  propFillSwatch.style.cssText = "width:16px;height:3px;border-radius:1px;display:block;";
  propFillBtn.appendChild(propFillIcon);
  propFillBtn.appendChild(propFillSwatch);
  propBar.appendChild(propFillBtn);

  const propTextBtn = document.createElement("button");
  propTextBtn.className = "tvd-prop-btn";
  propTextBtn.style.cssText = "flex-direction:column;gap:1px;padding:2px 6px;height:28px;";
  propTextBtn.title = tr("textColorTitle");
  const propTextIcon = document.createElement("span");
  propTextIcon.innerHTML = ICONS.textBtn;
  propTextIcon.style.lineHeight = "1";
  const propTextSwatch = document.createElement("span");
  propTextSwatch.style.cssText = "width:16px;height:3px;border-radius:1px;display:block;background:#d1d4dc;";
  propTextBtn.appendChild(propTextIcon);
  propTextBtn.appendChild(propTextSwatch);
  propBar.appendChild(propTextBtn);

  const propWidthBtn = document.createElement("button");
  propWidthBtn.className = "tvd-prop-btn";
  propWidthBtn.title = tr("lineWidthTitle");
  propBar.appendChild(propWidthBtn);

  const propStyleBtn = document.createElement("button");
  propStyleBtn.className = "tvd-prop-btn";
  propStyleBtn.title = tr("lineStyleTitle");
  propBar.appendChild(propStyleBtn);

  const propSep = document.createElement("div");
  propSep.className = "tvd-sep";
  propBar.appendChild(propSep);

  const propCfgBtn = document.createElement("button");
  propCfgBtn.className = "tvd-btn";
  propCfgBtn.innerHTML = ICONS.settings;
  propCfgBtn.title = tr("settingsBtnTitle");
  propCfgBtn.onclick = () => {
    const s = getSelectedShape();
    if (s) openSettingsModal(s);
  };
  propBar.appendChild(propCfgBtn);

  const propCloneBtn = document.createElement("button");
  propCloneBtn.className = "tvd-btn";
  propCloneBtn.innerHTML = ICONS.clone;
  propCloneBtn.title = tr("cloneTitle");
  propCloneBtn.onclick = cloneSelectedShapes;
  propBar.appendChild(propCloneBtn);

  const propLockBtn = document.createElement("button");
  propLockBtn.className = "tvd-btn";
  propLockBtn.innerHTML = ICONS.lock;
  propLockBtn.title = tr("lockTitle");
  propLockBtn.onclick = toggleLockSelectedShapes;
  propBar.appendChild(propLockBtn);

  const propDelBtn = document.createElement("button");
  propDelBtn.className = "tvd-btn danger";
  propDelBtn.innerHTML = ICONS.trash;
  propDelBtn.title = tr("removeDelTitle");
  propDelBtn.onclick = deleteSelectedShapes;
  propBar.appendChild(propDelBtn);

  document.body.appendChild(propBar);

  const popover = document.createElement("div");
  popover.id = "tv-draw-popover";
  popover.className = "tvd-popover";
  document.body.appendChild(popover);

  function closePopover() {
    popover.style.display = "none";
    popover.style.maxHeight = "";
    popover.style.overflowY = "";
  }

  function positionPopover(anchorEl) {
    const r = anchorEl.getBoundingClientRect();
    popover.style.display = "block";
    const pr = popover.getBoundingClientRect();
    const pad = 8;
    const w = pr.width || 220;
    const h = pr.height || 180;
    const left = Math.max(pad, Math.min(r.left, window.innerWidth - w - pad));
    let top = r.bottom + 6;
    if (top + h > window.innerHeight - pad) {
      const aboveTop = r.top - h - 6;
      if (aboveTop >= pad || r.top > window.innerHeight - r.bottom) {
        top = Math.max(pad, aboveTop);
      } else {
        top = Math.max(pad, window.innerHeight - h - pad);
      }
    }
    popover.style.left = `${left}px`;
    popover.style.top = `${top}px`;
  }

  function hexToHsv(hex) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "");
    if (!m) return { h: 220, s: 0.84, v: 1 };
    const r = parseInt(m[1], 16) / 255;
    const g = parseInt(m[2], 16) / 255;
    const b = parseInt(m[3], 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0;
    if (d !== 0) {
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (max === g) h = ((b - r) / d + 2) * 60;
      else h = ((r - g) / d + 4) * 60;
    }
    return { h, s: max === 0 ? 0 : d / max, v: max };
  }

  function hsvToHex(h, s, v) {
    const c = v * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = v - c;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    const toHex = (n) => Math.round((n + m) * 255).toString(16).padStart(2, "0");
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  function showColorPopover(anchorEl, currentColor, currentOpacity, onPick) {
    popover.innerHTML = "";
    let curHex = /^#[0-9a-f]{6}$/i.test(currentColor || "") ? currentColor : "#2962ff";
    let curOp = currentOpacity !== undefined ? Number(currentOpacity) : 1;
    let hsv = hexToHsv(curHex);

    const grid = document.createElement("div");
    grid.className = "tvd-color-grid";
    for (const c of TV_PALETTE) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "tvd-color-cell" + (c.toLowerCase() === curHex.toLowerCase() ? " selected" : "");
      cell.style.background = c;
      cell.onclick = (ev) => {
        ev.stopPropagation();
        curHex = c;
        onPick(c, curOp);
        closePopover();
      };
      grid.appendChild(cell);
    }
    popover.appendChild(grid);

    const opRow = document.createElement("div");
    opRow.style.cssText = "display:flex;align-items:center;gap:8px;margin-top:10px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.08);font-size:11px;color:#9598a1;";
    const opRange = document.createElement("input");
    opRange.type = "range";
    opRange.className = "tvd-alpha-slider";
    opRange.style.maxWidth = "none";
    opRange.min = "0";
    opRange.max = "100";
    opRange.value = String(Math.round(curOp * 100));
    opRange.style.setProperty("--tvd-alpha-color", curHex);
    const opLbl = document.createElement("span");
    opLbl.style.cssText = "min-width:34px;text-align:right;font-variant-numeric:tabular-nums;";
    opLbl.textContent = `${Math.round(curOp * 100)}%`;
    opRange.oninput = (ev) => {
      ev.stopPropagation();
      curOp = Number(opRange.value) / 100;
      opLbl.textContent = `${opRange.value}%`;
      onPick(curHex, curOp);
    };
    opRow.appendChild(opRange);
    opRow.appendChild(opLbl);
    popover.appendChild(opRow);

    const customRow = document.createElement("div");
    customRow.style.cssText = "display:flex;align-items:center;gap:6px;margin-top:8px;";
    const preview = document.createElement("span");
    preview.style.cssText = `width:26px;height:26px;border-radius:6px;border:1px solid rgba(255,255,255,0.16);background:${curHex};opacity:${curOp};flex-shrink:0;`;
    const hexInp = document.createElement("input");
    hexInp.type = "text";
    hexInp.className = "tvd-input";
    hexInp.style.cssText = "flex:1;height:26px;padding:0 8px;font-family:monospace;font-size:11px;";
    hexInp.value = curHex;
    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "tvd-btn-sec";
    toggleBtn.style.cssText = "width:26px;height:26px;padding:0;display:inline-flex;align-items:center;justify-content:center;font-size:14px;";
    toggleBtn.textContent = "+";

    const hsvPanel = document.createElement("div");
    hsvPanel.style.cssText = "display:none;margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.08);";

    const svBox = document.createElement("div");
    svBox.style.cssText = "position:relative;width:100%;height:112px;border-radius:7px;cursor:crosshair;overflow:hidden;border:1px solid rgba(255,255,255,0.1);";
    const svWhite = document.createElement("div");
    svWhite.style.cssText = "position:absolute;inset:0;background:linear-gradient(to right,#fff,transparent);";
    const svBlack = document.createElement("div");
    svBlack.style.cssText = "position:absolute;inset:0;background:linear-gradient(to top,#000,transparent);";
    const svThumb = document.createElement("div");
    svThumb.style.cssText = "position:absolute;width:12px;height:12px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 3px rgba(0,0,0,0.8);transform:translate(-50%,-50%);pointer-events:none;";
    svBox.appendChild(svWhite);
    svBox.appendChild(svBlack);
    svBox.appendChild(svThumb);

    const hueRange = document.createElement("input");
    hueRange.type = "range";
    hueRange.min = "0";
    hueRange.max = "360";
    hueRange.value = String(Math.round(hsv.h));
    hueRange.style.cssText = "width:100%;height:10px;margin-top:8px;-webkit-appearance:none;appearance:none;border-radius:999px;cursor:pointer;background:linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00);";

    const syncUi = (emit) => {
      svBox.style.background = `hsl(${hsv.h}, 100%, 50%)`;
      svThumb.style.left = `${hsv.s * 100}%`;
      svThumb.style.top = `${(1 - hsv.v) * 100}%`;
      curHex = hsvToHex(hsv.h, hsv.s, hsv.v);
      hexInp.value = curHex;
      preview.style.background = curHex;
      preview.style.opacity = String(curOp);
      opRange.style.setProperty("--tvd-alpha-color", curHex);
      if (emit) onPick(curHex, curOp);
    };

    const pickSv = (ev) => {
      const r = svBox.getBoundingClientRect();
      hsv.s = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
      hsv.v = Math.max(0, Math.min(1, 1 - (ev.clientY - r.top) / r.height));
      syncUi(true);
    };
    svBox.onmousedown = (ev) => {
      ev.stopPropagation();
      pickSv(ev);
      const onMove = (m) => pickSv(m);
      const onUp = () => {
        window.removeEventListener("mousemove", onMove, true);
        window.removeEventListener("mouseup", onUp, true);
      };
      window.addEventListener("mousemove", onMove, true);
      window.addEventListener("mouseup", onUp, true);
    };
    hueRange.oninput = (ev) => {
      ev.stopPropagation();
      hsv.h = Number(hueRange.value);
      syncUi(true);
    };
    hexInp.onchange = () => {
      const v = hexInp.value.trim();
      if (/^#[0-9a-f]{6}$/i.test(v)) {
        curHex = v;
        hsv = hexToHsv(v);
        hueRange.value = String(Math.round(hsv.h));
        syncUi(true);
      }
    };
    toggleBtn.onclick = (ev) => {
      ev.stopPropagation();
      const open = hsvPanel.style.display === "none";
      hsvPanel.style.display = open ? "block" : "none";
      toggleBtn.textContent = open ? "−" : "+";
      syncUi(false);
      positionPopover(anchorEl);
    };

    hsvPanel.appendChild(svBox);
    hsvPanel.appendChild(hueRange);
    customRow.appendChild(preview);
    customRow.appendChild(hexInp);
    customRow.appendChild(toggleBtn);
    popover.appendChild(customRow);
    popover.appendChild(hsvPanel);

    positionPopover(anchorEl);
  }


  function bindPropColorButton(btn, colorKey, opacityKey, defaultOpacity, fallbackColorFn) {
    btn.onclick = (e) => {
      e.stopPropagation();
      const selected = getSelectedShapes();
      if (!selected.length) return;
      const s = selected[0];
      let pushed = false;
      showColorPopover(btn, fallbackColorFn(s), s[opacityKey] ?? defaultOpacity, (c, op) => {
        if (!pushed) { pushHistory(); pushed = true; }
        for (const item of selected) {
          // Range drawings leave their automatic colour once a colour is picked for them.
          startRangeCustomStyle(item);
          item[colorKey] = c;
          item[opacityKey] = op;
          // Comment / Price label: the line colour is their border, so show it.
          if (colorKey === "color" && (item.tool === "comment" || item.tool === "pricelabel")) item.showBorder = true;
          rememberToolPreset(item);
        }
        scheduleSaveDb();
        refreshPropBar();
      });
    };
  }

  bindPropColorButton(propColorBtn, "color", "lineOpacity", 1, (s) => s.color || state.config.color);
  bindPropColorButton(propFillBtn, "fillColor", "fillOpacity", 0.16, (s) => s.fillColor || s.color || state.config.fillColor);

  propWidthBtn.onclick = (e) => {
    e.stopPropagation();
    const selected = getSelectedShapes();
    if (!selected.length) return;
    const s = selected[0];
    popover.innerHTML = "";
    for (const w of [1, 2, 3, 4]) {
      const item = document.createElement("div");
      item.className = "tvd-menu-item" + ((s.lineWidth || 2) === w ? " active" : "");
      item.innerHTML = `<span style="display:inline-block;width:48px;height:${w}px;background:#d1d4dc;border-radius:1px;"></span><span>${w}px</span>`;
      item.onclick = () => {
        pushHistory();
        for (const sh of selected) {
          startRangeCustomStyle(sh);
          sh.lineWidth = w;
          rememberToolPreset(sh);
        }
        saveDb();
        refreshPropBar();
        closePopover();
      };
      popover.appendChild(item);
    }
    positionPopover(propWidthBtn);
  };

  propStyleBtn.onclick = (e) => {
    e.stopPropagation();
    const selected = getSelectedShapes();
    if (!selected.length) return;
    const s = selected[0];
    popover.innerHTML = "";
    const styles = [
      { id: "solid", label: tr("solid"), border: "solid" },
      { id: "dash", label: tr("dashed"), border: "dashed" },
      { id: "dot", label: tr("dotted"), border: "dotted" },
    ];
    for (const st of styles) {
      const item = document.createElement("div");
      item.className = "tvd-menu-item" + ((s.lineStyle || "solid") === st.id ? " active" : "");
      item.innerHTML = `<span style="display:inline-block;width:48px;border-top:2px ${st.border} #d1d4dc;"></span><span>${st.label}</span>`;
      item.onclick = () => {
        pushHistory();
        for (const sh of selected) {
          startRangeCustomStyle(sh);
          sh.lineStyle = st.id;
          rememberToolPreset(sh);
        }
        saveDb();
        refreshPropBar();
        closePopover();
      };
      popover.appendChild(item);
    }
    positionPopover(propStyleBtn);
  };

  const tvdTooltip = document.createElement("div");
  tvdTooltip.className = "tvd-tooltip";
  document.body.appendChild(tvdTooltip);
  let tipTimer = null;
  let tipTarget = null;

  function hideTvdTooltip() {
    if (tipTimer) {
      clearTimeout(tipTimer);
      tipTimer = null;
    }
    tipTarget = null;
    tvdTooltip.style.display = "none";
  }

  function showTvdTooltip(el) {
    const raw = el.getAttribute("data-tvd-tip") || el.getAttribute("title");
    if (!raw) return;
    if (el.hasAttribute("title")) {
      el.setAttribute("data-tvd-tip", raw);
      el.removeAttribute("title");
    }
    tvdTooltip.innerHTML = "";
    const match = raw.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
    if (match && /^(Ctrl|Alt|Shift|Esc|Del|Backspace|Enter|[A-Z0-9])/i.test(match[2]) && match[2].length <= 18) {
      const labelSpan = document.createElement("span");
      labelSpan.textContent = match[1];
      const kbd = document.createElement("kbd");
      kbd.className = "tvd-tooltip-kbd";
      kbd.textContent = match[2];
      tvdTooltip.appendChild(labelSpan);
      tvdTooltip.appendChild(kbd);
    } else {
      tvdTooltip.textContent = raw;
    }
    tvdTooltip.style.display = "inline-flex";
    const r = el.getBoundingClientRect();
    const tw = tvdTooltip.offsetWidth;
    const th = tvdTooltip.offsetHeight;
    let left = r.left + r.width / 2 - tw / 2;
    left = Math.max(8, Math.min(window.innerWidth - tw - 8, left));
    let top = r.bottom + 7;
    if (top + th > window.innerHeight - 8) {
      top = Math.max(8, r.top - th - 7);
    }
    tvdTooltip.style.left = `${Math.round(left)}px`;
    tvdTooltip.style.top = `${Math.round(top)}px`;
  }

  document.addEventListener("mouseover", (e) => {
    const evTarget = /** @type {Element | null} */ (e.target);
    const t = evTarget && evTarget.closest ? evTarget.closest("#tv-draw-status [title], #tv-draw-status [data-tvd-tip], #tv-draw-propbar [title], #tv-draw-propbar [data-tvd-tip], #tv-draw-favbar [title], #tv-draw-favbar [data-tvd-tip], #tv-draw-replaybar [title], #tv-draw-replaybar [data-tvd-tip], #tv-draw-modal [title], #tv-draw-modal [data-tvd-tip]") : null;
    if (!t) {
      if (tipTarget) hideTvdTooltip();
      return;
    }
    if (t === tipTarget) return;
    hideTvdTooltip();
    tipTarget = t;
    if (t.hasAttribute("title")) {
      t.setAttribute("data-tvd-tip", t.getAttribute("title") || "");
      t.removeAttribute("title");
    }
    tipTimer = setTimeout(() => showTvdTooltip(t), 240);
  }, true);
  document.addEventListener("mouseout", (e) => {
    const rel = /** @type {Element | null} */ (e.relatedTarget);
    if (tipTarget && rel && tipTarget.contains(rel)) return;
    if (tipTarget && (!rel || !rel.closest || rel.closest("[data-tvd-tip]") !== tipTarget)) {
      hideTvdTooltip();
    }
  }, true);
  document.addEventListener("mousedown", hideTvdTooltip, true);
  window.addEventListener("blur", hideTvdTooltip);

