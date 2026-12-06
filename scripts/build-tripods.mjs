#!/usr/bin/env node
/**
 * Builds src/data/tripods.json from the Lost Ark game database dumps in
 * gamedata/ (opened read-only; nothing in gamedata/ is ever modified).
 *
 * One entry per skill tripod — 4,966 tripods across 636 skills — grouped by
 * skill and separated by tier:
 *
 *   skills: keyed by skill id:
 *     name    localized skill name
 *     tiers:  "1" | "2" | "3" → tripods in slot order, so the position in
 *             the array + 1 is the option number within that tier
 *             (Mokokompendium's `tripodnumber(slot)`)
 *       slot     SkillFeature.SecondaryKey (1…8)
 *       name     localized tripod name
 *       icon     icon slug, e.g. "tripod_tier_1_97"
 *       cdn      https://cdn.ags.lol/icon/<slug>.png
 *       image    local copy under public/images/tripods/ (fetched on run)
 *       effect   description at the skill's max level, game colors as HTML
 *
 * Tier comes from SkillFeature.IconPath (Tripod_Tier_1/2/3) — for one skill in
 * the whole table it disagrees with the slot-based rule, so the icon wins.
 * Each slot references exactly one description key; when rows carry two (a key
 * borrowed from another skill), the skill's own key `tripod_<skillId><slot>`
 * wins, otherwise the majority does.
 *
 * Usage: node scripts/build-tripods.mjs [--no-download]
 *
 *   --no-download  skip fetching missing icons from the CDN
 */
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRenderer, stripTags } from './lib/render-game-text.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GAME = join(ROOT, 'gamedata');
const OUT = join(ROOT, 'src', 'data', 'tripods.json');
const ICON_DIR = join(ROOT, 'public', 'images', 'tripods');
const ICON_CDN = 'https://cdn.ags.lol/icon';

const EXPECTED_SKILLS = 636;
const EXPECTED_TRIPODS = 4966;

const download = !process.argv.includes('--no-download');
const open = (file) => new DatabaseSync(join(GAME, file), { readOnly: true });

const dbFeature = open('EFTable_SkillFeature.db');
const dbSkill = open('EFTable_Skill.db');
const dbMsg = open('EFTable_GameMsg.db');
const dbSkillBuff = open('EFTable_SkillBuff.db');

