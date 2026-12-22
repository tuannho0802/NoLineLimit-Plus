  const ALERT_LINE_TOOLS = new Set(["trend", "ray", "infoline", "ext", "trendangle", "hline", "hray", "cross"]);
  const ALERT_CHANNEL_TOOLS = new Set(["channel", "flatchannel", "disjointchannel", "box", "long", "short", "measure", "datepricerange"]);

  function isAlertSupportedTool(tool) {
    return ALERT_LINE_TOOLS.has(tool) || ALERT_CHANNEL_TOOLS.has(tool) || tool === "autolevels" || tool === "autofvg";
  }

  function isAlertChannelTool(tool) {
    return ALERT_CHANNEL_TOOLS.has(tool);
  }

  function getShapeAlertBoundsAtTime(shape, t) {
    if (shape && shape.tool === "autolevels") {
      const lv = typeof getAutoLevelsForAlerts === "function" ? getAutoLevelsForAlerts(shape) : [];
      return lv.length ? { type: "levels", levels: lv } : null;
    }
    if (shape && shape.tool === "autofvg") {
      const lv = typeof getFvgAlertLevels === "function" ? getFvgAlertLevels(shape) : [];
      return lv.length ? { type: "levels", levels: lv } : null;
    }
    if (!shape || !Array.isArray(shape.pts) || !shape.pts.length) return null;
    const pts = shape.pts;
    const p0 = pts[0];
    const p1 = pts[1] || p0;
    const p2 = pts[2] || p1;
    if (shape.tool === "hline" || shape.tool === "cross") {
      return { type: "line", price: p0.price };
    }
    if (shape.tool === "hray") {
      if (t < p0.time) return null;
      return { type: "line", price: p0.price };
    }
    if (ALERT_LINE_TOOLS.has(shape.tool)) {
      if (p1.time === p0.time) return null;
      const minT = Math.min(p0.time, p1.time);
      const maxT = Math.max(p0.time, p1.time);
      if (shape.tool === "ray") {
        if (p1.time > p0.time && t < p0.time) return null;
        if (p1.time < p0.time && t > p0.time) return null;
      } else if (shape.tool !== "ext") {
        const leftExt = p0.time <= p1.time ? shape.extendLeft : shape.extendRight;
        const rightExt = p0.time <= p1.time ? shape.extendRight : shape.extendLeft;
        if (!leftExt && t < minT) return null;
        if (!rightExt && t > maxT) return null;
      }
      const price = p0.price + (p1.price - p0.price) * ((t - p0.time) / (p1.time - p0.time));
      return { type: "line", price };
    }
    if (shape.tool === "channel" || shape.tool === "flatchannel" || shape.tool === "disjointchannel") {
      if (p1.time === p0.time) return null;
      const minT = Math.min(p0.time, p1.time);
      const maxT = Math.max(p0.time, p1.time);
      const leftExt = p0.time <= p1.time ? shape.extendLeft : shape.extendRight;
      const rightExt = p0.time <= p1.time ? shape.extendRight : shape.extendLeft;
      if (!leftExt && t < minT) return null;
      if (!rightExt && t > maxT) return null;
      const slope = (p1.price - p0.price) / (p1.time - p0.time);
      const y1 = p0.price + slope * (t - p0.time);
      let y2 = p2.price;
      if (shape.tool === "channel") y2 = p2.price + slope * (t - p2.time);
      else if (shape.tool === "disjointchannel") y2 = p2.price - slope * (t - p2.time);
      return { type: "range", min: Math.min(y1, y2), max: Math.max(y1, y2) };
    }
    if (ALERT_CHANNEL_TOOLS.has(shape.tool)) {
      const minT = Math.min(p0.time, p1.time);
      const maxT = Math.max(p0.time, p1.time);
      if (t < minT || t > maxT) return null;
      if (shape.tool === "long" || shape.tool === "short") {
        const entry = p0.price;
        const sl = p1.price;
        const rr = shape.rrRatio ?? 1;
        const tp = entry + (entry - sl) * rr;
        return { type: "range", min: Math.min(sl, tp), max: Math.max(sl, tp) };
      }
      return { type: "range", min: Math.min(p0.price, p1.price), max: Math.max(p0.price, p1.price) };
    }
    return null;
  }

  let sharedAudioCtx = null;

  function playAlertSound(soundId) {
    if (!soundId || soundId === "silent") return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!sharedAudioCtx) sharedAudioCtx = new AC();
      if (sharedAudioCtx.state === "suspended") sharedAudioCtx.resume().catch(() => {});
      const ac = sharedAudioCtx;
      const now = ac.currentTime;
      const tone = (freq, start, dur, type = "sine", peak = 0.16) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(peak, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      };
      if (soundId === "chime") {
        tone(1046.5, now, 0.28, "sine", 0.15);
        tone(1318.5, now + 0.12, 0.42, "sine", 0.15);
      } else if (soundId === "ding") {
        tone(1174.66, now, 0.55, "triangle", 0.18);
      } else if (soundId === "pulse") {
        tone(784, now, 0.12, "sine", 0.14);
        tone(784, now + 0.16, 0.12, "sine", 0.14);
        tone(987.77, now + 0.32, 0.24, "sine", 0.16);
      } else if (soundId === "double") {
        tone(987.77, now, 0.14, "sine", 0.15);
        tone(987.77, now + 0.18, 0.16, "sine", 0.15);
      } else {
        tone(880, now, 0.22, "sine", 0.16);
      }
    } catch {}
  }

  let alertToastWrap = null;

  function showAlertToast(shape, price) {
    if (!alertToastWrap) {
      alertToastWrap = document.createElement("div");
      alertToastWrap.id = "tv-draw-alert-toasts";
      alertToastWrap.className = "tvd-alert-toast-wrap";
      document.body.appendChild(alertToastWrap);
    }
    const al = shape.alert || {};
    const card = document.createElement("div");
    card.className = "tvd-alert-toast";
    const hdr = document.createElement("div");
    hdr.className = "tvd-alert-toast-hdr";
    const title = document.createElement("div");
    title.className = "tvd-alert-toast-title";
    title.textContent = al.name || `${state.ticker} · ${trTool(shape.tool)}`;
    const timeEl = document.createElement("span");
    timeEl.className = "tvd-alert-toast-time";
    const d = new Date();
    timeEl.textContent = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "tvd-alert-toast-close";
    closeBtn.textContent = "×";
    closeBtn.onclick = () => card.remove();
    hdr.appendChild(title);
    hdr.appendChild(timeEl);
    hdr.appendChild(closeBtn);
    const body = document.createElement("div");
    body.className = "tvd-alert-toast-msg";
    const priceStr = Number.isFinite(price) ? price.toPrecision(6).replace(/\.?0+$/, "") : "";
    body.textContent = al.message || `${state.ticker} ${trTool(shape.tool)} (${priceStr})`;
    card.appendChild(hdr);
    card.appendChild(body);
    alertToastWrap.appendChild(card);
    setTimeout(() => { if (card.parentNode) card.remove(); }, 12000);
  }

  const alertRuntime = new Map();
  let lastAlertEvalMs = 0;
  let lastAlertBarIdx = null;
  let lastAlertContextKey = "";

  function checkAlertCondition(cond, bounds, price, prevPrice, prevInside) {
    if (!bounds) return { matched: false, inside: false };
    if (bounds.type === "levels") {
      // Any automatic level (PDH, PDL, ...) satisfying the line condition.
      for (const lv of bounds.levels) {
        const r = checkAlertCondition(cond, { type: "line", price: lv.price }, price, prevPrice, prevInside);
        if (r.matched) return { matched: true, inside: false, detail: lv.label };
      }
      return { matched: false, inside: false };
    }
    if (bounds.type === "line") {
      const target = bounds.price;
      let matched = false;
      if (cond === "greater") matched = price > target;
      else if (cond === "less") matched = price < target;
      else if (prevPrice !== null && prevPrice !== undefined) {
        if (cond === "crossing_up") matched = prevPrice < target && price >= target;
        else if (cond === "crossing_down") matched = prevPrice > target && price <= target;
        else matched = (prevPrice < target && price >= target) || (prevPrice > target && price <= target);
      }
      return { matched, inside: false };
    }
    const inside = price >= bounds.min && price <= bounds.max;
    let matched = false;
    if (cond === "inside") matched = inside;
    else if (cond === "outside") matched = !inside;
    else if (prevInside !== null && prevInside !== undefined) {
      if (cond === "entering") matched = !prevInside && inside;
      else if (cond === "exiting") matched = prevInside && !inside;
    }
    return { matched, inside };
  }

  function fireShapeAlert(shape, price, barIdx, now, detail) {
    const al = shape.alert;
    if (!al) return;
    const am = feat("alertsMulti");
    let quiet = false;
    if (am) {
      const g = alertsMultiBeforeFire(shape, now);
      if (!g.allow) return;
      quiet = !!g.quiet;
    }
    const rt = alertRuntime.get(shape.id) || {};
    if (al.trigger === "bar" || al.trigger === "bar_close") {
      if (rt.lastTriggeredBarIdx === barIdx) return;
      rt.lastTriggeredBarIdx = barIdx;
    } else if (al.trigger === "every") {
      if (rt.lastTriggeredMs && now - rt.lastTriggeredMs < 2000) return;
      rt.lastTriggeredMs = now;
    } else {
      al.enabled = false;
      saveDb();
    }
    alertRuntime.set(shape.id, rt);
    overlayLog("info", "ALERT", `Triggered: ${state.ticker || "?"} ${shape.tool} (${al.condition || "cross"}) @ ${price}`);
    const ch = am ? alertChannels(shape, quiet) : { popup: al.showPopup !== false, sound: al.playSound !== false, telegram: al.telegram !== false, browser: !!al.browserNotif };
    const amText = am ? alertsMultiAfterFire(shape, price, detail, now, quiet) : "";
    if (ch.sound) playAlertSound(al.sound || "beep");
    if (ch.popup) showAlertToast(shape, price);
    if (ch.browser && typeof Notification !== "undefined" && Notification.permission === "granted") {
      try {
        new Notification(al.name || `${state.ticker} Alert`, { body: al.message || trTool(shape.tool) });
      } catch {}
    }
    if (ch.telegram && !(am && al.x && al.x.telegramPhoto) && typeof telegramTarget === "function" && telegramTarget()) {
      const label = detail ? ` · ${detail}` : "";
      if (amText && al.x && al.x.template) sendTelegramText(`🔔 ${amText}`);
      else sendTelegramText(`🔔 ${al.name || `${state.ticker} · ${trTool(shape.tool)}`}${label}\n${al.message || ""}\n${state.ticker} @ ${price}`).then((r) => {
        if (!r.ok) overlayLog("error", "TELEGRAM", r.message);
      });
    }
    if (al.webhookUrl && /^https?:\/\//i.test(al.webhookUrl)) {
      try {
        fetch(al.webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ticker: state.ticker,
            tool: shape.tool,
            condition: al.condition,
            price,
            message: al.message || "",
            time: new Date().toISOString(),
          }),
        }).catch(() => {});
      } catch {}
    }
  }

  function evaluateShapeAlerts(tv) {
    if (!tv) return;
    const now = Date.now();
    if (now - lastAlertEvalMs < 350) return;
    lastAlertEvalMs = now;
    let bars, lastIdx, curBar;
    try {
      bars = tv.series.bars();
      lastIdx = bars.lastIndex();
      curBar = bars.valueAt(lastIdx);
    } catch {
      return;
    }
    if (!curBar || !Number.isFinite(curBar[4])) return;
    const contextKey = `${state.ticker || ""}|${state.timeframe || ""}`;
    if (contextKey !== lastAlertContextKey) {
      lastAlertContextKey = contextKey;
      lastAlertBarIdx = null;
      alertRuntime.clear();
    }
    const shapes = getShapes();
    if (alertRuntime.size > shapes.length) {
      const activeIds = new Set(shapes.map((s) => s && s.id));
      for (const id of alertRuntime.keys()) {
        if (!activeIds.has(id)) alertRuntime.delete(id);
      }
    }
    const hasClosedBar = lastAlertBarIdx !== null && lastIdx > lastAlertBarIdx;
    const prevBar = hasClosedBar ? bars.valueAt(lastIdx - 1) : null;
    lastAlertBarIdx = lastIdx;
    const curTime = curBar[0];
    const curPrice = curBar[4];

    for (const s of shapes) {
      const al = s.alert;
      if (!al || !al.enabled || !isAlertSupportedTool(s.tool)) continue;
      let rt = alertRuntime.get(s.id);
      if (!rt) {
        rt = { prevPrice: curPrice, prevInside: null, lastTriggeredBarIdx: null, lastTriggeredMs: 0 };
        const initB = getShapeAlertBoundsAtTime(s, curTime);
        if (initB && initB.type === "range") rt.prevInside = curPrice >= initB.min && curPrice <= initB.max;
        alertRuntime.set(s.id, rt);
        continue;
      }
      if (feat("alertsMulti") && alertsMultiEvaluate(s, curPrice, prevBar ? prevBar[4] : NaN, hasClosedBar, curTime, lastIdx, now)) {
        rt.prevPrice = curPrice;
        continue;
      }
      if (al.trigger === "bar_close") {
        if (hasClosedBar && prevBar && Number.isFinite(prevBar[4])) {
          const bClose = getShapeAlertBoundsAtTime(s, prevBar[0]);
          const resClose = checkAlertCondition(al.condition, bClose, prevBar[4], rt.prevPrice, rt.prevInside);
          if (resClose.matched) fireShapeAlert(s, prevBar[4], lastIdx - 1, now, resClose.detail);
          rt.prevPrice = prevBar[4];
          rt.prevInside = resClose.inside;
        }
        continue;
      }
      const bounds = getShapeAlertBoundsAtTime(s, curTime);
      const res = checkAlertCondition(al.condition, bounds, curPrice, rt.prevPrice, rt.prevInside);
      if (res.matched) fireShapeAlert(s, curPrice, lastIdx, now, res.detail);
      rt.prevPrice = curPrice;
      rt.prevInside = res.inside;
    }
  }

