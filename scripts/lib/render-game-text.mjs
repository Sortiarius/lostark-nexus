/**
 * Renderer for Lost Ark game-text templates, shared by the data generators.
 *
 * The game stores tooltip text as templates such as:
 *
 *   Damage +<FONT COLOR='#99ff99'><$CALC %1 <$TABLE_COMBATEFFECT Action0ArgA 1/>/100/>%</FONT>
 *   for <$MACRO bufftime_st @1:493103/>s  /  press <$HOTKEY .../>
 *
 * `renderEffect()` resolves every macro it can against the supplied table
 * registry and returns `{ plain, html }`. Static lookups — <$MACRO bufftime_st …/>,
 * <$MACRO buffstat0_100 …/> (SkillBuff columns), <$TABLE_SKILLFEATURE …/>
 * (tripod parameters) — are resolved in either mode; fragments that depend on
 * the viewing character's own stats (<$PLAYER_INFO …/>, damage macros such as
 * <$MACRO magic_ch …/>) cannot be resolved statically and are kept as […]
 * unless the renderer runs with the `compendium` convention (see below).
 *
 * @param {object} opts
 * @param {Record<string, [import('node:sqlite').DatabaseSync, string]>} [opts.tables]
 *     `$TABLE_<KEY>` tokens → [database, table] registry (keys upper-case).
 * @param {import('node:sqlite').DatabaseSync} [opts.skillBuffDb]
 *     SkillBuff database, needed for the `bufftime_st` macro.
 * @param {import('node:sqlite').DatabaseSync} [opts.msgDb]
 *     GameMsg database — required for the `compendium` convention, which
 *     expands damage macros through their GameMsg templates.
 * @param {'placeholder' | 'compendium'} [opts.convention]
 *     `placeholder` (default) keeps player-dependent fragments as […];
 *     `compendium` follows Mokokompendium's convention: damage formulas are
 *     evaluated for a fixed 140,000 attack power (addend/rate = 0), which is
 *     what their published tooltips show.
 * @param {(warning: string) => void} [opts.onWarning]
 * @param {Set<string>} [opts.dynamic]  collects the unresolvable tokens found.
 */
export const NUM = '\x01'; // number slot marker
export const DYN = '\x02'; // dynamic (player-dependent) slot marker

/** Mokokompendium's "compendium convention" attack power. */
export const COMPENDIUM_ATTACK_POWER = 140000;

/** Tables whose rows are per-level (SecondaryKey = skill level). */
const LEVEL_SCOPED = new Set(['SKILLEFFECT', 'SKILLEFFECTVARIABLE']);
/** SkillEffect rows with these values are placeholders — the real values live
 *  in SkillEffectVariable at the highest SecondaryKey (Hyper skills). */
const PLACEHOLDER = { ValueA: 100, ValueB: 122, ValueF: 100 };

export function stripTags(s) {
  return s.replace(/<[^>]*>/g, '').replace(/\{[0-9]+\}/g, '').trim();
}

/** Mirrors the game's <$CALC %N/> and <$CALC_COMMA/> formatting. */
export function fmtNum(value, prec, comma) {
  let s;
  if (prec === null) {
    s = String(Math.round(value * 1e6) / 1e6);
    if (/e/i.test(s)) s = value.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
  } else {
    s = value.toFixed(prec);
  }
  if (comma) {
    const [i, d] = s.split('.');
    s = i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (d ? `.${d}` : '');
  }
  return s;
}

