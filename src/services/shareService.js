/**
 * Shareable URL Service for MyPokeLog
 * Encodes/decodes Pokédex caught status into ultra-compact Base64 BitSet strings.
 * Architecture v3.0+: gameKey + dexId + BitSet with legacy support for gameKey + dexMode.
 */

import { DEX_REGISTRY } from '../data/dexRegistry.js';

// Helper to convert Uint8Array to URL-safe Base64 string
function uint8ToBase64Url(bytes) {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

// Helper to convert URL-safe Base64 string back to Uint8Array
function base64UrlToUint8(base64Url) {
  if (!base64Url || typeof base64Url !== 'string') {
    throw new Error('Invalid base64 string');
  }
  let base64 = base64Url
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  while (base64.length % 4 !== 0) {
    base64 += '=';
  }
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Encodes current game, dexId, caughtSet, and collection mode into a compact share string.
 * @param {string} gameKey - Game key (e.g. 'gen9_paldea')
 * @param {string} dexId - Unique Dex ID (e.g. 'gen9_sv_paldea' or 'gen6_xy_central')
 * @param {Array} activeList - Active list of Pokemon objects in dex order
 * @param {Set} caughtSet - Set of caught national numbers
 * @param {string} [mode='normal'] - Collection mode ('normal' | 'shiny')
 * @returns {string} Encoded share code: "gameKey:dexId:mode:base64"
 */
export function encodeShareState(gameKey, dexId, activeList, caughtSet, mode = 'normal') {
  if (!gameKey || !activeList || !caughtSet) return '';
  const effectiveDexId = dexId || 'default';
  const effectiveMode = mode === 'shiny' ? 'shiny' : 'normal';
  const byteCount = Math.ceil(activeList.length / 8);
  const bytes = new Uint8Array(byteCount);

  activeList.forEach((p, idx) => {
    const natNum = p.nationalNum || p.id;
    if (caughtSet.has(natNum)) {
      const byteIdx = Math.floor(idx / 8);
      const bitIdx = idx % 8;
      bytes[byteIdx] |= (1 << bitIdx);
    }
  });

  const b64 = uint8ToBase64Url(bytes);
  return `${gameKey}:${effectiveDexId}:${effectiveMode}:${b64}`;
}

/**
 * Decodes a share string back into gameKey, dexId, dexConfig, caughtSet, and mode.
 * Supports canonical 4-part format (gameKey:dexId:mode:bitset) and legacy formats (gameKey:dexId:bitset).
 * Rejects invalid games or unknown dex IDs without silent fallbacks.
 *
 * @param {string} shareStr - Share code string
 * @param {Object} GAME_CONFIGS - Game configurations map
 * @param {Function|Object} [customDexRegistryOrFn] - Optional custom DEX_REGISTRY or resolver fn
 * @returns {Object|null} Decoded share state or null if invalid
 */
export function decodeShareState(shareStr, GAME_CONFIGS, customDexRegistryOrFn) {
  if (!shareStr || typeof shareStr !== 'string') return null;

  const parts = shareStr.split(':');
  if (parts.length < 3) return null;

  let gameKey = '';
  let dexIdentifier = '';
  let mode = 'normal';
  let b64 = '';
  let isLegacy = false;

  if (parts.length >= 4) {
    [gameKey, dexIdentifier, mode, b64] = parts;
    if (mode !== 'shiny') mode = 'normal';
  } else {
    [gameKey, dexIdentifier, b64] = parts;
    mode = 'normal';
    isLegacy = true;
  }

  if (!gameKey || !dexIdentifier || !b64) return null;

  const game = GAME_CONFIGS ? GAME_CONFIGS[gameKey] : null;
  if (!game || !game.dexes || game.dexes.length === 0) return null;

  // Resolve target dex:
  // 1. Direct match by dex.id (new canonical format)
  let targetDex = game.dexes.find(d => d.id === dexIdentifier);

  // 2. Legacy backwards compatibility: 'regional' or 'national'
  if (!targetDex) {
    if (dexIdentifier === 'regional') {
      targetDex = game.dexes[0];
      isLegacy = true;
    } else if (dexIdentifier === 'national') {
      targetDex = game.dexes.find(d => d.type === 'national') || game.dexes[0];
      isLegacy = true;
    }
  }

  // If dex identifier could not be matched, reject cleanly (no silent fallback to wrong dex)
  if (!targetDex) {
    return null;
  }

  const registry = (customDexRegistryOrFn && typeof customDexRegistryOrFn === 'object')
    ? customDexRegistryOrFn
    : DEX_REGISTRY;

  let dexIds = [];
  if (typeof customDexRegistryOrFn === 'function') {
    const list = customDexRegistryOrFn(gameKey, dexIdentifier);
    dexIds = list.map(item => item.nationalNum || item.id);
  } else {
    dexIds = registry[targetDex.dexKey] || [];
  }

  if (!dexIds || dexIds.length === 0) {
    return null;
  }

  try {
    const bytes = base64UrlToUint8(b64);
    const caughtSet = new Set();

    dexIds.forEach((natId, idx) => {
      const byteIdx = Math.floor(idx / 8);
      const bitIdx = idx % 8;
      if (byteIdx < bytes.length) {
        if ((bytes[byteIdx] & (1 << bitIdx)) !== 0) {
          caughtSet.add(natId);
        }
      }
    });

    return {
      gameKey,
      dexId: targetDex.id,
      dexConfig: targetDex,
      caughtSet,
      mode,
      count: caughtSet.size,
      total: dexIds.length,
      isLegacy
    };
  } catch (err) {
    return null;
  }
}

/**
 * Generates the full shareable URL with hash.
 */
export function generateShareUrl(gameKey, dexId, activeList, caughtSet, mode = 'normal') {
  const code = encodeShareState(gameKey, dexId, activeList, caughtSet, mode);
  const baseUrl = (typeof window !== 'undefined' && window.location)
    ? (window.location.origin + window.location.pathname)
    : 'https://mypokelog.app/';
  return `${baseUrl}#share=${code}`;
}

/**
 * Invokes native Web Share API or falls back to Clipboard.
 */
export async function shareProgress(shareUrl, titleText, textSummary) {
  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({
        title: titleText || 'MyPokeLog - Progreso Pokédex',
        text: textSummary || '¡Mira mi progreso de captura en MyPokeLog!',
        url: shareUrl
      });
      return { success: true, method: 'native' };
    } catch (err) {
      if (err.name !== 'AbortError') {
        console.warn('Native share failed, falling back to clipboard:', err);
      } else {
        return { success: false, method: 'cancelled' };
      }
    }
  }

  // Fallback to Clipboard API
  if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(shareUrl);
      return { success: true, method: 'clipboard' };
    } catch (err) {
      return { success: false, method: 'error' };
    }
  }

  return { success: false, method: 'unsupported' };
}
