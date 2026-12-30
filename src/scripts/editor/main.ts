/** The editor: toolbar, search, dialogs, saving, opening and exporting, and feeding the preview. */
import { Editor, type JSONContent } from '@tiptap/core';
import { EditorState, Selection, TextSelection } from '@tiptap/pm/state';
import { today } from '../../lib/articleDate';
import { ARTICLE_PATH_PATTERN, RESERVED_ARTICLE_ROOTS } from '../../lib/articlePaths';
import type { CollectionsFile, EditorRef, RefKind } from '../../lib/editorRefs';
import { createBlockDialog } from './blockDialog';
import { detailFields, getDetail, setDetail } from './details';
import {
  addDraft,
  createDraft,
  DraftConflict,
  deleteDraft,
  deleteImages,
  entryOf,
  listDrafts,
  loadDraft,
  loadImage,
  OldEditorOpen,
  onOtherWindow,
  saveDraft,
  saveImage,
  type Draft,
  type Entry,
  type NewDraft,
} from './draft';
import { cleanPastedHtml, extensions, setDocument, tagValues } from './extensions';
import {
  baseName,
  download,
  exportPath,
  FileProblem,
  isDocument,
  loadSite,
  makeZip,
  openFile,
  openSiteDocument,
  readFiles,
  siteDocuments,
  usedImages,
  type Opened,
  type OpenedFile,
  type SiteDocument,
} from './files';
import { buildForm, button, el, type FormHost } from './form';
import { ARTICLE_TEMPLATE, BLOCKS, GUIDE_TEMPLATE, MENU } from './guideBlocks';
import { exportMdx, importMdx, newBlocks, slug, type Imported } from './mdx/document';
import { joinFile, writeFront } from './mdx/frontmatter';
import type { Front, Kind, MentionLooks, PreviewMessage, PreviewState } from './messages';
import { loadReferences, search } from './references';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const MAX_IMAGE_MB = 20;
const IMAGE_TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
const KIND_NAMES: Record<Kind, string> = { article: 'article', build: 'guide', block: 'text' };
/** The document that a new window opens. */
const LAST = 'editor-document';

function newDraft(kind: 'article' | 'build'): NewDraft {
  const content = newBlocks(kind === 'build' ? GUIDE_TEMPLATE : ARTICLE_TEMPLATE);
  if (kind === 'article') content.push({ type: 'paragraph' });
  return { kind, front: {}, doc: { type: 'doc', content }, customPath: false };
}

// ── open documents ──────────────────────────────────────────────────────────
interface OpenDocument extends Draft {
  /** The opened file, to write back what didn't change exactly as it was. */
  imported?: Imported;
  /** Path of an image as written in the file → the image, and its object URL. */
  blobs: Map<string, Blob>;
  images: Record<string, string>;
  /** Paths of pasted images that are still being copied. */
  taken: Set<string>;
  /** Text, cursor and undo history while another document is shown. Missing until it is first shown. */
  state?: EditorState;
  scroll: number;
  unsaved: boolean;
  /** Why it can't be saved. */
  problem: string;
}

/** Documents this window has shown. The others are only in the database. */
const loaded = new Map<string, OpenDocument>();
/** All documents, for the tab bar. */
let entries: Entry[] = [];
/** The document on the screen. */
let current: OpenDocument;

function keepImage(document: OpenDocument, path: string, blob: Blob) {
  document.blobs.set(path, blob);
  document.images[path] = URL.createObjectURL(blob);
}

function toOpen(draft: Draft, images: Map<string, Blob>): OpenDocument {
  const document: OpenDocument = {
    ...draft,
    imported: draft.original && importMdx(draft.original.body),
    blobs: new Map(),
    images: {},
    taken: new Set(),
    scroll: 0,
    unsaved: false,
    problem: '',
  };
  for (const [path, blob] of images) keepImage(document, path, blob);
  loaded.set(draft.id, document);
  return document;
}

/** Forgets what this window knows of a document. */
function unload(document: OpenDocument) {
  loaded.delete(document.id);
  Object.values(document.images).forEach((url) => URL.revokeObjectURL(url));
}

const contentOf = (document: OpenDocument): JSONContent => (document === current ? editor.getJSON() : (document.state?.doc.toJSON() ?? document.doc));

const nameOf = ({ kind, title }: Pick<Entry, 'kind' | 'title'>) => title || `Untitled ${KIND_NAMES[kind]}`;

// ── theme ───────────────────────────────────────────────────────────────────
const themeToggle = $('themeToggle');
themeToggle.setAttribute('aria-checked', String(document.documentElement.dataset.theme === 'dark'));
themeToggle.addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  themeToggle.setAttribute('aria-checked', String(theme === 'dark'));
  try {
    localStorage.setItem('editor-theme', theme);
  } catch {
    /* the theme just isn't remembered */
  }
});

// ── messages ────────────────────────────────────────────────────────────────
let toastTimer: ReturnType<typeof setTimeout> | undefined;
function toast(message: string) {
  const element = $('toast');
  element.textContent = message;
  element.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (element.hidden = true), Math.max(6000, message.length * 80));
}

function setStatus(message: string, problem = false) {
  const status = $('saveStatus');
  status.textContent = message;
  status.toggleAttribute('data-problem', problem);
}

// ── stored documents ────────────────────────────────────────────────────────
let canSave = true;
let blocked = 'Not saving: this browser blocks storage';

async function load(id: string): Promise<OpenDocument | undefined> {
  const stored = await loadDraft(id);
  if (!stored) return undefined;
  // Another call may have loaded it in the meantime.
  if (loaded.has(id)) return loaded.get(id);
  const { draft, images } = stored;
  const text = JSON.stringify(draft);
  const unused = [...images.keys()].filter((path) => !text.includes(path));
  unused.forEach((path) => images.delete(path));
  void deleteImages(id, unused).catch(() => {});
  return toOpen(draft, images);
}

/** The document in the address, or else the last one that was used. */
async function firstDocument(): Promise<OpenDocument> {
  try {
    entries = await listDrafts();
    let last: string | null = null;
    try {
      last = localStorage.getItem(LAST);
    } catch {
      /* the newest one opens */
    }
    const wanted = [new URLSearchParams(location.search).get('doc'), last, entries.at(-1)?.id].find((id) => entries.some((entry) => entry.id === id));
    const document = wanted && (await load(wanted));
    if (document) return document;
  } catch (error) {
    console.error('[editor] the documents could not be opened', error);
    canSave = false;
    if (error instanceof OldEditorOpen) blocked = 'Not saving: close the other tabs with the editor, then reload this page';
  }
  const draft = createDraft(newDraft('article'));
  if (canSave) {
    try {
      await addDraft(draft, new Map());
    } catch (error) {
      console.error('[editor] the document could not be stored', error);
      canSave = false;
    }
  }
  entries.push(entryOf(draft));
  return toOpen(draft, new Map());
}
current = await firstDocument();

