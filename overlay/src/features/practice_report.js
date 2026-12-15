  // ===== Add-ons: replay practice, daily Telegram report =====

  // ---------- Replay practice ----------
  const RP_DEFAULTS = { autoFlag: true, hideUntilClosed: false };
  function rpCfg() {
    return featCfg("replayPractice", RP_DEFAULTS);
  }
  let practiceSession = 0;
  let replayWasActive = false;

  frameHooks.push(() => {
    const active = !!(state.replay && state.replay.active);
    if (active && !replayWasActive) practiceSession = Date.now();
    replayWasActive = active;
  });

  shapeCreatedHooks.push((s) => {
    if (!feat("replayPractice") || !rpCfg().autoFlag || !s || (s.tool !== "long" && s.tool !== "short")) return;
    if (!state.replay || !state.replay.active || state.replay.cutTime == null) return;
    s.jx = Object.assign({}, s.jx, { practice: true, practiceSession: practiceSession || Date.now() });
  });

  // While replaying, practice trades only see candles up to the replay cut (no peeking).
  featureHooks.practiceCut = (s) => {
    if (!s.jx || !s.jx.practice) return null;
    if (state.replay && state.replay.active && state.replay.cutTime != null) return state.replay.cutTime;
    return null;
  };

  function renderPracticePanel(body, api) {
    const c = rpCfg();
    body.appendChild(row(tr("rpAutoFlag"), checkInput(c.autoFlag, (v) => { c.autoFlag = v; saveFeatCfg(); })));
    body.appendChild(row(tr("rpHide"), checkInput(c.hideUntilClosed, (v) => { c.hideUntilClosed = v; saveFeatCfg(); api.refresh(); })));
    const active = !!(state.replay && state.replay.active);
    body.appendChild(el("div", `margin:6px 0;color:${active ? "#089981" : "#787b86"};`, active ? tr("rpActive") : tr("rpInactive")));
    const ids = new Set();
    for (const s of getShapes()) if (s.jx && s.jx.practice && (!practiceSession || s.jx.practiceSession === practiceSession)) ids.add(String(s.id));
    const trades = Object.values(tradeStore).filter((t) => ids.has(String(t.id)));
    const shown = c.hideUntilClosed ? trades.filter((t) => CLOSED.has(t.status)) : trades;
    const st = computeJournalStats(trades);
    body.appendChild(section(tr("rpSession")));
    body.appendChild(el("div", "", `${tr("jrTrades")}: ${st.count} · ${tr("jrWin")}: ${(st.winRate * 100).toFixed(0)}% · ${tr("jrTotal")}: ${fmtR(st.totalR)} · ${tr("jrOpen")}: ${st.open}`));
    const rows = shown.sort((a, b) => a.entryTime - b.entryTime).map((t) => [fmtTime(t.entryTime, true), t.side, tr("jrSt_" + t.status), fmtR(t.r)]);
    body.appendChild(rows.length ? table([tr("amColTime"), "", tr("amColStatus"), "R"], rows) : el("div", "color:#787b86;margin-top:6px;", tr("rpEmpty")));
    body.appendChild(el("div", "margin-top:8px;"));
    body.appendChild(btn(tr("rpClear"), () => {
      pushHistory();
      const list = getShapes();
      for (let i = list.length - 1; i >= 0; i--) if (list[i].jx && list[i].jx.practice) list.splice(i, 1);
      saveDb();
      api.refresh();
    }));
    body.appendChild(el("div", "font-size:11.5px;color:#787b86;margin-top:8px;", tr("rpNote")));
  }
  registerFeaturePanel("replayPractice", "practice", "rpTitle", () => openFloatingPanel("practice", tr("rpTitle"), renderPracticePanel, { width: 440, live: 1500 }));

  // ---------- Daily Telegram report ----------
  const DR_DEFAULTS = { time: "21:00", weekdaysOnly: true, journal: true, prop: true, alerts: true, open: true, sessions: true, screenshot: false, lastSent: "" };
  function drCfg() {
    return featCfg("dailyReport", DR_DEFAULTS);
  }

  function buildDailyReport(now) {
    const c = drCfg();
    const d = new Date(now);
    const lines = [`🗓 ${tr("drTitle")} ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`];
    const dayStart = new Date(d); dayStart.setHours(0, 0, 0, 0);
    const since = dayStart.getTime() / 1000;
    if (c.journal) {
      const today = Object.values(tradeStore).filter((t) => !t.practice && (t.exitTime || 0) >= since);
      const s = computeJournalStats(today);
      lines.push("", `📒 ${tr("jrTrades")}: ${s.count} · W ${s.wins} / L ${s.losses} · ${fmtR(s.totalR)} · ${s.totalPnl.toFixed(2)}`);
    }
    if (c.open) {
      const { totals } = buildTradeBoard(state.db, tradeStore, "active");
      lines.push(`📌 ${tr("jrOpen")}: ${totals.open} · ${tr("jrPending")}: ${totals.pending} · ${tr("tbOpenRisk")}: ${totals.openRisk.toFixed(2)}`);
    }
    if (c.prop && feat("propRisk")) {
      const st = currentPropStatus();
      if (st) lines.push(`🛡 ${tr("propBalance")}: ${st.balance.toFixed(2)} · ${tr("propDaily")}: ${Number.isFinite(st.dailyLeft) ? st.dailyLeft.toFixed(2) : "—"} · ${tr("propTotal")}: ${Number.isFinite(st.totalLeft) ? st.totalLeft.toFixed(2) : "—"}${st.target > 0 ? ` · ${tr("propTarget")} ${st.targetProgress.toFixed(0)}%` : ""}`);
    }
    if (c.alerts) {
      const fired = alertHistory.filter((h) => h.ms >= dayStart.getTime());
      lines.push(`🔔 ${tr("drAlerts")}: ${fired.length}`);
      for (const h of fired.slice(-5)) lines.push(`  · ${fmtTime(h.ms / 1000)} ${h.ticker} ${h.name || h.tool} @ ${h.price}`);
    }
    if (c.sessions) {
      const sc = activeSessionConfig();
      const tomorrow = sessionClock(now, sc.sessions, sc.tz);
      if (tomorrow.next) lines.push(`⏰ ${tr("drNextSession")}: ${tomorrow.next.s.name} ${tr("cdStarts")} ${fmtLeft(tomorrow.next.startsMs - now, false)}`);
    }
    return lines.join("\n");
  }

  function sendDailyReport() {
    const text = buildDailyReport(Date.now());
    if (drCfg().screenshot && typeof telegramTarget === "function" && telegramTarget()) {
      return runLauncherAction({ action: "journal", clip: journalClip(), file_stem: "daily", markdown: "", save: false, caption: text, telegram: telegramTarget() }, 45000);
    }
    return sendTelegramText(text);
  }

  setInterval(() => {
    if (!feat("dailyReport")) return;
    const c = drCfg();
    const d = new Date();
    if (c.weekdaysOnly && (d.getDay() === 0 || d.getDay() === 6)) return;
    const stamp = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    if (c.lastSent === stamp) return;
    if (d.getHours() * 60 + d.getMinutes() < (hhmmToMin(c.time) ?? 1260)) return;
    c.lastSent = stamp;
    saveFeatCfg();
    sendDailyReport();
  }, 60000);

  function renderDailyPanel(body) {
    const c = drCfg();
    const set = (k) => (v) => { c[k] = v; saveFeatCfg(); };
    body.appendChild(row(tr("drTime"), textInput(c.time, set("time"), 60, "21:00"), checkInput(c.weekdaysOnly, set("weekdaysOnly")), el("span", "", tr("drWeekdays"))));
    for (const k of ["journal", "open", "prop", "alerts", "sessions", "screenshot"]) body.appendChild(row(tr("dr_" + k), checkInput(c[k], set(k))));
    const pre = el("pre", "white-space:pre-wrap;background:#131722;border-radius:6px;padding:8px;font-size:11.5px;margin-top:8px;", buildDailyReport(Date.now()));
    body.appendChild(section(tr("drPreview")));
    body.appendChild(pre);
    body.appendChild(btn(tr("drSendNow"), () => sendDailyReport().then((r) => showNotice(r.ok ? tr("jrSent") : r.message, r.ok)), true));
    if (!telegramTarget()) body.appendChild(el("div", "color:#f0b90b;font-size:11.5px;margin-top:6px;", tr("telegramNotSet")));
  }
  registerFeaturePanel("dailyReport", "daily", "drPanelTitle", () => openFloatingPanel("daily", tr("drPanelTitle"), renderDailyPanel, { width: 440 }));
