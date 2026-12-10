import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  type AstrogemData,
  type GemState,
  canComplete,
  canProcess,
  canReroll,
  canReset,
  canUseTicket,
  complete,
  drawCandidates,
  isValidCandidate,
  process,
  processCost,
  reroll,
  reset,
  seededRng,
  startGem,
  useTicket,
  willpowerCost,
} from '../src/lib/astrogem.ts';

const here = dirname(fileURLToPath(import.meta.url));
const data = JSON.parse(readFileSync(join(here, '..', 'src', 'data', 'astrogem.json'), 'utf8')) as AstrogemData;

function fresh(rarity = 'epic', gem = 'order-stability', seed = 1): GemState {
  return startGem(data, gem, rarity, seededRng(seed));
}

test('pool weights sum to 10000 and cover every candidate kind', () => {
  const total = data.pool.reduce((sum, p) => sum + p.weight, 0);
  assert.equal(total, 10000);
  for (const kind of ['efficiency', 'points', 'option', 'change', 'cost', 'none', 'rerolls']) {
    assert.ok(data.pool.some((p) => p.kind === kind), `missing ${kind}`);
  }
});

test('rarity rules match the in-game counts', () => {
  const counts = Object.fromEntries(data.rarities.map((r) => [r.id, [r.processes, r.rerolls]]));
  assert.deepEqual(counts, { uncommon: [5, 0], rare: [7, 1], epic: [9, 2] });
  assert.equal(data.processCost, 900);
  assert.equal(data.resets, 1);
});

test('each gem has four distinct side-node options', () => {
  assert.equal(data.gems.length, 6);
  for (const gem of data.gems) {
    assert.equal(new Set(gem.sideOptions).size, 4, gem.id);
  }
});

test('seeded rng is deterministic and in [0, 1)', () => {
  const a = seededRng(42);
  const b = seededRng(42);
  for (let i = 0; i < 1000; i++) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
  }
});

test('a new gem starts with two different options from its four, each at level 1', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const state = fresh('epic', 'order-stability', seed);
    const options = state.sides.map((s) => s.option);
    assert.equal(options.length, 2);
    assert.notEqual(options[0], options[1]);
    for (const option of options) assert.ok(state.gem.sideOptions.includes(option));
    assert.ok(state.sides.every((s) => s.level === 1));
  }
});

test('random starts cover all four Stability options over many seeds', () => {
  const seen = new Set<number>();
  for (let seed = 1; seed <= 300; seed++) {
    for (const side of fresh('epic', 'order-stability', seed).sides) seen.add(side.option);
  }
  assert.deepEqual([...seen].sort(), [2001, 2002, 2011, 2012]);
});

test('a new gem starts with efficiency 1, points 1 and Willpower cost of the base', () => {
  const state = fresh('epic', 'order-stability');
  assert.equal(state.efficiency, 1);
  assert.equal(state.points, 1);
  assert.equal(willpowerCost(state), 8);
});

test('candidates are four distinct pool entries and all valid', () => {
  const state = fresh();
  assert.equal(state.candidates.length, 4);
  assert.equal(new Set(state.candidates.map((c) => c.id)).size, 4);
  for (const c of state.candidates) assert.ok(isValidCandidate(data, state, c));
});

test('process uses one attempt, costs 900 gold and redraws candidates', () => {
  const state = fresh();
  const rng = seededRng(7);
  assert.equal(processCost(data, state), 900);
  assert.ok(process(data, state, rng));
  assert.equal(state.processesDone, 1);
  assert.equal(state.processesLeft, 8);
  assert.equal(state.goldSpent, 900);
  assert.equal(state.candidates.length, 4);
});

test('epic gem completes after nine processes', () => {
  const state = fresh('epic');
  const rng = seededRng(3);
  for (let i = 0; i < 9; i++) process(data, state, rng);
  assert.equal(state.completed, true);
  assert.equal(canProcess(state), false);
  assert.equal(state.goldSpent, 900 * 9);
});

test('reroll, ticket and reset need at least one processing attempt', () => {
  const state = fresh('uncommon');
  assert.equal(canReroll(data, state), false);
  assert.equal(canUseTicket(data, state), false);
  assert.equal(canReset(data, state), false);
  assert.equal(canComplete(data, state), false);
  process(data, state, seededRng(5));
  assert.equal(canUseTicket(data, state), true);
  assert.equal(canReset(data, state), true);
  assert.equal(canComplete(data, state), true);
});

test('reroll spends one reroll and redraws candidates', () => {
  const state = fresh('epic');
  process(data, state, seededRng(5));
  const before = state.rerolls;
  reroll(data, state, seededRng(6));
  assert.equal(state.rerolls, before - 1);
});

