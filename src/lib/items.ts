/**
 * Item registry: resolves an item name (or explicit id) to its entry in the
 * generated item database (`scripts/build-items.mjs`) and builds its tooltip
 * payload. Icons are hot-linked from the AGS CDN.
 *
 * The name index is small and imported directly; the entries live in per-letter
 * shards that are read at build time only, so a page serializes just the items
 * it references.
 */
import itemIndex from '../data/items-index.json';
import type { ArkItemTip } from './arkTooltip';

export interface ItemEntry {
  name: string;
  /** Item grade, 0–9 (see `ITEM_GRADES`). */
  grade: number;
  /** Icon slug, e.g. "use_13_108". */
  icon: string;
  /** https://cdn.ags.lol/icon/<slug>.png */
  cdn: string;
  /** Effect / description text with game colors as HTML; empty when none. */
  description: string;
  /** Astrogem processing attempts at this rarity; absent for other items. */
  attempts?: number;
  /** Required Willpower of the astrogem; absent for other items. */
  willpower?: number;
}

interface IndexEntry {
  bucket: string;
  ids: string[];
}

export interface ItemGradeInfo {
  label: string;
  /** Name colour in the tooltip. */
  color: string;
}

/**
 * Rank labels and colours for `Item.Grade`. The labels are the game's
 * `tip.name.enum_itemgrade_*` names. The order was checked against items:
 * "Epic Hell Key…" is grade 3, "Legendary Hell Key…" is grade 4,
 * "Great Stone of Soaring" is grade 6 (Ancient) and "Sidereal Energy" is grade 7.
 *
 * Colours for Normal through Ancient are the game's own grade colours (the
 * honor title palette in GameMsg). Epic and Sidereal are estimated from the
 * in-game rank list. Grade 9 is quest and special items with no rank, so it
 * stays unlabelled and neutral.
 */
export const ITEM_GRADES: Record<number, ItemGradeInfo> = {
  0: { label: 'Normal', color: '#FFFFFF' },
  1: { label: 'Uncommon', color: '#91FE02' },
  2: { label: 'Rare', color: '#00B5FF' },
  3: { label: 'Epic', color: '#C26BFF' },
  4: { label: 'Legendary', color: '#F99200' },
  5: { label: 'Relic', color: '#FF6000' },
  6: { label: 'Ancient', color: '#E3C7A1' },
  7: { label: 'Sidereal', color: '#3EE8D6' },
  9: { label: '', color: '#9CA3AF' },
};

const index = itemIndex as unknown as Record<string, IndexEntry>;
const shards = import.meta.glob<Record<string, ItemEntry>>('../data/items/*.json', {
  eager: true,
  import: 'default',
});

let lowerNames: Map<string, string> | undefined;
let bucketById: Map<string, string> | undefined;

function shardFor(bucket: string): Record<string, ItemEntry> {
  return shards[`../data/items/${bucket}.json`] ?? {};
}

/** Lower-cased display name → exact display name, for case-insensitive lookups. */
function lowerNameIndex(): Map<string, string> {
  if (!lowerNames) {
    lowerNames = new Map();
    for (const name of Object.keys(index)) lowerNames.set(name.toLowerCase(), name);
  }
  return lowerNames;
}

/** Item id → shard bucket, so an explicit id can be looked up directly. */
function bucketIndex(): Map<string, string> {
  if (!bucketById) {
    bucketById = new Map();
    for (const entry of Object.values(index)) {
      for (const id of entry.ids) bucketById.set(id, entry.bucket);
    }
  }
  return bucketById;
}

export function itemEntry(id: string): ItemEntry | undefined {
  const bucket = bucketIndex().get(id);
  return bucket ? shardFor(bucket)[id] : undefined;
}

/** Every item in the name index, as [id, entry]. */
export function* allItems(): Generator<[string, ItemEntry]> {
  for (const { bucket, ids } of Object.values(index)) {
    const shard = shardFor(bucket);
    for (const id of ids) if (shard[id]) yield [id, shard[id]];
  }
}

export interface ResolvedItem {
  name: string;
  id?: string;
  item?: ItemEntry;
  /** Set when the name is unknown, ambiguous or the rank is missing — log it during the build. */
  warning?: string;
}

/** Rank number from a rank label ("Epic") or a number; undefined when unknown. */
export function gradeOf(value: string | number | undefined): number | undefined {
  if (value === undefined || value === '') return undefined;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  const wanted = value.trim().toLowerCase();
  const match = Object.entries(ITEM_GRADES).find(([, info]) => info.label && info.label.toLowerCase() === wanted);
  return match ? Number(match[0]) : Number.isFinite(Number(wanted)) ? Number(wanted) : undefined;
}

/**
 * Resolve an item by display name, `id`, or rank. Several items can share a
 * name, one per rank (astrogems, for example): `grade` picks the rank, and
 * without it the highest rank wins. An explicit `id` overrides both.
 */
export function resolveItem({
  name,
  id,
  grade,
}: {
  name: string;
  id?: string;
  grade?: string | number;
}): ResolvedItem {
  let note: string | undefined;
  if (id) {
    const item = itemEntry(id);
    if (item) return { name: item.name, id, item };
    note = `no item with id ${id} ("${name}") — falling back to the name`;
  }

  const exact = Object.hasOwn(index, name) ? name : lowerNameIndex().get(name.trim().toLowerCase());
  const ref = exact && Object.hasOwn(index, exact) ? index[exact] : undefined;
  if (!exact || !ref) return { name, warning: note ?? `no item named "${name}"` };

  const all = ref.ids
    .map((candidate) => ({ candidate, item: shardFor(ref.bucket)[candidate] }))
    .filter((c): c is { candidate: string; item: ItemEntry } => Boolean(c.item));
  // highest rank first; within a rank, entries with a description and a
  // processing count come first
  const sorted = (list: typeof all) =>
    [...list].sort(
      (a, b) =>
        b.item.grade - a.item.grade ||
        Number(Boolean(b.item.description)) - Number(Boolean(a.item.description)) ||
        Number(b.item.attempts !== undefined) - Number(a.item.attempts !== undefined) ||
        Number(a.candidate) - Number(b.candidate)
    );

  let candidates = sorted(all);
  if (grade !== undefined && grade !== '') {
    const matching = sorted(all.filter((c) => c.item.grade === gradeOf(grade)));
    if (matching.length) candidates = matching;
    else note = `no "${exact}" at rank ${grade} — using the highest rank instead`;
  }

  const picked = candidates[0];
  if (!picked) return { name, warning: `no item named "${name}"` };
  const sameRank = candidates.filter((c) => c.item.grade === picked.item.grade).length;
  const warning =
    sameRank > 1 && note === undefined && (grade === undefined || grade === '')
      ? `${sameRank} items named "${exact}" at rank ${ITEM_GRADES[picked.item.grade]?.label || picked.item.grade} — using id ${picked.candidate} (pass id to override)`
      : note;
  return { name: exact, id: picked.candidate, item: picked.item, warning };
}

/** Tooltip payload for one item, keyed by its id. */
export function itemTip(id: string, item: ItemEntry): { key: string; tip: ArkItemTip } {
  return {
    key: id,
    tip: {
      name: item.name,
      grade: item.grade,
      gradeLabel: ITEM_GRADES[item.grade]?.label ?? '',
      gradeColor: ITEM_GRADES[item.grade]?.color ?? '',
      image: item.cdn,
      effect: item.description,
      attempts: item.attempts,
      willpower: item.willpower,
    },
  };
}
