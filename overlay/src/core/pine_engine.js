  const PINE_SCRIPTS_KEY = "tv_draw_pine_scripts_v1";

  const PINE_COLORS = {
    aqua: "#00bcd4",
    black: "#131722",
    blue: "#2962ff",
    fuchsia: "#e040fb",
    gray: "#787b86",
    green: "#26a69a",
    lime: "#00e676",
    maroon: "#880e4f",
    navy: "#311b92",
    olive: "#808000",
    orange: "#ff9800",
    purple: "#9c27b0",
    red: "#f23645",
    silver: "#b2b5be",
    teal: "#00897b",
    white: "#f0f3fa",
    yellow: "#fbc02d",
  };

  const PINE_TEMPLATES = [
    {
      name: "ICT Personal Suite",
      code: [
        'indicator("ICT", overlay=true)',
        'max_days = input.int(2, "Session Drawing Limit", group="General Settings")',
        'tz = input.string("America/New_York", "Timezone", options=["America/New_York", "GMT+0", "GMT+7", "GMT-4", "GMT-5"], group="General Settings")',
        'g_kz = "1.1 Killzones"',
        'show_kz = input.bool(true, "Show Killzone Boxes", inline="KZ", group=g_kz)',
        'use_asia = input.bool(true, "", inline="ASIA", group=g_kz)',
        'asia_txt = input.string("Asia", "", inline="ASIA", group=g_kz)',
        'asia_ses = input.session("2000-0000", "", inline="ASIA", group=g_kz)',
        'asia_col = input.color(color.yellow, "", inline="ASIA", group=g_kz)',
        'use_lon = input.bool(true, "", inline="LON", group=g_kz)',
        'lon_txt = input.string("London", "", inline="LON", group=g_kz)',
        'lon_ses = input.session("0200-0500", "", inline="LON", group=g_kz)',
        'lon_col = input.color(color.blue, "", inline="LON", group=g_kz)',
        'use_nyam = input.bool(true, "", inline="NYAM", group=g_kz)',
        'nyam_txt = input.string("NY AM", "", inline="NYAM", group=g_kz)',
        'nyam_ses = input.session("0930-1100", "", inline="NYAM", group=g_kz)',
        'nyam_col = input.color(color.red, "", inline="NYAM", group=g_kz)',
        'use_nylu = input.bool(true, "", inline="NYLU", group=g_kz)',
        'nylu_txt = input.string("NY Lunch", "", inline="NYLU", group=g_kz)',
        'nylu_ses = input.session("1200-1300", "", inline="NYLU", group=g_kz)',
        'nylu_col = input.color(color.gray, "", inline="NYLU", group=g_kz)',
        'use_nypm = input.bool(true, "", inline="NYPM", group=g_kz)',
        'nypm_txt = input.string("NY PM", "", inline="NYPM", group=g_kz)',
        'nypm_ses = input.session("1330-1600", "", inline="NYPM", group=g_kz)',
        'nypm_col = input.color(color.purple, "", inline="NYPM", group=g_kz)',
        'kz_transp = input.int(88, "Box Transparency", group=g_kz)',
        'g_mc = "2. Macros & Fractals"',
        'show_macros = input.bool(true, "Show Macros (08:20, 09:50, 10:50, 14:50)", group=g_mc)',
        'show_frac = input.bool(true, "Show Fractals", inline="FR", group=g_mc)',
        'frac_len = input.int(3, "Swing Length", inline="FR", group=g_mc)',
        'g_gap = "3. Open Price & NWOG/NDOG"',
        'show_open = input.bool(true, "Midnight Open (00:00)", group=g_gap)',
        'show_nwog = input.bool(true, "Show NWOG", inline="GAP", group=g_gap)',
        'show_ndog = input.bool(true, "Show NDOG", inline="GAP", group=g_gap)',
        'session.boxes(show_kz and use_asia, asia_ses, tz, asia_col, asia_txt, max_days, kz_transp)',
        'session.boxes(show_kz and use_lon, lon_ses, tz, lon_col, lon_txt, max_days, kz_transp)',
        'session.boxes(show_kz and use_nyam, nyam_ses, tz, nyam_col, nyam_txt, max_days, kz_transp)',
        'session.boxes(show_kz and use_nylu, nylu_ses, tz, nylu_col, nylu_txt, max_days, kz_transp)',
        'session.boxes(show_kz and use_nypm, nypm_ses, tz, nypm_col, nypm_txt, max_days, kz_transp)',
        'session.macros(show_macros, "08:20", "08:40", tz, color.silver, "MACRO 08:20", max_days)',
        'session.macros(show_macros, "09:50", "10:10", tz, color.silver, "MACRO 09:50", max_days)',
        'session.macros(show_macros, "10:50", "11:10", tz, color.silver, "MACRO 10:50", max_days)',
        'session.macros(show_macros, "14:50", "15:10", tz, color.silver, "MACRO 14:50", max_days)',
        'session.open(show_open, tz, color.yellow, "00:00 Open", max_days)',
        'session.gaps(show_nwog, "NWOG", tz, color.red, 3)',
        'session.gaps(show_ndog, "NDOG", tz, color.blue, max_days)',
        'ta.fractals(show_frac, frac_len, color.green, color.red)',
      ].join("\n"),
    },
    {
      name: "Dual EMA Crossover",
      code: [
        'indicator("Dual EMA Crossover", overlay=true)',
        'fastLen = input.int(9, "Fast Length")',
        'slowLen = input.int(21, "Slow Length")',
        'fast = ta.ema(close, fastLen)',
        'slow = ta.ema(close, slowLen)',
        'plot(fast, title="Fast EMA", color=color.aqua, linewidth=2)',
        'plot(slow, title="Slow EMA", color=color.orange, linewidth=2)',
        'plotshape(ta.crossover(fast, slow), title="Buy", location="belowbar", color=color.green, text="BUY")',
        'plotshape(ta.crossunder(fast, slow), title="Sell", location="abovebar", color=color.red, text="SELL")',
      ].join("\n"),
    },
    {
      name: "Bollinger + Midline",
      code: [
        'indicator("Custom BB", overlay=true)',
        'len = input.int(20, "Length")',
        'mult = input.float(2.0, "Mult")',
        'basis = ta.sma(close, len)',
        'dev = mult * ta.stdev(close, len)',
        'p1 = plot(basis + dev, title="Upper", color=color.blue)',
        'p2 = plot(basis - dev, title="Lower", color=color.blue)',
        'plot(basis, title="Basis", color=color.orange)',
        'fill(p1, p2, color=color.new(color.blue, 88))',
      ].join("\n"),
    },
    {
      name: "Donchian Breakout Signals",
      code: [
        'indicator("Donchian Breakout", overlay=true)',
        'len = input.int(20, "Channel Length")',
        'hi = ta.highest(high, len)',
        'lo = ta.lowest(low, len)',
        'plot(hi, title="High", color=color.teal)',
        'plot(lo, title="Low", color=color.red)',
        'plot((hi + lo) / 2, title="Mid", color=color.gray)',
      ].join("\n"),
    },
  ];

  function loadPineScripts() {
    try {
      const parsed = JSON.parse(localStorage.getItem(PINE_SCRIPTS_KEY) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  let pineScripts = loadPineScripts();

  function persistPineScripts() {
    try {
      localStorage.setItem(PINE_SCRIPTS_KEY, JSON.stringify(pineScripts));
    } catch {}
  }

  function savePineScript(script) {
    if (script.id) {
      const idx = pineScripts.findIndex((s) => s.id === script.id);
      if (idx >= 0) {
        pineScripts[idx] = { ...pineScripts[idx], ...script, updatedAt: Date.now() };
        persistPineScripts();
        indCache.clear();
        indVersion++;
        return pineScripts[idx];
      }
    }
    const created = {
      id: `pine_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: script.name || "Untitled Script",
      code: script.code || "",
      updatedAt: Date.now(),
    };
    pineScripts.unshift(created);
    persistPineScripts();
    return created;
  }

  function deletePineScript(id) {
    pineScripts = pineScripts.filter((s) => s.id !== id);
    persistPineScripts();
    const before = indicators.length;
    indicators = indicators.filter((x) => !(x.type === "pine" && x.params && x.params.scriptId === id));
    if (indicators.length !== before) saveIndicators();
  }

  function hexWithAlpha(hex, transp) {
    const t = Math.max(0, Math.min(100, Number(transp) || 0));
    const alpha = +(1 - t / 100).toFixed(3);
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "#2962ff"));
    if (!m) return `rgba(41,98,255,${alpha})`;
    const num = parseInt(m[1], 16);
    return `rgba(${(num >> 16) & 255},${(num >> 8) & 255},${num & 255},${alpha})`;
  }

  function isSeriesVal(v) {
    return v instanceof Float64Array;
  }

  function makeSeriesOp(a, b, fn, n) {
    const isA = isSeriesVal(a);
    const isB = isSeriesVal(b);
    if (!isA && !isB) return fn(a, b);
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      out[i] = fn(isA ? a[i] : a, isB ? b[i] : b);
    }
    return out;
  }

  function tokenizePineLine(line) {
    const tokens = [];
    let i = 0;
    while (i < line.length) {
      const ch = line[i];
      if (ch === " " || ch === "\t") { i++; continue; }
      if (ch === "/" && line[i + 1] === "/") break;
      if (ch === '"' || ch === "'") {
        const q = ch;
        let s = "";
        i++;
        while (i < line.length && line[i] !== q) {
          if (line[i] === "\\" && i + 1 < line.length) { s += line[i + 1]; i += 2; }
          else { s += line[i]; i++; }
        }
        i++;
        tokens.push({ t: "str", v: s });
        continue;
      }
      if (/\d/.test(ch) || (ch === "." && /\d/.test(line[i + 1] || ""))) {
        let num = "";
        while (i < line.length && /[\d.]/.test(line[i])) { num += line[i]; i++; }
        tokens.push({ t: "num", v: parseFloat(num) });
        continue;
      }
      if (/[a-zA-Z_]/.test(ch)) {
        let id = "";
        while (i < line.length && /[a-zA-Z0-9_]/.test(line[i])) { id += line[i]; i++; }
        tokens.push({ t: "id", v: id });
        continue;
      }
      const two = line.slice(i, i + 2);
      if ([":=", "==", "!=", "<=", ">=", "&&", "||"].includes(two)) {
        tokens.push({ t: "op", v: two });
        i += 2;
        continue;
      }
      tokens.push({ t: "op", v: ch });
      i++;
    }
    return tokens;
  }

  function parsePineProgram(code) {
    const rawLines = String(code || "").split(/\r?\n/);
    const stmts = [];
    const typeWords = new Set(["var", "varip", "int", "float", "bool", "string", "color", "series", "simple", "const"]);

    for (let idx = 0; idx < rawLines.length; idx++) {
      let line = rawLines[idx];
      const cIdx = line.indexOf("//");
      if (cIdx >= 0) {
        let inS = null;
        let cut = -1;
        for (let k = 0; k < line.length - 1; k++) {
          const ch = line[k];
          if (inS) { if (ch === inS && line[k - 1] !== "\\") inS = null; }
          else if (ch === '"' || ch === "'") inS = ch;
          else if (ch === "/" && line[k + 1] === "/") { cut = k; break; }
        }
        if (cut >= 0) line = line.slice(0, cut);
      }
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (/^(indicator|study|strategy|type|method|import|export)\b/.test(trimmed)) continue;

      const tokens = tokenizePineLine(trimmed);
      if (!tokens.length) continue;

      let pos = 0;
      while (pos < tokens.length && tokens[pos].t === "id" && typeWords.has(tokens[pos].v)) {
        pos++;
      }
      if (pos >= tokens.length) continue;

      if (
        tokens[pos].t === "id" &&
        pos + 1 < tokens.length &&
        tokens[pos + 1].t === "op" &&
        (tokens[pos + 1].v === "=" || tokens[pos + 1].v === ":=")
      ) {
        const name = tokens[pos].v;
        const exprTokens = tokens.slice(pos + 2);
        if (exprTokens.length) stmts.push({ kind: "assign", name, tokens: exprTokens, line: idx + 1 });
      } else {
        stmts.push({ kind: "expr", tokens: tokens.slice(pos), line: idx + 1 });
      }
    }
    return stmts;
  }

  function evalPineTokens(tokens, env, n) {
    let pos = 0;
    const peek = () => tokens[pos];
    const next = () => tokens[pos++];

    function parseTernary() {
      const cond = parseOr();
      if (peek() && peek().t === "op" && peek().v === "?") {
        next();
        const a = parseTernary();
        if (peek() && peek().t === "op" && peek().v === ":") next();
        const b = parseTernary();
        if (isSeriesVal(cond) || isSeriesVal(a) || isSeriesVal(b)) {
          const out = new Float64Array(n);
          for (let i = 0; i < n; i++) {
            const cv = isSeriesVal(cond) ? cond[i] : cond;
            out[i] = cv ? (isSeriesVal(a) ? a[i] : a) : (isSeriesVal(b) ? b[i] : b);
          }
          return out;
        }
        return cond ? a : b;
      }
      return cond;
    }

    function parseOr() {
      let left = parseAnd();
      while (peek() && ((peek().t === "id" && peek().v === "or") || (peek().t === "op" && peek().v === "||"))) {
        next();
        const right = parseAnd();
        left = makeSeriesOp(left, right, (a, b) => (a || b ? 1 : 0), n);
      }
      return left;
    }

    function parseAnd() {
      let left = parseCompare();
      while (peek() && ((peek().t === "id" && peek().v === "and") || (peek().t === "op" && peek().v === "&&"))) {
        next();
        const right = parseCompare();
        left = makeSeriesOp(left, right, (a, b) => (a && b ? 1 : 0), n);
      }
      return left;
    }

    function parseCompare() {
      let left = parseAdd();
      while (peek() && peek().t === "op" && ["==", "!=", "<", ">", "<=", ">="].includes(peek().v)) {
        const op = next().v;
        const right = parseAdd();
        if (op === "==") left = makeSeriesOp(left, right, (a, b) => (a === b ? 1 : 0), n);
        else if (op === "!=") left = makeSeriesOp(left, right, (a, b) => (a !== b ? 1 : 0), n);
        else if (op === "<") left = makeSeriesOp(left, right, (a, b) => (a < b ? 1 : 0), n);
        else if (op === ">") left = makeSeriesOp(left, right, (a, b) => (a > b ? 1 : 0), n);
        else if (op === "<=") left = makeSeriesOp(left, right, (a, b) => (a <= b ? 1 : 0), n);
        else if (op === ">=") left = makeSeriesOp(left, right, (a, b) => (a >= b ? 1 : 0), n);
      }
      return left;
    }

    function parseAdd() {
      let left = parseMul();
      while (peek() && peek().t === "op" && (peek().v === "+" || peek().v === "-")) {
        const op = next().v;
        const right = parseMul();
        left = op === "+"
          ? makeSeriesOp(left, right, (a, b) => a + b, n)
          : makeSeriesOp(left, right, (a, b) => a - b, n);
      }
      return left;
    }

    function parseMul() {
      let left = parseUnary();
      while (peek() && peek().t === "op" && (peek().v === "*" || peek().v === "/" || peek().v === "%")) {
        const op = next().v;
        const right = parseUnary();
        if (op === "*") left = makeSeriesOp(left, right, (a, b) => a * b, n);
        else if (op === "/") left = makeSeriesOp(left, right, (a, b) => (b ? a / b : NaN), n);
        else left = makeSeriesOp(left, right, (a, b) => (b ? a % b : NaN), n);
      }
      return left;
    }

    function parseUnary() {
      if (peek() && peek().t === "op" && peek().v === "-") {
        next();
        const v = parseUnary();
        return makeSeriesOp(v, 0, (a) => -a, n);
      }
      if (peek() && ((peek().t === "id" && peek().v === "not") || (peek().t === "op" && peek().v === "!"))) {
        next();
        const v = parseUnary();
        return makeSeriesOp(v, 0, (a) => (a ? 0 : 1), n);
      }
      return parsePostfix();
    }

    function parsePostfix() {
      let val = parsePrimary();
      while (peek()) {
        if (peek().t === "op" && peek().v === ".") {
          next();
          const prop = next();
          if (val && prop && prop.t === "id") val = val[prop.v];
          else val = undefined;
        } else if (peek().t === "op" && peek().v === "(") {
          next();
          const posArgs = [];
          const kwArgs = {};
          while (peek() && !(peek().t === "op" && peek().v === ")")) {
            if (
              peek().t === "id" &&
              tokens[pos + 1] &&
              tokens[pos + 1].t === "op" &&
              tokens[pos + 1].v === "="
            ) {
              const k = next().v;
              next();
              kwArgs[k] = parseTernary();
            } else {
              posArgs.push(parseTernary());
            }
            if (peek() && peek().t === "op" && peek().v === ",") next();
          }
          if (peek() && peek().t === "op" && peek().v === ")") next();
          if (typeof val === "function") {
            val = val.__pineKw ? val(posArgs, kwArgs) : val(...posArgs);
          } else {
            val = undefined;
          }
        } else if (peek().t === "op" && peek().v === "[") {
          next();
          const idxVal = Math.round(Number(parseTernary()) || 0);
          if (peek() && peek().t === "op" && peek().v === "]") next();
          if (isSeriesVal(val)) {
            const out = new Float64Array(n).fill(NaN);
            for (let i = idxVal; i < n; i++) out[i] = val[i - idxVal];
            val = out;
          } else if (Array.isArray(val)) {
            val = val[idxVal];
          }
        } else {
          break;
        }
      }
      return val;
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) return undefined;
      if (tok.t === "num" || tok.t === "str") { next(); return tok.v; }
      if (tok.t === "id") {
        next();
        if (tok.v === "true") return true;
        if (tok.v === "false") return false;
        if (tok.v === "na") return NaN;
        return env[tok.v];
      }
      if (tok.t === "op" && tok.v === "(") {
        next();
        const v = parseTernary();
        if (peek() && peek().t === "op" && peek().v === ")") next();
        return v;
      }
      if (tok.t === "op" && tok.v === "[") {
        next();
        const arr = [];
        while (peek() && !(peek().t === "op" && peek().v === "]")) {
          arr.push(parseTernary());
          if (peek() && peek().t === "op" && peek().v === ",") next();
        }
        if (peek() && peek().t === "op" && peek().v === "]") next();
        return arr;
      }
      next();
      return undefined;
    }

    return parseTernary();
  }

  function resolvePineColorTokens(toks, startIdx) {
    const t0 = toks[startIdx];
    if (!t0) return "#2962ff";
    if (t0.t === "str" && /^#[0-9a-f]{3,8}$/i.test(t0.v)) return t0.v;
    if (t0.t === "op" && t0.v === "#" && toks[startIdx + 1]) {
      return `#${String(toks[startIdx + 1].v).slice(0, 6)}`;
    }
    if (t0.t === "id" && t0.v === "color" && toks[startIdx + 1] && toks[startIdx + 1].v === "." && toks[startIdx + 2]) {
      const cname = toks[startIdx + 2].v;
      if (PINE_COLORS[cname]) return PINE_COLORS[cname];
      if (cname === "new" && toks[startIdx + 3] && toks[startIdx + 3].v === "(") {
        return resolvePineColorTokens(toks, startIdx + 4);
      }
    }
    return "#2962ff";
  }

  function extractPineInputs(code) {
    const stmts = parsePineProgram(code);
    const fields = [];
    const strVars = {};

    const resolveStr = (tok) => {
      if (!tok) return "";
      if (tok.t === "str") return tok.v;
      if (tok.t === "id" && strVars[tok.v] !== undefined) return strVars[tok.v];
      return "";
    };

    for (const st of stmts) {
      if (!st.tokens.length) continue;
      if (st.kind === "assign" && st.tokens.length === 1 && st.tokens[0].t === "str") {
        strVars[st.name] = st.tokens[0].v;
        continue;
      }
      const toks = st.tokens;
      let inpIdx = -1;
      for (let t = 0; t < toks.length - 2; t++) {
        if (toks[t].t === "id" && toks[t].v === "input") {
          if (toks[t + 1].v === "(" || (toks[t + 1].v === "." && toks[t + 2].t === "id" && toks[t + 3] && toks[t + 3].v === "(")) {
            inpIdx = t;
            break;
          }
        }
      }
      if (inpIdx < 0) continue;

      let varKey = st.kind === "assign" ? st.name : `inp_${fields.length}`;
      if (st.kind === "expr") {
        const eqIdx = toks.findIndex((x) => x.t === "op" && (x.v === "=" || x.v === ":="));
        if (eqIdx > 0 && eqIdx < inpIdx) {
          varKey = toks.slice(0, eqIdx).map((x) => x.v).join("");
        }
      }

      let kind = "float";
      let openIdx = inpIdx + 1;
      if (toks[inpIdx + 1] && toks[inpIdx + 1].v === "." && toks[inpIdx + 2] && toks[inpIdx + 2].t === "id") {
        kind = toks[inpIdx + 2].v;
        openIdx = inpIdx + 3;
      }
      if (!toks[openIdx] || toks[openIdx].v !== "(") continue;
      let closeIdx = openIdx + 1;
      let pDepth = 1;
      while (closeIdx < toks.length && pDepth > 0) {
        if (toks[closeIdx].t === "op" && toks[closeIdx].v === "(") pDepth++;
        else if (toks[closeIdx].t === "op" && toks[closeIdx].v === ")") pDepth--;
        if (pDepth > 0) closeIdx++;
      }
      const inner = toks.slice(openIdx + 1, closeIdx);

      /** @type {any} */
      let defVal = 0;
      if (kind === "color") {
        defVal = resolvePineColorTokens(inner, 0);
      } else if (inner[0]) {
        defVal = inner[0].v;
        if (inner[0].t === "id" && (inner[0].v === "true" || inner[0].v === "false")) defVal = inner[0].v === "true";
      }

      let label = null;
      let group = "";
      let inline = "";
      let tooltip = "";
      let options = null;

      let depth = 0;
      let argIdx = 0;
      for (let k = 0; k < inner.length; k++) {
        const tk = inner[k];
        if (tk.t === "op" && (tk.v === "(" || tk.v === "[")) { depth++; continue; }
        if (tk.t === "op" && (tk.v === ")" || tk.v === "]")) { depth = Math.max(0, depth - 1); continue; }
        if (depth === 0 && tk.t === "op" && tk.v === ",") {
          argIdx++;
          if (argIdx === 1 && inner[k + 1] && inner[k + 1].t === "str") {
            label = inner[k + 1].v;
          }
          continue;
        }
        if (depth === 0 && tk.t === "id" && inner[k + 1] && inner[k + 1].t === "op" && inner[k + 1].v === "=") {
          const key = tk.v;
          const valTok = inner[k + 2];
          if (key === "title" && valTok) label = resolveStr(valTok);
          else if (key === "group" && valTok) group = resolveStr(valTok);
          else if (key === "inline" && valTok) inline = resolveStr(valTok);
          else if (key === "tooltip" && valTok) tooltip = resolveStr(valTok);
          else if (key === "defval" && valTok) {
            if (kind === "color") defVal = resolvePineColorTokens(inner, k + 2);
            else if (valTok.t === "id" && (valTok.v === "true" || valTok.v === "false")) defVal = valTok.v === "true";
            else defVal = valTok.v;
          } else if (key === "options" && valTok && valTok.t === "op" && valTok.v === "[") {
            options = [];
            let j = k + 3;
            while (j < inner.length && !(inner[j].t === "op" && inner[j].v === "]")) {
              if (inner[j].t === "str" || inner[j].t === "num") options.push(String(inner[j].v));
              j++;
            }
          }
        }
      }

      const hasExplicitEmptyLabel = label === "";
      const displayLabel = label === null ? varKey.replace(/[_.]/g, " ") : label;
      const fieldType =
        options && options.length ? "select" :
        kind === "bool" ? "checkbox" :
        kind === "color" ? "color" :
        kind === "source" ? "source" :
        kind === "int" || kind === "float" ? "number" : "text";
      fields.push({
        key: varKey,
        type: fieldType,
        label: displayLabel,
        hideLabel: hasExplicitEmptyLabel,
        group,
        inline,
        tooltip,
        options,
        defVal,
        step: kind === "int" ? 1 : 0.1,
      });
    }
    return fields;
  }

  function createPineRuntime(data, inputOverrides) {
    const n = data.count;
    const hl2 = new Float64Array(n);
    const hlc3 = new Float64Array(n);
    const ohlc4 = new Float64Array(n);
    const bar_index = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      hl2[i] = (data.h[i] + data.l[i]) * 0.5;
      hlc3[i] = (data.h[i] + data.l[i] + data.c[i]) / 3;
      ohlc4[i] = (data.o[i] + data.h[i] + data.l[i] + data.c[i]) * 0.25;
      bar_index[i] = i;
    }

    const toSeries = (v) => {
      if (isSeriesVal(v)) return v;
      const arr = new Float64Array(n);
      arr.fill(Number(v));
      return arr;
    };

    const ta = {
      sma: (src, len) => calcSMA(toSeries(src), len),
      ema: (src, len) => calcEMA(toSeries(src), len),
      wma: (src, len) => calcWMA(toSeries(src), len),
      rma: (src, len) => calcRMA(toSeries(src), len),
      hma: (src, len) => calcHMA(toSeries(src), len),
      vwma: (src, len) => calcVWMA(toSeries(src), data.v, len),
      tr: () => calcTR(data),
      atr: (len) => calcRMA(calcTR(data), len),
      stdev: (src, len) => {
        const s = toSeries(src);
        const L = Math.max(2, Math.round(len || 20));
        const m = calcSMA(s, L);
        const out = new Float64Array(n).fill(NaN);
        for (let i = L - 1; i < n; i++) {
          if (!Number.isFinite(m[i])) continue;
          let sum = 0;
          for (let j = 0; j < L; j++) { const d = s[i - j] - m[i]; sum += d * d; }
          out[i] = Math.sqrt(sum / L);
        }
        return out;
      },
      highest: (src, len) => {
        const s = toSeries(src);
        const L = Math.max(1, Math.round(len || 14));
        const out = new Float64Array(n).fill(NaN);
        for (let i = L - 1; i < n; i++) {
          let mx = -Infinity;
          for (let j = 0; j < L; j++) if (s[i - j] > mx) mx = s[i - j];
          out[i] = mx;
        }
        return out;
      },
      lowest: (src, len) => {
        const s = toSeries(src);
        const L = Math.max(1, Math.round(len || 14));
        const out = new Float64Array(n).fill(NaN);
        for (let i = L - 1; i < n; i++) {
          let mn = Infinity;
          for (let j = 0; j < L; j++) if (s[i - j] < mn) mn = s[i - j];
          out[i] = mn;
        }
        return out;
      },
      crossover: (a, b) => {
        const sa = toSeries(a);
        const sb = toSeries(b);
        const out = new Float64Array(n);
        for (let i = 1; i < n; i++) out[i] = sa[i] > sb[i] && sa[i - 1] <= sb[i - 1] ? 1 : 0;
        return out;
      },
      crossunder: (a, b) => {
        const sa = toSeries(a);
        const sb = toSeries(b);
        const out = new Float64Array(n);
        for (let i = 1; i < n; i++) out[i] = sa[i] < sb[i] && sa[i - 1] >= sb[i - 1] ? 1 : 0;
        return out;
      },
      vwap: () => {
        const res = calcIndicatorData({ type: "vwap", params: {} }, data);
        return res ? res.values : new Float64Array(n).fill(NaN);
      },
      shift: (src, bars) => {
        const s = toSeries(src);
        const k = Math.max(0, Math.round(bars || 1));
        const out = new Float64Array(n).fill(NaN);
        for (let i = k; i < n; i++) out[i] = s[i - k];
        return out;
      },
      add: (a, b) => makeSeriesOp(a, b, (x, y) => x + y, n),
      sub: (a, b) => makeSeriesOp(a, b, (x, y) => x - y, n),
      mul: (a, b) => makeSeriesOp(a, b, (x, y) => x * y, n),
      div: (a, b) => makeSeriesOp(a, b, (x, y) => (y ? x / y : NaN), n),
    };

    const math = {
      abs: (x) => makeSeriesOp(x, 0, (a) => Math.abs(a), n),
      max: (a, b) => makeSeriesOp(a, b, (x, y) => Math.max(x, y), n),
      min: (a, b) => makeSeriesOp(a, b, (x, y) => Math.min(x, y), n),
      sqrt: (x) => makeSeriesOp(x, 0, (a) => Math.sqrt(a), n),
      pow: (a, b) => makeSeriesOp(a, b, (x, y) => Math.pow(x, y), n),
      round: (x) => makeSeriesOp(x, 0, (a) => Math.round(a), n),
      floor: (x) => makeSeriesOp(x, 0, (a) => Math.floor(a), n),
      ceil: (x) => makeSeriesOp(x, 0, (a) => Math.ceil(a), n),
      avg: (a, b) => makeSeriesOp(a, b, (x, y) => (x + y) * 0.5, n),
    };

    const color = { ...PINE_COLORS, new: (c, transp) => hexWithAlpha(c, transp) };
    const overrides = inputOverrides || {};
    let currentAssignName = null;
    const mkKw = (fn) => { fn.__pineKw = true; return fn; };
    const inputFn = mkKw((pos, kw) => {
      if (currentAssignName && overrides[currentAssignName] !== undefined) return overrides[currentAssignName];
      return kw.defval !== undefined ? kw.defval : pos[0];
    });
    const input = Object.assign(inputFn, {
      int: inputFn,
      float: inputFn,
      bool: inputFn,
      color: inputFn,
      source: inputFn,
      string: inputFn,
      session: inputFn,
      timeframe: inputFn,
    });

    const plots = [];
    const fills = [];
    const hlines = [];
    const signals = [];
    const boxes = [];
    const lines = [];

    const tzCache = new Map();
    const getBarTz = (tzName) => {
      const key = tzName || "America/New_York";
      if (tzCache.has(key)) return tzCache.get(key);
      const startScan = Math.max(0, n - 1800);
      const arr = new Array(n);
      const isGmt = key.startsWith("GMT");
      const gmtOff = isGmt ? (parseInt(key.slice(3), 10) || 0) : 0;
      const fmt = !isGmt ? new Intl.DateTimeFormat("en-US", {
        timeZone: key,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }) : null;
      const dowMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      for (let i = startScan; i < n; i++) {
        if (!Number.isFinite(data.t[i])) continue;
        if (isGmt) {
          const d = new Date(data.t[i] * 1000 + gmtOff * 3600000);
          arr[i] = { dayKey: Math.floor((data.t[i] + gmtOff * 3600) / 86400), dow: d.getUTCDay(), h: d.getUTCHours(), m: d.getUTCMinutes() };
        } else {
          try {
            const parts = {};
            for (const pt of fmt.formatToParts(new Date(data.t[i] * 1000))) parts[pt.type] = pt.value;
            arr[i] = { dayKey: `${parts.year}-${parts.month}-${parts.day}`, dow: dowMap[parts.weekday] ?? 0, h: parseInt(parts.hour, 10) % 24, m: parseInt(parts.minute, 10) || 0 };
          } catch {}
        }
      }
      tzCache.set(key, { startScan, arr });
      return { startScan, arr };
    };

    const parseHM = (s) => {
      const clean = String(s || "0000").replace(":", "");
      const h = parseInt(clean.slice(0, 2), 10) || 0;
      const m = parseInt(clean.slice(2, 4), 10) || 0;
      return h * 60 + m;
    };

    const session = {
      boxes: (enabled, sesStr, tz, col, label, maxDays, transp) => {
        if (!enabled) return;
        const [sPart, ePart] = String(sesStr || "0000-0100").split("-");
        const sMin = parseHM(sPart);
        const eMin = parseHM(ePart);
        const { startScan, arr } = getBarTz(tz);
        const op = Math.max(0.02, Math.min(0.6, (100 - (Number(transp) ?? 88)) / 100));
        const list = [];
        let cur = null;
        for (let i = startScan; i < n; i++) {
          const bi = arr[i];
          if (!bi) continue;
          const hm = bi.h * 60 + bi.m;
          const inside = sMin <= eMin ? (hm >= sMin && hm < eMin) : (hm >= sMin || hm < eMin);
          if (inside) {
            if (!cur) cur = { x0: i, x1: i, top: data.h[i], bot: data.l[i], color: col || "#2962ff", label: label || "", opacity: op };
            else { cur.x1 = i; if (data.h[i] > cur.top) cur.top = data.h[i]; if (data.l[i] < cur.bot) cur.bot = data.l[i]; }
          } else if (cur) { list.push(cur); cur = null; }
        }
        if (cur) list.push(cur);
        for (const b of list.slice(-Math.max(1, Math.round(maxDays || 2)))) boxes.push(b);
      },
      macros: (enabled, startStr, endStr, tz, col, label, maxDays) => {
        if (!enabled) return;
        const sMin = parseHM(startStr);
        const eMin = parseHM(endStr);
        const { startScan, arr } = getBarTz(tz);
        const list = [];
        let cur = null;
        for (let i = startScan; i < n; i++) {
          const bi = arr[i];
          if (!bi) continue;
          const hm = bi.h * 60 + bi.m;
          if (hm >= sMin && hm <= eMin) {
            if (!cur) cur = { x0: i, x1: i, top: data.h[i], bot: data.l[i] };
            else { cur.x1 = i; if (data.h[i] > cur.top) cur.top = data.h[i]; if (data.l[i] < cur.bot) cur.bot = data.l[i]; }
          } else if (cur) { list.push(cur); cur = null; }
        }
        if (cur) list.push(cur);
        for (const seg of list.slice(-Math.max(1, Math.round(maxDays || 2)))) {
          const dist = 0.5;
          const lbl = `MACRO\n${startStr}-${endStr}`;
          lines.push({ x0: seg.x0, y0: seg.top + dist, x1: seg.x1, y1: seg.top + dist, color: col || "#131722", width: 2, style: "solid", label: lbl });
          lines.push({ x0: seg.x0, y0: seg.bot - dist, x1: seg.x1, y1: seg.bot - dist, color: col || "#131722", width: 2, style: "solid", label: "" });
        }
      },
      open: (enabled, tz, col, label, maxDays) => {
        if (!enabled) return;
        const { startScan, arr } = getBarTz(tz);
        const opens = [];
        let prevDay = null;
        for (let i = startScan; i < n; i++) {
          const bi = arr[i];
          if (!bi) continue;
          if (prevDay !== null && bi.dayKey !== prevDay) {
            opens.push({ x0: i, y0: data.o[i], x1: n - 1, y1: data.o[i], color: col || "#131722", width: 1, style: "dotted", label: label || "00:00", labelPos: "right" });
          }
          prevDay = bi.dayKey;
        }
        for (const op of opens.slice(-Math.max(1, Math.round(maxDays || 2)))) lines.push(op);
      },
      gaps: (enabled, kind, tz, col, maxCount) => {
        if (!enabled) return;
        const { startScan, arr } = getBarTz(tz);
        const isWeek = String(kind || "").toUpperCase() === "NWOG";
        const found = [];
        let prevDay = null;
        for (let i = Math.max(1, startScan); i < n; i++) {
          const bi = arr[i];
          if (!bi) continue;
          if (prevDay !== null && bi.dayKey !== prevDay && data.o[i] !== data.c[i - 1]) {
            if ((isWeek && bi.dow === 0) || (!isWeek && bi.dow !== 0)) {
              const top = Math.max(data.o[i], data.c[i - 1]);
              const bot = Math.min(data.o[i], data.c[i - 1]);
              found.push({ x0: i, x1: n - 1, top, bot, mid: (top + bot) * 0.5 });
            }
          }
          prevDay = bi.dayKey;
        }
        for (const g of found.slice(-Math.max(1, Math.round(maxCount || 3)))) {
          const gCol = col || "#2962ff";
          const gLbl = isWeek ? "NWOG" : "NDOG ETH";
          boxes.push({ x0: g.x0, x1: g.x1, top: g.top, bot: g.bot, color: gCol, label: "", opacity: 0.1, borderWidth: 0 });
          lines.push({ x0: g.x0, y0: g.top, x1: g.x1, y1: g.top, color: gCol, width: 1, style: "solid", label: "" });
          lines.push({ x0: g.x0, y0: g.bot, x1: g.x1, y1: g.bot, color: gCol, width: 1, style: "solid", label: "" });
          lines.push({ x0: g.x0, y0: g.mid, x1: g.x1, y1: g.mid, color: gCol, width: 1, style: "dotted", label: gLbl, labelColor: "#131722", labelPos: "right" });
        }
      },
    };

    ta.fractals = (enabled, len, hiCol, loCol) => {
      if (!enabled) return;
      const L = Math.max(2, Math.round(len || 3));
      const fStart = Math.max(L, n - 1200);
      for (let i = fStart; i < n - L; i++) {
        let isH = true, isL = true;
        for (let j = 1; j <= L; j++) {
          if (data.h[i] <= data.h[i - j] || data.h[i] <= data.h[i + j]) isH = false;
          if (data.l[i] >= data.l[i - j] || data.l[i] >= data.l[i + j]) isL = false;
        }
        if (isH) signals.push({ idx: i, above: true, color: hiCol || "#089981", char: "⮝", text: "" });
        if (isL) signals.push({ idx: i, above: false, color: loCol || "#131722", char: "⮟", text: "" });
      }
    };

    const box = {
      new: (x0, top, x1, bot, col, text, opacity) => {
        boxes.push({ x0: Math.round(x0), x1: Math.round(x1), top, bot, color: col || "#2962ff", label: text || "", opacity: opacity ?? 0.14 });
      },
    };
    const line = {
      new: (x0, y0, x1, y1, col, width, style, label) => {
        lines.push({ x0: Math.round(x0), y0, x1: Math.round(x1), y1, color: col || "#2962ff", width: width || 1.4, style: style || "solid", label: label || "" });
      },
    };

    const plot = mkKw((pos, opts) => {
      const series = toSeries(opts.series !== undefined ? opts.series : pos[0]);
      const p = {
        values: series,
        title: opts.title || pos[1] || `Plot ${plots.length + 1}`,
        color: opts.color || pos[2] || IND_PALETTE[plots.length % IND_PALETTE.length],
        lineWidth: Number(opts.linewidth || opts.lineWidth || pos[3]) || 1.8,
        offset: Math.round(Number(opts.offset) || 0),
      };
      plots.push(p);
      return p;
    });

    const fill = mkKw((pos, opts) => {
      const p1 = pos[0] || opts.plot1;
      const p2 = pos[1] || opts.plot2;
      if (p1 && p2 && p1.values && p2.values) {
        fills.push({ upper: p1.values, lower: p2.values, color: opts.color || pos[2] || "rgba(41,98,255,0.12)" });
      }
    });

    const hline = mkKw((pos, opts) => {
      const price = Number(opts.price !== undefined ? opts.price : pos[0]);
      if (Number.isFinite(price)) {
        hlines.push({ price, title: opts.title || pos[1] || "", color: opts.color || pos[2] || "#787b86" });
      }
    });

    const plotshape = mkKw((pos, opts) => {
      const cond = toSeries(opts.series !== undefined ? opts.series : pos[0]);
      const loc = String(opts.location || "abovebar").toLowerCase();
      const col = opts.color || "#2962ff";
      const text = opts.text || opts.title || "";
      for (let i = 0; i < n; i++) {
        if (cond[i]) signals.push({ idx: i, above: !loc.includes("below"), color: col, text });
      }
    });

    const bgcolor = mkKw(() => {});

    return {
      setAssignName: (name) => { currentAssignName = name; },
      env: {
        open: data.o,
        high: data.h,
        low: data.l,
        close: data.c,
        volume: data.v,
        time: data.t,
        hl2,
        hlc3,
        ohlc4,
        bar_index,
        na: NaN,
        ta,
        math,
        color,
        input,
        session,
        box,
        line,
        plot,
        fill,
        hline,
        plotshape,
        bgcolor,
      },
      result: { kind: "pine", plots, fills, hlines, signals, boxes, lines },
    };
  }

  function compilePineScript(code) {
    try {
      const stmts = parsePineProgram(code);
      return { ok: true, stmts };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  }

  const pineHostCache = new Map();
  const pineHostPending = new Set();
  const pineHostLastGood = new Map();
  const pineHostMeta = new Map();
  const pineHostLastRunAt = new Map();
  const pineHostActiveScope = new Set();

  function hashPineCode(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  window.__TV_DRAW_PINE_RESOLVE__ = function (res) {
    if (!res || !res.reqId) return;
    const reqId = res.reqId;
    pineHostPending.delete(reqId);
    const meta = pineHostMeta.get(reqId);
    pineHostMeta.delete(reqId);
    if (!meta) return;
    pineHostActiveScope.delete(meta.scopeKey);
    if (typeof setIndicatorLoadingState === "function") setIndicatorLoadingState(pineHostActiveScope.size > 0);
    if (!res.ok) {
      pineHostCache.set(reqId, { kind: "pine", plots: [], fills: [], hlines: [], signals: [], boxes: [], lines: [], error: res.error || "PineTS error" });
      if (typeof overlayLog === "function") overlayLog("warn", "PINETS", res.error || "PineTS error");
      return;
    }
    const { totalCount, barOffset, firstIdx, scopeKey } = meta;
    const plots = (res.plots || []).map((pl) => {
      const arr = new Float64Array(totalCount).fill(NaN);
      const vals = pl.values || [];
      for (let i = 0; i < vals.length; i++) {
        const dst = barOffset + i;
        if (dst >= 0 && dst < totalCount && typeof vals[i] === "number") arr[dst] = vals[i];
      }
      return { title: pl.title, color: pl.color, lineWidth: pl.lineWidth || 1.8, offset: pl.offset || 0, values: arr };
    });
    const toAbs = (x, xloc) => (xloc === "bt" || xloc === "bar_time" ? x : firstIdx + barOffset + x);
    const boxes = (res.boxes || []).map((b) => ({
      ...b,
      absIdx: !(b.xloc === "bt" || b.xloc === "bar_time"),
      x0: toAbs(b.x0, b.xloc),
      x1: toAbs(b.x1, b.xloc),
    }));
    const lines = (res.lines || []).map((l) => ({
      ...l,
      absIdx: !(l.xloc === "bt" || l.xloc === "bar_time"),
      x0: toAbs(l.x0, l.xloc),
      x1: toAbs(l.x1, l.xloc),
    }));
    const signals = (res.signals || []).map((s) => ({
      ...s,
      absIdx: !(s.xloc === "bt" || s.xloc === "bar_time"),
      idx: toAbs(s.idx, s.xloc),
    }));
    const tables = Array.isArray(res.tables) ? res.tables : [];
    const normalized = { kind: "pine", plots, fills: [], hlines: [], signals, boxes, lines, tables };
    pineHostCache.set(reqId, normalized);
    if (pineHostCache.size > 16) {
      const oldest = pineHostCache.keys().next().value;
      if (oldest !== undefined) pineHostCache.delete(oldest);
    }
    pineHostLastGood.set(scopeKey, normalized);
    for (const [k, v] of indCache) {
      if (v && v.res && v.res.kind === "pine") indCache.delete(k);
    }
    indVersion++;
  };

  function evalPineScript(code, data, inputOverrides) {
    if (typeof window.tvDrawRunPine === "function" && !String(code || "").includes("session.boxes(")) {
      const codeHash = hashPineCode(String(code || ""));
      const inpHash = hashPineCode(JSON.stringify(inputOverrides || {}));
      const lastT = data.t[data.count - 1] || 0;
      const tf = (typeof lastFrameRes === "string" && lastFrameRes) ? lastFrameRes : "1";
      const sym = (state && state.ticker) || "SYMBOL";
      const scopeKey = `${codeHash}|${sym}|${tf}`;
      const reqId = `${scopeKey}|${inpHash}|${data.count}|${lastT}`;
      if (pineHostCache.has(reqId)) return pineHostCache.get(reqId);
      const now = performance.now();
      const lastAt = pineHostLastRunAt.get(scopeKey) || 0;
      if (!pineHostPending.has(reqId) && !pineHostActiveScope.has(scopeKey) && now - lastAt > 1500) {
        pineHostPending.add(reqId);
        pineHostActiveScope.add(scopeKey);
        if (typeof setIndicatorLoadingState === "function") setIndicatorLoadingState(true);
        pineHostLastRunAt.set(scopeKey, now);
        setTimeout(() => {
          if (pineHostPending.has(reqId)) {
            pineHostPending.delete(reqId);
            pineHostMeta.delete(reqId);
            pineHostActiveScope.delete(scopeKey);
            if (typeof setIndicatorLoadingState === "function") setIndicatorLoadingState(pineHostActiveScope.size > 0);
          }
        }, 12000);
        const maxBars = 10000;
        const barOffset = Math.max(0, data.count - maxBars);
        const bars = [];
        for (let i = barOffset; i < data.count; i++) {
          bars.push([
            Number.isFinite(data.t[i]) ? data.t[i] : 0,
            data.o[i],
            data.h[i],
            data.l[i],
            data.c[i],
            data.v[i],
          ]);
        }
        pineHostMeta.set(reqId, { totalCount: data.count, barOffset, firstIdx: data.firstIdx, scopeKey });
        try {
          window.tvDrawRunPine(JSON.stringify({ reqId, code, bars, tickerId: sym, timeframe: tf, inputs: inputOverrides || {} }));
        } catch {
          pineHostPending.delete(reqId);
          pineHostMeta.delete(reqId);
          pineHostActiveScope.delete(scopeKey);
          if (typeof setIndicatorLoadingState === "function") setIndicatorLoadingState(pineHostActiveScope.size > 0);
        }
      }
      return pineHostLastGood.get(scopeKey) || { kind: "pine", plots: [], fills: [], hlines: [], signals: [], boxes: [], lines: [] };
    }
    const compiled = compilePineScript(code);
    if (!compiled.ok) return { kind: "pine", plots: [], fills: [], hlines: [], signals: [], error: compiled.error };
    try {
      const rt = createPineRuntime(data, inputOverrides);
      for (const st of compiled.stmts) {
        try {
          rt.setAssignName(st.kind === "assign" ? st.name : null);
          const val = evalPineTokens(st.tokens, rt.env, data.count);
          if (st.kind === "assign") rt.env[st.name] = val;
        } catch {}
      }
      return rt.result;
    } catch (err) {
      return { kind: "pine", plots: [], fills: [], hlines: [], signals: [], error: err && err.message ? err.message : String(err) };
    }
  }
