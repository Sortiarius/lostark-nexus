/**
 * Minimap icon registry: resolves a name ("Legion Raid", "legion-raid") or an
 * id ("1_370") to its entry in the generated icon list
 * (`scripts/build-map-icons.mjs`). Icons are hot-linked from the AGS CDN.
 */
import data from '../data/map-icons.json' with { type: 'json' };

const CDN = 'https://cdn.ags.lol/icon/minimap_symbol_';

const icons = data.icons as Record<string, string>;
const names = data.names as Record<string, string[]>;

export interface ResolvedMapIcon {
  /** Display name: the matched one, or the icon's main name for an id. Empty when the game has none. */
  name: string;
  id?: string;
  src?: string;
  /** Set when the reference is unknown or ambiguous — log it during the build. */
  warning?: string;
}

/** "Chef's Kitchen" and "chefs-kitchen" → "chefs-kitchen". */
function keyOf(name: string): string {
  return name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const nameByKey = new Map(Object.keys(names).map((name) => [keyOf(name), name]));

export function resolveMapIcon(ref: string): ResolvedMapIcon {
  if (!ref.trim()) return { name: '', warning: 'icon without a name or id' };

  const id = ref.trim().toLowerCase().replace(/^minimap_symbol_/, '');
  if (Object.hasOwn(icons, id)) return { name: icons[id], id, src: `${CDN}${id}.png` };

  const name = nameByKey.get(keyOf(ref));
  if (!name) return { name: ref.trim(), warning: `no minimap icon "${ref}"` };

  const [first, ...others] = names[name];
  return {
    name,
    id: first,
    src: `${CDN}${first}.png`,
    warning: others.length
      ? `"${name}" matches several icons, using ${first} (pass the id to pick another: ${others.join(', ')})`
      : undefined,
  };
}
