// Multi-client live-sync scenarios. Each one asserts what a user expects to see; a FAIL names
// the step that breaks. Run them all with: node overlay/test/multiclient/run.cjs
"use strict";
const S = require("./sim.cjs");
const { drawChannel, drag, screenPts, shapeAt, describe, integrity, toChartPt } = S;

const A = { x: 200, y: 300 }, B = { x: 500, y: 200 }, C = { x: 300, y: 420 };
const APP_TICKER = "OANDA:XAUUSD";
const WEB_TICKER = "XAUUSD";

// ---------------------------------------------------------------- helpers
/** A point `t` of the way along the shape's first segment. */
function along(shape, t) {
  const [a, b] = screenPts(shape);
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}
const shifted = (pts, d) => pts.map((p) => ({ x: p.x + d.x, y: p.y + d.y }));
const fmtPts = (pts) => (pts ? pts.map((p) => `(${p.x.toFixed(1)},${p.y.toFixed(1)})`).join(" ") : "none");

/**
 * A body point of `shape` that a click in client c would really grab: on the shape, not on one of
 * its handles, not under another drawing drawn later, not on a handle of the selected drawing.
 * Random sessions draw overlapping channels, so the plain 25% point may belong to another one.
 */
function freeGrab(c, shape) {
  const arr = c.shapes();
  const idx = arr.indexOf(shape);
  const api = c.api;
  const sel = api.state.selectedId != null ? arr.find((s) => s.id === api.state.selectedId) : null;
  for (const t of [0.25, 0.15, 0.35, 0.45, 0.6, 0.7, 0.8, 0.9, 0.1]) {
    const p = along(shape, t);
    if (!api.hitTest(shape, p.x, p.y) || api.hitTestPoint(shape, p.x, p.y) !== -1) continue;
    if (sel && sel !== shape && api.hitTestPoint(sel, p.x, p.y) !== -1) continue;
    if (arr.slice(idx + 1).some((o) => api.hitTest(o, p.x, p.y) || api.hitTestPoint(o, p.x, p.y) !== -1)) continue;
    return p;
  }
  return null;
}

/** Drags a shape's body by `d` in client c through the real mouse handlers. */
async function moveShape(sim, c, id, d, o = {}) {
  const sh = c.find(id);
  if (!sh) return { ok: false, present: false, why: `${c.name}: shape not in getShapes()` };
  const before = screenPts(sh);
  const from = o.from ? o.from(sh) : freeGrab(c, sh);
  if (!from) return { ok: false, present: true, occluded: true, why: `${c.name}: no free point to grab` };
  const to = { x: from.x + d.x, y: from.y + d.y };
  sim.note(`${c.name}: user drags ${sh.tool} by (${d.x},${d.y})`);
  const r = await drag(sim, c, from, to, o);
  const after = c.find(id);
  const expected = o.expected ? o.expected(before) : shifted(before, d);
  const movedLocally = shapeAt(after, expected);
  if (!r.started) sim.note(`${c.name}: mousedown did NOT start a drag (hit-test/lock failed)`);
  if (r.orphaned) sim.note(`${c.name}: drag finished on an orphaned object (a remote apply replaced the array mid-drag)`);
  return { ok: !!r.started && movedLocally, present: true, started: r.started && r.started.mode, orphaned: r.orphaned, before, expected, after: after ? screenPts(after) : null };
}

/** Draws a 2-point trend line (used as "another object" edited by another client). */
async function drawTrend(sim, c, p, q) {
  c.api.selectTool("trend");
  c.mouse("mousedown", p.x, p.y);
  for (let i = 1; i <= 4; i++) {
    c.mouse("mousemove", p.x + ((q.x - p.x) * i) / 4, p.y + ((q.y - p.y) * i) / 4);
    await sim.advance(40);
  }
  c.mouse("mouseup", q.x, q.y);
  sim.note(`${c.name}: drew trend line`);
  return c.api.state.selectedId;
}

async function makeRoom(sim, host, joiners, joinRole = "edit", scope = "all") {
  const r = await sim.until(host.api.createSyncShare("live", joinRole, scope));
  if (!r) throw new Error(`createSyncShare failed: ${host.api.syncState.error}`);
  sim.note(`${host.name}: created room ${r.id} (ticker ${r.ticker}, joinRole ${joinRole}, scope ${scope})`);
  for (const j of joiners) {
    const d = await sim.until(j.api.joinSyncRoom(r.id));
    sim.note(`${j.name}: joined -> myRole=${j.api.syncState.myRole}${d ? "" : ` FAILED (${j.api.syncState.error})`}`);
  }
  await sim.advance(31000); // the host polls at 30 s while it thinks it is alone
  return r.id;
}

function three(sim, o = {}) {
  const app = sim.client({ name: "App", ticker: o.appTicker || APP_TICKER, kind: "app" });
  const web1 = sim.client({ name: "Web1", ticker: o.web1Ticker || WEB_TICKER, kind: "web" });
  const web2 = sim.client({ name: "Web2", ticker: o.web2Ticker || WEB_TICKER, kind: "web" });
  return { app, web1, web2 };
}

/** Every client (and the server) holds the same drawings, with the expected position for `id`. */
function convergence(sim, clients, roomId, id, expectedPts) {
  const problems = [];
  const rec = sim.server.room(roomId);
  const srvShape = rec && rec.shapes.find((s) => s.id === id);
  if (!srvShape) problems.push("server room lacks the shape");
  else if (expectedPts && !shapeAt(srvShape, expectedPts)) problems.push(`server has ${fmtPts(screenPts(srvShape))}, expected ${fmtPts(expectedPts)}`);
  const srvIds = rec ? rec.shapes.map((s) => s.id).sort().join(",") : "";
  for (const c of clients) {
    if (c.closed) continue;
    const sh = c.find(id);
    if (!sh) { problems.push(`${c.name} lacks the shape`); continue; }
    if (expectedPts && !shapeAt(sh, expectedPts)) problems.push(`${c.name} has ${fmtPts(screenPts(sh))}, expected ${fmtPts(expectedPts)}`);
    const ids = c.shapes().map((s) => s.id).sort().join(",");
    if (rec && ids !== srvIds) problems.push(`${c.name} holds ${c.shapes().length} shapes, server ${rec.shapes.length} (sets differ)`);
  }
  return problems;
}

function integrityAll(clients) {
  const out = [];
  for (const c of clients) if (!c.closed) for (const p of integrity(c)) out.push(`${c.name}: ${p}`);
  for (const c of clients) for (const e of c.errors) out.push(`${c.name}: uncaught ${e && e.message}`);
  return out;
}

/** After everything: can every client still hit, drag, and share a move of the channel? */
async function stillDraggableEverywhere(sim, clients, roomId, id, ck) {
  let d = { x: 20, y: -15 };
  for (const c of clients) {
    if (c.closed) continue;
    await sim.advance(15000);
    const m = await moveShape(sim, c, id, d);
    if (m.occluded) { sim.note(`${c.name}: channel fully covered by other drawings, final drag skipped`); continue; }
    ck(`final: ${c.name} can still drag the channel`, m.ok, m.ok ? "" : `started=${m.started} present=${m.present} after=${fmtPts(m.after)} expected=${fmtPts(m.expected)}`);
    if (!m.ok) continue;
    await sim.advance(70000);
    const conv = convergence(sim, clients, roomId, id, m.expected);
    ck(`final: ${c.name}'s move reaches every client`, conv.length === 0, conv.join("; "));
    d = { x: -d.y, y: d.x };
  }
}

// ---------------------------------------------------------------- scenarios
const scenarios = [];
const add = (id, group, title, run) => scenarios.push({ id, group, title, run });

