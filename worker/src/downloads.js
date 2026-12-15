import { jsonResponse } from "./http.js";

const REPO = "tuannho0802/NoLineLimit-Plus";
const INITIAL_ARCHIVED = 117;
const CACHE_TTL_SEC = 300;
const DEDUPE_TTL_SEC = 2592000;

function isValidClientKey(val) {
  return typeof val === "string" && /^[a-zA-Z0-9_-]{8,64}$/.test(val);
}

async function getCounter(env, key, fallback = 0) {
  const raw = await env.DOWNLOADS_KV.get(key);
  if (raw === null) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
}

async function getArchived(env) {
  return getCounter(env, "archived", INITIAL_ARCHIVED);
}

async function fetchCurrentGitHubDownloads(env) {
  const headers = {
    "User-Agent": "NoLineLimit-Downloads-Worker",
    Accept: "application/vnd.github+json",
  };
  if (env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
  }
  const res = await fetch(
    `https://api.github.com/repos/${REPO}/releases?per_page=100`,
    {
      headers,
      cf: { cacheTtl: CACHE_TTL_SEC, cacheEverything: true },
    }
  );
  if (!res.ok) return 0;
  const releases = await res.json();
  if (!Array.isArray(releases)) return 0;
  let sum = 0;
  for (const r of releases) {
    if (!Array.isArray(r.assets)) continue;
    for (const a of r.assets) {
      if (typeof a.download_count === "number") {
        sum += a.download_count;
      }
    }
  }
  return sum;
}

async function collectStats(env) {
  const [archived, currentGithub, updates, uniqueInstalls] = await Promise.all([
    getArchived(env),
    fetchCurrentGitHubDownloads(env),
    getCounter(env, "updates", 0),
    getCounter(env, "installs", 0),
  ]);
  const rawDownloads = archived + currentGithub;
  const downloads = Math.max(0, rawDownloads - updates);
  return {
    downloads,
    rawDownloads,
    archived,
    currentGithub,
    updates,
    uniqueInstalls,
  };
}

export async function handleDownloads(request, env, url) {
  if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/badge")) {
    const stats = await collectStats(env);
    return jsonResponse(
      {
        schemaVersion: 1,
        label: "Downloads",
        message: String(stats.downloads),
        color: "089981",
      },
      200,
      { "Cache-Control": `public, max-age=${CACHE_TTL_SEC}` }
    );
  }

  if (request.method === "GET" && url.pathname === "/badge/users") {
    const uniqueInstalls = await getCounter(env, "installs", 0);
    return jsonResponse(
      {
        schemaVersion: 1,
        label: "Users",
        message: String(uniqueInstalls),
        color: "2962FF",
      },
      200,
      { "Cache-Control": `public, max-age=${CACHE_TTL_SEC}` }
    );
  }

  if (request.method === "GET" && url.pathname === "/stats") {
    const stats = await collectStats(env);
    return jsonResponse(stats, 200, {
      "Cache-Control": `public, max-age=${CACHE_TTL_SEC}`,
    });
  }

  if (request.method === "POST" && url.pathname === "/install") {
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: "Invalid JSON" }, 400);
    }
    const id = body && body.id;
    if (!isValidClientKey(id)) {
      return jsonResponse({ error: "Invalid install id" }, 400);
    }
    const markerKey = `inst:${id}`;
    const existing = await env.DOWNLOADS_KV.get(markerKey);
    if (existing !== null) {
      const uniqueInstalls = await getCounter(env, "installs", 0);
      return jsonResponse({ ok: true, counted: false, uniqueInstalls });
    }
    const os = typeof body.os === "string" ? body.os.slice(0, 24) : "";
    const version = typeof body.version === "string" ? body.version.slice(0, 24) : "";
    const next = (await getCounter(env, "installs", 0)) + 1;
    await Promise.all([
      env.DOWNLOADS_KV.put(markerKey, JSON.stringify({ os, version, ts: Date.now() })),
      env.DOWNLOADS_KV.put("installs", String(next)),
    ]);
    return jsonResponse({ ok: true, counted: true, uniqueInstalls: next });
  }

  if (request.method === "POST" && url.pathname === "/update-hit") {
    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    const id = body && isValidClientKey(body.id) ? body.id : "";
    const stamp = typeof body?.stamp === "string" ? body.stamp.trim().slice(0, 64) : "";
    const dedupeKey = id && stamp ? `upd:${id}:${stamp}` : "";
    if (dedupeKey) {
      const seen = await env.DOWNLOADS_KV.get(dedupeKey);
      if (seen !== null) {
        const updates = await getCounter(env, "updates", 0);
        return jsonResponse({ ok: true, counted: false, updates });
      }
    }
    const next = (await getCounter(env, "updates", 0)) + 1;
    const writes = [env.DOWNLOADS_KV.put("updates", String(next))];
    if (dedupeKey) {
      writes.push(env.DOWNLOADS_KV.put(dedupeKey, "1", { expirationTtl: DEDUPE_TTL_SEC }));
    }
    await Promise.all(writes);
    return jsonResponse({ ok: true, counted: true, updates: next });
  }

  if (request.method === "POST" && url.pathname === "/archive") {
    if (!env.ARCHIVE_SECRET) {
      return jsonResponse({ error: "ARCHIVE_SECRET not configured" }, 500);
    }
    const auth = request.headers.get("Authorization") || "";
    if (auth !== `Bearer ${env.ARCHIVE_SECRET}`) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: "Invalid JSON" }, 400);
    }
    const add = Number(body && body.add);
    if (!Number.isFinite(add) || add < 0) {
      return jsonResponse({ error: "Invalid add value" }, 400);
    }
    const runId = typeof body?.runId === "string" ? body.runId.trim().slice(0, 48) : "";
    const runKey = runId ? `arch_run:${runId}` : "";
    if (runKey) {
      const seen = await env.DOWNLOADS_KV.get(runKey);
      if (seen !== null) {
        const archived = await getArchived(env);
        return jsonResponse({ ok: true, duplicate: true, archived, added: 0, tag: body.tag || null });
      }
    }
    const archived = await getArchived(env);
    const next = archived + Math.floor(add);
    const writes = [env.DOWNLOADS_KV.put("archived", String(next))];
    if (runKey) {
      writes.push(env.DOWNLOADS_KV.put(runKey, "1", { expirationTtl: DEDUPE_TTL_SEC }));
    }
    await Promise.all(writes);
    return jsonResponse({
      ok: true,
      archived: next,
      added: Math.floor(add),
      tag: body.tag || null,
    });
  }

  return null;
}
