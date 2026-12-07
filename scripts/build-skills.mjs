#!/usr/bin/env node
/**
 * Builds src/data/skills.json from the Lost Ark game database dumps in
 * gamedata/ (opened read-only; nothing in gamedata/ is ever modified).
 *
 * One entry per skill — every skill that has a localized name and an icon
 * (2,658 of the 42,960 rows in Skill carry both a name key and an icon;
 * internal entries whose name never made it into GameMsg are skipped) —
 * holding:
 *
 *   classes    LearnClass → display name ("405" → "Souleater")
 *   skills     keyed by skill id:
 *     name      localized skill name
 *     class     LearnClass (0 = shared between classes)
 *     icon      icon slug, e.g. "se_skill_01_15"
 *     cdn       https://cdn.ags.lol/icon/<slug>.png  (icons are hot-linked,
 *               never copied into public/ — there are far too many of them)
 *     maxLevel  highest SecondaryKey (20 for most levelable skills)
 *     cooldown  seconds (0 when the skill has no cooldown)
 *     subtype   IdentityCategory code (class subtype such as Holy or Ghast; 0 = none).
 *               Labels live in src/lib/skillSubtype.ts.
 *     combat    raw combat codes from the Skill table, constant across levels:
 *               weakPoint (Weak Point Lv.), stagger (Stiffness tooltip type),
 *               superArmor, directionalAttack, counterAttack.
 *               Labels live in src/lib/skillCombat.ts.
 *     levels    effect text at each level, game colors as HTML, indexed
 *               from level 1 (levels[0] = level 1)
 *
 * Effect text is evaluated per level: <$TABLE_SKILLEFFECT …/> reads the row
 * for that level, and damage macros (<$MACRO magic_ch …/>) are expanded
 * through their GameMsg templates with Mokokompendium's compendium
 * convention — a fixed 140,000 attack power, damage addend/rate 0 — so the
 * numbers match their published tooltips exactly (Death Yard L20 = 733,422).
 *
 * Usage:
 *   node scripts/build-skills.mjs [--check-cdn]
 *
 *   --check-cdn  HEAD every icon URL on the CDN and report misses (slow).
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRenderer, stripTags, COMPENDIUM_ATTACK_POWER } from './lib/render-game-text.mjs';
import { createClassNameResolver } from './lib/class-names.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GAME = join(ROOT, 'gamedata');
const OUT = join(ROOT, 'src', 'data', 'skills.json');
const ICON_CDN = 'https://cdn.ags.lol/icon';

const EXPECTED_SKILLS = 2658;
const checkCdn = process.argv.includes('--check-cdn');

/** Icons the CDN does not serve (verified 2026-06) — reported, not failures:
 *  two "Perfect Block" rank icons and three NPC/quest skills. */
const CDN_KNOWN_MISSING = new Set([
  'ac_skill_01_0',
  'bd_skill_01_0',
  'po_skill_01_108',
  'po_skill_01_109',
  'po_skill_01_110',
]);

const open = (file) => new DatabaseSync(join(GAME, file), { readOnly: true });

const dbSkill = open('EFTable_Skill.db');
const dbMsg = open('EFTable_GameMsg.db');
const dbPC = open('EFTable_PC.db');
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
const dynamic = new Set(); // unresolvable (player-dependent) fragments
const { renderEffect } = createRenderer({
  tables: TABLES,
  skillBuffDb: dbSkillBuff,
  msgDb: dbMsg,
  convention: 'compendium',
  onWarning: (w) => warnings.push(w),
  dynamic,
});

// ── localization strings ────────────────────────────────────────────────────
// KEY is the primary key of GameMsg_English: exact lookups hit the index
// (0 ms), while COLLATE NOCASE forces a full scan of 700k rows (132 ms) —
// so try the exact key first, memoize, and only fall back to a case-insensitive
// search when the exact key is missing (a handful of keys differ in case).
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

