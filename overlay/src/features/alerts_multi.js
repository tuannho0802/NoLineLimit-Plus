  // ===== Add-on: multi-symbol alerts (watch list, catch-up, advanced options) =====
  // Extra per-alert options live in shape.alert.x so existing alerts are untouched:
  //   cond: "" | "touch" | "hold_above" | "hold_below"   tolTicks, holdBars
  //   sessions: [session keys]  weekdays: [0..6]  quietFrom/quietTo "HH:MM"
  //   cooldownMin, maxPerDay, expireAt (ms)  requiresId + requiresWithinMin
  //   severity: "info" | "important" | "critical"   template   telegramPhoto

  const ALERT_HISTORY_KEY = "nll_alert_history_v1";
  const ALERT_SEEN_KEY = "nll_alert_seen_v1";
  const AM_DEFAULTS = {
    catchUp: "notify", // notify | log | ignore
    showNote: true,
    channels: {
      info: { popup: true, sound: false, telegram: false, browser: false },
      important: { popup: true, sound: true, telegram: true, browser: false },
      critical: { popup: true, sound: true, telegram: true, browser: true },
    },
  };

  function amCfg() {
    return featCfg("alertsMulti", AM_DEFAULTS);
  }

  function loadJsonLS(key, def) {
    try { const v = JSON.parse(localStorage.getItem(key) || "null"); return v == null ? def : v; } catch { return def; }
  }
  function saveJsonLS(key, v) {
    try { localStorage.setItem(key, JSON.stringify(v)); } catch {}
  }

  let alertHistory = loadJsonLS(ALERT_HISTORY_KEY, []);
  const lastSeenBarTime = loadJsonLS(ALERT_SEEN_KEY, {});

  function recordAlertHistory(entry) {
    alertHistory.push(entry);
    if (alertHistory.length > 1000) alertHistory = alertHistory.slice(-1000);
    saveJsonLS(ALERT_HISTORY_KEY, alertHistory);
  }

  function hhmmNow(d) {
    return d.getHours() * 60 + d.getMinutes();
  }
  function inWindow(minNow, from, to) {
    const f = hhmmToMin(from), t = hhmmToMin(to);
    if (f == null || t == null || f === t) return false;
    return f < t ? minNow >= f && minNow < t : minNow >= f || minNow < t;
  }

  // Sessions used by the "only during" filter: the user's Sessions drawing if any, else ICT defaults.
  function activeSessionConfig() {
    for (const list of Object.values(state.db || {})) {
      if (!Array.isArray(list)) continue;
      const s = list.find((x) => x && x.tool === "sessions");
      if (s) return { sessions: s.sessions || DEFAULT_SESSIONS, tz: s.sessTz || "America/New_York" };
    }
    return { sessions: DEFAULT_SESSIONS, tz: "America/New_York" };
  }
  function currentSessionKeys(nowMs) {
    const { sessions, tz } = activeSessionConfig();
    const { minutes } = tzParts(nowMs / 1000, tz);
    const out = [];
    for (const s of sessions) {
      const a = hhmmToMin(s.start), b = hhmmToMin(s.end);
      if (a == null || b == null || a === b) continue;
      const inside = a < b ? minutes >= a && minutes < b : minutes >= a || minutes < b;
      if (inside) out.push(s.key);
    }
    return out;
  }

  /**
   * Pure gate used before an alert fires. Returns { allow, quiet, reason }.
   * @param {any} x  alert.x options
   * @param {{ nowMs:number, firesToday:number, lastFireMs:number, sessionKeys:string[], weekday:number, minuteOfDay:number, requiredLastFireMs:number }} ctx
   */
  function alertGate(x, ctx) {
    if (!x) return { allow: true, quiet: false };
    if (x.expireAt && ctx.nowMs > x.expireAt) return { allow: false, reason: "expired" };
    if (Array.isArray(x.weekdays) && x.weekdays.length && !x.weekdays.includes(ctx.weekday)) return { allow: false, reason: "weekday" };
    if (Array.isArray(x.sessions) && x.sessions.length && !x.sessions.some((k) => ctx.sessionKeys.includes(k))) return { allow: false, reason: "session" };
    if (x.cooldownMin > 0 && ctx.lastFireMs && ctx.nowMs - ctx.lastFireMs < x.cooldownMin * 60000) return { allow: false, reason: "cooldown" };
    if (x.maxPerDay > 0 && ctx.firesToday >= x.maxPerDay) return { allow: false, reason: "maxPerDay" };
    if (x.requiresId) {
      const win = (x.requiresWithinMin > 0 ? x.requiresWithinMin : 60) * 60000;
      if (!ctx.requiredLastFireMs || ctx.nowMs - ctx.requiredLastFireMs > win) return { allow: false, reason: "chain" };
    }
    const quiet = !!(x.quietFrom && x.quietTo && inWindow(ctx.minuteOfDay, x.quietFrom, x.quietTo));
    return { allow: true, quiet };
  }

  function lastFireOf(shapeId) {
    for (let i = alertHistory.length - 1; i >= 0; i--) if (alertHistory[i].shapeId === shapeId && !alertHistory[i].blocked) return alertHistory[i].ms;
    return 0;
  }
  function firesTodayOf(shapeId, nowMs) {
    const d0 = new Date(nowMs);
    d0.setHours(0, 0, 0, 0);
    return alertHistory.filter((h) => h.shapeId === shapeId && !h.blocked && h.ms >= d0.getTime()).length;
  }

  // Called by fireShapeAlert (core) when the add-on is on. Returns { allow, quiet }.
  function alertsMultiBeforeFire(shape, nowMs) {
    const x = shape.alert && shape.alert.x;
    const d = new Date(nowMs);
    const res = alertGate(x, {
      nowMs,
      firesToday: firesTodayOf(shape.id, nowMs),
      lastFireMs: lastFireOf(shape.id),
      sessionKeys: x && x.sessions && x.sessions.length ? currentSessionKeys(nowMs) : [],
      weekday: d.getDay(),
      minuteOfDay: hhmmNow(d),
      requiredLastFireMs: x && x.requiresId ? lastFireOf(x.requiresId) : 0,
    });
    if (!res.allow && res.reason === "expired" && shape.alert.enabled) {
      shape.alert.enabled = false;
      saveDb();
    }
    return res;
  }

  /** Fills {symbol} {price} {level} {tf} {time} {name} {tool} in a message template. */
  function formatAlertTemplate(tpl, vars) {
    return String(tpl || "").replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
  }

  function alertChannels(shape, quiet) {
    const al = shape.alert || {};
    const x = al.x || {};
    let ch = { popup: al.showPopup !== false, sound: al.playSound !== false, telegram: al.telegram !== false, browser: !!al.browserNotif };
    if (x.severity && amCfg().channels[x.severity]) ch = Object.assign({}, amCfg().channels[x.severity]);
    if (quiet) ch = { popup: ch.popup, sound: false, telegram: false, browser: false };
    return ch;
  }

  function alertsMultiAfterFire(shape, price, detail, nowMs, quiet) {
    const al = shape.alert || {};
    const x = al.x || {};
    const vars = { symbol: state.ticker, price, level: detail || "", tf: getCurrentResolution(), time: fmtTime(nowMs / 1000, true), name: al.name || "", tool: trTool(shape.tool) };
    const text = x.template ? formatAlertTemplate(x.template, vars) : `${al.name || state.ticker} ${detail ? "· " + detail : ""}`.trim();
    recordAlertHistory({ ms: nowMs, ticker: state.ticker, shapeId: shape.id, tool: shape.tool, name: al.name || "", price, detail: detail || "", severity: x.severity || "", quiet: !!quiet, text });
    if (x.telegramPhoto && !quiet && typeof telegramTarget === "function" && telegramTarget() && alertChannels(shape, quiet).telegram) {
      runLauncherAction({
        action: "journal",
        clip: journalClip(),
        file_stem: `alert ${fmtTime(nowMs / 1000, true).replace(/:/g, "-")} ${state.ticker}`,
        markdown: "",
        save: false,
        caption: `🔔 ${text}\n${state.ticker} @ ${price}`,
        telegram: telegramTarget(),
      }, 45000);
    }
    return text;
  }

  // ---- Advanced conditions (touch within tolerance, hold above/below N closes) ----
  const holdState = new Map();
  /** Returns true when the add-on handled this alert (the core skips its own check). */
  function alertsMultiEvaluate(s, curPrice, prevClose, hasClosedBar, curTime, lastIdx, now) {
    const x = s.alert && s.alert.x;
    if (!x || !x.cond) return false;
    const bounds = getShapeAlertBoundsAtTime(s, curTime);
    if (!bounds) return true;
    const levels = bounds.type === "levels" ? bounds.levels.map((l) => ({ price: l.price, label: l.label })) : bounds.type === "line" ? [{ price: bounds.price, label: "" }] : [{ price: bounds.min, label: "min" }, { price: bounds.max, label: "max" }];
    if (x.cond === "touch") {
      const tick = tickSizeFor({}, getSymbolSpec());
      const tol = Math.max(1, x.tolTicks || 0) * tick;
      const hit = levels.find((l) => Math.abs(curPrice - l.price) <= tol);
      if (hit) fireShapeAlert(s, curPrice, lastIdx, now, hit.label || "touch");
      return true;
    }
    if ((x.cond === "hold_above" || x.cond === "hold_below") && hasClosedBar && Number.isFinite(prevClose)) {
      const n = Math.max(1, x.holdBars || 2);
      const ok = levels.some((l) => (x.cond === "hold_above" ? prevClose > l.price : prevClose < l.price));
      const c = ok ? (holdState.get(s.id) || 0) + 1 : 0;
      holdState.set(s.id, c);
      if (c === n) fireShapeAlert(s, prevClose, lastIdx - 1, now, `${n} ${tr("amBars")}`);
    }
    return true;
  }

  // ---- Catch-up: alerts of a symbol you left are checked against the bars you missed ----
  let catchUpPending = null;
  function rememberLastBar(tv) {
    try {
      const bars = tv.series.bars();
      const v = bars.valueAt(bars.lastIndex());
      if (v && state.ticker) lastSeenBarTime[state.ticker] = v[0];
    } catch {}
  }
  tickerHooks.push((prev, next) => {
    if (!feat("alertsMulti")) return;
    saveJsonLS(ALERT_SEEN_KEY, lastSeenBarTime);
    catchUpPending = { ticker: next, since: lastSeenBarTime[next] || 0, at: Date.now() };
  });

  /** Pure scan: returns [{ shape, price, time, detail }] for alert crossings in missed bars. */
  function findMissedAlerts(shapes, bars, since) {
    const out = [];
    for (const s of shapes) {
      const al = s.alert;
      if (!al || !al.enabled || !isAlertSupportedTool(s.tool)) continue;
      let prev = null;
      let prevInside = null;
      for (const b of bars) {
        if (b.t <= since) { prev = b.c; continue; }
        if (prev == null) { prev = b.c; continue; }
        const bounds = getShapeAlertBoundsAtTime(s, b.t);
        const res = checkAlertCondition(al.condition, bounds, b.c, prev, prevInside);
        if (bounds && bounds.type === "range" && prevInside === null) prevInside = prev >= bounds.min && prev <= bounds.max;
        if (res.matched) { out.push({ shape: s, price: b.c, time: b.t, detail: res.detail || "" }); break; }
        prevInside = res.inside;
        prev = b.c;
      }
    }
    return out;
  }

  function runCatchUp(tv) {
    if (!catchUpPending || catchUpPending.ticker !== state.ticker) return;
    if (Date.now() - catchUpPending.at < 1500) return; // let the new symbol's bars load
    const since = catchUpPending.since;
    catchUpPending = null;
    const mode = amCfg().catchUp;
    if (!since || mode === "ignore") return;
    let bars = [];
    try {
      const b = tv.series.bars();
      bars = readBars(tv, Math.max(b.firstIndex(), b.lastIndex() - 5000), b.lastIndex() - 1);
    } catch { return; }
    for (const m of findMissedAlerts(getShapes(), bars, since)) {
      const detail = `${tr("amCatchUp")} ${fmtTime(m.time)}${m.detail ? " · " + m.detail : ""}`;
      if (mode === "notify") fireShapeAlert(m.shape, m.price, -1, Date.now(), detail);
      else recordAlertHistory({ ms: Date.now(), ticker: state.ticker, shapeId: m.shape.id, tool: m.shape.tool, name: (m.shape.alert && m.shape.alert.name) || "", price: m.price, detail, severity: "", quiet: true, text: detail });
    }
  }

  frameHooks.push((tv) => {
    if (!feat("alertsMulti") || !tv) return;
    rememberLastBar(tv);
    runCatchUp(tv);
  });
  setInterval(() => { if (feat("alertsMulti")) saveJsonLS(ALERT_SEEN_KEY, lastSeenBarTime); }, 30000);

  // ---- Extra options inside the alert dialog ----
  function renderAlertExtras(body, draft, shape, addField) {
    draft.x = Object.assign({}, draft.x || {});
    const x = draft.x;
    if (amCfg().showNote) {
      body.appendChild(el("div", "font-size:11.5px;color:#f0b90b;margin:8px 0 4px;line-height:1.45;", feat("backgroundPrices") ? tr("amNoteBg") : tr("amNote")));
    }
    body.appendChild(el("div", "font-weight:600;margin:10px 0 4px;color:#e0e3eb;", tr("amAdvanced")));
    addField(tr("amCondition"), (c) => {
      c.appendChild(selectInput([["", tr("amCondDefault")], ["touch", tr("amCondTouch")], ["hold_above", tr("amCondHoldAbove")], ["hold_below", tr("amCondHoldBelow")]], x.cond || "", (v) => { x.cond = v; }));
      c.appendChild(el("span", "color:#787b86;", tr("amTolTicks")));
      c.appendChild(numInput(x.tolTicks ?? 5, (v) => { x.tolTicks = v; }, "1", 56));
      c.appendChild(el("span", "color:#787b86;", tr("amHoldBars")));
      c.appendChild(numInput(x.holdBars ?? 2, (v) => { x.holdBars = v; }, "1", 50));
    });
    addField(tr("amSessions"), (c) => {
      const cur = new Set(x.sessions || []);
      for (const s of activeSessionConfig().sessions) {
        const lb = el("label", "display:inline-flex;align-items:center;gap:3px;margin-right:6px;");
        lb.appendChild(checkInput(cur.has(s.key), (v) => { if (v) cur.add(s.key); else cur.delete(s.key); x.sessions = Array.from(cur); }));
        lb.appendChild(document.createTextNode(s.name));
        c.appendChild(lb);
      }
    });
    addField(tr("amWeekdays"), (c) => {
      const cur = new Set(x.weekdays || []);
      tr("amWeekdayNames").split(",").forEach((nm, i) => {
        const lb = el("label", "display:inline-flex;align-items:center;gap:2px;margin-right:4px;");
        lb.appendChild(checkInput(cur.has(i), (v) => { if (v) cur.add(i); else cur.delete(i); x.weekdays = Array.from(cur).sort(); }));
        lb.appendChild(document.createTextNode(nm));
        c.appendChild(lb);
      });
    });
    addField(tr("amQuiet"), (c) => {
      const mk = (val, set) => { const t = document.createElement("input"); t.type = "time"; t.className = "tvd-input"; t.value = val || ""; t.onchange = () => set(t.value); return t; };
      c.appendChild(mk(x.quietFrom, (v) => { x.quietFrom = v; }));
      c.appendChild(el("span", "color:#787b86;", "→"));
      c.appendChild(mk(x.quietTo, (v) => { x.quietTo = v; }));
    });
    addField(tr("amLimits"), (c) => {
      c.appendChild(el("span", "color:#787b86;", tr("amCooldown")));
      c.appendChild(numInput(x.cooldownMin ?? "", (v) => { x.cooldownMin = v || 0; }, "1", 56));
      c.appendChild(el("span", "color:#787b86;", tr("amMaxDay")));
      c.appendChild(numInput(x.maxPerDay ?? "", (v) => { x.maxPerDay = v || 0; }, "1", 50));
    });
    addField(tr("amExpire"), (c) => {
      const t = document.createElement("input");
      t.type = "datetime-local";
      t.className = "tvd-input";
      if (x.expireAt) { const d = new Date(x.expireAt - new Date().getTimezoneOffset() * 60000); t.value = d.toISOString().slice(0, 16); }
      t.onchange = () => { x.expireAt = t.value ? new Date(t.value).getTime() : 0; };
      c.appendChild(t);
    });
    addField(tr("amChain"), (c) => {
      const opts = [["", "—"]];
      for (const s of getShapes()) if (s.id !== shape.id && s.alert) opts.push([String(s.id), s.alert.name || trTool(s.tool)]);
      c.appendChild(selectInput(opts, x.requiresId ? String(x.requiresId) : "", (v) => {
        const found = getShapes().find((s) => String(s.id) === v);
        x.requiresId = found ? found.id : 0;
      }));
      c.appendChild(el("span", "color:#787b86;", tr("amWithinMin")));
      c.appendChild(numInput(x.requiresWithinMin ?? 60, (v) => { x.requiresWithinMin = v || 60; }, "1", 56));
    });
    addField(tr("amSeverity"), (c) => {
      c.appendChild(selectInput([["", tr("amSevCustom")], ["info", tr("amSevInfo")], ["important", tr("amSevImportant")], ["critical", tr("amSevCritical")]], x.severity || "", (v) => { x.severity = v; }));
    });
    addField(tr("amTemplate"), (c) => {
      c.appendChild(textInput(x.template || "", (v) => { x.template = v; }, 230, "{symbol} {level} @ {price} ({tf}, {time})"));
    });
    addField(tr("amTelegramPhoto"), (c) => {
      c.appendChild(checkInput(x.telegramPhoto, (v) => { x.telegramPhoto = v; }));
    });
  }

  // ---- Watch list + history panel ----
  function alertStatus(ticker, s) {
    const al = s.alert;
    const x = al.x || {};
    if (x.expireAt && Date.now() > x.expireAt) return tr("amStExpired");
    if (!al.enabled) return lastFireOf(s.id) ? tr("amStFired") : tr("amStOff");
    if (ticker === state.ticker) return tr("amStRunning");
    if (feat("backgroundPrices") && featureHooks.bgCovers && featureHooks.bgCovers(ticker)) return tr("amStBackground");
    return tr("amStPaused");
  }

  function renderAlertsPanel(body, api) {
    const rows = [];
    for (const [ticker, list] of Object.entries(state.db || {})) {
      if (!Array.isArray(list)) continue;
      for (const s of list) {
        if (!s || !s.alert) continue;
        const last = lastFireOf(s.id);
        const toggle = checkInput(s.alert.enabled, (v) => { s.alert.enabled = v; saveDb(); api.refresh(); });
        rows.push([ticker, s.alert.name || trTool(s.tool), (s.alert.x && s.alert.x.cond) || s.alert.condition || "", alertStatus(ticker, s), last ? fmtTime(last / 1000, true) : "", toggle]);
      }
    }
    body.appendChild(el("div", "font-size:11.5px;color:#787b86;margin-bottom:6px;", feat("backgroundPrices") ? tr("amNoteBg") : tr("amNote")));
    body.appendChild(rows.length ? table([tr("amColSymbol"), tr("amColName"), tr("amColCond"), tr("amColStatus"), tr("amColLast"), tr("amColOn")], rows) : el("div", "color:#787b86;", tr("amNone")));
    body.appendChild(section(tr("amHistory")));
    const hist = alertHistory.slice(-60).reverse();
    body.appendChild(hist.length ? table([tr("amColTime"), tr("amColSymbol"), tr("amColName"), tr("amColPrice"), tr("amColDetail")], hist.map((h) => [fmtTime(h.ms / 1000, true), h.ticker, h.name, h.price, h.detail + (h.quiet ? " (" + tr("amQuietShort") + ")" : "")])) : el("div", "color:#787b86;", tr("amNoHistory")));
    body.appendChild(el("div", "margin-top:8px;"));
    body.appendChild(btn(tr("exportCsv"), () => {
      downloadText("alert-history.csv", toCsv([["time", "symbol", "name", "tool", "price", "detail", "severity", "quiet"], ...alertHistory.map((h) => [new Date(h.ms).toISOString(), h.ticker, h.name, h.tool, h.price, h.detail, h.severity, h.quiet ? 1 : 0])]), "text/csv");
    }));
    body.appendChild(btn(tr("amClearHistory"), () => { alertHistory = []; saveJsonLS(ALERT_HISTORY_KEY, alertHistory); api.refresh(); }));
    const cfg = amCfg();
    body.appendChild(section(tr("amSettings")));
    body.appendChild(row(tr("amCatchUpMode"), selectInput([["notify", tr("amCatchNotify")], ["log", tr("amCatchLog")], ["ignore", tr("amCatchIgnore")]], cfg.catchUp, (v) => { cfg.catchUp = v; saveFeatCfg(); })));
    body.appendChild(row(tr("amShowNote"), checkInput(cfg.showNote, (v) => { cfg.showNote = v; saveFeatCfg(); })));
    for (const sev of ["info", "important", "critical"]) {
      const ch = cfg.channels[sev];
      const mk = (k) => { const lb = el("label", "display:inline-flex;gap:3px;align-items:center;margin-right:6px;"); lb.appendChild(checkInput(ch[k], (v) => { ch[k] = v; saveFeatCfg(); })); lb.appendChild(document.createTextNode(tr("amCh_" + k))); return lb; };
      body.appendChild(row(tr("amSev" + sev[0].toUpperCase() + sev.slice(1)), mk("popup"), mk("sound"), mk("telegram"), mk("browser")));
    }
  }

  registerFeaturePanel("alertsMulti", "alerts", "amPanelTitle", () => openFloatingPanel("alerts", tr("amPanelTitle"), renderAlertsPanel, { width: 560, live: 3000 }));
