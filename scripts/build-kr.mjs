#!/usr/bin/env node
/**
 * KR version of build-skills.mjs, build-tripods.mjs, build-arkpassive.mjs and
 * build-arkgrid.mjs, for classes that are not in the global data yet. Reads the Korean game
 * database dumps in kr_gamedata/ (opened read-only) and writes to src/data/kr/:
 *
 *   skills.json     same shape as src/data/skills.json
 *   tripods.json    same shape as src/data/tripods.json
 *   arkpassive.json { classes, specs, nodes }: KR's Ark Passive is per spec. Each spec
 *                   (ArkPassiveGroup) has base combat stats and six nodes (ArkPassiveNode)
 *                   learned at levels 50–60; nodes have the shape of
 *                   src/data/arkpassive-nodes.json entries, plus `spec` and `learnLevel`
 *   arkgrid.json    { classes, cores, relicCores, sets }: as src/data/arkgrid-cores.json
 *                   plus the spec sets of src/data/arkgrid-sets.json
 *   class.json      per class: the game's class description (character creation preview)
 *                   and per spec its summary (character boost screen) and identity help
 *                   points (the identity gauge tooltip), the points as colored HTML
 *
 * with these differences from the global data:
 *   - the text is Korean (GameMsg; KR has no GameMsg_English). English versions,
 *     skills.en.json and tripods.en.json, are built from the hand translations in
 *     scripts/data/kr-text.en.json (see scripts/lib/game-text-tokens.mjs for their form):
 *     each translation keeps the Korean source's number tokens, so both languages show the
 *     same live numbers. A translation whose Korean source has changed since it was written
 *     is stale: it is left out (that text stays Korean) with a warning. Message keys the
 *     global client also has (such as the core categories) use its English;
 *   - icons are hot-linked from the KR CDN, never downloaded:
 *       https://cdn-lostark.game.onstove.com/efui_iconatlas/<folder>/<atlas>_<index>.png
 *     where <atlas> is the icon path lowercased and <folder> is <atlas> without a trailing
 *     "_<n>" (HEF_Skill_01 → hef_skill/hef_skill_01_27.png, Tripod_Tier_1 → tripod_tier/…),
 *     except for the atlases in FULL_NAME_FOLDERS. The CDN check (on by default) looks
 *     each icon up; one the KR CDN lacks is taken from the global AGS CDN when it has it
 *     (an icon shared with global classes), else the validation fails;
 *   - tripods and Ark Passive nodes have no local `image` (always null), only `cdn`.
 *
 * KR has no PC table, so class names come from the `tip.name.enum_playerclass_<key>`
 * message of each class, listed in KR_CLASSES below.
 *
 * Skills are kept when they have a Korean name and an icon; unnamed rows (test copies
 * such as 992051040, which borrow another class's icons) are skipped. Effect text is
 * rendered per level with the same compendium convention as the global build.
 *
 * Usage:
 *   node scripts/build-kr.mjs [--class 513[,…]] [--no-cdn-check]
 *
 *   --class         LearnClass codes to extract (default: every class in KR_CLASSES)
 *   --no-cdn-check  skip the HEAD request for every icon on the KR CDN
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
const AGS_CDN = 'https://cdn.ags.lol/icon';
/** Atlases whose KR CDN folder keeps the trailing number. */
const FULL_NAME_FOLDERS = new Set(['ark_passive_01']);
/** Hand translations: message key → { ko: compact Korean source, en: compact English } */
const TRANSLATIONS = { en: join(ROOT, 'scripts', 'data', 'kr-text.en.json') };

/**
 * LearnClass → key of its tip.name.enum_playerclass_<key> message, its name in the
 * translated output, its content id, the message keys of its descriptions, its specs in
 * ArkPassiveGroup.Index order (content ids for the Ark Grid sets, description keys), and
 * sanity counts.
 *
 * The game data does not say which spec an Ark Grid set belongs to. Each class has six
 * sets; as in build-arkgrid.mjs, each spec gets one half (`gridHalf`, 0: sets 1–3,
 * 1: sets 4–6), and the validation checks it against `gridMarker`, a word the first Sun
 * core of that half mentions (Tracer: Gungnir for Celestial Bow, Quasar for Quasar Protocol).
 */