// ── looks of mentions ───────────────────────────────────────────────────────
/** The preview draws them with the real components, and tells how they came out. */
const looks: MentionLooks = {};
const askedLooks = new Set<string>();
const lookListeners = new Set<() => void>();

function newMentions(): string[] {
  const tags: string[] = [];
  editor.state.doc.descendants((node) => {
    const raw = node.type.name === 'mention' ? (node.attrs.raw as string) : undefined;
    if (!raw || askedLooks.has(raw)) return;
    askedLooks.add(raw);
    tags.push(raw);
  });
  return tags;
}

// ── settings of blocks ──────────────────────────────────────────────────────
const filled = new Set<RefKind>();

/** Names offered while typing in a form. */
function suggestions(refKind: RefKind): string {
  const id = `names-${refKind}`;
  if (filled.has(refKind)) return id;
  filled.add(refKind);
  const list = el('datalist', { id });
  document.body.append(list);
  loadReferences()
    .then((refs) => {
      const names = new Map<string, string>();
      for (const ref of refs) {
        if (ref.kind !== refKind) continue;
        // Skills that share a name are told apart by the number in it.
        const name = refKind === 'skill' ? String(tagValues(ref.tag).name) : ref.name;
        if (!names.has(name)) names.set(name, ref.detail);
      }
      list.append(...[...names].map(([value, label]) => el('option', { value, label })));
    })
    .catch(() => filled.delete(refKind));
  return id;
}

const formHost: FormHost = {
  suggestions,
  imageUrl: (path) => current.images[path],
  pickImage: (chosen) =>
    pickImage(async (file) => {
      const path = await addImage(file);
      if (path) chosen(path);
    }),
};
const editBlock = createBlockDialog(() => editor, formHost);

/** Adds a block, or a line of text, at the end of the block at a position. */
function addInside(position: number, name: string) {
  const parent = editor.state.doc.nodeAt(position);
  if (!parent) return;
  const at = position + parent.nodeSize - 1;
  const content = name === 'text' ? [{ type: 'paragraph' }] : newBlocks(BLOCKS[name].template);
  const transaction = editor.state.tr.insert(at, content.map((node) => editor.schema.nodeFromJSON(node)));
  if (name === 'text') transaction.setSelection(TextSelection.create(transaction.doc, at + 1));
  editor.view.dispatch(transaction.scrollIntoView());
  if (name === 'text') editor.view.focus();
  else if (BLOCKS[name].fields.length) editBlock(at);
}

// ── editor ──────────────────────────────────────────────────────────────────
const editor = new Editor({
  element: $('editor'),
  extensions: extensions({
    imageUrl: (path) => current.images[path],
    look: (tag) => looks[tag],
    onLooks: (listener) => {
      lookListeners.add(listener);
      return () => lookListeners.delete(listener);
    },
    edit: editBlock,
    addInside,
  }),
  editorProps: {
    attributes: { 'aria-label': 'Text', role: 'textbox', 'aria-multiline': 'true' },
    transformPastedHTML: (html) => bringImages(cleanPastedHtml(html)),
    handlePaste(_view, event) {
      const files = imageFiles(event.clipboardData);
      const html = event.clipboardData?.getData('text/html') ?? '';
      const pasted = new DOMParser().parseFromString(html, 'text/html').body;
      if (files.length && !pasted.textContent?.trim()) {
        void insertImages(files);
        return true;
      }
      if (pasted.querySelector('img') && !pasted.querySelector('[data-pm-slice]')) {
        toast('Pictures are not copied along with text. Add them with the Image button.');
      }
      return false;
    },
    handleDrop(view, event, _slice, moved) {
      const files = moved ? [] : imageFiles(event.dataTransfer);
      if (!files.length) return false;
      event.preventDefault();
      const position = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos;
      if (position !== undefined) editor.commands.setTextSelection(position);
      void insertImages(files);
      return true;
    },
  },
  onUpdate: changed,
  onTransaction: refreshToolbar,
  onSelectionUpdate: sendPreview,
});

// ── preview ─────────────────────────────────────────────────────────────────
const frame = $<HTMLIFrameElement>('preview');
const stage = $('previewStage');
const WIDTHS = { desktop: 900, phone: 390 };
let size: keyof typeof WIDTHS = 'desktop';
let previewReady = false;
let previewQueued = false;

function sendPreview() {
  if (!previewReady || previewQueued) return;
  previewQueued = true;
  requestAnimationFrame(() => {
    previewQueued = false;
    const { source, starts } = exportMdx(editor.getJSON().content ?? [], current.imported);
    const state: PreviewState = {
      type: 'state',
      id: current.id,
      kind: current.kind,
      front: current.front,
      source,
      fileId: baseName(exportPath(current)).replace(/\.mdx?$/, ''),
      images: current.images,
      active: starts[editor.state.selection.$from.index(0)] ?? 0,
      mentions: newMentions(),
    };
    frame.contentWindow?.postMessage(state, location.origin);
  });
}

const problem = $('previewProblem');
function showProblem(message: string) {
  problem.textContent = message;
  problem.hidden = !message;
}

window.addEventListener('message', (event: MessageEvent<PreviewMessage>) => {
  if (event.origin !== location.origin || event.source !== frame.contentWindow) return;
  const message = event.data;
  if (message?.type === 'ready') {
    previewReady = true;
    askedLooks.clear();
    sendPreview();
  } else if (message?.type === 'failed') showProblem('The preview could not load. Check your connection and reload the page.');
  else if (message?.type === 'problem') showProblem(message.message && `The preview can't be updated: ${message.message}`);
  else if (message?.type === 'mentions') {
    Object.assign(looks, message.looks);
    lookListeners.forEach((listener) => listener());
  }
});
// Loaded from here, so its message can't arrive before the listener above.
frame.src = '/editor/preview/';

