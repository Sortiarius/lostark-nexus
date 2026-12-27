import arkgrid from '../data/arkgrid-cores.json';
import arkgridSets from '../data/arkgrid-sets.json';
// Classes not in the global data yet (Tracer), from the KR client, in English.
import krArkgrid from '../data/kr/arkgrid.en.json';
import type { ArkGridCoreTip } from './arkTooltip';

export type ArkGridGrade = 'ancient' | 'relic';

type CoreMap = Record<string, Omit<ArkGridCoreTip, 'image'>>;
const coreMaps = {
  ancient: { ...arkgrid.cores, ...krArkgrid.cores } as CoreMap,
  relic: { ...arkgrid.relicCores, ...krArkgrid.relicCores } as CoreMap,
};

export const arkGridCores = coreMaps.ancient;

/** Spec id ("sorceress/reflux") → its three sets, each a [Sun, Moon, Star] core id triple. */
export const arkGridSets = { ...arkgridSets, ...krArkgrid.sets } as Record<string, string[][]>;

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

// Spec labels from the spec YAML files, read raw: Vite has no YAML loader here.
const specFiles = import.meta.glob<string>('../content/specs/*/*.{yaml,yml}', {
  eager: true,
  query: '?raw',
  import: 'default',
});
const specLabels: Record<string, string> = {};
for (const [path, raw] of Object.entries(specFiles)) {
  const id = path.replace(/^.*\/specs\//, '').replace(/\.ya?ml$/, '');
  const label = raw.match(/^label:\s*["']?(.+?)["']?\s*$/m)?.[1];
  if (label) specLabels[id] = label;
}

/** Core id → spec id ("slayer/punisher"). Only Order cores belong to a spec. */
const coreSpecs: Record<string, string> = {};
for (const [spec, sets] of Object.entries(arkGridSets))
  for (const triple of sets) for (const id of triple) coreSpecs[id] = spec;

/** Display name of the spec a core belongs to; undefined for Chaos cores. Specs
 *  without a YAML file yet (KR-only classes) fall back to their title-cased slug. */
export function coreSpecLabel(id: string): string | undefined {
  const spec = coreSpecs[id];
  if (!spec) return undefined;
  return specLabels[spec] ?? spec.split('/')[1].replace(/(^|-)(\w)/g, (_, dash, c) => (dash ? ' ' : '') + c.toUpperCase());
}

/** Tooltip payload for one core: the entry plus its icon and spec. */
export function coreTip(entry: (typeof arkGridCores)[string], id: string): ArkGridCoreTip {
  const spec = coreSpecLabel(id);
  return { ...entry, image: coreIcon(entry.category, entry.type), ...(spec ? { spec } : {}) };
}
