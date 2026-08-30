/**
 * Storage & Database Persistence Service for MyPokeLog
 * Updated for multi-dex architecture (v3.0)
 */

import { DEX_REGISTRY } from '../data/dexRegistry.js';
import { getPokemonById } from '../data/pokemonData.js';

function isStorageAvailable() {
  return typeof localStorage !== 'undefined';
}


// ============================================================
// Legacy game key migration (old gameKey → new gameKey)
// ============================================================
const LEGACY_GAME_KEY_MAP = {
  'gen3_leafgreen':      'gen1_leafgreen',
  'gen7_letsgo':         'gen1_letsgo',
  'gen4_johto_updated':  'gen2_hgss',
  'gen6_hoenn_updated':  'gen3_roza',
  'gen8_hisui':          'special_hisui',
  'gen_legends_za':      'special_legends_za',
  'gen_pokopia':         'special_pokopia'
};

// ============================================================
// Legacy storage key migration (old storageKey → new dex storageKey)
// Maps old pokedex_caught_* keys to the equivalent new dex_* key.
// Only the regional/main dex is migrated (not national, which was fake).
// ============================================================
const LEGACY_DEX_STORAGE_MAP = {
  'pokedex_caught_gen1_kanto':      'dex_gen1_rby_kanto',
  'pokedex_caught_gen1_leafgreen':  'dex_gen1_frlg_kanto',
  'pokedex_caught_gen1_letsgo':     'dex_gen1_letsgo_kanto',
  'pokedex_caught_gen2_johto':      'dex_gen2_gsc_johto',
  'pokedex_caught_gen2_hgss':       'dex_gen2_hgss_johto',
  'pokedex_caught_gen3_hoenn':      'dex_gen3_rse_hoenn',
  'pokedex_caught_gen3_roza':       'dex_gen3_oras_hoenn',
  'pokedex_caught_gen4_sinnoh':     'dex_gen4_dp_sinnoh',
  'pokedex_caught_gen4_platinum':   'dex_gen4_platinum_sinnoh',
  'pokedex_caught_gen5_unova':      'dex_gen5_bw_unova',
  'pokedex_caught_gen5_b2w2':       'dex_gen5_b2w2_unova',
  'pokedex_caught_gen6_kalos':      'dex_gen6_xy_central',
  'pokedex_caught_gen7_alola':      'dex_gen7_sm_alola',
  'pokedex_caught_gen7_ultra':      'dex_gen7_usum_alola',
  'pokedex_caught_gen8_galar':      'dex_gen8_swsh_galar',
  'pokedex_caught_gen8_armor':      'dex_gen8_armor_isle',
  'pokedex_caught_gen8_tundra':     'dex_gen8_tundra_crown',
  'pokedex_caught_gen9_paldea':     'dex_gen9_sv_paldea',
  'pokedex_caught_gen9_kitakami':   'dex_gen9_dlc1_kitakami',
  'pokedex_caught_gen9_blueberry':  'dex_gen9_dlc2_blueberry',
  'pokedex_caught_special_hisui':   'dex_special_hisui_main',
  'pokedex_caught_special_legends_za': 'dex_special_za_lumiose',
  'pokedex_caught_special_pokopia': 'dex_special_pokopia_main',
  'pokedex_caught_special_new_snap': 'dex_special_snap_main',
  // Also handle old variants from earlier refactors
  'pokedex_caught_gen3_kanto':      'dex_gen1_frlg_kanto',
  'pokedex_caught_gen7_letsgo':     'dex_gen1_letsgo_kanto',
  'pokedex_caught_gen4_hgss':       'dex_gen2_hgss_johto',
  'pokedex_caught_gen6_roza':       'dex_gen3_oras_hoenn',
  'pokedex_caught_gen8_hisui':      'dex_special_hisui_main',
  'pokedex_caught_legends_za':      'dex_special_za_lumiose',
  'pokedex_caught_pokopia':         'dex_special_pokopia_main',
  'pokedex_caught_new_snap':        'dex_special_snap_main',
};