export function toHtml(s) {
  return s
    .replace(/<FONT COLOR=['"]#([0-9a-f]{6})['"]>/gi, (_, c) => `<span style="color:#${c}">`)
    .replace(/<\/FONT>/gi, '</span>')
    .replace(/<font color=['"][^'"]*['"]>/gi, '')
    .replace(/<\/font>/gi, '')
    .replace(/<img[^>]*>/gi, '')
    .replace(/\n+/g, '<br>')
    .trim();
}

const RE_TABLE =
  /<\$TABLE_([A-Za-z]+)\s+([A-Za-z0-9_]+)\s+(\d+)(?:\s+(\d+))?(?:\s+([A-Za-z][A-Za-z0-9_]*))?(?:\s+(\d+))?\s*\/>/g;
const RE_CALC = /<\$CALC(_COMMA)?\s*(%[0-9]+)?\s*([^]*?)\/>/g;
const RE_MACROS = /<\$[A-Za-z_][^>]*\/>/g;
// player-dependent: <$PLAYER_INFO .../> and damage macros such as
// <$MACRO magic_ch @1:3322101 @2:603/> (bufftime_st is resolved, see below)
const RE_DYNAMIC = /<\$(?:PLAYER_INFO[^>]*|MACRO (?!\S*bufftime_st)[A-Za-z_][^>]*)\/>/g;
const RE_BUFFTIME = /<\$MACRO bufftime_st @1:(\d+)\s*\/>/g;
// <$MACRO buffstat0_100 @1:162101/> → SkillBuff.PassiveOptionValue0 / 100
// (Mokokompendium's MACRO_COLUMN_MAP — a static lookup, resolvable everywhere)
const RE_BUFFSTAT = /<\$MACRO\s+(buffstat[0-3]|buffduration)(?:_(\d+))?\s+@1:(\d+)\s*\/>/g;
const RE_HOTKEY = /<\$HOTKEY[^>]*\/>/gi;
// general damage macros: <$MACRO magic_ch @1:464500 @2:405/>
const RE_MACRO = /<\$MACRO\s+([A-Za-z0-9_]+)([^>]*?)\/>/g;
const RE_MACRO_ARGS = /@(\d+):(\d+)/g;
// stateless copies used to keep the compendium pass away from macros the
// explicit pass below resolves
const RE_BUFFTIME_TEST = /<\$MACRO bufftime_st @1:\d+\s*\/>/;
const RE_BUFFSTAT_TEST = /<\$MACRO\s+(?:buffstat[0-3]|buffduration)(?:_\d+)?\s+@1:\d+\s*\/>/;
const RE_PLAYER_INFO_STAT = /<\$PLAYER_INFO\s+STAT\s+([A-Z0-9_]+)\s*\/>/g;
const RE_PLAYER_INFO = /<\$PLAYER_INFO[^>]*\/>/g;

/** SkillBuff column behind each `buffstatN` / `buffduration` macro. */
const BUFF_MACRO_COLUMNS = {
  buffstat0: 'PassiveOptionValue0',
  buffstat1: 'PassiveOptionValue1',
  buffstat2: 'PassiveOptionValue2',
  buffstat3: 'PassiveOptionValue3',
  buffduration: 'Duration',
};

export function createRenderer({
  tables = {},
  skillBuffDb,
  msgDb,
  /** Table in msgDb that holds the text: GameMsg_English (global), GameMsg (KR). */
  msgTable = 'GameMsg_English',
  /**
   * For unlabelled $TABLE_SKILLFEATURE values: when some of a tripod's rows carry a
   * TargetModeType, skip the rows without one. Off for the global data, whose output it
   * would change; the KR build turns it on.
   */
  preferModedSkillFeatureRows = false,
  convention = 'placeholder',
  onWarning = () => {},
  dynamic = new Set(),
} = {}) {
  const compendium = convention === 'compendium';
  const colCache = new Map();
  const valCache = new Map();
  const macroCache = new Map();

  // ── column + value lookup (cached, case-insensitive columns) ──────────────
  function columns(db, table) {
    if (!colCache.has(table)) {
      const info = db.prepare(`PRAGMA table_info("${table}")`).all();
      colCache.set(table, new Map(info.map((c) => [c.name.toLowerCase(), c.name])));
    }
    return colCache.get(table);
  }

  function pickColumn(db, table, col) {
    return columns(db, table).get(String(col).toLowerCase());
  }

  function rowValue(db, table, colName, id, level) {
    if (level === undefined) {
      const row = db.prepare(`SELECT "${colName}" AS v FROM "${table}" WHERE PrimaryKey = ?`).get(id);
      return row ? row.v : undefined;
    }
    const row = db
      .prepare(`SELECT "${colName}" AS v FROM "${table}" WHERE PrimaryKey = ? AND SecondaryKey = ?`)
      .get(id, level);
    if (row) return row.v;
    // no row for that level → fall back to the PrimaryKey-only row
    const fallback = db
      .prepare(`SELECT "${colName}" AS v FROM "${table}" WHERE PrimaryKey = ?`)
      .get(id);
    return fallback ? fallback.v : undefined;
  }

  /** Level-aware lookup for the per-level tables (SkillEffect et al.). */
  function levelScopedValue(tableKey, colName, id, level) {
    const [db, table] = tables[tableKey];
    if (tableKey === 'SKILLEFFECT') {
      const row = db
        .prepare(`SELECT ValueA, ValueB, ValueF FROM "${table}" WHERE PrimaryKey = ? AND SecondaryKey = ?`)
        .get(id, level);
      if (row) {
        const placeholder =
          ['ValueA', 'ValueB', 'ValueF'].includes(colName) &&
          row.ValueA === PLACEHOLDER.ValueA &&
          row.ValueB === PLACEHOLDER.ValueB &&
          row.ValueF === PLACEHOLDER.ValueF;
        if (placeholder) {
          const alt = variableValue(colName, id, 'max');
          if (alt !== undefined) return alt;
        }
        const direct = rowValue(db, table, colName, id, level);
        if (direct !== undefined) return direct;
      }
      const fromVariable = variableValue(colName, id, level);
      if (fromVariable !== undefined) return fromVariable;
      return rowValue(db, table, colName, id, level);
    }
    return variableValue(colName, id, level) ?? rowValue(db, table, colName, id, level);
  }

  /** SkillEffectVariable fallback: at `level`, or at the highest level. */
  function variableValue(colName, id, level) {
    const entry = tables.SKILLEFFECTVARIABLE;
    if (!entry) return undefined;
    const [db, table] = entry;
    if (level === 'max') {
      const max = db
        .prepare(`SELECT MAX(SecondaryKey) AS m FROM "${table}" WHERE PrimaryKey = ?`)
        .get(id);
      if (!max || max.m === null) return undefined;
      return rowValue(db, table, colName, id, max.m);
    }
    const atLevel = rowValue(db, table, colName, id, level);
    if (atLevel !== undefined) return atLevel;
    return undefined;
  }

  /** True when `table` is keyed by (PrimaryKey, SecondaryKey). */
  function hasSecondaryKey(db, table) {
    return columns(db, table).has('secondarykey');
  }

  /**
   * @param {number} [row]  explicit SecondaryKey for non-level-scoped tables,
   *     e.g. the trailing `9` in <$TABLE_ABILITYFEATURE Value02 2170100 9/>
   */
  function tableValue(tableKey, col, id, level, row) {
    const entry = tables[tableKey];
    if (!entry) return undefined;
    const [db, table] = entry;
    const cacheKey = `${table}.${col}.${id}.${level ?? ''}.${row ?? ''}`;
    if (valCache.has(cacheKey)) return valCache.get(cacheKey);

    let value;
    const colName = pickColumn(db, table, col);
    if (colName) {
      value =
        level !== undefined && LEVEL_SCOPED.has(tableKey)
          ? levelScopedValue(tableKey, colName, id, level)
          : rowValue(db, table, colName, id, row);
    }
    valCache.set(cacheKey, value);
    return value;
  }

  /**
   * `$TABLE_SKILLFEATURE ParamValue0 <skill> <slot> <label> [n]` — tripods.
   * The label is a semantic name that appears nowhere in the table, so the
   * row is picked the way Mokokompendium does it: first a row labelled with
   * it, otherwise the highest-SourceRow row carrying a plausible non-zero
   * value in an unlabelled row.
   */
  function skillFeatureValue(col, id, slot, label) {
    const entry = tables.SKILLFEATURE;
    if (!entry || slot === undefined) return undefined;
    const [db, table] = entry;
    const cacheKey = `SKILLFEATURE.${col}.${id}.${slot}.${label ?? ''}`;
    if (valCache.has(cacheKey)) return valCache.get(cacheKey);

    let value;
    const colName = pickColumn(db, table, col);
    if (colName) {
      const where = `FROM "${table}" WHERE PrimaryKey = ? AND SecondaryKey = ?`;
      if (label) {
        const byLabel = db
          .prepare(`SELECT "${colName}" AS v ${where} AND ParamName0 = ? ORDER BY SourceRow DESC LIMIT 1`)
          .get(id, slot, label);
        if (byLabel && byLabel.v) value = byLabel.v;
      }
      if (value === undefined) {
        // preferModedSkillFeatureRows: when some rows carry a TargetModeType, rows without one
        // hold other values under the same label and are skipped (KR Tracer's Precise Timing:
        // its last rows are the -99% Draw 1/2 penalty, its moded rows the Draw 3 bonus).
        const modeCol = preferModedSkillFeatureRows && pickColumn(db, table, 'TargetModeType');
        const unlabelled = db
          .prepare(
            `SELECT "${colName}" AS v${modeCol ? `, "${modeCol}" AS mode` : ''} ${where} AND "${colName}" != 0 ` +
              `AND ABS("${colName}") < 100000 AND (ParamName0 = '' OR ParamName0 IS NULL) ORDER BY SourceRow DESC`
          )
          .all(id, slot);
        const pick = unlabelled.find((r) => r.mode) ?? unlabelled[0];
        if (pick) value = pick.v;
      }
    }
    valCache.set(cacheKey, value);
    return value;
  }

  function tableTokenToValue(tableKey, col, id, extra, level, word) {
    if (tableKey === 'SKILLFEATURE') {
      const value = skillFeatureValue(col, id, extra !== undefined ? Number(extra) : undefined, word);
      if (value === undefined) {
        onWarning(`unresolved table token: <$TABLE_SKILLFEATURE ${col} ${id} ${extra ?? '?'} ${word ?? ''}/>`);
        return null;
      }
      return value;
    }
    // level-scoped tables: a trailing argument is the level (Mokokompendium
    // reads it that way). Elsewhere it names the row: AbilityFeature,
    // ArkPassiveOption and SkillBuff are keyed by (PrimaryKey, SecondaryKey)
    // and <$TABLE_ABILITYFEATURE Value02 2170100 9/> reads SecondaryKey 9 —
    // reading the first row instead gives 0 for most Ark Passive nodes.
    // As a last resort it is tried as a column-name suffix.
    const scoped = level !== undefined && LEVEL_SCOPED.has(tableKey);
    const entry = tables[tableKey];
    const row =
      !scoped && extra !== undefined && entry && hasSecondaryKey(entry[0], entry[1])
        ? Number(extra)
        : undefined;
    let value = tableValue(tableKey, col, id, scoped ? Number(extra ?? level) : level, row);
    if (!scoped && value === undefined && extra !== undefined) {
      value = tableValue(tableKey, `${col}${extra}`, id, level);
    }
    if (value === undefined) {
      onWarning(`unresolved table token: <$TABLE_${tableKey} ${col} ${id}${extra !== undefined ? ' ' + extra : ''}/>`);
      return null;
    }
    return value;
  }

  /** GameMsg template behind a damage macro (`magic_ch`, `physic_ch`, …). */
  function macroTemplate(name) {
    if (!msgDb) return undefined;
    if (macroCache.has(name)) return macroCache.get(name);
    const row = msgDb.prepare(`SELECT MSG FROM "${msgTable}" WHERE KEY = ? COLLATE NOCASE`).get(name);
    const template = row && row.MSG ? row.MSG : undefined;
    macroCache.set(name, template);
    return template;
  }

  /** Evaluate a localized tooltip template into { plain, html }.
   *  @param {string} msg
   *  @param {string} key  message key, used for warnings
   *  @param {{ level?: number }} [opts]  skill level for per-level lookups
   */
  function renderEffect(msg, key, opts = {}) {
    const { level } = opts;
    let unresolved = false;
    let s = msg;

    // 0. macros that are plain database lookups — resolved first so they win
    //    over the GameMsg expansion below and never reach the dynamic pass.
    //    $MACRO bufftime_st @1:<buffId> → buff duration in seconds
    s = s.replace(RE_BUFFTIME, (_, id) => {
      const row = skillBuffDb?.prepare('SELECT Duration FROM SkillBuff WHERE PrimaryKey = ?').get(id);
      if (!row) {
        onWarning(`bufftime_st: no SkillBuff ${id} in ${key}`);
        unresolved = true;
        return DYN;
      }
      return `${NUM}${fmtNum(row.Duration / 1000, null, false)}${NUM}`;
    });

    //    $MACRO buffstat0_100 @1:<buffId> → SkillBuff.PassiveOptionValue0 / 100
    s = s.replace(RE_BUFFSTAT, (_whole, macro, divisor, id) => {
      const column = BUFF_MACRO_COLUMNS[macro];
      const colName =
        skillBuffDb && column ? pickColumn(skillBuffDb, 'SkillBuff', column) : undefined;
      const value = colName
        ? skillBuffDb.prepare(`SELECT "${colName}" AS v FROM SkillBuff WHERE PrimaryKey = ?`).get(Number(id))
        : undefined;
      if (!value || value.v === null || value.v === undefined) {
        onWarning(`${macro}: no SkillBuff ${id} in ${key}`);
        unresolved = true;
        return DYN;
      }
      const resolved = Number(value.v) / (divisor ? Number(divisor) : 1);
      return `${NUM}${fmtNum(resolved, null, false)}${NUM}`;
    });

    // 1. compendium convention: expand damage macros through their GameMsg
    //    template (@1/@2 arguments substituted), then resolve the formula
    if (compendium) {
      s = s.replace(RE_MACRO, (whole, name, argStr) => {
        // macros resolved above must not be expanded through GameMsg
        if (RE_BUFFTIME_TEST.test(whole) || RE_BUFFSTAT_TEST.test(whole)) return whole;
        const template = macroTemplate(name);
        if (template === undefined) {
          unresolved = true;
          dynamic.add(whole.trim());
          return DYN;
        }
        const args = {};
        for (const m of argStr.matchAll(RE_MACRO_ARGS)) args[m[1]] = m[2];
        return template.replace(/@(\d+)/g, (tok, n) => (n in args ? args[n] : tok));
      });

      // player stats: attack power uses the compendium convention, anything
      // else (damage addend/rate) contributes nothing — this reproduces
      // Mokokompendium's published numbers exactly
      s = s.replace(
        RE_PLAYER_INFO_STAT,
        (_, stat) => (stat === 'STAT_ATTACK_POWER' ? String(COMPENDIUM_ATTACK_POWER) : '0')
      );
      s = s.replace(RE_PLAYER_INFO, '0');
    }

    // 2. player-dependent tokens first so they cannot truncate later matches
    s = s.replace(RE_DYNAMIC, (token) => {
      unresolved = true;
      dynamic.add(token.trim());
      return DYN;
    });

    // 3. $TABLE_* tokens → raw numeric value (consumed by the CALC pass)
    s = s.replace(RE_TABLE, (_, tableKey, col, id, extra, word) => {
      const value = tableTokenToValue(tableKey.toUpperCase(), col, id, extra, level, word);
      if (value === null) {
        unresolved = true;
        return DYN;
      }
      return `${NUM}${value}${NUM}`;
    });

    // 4. <$CALC [_COMMA] [%N] expr/> → evaluate and format
    s = s.replace(RE_CALC, (whole, _comma, prec, expr, offset, source) => {
      if (expr.includes(DYN)) {
        unresolved = true;
        return DYN;
      }
      const numeric = expr.replaceAll(NUM, '').trim();
      if (!numeric || !/^[\d+\-*/().\s]+$/.test(numeric)) {
        unresolved = true;
        return DYN;
      }
      let value;
      try {
        // eslint-disable-next-line no-new-func
        value = Function(`"use strict"; return (${numeric});`)();
      } catch {
        unresolved = true;
        return DYN;
      }
      if (typeof value !== 'number' || !isFinite(value)) {
        unresolved = true;
        return DYN;
      }
      // the templates write the sign themselves ("MP Cost -<… -50 …/>%"),
      // so a minus already in the text means the game prints the magnitude
      const before = source.slice(0, offset).replace(/<[^>]*>/g, '').trimEnd();
      if (value < 0 && before.endsWith('-')) value = Math.abs(value);
      // damage formulas are whole numbers: floor them like the game/MK do
      if (compendium && !prec && numeric.includes(String(COMPENDIUM_ATTACK_POWER))) {
        value = Math.floor(value);
      }
      return fmtNum(value, prec ? Number(prec.slice(1)) : null, Boolean(_comma));
    });

    // 5. key bindings — the bound key differs per player, the game just prints it
    s = s.replace(RE_HOTKEY, 'Hotkey');

    // 6. any other macro left over
    s = s.replace(RE_MACROS, (token) => {
      unresolved = true;
      dynamic.add(token.trim());
      return DYN;
    });

    // 7. resolve markers: DYN → placeholder, NUM → number (default precision)
    s = s.split(DYN).join('[…]');
    s = s.replace(new RegExp(`${NUM}([-+\\d.]+)${NUM}`, 'g'), (_, v) => fmtNum(Number(v), null, false));

    if (unresolved) onWarning(`dynamic/unresolved value in ${key}`);

    const plain = stripTags(s).replace(/\n+/g, '\n').trim();
    const html = toHtml(s);
    return { plain, html };
  }

  return { renderEffect, fmtNum, toHtml, stripTags, dynamic };
}
