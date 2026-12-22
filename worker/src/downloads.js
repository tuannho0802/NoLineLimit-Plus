import { jsonResponse, readJsonLimited, timingSafeEqualStr } from "./http.js";
import { getStore } from "./store.js";

const REPO = "tuannho0802/NoLineLimit-Plus";
const INITIAL_ARCHIVED = 117;
const CACHE_TTL_SEC = 1800;
const DEDUPE_TTL_SEC = 2592000;
const INSTALL_TTL_SEC = 31536000;
const TELEMETRY_MAX_BYTES = 4096;
const memCounters = new Map();

function isValidClientKey(val) {
  return typeof val === "string" && /^[a-zA-Z0-9_-]{8,64}$/.test(val);
}

async function getCounter(env, key, fallback = 0) {
  try {
    const raw = await getStore(env).get(key);
    if (raw === null) return fallback;
    const n = Number(raw);
    const val = Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
    memCounters.set(key, val);
    return val;
  } catch {
    return memCounters.has(key) ? memCounters.get(key) : fallback;
  }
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
  let releases;
  try {
    const res = await fetch(
      `https://api.github.com/repos/${REPO}/releases?per_page=100`,
      {
        headers,
        cf: { cacheTtl: CACHE_TTL_SEC, cacheEverything: true },
      }
    );
    if (!res.ok) return getCounter(env, "github_downloads_cache", 0);
    releases = await res.json();
  } catch {
    return getCounter(env, "github_downloads_cache", 0);
  }
  if (!Array.isArray(releases)) return getCounter(env, "github_downloads_cache", 0);
  let sum = 0;
  for (const r of releases) {
    if (!Array.isArray(r.assets)) continue;
    for (const a of r.assets) {
      if (typeof a.download_count === "number") {
        sum += a.download_count;
      }
    }
  }
  const prevCached = await getCounter(env, "github_downloads_cache", -1);
  if (sum !== prevCached) {
    memCounters.set("github_downloads_cache", sum);
    try {
      await getStore(env).put("github_downloads_cache", String(sum));
    } catch {}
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

async function withEdgeCache(request, url, ctx, buildResponse) {
  const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
  const cacheKey = cache ? new Request(url.origin + url.pathname, { method: "GET" }) : request;
  if (cache) {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  }
  const res = await buildResponse();
  if (cache && res.ok) {
    const putOp = cache.put(cacheKey, res.clone());
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(putOp);
    } else {
      await putOp;
    }
  }
  return res;
}

export async function handleDownloads(request, env, url, ctx) {
  if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/badge")) {
    return withEdgeCache(request, url, ctx, async () => {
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
    });
  }

  if (request.method === "GET" && url.pathname === "/badge/users") {
    return withEdgeCache(request, url, ctx, async () => {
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
    });
  }

  if (request.method === "GET" && url.pathname === "/stats") {
    return withEdgeCache(request, url, ctx, async () => {
      const stats = await collectStats(env);
      return jsonResponse(stats, 200, {
        "Cache-Control": `public, max-age=${CACHE_TTL_SEC}`,
      });
    });
  }

  if (request.method === "POST" && url.pathname === "/install") {
    const parsed = await readJsonLimited(request, TELEMETRY_MAX_BYTES);
    if (parsed.error) {
      return jsonResponse({ error: parsed.error }, parsed.status);
    }
    const body = parsed.body;
    const id = body && body.id;
    if (!isValidClientKey(id)) {
      return jsonResponse({ error: "Invalid install id" }, 400);
    }
    const store = getStore(env);
    const markerKey = `inst:${id}`;
    const existing = await store.get(markerKey);
    if (existing !== null) {
      const uniqueInstalls = await getCounter(env, "installs", 0);
      return jsonResponse({ ok: true, counted: false, uniqueInstalls });
    }
    const os = typeof body.os === "string" ? body.os.slice(0, 24) : "";
    const version = typeof body.version === "string" ? body.version.slice(0, 24) : "";
    const next = (await getCounter(env, "installs", 0)) + 1;
    await Promise.all([
      store.put(markerKey, JSON.stringify({ os, version, ts: Date.now() }), {
        expirationTtl: INSTALL_TTL_SEC,
      }),
      store.put("installs", String(next)),
    ]);
    return jsonResponse({ ok: true, counted: true, uniqueInstalls: next });
  }

  if (request.method === "POST" && url.pathname === "/update-hit") {
    const parsed = await readJsonLimited(request, TELEMETRY_MAX_BYTES);
    if (parsed.error) {
      return jsonResponse({ error: parsed.error }, parsed.status);
    }
    const body = parsed.body && typeof parsed.body === "object" ? parsed.body : {};
    const id = body && isValidClientKey(body.id) ? body.id : "";
    const stamp = typeof body?.stamp === "string" ? body.stamp.trim().slice(0, 64) : "";
    if (!id || !stamp) {
      return jsonResponse({ error: "Invalid update-hit payload" }, 400);
    }
    const store = getStore(env);
    const dedupeKey = `upd:${id}:${stamp}`;
    const seen = await store.get(dedupeKey);
    if (seen !== null) {
      const updates = await getCounter(env, "updates", 0);
      return jsonResponse({ ok: true, counted: false, updates });
    }
    const next = (await getCounter(env, "updates", 0)) + 1;
    await Promise.all([
      store.put("updates", String(next)),
      store.put(dedupeKey, "1", { expirationTtl: DEDUPE_TTL_SEC }),
    ]);
    return jsonResponse({ ok: true, counted: true, updates: next });
  }

  if (request.method === "POST" && url.pathname === "/archive") {
    if (!env.ARCHIVE_SECRET) {
      return jsonResponse({ error: "ARCHIVE_SECRET not configured" }, 500);
    }
    const auth = request.headers.get("Authorization") || "";
    if (!timingSafeEqualStr(auth, `Bearer ${env.ARCHIVE_SECRET}`)) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }
    const parsed = await readJsonLimited(request, TELEMETRY_MAX_BYTES);
    if (parsed.error) {
      return jsonResponse({ error: parsed.error }, parsed.status);
    }
    const body = parsed.body;
    const add = Number(body && body.add);
    if (!Number.isFinite(add) || add < 0) {
      return jsonResponse({ error: "Invalid add value" }, 400);
    }
    const store = getStore(env);
    const runId = typeof body?.runId === "string" ? body.runId.trim().slice(0, 48) : "";
    const runKey = runId ? `arch_run:${runId}` : "";
    if (runKey) {
      const seen = await store.get(runKey);
      if (seen !== null) {
        const archived = await getArchived(env);
        return jsonResponse({ ok: true, duplicate: true, archived, added: 0, tag: body.tag || null });
      }
    }
    const archived = await getArchived(env);
    const next = archived + Math.floor(add);
    const writes = [store.put("archived", String(next))];
    if (runKey) {
      writes.push(store.put(runKey, "1", { expirationTtl: DEDUPE_TTL_SEC }));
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
