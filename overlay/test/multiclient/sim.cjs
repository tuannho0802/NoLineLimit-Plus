// Multi-client live-sync simulator for NoLineLimit-Plus.
//
// Runs the REAL overlay code (core/state.js, core/sync.js, draw/hit.js, core/events.js) once per
// simulated TradingView instance (App or a Web page in a browser profile), each in its own vm
// context with its own localStorage, its own sync client id and its own ticker string, against the
// REAL cloud-sync server handler (worker/src/sync.js handleSync) backed by an in-memory store.
// Time is fake: every setTimeout/setInterval (client polls, push debounces, network latency) runs
// on one shared scheduler that the scenarios advance explicitly, so a poll can be made to land
// in the middle of a drag or a draft deterministically.
//
// Point it at another copy of the sources with SRC=<overlay/src dir> and WORKER_SRC=<worker/src dir>.
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { pathToFileURL } = require("url");

const SRC = process.env.SRC || path.join(__dirname, "../../src");
const WORKER_SRC = process.env.WORKER_SRC || path.join(SRC, "../../worker/src");
// Override with CLIENT_FILES=core/state.js,core/sync.js,... if a fix moves code into new files.
const CLIENT_FILES = (process.env.CLIENT_FILES || "core/state.js,core/sync.js,draw/hit.js,core/events.js").split(",").map((s) => s.trim()).filter(Boolean);

// ---------------------------------------------------------------- fake clock + scheduler
const realDateNow = Date.now;
class Scheduler {
  constructor(start = 1_766_000_000_000) {
    this.now = start;
    this.seq = 0;
    this.timers = new Map(); // id -> {t, fn, owner, interval}
    Date.now = () => this.now;
  }
  setTimeout(fn, ms, owner) {
    const id = ++this.seq;
    this.timers.set(id, { t: this.now + Math.max(0, Number(ms) || 0), fn, owner, interval: 0, seq: id });
    return id;
  }
  setInterval(fn, ms, owner) {
    const id = ++this.seq;
    const iv = Math.max(1, Number(ms) || 1);
    this.timers.set(id, { t: this.now + iv, fn, owner, interval: iv, seq: id });
    return id;
  }
  clear(id) { this.timers.delete(id); }
  dropOwner(owner) { for (const [id, t] of this.timers) if (t.owner === owner) this.timers.delete(id); }
  next(limit) {
    let best = null;
    for (const [id, t] of this.timers) {
      if (t.t > limit) continue;
      if (!best || t.t < best.t || (t.t === best.t && t.seq < best.seq)) best = { id, ...t };
    }
    return best;
  }
  async settle() {
    for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r));
  }
  /** Runs every timer due in the next `ms` milliseconds, in time order, settling promises after each. */
  async advance(ms) {
    const target = this.now + ms;
    await this.settle();
    for (let guard = 0; guard < 200000; guard++) {
      const nx = this.next(target);
      if (!nx) break;
      this.now = Math.max(this.now, nx.t);
      const live = this.timers.get(nx.id);
      if (!live) continue;
      if (live.interval) live.t = this.now + live.interval;
      else this.timers.delete(nx.id);
      try {
        const r = nx.fn();
        if (r && typeof r.then === "function") r.catch(() => {});
      } catch (e) {
        if (nx.owner && nx.owner.errors) nx.owner.errors.push(e);
      }
      await this.settle();
      if (nx.owner && typeof nx.owner.watch === "function") nx.owner.watch();
    }
    this.now = target;
    await this.settle();
  }
  /** Advances time in small steps until the promise settles. */
  async until(p, maxMs = 30000, step = 10) {
    let done = false, val, err;
    p.then((v) => { done = true; val = v; }, (e) => { done = true; err = e; });
    await this.settle();
    for (let t = 0; !done && t < maxMs; t += step) await this.advance(step);
    if (!done) throw new Error("timed out waiting for a client promise");
    if (err) throw err;
    return val;
  }
}

