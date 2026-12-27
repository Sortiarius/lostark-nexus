#!/usr/bin/env node
/**
 * Helps port a guide from the old Nexus site (the archive) to this one. It does
 * not write MDX: turning the text into components is a review step, described in
 * docs/porting-guides.md.
 *
 *   node scripts/port-guide.mjs <class>            # download, decode, name icons, report
 *   node scripts/port-guide.mjs <class> --check    # compare the ported MDX with the old guide
 *
 * The first form writes to node_modules/.cache/port-guide/<class>/:
 *
 *   guide.txt     every block of the old guide, one row per line, with icons and
 *                 inline images replaced by their game names
 *   report.txt    names that do not exist in src/data, tripods whose icon and
 *                 number disagree, and which rotation/DPS images survived
 *   images/       the surviving rotation and DPS images
 *
 * Old pages embed their content as a Nuxt payload. Engravings have no names
 * there, only icons, so icons are named by comparing pixels with the local ones:
 * the right match scores under 15, unrelated icons over 30.
 *
 * `--check` looks for each old skill row (level, tripods, runes) in the class's
 * new MDX files. A listed row is a mistake, a deliberate correction or something
 * that was left out on purpose.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARCHIVE = 'https://lostark-nexus-archive.pages.dev';
const MATCH_LIMIT = 15;

const cls = process.argv[2];
const check = process.argv.includes('--check');
if (!cls || !/^[a-z]+$/.test(cls)) {
  console.error('Usage: node scripts/port-guide.mjs <class> [--check]');
  process.exit(1);
}

const OUT = path.join(ROOT, 'node_modules/.cache/port-guide', cls);
const ICONS = path.join(ROOT, 'node_modules/.cache/port-guide/icons');
fs.mkdirSync(path.join(OUT, 'images'), { recursive: true });
fs.mkdirSync(ICONS, { recursive: true });

const data = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data', file), 'utf8'));
const skillsData = data('skills.json');
const tripods = data('tripods.json').skills;
const engravings = Object.values(data('engravings.json').engravings);
const nodesData = data('arkpassive-nodes.json');
const coresData = data('arkgrid-cores.json');

const squash = (name) => String(name).toLowerCase().replace(/[^a-z]/g, '');
// Game data prefixes some skills ("Paint: Sunsketch", "Stroke: Hopper"); old guides don't.
// "Illusion Door (Portal)" is the old name of "Paint: Illusion Door".
const bare = (name) => squash(String(name).replace(/\s*\([^)]*\)\s*$/, '').replace(/^[^:]*:/, ''));
const classId = Number(Object.entries(skillsData.classes).find(([, name]) => squash(name) === cls)?.[0]);
if (!classId) {
  console.error(`No class called "${cls}" in src/data/skills.json`);
  process.exit(1);
}

const skills = Object.entries(skillsData.skills)
  .filter(([, skill]) => skill.class === classId)
  .map(([id, skill]) => ({ id, ...skill }));
const skillByName = new Map();
// Several entries can share a name; prefer the one that has tripods.
for (const skill of skills) {
  const key = bare(skill.name);
  if (!skillByName.has(key) || (!tripods[skillByName.get(key).id] && tripods[skill.id])) skillByName.set(key, skill);
}
const forClass = (entry) => !entry.class || entry.class === classId;
const nodes = Object.values(nodesData.nodes).filter(forClass);
const cores = Object.values(coresData.cores).filter(forClass);

/* ── old page ─────────────────────────────────────────────────────────── */

/** Resolves the Nuxt payload, a flat array whose values point at other entries. */
function decode(html) {
  const raw = html.match(/id="__NUXT_DATA__">([\s\S]*?)<\/script>/)?.[1];
  if (!raw) throw new Error('The page has no __NUXT_DATA__ payload');
  const flat = JSON.parse(raw);
  const read = (index) => {
    if (typeof index !== 'number' || index < 0) return undefined;
    const value = flat[index];
    if (Array.isArray(value)) {
      if (['ShallowReactive', 'Reactive', 'Ref', 'ShallowRef'].includes(value[0])) return read(value[1]);
      if (value[0] === 'Date') return value[1];
      return value.map(read);
    }
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).map(([key, at]) => [key, read(at)]));
    }
    return value;
  };
  return Object.values(read(0).data)[0];
}

