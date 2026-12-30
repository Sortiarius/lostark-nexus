/** The open documents and their images, kept in this browser. IndexedDB, because images outgrow localStorage. */
import type { JSONContent } from '@tiptap/core';
import { mentionTag } from '../../lib/editorRefs';
import type { Front, Kind } from './messages';

export interface Draft {
  id: string;
  /** Tabs are in this order. */
  createdAt: number;
  kind: Kind;
  front: Front;
  doc: JSONContent;
  /** The file it was opened from. New files get their place when they are exported. */
  original?: { filePath: string; yaml: string; body: string };
  /** The page address was typed by hand, so it no longer follows the title. */
  customPath: boolean;
  savedAt: number;
}

/** A document that has no tab yet. */
export type NewDraft = Omit<Draft, 'id' | 'createdAt' | 'savedAt'>;

/** What the tab bar shows of a document. */
export type Entry = Pick<Draft, 'id' | 'createdAt' | 'kind'> & { title: string };

export const entryOf = ({ id, createdAt, kind, front }: Pick<Draft, 'id' | 'createdAt' | 'kind' | 'front'>): Entry => ({
  id,
  createdAt,
  kind,
  title: String(front[kind === 'block' ? 'label' : 'title'] ?? '').trim(),
});

/** Thrown when another window saved or closed the document after this one last saved it. */
export class DraftConflict extends Error {}

/** Thrown when a tab with an older version of the editor keeps the database from being updated. */
export class OldEditorOpen extends Error {}

const DOCUMENTS = 'documents';
/** Keys are [id of the document, path of the image]. */
const IMAGES = 'images';

// ── other windows ───────────────────────────────────────────────────────────
export type Change = { type: 'saved'; entry: Entry } | { type: 'closed'; id: string };

const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('nexus-editor') : undefined;
const announce = (change: Change) => channel?.postMessage(change);

/** Called when the editor in another window saved or closed a document. */
export const onOtherWindow = (listener: (change: Change) => void) =>
  channel?.addEventListener('message', (event: MessageEvent<Change>) => listener(event.data));

// ── database ────────────────────────────────────────────────────────────────
let connection: Promise<IDBDatabase> | undefined;

function database(): Promise<IDBDatabase> {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('nexus-editor', 2);
    request.onupgradeneeded = ({ oldVersion }) => {
      if (oldVersion === 1) moveSingleDraft(request.result, request.transaction!);
      else {
        request.result.createObjectStore(DOCUMENTS, { keyPath: 'id' });
        request.result.createObjectStore(IMAGES);
      }
    };
    request.onblocked = () => reject(new OldEditorOpen());
    request.onsuccess = () => {
      // Lets a newer version of the editor change the database.
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });
  return connection;
}

const newId = () => crypto.randomUUID().slice(0, 8);

/** The first database held one document. It becomes the first tab. */
function moveSingleDraft(db: IDBDatabase, transaction: IDBTransaction) {
  const draft = transaction.objectStore('draft').get('current');
  const paths = transaction.objectStore(IMAGES).getAllKeys();
  const blobs = transaction.objectStore(IMAGES).getAll();
  // The last request, so the others are done as well.
  blobs.onsuccess = () => {
    let images = new Map(paths.result.map((path, index) => [String(path), blobs.result[index] as Blob]));
    let moved = draft.result as (NewDraft & { version?: number }) | undefined;
    if (moved && !moved.version) ({ draft: moved, images } = upgrade(moved as unknown as FirstDraft, images));
    db.deleteObjectStore('draft');
    db.deleteObjectStore(IMAGES);
    const documents = db.createObjectStore(DOCUMENTS, { keyPath: 'id' });
    const pictures = db.createObjectStore(IMAGES);
    if (!moved) return;
    const { kind, front, doc, original, customPath } = moved;
    const id = newId();
    const now = Date.now();
    documents.put({ id, createdAt: now, savedAt: now, kind, front, doc, original, customPath } satisfies Draft);
    for (const [path, blob] of images) pictures.put(blob, [id, path]);
  };
}

const done = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = transaction.onerror = () => reject(transaction.error);
  });

const result = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** All images of a document. */
const imagesOf = (id: string) => IDBKeyRange.bound([id], [id, []]);

/** Drafts from before guides could be edited. */
interface FirstDraft {
  doc: JSONContent;
  details: Record<'title' | 'category' | 'summary' | 'path' | 'editors' | 'tags' | 'cover', string>;
  customPath: boolean;
}

