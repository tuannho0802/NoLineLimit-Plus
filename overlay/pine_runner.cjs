const { PineTS } = require("./node_modules/pinets/dist/pinets.min.cjs");

function unwrapDrawingList(entry) {
  if (!entry || !Array.isArray(entry.data) || !entry.data.length) return [];
  const last = entry.data[entry.data.length - 1];
  if (last && Array.isArray(last.value)) return last.value;
  return entry.data;
}

function barIdxToTime(bars, x, xloc) {
  if (xloc === "bt" || xloc === "bar_time" || x > 1e11) return { x, xloc: "bt" };
  const idx = Math.round(x);
  if (bars.length) {
    if (idx >= 0 && idx < bars.length) return { x: bars[idx].openTime, xloc: "bt" };
    if (idx >= bars.length && bars.length >= 2) {
      const dt = bars[bars.length - 1].openTime - bars[bars.length - 2].openTime;
      return { x: bars[bars.length - 1].openTime + (idx - (bars.length - 1)) * dt, xloc: "bt" };
    }
  }
  return { x, xloc: "bi" };
}

function formatPineDatePlaceholders(text, timeMs) {
  if (!text || !text.includes("{0, date")) return text;
  const d = new Date(Number.isFinite(timeMs) && timeMs > 1e11 ? timeMs : Date.now());
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()];
  const formatted = `${mon}, ${d.getUTCDate()} ${d.getUTCFullYear()}`;
  return text.replace(/\{0,\s*date[^}]*\}/g, formatted);
}

function extractDrawings(r, bars) {
  const plots = [];
  const boxes = [];
  const lines = [];
  const signals = [];
  const rawPlots = (r && r.plots) || {};

  for (const [title, entry] of Object.entries(rawPlots)) {
    if (title.startsWith("__")) continue;
    if (!entry || !Array.isArray(entry.data)) continue;
    const firstOpts = (entry.data[0] && entry.data[0].options) || entry.options || {};
    if (firstOpts.char) {
      const off = Math.round(Number(firstOpts.offset) || 0);
      const above = !String(firstOpts.location || "").toLowerCase().includes("below");
      for (let i = 0; i < entry.data.length; i++) {
        const pt = entry.data[i];
        if (pt && pt.value !== null && pt.value !== undefined && pt.value !== false && pt.value !== 0) {
          signals.push({
            idx: i + off,
            xloc: "bi",
            above,
            color: firstOpts.color || "#089981",
            char: String(firstOpts.char),
            text: "",
          });
        }
      }
      continue;
    }
    const vals = entry.data.map((pt) => (pt && typeof pt.value === "number" && Number.isFinite(pt.value) ? pt.value : null));
    plots.push({
      title: firstOpts.title || title,
      color: firstOpts.color || "#2962ff",
      lineWidth: Number(firstOpts.linewidth || firstOpts.lineWidth) || 1.8,
      offset: Math.round(Number(firstOpts.offset) || 0),
      values: vals,
    });
  }

  for (const b of unwrapDrawingList(rawPlots.__boxes__)) {
    if (!b || b._deleted || b.deleted) continue;
    const p0 = barIdxToTime(bars, Number(b.left ?? b.x1), b.xloc || "bi");
    const p1 = barIdxToTime(bars, Number(b.right ?? b.x2), b.xloc || "bi");
    const top = Number(b.top ?? b.y1);
    const bot = Number(b.bottom ?? b.y2);
    if (!Number.isFinite(top) || !Number.isFinite(bot)) continue;
    boxes.push({
      x0: p0.x,
      x1: p1.x,
      xloc: p0.xloc,
      top,
      bot,
      color: b.bgcolor || b.border_color || "#2962ff",
      textColor: b.text_color || b.border_color || "#2962ff",
      borderWidth: Number(b.border_width ?? 0),
      label: b.text || "",
      opacity: 1,
    });
  }

  for (const l of unwrapDrawingList(rawPlots.__lines__)) {
    if (!l || l._deleted || l.deleted) continue;
    const y0 = Number(l.y1);
    const y1 = Number(l.y2);
    if (!Number.isFinite(y0) || !Number.isFinite(y1)) continue;
    const p0 = barIdxToTime(bars, Number(l.x1), l.xloc || "bi");
    const p1 = barIdxToTime(bars, Number(l.x2), l.xloc || "bi");
    lines.push({
      x0: p0.x,
      x1: p1.x,
      xloc: p0.xloc,
      y0,
      y1,
      color: l.color || "#2962ff",
      width: Number(l.width) || 1.2,
      style: String(l.style || "solid").replace("line.style_", "").replace("style_", ""),
      extend: String(l.extend || "none").replace("extend.", ""),
      label: "",
    });
  }

  for (const lb of unwrapDrawingList(rawPlots.__labels__)) {
    if (!lb || lb._deleted || lb.deleted || !lb.text) continue;
    const px = barIdxToTime(bars, Number(lb.x), lb.xloc || "bi");
    signals.push({
      idx: px.x,
      xloc: px.xloc,
      y: Number(lb.y),
      above: String(lb.style || "").includes("down"),
      color: lb.textcolor || lb.color || "#d1d4dc",
      text: formatPineDatePlaceholders(String(lb.text), px.x),
    });
  }

  const tables = [];
  for (const tb of unwrapDrawingList(rawPlots.__tables__)) {
    if (!tb || tb._deleted || tb.deleted || !Array.isArray(tb.cells)) continue;
    const rows = [];
    for (let rIdx = 0; rIdx < tb.cells.length; rIdx++) {
      const row = tb.cells[rIdx];
      if (!Array.isArray(row)) continue;
      const cells = [];
      for (let cIdx = 0; cIdx < row.length; cIdx++) {
        const cell = row[cIdx];
        if (!cell || !cell.text) continue;
        cells.push({
          col: cIdx,
          row: rIdx,
          text: String(cell.text),
          textColor: cell.text_color || "#d1d4dc",
          bgColor: cell.bgcolor || "",
          halign: cell.text_halign || "center",
          size: cell.text_size || "normal",
        });
      }
      if (cells.length) rows.push(cells);
    }
    if (rows.length) {
      tables.push({
        position: String(tb.position || "top_right"),
        bgcolor: tb.bgcolor || "",
        rows,
      });
    }
  }

  return { ok: true, plots, boxes, lines, signals, tables };
}