/** Draws the page at a real screen width and shrinks it to fit the pane. */
function fitPreview() {
  const { clientWidth, clientHeight } = stage;
  if (!clientWidth) return;
  const width = WIDTHS[size];
  const scale = Math.min(1, clientWidth / width);
  const wide = size === 'desktop' ? Math.max(width, clientWidth) : width;
  frame.style.width = `${wide}px`;
  frame.style.height = `${clientHeight / scale}px`;
  frame.style.transform = `translateX(${(clientWidth - wide * scale) / 2}px) scale(${scale})`;
}
new ResizeObserver(fitPreview).observe(stage);

const sizeButtons = document.querySelectorAll<HTMLButtonElement>('button[data-size]');
sizeButtons.forEach((button) =>
  button.addEventListener('click', () => {
    size = button.dataset.size as keyof typeof WIDTHS;
    stage.dataset.size = size;
    sizeButtons.forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
    fitPreview();
  })
);
if (matchMedia('(max-width: 860px)').matches) document.querySelector<HTMLButtonElement>('button[data-size="phone"]')?.click();
document.querySelectorAll<HTMLButtonElement>('[data-view-button]').forEach((button) =>
  button.addEventListener('click', () => {
    document.body.dataset.view = button.dataset.viewButton;
    document.querySelectorAll('[data-view-button]').forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
  })
);

// ── saving ──────────────────────────────────────────────────────────────────
let saveTimer: ReturnType<typeof setTimeout> | undefined;

function showStatus() {
  if (!canSave) setStatus(blocked, true);
  else if (current.problem) setStatus(current.problem, true);
  else setStatus(current.unsaved ? 'Saving…' : 'Saved in this browser');
}

function changed() {
  sendPreview();
  current.unsaved = true;
  showStatus();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void save(current), 500);
}

/** Can finish after another document is shown: what it saves is read before the first wait. */
async function save(document: OpenDocument) {
  if (document === current) clearTimeout(saveTimer);
  if (!document.unsaved || !canSave) return;
  document.unsaved = false;
  const { id, createdAt, kind, front, original, customPath } = document;
  try {
    await saveDraft({ id, createdAt, kind, front, doc: contentOf(document), original, customPath }, document);
    document.problem = '';
  } catch (error) {
    document.unsaved = true;
    if (error instanceof DraftConflict) document.problem = 'Not saving: changed in another window. Export to keep this version, or reload to get the other one.';
    else {
      console.error('[editor] the document could not be saved', error);
      document.problem = 'Not saved: your browser may be out of space';
    }
    if (document !== current) toast(`“${nameOf(entryOf(document))}” could not be saved. Open its tab to see why.`);
  }
  if (document === current) showStatus();
}
window.document.addEventListener('visibilitychange', () => {
  if (window.document.visibilityState === 'hidden') void save(current);
});
window.addEventListener('beforeunload', (event) => {
  if (![...loaded.values()].some((document) => document.unsaved)) return;
  void save(current);
  event.preventDefault();
});

// ── tabs ────────────────────────────────────────────────────────────────────
const tabs = $('files');
const writePane = window.document.querySelector<HTMLElement>('.ed-write')!;
/** Nothing in it, to draw every document from scratch. */
let blank: EditorState | undefined;
/** Counts clicks on tabs, so only the last one counts when loading takes a moment. */
let switches = 0;

const addressOf = (id: string) => `/editor/?doc=${id}`;

function drawTabs() {
  const list = entries.map((entry) => {
    const name = nameOf(entry);
    const link = el('a', { href: addressOf(entry.id), title: name }, name);
    // Ctrl or the middle button opens another window, like any link.
    link.addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      void openTab(entry.id);
    });
    const close = button('×', () => void closeTab(entry.id), 'ed-file-close');
    close.setAttribute('aria-label', `Close ${name}`);
    close.title = 'Close';
    const tab = el('div', { className: 'ed-file' }, link, close);
    if (entry.id === current.id) {
      link.setAttribute('aria-current', 'page');
      tab.dataset.active = '';
    }
    return tab;
  });
  const { scrollLeft } = tabs;
  tabs.replaceChildren(...list);
  tabs.scrollLeft = scrollLeft;
  window.document.title = `${nameOf(entryOf(current))} · Guide editor`;
}

/** Updates the name of a document, or adds its tab. */
function setEntry(entry: Entry) {
  const index = entries.findIndex(({ id }) => id === entry.id);
  if (index >= 0 && entries[index].title === entry.title) return;
  if (index >= 0) entries[index] = entry;
  else entries.push(entry);
  drawTabs();
}

/** Puts a document on the screen. */
function show(document: OpenDocument) {
  if (document !== current) {
    void save(current);
    hidePopover();
    current.state = editor.state;
    current.scroll = writePane.scrollTop;
    current = document;
  }
  setDocument(current.id, sourceKeyOf(current));
  const { plugins } = editor.state;
  blank ??= EditorState.create({ schema: editor.schema, plugins });
  if (!current.state) {
    const doc = editor.schema.nodeFromJSON(current.doc);
    // A new article starts in the empty line below its first heading.
    const selection = current.kind === 'article' && !current.original ? Selection.atEnd(doc) : Selection.atStart(doc);
    current.state = EditorState.create({ doc, selection, plugins });
  }
  // Without this, equal images would keep the picture of the other document.
  editor.view.updateState(blank);
  editor.view.updateState(current.state);
  showProblem('');
  showTitle();
  showStatus();
  drawTabs();
  tabs.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  writePane.scrollTop = current.scroll;
  refreshToolbar({ editor });
  sendPreview();
  history.replaceState(null, '', addressOf(current.id));
  try {
    localStorage.setItem(LAST, current.id);
  } catch {
    /* another one opens next time */
  }
}

/** A short fingerprint of the opened file. */
const sourceKeyOf = ({ original }: OpenDocument) =>
  original ? [...original.body].reduce((hash, char) => (Math.imul(hash, 31) + char.codePointAt(0)!) >>> 0, 7).toString(36) : 'none';

async function openTab(id: string) {
  const turn = ++switches;
  if (id === current.id) return;
  try {
    const document = loaded.get(id) ?? (await load(id));
    if (turn !== switches) return;
    if (document) show(document);
    else {
      removeEntry(id);
      toast('That document was closed in another window.');
    }
  } catch (error) {
    console.error('[editor] the document could not be opened', error);
    toast('That document could not be opened. Reload the page and try again.');
  }
}

