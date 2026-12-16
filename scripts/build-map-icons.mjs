#!/usr/bin/env node
/**
 * Builds the minimap icon list from the Lost Ark game database dumps in
 * gamedata/ (opened read-only; nothing in gamedata/ is ever modified).
 *
 * Output: src/data/map-icons.json
 *
 *   icons   id → display name, or "" when the game never names the icon
 *   names   display name → ids, best match first; several when it is ambiguous
 *
 * An id is the part of the CDN slug after `minimap_symbol_`, so "1_370" is
 * https://cdn.ags.lol/icon/minimap_symbol_1_370.png. One icon can have several
 * names (vendors share icons) and one name several icons (quest markers).
 * Greyed-out variants ("1_gray_370") are only reachable by id.
 *
 * Usage:
 *   node scripts/build-map-icons.mjs [--check-cdn]
 *
 *   --check-cdn  HEAD every icon URL on the CDN and report misses.
 */
import { DatabaseSync } from 'node:sqlite';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripTags } from './lib/render-game-text.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src', 'data', 'map-icons.json');
const ICON_CDN = 'https://cdn.ags.lol/icon';
const PREFIX = 'minimap_symbol_';

/** Icons the game references but the CDN does not serve (verified 2026-12). */
const CDN_KNOWN_MISSING = new Set(['1_112', '1_113']);

/** Names players use that the game data does not attach to an icon. */
const EXTRA_NAMES = {
  // No icon of its own: shares the Chaos Dungeon entrance.
  'Chaos Rift': '1_38',
  // The game calls these NPCs "Ark Grid Expert".
  'Ark Grid Mercenary': '1_569',
};

const checkCdn = process.argv.includes('--check-cdn');
const open = (table) => new DatabaseSync(join(ROOT, 'gamedata', `EFTable_${table}.db`), { readOnly: true });

const msgStmt = open('GameMsg').prepare('SELECT MSG FROM GameMsg_English WHERE KEY = ?');
/** Localized text of a message key, without markup or the [brackets] of NPC titles. */
function text(key) {
  if (!key || key === '0') return '';
  const raw = msgStmt.get(key)?.MSG ?? msgStmt.get(key.toLowerCase())?.MSG ?? '';
  return stripTags(raw).trim().replace(/^\[(.*)\]$/, '$1').trim();
}

/** "Minimap_Symbol_1_370.png" → "1_370"; undefined for empty cells. */
function iconId(file) {
  const slug = file?.toLowerCase().replace(/\.png$/, '');
  return slug?.startsWith(PREFIX) ? slug.slice(PREFIX.length) : undefined;
}

// Content names beat map filter names, which beat NPC titles.
const CONTENT = 1_000_000;
const FILTER = 1_000;
const NPC = 1;

/** id → Map(name → score) */
const icons = new Map();
function add(id, name, score) {
  if (!id || CDN_KNOWN_MISSING.has(id)) return;
  if (!icons.has(id)) icons.set(id, new Map());
  if (name) icons.get(id).set(name, (icons.get(id).get(name) ?? 0) + score);
}

const iconOfSymbol = new Map();
for (const row of open('MapSymbol').prepare('SELECT * FROM MapSymbol ORDER BY PrimaryKey').all()) {
  const id = iconId(row.IconName1);
  iconOfSymbol.set(row.PrimaryKey, id);
  const name = text(row.SubCategoryName);
  add(id, name, FILTER);
  // The second and third icon are overlays or greyed-out variants; only the
  // latter are named by the row.
  for (const file of [row.IconName2, row.IconName3]) {
    const extra = iconId(file);
    add(extra, extra?.includes('gray') ? name : '', FILTER);
  }
}
for (const row of open('IntegrateContentsList').prepare('SELECT * FROM IntegrateContentsList').all()) {
  add(iconId(row.IconSymbol), text(row.ContentsNameString), CONTENT);
}
for (const row of open('Npc')
  .prepare("SELECT TitleName, MapSymbolIndex FROM Npc WHERE MapSymbolIndex > 0 AND TitleName <> ''")
  .all()) {
  add(iconOfSymbol.get(row.MapSymbolIndex), text(row.TitleName), NPC);
}

const natural = new Intl.Collator('en', { numeric: true }).compare;
const byScore = (a, b) => b[1] - a[1] || natural(a[0], b[0]);

const iconsOut = {};
const ranked = new Map();
for (const [id, names] of [...icons].sort((a, b) => natural(a[0], b[0]))) {
  iconsOut[id] = [...names].sort(byScore)[0]?.[0] ?? '';
  if (id.includes('gray')) continue;
  for (const [name, score] of names) {
    if (!ranked.has(name)) ranked.set(name, []);
    ranked.get(name).push([id, score]);
  }
}

const problems = [];
for (const [name, id] of Object.entries(EXTRA_NAMES)) {
  if (!(id in iconsOut)) problems.push(`extra name "${name}" points to unknown icon ${id}`);
  if (ranked.has(name)) problems.push(`extra name "${name}" is now in the game data, remove it`);
  ranked.set(name, [[id, 0]]);
}

const namesOut = {};
for (const [name, ids] of [...ranked].sort((a, b) => natural(a[0], b[0]))) {
  ids.sort(byScore);
  // Drop long shots, e.g. a single NPC that uses another vendor's icon.
  namesOut[name] = ids.filter(([, score]) => score >= ids[0][1] / 2).map(([id]) => id);
}

if (problems.length) {
  console.log('VALIDATION FAILED:');
  for (const p of problems) console.log('  x ' + p);
  process.exit(1);
}

writeFileSync(OUT, JSON.stringify({ icons: iconsOut, names: namesOut }, null, 1) + '\n');
console.log(`${Object.keys(iconsOut).length} icons, ${Object.keys(namesOut).length} names → src/data/map-icons.json`);

// ── optional: verify every icon exists on the CDN ───────────────────────────
if (checkCdn) {
  const ids = Object.keys(iconsOut);
  const missing = [];
  let next = 0;
  const workers = Array.from({ length: 8 }, async () => {
    while (next < ids.length) {
      const id = ids[next++];
      try {
        const res = await fetch(`${ICON_CDN}/${PREFIX}${id}.png`, { method: 'HEAD' });
        if (!res.ok) missing.push(`${id} (${res.status})`);
      } catch {
        missing.push(`${id} (network error)`);
      }
    }
  });
  await Promise.all(workers);
  console.log(`CDN check: ${ids.length - missing.length}/${ids.length} icons OK`);
  for (const m of missing) console.log('  missing ' + m);
  if (missing.length) process.exitCode = 1;
}
