#!/usr/bin/env node
/**
 * Builds src/data/astrogem.json from the Lost Ark game database dumps in
 * gamedata/ (opened read-only; nothing in gamedata/ is ever modified).
 *
 * It describes everything the astrogem cutting simulator needs:
 *
 *   gems      Order/Chaos × Stability/Solidity/Immutability (or Corrosion/
 *             Distortion/Destruction), each with its Willpower cost and the
 *             three start variants (DPS, Support, Random)
 *   groups    the side-node option pools a variant draws from, with the
 *             weights used for the starting pick
 *   pool      the processing candidates (ArkGridGemPotentialGroup 4000) with
 *             their weights and what each one does to the gem
 *   rarities  processing attempts and rerolls per rarity, plus the shared
 *             process / reset / reroll / complete rules
 *
 * Usage: node scripts/build-astrogem.mjs
 */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GAME = join(ROOT, 'gamedata');
const OUT = join(ROOT, 'src', 'data', 'astrogem.json');

const CLASSIFY_TYPE = 21;
const CLASSIFY_INDEX = 10101561;
const POTENTIAL_GROUP = 4000;
const SIDE_SLOTS = 2;
const EXPECTED_POOL_WEIGHT = 10000;
const MAX_LEVEL = 5; // per-gem cap; ArkGridGemOption levels run to 120 (total effect), not this
const SHORT_NAMES = {
  attack: 'Attack Power',
  skill_damage: 'Additional Damage',
  boss_damage: 'Boss Damage',
  party_damage: 'Ally Damage Enh.',
  stigma_power: 'Brand Power',
  party_attack: 'Ally Attack Power Enh.',
};
const RARITIES = [
  { id: 'uncommon', label: 'Uncommon', process: 67401011 },
  { id: 'rare', label: 'Rare', process: 67401012 },
  { id: 'epic', label: 'Epic', process: 67401013 },
];
const SUBTYPE_NAMES = {
  order: ['stability', 'solidity', 'immutability'],
  chaos: ['corrosion', 'distortion', 'destruction'],
};
const POTENTIAL_KIND = { 0: 'none', 2: 'efficiency', 3: 'points', 4: 'option', 5: 'change', 6: 'cost', 7: 'rerolls' };

const open = (table) => new DatabaseSync(join(GAME, `EFTable_${table}.db`), { readOnly: true });
const problems = [];

const dbGem = open('ArkGridGem');
const dbOptionGroup = open('ArkGridGemOptionGroup');
const dbOption = open('ArkGridGemOption');
const dbPotentialGroup = open('ArkGridGemPotentialGroup');
const dbPotential = open('ArkGridGemPotential');
const dbProcess = open('ArkGridGemProcess');
const dbItem = open('Item');
const dbMsg = open('GameMsg');

const message = (key) => dbMsg.prepare('SELECT MSG FROM GameMsg_English WHERE KEY = ?').get(key)?.MSG;
const plain = (text) => text.replace(/<[^>]*>/g, '').trim();

// ── options: id → name (the Desc of level 1 is the localized option name) ───
const options = {};
for (const row of dbOption.prepare('SELECT PrimaryKey, SecondaryKey, Desc FROM ArkGridGemOption').all()) {
  if (row.SecondaryKey !== 1) continue;
  const stem = row.Desc.replace(/^tip\.desc\.gemoption_/, '').replace(/_\d+$/, '');
  if (!SHORT_NAMES[stem]) problems.push(`option ${row.PrimaryKey}: no short name for "${stem}"`);
  options[row.PrimaryKey] = { name: SHORT_NAMES[stem] ?? plain(message(row.Desc) ?? row.Desc) };
}

// ── option groups: id → options with start-pick and pickup weights ──────────
const groups = {};
for (const row of dbOptionGroup.prepare(
  'SELECT PrimaryKey, SecondaryKey, OptionId, FirstPickUpRatio, InitOptionPoint, PickupRatio, ClassifyType FROM ArkGridGemOptionGroup ORDER BY PrimaryKey, SecondaryKey'
).all()) {
  if (row.ClassifyType !== CLASSIFY_TYPE && row.ClassifyType !== 0) continue;
  (groups[row.PrimaryKey] ??= []).push({
    option: row.OptionId,
    startWeight: row.FirstPickUpRatio,
    weight: row.PickupRatio,
    startLevel: row.InitOptionPoint,
  });
}

