import { existsSync } from 'node:fs';
import path from 'node:path';
import type { CollectionEntry } from 'astro:content';
import { getPublishedArticles } from './published';

export type Article = CollectionEntry<'articles'>;

const PUBLIC_IMAGES = path.join(process.cwd(), 'public', 'images');

/** Root-relative URL of an article, e.g. "/ark-grid/". */
export function articleHref(article: Article): string {
  return `/${article.data.path}/`;
}

/** Throws when a string `heroImage` is not in `public/images/`. Absolute URLs and `image()` assets (checked at build) are not. */
export function assertArticleImages(articles: Article[]): void {
  for (const article of articles) {
    const image = article.data.heroImage;
    if (!image || typeof image !== 'string' || /^(https?:)?\/\//.test(image) || image.startsWith('/')) continue;

    const relative = image.replace(/^\.?\//, '').replace(/^images\//, '');
    if (!existsSync(path.join(PUBLIC_IMAGES, relative))) {
      throw new Error(`Article "${article.id}" uses missing image "${image}" (expected in public/images/)`);
    }
  }
}

/** Published articles that have a `navGroup`, grouped by it. Groups and articles are sorted by name. */
export async function getArticleNavGroups(): Promise<{ label: string; articles: Article[] }[]> {
  const groups = new Map<string, Article[]>();
  for (const article of await getPublishedArticles()) {
    const label = article.data.navGroup;
    if (!label || article.data.hidden) continue;
    groups.set(label, [...(groups.get(label) ?? []), article]);
  }

  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, articles]) => ({
      label,
      articles: articles.sort((a, b) => a.data.title.localeCompare(b.data.title)),
    }));
}

/** Published article at a path. Throws for unknown or unpublished paths so broken links fail the build. */
export async function getArticleByPath(path: string): Promise<Article> {
  const article = (await getPublishedArticles()).find((entry) => entry.data.path === path);
  if (!article) throw new Error(`No published article at path "${path}"`);
  return article;
}

/** UTC calendar date, so the output does not depend on the build machine's time zone. */
export function formatArticleDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