const KR_CLASSES = {
  // Tracer (트레이서): 30 named skills; 14 skills × 8 tripods + 2 hyper awakening techniques × 2
  513: {
    key: 'hawk_eye_female',
    id: 'tracer',
    name: { en: 'Tracer' },
    description: 'sys.preview.hawk_eye_female',
    specs: [
      {
        id: 'celestial-bow',
        gridHalf: 0,
        gridMarker: '궁니르',
        summary: 'sys.jumping.hawk_eye_female_1',
        identity: 'sys.identity.hawkeye_female_ap12',
      },
      {
        id: 'quasar-protocol',
        gridHalf: 1,
        gridMarker: '퀘이사',
        summary: 'sys.jumping.hawk_eye_female_2',
        identity: 'sys.identity.hawkeye_female_ap13',
      },
    ],
    skills: 30,
    tripodSkills: 16,
    tripods: 116,
  },
};

const argClass = process.argv.find((a, i) => process.argv[i - 1] === '--class');
const classIds = (argClass ? argClass.split(',') : Object.keys(KR_CLASSES)).map(Number);
const checkCdn = !process.argv.includes('--no-cdn-check');

for (const id of classIds) {
  if (!KR_CLASSES[id]) {
    console.error(`unknown class ${id}: add it to KR_CLASSES in this script`);
    process.exit(1);
  }
}
if (!existsSync(GAME)) {
  console.error(`no ${GAME}: put the KR database dumps there`);
  process.exit(1);
}

const open = (file) => new DatabaseSync(join(GAME, file), { readOnly: true });
const dbSkill = open('EFTable_Skill.db');
const dbFeature = open('EFTable_SkillFeature.db');
const dbMsg = open('EFTable_GameMsg.db');
const dbSkillBuff = open('EFTable_SkillBuff.db');

/**
 * KR has no PC table, but skill text reads <$TABLE_PC DamageCoefficient <class>/> for its
 * damage numbers. Every class in the global PC table has a coefficient of 1, so a stand-in
 * table gives the new classes 1 too.
 */
const dbPC = new DatabaseSync(':memory:');
dbPC.exec('CREATE TABLE PC (PrimaryKey INTEGER PRIMARY KEY, DamageCoefficient REAL)');
for (const id of classIds) dbPC.prepare('INSERT INTO PC VALUES (?, 1)').run(id);

/** $TABLE_<NAME> tokens → [database, table] */
const TABLES = {
  COMBATEFFECT: [open('EFTable_CombatEffect.db'), 'CombatEffect'],
  SKILLBUFF: [dbSkillBuff, 'SkillBuff'],
  ADDONSKILLFEATURE: [open('EFTable_AddonSkillFeature.db'), 'AddonSkillFeature'],
  SKILLEFFECT: [open('EFTable_SkillEffect.db'), 'SkillEffect'],
  SKILLEFFECTVARIABLE: [open('EFTable_SkillEffectVariable.db'), 'SkillEffectVariable'],
  ABILITYFEATURE: [open('EFTable_AbilityFeature.db'), 'AbilityFeature'],
  SKILLFEATURE: [dbFeature, 'SkillFeature'],
  ARKPASSIVEOPTION: [open('EFTable_ArkPassiveOption.db'), 'ArkPassiveOption'],
  ARKGRIDCOREOPTION: [open('EFTable_ArkGridCoreOption.db'), 'ArkGridCoreOption'],
  PC: [dbPC, 'PC'],
};

const warnings = [];
const dynamic = new Set();
const { renderEffect } = createRenderer({
  tables: TABLES,
  skillBuffDb: dbSkillBuff,
  msgDb: dbMsg,
  msgTable: 'GameMsg',
  preferModedSkillFeatureRows: true,
  convention: 'compendium',
  onWarning: (w) => warnings.push(w),
  dynamic,
});