// 1. Topologies -----------------------------------------------------------------------------
async function basicFlow(sim, ck, host, others, drawer, draggers, joinRole = "edit") {
  const all = [host, ...others];
  const roomId = await makeRoom(sim, host, others, joinRole);
  const id = await drawChannel(sim, drawer, A, B, C);
  ck(`${drawer.name} drew a complete channel`, shapeAt(drawer.find(id), [A, B, C]), describe(drawer.find(id)));
  await sim.advance(70000);
  ck("channel reached every client", convergence(sim, all, roomId, id, [A, B, C]).length === 0, convergence(sim, all, roomId, id, [A, B, C]).join("; "));
  let d = { x: 60, y: 30 };
  for (const c of draggers) {
    const m = await moveShape(sim, c, id, d);
    ck(`${c.name} drags the channel (slow user, 70 s apart)`, m.ok, m.ok ? "" : `started=${m.started} after=${fmtPts(m.after)} expected=${fmtPts(m.expected)}`);
    await sim.advance(70000);
    const conv = convergence(sim, all, roomId, id, m.expected);
    ck(`${c.name}'s move reaches every client`, conv.length === 0, conv.join("; "));
    d = { x: -d.y, y: d.x };
  }
  const integ = integrityAll(all);
  ck("integrity (ids, 3 points, finite, unlocked)", integ.length === 0, integ.join("; "));
  return { roomId, id };
}

add("1a", "topology", "App host + 1 Web (edit), slow user", async (sim, ck) => {
  const app = sim.client({ name: "App", ticker: APP_TICKER, kind: "app" });
  const web1 = sim.client({ name: "Web1", ticker: WEB_TICKER });
  await basicFlow(sim, ck, app, [web1], web1, [web1, app]);
});

add("1b", "topology", "2 Webs in different browser profiles (Web1 host), slow user", async (sim, ck) => {
  const web1 = sim.client({ name: "Web1", ticker: WEB_TICKER });
  const web2 = sim.client({ name: "Web2", ticker: WEB_TICKER });
  ck("two profiles have different sync client ids", web1.api.syncClientId !== web2.api.syncClientId, `${web1.api.syncClientId} / ${web2.api.syncClientId}`);
  await basicFlow(sim, ck, web1, [web2], web1, [web2, web1]);
});

add("1c", "topology", "2 Webs + 1 App (App host), slow user", async (sim, ck) => {
  const { app, web1, web2 } = three(sim);
  const { roomId, id } = await basicFlow(sim, ck, app, [web1, web2], web1, [web1, web2, app]);
  await stillDraggableEverywhere(sim, [app, web1, web2], roomId, id, ck);
});

add("1d", "topology", "default join role = view: a viewer draws and drags a channel", async (sim, ck) => {
  const { app, web1, web2 } = three(sim);
  const roomId = await makeRoom(sim, app, [web1, web2], "view");
  ck("Web1 joined as viewer", web1.api.syncState.myRole === "view", web1.api.syncState.myRole);
  const id = await drawChannel(sim, web1, A, B, C);
  const drawnLocally = !!web1.find(id);
  const m = drawnLocally ? await moveShape(sim, web1, id, { x: 40, y: 20 }) : { ok: false };
  sim.note(`Web1 (viewer): channel drawn locally=${drawnLocally}, dragged locally=${m.ok}`);
  await sim.advance(5000);
  const onServer = !!(sim.server.room(roomId).shapes.find((s) => s.id === id));
  await drawTrend(sim, app, { x: 600, y: 100 }, { x: 800, y: 150 });
  await sim.advance(70000);
  const stillThere = !!web1.find(id);
  // Either the viewer is stopped from editing (nothing drawn), or what it drew stays. Drawing,
  // dragging, then silently losing it on the next remote change is the bug.
  ck("viewer edit is either blocked up-front or kept (never silently wiped)", !drawnLocally || stillThere || onServer,
    `drawn=${drawnLocally} dragged=${m.ok} pushed=${onServer} stillThereAfterHostEdit=${stillThere}`);
  const integ = integrityAll([app, web1, web2]);
  ck("integrity", integ.length === 0, integ.join("; "));
});

add("1e", "topology", "host locks the room: newcomer refused, members keep syncing", async (sim, ck) => {
  const { app, web1, web2 } = three(sim);
  const roomId = await makeRoom(sim, app, [web1], "edit");
  await sim.until(app.api.manageSyncRoom({ action: "setLocked", locked: true }));
  sim.note("App: locked the room");
  const j = await sim.until(web2.api.joinSyncRoom(roomId));
  ck("Web2 cannot join a locked room", !j && !web2.api.syncState.active, `active=${web2.api.syncState.active} err=${web2.api.syncState.error}`);
  const local = await drawChannel(sim, web2, A, B, C);
  const m2 = await moveShape(sim, web2, local, { x: 30, y: 30 });
  ck("Web2 (not synced) can still draw and drag locally", m2.ok, `after=${fmtPts(m2.after)}`);
  const id = await drawChannel(sim, web1, A, B, C);
  await sim.advance(70000);
  ck("member Web1's channel reaches the host in a locked room", convergence(sim, [app, web1], roomId, id, [A, B, C]).length === 0, convergence(sim, [app, web1], roomId, id, [A, B, C]).join("; "));
  const m = await moveShape(sim, app, id, { x: -30, y: 10 });
  await sim.advance(70000);
  ck("host drags it, member gets it", m.ok && convergence(sim, [app, web1], roomId, id, m.expected).length === 0, convergence(sim, [app, web1], roomId, id, m.expected).join("; "));
  const integ = integrityAll([app, web1, web2]);
  ck("integrity", integ.length === 0, integ.join("; "));
});

// 2. Draw on Web1, then drag quickly in all three windows -------------------------------------
add("2a", "drag", "Web1 draws then drags at once; then Web2 and App drag it seconds later", async (sim, ck) => {
  const { app, web1, web2 } = three(sim);
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, app, [web1, web2]);
  const id = await drawChannel(sim, web1, A, B, C);
  await sim.advance(300);
  const m1 = await moveShape(sim, web1, id, { x: 50, y: 25 }, { frames: 20, frameMs: 100 });
  ck("Web1 drag right after drawing moves it", m1.ok, fmtPts(m1.after));
  await sim.advance(8000);
  // Web2 gets it on its next poll; the user moves over and drags as soon as it shows up.
  let waited = 0;
  while (!web2.find(id) && waited < 70000) { await sim.advance(250); waited += 250; }
  sim.note(`Web2: channel showed up after ${waited} ms`);
  const m2 = await moveShape(sim, web2, id, { x: -40, y: 30 });
  ck("Web2 drags the channel drawn by Web1", m2.ok, `started=${m2.started} after=${fmtPts(m2.after)} expected=${fmtPts(m2.expected)}`);
  await sim.advance(1500);
  waited = 0;
  while (!(app.find(id) && shapeAt(app.find(id), m2.expected)) && waited < 70000) { await sim.advance(250); waited += 250; }
  const m3 = await moveShape(sim, app, id, { x: 30, y: -50 });
  ck("App drags the channel drawn by Web1", m3.ok, `started=${m3.started} after=${fmtPts(m3.after)} expected=${fmtPts(m3.expected)}`);
  await sim.advance(70000);
  const conv = convergence(sim, all, roomId, id, m3.expected);
  ck("last move (App) is what everyone ends with", conv.length === 0, conv.join("; "));
  const integ = integrityAll(all);
  ck("integrity", integ.length === 0, integ.join("; "));
  await stillDraggableEverywhere(sim, all, roomId, id, ck);
});