// ---------------------------------------------------------------- fake cloud-sync server
async function makeServer(sched) {
  const mod = await import(pathToFileURL(path.join(WORKER_SRC, "sync.js")).href);
  const kv = new Map();
  // Optional storage latency (fake ms). Cloudflare KV / D1 calls take time, so two requests handled
  // at once can interleave their read and write (the handlers do read-modify-write, not compare-and-set).
  const lat = { get: 0, put: 0 };
  // Optional Cloudflare KV rule: one write per key per second, more fail with 429 (the worker then
  // answers 500 from its top-level catch in worker/src/index.js).
  let writeGapMs = 0;
  const lastPut = new Map();
  const wait = (ms) => (ms > 0 ? new Promise((r) => sched.setTimeout(r, ms, null)) : Promise.resolve());
  const env = {
    DOWNLOADS_KV: {
      async get(key) { await wait(lat.get); return kv.has(key) ? kv.get(key) : null; },
      async put(key, value) {
        await wait(lat.put);
        if (writeGapMs && lastPut.has(key) && sched.now - lastPut.get(key) < writeGapMs) throw new Error("KV PUT failed: 429 Too Many Requests");
        lastPut.set(key, sched.now);
        kv.set(key, String(value));
      },
    },
  };
  // Optional D1-like conditional write (worker/src/store.js putIfVersion): compare and set in one step.
  let atomic = false;
  Object.defineProperty(env.DOWNLOADS_KV, "putIfVersion", {
    enumerable: true,
    get: () => (atomic ? async (key, value, _opts, expectedVersion) => {
      await wait(lat.put);
      const cur = kv.has(key) ? JSON.parse(kv.get(key)) : null;
      if (cur && (Number(cur.version) || 1) !== (Number(expectedVersion) || 1)) return false;
      lastPut.set(key, sched.now);
      kv.set(key, String(value));
      return true;
    } : undefined),
  });
  const log = [];
  const server = {
    kv,
    log,
    puts: [],
    setLatency(get, put) { lat.get = get; lat.put = put; },
    setKvWriteLimit(ms) { writeGapMs = ms; },
    setAtomic(on) { atomic = !!on; },
    room(id) { const raw = kv.get(`sync:${id}`); return raw ? JSON.parse(raw) : null; },
    async handle(urlStr, opts, who) {
      const url = new URL(urlStr);
      const init = { method: (opts && opts.method) || "GET", headers: (opts && opts.headers) || {} };
      if (opts && opts.body != null) init.body = opts.body;
      const req = new Request(url, init);
      let res;
      try {
        res = await mod.handleSync(req, env, url);
      } catch (e) {
        // worker/src/index.js: any throw becomes a 500 JSON answer
        res = new Response(JSON.stringify({ error: "Internal server error" }), { status: 500, headers: { "Content-Type": "application/json" } });
      }
      const out = res || new Response("not found", { status: 404 });
      let peek = {};
      try { peek = await out.clone().json(); } catch {}
      let sentVer;
      try { sentVer = opts && opts.body ? JSON.parse(opts.body).expectedVersion : undefined; } catch {}
      if (init.method === "PUT" && opts && opts.body) {
        try { server.puts.push({ t: sched.now, who, status: out.status, shapes: JSON.parse(opts.body).shapes || [] }); } catch {}
      }
      log.push({ t: sched.now, who, method: init.method, path: url.pathname, status: out.status, version: peek.version, expectedVersion: sentVer, shapes: Array.isArray(peek.shapes) ? peek.shapes.length : undefined });
      return out;
    },
  };
  return server;
}

// ---------------------------------------------------------------- browser-ish stubs
function makeAbsorber(onTouch) {
  const U = new Proxy(function () {}, {
    get: (t, k) => (k === Symbol.toPrimitive ? () => "" : k === "then" || k === Symbol.iterator ? undefined : k === "length" ? 0 : U),
    apply: () => U,
    construct: () => U,
    has: () => true,
  });
  return U;
}

