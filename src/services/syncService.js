/**
 * Sync Service for MyPokeLog.
 * Implements Local-First, Bidirectional, Item-Level Last-Write-Wins (LWW) Sync Engine.
 * Supports absolute identity isolation (Guest vs Google Account A vs Google Account B).
 */

import {
  initFirebase,
  getFirebaseStatus,
  loginWithGoogle,
  logoutUser,
  onAuthChange,
  doc,
  getDoc,
  setDoc,
  onSnapshot
} from './firebaseService.js';
import {
  loadCaughtSet,
  saveCaughtSet,
  getStorageKey,
  setIdentityScope,
  getIdentityScope
} from './storageService.js';
import { trackSyncEvent, trackAuthEvent } from './analyticsService.js';

export const HISTORICAL_T0 = 1700000000000;
const TIMESTAMPS_KEY_PREFIX = 'dex_ts_';
const PENDING_SYNC_KEY = 'pokedex_pending_sync';

let currentUser = null;
let currentSyncStatus = 'unauthenticated'; // 'unauthenticated'|'authenticating'|'authenticated'|'syncing'|'synced'|'offline'|'error'
let syncStatusListeners = [];
let lastSyncError = null;

export function getSyncStatus() {
  return {
    status: currentSyncStatus,
    user: currentUser,
    error: lastSyncError
  };
}

export function onSyncStatusChange(callback) {
  if (typeof callback === 'function') {
    syncStatusListeners.push(callback);
    callback(getSyncStatus());
  }
  return () => {
    syncStatusListeners = syncStatusListeners.filter(cb => cb !== callback);
  };
}

function updateSyncStatus(status, error = null) {
  currentSyncStatus = status;
  lastSyncError = error;
  const payload = getSyncStatus();
  syncStatusListeners.forEach(cb => {
    try {
      cb(payload);
    } catch (e) {
      console.error('[SyncService] Listener error:', e);
    }
  });
}

// ----------------------------------------------------
// Identity-Scoped Timestamp Map Helpers
// ----------------------------------------------------
function getTimestampsKey(gameKey, dexId, mode, scope = getIdentityScope()) {
  const prefix = (!scope || scope === 'guest') ? TIMESTAMPS_KEY_PREFIX : `${scope}__${TIMESTAMPS_KEY_PREFIX}`;
  return `${prefix}${gameKey}_${dexId}_${mode}`;
}

export function loadLocalCaughtMap(gameKey, dexId, mode, dexConfig, scope = getIdentityScope()) {
  const tsKey = getTimestampsKey(gameKey, dexId, mode, scope);
  let storedTs = {};
  try {
    storedTs = JSON.parse(localStorage.getItem(tsKey) || '{}');
  } catch (e) {
    storedTs = {};
  }

  // Temporary scope set for loading caughtSet
  const prevScope = getIdentityScope();
  setIdentityScope(scope);
  const caughtSet = loadCaughtSet(dexConfig, mode);
  setIdentityScope(prevScope);

  const caughtMap = {};

  // Hydrate map with caughtSet items, assigning HISTORICAL_T0 for legacy items without timestamp
  caughtSet.forEach(id => {
    const numId = String(id);
    const ts = (storedTs[numId] && typeof storedTs[numId].updatedAt === 'number')
      ? storedTs[numId].updatedAt
      : HISTORICAL_T0;
    caughtMap[numId] = { caught: true, updatedAt: ts };
  });

  // Preserve stored releases (caught: false) with timestamps
  Object.keys(storedTs).forEach(numId => {
    if (!caughtMap[numId] && storedTs[numId] && storedTs[numId].caught === false) {
      caughtMap[numId] = storedTs[numId];
    }
  });

  return caughtMap;
}