add("2b", "drag", "one user hops between the 3 windows: drag on Web1, Web2, App ~1 s apart", async (sim, ck) => {
  const { app, web1, web2 } = three(sim);
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, app, [web1, web2]);
  const id = await drawChannel(sim, web1, A, B, C);
  await sim.advance(70000);
  let expected = [A, B, C];
  let lost = 0;
  const seq = [web1, web2, app, web1, web2, app];
  let d = { x: 40, y: 20 };
  for (const c of seq) {
    // Switching to a window that was covered makes it visible: it polls at once.
    c.setHidden(true); c.setHidden(false);
    await sim.advance(400);
    const m = await moveShape(sim, c, id, d);
    if (!m.ok) sim.note(`${c.name}: drag did not move it (after=${fmtPts(m.after)})`);
    expected = m.expected;
    await sim.advance(700);
    d = { x: -d.y, y: d.x };
  }
  await sim.advance(70000);
  const conv = convergence(sim, all, roomId, id, expected);
  for (const c of all) if (c.find(id) && !shapeAt(c.find(id), expected)) lost++;
  ck("the last drag wins everywhere (no move silently reverted)", conv.length === 0, conv.join("; "));
  const integ = integrityAll(all);
  ck("integrity", integ.length === 0, integ.join("; "));
});

// 3. A remote version lands mid-drag / mid-draft ------------------------------------------------
async function midDrag(sim, ck, handle) {
  const { app, web1, web2 } = three(sim);
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, app, [web1, web2]);
  const id = await drawChannel(sim, web1, A, B, C);
  await sim.advance(70000);
  // Web2 edits something else while Web1 is in a long, slow drag of the channel (6 s).
  let trendId = null;
  const d = { x: 80, y: 40 };
  const o = { frames: 30, frameMs: 200 };
  if (handle) {
    o.from = (sh) => screenPts(sh)[1]; // grab point B (corner handle)
    o.expected = (before) => {
      // corner B moves; A stays; the third point is re-anchored at A's x keeping the width
      const [a, b, c] = before;
      const nb = { x: b.x + d.x, y: b.y + d.y };
      const off = c.y - (a.y + (b.y - a.y) * ((c.x - a.x) / (b.x - a.x))); // vertical width at c.x
      return [a, nb, { x: a.x, y: a.y + off }];
    };
  }
  let frozenFrames = 0, orphanAt = null;
  // The user brings Web1 to the front (a covered window becomes visible: immediate poll, then
  // every 5 s) and starts a slow drag; meanwhile someone working in Web2 draws a trend line.
  // (after a focus poll that finds nothing new the next poll is 10 s later: start the drag 5 s in)
  web1.setHidden(true); web1.setHidden(false);
  await sim.advance(5000);
  o.afterFrame = async (i) => {
    if (i === 3) {
      web2.setHidden(true); web2.setHidden(false);
      await sim.advance(150);
      trendId = await drawTrend(sim, web2, { x: 600, y: 100 }, { x: 800, y: 150 });
    }
    const st = web1.api.state;
    if (st.drag && !web1.shapes().includes(st.drag.shape)) {
      if (orphanAt === null) { orphanAt = i; sim.note(`Web1: frame ${i}: the object being dragged is no longer in getShapes()`); }
      frozenFrames++;
    }
  };
  const m = await moveShape(sim, web1, id, d, o);
  ck("drag is never left editing an orphaned object", orphanAt === null, orphanAt === null ? "" : `orphaned at frame ${orphanAt}/30; for ${frozenFrames} frames the visible channel did not follow the mouse`);
  ck("Web1's dragged position is kept after mouseup", m.ok, `after=${fmtPts(m.after)} expected=${fmtPts(m.expected)}`);
  await sim.advance(70000);
  const conv = convergence(sim, all, roomId, id, m.expected);
  ck("Web1's move reaches every client", conv.length === 0, conv.join("; "));
  const conv2 = trendId ? convergence(sim, all, roomId, trendId, null) : ["trend not drawn"];
  ck("Web2's concurrent trend line survives everywhere", conv2.length === 0, conv2.join("; "));
  const integ = integrityAll(all);
  ck("integrity", integ.length === 0, integ.join("; "));
  await stillDraggableEverywhere(sim, all, roomId, id, ck);
}
add("3a", "midway", "poll lands mid-drag (body move)", (sim, ck) => midDrag(sim, ck, false));
add("3b", "midway", "poll lands mid-drag (corner handle)", (sim, ck) => midDrag(sim, ck, true));

add("3c", "midway", "poll lands mid-draft (channel being placed)", async (sim, ck) => {
  const { app, web1, web2 } = three(sim);
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, app, [web1, web2]);
  await drawTrend(sim, app, { x: 600, y: 100 }, { x: 800, y: 150 });
  await sim.advance(70000);
  let orphanAt = null;
  const id = await drawChannel(sim, web1, A, B, C, {
    frames: 15, frameMs: 200,
    afterFrame: async (i, phase) => {
      if (phase === "AB" && i === 2) await drawTrend(sim, web2, { x: 620, y: 400 }, { x: 820, y: 450 });
      const st = web1.api.state;
      if (st.draft && !web1.shapes().includes(st.draft.shape) && orphanAt === null) { orphanAt = `${phase}#${i}`; sim.note(`Web1: draft orphaned at ${orphanAt}`); }
    },
  });
  ck("draft is never orphaned by a remote apply", orphanAt === null, `orphaned at ${orphanAt}`);
  const sh = web1.find(id);
  ck("finished channel is in Web1's drawings with 3 points", !!sh && sh.pts.length === 3 && shapeAt(sh, [A, B, C]), describe(sh));
  await sim.advance(70000);
  const conv = convergence(sim, all, roomId, id, [A, B, C]);
  ck("finished channel reaches every client", conv.length === 0, conv.join("; "));
  if (web1.find(id)) {
    const m = await moveShape(sim, web1, id, { x: 30, y: 30 });
    ck("and can be dragged afterwards", m.ok, fmtPts(m.after));
  }
  const integ = integrityAll(all);
  ck("integrity", integ.length === 0, integ.join("; "));
});

add("3d", "midway", "poll lands while the drawer is still drafting, peer pushes twice", async (sim, ck) => {
  // App draws a channel slowly while Web1 and Web2 each push edits: the App's own draft is replaced.
  const { app, web1, web2 } = three(sim);
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, app, [web1, web2]);
  await sim.advance(10000);
  const id = await drawChannel(sim, app, A, B, C, {
    frames: 20, frameMs: 400,
    afterFrame: async (i, phase) => {
      if (i === 2) await drawTrend(sim, phase === "AB" ? web1 : web2, { x: 600 + i, y: 100 }, { x: 800, y: 150 + (phase === "AB" ? 0 : 60) });
    },
  });
  const sh = app.find(id);
  ck("App's channel exists after it finished drawing", !!sh, describe(sh));
  await sim.advance(70000);
  const conv = convergence(sim, all, roomId, id, [A, B, C]);
  ck("App's channel reaches every client", conv.length === 0, conv.join("; "));
});

