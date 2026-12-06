#!/usr/bin/env node
/**
 * Builds src/data/engravings.json from the Lost Ark game database dumps in
 * gamedata/ (opened read-only; nothing in gamedata/ is ever modified).
 *
 * One entry per engraving — 95 in total (43 combat + 52 class) — holding:
 *
 *   classes    PCClass → display name ("405" → "Souleater"), "0" → "Combat"
 *   engravings keyed by engraving id:
 *     name      localized engraving name
 *     class     ExclusiveClass (0 = combat engraving)
 *     type      combat | class
 *     maxLevel  always 3 (levels are SecondaryKey 1…3 in Ability)
 *     points    ability points needed at max level (5 per level → 15)
 *     icon      icon slug, e.g. "buff_71"
 *     cdn       https://cdn.ags.lol/icon/<slug>.png
 *     image     local copy under public/images/engravings/ (fetched on run)
 *     effect    effect text at max level, game colors as HTML
 *
 * The registry comes from EFTable_AbilityEngrave (the real engravings — the
 * Ability table carries another 68 unused "engrave" rows such as immunities
 * and negatives); names/descriptions/icons live in EFTable_Ability and are
 * localized through GameMsg (case-insensitive: the tables spell keys
 * differently, e.g. tip.name.ability_GRUDGE3 vs tip.name.ability_grudge3).
 *
 * The first run downloads every icon that is not already on disk; pass
 * --no-download to skip the network step.
 *
 * Usage: node scripts/build-engravings.mjs [--no-download]
 */
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRenderer, stripTags } from './lib/render-game-text.mjs';
import { createClassNameResolver } from './lib/class-names.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GAME = join(ROOT, 'gamedata');
const OUT = join(ROOT, 'src', 'data', 'engravings.json');
const ICON_DIR = join(ROOT, 'public', 'images', 'engravings');
const ICON_CDN = 'https://cdn.ags.lol/icon';

const EXPECTED_ENGRAVINGS = 95;
const EXPECTED_COMBAT = 43;
const EXPECTED_CLASS = 52;

const download = !process.argv.includes('--no-download');
const open = (file) => new DatabaseSync(join(GAME, file), { readOnly: true });

const dbAbility = open('EFTable_Ability.db');
const dbEngrave = open('EFTable_AbilityEngrave.db');
const dbMsg = open('EFTable_GameMsg.db');
const dbSkillBuff = open('EFTable_SkillBuff.db');

/** $TABLE_<NAME> tokens → [database, table] */
const TABLES = {
  COMBATEFFECT: [open('EFTable_CombatEffect.db'), 'CombatEffect'],
  SKILLBUFF: [dbSkillBuff, 'SkillBuff'],
  ADDONSKILLFEATURE: [open('EFTable_AddonSkillFeature.db'), 'AddonSkillFeature'],
  SKILLEFFECT: [open('EFTable_SkillEffect.db'), 'SkillEffect'],
  ABILITYFEATURE: [open('EFTable_AbilityFeature.db'), 'AbilityFeature'],
};

const warnings = [];
const dynamic = new Set(); // unresolvable (player-dependent) fragments
const { renderEffect } = createRenderer({
  tables: TABLES,
  skillBuffDb: dbSkillBuff,
  onWarning: (w) => warnings.push(w),
  dynamic,
});

// ── localization strings (keys differ in case between the two tables) ───────
function local(key) {
  const row = dbMsg.prepare('SELECT MSG FROM GameMsg_English WHERE KEY = ? COLLATE NOCASE').get(key);
  return row ? row.MSG : undefined;
}

function localized(key, what) {
  const msg = local(key);
  if (msg === undefined) {
    warnings.push(`missing ${what} key: ${key}`);
    return undefined;
  }
  return stripTags(msg);
}

const className = createClassNameResolver({ dbMsg, dbPC: open('EFTable_PC.db'), onWarning: (w) => warnings.push(w) });

// ── icons ───────────────────────────────────────────────────────────────────
function slugOf(row) {
  if (!row.Icon) return null;
  return `${row.Icon}_${row.IconIndex}`.toLowerCase();
}

function localIconPath(slug) {
  for (const ext of ['png', 'webp']) {
    if (existsSync(join(ICON_DIR, `${slug}.${ext}`))) return `images/engravings/${slug}.${ext}`;
  }
  return null;
}

async function fetchIcon(slug) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`${ICON_CDN}/${slug}.png`, {
        headers: { 'user-agent': 'nexus-template-data-generator' },
      });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 64) return buf;
      }
    } catch {
      /* retry below */
    }
    await new Promise((r) => setTimeout(r, 250 * attempt));
  }
  return null;
}

async function ensureIcons(entries) {
  const slugs = [...new Set(entries.map((e) => e.icon).filter(Boolean))];
  const missing = slugs.filter((slug) => localIconPath(slug) === null);
  if (!download) {
    if (missing.length) warnings.push(`${missing.length} icons not on disk (download skipped)`);
    return { downloaded: 0, failed: 0, total: slugs.length };
  }

  let next = 0;
  let downloaded = 0;
  let failed = 0;
  const workers = Array.from({ length: 8 }, async () => {
    while (next < missing.length) {
      const slug = missing[next++];
      const buf = await fetchIcon(slug);
      if (buf) {
        writeFileSync(join(ICON_DIR, `${slug}.png`), buf);
        downloaded++;
      } else {
        failed++;
        warnings.push(`icon download failed: ${slug} (${ICON_CDN}/${slug}.png)`);
      }
    }
  });
  await Promise.all(workers);
  return { downloaded, failed, total: slugs.length };
}

