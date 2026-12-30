/**
 * Article paths are served from the site root (`/ark-grid/`, `/ark-grid/tier-list/`),
 * so they must not reuse the first segment of a route or static folder the site
 * already owns.
 */
export const RESERVED_ARTICLE_ROOTS = [
  'guides',
  'classes',
  'class-selection',
  'creators',
  'editor',
  'media',
  'search-index.json',
  'css',
  'fonts',
  'images',
  '_astro',
  'favicon.svg',
  'favicon.ico',
  // Images that short links in src/data/redirects/ point to.
  'raids',
  'info',
  'classLinks',
];

/** Lowercase segments of letters, digits and hyphens, joined by single slashes. */
export const ARTICLE_PATH_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/;

/** Throws when two articles share a path or a path starts with a reserved root. */
export function assertArticlePaths(articles: { id: string; data: { path: string } }[]): void {
  const seen = new Map<string, string>();

  for (const article of articles) {
    const { path } = article.data;
    const root = path.split('/')[0];

    if (RESERVED_ARTICLE_ROOTS.includes(root)) {
      throw new Error(`Article "${article.id}" uses reserved path "/${path}/"`);
    }

    const owner = seen.get(path);
    if (owner) {
      throw new Error(`Articles "${owner}" and "${article.id}" both use path "/${path}/"`);
    }
    seen.set(path, article.id);
  }
}