const assetUrl = (id) => `${ARCHIVE}/content/assets/${id}`;

/** Downloads an old image once. Lost files answer with an HTML page, so the type decides. */
async function asset(id, dir) {
  const file = path.join(dir, id);
  if (fs.existsSync(file)) return file;
  const response = await fetch(assetUrl(id));
  if (!response.ok || !String(response.headers.get('content-type')).startsWith('image')) return undefined;
  fs.writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  return file;
}

/* ── naming icons ─────────────────────────────────────────────────────── */

const pixels = (file) =>
  sharp(file).resize(24, 24, { fit: 'fill' }).flatten({ background: '#000' }).removeAlpha().raw().toBuffer();
const distance = (a, b) => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;

async function library(entries) {
  const seen = new Set();
  const out = [];
  for (const { name, image } of entries) {
    const file = image && path.join(ROOT, 'public', image);
    if (!file || seen.has(name + image) || !fs.existsSync(file)) continue;
    seen.add(name + image);
    out.push({ name, pixels: await pixels(file) });
  }
  return out;
}

async function closest(id, icons) {
  const file = await asset(id, ICONS);
  if (!file) return undefined;
  const target = await pixels(file);
  const [best] = icons.map((icon) => ({ name: icon.name, score: distance(target, icon.pixels) })).sort((a, b) => a.score - b.score);
  return best && best.score < MATCH_LIMIT ? best.name : undefined;
}

/** Inline images carry their old file name as alt text ("Sm Skill 01 20"). */
function nameFromAlt(alt, context) {
  const slug = alt.toLowerCase().replace(/ /g, '_');
  const skill = skills.find((entry) => entry.icon === slug);
  if (skill) return skill.name;
  const node = nodes.find((entry) => entry.icon === slug);
  if (node) return node.name;
  if (slug.startsWith('tripod_')) {
    const own = Object.values(tripods[skillByName.get(bare(context ?? ''))?.id]?.tiers ?? {}).flat();
    return own.find((entry) => entry.icon === slug)?.name ?? slug;
  }
  return alt;
}

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" };
function text(html, context) {
  return html
    .replace(/<img[^>]*?alt="([^"]*)"[^>]*>/g, (_, alt) => `[${nameFromAlt(alt, context)}]`)
    .replace(/<img[^>]*>/g, '[image]')
    .replace(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g, '$2 ($1)')
    .replace(/<(br|\/p|\/li|\/tr|\/h\d)[^>]*>/g, '\n')
    .replace(/<li[^>]*>/g, '- ')
    .replace(/<\/td>/g, ' | ')
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, name) => entities[name])
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

/* ── old skill rows ───────────────────────────────────────────────────── */

const splitNames = (value) => String(value ?? '').split(/[|/]/).map((part) => part.trim()).filter(Boolean);
const title = (value) => value.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());

function skillRow(row, where) {
  const runes = [['rune_name', 'rune_rarity'], ['rune_name_2', 'rune_rarity_2']].flatMap(([name, rarity]) =>
    splitNames(row[name]).map((rune) => `${title(rune).replace('Judgement', 'Judgment')}@${title(row[rarity] ?? 'unknown')}`),
  );
  const numbers = [1, 2, 3].map((tier) => row[`tripod${tier}_level`]).filter(Boolean);
  return { where, name: row.skill_name, level: row.skill_level, tripods: numbers.join('-'), runes: runes.sort(), row };
}

function oldSkillRows(blocks) {
  // "Paradise" builds are not ported, so they are not checked either.
  return blocks.filter((block) => block.variant !== 'Paradise').flatMap((block) => {
    const where = [block.type === 'chaos_dungeon' ? 'Chaos' : '', block.variant].filter(Boolean).join(' / ');
    const rows = block.type === 'skills' ? block.rows : block.type === 'chaos_dungeon' ? block.cd_rows : [];
    return (rows ?? [])
      .filter((row) => row?.skill_name)
      .map((row) => skillRow(row, [where, row.build].filter(Boolean).join(' / ')));
  });
}

/* ── check ────────────────────────────────────────────────────────────── */

