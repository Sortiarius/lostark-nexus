/**
 * Data for the content creators page (`/creators/`), from `src/content/creators/`.
 */
import { getCollection } from 'astro:content';
import { baseClasses } from './baseClasses';
import { CREATOR_LANGUAGES, CREATOR_PLATFORMS, type CreatorLanguage, type CreatorPlatform } from './creatorOptions';

export interface CreatorClass {
  id: string;
  title: string;
  /** One-colour emblem, painted with a CSS mask. */
  emblem: string;
}

export interface Creator {
  id: string;
  name: string;
  platform: CreatorPlatform;
  href: string;
  language: CreatorLanguage;
  description: string;
  avatar?: string;
  initials: string;
  /** Main class first. */
  classes: CreatorClass[];
  /** Makes guides or general content: an "Informational" tag, and listed before class players. */
  informational: boolean;
  main?: CreatorClass;
  /** Card background: the main class's art. */
  art?: string;
  socials: { platform: CreatorPlatform; href: string }[];
  recommended: boolean;
}

export interface CreatorClassGroup {
  label: string;
  classes: CreatorClass[];
}

const emblemOf = (id: string) => `/images/showcase/emblems/${id}.webp`;
const tileOf = (id: string) => `/images/showcase/tiles/${id}.webp`;

/** Every class, grouped by base class in the site's usual order, for the class filter. */
export async function getCreatorClassGroups(): Promise<CreatorClassGroup[]> {
  const classes = await getCollection('classes');
  return baseClasses.map((label) => ({
    label,
    classes: classes
      .filter((cls) => cls.data.baseClass === label)
      .sort((a, b) => a.data.title.localeCompare(b.data.title))
      .map((cls) => ({ id: cls.id, title: cls.data.title, emblem: emblemOf(cls.id) })),
  }));
}

/** Creators: recommended first, then informational, then by name. */
export async function getCreators(): Promise<Creator[]> {
  const [entries, classes] = await Promise.all([getCollection('creators'), getCollection('classes')]);
  const titles = new Map(classes.map((cls) => [cls.id, cls.data.title]));
  const toClass = (id: string): CreatorClass => ({ id, title: titles.get(id) ?? id, emblem: emblemOf(id) });

  return entries
    .map(({ id, data }) => {
      const ids = [...new Set([data.main?.id, ...data.classes.map((ref) => ref.id)].filter((x): x is string => !!x))];
      return {
        id,
        name: data.name,
        platform: data.platform,
        href: data.href,
        language: data.language,
        description: data.description,
        avatar: data.avatar,
        initials: initialsOf(data.name),
        classes: ids.map(toClass),
        informational: data.informational || ids.length === 0,
        main: data.main ? toClass(data.main.id) : undefined,
        art: data.main ? tileOf(data.main.id) : undefined,
        socials: data.socials,
        recommended: data.recommended,
      };
    })
    .sort(
      (a, b) =>
        Number(b.recommended) - Number(a.recommended) ||
        Number(b.informational) - Number(a.informational) ||
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/);
  return (words.length > 1 ? words.map((w) => w[0]).join('') : name.slice(0, 1)).slice(0, 2).toUpperCase();
}

export { CREATOR_LANGUAGES, CREATOR_PLATFORMS };
