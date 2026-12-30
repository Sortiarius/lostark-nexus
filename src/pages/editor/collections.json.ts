/** The site's own content for the editor: what components look up (classes, specs, articles…), and what can be opened. */
import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import type { CollectionsFile, ContentEntry } from '../../lib/editorRefs';
import { img } from '../../lib/skills';

export const GET: APIRoute = async () => {
  const entries = async (name: 'classes' | 'specs' | 'builds' | 'specBlocks' | 'articles' | 'chaosBuilds' | 'identity') =>
    (await getCollection(name)).map(({ id, filePath, data }): ContentEntry => {
      const hero = 'heroImage' in data ? data.heroImage : undefined;
      return { id, filePath: filePath?.replaceAll('\\', '/'), data: { ...data, ...(hero ? { heroImage: img(hero) } : {}) } };
    });

  const file: CollectionsFile = {
    classes: await entries('classes'),
    specs: await entries('specs'),
    builds: await entries('builds'),
    specBlocks: await entries('specBlocks'),
    articles: await entries('articles'),
    chaosBuilds: await entries('chaosBuilds'),
    identity: await entries('identity'),
  };
  return new Response(JSON.stringify(file), { headers: { 'Content-Type': 'application/json' } });
};
