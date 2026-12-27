/**
 * Build-time resolution of Ark Passive nodes for the `ArkItem` component:
 * an author writes a label ("Soul Guide") and gets the node's icon, tree and
 * per-level effect text out of the generated database.
 *
 * Data comes from `src/data/arkpassive-nodes.json`
 * (regenerate with `npm run data:arkgrid`'s sibling, `npm run data:arkpassive`).
 */
import data from '../data/arkpassive-nodes.json';
// Classes not in the global data yet (Tracer), from the KR client, in English.
import krData from '../data/kr/arkpassive.en.json';
import { img } from './skills';

export type ArkPassiveTree = 'evolution' | 'enlightenment' | 'leap';

export interface ArkPassiveNode {
  /** Localized node name. */
  name: string;
  /** PCClass — 0 means the node is class-agnostic. */
  class: number;
  tree: ArkPassiveTree;
  /** 0-based tier inside the tree. */
  tier: number | null;
  /** Icon slug, e.g. "ark_passive_se_1". */
  icon: string;
  /** AGS CDN location of the same icon. */
  cdn: string;
  /** Path relative to /images, e.g. "images/passive/ark_passive_se_1.webp". */
  image: string | null;
  maxLevel: number;
  /** Effect text at each level (1 … maxLevel), game colors as HTML. */
  levels: Record<string, string>;
}

const payload = data as unknown as {
  classes: Record<string, string>;
  nodes: Record<string, ArkPassiveNode>;
};
const kr = krData as unknown as {
  classes: Record<string, string>;
  nodes: Record<string, ArkPassiveNode>;
};

export const arkPassiveNodes: Record<string, ArkPassiveNode> = { ...payload.nodes, ...kr.nodes };
export const arkPassiveClasses: Record<string, string> = { ...payload.classes, ...kr.classes };

let index: Map<string, string[]> | undefined;

function nameIndex(): Map<string, string[]> {
  if (!index) {
    index = new Map();
    for (const [id, node] of Object.entries(arkPassiveNodes)) {
      const list = index.get(node.name);
      if (list) list.push(id);
      else index.set(node.name, [id]);
    }
  }
  return index;
}

function classIdByName(name: string): number | undefined {
  const wanted = name.trim().toLowerCase();
  for (const [id, display] of Object.entries(arkPassiveClasses)) {
    if (display.toLowerCase() === wanted) return Number(id);
  }
  return undefined;
}

export interface ArkPassiveRefOptions {
  label: string;
  /** Explicit node id — always wins. */
  id?: string;
  /** PCClass number or display name ("Souleater"), pins class-specific nodes. */
  class?: number | string;
}

export interface ArkPassiveRef {
  id?: string;
  node?: ArkPassiveNode;
  /** Set when the label is missing or ambiguous — log it during the build. */
  warning?: string;
}

/**
 * Resolve `label` to a node. Ambiguous names (shared across several classes
 * with different effects, e.g. "Instant Spell") are resolved to the
 * class-agnostic node when one exists, otherwise the first candidate is used
 * and a warning asks for `class` or `id`.
 */
export function resolveArkPassive({ label, id, class: classRef }: ArkPassiveRefOptions): ArkPassiveRef {
  if (id) {
    const node = arkPassiveNodes[id];
    return node ? { id, node } : { warning: `no ark passive node with id "${id}" (label "${label}")` };
  }

  const candidates = nameIndex().get(label);
  if (!candidates || !candidates.length) return { warning: `no ark passive node named "${label}"` };
  if (candidates.length === 1) return { id: candidates[0], node: arkPassiveNodes[candidates[0]] };

  let pool = candidates;
  let warning: string | undefined;
  let pinned = false;

  if (classRef !== undefined && classRef !== null) {
    const classId = typeof classRef === 'number' ? classRef : classIdByName(String(classRef));
    if (classId === undefined) warning = `unknown class "${classRef}" for label "${label}"`;
    else {
      const filtered = pool.filter((cid) => arkPassiveNodes[cid].class === classId);
      if (filtered.length) {
        pool = filtered;
        pinned = true;
      } else {
        warning = `no "${label}" node for class ${classRef}`;
      }
    }
  }

  if (!pinned) {
    const shared = pool.filter((cid) => arkPassiveNodes[cid].class === 0);
    if (shared.length) pool = shared;
  }

  if (pool.length > 1) {
    const icons = new Set(pool.map((cid) => arkPassiveNodes[cid].icon));
    const effects = new Set(pool.map((cid) => JSON.stringify(arkPassiveNodes[cid].levels)));
    if (icons.size > 1) warning ??= `several nodes named "${label}" use different icons — pass class or id`;
    else if (effects.size > 1) warning ??= `"${label}" has different effects per class — pass class or id`;
  }

  return { id: pool[0], node: arkPassiveNodes[pool[0]], warning };
}

export interface ArkPassiveTipPayload {
  name: string;
  tree: ArkPassiveTree;
  image: string;
  rows: { level: number; html: string; current?: boolean }[];
}

/**
 * Tooltip payload for one node: the effect at the current level (parsed from
 * ArkItem's `value`, e.g. "10/30" → 10). A node that is not maxed only shows
 * its current level; fully leveled (or rank-less) nodes show the max level.
 */
export function passiveTipPayload(node: ArkPassiveNode, current?: number): ArkPassiveTipPayload {
  const max = node.maxLevel;
  const levels =
    typeof current === 'number' && current >= 1 && current <= max ? [current] : [max];

  return {
    name: node.name,
    tree: node.tree,
    image: node.image ? img(node.image) : (node.cdn ?? ''),
    rows: levels.map((level) => ({
      level,
      html: node.levels[String(level)] ?? '',
      current: level === current,
    })),
  };
}
