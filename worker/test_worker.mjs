import assert from "node:assert/strict";
import worker from "./src/index.js";

function createMockKv() {
  const map = new Map();
  return {
    async get(k) {
      return map.has(k) ? map.get(k) : null;
    },
    async put(k, v) {
      map.set(k, String(v));
    },
  };
}

const env = { DOWNLOADS_KV: createMockKv(), ARCHIVE_SECRET: "secret-123" };

async function call(path, init = {}) {
  return worker.fetch(new Request(`https://example.test${path}`, init), env);
}

const createRes = await call("/sync", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    id: "room_test_1",
    ticker: "BTCUSDT",
    shapes: [{ id: 1 }],
    clientId: "host_secret_cid",
    clientLabel: "Host",
  }),
});
assert.equal(createRes.status, 200);
const created = await createRes.json();
assert.equal(created.ok, true);
assert.ok(created.hostToken);

const dupRes = await call("/sync", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    id: "room_test_1",
    ticker: "BTCUSDT",
    shapes: [],
    clientId: "attacker",
  }),
});
assert.equal(dupRes.status, 409);

const getViewer = await call("/sync/room_test_1?format=json&cid=viewer_1");
assert.equal(getViewer.status, 200);
const viewerData = await getViewer.json();
const hostPeer = viewerData.peers.find((p) => p.role === "host");
assert.equal(hostPeer.cid, "host");

const spoofPut = await call("/sync/room_test_1", {
  method: "PUT",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    ticker: "BTCUSDT",
    shapes: [{ id: 2 }],
    clientId: "host_secret_cid",
  }),
});
assert.equal(spoofPut.status, 403);

const validPut = await call("/sync/room_test_1", {
  method: "PUT",
  headers: {
    "Content-Type": "application/json",
    "X-Host-Token": created.hostToken,
  },
  body: JSON.stringify({
    ticker: "BTCUSDT",
    shapes: [{ id: 2 }],
    clientId: "host_secret_cid",
    expectedVersion: 1,
  }),
});
assert.equal(validPut.status, 200);
const updated = await validPut.json();
assert.equal(updated.version, 2);

const conflictPut = await call("/sync/room_test_1", {
  method: "PUT",
  headers: {
    "Content-Type": "application/json",
    "X-Host-Token": created.hostToken,
  },
  body: JSON.stringify({
    ticker: "BTCUSDT",
    shapes: [{ id: 3 }],
    clientId: "host_secret_cid",
    expectedVersion: 1,
  }),
});
assert.equal(conflictPut.status, 409);

const badAuth = await call("/archive", {
  method: "POST",
  headers: { Authorization: "Bearer wrong", "Content-Type": "application/json" },
  body: JSON.stringify({ add: 1 }),
});
assert.equal(badAuth.status, 401);
assert.equal(badAuth.headers.get("Access-Control-Allow-Origin"), "*");

const viewer2Get = await call("/sync/room_test_1?format=json&cid=viewer_2");
assert.equal(viewer2Get.status, 200);
const viewer2Data = await viewer2Get.json();
const otherPeer = viewer2Data.peers.find((p) => !p.isSelf && p.role !== "host");
assert.ok(otherPeer && otherPeer.cid !== "viewer_1");

const kickRes = await call("/sync/room_test_1/manage", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-Host-Token": created.hostToken,
  },
  body: JSON.stringify({ action: "kick", targetCid: "viewer_1" }),
});
assert.equal(kickRes.status, 200);

const kickedGet = await call("/sync/room_test_1?format=json&cid=viewer_1");
assert.equal(kickedGet.status, 403);

const badUpdateHit = await call("/update-hit", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({}),
});
assert.equal(badUpdateHit.status, 400);

const okUpdateHit1 = await call("/update-hit", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ id: "client_12345678", stamp: "v0.1.3-abc" }),
});
assert.equal(okUpdateHit1.status, 200);
const uh1 = await okUpdateHit1.json();
assert.equal(uh1.counted, true);

const okUpdateHit2 = await call("/update-hit", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ id: "client_12345678", stamp: "v0.1.3-abc" }),
});
assert.equal(okUpdateHit2.status, 200);
const uh2 = await okUpdateHit2.json();
assert.equal(uh2.counted, false);

const hugePayload = await call("/install", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ id: "a".repeat(5000) }),
});
assert.equal(hugePayload.status, 413);

console.log("worker/test_worker.mjs: all assertions passed");