// 4. Concurrent edits -> 409 -------------------------------------------------------------------
add("4a", "conflict", "Web1 and Web2 move DIFFERENT objects at the same time", async (sim, ck) => {
  const { app, web1, web2 } = three(sim);
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, app, [web1, web2]);
  const ch = await drawChannel(sim, web1, A, B, C);
  await sim.advance(3000);
  let tr = await drawTrend(sim, web2, { x: 600, y: 100 }, { x: 800, y: 150 });
  await sim.advance(70000);
  const pre = convergence(sim, all, roomId, tr, null);
  ck("Web2's trend line, drawn 3 s after Web1's channel, reaches everyone", pre.length === 0, pre.join("; "));
  if (pre.length) {
    tr = await drawTrend(sim, web2, { x: 600, y: 100 }, { x: 800, y: 150 });
    await sim.advance(70000);
  }
  const m1 = await moveShape(sim, web1, ch, { x: 50, y: 50 }, { frames: 4 });
  const m2 = await moveShape(sim, web2, tr, { x: -50, y: 60 }, { frames: 4, from: (sh) => along(sh, 0.4) });
  ck("both drags moved their object locally", m1.ok && m2.ok, `m1=${m1.ok} m2=${m2.ok}`);
  await sim.advance(70000);
  const c1 = convergence(sim, all, roomId, ch, m1.expected);
  const c2 = convergence(sim, all, roomId, tr, m2.expected);
  ck("Web1's channel move survives", c1.length === 0, c1.join("; "));
  ck("Web2's trend move survives", c2.length === 0, c2.join("; "));
  const integ = integrityAll(all);
  ck("integrity", integ.length === 0, integ.join("; "));
});

add("4b", "conflict", "Web1 and Web2 move the SAME channel at the same time", async (sim, ck) => {
  const { app, web1, web2 } = three(sim);
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, app, [web1, web2]);
  const ch = await drawChannel(sim, web1, A, B, C);
  await sim.advance(70000);
  const m1 = await moveShape(sim, web1, ch, { x: 50, y: 50 }, { frames: 3 });
  const m2 = await moveShape(sim, web2, ch, { x: -50, y: 40 }, { frames: 3 });
  await sim.advance(70000);
  const ok1 = convergence(sim, all, roomId, ch, m1.expected).length === 0;
  const ok2 = convergence(sim, all, roomId, ch, m2.expected).length === 0;
  ck("all clients converge on one of the two moves", ok1 || ok2, `web1=${describe(web1.find(ch))} web2=${describe(web2.find(ch))} app=${describe(app.find(ch))}`);
  ck("the later move (Web2) wins", ok2, ok1 ? "Web1's earlier move won: Web2's later drag was dropped after a 409" : "");
});

add("4c", "conflict", "a busy co-editor (App pushes every 2 s) starves Web1's moves", async (sim, ck) => {
  const { app, web1, web2 } = three(sim);
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, app, [web1, web2]);
  const ch = await drawChannel(sim, web1, A, B, C);
  await sim.advance(70000);
  const tr = await drawTrend(sim, app, { x: 600, y: 100 }, { x: 800, y: 150 });
  await sim.advance(70000);
  // Run the co-editor and Web1's attempts interleaved on the one clock.
  let kept = 0, attempts = 0;
  const d = { x: 15, y: 10 };
  const results = [];
  for (let i = 0; i < 6; i++) {
    // co-editor tick
    const sh = app.find(tr);
    if (sh && !app.api.state.drag) {
      const from = along(sh, 0.4);
      app.mouse("mousedown", from.x, from.y);
      app.mouse("mousemove", from.x + 3, from.y + (i % 2 ? 2 : -2));
      app.mouse("mouseup", from.x + 3, from.y + (i % 2 ? 2 : -2));
    }
    await sim.advance(1200);
    const m = await moveShape(sim, web1, ch, d, { frames: 4, frameMs: 50 });
    attempts++;
    await sim.advance(2600);
    const still = web1.find(ch) && shapeAt(web1.find(ch), m.expected);
    results.push(still ? "kept" : "reverted");
    if (still) kept++;
  }
  await sim.advance(70000);
  ck("every one of Web1's moves sticks while another client keeps editing", kept === attempts, `${kept}/${attempts} kept: ${results.join(", ")}`);
  const integ = integrityAll(all);
  ck("integrity", integ.length === 0, integ.join("; "));
  void roomId;
});

add("4d", "conflict", "a poll lands during the 1 s push debounce after mouseup", async (sim, ck) => {
  const { app, web1, web2 } = three(sim);
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, app, [web1, web2]);
  const ch = await drawChannel(sim, web1, A, B, C);
  await sim.advance(70000);
  // Force Web1 to poll every 5 s (activity), and have App change something else first.
  await drawTrend(sim, app, { x: 600, y: 100 }, { x: 800, y: 150 });
  await sim.advance(1500); // App's push lands: server version is ahead of Web1 now
  // Web1 drags and releases; its next poll (<= 5 s away) may land before the 1 s push.
  // Line the release up 300 ms before Web1's poll timer fires.
  const next = [...sim.sched.timers.values()].filter((t) => t.owner === web1 && !t.interval).map((t) => t.t).sort((a, b) => a - b);
  const pollAt = next.find((t) => t > sim.sched.now + 600);
  if (pollAt) await sim.advance(Math.max(0, pollAt - sim.sched.now - 300 - 8 * 50));
  const m = await moveShape(sim, web1, ch, { x: 70, y: 0 });
  ck("Web1 moved the channel locally", m.ok, fmtPts(m.after));
  await sim.advance(3000);
  const now = web1.find(ch);
  ck("move still there 3 s later (not reverted by the poll + stale push)", now && shapeAt(now, m.expected), `now=${describe(now)} expected=${fmtPts(m.expected)}`);
  await sim.advance(70000);
  const conv = convergence(sim, all, roomId, ch, m.expected);
  ck("move reaches every client", conv.length === 0, conv.join("; "));
});

// 5. Ticker strings ---------------------------------------------------------------------------------
add("5a", "ticker", "App 'OANDA:XAUUSD' vs Web 'XAUUSD': keys, pushes, getShapes() identity", async (sim, ck) => {
  const { app, web1, web2 } = three(sim, { web2Ticker: "FX_IDC:XAUUSD" });
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, app, [web1, web2]);
  const id = await drawChannel(sim, web1, A, B, C);
  await sim.advance(70000);
  for (const c of all) {
    const st = c.api.state;
    const rt = c.api.syncState.ticker;
    ck(`${c.name}: getShapes() is the array the poll wrote (db['${st.ticker}'] === db['${rt}'])`, st.db[st.ticker] === st.db[rt], `keys=${Object.keys(st.db).filter((k) => !k.startsWith("__")).join(",")}`);
  }
  const puts = sim.server.log.filter((l) => l.method === "PUT");
  const rec = sim.server.room(roomId);
  ck("room ticker stays the host's string", rec.ticker === APP_TICKER, rec.ticker);
  ck("pushes from Web clients were accepted", puts.every((p) => p.status === 200), puts.map((p) => `${p.who}:${p.status}`).join(" "));
  const m = await moveShape(sim, web2, id, { x: 25, y: 25 });
  await sim.advance(70000);
  ck("Web2 (FX_IDC:XAUUSD) move reaches everyone", convergence(sim, all, roomId, id, m.expected).length === 0, convergence(sim, all, roomId, id, m.expected).join("; "));
  const integ = integrityAll(all);
  ck("integrity", integ.length === 0, integ.join("; "));
});

add("5b", "ticker", "Web reloads (aliases split), switches symbol away and back", async (sim, ck) => {
  const { app } = three(sim);
  const p1 = sim.profile();
  let web1 = sim.client({ name: "Web1", ticker: WEB_TICKER, profile: p1 });
  const roomId = await makeRoom(sim, app, [web1]);
  const id = await drawChannel(sim, web1, A, B, C);
  await sim.advance(70000);
  web1.close();
  web1 = sim.client({ name: "Web1(reloaded)", ticker: WEB_TICKER, profile: p1 });
  ck("reloaded page resumes the room from its profile", web1.api.syncState.active && web1.api.syncState.id === roomId, JSON.stringify({ a: web1.api.syncState.active }));
  const m = await moveShape(sim, app, id, { x: 40, y: -20 });
  await sim.advance(70000);
  ck("reloaded Web1 gets the App's move", web1.find(id) && shapeAt(web1.find(id), m.expected), describe(web1.find(id)));
  const m2 = await moveShape(sim, web1, id, { x: -10, y: 35 });
  await sim.advance(2000);
  web1.ticker = "EURUSD"; await sim.advance(1000);
  web1.ticker = WEB_TICKER; await sim.advance(1000);
  ck("symbol away and back keeps Web1's latest position", web1.find(id) && shapeAt(web1.find(id), m2.expected), describe(web1.find(id)));
  await sim.advance(70000);
  ck("and it converges", convergence(sim, [app, web1], roomId, id, m2.expected).length === 0, convergence(sim, [app, web1], roomId, id, m2.expected).join("; "));
});

