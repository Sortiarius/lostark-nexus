/**
 * Client-side search over the guide index. Kept free of Astro imports so the
 * browser bundle can use it. The index itself is built in `searchIndex.ts`.
 */

export type SearchType = 'class' | 'spec' | 'build' | 'article';

export interface SearchEntry {
  type: SearchType;
  title: string;
  /** One-line summary: class description, spec tagline or build summary. */
  summary: string;
  /** Breadcrumb shown under the title, e.g. "Souleater › Full Moon Harvester". */
  path: string;
  href: string;
  /** Resolved image URL of the class icon. */
  icon?: string;
  /** Resolved article artwork, shown as a thumbnail instead of the icon. */
  image?: string;
}

export interface SearchGroup {
  type: SearchType;
  label: string;
  items: SearchEntry[];
}

const GROUPS: { type: SearchType; label: string }[] = [
  { type: 'class', label: 'Classes' },
  { type: 'spec', label: 'Specs' },
  { type: 'build', label: 'Builds' },
  { type: 'article', label: 'Articles' },
];

const LIMIT_PER_GROUP = 8;

/** Lowercase, strip accents and punctuation, collapse spaces. */
export function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function score(entry: SearchEntry, query: string, tokens: string[]): number {
  const title = normalize(entry.title);
  const summary = normalize(entry.summary);

  if (title === query) return 100;
  if (title.startsWith(query)) return 80;
  if (title.split(' ').some((word) => word.startsWith(query))) return 60;
  if (title.includes(query)) return 50;
  if (tokens.every((token) => title.includes(token))) return 40;
  if (summary.includes(query)) return 20;
  if (tokens.every((token) => title.includes(token) || summary.includes(token))) return 10;
  return 0;
}

export function searchEntries(entries: SearchEntry[], rawQuery: string): SearchGroup[] {
  const query = normalize(rawQuery);
  if (!query) return [];

  const tokens = query.split(' ');
  const scored = entries
    .map((entry) => ({ entry, value: score(entry, query, tokens) }))
    .filter((hit) => hit.value > 0);

  return GROUPS.map((group) => ({
    type: group.type,
    label: group.label,
    items: scored
      .filter((hit) => hit.entry.type === group.type)
      .sort((a, b) => b.value - a.value || a.entry.title.localeCompare(b.entry.title))
      .slice(0, LIMIT_PER_GROUP)
      .map((hit) => hit.entry),
  })).filter((group) => group.items.length > 0);
}
