import { existsSync } from 'node:fs';
import path from 'node:path';
import { getCollection } from 'astro:content';
import classData from '../data/redirects/classes.json';
import linkData from '../data/redirects/links.json';
import { getPublishedArticles, isPublished } from './published';

/**
 * Short links carried over from the original Nexus site. They are defined in
 * `src/data/redirects/`:
 *
 * - `classes.json`, keyed by class id (a file in `src/content/classes/`):
 *   - `aliases`: extra names for the class. `/<class>/`, `/<alias>/` and `/guides/<alias>/`
 *     lead to the class guide `/guides/<class>/` once the class is published, and to
 *     `legacyGuide` while it is `incomplete`.
 *   - `links`: class sub-links, `/<class>/<name>/` → URL. A value is either a URL or
 *     `{ "url": "…", "aliases": ["…"] }`.
 * - `links.json`: site-wide short links, `/<name>/` → URL.
 *
 * Names are lowercase; the 404 page sends mixed-case URLs (`/GL`) to their
 * lowercase form. Destinations are absolute URLs, class guides (`/guides/…`), published
 * articles (`/<article path>/`) or root paths of files in `public/`.
 */
type ClassLink = string | { url: string; aliases?: string[] };
type ClassRedirects = Record<string, { aliases?: string[]; legacyGuide?: string; links?: Record<string, ClassLink> }>;

/** One redirect page: `from` is the path without slashes, e.g. "gunlancer/pvp". */
export interface Redirect {
  from: string;
  to: string;
}

interface ClassInfo {
  id: string;
  published: boolean;
}

/** First segments of routes the site serves itself. `/guides/<alias>/` is allowed for class aliases. */
const RESERVED_ROOTS = ['guides', 'classes', 'creators', 'spec-icons', 'search-index.json', '_astro'];

const NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PUBLIC_DIR = path.join(process.cwd(), 'public');

/**
 * Every redirect, built from the JSON files. Throws when a name is invalid, two
 * entries share a path, a path is taken by an article or a reserved root, a class
 * id is unknown, or a local destination is missing from `public/`.
 */
export function buildRedirects(
  classes: ClassInfo[],
  articlePaths: string[],
  classRedirects: ClassRedirects = classData as ClassRedirects,
  links: Record<string, string> = linkData,
): Redirect[] {
  const owners = new Map<string, string>(articlePaths.map((p) => [p, `article "/${p}/"`]));
  const redirects: Redirect[] = [];
  const classIds = new Set(classes.map((entry) => entry.id));

  const add = (from: string, to: string, owner: string) => {
    const taken = owners.get(from);
    if (taken) throw new Error(`Redirect "/${from}/" from ${owner} is already used by ${taken}`);
    const root = from.split('/')[0];
    if (RESERVED_ROOTS.includes(root) && !(root === 'guides' && owner.startsWith('class'))) {
      throw new Error(`Redirect "/${from}/" from ${owner} uses reserved root "/${root}/"`);
    }
    if (existsSync(path.join(PUBLIC_DIR, from, 'index.html'))) {
      throw new Error(`Redirect "/${from}/" from ${owner} is already a page in public/`);
    }
    owners.set(from, owner);
    redirects.push({ from, to: checkDestination(to, owner, articlePaths) });
  };

  const checkName = (name: string, owner: string) => {
    if (!NAME_PATTERN.test(name)) {
      throw new Error(`${owner}: "${name}" must be lowercase letters, numbers and hyphens`);
    }
    return name;
  };

  for (const [id, entry] of Object.entries(classRedirects)) {
    const owner = `class "${id}" in classes.json`;
    const info = classes.find((item) => item.id === id);
    if (!info) throw new Error(`${owner}: no class with that id in src/content/classes/`);

    const aliases = (entry.aliases ?? []).map((alias) => checkName(alias, owner));
    for (const alias of aliases) {
      if (classIds.has(alias)) throw new Error(`${owner}: alias "${alias}" is the id of another class`);
    }

    let guide: string;
    if (info.published) {
      guide = `/guides/${id}/`;
    } else if (entry.legacyGuide) {
      guide = entry.legacyGuide;
    } else {
      throw new Error(`${owner}: the class is incomplete, so it needs a "legacyGuide"`);
    }

    for (const name of [id, ...aliases]) add(name, guide, owner);
    // Published classes own /guides/<id>/; until then it leads to the legacy guide.
    for (const name of info.published ? aliases : [id, ...aliases]) add(`guides/${name}`, guide, owner);

    for (const [linkName, link] of Object.entries(entry.links ?? {})) {
      const { url, aliases: linkAliases = [] } = typeof link === 'string' ? { url: link } : link;
      for (const name of [linkName, ...linkAliases]) add(`${id}/${checkName(name, owner)}`, url, owner);
    }
  }

  for (const [name, url] of Object.entries(links)) {
    add(checkName(name, 'links.json'), url, `"${name}" in links.json`);
  }

  return redirects;
}

/** Absolute URLs, class guides and published articles pass; other root paths must be a file in `public/`. */
function checkDestination(to: string, owner: string, articlePaths: string[]): string {
  if (/^https?:\/\//.test(to)) return to;
  if (!to.startsWith('/')) throw new Error(`${owner}: destination "${to}" must be an absolute URL or start with "/"`);
  if (to.startsWith('/guides/')) return to;
  const page = to.split(/[?#]/)[0];
  if (/\/$/.test(page) && articlePaths.includes(page.slice(1, -1))) return to;
  if (!existsSync(path.join(PUBLIC_DIR, decodeURI(to.split(/[?#]/)[0])))) {
    throw new Error(`${owner}: destination "${to}" is not in public/`);
  }
  return to;
}

/** Every redirect for the current content. */
export async function getRedirects(): Promise<Redirect[]> {
  const [classes, articles] = await Promise.all([getCollection('classes'), getPublishedArticles()]);
  return buildRedirects(
    classes.map((entry) => ({ id: entry.id, published: isPublished(entry) })),
    articles.map((article) => article.data.path),
  );
}