/**
 * Run legacy migrations on first load.
 * Copies data from old keys to new keys without deleting old data.
 */
export function runLegacyMigrations() {
  if (!isStorageAvailable()) return;
  Object.entries(LEGACY_DEX_STORAGE_MAP).forEach(([oldKey, newKey]) => {
    const oldData = localStorage.getItem(oldKey);
    const newData = localStorage.getItem(newKey);
    if (oldData && !newData) {
      localStorage.setItem(newKey, oldData);
    }
  });

  // Migrate legacy pokedex_state if exists
  const legacyState = localStorage.getItem('pokedex_state');
  if (legacyState) {
    try {
      const parsed = JSON.parse(legacyState);
      if (parsed && typeof parsed === 'object') {
        if (parsed.current_game && !localStorage.getItem('pokedex_selected_game')) {
          const mappedGame = LEGACY_GAME_KEY_MAP[parsed.current_game] || parsed.current_game;
          localStorage.setItem('pokedex_selected_game', mappedGame);
        }
        if (Array.isArray(parsed.captured) && parsed.captured.length > 0) {
          const rawGame = parsed.current_game || 'gen1_rby';
          const mappedKey = LEGACY_DEX_STORAGE_MAP[`pokedex_caught_${rawGame}`] || 'dex_gen1_rby_kanto';
          if (!localStorage.getItem(mappedKey)) {
            localStorage.setItem(mappedKey, JSON.stringify(parsed.captured));
          }
        }
      }
    } catch (e) {
      console.warn('Could not parse legacy pokedex_state:', e);
    }
  }
}

// ============================================================
// Game selection persistence
// ============================================================

export function loadSelectedGame() {
  if (!isStorageAvailable()) return 'gen9_paldea';
  const saved = localStorage.getItem('pokedex_selected_game') || 'gen9_paldea';
  const updated = LEGACY_GAME_KEY_MAP[saved] || saved;
  if (updated !== saved) saveSelectedGame(updated);
  return updated;
}

export function saveSelectedGame(gameKey) {
  if (isStorageAvailable()) localStorage.setItem('pokedex_selected_game', gameKey);
}

// ============================================================
// Collection Mode persistence ('normal' | 'shiny')
// ============================================================

export function loadSelectedMode() {
  if (!isStorageAvailable()) return 'normal';
  const saved = localStorage.getItem('pokedex_selected_mode');
  return saved === 'shiny' ? 'shiny' : 'normal';
}

export function saveSelectedMode(mode) {
  if (!isStorageAvailable()) return;
  const validMode = mode === 'shiny' ? 'shiny' : 'normal';
  localStorage.setItem('pokedex_selected_mode', validMode);
}

// ============================================================
// Identity Scope & Storage Key Helper (Guest vs Authenticated Accounts)
// ============================================================

const LAST_AUTH_UID_KEY = 'pokedex_last_auth_uid';

function getInitialIdentityScope() {
  if (typeof localStorage === 'undefined') return 'guest';
  const lastUid = localStorage.getItem(LAST_AUTH_UID_KEY);
  if (lastUid) {
    return lastUid.startsWith('u_') ? lastUid : `u_${lastUid}`;
  }
  return 'guest';
}

let activeIdentityScope = getInitialIdentityScope();

export function setIdentityScope(identityId) {
  if (!identityId || identityId === 'guest') {
    activeIdentityScope = 'guest';
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(LAST_AUTH_UID_KEY);
    }
  } else {
    activeIdentityScope = identityId.startsWith('u_') ? identityId : `u_${identityId}`;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LAST_AUTH_UID_KEY, activeIdentityScope);
    }
  }
}

export function getIdentityScope() {
  return activeIdentityScope;
}

export function getStorageKey(dexConfig, mode = 'normal', identityId = activeIdentityScope) {
  if (!dexConfig || !dexConfig.storageKey) return null;
  const baseKey = mode === 'shiny' ? `${dexConfig.storageKey}_shiny` : dexConfig.storageKey;
  if (!identityId || identityId === 'guest') {
    return baseKey; // Guest uses canonical keys (e.g. dex_gen9_sv_paldea) for 100% backward compatibility
  }
  const scope = identityId.startsWith('u_') ? identityId : `u_${identityId}`;
  return `${scope}__${baseKey}`; // e.g. u_uid123__dex_gen9_sv_paldea
}

