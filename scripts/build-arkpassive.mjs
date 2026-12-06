#!/usr/bin/env node
/**
 * Builds src/data/arkpassive-nodes.json from the Lost Ark game database
 * dumps in gamedata/ (opened read-only; nothing in gamedata/ is ever
 * modified).
 *
 * One entry per Ark Passive node — 694 in total (every class's Enlightenment
 * and Leap trees plus the class-agnostic Evolution nodes) — holding:
 *
 *   classes   PCClass → display name ("405" → "Souleater"), "0" → "Chaos"
 *   nodes     keyed by node id:
 *     name      localized node name
 *   class     PCClass (0 = class-agnostic)
 *   tree      evolution | enlightenment | leap   (ArkPassive.Group 0/1/2)
 *   tier      0-based tier inside the tree
 *   icon      icon slug, e.g. "ark_passive_se_1"
 *   cdn       https://cdn.ags.lol/icon/<slug>.png
 *   image     local copy under public/images/passive/ (fetched on first run)
 *   maxLevel  number of activation levels
 *   levels    { "1": "<colored html>", … } effect text at each level
 *
 * The first run downloads every icon that is not already on disk (existing
 * .webp files from the reference site are reused); pass --no-download to
 * skip the network step.
 *
 * Usage: node scripts/build-arkpassive.mjs [--no-download]
 */
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRenderer, stripTags } from './lib/render-game-text.mjs';
import { createClassNameResolver } from './lib/class-names.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GAME = join(ROOT, 'gamedata');
const OUT = join(ROOT, 'src', 'data', 'arkpassive-nodes.json');
const ICON_DIR = join(ROOT, 'public', 'images', 'passive');
const ICON_CDN = 'https://cdn.ags.lol/icon';

const TREES = ['evolution', 'enlightenment', 'leap']; // ArkPassive.Group 0/1/2
const EXPECTED_NODES = 694;
const EXPECTED_LEVELS = 2631;

const download = !process.argv.includes('--no-download');
const open = (file) => new DatabaseSync(join(GAME, file), { readOnly: true });

const dbPassive = open('EFTable_ArkPassive.db');
const dbOption = open('EFTable_ArkPassiveOption.db');
const dbMsg = open('EFTable_GameMsg.db');
const dbSkillBuff = open('EFTable_SkillBuff.db');
const dbPC = open('EFTable_PC.db');

/** $TABLE_<NAME> tokens → [database, table] */
const TABLES = {
  COMBATEFFECT: [open('EFTable_CombatEffect.db'), 'CombatEffect'],
  SKILLBUFF: [dbSkillBuff, 'SkillBuff'],
  ADDONSKILLFEATURE: [open('EFTable_AddonSkillFeature.db'), 'AddonSkillFeature'],
  SKILLEFFECT: [open('EFTable_SkillEffect.db'), 'SkillEffect'],
  ABILITYFEATURE: [open('EFTable_AbilityFeature.db'), 'AbilityFeature'],
  ARKPASSIVEOPTION: [dbOption, 'ArkPassiveOption'],
  PC: [open('EFTable_PC.db'), 'PC'],
};

const warnings = [];
const dynamic = new Set(); // unresolvable (player-dependent) fragments
const { renderEffect } = createRenderer({
  tables: TABLES,
  skillBuffDb: dbSkillBuff,
  onWarning: (w) => warnings.push(w),
  dynamic,
});