add("5c", "ticker", "joining keeps the joiner's own drawings on that symbol aside, back on leaving", async (sim, ck) => {
  const { app } = three(sim);
  const web2 = sim.client({ name: "Web2", ticker: WEB_TICKER });
  const own = await drawChannel(sim, web2, { x: 100, y: 500 }, { x: 300, y: 450 }, { x: 150, y: 560 });
  await sim.advance(3000);
  ck("Web2 had its own channel before joining", !!web2.find(own), "");
  await makeRoom(sim, app, [web2]);
  // Joining shows the room as it is; Web2's own drawing is kept aside (not pushed to the room).
  const stash = JSON.parse(web2.storage.getItem("tv_draw_sync_stash_v1") || "{}");
  const kept = Object.keys(stash).some((k) => stash[k] && Array.isArray(stash[k].shapes) && stash[k].shapes.some((s) => s.id === own));
  ck("Web2's own drawing is kept aside in its localStorage while in the room", kept, `stash keys: ${Object.keys(stash).join(",")}`);
  const room = sim.server.room(web2.api.syncState.id);
  ck("and is not sent to the room", !(room && room.shapes.some((s) => s.id === own)), "");
  web2.api.stopSyncShare();
  await sim.advance(500);
  ck("Web2's own drawing comes back when it leaves the room", !!web2.find(own), `Web2 now has ${web2.shapes().length} shapes`);
});

// 6. Join / leave / roles ------------------------------------------------------------------------------
add("6a", "roles", "Web2 joins while Web1 drafts; host leaves while Web1 drags", async (sim, ck) => {
  const { app, web1, web2 } = three(sim);
  const roomId = await makeRoom(sim, app, [web1]);
  const id = await drawChannel(sim, web1, A, B, C, {
    frames: 10, frameMs: 200,
    afterFrame: async (i, phase) => { if (phase === "BC" && i === 3) { await sim.until(web2.api.joinSyncRoom(roomId)); sim.note("Web2 joined mid-draft"); } },
  });
  ck("Web1 finished its channel", !!web1.find(id), "");
  await sim.advance(70000);
  ck("Web2 got it", !!web2.find(id), "");
  const m = await moveShape(sim, web1, id, { x: 30, y: 10 }, {
    frames: 10, frameMs: 200,
    afterFrame: async (i) => { if (i === 4) { app.api.stopSyncShare(); sim.note("App stopped sharing"); } },
  });
  ck("Web1's drag works", m.ok, fmtPts(m.after));
  await sim.advance(70000);
  ck("Web2 still gets Web1's move after the host left", web2.find(id) && shapeAt(web2.find(id), m.expected), describe(web2.find(id)));
  const integ = integrityAll([app, web1, web2]);
  ck("integrity", integ.length === 0, integ.join("; "));
});

add("6b", "roles", "Web1's role flips to view (403) mid-drag, then back to edit", async (sim, ck) => {
  const { app, web1, web2 } = three(sim);
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, app, [web1, web2]);
  const id = await drawChannel(sim, web1, A, B, C);
  await sim.advance(70000);
  const cid = web1.api.syncClientId;
  const m = await moveShape(sim, web1, id, { x: 40, y: 40 }, {
    frames: 6, frameMs: 100,
    afterFrame: async (i) => { if (i === 2) { await sim.until(app.api.manageSyncRoom({ action: "setPeerRole", targetCid: cid, role: "view" })); sim.note("App: set Web1 to view"); } },
  });
  await sim.advance(3000);
  ck("Web1 learns it is a viewer", web1.api.syncState.myRole === "view", web1.api.syncState.myRole);
  {
    const loc = web1.find(id) && shapeAt(web1.find(id), m.expected);
    const srv0 = sim.server.room(roomId).shapes.find((s) => s.id === id);
    const onSrv = srv0 && shapeAt(srv0, m.expected);
    ck("after the 403, Web1 does not keep showing a move nobody else will ever get", !loc || onSrv,
      `Web1 shows the moved channel, server/peers keep the old one; nothing tells the user and nothing retries`);
  }
  await sim.until(app.api.manageSyncRoom({ action: "setPeerRole", targetCid: cid, role: "edit" }));
  sim.note("App: set Web1 back to edit");
  await drawTrend(sim, web2, { x: 600, y: 100 }, { x: 800, y: 150 });
  await sim.advance(70000);
  ck("Web1 is an editor again", web1.api.syncState.myRole === "edit", web1.api.syncState.myRole);
  const kept = web1.find(id) && shapeAt(web1.find(id), m.expected);
  const srv = sim.server.room(roomId).shapes.find((s) => s.id === id);
  const onServer = srv && shapeAt(srv, m.expected);
  ck("once edit is restored, Web1 and the server agree on the channel", !!kept === !!onServer, `Web1 shows ${describe(web1.find(id))}; server ${describe(srv)}`);
  const m2 = await moveShape(sim, web1, id, { x: -20, y: 0 });
  await sim.advance(70000);
  ck("after edit is restored, Web1's next move syncs", convergence(sim, all, roomId, id, m2.expected).length === 0, convergence(sim, all, roomId, id, m2.expected).join("; "));
});

add("6c", "roles", "host kicks Web2: Web2 stops syncing but its drawings stay draggable", async (sim, ck) => {
  const { app, web1, web2 } = three(sim);
  const roomId = await makeRoom(sim, app, [web1, web2]);
  const id = await drawChannel(sim, web1, A, B, C);
  await sim.advance(70000);
  const hostView = app.api.syncState.peers.find((p) => p.label && p.cid !== app.api.syncClientId && p.cid === web2.api.syncClientId);
  await sim.until(app.api.manageSyncRoom({ action: "kick", targetCid: web2.api.syncClientId }));
  sim.note(`App kicked Web2 (peer visible to host: ${!!hostView})`);
  await sim.advance(70000);
  ck("Web2 left the room with an error", !web2.api.syncState.active, `active=${web2.api.syncState.active} err=${web2.api.syncState.error}`);
  const m = await moveShape(sim, web2, id, { x: 10, y: 10 });
  ck("Web2 can still drag its copy", m.ok, fmtPts(m.after));
  const integ = integrityAll([app, web1, web2]);
  ck("integrity", integ.length === 0, integ.join("; "));
  void roomId;
});

