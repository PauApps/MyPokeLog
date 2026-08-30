/**
 * GA4 Analytics Tracking Service for MyPokeLog
 * Provides lightweight event logging for user interaction metrics.
 */

export function trackEvent(eventName, params = {}) {
  if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
    try {
      window.gtag('event', eventName, params);
    } catch (err) {
      console.warn('Analytics event error:', err);
    }
  }
}

/**
 * Tracks selection of collection mode ('normal' | 'shiny').
 */
export function trackCollectionModeChange(mode, gameKey) {
  trackEvent('select_collection_mode', {
    collection_mode: mode,
    game_key: gameKey || 'unknown'
  });
}

/**
 * Tracks catching or releasing a Pokémon in active mode.
 */
export function trackCatchToggle(action, mode, pokemonId, gameKey) {
  trackEvent('toggle_catch', {
    catch_action: action, // 'catch' | 'release'
    collection_mode: mode, // 'normal' | 'shiny'
    pokemon_id: pokemonId,
    game_key: gameKey || 'unknown'
  });
}

/**
 * Tracks Google Authentication events (Zero PII).
 */
export function trackAuthEvent(eventName, params = {}) {
  trackEvent(eventName, {
    auth_method: 'google',
    ...params
  });
}

/**
 * Tracks Cloud Synchronization events.
 */
export function trackSyncEvent(eventName, params = {}) {
  trackEvent(eventName, params);
}
