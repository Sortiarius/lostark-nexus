#!/usr/bin/env node
/**
 * The reworked (per-spec) Ark Passive of classes already in the global data, from the KR
 * client: for the Class Info section of the class pages, ahead of the rework reaching
 * global. Reads kr_gamedata/ (read-only) and writes to src/data/kr/:
 *
 *   arkpassive-classes.json      { classes, specs, nodes }, the shape of arkpassive.json
 *   arkpassive-classes.en.json   the same in English
 *
 * Kept apart from arkpassive.json on purpose: the reworked nodes reuse the global node ids
 * (Sorceress's Igniter is 2370000 in both), and src/lib/arkpassive.ts merges arkpassive.json
 * over the global nodes, which would swap the reworked text into every existing guide.
 *
 * Spec names (tip.name.autosetting_*) are messages the global client also has, so they
 * come from its English. Node names and all descriptions are hand translations in
 * scripts/data/kr-text.en.json, in the compact form of scripts/lib/game-text-tokens.mjs;
 * an untranslated or stale one stays Korean and is listed.
 *
 * Usage:
 *   node scripts/build-kr-arkpassive.mjs [--class 205[,…]]
 *
 *   --class   LearnClass codes (default: every class in ArkPassiveGroup except Tracer)
 */
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRenderer, stripTags } from './lib/render-game-text.mjs';
import { compact, expand } from './lib/game-text-tokens.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GAME = join(ROOT, 'kr_gamedata');
const OUT_DIR = join(ROOT, 'src', 'data', 'kr');
const KR_CDN = 'https://cdn-lostark.game.onstove.com/efui_iconatlas';
const FULL_NAME_FOLDERS = new Set(['ark_passive_01']);
const TRANSLATIONS = join(ROOT, 'scripts', 'data', 'kr-text.en.json');

/** Classes left out by default: Tracer (513) is KR-only and built by build-kr.mjs. */
const SKIP = new Set([513]);

if (!existsSync(GAME)) {
  console.error(`no ${GAME}: put the KR database dumps there`);
  process.exit(1);
}

const open = (file) => new DatabaseSync(join(GAME, file), { readOnly: true });
const dbMsg = open('EFTable_GameMsg.db');
const dbSkillBuff = open('EFTable_SkillBuff.db');
const dbGroup = open('EFTable_ArkPassiveGroup.db');
const dbNode = open('EFTable_ArkPassiveNode.db');

const argClass = process.argv.find((a, i) => process.argv[i - 1] === '--class');
const classIds = argClass
  ? argClass.split(',').map(Number)
  : dbGroup
      .prepare('SELECT DISTINCT PCClass FROM ArkPassiveGroup ORDER BY PCClass')
      .all()
      .map((row) => Number(row.PCClass))
      .filter((id) => id > 0 && !SKIP.has(id));

// Same stand-in PC table as build-kr.mjs: every class has a damage coefficient of 1.
const dbPC = new DatabaseSync(':memory:');
dbPC.exec('CREATE TABLE PC (PrimaryKey INTEGER PRIMARY KEY, DamageCoefficient REAL)');
for (const id of classIds) dbPC.prepare('INSERT INTO PC VALUES (?, 1)').run(id);

const TABLES = {
  COMBATEFFECT: [open('EFTable_CombatEffect.db'), 'CombatEffect'],
  SKILLBUFF: [dbSkillBuff, 'SkillBuff'],
  ADDONSKILLFEATURE: [open('EFTable_AddonSkillFeature.db'), 'AddonSkillFeature'],
  SKILLEFFECT: [open('EFTable_SkillEffect.db'), 'SkillEffect'],
  SKILLEFFECTVARIABLE: [open('EFTable_SkillEffectVariable.db'), 'SkillEffectVariable'],
  ABILITYFEATURE: [open('EFTable_AbilityFeature.db'), 'AbilityFeature'],
  SKILLFEATURE: [open('EFTable_SkillFeature.db'), 'SkillFeature'],
  ARKPASSIVEOPTION: [open('EFTable_ArkPassiveOption.db'), 'ArkPassiveOption'],
  PC: [dbPC, 'PC'],
};

const warnings = [];
const { renderEffect } = createRenderer({
  tables: TABLES,
  skillBuffDb: dbSkillBuff,
  msgDb: dbMsg,
  msgTable: 'GameMsg',
  preferModedSkillFeatureRows: true,
  convention: 'compendium',
  onWarning: (w) => warnings.push(w),
});

