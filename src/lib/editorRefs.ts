/**
 * Shared by the article editor (`/editor/`), its preview and the JSON files they load:
 * what can be mentioned in an article, and which file holds a mention's hover card.
 * Runs in the browser, so keep the game data out of here.
 */
export type RefKind = 'skill' | 'passive' | 'tripod' | 'item' | 'core' | 'engraving' | 'class' | 'icon' | 'article';

export interface EditorRef {
  kind: RefKind;
  name: string;
  /** What a mention looks like in the file, e.g. `<Skill name="Astaros" />`. */
  tag: string;
  /** Tells apart results that share a name, e.g. the class of a skill. */
  detail: string;
  icon: string;
  /** Rarity colour of an item. */
  color?: string;
}

/** A self-closing tag, the way guides write them. */
export function mentionTag(component: string, props: Record<string, string | number | undefined>): string {
  const written = Object.entries(props)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => {
      if (typeof value === 'number') return `${key}={${value}}`;
      return /["\\]/.test(value!) ? `${key}={${JSON.stringify(value)}}` : `${key}="${value}"`;
    });
  return `<${[component, ...written].join(' ')} />`;
}

/** Item row in `/editor/items.json`: name, id, grade, icon slug. Arrays, because there are ~47,000. */
export type ItemRow = [name: string, id: string, grade: number, icon: string];

export interface ItemsFile {
  grades: Record<string, { label: string; color: string }>;
  items: ItemRow[];
}

export const ICON_CDN = 'https://cdn.ags.lol/icon/';

/** Hover cards of items are split over this many files, so a mention loads a small one. */
const ITEM_SHARDS = 256;

/** File in `/editor/tips/` with the hover card of an item. */
export const itemShard = (id: string): string => `item-${(Number.parseInt(id, 10) || 0) % ITEM_SHARDS}`;

/** One entry of a content collection, in `/editor/collections.json`. */
export interface ContentEntry {
  id: string;
  /** From the repository root, e.g. "src/content/builds/bard/true-courage/true-courage.mdx". */
  filePath?: string;
  data: Record<string, unknown>;
}

export type CollectionsFile = Record<
  'classes' | 'specs' | 'builds' | 'specBlocks' | 'articles' | 'chaosBuilds' | 'identity',
  ContentEntry[]
>;
