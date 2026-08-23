/**
 * Central Regional Form Resolution Service for MyPokeLog
 * 
 * Resolves the visual form, sprite ID, and regional form metadata for a given
 * base Pokémon (nationalNum / id) within the context of a game/dex/region.
 */

// Form ID Mapping for PokéAPI Sprites
export const REGIONAL_FORM_CONFIG = {
  // ALOLA (18 species)
  alola: {
    19:  { pokeApiId: 10091, formKey: 'alola' }, // Rattata
    20:  { pokeApiId: 10092, formKey: 'alola' }, // Raticate
    26:  { pokeApiId: 10100, formKey: 'alola' }, // Raichu
    27:  { pokeApiId: 10101, formKey: 'alola' }, // Sandshrew
    28:  { pokeApiId: 10102, formKey: 'alola' }, // Sandslash
    37:  { pokeApiId: 10103, formKey: 'alola' }, // Vulpix
    38:  { pokeApiId: 10104, formKey: 'alola' }, // Ninetales
    50:  { pokeApiId: 10105, formKey: 'alola' }, // Diglett
    51:  { pokeApiId: 10106, formKey: 'alola' }, // Dugtrio
    52:  { pokeApiId: 10107, formKey: 'alola' }, // Meowth
    53:  { pokeApiId: 10108, formKey: 'alola' }, // Persian
    74:  { pokeApiId: 10109, formKey: 'alola' }, // Geodude
    75:  { pokeApiId: 10110, formKey: 'alola' }, // Graveler
    76:  { pokeApiId: 10111, formKey: 'alola' }, // Golem
    88:  { pokeApiId: 10112, formKey: 'alola' }, // Grimer
    89:  { pokeApiId: 10113, formKey: 'alola' }, // Muk
    103: { pokeApiId: 10114, formKey: 'alola' }, // Exeggutor
    105: { pokeApiId: 10115, formKey: 'alola' }  // Marowak
  },

  // GALAR (19 species)
  galar: {
    52:  { pokeApiId: 10161, formKey: 'galar' }, // Meowth
    77:  { pokeApiId: 10162, formKey: 'galar' }, // Ponyta
    78:  { pokeApiId: 10163, formKey: 'galar' }, // Rapidash
    79:  { pokeApiId: 10164, formKey: 'galar' }, // Slowpoke
    80:  { pokeApiId: 10165, formKey: 'galar' }, // Slowbro
    83:  { pokeApiId: 10166, formKey: 'galar' }, // Farfetch'd
    110: { pokeApiId: 10167, formKey: 'galar' }, // Weezing
    122: { pokeApiId: 10168, formKey: 'galar' }, // Mr. Mime
    144: { pokeApiId: 10169, formKey: 'galar' }, // Articuno
    145: { pokeApiId: 10170, formKey: 'galar' }, // Zapdos
    146: { pokeApiId: 10171, formKey: 'galar' }, // Moltres
    199: { pokeApiId: 10172, formKey: 'galar' }, // Slowking
    222: { pokeApiId: 10173, formKey: 'galar' }, // Corsola
    263: { pokeApiId: 10174, formKey: 'galar' }, // Zigzagoon
    264: { pokeApiId: 10175, formKey: 'galar' }, // Linoone
    554: { pokeApiId: 10176, formKey: 'galar' }, // Darumaka
    555: { pokeApiId: 10177, formKey: 'galar' }, // Darmanitan
    562: { pokeApiId: 10179, formKey: 'galar' }, // Yamask
    618: { pokeApiId: 10180, formKey: 'galar' }  // Stunfisk
  },

  // HISUI (16 species)
  hisui: {
    58:  { pokeApiId: 10229, formKey: 'hisui' }, // Growlithe
    59:  { pokeApiId: 10230, formKey: 'hisui' }, // Arcanine
    100: { pokeApiId: 10231, formKey: 'hisui' }, // Voltorb
    101: { pokeApiId: 10232, formKey: 'hisui' }, // Electrode
    157: { pokeApiId: 10233, formKey: 'hisui' }, // Typhlosion
    211: { pokeApiId: 10234, formKey: 'hisui' }, // Qwilfish
    215: { pokeApiId: 10235, formKey: 'hisui' }, // Sneasel
    503: { pokeApiId: 10236, formKey: 'hisui' }, // Samurott
    549: { pokeApiId: 10237, formKey: 'hisui' }, // Lilligant
    570: { pokeApiId: 10238, formKey: 'hisui' }, // Zorua
    571: { pokeApiId: 10239, formKey: 'hisui' }, // Zoroark
    628: { pokeApiId: 10240, formKey: 'hisui' }, // Braviary
    705: { pokeApiId: 10241, formKey: 'hisui' }, // Sliggoo
    706: { pokeApiId: 10242, formKey: 'hisui' }, // Goodra
    713: { pokeApiId: 10243, formKey: 'hisui' }, // Avalugg
    724: { pokeApiId: 10244, formKey: 'hisui' }  // Decidueye
  },

  // PALDEA
  paldea: {
    194: { pokeApiId: 10253, formKey: 'paldea' }, // Wooper -> Paldean Wooper
    128: { pokeApiId: 10250, formKey: 'paldea-combat' } // Tauros Combat Breed (Primary Paldean Tauros in Regional Pokédex)
  }
};

