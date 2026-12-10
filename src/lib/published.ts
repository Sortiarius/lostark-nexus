import { getCollection } from 'astro:content';

/** False for entries marked `incomplete: true`; they are hidden from routes, nav and listings. */
export function isPublished(entry: { data: { incomplete: boolean } }): boolean {
  return !entry.data.incomplete;
}

export async function getPublishedClasses() {
  return (await getCollection('classes')).filter(isPublished);
}

export async function getPublishedSpecs() {
  return (await getCollection('specs')).filter(isPublished);
}

export async function getPublishedBuilds() {
  return (await getCollection('builds')).filter(isPublished);
}

/** Published chaos builds; the id is the class id. */
export async function getPublishedChaosBuilds() {
  return (await getCollection('chaosBuilds')).filter(isPublished);
}

/** Published articles, newest first. */
export async function getPublishedArticles() {
  return (await getCollection('articles'))
    .filter(isPublished)
    .sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}
