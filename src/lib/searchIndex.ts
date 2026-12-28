import { getPublishedArticles, getPublishedBuilds, getPublishedClasses, getPublishedSpecs } from './published';
import { articleHref } from './articles';
import { buildHref, leafIdOf } from './builds';
import { plainText } from './richText';
import { img } from './skills';
import type { SearchEntry } from './search';

/**
 * Entries for the header search: published classes, their specs, their
 * builds and standalone articles. Entries of `incomplete` classes or specs are
 * left out, so a build only appears when its spec and class are both visible.
 */
export async function buildSearchIndex(): Promise<SearchEntry[]> {
  const [classes, specs, builds, articles] = await Promise.all([
    getPublishedClasses(),
    getPublishedSpecs(),
    getPublishedBuilds(),
    getPublishedArticles(),
  ]);

  const visibleClasses = new Map(classes.map((cls) => [cls.id, cls]));
  const visibleSpecs = specs.filter((spec) => visibleClasses.has(spec.data.class));
  const specById = new Map(visibleSpecs.map((spec) => [spec.id, spec]));
  const entries: SearchEntry[] = [];

  for (const cls of classes) {
    entries.push({
      type: 'class',
      title: cls.data.title,
      summary: plainText(cls.data.description ?? cls.data.subtitle ?? ''),
      path: '',
      href: `/guides/${cls.id}/`,
      icon: cls.data.icon ? img(cls.data.icon) : undefined,
    });
  }

  for (const spec of visibleSpecs) {
    const cls = visibleClasses.get(spec.data.class)!;
    entries.push({
      type: 'spec',
      title: plainText(spec.data.label),
      summary: plainText(spec.data.tagline ?? ''),
      path: cls.data.title,
      href: `/guides/${cls.id}/${leafIdOf(spec)}/`,
      icon: cls.data.icon ? img(cls.data.icon) : undefined,
    });
  }

  for (const build of builds) {
    const spec = specById.get(build.data.spec);
    if (!spec) continue;
    const cls = visibleClasses.get(spec.data.class)!;
    entries.push({
      type: 'build',
      title: build.data.title,
      summary: plainText(build.data.summary ?? ''),
      path: `${cls.data.title} › ${plainText(spec.data.label)}`,
      href: buildHref(`/guides/${cls.id}/${leafIdOf(spec)}/`, leafIdOf(build)),
      icon: cls.data.icon ? img(cls.data.icon) : undefined,
    });
  }

  for (const article of articles) {
    if (article.data.hidden) continue;
    entries.push({
      type: 'article',
      title: article.data.title,
      summary: plainText(article.data.summary ?? article.data.description ?? ''),
      path: article.data.subtitle ?? '',
      href: articleHref(article),
      image: article.data.heroImage ? img(article.data.heroImage) : undefined,
    });
  }

  return entries;
}