export function saveLocalCaughtMap(gameKey, dexId, mode, dexConfig, caughtMap, scope = getIdentityScope()) {
  const tsKey = getTimestampsKey(gameKey, dexId, mode, scope);
  localStorage.setItem(tsKey, JSON.stringify(caughtMap));

  const caughtSet = new Set();
  Object.keys(caughtMap).forEach(numId => {
    if (caughtMap[numId] && caughtMap[numId].caught === true) {
      caughtSet.add(Number(numId));
    }
  });

  const prevScope = getIdentityScope();
  setIdentityScope(scope);
  saveCaughtSet(dexConfig, caughtSet, mode);
  setIdentityScope(prevScope);
}

/**
 * Item-Level Last-Write-Wins (LWW) Merge Algorithm.
 * Merges two caughtMaps deterministically without losing un-catches or catches.
 */
export function mergeCaughtMaps(mapA = {}, mapB = {}) {
  const merged = {};
  const allIds = new Set([...Object.keys(mapA), ...Object.keys(mapB)]);

  allIds.forEach(id => {
    const itemA = mapA[id];
    const itemB = mapB[id];

    if (itemA && !itemB) {
      merged[id] = { ...itemA };
    } else if (!itemA && itemB) {
      merged[id] = { ...itemB };
    } else {
      const tsA = (itemA && typeof itemA.updatedAt === 'number') ? itemA.updatedAt : HISTORICAL_T0;
      const tsB = (itemB && typeof itemB.updatedAt === 'number') ? itemB.updatedAt : HISTORICAL_T0;

      if (tsA > tsB) {
        merged[id] = { ...itemA };
      } else if (tsB > tsA) {
        merged[id] = { ...itemB };
      } else {
        // Equal timestamps tie-breaker: conservative catch preservation
        const isCaught = itemA.caught || itemB.caught;
        merged[id] = { caught: isCaught, updatedAt: tsA };
      }
    }
  });

  return merged;
}

// ----------------------------------------------------
// Pending Sync Queue (Offline Buffer per Identity)
// ----------------------------------------------------
function getPendingQueueKey(scope = getIdentityScope()) {
  return (!scope || scope === 'guest') ? PENDING_SYNC_KEY : `${scope}__${PENDING_SYNC_KEY}`;
}

function loadPendingQueue(scope = getIdentityScope()) {
  try {
    return JSON.parse(localStorage.getItem(getPendingQueueKey(scope)) || '[]');
  } catch (e) {
    return [];
  }
}

function savePendingQueue(queue, scope = getIdentityScope()) {
  localStorage.setItem(getPendingQueueKey(scope), JSON.stringify(queue));
}

function enqueuePendingSync(gameKey, dexId, mode, pokemonId, isCaught, timestamp) {
  const scope = getIdentityScope();
  const queue = loadPendingQueue(scope);
  queue.push({
    gameKey,
    dexId,
    mode,
    pokemonId: Number(pokemonId),
    isCaught: Boolean(isCaught),
    timestamp
  });
  savePendingQueue(queue, scope);
}

export async function flushPendingQueue(allGameConfigs, onUIUpdateNeeded) {
  const scope = getIdentityScope();
  const queue = loadPendingQueue(scope);
  if (!queue.length || !currentUser) return;

  const { db } = getFirebaseStatus();
  if (!db) return;

  updateSyncStatus('syncing');
  trackSyncEvent('sync_started', { mode: 'pending_queue', queue_length: queue.length });

  try {
    const grouped = {};
    queue.forEach(item => {
      const key = `${item.gameKey}__${item.dexId}__${item.mode}`;
      if (!grouped[key]) grouped[key] = item;
      else if (item.timestamp >= grouped[key].timestamp) {
        grouped[key] = item;
      }
    });

    for (const key of Object.keys(grouped)) {
      const { gameKey, dexId, mode } = grouped[key];
      const gameConfig = allGameConfigs[gameKey];
      const dexConfig = gameConfig ? gameConfig.dexes.find(d => d.id === dexId) : null;
      if (!dexConfig) continue;

      const localMap = loadLocalCaughtMap(gameKey, dexId, mode, dexConfig, scope);
      const docRef = doc(db, 'users', currentUser.uid, 'progress', key);
      const docSnap = await getDoc(docRef);

      let cloudMap = {};
      if (docSnap.exists()) {
        cloudMap = docSnap.data().caughtMap || {};
      }

      const mergedMap = mergeCaughtMaps(localMap, cloudMap);
      saveLocalCaughtMap(gameKey, dexId, mode, dexConfig, mergedMap, scope);

      await setDoc(docRef, {
        schemaVersion: 1,
        userId: currentUser.uid,
        gameKey,
        dexId,
        mode,
        caughtMap: mergedMap,
        updatedAt: Date.now()
      }, { merge: true });
    }

    savePendingQueue([], scope);
    updateSyncStatus('synced');
    trackSyncEvent('sync_success', { processed_items: queue.length });
    if (typeof onUIUpdateNeeded === 'function') onUIUpdateNeeded();
  } catch (err) {
    console.error('[SyncService] Flush pending queue error:', err);
    updateSyncStatus('error', err.message);
    trackSyncEvent('sync_error', { error_type: err.code || err.message });
  }
}