function formatPineLiteral(val) {
  if (typeof val === "boolean") return val ? "true" : "false";
  if (typeof val === "number") return String(val);
  const s = String(val ?? "");
  if (/^#[0-9a-f]{6,8}$/i.test(s)) return s;
  return JSON.stringify(s);
}

function applyInputOverrides(code, inputs) {
  if (!inputs || typeof inputs !== "object") return code;
  const entries = Object.entries(inputs);
  if (!entries.length) return code;
  const lines = String(code || "").split(/\r?\n/);
  for (const [key, val] of entries) {
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const lineRe = new RegExp(`^(\\s*(?:(?:var|varip|int|float|bool|string|color)\\s+)*${escapedKey}\\s*:?=.*?\\binput(?:\\.\\w+)?\\s*\\()([^,)]+)`);
    const lit = formatPineLiteral(val);
    for (let i = 0; i < lines.length; i++) {
      if (lineRe.test(lines[i])) {
        lines[i] = lines[i].replace(lineRe, (m, prefix, oldArg) => {
          if (/^\s*defval\s*=/.test(oldArg)) return `${prefix}defval = ${lit}`;
          return `${prefix}${lit}`;
        });
        break;
      }
    }
  }
  return lines.join("\n");
}

async function main() {
  const chunks = [];
  for await (const ch of process.stdin) chunks.push(ch);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) {
    process.stdout.write(JSON.stringify({ ok: false, error: "Empty input" }));
    return;
  }
  const req = JSON.parse(raw);
  const rawBars = Array.isArray(req.bars) ? req.bars : [];
  const bars = rawBars.map((b) =>
    Array.isArray(b)
      ? { openTime: b[0] * 1000, open: b[1], high: b[2], low: b[3], close: b[4], volume: b[5] }
      : b
  );
  const finalCode = applyInputOverrides(String(req.code || ""), req.inputs);
  const pt = new PineTS(bars, req.tickerId || "SYMBOL", req.timeframe || "1");
  const result = await pt.run(finalCode);
  const out = extractDrawings(result, bars);
  out.reqId = req.reqId;
  process.stdout.write(JSON.stringify(out));
}

main().catch((err) => {
  process.stdout.write(JSON.stringify({ ok: false, error: err && err.message ? err.message : String(err) }));
});