// ============================================================
// Dex selection persistence (per game)
// ============================================================

export function loadSelectedDex(gameKey) {
  if (!isStorageAvailable()) return null;
  return localStorage.getItem(`selected_dex_${gameKey}`) || null;
}

export function saveSelectedDex(gameKey, dexId) {
  if (isStorageAvailable()) localStorage.setItem(`selected_dex_${gameKey}`, dexId);
}

// ============================================================
// Theme
// ============================================================

export function loadTheme() {
  if (!isStorageAvailable()) return 'dark';
  return localStorage.getItem('pokedex_theme') || 'dark';
}

export function saveTheme(theme) {
  if (isStorageAvailable()) localStorage.setItem('pokedex_theme', theme);
}

// ============================================================
// Caught Set — per dex and per mode ('normal' | 'shiny')
// ============================================================

export function loadCaughtSet(dexConfig, mode = 'normal') {
  const key = getStorageKey(dexConfig, mode);
  if (!key || !isStorageAvailable()) return new Set();
  const raw = localStorage.getItem(key);
  try {
    return new Set(JSON.parse(raw || '[]'));
  } catch (e) {
    console.error('Error parsing caught set:', e);
    return new Set();
  }
}

export function saveCaughtSet(dexConfig, caughtSet, mode = 'normal') {
  const key = getStorageKey(dexConfig, mode);
  if (!key || !isStorageAvailable()) return;
  localStorage.setItem(key, JSON.stringify(Array.from(caughtSet)));
}

/**
 * Synchronizes caught Pokémon across all Pokédexes belonging to the same game within the given mode.
 */
export function syncGameDexes(gameConfig, mode = 'normal') {
  if (!gameConfig || !gameConfig.dexes || gameConfig.dexes.length <= 1 || !isStorageAvailable()) return;

  const allCaught = new Set();
  gameConfig.dexes.forEach(dex => {
    const set = loadCaughtSet(dex, mode);
    set.forEach(id => allCaught.add(id));
  });

  gameConfig.dexes.forEach(dex => {
    const validIdsArr = DEX_REGISTRY[dex.dexKey] || [];
    const validIdsSet = new Set(validIdsArr);
    const currentSet = loadCaughtSet(dex, mode);
    let changed = false;

    allCaught.forEach(id => {
      if (validIdsSet.has(id) && !currentSet.has(id)) {
        currentSet.add(id);
        changed = true;
      }
    });

    if (changed) {
      saveCaughtSet(dex, currentSet, mode);
    }
  });
}

/**
 * Toggles a Pokémon's caught state across ALL Pokédexes of a game that include that Pokémon in the active mode.
 */
export function togglePokemonInGame(gameConfig, nationalId, shouldBeCaught, mode = 'normal') {
  if (!gameConfig || !gameConfig.dexes || !isStorageAvailable()) return;

  gameConfig.dexes.forEach(dex => {
    const validIdsArr = DEX_REGISTRY[dex.dexKey] || [];
    if (validIdsArr.includes(nationalId)) {
      const set = loadCaughtSet(dex, mode);
      if (shouldBeCaught) {
        set.add(nationalId);
      } else {
        set.delete(nationalId);
      }
      saveCaughtSet(dex, set, mode);
    }
  });
}


// ============================================================
// Game completion check
// ============================================================

export function isGameComplete(gameConfig, allDexIds, mode = 'normal') {
  if (!gameConfig || !gameConfig.dexes || !isStorageAvailable()) return false;
  const firstDex = gameConfig.dexes[0];
  if (!firstDex) return false;
  const dexIds = allDexIds || DEX_REGISTRY[firstDex.dexKey] || [];
  if (dexIds.length === 0) return false;
  const key = getStorageKey(firstDex, mode);
  const raw = localStorage.getItem(key) || '[]';
  try {
    const caughtSet = new Set(JSON.parse(raw));
    return dexIds.every(id => caughtSet.has(id));
  } catch (e) {
    return false;
  }
}