// ----------------------------------------------------
// Core Catch Tracking Trigger
// ----------------------------------------------------
export async function trackPokemonCatch(gameConfig, dexConfig, mode, pokemonId, isCaught) {
  const gameKey = gameConfig.key;
  const dexId = dexConfig.id;
  const numId = String(pokemonId);
  const now = Date.now();
  const scope = getIdentityScope();

  // 1. Immediate Local Storage Update ($0ms latency)
  const localMap = loadLocalCaughtMap(gameKey, dexId, mode, dexConfig, scope);
  localMap[numId] = { caught: Boolean(isCaught), updatedAt: now };
  saveLocalCaughtMap(gameKey, dexId, mode, dexConfig, localMap, scope);

  // 2. Cloud Sync if Authenticated
  if (!currentUser) return;

  const { db } = getFirebaseStatus();
  if (!navigator.onLine || !db) {
    enqueuePendingSync(gameKey, dexId, mode, pokemonId, isCaught, now);
    updateSyncStatus('offline');
    return;
  }

  try {
    updateSyncStatus('syncing');
    const docId = `${gameKey}__${dexId}__${mode}`;
    const docRef = doc(db, 'users', currentUser.uid, 'progress', docId);

    await setDoc(docRef, {
      schemaVersion: 1,
      userId: currentUser.uid,
      gameKey,
      dexId,
      mode,
      caughtMap: {
        [numId]: { caught: Boolean(isCaught), updatedAt: now }
      },
      updatedAt: now
    }, { merge: true });

    updateSyncStatus('synced');
  } catch (err) {
    console.error('[SyncService] Track catch cloud error:', err);
    enqueuePendingSync(gameKey, dexId, mode, pokemonId, isCaught, now);
    updateSyncStatus('error', err.message);
  }
}