// ── localization strings ────────────────────────────────────────────────────
function local(key) {
  const row = dbMsg.prepare('SELECT MSG FROM GameMsg_English WHERE KEY = ?').get(key);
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

const className = createClassNameResolver({ dbMsg, dbPC, onWarning: (w) => warnings.push(w) });

// ── icons ───────────────────────────────────────────────────────────────────
function slugOf(row) {
  if (!row.Icon) return null;
  return `${row.Icon}_${row.IconIndex}`.toLowerCase();
}

function localIconPath(slug) {
  for (const ext of ['webp', 'png']) {
    if (existsSync(join(ICON_DIR, `${slug}.${ext}`))) return `images/passive/${slug}.${ext}`;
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

async function ensureIcons(nodes) {
  const slugs = [...new Set(Object.values(nodes).map((n) => n.icon).filter(Boolean))];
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
const rows = dbPassive
  .prepare(
    `SELECT PrimaryKey, SecondaryKey, Name, "Desc", PCClass, "Group" AS grp, Tier,
            MaxActivateLevel, Icon, IconIndex
       FROM ArkPassive ORDER BY PrimaryKey, SecondaryKey`
  )
  .all();

const nodes = {};
const byName = new Map();
let levels = 0;

for (const row of rows) {
  const id = String(row.PrimaryKey);
  const level = row.SecondaryKey;

  if (!nodes[id]) {
    const name = localized(row.Name, 'name');
    const tree = TREES[row.grp];
    if (!tree) warnings.push(`unknown Group ${row.grp} on node ${id}`);
    const icon = slugOf(row);

    nodes[id] = {
      name: name ?? id,
      class: row.PCClass,
      tree: tree ?? 'evolution',
      tier: row.Tier ?? null,
      icon,
      cdn: icon ? `${ICON_CDN}/${icon}.png` : null,
      image: icon ? localIconPath(icon) : null,
      maxLevel: row.MaxActivateLevel,
      levels: {},
    };
    if (name) {
      if (!byName.has(name)) byName.set(name, []);
      byName.get(name).push(id);
    }
  }

  const msg = local(row.Desc);
  if (msg === undefined) {
    warnings.push(`missing description key: ${row.Desc}`);
    continue;
  }
  const { html } = renderEffect(msg, row.Desc);
  nodes[id].levels[String(level)] = html;
  levels++;
}

// fill in image paths for icons that were downloaded during this run
for (const node of Object.values(nodes)) {
  if (node.icon && !node.image) node.image = localIconPath(node.icon);
}

// PCClass → display name, so guides can write class="Souleater"
const classes = {};
for (const node of Object.values(nodes)) {
  const id = String(node.class);
  if (!classes[id]) classes[id] = node.class === 0 ? 'Chaos' : className(node.class);
}

// ── icons on disk ───────────────────────────────────────────────────────────
mkdirSync(ICON_DIR, { recursive: true });
const icons = await ensureIcons(nodes);
for (const node of Object.values(nodes)) {
  if (node.icon && !node.image) node.image = localIconPath(node.icon);
}

// ── validation ──────────────────────────────────────────────────────────────
const problems = [];
const entries = Object.values(nodes);
if (entries.length !== EXPECTED_NODES) {
  problems.push(`expected ${EXPECTED_NODES} nodes, got ${entries.length}`);
}
if (levels !== EXPECTED_LEVELS) problems.push(`expected ${EXPECTED_LEVELS} level rows, got ${levels}`);

for (const node of entries) {
  if (node.name.startsWith('tip.name.')) problems.push(`node not localized: ${node.name}`);
  const count = Object.keys(node.levels).length;
  if (count !== node.maxLevel) {
    problems.push(`node ${node.name} has ${count} level texts but MaxActivateLevel ${node.maxLevel}`);
  }
  for (let lv = 1; lv <= node.maxLevel; lv++) {
    if (!node.levels[String(lv)]) problems.push(`node ${node.name} missing level ${lv}`);
  }
  if (!node.image && !node.cdn) problems.push(`node ${node.name} has no icon at all`);
}

// names shared by several nodes with *different* icons need an explicit id
const clashes = [];
for (const [name, ids] of byName) {
  const slugs = new Set(ids.map((id) => nodes[id].icon));
  if (slugs.size > 1) clashes.push(`${name} (${[...slugs].join(', ')})`);
}

// spot checks — "Crit" gains +50 per level, "Soul Affinity" is a Souleater
// Enlightenment node whose text comes out of ArkPassiveOption
const crit = entries.find((n) => n.name === 'Crit');
if (!crit || !/\+50/.test(stripTags(crit.levels['1'] || ''))) {
  problems.push(`Crit level 1 sanity check failed: ${crit ? crit.levels['1'] : 'not found'}`);
}
if (!crit || !/\+1,?500/.test(stripTags(crit.levels['30'] || ''))) {
  problems.push(`Crit level 30 sanity check failed: ${crit ? crit.levels['30'] : 'not found'}`);
}
const soulAffinity = entries.find((n) => n.name === 'Soul Affinity');
if (!soulAffinity || !/Crit Rate/.test(stripTags(soulAffinity.levels['1'] || ''))) {
  problems.push(`Soul Affinity sanity check failed: ${soulAffinity ? soulAffinity.levels['1'] : 'not found'}`);
}

mkdirSync(dirname(OUT), { recursive: true });
const payload = { classes, nodes };
writeFileSync(OUT, JSON.stringify(payload, null, 1) + '\n', 'utf8');

if (Object.keys(classes).length !== 31) {
  problems.push(`expected 31 class groups (30 classes + Chaos), got ${Object.keys(classes).length}`);
}
if (!Object.values(classes).includes('Souleater')) problems.push('Souleater missing from class names');
for (const [id, name] of Object.entries(classes)) {
  if (/^Class \d+$/.test(name)) problems.push(`unresolved class name for PCClass ${id}`);
}

console.log(`wrote ${OUT} (${(JSON.stringify(payload).length / 1024).toFixed(1)} KB)`);
console.log(
  `nodes: ${entries.length}  levels: ${levels}  names: ${byName.size}  classes: ${Object.keys(classes).length}  ` +
    `trees: ${TREES.map((t) => `${t}=${entries.filter((n) => n.tree === t).length}`).join(' ')}`
);
console.log(
  `icons: ${icons.total} unique  on disk: ${entries.filter((n) => n.image).length}/${entries.length}  ` +
    `downloaded: ${icons.downloaded}  failed: ${icons.failed}`
);
if (clashes.length) {
  console.log(`\nnames used by several nodes with different icons (${clashes.length}) — pass an explicit id:`);
  for (const c of clashes) console.log('  ' + c);
}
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
