/**
 * PCClass → display name ("405" → "Souleater"), shared by the data
 * generators. The game's localization keys are `tip.name.enum_playerclass_*`
 * while PC.Name holds internal identifiers, and several classes do not match
 * their key (Gunlancer ↔ warlord, Kimaster ↔ force_master, …), so both sides
 * are normalized and a few aliases bridge the gap.
 */
import { stripTags } from './render-game-text.mjs';

// PC internal names that don't match their localization key (snake_case etc.)
const CLASS_KEY_ALIASES = {
  Gunlancer: 'warlord',
  Battlemaster: 'battle_master',
  Battlemaster_Male: 'battle_master_male',
  Kimaster: 'force_master', // "Ki Master" = Soulfist
  Hawkeye: 'hawk_eye',
  Devilhunter: 'devil_hunter',
  Devilhunter_Female: 'devil_hunter_female',
};

function classCandidates(internal) {
  const snake = internal
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/ /g, '_');
  return [...new Set([snake, internal.toLowerCase(), internal.replace(/_/g, '').toLowerCase(), internal])];
}

/**
 * @param {{ dbMsg: import('node:sqlite').DatabaseSync,
 *           dbPC: import('node:sqlite').DatabaseSync,
 *           onWarning?: (w: string) => void }} opts
 * @returns {(pcClass: number) => string}
 */
export function createClassNameResolver({ dbMsg, dbPC, onWarning = () => {} }) {
  const enumNames = new Map();
  for (const row of dbMsg
    .prepare("SELECT KEY, MSG FROM GameMsg_English WHERE KEY LIKE 'tip.name.enum_playerclass_%'")
    .all()) {
    const short = row.KEY.replace('tip.name.enum_playerclass', '').replace(/^_/, '');
    if (row.MSG && !/^(deprecated|division|optype)/.test(short)) enumNames.set(short, stripTags(row.MSG));
  }

  return function className(pcClass) {
    const row = dbPC.prepare('SELECT Name FROM PC WHERE PrimaryKey = ?').get(pcClass);
    if (!row) return `Class ${pcClass}`;
    const alias = CLASS_KEY_ALIASES[row.Name];
    if (alias) {
      const hit = enumNames.get(alias);
      if (hit) return hit;
    }
    for (const cand of classCandidates(row.Name)) {
      const hit = enumNames.get(cand);
      if (hit) return hit;
    }
    onWarning(`no display name for PCClass ${pcClass} (${row.Name})`);
    return row.Name;
  };
}