// ── text ────────────────────────────────────────────────────────────────────
const koStmt = dbMsg.prepare('SELECT MSG FROM GameMsg WHERE KEY = ?');
const local = (key) => (key ? koStmt.get(key)?.MSG : undefined);

const GLOBAL_MSG = join(ROOT, 'gamedata', 'EFTable_GameMsg.db');
const globalMsg = existsSync(GLOBAL_MSG) ? new DatabaseSync(GLOBAL_MSG, { readOnly: true }) : null;
const globalStmt = globalMsg?.prepare('SELECT MSG FROM GameMsg_English WHERE KEY = ?');

const translations = existsSync(TRANSLATIONS) ? JSON.parse(readFileSync(TRANSLATIONS, 'utf8')) : {};
const untranslated = [];

/** The message in `lang`: Korean as is, else the hand translation, else the global English. */
function text(key, lang) {
  const ko = local(key);
  if (lang === 'ko' || ko === undefined) return ko;
  const entry = translations[key];
  const source = compact(ko);
  if (entry && entry.ko === source.text) return expand(entry.en, source.tokens);
  const shared = !entry ? globalStmt?.get(key)?.MSG : undefined;
  if (shared !== undefined) return shared;
  untranslated.push(entry ? `${key} (stale: the Korean has changed)` : key);
  return ko;
}

function icon(path, index) {
  const atlas = String(path).toLowerCase();
  const slug = `${atlas}_${index}`;
  const folder = FULL_NAME_FOLDERS.has(atlas) ? atlas : atlas.replace(/_\d+$/, '');
  return { slug, cdn: `${KR_CDN}/${folder}/${slug}.png` };
}

/** "Berserker's Technique" → "berserker-s-technique": the spec id, from its English name. */
const slugify = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ── build ───────────────────────────────────────────────────────────────────
function build(lang) {
  const specs = {};
  const nodes = {};
  const groups = dbGroup
    .prepare(`SELECT * FROM ArkPassiveGroup WHERE PCClass IN (${classIds.map(() => '?').join(',')}) ORDER BY PCClass, "Index"`)
    .all(...classIds);
  for (const group of groups) {
    const english = stripTags(globalStmt?.get(group.Name)?.MSG ?? String(group.PrimaryKey));
    const specId = `${group.PCClass}/${slugify(english)}`;
    const rows = dbNode.prepare('SELECT * FROM ArkPassiveNode WHERE GroupId = ? ORDER BY SortOrder, PrimaryKey').all(group.PrimaryKey);
    for (const row of rows) {
      const { slug, cdn } = icon(row.Icon, row.IconIndex);
      const msg = text(row.Desc, lang);
      if (msg === undefined) warnings.push(`node ${row.PrimaryKey}: no description (${row.Desc})`);
      nodes[row.PrimaryKey] = {
        name: stripTags(text(row.Name, lang) ?? String(row.PrimaryKey)),
        class: group.PCClass,
        tree: 'enlightenment',
        tier: row.SortOrder - 1,
        icon: slug,
        cdn,
        image: null,
        maxLevel: 1,
        levels: { 1: msg === undefined ? '' : renderEffect(msg, row.Desc).html },
        spec: specId,
        learnLevel: row.LearnLevel,
      };
    }
    specs[specId] = {
      name: stripTags(text(group.Name, lang) ?? specId),
      class: group.PCClass,
      index: group.Index,
      description: stripTags(text(group.Desc, lang) ?? '').trim(),
      base: { crit: group.BaseCritical, spec: group.BaseSpecialty, swift: group.BaseRapidity, prowess: group.BaseProwess },
      nodes: rows.map((r) => String(r.PrimaryKey)),
    };
  }
  return { specs, nodes };
}

const out = { ko: build('ko'), en: build('en') };
const missing = [...new Set(untranslated)];

mkdirSync(OUT_DIR, { recursive: true });
for (const [lang, data] of Object.entries(out)) {
  const file = join(OUT_DIR, `arkpassive-classes${lang === 'ko' ? '' : `.${lang}`}.json`);
  writeFileSync(file, JSON.stringify({ classes: classIds, ...data }, null, 1) + '\n', 'utf8');
}
const specCount = Object.keys(out.en.specs).length;
const nodeCount = Object.keys(out.en.nodes).length;
console.log(`${classIds.length} class(es), ${specCount} specs, ${nodeCount} nodes`);
console.log(`${missing.length} texts untranslated (left in Korean)`);
for (const key of missing) console.log('  ' + key);
for (const w of [...new Set(warnings)]) console.log('warning: ' + w);
