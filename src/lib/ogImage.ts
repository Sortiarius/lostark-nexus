import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { getPublishedClasses } from './published';

/** A link preview image: a 1200×630 JPEG under public/. */
export interface OgImage {
  src: string;
  alt: string;
}

/** What a page shows in link previews. */
export interface PagePreview {
  title: string;
  description: string;
  image?: OgImage;
}

/**
 * Link preview image of a class, made by `npm run data:og` from the official KR class art:
 * public/images/og/<class>.jpg. Undefined when the class has none yet.
 */
export function classOgImage(classId: string, className: string): OgImage | undefined {
  const src = `/images/og/${classId}.jpg`;
  if (!existsSync(join(process.cwd(), 'public', src))) return undefined;
  return { src, alt: `${className} official class artwork` };
}

/**
 * The preview of the page at a root path, for redirect pages that lead there, so a short
 * link such as /bard/ shares like /guides/bard/. Only class guides for now; undefined for
 * any other destination.
 */
export async function previewForPath(path: string): Promise<PagePreview | undefined> {
  const id = path.match(/^\/guides\/([^/]+)\/$/)?.[1];
  if (!id) return undefined;
  const entry = (await getPublishedClasses()).find((item) => item.id === id);
  if (!entry) return undefined;
  return {
    // As the class page passes them to GuideLayout.
    title: entry.data.title,
    description: entry.data.description ?? entry.data.title,
    image: classOgImage(entry.id, entry.data.title),
  };
}
