/** Hover cards of items for the editor's preview, split into small files (see `itemShard`). */
import type { APIRoute, GetStaticPaths } from 'astro';
import { itemShard } from '../../../lib/editorRefs';
import { allItems, itemTip } from '../../../lib/items';

export const getStaticPaths = (() => {
  const shards = new Map<string, Record<string, unknown>>();
  for (const [id, item] of allItems()) {
    const shard = itemShard(id);
    if (!shards.has(shard)) shards.set(shard, {});
    shards.get(shard)![id] = itemTip(id, item).tip;
  }
  return [...shards].map(([shard, tips]) => ({ params: { shard }, props: { tips } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) =>
  new Response(JSON.stringify(props.tips), { headers: { 'Content-Type': 'application/json' } });
