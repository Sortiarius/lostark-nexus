/**
 * Astrogem cutting (processing) rules as a pure state machine. No DOM, no
 * imports, so the same code runs in the browser and under `node --test`.
 * Data comes from src/data/astrogem.json (npm run data:astrogem).
 *
 * Rules as implemented:
 * - A gem starts with two side-node options drawn at random from its four,
 *   each at level 1, plus Willpower Efficiency and Order/Chaos Points at 1.
 * - Each Process applies one of the current candidates, chosen uniformly.
 *   It costs gold and uses one processing attempt.
 * - Candidates are 4 distinct pool entries drawn without replacement, weighted
 *   by their pickup ratio. Entries that would push a value outside 1..5 (or
 *   the cost addend outside its limits) are not drawn.
 * - Reroll redraws the candidates. It needs a reroll left and at least one
 *   processing attempt done.
 * - The reroll ticket can be used once per processing run. It adds rerolls
 *   and is only offered when no rerolls are left. Reset restores it.
 * - Reset returns the gem to a new random start, once per gem, after at least
 *   one attempt, while attempts remain. It also restores rerolls, the ticket
 *   and the processing attempts.
 * - Complete finalizes the gem after at least one attempt. The gem also
 *   finalizes automatically when the last attempt is used.
 */

export type CandidateKind = 'none' | 'efficiency' | 'points' | 'option' | 'change' | 'cost' | 'rerolls';

export interface PoolEntry {
  id: number;
  kind: CandidateKind;
  weight: number;
  delta?: number;
  slot?: number;
  ratio?: number;
  amount?: number;
}

export interface GemDef {
  id: string;
  attr: 'order' | 'chaos';
  subtype: string;
  name: string;
  baseCost: number;
  startEfficiency: number;
  startPoints: number;
  sideOptions: number[];
}

export interface RarityDef {
  id: string;
  label: string;
  processes: number;
  rerolls: number;
}

export interface AstrogemData {
  basePoints: number;
  sideSlots: number;
  levels: { min: number; max: number };
  processCost: number;
  costAddendMin: number;
  costAddendMax: number;
  minRequiredProcesses: number;
  minProcessesForReroll: number;
  rerollsPerTicket: number;
  resets: number;
  minProcessesForReset: number;
  rarities: RarityDef[];
  options: Record<string, { name: string }>;
  gems: GemDef[];
  pool: PoolEntry[];
}

export interface SideNode {
  option: number;
  level: number;
}

export interface GemState {
  gem: GemDef;
  rarity: RarityDef;
  efficiency: number;
  points: number;
  sides: SideNode[];
  processesDone: number;
  processesLeft: number;
  rerolls: number;
  ticketUsed: boolean;
  resetsLeft: number;
  costAddend: number;
  goldSpent: number;
  candidates: PoolEntry[];
  completed: boolean;
}

export type Rng = () => number;

export const CANDIDATE_COUNT = 4;

/** Seeded PRNG (mulberry32). Same seed, same sequence. */
export function seededRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Draws `count` distinct items, weighted by `weight`, without replacement. */
export function drawWithoutReplacement<T extends { weight: number }>(items: T[], count: number, rng: Rng): T[] {
  const bag = items.slice();
  const picked: T[] = [];
  while (picked.length < count && bag.length > 0) {
    const total = bag.reduce((sum, item) => sum + item.weight, 0);
    if (total <= 0) break;
    let roll = rng() * total;
    let index = 0;
    for (; index < bag.length - 1; index++) {
      roll -= bag[index].weight;
      if (roll < 0) break;
    }
    picked.push(bag[index]);
    bag.splice(index, 1);
  }
  return picked;
}

export function startingSides(data: AstrogemData, gem: GemDef, rng: Rng): SideNode[] {
  const picked = drawWithoutReplacement(
    gem.sideOptions.map((option) => ({ option, weight: 1 })),
    data.sideSlots,
    rng
  );
  if (picked.length !== data.sideSlots) throw new Error(`gem ${gem.id}: cannot start with ${data.sideSlots} side nodes`);
  return picked.map((p) => ({ option: p.option, level: data.levels.min }));
}

function inRange(data: AstrogemData, value: number): boolean {
  return value >= data.levels.min && value <= data.levels.max;
}

export function isValidCandidate(data: AstrogemData, state: GemState, entry: PoolEntry): boolean {
  switch (entry.kind) {
    case 'efficiency':
      return inRange(data, state.efficiency + (entry.delta ?? 0));
    case 'points':
      return inRange(data, state.points + (entry.delta ?? 0));
    case 'option': {
      const side = state.sides[entry.slot ?? -1];
      return !!side && inRange(data, side.level + (entry.delta ?? 0));
    }
    case 'change':
      return state.sides.length > 0 && freeOptions(state).length > 0;
    case 'cost': {
      const next = state.costAddend + (entry.ratio ?? 0);
      return next >= data.costAddendMin - 1e-9 && next <= data.costAddendMax + 1e-9;
    }
    case 'rerolls':
    case 'none':
      return true;
  }
}

function freeOptions(state: GemState): number[] {
  const equipped = new Set(state.sides.map((s) => s.option));
  return state.gem.sideOptions.filter((option) => !equipped.has(option));
}