function mkEl(name) {
  const listeners = [];
  const el = {
    __name: name,
    __listeners: listeners,
    style: {},
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    textContent: "",
    innerHTML: "",
    children: [],
    contains: () => false,
    closest: () => null,
    matches: () => false,
    appendChild: (c) => c,
    removeChild: (c) => c,
    insertBefore: (c) => c,
    remove() {},
    append() {},
    prepend() {},
    replaceChildren() {},
    setAttribute() {},
    removeAttribute() {},
    getAttribute: () => null,
    hasAttribute: () => false,
    querySelector: () => null,
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 1000, bottom: 600, width: 1000, height: 600, x: 0, y: 0 }),
    getContext: () => null,
    addEventListener: (type, fn, opt) => listeners.push({ type, fn, capture: opt === true || !!(opt && opt.capture) }),
    removeEventListener: (type, fn) => {
      const i = listeners.findIndex((l) => l.type === type && l.fn === fn);
      if (i >= 0) listeners.splice(i, 1);
    },
    dispatchEvent: () => true,
    focus() {},
    blur() {},
  };
  return el;
}

/** One localStorage per browser profile; tabs of the same profile share it and get "storage" events. */
function makeProfileStorage() {
  const map = new Map();
  const subscribers = new Set();
  return {
    map,
    subscribers,
    forClient(client, sched) {
      return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => {
          const oldValue = map.has(k) ? map.get(k) : null;
          v = String(v);
          map.set(k, v);
          for (const other of subscribers) {
            if (other === client || other.closed) continue;
            // Browsers fire "storage" in the OTHER same-origin documents of the profile, asynchronously.
            sched.setTimeout(() => other.fireWindow("storage", { key: k, newValue: v, oldValue }), 0, other);
          }
        },
        removeItem: (k) => map.delete(k),
        clear: () => map.clear(),
        key: (i) => Array.from(map.keys())[i] ?? null,
        get length() { return map.size; },
      };
    },
  };
}

// Screen <-> chart mapping used by every client (TradingView's own mapping is not part of the test).
const T0 = 1_700_000_000;
const toChartPt = (x, y) => ({ time: T0 + x * 60, price: 100 + (300 - y) / 10 });
const toScreenPt = (p) => ({ x: (p.time - T0) / 60, y: 300 - (p.price - 100) * 10 });

