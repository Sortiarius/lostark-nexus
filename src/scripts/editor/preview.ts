/** Draws the MDX the editor sends with the site's own components, so it shows what the site will. */
import { addArkTips, type ArkTipKind } from '../../lib/arkTooltip';
import { today } from '../../lib/articleDate';
import { itemShard, type ContentEntry } from '../../lib/editorRefs';
import { runScripts } from './guideScripts';
import { MARK, renderGuideHeader, renderMdx } from './mdx/render';
import type { MentionLooks, PreviewMessage, PreviewState } from './messages';
import { loadCollections } from './shims/content';
import { loadItems } from './shims/items';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const send = (message: PreviewMessage) => parent.postMessage(message, location.origin);

// ── hover cards ─────────────────────────────────────────────────────────────
const loadedShards = new Set<string>();
const seenTips = new Set<string>();

async function loadItemTips(id: string) {
  const shard = itemShard(id);
  if (loadedShards.has(shard)) return;
  loadedShards.add(shard);
  try {
    const response = await fetch(`/editor/tips/${shard}.json`);
    if (!response.ok) throw new Error(String(response.status));
    addArkTips('item', await response.json());
  } catch (error) {
    loadedShards.delete(shard);
    console.warn(`[editor] hover cards "${shard}" did not load`, error);
  }
}

/** Takes the hover cards out of the drawn page. Components put them in <script type="application/json">. */
function collectTips(root: DocumentFragment) {
  for (const script of root.querySelectorAll<HTMLScriptElement>('script')) {
    script.remove();
    const kind = script.dataset.arktip as ArkTipKind | undefined;
    const json = script.textContent ?? '';
    if (!kind || kind === 'item' || seenTips.has(json)) continue;
    seenTips.add(json);
    addArkTips(kind, JSON.parse(json));
  }
  for (const element of root.querySelectorAll<HTMLElement>('[data-arktip-kind="item"]')) void loadItemTips(element.dataset.arktipId ?? '');
}

// ── redrawing ───────────────────────────────────────────────────────────────
/**
 * Component scripts change the page: they open cards, switch tabs, move blocks. So the last drawing is kept
 * as it was before that (`drawn`), compared with the next one, and only the differences are applied to the
 * page. Whatever the reader opened stays open.
 */
const drawn = document.createElement('div');
/** Part of the last drawing → its element on the page. */
const live = new WeakMap<Node, Node>();

function connect(source: Node, element: Node) {
  live.set(source, element);
  source.childNodes.forEach((child, index) => connect(child, element.childNodes[index]));
}

/** Drawn anew when they change, because their script reads them once. */
function isWhole(before: Element, after: Element): boolean {
  if (before.matches('.dps-box, [data-astrogem], [data-ark-spec-cores]')) return true;
  return before.matches('.tab-group, .tab-box') && !before.firstElementChild?.isEqualNode(after.firstElementChild);
}

function patch(before: Node, after: Node, page: Node, added: Element[]) {
  const old = [...before.childNodes];
  const next = [...after.childNodes];
  let start = 0;
  while (start < old.length && start < next.length && old[start].isEqualNode(next[start])) start++;
  let end = 0;
  while (end < old.length - start && end < next.length - start && old.at(-1 - end)!.isEqualNode(next.at(-1 - end)!)) end++;

  const changedOld = old.slice(start, old.length - end);
  const changedNext = next.slice(start, next.length - end);
  const following = old.slice(old.length - end);

  changedNext.forEach((node, index) => {
    const current = changedOld[index];
    const element = current && live.get(current);
    if (current instanceof Text && node instanceof Text && element instanceof Text) {
      current.data = element.data = node.data;
      return;
    }
    if (current instanceof Element && node instanceof Element && element instanceof Element && current.tagName === node.tagName && !isWhole(current, node)) {
      for (const { name } of [...current.attributes]) {
        if (node.hasAttribute(name)) continue;
        current.removeAttribute(name);
        element.removeAttribute(name);
      }
      for (const { name, value } of [...node.attributes]) {
        if (current.getAttribute(name) === value) continue;
        current.setAttribute(name, value);
        element.setAttribute(name, value);
      }
      patch(current, node, element, added);
      return;
    }
    const copy = document.importNode(node, true);
    connect(node, copy);
    const rest = [...changedOld.slice(index), ...following];
    before.insertBefore(node, rest[0] ?? null);
    const place = rest.map((sibling) => live.get(sibling)).find((sibling) => sibling?.parentNode === page);
    page.insertBefore(copy, place ?? null);
    if (copy instanceof Element) added.push(copy);
    if (current) {
      (element as ChildNode | undefined)?.remove();
      current.remove();
    }
  });
  for (const node of changedOld.slice(changedNext.length)) {
    (live.get(node) as ChildNode | undefined)?.remove();
    node.remove();
  }
}