/** Opens a new document in a tab of its own, or in place of one that nothing was written in. */
async function addTab(newDocument: NewDraft, images: Map<string, Blob>) {
  const draft = createDraft(newDocument);
  if (canSave) {
    try {
      await addDraft(draft, images);
    } catch (error) {
      console.error('[editor] the document could not be stored', error);
      throw new FileProblem('This browser could not store the document. It may be out of space, or block storage.');
    }
  }
  const before = current;
  entries.push(entryOf(draft));
  switches++;
  show(toOpen(draft, images));
  if (!before.original && !isChanged(before)) await removeTab(before);
}

function removeEntry(id: string) {
  entries = entries.filter((entry) => entry.id !== id);
  drawTabs();
}

/** Deletes a document. Another one has to be on the screen. */
async function removeTab(document: OpenDocument) {
  document.unsaved = false;
  unload(document);
  removeEntry(document.id);
  if (!canSave) return;
  try {
    await deleteDraft(document.id);
  } catch (error) {
    console.error('[editor] the document could not be deleted', error);
  }
}

/** Shows the next tab, or a new article when there is none. */
async function leaveTab(id: string) {
  const index = entries.findIndex((entry) => entry.id === id);
  const next = entries[index + 1] ?? entries[index - 1];
  if (next) await openTab(next.id);
  if (current.id === id) await addTab(newDraft('article'), new Map());
}

const closeDialog = $<HTMLDialogElement>('close');
let closing: OpenDocument | undefined;

async function closeTab(id: string) {
  const document = loaded.get(id) ?? (await load(id).catch(() => undefined));
  if (!document) return removeEntry(id);
  if (!isChanged(document)) return finishClosing(document);
  closing = document;
  $('closeText').textContent = `“${nameOf(entryOf(document))}” and its images will be deleted from this browser. You can't undo this. Export it first if you want to keep it.`;
  closeDialog.showModal();
}

async function finishClosing(document: OpenDocument) {
  if (document === current) {
    // Its last changes don't have to be saved anymore.
    document.unsaved = false;
    await leaveTab(document.id).catch((error: Error) => toast(error.message));
    if (document === current) return;
  }
  // Leaving an empty document already removed it.
  if (loaded.has(document.id)) await removeTab(document);
  tabs.querySelector<HTMLElement>('[data-active] a')?.focus();
}
closeDialog.addEventListener('submit', (event) => {
  if ((event.submitter as HTMLButtonElement | null)?.value === 'close' && closing) void finishClosing(closing);
});

// Another window of the editor can show the same documents.
onOtherWindow(async (change) => {
  if (change.type === 'closed') {
    const document = loaded.get(change.id);
    if (document && document === current) {
      document.unsaved = false;
      toast(`“${nameOf(entryOf(document))}” was closed in another window.`);
      await leaveTab(change.id).catch((error: Error) => toast(error.message));
    }
    if (document && document !== current) unload(document);
    if (document !== current) removeEntry(change.id);
    return;
  }
  setEntry(change.entry);
  const document = loaded.get(change.entry.id);
  if (!document || document.unsaved) return;
  if (document !== current) return unload(document);
  // Shows what was written there, unless something was written here since.
  const stored = await loadDraft(document.id).catch(() => undefined);
  if (!stored || document !== current || document.unsaved || window.document.querySelector('dialog[open]')) return;
  const { scrollTop } = writePane;
  unload(document);
  current = toOpen(stored.draft, stored.images);
  current.scroll = scrollTop;
  show(current);
});

// ── title and details ───────────────────────────────────────────────────────
const title = $<HTMLTextAreaElement>('title');
const detailsDialog = $<HTMLDialogElement>('details');
/** Smaller parts of a page have a heading instead of a title. */
const titleKey = () => (current.kind === 'block' ? 'label' : 'title');
const titleText = () => String(current.front[titleKey()] ?? '');
let site: CollectionsFile | undefined;

function growTitle() {
  title.style.height = 'auto';
  title.style.height = `${title.scrollHeight}px`;
}

function pathProblem(): string {
  const path = String(current.front.path ?? '');
  if (path && !ARTICLE_PATH_PATTERN.test(path)) return 'Use lowercase letters, numbers and hyphens only.';
  if (RESERVED_ARTICLE_ROOTS.includes(path.split('/')[0])) return 'The site already uses this address. Pick another one.';
  const other = site?.articles.find((article) => article.data.path === path && article.filePath !== current.original?.filePath);
  return other ? `The article “${String(other.data.title)}” already has this address. Pick another one.` : '';
}

function showTitle() {
  if (title.value !== titleText()) title.value = titleText();
  growTitle();
  setEntry(entryOf(current));
  if (current.kind !== 'article') return;
  const field = $('detailsForm').querySelector<HTMLElement>('[data-field="path"]');
  if (!field) return;
  const input = field.querySelector('input')!;
  let help = field.querySelector('p');
  if (!help) field.append((help = el('p')));
  if (document.activeElement !== input) input.value = String(current.front.path ?? '');
  const wrong = pathProblem();
  help.textContent = wrong || (current.front.path ? `Your article will be at ${location.host}/${String(current.front.path)}/` : 'Filled in from the title.');
  help.toggleAttribute('data-problem', Boolean(wrong));
  input.setAttribute('aria-invalid', String(Boolean(wrong)));
}

function setFront(next: Front) {
  current.front = next;
  if (current.kind === 'article' && !current.customPath) {
    const path = slug(titleText());
    current.front = { ...current.front, path };
    if (!path) delete current.front.path;
  }
  showTitle();
  changed();
}

title.addEventListener('input', () => setFront(setDetail(current.front, titleKey(), title.value.replace(/\n/g, ' ') || undefined)));
title.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' || event.isComposing) return;
  event.preventDefault();
  editor.view.focus();
  editor.commands.setTextSelection(1);
});
window.addEventListener('resize', growTitle);
void document.fonts?.ready.then(growTitle);

