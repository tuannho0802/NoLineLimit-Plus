# Deploy your own sync server (Cloudflare Worker)

The overlay's "sync drawings between devices" feature stores data on a Cloudflare Worker.
By default it still points at the original author's server. Follow these steps to run
your own (the free Cloudflare plan is enough).

## 1. One-time setup

```powershell
cd worker
npx wrangler login                                  # opens the browser to sign in to Cloudflare
npx wrangler kv namespace create DOWNLOADS_KV       # prints:  id = "xxxxxxxx..."
```

Copy that `id` into `wrangler.jsonc`, replacing `REPLACE_WITH_YOUR_KV_NAMESPACE_ID`.

## 2. Deploy

```powershell
npx wrangler deploy
```

Wrangler prints your URL, e.g. `https://nolinelimit-plus.<your-subdomain>.workers.dev`.

## 3. Point the app at it

Pick one:

- **For everyone using your builds:** set `DEFAULT_SYNC_SERVER` in
  `overlay/src/core/sync.js` to your URL, rebuild (`npm --prefix overlay run build`) and release.
- **Just for you, no rebuild:** in the overlay open Settings > Data & Sync > *Sync server*
  and paste the URL.

Optional: to count installs/updates too, put the same URL in `WORKER_BASE_URL`
(`src/updater.rs`). It is empty by default, which disables those pings.

## Optional: D1 instead of KV

The worker stores sync rooms in KV by default. To use a D1 database instead (higher write limits):

```powershell
npx wrangler d1 create nolinelimit-db                                   # prints database_id
npx wrangler d1 execute nolinelimit-db --remote --file=schema.sql
```

Then uncomment the `d1_databases` block in `wrangler.jsonc`, paste your `database_id`, and deploy again.
After updating the app from the original project, redeploy the worker too: the new overlay sends a
host token with live sync, which an older worker does not know.

## Optional secrets

| Secret | Used for | Set with |
|---|---|---|
| `GITHUB_TOKEN` | Higher GitHub API rate limit for the download counter | `npx wrangler secret put GITHUB_TOKEN` |
| `ARCHIVE_SECRET` | Archiving download counts from the release workflow | `npx wrangler secret put ARCHIVE_SECRET` |

Note: drawings already synced to the old server are not copied automatically. Create a new
sync from the overlay after switching servers.