function localized(key, what) {
  const msg = local(key);
  if (msg === undefined) {
    warnings.push(`missing ${what} key: ${key}`);
    return undefined;
  }
  return stripTags(msg);
}

const className = createClassNameResolver({ dbMsg, dbPC, onWarning: (w) => warnings.push(w) });

// ── build ───────────────────────────────────────────────────────────────────
const rows = dbSkill
  .prepare(
    `SELECT PrimaryKey, SecondaryKey, Name, "Desc", Icon, IconIndex, LearnClass, Cooltime,
            PartsAttackLevelTooltip, StiffnessTooltipType, SuperArmorTooltip,
            DirectionalAttackTooltipType, CounterAttackTooltipType, IdentityCategory
       FROM Skill
      WHERE Name LIKE ? AND Icon != ?
      ORDER BY PrimaryKey, SecondaryKey`
  )
  .all('tip.%', '');

const byId = {};
for (const row of rows) (byId[row.PrimaryKey] = byId[row.PrimaryKey] || []).push(row);

const skills = {};
const byName = new Map();
let levelsRendered = 0;
let skippedUnlocalized = 0;
let withoutDescription = 0;

for (const [id, group] of Object.entries(byId)) {
  const base = group[0];
  const top = group[group.length - 1];
  const maxLevel = top.SecondaryKey;
  const slug = `${base.Icon}_${base.IconIndex}`.toLowerCase();

  const name = localized(base.Name, 'name');
  // skills whose name never made it into GameMsg are internal entries — they
  // cannot be referenced by a guide, so leave them out entirely
  if (name === undefined || !name.trim()) {
    skippedUnlocalized++;
    continue;
  }

  const levels = [];
  let described = false;
  for (let level = 1; level <= maxLevel; level++) {
    const row = group.find((r) => r.SecondaryKey === level) ?? base;
    const descKey = row.Desc || base.Desc;
    if (!descKey) {
      // stance/identity toggles such as "Deathlord Mode" have no tooltip text
      levels.push('');
      continue;
    }
    const msg = local(descKey);
    if (msg === undefined) {
      if (!warnings.includes(`missing description key: ${descKey}`)) {
        warnings.push(`missing description key: ${descKey}`);
      }
      levels.push('');
      continue;
    }
    levels.push(renderEffect(msg, descKey, { level }).html);
    levelsRendered++;
    described = true;
  }
  if (!described) withoutDescription++;

  skills[id] = {
    name,
    class: base.LearnClass,
    icon: slug,
    cdn: `${ICON_CDN}/${slug}.png`,
    maxLevel,
    cooldown: Math.round((base.Cooltime || 0) / 1000),
    subtype: base.IdentityCategory,
    combat: {
      weakPoint: base.PartsAttackLevelTooltip,
      stagger: base.StiffnessTooltipType,
      superArmor: base.SuperArmorTooltip,
      directionalAttack: base.DirectionalAttackTooltipType,
      counterAttack: base.CounterAttackTooltipType,
    },
    levels,
  };
  if (byName.has(name)) byName.get(name).push(id);
  else byName.set(name, [id]);
}

// PCClass → display name, so guides can pin class-specific duplicates
const classes = { 0: 'Common' };
for (const skill of Object.values(skills)) {
  if (skill.class !== 0 && !classes[skill.class]) classes[skill.class] = className(skill.class);
}

// ── validation ──────────────────────────────────────────────────────────────
const problems = [];
const entries = Object.values(skills);
if (entries.length + skippedUnlocalized !== EXPECTED_SKILLS) {
  problems.push(
    `expected ${EXPECTED_SKILLS} skills, got ${entries.length} (+${skippedUnlocalized} unlocalized)`
  );
}
for (const [id, skill] of Object.entries(skills)) {
  if (!skill.name || skill.name.startsWith('tip.')) problems.push(`skill ${id} name not localized`);
  if (!skill.levels.length) problems.push(`skill ${skill.name} (${id}) has no levels`);
  if (skill.levels.length !== skill.maxLevel) {
    problems.push(`skill ${skill.name} (${id}) has ${skill.levels.length} levels, expected ${skill.maxLevel}`);
  }
  if (!skill.icon || skill.icon.endsWith('_')) problems.push(`skill ${skill.name} (${id}) has no icon`);
}

