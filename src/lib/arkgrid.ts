import arkgrid from '../data/arkgrid-cores.json';
import arkgridSets from '../data/arkgrid-sets.json';
import type { ArkGridCoreTip } from './arkTooltip';

export type ArkGridGrade = 'ancient' | 'relic';

const coreMaps = {
  ancient: arkgrid.cores as Record<string, Omit<ArkGridCoreTip, 'image'>>,
  relic: arkgrid.relicCores as Record<string, Omit<ArkGridCoreTip, 'image'>>,
};

export const arkGridCores = coreMaps.ancient;

/** Spec id ("sorceress/reflux") → its three sets, each a [Sun, Moon, Star] core id triple. */
export const arkGridSets = arkgridSets as Record<string, string[][]>;

/** Payload key for a core's tooltip: the same core id exists in both grades. */
export function coreTipKey(id: string, grade: ArkGridGrade): string {
  return `${grade}:${id}`;
}

export function arkGridEntry(id: string, grade: ArkGridGrade) {
  return coreMaps[grade][id];
}

export interface ArkGridCoreRefOptions {
  label: string;
  /** Explicit ark grid entry id — always wins. */
  id?: string;
  /** Grade of the entry to resolve. Defaults to Ancient. */
  grade?: ArkGridGrade;
}

export interface ArkGridCoreRef {
  id?: string;
  /** Tooltip payload key, see `coreTipKey`. */
  key?: string;
  entry?: (typeof arkGridCores)[string];
  /** Set when the label is missing or ambiguous — log it during the build. */
  warning?: string;
}

/**
 * Resolve `label` to an ark grid core. Labels must be unique across the game
 * for the lookup to succeed; pass `id` for ambiguous ones.
 */
export function resolveArkGridCore({ label, id, grade = 'ancient' }: ArkGridCoreRefOptions): ArkGridCoreRef {
  const map = coreMaps[grade];
  if (id) {
    const entry = map[id];
    return entry
      ? { id, key: coreTipKey(id, grade), entry }
      : { warning: `no ark grid entry with id "${id}" (label "${label}", grade "${grade}")` };
  }

  const matches = Object.keys(map).filter((key) => map[key].name === label);
  if (matches.length === 1)
    return { id: matches[0], key: coreTipKey(matches[0], grade), entry: map[matches[0]] };
  if (matches.length > 1)
    return { warning: `ambiguous core label "${label}" (${matches.length} matches) — pass an explicit id` };
  return { warning: `no ark grid entry for core "${label}"` };
}

/** Order / Chaos core icon for a category and core type. */
export function coreIcon(category: string, type: string): string {
  const faction = category.split(/\s+/)[0] === 'Chaos' ? 'Chaos' : 'Order';
  const name = type.charAt(0).toUpperCase() + type.slice(1);
  return `/images/cores/LOA_Core_${faction}_${name}.webp`;
}

/** Tooltip payload for one core: the entry plus its icon. */
export function coreTip(entry: (typeof arkGridCores)[string]): ArkGridCoreTip {
  return { ...entry, image: coreIcon(entry.category, entry.type) };
}
