  // ---- Actions executed by the NoLineLimit launcher (Telegram, journal snapshots) ----
  // The overlay calls window.tvDrawAction(json); the launcher does the network / disk work and
  // reports back through window.__nllActionResult({ reqId, ok, message }).

  const pendingActions = new Map();
  let actionSeq = 0;

  window.__nllActionResult = (r) => {
    if (!r || !r.reqId) return;
    const p = pendingActions.get(r.reqId);
    if (!p) return;
    pendingActions.delete(r.reqId);
    clearTimeout(p.timer);
    p.resolve({ ok: !!r.ok, message: String(r.message || "") });
  };

  function launcherActionsAvailable() {
    return typeof window.tvDrawAction === "function";
  }

  function runLauncherAction(payload, timeoutMs = 30000) {
    if (!launcherActionsAvailable()) {
      return Promise.resolve({ ok: false, message: tr("launcherRequired") });
    }
    const reqId = `a${Date.now().toString(36)}${(actionSeq++).toString(36)}`;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        pendingActions.delete(reqId);
        resolve({ ok: false, message: tr("actionTimeout") });
      }, timeoutMs);
      pendingActions.set(reqId, { resolve, timer });
      try {
        window.tvDrawAction(JSON.stringify(Object.assign({ req_id: reqId }, payload)));
      } catch (e) {
        clearTimeout(timer);
        pendingActions.delete(reqId);
        resolve({ ok: false, message: String(e && e.message ? e.message : e) });
      }
    });
  }

  function telegramTarget() {
    const token = String(state.config.telegramToken || "").trim();
    const chat = String(state.config.telegramChatId || "").trim();
    return token && chat ? { token, chat } : null;
  }

  function sendTelegramText(text) {
    const t = telegramTarget();
    if (!t) return Promise.resolve({ ok: false, message: tr("telegramNotSet") });
    return runLauncherAction({ action: "telegram", telegram: t, text });
  }

  // Small status toast (reuses the alert toast styling).
  let noticeWrap = null;
  function showNotice(text, ok = true) {
    if (!noticeWrap) {
      noticeWrap = document.createElement("div");
      noticeWrap.className = "tvd-alert-toast-wrap";
      noticeWrap.style.bottom = "auto";
      noticeWrap.style.top = "64px";
      document.body.appendChild(noticeWrap);
    }
    const card = document.createElement("div");
    card.className = "tvd-alert-toast";
    card.style.borderLeft = `3px solid ${ok ? "#089981" : "#f23645"}`;
    const body = document.createElement("div");
    body.className = "tvd-alert-toast-msg";
    body.textContent = text;
    card.appendChild(body);
    noticeWrap.appendChild(card);
    setTimeout(() => { if (card.parentNode) card.remove(); }, ok ? 5000 : 9000);
  }

  // ---- Trade journal snapshot ----

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  // Picks the Long/Short to describe: the selected one, else the newest one on this chart.
  function journalPositionShape() {
    const shapes = typeof getShapes === "function" ? getShapes() : [];
    const sel = typeof getSelectedShape === "function" ? getSelectedShape() : null;
    if (sel && (sel.tool === "long" || sel.tool === "short")) return sel;
    for (let i = shapes.length - 1; i >= 0; i--) {
      if (shapes[i].tool === "long" || shapes[i].tool === "short") return shapes[i];
    }
    return null;
  }

  function buildJournalNote(now) {
    const symbol = state.ticker || "";
    const res = typeof getCurrentResolution === "function" ? getCurrentResolution() : "";
    const when = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())} ${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
    const lines = [`# ${symbol} ${res}`.trim(), "", `- ${tr("journalTime")}: ${when}`];
    const capLines = [`${symbol} ${res} · ${when}`];
    const pos = journalPositionShape();
    if (pos) {
      const spec = getSymbolSpec();
      const st = computePositionStats(pos, spec);
      if (st) {
        const d = Math.max(0, Math.min(8, Math.round(-Math.log10(st.tick))));
        const side = st.isLong ? "LONG" : "SHORT";
        lines.push(
          `- ${tr("journalSide")}: ${side}`,
          `- Entry: ${st.entry.toFixed(d)}`,
          `- Stop: ${st.stop.toFixed(d)}`,
          `- Target: ${st.target.toFixed(d)}`,
          `- R/R: ${st.rr.toFixed(2)}`,
          `- ${tr("positionSizeLabel")}: ${formatQty(st, spec)}`,
          `- ${tr("riskLabel")}: ${st.lossAtStop.toFixed(2)} · ${tr("rewardLabel")}: ${st.profitAtTarget.toFixed(2)}`,
        );
        capLines.push(`${side} @ ${st.entry.toFixed(d)} · SL ${st.stop.toFixed(d)} · TP ${st.target.toFixed(d)} · R/R ${st.rr.toFixed(2)} · ${formatQty(st, spec)}`);
      }
    }
    lines.push("", `## ${tr("journalNotes")}`, "");
    return { markdown: lines.join("\n"), caption: capLines.join("\n"), when };
  }

  // Chart area to capture, in page CSS pixels (falls back to the whole page).
  function journalClip() {
    const el = document.querySelector(".layout__area--center") || document.querySelector(".chart-container");
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 50 || r.height < 50) return null;
    return { x: Math.max(0, r.left + window.scrollX), y: Math.max(0, r.top + window.scrollY), width: r.width, height: r.height };
  }

  async function takeJournalSnapshot() {
    const now = new Date();
    const note = buildJournalNote(now);
    const stem = `${note.when.replace(/:/g, "-")} ${state.ticker || "chart"} ${typeof getCurrentResolution === "function" ? getCurrentResolution() : ""}`.trim();
    const t = state.config.journalToTelegram ? telegramTarget() : null;
    showNotice(tr("journalSaving"));
    const res = await runLauncherAction({
      action: "journal",
      clip: journalClip(),
      file_stem: stem,
      markdown: note.markdown,
      caption: note.caption,
      telegram: t,
    }, 45000);
    showNotice(res.ok ? `${tr("journalSaved")} ${res.message}` : res.message, res.ok);
    return res;
  }