async function openDetails() {
  try {
    site ??= await loadSite();
  } catch (error) {
    console.error('[editor] the list of classes did not load', error);
  }
  const fields = detailFields(current.kind, current.front, site).filter((field) => field.name !== titleKey());
  const values = Object.fromEntries(fields.map((field) => [field.name, getDetail(current.front, field.name)]));
  $('detailsForm').replaceChildren(
    ...buildForm(
      fields,
      values,
      (name, value) => {
        if (name === 'path') current.customPath = Boolean(value);
        const next = setDetail(current.front, name, typeof value === 'string' ? value.trim() || undefined : value);
        // The line above the title is the class, unless something else was written there.
        if (name === 'spec' && !current.original) {
          const className = (id: unknown) => site?.classes.find((cls) => cls.id === String(id).split('/')[0])?.data.title;
          if (!next.subtitle || next.subtitle === className(current.front.spec)) next.subtitle = className(value);
          const input = $('detailsForm').querySelector<HTMLInputElement>('[data-field="subtitle"] input');
          if (input) input.value = String(next.subtitle ?? '');
        }
        setFront(next);
      },
      formHost
    )
  );
  $('detailsTitle').textContent = current.kind === 'build' ? 'Guide details' : current.kind === 'article' ? 'Article details' : 'Details';
  showTitle();
  detailsDialog.showModal();
}
$('openDetails').addEventListener('click', () => void openDetails());

// ── new documents ───────────────────────────────────────────────────────────
/** Whether there is something in a document that would be lost with it. */
function isChanged(document: OpenDocument): boolean {
  if (document.original) return fileOf(document) !== joinFile(document.original);
  const { doc } = newDraft(document.kind === 'build' ? 'build' : 'article');
  return Object.keys(document.front).length > 0 || exportMdx(contentOf(document).content ?? []).source !== exportMdx(doc.content!).source;
}

const newDialog = $<HTMLDialogElement>('new');
$('openNew').addEventListener('click', () => newDialog.showModal());
newDialog.addEventListener('submit', (event) => {
  const choice = (event.submitter as HTMLButtonElement | null)?.value;
  if (choice === 'article' || choice === 'build') addTab(newDraft(choice), new Map()).catch((error: Error) => toast(error.message));
});

// ── import ──────────────────────────────────────────────────────────────────
const importDialog = $<HTMLDialogElement>('import');
const importSearch = $<HTMLInputElement>('importSearch');
const importList = $('importList');
const importNote = $('importNote');
const importError = $('importError');
let documents: SiteDocument[] = [];
let importing = false;

function showImportError(message: string) {
  importError.textContent = message;
  importError.hidden = !message;
}

/** Runs one import at a time and shows what went wrong with it. */
async function runImport(what: string, load: () => Promise<Opened | undefined>) {
  if (importing) return;
  importing = true;
  showImportError('');
  importNote.textContent = `Opening ${what}…`;
  try {
    const opened = await load();
    if (opened) {
      const { draft, images: files, missing } = opened;
      await addTab(draft, files);
      importDialog.close();
      if (missing.length) toast(`Opened, but these images were not found: ${missing.map(baseName).join(', ')}`);
    }
  } catch (error) {
    if (!(error instanceof FileProblem)) console.error('[editor] the import failed', error);
    showImportError(error instanceof FileProblem ? error.message : 'That could not be opened.');
  }
  importNote.textContent = '';
  importing = false;
}

const documentButton = (heading: string, detail: string, note: string, onClick: () => void) => {
  const element = button('', onClick, 'ed-document');
  element.append(el('b', {}, heading), el('span', {}, detail), ...(note ? [el('small', {}, note)] : []));
  return element;
};

function importFiles(files: File[]) {
  if (!files.length) return;
  void runImport(files.length === 1 ? files[0].name : 'the files', async () => {
    const opened: OpenedFile[] = await readFiles(files);
    const found = opened.filter((file) => isDocument(file.path));
    if (!found.length) throw new FileProblem('There is no .mdx file in there. Choose a .zip from this editor, or the .mdx file together with its images.');
    if (found.length === 1) return openFile(found[0].path, opened);
    $('importSite').hidden = false;
    importSearch.value = '';
    importList.replaceChildren(
      el('p', { className: 'ed-documents-heading' }, 'There are several documents in there. Choose one:'),
      ...found.map(({ path }) => documentButton(baseName(path), path, '', () => void runImport(baseName(path), () => openFile(path, opened))))
    );
    return undefined;
  });
}

