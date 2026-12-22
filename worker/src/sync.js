import { readJsonLimited, syncJsonResponse, timingSafeEqualStr } from "./http.js";
import { getStore } from "./store.js";

const SYNC_TTL_SEC = 604800;
const SYNC_MAX_BYTES = 524288;
const MANAGE_MAX_BYTES = 4096;

function isValidRoomId(id) {
  return typeof id === "string" && /^[a-zA-Z0-9_-]{4,32}$/.test(id);
}

function upsertPeer(existingPeers, cid, label) {
  const list = Array.isArray(existingPeers) ? existingPeers.slice() : [];
  if (!cid) return list;
  const now = Date.now();
  const cleanLabel = typeof label === "string" && label.trim() ? label.trim().slice(0, 48) : "Device";
  const filtered = list.filter((p) => p && p.cid && p.cid !== cid);
  filtered.push({ cid: cid.slice(0, 64), label: cleanLabel, lastSeen: now });
  return filtered.slice(-24);
}

function resolveRole(record, cid) {
  if (!cid) return record.joinRole || "view";
  if (record.creatorCid && cid === record.creatorCid) return "host";
  const roles = record.roles && typeof record.roles === "object" ? record.roles : {};
  if (roles[cid] === "edit" || roles[cid] === "view") return roles[cid];
  return record.joinRole === "edit" ? "edit" : "view";
}