// names shared by several skills — resolution needs `class` or `id` when the
// icons differ (mostly vehicle/NPC variants such as "Dash" and "Roll")
const clashes = [];
for (const [name, ids] of byName) {
  if (ids.length < 2) continue;
  const slugs = new Set(ids.map((i) => skills[i].icon));
  if (slugs.size > 1) clashes.push(`${name} (${[...slugs].slice(0, 4).join(', ')}${slugs.size > 4 ? ', …' : ''})`);
}

// spot checks against Mokokompendium's published numbers:
// Death Yard at level 12 = 494,400 and at level 20 = 733,422 damage
const deathYard = entries.find((s) => s.name === 'Death Yard');
if (!deathYard) problems.push('Death Yard not found');
else {
  const l12 = deathYard.levels[11] || '';
  const l20 = deathYard.levels[19] || '';
  if (!/494,400/.test(stripTags(l12))) problems.push(`Death Yard L12 sanity check failed: ${l12}`);
  if (!/733,422/.test(stripTags(l20))) problems.push(`Death Yard L20 sanity check failed: ${l20}`);
  if (deathYard.maxLevel !== 20) problems.push(`Death Yard max level ${deathYard.maxLevel}`);
}

// ── optional: verify every icon exists on the CDN ───────────────────────────
async function checkIcons() {
  const slugs = [...new Set(entries.map((s) => s.icon))];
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
  const known = missing.filter((m) => CDN_KNOWN_MISSING.has(m.split(' ')[0]));
  const unknown = missing.filter((m) => !CDN_KNOWN_MISSING.has(m.split(' ')[0]));
  console.log(`\nCDN check: ${slugs.length - missing.length}/${slugs.length} icons OK`);
  if (known.length) {
    console.log(`known missing (${known.length}):`);
    for (const m of known) console.log('  ' + m);
  }
  if (unknown.length) {
    console.log(`unexpectedly missing (${unknown.length}):`);
    for (const m of unknown) console.log('  ' + m);
  }
  return unknown;
}

mkdirSync(dirname(OUT), { recursive: true });
const payload = { classes, skills };
writeFileSync(OUT, JSON.stringify(payload, null, 1) + '\n', 'utf8');

console.log(`wrote ${OUT} (${(JSON.stringify(payload).length / 1024).toFixed(1)} KB)`);
console.log(
  `skills: ${entries.length}  skipped (no localized name): ${skippedUnlocalized}  ` +
    `without description: ${withoutDescription}  levels rendered: ${levelsRendered}  ` +
    `classes: ${Object.keys(classes).length}  names: ${byName.size}  ` +
    `levelable (maxLevel>1): ${entries.filter((s) => s.maxLevel > 1).length}`
);
console.log(`attack power convention: ${COMPENDIUM_ATTACK_POWER.toLocaleString('en-US')}`);
if (clashes.length) {
  console.log(`\nnames used by several skills with different icons (${clashes.length}) — pass class or id:`);
  for (const c of clashes.slice(0, 20)) console.log('  ' + c);
  if (clashes.length > 20) console.log(`  … and ${clashes.length - 20} more`);
}
if (dynamic.size) {
  console.log(`\ndynamic (player-dependent) fragments, kept as [\u2026]: ${dynamic.size}`);
  for (const t of [...dynamic].slice(0, 15)) console.log('  ' + t);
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

if (checkCdn) {
  const missing = await checkIcons();
  if (missing.length) process.exitCode = 1;
}