// ---------------------------------------------------------------- one overlay instance
let clientSeq = 0;
function makeClient(sim, opts) {
  const { name, ticker, profile, kind = "web", latency = 60, disk } = opts;
  const sched = sim.sched;
  const client = {
    name, kind, closed: false, errors: [], ticker, unknown: new Set(), windowListeners: [], docListeners: [], bridgeWrites: 0,
    id: ++clientSeq,
  };
  const U = makeAbsorber();
  const overlay = mkEl("overlay");
  const axisOverlay = mkEl("axisOverlay");
  const chartTarget = mkEl("tv-chart-canvas");
  client.overlay = overlay;
  client.chartTarget = chartTarget;
  const storage = profile.forClient(client, sched);
  profile.subscribers.add(client);

  const windowObj = {
    __TV_DRAW_MOBILE__: false,
    devicePixelRatio: 1,
    location: { href: kind === "app" ? "https://www.tradingview.com/chart/app" : "https://www.tradingview.com/chart/abc/", hostname: "www.tradingview.com", origin: "https://www.tradingview.com", reload() {} },
    innerWidth: 1280,
    innerHeight: 800,
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener: (type, fn, opt) => client.windowListeners.push({ type, fn, capture: opt === true || !!(opt && opt.capture) }),
    removeEventListener: (type, fn) => {
      const i = client.windowListeners.findIndex((l) => l.type === type && l.fn === fn);
      if (i >= 0) client.windowListeners.splice(i, 1);
    },
    tvDrawLog: (s) => { try { client.logs = client.logs || []; client.logs.push(JSON.parse(s)); } catch {} },
    getComputedStyle: () => ({ backgroundColor: "#131722" }),
  };
  if (disk) {
    // The launcher's CDP binding: every saveDb() writes the WHOLE db of this page to drawings.json.
    windowObj.tvDrawBridge = (raw) => { client.bridgeWrites++; disk.write(client, raw); };
    windowObj.__TV_DRAW_DISK_SEED__ = disk.seed(client);
    disk.attach(client);
  }
  client.win = windowObj;
  const window = new Proxy(windowObj, { get: (t, k) => (k in t ? t[k] : undefined), set: (t, k, v) => { t[k] = v; return true; } });
  const document = {
    hidden: false,
    body: mkEl("body"),
    head: mkEl("head"),
    documentElement: mkEl("html"),
    createElement: (tag) => mkEl(tag),
    createElementNS: (ns, tag) => mkEl(tag),
    addEventListener: (type, fn) => client.docListeners.push({ type, fn }),
    removeEventListener() {},
    elementsFromPoint: () => [],
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null,
  };
  const owner = client;
  const base = {
    // builtins of the outer realm (as the audit harness does)
    Math, JSON, Set, Map, WeakMap, WeakSet, Promise, RegExp, Error, TypeError, Boolean, Array, Object, Number, String, Date, Symbol, Intl,
    isFinite, isNaN, parseFloat, parseInt, Infinity, NaN, undefined, encodeURIComponent, decodeURIComponent, console,
    Uint8Array, TextEncoder, TextDecoder, URL, URLSearchParams, Proxy, Reflect,
    setTimeout: (fn, ms) => sched.setTimeout(fn, ms, owner),
    clearTimeout: (id) => sched.clear(id),
    setInterval: (fn, ms) => sched.setInterval(fn, ms, owner),
    clearInterval: (id) => sched.clear(id),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    queueMicrotask: (fn) => Promise.resolve().then(fn),
    performance: { now: () => sched.now },
    window, document, navigator: { userAgent: kind === "app" ? "Mozilla/5.0 (Windows NT 10.0) TradingView/2.9 Electron" : "Mozilla/5.0 (Windows NT 10.0) Chrome/131", language: "en", maxTouchPoints: 0, clipboard: {} },
    localStorage: storage,
    sessionStorage: makeProfileStorage().forClient({}, sched),
    location: windowObj.location,
    MutationObserver: undefined,
    ResizeObserver: undefined,
    KeyboardEvent: function () {},
    confirm: () => false,
    alert: () => {},
    getComputedStyle: () => ({ backgroundColor: "#131722" }),
    fetch: (url, o) => sim.netFetch(client, url, o),
    // pieces of other overlay files that the four loaded files call
    overlay, axisOverlay,
    statusPill: mkEl("statusPill"), favBar: mkEl("favBar"), propBar: mkEl("propBar"), popover: mkEl("popover"),
    ctxMenu: mkEl("ctxMenu"), ctxSubmenu: mkEl("ctxSubmenu"), modalBackdrop: mkEl("modalBackdrop"),
    pillText: mkEl("pillText"), propLockBtn: mkEl("propLockBtn"),
    chartRect: { left: 0, top: 0, width: 1000, height: 600 },
    axisRect: { width: 0, height: 0 }, timeAxisRect: { width: 0, height: 0 },
    ctx: U, indCtx: U, axisCtx: U, timeAxisCtx: U,
    frameTv: null,
    toChartPt, toScreenPt,
    toShapeScreenPts: (s) => (s && Array.isArray(s.pts) ? s.pts.map(toScreenPt) : []),
    isInsideChart: () => true,
    detectTicker: () => client.ticker,
    tvChart: () => null,
    magnetPoint: () => null,
    migrateLegacyShapes: () => true,
    getCurrentResolution: () => "60",
    feat: () => false,
    FEATURES: {},
    featureHidesShape: () => false,
    featureShapeAlpha: () => 1,
    onFeatureShapeCreated: () => {},
    onFeatureTickerChange: () => {},
    runFeatureFrame: () => {},
    isToolEnabled: () => true,
    nllLog: () => {},
    closePopover: () => {},
    closeShapeContextMenu: () => {},
    refreshStatus: () => {},
    refreshPropBar: () => {},
    refreshFavBar: () => {},
    showNotice: () => {},
    setReplayCut: () => {},
    openInlineShapeTextEditor: () => { client.inlineEditorOpened = (client.inlineEditorOpened || 0) + 1; },
    openSettingsModal: () => {},
    syncTvPresets: () => {},
    syncTvFavorites: () => false,
    applyTvAdBlocker: () => {},
    dismissTvPopupsAndAds: () => {},
    evaluateShapeAlerts: () => {},
    hitTestTableCell: () => null,
    hitTestFibLevelLine: () => null,
    TOOL_NAMES: {},
  };
  const g = new Proxy(base, {
    has: () => true,
    get: (t, k) => {
      if (k in t) return t[k];
      if (k === Symbol.unscopables) return undefined;
      client.unknown.add(String(k));
      return U;
    },
    set: (t, k, v) => { t[k] = v; return true; },
  });
  vm.createContext(base);
  const src = CLIENT_FILES.map((f) => fs.readFileSync(path.join(SRC, f), "utf8")).join("\n");
  const opt = (n) => `${n}: typeof ${n} !== "undefined" ? ${n} : undefined`;
  const exportsCode = `__o.api = {
    state, syncState, saveDb, getShapes, pushHistory, selectTool,
    ${["undoAction", "setSingleSelection", "createSyncShare", "joinSyncRoom", "manageSyncRoom", "pollSyncRoom", "scheduleSyncPush", "stopSyncShare", "startSyncPolling", "sameTicker", "hitTest", "hitTestPoint", "loadDb", "isShapeVisible", "visRangesAllowRes", "normalizeVisRanges"].map(opt).join(",\n    ")},
    get syncClientId() { return typeof syncClientId !== "undefined" ? syncClientId : undefined; },
    setSyncListener(f) { try { onSyncStateChange = f; } catch {} },
  };`;
  base.__g = g;
  base.__o = {};
  vm.runInContext(`with(__g){\n${src}\n;${exportsCode}\n}`, base, { filename: `client-${name}.js` });
  client.api = base.__o.api;
  client.ctxBase = base;
  client.storage = storage;
  client.profile = profile;

  // Watcher: logs remote applies (array replaced), version / role / active changes, and whether a
  // drag or draft in progress was left holding an object that is no longer in getShapes().
  client.events = [];
  let lastArr = null, lastVer = null, lastRole = null, lastActive = null;
  client.watch = () => {
    if (client.closed) return;
    const st = client.api.state, ss = client.api.syncState;
    let arr = null;
    try { arr = Array.isArray(st.db[st.ticker]) ? st.db[st.ticker] : null; } catch {}
    if (lastArr && arr !== lastArr) {
      const dragOrphan = !!(st.drag && arr && !arr.includes(st.drag.shape));
      const draftOrphan = !!(st.draft && arr && !arr.includes(st.draft.shape));
      const ev = { t: sim.sched.now, type: "arrayReplaced", version: ss.version, dragOrphan, draftOrphan };
      client.events.push(ev);
      sim.note(`${name}: shapes array replaced (v${ss.version})${dragOrphan ? " WHILE DRAGGING -> drag now edits an orphan object" : ""}${draftOrphan ? " WHILE DRAFTING -> draft now an orphan object" : ""}`);
    }
    lastArr = arr;
    if (ss.version !== lastVer) { if (lastVer !== null) sim.note(`${name}: sync version ${lastVer} -> ${ss.version}`); lastVer = ss.version; }
    if (ss.myRole !== lastRole) { if (lastRole !== null) sim.note(`${name}: myRole ${lastRole} -> ${ss.myRole}`); lastRole = ss.myRole; }
    if (ss.active !== lastActive) { if (lastActive !== null) sim.note(`${name}: sync active ${lastActive} -> ${ss.active}${ss.error ? ` (${ss.error})` : ""}`); lastActive = ss.active; }
  };
  client.api.setSyncListener(() => client.watch());
  client.watch();

  client.fireWindow = (type, props) => {
    if (client.closed) return;
    for (const l of client.windowListeners.slice()) if (l.type === type) l.fn(Object.assign({ type }, props));
  };

  /** Dispatches a mouse event the way a browser would: window capture listeners first, then the target. */
  client.mouse = (type, x, y, o = {}) => {
    if (client.closed) throw new Error(`${name} is closed`);
    const target = o.target || (client.api.state.tool === "cursor" ? chartTarget : overlay);
    let stopped = false, stoppedImmediate = false;
    const e = {
      type, button: o.button || 0, buttons: 1, clientX: x, clientY: y, target,
      ctrlKey: !!o.ctrl, metaKey: false, shiftKey: !!o.shift, altKey: !!o.alt,
      preventDefault() {}, stopPropagation() { stopped = true; }, stopImmediatePropagation() { stopped = true; stoppedImmediate = true; },
    };
    for (const l of client.windowListeners.slice()) {
      if (l.type !== type || !l.capture) continue;
      l.fn(e);
      if (stoppedImmediate) return e;
    }
    if (!stopped) for (const l of target.__listeners.slice()) if (l.type === type) { l.fn(e); if (stoppedImmediate) return e; }
    if (!stopped) for (const l of client.windowListeners.slice()) if (l.type === type && !l.capture) l.fn(e);
    client.watch();
    return e;
  };

  client.setHidden = (hidden) => {
    document.hidden = !!hidden;
    for (const l of client.docListeners.slice()) if (l.type === "visibilitychange") l.fn({ type: "visibilitychange" });
  };
  client.close = () => {
    client.closed = true;
    sched.dropOwner(client);
    profile.subscribers.delete(client);
  };
  client.shapes = () => client.api.getShapes();
  client.find = (id) => client.api.getShapes().find((s) => s && s.id === id) || null;
  return client;
}

