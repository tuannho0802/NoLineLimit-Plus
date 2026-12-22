export function getStore(env) {
  if (env && env.DB) {
    return {
      async get(key) {
        const now = Math.floor(Date.now() / 1000);
        const row = await env.DB.prepare(
          "SELECT value, expires_at FROM kv_store WHERE key = ?1"
        )
          .bind(key)
          .first();
        if (!row) return null;
        if (row.expires_at !== null && row.expires_at !== undefined && Number(row.expires_at) <= now) {
          return null;
        }
        return row.value;
      },
      async put(key, value, opts) {
        const ttl = opts && typeof opts.expirationTtl === "number" && opts.expirationTtl > 0
          ? Math.floor(Date.now() / 1000) + Math.floor(opts.expirationTtl)
          : null;
        await env.DB.prepare(
          "INSERT OR REPLACE INTO kv_store (key, value, expires_at) VALUES (?1, ?2, ?3)"
        )
          .bind(key, String(value), ttl)
          .run();
      },
    };
  }
  return env.DOWNLOADS_KV;
}