function publicPeers(record, selfCid, isHostView = false) {
  const peers = Array.isArray(record?.peers) ? record.peers : [];
  return peers.map((p, idx) => {
    const isCreator = !!record.creatorCid && p.cid === record.creatorCid;
    const isSelf = !!selfCid && p.cid === selfCid;
    let visibleCid = p.cid;
    if (!isHostView) {
      if (isCreator) {
        visibleCid = "host";
      } else if (!isSelf) {
        visibleCid = `peer-${idx}`;
      }
    }
    return {
      cid: visibleCid,
      label: p.label || "Device",
      lastSeen: Number(p.lastSeen) || 0,
      role: resolveRole(record, p.cid),
      isSelf,
    };
  });
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function syncHtmlPage(record, origin) {
  const id = escapeHtml(record.id);
  const ticker = escapeHtml(record.ticker || "DEFAULT");
  const count = Array.isArray(record.shapes) ? record.shapes.length : 0;
  const modeLabel = record.mode === "snapshot" ? "Snapshot (1-way)" : "Live Sync (2-way)";
  const deepLink = `nolinelimit://sync?id=${encodeURIComponent(record.id)}`;
  const jsonUrl = `${origin}/sync/${encodeURIComponent(record.id)}?format=json`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>NoLineLimit Sync · ${ticker}</title>
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#131722;color:#d1d4dc;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;padding:20px}
.card{width:100%;max-width:400px;background:#1e222d;border:1px solid #2a2e39;border-radius:14px;padding:24px;box-shadow:0 18px 48px rgba(0,0,0,.45)}
h1{margin:0 0 6px;font-size:18px;color:#f0f3fa}
.meta{font-size:13px;color:#9598a1;margin-bottom:18px}
.pill{display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(41,98,255,.18);color:#5b9cf6;font-size:12px;font-weight:600;margin-right:6px}
.btn{display:block;width:100%;box-sizing:border-box;text-align:center;padding:12px 16px;border-radius:10px;font-size:14px;font-weight:600;text-decoration:none;cursor:pointer;border:none;margin-top:10px}
.btn-pri{background:#2962ff;color:#fff}
.btn-sec{background:#2a2e39;color:#d1d4dc}
.code{margin-top:14px;padding:10px;border-radius:8px;background:#131722;border:1px solid #2a2e39;font-family:monospace;font-size:12px;word-break:break-all;color:#9598a1}
</style>
</head>
<body>
<div class="card">
  <h1>NoLineLimit Chart Sync</h1>
  <div class="meta">
    <span class="pill">${ticker}</span>
    <span class="pill">${count} drawings</span>
    <span class="pill">${modeLabel}</span>
  </div>
  <a class="btn btn-pri" href="${deepLink}">Open in NoLineLimit Mobile</a>
  <a class="btn btn-sec" href="${jsonUrl}">View Sync JSON</a>
  <div class="code">Room ID: ${id}</div>
</div>
</body>
</html>`;
}

async function readRoom(env, key) {
  const raw = await getStore(env).get(key);
  if (!raw) {
    return { error: syncJsonResponse({ error: "Room not found" }, 404) };
  }
  try {
    return { record: JSON.parse(raw) };
  } catch {
    return { error: syncJsonResponse({ error: "Corrupted room data" }, 500) };
  }
}

async function writeRoom(env, key, record) {
  await getStore(env).put(key, JSON.stringify(record), {
    expirationTtl: SYNC_TTL_SEC,
  });
}

async function handleCreateRoom(request, env, url) {
  const parsed = await readJsonLimited(request, SYNC_MAX_BYTES);
  if (parsed.error) {
    return syncJsonResponse({ error: parsed.error }, parsed.status);
  }
  const body = parsed.body;
  const ticker = typeof body?.ticker === "string" ? body.ticker.trim() : "";
  if (!ticker || ticker.length > 64 || !Array.isArray(body?.shapes)) {
    return syncJsonResponse({ error: "Invalid ticker or shapes" }, 400);
  }
  const mode = body.mode === "snapshot" ? "snapshot" : "live";
  const joinRole = body.joinRole === "edit" ? "edit" : "view";
  const id = isValidRoomId(body.id) ? body.id : crypto.randomUUID().replace(/-/g, "").slice(0, 10);
  const key = `sync:${id}`;
  if ((await getStore(env).get(key)) !== null) {
    return syncJsonResponse({ error: "Room already exists" }, 409);
  }
  const creatorCid = typeof body.clientId === "string" ? body.clientId.slice(0, 64) : "";
  const hostToken = crypto.randomUUID().replace(/-/g, "");
  const peers = upsertPeer([], creatorCid, body.clientLabel);
  const record = {
    id,
    ticker,
    shapes: body.shapes,
    mode,
    joinRole,
    locked: false,
    roles: {},
    bannedCids: [],
    hostToken,
    version: 1,
    updatedAt: Date.now(),
    creatorCid,
    peerConnected: false,
    peers,
  };
  await writeRoom(env, key, record);
  return syncJsonResponse({
    ok: true,
    id,
    ticker,
    mode,
    joinRole,
    locked: false,
    myRole: "host",
    hostToken,
    version: record.version,
    updatedAt: record.updatedAt,
    peerConnected: false,
    peers: publicPeers(record, creatorCid, true),
    url: `${url.origin}/sync/${id}`,
  });
}

async function handleManageRoom(request, env, key, id) {
  const { record: existing, error } = await readRoom(env, key);
  if (error) return error;

  const token = request.headers.get("X-Host-Token") || "";
  if (!existing.hostToken || !timingSafeEqualStr(token, existing.hostToken)) {
    return syncJsonResponse({ error: "Host authorization required" }, 403);
  }
  const parsed = await readJsonLimited(request, MANAGE_MAX_BYTES);
  if (parsed.error) {
    return syncJsonResponse({ error: parsed.error }, parsed.status);
  }
  const body = parsed.body;
  existing.roles = existing.roles && typeof existing.roles === "object" ? existing.roles : {};
  existing.bannedCids = Array.isArray(existing.bannedCids) ? existing.bannedCids : [];
  existing.peers = Array.isArray(existing.peers) ? existing.peers : [];

  if (body?.action === "setJoinRole") {
    existing.joinRole = body.joinRole === "edit" ? "edit" : "view";
  } else if (body?.action === "setLocked") {
    existing.locked = !!body.locked;
  } else if (body?.action === "setPeerRole" && typeof body.targetCid === "string") {
    const target = body.targetCid.slice(0, 64);
    if (target && target !== existing.creatorCid) {
      existing.roles[target] = body.role === "edit" ? "edit" : "view";
    }
  } else if (body?.action === "kick" && typeof body.targetCid === "string") {
    const target = body.targetCid.slice(0, 64);
    if (target && target !== existing.creatorCid) {
      if (!existing.bannedCids.includes(target)) existing.bannedCids.push(target);
      delete existing.roles[target];
      existing.peers = existing.peers.filter((p) => p && p.cid !== target);
    }
  } else {
    return syncJsonResponse({ error: "Invalid manage action" }, 400);
  }
  await writeRoom(env, key, existing);
  return syncJsonResponse({
    ok: true,
    id,
    joinRole: existing.joinRole || "view",
    locked: !!existing.locked,
    peers: publicPeers(existing, existing.creatorCid, true),
  });
}

async function handleGetRoom(request, env, url, key) {
  const { record, error } = await readRoom(env, key);
  if (error) return error;

  const accept = request.headers.get("Accept") || "";
  const wantJson = url.searchParams.get("format") === "json" || !accept.includes("text/html");
  if (!wantJson) {
    return new Response(syncHtmlPage(record, url.origin), {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
  const cid = (url.searchParams.get("cid") || "").slice(0, 64);
  const clabel = (url.searchParams.get("clabel") || "").slice(0, 64);
  const banned = Array.isArray(record.bannedCids) ? record.bannedCids : [];
  if (cid && banned.includes(cid)) {
    return syncJsonResponse({ error: "You were removed from this room" }, 403);
  }
  const alreadyIn = cid && Array.isArray(record.peers) && record.peers.some((p) => p && p.cid === cid);
  if (record.locked && cid !== record.creatorCid && !alreadyIn) {
    return syncJsonResponse({ error: "Room is locked by host" }, 403);
  }
  let dirty = false;
  if (cid && record.creatorCid && cid !== record.creatorCid && !record.peerConnected) {
    record.peerConnected = true;
    dirty = true;
  }
  if (cid) {
    const prev = Array.isArray(record.peers) ? record.peers.find((p) => p.cid === cid) : null;
    if (!prev || (clabel && prev.label !== clabel)) {
      record.peers = upsertPeer(record.peers, cid, clabel);
      dirty = true;
    }
  }
  if (dirty) {
    await writeRoom(env, key, record);
  }
  const hostToken = request.headers.get("X-Host-Token") || "";
  const isAuthedHost = !!record.hostToken && timingSafeEqualStr(hostToken, record.hostToken);
  return syncJsonResponse({
    ok: true,
    id: record.id,
    ticker: record.ticker,
    shapes: record.shapes,
    mode: record.mode,
    joinRole: record.joinRole || "view",
    locked: !!record.locked,
    myRole: resolveRole(record, cid),
    version: record.version,
    updatedAt: record.updatedAt,
    peerConnected: !!record.peerConnected,
    peers: publicPeers(record, cid, isAuthedHost),
  });
}

async function handleUpdateRoom(request, env, key, id) {
  const { record: existing, error } = await readRoom(env, key);
  if (error) return error;

  if (existing.mode === "snapshot") {
    return syncJsonResponse({ error: "Snapshot is read-only" }, 403);
  }
  const parsed = await readJsonLimited(request, SYNC_MAX_BYTES);
  if (parsed.error) {
    return syncJsonResponse({ error: parsed.error }, parsed.status);
  }
  const body = parsed.body;
  if (!Array.isArray(body?.shapes)) {
    return syncJsonResponse({ error: "Invalid shapes" }, 400);
  }
  const cid = typeof body.clientId === "string" ? body.clientId.slice(0, 64) : "";
  const banned = Array.isArray(existing.bannedCids) ? existing.bannedCids : [];
  if (cid && banned.includes(cid)) {
    return syncJsonResponse({ error: "You were removed from this room" }, 403);
  }
  const hostToken = request.headers.get("X-Host-Token") || "";
  const isAuthedHost = !!existing.hostToken && timingSafeEqualStr(hostToken, existing.hostToken);
  const role = isAuthedHost ? "host" : resolveRole(existing, cid);
  if (role === "host" && existing.hostToken && !isAuthedHost) {
    return syncJsonResponse({ error: "Host authorization required" }, 403);
  }
  if (role !== "host" && role !== "edit") {
    return syncJsonResponse({ error: "Read-only permission" }, 403);
  }
  if (body.expectedVersion !== undefined && Number(body.expectedVersion) !== (Number(existing.version) || 1)) {
    return syncJsonResponse(
      { error: "Version conflict", version: Number(existing.version) || 1 },
      409
    );
  }
  const ticker = typeof body.ticker === "string" && body.ticker.trim() && body.ticker.trim().length <= 64
    ? body.ticker.trim()
    : existing.ticker;
  const peerConnected = !!existing.peerConnected || (!!cid && !!existing.creatorCid && cid !== existing.creatorCid);
  const peers = upsertPeer(existing.peers, cid, body.clientLabel);
  const record = {
    id,
    ticker,
    shapes: body.shapes,
    mode: "live",
    joinRole: existing.joinRole || "view",
    locked: !!existing.locked,
    roles: existing.roles || {},
    bannedCids: banned,
    hostToken: existing.hostToken || "",
    version: (Number(existing.version) || 1) + 1,
    updatedAt: Date.now(),
    creatorCid: existing.creatorCid || "",
    peerConnected,
    peers,
  };
  await writeRoom(env, key, record);
  return syncJsonResponse({
    ok: true,
    id,
    ticker: record.ticker,
    mode: record.mode,
    joinRole: record.joinRole,
    locked: record.locked,
    myRole: role,
    version: record.version,
    updatedAt: record.updatedAt,
    peerConnected: record.peerConnected,
    peers: publicPeers(record, cid, isAuthedHost),
  });
}

export async function handleSync(request, env, url) {
  if (request.method === "POST" && url.pathname === "/sync") {
    return handleCreateRoom(request, env, url);
  }
  if (!url.pathname.startsWith("/sync/")) {
    return null;
  }
  const parts = url.pathname.slice("/sync/".length).replace(/\/+$/, "").split("/");
  const id = parts[0] || "";
  const subAction = parts[1] || "";
  if (!isValidRoomId(id) || parts.length > 2) {
    return syncJsonResponse({ error: "Invalid room id" }, 400);
  }
  const key = `sync:${id}`;
  if (request.method === "POST" && subAction === "manage") {
    return handleManageRoom(request, env, key, id);
  }
  if (subAction) {
    return syncJsonResponse({ error: "Not found" }, 404);
  }
  if (request.method === "GET") {
    return handleGetRoom(request, env, url, key);
  }
  if (request.method === "PUT") {
    return handleUpdateRoom(request, env, key, id);
  }
  return null;
}
