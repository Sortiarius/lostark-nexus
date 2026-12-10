#!/usr/bin/env node
/**
 * Builds src/data/arkgrid-cores.json from the Lost Ark game database dumps
 * in gamedata/ (opened read-only; nothing in gamedata/ is ever modified).
 *
 * For every Ark Grid core (all 30 classes + the class-agnostic Chaos cores)
 * it emits one entry with the core name, category/type and the effect text
 * unlocked at each point threshold (10p, 14p, 17p, 18p, 19p, 20p). Two grades
 * are emitted under the same core id: `cores` from the Ancient (grade 3) rows
 * and `relicCores` from the Relic (grade 2) rows. It also writes
 * src/data/arkgrid-sets.json: the six Sun/Moon/Star sets of every class, split
 * into its two specs. The sets hold ids shared by both grades.
 *
 * Usage: node scripts/build-arkgrid.mjs
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRenderer, stripTags } from './lib/render-game-text.mjs';
import { createClassNameResolver } from './lib/class-names.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GAME = join(ROOT, 'gamedata');
const OUT = join(ROOT, 'src', 'data', 'arkgrid-cores.json');
const SETS_OUT = join(ROOT, 'src', 'data', 'arkgrid-sets.json');

const GRADE_LABELS = ['Epic', 'Legendary', 'Relic', 'Ancient'];
const GRADE_ROWS = { ancient: 3, relic: 2 }; // both carry the full 10/14/17/18/19/20p list
const POINT_ORDER = [10, 14, 17, 18, 19, 20];

const open = (file) => new DatabaseSync(join(GAME, file), { readOnly: true });

const dbCore = open('EFTable_ArkGridCore.db');
const dbOption = open('EFTable_ArkGridCoreOption.db');
const dbMsg = open('EFTable_GameMsg.db');
const dbPC = open('EFTable_PC.db');
const dbSkillBuff = open('EFTable_SkillBuff.db');

/** $TABLE_<NAME> tokens → [database, table] */
const TABLES = {
  COMBATEFFECT: [open('EFTable_CombatEffect.db'), 'CombatEffect'],
  SKILLBUFF: [dbSkillBuff, 'SkillBuff'],
  ARKGRIDCOREOPTION: [dbOption, 'ArkGridCoreOption'],
  ADDONSKILLFEATURE: [open('EFTable_AddonSkillFeature.db'), 'AddonSkillFeature'],
  SKILLEFFECT: [open('EFTable_SkillEffect.db'), 'SkillEffect'],
  ABILITYFEATURE: [open('EFTable_AbilityFeature.db'), 'AbilityFeature'],
};

const warnings = [];
const dynamic = new Set(); // unresolvable (player-dependent) fragments

// ── column + value lookup (cached, case-insensitive columns) ────────────────
const colCache = new Map();
function columns(db, table) {
  if (!colCache.has(table)) {
    const info = db.prepare(`PRAGMA table_info("${table}")`).all();
    colCache.set(table, new Map(info.map((c) => [c.name.toLowerCase(), c.name])));
  }
  return colCache.get(table);
}

const valCache = new Map();
function tableValue(tableKey, col, id) {
  const entry = TABLES[tableKey];
  if (!entry) return undefined;
  const [db, table] = entry;
  const cacheKey = `${table}.${col}.${id}`;
  if (valCache.has(cacheKey)) return valCache.get(cacheKey);
  let value;
  const colName = columns(db, table).get(String(col).toLowerCase());
  if (colName) {
    const row = db.prepare(`SELECT "${colName}" AS v FROM "${table}" WHERE PrimaryKey = ?`).get(id);
    if (row) value = row.v;
  }
  valCache.set(cacheKey, value);
  return value;
}

// ── localization strings ────────────────────────────────────────────────────
function local(key) {
  const row = dbMsg.prepare('SELECT MSG FROM GameMsg_English WHERE KEY = ?').get(key);
  return row ? row.MSG : undefined;
}

function cleanName(key) {
  const msg = local(key);
  if (msg === undefined) {
    warnings.push(`missing name key: ${key}`);
    return key;
  }
  return stripTags(msg);
}

// --- template evaluation (shared with scripts/lib/render-game-text.mjs) ---
const { renderEffect } = createRenderer({
  tables: TABLES,
  skillBuffDb: dbSkillBuff,
  onWarning: (w) => warnings.push(w),
  dynamic,
});


