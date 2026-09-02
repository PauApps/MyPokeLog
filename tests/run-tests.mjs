/**
 * Automated Integrity and Robustness Test Suite for MyPokeLog
 * Validates architecture v3.0 contracts, data integrity, storage, sharing, and i18n.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// 1. Setup global mocks for Node environment
const storageMap = new Map();
globalThis.localStorage = {
  getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
  setItem: (k, v) => { storageMap.set(k, String(v)); },
  removeItem: (k) => { storageMap.delete(k); },
  clear: () => { storageMap.clear(); },
  get length() { return storageMap.size; },
  key: (i) => Array.from(storageMap.keys())[i] || null
};

let testsPassed = 0;
let testsFailed = 0;

function assert(condition, message) {
  if (!condition) {
    console.error('FAIL: ' + message);
    testsFailed++;
    throw new Error(message);
  } else {
    testsPassed++;
  }
}

async function runAllTests() {
  console.log('--- Running MyPokeLog Integrity Test Suite ---');

  // Import application modules
  const { POKEMON_DATA, POKEMON_BY_ID, getPokemonById } = await import('../src/data/pokemonData.js');
  const { GAME_CONFIGS, GEN_ERA_MAPPING, getLocalizedGameName } = await import('../src/data/gameConfigs.js');
  const { DEX_REGISTRY } = await import('../src/data/dexRegistry.js');
  const { resolvePokemonForm } = await import('../src/services/pokemonFormService.js');
  const { encodeShareState, decodeShareState, generateShareUrl } = await import('../src/services/shareService.js');
  const {
    saveSelectedGame, loadSelectedGame,
    saveSelectedDex, loadSelectedDex,
    loadSelectedMode, saveSelectedMode, getStorageKey,
    saveCaughtSet, loadCaughtSet,
    syncGameDexes, togglePokemonInGame,
    generateExportJSON, generateGlobalJSON,
    importJSONData, runLegacyMigrations,
    calculateGlobalProgress
  } = await import('../src/services/storageService.js');
  const es = (await import('../src/i18n/locales/es.js')).default;
  const en = (await import('../src/i18n/locales/en.js')).default;
  const de = (await import('../src/i18n/locales/de.js')).default;
  const fr = (await import('../src/i18n/locales/fr.js')).default;
  const it = (await import('../src/i18n/locales/it.js')).default;

  // ========================================================
  // Test 1: POKEMON_DATA & POKEMON_BY_ID
  // ========================================================
  console.log('[1/7] Testing Pokemon Data & ID Index...');
  assert(Array.isArray(POKEMON_DATA), 'POKEMON_DATA should be an array');
  assert(POKEMON_DATA.length === 1025, 'POKEMON_DATA must contain exactly 1025 Pokemon');
  assert(POKEMON_BY_ID instanceof Map, 'POKEMON_BY_ID must be a Map');
  assert(POKEMON_BY_ID.size === 1025, 'POKEMON_BY_ID must index all 1025 Pokemon');
  
  const pikachu = getPokemonById(25);
  assert(pikachu && pikachu.name === 'Pikachu', 'getPokemonById(25) should return Pikachu');
  assert(pikachu.type1 === 'Electric' && pikachu.type2 === null, 'Pikachu types must be Electric/null');

  const pecharunt = getPokemonById(1025);
  assert(pecharunt && pecharunt.name === 'Pecharunt', 'getPokemonById(1025) should return Pecharunt');
  assert(pecharunt.type1 === 'Poison' && pecharunt.type2 === 'Ghost', 'Pecharunt types must be Poison/Ghost');

  assert(getPokemonById(0) === null, 'getPokemonById(0) must return null');
  assert(getPokemonById(1026) === null, 'getPokemonById(1026) must return null');
  assert(getPokemonById(-5) === null, 'getPokemonById(-5) must return null');

  // Verify sequential ID correctness
  POKEMON_DATA.forEach((p, idx) => {
    assert(p.id === idx + 1, 'Pokemon ID ' + p.id + ' must match index ' + (idx + 1));
    assert(typeof p.name === 'string' && p.name.length > 0, 'Pokemon ' + p.id + ' must have a valid name');
    assert(typeof p.type1 === 'string' && p.type1.length > 0, 'Pokemon ' + p.id + ' must have a valid type1');
  });

  // ========================================================
  // Test 2: GAME_CONFIGS & DEX_REGISTRY Integrity
  // ========================================================
  console.log('[2/7] Testing Game Configs & Dex Registry...');
  const gameKeys = Object.keys(GAME_CONFIGS);
  assert(gameKeys.length >= 20, 'GAME_CONFIGS must define at least 20 games');

  const allDexIds = new Set();
  const allStorageKeys = new Set();

  gameKeys.forEach(gKey => {
    const game = GAME_CONFIGS[gKey];
    assert(game.key === gKey, 'Game key mismatch for ' + gKey);
    assert(typeof game.name === 'string' && game.name.length > 0, 'Game ' + gKey + ' must have a valid name getter');
    assert(typeof game.regionalDexName === 'string' && game.regionalDexName.length > 0, 'Game ' + gKey + ' must have a regionalDexName getter');
    assert(Array.isArray(game.versions), 'Game ' + gKey + ' must have a versions array for PokeAPI');
    assert(Array.isArray(game.dexes) && game.dexes.length >= 1, 'Game ' + gKey + ' must define at least one Dex');

    game.dexes.forEach(dex => {
      assert(typeof dex.id === 'string' && dex.id.length > 0, 'Dex ID in ' + gKey + ' must be non-empty');
      assert(!allDexIds.has(dex.id), 'Dex ID ' + dex.id + ' must be unique across all games');
      allDexIds.add(dex.id);

      assert(typeof dex.storageKey === 'string' && dex.storageKey.startsWith('dex_'), 'StorageKey ' + dex.storageKey + ' must start with dex_');
      assert(!allStorageKeys.has(dex.storageKey), 'StorageKey ' + dex.storageKey + ' must be globally unique');
      allStorageKeys.add(dex.storageKey);

      assert(dex.type === 'regional' || dex.type === 'national', 'Dex type must be regional or national');
      assert(Array.isArray(DEX_REGISTRY[dex.dexKey]), 'DEX_REGISTRY must contain entry for dexKey: ' + dex.dexKey);

      const dexList = DEX_REGISTRY[dex.dexKey];
      assert(dexList.length > 0, 'Dex list for ' + dex.dexKey + ' must not be empty');
      
      const seenDexIds = new Set();
      dexList.forEach(id => {
        assert(Number.isInteger(id) && id >= 1 && id <= 1025, 'Invalid Pokemon ID ' + id + ' in dexKey ' + dex.dexKey);
        assert(!seenDexIds.has(id), 'Duplicate Pokemon ID ' + id + ' in dexKey ' + dex.dexKey);
        seenDexIds.add(id);
      });
    });
  });

  // ========================================================
  // Test 3: Pokemon Form Resolution Service
  // ========================================================
  console.log('[3/7] Testing Pokemon Form Service...');
  // Alolan forms in Gen 7 vs Gen 1
  const vulpixAlola = resolvePokemonForm(37, 'gen7_alola_original');
  assert(vulpixAlola.hasForm === true && vulpixAlola.formKey === 'alola' && vulpixAlola.spriteId === 10103, 'Vulpix in Gen 7 should resolve to Alolan form (10103)');
  const vulpixKanto = resolvePokemonForm(37, 'gen1_rby');
  assert(vulpixKanto.hasForm === false && vulpixKanto.spriteId === 37, 'Vulpix in Gen 1 should resolve to standard 37');

  // Galarian forms in Gen 8
  const meowthGalar = resolvePokemonForm(52, 'gen8_galar');
  assert(meowthGalar.hasForm === true && meowthGalar.formKey === 'galar' && meowthGalar.spriteId === 10161, 'Meowth in Gen 8 should resolve to Galarian form (10161)');
  const zigGalar = resolvePokemonForm(263, 'gen8_galar');
  assert(zigGalar.hasForm === true && zigGalar.formKey === 'galar' && zigGalar.spriteId === 10174, 'Zigzagoon in Gen 8 should resolve to Galarian form (10174)');

  // Hisuian forms in Hisui
  const voltorbHisui = resolvePokemonForm(100, 'special_hisui');
  assert(voltorbHisui.hasForm === true && voltorbHisui.formKey === 'hisui' && voltorbHisui.spriteId === 10231, 'Voltorb in Hisui should resolve to Hisuian form (10231)');

  // Paldean forms in Gen 9
  const wooperPaldea = resolvePokemonForm(194, 'gen9_paldea');
  assert(wooperPaldea.hasForm === true && wooperPaldea.formKey === 'paldea' && wooperPaldea.spriteId === 10253, 'Wooper in Paldea should resolve to Paldean form (10253)');

  // Legends Z-A Luminalia
  const furfrouZA = resolvePokemonForm(676, 'special_legends_za');
  assert(furfrouZA.hasForm === false && furfrouZA.spriteId === 676, 'Furfrou in Z-A should resolve to 676');

  // New Pokemon Snap (Vulpix has Alolan form)
  const vulpixSnap = resolvePokemonForm(37, 'special_new_snap');
  assert(vulpixSnap.hasForm === true && vulpixSnap.formKey === 'alola' && vulpixSnap.spriteId === 10103, 'Vulpix in Snap should resolve to Alolan form');

  // ========================================================
  // Test 4: Share Service (BitSet Encode / Decode / Legacy)
  // ========================================================
  console.log('[4/7] Testing Share Service & BitSet Codec...');
  const testGameKey = 'gen1_leafgreen';
  const testDex = GAME_CONFIGS[testGameKey].dexes[0];
  const testList = DEX_REGISTRY[testDex.dexKey].map((id, idx) => ({ displayId: String(idx + 1), nationalNum: id }));
  const testCaught = new Set([1, 4, 7, 25, 150, 151]);

  const encoded = encodeShareState(testGameKey, testDex.id, testList, testCaught);
  assert(encoded.startsWith('gen1_leafgreen:gen1_frlg_kanto:'), 'Encoded string must match gameKey:dexId:base64 format');

  const decoded = decodeShareState(encoded, GAME_CONFIGS);
  assert(decoded !== null, 'Decoded share state must not be null');
  assert(decoded.gameKey === testGameKey, 'Decoded gameKey must match');
  assert(decoded.dexId === testDex.id, 'Decoded dexId must match');
  assert(decoded.caughtSet.size === testCaught.size, 'Decoded caughtSet size must match');
  testCaught.forEach(id => {
    assert(decoded.caughtSet.has(id), 'Decoded caughtSet must contain id ' + id);
  });

  // Legacy format support: gameKey:regional:b64
  const encodedParts = encoded.split(':');
  const b64Payload = encodedParts[encodedParts.length - 1];
  const legacyRegional = `${testGameKey}:regional:${b64Payload}`;
  const decodedLegacyReg = decodeShareState(legacyRegional, GAME_CONFIGS);
  assert(decodedLegacyReg !== null, 'Legacy regional decoding must succeed');
  assert(decodedLegacyReg.isLegacy === true, 'Legacy flag must be true');
  assert(decodedLegacyReg.dexId === testDex.id, 'Legacy regional must map to first dex');
  assert(decodedLegacyReg.caughtSet.has(25), 'Legacy decoded set must contain Pikachu (25)');

  // Legacy national format: gameKey:national:b64
  const natDex = GAME_CONFIGS[testGameKey].dexes.find(d => d.type === 'national');
  const natList = DEX_REGISTRY[natDex.dexKey].map(id => ({ nationalNum: id }));
  const natCaught = new Set([1, 152, 252]);
  const natEncoded = encodeShareState(testGameKey, natDex.id, natList, natCaught);
  const natEncodedParts = natEncoded.split(':');
  const natB64Payload = natEncodedParts[natEncodedParts.length - 1];
  const legacyNational = `${testGameKey}:national:${natB64Payload}`;
  const decodedLegacyNat = decodeShareState(legacyNational, GAME_CONFIGS);
  assert(decodedLegacyNat !== null, 'Legacy national decoding must succeed');
  assert(decodedLegacyNat.dexId === natDex.id, 'Legacy national must map to national dex');
  assert(decodedLegacyNat.caughtSet.has(252), 'Legacy national decoded set must contain Treecko (252)');

  // Rejection of invalid inputs (no silent fallbacks)
  assert(decodeShareState('invalid_game:dex:AAA', GAME_CONFIGS) === null, 'Unknown game must return null');
  assert(decodeShareState('gen1_rby:non_existent_dex_123:AAA', GAME_CONFIGS) === null, 'Unknown dexId must return null without silent fallback');
  assert(decodeShareState('gen1_rby:gen1_rby_kanto:???invalid_b64???', GAME_CONFIGS) === null, 'Corrupted base64 payload must return null');
  assert(decodeShareState('', GAME_CONFIGS) === null, 'Empty string must return null');
  assert(decodeShareState(null, GAME_CONFIGS) === null, 'Null must return null');

  // ========================================================
  // Test 5: Storage Service CRUD & Synchronization
  // ========================================================
  console.log('[5/7] Testing Storage Service & State Sync...');
  storageMap.clear();

  // Selected game & dex
  saveSelectedGame('gen9_paldea');
  assert(loadSelectedGame() === 'gen9_paldea', 'loadSelectedGame should return saved game');

  const svGame = GAME_CONFIGS['gen9_paldea'];
  const svDex = svGame.dexes[0];
  saveSelectedDex('gen9_paldea', svDex.id);
  assert(loadSelectedDex('gen9_paldea') === svDex.id, 'loadSelectedDex should return saved dex');

  // Caught set CRUD
  const svCaught = new Set([906, 909, 912, 1007, 1008]);
  saveCaughtSet(svDex, svCaught);
  const reloadedSet = loadCaughtSet(svDex);
  assert(reloadedSet.size === 5, 'loadCaughtSet should return 5 caught pokemon');
  assert(reloadedSet.has(1007) && reloadedSet.has(1008), 'reloaded set must contain Koraidon and Miraidon');

  // Multi-dex synchronization (FRLG Kanto <-> National)
  storageMap.clear();
  const frlgGame = GAME_CONFIGS['gen1_leafgreen'];
  const frlgKanto = frlgGame.dexes[0];
  const frlgNat = frlgGame.dexes[1];

  saveCaughtSet(frlgKanto, new Set([1, 4, 7]));
  saveCaughtSet(frlgNat, new Set([1, 25, 152]));

  // Sync game dexes
  syncGameDexes(frlgGame);
  const syncedKanto = loadCaughtSet(frlgKanto);
  const syncedNat = loadCaughtSet(frlgNat);

  // Kanto dex should now have 1, 4, 7, 25 (152 is Johto, not in Kanto dex)
  assert(syncedKanto.has(1) && syncedKanto.has(4) && syncedKanto.has(7) && syncedKanto.has(25), 'Synced Kanto must include Pikachu (25)');
  assert(!syncedKanto.has(152), 'Synced Kanto must NOT include Chikorita (152)');

  // National dex should have 1, 4, 7, 25, 152
  assert(syncedNat.has(1) && syncedNat.has(4) && syncedNat.has(7) && syncedNat.has(25) && syncedNat.has(152), 'Synced National must include all shared catches');

  // Toggle in game helper
  togglePokemonInGame(frlgGame, 150, true);
  assert(loadCaughtSet(frlgKanto).has(150), 'Mewtwo should be caught in Kanto dex');
  assert(loadCaughtSet(frlgNat).has(150), 'Mewtwo should be caught in National dex');

  togglePokemonInGame(frlgGame, 150, false);
  assert(!loadCaughtSet(frlgKanto).has(150), 'Mewtwo should be released in Kanto dex');
  assert(!loadCaughtSet(frlgNat).has(150), 'Mewtwo should be released in National dex');

  // ========================================================
  // Test 6: Import / Export & Legacy Migrations
  // ========================================================
  console.log('[6/7] Testing Import/Export Validation & Migrations...');
  storageMap.clear();

  // Generate Single Dex Export JSON (4 parameters)
  const singleDexExport = generateExportJSON(svGame, svDex, DEX_REGISTRY[svDex.dexKey], new Set([906, 1007]));
  assert(singleDexExport.meta && singleDexExport.meta.dex_id === svDex.id, 'Single dex export must have matching dex_id');
  assert(Array.isArray(singleDexExport.captured_pokemon) && singleDexExport.captured_pokemon.length === 2, 'Captured count must be 2');
  assert(singleDexExport.captured_pokemon[0].name === 'Sprigatito', 'First captured pokemon name should be Sprigatito');

  // Generate Global JSON
  saveCaughtSet(svDex, new Set([906, 1007]));
  const globalBackup = generateGlobalJSON(GAME_CONFIGS);
  assert(globalBackup.meta.app.includes('MyPokeLog'), 'Global backup meta app should be MyPokeLog');
  assert(globalBackup.games && globalBackup.games.gen9_paldea, 'Global backup must contain gen9_paldea');
  assert(Array.isArray(globalBackup.games.gen9_paldea[svDex.id]), 'Global backup must contain dex array');
  assert(globalBackup.games.gen9_paldea[svDex.id].includes(1007), 'Global backup must contain Miraidon/Koraidon');

  // Test Atomic Import with Valid Data
  storageMap.clear();
  const importRes = importJSONData(globalBackup, GAME_CONFIGS, 'gen9_paldea');
  assert(importRes.success === true, 'Import of valid global backup must succeed');
  assert(importRes.mode === 'global', 'Import mode should be global');
  const importedSV = loadCaughtSet(svDex);
  assert(importedSV.has(1007) && importedSV.has(906), 'Imported data must persist in localStorage');

  // Test Atomic Import with Invalid Data (Should NOT mutate storage)
  const preSnapshot = storageMap.get(svDex.storageKey);
  const corruptedImport = importJSONData({ unknown_format: 123 }, GAME_CONFIGS, 'gen9_paldea');
  assert(corruptedImport.success === false, 'Corrupted data import must fail');
  assert(storageMap.get(svDex.storageKey) === preSnapshot, 'Failed import must not mutate storage');

  // Test Legacy Format Import (v2 games_data: { [gameKey]: { captured_ids: [...] } })
  const legacyBackupData = {
    games_data: {
      gen1_leafgreen: {
        captured_ids: [1, 2, 3, 25]
      }
    }
  };
  const legacyImportRes = importJSONData(legacyBackupData, GAME_CONFIGS, 'gen1_leafgreen');
  assert(legacyImportRes.success === true, 'Legacy format import must succeed');
  const frlgImported = loadCaughtSet(frlgKanto);
  assert(frlgImported.has(25) && frlgImported.has(1), 'Legacy IDs must be imported into first dex');

  // Test Legacy LocalStorage Migrations (pokedex_state migration)
  storageMap.clear();
  storageMap.set('pokedex_state', JSON.stringify({
    captured: [25, 133],
    current_game: 'gen1_leafgreen'
  }));
  runLegacyMigrations();
  assert(loadSelectedGame() === 'gen1_leafgreen', 'Legacy migration must restore selected game');
  assert(loadCaughtSet(frlgKanto).has(25) && loadCaughtSet(frlgKanto).has(133), 'Legacy migration must migrate captured IDs');

  // ========================================================
  // Test 7: i18n Dictionary Parity & Placeholders
  // ========================================================
  console.log('[7/8] Testing i18n Dictionaries & Placeholder Consistency...');
  
  function getNestedKeys(obj, prefix = '') {
    let keys = [];
    for (const k in obj) {
      const fullKey = prefix ? (prefix + '.' + k) : k;
      if (typeof obj[k] === 'object' && obj[k] !== null && !Array.isArray(obj[k])) {
        keys = keys.concat(getNestedKeys(obj[k], fullKey));
      } else {
        keys.push(fullKey);
      }
    }
    return keys;
  }

  function getPlaceholders(str) {
    if (typeof str !== 'string') return [];
    const matches = str.match(/\{[a-zA-Z0-9_]+\}/g);
    return matches ? matches.sort() : [];
  }

  function getValueByPath(obj, path) {
    return path.split('.').reduce((acc, part) => (acc ? acc[part] : undefined), obj);
  }

  const esKeys = getNestedKeys(es);
  const locales = [
    { code: 'en', dict: en },
    { code: 'de', dict: de },
    { code: 'fr', dict: fr },
    { code: 'it', dict: it }
  ];

  locales.forEach(({ code, dict }) => {
    const locKeys = getNestedKeys(dict);
    const missingInLoc = esKeys.filter(k => !locKeys.includes(k));
    const missingInEs = locKeys.filter(k => !esKeys.includes(k));

    assert(missingInLoc.length === 0, `Keys missing in ${code.toUpperCase()} dictionary: ` + missingInLoc.join(', '));
    assert(missingInEs.length === 0, `Keys in ${code.toUpperCase()} missing in ES dictionary: ` + missingInEs.join(', '));

    esKeys.forEach(k => {
      const valEs = getValueByPath(es, k);
      const valLoc = getValueByPath(dict, k);
      if (typeof valEs === 'string' && typeof valLoc === 'string') {
        const phEs = getPlaceholders(valEs).join(',');
        const phLoc = getPlaceholders(valLoc).join(',');
        assert(phEs === phLoc, `Placeholder mismatch for key ${k}: ES(${phEs}) vs ${code.toUpperCase()}(${phLoc})`);
      }
    });
  });

  // ========================================================
  // Test 8: Independent Shiny Progress System
  // ========================================================
  console.log('[8/8] Testing Independent Shiny Progress System...');
  storageMap.clear();

  // Mode Persistence
  assert(loadSelectedMode() === 'normal', 'Default collection mode must be normal');
  saveSelectedMode('shiny');
  assert(loadSelectedMode() === 'shiny', 'saveSelectedMode(shiny) must persist shiny mode');
  saveSelectedMode('normal');
  assert(loadSelectedMode() === 'normal', 'saveSelectedMode(normal) must persist normal mode');

  // Storage Key Helper
  const sampleDex = GAME_CONFIGS['gen9_paldea'].dexes[0];
  assert(getStorageKey(sampleDex, 'normal') === sampleDex.storageKey, 'Normal storage key must equal dexConfig.storageKey');
  assert(getStorageKey(sampleDex, 'shiny') === `${sampleDex.storageKey}_shiny`, 'Shiny storage key must have _shiny suffix');

  // Storage Isolation: Normal caught != Shiny caught
  storageMap.clear();
  const normalSet = new Set([1, 4, 7, 25]);
  const shinySet = new Set([25, 150]);

  saveCaughtSet(sampleDex, normalSet, 'normal');
  saveCaughtSet(sampleDex, shinySet, 'shiny');

  const loadedNormal = loadCaughtSet(sampleDex, 'normal');
  const loadedShiny = loadCaughtSet(sampleDex, 'shiny');

  assert(loadedNormal.size === 4, 'Normal caught set size must be 4');
  assert(loadedShiny.size === 2, 'Shiny caught set size must be 2');

  assert(loadedNormal.has(1) && loadedNormal.has(4) && loadedNormal.has(7) && loadedNormal.has(25), 'Normal set must contain 1, 4, 7, 25');
  assert(!loadedNormal.has(150), 'Normal set must NOT contain 150 (Mewtwo)');

  assert(loadedShiny.has(25) && loadedShiny.has(150), 'Shiny set must contain 25 and 150');
  assert(!loadedShiny.has(1) && !loadedShiny.has(4), 'Shiny set must NOT contain Bulbasaur or Charmander');

  // Toggle in game in Shiny Mode
  togglePokemonInGame(GAME_CONFIGS['gen9_paldea'], 906, true, 'shiny');
  const updatedShiny = loadCaughtSet(sampleDex, 'shiny');
  const updatedNormal = loadCaughtSet(sampleDex, 'normal');

  assert(updatedShiny.has(906), 'Sprigatito (906) must be caught in Shiny mode');
  assert(!updatedNormal.has(906), 'Sprigatito (906) must NOT be caught in Normal mode');

  // Multi-Dex Sync per Mode (FRLG Kanto <-> National in Shiny mode)
  const frlgGameTest8 = GAME_CONFIGS['gen1_leafgreen'];
  const frlgKantoTest8 = frlgGameTest8.dexes[0];
  const frlgNatTest8 = frlgGameTest8.dexes[1];

  saveCaughtSet(frlgNatTest8, new Set([25, 150]), 'shiny');
  syncGameDexes(frlgGameTest8, 'shiny');

  const syncedKantoShiny = loadCaughtSet(frlgKantoTest8, 'shiny');
  assert(syncedKantoShiny.has(25) && syncedKantoShiny.has(150), 'Pikachu (25) and Mewtwo (150) must sync across dexes in Shiny mode');
  assert(!loadCaughtSet(frlgKantoTest8, 'normal').has(25), 'Shiny multi-dex sync must not mutate Normal mode progress');

  // Mode-Aware Share Encoding & Decoding
  const fullActiveList = DEX_REGISTRY[sampleDex.dexKey].map(id => ({ nationalNum: id }));
  const shareNormal = encodeShareState('gen9_paldea', sampleDex.id, fullActiveList, new Set([25]), 'normal');
  const shareShiny = encodeShareState('gen9_paldea', sampleDex.id, fullActiveList, new Set([25]), 'shiny');

  assert(shareNormal.includes(':normal:'), 'Share normal code must contain :normal:');
  assert(shareShiny.includes(':shiny:'), 'Share shiny code must contain :shiny:');

  const decodedNormal = decodeShareState(shareNormal, GAME_CONFIGS);
  const decodedShiny = decodeShareState(shareShiny, GAME_CONFIGS);

  assert(decodedNormal.mode === 'normal', 'Decoded normal share state mode must be normal');
  assert(decodedShiny.mode === 'shiny', 'Decoded shiny share state mode must be shiny');
  assert(decodedNormal.caughtSet.has(25) && decodedShiny.caughtSet.has(25), 'Both decoded share states must contain Pikachu');

  // Dual-Mode Global JSON Backup & Import
  storageMap.clear();
  saveCaughtSet(sampleDex, new Set([25, 909]), 'normal');
  saveCaughtSet(sampleDex, new Set([25, 906]), 'shiny');

  const dualBackup = generateGlobalJSON(GAME_CONFIGS);
  assert(dualBackup.games.gen9_paldea[sampleDex.id].includes(25), 'Global backup must contain normal dex array');
  assert(dualBackup.games.gen9_paldea[`${sampleDex.id}_shiny`].includes(906), 'Global backup must contain shiny dex array');

  storageMap.clear();
  const dualImportRes = importJSONData(dualBackup, GAME_CONFIGS, 'gen9_paldea');
  assert(dualImportRes.success === true, 'Atomic import of dual-mode backup must succeed');

  const reloadedNormalImport = loadCaughtSet(sampleDex, 'normal');
  const reloadedShinyImport = loadCaughtSet(sampleDex, 'shiny');

  assert(reloadedNormalImport.has(25) && reloadedNormalImport.has(909), 'Imported Normal progress must be restored');
  assert(reloadedShinyImport.has(25) && reloadedShinyImport.has(906), 'Imported Shiny progress must be restored');

  // ========================================================
  // Test 9: Cloud Sync Engine & LWW Reconciliation Algorithm
  // ========================================================
  console.log('[9/9] Testing Cloud Sync Engine & LWW Reconciliation...');
  const { mergeCaughtMaps, loadLocalCaughtMap, saveLocalCaughtMap } = await import('../src/services/syncService.js');

  // LWW Merge Test 1: Non-overlapping catches on Device A & Device B
  const mapA_1 = { "25": { caught: true, updatedAt: 100 } };
  const mapB_1 = { "906": { caught: true, updatedAt: 200 } };
  const merged_1 = mergeCaughtMaps(mapA_1, mapB_1);

  assert(merged_1["25"] && merged_1["25"].caught === true, 'LWW merge must retain Device A Pikachu catch');
  assert(merged_1["906"] && merged_1["906"].caught === true, 'LWW merge must retain Device B Sprigatito catch');

  // LWW Merge Test 2: Catch on Device A, Release on Device B with newer timestamp
  const mapA_2 = { "25": { caught: true, updatedAt: 100 } };
  const mapB_2 = { "25": { caught: false, updatedAt: 200 } };
  const merged_2 = mergeCaughtMaps(mapA_2, mapB_2);

  assert(merged_2["25"] && merged_2["25"].caught === false, 'Newer timestamp (Release) must win over older Catch');

  // LWW Merge Test 3: Release on Device A, Catch on Device B with newer timestamp
  const mapA_3 = { "25": { caught: false, updatedAt: 100 } };
  const mapB_3 = { "25": { caught: true, updatedAt: 200 } };
  const merged_3 = mergeCaughtMaps(mapA_3, mapB_3);

  assert(merged_3["25"] && merged_3["25"].caught === true, 'Newer timestamp (Catch) must win over older Release');

  // LWW Merge Test 4: Equal timestamps tie-breaker (conservative catch preservation)
  const mapA_4 = { "25": { caught: true, updatedAt: 100 } };
  const mapB_4 = { "25": { caught: false, updatedAt: 100 } };
  const merged_4 = mergeCaughtMaps(mapA_4, mapB_4);

  assert(merged_4["25"] && merged_4["25"].caught === true, 'Equal timestamp tie-breaker must preserve catch');

  // Local Caught Map CRUD & Storage Key Integration
  storageMap.clear();
  const sampleDexSync = GAME_CONFIGS['gen9_paldea'].dexes[0];
  const testMap = {
    "25": { caught: true, updatedAt: 1000 },
    "909": { caught: true, updatedAt: 1005 },
    "1007": { caught: false, updatedAt: 1010 }
  };

  saveLocalCaughtMap('gen9_paldea', sampleDexSync.id, 'normal', sampleDexSync, testMap);
  const loadedMap = loadLocalCaughtMap('gen9_paldea', sampleDexSync.id, 'normal', sampleDexSync);

  assert(loadedMap["25"] && loadedMap["25"].caught === true, 'Loaded map must retain Pikachu catch');
  assert(loadedMap["909"] && loadedMap["909"].caught === true, 'Loaded map must retain Fuecoco catch');
  assert(loadedMap["1007"] && loadedMap["1007"].caught === false, 'Loaded map must retain Koraidon release');

  const loadedSet = loadCaughtSet(sampleDexSync, 'normal');
  assert(loadedSet.has(25) && loadedSet.has(909) && !loadedSet.has(1007), 'saveLocalCaughtMap must sync with loadCaughtSet');

  // ========================================================
  // Test 10: Absolute Identity Isolation (Guest vs Account A vs Account B)
  // ========================================================
  console.log('[10/10] Testing Absolute Identity Isolation & Lifecycle...');
  const { setIdentityScope, getIdentityScope } = await import('../src/services/storageService.js');
  const { HISTORICAL_T0 } = await import('../src/services/syncService.js');

  storageMap.clear();

  // 1. Guest scope data setup
  setIdentityScope('guest');
  saveCaughtSet(sampleDexSync, new Set([25, 909]), 'normal');
  assert(loadCaughtSet(sampleDexSync, 'normal').has(25), 'Guest set must contain Pikachu');

  // 2. Guest -> Account A transition
  setIdentityScope('u_account_A');
  saveCaughtSet(sampleDexSync, new Set([25, 1007]), 'normal');

  const mapAccA = loadCaughtSet(sampleDexSync, 'normal');
  assert(mapAccA.has(25) && mapAccA.has(1007) && !mapAccA.has(909), 'Account A must contain Pikachu & Koraidon, but NOT Fuecoco');

  // 3. Account A -> Logout -> Guest
  setIdentityScope('guest');
  const mapGuestReload = loadCaughtSet(sampleDexSync, 'normal');
  assert(mapGuestReload.has(25) && mapGuestReload.has(909) && !mapGuestReload.has(1007), 'Guest set must remain intact after Account A logout');

  // 4. Guest -> Account B transition
  setIdentityScope('u_account_B');
  saveCaughtSet(sampleDexSync, new Set([906]), 'normal');

  const mapAccB = loadCaughtSet(sampleDexSync, 'normal');
  assert(mapAccB.has(906) && !mapAccB.has(25) && !mapAccB.has(1007), 'Account B must be 100% isolated from Account A and Guest');

  // 5. Account B -> Logout -> Account A
  setIdentityScope('u_account_A');
  const mapAccAReload = loadCaughtSet(sampleDexSync, 'normal');
  assert(mapAccAReload.has(25) && mapAccAReload.has(1007) && !mapAccAReload.has(906), 'Account A progress must be 100% restored upon switching back');

  // Cleanup identity scope back to guest
  setIdentityScope('guest');

  // ========================================================
  // Test 11: SEO Canonical, Sitemap, Hreflang & Internal Linking
  // ========================================================
  console.log('[11/11] Testing SEO Canonical, Sitemap, Hreflang & Internal Linking...');
  const { LANDINGS_DATA } = await import('../src/data/landingsData.js');

  // A, B, C, D, E: Landings verification
  for (const landing of LANDINGS_DATA) {
    const landingHtmlPath = path.join(rootDir, landing.slug, 'index.html');
    assert(fs.existsSync(landingHtmlPath), `Landing HTML file must exist for: ${landing.slug}`);
    const content = fs.readFileSync(landingHtmlPath, 'utf-8');
    const expectedCanonical = `https://mypokelog.app/${landing.slug}/`;

    // A: Canonical
    assert(
      content.includes(`<link rel="canonical" href="${expectedCanonical}">`),
      `Canonical for ${landing.slug} must end with / and match ${expectedCanonical}`
    );
    assert(
      !content.includes(`https://mypokelog.app/${landing.slug}"`),
      `No canonical or URL without trailing slash for ${landing.slug}`
    );
    assert(
      !content.includes('https://mypokelog.app//'),
      `No double slashes in URLs for ${landing.slug}`
    );

    // B: Open Graph
    assert(
      content.includes(`<meta property="og:url" content="${expectedCanonical}">`),
      `og:url for ${landing.slug} must end with /`
    );

    // C: Twitter
    assert(
      content.includes(`<meta property="twitter:url" content="${expectedCanonical}">`),
      `twitter:url for ${landing.slug} must end with /`
    );

    // D: Schema.org
    assert(
      content.includes(`"url": "${expectedCanonical}"`),
      `Schema.org JSON-LD url for ${landing.slug} must end with /`
    );

    // E: Hreflang
    assert(
      content.includes(`<link rel="alternate" hreflang="en" href="${expectedCanonical}" />`),
      `hreflang="en" for ${landing.slug} must end with /`
    );
    assert(
      content.includes(`<link rel="alternate" hreflang="x-default" href="${expectedCanonical}" />`),
      `hreflang="x-default" for ${landing.slug} must end with /`
    );
    assert(!content.includes('hreflang="es"'), `Landing ${landing.slug} must not declare nonexistent Spanish hreflang`);
  }

  // F, G, H: Sitemap verification
  const sitemapPath = path.join(rootDir, 'sitemap.xml');
  assert(fs.existsSync(sitemapPath), 'sitemap.xml must exist');
  const sitemapContent = fs.readFileSync(sitemapPath, 'utf-8');
  assert(!sitemapContent.includes('/index.html'), 'sitemap.xml must not contain /index.html');
  assert(!sitemapContent.includes('https://mypokelog.app//'), 'sitemap.xml must not contain double slashes');

  const locMatches = [...sitemapContent.matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
  assert(locMatches.includes('https://mypokelog.app/'), 'sitemap.xml must contain Home URL https://mypokelog.app/');
  for (const landing of LANDINGS_DATA) {
    const expectedLandingUrl = `https://mypokelog.app/${landing.slug}/`;
    assert(locMatches.includes(expectedLandingUrl), `sitemap.xml must contain ${expectedLandingUrl}`);
    assert(!locMatches.includes(`https://mypokelog.app/${landing.slug}`), `sitemap.xml must NOT contain URL without trailing slash: ${landing.slug}`);
  }
  const uniqueUrls = new Set(locMatches);
  assert(uniqueUrls.size === locMatches.length, 'sitemap.xml must have no duplicate URLs');

  // I: Home Internal Linking
  const indexHtmlPath = path.join(rootDir, 'index.html');
  assert(fs.existsSync(indexHtmlPath), 'index.html must exist');
  const indexContent = fs.readFileSync(indexHtmlPath, 'utf-8');

  assert(indexContent.includes('href="./pokedex-tracker/"'), 'Home must contain direct HTML link to ./pokedex-tracker/');
  assert(indexContent.includes('href="./scarlet-violet-pokedex/"'), 'Home must contain direct HTML link to ./scarlet-violet-pokedex/');
  assert(indexContent.includes('href="./legends-z-a-pokedex/"'), 'Home must contain direct HTML link to ./legends-z-a-pokedex/');
  assert(indexContent.includes('href="./legends-arceus-pokedex/"'), 'Home must contain direct HTML link to ./legends-arceus-pokedex/');

  // J: Home Hreflang consistency
  assert(indexContent.includes('<link rel="canonical" href="https://mypokelog.app/">'), 'Home canonical must be https://mypokelog.app/');
  assert(indexContent.includes('<link rel="alternate" hreflang="x-default" href="https://mypokelog.app/" />'), 'Home must have x-default hreflang');
  assert(!indexContent.includes('hreflang="fr" href="https://mypokelog.app/"'), 'Home must not have false French hreflang pointing to root');
  assert(!indexContent.includes('hreflang="de" href="https://mypokelog.app/"'), 'Home must not have false German hreflang pointing to root');
  assert(!indexContent.includes('hreflang="it" href="https://mypokelog.app/"'), 'Home must not have false Italian hreflang pointing to root');

  console.log('');
  console.log('=======================================================');
  console.log('ALL ' + testsPassed + ' INTEGRITY AND ROBUSTNESS TESTS PASSED SUCCESSFULLY!');
  console.log('=======================================================');
}

runAllTests().catch(err => {
  console.error('\nTEST SUITE FAILED:', err);
  process.exit(1);
});

