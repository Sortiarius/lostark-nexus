import { getCollection, type CollectionEntry } from 'astro:content';

/**
 * Class entry by title or file id, case-insensitive: "Paladin" or "guardianknight".
 * Undefined when no class matches.
 */
export async function findClass(name: string): Promise<CollectionEntry<'classes'> | undefined> {
  const key = name.trim().toLowerCase();
  return (await getCollection('classes')).find(
    (entry) => entry.data.title.toLowerCase() === key || entry.id.toLowerCase() === key,
  );
}

/** Class entry whose title is exactly `title`, case-insensitive. File ids don't count. */
export async function findClassByTitle(title: string): Promise<CollectionEntry<'classes'> | undefined> {
  const key = title.trim().toLowerCase();
  return (await getCollection('classes')).find((entry) => entry.data.title.toLowerCase() === key);
}