// ── build ───────────────────────────────────────────────────────────────────
const registryIds = dbEngrave
  .prepare('SELECT DISTINCT PrimaryKey AS id FROM AbilityEngrave ORDER BY PrimaryKey')
  .all()
  .map((r) => r.id);

const rows = dbAbility
  .prepare(
    `SELECT PrimaryKey, SecondaryKey, Name, "Desc", ReqPoint, AbilityType,
            ExclusiveClass, Icon, IconIndex, IsEngraveAbility
       FROM Ability WHERE IsEngraveAbility = 1 ORDER BY PrimaryKey, SecondaryKey`
  )
  .all()
  .filter((r) => registryIds.includes(r.PrimaryKey));

const byId = {};
for (const row of rows) (byId[row.PrimaryKey] = byId[row.PrimaryKey] || []).push(row);

const engravings = {};
const byName = new Map();

for (const id of registryIds) {
  const levels = byId[id];
  if (!levels || !levels.length) {
    warnings.push(`engraving ${id} missing from Ability`);
    continue;
  }
  const top = levels.reduce((a, b) => (b.SecondaryKey > a.SecondaryKey ? b : a));

  const name = localized(top.Name, 'name');
  const slug = slugOf(top);

  const entry = {
    name: name ?? String(id),
    class: top.ExclusiveClass,
    type: top.ExclusiveClass === 0 ? 'combat' : 'class',
    maxLevel: top.SecondaryKey,
    points: top.ReqPoint * top.SecondaryKey,
    icon: slug,
    cdn: slug ? `${ICON_CDN}/${slug}.png` : null,
    image: slug ? localIconPath(slug) : null,
    effect: '',
  };

  const msg = local(top.Desc);
  if (msg === undefined) warnings.push(`missing description key: ${top.Desc}`);
  else entry.effect = renderEffect(msg, top.Desc).html;

  engravings[String(id)] = entry;
  if (name) {
    if (byName.has(name)) byName.get(name).push(String(id));
    else byName.set(name, [String(id)]);
  }
}

// fill in image paths for icons downloaded during this run
for (const entry of Object.values(engravings)) {
  if (entry.icon && !entry.image) entry.image = localIconPath(entry.icon);
}

mkdirSync(ICON_DIR, { recursive: true });
const icons = await ensureIcons(Object.values(engravings));
for (const entry of Object.values(engravings)) {
  if (entry.icon && !entry.image) entry.image = localIconPath(entry.icon);
}

// PCClass → display name, so guides can tell combat/class engravings apart
const classes = { 0: 'Combat' };
for (const entry of Object.values(engravings)) {
  if (entry.class !== 0 && !classes[entry.class]) classes[entry.class] = className(entry.class);
}

// ── validation ──────────────────────────────────────────────────────────────
const problems = [];
const entries = Object.values(engravings);
if (entries.length !== EXPECTED_ENGRAVINGS) {
  problems.push(`expected ${EXPECTED_ENGRAVINGS} engravings, got ${entries.length}`);
}
const combat = entries.filter((e) => e.type === 'combat').length;
const classCount = entries.filter((e) => e.type === 'class').length;
if (combat !== EXPECTED_COMBAT) problems.push(`expected ${EXPECTED_COMBAT} combat engravings, got ${combat}`);
if (classCount !== EXPECTED_CLASS) problems.push(`expected ${EXPECTED_CLASS} class engravings, got ${classCount}`);

for (const [id, entry] of Object.entries(engravings)) {
  if (entry.name.startsWith('tip.')) problems.push(`engraving ${id} name not localized`);
  if (!entry.effect) problems.push(`engraving ${entry.name} (${id}) has no effect text`);
  if (entry.maxLevel !== 3) problems.push(`engraving ${entry.name} max level ${entry.maxLevel}`);
  if (!entry.image) problems.push(`engraving ${entry.name} has no icon on disk`);
}
for (const [name, ids] of byName) {
  if (ids.length > 1) problems.push(`duplicate engraving name "${name}" (${ids.join(', ')})`);
}

// spot checks — Grudge L3 is +20%/+20%, Adrenaline L3 caps at Crit Rate +15%
const grudge = entries.find((e) => e.name === 'Grudge');
if (!grudge || !/\+20%/.test(stripTags(grudge.effect)) || !/Incoming Damage \+20%/.test(stripTags(grudge.effect))) {
  problems.push(`Grudge sanity check failed: ${grudge ? grudge.effect : 'not found'}`);
}
const adrenaline = entries.find((e) => e.name === 'Adrenaline');
if (!adrenaline || !/Crit Rate \+15%/.test(stripTags(adrenaline.effect))) {
  problems.push(`Adrenaline sanity check failed: ${adrenaline ? adrenaline.effect : 'not found'}`);
}

mkdirSync(dirname(OUT), { recursive: true });
const payload = { classes, engravings };
writeFileSync(OUT, JSON.stringify(payload, null, 1) + '\n', 'utf8');

console.log(`wrote ${OUT} (${(JSON.stringify(payload).length / 1024).toFixed(1)} KB)`);
console.log(
  `engravings: ${entries.length} (combat ${combat}, class ${classCount})  ` +
    `classes: ${Object.keys(classes).length}  names: ${byName.size}`
);
console.log(
  `icons: ${icons.total} unique  on disk: ${entries.filter((e) => e.image).length}/${entries.length}  ` +
    `downloaded: ${icons.downloaded}  failed: ${icons.failed}`
);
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
