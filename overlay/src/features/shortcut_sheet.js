  // ===== Add-on: keyboard shortcut cheat sheet =====

  // Common TradingView Desktop shortcuts, used to flag conflicts.
  const TV_SHORTCUTS = {
    "Alt+H": "TV: Horizontal line",
    "Alt+V": "TV: Vertical line",
    "Alt+C": "TV: Cross line",
    "Alt+T": "TV: Trend line",
    "Alt+F": "TV: Fib retracement",
    "Alt+R": "TV: Reset chart",
    "Alt+A": "TV: Add alert",
    "Alt+I": "TV: Invert scale",
    "Alt+L": "TV: Log scale",
    "Alt+P": "TV: Percent scale",
    "Alt+S": "TV: Screenshot",
    "Alt+W": "TV: Add to watchlist",
    "Alt+G": "TV: Go to date",
    "Ctrl+K": "TV: Search",
    "Ctrl+S": "TV: Save layout",
    "Ctrl+Z": "TV: Undo",
    "Ctrl+Y": "TV: Redo",
    "Ctrl+C": "TV: Copy",
    "Ctrl+V": "TV: Paste",
    "Shift+F": "TV: Toggle fullscreen",
    "Alt+Shift+H": "TV: Horizontal ray",
    "Alt+Shift+R": "TV: Rectangle",
    "Ctrl+Alt+H": "TV: Hide drawings",
  };

  const SS_DEFAULTS = { openKey: "Ctrl+/" };
  function ssCfg() {
    return featCfg("shortcutSheet", SS_DEFAULTS);
  }

  // Shortcuts that add-ons register: { id, labelKey, get(), set(v) }.
  const FEATURE_SHORTCUTS = [];
  function registerFeatureShortcut(key, id, labelKey, cfgFn, field, run) {
    FEATURE_SHORTCUTS.push({ key, id, labelKey, run, get: () => cfgFn()[field] || "", set: (v) => { cfgFn()[field] = v; saveFeatCfg(); } });
  }

  function combosEqual(a, b) {
    return !!a && !!b && String(a).toLowerCase() === String(b).toLowerCase();
  }

  /** Collects every overlay shortcut: [{ id, label, combo, set }]. */
  function collectShortcuts() {
    const out = [];
    const sc = state.config.shortcuts || {};
    for (const id of Object.keys(sc)) {
      const isGeneral = GENERAL_SHORTCUT_IDS.includes(id);
      if (!isGeneral && !TOOL_NAMES[id]) continue;
      if (!isGeneral && !isToolEnabled(id)) continue;
      const k = "sc" + id[0].toUpperCase() + id.slice(1);
      const label = isGeneral ? (tr(k) !== k ? tr(k) : id) : trTool(id);
      out.push({ id, label, combo: sc[id] || "", set: (v) => { state.config.shortcuts[id] = v; saveConfig(); } });
    }
    for (const f of FEATURE_SHORTCUTS) if (feat(f.key)) out.push({ id: f.id, label: tr(f.labelKey), combo: f.get(), set: f.set });
    out.push({ id: "__sheet", label: tr("ssOpen"), combo: ssCfg().openKey, set: (v) => { ssCfg().openKey = v; saveFeatCfg(); } });
    return out;
  }

  /** Pure: conflicts for each combo (duplicates inside the overlay + known TradingView shortcuts). */
  function shortcutConflicts(list, tvMap) {
    const res = {};
    for (const a of list) {
      if (!a.combo) continue;
      const msgs = [];
      for (const b of list) if (b !== a && combosEqual(a.combo, b.combo)) msgs.push(b.label);
      for (const [k, v] of Object.entries(tvMap || {})) if (combosEqual(k, a.combo)) msgs.push(v);
      if (msgs.length) res[a.id] = msgs;
    }
    return res;
  }

  let ssFilter = "";
  let ssRecording = null;
  function renderShortcutSheet(body, api) {
    const f = textInput(ssFilter, () => {}, 240, tr("ssFilter"));
    f.oninput = () => { ssFilter = f.value; api.refresh(); setTimeout(() => { const n = api.body.querySelector("input"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 0); };
    body.appendChild(f);
    const list = collectShortcuts();
    const conf = shortcutConflicts(list, TV_SHORTCUTS);
    const q = ssFilter.trim().toLowerCase();
    const rows = [];
    for (const s of list) {
      if (q && !(s.label.toLowerCase().includes(q) || s.combo.toLowerCase().includes(q))) continue;
      const k = el("button", "", ssRecording === s.id ? tr("pressKeys") : s.combo || "—");
      k.className = "tvd-kbd" + (ssRecording === s.id ? " recording" : "");
      k.onclick = () => {
        ssRecording = s.id;
        api.refresh();
        const onKey = (ev) => {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          window.removeEventListener("keydown", onKey, true);
          if (ev.key === "Backspace" || ev.key === "Delete") s.set("");
          else if (ev.key !== "Escape") { const c = formatShortcutCombo(ev); if (c) s.set(c); }
          ssRecording = null;
          api.refresh();
        };
        window.addEventListener("keydown", onKey, true);
      };
      const warn = conf[s.id] ? el("span", "color:#f0b90b;", "⚠ " + conf[s.id].join(", ")) : el("span", "color:#4caf50;", "✓");
      rows.push([s.label, k, warn]);
    }
    body.appendChild(el("div", "height:6px;"));
    body.appendChild(table([tr("ssAction"), tr("ssKeys"), tr("ssConflict")], rows));
    body.appendChild(el("div", "font-size:11.5px;color:#787b86;margin-top:8px;", tr("ssHint")));
  }

  function openShortcutSheet() {
    openFloatingPanel("shortcuts", tr("ssTitle"), renderShortcutSheet, { width: 520 });
  }

  keyHooks.push((e, combo) => {
    if (!feat("shortcutSheet")) return false;
    if (combo && combosEqual(combo, ssCfg().openKey)) {
      const p = openPanels.get("shortcuts");
      if (p) p.close(); else openShortcutSheet();
      return true;
    }
    return false;
  });
  // Feature shortcuts work whether or not the sheet itself is enabled.
  keyHooks.push((e, combo) => {
    if (!combo) return false;
    for (const f of FEATURE_SHORTCUTS) {
      if (feat(f.key) && combosEqual(combo, f.get()) && typeof f.run === "function") { f.run(); return true; }
    }
    return false;
  });

  registerFeaturePanel("shortcutSheet", "shortcuts", "ssTitle", openShortcutSheet);
