/** Search over everything an article can mention. */
import { ICON_CDN, mentionTag, type EditorRef, type ItemsFile } from '../../lib/editorRefs';

type Entry = EditorRef & { key: string };

const MAX_RESULTS = 40;
/** Same-quality matches: what guides mention most comes first. */
const KIND_ORDER = ['class', 'skill', 'engraving', 'core', 'passive', 'icon', 'tripod', 'item', 'article'];

const fold = (text: string) => text.toLowerCase().replace(/[’]/g, "'").trim();

async function json<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}

let entries: Promise<Entry[]> | undefined;

/** Loaded once, when a search first opens. A failed load is tried again next time. */
export function loadReferences(): Promise<Entry[]> {
  entries ??= Promise.all([json<EditorRef[]>('/editor/references.json'), json<ItemsFile>('/editor/items.json')])
    .then(([refs, { grades, items }]) => {
      const list: Entry[] = refs.map((ref) => ({ ...ref, key: fold(ref.name) }));
      const seen = new Set<string>();
      for (const [name, id, grade, icon] of items) {
        // The first one is what the name alone stands for.
        const first = !seen.has(name.toLowerCase());
        seen.add(name.toLowerCase());
        const { label, color } = grades[grade] ?? { label: '', color: '' };
        list.push({
          kind: 'item',
          name,
          tag: mentionTag('Item', { name, id: first ? undefined : id }),
          detail: label ? `${label} item` : 'Item',
          icon: `${ICON_CDN}${icon}.png`,
          color: color || undefined,
          key: fold(name),
        });
      }
      return list;
    })
    .catch((error) => {
      entries = undefined;
      throw error;
    });
  return entries;
}

/** Best matches first: exact, start of the name, start of a word, anywhere. Every word has to appear. */
export function search(list: Entry[], query: string, articles: boolean): EditorRef[] {
  const wanted = fold(query);
  const words = wanted.split(/\s+/).filter(Boolean);
  if (!words.length) return articles ? list.filter((entry) => entry.kind === 'article') : [];

  const found: { entry: Entry; score: number }[] = [];
  for (const entry of list) {
    if ((entry.kind === 'article') !== articles) continue;
    if (!words.every((word) => entry.key.includes(word))) continue;
    const match = entry.key === wanted ? 0 : entry.key.startsWith(wanted) ? 1 : ` ${entry.key}`.includes(` ${wanted}`) ? 2 : 3;
    found.push({ entry, score: match * 10 + KIND_ORDER.indexOf(entry.kind) });
  }
  return found
    .sort((a, b) => a.score - b.score || a.entry.name.length - b.entry.name.length || a.entry.name.localeCompare(b.entry.name))
    .slice(0, MAX_RESULTS)
    .map(({ entry: { key: _, ...ref } }) => ref);
}