/** Places of the blocks in the source, with the way to each block: `[1, 0, 2]` is the third child of … */
interface Place {
  offset: number;
  path: number[];
}

function takePlaces(root: DocumentFragment): Place[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
  const marks: { offset: number; node: Node }[] = [];
  const comments: Comment[] = [];
  while (walker.nextNode()) comments.push(walker.currentNode as Comment);
  for (const comment of comments) {
    if (!comment.data.startsWith(MARK)) continue;
    const node = comment.nextSibling?.nodeType === Node.COMMENT_NODE ? undefined : comment.nextSibling;
    if (node) marks.push({ offset: Number(comment.data.slice(MARK.length)), node });
    comment.remove();
  }
  return marks.map(({ offset, node }) => {
    const path: number[] = [];
    for (let at: Node = node; at.parentNode && at !== root; at = at.parentNode) path.unshift([...at.parentNode.childNodes].indexOf(at as ChildNode));
    return { offset, path };
  });
}

let places: Place[] = [];
let lastTarget: Node | undefined;

function follow(active: number) {
  let place: Place | undefined;
  for (const entry of places) if (entry.offset <= active && (!place || entry.offset >= place.offset)) place = entry;
  if (!place) return;
  const node = live.get(place.path.reduce<Node>((at, index) => at.childNodes[index] ?? at, drawn));
  const target = node instanceof Element ? node : node?.parentElement;
  if (!target || target === lastTarget) return;
  // A document that was just opened starts at its top.
  const opened = !lastTarget;
  lastTarget = target;
  if (opened) return;
  const { top, bottom, height } = target.getBoundingClientRect();
  if (!height || (top >= 70 && (bottom <= innerHeight || top < innerHeight / 3))) return;
  window.scrollTo({ top: scrollY + top - innerHeight / 4, behavior: 'smooth' });
}

// ── page around the text ────────────────────────────────────────────────────
const text = (value: unknown) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '');
const articleHead = $('#articleHead');
const guideHead = $('#guideHead');
const blockHead = $('#blockHead');
const panel = $('.build-panel');
const page = $('#page');
const kicker = $('.article-kicker');
const banner = $('.article-banner');
const tag = $('.article-tag');
const updated = $('.article-updated');