function drawDocuments() {
  const words = importSearch.value.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = documents.filter((entry) => {
    const text = `${entry.title} ${entry.detail} ${entry.group}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const groups = [...new Set(matches.map((entry) => entry.group))];
  importList.replaceChildren(
    ...groups.flatMap((group) => [
      el('p', { className: 'ed-documents-heading' }, group),
      ...matches
        .filter((entry) => entry.group === group)
        .map((entry) => documentButton(entry.title, entry.detail, entry.hidden ? 'Not published yet' : '', () => void runImport(`“${entry.title}”`, () => openSiteDocument(entry)))),
    ]),
    ...(documents.length && !matches.length ? [el('p', { className: 'ed-documents-heading' }, `Nothing called “${importSearch.value.trim()}”.`)] : [])
  );
}
importSearch.addEventListener('input', drawDocuments);

$('openImport').addEventListener('click', async () => {
  showImportError('');
  importNote.textContent = documents.length ? '' : 'Loading the list…';
  importSearch.value = '';
  drawDocuments();
  importDialog.showModal();
  try {
    documents = documents.length ? documents : await siteDocuments();
    drawDocuments();
  } catch (error) {
    console.error('[editor] the list of documents did not load', error);
    showImportError('The list of documents could not load. You can still open files.');
  }
  if (!importing) importNote.textContent = '';
});
$('importClose').addEventListener('click', () => importDialog.close());

const importFile = $<HTMLInputElement>('importFile');
$('importPick').addEventListener('click', () => {
  importFile.value = '';
  importFile.click();
});
importFile.addEventListener('change', () => importFiles([...(importFile.files ?? [])]));
const drop = $('importDrop');
importDialog.addEventListener('dragover', (event) => {
  event.preventDefault();
  drop.dataset.over = '';
});
importDialog.addEventListener('dragleave', () => delete drop.dataset.over);
importDialog.addEventListener('drop', (event) => {
  event.preventDefault();
  delete drop.dataset.over;
  importFiles([...(event.dataTransfer?.files ?? [])]);
});

// ── export ──────────────────────────────────────────────────────────────────
/** The file as it would be exported now, without a new date. */
function fileOf(document: OpenDocument): string {
  return joinFile({ yaml: writeFront(document.front, document.original?.yaml), body: exportMdx(contentOf(document).content ?? [], document.imported).source });
}

/** What the site can't do without. */
function missingDetails(): string {
  if (!titleText().trim()) return current.kind === 'block' ? 'Write a heading first, at the top of the page.' : 'Write a title first, at the top of the page.';
  if (current.kind === 'article' && (!current.front.path || pathProblem())) return pathProblem() || 'Fill in the page address first.';
  if (current.kind === 'build' && !current.front.spec) return 'Choose the class and specialization first.';
  if (current.kind === 'build' && !current.front.label) return 'Fill in the build name first.';
  return '';
}

const exportDialog = $<HTMLDialogElement>('export');
let exported: { name: string; make: () => Promise<Blob> } | undefined;

$('openExport').addEventListener('click', async () => {
  try {
    site ??= await loadSite();
  } catch {
    /* only used to notice an address that is taken */
  }
  const missing = missingDetails();
  if (missing) {
    toast(missing);
    if (titleText().trim()) void openDetails();
    else title.focus();
    return;
  }
  const content = editor.getJSON().content ?? [];
  const body = exportMdx(content, current.imported).source;
  let settings = current.front;
  if (isChanged(current)) settings = { ...settings, lastUpdated: today() };
  if (current.kind === 'block') settings = current.front;
  if (current.kind === 'article' && !settings.date) {
    const { path, title: name, ...rest } = settings;
    settings = { title: name, path, date: new Date().toLocaleDateString('en-CA'), ...rest };
  }
  const file = joinFile({ yaml: writeFront(settings, current.original?.yaml), body });
  const filePath = exportPath(current);
  const used = usedImages(content, body, settings);
  const files = new Map(used.filter((path) => current.blobs.has(path)).map((path) => [path, current.blobs.get(path)!]));
  const lost = used.filter((path) => !current.blobs.has(path));
  const name = `${baseName(filePath).replace(/\.mdx?$/, '')}.zip`;

  $('exportText').textContent = `${name} holds the ${KIND_NAMES[current.kind]}${files.size ? ` and its ${files.size === 1 ? 'image' : `${files.size} images`}` : ''}. Send it to us to put it on the site, or keep it and open it here again with Import.`;
  $('exportWarnings').replaceChildren(
    ...[
      ...(lost.length ? [`These images are missing and won't be in the file: ${lost.map(baseName).join(', ')}`] : []),
      ...(problem.hidden ? [] : [problem.textContent!]),
    ].map((text) => el('li', {}, text))
  );
  exported = { name, make: () => makeZip(filePath, file, files) };
  exportDialog.showModal();
});
exportDialog.addEventListener('submit', async (event) => {
  if ((event.submitter as HTMLButtonElement | null)?.value !== 'download' || !exported) return;
  const { name, make } = exported;
  try {
    download(await make(), name);
    toast(`${name} was downloaded.`);
  } catch (error) {
    console.error('[editor] the export failed', error);
    toast('The file could not be made. Reload the page and try again.');
  }
});

// ── images ──────────────────────────────────────────────────────────────────
const fileInput = $<HTMLInputElement>('imageFile');
let onPick: ((file: File) => void) | undefined;

function pickImage(callback: (file: File) => void) {
  onPick = callback;
  fileInput.value = '';
  fileInput.click();
}
fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (file) onPick?.(file);
});

function imageFiles(data: DataTransfer | null): File[] {
  return [...(data?.files ?? [])].filter((file) => file.type.startsWith('image/'));
}

function freePath({ blobs, taken }: OpenDocument, name: string, type: string): string {
  let path = `./assets/${name}.${type}`;
  for (let n = 2; blobs.has(path) || taken.has(path); n++) path = `./assets/${name}-${n}.${type}`;
  taken.add(path);
  return path;
}

/** Copies the images in text that was copied from another document. */
function bringImages(html: string): string {
  if (!html.includes('data-document')) return html;
  const document = current;
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  for (const figure of parsed.querySelectorAll<HTMLElement>('figure[data-document]')) {
    const from = figure.dataset.document!;
    const path = JSON.parse(figure.dataset.imageid ?? '""') as string;
    if (from === document.id || !path.startsWith('.')) continue;
    const [, name, type] = baseName(path).match(/^(.*)\.(\w+)$/) ?? ['', 'image', 'png'];
    const copy = freePath(document, name, type);
    figure.dataset.imageid = JSON.stringify(copy);
    void (async () => {
      const blob = loaded.get(from)?.blobs.get(path) ?? (await loadImage(from, path));
      if (!blob) return;
      keepImage(document, copy, blob);
      if (canSave) await saveImage(document.id, copy, blob);
      if (document !== current) return;
      lookListeners.forEach((listener) => listener());
      sendPreview();
    })().catch((error) => console.error('[editor] a pasted image could not be copied', error));
  }
  return parsed.body.innerHTML;
}

/** Stores an image and returns its path; undefined, with a message, when it can't be used. */
async function addImage(file: File): Promise<string | undefined> {
  const type = IMAGE_TYPES[file.type];
  if (!type) {
    toast('That file type does not work here. Use a PNG, JPG, WebP or GIF image.');
    return undefined;
  }
  if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
    toast(`That image is too big. The limit is ${MAX_IMAGE_MB} MB.`);
    return undefined;
  }
  const path = freePath(current, slug(file.name.replace(/\.\w+$/, '')) || 'image', type);
  keepImage(current, path, file);
  try {
    if (canSave) await saveImage(current.id, path, file);
  } catch (error) {
    console.error('[editor] the image could not be saved', error);
    toast('That image could not be saved, so it will be gone when you close the page.');
  }
  return path;
}

async function insertImages(files: File[]) {
  const document = current;
  for (const file of files) {
    const path = await addImage(file);
    if (document !== current) return;
    if (path) insertBlock({ type: 'image', attrs: { imageId: path, caption: '' } });
  }
}

// ── inserting ───────────────────────────────────────────────────────────────
/** Puts a block after the one with the cursor, or in its place when that is an empty line. */
function insertBlock(content: JSONContent): number {
  const { $from } = editor.state.selection;
  const node = editor.schema.nodeFromJSON(content);
  // Inside a tip box or fold-out if it may go there, otherwise after it.
  let depth = $from.depth;
  while (depth > 1 && !$from.node(depth - 1).canReplaceWith($from.indexAfter(depth - 1), $from.indexAfter(depth - 1), node.type)) depth--;
  const block = depth > 0 ? $from.node(depth) : undefined;
  const replace = block?.type.name === 'paragraph' && block.content.size === 0;
  const from = depth > 0 ? (replace ? $from.before(depth) : $from.after(depth)) : editor.state.selection.to;
  const to = replace ? $from.after(depth) : from;

  const transaction = editor.state.tr.replaceWith(from, to, node);
  transaction.setSelection(TextSelection.near(transaction.doc.resolve(node.isAtom ? from + node.nodeSize : from + 1)));
  editor.view.dispatch(transaction.scrollIntoView());
  editor.view.focus();
  return from;
}