// ---------------------------------------------------------------- the simulation
async function createSim(o = {}) {
  const sched = new Scheduler();
  const server = await makeServer(sched);
  const sim = { sched, server, clients: [], trace: [] };
  sim.note = (msg) => sim.trace.push(`[t+${((sched.now - sim.t0) / 1000).toFixed(2)}s] ${msg}`);
  sim.t0 = sched.now;
  sim.netFetch = (client, url, opts) => {
    const up = client.latencyUp != null ? client.latencyUp : 30;
    const down = client.latencyDown != null ? client.latencyDown : 30;
    return new Promise((resolve, reject) => {
      sched.setTimeout(async () => {
        if (client.offline) { reject(new TypeError("Failed to fetch")); return; }
        let res;
        try { res = await server.handle(String(url), opts, client.name); } catch (e) { reject(e); return; }
        sched.setTimeout(() => (client.closed ? null : resolve(res)), down, client);
      }, up, client);
    });
  };
  sim.profile = () => makeProfileStorage();
  sim.disk = () => {
    // Model of the launcher (src/drawings_store.rs + src/cdp.rs): each save is merged into
    // drawings.json against what that page last sent or received (its base), per symbol and per
    // drawing, then the merged file is pushed to the other windows (window.__nllApplyDiskDb).
    // The Rust tests cover the exact rules; this keeps the windows' view realistic.
    let raw = "{}";
    const writers = [];
    const bases = new Map();
    const clients = new Set();
    const J = (v) => JSON.stringify(v === undefined ? null : v);
    const byId = (list) => new Map((Array.isArray(list) ? list : []).map((x) => [J(x && x.id), x]));
    function mergeList(base, page, disk) {
      const b = byId(base), d = byId(disk), p = byId(page);
      const out = [];
      for (const x of page || []) {
        const k = J(x && x.id), bx = b.get(k), dx = d.get(k);
        if (dx !== undefined) out.push(J(dx) === J(x) || (bx !== undefined && J(bx) === J(dx)) ? x : (bx !== undefined && J(bx) === J(x)) ? dx : x);
        else if (bx === undefined || J(bx) !== J(x)) out.push(x);
      }
      for (const dx of disk || []) {
        const k = J(dx && dx.id);
        if (p.has(k)) continue;
        const bx = b.get(k);
        if (bx === undefined || J(bx) !== J(dx)) out.push(dx);
      }
      return out;
    }
    const disk = {
      write(client, r) {
        writers.push(client.name);
        clients.add(client);
        let cur = {}, inc = {};
        try { cur = JSON.parse(raw) || {}; } catch {}
        try { inc = JSON.parse(r) || {}; } catch { return; }
        const base = bases.get(client) || {};
        const out = Object.assign({}, cur);
        const om = Object.assign({}, cur.__tickerUpdatedAt || {});
        const im = inc.__tickerUpdatedAt || {};
        for (const k of Object.keys(inc)) {
          if (k.startsWith("__")) continue;
          if (J(inc[k]) === J(base[k])) continue; // this page did not change it
          if (!(k in cur) || J(cur[k]) === J(base[k])) out[k] = inc[k];
          else if (Array.isArray(inc[k]) && Array.isArray(cur[k])) out[k] = mergeList(base[k], inc[k], cur[k]);
          else out[k] = inc[k];
          om[k] = Math.max(Number(im[k]) || 0, Number(om[k]) || 0);
        }
        out.__tickerUpdatedAt = om;
        out.__updatedAt = Math.max(Number(cur.__updatedAt) || 0, Number(inc.__updatedAt) || 0);
        raw = JSON.stringify(out);
        bases.set(client, JSON.parse(raw));
        // Push to every other window, as the launcher does after a change on disk.
        for (const c of clients) {
          if (c === client || c.closed || typeof c.win.__nllApplyDiskDb !== "function") continue;
          const merged = JSON.parse(raw);
          // Stamp what changed as newer than that window has, so it takes it.
          for (const k of Object.keys(merged)) if (!k.startsWith("__") && J(merged[k]) !== J((bases.get(c) || {})[k])) merged.__tickerUpdatedAt[k] = Date.now() + 1e9;
          try { c.win.__nllApplyDiskDb(merged); } catch {}
          bases.set(c, JSON.parse(raw));
        }
      },
      seed(client) {
        try { return JSON.parse(raw); } catch { return {}; }
      },
      attach(client) {
        clients.add(client);
        try { bases.set(client, JSON.parse(raw)); } catch { bases.set(client, {}); }
      },
      get raw() { return raw; },
      writers,
    };
    return disk;
  };
  sim.client = (opts) => {
    const c = makeClient(sim, Object.assign({ profile: opts.profile || makeProfileStorage() }, opts));
    sim.clients.push(c);
    return c;
  };
  sim.advance = (ms) => sched.advance(ms);
  sim.until = (p, maxMs) => sched.until(p, maxMs);
  return sim;
}