/**
 * Calculates global stats across all games & dexes in MyPokeLog for a given mode.
 */
export function calculateGlobalProgress(GAME_CONFIGS, mode = 'normal') {
  if (!isStorageAvailable() || !GAME_CONFIGS) {
    return {
      uniqueCaughtCount: 0,
      totalSpeciesCount: 1025,
      uniquePercentage: '0.0',
      totalGamesCount: 0,
      completedGamesCount: 0,
      totalCatchesAllDexes: 0,
      gamesProgress: []
    };
  }

  const uniqueCaughtSet = new Set();
  let totalCatchesAllDexes = 0;
  let completedGamesCount = 0;
  const gameKeys = Object.keys(GAME_CONFIGS);
  const gamesProgress = [];

  gameKeys.forEach(gKey => {
    const game = GAME_CONFIGS[gKey];
    if (!game || !game.dexes || game.dexes.length === 0) return;

    // First dex (regional) for main progress
    const mainDex = game.dexes[0];
    const mainDexIds = DEX_REGISTRY[mainDex.dexKey] || [];
    const mainDexSet = loadCaughtSet(mainDex, mode);
    const mainCaughtCount = mainDexSet.size;
    const mainTotalCount = mainDexIds.length;
    const mainPct = mainTotalCount > 0 ? Math.round((mainCaughtCount / mainTotalCount) * 100) : 0;
    const isFinished = mainTotalCount > 0 && mainDexIds.every(id => mainDexSet.has(id));

    if (isFinished) {
      completedGamesCount++;
    }

    // Accumulate unique species & total catches across ALL dexes of this game
    game.dexes.forEach(dex => {
      const set = loadCaughtSet(dex, mode);
      totalCatchesAllDexes += set.size;
      set.forEach(id => uniqueCaughtSet.add(id));
    });

    gamesProgress.push({
      gameKey: gKey,
      gameName: game.name,
      mainDexName: mainDex.name,
      caughtCount: mainCaughtCount,
      totalCount: mainTotalCount,
      percentage: mainPct,
      isCompleted: isFinished
    });
  });

  const uniqueCount = uniqueCaughtSet.size;
  const totalSpecies = 1025;
  const uniquePct = ((uniqueCount / totalSpecies) * 100).toFixed(1);

  return {
    uniqueCaughtCount: uniqueCount,
    totalSpeciesCount: totalSpecies,
    uniquePercentage: uniquePct,
    totalGamesCount: gamesProgress.length,
    completedGamesCount,
    totalCatchesAllDexes,
    gamesProgress
  };
}



// ============================================================
// JSON Export / Import
// ============================================================

export function generateExportJSON(gameConfig, dexConfig, dexIds, caughtSet, mode = 'normal') {
  const activeList = dexIds.map((natId, idx) => {
    const p = getPokemonById(natId);
    return {
      displayId: String(idx + 1).padStart(3, '0'),
      nationalNum: natId,
      name: p ? p.name : `Pokémon #${natId}`,
      type1: p ? p.type1 : 'Normal',
      type2: p ? p.type2 : null
    };
  });

  const total = activeList.length;
  let count = 0;
  activeList.forEach(p => { if (caughtSet.has(p.nationalNum)) count++; });
  const pct = total > 0 ? ((count / total) * 100).toFixed(2) : '0';

  const capturedList = [];
  const missingList = [];
  activeList.forEach(p => {
    const itemData = {
      regional_num: p.displayId,
      national_num: p.nationalNum,
      name: p.name,
      types: [p.type1, p.type2].filter(Boolean)
    };
    if (caughtSet.has(p.nationalNum)) capturedList.push(itemData);
    else missingList.push(itemData);
  });

  return {
    meta: {
      app: "MyPokeLog",
      url: "https://mypokelog.app",
      game_key: gameConfig ? gameConfig.name : 'unknown',
      dex_id: dexConfig ? dexConfig.id : 'unknown',
      dex_name: dexConfig ? dexConfig.name : 'unknown',
      mode: mode || 'normal',
      timestamp: new Date().toISOString(),
      summary: {
        total_pokedex: total,
        captured_count: count,
        missing_count: total - count,
        completion_percentage: `${pct}%`
      }
    },
    captured_pokemon: capturedList,
    missing_pokemon: missingList
  };
}