// ── text ────────────────────────────────────────────────────────────────────
const msgCache = new Map();
const exactStmt = dbMsg.prepare('SELECT MSG FROM GameMsg WHERE KEY = ?');
const nocaseStmt = dbMsg.prepare('SELECT MSG FROM GameMsg WHERE KEY = ? COLLATE NOCASE');
function local(key) {
  if (!key) return undefined;
  if (msgCache.has(key)) return msgCache.get(key);
  const row = exactStmt.get(key) ?? nocaseStmt.get(key);
  const msg = row ? row.MSG : undefined;
  msgCache.set(key, msg);
  return msg;
}

/** The global client's messages, for keys both clients share (gamedata/ is optional). */
const GLOBAL_MSG = join(ROOT, 'gamedata', 'EFTable_GameMsg.db');
const globalMsg = existsSync(GLOBAL_MSG) ? new DatabaseSync(GLOBAL_MSG, { readOnly: true }) : null;
const globalStmts = globalMsg ? { en: globalMsg.prepare('SELECT MSG FROM GameMsg_English WHERE KEY = ?') } : {};

const translations = Object.fromEntries(
  Object.entries(TRANSLATIONS).map(([lang, file]) => [lang, existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}])
);
const untranslated = {};
/** The message in `lang`: Korean as is, else its translation with the Korean tokens put back. */
function text(key, lang) {
  const ko = local(key);
  if (lang === 'ko' || ko === undefined) return ko;
  const entry = translations[lang][key];
  const source = compact(ko);
  if (entry && entry.ko === source.text) return expand(entry.en, source.tokens);
  const shared = !entry && /^sys\./.test(key) ? globalStmts[lang]?.get(key)?.MSG : undefined;
  if (shared !== undefined) return shared;
  (untranslated[lang] ??= []).push(entry ? `${key} (stale: the Korean has changed)` : key);
  return ko;
}

// ── icons ───────────────────────────────────────────────────────────────────
/** "HEF_Skill_01", 27 → { slug: "hef_skill_01_27", cdn: ".../hef_skill/hef_skill_01_27.png" } */
function icon(path, index) {
  const atlas = String(path).toLowerCase();
  const slug = `${atlas}_${index}`;
  const folder = FULL_NAME_FOLDERS.has(atlas) ? atlas : atlas.replace(/_\d+$/, '');
  return { slug, cdn: `${KR_CDN}/${folder}/${slug}.png` };
}

/** Most frequent value; ties go to the first. */
function majority(values) {
  const counts = new Map();
  let best;
  let bestCount = 0;
  for (const v of values) {
    if (!v) continue;
    const n = (counts.get(v) || 0) + 1;
    counts.set(v, n);
    if (n > bestCount) [best, bestCount] = [v, n];
  }
  return best;
}

// ── skills ──────────────────────────────────────────────────────────────────
const classes = {};
for (const id of classIds) {
  const msg = local(`tip.name.enum_playerclass_${KR_CLASSES[id].key}`);
  if (!msg) warnings.push(`no class name for ${id} (${KR_CLASSES[id].key})`);
  classes[id] = stripTags(msg ?? `Class ${id}`);
}

const skillRows = dbSkill
  .prepare(
    `SELECT PrimaryKey, SecondaryKey, Name, "Desc", Icon, IconIndex, LearnClass, Cooltime,
            PartsAttackLevelTooltip, StiffnessTooltipType, SuperArmorTooltip,
            DirectionalAttackTooltipType, CounterAttackTooltipType, IdentityCategory
       FROM Skill
      WHERE LearnClass IN (${classIds.map(() => '?').join(',')}) AND Icon != '' AND Name LIKE 'tip.%'
      ORDER BY PrimaryKey, SecondaryKey`
  )
  .all(...classIds);

const byId = new Map();
for (const row of skillRows) {
  if (!byId.has(row.PrimaryKey)) byId.set(row.PrimaryKey, []);
  byId.get(row.PrimaryKey).push(row);
}