test('the ticket is only offered at zero rerolls', () => {
  const state = fresh('epic');
  process(data, state, seededRng(5));
  assert.equal(state.rerolls, 2);
  assert.equal(canUseTicket(data, state), false);
  reroll(data, state, seededRng(6));
  reroll(data, state, seededRng(7));
  assert.equal(state.rerolls, 0);
  assert.equal(canUseTicket(data, state), true);
});

test('the ticket adds one reroll and can be used once per run', () => {
  const state = fresh('uncommon');
  process(data, state, seededRng(5));
  useTicket(data, state);
  assert.equal(state.rerolls, 1);
  assert.equal(state.ticketUsed, true);
  assert.equal(canUseTicket(data, state), false);
  reroll(data, state, seededRng(6));
  assert.equal(state.rerolls, 0);
  assert.equal(canUseTicket(data, state), false, 'no second ticket in the same run');
});

test('reset restores the ticket and starts a new random run', () => {
  const state = fresh('uncommon', 'order-stability', 4);
  const rng = seededRng(11);
  process(data, state, rng);
  useTicket(data, state);
  reset(data, state, rng);
  assert.equal(state.ticketUsed, false);
  assert.equal(state.rerolls, 0);
  assert.equal(state.processesDone, 0);
  assert.equal(state.processesLeft, 5);
  assert.equal(state.efficiency, 1);
  assert.equal(state.points, 1);
  process(data, state, rng);
  assert.equal(canUseTicket(data, state), true);
});

test('reset restores the starting state and can only be used once', () => {
  const state = fresh('epic');
  const rng = seededRng(11);
  process(data, state, rng);
  process(data, state, rng);
  reset(data, state, rng);
  assert.equal(state.efficiency, 1);
  assert.equal(state.points, 1);
  assert.equal(state.processesDone, 0);
  assert.equal(state.processesLeft, 9);
  assert.equal(state.rerolls, 2);
  assert.equal(state.resetsLeft, 0);
  assert.equal(canReset(data, state), false);
  assert.equal(state.goldSpent, 1800, 'gold already spent is kept');
});

test('complete finalizes the gem early after one attempt', () => {
  const state = fresh();
  process(data, state, seededRng(2));
  complete(data, state);
  assert.equal(state.completed, true);
  assert.equal(state.candidates.length, 0);
  assert.equal(canUseTicket(data, state), false);
});

test('a side node at level 5 cannot receive a +1 candidate', () => {
  const state = fresh();
  state.sides[0].level = 5;
  const plus = data.pool.find((p) => p.kind === 'option' && p.slot === 0 && (p.delta ?? 0) > 0);
  assert.ok(plus);
  assert.equal(isValidCandidate(data, state, plus), false);
});

test('points cannot go below 1 or above 5', () => {
  const state = fresh();
  state.points = 5;
  const up = data.pool.find((p) => p.kind === 'points' && (p.delta ?? 0) > 0);
  const down = data.pool.find((p) => p.kind === 'points' && (p.delta ?? 0) < 0);
  assert.ok(up && down);
  assert.equal(isValidCandidate(data, state, up), false);
  state.points = 1;
  assert.equal(isValidCandidate(data, state, down), false);
});

test('cost addend is capped at +100% and -100%', () => {
  const state = fresh('epic', 'order-stability', 21);
  const plus = data.pool.find((p) => p.kind === 'cost' && (p.ratio ?? 0) > 0);
  assert.ok(plus);
  state.costAddend = 1;
  assert.equal(isValidCandidate(data, state, plus), false);
});

test('change-option candidates pick a gem option that is not already equipped', () => {
  const rng = seededRng(99);
  for (let trial = 0; trial < 50; trial++) {
    const state = fresh('epic', 'order-stability', trial + 1);
    const change = data.pool.find((p) => p.kind === 'change' && p.slot === 0);
    assert.ok(change);
    const before = state.sides.map((s) => s.option);
    state.candidates = [change];
    process(data, state, rng);
    const after = state.sides.map((s) => s.option);
    assert.equal(after.length, 2);
    assert.notEqual(after[0], before[1]);
    assert.notEqual(after[0], after[1]);
    for (const option of after) assert.ok(state.gem.sideOptions.includes(option));
  }
});

test('drawCandidates never returns invalid entries at the bounds', () => {
  const state = fresh();
  state.efficiency = 5;
  state.points = 5;
  state.sides.forEach((s) => (s.level = 5));
  for (let i = 0; i < 200; i++) {
    for (const c of drawCandidates(data, state, seededRng(i))) {
      assert.ok(isValidCandidate(data, state, c), `invalid candidate ${c.id}`);
    }
  }
});