const paragraph = { type: 'paragraph' };
const row = (type: string) => ({ type: 'tableRow', content: Array.from({ length: 3 }, () => ({ type, content: [paragraph] })) });

function toggleTipBox() {
  if (editor.isActive('tipBox')) editor.chain().focus().lift('tipBox').run();
  else if (!editor.chain().focus().wrapIn('tipBox').run()) insertBlock({ type: 'tipBox', content: [paragraph] });
}

function insertFoldOut() {
  const position = insertBlock({ type: 'foldOut', content: [paragraph] });
  const element = editor.view.nodeDOM(position);
  if (element instanceof HTMLElement) element.querySelector('input')?.focus();
}

/** Position of the closest block of these types around the cursor. */
function around(...types: string[]): number | undefined {
  const { $from } = editor.state.selection;
  for (let depth = $from.depth; depth > 0; depth--) if (types.includes($from.node(depth).type.name)) return $from.before(depth);
  return undefined;
}

const editAround = (...types: string[]) => () => {
  const position = around(...types);
  if (position !== undefined) editBlock(position);
};

function insertGuideBlock(name: string) {
  hidePopover();
  const [content] = newBlocks(BLOCKS[name].template);
  const position = insertBlock(content);
  if (BLOCKS[name].fields.length && name !== 'Tabs') editBlock(position);
}

/** Ends the current section, so the next text belongs to the one around it. */
function endSection() {
  hidePopover();
  const index = editor.state.selection.$from.index(0);
  let level = 2;
  for (let n = 0; n <= index; n++) {
    const node = editor.state.doc.child(n);
    if (node.type.name === 'heading') level = node.attrs.level;
    if (node.type.name === 'sectionEnd') level = Math.max(2, node.attrs.level - 1);
  }
  insertBlock({ type: 'sectionEnd', attrs: { level } });
  insertBlock({ type: 'paragraph' });
}

const blockMenu = $('blockMenu');
const menuItem = (text: string, action: () => void) => {
  const element = button(text, action, 'ed-menu-item');
  element.setAttribute('role', 'menuitem');
  return element;
};
blockMenu.append(
  ...MENU.map(({ heading, blocks }) =>
    el('div', {}, el('p', { className: 'ed-documents-heading' }, heading), ...blocks.map((name) => menuItem(BLOCKS[name].label, () => insertGuideBlock(name))))
  )
);
blockMenu.lastElementChild!.append(menuItem('End of this section', endSection));
blockMenu.addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  event.preventDefault();
  const items = [...blockMenu.querySelectorAll<HTMLElement>('button')];
  const next = items.indexOf(document.activeElement as HTMLElement) + (event.key === 'ArrowDown' ? 1 : -1);
  items.at(next % items.length)?.focus();
});

const COMMANDS: Record<string, () => unknown> = {
  undo: () => editor.chain().focus().undo().run(),
  redo: () => editor.chain().focus().redo().run(),
  bold: () => editor.chain().focus().toggleBold().run(),
  italic: () => editor.chain().focus().toggleItalic().run(),
  bulletList: () => editor.chain().focus().toggleBulletList().run(),
  orderedList: () => editor.chain().focus().toggleOrderedList().run(),
  link: openLinkForm,
  mention: () => openPicker(false),
  article: () => openPicker(true),
  image: () => pickImage((file) => void insertImages([file])),
  tipBox: toggleTipBox,
  foldOut: insertFoldOut,
  table: () => insertBlock({ type: 'table', content: [row('tableHeader'), row('tableCell'), row('tableCell')] }),
  addRowAfter: () => editor.chain().focus().addRowAfter().run(),
  addColumnAfter: () => editor.chain().focus().addColumnAfter().run(),
  deleteRow: () => editor.chain().focus().deleteRow().run(),
  deleteColumn: () => editor.chain().focus().deleteColumn().run(),
  deleteTable: () => editor.chain().focus().deleteTable().run(),
  tableSettings: editAround('table'),
  cellSettings: editAround('tableCell', 'tableHeader'),
  headingSettings: editAround('heading'),
  blocks: () => {
    showPopover(blockMenu, document.querySelector<HTMLElement>('[data-cmd="blocks"]')!);
    blockMenu.querySelector('button')?.focus();
  },
};
const TOGGLES = ['bold', 'italic', 'link', 'bulletList', 'orderedList', 'tipBox'];

const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-cmd]')];
for (const button of buttons) {
  // Keeps the text selected while a button is pressed.
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', () => COMMANDS[button.dataset.cmd!]());
}

const blockStyle = $<HTMLSelectElement>('blockStyle');
blockStyle.addEventListener('change', () => {
  const { value } = blockStyle;
  const chain = editor.chain().focus();
  if (value === 'small') chain.setNode('smallHeading').run();
  else if (value !== '0') chain.setHeading({ level: Number(value) as 2 | 3 | 4 }).run();
  else chain.setParagraph().run();
});

function refreshToolbar({ editor }: { editor: Editor }) {
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-cmd]')) {
    const command = button.dataset.cmd!;
    if (TOGGLES.includes(command)) button.setAttribute('aria-pressed', String(editor.isActive(command)));
    if (command === 'undo') button.disabled = !editor.can().undo();
    if (command === 'redo') button.disabled = !editor.can().redo();
  }
  const select = $<HTMLSelectElement>('blockStyle');
  const heading = editor.isActive('heading');
  select.value = heading ? String(editor.getAttributes('heading').level) : editor.isActive('smallHeading') ? 'small' : '0';
  // Sections only start directly on the page, not in lists, boxes or tables.
  const inside = editor.state.selection.$from.depth > 1;
  for (const option of select.options) option.disabled = inside && Number(option.value) > 0;
  document.querySelector<HTMLElement>('[data-cmd="headingSettings"]')!.hidden = !heading;
  $('tableBar').hidden = !editor.isActive('table');
}

// ── pop-ups at the cursor ───────────────────────────────────────────────────
let openPopover: HTMLElement | undefined;
let popoverAnchor: HTMLElement | undefined;

