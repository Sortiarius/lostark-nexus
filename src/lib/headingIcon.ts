/**
 * Icon for a `<Section>` or `<Sub>` heading, shared by the heading and the table of
 * contents so both always show the same one.
 *
 * `icon` is looked up in this order, first match wins:
 *   1. an image path or URL ("images/foo.png", "/media/x.webp", "https://…");
 *   2. a class, by title or file id ("Paladin", "guardianknight");
 *   3. a minimap icon, by name or id ("Chaos Dungeon", "1_370");
 *   4. a game icon: skill, engraving, ark grid core, ark passive or item ("Death Yard").
 * `false` shows no icon. Without `icon`, a title that is exactly a class title ("Bard")
 * gets that class's icon.
 */
import { findClass, findClassByTitle } from './classLookup';
import { resolveMapIcon } from './mapIcons';
import { resolveGameIcon } from './gameIcon';
import { img } from './skills';

export type HeadingIconProp = string | false | null | undefined;

const IMAGE_PATH = /^(https?:)?\/\/|^\/|\.(png|webp|jpe?g|svg|gif|avif)$/i;

export async function headingIconSrc(title: string, icon: HeadingIconProp): Promise<string | undefined> {
  if (icon === false) return undefined;

  if (!icon) {
    const cls = await findClassByTitle(title);
    return cls?.data.icon ? img(cls.data.icon) : undefined;
  }

  const ref = icon.trim();
  if (IMAGE_PATH.test(ref)) return img(ref);

  const cls = await findClass(ref);
  if (cls?.data.icon) return img(cls.data.icon);

  const map = resolveMapIcon(ref);
  if (map.src) {
    if (map.warning) console.warn(`[Section] icon "${ref}": ${map.warning}`);
    return map.src;
  }

  const game = resolveGameIcon({ name: ref });
  if (game.src) {
    if (game.warning) console.warn(`[Section] icon "${ref}": ${game.warning}`);
    return game.src;
  }

  console.warn(`[Section] no class, minimap or game icon named "${ref}" (heading "${title}")`);
  return undefined;
}
