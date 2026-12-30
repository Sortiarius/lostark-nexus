/** Opening and exporting: `.zip` files with a document and its images, loose files, and the site's own documents. */
import type { JSONContent } from '@tiptap/core';
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import type { CollectionsFile, ContentEntry } from '../../lib/editorRefs';
import type { Draft, NewDraft } from './draft';
import type { Front, Kind } from './messages';
import { importMdx, slug, type Prop } from './mdx/document';
import { readFront, splitFile } from './mdx/frontmatter';

const REPOSITORY = 'https://raw.githubusercontent.com/Sortiarius/lostark-nexus/master/';
const MAX_ZIP_CONTENT = 300 * 1024 * 1024;
const TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  svg: 'image/svg+xml',
};

/** A reason the user can do something about. */
export class FileProblem extends Error {}

export interface OpenedFile {
  path: string;
  data: Uint8Array;
}

export interface Opened {
  draft: NewDraft;
  images: Map<string, Blob>;
  /** Images the document uses that weren't found. */
  missing: string[];
}

const extension = (path: string) => path.split('.').at(-1)!.toLowerCase();
const directory = (path: string) => path.slice(0, path.lastIndexOf('/') + 1);
export const baseName = (path: string) => path.replace(/^.*\//, '');
export const isDocument = (path: string) => /\.mdx?$/i.test(path) && !baseName(path).startsWith('._');
export const isImage = (path: string) => extension(path) in TYPES;

/** "src/content/articles/a/" + "../b.png" → "src/content/articles/b.png" */
export function resolvePath(from: string, relative: string): string {
  const parts = directory(from).split('/').filter(Boolean);
  for (const part of relative.split('/')) {
    if (part === '..') parts.pop();
    else if (part && part !== '.') parts.push(part);
  }
  return parts.join('/');
}

const decode = (path: string) => {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
};

/** Paths of the document's own images, as written in it. Examples in code blocks don't count. */
export function usedImages(content: JSONContent[], body: string, front: Front): string[] {
  const pattern = new RegExp(`(?:\\.{1,2}/)+[^"'\`()<>{}\\n]+?\\.(?:${Object.keys(TYPES).join('|')})\\b`, 'gi');
  const paths = new Set<string>();
  const find = (text: unknown) => typeof text === 'string' && text.match(pattern)?.forEach((path) => paths.add(path));
  const walk = ({ type, attrs, content: children }: JSONContent) => {
    if (type === 'image' && /^\.{1,2}\//.test(attrs?.imageId)) paths.add(attrs!.imageId);
    find(attrs?.raw);
    for (const { raw } of (attrs?.props ?? []) as Prop[]) find(raw);
    children?.forEach(walk);
  };
  content.forEach(walk);
  body.match(/^import .+$/gm)?.forEach(find);
  if (typeof front.heroImage === 'string' && /^\.{1,2}\//.test(front.heroImage)) paths.add(front.heroImage);
  return [...paths];
}

export function kindOf(path: string, front: Front): Kind {
  if (/(^|\/)articles\//.test(path)) return 'article';
  if (/(^|\/)builds\//.test(path)) return 'build';
  if (/(^|\/)(specs|chaos|identity)\//.test(path) || /\.shared\.mdx?$/.test(path)) return 'block';
  if (front.spec) return front.title ? 'build' : 'block';
  return front.label && !front.title ? 'block' : 'article';
}

export function read(path: string, file: string): { kind: Kind; front: Front; original: { filePath: string; yaml: string; body: string } } {
  const { yaml, body } = splitFile(file);
  let front: Front;
  try {
    front = readFront(yaml);
  } catch {
    throw new FileProblem(`The settings at the top of ${baseName(path)} can't be read. Check the lines between the --- marks.`);
  }
  return { kind: kindOf(path, front), front, original: { filePath: path, yaml, body } };
}

async function open(path: string, file: string, image: (path: string) => Promise<Blob | undefined>): Promise<Opened> {
  const { kind, front, original } = read(path, file);
  let content;
  try {
    content = importMdx(original.body).content;
  } catch (error) {
    const { reason, line } = error as { reason?: string; line?: number };
    throw new FileProblem(`${baseName(path)} has a mistake in its code${line ? `, near line ${line + original.yaml.split('\n').length + 2}` : ''}: ${reason ?? String(error)}`);
  }
  const images = new Map<string, Blob>();
  const missing: string[] = [];
  await Promise.all(
    usedImages(content, original.body, front).map(async (used) => {
      const blob = await image(decode(used));
      if (blob) images.set(used, blob);
      else missing.push(decode(used));
    })
  );
  return {
    draft: { kind, front, doc: { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] }, original, customPath: true },
    images,
    missing,
  };
}

/** Takes zip files apart; other files are kept. */
export async function readFiles(files: File[]): Promise<OpenedFile[]> {
  const result: OpenedFile[] = [];
  for (const file of files) {
    const data = new Uint8Array(await file.arrayBuffer());
    if (!/\.zip$/i.test(file.name)) {
      result.push({ path: file.name, data });
      continue;
    }
    let size = 0;
    let content;
    try {
      content = unzipSync(data, {
        filter: ({ name, originalSize }) => {
          const wanted = !name.startsWith('__MACOSX/') && (isDocument(name) || isImage(name));
          if (wanted) size += originalSize;
          if (size > MAX_ZIP_CONTENT) throw new FileProblem(`${file.name} is too big to open.`);
          return wanted;
        },
      });
    } catch (error) {
      if (error instanceof FileProblem) throw error;
      throw new FileProblem(`${file.name} is not a zip file, or it is damaged.`);
    }
    result.push(...Object.entries(content).map(([path, entry]) => ({ path: path.replaceAll('\\', '/'), data: entry })));
  }
  return result;
}

export function openFile(path: string, files: OpenedFile[]): Promise<Opened> {
  const document = files.find((file) => file.path === path)!;
  return open(path, strFromU8(document.data), async (used) => {
    const wanted = resolvePath(path, used);
    const found =
      files.find((file) => file.path === wanted) ??
      files.find((file) => file.path.endsWith(`/${baseName(used)}`) || file.path === baseName(used));
    return found && new Blob([found.data as Uint8Array<ArrayBuffer>], { type: TYPES[extension(found.path)] });
  });
}

// ── the site's own documents ────────────────────────────────────────────────
export interface SiteDocument {
  title: string;
  detail: string;
  group: 'Articles' | 'Class guides' | 'Smaller parts';
  filePath: string;
  hidden: boolean;
}

let collections: Promise<CollectionsFile> | undefined;

/** Loaded once. A failed load is tried again next time. */
export function loadSite(): Promise<CollectionsFile> {
  collections ??= fetch('/editor/collections.json')
    .then((response) => {
      if (!response.ok) throw new Error(`collections.json: ${response.status}`);
      return response.json() as Promise<CollectionsFile>;
    })
    .catch((error) => {
      collections = undefined;
      throw error;
    });
  return collections;
}

const text = (value: unknown) => (typeof value === 'string' ? value.replace(/\[\[(?:\w+:)?([^\]|]+)[^\]]*\]\]/g, '$1') : '');

export async function siteDocuments(): Promise<SiteDocument[]> {
  const site = await loadSite();
  const spec = (id: unknown) => site.specs.find((entry) => entry.id === id);
  const className = (id: unknown) => text(site.classes.find((entry) => entry.id === id)?.data.title) || String(id);
  const place = (id: unknown) => `${className(spec(id)?.data.class ?? String(id).split('/')[0])}, ${text(spec(id)?.data.label) || String(id)}`;
  const isHidden = (id: unknown) => Boolean(spec(id)?.data.incomplete || site.classes.find((entry) => entry.id === spec(id)?.data.class)?.data.incomplete);
  const list = (group: SiteDocument['group'], entries: ContentEntry[], describe: (entry: ContentEntry) => Omit<SiteDocument, 'group' | 'filePath'>) =>
    entries
      .filter((entry) => entry.filePath)
      .map((entry) => ({ group, filePath: entry.filePath!, ...describe(entry) }))
      .sort((a, b) => a.detail.localeCompare(b.detail) || a.title.localeCompare(b.title));
  return [
    ...list('Articles', site.articles, ({ data }) => ({ title: text(data.title), detail: `/${String(data.path)}/`, hidden: Boolean(data.incomplete) })),
    ...list('Class guides', site.builds, ({ data }) => ({ title: text(data.label), detail: place(data.spec), hidden: Boolean(data.incomplete) || isHidden(data.spec) })),
    ...list('Smaller parts', site.specBlocks, ({ data }) => ({ title: text(data.label), detail: place(data.spec), hidden: isHidden(data.spec) })),
    ...list('Smaller parts', site.chaosBuilds, ({ id, data }) => ({ title: text(data.label), detail: className(id), hidden: Boolean(data.incomplete) })),
    ...list('Smaller parts', site.identity, ({ id, data }) => ({ title: text(data.label), detail: className(id), hidden: Boolean(data.hidden) })),
  ];
}

const remote = (path: string) => REPOSITORY + path.split('/').map(encodeURIComponent).join('/');

export async function openSiteDocument({ filePath, title }: SiteDocument): Promise<Opened> {
  let response;
  try {
    response = await fetch(remote(filePath), { cache: 'no-cache' });
  } catch {
    throw new FileProblem('GitHub could not be reached. Check your connection and try again.');
  }
  if (response.status === 404) throw new FileProblem(`“${title}” isn't on GitHub yet.`);
  if (!response.ok) throw new FileProblem(`GitHub didn't send “${title}” (error ${response.status}). Try again in a few minutes.`);
  return open(filePath, await response.text(), async (used) => {
    try {
      const image = await fetch(remote(resolvePath(filePath, used)));
      if (!image.ok) return undefined;
      return new Blob([await image.arrayBuffer()], { type: TYPES[extension(used)] });
    } catch {
      return undefined;
    }
  });
}

// ── export ──────────────────────────────────────────────────────────────────
/** Where a new document goes in the repository. */
export function newFilePath(kind: Kind, front: Front): string {
  const name = slug(String(front.label && kind !== 'article' ? front.label : (front.title ?? ''))) || 'untitled';
  if (kind === 'build') return `src/content/builds/${String(front.spec ?? 'class/spec')}/${name}.mdx`;
  return `src/content/articles/${name}/${name}.mdx`;
}

/** Loose files are opened by name only: then the place is worked out as for a new one, with the same name. */
export function exportPath({ kind, front, original }: Pick<Draft, 'kind' | 'front' | 'original'>): string {
  if (!original) return newFilePath(kind, front);
  if (original.filePath.includes('src/content/')) return original.filePath.slice(original.filePath.indexOf('src/content/'));
  const name = baseName(original.filePath);
  if (kind === 'build') return `src/content/builds/${String(front.spec ?? 'class/spec')}/${name}`;
  if (kind === 'article') return `src/content/articles/${name.replace(/\.mdx?$/, '')}/${name}`;
  return name;
}

export async function makeZip(filePath: string, file: string, images: Map<string, Blob>): Promise<Blob> {
  const content: Zippable = { [filePath]: strToU8(file) };
  // Images are compressed already.
  for (const [path, image] of images) content[resolvePath(filePath, decode(path))] = [new Uint8Array(await image.arrayBuffer()), { level: 0 }];
  return new Blob([zipSync(content) as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
}

export function download(blob: Blob, name: string) {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
