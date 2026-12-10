#!/usr/bin/env node
/**
 * Builds the item database from the Lost Ark game database dumps in gamedata/
 * (opened read-only; nothing in gamedata/ is ever modified).
 *
 * Every row of `Item` that has a localized name and an icon is kept — gear,
 * consumables, materials, quest and event items alike. Rows that are identical
 * in name, icon, grade and description (gear variants that differ only in
 * internal ids) are merged into one entry, keeping the lowest PrimaryKey.
 *
 * Output (both generated, both read at build time only):
 *
 *   src/data/items-index.json   name → { bucket, ids }
 *                               every display name, mapped to its entry ids
 *   src/data/items/<bucket>.json   id → { name, grade, icon, cdn, description }
 *                               entries grouped by the first character of the
 *                               name (a–z, digits, other) to keep file counts low
 *
 * Icons are hot-linked from the AGS CDN (`https://cdn.ags.lol/icon/<slug>.png`),
 * never copied into public/. Items are deliberately never added to the search
 * index (src/lib/searchIndex.ts), so they stay findable only through references.
 *
 * Usage:
 *   node scripts/build-items.mjs [--check-cdn]
 *
 *   --check-cdn  HEAD every distinct icon URL on the CDN and report misses (slow).
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRenderer, stripTags } from './lib/render-game-text.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GAME = join(ROOT, 'gamedata');
const INDEX_OUT = join(ROOT, 'src', 'data', 'items-index.json');
const SHARD_DIR = join(ROOT, 'src', 'data', 'items');
const ICON_CDN = 'https://cdn.ags.lol/icon';

const checkCdn = process.argv.includes('--check-cdn');
const open = (file) => new DatabaseSync(join(GAME, file), { readOnly: true });

const dbItem = open('EFTable_Item.db');
const dbMsg = open('EFTable_GameMsg.db');
const dbArkGemProcess = open('EFTable_ArkGridGemProcess.db');
const dbArkGem = open('EFTable_ArkGridGem.db');
const dbSkillBuff = open('EFTable_SkillBuff.db');

/** $TABLE_<NAME> tokens → [database, table] */
const TABLES = {
  COMBATEFFECT: [open('EFTable_CombatEffect.db'), 'CombatEffect'],
  SKILLBUFF: [dbSkillBuff, 'SkillBuff'],
  ADDONSKILLFEATURE: [open('EFTable_AddonSkillFeature.db'), 'AddonSkillFeature'],
  SKILLEFFECT: [open('EFTable_SkillEffect.db'), 'SkillEffect'],
  SKILLEFFECTVARIABLE: [open('EFTable_SkillEffectVariable.db'), 'SkillEffectVariable'],
  ABILITYFEATURE: [open('EFTable_AbilityFeature.db'), 'AbilityFeature'],
  PC: [open('EFTable_PC.db'), 'PC'],
};

const warnings = [];
const dynamic = new Set();
const { renderEffect } = createRenderer({
  tables: TABLES,
  skillBuffDb: dbSkillBuff,
  msgDb: dbMsg,
  onWarning: (w) => warnings.push(w),
  dynamic,
});

// ── localization strings ────────────────────────────────────────────────────
// Same lookup as build-skills.mjs: exact key first (indexed), then a
// case-insensitive scan only when the key is missing.
const msgCache = new Map();
const exactStmt = dbMsg.prepare('SELECT MSG FROM GameMsg_English WHERE KEY = ?');
const nocaseStmt = dbMsg.prepare('SELECT MSG FROM GameMsg_English WHERE KEY = ? COLLATE NOCASE');

function local(key) {
  if (msgCache.has(key)) return msgCache.get(key);
  let row = exactStmt.get(key);
  if (!row) row = nocaseStmt.get(key);
  const msg = row ? row.MSG : undefined;
  msgCache.set(key, msg);
  return msg;
}

/** Bucket shard for a name: first letter, `digits`, or `other`. */
function bucketOf(name) {
  const first = name.trim().charAt(0).toLowerCase();
  if (/[a-z]/.test(first)) return first;
  if (/[0-9]/.test(first)) return 'digits';
  return 'other';
}

// ── build ───────────────────────────────────────────────────────────────────
const rows = dbItem
  .prepare(
    `SELECT PrimaryKey, Name, "Desc", Icon, IconIndex, Grade, ArkGridGemId
       FROM Item
      WHERE Name <> '' AND Icon <> ''
      ORDER BY PrimaryKey`
  )
  .all();

// Astrogem processing attempts, keyed by the item's PrimaryKey. Each rarity of
// an astrogem is its own item row, so the count differs per grade.
const processAttempts = new Map(
  dbArkGemProcess
    .prepare('SELECT PrimaryKey, ProcessCount FROM ArkGridGemProcess WHERE ProcessCount > 0')
    .all()
    .map((row) => [row.PrimaryKey, row.ProcessCount])
);

// Astrogem willpower cost: Item.ArkGridGemId points at the gem's ArkGridGem row,
// whose BaseGemPoint is the Required Willpower shown in the game.
const gemWillpower = new Map(
  dbArkGem
    .prepare('SELECT PrimaryKey, BaseGemPoint FROM ArkGridGem WHERE BaseGemPoint > 0')
    .all()
    .map((row) => [row.PrimaryKey, row.BaseGemPoint])
);

const groups = new Map();
let unlocalized = 0;
let missingDescription = 0;