/** Skills and tripods with their text in `lang` ('ko', or a language of TRANSLATIONS). */
function build(lang) {
  const skills = {};
  let skippedUnnamed = 0;
  for (const [id, group] of byId) {
    const base = group[0];
    const name = text(base.Name, lang);
    if (!name || !stripTags(name).trim()) {
      skippedUnnamed++;
      continue;
    }
    const maxLevel = group[group.length - 1].SecondaryKey;
    const levels = [];
    for (let level = 1; level <= maxLevel; level++) {
      const row = group.find((r) => r.SecondaryKey === level) ?? base;
      const descKey = row.Desc || base.Desc;
      const msg = text(descKey, lang);
      if (!descKey || msg === undefined) {
        if (descKey) warnings.push(`missing description key: ${descKey}`);
        levels.push('');
        continue;
      }
      levels.push(renderEffect(msg, descKey, { level }).html);
    }
    const { slug, cdn } = icon(base.Icon, base.IconIndex);
    skills[id] = {
      name: stripTags(name),
      class: base.LearnClass,
      icon: slug,
      cdn,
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
  }

  // ── tripods ─────────────────────────────────────────────────────────────────
  const skillIds = Object.keys(skills).map(Number);
  const featureRows = skillIds.length
    ? dbFeature
        .prepare(
          `SELECT PrimaryKey, SecondaryKey, NameKey, DescKey, IconPath, IconIndex, SourceRow
             FROM SkillFeature WHERE PrimaryKey IN (${skillIds.map(() => '?').join(',')})
            ORDER BY PrimaryKey, SecondaryKey, SourceRow`
        )
        .all(...skillIds)
    : [];

  const grouped = new Map();
  for (const row of featureRows) {
    if (!grouped.has(row.PrimaryKey)) grouped.set(row.PrimaryKey, new Map());
    const bySlot = grouped.get(row.PrimaryKey);
    if (!bySlot.has(row.SecondaryKey)) bySlot.set(row.SecondaryKey, []);
    bySlot.get(row.SecondaryKey).push(row);
  }

  const tripodSkills = {};
  let tripodCount = 0;
  for (const [skillId, bySlot] of grouped) {
    const tiers = { 1: [], 2: [], 3: [] };
    for (const slot of [...bySlot.keys()].sort((a, b) => a - b)) {
      const list = bySlot.get(slot);
      const nameKey = majority(list.map((r) => r.NameKey));
      // the slot's own description key wins over one borrowed from another skill
      const descKey =
        list.map((r) => r.DescKey).find((k) => k && k.includes(`tripod_${skillId}${slot}`)) ??
        majority(list.map((r) => r.DescKey));
      const iconKey = majority(list.map((r) => `${r.IconPath}|${r.IconIndex}`));
      const [iconPath, iconIndex] = iconKey.split('|');

      // Tripod_Tier_1/2/3; anything else (the Ark_Passive_* options of hyper awakening
      // techniques) goes in tier 1, as in the global build
      let tier = Number((/^Tripod_Tier_(\d)$/i.exec(iconPath) || [])[1]);
      if (!tiers[tier]) tier = 1;

      const name = text(nameKey, lang);
      if (name === undefined) warnings.push(`skill ${skillId} slot ${slot}: no name (${nameKey})`);
      const msg = text(descKey, lang);
      if (msg === undefined) warnings.push(`skill ${skillId} slot ${slot}: no description (${descKey})`);

      const { slug, cdn } = icon(iconPath, iconIndex);
      tiers[tier].push({
        slot,
        name: stripTags(name ?? ''),
        icon: slug,
        cdn,
        image: null,
        effect: msg === undefined ? '' : renderEffect(msg, descKey, { level: skills[skillId].maxLevel }).html,
      });
      tripodCount++;
    }
    tripodSkills[skillId] = { name: skills[skillId].name, tiers };
  }
  return {
    skills,
    tripodSkills,
    tripodCount,
    skippedUnnamed,
    arkPassive: buildArkPassive(lang),
    arkGrid: buildArkGrid(lang),
    classInfo: buildClassInfo(lang),
  };
}

// ── class descriptions ──────────────────────────────────────────────────────
/** Plain text of a message, its line breaks as spaces. */
const plainText = (key, lang) => {
  const msg = text(key, lang);
  if (msg === undefined) warnings.push(`missing description key: ${key}`);
  return stripTags(msg ?? '').replace(/\s*\n\s*/g, ' ').trim();
};

function buildClassInfo(lang) {
  const out = {};
  for (const id of classIds) {
    const cls = KR_CLASSES[id];
    const specs = {};
    for (const spec of cls.specs) {
      const msg = text(spec.identity, lang);
      if (msg === undefined) warnings.push(`missing identity key: ${spec.identity}`);
      // "<title>\n\n- point\n- point": the points are the lines that start with "- "
      const lines = msg === undefined ? [] : renderEffect(msg, spec.identity).html.split(/<br\s*\/?>/i);
      specs[spec.id] = {
        summary: plainText(spec.summary, lang),
        identity: lines.filter((line) => /^\s*-\s/.test(stripTags(line))).map((line) => line.replace(/^\s*-\s*/, '').trim()),
      };
    }
    out[id] = { name: KR_CLASSES[id].name?.[lang] ?? classes[id], description: plainText(cls.description, lang), specs };
  }
  return out;
}

// ── ark passive ─────────────────────────────────────────────────────────────
const dbApGroup = open('EFTable_ArkPassiveGroup.db');
const dbApNode = open('EFTable_ArkPassiveNode.db');
const AP_TREE = 'enlightenment';

function buildArkPassive(lang) {
  const specs = {};
  const nodes = {};
  const groups = dbApGroup
    .prepare(`SELECT * FROM ArkPassiveGroup WHERE PCClass IN (${classIds.map(() => '?').join(',')}) ORDER BY PCClass, "Index"`)
    .all(...classIds);
  for (const group of groups) {
    const spec = KR_CLASSES[group.PCClass].specs[group.Index];
    if (!spec) {
      warnings.push(`class ${group.PCClass}: no spec for ArkPassiveGroup index ${group.Index}`);
      continue;
    }
    const specId = `${KR_CLASSES[group.PCClass].id}/${spec.id}`;
    const rows = dbApNode.prepare('SELECT * FROM ArkPassiveNode WHERE GroupId = ? ORDER BY SortOrder, PrimaryKey').all(group.PrimaryKey);
    for (const row of rows) {
      const { slug, cdn } = icon(row.Icon, row.IconIndex);
      const msg = text(row.Desc, lang);
      if (msg === undefined) warnings.push(`ark passive node ${row.PrimaryKey}: no description (${row.Desc})`);
      nodes[row.PrimaryKey] = {
        name: stripTags(text(row.Name, lang) ?? String(row.PrimaryKey)),
        class: group.PCClass,
        tree: AP_TREE,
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
      description: stripTags(text(group.Desc, lang) ?? '').trim(),
      base: { crit: group.BaseCritical, spec: group.BaseSpecialty, swift: group.BaseRapidity, prowess: group.BaseProwess },
      nodes: rows.map((r) => String(r.PrimaryKey)),
    };
  }
  return { specs, nodes };
}

// ── ark grid ────────────────────────────────────────────────────────────────
const dbCore = open('EFTable_ArkGridCore.db');
const dbCoreOption = TABLES.ARKGRIDCOREOPTION[0];
const GRADE_LABELS = ['Epic', 'Legendary', 'Relic', 'Ancient'];
const GRID_TYPES = ['sun', 'moon', 'star']; // CoreType 0/1/2
const POINT_ORDER = [10, 14, 17, 18, 19, 20];

function buildArkGrid(lang) {
  const grades = { cores: 3, relicCores: 2 };
  const out = { cores: {}, relicCores: {}, sets: {} };
  for (const [field, grade] of Object.entries(grades)) {
    const rows = dbCore
      .prepare(
        `SELECT * FROM ArkGridCore WHERE Grade = ? AND PCClass IN (${classIds.map(() => '?').join(',')})
          ORDER BY PCClass, CoreType, PrimaryKey`
      )
      .all(grade, ...classIds);
    for (const row of rows) {
      const id = row.CoreBookString.replace('tip.name.core_', '');
      const category = stripTags(text(row.CoreBookCategoryString, lang) ?? row.CoreBookCategoryString).trim();
      const found = [];
      for (let i = 1; i <= 6; i++) {
        const point = row[`ReqOptionPoint${i}`];
        const option = point && dbCoreOption.prepare('SELECT "Desc" d FROM ArkGridCoreOption WHERE PrimaryKey = ?').get(row[`Option${i}`]);
        if (!option) continue;
        const msg = text(option.d, lang);
        if (msg === undefined) {
          warnings.push(`core ${id}: no description (${option.d})`);
          continue;
        }
        found.push({ point, ...renderEffect(msg, option.d) });
      }
      const points = POINT_ORDER.filter((p) => found.some((f) => f.point === p));
      const byPoint = Object.fromEntries(found.map((f) => [f.point, f]));
      out[field][id] = {
        name: stripTags(text(row.CoreBookString, lang) ?? id),
        category,
        type: GRID_TYPES[row.CoreType],
        class: row.PCClass,
        grade: GRADE_LABELS[row.Grade],
        points,
        effects: Object.fromEntries(points.map((p) => [String(p), byPoint[p].plain])),
        effectsHtml: Object.fromEntries(points.map((p) => [String(p), byPoint[p].html])),
      };
    }
  }
  // Position i in each type's id order is set i: six Sun/Moon/Star triples per class
  for (const id of classIds) {
    const own = Object.entries(out.cores).filter(([, c]) => c.class === id);
    const byType = GRID_TYPES.map((t) => own.filter(([, c]) => c.type === t).map(([cid]) => cid));
    if (byType.some((list) => list.length !== 6)) continue; // reported by the validation
    const triples = Array.from({ length: 6 }, (_, i) => byType.map((list) => list[i]));
    for (const spec of KR_CLASSES[id].specs) {
      out.sets[`${KR_CLASSES[id].id}/${spec.id}`] = triples.slice(spec.gridHalf * 3, spec.gridHalf * 3 + 3);
    }
  }
  return out;
}

const builds = { ko: build('ko') };
for (const lang of Object.keys(TRANSLATIONS)) builds[lang] = build(lang);
const { skills, tripodSkills, tripodCount, skippedUnnamed } = builds.ko;

// ── validation ──────────────────────────────────────────────────────────────
const problems = [];
for (const id of classIds) {
  const expected = KR_CLASSES[id];
  const own = Object.entries(skills).filter(([, s]) => s.class === id).map(([sid]) => sid);
  const withTripods = own.filter((sid) => tripodSkills[sid]);
  const tripods = withTripods.reduce((n, sid) => n + Object.values(tripodSkills[sid].tiers).flat().length, 0);
  if (own.length !== expected.skills) problems.push(`class ${id}: expected ${expected.skills} skills, got ${own.length}`);
  if (withTripods.length !== expected.tripodSkills) {
    problems.push(`class ${id}: expected ${expected.tripodSkills} skills with tripods, got ${withTripods.length}`);
  }
  if (tripods !== expected.tripods) problems.push(`class ${id}: expected ${expected.tripods} tripods, got ${tripods}`);
}
for (const [id, skill] of Object.entries(skills)) {
  for (const lang of Object.keys(TRANSLATIONS)) {
    if (/[\uac00-\ud7a3]/.test(JSON.stringify([builds[lang].skills[id], builds[lang].tripodSkills[id]])) && !untranslated[lang]) {
      problems.push(`skill ${id}: Korean left in the ${lang} text`);
    }
  }
  if (skill.levels.length !== skill.maxLevel) problems.push(`skill ${id}: ${skill.levels.length} levels, expected ${skill.maxLevel}`);
  if (/tip\./.test(skill.name)) problems.push(`skill ${id}: name not localized`);
}
for (const [id, entry] of Object.entries(tripodSkills)) {
  for (const tripod of Object.values(entry.tiers).flat()) {
    if (!tripod.name) problems.push(`skill ${id} slot ${tripod.slot}: tripod has no name`);
    if (!tripod.effect) problems.push(`skill ${id} slot ${tripod.slot}: tripod has no effect`);
  }
}

{
  const { arkPassive, arkGrid } = builds.ko;
  for (const id of classIds) {
    const cls = KR_CLASSES[id];
    for (const spec of cls.specs) {
      const specId = `${cls.id}/${spec.id}`;
      const ap = arkPassive.specs[specId];
      if (!ap) problems.push(`${specId}: no Ark Passive spec`);
      else if (ap.nodes.length !== 6) problems.push(`${specId}: expected 6 Ark Passive nodes, got ${ap.nodes.length}`);
      const sets = arkGrid.sets[specId];
      if (!sets) {
        problems.push(`${specId}: no Ark Grid sets`);
        continue;
      }
      const anchor = arkGrid.cores[sets[0][0]];
      if (!JSON.stringify(anchor.effects).includes(spec.gridMarker)) {
        problems.push(`${specId}: its first Sun core, ${anchor.name}, does not mention ${spec.gridMarker}`);
      }
    }
    const count = (map) => Object.values(map).filter((c) => c.class === id).length;
    if (count(arkGrid.cores) !== 18 || count(arkGrid.relicCores) !== 18) {
      problems.push(`class ${id}: expected 18 Ancient and 18 Relic cores, got ${count(arkGrid.cores)} and ${count(arkGrid.relicCores)}`);
    }
  }
  for (const [field, map] of [['cores', arkGrid.cores], ['relicCores', arkGrid.relicCores]]) {
    for (const [id, core] of Object.entries(map)) {
      if (core.points.join(',') !== POINT_ORDER.join(',')) problems.push(`${field} ${id} (${core.name}) points: ${core.points.join(',')}`);
    }
  }
  for (const [id, node] of Object.entries(arkPassive.nodes)) if (!node.levels[1]) problems.push(`ark passive node ${id}: no effect`);
  for (const [id, info] of Object.entries(builds.ko.classInfo)) {
    if (!info.description) problems.push(`class ${id}: no description`);
    for (const [specId, spec] of Object.entries(info.specs)) {
      if (!spec.summary) problems.push(`class ${id} ${specId}: no summary`);
      if (spec.identity.length < 2) problems.push(`class ${id} ${specId}: ${spec.identity.length} identity points`);
    }
  }
  for (const lang of Object.keys(TRANSLATIONS)) {
    if (!untranslated[lang] && /[\uac00-\ud7a3]/.test(JSON.stringify([builds[lang].arkPassive, builds[lang].arkGrid, builds[lang].classInfo]))) {
      problems.push(`Korean left in the ${lang} Ark Passive / Ark Grid / class text`);
    }
  }
}

async function checkIcons() {
  const urls = [
    ...new Set([
      ...Object.values(skills).map((s) => s.cdn),
      ...Object.values(tripodSkills).flatMap((t) => Object.values(t.tiers).flat().map((x) => x.cdn)),
      ...Object.values(builds.ko.arkPassive.nodes).map((n) => n.cdn),
    ]),
  ];
  const missing = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      while (next < urls.length) {
        const url = urls[next++];
        try {
          const res = await fetch(url, { method: 'HEAD', headers: { 'user-agent': 'Mozilla/5.0' } });
          if (!res.ok) missing.push(`${url} (${res.status})`);
        } catch {
          missing.push(`${url} (network error)`);
        }
      }
    })
  );
  console.log(`\nKR CDN check: ${urls.length - missing.length}/${urls.length} icons OK`);
  for (const m of missing) console.log('  missing ' + m);
  return missing;
}

