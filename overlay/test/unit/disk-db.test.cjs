// Drawings shared by several windows (TradingView Desktop + web tabs in other browsers / Chrome
// profiles): loading honours the launcher's deleted-symbol stamps, and the launcher's merged
// drawings are taken per symbol by time stamp without saving back.
const fs = require("fs");
const path = require("path");
const t = require("./tiny.cjs");

const src = fs.readFileSync(path.join(__dirname, "../../src/core/state.js"), "utf8");
const grab = (re) => {
  const m = src.match(re);
  if (!m) throw new Error("not found: " + re);
  return m[0];
};
const code = [
  grab(/  function loadDb\(\) \{[\s\S]*?\n  \}\n/),
  grab(/  window.__nllApplyDiskDb = [\s\S]*?\n    return res;\n  \};\n/),
].join("\n");

function make(seed, local, extra = {}) {
  const store = { tv_draw_pro_v1: local === undefined ? undefined : JSON.stringify(local) };
  const localStorage = {
    getItem: (k) => (store[k] === undefined ? null : store[k]),
    setItem: (k, v) => { store[k] = String(v); },
  };
  const window = { __TV_DRAW_DISK_SEED__: seed };
  const state = Object.assign({ db: {}, ticker: "BTC", selectedId: null, selectedIds: new Set(), drag: null, draft: null, pathDraft: null }, extra);
  const calls = { refresh: 0 };
  const api = new Function(
    "state", "window", "localStorage", "STORAGE_KEY", "getShapes", "refreshStatus",
    code + "\nreturn { loadDb };"
  )(
    state, window, localStorage, "tv_draw_pro_v1",
    () => (Array.isArray(state.db[state.ticker]) ? state.db[state.ticker] : (state.db[state.ticker] = [])),
    () => { calls.refresh++; },
  );
  return { state, window, store, calls, loadDb: api.loadDb, apply: window.__nllApplyDiskDb };
}

const s = (id) => ({ id, tool: "trend", pts: [] });

t.test("loadDb: a symbol deleted elsewhere does not come back from an older local copy", () => {
  const seed = { __updatedAt: 1000, __tickerUpdatedAt: { A: 1000, Z: 1000 }, A: [s(1)] };
  const local = { __updatedAt: 900, __tickerUpdatedAt: { A: 900, Z: 900 }, A: [s(1), s(2)], Z: [s(3)] };
  const p = make(seed, local);
  p.loadDb();
  t.eq(JSON.stringify(p.state.db.A), JSON.stringify([s(1)]), "newer seed wins A");
  t.ok(!("Z" in p.state.db), "Z stays deleted");
  t.eq(p.state.db.__tickerUpdatedAt.Z, 1000, "tombstone kept");
});

t.test("loadDb: a symbol drawn again after the delete is kept", () => {
  const seed = { __updatedAt: 1000, __tickerUpdatedAt: { Z: 1000 } };
  const local = { __updatedAt: 2000, __tickerUpdatedAt: { Z: 2000 }, Z: [s(9)] };
  const p = make(seed, local);
  p.loadDb();
  t.eq(JSON.stringify(p.state.db.Z), JSON.stringify([s(9)]));
});

t.test("loadDb: without tombstones it behaves as before", () => {
  const seed = { __updatedAt: 100, __tickerUpdatedAt: { A: 100 }, A: [s(1)] };
  const local = { __updatedAt: 200, __tickerUpdatedAt: { B: 200 }, B: [s(2)] };
  const p = make(seed, local);
  p.loadDb();
  t.eq(Object.keys(p.state.db).filter((k) => !k.startsWith("__")).sort().join(","), "A,B");
});

t.test("apply: newer symbols are taken, older ones and unknown local ones kept, nothing saved back", () => {
  const p = make(undefined, undefined);
  p.state.db = { __updatedAt: 500, __tickerUpdatedAt: { BTC: 500, ETH: 300, MINE: 450 }, BTC: [s(1)], ETH: [s(2)], MINE: [s(5)] };
  const disk = { __updatedAt: 600, __tickerUpdatedAt: { BTC: 400, ETH: 600, XAU: 550, OLD: 590 }, BTC: [], ETH: [s(2), s(3)], XAU: [s(4)] };
  const r = p.apply(disk);
  t.eq(r.changed, 2, "ETH and XAU taken");
  t.eq(r.taken.sort().join(","), "ETH,OLD,XAU", "reported to the launcher (tombstone too)");
  t.eq(p.state.db.BTC.length, 1, "own newer BTC kept");
  t.eq(p.state.db.ETH.length, 2);
  t.eq(p.state.db.XAU.length, 1);
  t.eq(p.state.db.MINE.length, 1, "symbol the launcher does not know yet is kept");
  t.eq(p.state.db.__tickerUpdatedAt.ETH, 600);
  t.eq(p.state.db.__tickerUpdatedAt.OLD, 590, "tombstone for an unknown symbol recorded");
  t.ok(p.calls.refresh > 0, "UI refreshed");
  t.eq(JSON.parse(p.store.tv_draw_pro_v1).ETH.length, 2, "profile copy updated");
  const again = p.apply(disk);
  t.eq(again.taken.length, 0, "second push is a no-op");
  t.eq(again.same.sort().join(","), "ETH,OLD,XAU", "and reports what is already the same");
});

t.test("apply: a newer tombstone deletes the symbol", () => {
  const p = make(undefined, undefined);
  p.state.db = { __updatedAt: 500, __tickerUpdatedAt: { Z: 500 }, Z: [s(1)] };
  p.apply({ __updatedAt: 700, __tickerUpdatedAt: { Z: 700 } });
  t.ok(!("Z" in p.state.db));
});

t.test("apply: the symbol being dragged waits, then is taken", () => {
  const p = make(undefined, undefined, { drag: { mode: "move" } });
  p.state.db = { __updatedAt: 500, __tickerUpdatedAt: { BTC: 500 }, BTC: [s(1)] };
  const disk = { __updatedAt: 700, __tickerUpdatedAt: { BTC: 700, ETH: 700 }, BTC: [s(1), s(2)], ETH: [s(3)] };
  const r = p.apply(disk);
  t.eq(r.taken.join(","), "ETH", "only ETH while dragging");
  t.ok(r.waiting, "the launcher is asked to push again");
  t.eq(p.state.db.BTC.length, 1);
  p.state.drag = null;
  const r2 = p.apply(disk);
  t.eq(r2.taken.join(","), "BTC");
  t.ok(!r2.waiting);
  t.eq(p.state.db.BTC.length, 2, "taken after the drag");
});

t.done();