// ── class names: PCClass → PC.Name → tip.name.enum_playerclass_* → label ────
const className = createClassNameResolver({ dbMsg, dbPC, onWarning: (w) => warnings.push(w) });

// ── build ────────────────────────────────────────────────────────────────────
const classes = {};

function groupFor(pcClass) {
  const id = String(pcClass);
  if (!classes[id]) classes[id] = { name: pcClass === 0 ? 'Chaos' : className(pcClass), cores: [] };
  return classes[id];
}

function buildGrade(gradeRow) {
  const out = {};
  const rows = dbCore
    .prepare(
      `SELECT PrimaryKey, CoreBookString, CoreBookCategoryString, CoreType, PCClass, Grade,
              Option1, ReqOptionPoint1, Option2, ReqOptionPoint2, Option3, ReqOptionPoint3,
              Option4, ReqOptionPoint4, Option5, ReqOptionPoint5, Option6, ReqOptionPoint6
         FROM ArkGridCore WHERE Grade = ? ORDER BY PCClass, CoreType, PrimaryKey`
    )
    .all(gradeRow);

  for (const row of rows) {
    const id = row.CoreBookString.replace('tip.name.core_', '');
    const category = stripTags(local(row.CoreBookCategoryString) || row.CoreBookCategoryString);
    const type = (category.split(/\s+/).pop() || '').toLowerCase();

    const found = [];
    for (let i = 1; i <= 6; i++) {
      const point = row[`ReqOptionPoint${i}`];
      const optionId = row[`Option${i}`];
      if (!point || !optionId) continue;
      const option = dbOption.prepare('SELECT Desc FROM ArkGridCoreOption WHERE PrimaryKey = ?').get(optionId);
      if (!option) {
        warnings.push(`no ArkGridCoreOption row for ${optionId} (core ${id})`);
        continue;
      }
      const msg = local(option.Desc);
      if (msg === undefined) {
        warnings.push(`missing description key: ${option.Desc}`);
        continue;
      }
      const { plain, html } = renderEffect(msg, option.Desc);
      found.push({ point, plain, html });
    }

    const points = POINT_ORDER.filter((p) => found.some((f) => f.point === p));
    const byPoint = Object.fromEntries(found.map((f) => [f.point, f]));

    out[id] = {
      name: cleanName(row.CoreBookString),
      category,
      type,
      class: row.PCClass,
      grade: GRADE_LABELS[row.Grade],
      points,
      effects: Object.fromEntries(points.map((p) => [String(p), byPoint[p].plain])),
      effectsHtml: Object.fromEntries(points.map((p) => [String(p), byPoint[p].html])),
    };
    if (gradeRow === GRADE_ROWS.ancient) groupFor(row.PCClass).cores.push(id);
  }
  return out;
}

const cores = buildGrade(GRADE_ROWS.ancient);
const relicCores = buildGrade(GRADE_ROWS.relic);

// ── validation ───────────────────────────────────────────────────────────────
const problems = [];
const entries = Object.values(cores);
const relicEntries = Object.values(relicCores);
if (entries.length !== 558) problems.push(`expected 558 cores, got ${entries.length}`);
if (relicEntries.length !== 558) problems.push(`expected 558 relic cores, got ${relicEntries.length}`);
const realClasses = Object.keys(classes).filter((id) => id !== '0');
if (realClasses.length !== 30) problems.push(`expected 30 classes, got ${realClasses.length}`);
if (!classes['0']) problems.push('missing Chaos (PCClass 0) group');
for (const [id, core] of Object.entries(cores)) {
  if (core.points.join(',') !== POINT_ORDER.join(',')) {
    problems.push(`core ${id} (${core.name}) points: ${core.points.join(',')}`);
  }
  const relic = relicCores[id];
  if (!relic) problems.push(`core ${id} (${core.name}) has no relic row`);
  else if (relic.points.join(',') !== POINT_ORDER.join(',')) {
    problems.push(`relic core ${id} (${relic.name}) points: ${relic.points.join(',')}`);
  }
}
// spot check: Berserker "Combination" Ancient core, 17p → +16.0% (maxroll: +14/16%)
const combo = entries.find((c) => c.name === 'Combination');
if (!combo || !/\b16\.0%/.test(combo.effects['17'] || '')) {
  problems.push(`Combination 17p sanity check failed: ${combo ? combo.effects['17'] : 'not found'}`);
}
for (const core of [...entries, ...relicEntries]) {
  if (core.name.startsWith('tip.name.core_')) problems.push(`core ${core.name} name not localized`);
}

