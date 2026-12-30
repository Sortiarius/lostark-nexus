/** Item names for the editor's search and preview: one row per name and rarity, the rarity a guide gets by default first. */
import type { APIRoute } from 'astro';
import type { ItemRow, ItemsFile } from '../../lib/editorRefs';
import { allItems, ITEM_GRADES, resolveItem } from '../../lib/items';

export const GET: APIRoute = () => {
  const items: ItemRow[] = [];
  const seen = new Set<string>();
  for (const [, { name, grade }] of allItems()) {
    const key = `${grade}:${name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const { id, item } = resolveItem({ name, grade });
    if (id && item) items.push([name, id, grade, item.icon]);
  }
  items.sort((a, b) => b[2] - a[2]);
  const file: ItemsFile = { grades: ITEM_GRADES, items };
  return new Response(JSON.stringify(file), { headers: { 'Content-Type': 'application/json' } });
};