/** Leaves out pictures of skills and items that are not chosen yet (`/images/skills/.webp`). */
const toFragment = (html: string) => document.createRange().createContextualFragment(html.replace(/ src="[^"]*\/\.\w+"/g, ''));

function drawArticleHead({ front }: PreviewState, image: (path: string) => string) {
  $('.article-title').textContent = text(front.title) || 'Untitled article';
  kicker.textContent = text(front.subtitle);
  kicker.hidden = !kicker.textContent;
  updated.textContent = `Updated ${text(front.lastUpdated) || today()}`;
  const editors = $('.article-editors');
  editors.textContent = `by ${text(front.editors)}`;
  editors.hidden = !text(front.editors);
  articleHead.querySelectorAll('.article-tag').forEach((element) => element.remove());
  for (const name of Array.isArray(front.tags) ? front.tags : []) {
    const element = tag.cloneNode() as HTMLElement;
    element.textContent = String(name);
    updated.before(element);
  }
  const cover = text(front.heroImage) && image(text(front.heroImage));
  const picture = banner.querySelector('img')!;
  banner.hidden = !cover;
  if (cover && picture.getAttribute('src') !== cover) picture.src = cover;
  picture.alt = text(front.title);
  const note = $('.article-note');
  note.innerHTML = text(front.note);
  note.hidden = !text(front.note);
}

let specs: ContentEntry[] = [];
let classes: ContentEntry[] = [];
let lastHeader = '';

async function drawGuideHead({ front, fileId }: PreviewState, image: (path: string) => string) {
  const spec = specs.find((entry) => entry.id === front.spec);
  const cls = classes.find((entry) => entry.id === spec?.data.class);
  const hero = text(front.heroImage) ? image(text(front.heroImage)) : (spec?.data.heroImage ?? cls?.data.heroImage);
  const html = await renderGuideHeader(
    {
      title: text(front.title) || 'Untitled guide',
      subtitle: text(front.subtitle) || undefined,
      backHref: '/',
      heroImage: hero as string | undefined,
      lastUpdated: text(front.lastUpdated) || today(),
      editors: text(front.editors) || spec?.data.editors || cls?.data.editors,
      note: text(front.note) || undefined,
    },
    { id: fileId, label: text(front.label) || 'Build name', summary: text(front.summary) || undefined, icon: text(front.icon), ratings: front.ratings }
  );
  if (html === lastHeader) return;
  lastHeader = html;
  const [hero_, picker] = guideHead.children;
  const drawnHead = toFragment(html);
  collectTips(drawnHead);
  const nextPicker = drawnHead.querySelector('.build-picker')!;
  nextPicker.remove();
  hero_.replaceChildren(drawnHead);
  picker.replaceChildren(...nextPicker.childNodes);
}

function drawBlockHead({ front }: PreviewState) {
  $('#blockTitle').textContent = text(front.label);
  $('#blockTitle').hidden = !text(front.label);
}

// ── icons for the editor ────────────────────────────────────────────────────
async function sendMentions(tags: string[]) {
  if (!tags.length) return;
  const looks: MentionLooks = {};
  await Promise.all(
    tags.map(async (source) => {
      looks[source] = { name: '', icon: '' };
      try {
        const { html } = await renderMdx({ source: `Text ${source}`, fileId: '', image: (path) => path });
        const holder = toFragment(html);
        holder.querySelectorAll('script, template').forEach((element) => element.remove());
        const chip = holder.querySelector<HTMLElement>('.inline-chip');
        looks[source] = {
          name: (holder.textContent ?? '').trim().replace(/^Text\s*/, ''),
          icon: holder.querySelector('img')?.getAttribute('src') ?? '',
          color: chip?.style.getPropertyValue('--chip-color') || undefined,
        };
      } catch (error) {
        console.warn(`[editor] ${source} can't be drawn`, error);
      }
    })
  );
  send({ type: 'mentions', looks });
}

// ── drawing ─────────────────────────────────────────────────────────────────
let lastSource: string | undefined;
let shown = '';
/** How far each document was scrolled. */
const scrolled = new Map<string, number>();

/** Starts over for another document, instead of turning one page into the other. */
function clear(id: string) {
  scrolled.set(shown, scrollY);
  shown = id;
  drawn.replaceChildren();
  page.replaceChildren();
  places = [];
  lastTarget = lastSource = undefined;
}

async function draw(state: PreviewState) {
  const { kind, source, images, fileId } = state;
  const image = (path: string) => images[path] ?? path;
  void sendMentions(state.mentions);
  const switched = state.id !== shown;
  if (switched) clear(state.id);

  articleHead.hidden = kind !== 'article';
  guideHead.hidden = kind !== 'build';
  blockHead.hidden = kind !== 'block';
  page.className = kind === 'article' ? 'article-page prose' : 'prose';
  panel.dataset.buildPanel = fileId;
  if (kind === 'article') drawArticleHead(state, image);
  else if (kind === 'build') await drawGuideHead(state, image);
  else drawBlockHead(state);

  const key = JSON.stringify([source, fileId, images]);
  if (key !== lastSource) {
    lastSource = key;
    let rendered;
    try {
      rendered = await renderMdx({ source, fileId, image });
    } catch (error) {
      send({ type: 'problem', message: (error as { reason?: string }).reason ?? String(error) });
      return;
    }
    send({ type: 'problem', message: '' });
    const next = toFragment(rendered.html);
    collectTips(next);
    places = takePlaces(next);
    const added: Element[] = [];
    patch(drawn, next, page, added);
    runScripts(rendered.scripts, added);
  }
  if (switched) window.scrollTo({ top: scrolled.get(state.id) ?? 0, behavior: 'instant' });
  follow(state.active);
}

let queued: PreviewState | undefined;
let drawing = false;

/** Skips to the latest state when typing is faster than drawing. */
async function update(state: PreviewState) {
  const waiting = queued?.mentions ?? [];
  queued = { ...state, mentions: [...waiting, ...state.mentions] };
  if (drawing) return;
  drawing = true;
  while (queued) {
    const current: PreviewState = queued;
    queued = undefined;
    try {
      await draw(current);
    } catch (error) {
      console.error('[editor] the preview could not be drawn', error);
    }
  }
  drawing = false;
}

// Links stay in the preview: leaving the page would lose it.
document.addEventListener('click', (event) => {
  if ((event.target as Element).closest('a')) event.preventDefault();
});

tag.remove();
window.addEventListener('message', (event: MessageEvent<PreviewState>) => {
  if (event.origin === location.origin && event.source === parent && event.data?.type === 'state') void update(event.data);
});

if (parent !== window) {
  try {
    const [collections] = await Promise.all([loadCollections(), loadItems()]);
    specs = collections.specs as ContentEntry[];
    classes = collections.classes as ContentEntry[];
    send({ type: 'ready' });
  } catch (error) {
    console.error('[editor] the preview could not load', error);
    send({ type: 'failed' });
  }
}