export function downloadExportJSONFile(jsonObj, dexId) {
  if (typeof document === 'undefined') return;
  const jsonStr = JSON.stringify(jsonObj, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const modeStr = (jsonObj && jsonObj.meta && jsonObj.meta.mode === 'shiny') ? '_shiny' : '';
  a.download = `mypokelog_${dexId || 'export'}${modeStr}_export.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function generateGlobalJSON(GAME_CONFIGS) {
  if (!isStorageAvailable()) return { meta: {}, games: {} };
  const gamesData = {};
  let totalCapturedAll = 0;
  Object.keys(GAME_CONFIGS).forEach(gKey => {
    const game = GAME_CONFIGS[gKey];
    if (!game || !game.dexes) return;
    gamesData[gKey] = {};
    game.dexes.forEach(dex => {
      const normalList = JSON.parse(localStorage.getItem(dex.storageKey) || '[]');
      const shinyList = JSON.parse(localStorage.getItem(`${dex.storageKey}_shiny`) || '[]');
      gamesData[gKey][dex.id] = normalList;
      gamesData[gKey][`${dex.id}_shiny`] = shinyList;
      totalCapturedAll += normalList.length + shinyList.length;
    });
  });
  return {
    meta: {
      app: "MyPokeLog Global Database Backup",
      version: "3.2.0",
      timestamp: new Date().toISOString(),
      url: "https://mypokelog.app",
      total_games_tracked: Object.keys(GAME_CONFIGS).length,
      total_captured_across_all_games: totalCapturedAll
    },
    games: gamesData
  };
}

export function downloadDatabaseFile(GAME_CONFIGS) {
  if (typeof document === 'undefined' || !isStorageAvailable()) return;
  const dbData = generateGlobalJSON(GAME_CONFIGS);
  const blob = new Blob([JSON.stringify(dbData, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'pokedex_db.json';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Validates and safely imports JSON progress without mutating localStorage on failure.
 * Supports dual Normal/Shiny keys in global backup and single-dex mode exports.
 */
export function importJSONData(data, GAME_CONFIGS, currentGameKey, currentMode = 'normal') {
  if (!isStorageAvailable()) {
    return { success: false, message: 'El almacenamiento local no está disponible en este entorno.' };
  }
  if (!data || typeof data !== 'object') {
    return { success: false, message: 'Estructura JSON no válida o archivo corrupto.' };
  }

  function sanitizePokemonId(val) {
    const num = typeof val === 'object' && val !== null ? Number(val.national_num || val.id) : Number(val);
    if (Number.isInteger(num) && num >= 1 && num <= 1025) {
      return num;
    }
    return null;
  }

  // Case 1: Global Backup Mode (supports canonical data.games and legacy data.games_data)
  const rawGames = data.games || data.games_data;
  if (rawGames && typeof rawGames === 'object' && !Array.isArray(rawGames)) {
    const pendingWrites = new Map(); // storageKey -> Set<number>
    let totalImportedCount = 0;
    let validGamesCount = 0;

    Object.keys(rawGames).forEach(rawGameKey => {
      const gKey = LEGACY_GAME_KEY_MAP[rawGameKey] || rawGameKey;
      const game = GAME_CONFIGS ? GAME_CONFIGS[gKey] : null;
      if (!game || !game.dexes || game.dexes.length === 0) return;

      validGamesCount++;
      const gData = rawGames[rawGameKey];

      if (Array.isArray(gData)) {
        // v2.x format: array of IDs for first dex
        const firstDex = game.dexes[0];
        const validDexIds = new Set(DEX_REGISTRY[firstDex.dexKey] || []);
        if (!pendingWrites.has(firstDex.storageKey)) {
          pendingWrites.set(firstDex.storageKey, new Set(JSON.parse(localStorage.getItem(firstDex.storageKey) || '[]')));
        }
        const set = pendingWrites.get(firstDex.storageKey);
        gData.forEach(item => {
          const id = sanitizePokemonId(item);
          if (id && (validDexIds.has(id) || firstDex.type === 'national' || !validDexIds.size)) {
            if (!set.has(id)) {
              set.add(id);
              totalImportedCount++;
            }
          }
        });
      } else if (gData && typeof gData === 'object') {
        // Check if legacy games_data item: { captured_ids: [...] }
        if (Array.isArray(gData.captured_ids)) {
          const firstDex = game.dexes[0];
          const validDexIds = new Set(DEX_REGISTRY[firstDex.dexKey] || []);
          if (!pendingWrites.has(firstDex.storageKey)) {
            pendingWrites.set(firstDex.storageKey, new Set(JSON.parse(localStorage.getItem(firstDex.storageKey) || '[]')));
          }
          const set = pendingWrites.get(firstDex.storageKey);
          gData.captured_ids.forEach(item => {
            const id = sanitizePokemonId(item);
            if (id && (validDexIds.has(id) || firstDex.type === 'national' || !validDexIds.size)) {
              if (!set.has(id)) {
                set.add(id);
                totalImportedCount++;
              }
            }
          });
        } else {
          // v3.0 / v3.2 format: { dexId: [ids], dexId_shiny: [ids] }
          Object.keys(gData).forEach(rawDexId => {
            const isShinyKey = rawDexId.endsWith('_shiny');
            const dexId = isShinyKey ? rawDexId.slice(0, -6) : rawDexId;
            const dex = game.dexes.find(d => d.id === dexId);
            if (!dex) return;
            const sKey = isShinyKey ? `${dex.storageKey}_shiny` : dex.storageKey;
            const validDexIds = new Set(DEX_REGISTRY[dex.dexKey] || []);
            if (!pendingWrites.has(sKey)) {
              pendingWrites.set(sKey, new Set(JSON.parse(localStorage.getItem(sKey) || '[]')));
            }
            const set = pendingWrites.get(sKey);
            const incoming = Array.isArray(gData[rawDexId]) ? gData[rawDexId] : [];
            incoming.forEach(item => {
              const id = sanitizePokemonId(item);
              if (id && (validDexIds.has(id) || dex.type === 'national' || !validDexIds.size)) {
                if (!set.has(id)) {
                  set.add(id);
                  totalImportedCount++;
                }
              }
            });
          });
        }
      }
    });

    if (validGamesCount === 0) {
      return { success: false, message: 'El archivo no contiene ninguna edición de juego reconocida.' };
    }

    // Atomic application
    pendingWrites.forEach((set, storageKey) => {
      localStorage.setItem(storageKey, JSON.stringify(Array.from(set)));
    });

    return { success: true, count: totalImportedCount, mode: 'global' };
  }

  // Case 2: Single dex export (data.meta.dex_id, data.captured_pokemon, or array)
  let targetDex = null;
  let targetGame = GAME_CONFIGS ? GAME_CONFIGS[currentGameKey] : null;

  if (data.meta && data.meta.dex_id) {
    for (const [gKey, game] of Object.entries(GAME_CONFIGS || {})) {
      if (!game.dexes) continue;
      const found = game.dexes.find(d => d.id === data.meta.dex_id);
      if (found) {
        targetDex = found;
        targetGame = game;
        break;
      }
    }
  }

  if (!targetDex && targetGame && targetGame.dexes && targetGame.dexes.length > 0) {
    targetDex = targetGame.dexes[0];
  }

  if (targetDex) {
    const importMode = (data.meta && data.meta.mode === 'shiny') ? 'shiny' : (currentMode || 'normal');
    const targetKey = getStorageKey(targetDex, importMode);

    let incomingRaw = [];
    if (Array.isArray(data.captured_pokemon)) {
      incomingRaw = data.captured_pokemon;
    } else if (Array.isArray(data.captured_ids)) {
      incomingRaw = data.captured_ids;
    } else if (Array.isArray(data.captured)) {
      incomingRaw = data.captured;
    } else if (Array.isArray(data)) {
      incomingRaw = data;
    } else {
      return { success: false, message: 'No se encontraron listas de Pokémon capturados en el archivo.' };
    }

    const validDexIds = new Set(DEX_REGISTRY[targetDex.dexKey] || []);
    const existing = new Set(JSON.parse(localStorage.getItem(targetKey) || '[]'));
    let totalImported = 0;

    incomingRaw.forEach(item => {
      const id = sanitizePokemonId(item);
      if (id && (validDexIds.has(id) || targetDex.type === 'national' || !validDexIds.size)) {
        if (!existing.has(id)) {
          existing.add(id);
          totalImported++;
        }
      }
    });

    localStorage.setItem(targetKey, JSON.stringify(Array.from(existing)));
    return { success: true, count: totalImported, mode: 'single', gameName: targetDex.name };
  }

  return { success: false, message: 'No se pudo identificar la edición ni las capturas en el archivo JSON.' };
}

export async function loadLocalDatabase(GAME_CONFIGS) {
  if (typeof fetch === 'undefined' || !isStorageAvailable()) return false;
  runLegacyMigrations();
  try {
    const res = await fetch('./pokedex_db.json');
    if (!res.ok) return false;
    const data = await res.json();
    if (!data || typeof data !== 'object') return false;

    const rawGames = data.games || data.games_data;
    if (rawGames && typeof rawGames === 'object') {
      let importedCount = 0;
      Object.keys(rawGames).forEach(rawGKey => {
        const gKey = LEGACY_GAME_KEY_MAP[rawGKey] || rawGKey;
        const game = GAME_CONFIGS ? GAME_CONFIGS[gKey] : null;
        if (!game || !game.dexes || game.dexes.length === 0) return;

        const gData = rawGames[rawGKey];

        if (Array.isArray(gData)) {
          const firstDex = game.dexes[0];
          const existing = new Set(JSON.parse(localStorage.getItem(firstDex.storageKey) || '[]'));
          let changed = false;
          gData.forEach(val => {
            const num = Number(val);
            if (Number.isInteger(num) && num >= 1 && num <= 1025 && !existing.has(num)) {
              existing.add(num);
              importedCount++;
              changed = true;
            }
          });
          if (changed) localStorage.setItem(firstDex.storageKey, JSON.stringify(Array.from(existing)));
        } else if (gData && typeof gData === 'object') {
          if (Array.isArray(gData.captured_ids)) {
            const firstDex = game.dexes[0];
            const existing = new Set(JSON.parse(localStorage.getItem(firstDex.storageKey) || '[]'));
            let changed = false;
            gData.captured_ids.forEach(val => {
              const num = Number(val);
              if (Number.isInteger(num) && num >= 1 && num <= 1025 && !existing.has(num)) {
                existing.add(num);
                importedCount++;
                changed = true;
              }
            });
            if (changed) localStorage.setItem(firstDex.storageKey, JSON.stringify(Array.from(existing)));
          } else {
            Object.keys(gData).forEach(dexId => {
              const dex = game.dexes.find(d => d.id === dexId);
              if (!dex) return;
              const incoming = Array.isArray(gData[dexId]) ? gData[dexId] : [];
              const existing = new Set(JSON.parse(localStorage.getItem(dex.storageKey) || '[]'));
              let changed = false;
              incoming.forEach(val => {
                const num = Number(val);
                if (Number.isInteger(num) && num >= 1 && num <= 1025 && !existing.has(num)) {
                  existing.add(num);
                  importedCount++;
                  changed = true;
                }
              });
              if (changed) localStorage.setItem(dex.storageKey, JSON.stringify(Array.from(existing)));
            });
          }
        }
      });
      return importedCount;
    }
  } catch (err) {
    console.warn('pokedex_db.json pre-load not available or failed:', err);
  }
  return false;
}

// Kept for backward compatibility with share service
export function loadDexMode() { return 'regional'; }
export function saveDexMode() {}

