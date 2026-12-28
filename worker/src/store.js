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
      /**
       * Writes only when the stored record still has `expectedVersion` (one atomic UPDATE), so two
       * live-sync pushes at the same moment can't both win with the same version.
       * Returns false when the record changed in between.
       */
      async putIfVersion(key, value, opts, expectedVersion) {
        const ttl = opts && typeof opts.expirationTtl === "number" && opts.expirationTtl > 0
          ? Math.floor(Date.now() / 1000) + Math.floor(opts.expirationTtl)
          : null;
        const res = await env.DB.prepare(
          "UPDATE kv_store SET value = ?1, expires_at = ?2 WHERE key = ?3 AND CAST(json_extract(value, '$.version') AS INTEGER) = ?4"
        )
          .bind(String(value), ttl, key, Number(expectedVersion) || 1)
          .run();
        const changes = res && res.meta ? Number(res.meta.changes) : NaN;
        return Number.isFinite(changes) ? changes > 0 : true;
      },
    };
  }
  return env.DOWNLOADS_KV;
}