add("3e", "midway", "pending push sends a half-drawn channel (2nd channel started < 1 s after the 1st)", async (sim, ck) => {
  const { app, web1, web2 } = three(sim);
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, app, [web1, web2]);
  await drawChannel(sim, web1, A, B, C, { frames: 3, frameMs: 30 });
  await sim.advance(200);
  // Second channel: the push timer of the first one fires while this one is still a draft.
  const A2 = { x: 150, y: 500 }, B2 = { x: 450, y: 450 }, C2 = { x: 250, y: 560 };
  const id2 = await drawChannel(sim, web1, A2, B2, C2, { frames: 10, frameMs: 150 });
  const finishedAt = sim.sched.now;
  const early = sim.server.puts.filter((p) => p.t < finishedAt && p.status === 200 && p.shapes.some((s) => s.id === id2));
  const bad = early.map((p) => { const s = p.shapes.find((x) => x.id === id2); return `${p.who} pushed it at t+${((p.t - sim.t0) / 1000).toFixed(2)}s with ${s.pts.length} pts ${fmtPts(screenPts(s))}`; });
  ck("no half-drawn channel is ever pushed to the room", early.length === 0, bad.join("; "));
  await sim.advance(70000);
  const conv = convergence(sim, all, roomId, id2, [A2, B2, C2]);
  ck("finished 2nd channel converges", conv.length === 0, conv.join("; "));
  const integ = integrityAll(all);
  ck("integrity", integ.length === 0, integ.join("; "));
});

add("4e", "conflict", "two pushes reach the server together (D1 store: conditional write)", async (sim, ck) => {
  sim.server.setAtomic(true);
  const { app, web1, web2 } = three(sim);
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, app, [web1, web2]);
  const ch = await drawChannel(sim, web1, A, B, C);
  const tr = await drawTrend(sim, web1, { x: 600, y: 100 }, { x: 800, y: 150 });
  await sim.advance(70000);
  sim.server.setLatency(15, 40);
  // Web1 moves the channel, Web2 moves the trend line; releases 20 ms apart.
  const p1 = moveShape(sim, web1, ch, { x: 50, y: 50 }, { frames: 2, frameMs: 10 });
  const m1 = await p1;
  const m2 = await moveShape(sim, web2, tr, { x: -40, y: 60 }, { frames: 2, frameMs: 10, from: (sh) => along(sh, 0.4) });
  await sim.advance(5000);
  const puts = sim.server.log.filter((l) => l.method === "PUT").slice(-2);
  ck("the server never hands out the same version twice", !(puts.length === 2 && puts[0].status === 200 && puts[1].status === 200 && puts[0].version === puts[1].version),
    puts.map((p) => `${p.who} expected v${p.expectedVersion} -> ${p.status} v${p.version}`).join(" | "));
  await sim.advance(130000);
  const div = all.filter((c) => JSON.stringify(c.shapes().map((s) => [s.id, s.pts])) !== JSON.stringify(sim.server.room(roomId).shapes.map((s) => [s.id, s.pts]))).map((c) => c.name);
  ck("all clients end with what the server has", div.length === 0, `diverged for good: ${div.join(", ")} (same version number, different drawings: their polls never apply it)`);
  void m1; void m2;
});
add("4e-kv", "conflict", "two pushes reach the server together on KV (no atomic write): clients still converge", async (sim, ck) => {
  const { app, web1, web2 } = three(sim);
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, app, [web1, web2]);
  const ch = await drawChannel(sim, web1, A, B, C);
  const tr = await drawTrend(sim, web1, { x: 600, y: 100 }, { x: 800, y: 150 });
  await sim.advance(70000);
  sim.server.setLatency(15, 40);
  // Web1 moves the channel, Web2 moves the trend line; releases 20 ms apart.
  const p1 = moveShape(sim, web1, ch, { x: 50, y: 50 }, { frames: 2, frameMs: 10 });
  const m1 = await p1;
  const m2 = await moveShape(sim, web2, tr, { x: -40, y: 60 }, { frames: 2, frameMs: 10, from: (sh) => along(sh, 0.4) });
  await sim.advance(5000);
  const puts = sim.server.log.filter((l) => l.method === "PUT").slice(-2);
  sim.note("KV cannot compare-and-set: the same version may be handed out twice; only convergence is required");
  void ("the server never hands out the same version twice", !(puts.length === 2 && puts[0].status === 200 && puts[1].status === 200 && puts[0].version === puts[1].version),
    puts.map((p) => `${p.who} expected v${p.expectedVersion} -> ${p.status} v${p.version}`).join(" | "));
  await sim.advance(130000);
  const div = all.filter((c) => JSON.stringify(c.shapes().map((s) => [s.id, s.pts])) !== JSON.stringify(sim.server.room(roomId).shapes.map((s) => [s.id, s.pts]))).map((c) => c.name);
  ck("all clients end with what the server has", div.length === 0, `diverged for good: ${div.join(", ")} (same version number, different drawings: their polls never apply it)`);
  void m1; void m2;
});

add("6d", "roles", "App joins while Web1's push is being written (join writes the room too)", async (sim, ck) => {
  const app = sim.client({ name: "App", ticker: APP_TICKER, kind: "app" });
  const web1 = sim.client({ name: "Web1", ticker: WEB_TICKER });
  const web2 = sim.client({ name: "Web2", ticker: WEB_TICKER });
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, web1, [web2]);
  const ch = await drawChannel(sim, web1, A, B, C);
  await sim.advance(70000);
  sim.server.setLatency(15, 40);
  // Web1 drags; its push goes out 1 s after mouseup. App opens the room link at that moment.
  const m = await moveShape(sim, web1, ch, { x: 60, y: 30 }, { frames: 2, frameMs: 20 });
  // Web1's PUT is handled 1030 ms after mouseup (read at +1045, write at +1085). The App's join GET,
  // sent at +1010, reads at +1055 and - being a new peer - writes the record it read at +1095.
  await sim.advance(1010);
  const joinP = app.api.joinSyncRoom(roomId);
  await sim.until(joinP);
  sim.note("App joined");
  await sim.advance(3000);
  const rec = sim.server.room(roomId);
  ck("room version never goes backwards / a confirmed push is never undone by a join", web1.api.syncState.version <= rec.version && shapeAt(rec.shapes.find((s) => s.id === ch), m.expected),
    `Web1 thinks v${web1.api.syncState.version}; server is v${rec.version} with ${describe(rec.shapes.find((s) => s.id === ch))}`);
  await sim.advance(70000);
  const m2 = await moveShape(sim, web1, ch, { x: -20, y: 20 });
  await sim.advance(70000);
  const conv = convergence(sim, all, roomId, ch, m2.expected);
  ck("Web1 can still get later moves through", conv.length === 0, conv.join("; "));
});

add("4f", "conflict", "Cloudflare KV allows 1 write/s per key: a push right after a join write fails (500)", async (sim, ck) => {
  const app = sim.client({ name: "App", ticker: APP_TICKER, kind: "app" });
  const web1 = sim.client({ name: "Web1", ticker: WEB_TICKER });
  const web2 = sim.client({ name: "Web2", ticker: WEB_TICKER });
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, web1, [web2]);
  const ch = await drawChannel(sim, web1, A, B, C);
  await sim.advance(70000);
  sim.server.setKvWriteLimit(1000);
  // Web1 drags; its push leaves 1 s after mouseup. The App opens the room 400 ms before that:
  // the join records a new peer, i.e. writes the room key, and the push comes < 1 s later.
  const m1 = await moveShape(sim, web1, ch, { x: 50, y: 40 }, { frames: 2, frameMs: 20 });
  await sim.advance(560);
  await sim.until(app.api.joinSyncRoom(roomId));
  await sim.advance(3000);
  const st = sim.server.log.filter((l) => l.method === "PUT").slice(-1).map((p) => `${p.who} PUT -> ${p.status}`);
  sim.note(`${st.join(" ")}; Web1 sync status=${web1.api.syncState.status} error=${web1.api.syncState.error}`);
  await sim.advance(130000);
  const c1 = convergence(sim, all, roomId, ch, m1.expected);
  ck("Web1's move survives a transient server error (retried)", c1.length === 0, `${st.join(" ")}; ${c1.join("; ")}`);
});

