  class UIComponent {
    constructor(tag = "div", className = "") {
      this.el = document.createElement(tag);
      if (className) this.el.className = className;
    }

    mount(parent) {
      if (parent) parent.appendChild(this.el);
      return this;
    }

    clear() {
      this.el.innerHTML = "";
      return this;
    }

    destroy() {
      if (this.el && this.el.parentNode) this.el.parentNode.removeChild(this.el);
    }
  }

  class UIModal extends UIComponent {
    constructor({ id, title, searchPlaceholder = "", onSearch = null, onClose = null }) {
      super("div");
      if (id) this.el.id = id;
      this.onClose = onClose;

      this.el.onclick = (e) => {
        if (e.target === this.el) this.close();
      };

      this._keyHandler = (e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          this.close();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && this.searchInput) {
          e.preventDefault();
          this.searchInput.focus();
          this.searchInput.select();
        }
      };
      window.addEventListener("keydown", this._keyHandler, true);

      this.dialog = document.createElement("div");
      this.dialog.className = "tvd-ind-dialog";
      this.el.appendChild(this.dialog);

      const header = document.createElement("div");
      header.className = "tvd-ind-header";
      const hTitle = document.createElement("div");
      hTitle.className = "tvd-ind-title";
      hTitle.textContent = title || "";
      header.appendChild(hTitle);

      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "tvd-ind-close";
      closeBtn.innerHTML = ICONS.close;
      closeBtn.onclick = () => this.close();
      header.appendChild(closeBtn);
      this.dialog.appendChild(header);
      this._bindDrag(header);

      if (searchPlaceholder !== undefined) {
        const searchWrap = document.createElement("div");
        searchWrap.className = "tvd-ind-search-wrap";
        const searchBox = document.createElement("div");
        searchBox.className = "tvd-ind-search-box";
        searchBox.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.5" y2="16.5"/></svg>`;
        this.searchInput = document.createElement("input");
        this.searchInput.className = "tvd-ind-search-input";
        this.searchInput.type = "text";
        this.searchInput.placeholder = searchPlaceholder;
        this.searchInput.oninput = () => {
          if (typeof onSearch === "function") onSearch(this.searchInput.value);
        };
        searchBox.appendChild(this.searchInput);
        const kbd = document.createElement("span");
        kbd.className = "tvd-ind-kbd";
        kbd.textContent = navigator.platform && navigator.platform.includes("Mac") ? "⌘ K" : "Ctrl K";
        searchBox.appendChild(kbd);
        searchWrap.appendChild(searchBox);
        this.dialog.appendChild(searchWrap);
      }

      this.body = document.createElement("div");
      this.body.className = "tvd-ind-body";
      this.dialog.appendChild(this.body);
    }

    _bindDrag(handle) {
      let dragging = false;
      let startX = 0;
      let startY = 0;
      let origLeft = 0;
      let origTop = 0;
      handle.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || e.target.closest("button") || this.dialog.classList.contains("maximized")) return;
        const r = this.dialog.getBoundingClientRect();
        this.dialog.style.position = "fixed";
        this.dialog.style.left = `${r.left}px`;
        this.dialog.style.top = `${r.top}px`;
        this.dialog.style.margin = "0";
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        origLeft = r.left;
        origTop = r.top;
        handle.setPointerCapture(e.pointerId);
      });
      handle.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        const maxL = Math.max(0, window.innerWidth - this.dialog.offsetWidth);
        const maxT = Math.max(0, window.innerHeight - 48);
        const nextL = Math.max(0, Math.min(maxL, origLeft + (e.clientX - startX)));
        const nextT = Math.max(0, Math.min(maxT, origTop + (e.clientY - startY)));
        this.dialog.style.left = `${nextL}px`;
        this.dialog.style.top = `${nextT}px`;
      });
      const stop = () => { dragging = false; };
      handle.addEventListener("pointerup", stop);
      handle.addEventListener("pointercancel", stop);
    }

    open() {
      document.body.appendChild(this.el);
      if (this.searchInput) setTimeout(() => this.searchInput.focus(), 20);
      return this;
    }

    close() {
      if (this._keyHandler) {
        window.removeEventListener("keydown", this._keyHandler, true);
        this._keyHandler = null;
      }
      this.destroy();
      if (typeof this.onClose === "function") this.onClose();
    }
  }

  class UINavSidebar extends UIComponent {
    constructor(onSelect) {
      super("div", "tvd-ind-sidebar");
      this.onSelect = onSelect;
    }

    render(sections, activeId) {
      this.clear();
      for (const sec of sections) {
        const lbl = document.createElement("div");
        lbl.className = "tvd-ind-sec-label";
        lbl.textContent = sec.label;
        this.el.appendChild(lbl);

        for (const item of sec.items) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `tvd-ind-nav${activeId === item.id ? " active" : ""}`;
          btn.innerHTML = `${item.icon}<span class="tvd-ind-nav-text">${item.label}</span>${
            item.badge != null ? `<span class="tvd-ind-nav-badge">${item.badge}</span>` : ""
          }`;
          btn.onclick = () => {
            if (typeof this.onSelect === "function") this.onSelect(item.id);
          };
          this.el.appendChild(btn);
        }
      }
      return this;
    }
  }

  class UIField extends UIComponent {
    constructor(label) {
      super("div", "tvd-ind-field");
      const lbl = document.createElement("span");
      lbl.className = "tvd-ind-field-lbl";
      lbl.textContent = label;
      this.el.appendChild(lbl);
      this.ctrl = document.createElement("div");
      this.ctrl.className = "tvd-ind-field-ctrl";
      this.el.appendChild(this.ctrl);
    }
  }

  class UINumberField extends UIField {
    constructor({ label, value, min, max, step, onChange }) {
      super(label);
      const inp = document.createElement("input");
      inp.type = "number";
      inp.className = "tvd-ui-num";
      if (min != null) inp.min = String(min);
      if (max != null) inp.max = String(max);
      if (step != null) inp.step = String(step);
      inp.value = String(value);
      inp.onchange = () => {
        const num = parseFloat(inp.value);
        if (Number.isFinite(num) && typeof onChange === "function") onChange(num);
      };
      this.ctrl.appendChild(inp);
    }
  }

  class UIColorField extends UIField {
    constructor({ label, value, onChange }) {
      super(label);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tvd-ui-color-btn";
      const sw = document.createElement("span");
      sw.className = "tvd-ui-color-swatch";
      sw.style.background = value || "#2962ff";
      btn.appendChild(sw);

      let curColor = value || "#2962ff";
      btn.onclick = (e) => {
        e.stopPropagation();
        if (typeof showColorPopover === "function") {
          showColorPopover(btn, curColor, null, (picked) => {
            curColor = picked;
            sw.style.background = picked;
            if (typeof onChange === "function") onChange(picked);
          });
        }
      };
      this.ctrl.appendChild(btn);
    }
  }

  class UISelectField extends UIField {
    constructor({ label, value, options, onChange }) {
      super(label);
      const normOpts = options.map((o) =>
        typeof o === "string" ? { value: o, label: o } : Array.isArray(o) ? { value: o[0], label: o[1] } : o
      );
      if (typeof addCustomSelect === "function") {
        addCustomSelect(
          this.ctrl,
          normOpts,
          value,
          (v) => {
            if (typeof onChange === "function") onChange(v);
          },
          "width:108px;height:30px;border-radius:6px;"
        );
      } else {
        const sel = document.createElement("select");
        sel.className = "tvd-ui-num";
        for (const o of normOpts) {
          const opt = document.createElement("option");
          opt.value = o.value;
          opt.textContent = o.label;
          if (o.value === value) opt.selected = true;
          sel.appendChild(opt);
        }
        sel.onchange = () => {
          if (typeof onChange === "function") onChange(sel.value);
        };
        this.ctrl.appendChild(sel);
      }
    }
  }

  class UIToggleField extends UIField {
    constructor({ label, checked, onChange }) {
      super(label);
      const btn = document.createElement("button");
      btn.type = "button";
      let stateVal = Boolean(checked);
      btn.className = `tvd-ui-toggle${stateVal ? " on" : ""}`;
      btn.innerHTML = `<span class="tvd-ui-toggle-knob"></span>`;
      btn.onclick = (e) => {
        e.stopPropagation();
        stateVal = !stateVal;
        btn.classList.toggle("on", stateVal);
        if (typeof onChange === "function") onChange(stateVal);
      };
      this.ctrl.appendChild(btn);
    }
  }

  const PINE_COMPLETIONS = [
    { label: "ta.ema", insert: "ta.ema(close, 20)", kind: "fn", doc: "Exponential Moving Average" },
    { label: "ta.sma", insert: "ta.sma(close, 20)", kind: "fn", doc: "Simple Moving Average" },
    { label: "ta.wma", insert: "ta.wma(close, 20)", kind: "fn", doc: "Weighted Moving Average" },
    { label: "ta.rma", insert: "ta.rma(close, 14)", kind: "fn", doc: "Wilder's Smoothed MA" },
    { label: "ta.hma", insert: "ta.hma(close, 20)", kind: "fn", doc: "Hull Moving Average" },
    { label: "ta.vwma", insert: "ta.vwma(close, 20)", kind: "fn", doc: "Volume Weighted MA" },
    { label: "ta.atr", insert: "ta.atr(14)", kind: "fn", doc: "Average True Range" },
    { label: "ta.stdev", insert: "ta.stdev(close, 20)", kind: "fn", doc: "Standard Deviation" },
    { label: "ta.highest", insert: "ta.highest(high, 20)", kind: "fn", doc: "Highest value" },
    { label: "ta.lowest", insert: "ta.lowest(low, 20)", kind: "fn", doc: "Lowest value" },
    { label: "ta.crossover", insert: "ta.crossover(fast, slow)", kind: "fn", doc: "Crosses over" },
    { label: "ta.crossunder", insert: "ta.crossunder(fast, slow)", kind: "fn", doc: "Crosses under" },
    { label: "ta.vwap", insert: "ta.vwap()", kind: "fn", doc: "Session VWAP" },
    { label: "ta.add", insert: "ta.add(a, b)", kind: "fn", doc: "Series a + b" },
    { label: "ta.sub", insert: "ta.sub(a, b)", kind: "fn", doc: "Series a - b" },
    { label: "ta.mul", insert: "ta.mul(a, b)", kind: "fn", doc: "Series a * b" },
    { label: "ta.div", insert: "ta.div(a, b)", kind: "fn", doc: "Series a / b" },
    { label: "ta.fractals", insert: "ta.fractals(true, 3, color.green, color.red)", kind: "fn", doc: "Swing High/Low fractals" },
    { label: "session.boxes", insert: 'session.boxes(true, "0930-1100", "America/New_York", color.red, "NY AM", 2, 88)', kind: "fn", doc: "Killzone / session boxes" },
    { label: "session.macros", insert: 'session.macros(true, "09:50", "10:10", "America/New_York", color.silver, "MACRO", 2)', kind: "fn", doc: "ICT Macro high/low lines" },
    { label: "session.open", insert: 'session.open(true, "America/New_York", color.yellow, "00:00 Open", 2)', kind: "fn", doc: "Session midnight open line" },
    { label: "session.gaps", insert: 'session.gaps(true, "NDOG", "America/New_York", color.blue, 3)', kind: "fn", doc: "NWOG / NDOG gap boxes" },
    { label: "box.new", insert: 'box.new(x0, top, x1, bot, color.blue, "Zone", 0.14)', kind: "fn", doc: "Draw box on chart" },
    { label: "line.new", insert: 'line.new(x0, y0, x1, y1, color.blue, 1.5, "solid", "")', kind: "fn", doc: "Draw line on chart" },
    { label: "plot", insert: 'plot(series, title="", color=color.blue, linewidth=2)', kind: "fn", doc: "Plot line on chart" },
    { label: "plotshape", insert: 'plotshape(cond, title="Sig", location="belowbar", color=color.green, text="BUY")', kind: "fn", doc: "Plot bar marker" },
    { label: "fill", insert: "fill(p1, p2, color=color.new(color.blue, 85))", kind: "fn", doc: "Fill between plots" },
    { label: "hline", insert: 'hline(price, title="", color=color.gray)', kind: "fn", doc: "Horizontal level" },
    { label: "input.int", insert: 'input.int(20, "Length")', kind: "fn", doc: "Integer input" },
    { label: "input.float", insert: 'input.float(2.0, "Mult")', kind: "fn", doc: "Float input" },
    { label: "color.new", insert: "color.new(color.blue, 85)", kind: "fn", doc: "Color with transparency" },
    { label: "color.blue", insert: "color.blue", kind: "col", doc: "#2962ff" },
    { label: "color.aqua", insert: "color.aqua", kind: "col", doc: "#00bcd4" },
    { label: "color.green", insert: "color.green", kind: "col", doc: "#26a69a" },
    { label: "color.red", insert: "color.red", kind: "col", doc: "#f23645" },
    { label: "color.orange", insert: "color.orange", kind: "col", doc: "#ff9800" },
    { label: "color.yellow", insert: "color.yellow", kind: "col", doc: "#fbc02d" },
    { label: "color.purple", insert: "color.purple", kind: "col", doc: "#9c27b0" },
    { label: "color.teal", insert: "color.teal", kind: "col", doc: "#00897b" },
    { label: "color.gray", insert: "color.gray", kind: "col", doc: "#787b86" },
    { label: "math.avg", insert: "math.avg(a, b)", kind: "fn", doc: "Average of a, b" },
    { label: "math.abs", insert: "math.abs(x)", kind: "fn", doc: "Absolute value" },
    { label: "math.max", insert: "math.max(a, b)", kind: "fn", doc: "Maximum" },
    { label: "math.min", insert: "math.min(a, b)", kind: "fn", doc: "Minimum" },
    { label: "close", insert: "close", kind: "var", doc: "Close price series" },
    { label: "open", insert: "open", kind: "var", doc: "Open price series" },
    { label: "high", insert: "high", kind: "var", doc: "High price series" },
    { label: "low", insert: "low", kind: "var", doc: "Low price series" },
    { label: "volume", insert: "volume", kind: "var", doc: "Volume series" },
    { label: "hl2", insert: "hl2", kind: "var", doc: "(high + low) / 2" },
    { label: "hlc3", insert: "hlc3", kind: "var", doc: "(high + low + close) / 3" },
    { label: "ohlc4", insert: "ohlc4", kind: "var", doc: "(o + h + l + c) / 4" },
  ];

  function highlightPineCode(src) {
    const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const tokenRe = /(\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#[0-9a-fA-F]{6,8}\b|\b(?:indicator|study|strategy|type|method|switch|var|varip|if|else|for|and|or|not|true|false|na)\b|\b(?:ta|math|color|input|box|line|label|linefill|array|str|table|timeframe|syminfo|barstate)\.[a-zA-Z_]\w*|\b(?:plot|plotshape|plotchar|fill|hline|bgcolor)\b|\b(?:open|high|low|close|volume|hl2|hlc3|ohlc4|bar_index|time)\b|\b\d+(?:\.\d+)?\b)/g;
    let out = "";
    let last = 0;
    let m;
    while ((m = tokenRe.exec(src))) {
      if (m.index > last) out += esc(src.slice(last, m.index));
      const tok = m[0];
      if (tok.startsWith("#")) {
        const hex = tok.slice(0, 7);
        out += `<span class="tok-col" style="border-bottom:2px solid ${hex};background:${hex}24;">${esc(tok)}</span>`;
      } else if (tok.startsWith("color.") && typeof PINE_COLORS !== "undefined" && PINE_COLORS[tok.slice(6)]) {
        const hex = PINE_COLORS[tok.slice(6)];
        out += `<span class="tok-col" style="border-bottom:2px solid ${hex};background:${hex}24;">${esc(tok)}</span>`;
      } else {
        let cls = "tok-num";
        if (tok.startsWith("//")) cls = "tok-com";
        else if (tok.startsWith('"') || tok.startsWith("'")) cls = "tok-str";
        else if (/^(indicator|study|strategy|type|method|switch|var|varip|if|else|for|and|or|not|true|false|na)$/.test(tok)) cls = "tok-kw";
        else if (tok.includes(".") || /^(plot|plotshape|plotchar|fill|hline|bgcolor)$/.test(tok)) cls = "tok-fn";
        else if (/^(open|high|low|close|volume|hl2|hlc3|ohlc4|bar_index|time)$/.test(tok)) cls = "tok-var";
        out += `<span class="${cls}">${esc(tok)}</span>`;
      }
      last = tokenRe.lastIndex;
    }
    if (last < src.length) out += esc(src.slice(last));
    return out + "\n";
  }

  class UICodeEditor extends UIComponent {
    constructor({ value = "", placeholder = "", onSave = null, onCursor = null, onDiags = null }) {
      super("div", "tvd-ide");
      this.onSave = onSave;
      this.onCursor = onCursor;
      this.onDiags = onDiags;
      this.wordWrap = false;
      this.diags = [];
      this.diagByLine = new Map();

      this.findBar = document.createElement("div");
      this.findBar.className = "tvd-ide-find";
      this.findBar.style.display = "none";
      this.el.appendChild(this.findBar);
      this._buildFindBar();

      this.mainWrap = document.createElement("div");
      this.mainWrap.className = "tvd-ide-main";
      this.el.appendChild(this.mainWrap);

      this.gutter = document.createElement("div");
      this.gutter.className = "tvd-ide-gutter";
      this.mainWrap.appendChild(this.gutter);

      this.stage = document.createElement("div");
      this.stage.className = "tvd-ide-stage";
      this.mainWrap.appendChild(this.stage);

      this.minimap = document.createElement("canvas");
      this.minimap.className = "tvd-ide-minimap";
      this.minimap.width = 76;
      this.minimap.height = 420;
      this.mainWrap.appendChild(this.minimap);
      let mmDrag = false;
      const scrollFromMm = (e) => {
        const r = this.minimap.getBoundingClientRect();
        const frac = Math.max(0, Math.min(1, (e.clientY - r.top) / Math.max(1, r.height)));
        this.textarea.scrollTop = frac * Math.max(0, this.textarea.scrollHeight - this.textarea.clientHeight);
        this._drawMinimap();
      };
      this.minimap.addEventListener("pointerdown", (e) => {
        mmDrag = true;
        this.minimap.setPointerCapture(e.pointerId);
        scrollFromMm(e);
      });
      this.minimap.addEventListener("pointermove", (e) => {
        if (mmDrag) scrollFromMm(e);
      });
      const stopMm = () => { mmDrag = false; };
      this.minimap.addEventListener("pointerup", stopMm);
      this.minimap.addEventListener("pointercancel", stopMm);

      this.hoverTip = document.createElement("div");
      this.hoverTip.className = "tvd-ide-hover";
      this.hoverTip.style.display = "none";
      this.el.appendChild(this.hoverTip);

      this.pre = document.createElement("pre");
      this.pre.className = "tvd-ide-hl";
      this.stage.appendChild(this.pre);

      this.textarea = document.createElement("textarea");
      this.textarea.className = "tvd-ide-input";
      this.textarea.spellcheck = false;
      this.textarea.autocomplete = "off";
      this.textarea.autocapitalize = "off";
      this.textarea.placeholder = placeholder;
      this.textarea.value = value;
      this.stage.appendChild(this.textarea);

      this.acEl = document.createElement("div");
      this.acEl.className = "tvd-ide-ac";
      this.acEl.style.display = "none";
      this.el.appendChild(this.acEl);

      this.acItems = [];
      this.acIndex = 0;
      this.acWordStart = 0;

      this.textarea.addEventListener("input", () => {
        this._sync();
        this._updateAutocomplete();
        this._emitCursor();
      });
      this.textarea.addEventListener("keyup", () => this._emitCursor());
      this.textarea.addEventListener("click", () => this._emitCursor());
      this.textarea.addEventListener("scroll", () => {
        this.pre.scrollTop = this.textarea.scrollTop;
        this.pre.scrollLeft = this.textarea.scrollLeft;
        this.gutter.scrollTop = this.textarea.scrollTop;
        this._drawMinimap();
      });
      this.textarea.addEventListener("mousemove", (e) => {
        const r = this.textarea.getBoundingClientRect();
        const lh = 19;
        const lnIdx = Math.floor((e.clientY - r.top + this.textarea.scrollTop - 8) / lh);
        const d = this.diagByLine.get(lnIdx);
        if (d) {
          this.hoverTip.textContent = "";
          const sevEl = document.createElement("span");
          sevEl.className = `tvd-ide-hover-sev ${d.sev === "err" ? "err" : "warn"}`;
          sevEl.textContent = d.sev === "err" ? "Error" : "Warning";
          const msgEl = document.createElement("span");
          msgEl.textContent = String(d.msg || "");
          const lnEl = document.createElement("span");
          lnEl.className = "tvd-ide-hover-ln";
          lnEl.textContent = `(Ln ${d.line + 1})`;
          this.hoverTip.append(sevEl, " ", msgEl, " ", lnEl);
          this.hoverTip.style.left = `${Math.min(Math.max(44, e.clientX - r.left + 40), Math.max(60, r.width - 280))}px`;
          this.hoverTip.style.top = `${Math.max(6, e.clientY - r.top - 34)}px`;
          this.hoverTip.style.display = "block";
          return;
        }
        const doc = this._lookupHoverDoc(lnIdx, e.clientX - r.left + this.textarea.scrollLeft - 12);
        if (doc) {
          this.hoverTip.textContent = "";
          const hdr = document.createElement("div");
          hdr.className = "tvd-ide-hover-hdr";
          const nm = document.createElement("span");
          nm.className = "tvd-ide-hover-name";
          nm.textContent = doc.name;
          const kd = document.createElement("span");
          kd.className = "tvd-ide-hover-kind";
          kd.textContent = `(${doc.kind})`;
          hdr.append(nm, kd);
          const desc = document.createElement("div");
          desc.className = "tvd-ide-hover-desc";
          desc.textContent = doc.desc;
          this.hoverTip.append(hdr, desc);
          if (doc.syn) {
            const syn = document.createElement("div");
            syn.className = "tvd-ide-hover-syn";
            syn.textContent = doc.syn;
            if (doc.ret) {
              const ret = document.createElement("span");
              ret.className = "tvd-ide-hover-ret";
              ret.textContent = ` -> ${doc.ret}`;
              syn.appendChild(ret);
            }
            this.hoverTip.appendChild(syn);
          }
          this.hoverTip.style.left = `${Math.min(Math.max(44, e.clientX - r.left + 40), Math.max(60, r.width - 360))}px`;
          this.hoverTip.style.top = `${Math.max(6, e.clientY - r.top + 22)}px`;
          this.hoverTip.style.display = "block";
        } else {
          this.hoverTip.style.display = "none";
        }
      });
      this.textarea.addEventListener("mouseleave", () => {
        this.hoverTip.style.display = "none";
      });
      this.textarea.addEventListener("keydown", (e) => this._onKeyDown(e));
      this.textarea.addEventListener("blur", () => {
        setTimeout(() => this._hideAc(), 140);
      });

      this._sync();
      this._emitCursor();
    }

    _buildFindBar() {
      const fInp = document.createElement("input");
      fInp.type = "text";
      fInp.className = "tvd-ide-find-inp";
      fInp.placeholder = "Find...";
      const rInp = document.createElement("input");
      rInp.type = "text";
      rInp.className = "tvd-ide-find-inp";
      rInp.placeholder = "Replace...";
      const cnt = document.createElement("span");
      cnt.className = "tvd-ide-find-cnt";
      let matches = [];
      let curIdx = 0;

      const recompute = (jump) => {
        const q = fInp.value;
        matches = [];
        if (q) {
          const low = this.textarea.value.toLowerCase();
          const ql = q.toLowerCase();
          let p = low.indexOf(ql);
          while (p >= 0) {
            matches.push(p);
            p = low.indexOf(ql, p + Math.max(1, ql.length));
          }
        }
        curIdx = matches.length ? Math.min(curIdx, matches.length - 1) : 0;
        cnt.textContent = matches.length ? `${curIdx + 1}/${matches.length}` : "0/0";
        if (jump && matches.length) {
          this.textarea.focus();
          this.textarea.setSelectionRange(matches[curIdx], matches[curIdx] + q.length);
        }
      };

      fInp.oninput = () => recompute(false);
      fInp.onkeydown = (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          if (!matches.length) recompute(false);
          if (matches.length) {
            curIdx = (curIdx + (e.shiftKey ? -1 : 1) + matches.length) % matches.length;
            recompute(true);
            fInp.focus();
          }
        } else if (e.key === "Escape") {
          e.stopPropagation();
          this.findBar.style.display = "none";
          this.textarea.focus();
        }
      };

      const mkBtn = (txt, fn) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "tvd-ide-find-btn";
        b.textContent = txt;
        b.onclick = fn;
        return b;
      };

      const nextBtn = mkBtn("↓", () => {
        if (!matches.length) return;
        curIdx = (curIdx + 1) % matches.length;
        recompute(true);
      });
      const prevBtn = mkBtn("↑", () => {
        if (!matches.length) return;
        curIdx = (curIdx - 1 + matches.length) % matches.length;
        recompute(true);
      });
      const repBtn = mkBtn("Replace", () => {
        const q = fInp.value;
        if (!q || !matches.length) return;
        const pos = matches[curIdx];
        const v = this.textarea.value;
        this.textarea.value = v.slice(0, pos) + rInp.value + v.slice(pos + q.length);
        this._sync();
        recompute(false);
      });
      const repAllBtn = mkBtn("All", () => {
        const q = fInp.value;
        if (!q) return;
        this.textarea.value = this.textarea.value.split(q).join(rInp.value);
        this._sync();
        recompute(false);
      });
      const closeBtn = mkBtn("✕", () => {
        this.findBar.style.display = "none";
        this.textarea.focus();
      });

      this.findInput = fInp;
      this.findBar.append(fInp, cnt, prevBtn, nextBtn, rInp, repBtn, repAllBtn, closeBtn);
    }

    openFind() {
      this.findBar.style.display = "flex";
      this.findInput.focus();
      this.findInput.select();
    }

    toggleWrap() {
      this.wordWrap = !this.wordWrap;
      const mode = this.wordWrap ? "pre-wrap" : "pre";
      this.pre.style.whiteSpace = mode;
      this.textarea.style.whiteSpace = mode;
      return this.wordWrap;
    }

    _emitCursor() {
      if (typeof this.onCursor !== "function") return;
      const pos = this.textarea.selectionStart || 0;
      const before = this.textarea.value.slice(0, pos);
      const lines = before.split("\n");
      const ln = lines.length;
      const col = lines[lines.length - 1].length + 1;
      const total = this.textarea.value.split("\n").length;
      this.onCursor({ ln, col, total });
    }

    get value() {
      return this.textarea.value;
    }

    set value(v) {
      this.textarea.value = v || "";
      this._sync();
      this._hideAc();
    }

    focus() {
      this.textarea.focus();
    }

    jumpToLine(lineIdx) {
      const lines = this.textarea.value.split("\n");
      const target = Math.max(0, Math.min(lines.length - 1, lineIdx));
      let pos = 0;
      for (let i = 0; i < target; i++) pos += lines[i].length + 1;
      this.textarea.focus();
      this.textarea.setSelectionRange(pos, pos + (lines[target] || "").length);
      this.textarea.scrollTop = Math.max(0, target * 19.375 - 100);
      this._emitCursor();
      this._drawMinimap();
    }

    _lookupHoverDoc(lnIdx, xPx) {
      const lines = this.textarea.value.split("\n");
      const line = lines[lnIdx];
      if (!line || xPx < 0) return null;
      const col = Math.floor(xPx / 7.5);
      if (col < 0 || col >= line.length) return null;
      const isId = (c) => /[a-zA-Z0-9_.]/.test(c);
      if (!isId(line[col])) return null;
      let s = col, e = col;
      while (s > 0 && isId(line[s - 1])) s--;
      while (e < line.length && isId(line[e])) e++;
      const tok = line.slice(s, e).replace(/^\.+|\.+$/g, "");
      if (!tok) return null;
      const DOCS = {
        indicator: { kind: "built-in function", desc: "Declares the script as an indicator and configures chart overlay, drawing limits, and display properties.", syn: "indicator(title, shorttitle, overlay, max_boxes_count, max_labels_count, max_lines_count, max_bars_back)", ret: "void" },
        strategy: { kind: "built-in function", desc: "Declares the script as a trading strategy with backtesting execution.", syn: "strategy(title, shorttitle, overlay, initial_capital)", ret: "void" },
        na: { kind: "built-in function", desc: "Tests if x is na (not available / missing value).", syn: "na(x)", ret: "series bool" },
        nz: { kind: "built-in function", desc: "Replaces na values with zeros (or a given replacement value).", syn: "nz(source, replacement)", ret: "series float" },
        time: { kind: "built-in variable", desc: "Current bar open time in UNIX milliseconds (UTC). Also callable as time(timeframe, session, timezone).", syn: "time / time(timeframe, session, timezone)", ret: "series int" },
        time_close: { kind: "built-in variable", desc: "Current bar close time in UNIX milliseconds (UTC).", syn: "time_close", ret: "series int" },
        last_bar_time: { kind: "built-in variable", desc: "Time in UNIX format (ms) of the last chart bar.", syn: "last_bar_time", ret: "series int" },
        bar_index: { kind: "built-in variable", desc: "Current bar index, starting at 0 for the first historical bar.", syn: "bar_index", ret: "series int" },
        open: { kind: "built-in variable", desc: "Current bar open price.", syn: "open", ret: "series float" },
        high: { kind: "built-in variable", desc: "Current bar high price.", syn: "high", ret: "series float" },
        low: { kind: "built-in variable", desc: "Current bar low price.", syn: "low", ret: "series float" },
        close: { kind: "built-in variable", desc: "Current bar close price.", syn: "close", ret: "series float" },
        volume: { kind: "built-in variable", desc: "Current bar traded volume.", syn: "volume", ret: "series float" },
        "input.int": { kind: "built-in function", desc: "Adds an integer input field to the indicator Settings dialog.", syn: "input.int(defval, title, minval, maxval, step, tooltip, inline, group)", ret: "input int" },
        "input.float": { kind: "built-in function", desc: "Adds a floating-point number input field to Settings.", syn: "input.float(defval, title, minval, maxval, step, tooltip, inline, group)", ret: "input float" },
        "input.bool": { kind: "built-in function", desc: "Adds a boolean checkbox input to Settings.", syn: "input.bool(defval, title, tooltip, inline, group)", ret: "input bool" },
        "input.string": { kind: "built-in function", desc: "Adds a text or dropdown (options) input to Settings.", syn: "input.string(defval, title, options, tooltip, inline, group)", ret: "input string" },
        "input.color": { kind: "built-in function", desc: "Adds a color picker input to Settings.", syn: "input.color(defval, title, tooltip, inline, group)", ret: "input color" },
        "input.session": { kind: "built-in function", desc: "Adds a session time-range input (e.g. '0930-1600') to Settings.", syn: "input.session(defval, title, tooltip, inline, group)", ret: "input string" },
        "input.timeframe": { kind: "built-in function", desc: "Adds a timeframe selector input to Settings.", syn: "input.timeframe(defval, title, options, tooltip, inline, group)", ret: "input string" },
        "line.new": { kind: "built-in function", desc: "Creates a new line drawing object between (x1, y1) and (x2, y2).", syn: "line.new(x1, y1, x2, y2, xloc, extend, color, style, width)", ret: "series line" },
        "box.new": { kind: "built-in function", desc: "Creates a new rectangular box drawing object on the chart.", syn: "box.new(left, top, right, bottom, border_color, border_width, bgcolor, text, text_color)", ret: "series box" },
        "label.new": { kind: "built-in function", desc: "Creates a new text label drawing object at (x, y).", syn: "label.new(x, y, text, xloc, yloc, color, style, textcolor, size)", ret: "series label" },
        "linefill.new": { kind: "built-in function", desc: "Fills the area between two line objects with a color.", syn: "linefill.new(line1, line2, color)", ret: "series linefill" },
        "table.new": { kind: "built-in function", desc: "Creates an overlay table anchored to a chart corner (e.g. position.top_center).", syn: "table.new(position, columns, rows, bgcolor, frame_color, border_width)", ret: "series table" },
        "table.cell": { kind: "built-in function", desc: "Sets text, color, alignment, and size for a cell in a table.", syn: "table.cell(table_id, column, row, text, width, height, text_color, text_halign, text_valign, text_size, bgcolor)", ret: "void" },
        plot: { kind: "built-in function", desc: "Plots a series of data on the chart.", syn: "plot(series, title, color, linewidth, style, offset)", ret: "plot" },
        plotchar: { kind: "built-in function", desc: "Plots a Unicode character above or below bars where series is true.", syn: "plotchar(series, title, char, location, color, offset, text, size)", ret: "void" },
        plotshape: { kind: "built-in function", desc: "Plots visual shapes on bars where series is true.", syn: "plotshape(series, title, style, location, color, offset, text, size)", ret: "void" },
        "ta.sma": { kind: "built-in function", desc: "Simple Moving Average: unweighted mean of the last length values.", syn: "ta.sma(source, length)", ret: "series float" },
        "ta.ema": { kind: "built-in function", desc: "Exponential Moving Average with smoothing factor 2 / (length + 1).", syn: "ta.ema(source, length)", ret: "series float" },
        "ta.rsi": { kind: "built-in function", desc: "Relative Strength Index oscillator (0–100).", syn: "ta.rsi(source, length)", ret: "series float" },
        "ta.atr": { kind: "built-in function", desc: "Average True Range volatility measure.", syn: "ta.atr(length)", ret: "series float" },
        "ta.stdev": { kind: "built-in function", desc: "Standard deviation of source over length bars.", syn: "ta.stdev(source, length)", ret: "series float" },
        "ta.crossover": { kind: "built-in function", desc: "Returns true when source1 crosses above source2 on the current bar.", syn: "ta.crossover(source1, source2)", ret: "series bool" },
        "ta.crossunder": { kind: "built-in function", desc: "Returns true when source1 crosses below source2 on the current bar.", syn: "ta.crossunder(source1, source2)", ret: "series bool" },
        "request.security": { kind: "built-in function", desc: "Requests expression data from another symbol or timeframe.", syn: "request.security(symbol, timeframe, expression, gaps, lookahead)", ret: "series" },
        "timeframe.in_seconds": { kind: "built-in function", desc: "Converts a timeframe string (e.g. '5', '1H', '1D') into seconds.", syn: "timeframe.in_seconds(timeframe)", ret: "simple int" },
        "timeframe.period": { kind: "built-in variable", desc: "Current chart timeframe string (e.g. '1', '5', '60', 'D').", syn: "timeframe.period", ret: "simple string" },
        "color.new": { kind: "built-in function", desc: "Applies transparency (0 = opaque, 100 = invisible) to a color.", syn: "color.new(color, transp)", ret: "series color" },
        "str.format": { kind: "built-in function", desc: "Formats a string with positional placeholders {0}, {1}, etc.", syn: "str.format(formatString, arg0, arg1, ...)", ret: "series string" },
        "barstate.islast": { kind: "built-in variable", desc: "True if the current bar is the last (most recent) bar on the chart.", syn: "barstate.islast", ret: "series bool" },
        "barstate.isconfirmed": { kind: "built-in variable", desc: "True if the current bar has closed/confirmed.", syn: "barstate.isconfirmed", ret: "series bool" },
        "syminfo.ticker": { kind: "built-in variable", desc: "Symbol name without exchange prefix (e.g. 'MNQ1!').", syn: "syminfo.ticker", ret: "simple string" },
        "syminfo.tickerid": { kind: "built-in variable", desc: "Full symbol identifier with exchange prefix (e.g. 'CME_MINI:MNQ1!').", syn: "syminfo.tickerid", ret: "simple string" },
        type: { kind: "keyword", desc: "Declares a user-defined type (UDT / struct) with typed fields.", syn: "type TypeName\n    float field1", ret: "UDT" },
        method: { kind: "keyword", desc: "Declares a method attached to a user-defined or built-in type.", syn: "method fn(TypeName this, ...) => ...", ret: "method" },
        var: { kind: "keyword", desc: "Declares a variable initialized once on bar 0 and persisted across bars.", syn: "var float x = 0.0", ret: "declaration" },
        varip: { kind: "keyword", desc: "Declares a variable persisted across intrabar realtime ticks without rollback.", syn: "varip int ticks = 0", ret: "declaration" },
        int: { kind: "type", desc: "Integer numeric type (64-bit signed).", syn: "int x = 10", ret: "type" },
        float: { kind: "type", desc: "Floating-point numeric type (64-bit IEEE 754).", syn: "float x = 1.5", ret: "type" },
        bool: { kind: "type", desc: "Boolean type (true, false, or na).", syn: "bool cond = true", ret: "type" },
        string: { kind: "type", desc: "UTF-8 text string type.", syn: "string s = 'text'", ret: "type" },
        color: { kind: "type", desc: "RGBA color type (e.g. color.blue, #2962ff).", syn: "color c = color.blue", ret: "type" },
        if: { kind: "keyword", desc: "Conditional branch expression/statement.", syn: "if condition\n    ...", ret: "control flow" },
        else: { kind: "keyword", desc: "Alternative branch for an if statement.", syn: "else if ... / else", ret: "control flow" },
        for: { kind: "keyword", desc: "Counter or iterator loop.", syn: "for i = 0 to n - 1 by 1", ret: "control flow" },
        while: { kind: "keyword", desc: "Repeats body while condition remains true.", syn: "while condition", ret: "control flow" },
        switch: { kind: "keyword", desc: "Multi-branch pattern matching expression.", syn: "switch expr\n    val => result", ret: "control flow" },
        true: { kind: "literal", desc: "Boolean true constant.", syn: "true", ret: "const bool" },
        false: { kind: "literal", desc: "Boolean false constant.", syn: "false", ret: "const bool" },
        and: { kind: "operator", desc: "Logical AND operator.", syn: "a and b", ret: "bool" },
        or: { kind: "operator", desc: "Logical OR operator.", syn: "a or b", ret: "bool" },
        not: { kind: "operator", desc: "Logical NOT negation operator.", syn: "not cond", ret: "bool" },
        dayofweek: { kind: "built-in variable", desc: "Day of week for current bar time (1 = Sunday ... 7 = Saturday).", syn: "dayofweek / dayofweek(time, timezone)", ret: "series int" },
        hour: { kind: "built-in function", desc: "Returns hour (0–23) of a UNIX timestamp in the given timezone.", syn: "hour(time, timezone)", ret: "series int" },
        minute: { kind: "built-in function", desc: "Returns minute (0–59) of a UNIX timestamp in the given timezone.", syn: "minute(time, timezone)", ret: "series int" },
        second: { kind: "built-in function", desc: "Returns second (0–59) of a UNIX timestamp in the given timezone.", syn: "second(time, timezone)", ret: "series int" },
        year: { kind: "built-in function", desc: "Returns 4-digit year of a UNIX timestamp.", syn: "year(time, timezone)", ret: "series int" },
        month: { kind: "built-in function", desc: "Returns month (1–12) of a UNIX timestamp.", syn: "month(time, timezone)", ret: "series int" },
        dayofmonth: { kind: "built-in function", desc: "Returns day of month (1–31) of a UNIX timestamp.", syn: "dayofmonth(time, timezone)", ret: "series int" },
        "math.max": { kind: "built-in function", desc: "Returns the greatest of multiple numeric values.", syn: "math.max(a, b, ...)", ret: "series float" },
        "math.min": { kind: "built-in function", desc: "Returns the smallest of multiple numeric values.", syn: "math.min(a, b, ...)", ret: "series float" },
        "math.abs": { kind: "built-in function", desc: "Returns the absolute (non-negative) value of number.", syn: "math.abs(number)", ret: "series float" },
        "math.ceil": { kind: "built-in function", desc: "Rounds number up to the nearest integer.", syn: "math.ceil(number)", ret: "series int" },
        "math.floor": { kind: "built-in function", desc: "Rounds number down to the nearest integer.", syn: "math.floor(number)", ret: "series int" },
        "math.round": { kind: "built-in function", desc: "Rounds number to nearest integer or precision decimals.", syn: "math.round(number, precision)", ret: "series float" },
        "str.tostring": { kind: "built-in function", desc: "Converts a value to string with optional number format.", syn: "str.tostring(value, format)", ret: "series string" },
        "str.split": { kind: "built-in function", desc: "Splits a string by separator into a string array.", syn: "str.split(string, separator)", ret: "array<string>" },
        "str.substring": { kind: "built-in function", desc: "Extracts a substring between begin_pos and end_pos.", syn: "str.substring(source, begin_pos, end_pos)", ret: "series string" },
        "str.contains": { kind: "built-in function", desc: "Returns true if source contains substring str.", syn: "str.contains(source, str)", ret: "series bool" },
        "str.trim": { kind: "built-in function", desc: "Removes leading and trailing whitespace from a string.", syn: "str.trim(source)", ret: "series string" },
        "str.tonumber": { kind: "built-in function", desc: "Parses a numeric string into a float value.", syn: "str.tonumber(string)", ret: "series float" },
        "array.new": { kind: "built-in function", desc: "Creates a new typed array object.", syn: "array.new<type>(size, initial_value)", ret: "array<type>" },
        "array.push": { kind: "built-in function", desc: "Appends value to the end of an array.", syn: "array.push(id, value)", ret: "void" },
        "array.pop": { kind: "built-in function", desc: "Removes and returns the last element of an array.", syn: "array.pop(id)", ret: "element" },
        "array.unshift": { kind: "built-in function", desc: "Inserts value at the beginning (index 0) of an array.", syn: "array.unshift(id, value)", ret: "void" },
        "array.shift": { kind: "built-in function", desc: "Removes and returns the first element of an array.", syn: "array.shift(id)", ret: "element" },
        "array.get": { kind: "built-in function", desc: "Returns the element at the specified 0-based index.", syn: "array.get(id, index)", ret: "element" },
        "array.size": { kind: "built-in function", desc: "Returns the number of elements in the array.", syn: "array.size(id)", ret: "series int" },
        "xloc.bar_time": { kind: "constant", desc: "Uses UNIX timestamps (ms) for drawing x-coordinates.", syn: "xloc.bar_time", ret: "const string" },
        "xloc.bar_index": { kind: "constant", desc: "Uses bar indices for drawing x-coordinates.", syn: "xloc.bar_index", ret: "const string" },
        "location.abovebar": { kind: "constant", desc: "Places plotchar/plotshape above the bar high.", syn: "location.abovebar", ret: "const string" },
        "location.belowbar": { kind: "constant", desc: "Places plotchar/plotshape below the bar low.", syn: "location.belowbar", ret: "const string" },
        "chart.fg_color": { kind: "built-in variable", desc: "Contrasting foreground color for the current chart theme.", syn: "chart.fg_color", ret: "input color" },
        "barmerge.lookahead_on": { kind: "constant", desc: "Merges higher-TF data with lookahead (can repaint historical bars).", syn: "barmerge.lookahead_on", ret: "const barmerge_lookahead" }
      };
      const entry = DOCS[tok] || DOCS[tok.split(".").pop()];
      return entry ? { name: tok, ...entry } : null;
    }

    _lint(text) {
      const lines = text.split("\n");
      const diags = [];
      const inlineTitles = new Map();
      const declaredVars = [];
      const seenVars = new Set();
      const wordCounts = new Map();
      const idRe = /\b[a-zA-Z_]\w*\b/g;
      let hasVersion = false;
      let hasDecl = false;
      for (let i = 0; i < lines.length; i++) {
        if (/^\s*\/\/@version=\d+/.test(lines[i])) hasVersion = true;
        const code = lines[i].replace(/\/\/.*$/, "");
        if (/\b(?:indicator|strategy|library)\s*\(/.test(code)) hasDecl = true;
        let m;
        while ((m = idRe.exec(code))) {
          wordCounts.set(m[0], (wordCounts.get(m[0]) || 0) + 1);
        }
      }
      if (!hasVersion && text.trim().length > 0) {
        diags.push({ line: 0, sev: "warn", msg: "Missing //@version=6 directive at top of script" });
      }
      if (!hasDecl && text.trim().length > 0) {
        diags.push({ line: 0, sev: "warn", msg: "Missing indicator() or strategy() declaration" });
      }
      const v4Fns = /\b(sma|ema|wma|rma|rsi|atr|stdev|crossover|crossunder|highest|lowest|change|barssince|valuewhen)\s*\(/;
      for (let i = 0; i < lines.length; i++) {
        const raw = lines[i];
        const code = raw.replace(/\/\/.*$/, "");
        let par = 0, brk = 0, inS = null;
        for (let k = 0; k < code.length; k++) {
          const ch = code[k];
          if (inS) { if (ch === inS && code[k - 1] !== "\\") inS = null; }
          else if (ch === '"' || ch === "'") inS = ch;
          else if (ch === "(") par++;
          else if (ch === ")") par--;
          else if (ch === "[") brk++;
          else if (ch === "]") brk--;
        }
        if (inS || par !== 0 || brk !== 0) {
          diags.push({ line: i, sev: "err", msg: inS ? "Unclosed string literal" : "Unbalanced parentheses or brackets" });
        }
        if (/\bstudy\s*\(/.test(code)) {
          diags.push({ line: i, sev: "warn", msg: "Deprecated v4 'study()': use 'indicator()' in Pine v5/v6" });
        }
        if (/(?<!\.)\bsecurity\s*\(/.test(code)) {
          diags.push({ line: i, sev: "warn", msg: "Deprecated v4 'security()': use 'request.security()'" });
        }
        if (/\biff\s*\(/.test(code)) {
          diags.push({ line: i, sev: "warn", msg: "Deprecated v4 'iff()': use ternary '? :' operator" });
        }
        const v4m = code.match(v4Fns);
        if (v4m && !new RegExp(`ta\\.${v4m[1]}\\s*\\(`).test(code) && !new RegExp(`\\.${v4m[1]}\\s*\\(`).test(code)) {
          diags.push({ line: i, sev: "warn", msg: `Missing 'ta.' namespace: use 'ta.${v4m[1]}()'` });
        }
        if (/request\.security\s*\(/.test(code) && /barmerge\.lookahead_on/.test(code)) {
          diags.push({ line: i, sev: "warn", msg: "Potential repainting: 'barmerge.lookahead_on' in request.security()" });
        }
        const decl = code.match(/^\s*(?:var\s+|varip\s+|int\s+|float\s+|bool\s+|string\s+|color\s+)*([a-zA-Z_]\w*)\s*=\s*(?!=)/);
        if (decl && !decl[1].startsWith("_")) {
          const name = decl[1];
          if (seenVars.has(name) && !/^\s*(?:var|varip|int|float|bool|string|color)\b/.test(code)) {
            diags.push({ line: i, sev: "warn", msg: `Variable '${name}' already declared; use ':=' to reassign` });
          } else {
            seenVars.add(name);
            declaredVars.push({ name, line: i });
          }
        }
        const inl = code.match(/inline\s*=\s*["']([^"']+)["']/);
        if (inl && /input\.\w+\([^,]+,\s*["'][^"']+["']/.test(code)) {
          const key = inl[1];
          const prev = inlineTitles.get(key) || 0;
          inlineTitles.set(key, prev + 1);
          if (prev >= 1) diags.push({ line: i, sev: "warn", msg: `CW10026: Inline "${key}" has multiple titles` });
        }
      }
      for (const dv of declaredVars) {
        if ((wordCounts.get(dv.name) || 0) <= 1) {
          diags.push({ line: dv.line, sev: "warn", msg: `Unused variable '${dv.name}'` });
        }
      }
      this.diags = diags;
      this.diagByLine = new Map();
      for (const d of diags) {
        if (!this.diagByLine.has(d.line) || d.sev === "err") this.diagByLine.set(d.line, d);
      }
      if (typeof this.onDiags === "function") this.onDiags(diags);
      return diags;
    }

    _drawMinimap() {
      const c = this.minimap;
      if (!c) return;
      const dpr = window.devicePixelRatio || 1;
      const wCss = 76;
      const hCss = Math.max(120, this.mainWrap.clientHeight || 420);
      if (c.width !== Math.round(wCss * dpr) || c.height !== Math.round(hCss * dpr)) {
        c.width = Math.round(wCss * dpr);
        c.height = Math.round(hCss * dpr);
      }
      const g = c.getContext("2d");
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, wCss, hCss);
      const lines = this.textarea.value.split("\n");
      const total = Math.max(1, lines.length);
      const step = Math.min(2.2, hCss / total);
      const scaleX = 0.65;
      for (let i = 0; i < total; i++) {
        const ln = lines[i];
        if (!ln.trim()) continue;
        const y = Math.floor(i * step);
        if (ln.trimStart().startsWith("//")) {
          const ind = Math.min(18, (ln.length - ln.trimStart().length) * scaleX);
          g.fillStyle = "rgba(103,110,149,0.45)";
          g.fillRect(4 + ind, y, Math.min(wCss - 12 - ind, ln.trim().length * scaleX), 1);
          continue;
        }
        let x = 4;
        const parts = ln.split(/(\s+)/);
        for (const seg of parts) {
          if (!seg) continue;
          const sw = seg.length * scaleX;
          if (!/^\s+$/.test(seg) && x < wCss - 9) {
            const drawW = Math.min(sw, wCss - 9 - x);
            if (/^["']/.test(seg)) g.fillStyle = "rgba(195,232,141,0.55)";
            else if (/^(type|method|indicator|var|if|else|for|switch|and|or|not)$/.test(seg)) g.fillStyle = "rgba(199,146,234,0.65)";
            else if (/^(ta|math|color|input|box|line|label|plot|table)\b/.test(seg)) g.fillStyle = "rgba(130,170,255,0.65)";
            else if (/^\d/.test(seg)) g.fillStyle = "rgba(247,140,108,0.6)";
            else g.fillStyle = "rgba(185,195,212,0.34)";
            g.fillRect(x, y, Math.max(1, drawW), 1);
          }
          x += sw;
          if (x >= wCss - 9) break;
        }
      }
      for (const d of this.diags || []) {
        const y = Math.floor(d.line * step);
        g.fillStyle = d.sev === "err" ? "#f23645" : "#ff9800";
        g.fillRect(wCss - 5, y, 4, Math.max(2, step));
      }
      const sh = Math.max(1, this.textarea.scrollHeight);
      const ch = this.textarea.clientHeight || hCss;
      const vy = (this.textarea.scrollTop / sh) * hCss;
      const vh = Math.max(20, (ch / sh) * hCss);
      g.fillStyle = "rgba(255,255,255,0.09)";
      g.fillRect(0, vy, wCss, vh);
      g.strokeStyle = "rgba(255,255,255,0.16)";
      g.strokeRect(0.5, vy + 0.5, wCss - 1, vh - 1);
    }

    _sync() {
      const text = this.textarea.value;
      this._lint(text);
      const rawLines = text.split("\n");
      let html = "";
      let nums = "";
      for (let i = 0; i < rawLines.length; i++) {
        const d = this.diagByLine.get(i);
        const hl = highlightPineCode(rawLines[i]).replace(/\n$/, "");
        if (d) {
          html += `<span class="tvd-ide-line ${d.sev === "err" ? "err" : "warn"}">${hl}</span>\n`;
        } else {
          html += `${hl}\n`;
        }
        nums += `${i + 1}\n`;
      }
      this.pre.innerHTML = html;
      this.gutter.textContent = nums;
      this._drawMinimap();
    }

    _hideAc() {
      this.acEl.style.display = "none";
      this.acItems = [];
    }

    _updateAutocomplete() {
      const pos = this.textarea.selectionStart;
      const before = this.textarea.value.slice(0, pos);
      const m = before.match(/([a-zA-Z_][\w.]*)$/);
      if (!m || m[1].length < 2) {
        this._hideAc();
        return;
      }
      const query = m[1].toLowerCase();
      this.acWordStart = pos - m[1].length;
      const matches = PINE_COMPLETIONS.filter((c) => c.label.toLowerCase().includes(query)).slice(0, 7);
      if (!matches.length || (matches.length === 1 && matches[0].label.toLowerCase() === query)) {
        this._hideAc();
        return;
      }
      this.acItems = matches;
      this.acIndex = 0;
      this._renderAc();
    }

    _renderAc() {
      this.acEl.innerHTML = "";
      this.acItems.forEach((item, idx) => {
        const row = document.createElement("div");
        row.className = `tvd-ide-ac-item${idx === this.acIndex ? " active" : ""}`;
        row.innerHTML = `<span class="tvd-ide-ac-kind ${item.kind}">${item.kind}</span><span class="tvd-ide-ac-lbl">${item.label}</span><span class="tvd-ide-ac-doc">${item.doc}</span>`;
        row.onmousedown = (e) => {
          e.preventDefault();
          this._applyAc(item);
        };
        this.acEl.appendChild(row);
      });
      this.acEl.style.display = "block";
    }

    _applyAc(item) {
      const pos = this.textarea.selectionStart;
      const val = this.textarea.value;
      const next = val.slice(0, this.acWordStart) + item.insert + val.slice(pos);
      this.textarea.value = next;
      const caret = this.acWordStart + item.insert.length;
      this.textarea.setSelectionRange(caret, caret);
      this._sync();
      this._hideAc();
      this.textarea.focus();
    }

    _onKeyDown(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (typeof this.onSave === "function") this.onSave();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        e.stopPropagation();
        this.openFind();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "/") {
        e.preventDefault();
        const s = this.textarea.selectionStart;
        const v = this.textarea.value;
        const lineStart = v.lastIndexOf("\n", s - 1) + 1;
        const lineEnd = v.indexOf("\n", s);
        const endPos = lineEnd === -1 ? v.length : lineEnd;
        const curLine = v.slice(lineStart, endPos);
        const nextLine = curLine.trimStart().startsWith("//")
          ? curLine.replace(/^(\s*)\/\/\s?/, "$1")
          : "// " + curLine;
        this.textarea.value = v.slice(0, lineStart) + nextLine + v.slice(endPos);
        this.textarea.setSelectionRange(lineStart + nextLine.length, lineStart + nextLine.length);
        this._sync();
        return;
      }
      if (this.acItems.length) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          this.acIndex = (this.acIndex + 1) % this.acItems.length;
          this._renderAc();
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          this.acIndex = (this.acIndex - 1 + this.acItems.length) % this.acItems.length;
          this._renderAc();
          return;
        }
        if (e.key === "Enter" || e.key === "Tab") {
          e.preventDefault();
          this._applyAc(this.acItems[this.acIndex]);
          return;
        }
        if (e.key === "Escape") {
          e.stopPropagation();
          this._hideAc();
          return;
        }
      }
      if (e.key === "Enter") {
        const s = this.textarea.selectionStart;
        const v = this.textarea.value;
        const lineStart = v.lastIndexOf("\n", s - 1) + 1;
        const indentMatch = v.slice(lineStart, s).match(/^(\s*)/);
        const indent = indentMatch ? indentMatch[1] : "";
        if (indent) {
          e.preventDefault();
          const end = this.textarea.selectionEnd;
          this.textarea.value = v.slice(0, s) + "\n" + indent + v.slice(end);
          const pos = s + 1 + indent.length;
          this.textarea.setSelectionRange(pos, pos);
          this._sync();
          this._emitCursor();
        }
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        const s = this.textarea.selectionStart;
        const end = this.textarea.selectionEnd;
        this.textarea.value = this.textarea.value.slice(0, s) + "  " + this.textarea.value.slice(end);
        this.textarea.setSelectionRange(s + 2, s + 2);
        this._sync();
        this._emitCursor();
      }
    }
  }

  class UITextField extends UIField {
    constructor({ label, value, onChange }) {
      super(label);
      const inp = document.createElement("input");
      inp.type = "text";
      inp.className = "tvd-ui-num";
      inp.style.width = "140px";
      inp.value = String(value ?? "");
      inp.onchange = () => {
        if (typeof onChange === "function") onChange(inp.value);
      };
      this.ctrl.appendChild(inp);
    }
  }

  class UIIndicatorSettingsPanel extends UIComponent {
    constructor({ inst, onTitleChange = null, onColorChange = null, onEditCode = null }) {
      super("div", "tvd-ind-sp");
      this.inst = inst;
      this.onTitleChange = onTitleChange;
      this.onColorChange = onColorChange;
      this.onEditCode = onEditCode;
      this.activeTab = "inputs";

      this.tabsEl = document.createElement("div");
      this.tabsEl.className = "tvd-ind-tabs";
      this.el.appendChild(this.tabsEl);

      this.bodyEl = document.createElement("div");
      this.bodyEl.className = "tvd-ind-sp-body";
      this.el.appendChild(this.bodyEl);

      this.render();
    }

    _getFields() {
      const inst = this.inst;
      if (inst.type === "pine") {
        const script = typeof pineScripts !== "undefined" ? pineScripts.find((s) => s.id === inst.params.scriptId) : null;
        const code = (script && script.code) || inst.params.code || "";
        const raw = typeof extractPineInputs === "function" ? extractPineInputs(code) : [];
        return { isPine: true, script, code, fields: raw };
      }
      const def = INDICATOR_DEF_MAP[inst.type];
      return { isPine: false, def, fields: def ? def.fields : [] };
    }

    _isStyleField(f, isPine) {
      if (isPine) return false;
      return f.type === "color" || f.key === "lineWidth" || f.key === "fillOpacity" || f.key === "dotSize";
    }

    _makeCheckbox(checked, label, onChange) {
      const wrap = document.createElement("label");
      wrap.className = "tvd-tv-check-wrap";
      const box = document.createElement("button");
      box.type = "button";
      let val = Boolean(checked);
      box.className = `tvd-tv-check${val ? " checked" : ""}`;
      box.innerHTML = `<svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="2.2 6.3 4.8 8.9 9.8 3.2"/></svg>`;
      const toggle = (e) => {
        e.preventDefault();
        e.stopPropagation();
        val = !val;
        box.classList.toggle("checked", val);
        if (typeof onChange === "function") onChange(val);
      };
      box.onclick = toggle;
      wrap.appendChild(box);
      if (label) {
        const sp = document.createElement("span");
        sp.className = "tvd-tv-check-lbl";
        sp.textContent = label;
        sp.onclick = toggle;
        wrap.appendChild(sp);
      }
      return wrap;
    }

    _makeCompactControl(f, curVal, setVal) {
      if (f.type === "checkbox") {
        return this._makeCheckbox(curVal, f.hideLabel ? "" : f.label, (v) => setVal(f.key, v));
      }
      if (f.type === "color") {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tvd-ui-color-btn compact";
        const sw = document.createElement("span");
        sw.className = "tvd-ui-color-swatch";
        let curColor = curVal || "#2962ff";
        sw.style.background = curColor;
        btn.appendChild(sw);
        btn.onclick = (e) => {
          e.stopPropagation();
          if (typeof showColorPopover === "function") {
            showColorPopover(btn, curColor, null, (picked) => {
              curColor = picked;
              sw.style.background = picked;
              setVal(f.key, picked);
            });
          }
        };
        return btn;
      }
      if (f.type === "select" && f.options) {
        const holder = document.createElement("div");
        holder.style.display = "inline-flex";
        const fmtOpt = (o) => {
          const s = String(o);
          if (s === "Solid") return "━━  Solid";
          if (s === "Dashed") return "╌╌  Dashed";
          if (s === "Dotted") return "···  Dotted";
          return s;
        };
        if (typeof addCustomSelect === "function") {
          addCustomSelect(
            holder,
            f.options.map((o) => ({ value: o, label: fmtOpt(o) })),
            curVal,
            (v) => setVal(f.key, v),
            "min-width:96px;max-width:130px;height:28px;border-radius:6px;"
          );
        }
        return holder;
      }
      if (f.type === "session" || /^\d{4}-\d{4}/.test(String(curVal ?? ""))) {
        const wrap = document.createElement("div");
        wrap.style.cssText = "display:inline-flex;align-items:center;gap:4px;";
        const raw = String(curVal ?? "0000-0000").split(":")[0];
        const parts = raw.split("-");
        const fmt = (s) => {
          const d = String(s || "0000").replace(/\D/g, "").padStart(4, "0").slice(0, 4);
          return `${d.slice(0, 2)}:${d.slice(2, 4)}`;
        };
        const toRaw = (s) => String(s || "00:00").replace(/\D/g, "").padStart(4, "0").slice(0, 4);
        const inpA = document.createElement("input");
        inpA.type = "text";
        inpA.className = "tvd-ui-num compact";
        inpA.style.width = "56px";
        inpA.style.textAlign = "center";
        inpA.value = fmt(parts[0]);
        const dash = document.createElement("span");
        dash.textContent = "–";
        dash.style.color = "var(--tvd-text-muted)";
        const inpB = document.createElement("input");
        inpB.type = "text";
        inpB.className = "tvd-ui-num compact";
        inpB.style.width = "56px";
        inpB.style.textAlign = "center";
        inpB.value = fmt(parts[1] || parts[0]);
        const commit = () => {
          const a = toRaw(inpA.value);
          const b = toRaw(inpB.value);
          inpA.value = fmt(a);
          inpB.value = fmt(b);
          setVal(f.key, `${a}-${b}`);
        };
        inpA.onchange = commit;
        inpB.onchange = commit;
        wrap.append(inpA, dash, inpB);
        return wrap;
      }
      const inp = document.createElement("input");
      inp.type = f.type === "number" ? "number" : "text";
      inp.className = "tvd-ui-num compact";
      if (f.step) inp.step = String(f.step);
      inp.value = String(curVal ?? "");
      inp.onchange = () => {
        if (f.type === "number") {
          const num = parseFloat(inp.value);
          if (Number.isFinite(num)) setVal(f.key, num);
        } else {
          setVal(f.key, inp.value);
        }
      };
      return inp;
    }

    render() {
      const { isPine, script, code, def, fields } = this._getFields();
      const inputFields = fields.filter((f) => !this._isStyleField(f, isPine));
      const styleFields = fields.filter((f) => this._isStyleField(f, isPine));

      this.tabsEl.innerHTML = "";
      const tabs = [
        { id: "inputs", label: tr("tabInputs"), show: inputFields.length > 0 || isPine },
        { id: "style", label: tr("tabStyle"), show: styleFields.length > 0 },
        { id: "vis", label: tr("tabVis"), show: true },
      ].filter((t) => t.show);

      if (!tabs.some((t) => t.id === this.activeTab)) this.activeTab = tabs[0].id;

      for (const t of tabs) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `tvd-ind-tab${this.activeTab === t.id ? " active" : ""}`;
        btn.textContent = t.label;
        btn.onclick = (e) => {
          e.stopPropagation();
          this.activeTab = t.id;
          this.render();
        };
        this.tabsEl.appendChild(btn);
      }

      this.bodyEl.innerHTML = "";
      const inst = this.inst;

      if (this.activeTab === "vis") {
        new UIToggleField({
          label: tr("visShowOnChart"),
          checked: inst.visible,
          onChange: () => {
            toggleIndicatorVisibility(inst.id);
          },
        }).mount(this.bodyEl);
        return;
      }

      const list = this.activeTab === "style" ? styleFields : inputFields;
      const curInputs = isPine ? { ...(inst.params.inputs || {}) } : null;
      const setVal = (key, val) => {
        if (isPine) {
          curInputs[key] = val;
          updateIndicatorParams(inst.id, { inputs: { ...curInputs } });
        } else {
          updateIndicatorParams(inst.id, { [key]: val });
        }
        if (typeof this.onTitleChange === "function") this.onTitleChange(indicatorSummaryTitle(inst));
        if (typeof this.onColorChange === "function") this.onColorChange(indicatorPrimaryColor(inst));
      };

      let lastGroup = "";
      let idx = 0;
      while (idx < list.length) {
        const f = list[idx];
        if (f.group && f.group !== lastGroup) {
          lastGroup = f.group;
          const hdr = document.createElement("div");
          hdr.className = "tvd-ind-group-hdr";
          hdr.textContent = f.group;
          this.bodyEl.appendChild(hdr);
        }

        if (f.inline) {
          const inlineKey = f.inline;
          const row = document.createElement("div");
          row.className = "tvd-ind-inline-row";
          while (idx < list.length && list[idx].inline === inlineKey && list[idx].group === f.group) {
            const cf = list[idx];
            const cVal = isPine
              ? (curInputs[cf.key] !== undefined ? curInputs[cf.key] : cf.defVal)
              : (inst.params[cf.key] ?? (def && def.defaults[cf.key]));
            row.appendChild(this._makeCompactControl(cf, cVal, setVal));
            idx++;
          }
          this.bodyEl.appendChild(row);
          continue;
        }

        const curVal = isPine
          ? (curInputs[f.key] !== undefined ? curInputs[f.key] : f.defVal)
          : (inst.params[f.key] ?? (def && def.defaults[f.key]));

        if (f.type === "checkbox") {
          const row = document.createElement("div");
          row.className = "tvd-ind-inline-row";
          row.appendChild(this._makeCheckbox(curVal, f.label, (v) => setVal(f.key, v)));
          this.bodyEl.appendChild(row);
        } else if (f.type === "number") {
          new UINumberField({ label: f.label, value: curVal, min: f.min, max: f.max, step: f.step, onChange: (v) => setVal(f.key, v) }).mount(this.bodyEl);
        } else if (f.type === "color") {
          new UIColorField({ label: f.label, value: curVal || "#2962ff", onChange: (v) => setVal(f.key, v) }).mount(this.bodyEl);
        } else if (f.type === "select" && f.options) {
          new UISelectField({ label: f.label, value: curVal, options: f.options, onChange: (v) => setVal(f.key, v) }).mount(this.bodyEl);
        } else if (f.type === "source") {
          new UISelectField({ label: f.label, value: curVal || "close", options: ["close", "open", "high", "low", "hl2", "hlc3", "ohlc4"], onChange: (v) => setVal(f.key, v) }).mount(this.bodyEl);
        } else if (f.type === "session") {
          const row = document.createElement("div");
          row.className = "tvd-ind-field";
          const lbl = document.createElement("span");
          lbl.className = "tvd-ind-field-lbl";
          lbl.textContent = f.label || f.key;
          row.append(lbl, this._makeCompactControl(f, curVal, setVal));
          this.bodyEl.appendChild(row);
        } else if (f.type === "text") {
          new UITextField({ label: f.label, value: curVal, onChange: (v) => setVal(f.key, v) }).mount(this.bodyEl);
        }
        idx++;
      }

      if (isPine && this.activeTab === "inputs" && typeof this.onEditCode === "function") {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;justify-content:flex-end;padding-top:8px;";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tvd-pine-btn";
        btn.textContent = tr("pineEdit");
        btn.onclick = (e) => {
          e.stopPropagation();
          this.onEditCode(script, code);
        };
        row.appendChild(btn);
        this.bodyEl.appendChild(row);
      }
    }
  }

  let standaloneIndSettingsModal = null;

  function openIndicatorSettingsDialog(instId) {
    if (standaloneIndSettingsModal) {
      standaloneIndSettingsModal.close();
      standaloneIndSettingsModal = null;
    }
    const inst = indicators.find((x) => x.id === instId);
    if (!inst) return;
    const snapshot = JSON.parse(JSON.stringify({ visible: inst.visible, params: inst.params }));

    const modal = new UIModal({
      id: "tvd-ind-settings-modal",
      title: indicatorSummaryTitle(inst),
      onClose: () => {
        standaloneIndSettingsModal = null;
      },
    });
    modal.dialog.classList.add("tvd-ind-settings-dialog");
    modal.body.style.flexDirection = "column";
    standaloneIndSettingsModal = modal;

    const panel = new UIIndicatorSettingsPanel({
      inst,
      onTitleChange: (t) => {
        const titleEl = modal.dialog.querySelector(".tvd-ind-title");
        if (titleEl) titleEl.textContent = t;
      },
      onEditCode: (script, code) => {
        modal.close();
        if (typeof openPineEditorDialog === "function") {
          openPineEditorDialog(script || { id: null, name: inst.params.name || "Custom Script", code });
        }
      },
    }).mount(modal.body);

    const footer = document.createElement("div");
    footer.className = "tvd-ind-settings-footer";

    const defBtn = document.createElement("button");
    defBtn.type = "button";
    defBtn.className = "tvd-pine-btn";
    defBtn.textContent = tr("resetDefaults");
    defBtn.onclick = () => {
      if (inst.type === "pine") {
        updateIndicatorParams(inst.id, { inputs: {} });
      } else {
        const def = INDICATOR_DEF_MAP[inst.type];
        if (def) updateIndicatorParams(inst.id, { ...def.defaults });
      }
      panel.render();
    };
    footer.appendChild(defBtn);

    const right = document.createElement("div");
    right.style.cssText = "display:flex;gap:8px;";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "tvd-pine-btn";
    cancelBtn.textContent = tr("cancel");
    cancelBtn.onclick = () => {
      inst.visible = snapshot.visible;
      inst.params = snapshot.params;
      indCache.delete(inst.id);
      saveIndicators();
      modal.close();
    };
    right.appendChild(cancelBtn);

    const okBtn = document.createElement("button");
    okBtn.type = "button";
    okBtn.className = "tvd-pine-btn pri";
    okBtn.textContent = tr("ok");
    okBtn.onclick = () => modal.close();
    right.appendChild(okBtn);

    footer.appendChild(right);
    modal.dialog.appendChild(footer);
    modal.open();
  }
