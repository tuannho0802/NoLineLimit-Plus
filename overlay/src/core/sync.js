  // Default cloud-sync server. Deploy your own (see worker/DEPLOY.md) and either change this
  // constant or set "Sync server" in Settings > Data & Sync.
  const DEFAULT_SYNC_SERVER = "https://nolinelimit-downloads.tv-draw-injector.workers.dev";
  function getSyncServer() {
    const custom = String((state.config && state.config.syncServerUrl) || "").trim();
    return (/^https?:\/\//i.test(custom) ? custom : DEFAULT_SYNC_SERVER).replace(/\/+$/, "");
  }
  const SYNC_STORAGE_KEY = "tv_draw_sync_v1";
  const SYNC_CID_KEY = "tv_draw_sync_cid_v1";
  const SYNC_NICK_KEY = "tv_draw_sync_nick_v1";

  function getSyncClientId() {
    try {
      let cid = localStorage.getItem(SYNC_CID_KEY);
      if (!cid) {
        cid = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
        localStorage.setItem(SYNC_CID_KEY, cid);
      }
      return cid;
    } catch {
      return "cid_" + Math.random().toString(36).slice(2, 10);
    }
  }

  const syncClientId = getSyncClientId();

  function getSyncNickname() {
    try {
      return (localStorage.getItem(SYNC_NICK_KEY) || "").trim();
    } catch {
      return "";
    }
  }

  function setSyncNickname(name) {
    try {
      localStorage.setItem(SYNC_NICK_KEY, String(name || "").trim().slice(0, 24));
    } catch {}
  }

  function getSyncDeviceLabel() {
    const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
    if (typeof window !== "undefined" && window.__TV_DRAW_MOBILE__) {
      if (/android/i.test(ua)) return "Mobile · Android";
      if (/iphone|ipad|ipod/i.test(ua)) return "Mobile · iOS";
      return "Mobile";
    }
    if (/windows/i.test(ua)) return "Desktop · Windows";
    if (/macintosh|mac os/i.test(ua)) return "Desktop · macOS";
    if (/linux/i.test(ua)) return "Desktop · Linux";
    return "Desktop";
  }

  function getSyncClientLabel() {
    const nick = getSyncNickname();
    const dev = getSyncDeviceLabel();
    return nick ? `${nick} (${dev})` : dev;
  }

  function shortTicker(t) {
    const s = String(t || "").trim().toUpperCase();
    const idx = s.indexOf(":");
    return idx >= 0 ? s.slice(idx + 1) : s;
  }

  function sameTicker(a, b) {
    const sa = String(a || "").trim().toUpperCase();
    const sb = String(b || "").trim().toUpperCase();
    if (!sa || !sb) return false;
    return sa === sb || shortTicker(sa) === shortTicker(sb);
  }

  function switchToTicker(targetTicker) {
    if (!targetTicker || sameTicker(targetTicker, state.ticker)) return false;
    try {
      const c = window.TradingViewApi && window.TradingViewApi.activeChart && window.TradingViewApi.activeChart();
      if (c && typeof c.setSymbol === "function") {
        c.setSymbol(targetTicker);
        return true;
      }
    } catch {}
    return false;
  }

  let syncPollTimer = null;
  let syncPushTimer = null;
  let syncApplyingRemote = false;
  let onSyncStateChange = null;
  let syncPollDelayMs = 5000;
  let syncIdlePolls = 0;
  const SYNC_POLL_MIN_MS = 5000;
  const SYNC_POLL_MAX_MS = 60000;
  const SYNC_POLL_SOLO_HOST_MS = 30000;

  function loadSyncState() {
    try {
      const raw = JSON.parse(localStorage.getItem(SYNC_STORAGE_KEY) || "{}");
      return {
        active: !!raw.active,
        id: typeof raw.id === "string" ? raw.id : "",
        ticker: typeof raw.ticker === "string" ? raw.ticker : "",
        mode: raw.mode === "snapshot" ? "snapshot" : "live",
        version: Number(raw.version) || 0,
        updatedAt: Number(raw.updatedAt) || 0,
        url: typeof raw.url === "string" ? raw.url : "",
        hostToken: typeof raw.hostToken === "string" ? raw.hostToken : "",
        myRole: raw.myRole === "host" || raw.myRole === "edit" ? raw.myRole : "view",
        joinRole: raw.joinRole === "edit" ? "edit" : "view",
        shareScope: raw.shareScope === "session" ? "session" : "all",
        sessionBaseIds: Array.isArray(raw.sessionBaseIds) ? raw.sessionBaseIds : [],
        locked: !!raw.locked,
        peerConnected: !!raw.peerConnected,
        peers: Array.isArray(raw.peers) ? raw.peers : [],
        base: raw.base && typeof raw.base === "object" && !Array.isArray(raw.base) ? raw.base : null,
        status: "idle",
        error: "",
      };
    } catch {
      return {
        active: false,
        id: "",
        ticker: "",
        mode: "live",
        version: 0,
        updatedAt: 0,
        url: "",
        hostToken: "",
        myRole: "view",
        joinRole: "view",
        shareScope: "all",
        sessionBaseIds: [],
        locked: false,
        peerConnected: false,
        peers: [],
        base: null,
        status: "idle",
        error: "",
      };
    }
  }

  const syncState = loadSyncState();

  function saveSyncState() {
    try {
      localStorage.setItem(
        SYNC_STORAGE_KEY,
        JSON.stringify({
          active: syncState.active,
          id: syncState.id,
          ticker: syncState.ticker,
          mode: syncState.mode,
          version: syncState.version,
          updatedAt: syncState.updatedAt,
          url: syncState.url,
          hostToken: syncState.hostToken,
          myRole: syncState.myRole,
          joinRole: syncState.joinRole,
          shareScope: syncState.shareScope,
          sessionBaseIds: Array.isArray(syncState.sessionBaseIds) ? syncState.sessionBaseIds : [],
          locked: !!syncState.locked,
          peerConnected: !!syncState.peerConnected,
          peers: Array.isArray(syncState.peers) ? syncState.peers : [],
          base: syncState.base || null,
        })
      );
    } catch {}
    if (typeof onSyncStateChange === "function") onSyncStateChange();
  }

  function extractRoomId(raw) {
    const s = String(raw || "").trim();
    if (!s) return "";
    const mUrl = s.match(/\/sync\/([a-zA-Z0-9_-]{4,32})/);
    if (mUrl) return mUrl[1];
    const mQuery = s.match(/[?&]id=([a-zA-Z0-9_-]{4,32})/);
    if (mQuery) return mQuery[1];
    if (/^[a-zA-Z0-9_-]{4,32}$/.test(s)) return s;
    return "";
  }

  function stopSyncPolling() {
    if (syncPollTimer) {
      clearTimeout(syncPollTimer);
      syncPollTimer = null;
    }
    if (syncPushTimer) {
      clearTimeout(syncPushTimer);
      syncPushTimer = null;
    }
  }

  function isSoloHost() {
    return syncState.myRole === "host" && !syncState.peerConnected && (!Array.isArray(syncState.peers) || syncState.peers.length <= 1);
  }

  function scheduleNextPoll(delayMs) {
    if (syncPollTimer) {
      clearTimeout(syncPollTimer);
      syncPollTimer = null;
    }
    if (!syncState.active || syncState.mode !== "live" || !syncState.id) return;
    const wait = Math.max(SYNC_POLL_MIN_MS, Math.min(SYNC_POLL_MAX_MS, delayMs));
    syncPollTimer = setTimeout(async () => {
      syncPollTimer = null;
      if (!syncState.active || syncState.mode !== "live" || !syncState.id) return;
      if ((typeof document !== "undefined" && document.hidden) || (syncState.ticker && state.ticker && !sameTicker(state.ticker, syncState.ticker))) {
        scheduleNextPoll(SYNC_POLL_MAX_MS);
        return;
      }
      await pollSyncRoom();
      if (syncState.active && syncState.mode === "live" && syncState.id) {
        scheduleNextPoll(syncPollDelayMs);
      }
    }, wait);
  }

  function startSyncPolling() {
    stopSyncPolling();
    if (!syncState.active || syncState.mode !== "live" || !syncState.id) return;
    syncIdlePolls = 0;
    syncPollDelayMs = isSoloHost() ? SYNC_POLL_SOLO_HOST_MS : SYNC_POLL_MIN_MS;
    scheduleNextPoll(syncPollDelayMs);
  }

  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && syncState.active && syncState.mode === "live" && syncState.id) {
        syncIdlePolls = 0;
        syncPollDelayMs = isSoloHost() ? SYNC_POLL_SOLO_HOST_MS : SYNC_POLL_MIN_MS;
        pollSyncRoom().then(() => {
          if (syncState.active && syncState.mode === "live" && syncState.id) {
            scheduleNextPoll(syncPollDelayMs);
          }
        });
      }
    });
  }

  function filterSessionShapes(shapes) {
    if (syncState.shareScope !== "session" || syncState.myRole !== "host") return shapes;
    const baseSet = new Set(Array.isArray(syncState.sessionBaseIds) ? syncState.sessionBaseIds : []);
    return (Array.isArray(shapes) ? shapes : []).filter((s) => s && !baseSet.has(s.id));
  }

  // ---------------------------------------------------------------------------------------------
  // Merging. Every window (TradingView Desktop, each browser and Chrome profile) is its own
  // client with its own copy of the room. A remote version used to REPLACE the local list with new
  // objects: a drag or a drawing in progress then kept editing an object that was no longer drawn
  // (the channel froze under the mouse and the move was lost), and an edit not yet sent was
  // overwritten. Now a remote version is merged shape by shape against the last version this
  // window agreed with the room (`syncState.base`, id -> hash), into the same list and objects.
  // ---------------------------------------------------------------------------------------------

  function syncHash(s) {
    const str = typeof shapeSig === "function" ? shapeSig(s) : JSON.stringify(s);
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(36) + ":" + str.length.toString(36);
  }

  function hashShapes(shapes) {
    const out = {};
    for (const s of Array.isArray(shapes) ? shapes : []) {
      if (s && s.id !== undefined && s.id !== null) out[String(s.id)] = syncHash(s);
    }
    return out;
  }

  // The base shapes themselves (this session only; the hashes above are kept across reloads):
  // with them, one window changing a drawing's style or visibility and another moving it at the
  // same time are merged field by field instead of one edit replacing the other.
  let syncBaseShapes = new Map();

  function setSyncBase(shapes) {
    syncState.base = hashShapes(shapes);
    syncBaseShapes = new Map();
    for (const s of Array.isArray(shapes) ? shapes : []) {
      if (s && s.id !== undefined && s.id !== null) {
        try { syncBaseShapes.set(String(s.id), JSON.parse(JSON.stringify(s))); } catch {}
      }
    }
  }

  /** Field-level three-way merge of one drawing: a field changed only in the room is taken, any field changed here is kept. */
  function mergeShapeFields(base, local, remote) {
    const out = {};
    const keys = new Set([...Object.keys(base || {}), ...Object.keys(local || {}), ...Object.keys(remote || {})]);
    for (const k of keys) {
      if (k.startsWith("_")) {
        if (local && k in local) out[k] = local[k];
        continue;
      }
      const jb = JSON.stringify(base ? base[k] : undefined);
      const jl = JSON.stringify(local ? local[k] : undefined);
      const src = jl === jb ? remote : local;
      if (src && k in src && src[k] !== undefined) out[k] = src[k];
    }
    return out;
  }

  /** Viewers cannot change the synced symbol: their edits would never be sent and the next remote version wipes them. */
  function syncBlocksEdit() {
    return !!(
      syncState.active &&
      syncState.mode === "live" &&
      syncState.id &&
      syncState.myRole === "view" &&
      syncState.ticker &&
      sameTicker(state.ticker, syncState.ticker)
    );
  }

  let syncViewOnlyNoticeAt = 0;
  function syncViewOnlyNotice() {
    if (Date.now() - syncViewOnlyNoticeAt < 2500) return;
    syncViewOnlyNoticeAt = Date.now();
    if (typeof showNotice === "function") showNotice(tr("syncViewOnlyHint"), false);
    if (typeof nllLog === "function") nllLog("Edit ignored: view-only in the sync room");
  }

  /** A drag, a drawing being placed or the settings dialog: pushes wait until it ends. */
  function syncUserBusy() {
    return !!(state.drag || state.draft || state.pathDraft || state.settingsModalOpen);
  }

  /** The local list that holds the room's symbol (the one on screen when it is the same symbol). */
  function syncLocalList(targetTicker) {
    if (sameTicker(state.ticker, targetTicker)) {
      const arr = getShapes();
      if (state.ticker !== targetTicker) state.db[targetTicker] = arr;
      return arr;
    }
    if (!Array.isArray(state.db[targetTicker])) state.db[targetTicker] = [];
    return state.db[targetTicker];
  }

  /**
   * Three-way plan per shape: base = last version agreed with the room, local, remote.
   * Changed only here -> keep the local one and send it; changed only in the room -> take it;
   * changed on both sides -> this window's own latest edit wins (it is sent right after).
   * Viewers take the room's version of everything.
   */
  function planSyncMerge(localList, remoteList, base) {
    const keep = new Set();
    const drop = new Set();
    const overrides = new Map();
    let needPush = false;
    const viewer = syncState.myRole === "view";
    const sessionBase = new Set(Array.isArray(syncState.sessionBaseIds) ? syncState.sessionBaseIds : []);
    const L = new Map();
    for (const s of localList) if (s && s.id !== undefined && s.id !== null) L.set(String(s.id), s);
    const R = hashShapes(remoteList);
    const B = base && typeof base === "object" ? base : {};
    const ids = new Set([...L.keys(), ...Object.keys(R), ...Object.keys(B)]);
    for (const id of ids) {
      const ls = L.get(id);
      // The host's older drawings that are not shared in a "this session only" room stay local.
      if (ls && sessionBase.has(ls.id)) {
        keep.add(ls.id);
        continue;
      }
      const l = ls ? syncHash(ls) : undefined;
      const r = R[id];
      const b = B[id];
      if (l === r) continue;
      if (viewer) continue;
      if (l === b) continue; // only the room changed it
      // Changed on both sides: merge field by field when the base drawing is known.
      const bs = syncBaseShapes.get(id);
      const rsBoth = r !== undefined && r !== b && ls ? (remoteList || []).find((x) => x && String(x.id) === id) : null;
      if (rsBoth && bs && syncHash(bs) === b) {
        overrides.set(id, mergeShapeFields(bs, ls, rsBoth));
        needPush = true;
        continue;
      }
      // Changed here (on both sides without a base: this window's latest edit wins).
      if (ls) keep.add(ls.id);
      else {
        const rs = (remoteList || []).find((x) => x && String(x.id) === id);
        if (rs) drop.add(rs.id);
      }
      needPush = true;
    }
    return { keep, drop, overrides, needPush };
  }

  /** Applies a room version to this window. Returns true when local changes still have to be sent. */
  function applyRoomVersion(data, opts = {}) {
    const targetTicker = data.ticker || syncState.ticker || state.ticker;
    const remote = Array.isArray(data.shapes) ? data.shapes : [];
    const arr = syncLocalList(targetTicker);
    const plan = opts.replace
      ? { keep: new Set(), drop: new Set(), overrides: new Map(), needPush: false }
      : planSyncMerge(arr, remote, opts.base !== undefined ? opts.base : syncState.base);
    let changed = false;
    syncApplyingRemote = true;
    try {
      const before = JSON.stringify(arr);
      const next = plan.overrides.size ? remote.map((r) => (r && plan.overrides.get(String(r.id))) || r) : remote;
      // A drawing held right now keeps its object and its position; other fields changed only in
      // the room (style, visibility...) are still taken.
      if (plan.overrides.size && typeof busyShapes === "function") {
        for (const b of busyShapes()) {
          const m = b && plan.overrides.get(String(b.id));
          if (!m) continue;
          for (const k of Object.keys(m)) {
            if (k === "pts" || k.startsWith("_")) continue;
            if (JSON.stringify(b[k]) !== JSON.stringify(m[k])) {
              b[k] = m[k];
              changed = true;
            }
          }
        }
      }
      changed = mergeShapesInPlace(arr, next, plan.keep, plan.drop) || changed;
      if (changed && typeof pushHistory === "function" && !opts.noHistory) {
        try { pushHistory(before); } catch {}
      }
      setSyncBase(remote);
      if (changed) {
        const validIds = new Set(getShapes().map((s) => s.id));
        if (state.selectedId && !validIds.has(state.selectedId)) state.selectedId = null;
        state.selectedIds = new Set(Array.from(state.selectedIds).filter((id) => validIds.has(id)));
        saveDb();
        if (typeof refreshStatus === "function") refreshStatus();
        if (typeof refreshPropBar === "function") refreshPropBar();
      }
    } finally {
      syncApplyingRemote = false;
    }
    if (plan.needPush) {
      overlayLog("info", "SYNC", `Merged room v${Number(data.version) || 0} with ${plan.keep.size + plan.drop.size + plan.overrides.size} local change(s); sending them`);
    }
    return plan.needPush;
  }

  let syncPollPromise = null;
  let syncStaleReads = 0;

  /**
   * Reads the room. `force` waits for a poll already running and then reads again (after a 409 the
   * newer version must be fetched); `adoptOlder` follows a room whose version went back (the server
   * can lose a write), sending everything this window has that the room lacks.
   */
  function pollSyncRoom(opts = {}) {
    if (syncPollPromise) {
      if (!opts.force) return syncPollPromise;
      return syncPollPromise.then(() => pollSyncRoom(Object.assign({}, opts, { force: false })));
    }
    syncPollPromise = pollSyncRoomNow(opts).finally(() => {
      syncPollPromise = null;
    });
    return syncPollPromise;
  }

  async function pollSyncRoomNow(opts) {
    if (!syncState.active || syncState.mode !== "live" || !syncState.id) return;
    const reqRoomId = syncState.id;
    let abortTimer = null;
    try {
      const headers = syncState.hostToken ? { "X-Host-Token": syncState.hostToken } : {};
      /** @type {RequestInit} */
      const fetchOpts = { cache: "no-store", headers };
      if (typeof AbortController === "function") {
        const ac = new AbortController();
        fetchOpts.signal = ac.signal;
        abortTimer = setTimeout(() => ac.abort(), 15000);
      }
      const res = await fetch(
        `${getSyncServer()}/sync/${encodeURIComponent(reqRoomId)}?format=json&cid=${encodeURIComponent(syncClientId)}&clabel=${encodeURIComponent(getSyncClientLabel())}`,
        fetchOpts
      );
      if (!syncState.active || syncState.id !== reqRoomId) return;
      if (res.status === 403 || res.status === 404) {
        const errData = await res.json().catch(() => ({}));
        if (!syncState.active || syncState.id !== reqRoomId) return;
        stopSyncPolling();
        syncState.active = false;
        syncState.status = res.status === 404 ? "idle" : "error";
        syncState.error = errData.error || (res.status === 404 ? "Room expired" : "Access denied");
        saveSyncState();
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      if (!syncState.active || syncState.id !== reqRoomId) return;
      if (!data || !data.ok || !Array.isArray(data.shapes)) return;
      const peerNow = !!data.peerConnected;
      const peersNow = Array.isArray(data.peers) ? data.peers : syncState.peers;
      const myRoleNow = data.myRole || syncState.myRole;
      const joinRoleNow = data.joinRole === "edit" ? "edit" : "view";
      const lockedNow = !!data.locked;
      const metaChanged =
        JSON.stringify(peersNow) !== JSON.stringify(syncState.peers) ||
        myRoleNow !== syncState.myRole ||
        joinRoleNow !== syncState.joinRole ||
        lockedNow !== syncState.locked;
      syncState.peerConnected = peerNow || syncState.peerConnected;
      syncState.peers = peersNow;
      syncState.myRole = myRoleNow;
      syncState.joinRole = joinRoleNow;
      syncState.locked = lockedNow;
      const remoteVer = Number(data.version) || 0;
      // Same version number but other drawings: two pushes got the same version (a store without
      // atomic writes). Merge it, or this window would never see the other push.
      let follow = remoteVer > syncState.version ||
        (remoteVer === syncState.version && !!syncState.base && JSON.stringify(hashShapes(data.shapes)) !== JSON.stringify(syncState.base));
      let base;
      if (remoteVer < syncState.version) {
        // An older version: a stale read, or the room really went back (a lost write). Follow it
        // when told so (409 with that version) or when it stays that way, and send what it lacks.
        syncStaleReads += 1;
        if (opts.adoptOlder || syncStaleReads >= 3) {
          follow = true;
          base = hashShapes(data.shapes);
          overlayLog("warn", "SYNC", `Room went back to v${remoteVer} (this window had v${syncState.version}); re-sending local drawings`);
        }
      } else {
        syncStaleReads = 0;
      }
      if (follow) {
        syncStaleReads = 0;
        const needPush = applyRoomVersion(data, base !== undefined ? { base } : {});
        syncState.version = remoteVer;
        syncState.updatedAt = Number(data.updatedAt) || Date.now();
        syncState.status = "synced";
        syncState.error = "";
        saveSyncState();
        syncIdlePolls = 0;
        syncPollDelayMs = SYNC_POLL_MIN_MS;
        if (needPush) requestSyncPush(0);
      } else if (metaChanged) {
        saveSyncState();
        syncIdlePolls = 0;
        syncPollDelayMs = isSoloHost() ? SYNC_POLL_SOLO_HOST_MS : SYNC_POLL_MIN_MS;
      } else {
        syncIdlePolls += 1;
        const baseMin = isSoloHost() ? SYNC_POLL_SOLO_HOST_MS : SYNC_POLL_MIN_MS;
        const steps = [baseMin, 10000, 20000, 30000, SYNC_POLL_MAX_MS];
        const idx = Math.min(syncIdlePolls, steps.length - 1);
        syncPollDelayMs = Math.max(baseMin, steps[idx]);
      }
      if (metaChanged && myRoleNow === "view" && syncState.version === remoteVer && !follow) {
        // Just became a viewer: drop the local edits nobody will receive.
        applyRoomVersion(data, { noHistory: true });
      }
    } catch {} finally {
      if (abortTimer) clearTimeout(abortTimer);
    }
  }

  async function createSyncShare(mode = "live", joinRole = "view", shareScope = "all") {
    syncState.status = "syncing";
    syncState.error = "";
    if (typeof onSyncStateChange === "function") onSyncStateChange();
    const scope = shareScope === "session" ? "session" : "all";
    const curShapes = getShapes();
    const baseIds = scope === "session" ? curShapes.map((s) => s && s.id).filter((id) => id !== undefined && id !== null) : [];
    const initialShapes = scope === "session" ? [] : curShapes.filter((s) => !(state.draft && s === state.draft.shape) && s !== state.pathDraft);
    try {
      const res = await fetch(`${getSyncServer()}/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticker: state.ticker,
          shapes: initialShapes,
          mode: mode === "snapshot" ? "snapshot" : "live",
          joinRole: joinRole === "edit" ? "edit" : "view",
          clientId: syncClientId,
          clientLabel: getSyncClientLabel(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      syncState.active = true;
      syncState.id = data.id;
      syncState.ticker = data.ticker;
      syncState.mode = data.mode;
      syncState.hostToken = data.hostToken || "";
      syncState.myRole = "host";
      syncState.joinRole = data.joinRole === "edit" ? "edit" : "view";
      syncState.shareScope = scope;
      syncState.sessionBaseIds = baseIds;
      syncState.locked = !!data.locked;
      syncState.version = Number(data.version) || 1;
      syncState.updatedAt = Number(data.updatedAt) || Date.now();
      syncState.url = data.url || `${getSyncServer()}/sync/${data.id}`;
      syncState.peerConnected = false;
      syncState.peers = Array.isArray(data.peers) ? data.peers : [];
      syncState.status = "synced";
      syncState.error = "";
      setSyncBase(initialShapes);
      syncStaleReads = 0;
      saveSyncState();
      overlayLog("success", "SYNC", `Created ${syncState.mode} room ${syncState.id} (${syncState.ticker}, role=${syncState.joinRole})`);
      if (syncState.mode === "live") startSyncPolling();
      else stopSyncPolling();
      // Anything drawn while the room was being created goes out with the first push.
      if (syncState.mode === "live" && JSON.stringify(hashShapes(filterSessionShapes(getShapes()))) !== JSON.stringify(syncState.base)) requestSyncPush(0);
      return data;
    } catch (e) {
      syncState.status = "error";
      syncState.error = e && e.message ? e.message : String(e);
      overlayLog("error", "SYNC", `Create room failed: ${syncState.error}`);
      if (typeof onSyncStateChange === "function") onSyncStateChange();
      return null;
    }
  }

  const SYNC_STASH_KEY = "tv_draw_sync_stash_v1";

  /** Keeps this window's own drawings on a symbol before a room's drawings take its place; they come back on leaving. */
  function stashBeforeJoin(ticker, shapes, roomShapes) {
    const roomIds = new Set((roomShapes || []).map((s) => s && s.id));
    const own = (shapes || []).filter((s) => s && !roomIds.has(s.id) && !(state.draft && s === state.draft.shape) && s !== state.pathDraft);
    if (!own.length) return 0;
    try {
      const all = JSON.parse(localStorage.getItem(SYNC_STASH_KEY) || "{}") || {};
      const prev = all[ticker] && Array.isArray(all[ticker].shapes) ? all[ticker].shapes : [];
      const ids = new Set(prev.map((s) => s && s.id));
      all[ticker] = { at: Date.now(), shapes: prev.concat(own.filter((s) => !ids.has(s.id))) };
      localStorage.setItem(SYNC_STASH_KEY, JSON.stringify(all));
    } catch {}
    return own.length;
  }

  function restoreStash(ticker) {
    if (!ticker) return 0;
    try {
      const all = JSON.parse(localStorage.getItem(SYNC_STASH_KEY) || "{}") || {};
      const key = Object.keys(all).find((k) => sameTicker(k, ticker));
      if (!key) return 0;
      const shapes = Array.isArray(all[key].shapes) ? all[key].shapes : [];
      delete all[key];
      localStorage.setItem(SYNC_STASH_KEY, JSON.stringify(all));
      const arr = sameTicker(state.ticker, ticker) ? getShapes() : (Array.isArray(state.db[ticker]) ? state.db[ticker] : (state.db[ticker] = []));
      const ids = new Set(arr.map((s) => s && s.id));
      let n = 0;
      for (const s of shapes) {
        if (s && !ids.has(s.id)) {
          arr.push(s);
          n++;
        }
      }
      if (n) saveDb();
      return n;
    } catch {
      return 0;
    }
  }

  async function joinSyncRoom(idOrUrl) {
    const id = extractRoomId(idOrUrl);
    if (!id) {
      syncState.status = "error";
      syncState.error = tr("qrInvalidRoom");
      if (typeof onSyncStateChange === "function") onSyncStateChange();
      return null;
    }
    syncState.status = "syncing";
    syncState.error = "";
    if (typeof onSyncStateChange === "function") onSyncStateChange();
    try {
      const res = await fetch(
        `${getSyncServer()}/sync/${encodeURIComponent(id)}?format=json&cid=${encodeURIComponent(syncClientId)}&clabel=${encodeURIComponent(getSyncClientLabel())}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok || !data.ok || !Array.isArray(data.shapes)) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      const targetTicker = data.ticker || state.ticker;
      const localNow = sameTicker(state.ticker, targetTicker) ? getShapes() : (Array.isArray(state.db[targetTicker]) ? state.db[targetTicker] : []);
      const stashed = stashBeforeJoin(targetTicker, localNow, data.shapes);
      syncState.active = data.mode === "live";
      syncState.id = data.id;
      syncState.ticker = targetTicker;
      syncState.mode = data.mode === "snapshot" ? "snapshot" : "live";
      syncState.hostToken = "";
      syncState.myRole = data.myRole || "view";
      syncState.joinRole = data.joinRole === "edit" ? "edit" : "view";
      syncState.shareScope = "all";
      syncState.sessionBaseIds = [];
      syncState.locked = !!data.locked;
      // Joining takes the room as it is (this window's own drawings on that symbol were kept aside).
      applyRoomVersion(data, { replace: true });
      syncState.version = Number(data.version) || 1;
      syncState.updatedAt = Number(data.updatedAt) || Date.now();
      syncState.url = `${getSyncServer()}/sync/${data.id}`;
      syncState.peerConnected = data.mode === "live";
      syncState.peers = Array.isArray(data.peers) ? data.peers : [];
      syncState.status = "synced";
      syncState.error = "";
      syncStaleReads = 0;
      if (targetTicker && !sameTicker(targetTicker, state.ticker)) {
        switchToTicker(targetTicker);
      }
      if (typeof refreshStatus === "function") refreshStatus();
      if (typeof refreshPropBar === "function") refreshPropBar();
      saveSyncState();
      overlayLog("success", "SYNC", `Joined ${syncState.mode} room ${syncState.id} (${targetTicker}, ${data.shapes.length} shapes, role=${syncState.myRole}${stashed ? `, ${stashed} own drawing(s) kept aside until you leave` : ""})`);
      if (syncState.active) startSyncPolling();
      else stopSyncPolling();
      return data;
    } catch (e) {
      syncState.status = "error";
      syncState.error = e && e.message ? e.message : String(e);
      overlayLog("error", "SYNC", `Join room ${id} failed: ${syncState.error}`);
      if (typeof onSyncStateChange === "function") onSyncStateChange();
      return null;
    }
  }

  async function manageSyncRoom(payload) {
    if (!syncState.id || !syncState.hostToken) return null;
    try {
      const res = await fetch(`${getSyncServer()}/sync/${encodeURIComponent(syncState.id)}/manage`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Host-Token": syncState.hostToken,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) return null;
      syncState.joinRole = data.joinRole === "edit" ? "edit" : "view";
      syncState.locked = !!data.locked;
      if (Array.isArray(data.peers)) syncState.peers = data.peers;
      saveSyncState();
      return data;
    } catch {
      return null;
    }
  }

  let syncPushInFlight = false;
  let syncPushFailures = 0;
  let syncConflicts = 0;
  const SYNC_RETRY_MS = [2000, 5000, 10000, 20000, 30000];

  function canPushNow() {
    return (
      syncState.active &&
      syncState.mode === "live" &&
      !!syncState.id &&
      (syncState.myRole === "host" || syncState.myRole === "edit") &&
      sameTicker(state.ticker, syncState.ticker)
    );
  }

  /** Called by saveDb(): a local change to send (debounced). */
  function scheduleSyncPush() {
    if (syncApplyingRemote) return;
    requestSyncPush(1000);
  }

  function requestSyncPush(delayMs) {
    if (!canPushNow()) return;
    if (syncPushTimer) clearTimeout(syncPushTimer);
    syncPushTimer = setTimeout(runSyncPush, Math.max(0, delayMs));
  }

  async function runSyncPush() {
    syncPushTimer = null;
    if (!canPushNow()) return;
    // Never send (or race) while the user still holds a shape: it goes out once the drag or the
    // drawing ends. A push already on the way is waited for.
    if (syncUserBusy() || syncPushInFlight || syncPollPromise) {
      requestSyncPush(400);
      return;
    }
    const rawShapes = syncLocalList(syncState.ticker);
    const shapesToPush = filterSessionShapes(rawShapes).filter((s) => s && s.id !== undefined);
    const pushedBase = hashShapes(shapesToPush);
    if (JSON.stringify(pushedBase) === JSON.stringify(syncState.base || {})) {
      syncState.status = "synced";
      syncPushFailures = 0;
      syncConflicts = 0;
      if (typeof onSyncStateChange === "function") onSyncStateChange();
      return;
    }
    syncPushInFlight = true;
    const roomId = syncState.id;
    try {
      syncState.status = "syncing";
      if (typeof onSyncStateChange === "function") onSyncStateChange();
      const putHeaders = { "Content-Type": "application/json" };
      if (syncState.hostToken) putHeaders["X-Host-Token"] = syncState.hostToken;
      const res = await fetch(`${getSyncServer()}/sync/${encodeURIComponent(roomId)}`, {
        method: "PUT",
        headers: putHeaders,
        body: JSON.stringify({
          ticker: syncState.ticker,
          shapes: shapesToPush,
          mode: "live",
          clientId: syncClientId,
          clientLabel: getSyncClientLabel(),
          expectedVersion: syncState.version,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!syncState.active || syncState.id !== roomId) return;
      if (res.ok && data.ok) {
        syncState.version = Number(data.version) || syncState.version + 1;
        syncState.updatedAt = Number(data.updatedAt) || Date.now();
        setSyncBase(shapesToPush);
        if (data.peerConnected) syncState.peerConnected = true;
        if (Array.isArray(data.peers)) syncState.peers = data.peers;
        if (data.myRole) syncState.myRole = data.myRole;
        syncState.status = "synced";
        syncState.error = "";
        syncPushFailures = 0;
        syncConflicts = 0;
        syncStaleReads = 0;
        saveSyncState();
        syncIdlePolls = 0;
        syncPollDelayMs = isSoloHost() ? SYNC_POLL_SOLO_HOST_MS : SYNC_POLL_MIN_MS;
        scheduleNextPoll(syncPollDelayMs);
        // Edited again while this push was on the way: send that too.
        if (JSON.stringify(hashShapes(filterSessionShapes(syncLocalList(syncState.ticker)))) !== JSON.stringify(pushedBase)) requestSyncPush(1000);
      } else if (res.status === 409) {
        // Someone else saved first: fetch their version, merge it with this window's edits
        // (both kept, shape by shape) and send again. A room that went back is followed.
        syncConflicts += 1;
        const roomVer = Number(data.version) || 0;
        syncPushInFlight = false;
        await pollSyncRoom({ force: true, adoptOlder: roomVer > 0 && roomVer < syncState.version });
        if (syncConflicts <= 8) requestSyncPush(150 * syncConflicts);
        else {
          syncState.status = "error";
          syncState.error = "Too many conflicts";
          if (typeof onSyncStateChange === "function") onSyncStateChange();
          syncConflicts = 0;
          requestSyncPush(SYNC_RETRY_MS[SYNC_RETRY_MS.length - 1]);
        }
      } else if (res.status === 403) {
        // Read-only now (the host changed this window's role): take the room's version back.
        syncState.myRole = "view";
        syncState.status = "synced";
        saveSyncState();
        syncPushInFlight = false;
        await pollSyncRoom({ force: true });
        const arr = syncLocalList(syncState.ticker);
        if (syncState.myRole === "view") {
          try {
            const r = await fetch(`${getSyncServer()}/sync/${encodeURIComponent(roomId)}?format=json&cid=${encodeURIComponent(syncClientId)}&clabel=${encodeURIComponent(getSyncClientLabel())}`, { cache: "no-store" });
            const d = await r.json();
            if (d && d.ok && Array.isArray(d.shapes) && syncState.id === roomId) {
              applyRoomVersion(d, { replace: true });
              syncState.version = Number(d.version) || syncState.version;
              saveSyncState();
            }
          } catch {}
        } else if (arr) {
          requestSyncPush(500);
        }
      } else {
        // 429 (store write limit), 5xx: try again later; the edit stays and is sent then.
        throw new Error((data && data.error) || `HTTP ${res.status}`);
      }
    } catch (e) {
      if (!syncState.active || syncState.id !== roomId) return;
      syncState.status = "error";
      syncState.error = e && e.message ? e.message : "Network error";
      if (typeof onSyncStateChange === "function") onSyncStateChange();
      const wait = SYNC_RETRY_MS[Math.min(syncPushFailures, SYNC_RETRY_MS.length - 1)];
      syncPushFailures += 1;
      requestSyncPush(wait);
    } finally {
      syncPushInFlight = false;
    }
  }

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("online", () => {
      if (syncState.active && syncState.mode === "live" && syncState.id) {
        syncPushFailures = 0;
        pollSyncRoom({ force: true }).then(() => requestSyncPush(0));
      }
    });
  }

  function stopSyncShare() {
    const prevId = syncState.id;
    const prevTicker = syncState.ticker;
    const wasJoiner = syncState.myRole !== "host";
    stopSyncPolling();
    syncState.active = false;
    syncState.id = "";
    syncState.ticker = "";
    syncState.hostToken = "";
    syncState.myRole = "view";
    syncState.joinRole = "view";
    syncState.shareScope = "all";
    syncState.sessionBaseIds = [];
    syncState.locked = false;
    syncState.version = 0;
    syncState.updatedAt = 0;
    syncState.url = "";
    syncState.peerConnected = false;
    syncState.peers = [];
    syncState.base = null;
    syncState.status = "idle";
    syncState.error = "";
    saveSyncState();
    if (prevId) overlayLog("warn", "SYNC", `Left sync room ${prevId}`);
    // The drawings this window had on that symbol before joining come back.
    if (wasJoiner && prevTicker) {
      const n = restoreStash(prevTicker);
      if (n) {
        overlayLog("info", "SYNC", `Restored ${n} own drawing(s) on ${prevTicker} kept aside when joining`);
        if (typeof refreshStatus === "function") refreshStatus();
      }
    }
  }

  function backToSyncChart() {
    if (!syncState.ticker) return false;
    return switchToTicker(syncState.ticker);
  }

  if (syncState.active && syncState.mode === "live" && syncState.id) {
    startSyncPolling();
  }