add("6e", "roles", "Web1 is offline for 40 s, drags meanwhile; App edits; Web1 comes back", async (sim, ck) => {
  const { app, web1, web2 } = three(sim);
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, app, [web1, web2]);
  const ch = await drawChannel(sim, web1, A, B, C);
  await sim.advance(3000);
  const tr = await drawTrend(sim, web1, { x: 600, y: 100 }, { x: 800, y: 150 });
  await sim.advance(70000);
  web1.offline = true;
  sim.note("Web1 goes offline");
  const m1 = await moveShape(sim, web1, ch, { x: 50, y: 40 });
  await sim.advance(5000);
  const m2 = await moveShape(sim, app, tr, { x: -40, y: 60 }, { from: (sh) => along(sh, 0.4) });
  await sim.advance(35000);
  web1.offline = false;
  sim.note("Web1 back online");
  await sim.advance(130000);
  const c1 = convergence(sim, all, roomId, ch, m1.expected);
  const c2 = convergence(sim, all, roomId, tr, m2.expected);
  ck("Web1's offline move is sent when it is back (not dropped)", c1.length === 0, c1.join("; "));
  ck("App's move survives", c2.length === 0, c2.join("; "));
});

// 7. Randomised sessions: health + lost updates --------------------------------------------------------
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

async function randomSession(sim, ck, seed) {
  const r = rng(seed);
  const { app, web1, web2 } = three(sim);
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, app, [web1, web2]);
  const lastEdit = new Map(); // id -> [{t, pts, who}]
  const created = new Set();
  let orphanDrags = 0, drags = 0, failedStarts = 0;
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  for (let step = 0; step < 40; step++) {
    const c = pick(all);
    const roll = r();
    if (roll < 0.2 || c.shapes().length === 0) {
      const ox = Math.floor(r() * 300), oy = Math.floor(r() * 150);
      const a = { x: 150 + ox, y: 250 + oy }, b = { x: 400 + ox, y: 180 + oy }, cc = { x: 220 + ox, y: 330 + oy };
      const id = await drawChannel(sim, c, a, b, cc, { frames: 3 + Math.floor(r() * 6), frameMs: 50 + Math.floor(r() * 200) });
      if (c.find(id)) { created.add(id); (lastEdit.get(id) || lastEdit.set(id, []).get(id)).push({ t: sim.sched.now, pts: [a, b, cc], who: c.name }); }
    } else {
      const shapes = c.shapes().filter((s) => s.tool === "channel");
      if (shapes.length) {
        const sh = pick(shapes);
        const d = { x: Math.round((r() - 0.5) * 80), y: Math.round((r() - 0.5) * 60) };
        drags++;
        const m = await moveShape(sim, c, sh.id, d, { frames: 2 + Math.floor(r() * 12), frameMs: 40 + Math.floor(r() * 200) });
        if (m.occluded) { drags--; continue; }
        if (!m.started) failedStarts++;
        if (m.orphaned) orphanDrags++;
        if (m.ok) (lastEdit.get(sh.id) || lastEdit.set(sh.id, []).get(sh.id)).push({ t: sim.sched.now, pts: m.expected, who: c.name });
      }
    }
    await sim.advance(Math.floor(r() * 6000));
  }
  await sim.advance(130000);
  // Every channel ever created still exists, and sits where its last edit (or one made within 2 s of it) put it.
  let lostCreates = 0, lostMoves = 0;
  const lostDetail = [];
  const rec = sim.server.room(roomId);
  for (const id of created) {
    const srv = rec.shapes.find((s) => s.id === id);
    if (!srv) { lostCreates++; lostDetail.push(`created ${String(id).slice(-5)} missing`); continue; }
    const edits = lastEdit.get(id) || [];
    const last = edits[edits.length - 1];
    const ok = edits.filter((e) => last.t - e.t <= 2000).some((e) => shapeAt(srv, e.pts, 1));
    if (!ok) { lostMoves++; lostDetail.push(`${String(id).slice(-5)}: last edit by ${last.who} lost`); }
  }
  ck(`seed ${seed}: no drawn channel disappears`, lostCreates === 0, `${lostCreates}/${created.size} lost; ${lostDetail.filter((x) => x.includes("missing")).slice(0, 4).join("; ")}`);
  ck(`seed ${seed}: every channel ends where its last drag put it`, lostMoves === 0, `${lostMoves}/${created.size - lostCreates} wrong; ${lostDetail.filter((x) => x.includes("lost")).slice(0, 4).join("; ")}`);
  ck(`seed ${seed}: no drag edits an orphaned object`, orphanDrags === 0, `${orphanDrags}/${drags} drags orphaned mid-way`);
  ck(`seed ${seed}: every mousedown on a channel starts a drag`, failedStarts === 0, `${failedStarts}/${drags} did not start`);
  const ids = rec.shapes.map((s) => s.id).sort().join(",");
  const div = all.filter((c) => c.shapes().map((s) => s.id).sort().join(",") !== ids).map((c) => c.name);
  ck(`seed ${seed}: all clients converge with the server`, div.length === 0, `diverged: ${div.join(",")}`);
  const integ = integrityAll(all);
  ck(`seed ${seed}: integrity`, integ.length === 0, integ.slice(0, 5).join("; "));
  // Final: the most recent channel is still draggable on every client.
  const target = [...rec.shapes].reverse().map((s) => s.id).find((id) => created.has(id));
  if (target) await stillDraggableEverywhere(sim, all, roomId, target, ck);
}
for (const seed of [1, 2, 3, 4, 5, 6]) add(`7-${seed}`, "random", `randomised 3-client session, seed ${seed}`, (sim, ck) => randomSession(sim, ck, seed));

// 8. Two tabs of the SAME profile (e.g. two App chart tabs): storage events ----------------------------
add("8a", "profile", "2 windows of ONE profile: the other window's save (storage event) lands mid-drag", async (sim, ck) => {
  const prof = sim.profile();
  const winA = sim.client({ name: "ChromeWinA", ticker: WEB_TICKER, profile: prof });
  const winB = sim.client({ name: "ChromeWinB", ticker: WEB_TICKER, profile: prof });
  const app = sim.client({ name: "App", ticker: APP_TICKER, kind: "app" });
  sim.note(`windows of one profile share sync client id: ${winA.api.syncClientId === winB.api.syncClientId}`);
  const roomId = await makeRoom(sim, app, [winA]);
  await sim.until(winB.api.joinSyncRoom(roomId));
  const id = await drawChannel(sim, app, A, B, C);
  await sim.advance(70000);
  let orphanAt = null;
  winB.setHidden(true); winB.setHidden(false); // window B was looked at: it polls now and again in 10 s
  await sim.advance(5000);
  const m = await moveShape(sim, winA, id, { x: 60, y: 20 }, {
    frames: 30, frameMs: 200,
    afterFrame: async (i) => {
      if (i === 2) { app.setHidden(true); app.setHidden(false); await sim.advance(100); await drawTrend(sim, app, { x: 600, y: 100 }, { x: 800, y: 150 }); }
      if (winA.api.state.drag && !winA.shapes().includes(winA.api.state.drag.shape) && orphanAt === null) orphanAt = i;
    },
  });
  ck("window A's drag is not orphaned when window B applies a remote version (storage event)", orphanAt === null, `orphaned at frame ${orphanAt}`);
  ck("window A's move is kept", m.ok, `after=${fmtPts(m.after)} expected=${fmtPts(m.expected)}`);
  await sim.advance(70000);
  const conv = convergence(sim, [app, winA, winB], roomId, id, m.expected);
  ck("and reaches the App", conv.length === 0, conv.join("; "));
});

