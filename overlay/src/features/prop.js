  // ===== Add-on: prop-firm risk guard =====

  const PROP_DEFAULTS = {
    name: "",
    initial: 0, // starting balance
    dailyLossPct: 0, // e.g. 5
    dailyBase: "dayStart", // dayStart | initial
    maxLossPct: 0, // e.g. 10
    ddType: "static", // static | trailing | trailing_lock (trailing stops at the initial balance)
    targetPct: 0,
    maxRiskPct: 0, // per trade, of initial balance
    minDays: 0,
    consistencyPct: 0, // best day must stay under X% of total profit (0 = off)
    resetTz: "America/New_York",
    resetTime: "17:00",
    source: "manual", // manual | journal
    manualBalance: 0,
    manualDayStart: 0,
    startDate: "", // journal mode: count trades from this date
    peak: 0,
    autoCap: true,
    capDailyFrac: 0.5, // at most this share of what is left today
    capTotalFrac: 0.25,
    warnPct: 50, // colour yellow when this much of a limit is used
    dangerPct: 80,
    lockMode: true,
    corner: "tl",
    violations: [],
  };
  function propCfg() {
    return featCfg("propRisk", PROP_DEFAULTS);
  }

  /** Prop "trading day" key, honouring the firm's reset time (e.g. 17:00 New York). */
  function propDayKey(tSec, tz, resetTime) {
    // A 17:00 reset means 17:00 Monday starts the "Tuesday" trading day (forex convention).
    const shift = ((1440 - (hhmmToMin(resetTime) || 0)) % 1440) * 60;
    return tzParts(tSec + shift, tz).date;
  }

  /**
   * Pure status calculation.
   * @param {any} p profile
   * @param {{ balance:number, dayStart:number, peak:number, dayPnls:Record<string,number>, tradingDays:number }} b
   */
  function computePropStatus(p, b) {
    const initial = Number(p.initial) || 0;
    if (!(initial > 0)) return null;
    const out = { balance: b.balance, dayStart: b.dayStart };
    const dBase = p.dailyBase === "initial" ? initial : b.dayStart;
    out.dailyLimit = (Number(p.dailyLossPct) || 0) > 0 ? (dBase * p.dailyLossPct) / 100 : Infinity;
    out.dailyUsed = Math.max(0, b.dayStart - b.balance);
    out.dailyLeft = out.dailyLimit - out.dailyUsed;
    const maxLoss = (Number(p.maxLossPct) || 0) > 0 ? (initial * p.maxLossPct) / 100 : Infinity;
    let floor = initial - maxLoss;
    if (p.ddType === "trailing" || p.ddType === "trailing_lock") {
      floor = Math.max(initial, b.peak) - maxLoss;
      if (p.ddType === "trailing_lock") floor = Math.min(floor, initial);
    }
    out.floor = floor;
    out.totalLeft = b.balance - floor;
    out.totalUsedPct = Number.isFinite(maxLoss) ? Math.max(0, (maxLoss - out.totalLeft) / maxLoss) * 100 : 0;
    out.dailyUsedPct = Number.isFinite(out.dailyLimit) && out.dailyLimit > 0 ? (out.dailyUsed / out.dailyLimit) * 100 : 0;
    const target = (Number(p.targetPct) || 0) > 0 ? (initial * p.targetPct) / 100 : 0;
    out.target = target;
    out.targetProgress = target > 0 ? Math.max(0, (b.balance - initial) / target) * 100 : 0;
    out.tradingDays = b.tradingDays;
    const profits = Object.values(b.dayPnls || {});
    const total = profits.reduce((s, v) => s + v, 0);
    const best = profits.length ? Math.max(...profits) : 0;
    out.bestDayShare = total > 0 ? (best / total) * 100 : 0;
    out.consistencyOk = !(p.consistencyPct > 0) || total <= 0 || out.bestDayShare <= p.consistencyPct;
    out.maxRiskTrade = (Number(p.maxRiskPct) || 0) > 0 ? (initial * p.maxRiskPct) / 100 : Infinity;
    out.locked = out.dailyLeft <= 0 || out.totalLeft <= 0;
    return out;
  }

  /** Largest risk (money) a new trade may take under the profile. */
  function propRiskCap(p, st) {
    if (!st) return Infinity;
    return Math.max(0, Math.min(st.maxRiskTrade, st.dailyLeft * (p.capDailyFrac || 1), st.totalLeft * (p.capTotalFrac || 1)));
  }

  function propBalances() {
    const p = propCfg();
    const initial = Number(p.initial) || 0;
    if (p.source === "manual") {
      const balance = Number(p.manualBalance) || initial;
      const dayStart = Number(p.manualDayStart) || balance;
      if (balance > (p.peak || 0)) { p.peak = balance; saveFeatCfg(); }
      return { balance, dayStart, peak: Math.max(p.peak || 0, balance), dayPnls: {}, tradingDays: 0 };
    }
    const since = p.startDate ? new Date(p.startDate + "T00:00:00").getTime() / 1000 : 0;
    const closed = Object.values(tradeStore).filter((t) => !t.practice && t.exitTime && t.exitTime >= since && CLOSED.has(t.status)).sort((a, b) => a.exitTime - b.exitTime);
    const today = propDayKey(Date.now() / 1000, p.resetTz, p.resetTime);
    let bal = initial, peak = initial, dayStart = initial;
    const dayPnls = {};
    for (const t of closed) {
      const k = propDayKey(t.exitTime, p.resetTz, p.resetTime);
      if (k === today && dayPnls[k] === undefined) dayStart = bal;
      dayPnls[k] = (dayPnls[k] || 0) + (t.pnl || 0);
      bal += t.pnl || 0;
      peak = Math.max(peak, bal);
    }
    if (dayPnls[today] === undefined) dayStart = bal;
    return { balance: bal, dayStart, peak, dayPnls, tradingDays: Object.keys(dayPnls).length };
  }

  function currentPropStatus() {
    return computePropStatus(propCfg(), propBalances());
  }

  // Position sizing hook (Long/Short): risk is capped when the add-on is on.
  featureHooks.capRisk = (riskMoney) => {
    if (!feat("propRisk")) return null;
    const p = propCfg();
    if (!p.autoCap) return null;
    const st = currentPropStatus();
    const cap = propRiskCap(p, st);
    return Number.isFinite(cap) && cap < riskMoney ? cap : null;
  };

  function logViolation(kind) {
    const p = propCfg();
    const day = propDayKey(Date.now() / 1000, p.resetTz, p.resetTime);
    if (p.violations.some((v) => v.day === day && v.kind === kind)) return;
    p.violations.push({ day, kind, at: Date.now() });
    if (p.violations.length > 200) p.violations = p.violations.slice(-200);
    saveFeatCfg();
    showNotice(`${tr("propViolation")}: ${tr("propV_" + kind)}`, false);
  }

  shapeCreatedHooks.push((s) => {
    if (!feat("propRisk") || !s || (s.tool !== "long" && s.tool !== "short")) return;
    const p = propCfg();
    const st = currentPropStatus();
    if (p.lockMode && st && st.locked) showNotice(tr("propLockedNew"), false);
  });

  // ---- Corner widget ----
  let propEl = null;
  function levelColor(usedPct, p) {
    return usedPct >= p.dangerPct ? "#f23645" : usedPct >= p.warnPct ? "#f0b90b" : "#089981";
  }
  function propTick() {
    if (!feat("propRisk")) { if (propEl) { propEl.remove(); propEl = null; } return; }
    const p = propCfg();
    const st = currentPropStatus();
    if (!propEl) {
      propEl = el("div", `position:fixed;z-index:2147482990;pointer-events:none;border-radius:6px;padding:6px 9px;background:rgba(19,23,34,0.88);color:#d1d4dc;font:12px ${UI_FONT_STACK};line-height:1.55;font-variant-numeric:tabular-nums;`);
      document.body.appendChild(propEl);
    }
    const clip = journalClip() || { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
    const s = propEl.style;
    s.left = s.right = s.top = s.bottom = "auto";
    if (p.corner[1] === "l") s.left = `${clip.x + 60}px`; else s.right = `${window.innerWidth - clip.x - clip.width + 70}px`;
    if (p.corner[0] === "t") s.top = `${clip.y + 40}px`; else s.bottom = `${window.innerHeight - clip.y - clip.height + 40}px`;
    if (!st) { propEl.innerHTML = `<b>${escapeHtml(tr("propTitle"))}</b><div style="opacity:.7">${escapeHtml(tr("propSetup"))}</div>`; return; }
    const m = (v) => (Number.isFinite(v) ? v.toFixed(2) : "—");
    const lines = [`<b>${escapeHtml(p.name || tr("propTitle"))}</b>${st.locked && p.lockMode ? ` <b style="color:#f23645">${escapeHtml(tr("propLocked"))}</b>` : ""}`];
    lines.push(`<div><span style="opacity:.7">${escapeHtml(tr("propBalance"))}</span> ${m(st.balance)}</div>`);
    if (Number.isFinite(st.dailyLimit)) lines.push(`<div><span style="opacity:.7">${escapeHtml(tr("propDaily"))}</span> <b style="color:${levelColor(st.dailyUsedPct, p)}">${m(st.dailyLeft)}</b> / ${m(st.dailyLimit)}</div>`);
    if (Number.isFinite(st.floor)) lines.push(`<div><span style="opacity:.7">${escapeHtml(tr("propTotal"))}</span> <b style="color:${levelColor(st.totalUsedPct, p)}">${m(st.totalLeft)}</b> (${escapeHtml(tr("propFloor"))} ${m(st.floor)})</div>`);
    if (st.target > 0) lines.push(`<div><span style="opacity:.7">${escapeHtml(tr("propTarget"))}</span> ${st.targetProgress.toFixed(0)}%</div>`);
    if (p.minDays > 0) lines.push(`<div><span style="opacity:.7">${escapeHtml(tr("propDays"))}</span> ${st.tradingDays}/${p.minDays}</div>`);
    if (p.consistencyPct > 0) lines.push(`<div><span style="opacity:.7">${escapeHtml(tr("propConsistency"))}</span> <b style="color:${st.consistencyOk ? "#089981" : "#f23645"}">${st.bestDayShare.toFixed(0)}%</b> / ${p.consistencyPct}%</div>`);
    if (p.autoCap) { const cap = propRiskCap(p, st); lines.push(`<div><span style="opacity:.7">${escapeHtml(tr("propMaxRisk"))}</span> ${m(cap)}</div>`); }
    propEl.innerHTML = lines.join("");
    if (st.dailyLeft <= 0) logViolation("daily");
    if (st.totalLeft <= 0) logViolation("total");
    if (!st.consistencyOk) logViolation("consistency");
  }
  setInterval(() => { try { propTick(); } catch {} }, 1000);

  function renderPropPanel(body, api) {
    const p = propCfg();
    const set = (k) => (v) => { p[k] = v; saveFeatCfg(); propTick(); };
    body.appendChild(row(tr("propName"), textInput(p.name, set("name"), 180, "FTMO 100k")));
    body.appendChild(row(tr("propInitial"), numInput(p.initial || "", set("initial"), "any", 110)));
    body.appendChild(row(tr("propDailyPct"), numInput(p.dailyLossPct || "", set("dailyLossPct"), "0.1", 60), el("span", "", "%"), selectInput([["dayStart", tr("propBaseDay")], ["initial", tr("propBaseInitial")]], p.dailyBase, set("dailyBase"))));
    body.appendChild(row(tr("propMaxPct"), numInput(p.maxLossPct || "", set("maxLossPct"), "0.1", 60), el("span", "", "%"), selectInput([["static", tr("propDdStatic")], ["trailing", tr("propDdTrailing")], ["trailing_lock", tr("propDdTrailLock")]], p.ddType, set("ddType"))));
    body.appendChild(row(tr("propTargetPct"), numInput(p.targetPct || "", set("targetPct"), "0.1", 60), el("span", "", "%")));
    body.appendChild(row(tr("propMaxRiskPct"), numInput(p.maxRiskPct || "", set("maxRiskPct"), "0.1", 60), el("span", "", "%")));
    body.appendChild(row(tr("propMinDays"), numInput(p.minDays || "", set("minDays"), "1", 60), el("span", "color:#787b86;", tr("propConsistencyPct")), numInput(p.consistencyPct || "", set("consistencyPct"), "1", 60), el("span", "", "%")));
    body.appendChild(row(tr("propReset"), selectInput(SESSION_TIMEZONES.map((z) => [z, z]), p.resetTz, set("resetTz")), textInput(p.resetTime, set("resetTime"), 60, "17:00")));
    body.appendChild(section(tr("propBalanceSrc")));
    body.appendChild(row(tr("propSource"), selectInput([["manual", tr("propSrcManual")], ["journal", tr("propSrcJournal")]], p.source, (v) => { set("source")(v); api.refresh(); })));
    if (p.source === "manual") {
      body.appendChild(row(tr("propBalance"), numInput(p.manualBalance || "", set("manualBalance"), "any", 110)));
      body.appendChild(row(tr("propDayStartBal"), numInput(p.manualDayStart || "", set("manualDayStart"), "any", 110)));
      body.appendChild(row(tr("propPeak"), numInput(p.peak || "", set("peak"), "any", 110)));
    } else {
      const d = document.createElement("input"); d.type = "date"; d.className = "tvd-input"; d.value = p.startDate; d.onchange = () => set("startDate")(d.value);
      body.appendChild(row(tr("propStartDate"), d));
      body.appendChild(el("div", "font-size:11.5px;color:#787b86;", tr("propJournalNote")));
    }
    body.appendChild(section(tr("propGuard")));
    body.appendChild(row(tr("propAutoCap"), checkInput(p.autoCap, set("autoCap")), el("span", "color:#787b86;", tr("propCapDaily")), numInput(p.capDailyFrac, set("capDailyFrac"), "0.05", 56), el("span", "color:#787b86;", tr("propCapTotal")), numInput(p.capTotalFrac, set("capTotalFrac"), "0.05", 56)));
    body.appendChild(row(tr("propColors"), numInput(p.warnPct, set("warnPct"), "1", 50), el("span", "", "% / "), numInput(p.dangerPct, set("dangerPct"), "1", 50), el("span", "", "%")));
    body.appendChild(row(tr("propLockMode"), checkInput(p.lockMode, set("lockMode"))));
    body.appendChild(row(tr("cdCorner"), selectInput([["tl", "↖"], ["tr", "↗"], ["bl", "↙"], ["br", "↘"]], p.corner, set("corner"))));
    body.appendChild(section(tr("propViolations")));
    body.appendChild(p.violations.length ? table([tr("amColTime"), ""], p.violations.slice(-30).reverse().map((v) => [v.day, tr("propV_" + v.kind)])) : el("div", "color:#787b86;", "—"));
    if (p.violations.length) body.appendChild(btn(tr("amClearHistory"), () => { p.violations = []; saveFeatCfg(); api.refresh(); }));
  }

  registerFeaturePanel("propRisk", "prop", "propTitle", () => openFloatingPanel("prop", tr("propTitle"), renderPropPanel, { width: 470 }));