for (const row of rows) {
  const nameMsg = local(row.Name);
  const name = nameMsg === undefined ? '' : stripTags(nameMsg).trim();
  if (!name) {
    unlocalized++;
    continue;
  }

  const slug = `${row.Icon}_${row.IconIndex}`.toLowerCase();

  let description = '';
  if (row.Desc) {
    const msg = local(row.Desc);
    if (msg === undefined) missingDescription++;
    else description = renderEffect(msg, row.Desc).html;
  }

  const attempts = processAttempts.get(row.PrimaryKey);
  const willpower = gemWillpower.get(row.ArkGridGemId);
  const key = [name, slug, row.Grade, description, attempts ?? '', willpower ?? ''].join('\u0001');
  if (groups.has(key)) continue;
  groups.set(key, {
    id: String(row.PrimaryKey),
    name,
    grade: row.Grade,
    icon: slug,
    cdn: `${ICON_CDN}/${slug}.png`,
    description,
    ...(attempts ? { attempts } : {}),
    ...(willpower ? { willpower } : {}),
  });
}

const shards = new Map();
const names = {};
for (const entry of groups.values()) {
  const bucket = bucketOf(entry.name);
  if (!shards.has(bucket)) shards.set(bucket, {});
  shards.get(bucket)[entry.id] = {
    name: entry.name,
    grade: entry.grade,
    icon: entry.icon,
    cdn: entry.cdn,
    description: entry.description,
    ...(entry.attempts ? { attempts: entry.attempts } : {}),
    ...(entry.willpower ? { willpower: entry.willpower } : {}),
  };
  if (!names[entry.name]) names[entry.name] = { bucket, ids: [] };
  names[entry.name].ids.push(entry.id);
}

// ── validation ──────────────────────────────────────────────────────────────
const problems = [];
if (!groups.size) problems.push('no items were built');
for (const entry of groups.values()) {
  if (!entry.name) problems.push(`item ${entry.id} has no name`);
  if (!entry.icon || entry.icon.endsWith('_')) problems.push(`item ${entry.id} (${entry.name}) has no icon`);
}

// Order Astrogem: Stability is 5 / 7 / 9 attempts at Uncommon / Rare / Epic
// (grades 1 / 2 / 3), matching the Maxroll Ark Grid guide. The name is shared
// with other rows, so only the rows that carry a count are compared.
const expectedAttempts = { 1: 5, 2: 7, 3: 9 };
const stability = [...groups.values()].filter((entry) => entry.name === 'Order Astrogem: Stability');
for (const entry of stability) {
  if (entry.attempts === undefined) continue;
  const expected = expectedAttempts[entry.grade];
  if (entry.attempts !== expected) problems.push(`Stability grade ${entry.grade} has ${entry.attempts} attempts, expected ${expected ?? 'none'}`);
}
for (const [grade, count] of Object.entries(expectedAttempts)) {
  if (!stability.some((entry) => entry.grade === Number(grade) && entry.attempts === count)) {
    problems.push(`no Stability entry at grade ${grade} with ${count} attempts`);
  }
}

const gradeCounts = {};
for (const entry of groups.values()) gradeCounts[entry.grade] = (gradeCounts[entry.grade] ?? 0) + 1;

// ── write ───────────────────────────────────────────────────────────────────
rmSync(SHARD_DIR, { recursive: true, force: true });
mkdirSync(SHARD_DIR, { recursive: true });
let shardBytes = 0;
for (const [bucket, entries] of shards) {
  const text = JSON.stringify(entries) + '\n';
  shardBytes += text.length;
  writeFileSync(join(SHARD_DIR, `${bucket}.json`), text, 'utf8');
}
const indexText = JSON.stringify(names) + '\n';
writeFileSync(INDEX_OUT, indexText, 'utf8');

console.log(`wrote ${INDEX_OUT} (${(indexText.length / 1024).toFixed(1)} KB)`);
console.log(`wrote ${shards.size} shards in ${SHARD_DIR} (${(shardBytes / 1024 / 1024).toFixed(2)} MB)`);
console.log(
  `item rows: ${rows.length}  unlocalized: ${unlocalized}  entries: ${groups.size}  ` +
    `names: ${Object.keys(names).length}  missing description keys: ${missingDescription}`
);
console.log(
  'grades: ' +
    Object.entries(gradeCounts)
      .map(([grade, count]) => `${grade}=${count}`)
      .join(' ')
);
const uniqueWarnings = [...new Set(warnings)];
if (uniqueWarnings.length) {
  console.log(`\nwarnings (${uniqueWarnings.length}):`);
  for (const w of uniqueWarnings.slice(0, 40)) console.log('  ' + w);
}
if (dynamic.size) {
  console.log(`\ndynamic (player-dependent) fragments, kept as […]: ${dynamic.size}`);
}
if (problems.length) {
  console.log('\nVALIDATION FAILED:');
  for (const p of problems.slice(0, 40)) console.log('  x ' + p);
  process.exitCode = 1;
} else {
  console.log('\nvalidation OK');
}

// ── optional: verify every icon exists on the CDN ───────────────────────────
if (checkCdn) {
  const slugs = [...new Set([...groups.values()].map((entry) => entry.icon))];
  let next = 0;
  const missing = [];
  const workers = Array.from({ length: 12 }, async () => {
    while (next < slugs.length) {
      const slug = slugs[next++];
      try {
        const res = await fetch(`${ICON_CDN}/${slug}.png`, { method: 'HEAD' });
        if (!res.ok) missing.push(`${slug} (${res.status})`);
      } catch {
        missing.push(`${slug} (network error)`);
      }
    }
  });
  await Promise.all(workers);
  console.log(`\nCDN check: ${slugs.length - missing.length}/${slugs.length} icons OK`);
  for (const m of missing.slice(0, 100)) console.log('  missing ' + m);
  if (missing.length) process.exitCode = 1;
}