function upgrade({ doc, details, customPath }: FirstDraft, images: Map<string, Blob>): { draft: NewDraft; images: Map<string, Blob> } {
  const paths = new Map([...images].map(([id, blob], index) => [id, `./assets/image-${index + 1}.${blob.type.replace(/^image\//, '').replace('jpeg', 'jpg')}`]));
  const TAGS: Record<string, string> = { skill: 'Skill', item: 'Item', core: 'Core', engraving: 'Engraving', class: 'Class', icon: 'Icon' };
  const convert = (node: JSONContent): JSONContent => {
    if (node.type === 'mention') {
      const { kind, name, id } = node.attrs as Record<string, string>;
      const raw = kind === 'article' ? mentionTag('ArticleLink', { path: id }) : mentionTag(TAGS[kind] ?? 'Item', { name, id: kind === 'item' ? id : undefined });
      return { ...node, attrs: { raw } };
    }
    if (node.type === 'image') return { ...node, attrs: { ...node.attrs, imageId: paths.get(node.attrs?.imageId) ?? '' } };
    return node.content ? { ...node, content: node.content.map(convert) } : node;
  };
  const tags = details.tags.split(',').map((tag) => tag.trim()).filter(Boolean);
  const front: Front = {
    title: details.title,
    path: details.path,
    subtitle: details.category,
    summary: details.summary,
    heroImage: paths.get(details.cover),
    editors: details.editors,
    tags,
  };
  for (const [key, value] of Object.entries(front)) if (!value || (Array.isArray(value) && !value.length)) delete front[key];
  return { draft: { kind: 'article', front, doc: convert(doc), customPath }, images: new Map([...images].map(([id, blob]) => [paths.get(id)!, blob])) };
}

// ── documents ───────────────────────────────────────────────────────────────
export async function listDrafts(): Promise<Entry[]> {
  const drafts = await result<Draft[]>((await database()).transaction(DOCUMENTS).objectStore(DOCUMENTS).getAll());
  return drafts.sort((a, b) => a.createdAt - b.createdAt).map(entryOf);
}

/** Images are kept by their path as written in the file, e.g. "./assets/cover.png". */
export async function loadDraft(id: string): Promise<{ draft: Draft; images: Map<string, Blob> } | undefined> {
  const transaction = (await database()).transaction([DOCUMENTS, IMAGES]);
  const [draft, keys, blobs] = await Promise.all([
    result<Draft | undefined>(transaction.objectStore(DOCUMENTS).get(id)),
    result(transaction.objectStore(IMAGES).getAllKeys(imagesOf(id))),
    result<Blob[]>(transaction.objectStore(IMAGES).getAll(imagesOf(id))),
  ]);
  return draft && { draft, images: new Map(keys.map((key, index) => [(key as string[])[1], blobs[index]])) };
}

/** A new document, not stored yet. */
export function createDraft(draft: NewDraft): Draft {
  const now = Date.now();
  return { ...draft, id: newId(), createdAt: now, savedAt: now };
}

/** Stores a new document with its images: all of it, or nothing if something fails. */
export async function addDraft(draft: Draft, images: Map<string, Blob>): Promise<void> {
  const transaction = (await database()).transaction([DOCUMENTS, IMAGES], 'readwrite');
  const finished = done(transaction);
  transaction.objectStore(DOCUMENTS).put(draft);
  for (const [path, image] of images) transaction.objectStore(IMAGES).put(image, [draft.id, path]);
  await finished;
  announce({ type: 'saved', entry: entryOf(draft) });
}

/** Saves a document. `last` holds when this window last saved or loaded it, and is updated. */
export async function saveDraft(draft: Omit<Draft, 'savedAt'>, last: { savedAt: number }): Promise<void> {
  const transaction = (await database()).transaction(DOCUMENTS, 'readwrite');
  const store = transaction.objectStore(DOCUMENTS);
  const finished = done(transaction);
  let conflict = false;
  let savedAt = 0;
  const current = store.get(draft.id);
  // The write has to be queued in this callback, or the transaction closes first.
  current.onsuccess = () => {
    const stored = current.result as Draft | undefined;
    savedAt = Math.max(Date.now(), last.savedAt + 1);
    if (!stored || stored.savedAt > last.savedAt) conflict = true;
    else store.put({ ...draft, savedAt });
  };
  await finished;
  if (conflict) throw new DraftConflict();
  last.savedAt = savedAt;
  announce({ type: 'saved', entry: entryOf(draft) });
}

export async function deleteDraft(id: string): Promise<void> {
  const transaction = (await database()).transaction([DOCUMENTS, IMAGES], 'readwrite');
  const finished = done(transaction);
  transaction.objectStore(DOCUMENTS).delete(id);
  transaction.objectStore(IMAGES).delete(imagesOf(id));
  await finished;
  announce({ type: 'closed', id });
}

export async function loadImage(id: string, path: string): Promise<Blob | undefined> {
  return result<Blob | undefined>((await database()).transaction(IMAGES).objectStore(IMAGES).get([id, path]));
}

export async function saveImage(id: string, path: string, image: Blob): Promise<void> {
  const transaction = (await database()).transaction(IMAGES, 'readwrite');
  transaction.objectStore(IMAGES).put(image, [id, path]);
  await done(transaction);
}

export async function deleteImages(id: string, paths: string[]): Promise<void> {
  if (!paths.length) return;
  const transaction = (await database()).transaction(IMAGES, 'readwrite');
  for (const path of paths) transaction.objectStore(IMAGES).delete([id, path]);
  await done(transaction);
}