export function drawCandidates(data: AstrogemData, state: GemState, rng: Rng): PoolEntry[] {
  const valid = data.pool.filter((entry) => isValidCandidate(data, state, entry));
  return drawWithoutReplacement(valid, CANDIDATE_COUNT, rng);
}

export function startGem(data: AstrogemData, gemId: string, rarityId: string, rng: Rng): GemState {
  const gem = data.gems.find((g) => g.id === gemId);
  const rarity = data.rarities.find((r) => r.id === rarityId);
  if (!gem) throw new Error(`unknown gem ${gemId}`);
  if (!rarity) throw new Error(`unknown rarity ${rarityId}`);
  const state: GemState = {
    gem,
    rarity,
    efficiency: gem.startEfficiency,
    points: gem.startPoints,
    sides: startingSides(data, gem, rng),
    processesDone: 0,
    processesLeft: rarity.processes,
    rerolls: rarity.rerolls,
    ticketUsed: false,
    resetsLeft: data.resets,
    costAddend: 0,
    goldSpent: 0,
    candidates: [],
    completed: false,
  };
  state.candidates = drawCandidates(data, state, rng);
  return state;
}

export function processCost(data: AstrogemData, state: GemState): number {
  return Math.round(data.processCost * (1 + state.costAddend));
}

export function canProcess(state: GemState): boolean {
  return !state.completed && state.processesLeft > 0 && state.candidates.length > 0;
}

export function canReroll(data: AstrogemData, state: GemState): boolean {
  return !state.completed && state.rerolls > 0 && state.processesDone >= data.minProcessesForReroll;
}

export function canUseTicket(data: AstrogemData, state: GemState): boolean {
  return !state.completed && state.rerolls === 0 && !state.ticketUsed && state.processesDone >= data.minProcessesForReroll;
}

export function canReset(data: AstrogemData, state: GemState): boolean {
  return !state.completed && state.resetsLeft > 0 && state.processesLeft > 0 && state.processesDone >= data.minProcessesForReset;
}

export function canComplete(data: AstrogemData, state: GemState): boolean {
  return !state.completed && state.processesDone >= data.minRequiredProcesses;
}

function applyCandidate(data: AstrogemData, state: GemState, entry: PoolEntry, rng: Rng): void {
  switch (entry.kind) {
    case 'efficiency':
      state.efficiency += entry.delta ?? 0;
      break;
    case 'points':
      state.points += entry.delta ?? 0;
      break;
    case 'option': {
      const side = state.sides[entry.slot ?? -1];
      if (side) side.level += entry.delta ?? 0;
      break;
    }
    case 'change': {
      const slot = entry.slot ?? -1;
      const [next] = drawWithoutReplacement(
        freeOptions(state).map((option) => ({ option, weight: 1 })),
        1,
        rng
      );
      if (next && state.sides[slot]) state.sides[slot] = { option: next.option, level: data.levels.min };
      break;
    }
    case 'cost':
      state.costAddend = Math.min(data.costAddendMax, Math.max(data.costAddendMin, state.costAddend + (entry.ratio ?? 0)));
      break;
    case 'rerolls':
      state.rerolls += entry.amount ?? 0;
      break;
    case 'none':
      break;
  }
}

export function process(data: AstrogemData, state: GemState, rng: Rng): PoolEntry | undefined {
  if (!canProcess(state)) return undefined;
  state.goldSpent += processCost(data, state);
  const chosen = state.candidates[Math.floor(rng() * state.candidates.length)];
  applyCandidate(data, state, chosen, rng);
  state.processesDone += 1;
  state.processesLeft -= 1;
  if (state.processesLeft === 0) {
    state.completed = true;
    state.candidates = [];
  } else {
    state.candidates = drawCandidates(data, state, rng);
  }
  return chosen;
}

export function reroll(data: AstrogemData, state: GemState, rng: Rng): void {
  if (!canReroll(data, state)) return;
  state.rerolls -= 1;
  state.candidates = drawCandidates(data, state, rng);
}

export function useTicket(data: AstrogemData, state: GemState): void {
  if (!canUseTicket(data, state)) return;
  state.ticketUsed = true;
  state.rerolls += data.rerollsPerTicket;
}

export function reset(data: AstrogemData, state: GemState, rng: Rng): void {
  if (!canReset(data, state)) return;
  state.resetsLeft -= 1;
  state.efficiency = state.gem.startEfficiency;
  state.points = state.gem.startPoints;
  state.sides = startingSides(data, state.gem, rng);
  state.processesDone = 0;
  state.processesLeft = state.rarity.processes;
  state.rerolls = state.rarity.rerolls;
  state.ticketUsed = false;
  state.costAddend = 0;
  state.candidates = drawCandidates(data, state, rng);
}

export function complete(data: AstrogemData, state: GemState): void {
  if (!canComplete(data, state)) return;
  state.completed = true;
  state.candidates = [];
}

/** Willpower cost after efficiency: the article's rule, base minus the efficiency points added. */
export function willpowerCost(state: GemState): number {
  return state.gem.baseCost - (state.efficiency - state.gem.startEfficiency);
}