// ---------------------------------------------------------------- user actions (through the real handlers)
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/**
 * Draws a parallel channel like a user: click-drag A->B, release, move to C, click.
 * `hooks.afterFrame(i, phase)` may run between mouse frames (to make polls land mid-draft).
 */
async function drawChannel(sim, c, A, B, C, o = {}) {
  const frames = o.frames || 6, frameMs = o.frameMs != null ? o.frameMs : 40;
  c.api.selectTool(o.tool || "channel");
  c.mouse("mousedown", A.x, A.y);
  for (let i = 1; i <= frames; i++) {
    const p = lerp(A, B, i / frames);
    c.mouse("mousemove", p.x, p.y);
    if (o.afterFrame) await o.afterFrame(i, "AB");
    await sim.advance(frameMs);
  }
  c.mouse("mouseup", B.x, B.y);
  for (let i = 1; i <= frames; i++) {
    const p = lerp(B, C, i / frames);
    c.mouse("mousemove", p.x, p.y);
    if (o.afterFrame) await o.afterFrame(i, "BC");
    await sim.advance(frameMs);
  }
  c.mouse("mousedown", C.x, C.y);
  c.mouse("mouseup", C.x, C.y);
  return c.api.state.selectedId;
}

/** Presses at `from` (cursor tool), drags to `to` over several frames, releases. */
async function drag(sim, c, from, to, o = {}) {
  const frames = o.frames || 8, frameMs = o.frameMs != null ? o.frameMs : 50;
  if (c.api.state.tool !== "cursor") c.api.selectTool("cursor");
  c.mouse("mousedown", from.x, from.y);
  const started = c.api.state.drag ? { mode: c.api.state.drag.mode, shape: c.api.state.drag.shape } : null;
  for (let i = 1; i <= frames; i++) {
    const p = lerp(from, to, i / frames);
    c.mouse("mousemove", p.x, p.y);
    if (o.afterFrame) await o.afterFrame(i);
    await sim.advance(frameMs);
  }
  const orphaned = started ? !c.api.getShapes().includes(started.shape) : null;
  c.mouse("mouseup", to.x, to.y);
  return { started, orphaned };
}