// ----------------------------------------------------
// First-Login & Re-Connection Reconciliation
// ----------------------------------------------------
export async function reconcileUserProgress(allGameConfigs, onUIUpdateNeeded) {
  if (!currentUser) return;

  const { db } = getFirebaseStatus();
  if (!db) return;

  const userScope = `u_${currentUser.uid}`;
  updateSyncStatus('syncing');
  trackSyncEvent('sync_started', { mode: 'reconciliation' });

  try {
    let resolvedConflicts = 0;

    for (const gKey of Object.keys(allGameConfigs)) {
      const gameConfig = allGameConfigs[gKey];
      if (!gameConfig || !gameConfig.dexes) continue;

      for (const dexConfig of gameConfig.dexes) {
        for (const mode of ['normal', 'shiny']) {
          const docId = `${gKey}__${dexConfig.id}__${mode}`;
          const docRef = doc(db, 'users', currentUser.uid, 'progress', docId);
          const docSnap = await getDoc(docRef);

          // If user Scope has no local data yet, seed from guest scope for first login
          let userLocalMap = loadLocalCaughtMap(gKey, dexConfig.id, mode, dexConfig, userScope);
          const hasUserLocalData = Object.keys(userLocalMap).length > 0;

          if (!hasUserLocalData) {
            const guestMap = loadLocalCaughtMap(gKey, dexConfig.id, mode, dexConfig, 'guest');
            userLocalMap = { ...guestMap };
          }

          let cloudMap = {};
          if (docSnap && docSnap.exists && docSnap.exists()) {
            cloudMap = docSnap.data().caughtMap || {};
          }

          const mergedMap = mergeCaughtMaps(userLocalMap, cloudMap);
          saveLocalCaughtMap(gKey, dexConfig.id, mode, dexConfig, mergedMap, userScope);

          if (JSON.stringify(mergedMap) !== JSON.stringify(cloudMap)) {
            resolvedConflicts++;
            await setDoc(docRef, {
              schemaVersion: 1,
              userId: currentUser.uid,
              gameKey: gKey,
              dexId: dexConfig.id,
              mode,
              caughtMap: mergedMap,
              updatedAt: Date.now()
            }, { merge: true });
          }
        }
      }
    }

    updateSyncStatus('synced');
    trackSyncEvent('sync_success', { resolved_conflicts: resolvedConflicts });
    if (typeof onUIUpdateNeeded === 'function') onUIUpdateNeeded();
  } catch (err) {
    console.error('[SyncService] Reconciliation error:', err);
    let userMsg = err.message;
    if (err.code === 'permission-denied' || (err.message && err.message.includes('permissions'))) {
      userMsg = 'Permisos insuficientes en Firestore. Publica las Reglas de Seguridad en Firebase Console.';
    }
    updateSyncStatus('error', userMsg);
    trackSyncEvent('sync_error', { error_type: err.code || err.message });
  }
}

// ----------------------------------------------------
// Auth Handlers & Listener Initialization
// ----------------------------------------------------
export async function initSyncService(allGameConfigs, onUIUpdateNeeded) {
  await initFirebase();

  onAuthChange(async (user) => {
    currentUser = user;
    if (user) {
      setIdentityScope(user.uid);
      updateSyncStatus('authenticated');
      trackAuthEvent('login_google_success', { auth_method: 'google' });
      if (typeof onUIUpdateNeeded === 'function') onUIUpdateNeeded();
      await flushPendingQueue(allGameConfigs, onUIUpdateNeeded);
      await reconcileUserProgress(allGameConfigs, onUIUpdateNeeded);
    } else {
      setIdentityScope('guest');
      updateSyncStatus('unauthenticated');
      trackAuthEvent('logout');
      if (typeof onUIUpdateNeeded === 'function') onUIUpdateNeeded();
    }
  });

  window.addEventListener('online', () => {
    if (currentUser) {
      flushPendingQueue(allGameConfigs, onUIUpdateNeeded);
    }
  });

  window.addEventListener('offline', () => {
    if (currentUser) {
      updateSyncStatus('offline');
    }
  });
}

export async function loginWithGoogleAction(allGameConfigs, onUIUpdateNeeded) {
  updateSyncStatus('authenticating');
  trackAuthEvent('login_google_started', { auth_method: 'google' });
  try {
    const user = await loginWithGoogle();
    currentUser = user;
    setIdentityScope(user.uid);
    updateSyncStatus('authenticated');
    await flushPendingQueue(allGameConfigs, onUIUpdateNeeded);
    await reconcileUserProgress(allGameConfigs, onUIUpdateNeeded);
    return user;
  } catch (err) {
    console.error('[SyncService] Login Action Error:', err);
    updateSyncStatus('error', err.message);
    trackAuthEvent('login_google_error', { error_type: err.code || err.message });
    throw err;
  }
}

export async function logoutAction() {
  try {
    await logoutUser();
    currentUser = null;
    setIdentityScope('guest');
    updateSyncStatus('unauthenticated');
  } catch (err) {
    console.error('[SyncService] Logout Action Error:', err);
    throw err;
  }
}
