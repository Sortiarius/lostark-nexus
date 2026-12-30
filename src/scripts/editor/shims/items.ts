/**
 * `src/lib/items.ts` in the preview. All item descriptions are 17 MB, so this only knows the names in
 * `/editor/items.json`; `preview.ts` loads the description of each item it draws.
 */
import type { ArkItemTip } from '../../../lib/arkTooltip';
import { ICON_CDN, type ItemsFile } from '../../../lib/editorRefs';

interface Item {
  name: string;
  grade: number;
  cdn: string;
}

export let ITEM_GRADES: ItemsFile['grades'] = {};
const byId = new Map<string, Item>();
/** Best match first, see `items.json.ts`. */
const byName = new Map<string, string[]>();
let loaded: Promise<void> | undefined;

/** Has to finish before anything is drawn: components look items up synchronously. */
export function loadItems(): Promise<void> {
  loaded ??= fetch('/editor/items.json')
    .then((response) => {
      if (!response.ok) throw new Error(`items.json: ${response.status}`);
      return response.json() as Promise<ItemsFile>;
    })
    .then(({ grades, items }) => {
      ITEM_GRADES = grades;
      for (const [name, id, grade, icon] of items) {
        byId.set(id, { name, grade, cdn: `${ICON_CDN}${icon}.png` });
        const key = name.toLowerCase();
        const ids = byName.get(key);
        if (ids) ids.push(id);
        else byName.set(key, [id]);
      }
    })
    .catch((error) => {
      loaded = undefined;
      throw error;
    });
  return loaded;
}

export function gradeOf(value: string | number | undefined): number | undefined {
  if (value === undefined || value === '') return undefined;
  const wanted = String(value).trim().toLowerCase();
  const match = Object.entries(ITEM_GRADES).find(([, info]) => info.label && info.label.toLowerCase() === wanted);
  return match ? Number(match[0]) : Number.isFinite(Number(wanted)) ? Number(wanted) : undefined;
}

export function resolveItem({ name, id, grade }: { name: string; id?: string; grade?: string | number }) {
  const ids = byName.get(name.trim().toLowerCase());
  if (id && byId.has(id)) return { name: byId.get(id)!.name, id, item: byId.get(id) };
  if (!ids) return { name, warning: `no item named "${name}"` };
  const wanted = gradeOf(grade);
  const picked = (wanted !== undefined && ids.find((entry) => byId.get(entry)!.grade === wanted)) || ids[0];
  const item = byId.get(picked)!;
  // An id the list leaves out still has its own hover card.
  return { name: item.name, id: id ?? picked, item };
}

export function itemTip(id: string, item: Item): { key: string; tip: ArkItemTip } {
  const { label = '', color = '' } = ITEM_GRADES[item.grade] ?? {};
  return { key: id, tip: { name: item.name, grade: item.grade, gradeLabel: label, gradeColor: color, image: item.cdn, effect: '' } };
}