/** Opens at the cursor, or under the button it belongs to. */
function showPopover(popover: HTMLElement, anchor?: HTMLElement) {
  hidePopover();
  openPopover = popover;
  popoverAnchor = anchor;
  popover.hidden = false;
  placePopover();
}

function placePopover() {
  if (!openPopover) return;
  const { from } = editor.state.selection;
  const cursor = popoverAnchor?.getBoundingClientRect() ?? editor.view.coordsAtPos(from);
  const { offsetWidth: width, offsetHeight: height } = openPopover;
  const below = cursor.bottom + 8;
  const top = below + height > innerHeight - 12 ? cursor.top - height - 8 : below;
  openPopover.style.left = `${Math.max(12, Math.min(cursor.left, innerWidth - width - 12))}px`;
  openPopover.style.top = `${Math.max(12, Math.min(top, innerHeight - height - 12))}px`;
}

function hidePopover(refocus = false) {
  if (!openPopover) return;
  openPopover.hidden = true;
  openPopover = undefined;
  if (refocus) editor.view.focus();
}

document.addEventListener('pointerdown', (event) => {
  if (openPopover && !openPopover.contains(event.target as Node)) hidePopover();
});
window.addEventListener('blur', () => {
  // A click in the preview doesn't reach this page, only the focus change does.
  if (document.activeElement === frame) hidePopover();
});
window.addEventListener('resize', () => hidePopover());
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && openPopover) {
    event.preventDefault();
    hidePopover(true);
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
    event.preventDefault();
    openLinkForm();
  }
});

// ── search ──────────────────────────────────────────────────────────────────
const picker = $('picker');
const pickerInput = $<HTMLInputElement>('pickerInput');
const pickerResults = $('pickerResults');
const pickerNote = $('pickerNote');
let pickerArticles = false;
let results: EditorRef[] = [];
let selected = 0;

function openPicker(articles: boolean) {
  pickerArticles = articles;
  const { from, to } = editor.state.selection;
  $('pickerLabel').textContent = articles ? 'Find an article' : 'Find a skill, item or core';
  pickerInput.placeholder = articles ? 'Search by title' : 'Try Grudge or Order Sun Core';
  // Selected text becomes the search, and is replaced by the result.
  pickerInput.value = editor.state.doc.textBetween(from, to, ' ', (node) => (node.type.name === 'mention' ? String(tagValues(node.attrs.raw).name ?? '') : '')).slice(0, 60);
  showPopover(picker);
  pickerInput.focus();
  pickerInput.select();
  void runSearch();
}

async function runSearch() {
  const query = pickerInput.value;
  if (!pickerResults.childElementCount) pickerNote.textContent = 'Loading…';
  try {
    const list = await loadReferences();
    if (query !== pickerInput.value) return;
    results = search(list, query, pickerArticles);
    pickerNote.textContent = results.length
      ? pickerArticles
        ? ''
        : 'The icon and hover card are added for you.'
      : query.trim()
        ? `Nothing called “${query.trim()}”. Check the spelling, or try part of the name.`
        : 'Type the name as it is in the game. Classes, engravings, tripods and map icons work too.';
  } catch (error) {
    console.error('[editor] the search did not load', error);
    results = [];
    pickerNote.textContent = 'The search could not load. Check your connection, then type again.';
  }
  selected = 0;
  pickerResults.replaceChildren(
    ...results.map((ref, index) => {
      const option = document.createElement('div');
      option.className = 'ed-result';
      option.id = `result-${index}`;
      option.setAttribute('role', 'option');
      const text = document.createElement('span');
      const name = document.createElement('b');
      name.textContent = ref.name;
      const detail = document.createElement('small');
      detail.textContent = ref.detail;
      text.append(name, detail);
      if (ref.icon) {
        const icon = document.createElement('img');
        Object.assign(icon, { src: ref.icon, alt: '', loading: 'lazy' });
        option.append(icon);
      }
      option.append(text);
      option.addEventListener('pointermove', () => select(index, false));
      option.addEventListener('click', () => insertMention(ref));
      return option;
    })
  );
  select(0);
  placePopover();
}

function select(index: number, scroll = true) {
  selected = index;
  [...pickerResults.children].forEach((option, position) => option.setAttribute('aria-selected', String(position === index)));
  if (results.length) pickerInput.setAttribute('aria-activedescendant', `result-${index}`);
  else pickerInput.removeAttribute('aria-activedescendant');
  if (scroll) pickerResults.children[index]?.scrollIntoView({ block: 'nearest' });
}

function insertMention(ref: EditorRef) {
  looks[ref.tag] ??= { name: ref.name, icon: ref.kind === 'article' ? '' : ref.icon, color: ref.color };
  // Tiptap's own focus() waits a frame, which loses what is typed right away.
  hidePopover(true);
  const { from, to } = editor.state.selection;
  editor.chain().insertContentAt({ from, to }, { type: 'mention', attrs: { raw: ref.tag } }).run();
}

pickerInput.addEventListener('input', () => void runSearch());
pickerInput.addEventListener('keydown', (event) => {
  if (event.isComposing) return;
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (results.length) select((selected + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    if (results[selected]) insertMention(results[selected]);
  } else if (event.key === 'Tab') {
    event.preventDefault();
    hidePopover(true);
  }
});

// ── links ───────────────────────────────────────────────────────────────────
const linkForm = $<HTMLFormElement>('linkForm');
const linkInput = $<HTMLInputElement>('linkInput');
const linkError = $('linkError');

function openLinkForm() {
  const active = editor.isActive('link');
  if (active) editor.commands.extendMarkRange('link');
  linkInput.value = editor.getAttributes('link').href ?? '';
  $('linkRemove').hidden = !active;
  linkError.hidden = true;
  showPopover(linkForm);
  linkInput.focus();
}

linkForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const typed = linkInput.value.trim();
  const href = /^(https?:\/\/|mailto:|\/|#)/i.test(typed) ? typed : `https://${typed}`;
  if (!typed || /\s/.test(typed) || (href.startsWith('http') && !URL.canParse(href))) {
    linkError.textContent = 'Paste the full address, for example https://example.com';
    linkError.hidden = false;
    return;
  }
  hidePopover(true);
  if (editor.state.selection.empty) {
    editor.chain().insertContent({ type: 'text', text: typed, marks: [{ type: 'link', attrs: { href } }] }).run();
  } else editor.chain().setLink({ href }).run();
});
$('linkRemove').addEventListener('click', () => {
  hidePopover();
  editor.chain().focus().unsetLink().run();
});

show(current);
