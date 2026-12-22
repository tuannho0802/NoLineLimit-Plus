import { handleDownloads } from "./downloads.js";
import { CORS_HEADERS, jsonResponse } from "./http.js";
import { handleSync } from "./sync.js";

export default {
  async fetch(request, env, ctx) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    try {
      const url = new URL(request.url);
      return (
        (await handleSync(request, env, url)) ??
        (await handleDownloads(request, env, url, ctx)) ??
        jsonResponse({ error: "Not found" }, 404)
      );
    } catch (err) {
      console.error("Worker unhandled error:", err);
      return jsonResponse({ error: "Internal server error" }, 500);
    }
  },
  async scheduled(_event, env) {
    if (!env.DB) return;
    const now = Math.floor(Date.now() / 1000);
    await env.DB.prepare("DELETE FROM kv_store WHERE expires_at IS NOT NULL AND expires_at <= ?1")
      .bind(now)
      .run();
  },
};