// Game Key to Regional Form Context mapping
const GAME_REGION_FORM_CONTEXT = {
  // Alola games
  gen7_alola_original: 'alola',
  gen7_alola_updated: 'alola',

  // Galar games
  gen8_galar: 'galar',
  gen8_isle_of_armor: 'galar',
  gen8_crown_tundra: 'galar',

  // Hisui games
  special_hisui: 'hisui',

  // Paldea games
  gen9_paldea: 'paldea',
  gen9_kitakami: 'paldea',
  gen9_blueberry: 'paldea',

  // New Pokémon Snap (Lental Photodex features Alolan Raichu, Sandslash, Vulpix)
  special_new_snap: 'new_snap',

  // Legends: Z-A (Features selected Alola, Galar, Hisui forms)
  special_legends_za: 'legends_za'
};

/**
 * Resolves the visual regional form metadata for a Pokémon in a specific game/region context.
 * 
 * @param {Object|number} pokemon - Pokémon object or national ID number
 * @param {string|Object} gameOrContext - Current game key, region string, or config object
 * @returns {Object} { baseId, spriteId, formKey, hasForm }
 */
export function resolvePokemonForm(pokemon, gameOrContext) {
  const natId = typeof pokemon === 'number' ? pokemon : (pokemon?.nationalNum || pokemon?.id);
  if (!natId) {
    return { baseId: 0, spriteId: 0, formKey: 'base', hasForm: false };
  }

  const contextKey = typeof gameOrContext === 'object' ? gameOrContext?.key : gameOrContext;
  const regionContext = GAME_REGION_FORM_CONTEXT[contextKey] || contextKey || 'base';

  // 1. Direct Alola, Galar, Hisui, Paldea context match
  if (REGIONAL_FORM_CONFIG[regionContext] && REGIONAL_FORM_CONFIG[regionContext][natId]) {
    const formConfig = REGIONAL_FORM_CONFIG[regionContext][natId];
    return {
      baseId: natId,
      spriteId: formConfig.pokeApiId,
      formKey: formConfig.formKey,
      hasForm: true
    };
  }

  // 2. New Pokémon Snap special context (Alolan Raichu, Sandslash, Vulpix)
  if (regionContext === 'new_snap') {
    if (natId === 26 || natId === 28 || natId === 37) {
      const formConfig = REGIONAL_FORM_CONFIG.alola[natId];
      if (formConfig) {
        return {
          baseId: natId,
          spriteId: formConfig.pokeApiId,
          formKey: formConfig.formKey,
          hasForm: true
        };
      }
    }
  }

  // 3. Legends Z-A special context
  if (regionContext === 'legends_za') {
    if ([26, 52, 53, 105].includes(natId)) {
      const formConfig = REGIONAL_FORM_CONFIG.alola[natId];
      if (formConfig) return { baseId: natId, spriteId: formConfig.pokeApiId, formKey: formConfig.formKey, hasForm: true };
    }
    if ([79, 80, 83, 122, 199, 562, 618].includes(natId)) {
      const formConfig = REGIONAL_FORM_CONFIG.galar[natId];
      if (formConfig) return { baseId: natId, spriteId: formConfig.pokeApiId, formKey: formConfig.formKey, hasForm: true };
    }
    if ([211, 705, 706, 713].includes(natId)) {
      const formConfig = REGIONAL_FORM_CONFIG.hisui[natId];
      if (formConfig) return { baseId: natId, spriteId: formConfig.pokeApiId, formKey: formConfig.formKey, hasForm: true };
    }
  }

  // Fallback: Base form
  return {
    baseId: natId,
    spriteId: natId,
    formKey: 'base',
    hasForm: false
  };
}