console.log(`wrote ${OUT_DIR}: skills, tripods, arkpassive, arkgrid, class (.json in Korean, .<lang>.json translated)`);
console.log(
  `ark passive: ${Object.keys(builds.ko.arkPassive.specs).length} specs, ${Object.keys(builds.ko.arkPassive.nodes).length} nodes  ` +
    `ark grid: ${Object.keys(builds.ko.arkGrid.cores).length} cores, ${Object.keys(builds.ko.arkGrid.sets).length} spec sets`
);
console.log(
  `classes: ${Object.entries(classes).map(([id, n]) => `${id} ${n}`).join(', ')}  ` +
    `skills: ${Object.keys(skills).length} (skipped unnamed: ${skippedUnnamed})  ` +
    `tripod skills: ${Object.keys(tripodSkills).length}  tripods: ${tripodCount}`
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
/** KR CDN URL → global AGS CDN URL, for icons the KR CDN lacks. */
const fallbacks = new Map();
if (checkCdn) {
  const missing = await checkIcons();
  for (const url of missing.map((m) => m.split(' ')[0])) {
    const fallback = `${AGS_CDN}/${url.split('/').pop()}`;
    const res = await fetch(fallback, { method: 'HEAD', headers: { 'user-agent': 'Mozilla/5.0' } }).catch(() => null);
    if (res?.ok) {
      fallbacks.set(url, fallback);
      console.log(`  using the global AGS CDN for ${fallback}`);
    } else {
      problems.push(`icon missing on the KR and AGS CDNs: ${url}`);
    }
  }
} else {
  // without the check, keep the fallbacks the last checked build found
  for (const file of ['skills.json', 'tripods.json', 'arkpassive.json', 'arkgrid.json']) {
    const path = join(OUT_DIR, file);
    if (!existsSync(path)) continue;
    for (const [fallback] of readFileSync(path, 'utf8').matchAll(new RegExp(`${AGS_CDN}/[\\w.-]+`, 'g'))) {
      const name = fallback.split('/').pop();
      const atlas = name.replace(/_\d+\.png$/, '');
      const folder = FULL_NAME_FOLDERS.has(atlas) ? atlas : atlas.replace(/_\d+$/, '');
      fallbacks.set(`${KR_CDN}/${folder}/${name}`, fallback);
    }
  }
  if (fallbacks.size) console.log(`kept ${fallbacks.size} AGS CDN fallback(s) from the last checked build`);
}
const json = (value) => {
  let out = JSON.stringify(value, null, 1);
  for (const [from, to] of fallbacks) out = out.split(from).join(to);
  return out + '\n';
};
mkdirSync(OUT_DIR, { recursive: true });
const skillsOut = join(OUT_DIR, 'skills.json');
const tripodsOut = join(OUT_DIR, 'tripods.json');
writeFileSync(skillsOut, json({ classes, skills }), 'utf8');
writeFileSync(tripodsOut, json({ skills: tripodSkills }), 'utf8');
const classNames = (lang) => Object.fromEntries(classIds.map((id) => [id, KR_CLASSES[id].name?.[lang] ?? classes[id]]));
for (const lang of ['ko', ...Object.keys(TRANSLATIONS)]) {
  const suffix = lang === 'ko' ? '' : `.${lang}`;
  const { arkPassive, arkGrid } = builds[lang];
  writeFileSync(join(OUT_DIR, `arkpassive${suffix}.json`), json({ classes: classNames(lang), ...arkPassive }), 'utf8');
  writeFileSync(join(OUT_DIR, `arkgrid${suffix}.json`), json({ classes: classNames(lang), ...arkGrid }), 'utf8');
  writeFileSync(join(OUT_DIR, `class${suffix}.json`), json(builds[lang].classInfo), 'utf8');
}
for (const lang of Object.keys(TRANSLATIONS)) {
  const out = builds[lang];
  writeFileSync(join(OUT_DIR, `skills.${lang}.json`), json({ classes: classNames(lang), skills: out.skills }), 'utf8');
  writeFileSync(join(OUT_DIR, `tripods.${lang}.json`), json({ skills: out.tripodSkills }), 'utf8');
  const missing = [...new Set(untranslated[lang] ?? [])];
  console.log(`wrote the .${lang}.json files: ${missing.length} texts untranslated (left in Korean)`);
  for (const key of missing.slice(0, 40)) console.log('  ' + key);
}


if (problems.length) {
  console.log('\nVALIDATION FAILED:');
  for (const p of problems) console.log('  x ' + p);
  process.exitCode = 1;
} else {
  console.log('\nvalidation OK');
}
