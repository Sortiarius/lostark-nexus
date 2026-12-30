/** `astro:content` in the preview: the site's own entries, from `/editor/collections.json`. */
import type { CollectionsFile } from '../../../lib/editorRefs';

let loaded: Promise<Record<string, unknown[]>> | undefined;

export function loadCollections(): Promise<Record<string, unknown[]>> {
  loaded ??= fetch('/editor/collections.json')
    .then((response) => {
      if (!response.ok) throw new Error(`collections.json: ${response.status}`);
      return response.json() as Promise<CollectionsFile>;
    })
    .then((file) => {
      for (const article of file.articles) article.data.date = new Date(article.data.date as string);
      return file as unknown as Record<string, unknown[]>;
    })
    .catch((error) => {
      loaded = undefined;
      throw error;
    });
  return loaded;
}

export const getCollection = async (name: string) => (await loadCollections())[name] ?? [];