// ── gems: one row per (gem, start variant) ──────────────────────────────────
const gemRows = dbGem
  .prepare(
    `SELECT PrimaryKey, Attr, GemType, BaseGemPoint, OptionGroupId, InitAssistGemPoint, InitCorePoint
       FROM ArkGridGem WHERE ClassifyType = ? AND ClassifyIndex = ? AND GemType < 6 ORDER BY PrimaryKey`
  )
  .all(CLASSIFY_TYPE, CLASSIFY_INDEX);

const gemName = (gemRowId) => {
  const item = dbItem.prepare('SELECT Name FROM Item WHERE ArkGridGemId = ? AND Grade = 3 LIMIT 1').get(gemRowId);
  return item ? plain(message(item.Name) ?? item.Name) : undefined;
};

const gems = {};
for (const row of gemRows) {
  const attr = row.Attr === 0 ? 'order' : 'chaos';
  const subtype = SUBTYPE_NAMES[attr][row.GemType % 3];
  const id = `${attr}-${subtype}`;
  const group = groups[row.OptionGroupId];
  if (!group) {
    problems.push(`gem row ${row.PrimaryKey}: missing option group ${row.OptionGroupId}`);
    continue;
  }
  const gem = (gems[id] ??= {
    id,
    attr,
    subtype,
    name: gemName(row.PrimaryKey) ?? id,
    baseCost: row.BaseGemPoint,
    startEfficiency: row.InitAssistGemPoint,
    startPoints: row.InitCorePoint,
    sideOptions: new Set(),
    sideWeights: new Set(),
  });
  if (gem.baseCost !== row.BaseGemPoint) problems.push(`gem ${id}: base cost differs between rows`);
  for (const o of group) {
    gem.sideOptions.add(o.option);
    gem.sideWeights.add(o.weight);
  }
}

const gemList = Object.values(gems)
  .map((gem) => {
    if (gem.sideOptions.size !== 4) problems.push(`gem ${gem.id}: expected 4 side options, got ${gem.sideOptions.size}`);
    if (gem.sideWeights.size !== 1) problems.push(`gem ${gem.id}: side options have unequal pickup weights`);
    if (gem.name === gem.id) problems.push(`gem ${gem.id}: no localized name`);
    return { ...gem, sideOptions: [...gem.sideOptions].sort((a, b) => a - b), sideWeights: undefined };
  })
  .sort((a, b) => a.attr.localeCompare(b.attr) || SUBTYPE_NAMES[a.attr].indexOf(a.subtype) - SUBTYPE_NAMES[b.attr].indexOf(b.subtype));
if (gemList.length !== 6) problems.push(`expected 6 gem types, got ${gemList.length}`);

// ── processing rules, shared by all rarities ───────────────────────────────
const processRow = dbProcess.prepare(
  `SELECT ProcessCount, MinRequiredProcessCount, BaseOptionLevelPoint, MinProcessCostAddendRatio,
          MaxProcessCostAddendRatio, ProcessCostAmount, PotentialGroupId, PotentialRerollCount,
          PotentialExtraRerollCount, MinProcessCountForPotentialReroll, ResetCount, MinProcessCountForReset
     FROM ArkGridGemProcess WHERE PrimaryKey = ?`
);
const rarities = RARITIES.map((r) => {
  const row = processRow.get(r.process);
  if (!row) {
    problems.push(`missing process row ${r.process}`);
    return null;
  }
  if (row.PotentialGroupId !== POTENTIAL_GROUP) problems.push(`${r.id}: potential group ${row.PotentialGroupId}`);
  return {
    id: r.id,
    label: r.label,
    processes: row.ProcessCount,
    rerolls: row.PotentialRerollCount,
  };
}).filter(Boolean);