// 9. drawings.json shared by every page / profile (launcher disk + backups) -----------------------------
add("9a", "disk", "one drawings.json for all profiles: saves are merged, nothing replaced", async (sim, ck) => {
  const disk = sim.disk();
  const app = sim.client({ name: "App", ticker: "BTCUSD", kind: "app", disk });
  const web1 = sim.client({ name: "Web1", ticker: "EURUSD", disk });
  const web2 = sim.client({ name: "Web2", ticker: "GBPUSD", disk });
  const ids = {};
  for (const c of [app, web1, web2]) { ids[c.name] = await drawChannel(sim, c, A, B, C); await sim.advance(500); }
  const onDisk = JSON.parse(disk.raw);
  const keys = Object.keys(onDisk).filter((k) => !k.startsWith("__"));
  ck("drawings.json (what backups copy) holds every profile's symbols", ["BTCUSD", "EURUSD", "GBPUSD"].every((k) => Array.isArray(onDisk[k]) && onDisk[k].length), `drawings.json has only: ${keys.join(",")} (last writer: ${disk.writers[disk.writers.length - 1]})`);
  // Every window on this computer shares one set of drawings (App, each browser, each profile):
  // a new profile starts from the merged file and sees all of them.
  const web3 = sim.client({ name: "Web3(new profile)", ticker: "GBPUSD", disk });
  ck("a fresh profile starts from every profile's drawings", web3.shapes().length === 1, `got ${web3.shapes().length} shapes on GBPUSD`);
});


// 10. Timeframe visibility (visRanges) across windows ---------------------------------------------------
/** Emulates the Visibility tab: the dialog is open while the rows are edited, then OK saves. */
async function setVisibility(sim, c, id, ranges, holdMs = 300) {
  const sh = c.find(id);
  if (!sh) return false;
  c.api.state.settingsModalOpen = true;
  sh.visRanges = JSON.parse(JSON.stringify(ranges));
  await sim.advance(holdMs);
  c.api.state.settingsModalOpen = false;
  c.api.saveDb();
  sim.note(`${c.name}: set visibility ${JSON.stringify(ranges)}`);
  return true;
}
const HOURS_1_4 = { ticks: { on: false }, seconds: { on: false, min: 1, max: 59 }, minutes: { on: false, min: 1, max: 59 }, hours: { on: true, min: 1, max: 4 }, days: { on: false, min: 1, max: 366 }, weeks: { on: false, min: 1, max: 52 }, months: { on: false, min: 1, max: 12 }, ranges: { on: false } };
const sameVis = (a, b) => JSON.stringify(a) === JSON.stringify(b);

add("10a", "vis", "visibility set on Web1 reaches App and Web2 and hides the channel on other timeframes", async (sim, ck) => {
  const { app, web1, web2 } = three(sim);
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, app, [web1, web2]);
  const id = await drawChannel(sim, web1, A, B, C);
  await sim.advance(70000);
  await setVisibility(sim, web1, id, HOURS_1_4);
  await sim.advance(70000);
  for (const c of all) {
    const sh = c.find(id);
    ck(`${c.name} has the visibility rule`, sh && sameVis(c.api.normalizeVisRanges(sh.visRanges), c.api.normalizeVisRanges(HOURS_1_4)), JSON.stringify(sh && sh.visRanges));
    ck(`${c.name}: shown on 1H and 4H, hidden on 15m, 1D and 8H`, sh && c.api.isShapeVisible(sh, "60") && c.api.isShapeVisible(sh, "240") && !c.api.isShapeVisible(sh, "15") && !c.api.isShapeVisible(sh, "1D") && !c.api.isShapeVisible(sh, "480"), "");
  }
  const srv = sim.server.room(roomId).shapes.find((s) => s.id === id);
  ck("the room holds it", srv && sameVis(srv.visRanges, HOURS_1_4), JSON.stringify(srv && srv.visRanges));
  ck("integrity", integrityAll(all).length === 0, integrityAll(all).join("; "));
});

add("10b", "vis", "Web1 changes visibility while Web2 moves the SAME channel: both edits kept", async (sim, ck) => {
  const { app, web1, web2 } = three(sim);
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, app, [web1, web2]);
  const id = await drawChannel(sim, web1, A, B, C);
  await sim.advance(70000);
  const visP = setVisibility(sim, web1, id, HOURS_1_4, 600);
  const m = await moveShape(sim, web2, id, { x: 40, y: 25 });
  await visP;
  ck("Web2's drag works", m.ok, fmtPts(m.after));
  await sim.advance(90000);
  const conv = convergence(sim, all, roomId, id, m.expected);
  ck("everyone ends with Web2's position", conv.length === 0, conv.join("; "));
  for (const c of all) {
    const sh = c.find(id);
    ck(`${c.name} also kept Web1's visibility`, sh && sameVis(c.api.normalizeVisRanges(sh.visRanges), c.api.normalizeVisRanges(HOURS_1_4)), JSON.stringify(sh && sh.visRanges));
  }
});

add("10c", "vis", "visibility arrives while App is dragging that channel: drag kept, rule taken", async (sim, ck) => {
  const { app, web1, web2 } = three(sim);
  const all = [app, web1, web2];
  const roomId = await makeRoom(sim, app, [web1, web2]);
  const id = await drawChannel(sim, web1, A, B, C);
  await sim.advance(70000);
  await setVisibility(sim, web1, id, HOURS_1_4);
  await sim.advance(1500);
  // App drags slowly while its poll brings Web1's rule.
  const m = await moveShape(sim, app, id, { x: -30, y: 20 }, { frames: 40, frameMs: 250 });
  ck("App's drag is never orphaned and moves the channel", m.ok && !m.orphaned, `orphaned=${m.orphaned} after=${fmtPts(m.after)}`);
  await sim.advance(90000);
  const conv = convergence(sim, all, roomId, id, m.expected);
  ck("everyone ends with App's position", conv.length === 0, conv.join("; "));
  for (const c of all) {
    const sh = c.find(id);
    ck(`${c.name} has Web1's visibility`, sh && sameVis(c.api.normalizeVisRanges(sh.visRanges), c.api.normalizeVisRanges(HOURS_1_4)), JSON.stringify(sh && sh.visRanges));
  }
});

add("10d", "vis", "visibility saved in one profile survives other profiles' saves on disk (no room)", async (sim, ck) => {
  const disk = sim.disk();
  const app = sim.client({ name: "App", ticker: "XAUUSD", kind: "app", disk });
  const web1 = sim.client({ name: "Web1", ticker: "XAUUSD", disk });
  const id = await drawChannel(sim, web1, A, B, C);
  await sim.advance(500);
  await setVisibility(sim, web1, id, HOURS_1_4);
  await sim.advance(500);
  const web2 = sim.client({ name: "Web2(profile 2)", ticker: "EURUSD", disk });
  await drawChannel(sim, web2, A, B, C);
  await sim.advance(500);
  await drawTrend(sim, app, { x: 600, y: 100 }, { x: 800, y: 150 });
  await sim.advance(500);
  const onDisk = JSON.parse(disk.raw);
  const sh = (onDisk.XAUUSD || []).find((s) => s.id === id);
  ck("drawings.json (what backups copy) keeps the channel with its visibility", !!sh && sameVis(sh.visRanges, HOURS_1_4), JSON.stringify(sh && sh.visRanges));
  ck("and keeps profile 2's symbol", Array.isArray(onDisk.EURUSD) && onDisk.EURUSD.length === 1, Object.keys(onDisk).join(","));
  const inApp = app.find(id);
  ck("the App window got the channel with its visibility from the launcher", !!inApp && sameVis(inApp.visRanges, HOURS_1_4), JSON.stringify(inApp && inApp.visRanges));
});

scenarios.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
module.exports = { scenarios };
