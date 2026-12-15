  // ===== Add-on: countdown clocks (candle close, sessions/killzones, world clocks) =====

  const CD_DEFAULTS = {
    showCurrent: true,
    otherTfs: "15,60,240", // comma list of TradingView resolutions
    showSession: true,
    worldClocks: "", // e.g. "New York=America/New_York,London=Europe/London"
    corner: "br", // tl | tr | bl | br
    offsetX: 70,
    offsetY: 34,
    fontSize: 12,
    color: "#d1d4dc",
    bg: "rgba(19,23,34,0.82)",
    warnColor: "#f23645",
    warnSec: 30,
    preAlertCandleSec: 0, // beep N seconds before the current candle closes (0 = off)
    preAlertSessionMin: 0, // notice N minutes before a session/killzone opens (0 = off)
    preAlertSound: "chime",
    intradayOnly: false,
    showSeconds: true,
    dayCloseTz: "UTC",
    dayCloseTime: "00:00",
  };
  function cdCfg() {
    return featCfg("countdown", CD_DEFAULTS);
  }

  /**
   * Next candle close (ms) for a resolution measured in minutes.
   * Intraday bars are aligned to the day-close time in dayCloseTz (TradingView aligns intraday
   * bars to the session start); daily bars close at that time; weekly bars at that time on Monday→ next week.
   */
  function nextCloseMs(nowMs, resMin, opts) {
    if (!(resMin > 0)) return null;
    const o = opts || {};
    const tz = o.dayCloseTz || "UTC";
    const anchor = hhmmToMin(o.dayCloseTime || "00:00") || 0;
    const p = tzParts(nowMs / 1000, tz);
    const curSec = p.minutes * 60 + new Date(nowMs).getUTCSeconds();
    let sinceAnchor = curSec - anchor * 60;
    if (sinceAnchor < 0) sinceAnchor += 86400;
    const periodSec = Math.round(resMin * 60);
    if (resMin < 1440) {
      const left = periodSec - (sinceAnchor % periodSec);
      const toAnchor = 86400 - sinceAnchor; // a bar never runs past the day close
      return nowMs + Math.min(left, toAnchor) * 1000;
    }
    if (resMin === 1440) return nowMs + (86400 - sinceAnchor) * 1000;
    if (resMin === 10080) {
      const dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(String(p.weekday).slice(0, 3));
      // Days until the next Monday anchor (weekly bar closes when the new week opens).
      let days = (8 - (dow < 0 ? 1 : dow)) % 7;
      if (sinceAnchor >= 0 && days === 0) days = 7;
      return nowMs + ((days - 1) * 86400 + (86400 - sinceAnchor)) * 1000;
    }
    return null;
  }

  /**
   * Current and next session from a session list. Returns { current:{s, endsMs}|null, next:{s, startsMs}|null }.
   */
  function sessionClock(nowMs, sessions, tz) {
    const { minutes } = tzParts(nowMs / 1000, tz);
    const sec = new Date(nowMs).getUTCSeconds();
    let current = null;
    let next = null;
    for (const s of sessions || []) {
      if (!s || s.on === false) continue;
      const a = hhmmToMin(s.start), b = hhmmToMin(s.end);
      if (a == null || b == null || a === b) continue;
      const inside = a < b ? minutes >= a && minutes < b : minutes >= a || minutes < b;
      if (inside) {
        let left = b - minutes;
        if (left <= 0) left += 1440;
        const endsMs = nowMs + (left * 60 - sec) * 1000;
        if (!current || endsMs < current.endsMs) current = { s, endsMs };
      }
      let until = a - minutes;
      if (until <= 0) until += 1440;
      const startsMs = nowMs + (until * 60 - sec) * 1000;
      if (!next || startsMs < next.startsMs) next = { s, startsMs };
    }
    return { current, next };
  }

  function fmtLeft(ms, withSec) {
    const t = Math.max(0, Math.round(ms / 1000));
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    const p = (n) => String(n).padStart(2, "0");
    if (!withSec) return h ? `${h}:${p(m)}` : `${m}m`;
    return h ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
  }

  function tfLabel(res) {
    const m = resolutionMinutes(res);
    if (m >= 10080) return "1W";
    if (m >= 1440) return `${m / 1440}D`;
    if (m >= 60) return `${m / 60}h`;
    return `${m}m`;
  }

  let cdEl = null;
  const cdFired = new Set();

  function cdPosition() {
    const c = cdCfg();
    const clip = journalClip() || { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
    const s = cdEl.style;
    s.left = s.right = s.top = s.bottom = "auto";
    if (c.corner[1] === "l") s.left = `${clip.x + c.offsetX}px`;
    else s.right = `${Math.max(0, window.innerWidth - (clip.x + clip.width) + c.offsetX)}px`;
    if (c.corner[0] === "t") s.top = `${clip.y + c.offsetY}px`;
    else s.bottom = `${Math.max(0, window.innerHeight - (clip.y + clip.height) + c.offsetY)}px`;
  }

  function cdTick() {
    if (!feat("countdown")) {
      if (cdEl) { cdEl.remove(); cdEl = null; }
      return;
    }
    const c = cdCfg();
    const now = Date.now();
    const res = getCurrentResolution();
    const resMin = resolutionMinutes(res);
    if (c.intradayOnly && !(resMin > 0 && resMin < 1440)) {
      if (cdEl) cdEl.style.display = "none";
      return;
    }
    if (!cdEl) {
      cdEl = el("div", `position:fixed;z-index:2147482990;pointer-events:none;border-radius:6px;padding:5px 8px;font-variant-numeric:tabular-nums;line-height:1.5;font-family:${UI_FONT_STACK};`);
      document.body.appendChild(cdEl);
    }
    cdEl.style.display = "block";
    cdEl.style.background = c.bg;
    cdEl.style.color = c.color;
    cdEl.style.fontSize = `${c.fontSize}px`;
    cdPosition();
    const lines = [];
    const line = (label, ms, warnable) => {
      const left = ms - now;
      const warn = warnable && c.warnSec > 0 && left <= c.warnSec * 1000;
      lines.push(`<div><span style="opacity:.7">${escapeHtml(label)}</span> <b style="color:${warn ? c.warnColor : "inherit"}">${fmtLeft(left, c.showSeconds)}</b></div>`);
    };
    const opts = { dayCloseTz: c.dayCloseTz, dayCloseTime: c.dayCloseTime };
    if (c.showCurrent && resMin > 0) {
      const ms = nextCloseMs(now, resMin, opts);
      if (ms) {
        line(`${tr("cdCandle")} ${tfLabel(res)}`, ms, true);
        if (c.preAlertCandleSec > 0) {
          const key = `c${ms}`;
          if (ms - now <= c.preAlertCandleSec * 1000 && !cdFired.has(key)) {
            cdFired.add(key);
            playAlertSound(c.preAlertSound);
          }
        }
      }
    }
    for (const r of String(c.otherTfs || "").split(",").map((x) => x.trim()).filter(Boolean)) {
      const m = resolutionMinutes(r);
      if (!(m > 0) || m === resMin) continue;
      const ms = nextCloseMs(now, m, opts);
      if (ms) line(tfLabel(r), ms, false);
    }
    if (c.showSession) {
      const sc = activeSessionConfig();
      const { current, next } = sessionClock(now, sc.sessions, sc.tz);
      if (current) line(`${current.s.name} ${tr("cdEnds")}`, current.endsMs, false);
      if (next) {
        line(`${next.s.name} ${tr("cdStarts")}`, next.startsMs, false);
        if (c.preAlertSessionMin > 0) {
          const key = `s${next.s.key}${Math.round(next.startsMs / 60000)}`;
          if (next.startsMs - now <= c.preAlertSessionMin * 60000 && !cdFired.has(key)) {
            cdFired.add(key);
            playAlertSound(c.preAlertSound);
            showNotice(`${next.s.name} ${tr("cdStarts")} ${fmtLeft(next.startsMs - now, false)}`);
          }
        }
      }
    }
    for (const part of String(c.worldClocks || "").split(",").map((x) => x.trim()).filter(Boolean)) {
      const [name, tz] = part.includes("=") ? part.split("=") : [part.split("/").pop(), part];
      try {
        const t = new Intl.DateTimeFormat("en-GB", { timeZone: tz.trim(), hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(now));
        lines.push(`<div><span style="opacity:.7">${escapeHtml(name.trim())}</span> <b>${t}</b></div>`);
      } catch {}
    }
    if (cdFired.size > 200) cdFired.clear();
    cdEl.innerHTML = lines.join("") || "";
    cdEl.style.display = lines.length ? "block" : "none";
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  setInterval(() => { try { cdTick(); } catch {} }, 500);

  function renderCountdownPanel(body) {
    const c = cdCfg();
    const set = (k) => (v) => { c[k] = v; saveFeatCfg(); cdTick(); };
    body.appendChild(row(tr("cdShowCurrent"), checkInput(c.showCurrent, set("showCurrent"))));
    body.appendChild(row(tr("cdOtherTfs"), textInput(c.otherTfs, set("otherTfs"), 160, "15,60,240,1D")));
    body.appendChild(row(tr("cdShowSession"), checkInput(c.showSession, set("showSession"))));
    body.appendChild(row(tr("cdWorld"), textInput(c.worldClocks, set("worldClocks"), 260, "NY=America/New_York,LDN=Europe/London")));
    body.appendChild(row(tr("cdDayClose"), selectInput(SESSION_TIMEZONES.map((z) => [z, z]), c.dayCloseTz, set("dayCloseTz")), textInput(c.dayCloseTime, set("dayCloseTime"), 60, "00:00")));
    body.appendChild(section(tr("cdLook")));
    body.appendChild(row(tr("cdCorner"), selectInput([["tl", "↖"], ["tr", "↗"], ["bl", "↙"], ["br", "↘"]], c.corner, set("corner")), numInput(c.offsetX, set("offsetX"), "1", 56), numInput(c.offsetY, set("offsetY"), "1", 56)));
    body.appendChild(row(tr("cdFont"), numInput(c.fontSize, set("fontSize"), "1", 56), checkInput(c.showSeconds, set("showSeconds")), el("span", "", tr("cdSeconds"))));
    const color = (k) => { const i = document.createElement("input"); i.type = "color"; i.value = /^#/.test(c[k]) ? c[k] : "#131722"; i.onchange = () => set(k)(i.value); return i; };
    body.appendChild(row(tr("cdColors"), color("color"), color("warnColor"), textInput(c.bg, set("bg"), 150)));
    body.appendChild(row(tr("cdIntradayOnly"), checkInput(c.intradayOnly, set("intradayOnly"))));
    body.appendChild(section(tr("cdWarn")));
    body.appendChild(row(tr("cdWarnSec"), numInput(c.warnSec, set("warnSec"), "1", 60)));
    body.appendChild(row(tr("cdPreCandle"), numInput(c.preAlertCandleSec, set("preAlertCandleSec"), "1", 60)));
    body.appendChild(row(tr("cdPreSession"), numInput(c.preAlertSessionMin, set("preAlertSessionMin"), "1", 60)));
    body.appendChild(row(tr("cdSound"), selectInput([["beep", "beep"], ["chime", "chime"], ["ding", "ding"], ["silent", "—"]], c.preAlertSound, set("preAlertSound"))));
  }
  registerFeaturePanel("countdown", "countdown", "cdPanelTitle", () => openFloatingPanel("countdown", tr("cdPanelTitle"), renderCountdownPanel, { width: 430 }));