function newSkillCards() {
  const base = path.join(ROOT, 'src/content');
  const builds = path.join(base, 'builds', cls);
  const files = fs
    .readdirSync(builds, { recursive: true })
    .filter((file) => file.endsWith('.mdx'))
    .map((file) => path.join(builds, file));
  const chaos = path.join(base, 'chaos', `${cls}.mdx`);
  if (fs.existsSync(chaos)) files.push(chaos);

  return files.flatMap((file) =>
    [...fs.readFileSync(file, 'utf8').matchAll(/<SkillCard\s+([\s\S]*?)\/?>\s*\n/g)].map(([, attrs]) => {
      const attr = (name) => attrs.match(new RegExp(`${name}="([^"]*)"`))?.[1] ?? '';
      return {
        file: path.relative(base, file).replace(/\\/g, '/'),
        name: attr('name').replace(/#\d+$/, ''), // without a pinned id
        level: attr('level').match(/^Lvl (\d+)$/)?.[1] ?? '',
        tripods: attr('tripods'),
        runes: [...(attrs.match(/runes=\{([\s\S]*?)\}/)?.[1] ?? '').matchAll(/['"]([^'"]+@[^'"]+)['"]/g)].map((m) => m[1]).sort(),
      };
    }),
  );
}

const describe = (row) => `level ${row.level || '-'}, tripods ${row.tripods || '-'}, runes ${row.runes.join(', ') || '-'}`;

function runCheck(blocks) {
  const cards = newSkillCards();
  const rows = oldSkillRows(blocks);
  let missing = 0;
  for (const row of rows) {
    const same = cards.filter((card) => bare(card.name) === bare(row.name));
    if (same.some((card) => describe(card) === describe({ ...row, level: row.level ?? '' }))) continue;
    missing++;
    console.log(`\n${row.where}: ${row.name}\n  old: ${describe(row)}`);
    for (const card of same) console.log(`  new: ${describe(card)}  (${card.file})`);
    if (!same.length) console.log('  new: no card with this name');
  }
  console.log(`\n${rows.length} old skill rows, ${missing} without an identical card.`);
}

/* ── extract ──────────────────────────────────────────────────────────── */

async function extract(guide) {
  const report = [];
  const engravingIcons = await library(engravings.filter(forClass));
  const nodeIcons = await library(nodes);
  const tripodIcons = new Map();

  const iconName = async (id, icons) => (await closest(id, icons)) ?? `unknown icon ${id.slice(0, 8)}`;
  const lines = [`${guide.guide.title ?? cls}, by ${guide.guide.author ?? '?'}, updated ${guide.guide.date_updated ?? '?'}`];

  for (const [index, block] of guide.blocks.entries()) {
    lines.push('', `#### [${index}] ${block.type} / ${block.variant ?? 'all specs'}`);
    for (const [key, value] of Object.entries(block)) {
      if (['id', 'sort', 'type', 'variant'].includes(key) || value === undefined || value === null || value === '') continue;
      if (!Array.isArray(value)) {
        if (typeof value === 'string' && value !== 'Table') lines.push(`${key}: ${text(value)}`);
        continue;
      }
      if (!value.length) continue;
      lines.push(`${key}:`);
      for (const row of value) {
        const parts = [];
        for (const [field, cell] of Object.entries(row ?? {})) {
          if (['id', 'sort'].includes(field) || cell === undefined || cell === null || cell === '') continue;
          const id = typeof cell === 'object' ? cell.id : cell;
          if (/icon/.test(field)) {
            if (['core', 'pick_one', 'cd_engravings'].includes(key)) parts.push(`engraving=${await iconName(id, engravingIcons)}`);
            else if (key === 'columns') parts.push(`icon is ${await iconName(id, nodeIcons)}`);
            else if (key === 'gem_rows') parts.push(`skill=${await skillFromIcon(id)}`);
          } else if (/image/.test(field)) {
            const kept = await asset(id, path.join(OUT, 'images'));
            parts.push(`${field}=${kept ? `images/${id}` : 'LOST'}`);
            report.push(`${kept ? 'image kept' : 'IMAGE LOST'}: ${block.type} / ${block.variant ?? '-'} / ${[row.build, row.subtitle].filter(Boolean).join(' / ') || '-'}${kept ? ` (images/${id})` : ''}`);
          } else if (/_gem$/.test(field)) parts.push(field);
          else parts.push(`${field}=${typeof cell === 'string' ? text(cell, row.skill_name).replace(/\n/g, ' // ') : cell}`);
        }
        lines.push(`  - ${parts.join(' | ')}`);
      }
    }

    for (const row of block.arkgrid_rows ?? []) {
      for (const [field, value] of Object.entries(row)) {
        if (!field.endsWith('_label')) continue;
        const slot = field.replace('_label', '').replace('_', ' '); // "order_sun_label" → "order sun"
        for (const name of splitNames(value)) {
          const matches = cores.filter((core) => squash(core.name) === squash(name));
          if (!matches.length) report.push(`unknown core: ${name} (${row.Build})`);
          else if (!matches.some((core) => core.category.toLowerCase() === slot)) {
            report.push(`core in the wrong slot: ${name} is ${matches[0].category}, listed under ${slot} (${row.Build})`);
          }
        }
      }
    }
    for (const column of block.columns ?? []) {
      if (!nodes.some((node) => squash(node.name) === squash(column.name))) {
        const icon = column.icon && (await closest(column.icon.id ?? column.icon, nodeIcons));
        report.push(`unknown passive: ${column.name}${icon ? ` (icon is ${icon})` : ''}`);
      }
    }
  }

  for (const { where, name, row } of oldSkillRows(guide.blocks)) {
    const skill = skillByName.get(bare(name));
    if (!skill) {
      report.push(`unknown skill: ${name} (${where})`);
      continue;
    }
    for (const tier of [1, 2, 3]) {
      const number = Number(row[`tripod${tier}_level`]);
      const icon = row[`tripod${tier}_icon`];
      if (!number || !icon) continue;
      const options = tripods[skill.id]?.tiers[tier] ?? [];
      if (!options[number - 1]) {
        report.push(`no tripod: ${name} tier ${tier} option ${number} (${where})`);
        continue;
      }
      if (!tripodIcons.has(`${skill.id}/${tier}`)) tripodIcons.set(`${skill.id}/${tier}`, await library(options));
      const file = await asset(icon.id ?? icon, ICONS);
      if (!file) continue;
      const target = await pixels(file);
      const [best] = tripodIcons
        .get(`${skill.id}/${tier}`)
        .map((entry) => ({ name: entry.name, score: distance(target, entry.pixels) }))
        .sort((a, b) => a.score - b.score);
      if (best && best.name !== options[number - 1].name) {
        report.push(
          `tripod icon and number disagree: ${name} tier ${tier} says ${number} (${options[number - 1].name}) but shows ${best.score < MATCH_LIMIT ? best.name : 'an icon of another skill'} (${where})`,
        );
      }
    }
  }

  fs.writeFileSync(path.join(OUT, 'guide.txt'), lines.join('\n') + '\n');
  fs.writeFileSync(path.join(OUT, 'report.txt'), [...new Set(report)].sort().join('\n') + '\n');
  console.log([...new Set(report)].sort().join('\n'));
  console.log(`\nWrote ${path.relative(ROOT, OUT)}`);

  /** Gem rows only have icons; skill rows of the same guide say which skill each one is. */
  async function skillFromIcon(id) {
    const known = guide.blocks
      .flatMap((block) => [...(block.rows ?? []), ...(block.cd_rows ?? [])])
      .find((row) => row?.skill_name && (row.skill_icon?.id ?? row.skill_icon) === id);
    if (known) return known.skill_name;
    const inline = JSON.stringify(guide).match(new RegExp(`${id.replace(/\.webp$/, '')}[^>]*?alt=\\\\"([^"\\\\]*)`))?.[1];
    return inline ? nameFromAlt(inline) : `unknown icon ${id.slice(0, 8)}`;
  }
}

const response = await fetch(`${ARCHIVE}/guides/${cls}`);
if (!response.ok) throw new Error(`${ARCHIVE}/guides/${cls} answered ${response.status}`);
const guide = decode(await response.text());
if (check) runCheck(guide.blocks);
else await extract(guide);
