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
    } catch {} finally {
      syncPollInFlight = false;
    }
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

  function mergeSessionShapes(targetTicker, remoteShapes) {
    if (syncState.shareScope !== "session" || syncState.myRole !== "host") return remoteShapes;
    const baseSet = new Set(Array.isArray(syncState.sessionBaseIds) ? syncState.sessionBaseIds : []);
    const localCur = Array.isArray(state.db[targetTicker])
      ? state.db[targetTicker]
      : (Array.isArray(state.db[state.ticker]) ? state.db[state.ticker] : []);
    const keptOld = localCur.filter((s) => s && baseSet.has(s.id));
    return [...keptOld, ...(Array.isArray(remoteShapes) ? remoteShapes : [])];
  }

  let syncPollInFlight = false;

  async function pollSyncRoom() {
    if (syncPollInFlight || !syncState.active || syncState.mode !== "live" || !syncState.id) return;
    const reqRoomId = syncState.id;
    syncPollInFlight = true;
    try {
      const headers = syncState.hostToken ? { "X-Host-Token": syncState.hostToken } : {};
      const res = await fetch(
        `${getSyncServer()}/sync/${encodeURIComponent(reqRoomId)}?format=json&cid=${encodeURIComponent(syncClientId)}&clabel=${encodeURIComponent(getSyncClientLabel())}`,
        { cache: "no-store", headers }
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
      const remoteVer = Number(data.version) || 0;
      if (remoteVer > syncState.version) {
        syncApplyingRemote = true;
        try {
          if (typeof pushHistory === "function") pushHistory();
          const targetTicker = data.ticker || syncState.ticker || state.ticker;
          const mergedShapes = mergeSessionShapes(targetTicker, data.shapes);
          state.db[targetTicker] = mergedShapes;
          if (sameTicker(state.ticker, targetTicker) && state.ticker !== targetTicker) {
            state.db[state.ticker] = mergedShapes;
          }
          syncState.version = remoteVer;
          syncState.updatedAt = Number(data.updatedAt) || Date.now();
          syncState.peerConnected = peerNow || syncState.peerConnected;
          syncState.peers = peersNow;
          syncState.myRole = myRoleNow;
          syncState.joinRole = joinRoleNow;
          syncState.locked = lockedNow;
          syncState.status = "synced";
          syncState.error = "";
          saveDb();
          if (typeof refreshStatus === "function") refreshStatus();
          if (typeof refreshPropBar === "function") refreshPropBar();
          saveSyncState();
          syncIdlePolls = 0;
          syncPollDelayMs = SYNC_POLL_MIN_MS;
        } finally {
          syncApplyingRemote = false;
        }
      } else if ((peerNow && !syncState.peerConnected) || metaChanged) {
        if (peerNow) syncState.peerConnected = true;
        syncState.peers = peersNow;
        syncState.myRole = myRoleNow;
        syncState.joinRole = joinRoleNow;
        syncState.locked = lockedNow;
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
    } catch {} finally {
      syncPollInFlight = false;
    }
  }

  async function createSyncShare(mode = "live", joinRole = "view", shareScope = "all") {
    syncState.status = "syncing";
    syncState.error = "";
    if (typeof onSyncStateChange === "function") onSyncStateChange();
    const scope = shareScope === "session" ? "session" : "all";
    const curShapes = getShapes();
    const baseIds = scope === "session" ? curShapes.map((s) => s && s.id).filter((id) => id !== undefined && id !== null) : [];
    const initialShapes = scope === "session" ? [] : curShapes;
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
      saveSyncState();
      overlayLog("success", "SYNC", `Created ${syncState.mode} room ${syncState.id} (${syncState.ticker}, role=${syncState.joinRole})`);
      if (syncState.mode === "live") startSyncPolling();
      else stopSyncPolling();
      return data;
    } catch (e) {
      syncState.status = "error";
      syncState.error = e && e.message ? e.message : String(e);
      overlayLog("error", "SYNC", `Create room failed: ${syncState.error}`);
      if (typeof onSyncStateChange === "function") onSyncStateChange();
      return null;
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
      syncApplyingRemote = true;
      try {
        pushHistory();
        const targetTicker = data.ticker || state.ticker;
        state.db[targetTicker] = data.shapes;
        if (sameTicker(state.ticker, targetTicker) && state.ticker !== targetTicker) {
          state.db[state.ticker] = data.shapes;
        }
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
        syncState.version = Number(data.version) || 1;
        syncState.updatedAt = Number(data.updatedAt) || Date.now();
        syncState.url = `${getSyncServer()}/sync/${data.id}`;
        syncState.peerConnected = data.mode === "live";
        syncState.peers = Array.isArray(data.peers) ? data.peers : [];
        syncState.status = "synced";
        syncState.error = "";
        saveDb();
        if (targetTicker && !sameTicker(targetTicker, state.ticker)) {
          switchToTicker(targetTicker);
        }
        if (typeof refreshStatus === "function") refreshStatus();
        if (typeof refreshPropBar === "function") refreshPropBar();
        saveSyncState();
        overlayLog("success", "SYNC", `Joined ${syncState.mode} room ${syncState.id} (${targetTicker}, ${data.shapes.length} shapes, role=${syncState.myRole})`);
        if (syncState.active) startSyncPolling();
        else stopSyncPolling();
        return data;
      } finally {
        syncApplyingRemote = false;
      }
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

  function scheduleSyncPush() {
    if (syncApplyingRemote) return;
    if (!syncState.active || syncState.mode !== "live" || !syncState.id) return;
    if (syncState.myRole !== "host" && syncState.myRole !== "edit") return;
    if (!sameTicker(state.ticker, syncState.ticker)) return;
    if (syncPushTimer) clearTimeout(syncPushTimer);
    syncPushTimer = setTimeout(async () => {
      syncPushTimer = null;
      if (!syncState.active || syncState.mode !== "live" || !syncState.id) return;
      if (syncState.myRole !== "host" && syncState.myRole !== "edit") return;
      if (!sameTicker(state.ticker, syncState.ticker)) return;
      try {
        syncState.status = "syncing";
        if (typeof onSyncStateChange === "function") onSyncStateChange();
        const rawShapes = Array.isArray(state.db[state.ticker])
          ? state.db[state.ticker]
          : (Array.isArray(state.db[syncState.ticker]) ? state.db[syncState.ticker] : []);
        if (syncState.ticker !== state.ticker) state.db[syncState.ticker] = rawShapes;
        const shapesToPush = filterSessionShapes(rawShapes);
        const putHeaders = { "Content-Type": "application/json" };
        if (syncState.hostToken) putHeaders["X-Host-Token"] = syncState.hostToken;
        const res = await fetch(`${getSyncServer()}/sync/${encodeURIComponent(syncState.id)}`, {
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
        const data = await res.json();
        if (res.ok && data.ok) {
          syncState.version = Math.max(syncState.version, Number(data.version) || syncState.version);
          syncState.updatedAt = Number(data.updatedAt) || Date.now();
          if (data.peerConnected) syncState.peerConnected = true;
          if (Array.isArray(data.peers)) syncState.peers = data.peers;
          if (data.myRole) syncState.myRole = data.myRole;
          syncState.status = "synced";
          syncState.error = "";
          saveSyncState();
          syncIdlePolls = 0;
          syncPollDelayMs = isSoloHost() ? SYNC_POLL_SOLO_HOST_MS : SYNC_POLL_MIN_MS;
          scheduleNextPoll(syncPollDelayMs);
        } else if (res.status === 409) {
          pollSyncRoom();
        } else if (res.status === 403) {
          syncState.myRole = "view";
          syncState.status = "synced";
          saveSyncState();
        } else {
          syncState.status = "error";
          syncState.error = (data && data.error) || `HTTP ${res.status}`;
          if (typeof onSyncStateChange === "function") onSyncStateChange();
        }
      } catch {
        syncState.status = "error";
        if (typeof onSyncStateChange === "function") onSyncStateChange();
      }
    }, 1000);
  }

  function stopSyncShare() {
    const prevId = syncState.id;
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
    syncState.status = "idle";
    syncState.error = "";
    saveSyncState();
    if (prevId) overlayLog("warn", "SYNC", `Left sync room ${prevId}`);
  }

  function backToSyncChart() {
    if (!syncState.ticker) return false;
    return switchToTicker(syncState.ticker);
  }

  if (syncState.active && syncState.mode === "live" && syncState.id) {
    startSyncPolling();
  }
