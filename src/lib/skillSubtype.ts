/**
 * Class subtypes shown in square brackets under a skill's name, e.g. "[Holy Skill]".
 *
 * `skills.json` stores each skill's IdentityCategory code. The table below maps
 * it, per class (LearnClass), to the in-game label and color. A code without an
 * entry shows no subtype.
 */

export interface SkillSubtype {
  label: string;
  color: string;
  /** Show the label without square brackets, as the game does for Sorceress elements. */
  plain?: boolean;
}

const NORMAL: SkillSubtype = { label: 'Normal Skill', color: '#F6F6F6' };
const MARTIAL_ART: SkillSubtype = { label: 'Martial Art Skill', color: '#12E5DA' };

const SUBTYPES: Record<number, Record<number, SkillSubtype>> = {
  // Berserker
  102: {
    1: NORMAL,
    2: { label: 'Burst Skill', color: '#FF00FF' },
  },
  // Destroyer
  103: {
    5: { label: 'Normal Skill', color: '#FFFF00' },
    6: { label: 'Concentration Skill', color: '#8181F7' },
    7: { label: 'Gravity Release Skill', color: '#8181F7' },
  },
  // Gunlancer
  104: {
    3: NORMAL,
    4: { label: 'Shield Mode', color: '#FF00FF' },
    41: { label: 'Gunlance Skill', color: '#F15F5F' },
  },
  // Paladin
  105: {
    36: { label: 'Holy Skill', color: '#ffc81f' },
    37: { label: 'Punish Skill', color: '#4eaaff' },
  },
  // Slayer
  112: {
    1: NORMAL,
    2: { label: 'Burst Skill', color: '#FF00FF' },
  },
  // Valkyrie
  113: {
    67: { label: 'Justice Skill', color: '#B9E2FA' },
    68: { label: 'Holy Blade Skill', color: '#FFCD28' },
    69: { label: 'Protection Skill', color: '#FAEB78' },
    70: NORMAL,
  },
  // Arcanist
  202: {
    28: { label: 'Normal Skill', color: '#FFFF00' },
    29: { label: 'Stacking Skill', color: '#8181F7' },
    30: { label: 'Ruin Skill', color: '#FE9A2E' },
  },
  // Summoner
  203: {
    26: NORMAL,
    27: { label: 'Ancient Elemental', color: '#FF00FF' },
    60: { label: 'Summon Skill', color: '#4eaaff' },
  },
  // Bard
  204: {
    32: NORMAL,
    33: { label: 'Serenade', color: '#FF00FF' },
  },
  // Sorceress
  205: {
    51: NORMAL,
    52: { label: 'Flame Skill', color: '#FF0000', plain: true },
    53: { label: 'Lightning Skill', color: '#A566FF', plain: true },
    54: { label: 'Frost Skill', color: '#489CFF', plain: true },
  },
  // Wardancer
  302: {
    8: NORMAL,
    9: { label: 'Esoteric Skill', color: '#FF00FF' },
  },
  // Scrapper
  303: {
    10: NORMAL,
    11: { label: 'Stamina Skill', color: '#FE9A2E' },
    12: { label: 'Shock Skill', color: '#8181F7' },
  },
  // Soulfist
  304: {
    13: MARTIAL_ART,
    14: MARTIAL_ART,
    79: { label: 'Force Skill', color: '#FFFF00' },
    80: { label: 'Supreme Art', color: '#FAEB78' },
  },
  // Glaivier
  305: {
    15: NORMAL,
    16: { label: 'Focus Skill', color: '#F15F5F' },
    17: { label: 'Flurry Skill', color: '#5CD1E5' },
  },
  // Striker
  312: {
    8: NORMAL,
    9: { label: 'Esoteric Skill', color: '#FF00FF' },
  },
  // Breaker
  313: {
    10: NORMAL,
    11: { label: 'Stamina Skill', color: '#FE9A2E' },
    12: { label: 'Shock Skill', color: '#8181F7' },
  },
  // Sharpshooter
  502: {
    24: NORMAL,
    25: { label: 'Silverhawk', color: '#FF00FF' },
  },
  // Tracer (KR client: tip.name.enum_identitycategory_hawkeye_*)
  513: {
    81: { label: 'Longbow Skill', color: '#FE9A2E' },
    82: { label: 'Crossbow Skill', color: '#83DCB7' },
    83: { label: 'Quasar Bow Skill', color: '#0EB4FC' },
  },
  // Deadeye
  503: {
    18: NORMAL,
    19: { label: 'Handgun Stance', color: '#FF00FF' },
    20: { label: 'Shotgun Stance', color: '#FF00FF' },
    21: { label: 'Rifle Stance', color: '#FF00FF' },
  },
  // Artillerist
  504: {
    22: NORMAL,
    23: { label: 'Barrage Mode', color: '#FF00FF' },
  },
  // Machinist
  505: {
    46: NORMAL,
    47: { label: 'Drone Skill', color: '#5CD1E5' },
    48: { label: 'Hypersync Skill', color: '#F15F5F' },
    49: { label: 'Joint Skill', color: '#8181F7' },
    75: { label: 'Zero Sync Skill', color: '#FF4AD2' },
  },
  // Gunslinger
  512: {
    18: NORMAL,
    19: { label: 'Handgun Stance', color: '#FF00FF' },
    20: { label: 'Shotgun Stance', color: '#FF00FF' },
    21: { label: 'Rifle Stance', color: '#FF00FF' },
  },
  // Artist
  602: {
    55: NORMAL,
    56: { label: 'Yin Yang Skill', color: '#FF00FF' },
    57: { label: 'Yin Yang Skill', color: '#FF00FF' },
  },
  // Deathblade
  402: {
    50: NORMAL,
  },
  // Shadowhunter
  403: {
    38: NORMAL,
    39: { label: 'Intrude Skill', color: '#A566FF' },
    40: { label: 'Demon Skill', color: '#FF0000' },
  },
  // Reaper
  404: {
    43: { label: 'Dagger Skill', color: '#008000' },
    44: { label: 'Shadow Skill', color: '#694D9F' },
    45: { label: 'Swoop Skill', color: '#B22222' },
  },
  // Aeromancer
  603: {
    58: { label: 'Umbrella Skill', color: '#FCD114' },
    59: { label: 'Weather Skill', color: '#12E5DA' },
  },
  // Wildsoul
  604: {
    64: { label: 'Phantom Beast Skills', color: '#83DCB7' },
    65: { label: 'Shapeshift Skills', color: '#FF00FF' },
    66: { label: 'Shapeshift Skills', color: '#FF00FF' },
  },
  // Souleater
  405: {
    61: { label: 'Stygian Skill', color: '#14F5C8' },
    62: { label: 'Ghast Skill', color: '#A89BFF' },
    63: { label: 'Deathlord Skill', color: '#B549FA' },
  },
  // Dimensionalist (tip.name.enum_identitycategory_dimension_master_*; codes matched to the
  // game's help text: Hour Hand opens space, teleports and stops time, Minute Hand is the fast
  // attacks, Fusion the combined ones)
  612: {
    76: { label: 'Hour Hand Skill', color: '#FFFF00' },
    77: { label: 'Minute Hand Skill', color: '#FF00FF' },
    78: { label: 'Fusion Skill', color: '#8181F7' },
  },
  // Guardianknight
  702: {
    72: { label: 'Normal Skill', color: '#83DCB7' },
    73: { label: 'Manifestation Skill', color: '#FE9A2E' },
    74: { label: 'Incarnation Skill', color: '#FF0000' },
  },
};

/** Skills with no code that the game still labels Normal, matched by name within their class. */
const BY_NAME: Record<number, Record<string, SkillSubtype>> = {
  // Wildsoul
  604: {
    'Zoom!': NORMAL,
    'Thump and Thud': NORMAL,
    'Voila!': NORMAL,
  },
};

export function skillSubtypeOf(classId: number, code: number | undefined, name?: string): SkillSubtype | undefined {
  if (code) return SUBTYPES[classId]?.[code];
  return name ? BY_NAME[classId]?.[name] : undefined;
}
