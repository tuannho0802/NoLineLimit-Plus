  // ===== Beta add-ons (experimental) =====
  // Ideas taken from similar tools:
  //  - Pre-trade checklist: TradeDesk (risk calculator & journal extension) saves a checklist with
  //    every journal entry and compares trades that followed it with trades that did not.
  //  - Timeframe colours: TradingviewPlus "Auto Timeframe Colors" colours new drawings by the
  //    chart's timeframe, so a 4h level never looks like a 5m one.
  //  - Quick style keys + copy price: TradingviewPlus (line style / width keybinds) and
  //    TV Enhance (copy the price under the cursor to the clipboard).
  // Every Beta add-on is OFF unless switched on in the launcher's "Beta" group.

  // ---------- Strings (kept here so the Beta code stays in one file) ----------
  Object.assign(I18N.en, {
    betaTag: "Beta",
    ckTitle: "Pre-trade checklist (Beta)",
    ckThisTrade: "This trade",
    ckNoTrade: "Select a Long/Short drawing to tick its checklist.",
    ckAllDone: "Tick all",
    ckItems: "Checklist items",
    ckRequired: "required",
    ckAddItem: "Add item",
    ckItem: "Item",
    ckMinPct: "Complete when ≥ % ticked",
    ckPrompt: "Open the checklist after each new Long/Short",
    ckBadge: "Show score badge on the chart",
    ckResults: "Results (closed trades)",
    ckResultsNote: "Results come from Trade journal statistics. Turn it on in the launcher to fill this table. Trades are tagged checklist-ok / checklist-miss so the journal can group by them too.",
    ckFollowed: "Checklist complete",
    ckSkipped: "Checklist incomplete",
    ckNone: "No checklist",
    ckColGroup: "Group",
    ckColTrades: "Trades",
    ckColWin: "Win rate",
    ckColAvgR: "Avg R",
    ckScore: "Score",
    ckMissingReq: "Required item not ticked",
    ckComplete: "Complete",
    ckIncomplete: "Incomplete",
    ckDefaults: "HTF trend agrees|Price at a key level (S/R, FVG, OB)|Entry trigger confirmed|Stop beyond structure|R:R at least 2|No high-impact news in the next 30 min",
    tcTitle: "Timeframe colours (Beta)",
    tcNote: "New drawings take the colour of the chart's timeframe. Existing drawings are not changed. Rules are checked top to bottom; 'up to' 0 means any timeframe.",
    tcUpTo: "Up to (minutes)",
    tcColor: "Colour",
    tcAlsoFill: "Also set the fill colour",
    tcSkip: "Skip these tools",
    tcNow: "Current timeframe",
    tcAddRule: "Add rule",
    tcApplySel: "Recolour selected",
    tcReset: "Reset rules",
    qkTitle: "Quick style keys (Beta)",
    qkStyle: "Cycle line style of selected",
    qkWidthUp: "Line width + (selected)",
    qkWidthDown: "Line width − (selected)",
    qkCopy: "Copy price under cursor",
    qkNote: "Click a key box and press the new keys (Backspace clears). These keys also show in the Shortcut cheat sheet with its conflict check.",
    qkCopied: "Copied",
    qkNoPrice: "Move the mouse over the chart first",
    qkSelectFirst: "Select a drawing first",
  });
  Object.assign(I18N.vi, {
    betaTag: "Beta",
    ckTitle: "Checklist trước lệnh (Beta)",
    ckThisTrade: "Lệnh này",
    ckNoTrade: "Chọn một hình Long/Short để tick checklist của nó.",
    ckAllDone: "Tick hết",
    ckItems: "Các mục checklist",
    ckRequired: "bắt buộc",
    ckAddItem: "Thêm mục",
    ckItem: "Mục",
    ckMinPct: "Đạt khi tick ≥ %",
    ckPrompt: "Mở checklist sau mỗi Long/Short mới",
    ckBadge: "Hiện điểm checklist trên chart",
    ckResults: "Kết quả (lệnh đã đóng)",
    ckResultsNote: "Kết quả lấy từ Thống kê nhật ký lệnh. Bật tính năng đó trong launcher để có số liệu. Lệnh được gắn tag checklist-ok / checklist-miss nên nhật ký cũng nhóm theo được.",
    ckFollowed: "Đủ checklist",
    ckSkipped: "Thiếu checklist",
    ckNone: "Không có checklist",
    ckColGroup: "Nhóm",
    ckColTrades: "Số lệnh",
    ckColWin: "Tỉ lệ thắng",
    ckColAvgR: "R trung bình",
    ckScore: "Điểm",
    ckMissingReq: "Chưa tick mục bắt buộc",
    ckComplete: "Đủ",
    ckIncomplete: "Chưa đủ",
    ckDefaults: "Xu hướng khung lớn ủng hộ|Giá ở vùng quan trọng (S/R, FVG, OB)|Đã có tín hiệu vào lệnh|Stop nằm ngoài cấu trúc|R:R tối thiểu 2|Không có tin mạnh trong 30 phút tới",
    tcTitle: "Màu theo khung thời gian (Beta)",
    tcNote: "Hình vẽ mới lấy màu theo khung thời gian của chart. Hình cũ không đổi. Quy tắc xét từ trên xuống; 'tới' bằng 0 nghĩa là mọi khung.",
    tcUpTo: "Tới (phút)",
    tcColor: "Màu",
    tcAlsoFill: "Đổi cả màu nền",
    tcSkip: "Bỏ qua các công cụ",
    tcNow: "Khung hiện tại",
    tcAddRule: "Thêm quy tắc",
    tcApplySel: "Tô lại hình đang chọn",
    tcReset: "Đặt lại quy tắc",
    qkTitle: "Phím tắt kiểu nét (Beta)",
    qkStyle: "Đổi kiểu nét hình đang chọn",
    qkWidthUp: "Tăng độ dày (hình đang chọn)",
    qkWidthDown: "Giảm độ dày (hình đang chọn)",
    qkCopy: "Copy giá tại con trỏ",
    qkNote: "Bấm vào ô phím rồi nhấn tổ hợp mới (Backspace để xóa). Các phím này cũng hiện trong Bảng phím tắt, có kiểm tra trùng.",
    qkCopied: "Đã copy",
    qkNoPrice: "Hãy rê chuột lên chart trước",
    qkSelectFirst: "Hãy chọn một hình vẽ trước",
  });

  // ---------- Pure helpers (unit-tested in test/unit/beta.test.cjs) ----------

  /** Score of one trade's checklist. checks/req are arrays aligned with items. */
  function checklistScore(items, checks, req, minPct) {
    const total = Array.isArray(items) ? items.length : 0;
    let done = 0;
    let requiredMissing = 0;
    for (let i = 0; i < total; i++) {
      const on = !!(checks && checks[i]);
      if (on) done++;
      else if (req && req[i]) requiredMissing++;
    }
    const pct = total ? (done / total) * 100 : 0;
    const need = Number.isFinite(Number(minPct)) ? Number(minPct) : 100;
    return { done, total, pct, requiredMissing, ok: total > 0 && requiredMissing === 0 && pct + 1e-9 >= need };
  }

  /** Journal tags with the checklist tag swapped for the current result. */
  function checklistTags(tags, score) {
    const out = (Array.isArray(tags) ? tags : []).filter((t) => t !== "checklist-ok" && t !== "checklist-miss");
    if (score && score.total > 0) out.push(score.ok ? "checklist-ok" : "checklist-miss");
    return out;
  }

  /** Win rate and average R of closed trades, split by checklist tag. */
  function checklistStats(trades) {
    const groups = { ok: { n: 0, wins: 0, r: 0 }, miss: { n: 0, wins: 0, r: 0 }, none: { n: 0, wins: 0, r: 0 } };
    for (const t of trades || []) {
      if (!t || t.practice) continue;
      if (t.status !== "win" && t.status !== "loss" && t.status !== "be" && t.status !== "partial") continue;
      const tags = t.tags || [];
      const g = tags.includes("checklist-ok") ? groups.ok : tags.includes("checklist-miss") ? groups.miss : groups.none;
      g.n++;
      if (t.status === "win" || (t.status === "partial" && Number(t.r) > 0)) g.wins++;
      g.r += Number(t.r) || 0;
    }
    for (const g of Object.values(groups)) {
      g.winRate = g.n ? g.wins / g.n : null;
      g.avgR = g.n ? g.r / g.n : null;
    }
    return groups;
  }

  const TC_DEFAULT_RULES = [
    { upTo: 5, color: "#787b86" },
    { upTo: 15, color: "#2962ff" },
    { upTo: 60, color: "#089981" },
    { upTo: 240, color: "#ff9800" },
    { upTo: 1440, color: "#f23645" },
    { upTo: 0, color: "#9c27b0" },
  ];

  /** Colour for a timeframe given in minutes: the first rule whose 'upTo' covers it (0 = any). */
  function tfColorFor(resMin, rules) {
    if (!(resMin > 0)) return null;
    for (const r of rules || []) {
      if (!r || !r.color) continue;
      const up = Number(r.upTo) || 0;
      if (up <= 0 || resMin <= up) return r.color;
    }
    return null;
  }

  function parseToolList(s) {
    return String(s || "").split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
  }

  const LINE_STYLES = ["solid", "dash", "dot"];
  function nextLineStyle(cur) {
    const i = LINE_STYLES.indexOf(cur || "solid");
    return LINE_STYLES[(i + 1) % LINE_STYLES.length];
  }
  function stepLineWidth(cur, delta) {
    const w = Math.round(Number(cur) || 2) + delta;
    return Math.max(1, Math.min(4, w));
  }

  /** Price as text with as many decimals as the symbol's tick size. */
  function fmtPriceByTick(price, tick) {
    if (!Number.isFinite(price)) return "";
    let dec = 2;
    if (tick > 0) {
      const s = String(tick);
      if (/e-/i.test(s)) dec = Number(s.split(/e-/i)[1]) || 2;
      else dec = s.includes(".") ? s.split(".")[1].length : 0;
      const snapped = Math.round(price / tick) * tick;
      return snapped.toFixed(Math.min(10, dec));
    }
    return price.toFixed(dec);
  }

  // ---------- Beta 1: pre-trade checklist ----------
  function ckDefaults() {
    const texts = String(tr("ckDefaults")).split("|");
    return { items: texts.map((text) => ({ text, required: false })), minPct: 100, prompt: true, badge: true };
  }
  function ckCfg() {
    return featCfg("betaChecklist", ckDefaults());
  }
  const isTradeShape = (s) => !!s && (s.tool === "long" || s.tool === "short");

  function ckEnsure(s) {
    if (!s.ckl || !Array.isArray(s.ckl.items)) {
      const c = ckCfg();
      s.ckl = {
        items: c.items.map((i) => i.text),
        req: c.items.map((i) => !!i.required),
        checks: c.items.map(() => false),
        at: Math.floor(Date.now() / 1000),
      };
    }
    return s.ckl;
  }
  function ckScoreOf(s) {
    const k = s.ckl;
    if (!k) return null;
    return checklistScore(k.items, k.checks, k.req, ckCfg().minPct);
  }
  function ckRetag(s) {
    s.jx = s.jx || {};
    s.jx.tags = checklistTags(s.jx.tags, ckScoreOf(s));
  }

  let ckTargetId = null;
  shapeCreatedHooks.push((s) => {
    if (feat("betaChecklist") && isTradeShape(s)) s.cklPending = true;
  });

  function ckOpenFor(s) {
    if (s) ckTargetId = s.id;
    const p = openFloatingPanel("checklist", tr("ckTitle"), renderChecklistPanel, { width: 440 });
    p.refresh();
  }

  frameHooks.push(() => {
    if (!feat("betaChecklist")) return;
    const c = ckCfg();
    // A Long/Short becomes a trade once it is placed (not while it is still being dragged out).
    for (const s of getShapes()) {
      if (!s.cklPending) continue;
      if ((state.draft && state.draft.shape === s) || (state.drag && state.drag.shape === s)) continue;
      delete s.cklPending;
      ckEnsure(s);
      ckRetag(s);
      scheduleSaveDb();
      if (c.prompt) ckOpenFor(s);
    }
    if (!c.badge) return;
    const res = getCurrentResolution();
    ctx.save();
    ctx.font = `700 10px ${UI_FONT_STACK}`;
    ctx.textBaseline = "bottom";
    for (const s of getShapes()) {
      if (!isTradeShape(s) || !s.ckl || !isShapeVisible(s, res)) continue;
      const sc = ckScoreOf(s);
      if (!sc || !sc.total) continue;
      const pts = toShapeScreenPts(s);
      if (!pts.length) continue;
      const lbl = `☑ ${sc.done}/${sc.total}`;
      const w = ctx.measureText(lbl).width + 8;
      const x = pts[0].x + 4;
      const y = pts[0].y - 18;
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = sc.ok ? "#089981" : sc.requiredMissing ? "#f23645" : "#f0b90b";
      ctx.fillRect(x, y, w, 14);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(lbl, x + 4, y + 12);
    }
    ctx.restore();
  });

  function ckCurrentTrade() {
    const sel = getSelectedShapes().filter(isTradeShape);
    if (sel.length) return sel[0];
    if (ckTargetId != null) return getShapes().find((s) => s.id === ckTargetId && isTradeShape(s)) || null;
    return null;
  }

  function renderChecklistPanel(body, api) {
    const c = ckCfg();
    const s = ckCurrentTrade();
    body.appendChild(section(tr("ckThisTrade")));
    if (!s) body.appendChild(el("div", "color:#787b86;", tr("ckNoTrade")));
    else {
      const k = ckEnsure(s);
      const sc = ckScoreOf(s);
      const head = `${s.tool === "long" ? "Long" : "Short"} · ${fmtTime((s.pts[0] && s.pts[0].time) || k.at, true)} · ${tr("ckScore")} ${sc.done}/${sc.total} · ${sc.ok ? tr("ckComplete") : sc.requiredMissing ? tr("ckMissingReq") : tr("ckIncomplete")}`;
      body.appendChild(el("div", `margin:2px 0 6px;color:${sc.ok ? "#089981" : sc.requiredMissing ? "#f23645" : "#f0b90b"};font-weight:600;`, head));
      k.items.forEach((text, i) => {
        const cb = checkInput(k.checks[i], (v) => {
          pushHistory();
          k.checks[i] = v;
          ckRetag(s);
          saveDb();
          api.refresh();
        });
        const lab = el("span", "color:#d1d4dc;", text + (k.req[i] ? ` (${tr("ckRequired")})` : ""));
        body.appendChild(row("", cb, lab));
      });
      body.appendChild(btn(tr("ckAllDone"), () => {
        pushHistory();
        k.checks = k.items.map(() => true);
        ckRetag(s);
        saveDb();
        api.refresh();
      }, true));
    }

    body.appendChild(section(tr("ckItems")));
    c.items.forEach((it, i) => {
      body.appendChild(row("",
        textInput(it.text, (v) => { it.text = v; saveFeatCfg(); }, 230),
        checkInput(it.required, (v) => { it.required = v; saveFeatCfg(); }),
        el("span", "color:#787b86;", tr("ckRequired")),
        btn("✕", () => { c.items.splice(i, 1); saveFeatCfg(); api.refresh(); })));
    });
    body.appendChild(btn(tr("ckAddItem"), () => { c.items.push({ text: `${tr("ckItem")} ${c.items.length + 1}`, required: false }); saveFeatCfg(); api.refresh(); }));
    body.appendChild(row(tr("ckMinPct"), numInput(c.minPct, (v) => { c.minPct = v == null ? 100 : Math.max(0, Math.min(100, v)); saveFeatCfg(); }, "5", 60)));
    body.appendChild(row(tr("ckPrompt"), checkInput(c.prompt, (v) => { c.prompt = v; saveFeatCfg(); })));
    body.appendChild(row(tr("ckBadge"), checkInput(c.badge, (v) => { c.badge = v; saveFeatCfg(); })));

    body.appendChild(section(tr("ckResults")));
    const trades = typeof tradeStore !== "undefined" && tradeStore ? Object.values(tradeStore) : [];
    const st = checklistStats(trades);
    const pct = (v) => (v == null ? "—" : `${Math.round(v * 100)}%`);
    const r2 = (v) => (v == null ? "—" : v.toFixed(2));
    body.appendChild(table([tr("ckColGroup"), tr("ckColTrades"), tr("ckColWin"), tr("ckColAvgR")], [
      [tr("ckFollowed"), st.ok.n, pct(st.ok.winRate), r2(st.ok.avgR)],
      [tr("ckSkipped"), st.miss.n, pct(st.miss.winRate), r2(st.miss.avgR)],
      [tr("ckNone"), st.none.n, pct(st.none.winRate), r2(st.none.avgR)],
    ]));
    body.appendChild(el("div", "font-size:11.5px;color:#787b86;margin-top:8px;", tr("ckResultsNote")));
  }
  registerFeaturePanel("betaChecklist", "checklist", "ckTitle", () => ckOpenFor(null));

  // ---------- Beta 2: timeframe colours ----------
  const TC_SKIP_DEFAULT = "long,short,forecast,text,textnote,pricenote,note,callout,comment,signpost,table,pricelabel,flag,sessions,autolevels,autofvg,brush,highlighter";
  function tcCfg() {
    return featCfg("betaTfColors", { rules: TC_DEFAULT_RULES.map((r) => Object.assign({}, r)), alsoFill: true, skip: TC_SKIP_DEFAULT });
  }
  function tcApply(s, color) {
    const c = tcCfg();
    s.color = color;
    if (c.alsoFill && s.fillColor) s.fillColor = color;
  }
  shapeCreatedHooks.push((s) => {
    if (!feat("betaTfColors") || !s || !s.tool || s.fromVariant) return;
    const c = tcCfg();
    if (parseToolList(c.skip).includes(String(s.tool).toLowerCase())) return;
    const color = tfColorFor(resolutionMinutes(getCurrentResolution()), c.rules);
    if (color) tcApply(s, color);
  });

  function renderTfColorPanel(body, api) {
    const c = tcCfg();
    const res = getCurrentResolution();
    const now = tfColorFor(resolutionMinutes(res), c.rules);
    const sw = (col) => el("span", `display:inline-block;width:14px;height:14px;border-radius:3px;border:1px solid #363a45;background:${col || "transparent"};vertical-align:middle;`);
    body.appendChild(row(tr("tcNow"), el("span", "color:#d1d4dc;", res ? tfLabel(res) : "—"), sw(now)));
    body.appendChild(section(`${tr("tcUpTo")} → ${tr("tcColor")}`));
    c.rules.forEach((r, i) => {
      const ci = document.createElement("input");
      ci.type = "color";
      ci.value = r.color;
      ci.onchange = () => { r.color = ci.value; saveFeatCfg(); api.refresh(); };
      body.appendChild(row("",
        numInput(r.upTo, (v) => { r.upTo = v == null ? 0 : Math.max(0, v); saveFeatCfg(); api.refresh(); }, "1", 80),
        el("span", "color:#787b86;width:40px;", (Number(r.upTo) || 0) > 0 ? tfLabel(String(r.upTo)) : "∞"),
        ci,
        btn("✕", () => { c.rules.splice(i, 1); saveFeatCfg(); api.refresh(); })));
    });
    body.appendChild(btn(tr("tcAddRule"), () => { c.rules.push({ upTo: 0, color: "#2962ff" }); saveFeatCfg(); api.refresh(); }));
    body.appendChild(btn(tr("tcReset"), () => { c.rules = TC_DEFAULT_RULES.map((r) => Object.assign({}, r)); saveFeatCfg(); api.refresh(); }));
    body.appendChild(row(tr("tcAlsoFill"), checkInput(c.alsoFill, (v) => { c.alsoFill = v; saveFeatCfg(); })));
    body.appendChild(row(tr("tcSkip")));
    const sk = textInput(c.skip, (v) => { c.skip = v; saveFeatCfg(); }, 390);
    body.appendChild(sk);
    body.appendChild(el("div", "margin-top:6px;"));
    body.appendChild(btn(tr("tcApplySel"), () => {
      const sel = getSelectedShapes();
      if (!sel.length) { showNotice(tr("qkSelectFirst"), false); return; }
      const color = tfColorFor(resolutionMinutes(getCurrentResolution()), c.rules);
      if (!color) return;
      pushHistory();
      for (const s of sel) tcApply(s, color);
      saveDb();
    }));
    body.appendChild(el("div", "font-size:11.5px;color:#787b86;margin-top:8px;", tr("tcNote")));
  }
  registerFeaturePanel("betaTfColors", "tfcolors", "tcTitle", () => openFloatingPanel("tfcolors", tr("tcTitle"), renderTfColorPanel, { width: 440, live: 2000 }));

  // ---------- Beta 3: quick style keys + copy price ----------
  const QK_DEFAULTS = { styleKey: "Alt+Shift+L", widthUpKey: "Alt+Shift+ArrowUp", widthDownKey: "Alt+Shift+ArrowDown", copyKey: "Alt+Shift+C" };
  function qkCfg() {
    return featCfg("betaQuickKeys", QK_DEFAULTS);
  }

  let qkPointer = null; // last mouse position inside the chart, in overlay coordinates
  window.addEventListener("mousemove", (e) => {
    if (!feat("betaQuickKeys")) return;
    try { qkPointer = isInsideChart(e.clientX, e.clientY) ? localXY(e) : null; } catch { qkPointer = null; }
  }, true);

  function qkEditSelected(fn) {
    const sel = getSelectedShapes();
    if (!sel.length) { showNotice(tr("qkSelectFirst"), false); return; }
    pushHistory();
    for (const s of sel) {
      fn(s);
      if (typeof rememberToolPreset === "function") rememberToolPreset(s);
    }
    saveDb();
    if (typeof refreshPropBar === "function") refreshPropBar();
  }

  function copyText(text) {
    const fallback = () => {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;left:-9999px;top:0;";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch {}
      ta.remove();
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(fallback);
      else fallback();
    } catch { fallback(); }
  }

  function qkCopyPrice() {
    let price = null;
    if (qkPointer) {
      try { price = toChartPt(qkPointer.x, qkPointer.y).price; } catch {}
    }
    if (!Number.isFinite(price)) {
      const s = getSelectedShape();
      if (s && s.pts && s.pts[0]) price = s.pts[0].price;
    }
    if (!Number.isFinite(price)) { showNotice(tr("qkNoPrice"), false); return; }
    const spec = typeof getSymbolSpec === "function" ? getSymbolSpec() : null;
    const txt = fmtPriceByTick(price, spec ? spec.tickSize : 0);
    copyText(txt);
    showNotice(`${tr("qkCopied")}: ${txt}`);
  }

  registerFeatureShortcut("betaQuickKeys", "qkStyle", "qkStyle", qkCfg, "styleKey", () => qkEditSelected((s) => { s.lineStyle = nextLineStyle(s.lineStyle); }));
  registerFeatureShortcut("betaQuickKeys", "qkWidthUp", "qkWidthUp", qkCfg, "widthUpKey", () => qkEditSelected((s) => { s.lineWidth = stepLineWidth(s.lineWidth, 1); }));
  registerFeatureShortcut("betaQuickKeys", "qkWidthDown", "qkWidthDown", qkCfg, "widthDownKey", () => qkEditSelected((s) => { s.lineWidth = stepLineWidth(s.lineWidth, -1); }));
  registerFeatureShortcut("betaQuickKeys", "qkCopy", "qkCopy", qkCfg, "copyKey", qkCopyPrice);

  let qkRecording = null;
  function renderQuickKeysPanel(body, api) {
    const c = qkCfg();
    const rows = [["qkStyle", "styleKey"], ["qkWidthUp", "widthUpKey"], ["qkWidthDown", "widthDownKey"], ["qkCopy", "copyKey"]].map(([lbl, field]) => {
      const k = el("button", "", qkRecording === field ? tr("pressKeys") : c[field] || "—");
      k.className = "tvd-kbd" + (qkRecording === field ? " recording" : "");
      k.onclick = () => {
        qkRecording = field;
        api.refresh();
        const onKey = (ev) => {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          window.removeEventListener("keydown", onKey, true);
          if (ev.key === "Backspace" || ev.key === "Delete") c[field] = "";
          else if (ev.key !== "Escape") { const combo = formatShortcutCombo(ev); if (combo) c[field] = combo; }
          saveFeatCfg();
          qkRecording = null;
          api.refresh();
        };
        window.addEventListener("keydown", onKey, true);
      };
      return [tr(lbl), k];
    });
    body.appendChild(table(["", ""], rows));
    body.appendChild(el("div", "font-size:11.5px;color:#787b86;margin-top:8px;", tr("qkNote")));
  }
  registerFeaturePanel("betaQuickKeys", "quickkeys", "qkTitle", () => openFloatingPanel("quickkeys", tr("qkTitle"), renderQuickKeysPanel, { width: 420 }));