// ── sets: which three sets belong to each spec ──────────────────────────────
// Within each class and type the cores are ordered by id, so position i gives
// the same set across types: six Sun/Moon/Star triples per class. The game
// data has no spec field, so each spec is anchored to one of its Sun cores
// (scripts/data/arkgrid-spec-anchors.json). The anchor's set half is the
// spec's half; the class's other spec gets the other half.
const TYPES = ['sun', 'moon', 'star'];
const ANCHORS = JSON.parse(readFileSync(join(ROOT, 'scripts', 'data', 'arkgrid-spec-anchors.json'), 'utf8'));
const slugOf = (name) => name.toLowerCase().replace(/\s+/g, '');
const classSets = {};
for (const [id, group] of Object.entries(classes)) {
  if (id === '0') continue;
  const byType = Object.fromEntries(TYPES.map((t) => [t, group.cores.filter((c) => cores[c].type === t)]));
  const counts = TYPES.map((t) => byType[t].length);
  if (counts.some((n) => n !== 6)) {
    problems.push(`${group.name}: expected 6 cores per type, got ${counts.join('/')}`);
    continue;
  }
  classSets[slugOf(group.name)] = Array.from({ length: 6 }, (_, i) => TYPES.map((t) => byType[t][i]));
}

const sets = {};
for (const slug of Object.keys(classSets)) {
  const specIds = Object.keys(ANCHORS).filter((id) => id.split('/')[0] === slug);
  if (specIds.length !== 2) {
    problems.push(`${slug}: expected 2 anchors in arkgrid-spec-anchors.json, got ${specIds.length}`);
    continue;
  }
  const halves = specIds.map((id) => {
    const at = classSets[slug].findIndex((triple) => cores[triple[0]].name === ANCHORS[id]);
    if (at < 0) problems.push(`${id}: anchor "${ANCHORS[id]}" is not a ${slug} Sun core`);
    return at;
  });
  if (halves.some((at) => at < 0) || Math.floor(halves[0] / 3) === Math.floor(halves[1] / 3)) {
    problems.push(`${slug}: both specs anchor to the same half of the sets (${halves.join(', ')})`);
    continue;
  }
  specIds.forEach((id, i) => {
    const first = Math.floor(halves[i] / 3) * 3;
    sets[id] = classSets[slug].slice(first, first + 3);
  });
}
for (const id of Object.keys(ANCHORS)) if (!sets[id]) problems.push(`no sets for ${id}`);
const reflux = sets['sorceress/reflux']?.[0]?.map((c) => cores[c].name).join('|');
if (reflux !== 'Bias|Current|Lightning Blaze') problems.push(`Sorceress reflux set 1 check failed: ${reflux}`);

mkdirSync(dirname(OUT), { recursive: true });
const payload = { classes, cores, relicCores };
writeFileSync(OUT, JSON.stringify(payload, null, 1) + '\n', 'utf8');
writeFileSync(SETS_OUT, JSON.stringify(sets, null, 1) + '\n', 'utf8');

console.log(`wrote ${OUT} (${(JSON.stringify(payload).length / 1024).toFixed(1)} KB)`);
console.log(`cores: ${entries.length}  classes: ${realClasses.length}  chaos: ${classes['0']?.cores.length ?? 0}`);
if (dynamic.size) {
  console.log(`\ndynamic (player-dependent) fragments, kept as [\u2026]: ${dynamic.size}`);
  for (const t of dynamic) console.log('  ' + t);
}
const uniqueWarnings = [...new Set(warnings)];
if (uniqueWarnings.length) {
  console.log(`\nwarnings (${uniqueWarnings.length}):`);
  for (const w of uniqueWarnings.slice(0, 40)) console.log('  ' + w);
}
if (problems.length) {
  console.log('\nVALIDATION FAILED:');
  for (const p of problems) console.log('  x ' + p);
  process.exitCode = 1;
} else {
  console.log('\nvalidation OK');
}