const rules = processRow.get(RARITIES[0].process);
const shared = {
  basePoints: rules.BaseOptionLevelPoint,
  processCost: rules.ProcessCostAmount,
  costAddendMin: rules.MinProcessCostAddendRatio / 10000,
  costAddendMax: rules.MaxProcessCostAddendRatio / 10000,
  minRequiredProcesses: rules.MinRequiredProcessCount,
  minProcessesForReroll: rules.MinProcessCountForPotentialReroll,
  rerollsPerTicket: rules.PotentialExtraRerollCount,
  resets: rules.ResetCount,
  minProcessesForReset: rules.MinProcessCountForReset,
};
for (const r of RARITIES) {
  const row = processRow.get(r.process);
  if (row.MinRequiredProcessCount !== shared.minRequiredProcesses || row.ProcessCostAmount !== shared.processCost) {
    problems.push(`${r.id}: processing rules differ from the other rarities`);
  }
}
for (const gem of gemList) {
  const total = gem.startEfficiency + gem.startPoints + SIDE_SLOTS;
  if (total !== shared.basePoints) problems.push(`gem ${gem.id}: start points ${total} != base ${shared.basePoints}`);
}

// ── candidate pool: ArkGridGemPotentialGroup 4000 joined to ArkGridGemPotential
const potentials = new Map(
  dbPotential.prepare('SELECT PrimaryKey, Type, ValueA, ValueB FROM ArkGridGemPotential').all().map((r) => [r.PrimaryKey, r])
);
const pool = [];
for (const row of dbPotentialGroup.prepare(
  'SELECT PotentialId, PickupRatio FROM ArkGridGemPotentialGroup WHERE PrimaryKey = ? ORDER BY SecondaryKey'
).all(POTENTIAL_GROUP)) {
  const potential = potentials.get(row.PotentialId);
  const kind = potential && POTENTIAL_KIND[potential.Type];
  if (!kind) {
    problems.push(`potential ${row.PotentialId}: unknown or missing`);
    continue;
  }
  const entry = { id: row.PotentialId, kind, weight: row.PickupRatio };
  if (kind === 'efficiency' || kind === 'points') entry.delta = potential.ValueB;
  if (kind === 'option') Object.assign(entry, { slot: potential.ValueA, delta: potential.ValueB });
  if (kind === 'change') entry.slot = potential.ValueA;
  if (kind === 'cost') entry.ratio = potential.ValueB / 10000;
  if (kind === 'rerolls') entry.amount = potential.ValueB;
  pool.push(entry);
}
const totalWeight = pool.reduce((sum, p) => sum + p.weight, 0);
if (totalWeight !== EXPECTED_POOL_WEIGHT) problems.push(`pool weight ${totalWeight}, expected ${EXPECTED_POOL_WEIGHT}`);
for (const kind of ['efficiency', 'points', 'option', 'change', 'cost', 'none', 'rerolls']) {
  if (!pool.some((p) => p.kind === kind)) problems.push(`pool has no ${kind} candidates`);
}

// ── output: only the side-node options the gems use ────────────────────────
const usedOptions = new Set(gemList.flatMap((g) => g.sideOptions));
const optionOut = Object.fromEntries([...usedOptions].map((id) => [id, options[id]]));
for (const id of usedOptions) if (!options[id]) problems.push(`option ${id} has no name`);

const payload = {
  ...shared,
  sideSlots: SIDE_SLOTS,
  levels: { min: 1, max: MAX_LEVEL },
  rarities,
  options: optionOut,
  gems: gemList,
  pool,
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(payload, null, 1) + '\n', 'utf8');

console.log(`wrote ${OUT}`);
console.log(`gems: ${gemList.length}  options: ${usedOptions.size}  pool entries: ${pool.length}  total weight: ${totalWeight}`);
if (problems.length) {
  console.log('\nVALIDATION FAILED:');
  for (const p of problems) console.log('  x ' + p);
  process.exitCode = 1;
} else {
  console.log('validation OK');
}