/** $TABLE_<NAME> tokens → [database, table] */
const TABLES = {
  COMBATEFFECT: [open('EFTable_CombatEffect.db'), 'CombatEffect'],
  SKILLBUFF: [dbSkillBuff, 'SkillBuff'],
  ADDONSKILLFEATURE: [open('EFTable_AddonSkillFeature.db'), 'AddonSkillFeature'],
  SKILLEFFECT: [open('EFTable_SkillEffect.db'), 'SkillEffect'],
  SKILLEFFECTVARIABLE: [open('EFTable_SkillEffectVariable.db'), 'SkillEffectVariable'],
  ABILITYFEATURE: [open('EFTable_AbilityFeature.db'), 'AbilityFeature'],
  SKILLFEATURE: [dbFeature, 'SkillFeature'],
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

// ── localization strings (keys differ in case between the two tables) ───────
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

// ── icons ───────────────────────────────────────────────────────────────────
function localIconPath(slug) {
  for (const ext of ['png', 'webp']) {
    if (existsSync(join(ICON_DIR, `${slug}.${ext}`))) return `images/tripods/${slug}.${ext}`;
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

// ── helpers ─────────────────────────────────────────────────────────────────
/** Most frequent value; ties go to the first row (rows are SourceRow-ordered). */
function majority(values) {
  const counts = new Map();
  let best;
  let bestCount = 0;
  for (const v of values) {
    if (!v) continue;
    const n = (counts.get(v) || 0) + 1;
    counts.set(v, n);
    if (n > bestCount) {
      best = v;
      bestCount = n;
    }
  }
  return best;
}

// ── build ───────────────────────────────────────────────────────────────────
const maxLevelBySkill = new Map(
  dbSkill
    .prepare('SELECT PrimaryKey, MAX(SecondaryKey) AS m FROM Skill GROUP BY PrimaryKey')
    .all()
    .map((r) => [r.PrimaryKey, r.m])
);

const rows = dbFeature
  .prepare(
    `SELECT PrimaryKey, SecondaryKey, NameKey, DescKey, IconPath, IconIndex, SourceRow
       FROM SkillFeature ORDER BY PrimaryKey, SecondaryKey, SourceRow`
  )
  .all();

const grouped = new Map();
for (const row of rows) {
  let bySlot = grouped.get(row.PrimaryKey);
  if (!bySlot) {
    bySlot = new Map();
    grouped.set(row.PrimaryKey, bySlot);
  }
  let list = bySlot.get(row.SecondaryKey);
  if (!list) {
    list = [];
    bySlot.set(row.SecondaryKey, list);
  }
  list.push(row);
}

const skills = {};
let tripodCount = 0;
let mixedDescKeys = 0;
let missingNames = 0;
let missingEffects = 0;
let iconMismatches = 0;

for (const [skillId, bySlot] of grouped) {
  const slots = [...bySlot.keys()].sort((a, b) => a - b);
  const tiers = { 1: [], 2: [], 3: [] };

  const skillNameKey = dbSkill
    .prepare('SELECT Name FROM Skill WHERE PrimaryKey = ? ORDER BY SecondaryKey LIMIT 1')
    .get(skillId)?.Name;
  const skillName = skillNameKey ? local(skillNameKey) : undefined;
  if (skillName === undefined) warnings.push(`skill ${skillId}: name not localized`);

  for (const slot of slots) {
    const list = bySlot.get(slot);
    const nameKey = majority(list.map((r) => r.NameKey));

    // prefer the slot's own description key over one borrowed from another skill
    const ownKey = list.map((r) => r.DescKey).find((k) => k && k.includes(`tripod_${skillId}${slot}`));
    const distinctDesc = new Set(list.map((r) => r.DescKey).filter(Boolean));
    if (distinctDesc.size > 1) mixedDescKeys++;
    const descKey = ownKey || majority(list.map((r) => r.DescKey));

    const icon = majority(list.map((r) => `${r.IconPath}_${r.IconIndex}`)) || `${list[0].IconPath}_${list[0].IconIndex}`;
    const cut = icon.lastIndexOf('_');
    const iconPath = icon.slice(0, cut);
    const iconIndex = icon.slice(cut + 1);
    if (list.some((r) => `${r.IconPath}_${r.IconIndex}` !== icon)) {
      iconMismatches++;
      warnings.push(`skill ${skillId} slot ${slot}: rows disagree on the icon (kept ${icon})`);
    }

    let tier = Number((/(\d+)$/.exec(iconPath || '') || [])[1]);
    if (!tiers[tier]) {
      warnings.push(`skill ${skillId} slot ${slot}: unknown IconPath "${iconPath}"`);
      tier = 1;
    }

    const slug = icon.toLowerCase();
    const tripodName = nameKey ? local(nameKey) : undefined;
    if (tripodName === undefined) missingNames++;

    const effectMsg = descKey ? local(descKey) : undefined;
    let effect = '';
    if (effectMsg === undefined) {
      missingEffects++;
      if (descKey) warnings.push(`missing description key: ${descKey}`);
    } else {
      const level = maxLevelBySkill.get(skillId) ?? 1;
      effect = renderEffect(effectMsg, descKey, { level }).html;
    }

    tiers[tier].push({
      slot,
      name: stripTags(tripodName ?? ''),
      icon: slug,
      cdn: `${ICON_CDN}/${slug}.png`,
      image: localIconPath(slug),
      effect,
    });
    tripodCount++;
  }

  skills[String(skillId)] = { name: stripTags(skillName ?? ''), tiers };
}

mkdirSync(ICON_DIR, { recursive: true });
const allTripods = Object.values(skills).flatMap((s) => Object.values(s.tiers).flat());
const icons = await ensureIcons(allTripods);
// fill in image paths for icons downloaded during this run
for (const entry of Object.values(skills)) {
  for (const list of Object.values(entry.tiers)) {
    for (const tripod of list) {
      if (tripod.icon && !tripod.image) tripod.image = localIconPath(tripod.icon);
    }
  }
}

// ── validation ──────────────────────────────────────────────────────────────
const problems = [];
const entries = Object.values(skills);
if (entries.length !== EXPECTED_SKILLS) {
  problems.push(`expected ${EXPECTED_SKILLS} skills, got ${entries.length}`);
}
if (tripodCount !== EXPECTED_TRIPODS) {
  problems.push(`expected ${EXPECTED_TRIPODS} tripods, got ${tripodCount}`);
}
for (const [id, entry] of Object.entries(skills)) {
  if (!entry.name) warnings.push(`skill ${id}: no localized name`);
  for (const [tier, list] of Object.entries(entry.tiers)) {
    for (const tripod of list) {
      if (!tripod.icon || !tripod.icon.startsWith('tripod_tier_')) {
        problems.push(`skill ${entry.name} (${id}) tier ${tier} slot ${tripod.slot}: bad icon`);
      }
      if (!tripod.image) problems.push(`skill ${entry.name} (${id}) slot ${tripod.slot}: icon not on disk`);
    }
  }
}

// spot checks against Mokokompendium's published tripod descriptions
const deathYard = entries.find((s) => s.name === 'Death Yard');
if (!deathYard) problems.push('Death Yard not found');
else {
  const all = Object.values(deathYard.tiers).flat();
  const find = (name) => all.find((t) => t.name === name);
  const checks = [
    ['Damage Amplification', /\+6\.0%/],
    ['Nimble Movement', /\+18\.0%/],
    ['Weak Point Detection', /\+120\.0%/],
  ];
  for (const [name, pattern] of checks) {
    const tripod = find(name);
    if (!tripod) problems.push(`Death Yard / ${name} not found`);
    else if (!pattern.test(stripTags(tripod.effect))) {
      problems.push(`Death Yard / ${name} sanity check failed: ${tripod.effect}`);
    }
  }
}

mkdirSync(dirname(OUT), { recursive: true });
const payload = { skills };
writeFileSync(OUT, JSON.stringify(payload, null, 1) + '\n', 'utf8');

const perTier = { 1: 0, 2: 0, 3: 0 };
for (const entry of entries) for (const [tier, list] of Object.entries(entry.tiers)) perTier[tier] += list.length;

console.log(`wrote ${OUT} (${(JSON.stringify(payload).length / 1024).toFixed(1)} KB)`);
console.log(
  `skills: ${entries.length}  tripods: ${tripodCount}  ` +
    `tiers: ${JSON.stringify(perTier)}  ` +
    `icons: ${icons.total} unique  downloaded: ${icons.downloaded}  failed: ${icons.failed}`
);
console.log(
  `mixed description keys: ${mixedDescKeys}  unresolved names: ${missingNames}  ` +
    `unresolved effects: ${missingEffects}  icon mismatches: ${iconMismatches}`
);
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