// ---------------------------------------------------------------- checks
function screenPts(shape) { return shape.pts.map(toScreenPt); }
function near(a, b, eps = 0.5) { return Math.abs(a.x - b.x) <= eps && Math.abs(a.y - b.y) <= eps; }
function shapeAt(shape, expected, eps = 0.5) {
  if (!shape) return false;
  const sp = screenPts(shape);
  return expected.every((p, i) => sp[i] && near(sp[i], p, eps));
}
function describe(shape) {
  if (!shape) return "missing";
  return `${shape.tool}#${String(shape.id).slice(-6)} [${screenPts(shape).map((p) => `(${p.x.toFixed(1)},${p.y.toFixed(1)})`).join(" ")}]${shape.locked ? " LOCKED" : ""}`;
}
/** Health of one client's drawings: ids unique, channel complete, numbers finite, nothing locked. */
function integrity(c) {
  const out = [];
  const arr = c.api.getShapes();
  const ids = new Map();
  arr.forEach((s, i) => {
    if (!s) { out.push(`null shape at ${i}`); return; }
    if (s.id === undefined || s.id === null) out.push(`shape ${i} (${s.tool}) has no id`);
    if (ids.has(s.id)) out.push(`duplicate id ${s.id} at ${ids.get(s.id)} and ${i}`);
    ids.set(s.id, i);
    if (arr.indexOf(s) !== i) out.push(`same object twice in array (${s.tool})`);
    if (/channel/.test(s.tool) && (!Array.isArray(s.pts) || s.pts.length < 3)) out.push(`${s.tool} ${s.id} has ${s.pts ? s.pts.length : 0} points`);
    for (const p of s.pts || []) if (!p || !Number.isFinite(p.time) || !Number.isFinite(p.price)) out.push(`${s.tool} ${s.id} has a non-finite point`);
    if (s.locked) out.push(`${s.tool} ${s.id} is locked`);
  });
  if (c.api.state.config.lockAll) out.push("lockAll is on");
  if (c.api.state.drag) out.push(`state.drag left over (${c.api.state.drag.mode})`);
  if (c.api.state.draft) out.push("state.draft left over");
  return out;
}

module.exports = { createSim, drawChannel, drag, toChartPt, toScreenPt, screenPts, shapeAt, describe, integrity, near, SRC, WORKER_SRC, realDateNow };
