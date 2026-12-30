/**
 * MDX ⇄ editor document.
 *
 * Every imported block remembers which part of the file it came from (`src`). Writing the file copies that
 * text for blocks that haven't changed, along with the space and comments between them, so an edit only
 * touches the lines it changes. `src` numbers follow from the source alone: importing the same text gives
 * the same numbers, which is why a draft only has to keep the original source.
 *
 * Sections are flat in the editor (a heading, then its blocks) and nested in the file.
 */
import type { JSONContent } from '@tiptap/core';
import type { Nodes, Parents, RootContent } from 'mdast';
import { attributeValue, isBlank, isComment, isJsx, parseMdx, type JsxElement } from './parse';

/** One attribute of a tag, exactly as written after the `=`; null for a bare name. */
export interface Prop {
  name: string;
  raw: string | null;
}

/** Tags shown as an icon and a name in the text. */
export const MENTIONS = ['Skill', 'Item', 'Core', 'Engraving', 'ArkPassive', 'Tripod', 'Class', 'Icon', 'ArticleLink', 'GameIcon'];
/** HTML tags written where Markdown's own symbols wouldn't work. */
const TAG_MARKS: Record<string, string> = { s: 'strike', strong: 'bold', em: 'italic' };
const HEADINGS = ['Section', 'Sub'];
/** Tags whose neighbours go on the next line, without an empty line between them. */
const COMPACT = /^(Table|TableColumn|TableRow|TableCell|ArkGrid|ArkColumn|ArkRow|ArkItem|SkillGrid|ArcanaCard|ChaosSkill|ChaosSkillRow|RotationCard|Resource|FaqItem|FaqQuestion|FaqAnswer|TreeItem|Panel|TierClass|SkillCode)$/;

// ── attributes ──────────────────────────────────────────────────────────────
const quoted = (text: string) => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;

/** A JavaScript literal, in the style the guides use. */
function literal(value: unknown): string {
  if (typeof value === 'string') return quoted(value);
  if (Array.isArray(value)) {
    const parts = value.map(literal);
    const line = `[${parts.join(', ')}]`;
    return line.length <= 90 ? line : `[\n${parts.map((part) => `  ${part},`).join('\n')}\n]`;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).filter(([, entry]) => entry !== undefined);
    return `{ ${entries.map(([key, entry]) => `${/^[a-z_$][\w$]*$/i.test(key) ? key : quoted(key)}: ${literal(entry)}`).join(', ')} }`;
  }
  return String(value);
}

/** How a value is written after `name=`. */
export function rawValue(value: unknown): string | null {
  if (value === true) return null;
  if (typeof value === 'string' && !/["\n\\]/.test(value)) return `"${value.replace(/&/g, '&amp;')}"`;
  return `{${literal(value)}}`;
}

/** The values of a tag's attributes; those that aren't plain data are left out. */
export function propValues(props: Prop[]): Record<string, unknown> {
  const element = props.length ? firstElement(`<X ${props.map(writeProp).join(' ')} />`) : undefined;
  const values: Record<string, unknown> = {};
  for (const attribute of element?.attributes ?? []) {
    if (attribute.type !== 'mdxJsxAttribute') continue;
    try {
      values[attribute.name] = attributeValue(attribute);
    } catch {
      /* code, not data */
    }
  }
  return values;
}

export function setProp(props: Prop[], name: string, value: unknown): Prop[] {
  if (value === undefined || value === '' || value === false) return props.filter((prop) => prop.name !== name);
  const raw = rawValue(value);
  return props.some((prop) => prop.name === name)
    ? props.map((prop) => (prop.name === name ? { name, raw } : prop))
    : [...props, { name, raw }];
}

const writeProp = ({ name, raw }: Prop) => (raw === null ? name : `${name}=${raw}`);
export const writeTag = (name: string, props: Prop[], end: '>' | ' />') => `<${[name, ...props.map(writeProp)].join(' ')}${end}`;

export function firstElement(source: string): JsxElement | undefined {
  return parseMdx(source).children.find(isJsx) as JsxElement | undefined;
}

const offsets = (node: Nodes | { position?: Nodes['position'] }): [number, number] => [
  node.position!.start.offset!,
  node.position!.end.offset!,
];

function propsOf(node: JsxElement, source: string): Prop[] {
  return node.attributes.flatMap((attribute) => {
    if (attribute.type !== 'mdxJsxAttribute') return [];
    const text = source.slice(...offsets(attribute));
    const equals = text.indexOf('=');
    return [{ name: attribute.name, raw: equals < 0 ? null : text.slice(equals + 1).trim() }];
  });
}

const stringProp = (node: JsxElement, name: string): string | undefined => {
  const attribute = node.attributes.find((entry) => entry.type === 'mdxJsxAttribute' && entry.name === name);
  if (!attribute) return undefined;
  try {
    const value = attributeValue(attribute);
    return typeof value === 'string' ? value : undefined;
  } catch {
    return undefined;
  }
};

/** A tag taken apart, e.g. `<Skill name="Astaros" />`. */
export function parseTag(source: string): { name: string; props: Prop[] } | undefined {
  const element = firstElement(source);
  return element?.name ? { name: element.name, props: propsOf(element, source) } : undefined;
}

/** Blocks for a piece of MDX that isn't from the opened file. */
export function newBlocks(source: string): JSONContent[] {
  const forget = (node: JSONContent): JSONContent => ({
    ...node,
    ...(node.attrs ? { attrs: { ...node.attrs, src: null } } : {}),
    ...(node.content ? { content: node.content.map(forget) } : {}),
  });
  return importMdx(source).content.map(forget);
}

// ── MDX → document ──────────────────────────────────────────────────────────
interface Origin {
  id: number;
  parent: number;
  previous: number | undefined;
  last: boolean;
  start: number;
  end: number;
  /** End of the opening tag and start of the closing one; both `end` without children. */
  openEnd: number;
  closeStart: number;
  /** What the block looked like, without its children. */
  own: string;
  children: number[];
}

export interface Imported {
  source: string;
  origins: Map<number, Origin>;
  content: JSONContent[];
}

/** Part of an element that isn't its children, to tell whether it was edited. */
interface Item {
  node: JSONContent;
  /** Tag to write; undefined for Markdown. */
  tag?: { name: string; props: Prop[] };
  children: Item[];
}

const ROOT = 0;
const text = (value: string): JSONContent[] => (value ? [{ type: 'text', text: value }] : []);

export function importMdx(source: string): Imported {
  const origins = new Map<number, Origin>();
  let nextId = ROOT;
  const add = (parent: number, node: { start: number; end: number; openEnd?: number; closeStart?: number }): Origin => {
    const id = nextId++;
    const siblings = origins.get(parent)?.children;
    const origin: Origin = {
      id,
      parent,
      previous: siblings?.at(-1),
      last: false,
      start: node.start,
      end: node.end,
      openEnd: node.openEnd ?? node.end,
      closeStart: node.closeStart ?? node.end,
      own: '',
      children: [],
    };
    origins.set(id, origin);
    if (id !== ROOT) siblings?.push(id);
    return origin;
  };
  const root = add(ROOT, { start: 0, end: source.length, openEnd: 0, closeStart: source.length });

  const bounds = (node: JsxElement) => {
    const [start, end] = offsets(node);
    const tag = source.slice(start, end);
    if (/\/>$/.test(tag) && !node.children.length && !tag.endsWith(`</${node.name}>`)) return { start, end };
    // The opening tag ends at the first `>` after its last attribute.
    const lastAttribute = node.attributes.at(-1) as { position?: Nodes['position'] } | undefined;
    const openEnd = source.indexOf('>', lastAttribute?.position?.end.offset ?? start) + 1;
    return { start, end, openEnd, closeStart: source.lastIndexOf('</', end) };
  };
  const outer = (nodes: Nodes[]) => ({ start: offsets(nodes[0])[0], end: offsets(nodes.at(-1)!)[1] });
  const raw = (node: Nodes) => source.slice(...offsets(node));

  // Inline ──────────────────────────────
  function inline(nodes: Nodes[], marks: NonNullable<JSONContent['marks']> = []): JSONContent[] {
    const result: JSONContent[] = [];
    const push = (node: JSONContent) => result.push(marks.length ? { ...node, marks } : node);
    const within = (node: Parents, type: string, attrs?: Record<string, unknown>) =>
      result.push(...inline(node.children as Nodes[], [...marks, attrs ? { type, attrs } : { type }]));
    for (const node of nodes) {
      if (node.type === 'text') {
        const value = node.value.replace(/[ \t]*\r?\n[ \t]*/g, ' ');
        if (value) push({ type: 'text', text: value });
      } else if (node.type === 'strong') within(node, 'bold');
      else if (node.type === 'emphasis') within(node, 'italic');
      else if (node.type === 'delete') within(node, 'strike');
      else if (node.type === 'inlineCode') result.push({ type: 'text', text: node.value, marks: [...marks, { type: 'code' }] });
      else if (node.type === 'link' && !node.title) within(node, 'link', { href: node.url });
      else if (node.type === 'break') push({ type: 'hardBreak' });
      else if (isJsx(node) && node.name === 'br') push({ type: 'hardBreak' });
      else if (isJsx(node) && TAG_MARKS[node.name ?? ''] && !node.attributes.length) within(node, TAG_MARKS[node.name!]);
      else if (isJsx(node) && MENTIONS.includes(node.name ?? '')) push({ type: 'mention', attrs: { raw: raw(node) } });
      else push({ type: 'codeInline', attrs: { raw: raw(node) } });
    }
    // Line breaks bring their own space.
    return result
      .map((node, index) => {
        if (node.type !== 'text') return node;
        let value = node.text!;
        if (index === 0 || result[index - 1].type === 'hardBreak') value = value.trimStart();
        if (index === result.length - 1 || result[index + 1].type === 'hardBreak') value = value.trimEnd();
        return { ...node, text: value };
      })
      .filter((node) => node.type !== 'text' || node.text);
  }

  // Blocks ──────────────────────────────
  const isPhrasing = (node: Nodes) =>
    ['text', 'strong', 'emphasis', 'delete', 'inlineCode', 'link', 'break', 'mdxJsxTextElement', 'mdxTextExpression', 'image'].includes(node.type) ||
    (isJsx(node) && (MENTIONS.includes(node.name ?? '') || Boolean(TAG_MARKS[node.name ?? ''])));

  const isTrivia = (node: Nodes) => isComment(node) || node.type === 'mdxjsEsm';

  function blocks(nodes: RootContent[], parent: Origin): JSONContent[] {
    const result: JSONContent[] = [];
    const list = nodes.filter((node) => !isTrivia(node));
    for (let index = 0; index < list.length; index++) {
      const node = list[index];
      if (isJsx(node) && node.name === 'br') {
        result.push({ type: 'paragraph', attrs: { src: add(parent.id, outer([node])).id } });
        continue;
      }
      if (isPhrasing(node)) {
        // Text directly in a tag, with no paragraph around it.
        const run = [node as Nodes];
        while (index + 1 < list.length && isPhrasing(list[index + 1])) run.push(list[++index]);
        while (run.length && isBlank(run[0])) run.shift();
        while (run.length && isBlank(run.at(-1)!)) run.pop();
        if (!run.length) continue;
        const range = outer(run);
        const slice = source.slice(range.start, range.end);
        range.start += slice.length - slice.trimStart().length;
        range.end -= slice.length - slice.trimEnd().length;
        result.push({ type: 'paragraph', attrs: { src: add(parent.id, range).id, bare: true }, content: inline(run) });
        continue;
      }
      result.push(block(node, parent));
    }
    return result;
  }

  function block(node: RootContent, parent: Origin): JSONContent {
    const code = (): JSONContent => ({ type: 'codeBox', attrs: { src: add(parent.id, outer([node])).id, raw: raw(node) } });
    if (isJsx(node)) return element(node, parent) ?? code();
    if (node.type === 'paragraph') {
      const [only] = node.children;
      if (node.children.length === 1 && only.type === 'image' && !only.title) {
        return { type: 'image', attrs: { src: add(parent.id, outer([node])).id, imageId: only.url, caption: only.alt ?? '' } };
      }
      return { type: 'paragraph', attrs: { src: add(parent.id, outer([node])).id }, content: inline(node.children) };
    }
    if (node.type === 'heading') {
      return { type: 'smallHeading', attrs: { src: add(parent.id, outer([node])).id, level: node.depth }, content: inline(node.children) };
    }
    if (node.type === 'code') {
      return { type: 'codeBlock', attrs: { src: add(parent.id, outer([node])).id, language: node.lang ?? null }, content: text(node.value) };
    }
    if (node.type === 'list' && node.children.every((item) => item.checked === null || item.checked === undefined)) {
      const [start, end] = offsets(node);
      const origin = add(parent.id, { start, end, openEnd: start, closeStart: end });
      return {
        type: node.ordered ? 'orderedList' : 'bulletList',
        attrs: { src: origin.id, ...(node.ordered ? { start: node.start ?? 1 } : {}) },
        content: node.children.map((item) => {
          const [itemStart, itemEnd] = offsets(item);
          const first = item.children[0] ? offsets(item.children[0])[0] : itemEnd;
          const itemOrigin = add(origin.id, { start: itemStart, end: itemEnd, openEnd: first, closeStart: itemEnd });
          const content = blocks(item.children, itemOrigin);
          return { type: 'listItem', attrs: { src: itemOrigin.id }, content: content.length ? content : [{ type: 'paragraph' }] };
        }),
      };
    }
    return code();
  }

  function element(node: JsxElement, parent: Origin): JSONContent | undefined {
    const { name } = node;
    if (!name || !/^[A-Z]/.test(name) || node.attributes.some((entry) => entry.type !== 'mdxJsxAttribute')) return undefined;
    const table = name === 'Table' ? simpleTable(node, parent) : undefined;
    if (table) return table;

    const origin = add(parent.id, bounds(node));
    const content = blocks(node.children as RootContent[], origin);
    const props = propsOf(node, source);
    const filled = content.length ? content : [{ type: 'paragraph' }];
    if (name === 'NoteBox') return { type: 'tipBox', attrs: { src: origin.id, props }, content: filled };
    if (name === 'Reveal') return { type: 'foldOut', attrs: { src: origin.id, props, title: stringProp(node, 'title') ?? '' }, content: filled };
    return { type: 'component', attrs: { src: origin.id, name, props }, ...(content.length ? { content } : {}) };
  }

  /** A table the editor can show as a grid: a row of columns, then rows with as many cells. */
  function simpleTable(node: JsxElement, parent: Origin): JSONContent | undefined {
    const parts = (node.children as RootContent[]).filter((child) => !isTrivia(child));
    if (!parts.every(isJsx)) return undefined;
    const elements = parts as JsxElement[];
    const columns = elements.filter((child) => child.name === 'TableColumn');
    const rows = elements.slice(columns.length);
    if (elements.slice(0, columns.length).some((child) => child.name !== 'TableColumn') || !rows.length) return undefined;
    const labels = node.attributes.some((entry) => entry.type === 'mdxJsxAttribute' && entry.name === 'labelColumn');
    const cellsOf = (row: JsxElement) => (row.children as RootContent[]).filter((child) => !isTrivia(child)) as JsxElement[];
    const width = columns.length || cellsOf(rows[0]).length;
    const regular = rows.every((row) => {
      const cells = cellsOf(row);
      const allowed = row.attributes.every((entry) => entry.type === 'mdxJsxAttribute' && entry.name === 'label');
      const label = stringProp(row, 'label');
      return (
        row.name === 'TableRow' &&
        allowed &&
        (labels ? label !== undefined && !label.includes('[[') : !row.attributes.length) &&
        cells.length === width &&
        cells.every((cell) => isJsx(cell) && cell.name === 'TableCell' && cell.attributes.every((entry) => 'name' in entry && entry.name !== 'expand'))
      );
    });
    if (!regular || !width) return undefined;

    const origin = add(parent.id, bounds(node));
    const cell = (child: JsxElement, owner: Origin, type: string): JSONContent => {
      const cellOrigin = add(owner.id, bounds(child));
      const content = blocks(child.children as RootContent[], cellOrigin);
      return {
        type,
        attrs: { src: cellOrigin.id, props: propsOf(child, source) },
        content: content.length ? content : [{ type: 'paragraph', attrs: { bare: true } }],
      };
    };
    const corner = { type: 'tableHeader', content: [{ type: 'paragraph' }] };
    const content: JSONContent[] = [];
    if (columns.length) {
      content.push({
        type: 'tableRow',
        content: [...(labels ? [corner] : []), ...columns.map((column) => cell(column, origin, 'tableHeader'))],
      });
    }
    for (const row of rows) {
      const rowOrigin = add(origin.id, bounds(row));
      const label = stringProp(row, 'label') ?? '';
      content.push({
        type: 'tableRow',
        attrs: { src: rowOrigin.id },
        content: [
          ...(labels ? [{ type: 'tableHeader', content: [{ type: 'paragraph', content: text(label) }] }] : []),
          ...cellsOf(row).map((child) => cell(child, rowOrigin, 'tableCell')),
        ],
      });
    }
    return { type: 'table', attrs: { src: origin.id, props: propsOf(node, source) }, content };
  }

  // Sections ────────────────────────────
  function sections(nodes: RootContent[], parent: Origin, level: number): JSONContent[] {
    const result: JSONContent[] = [];
    const list = nodes.filter((node) => !isTrivia(node) && !isBlank(node));
    let run: RootContent[] = [];
    const flush = () => {
      result.push(...blocks(run, parent));
      run = [];
    };
    list.forEach((node, index) => {
      if (!isJsx(node) || node.name !== (level === 2 ? 'Section' : 'Sub') || level > 6) {
        run.push(node);
        return;
      }
      flush();
      const origin = add(parent.id, bounds(node));
      result.push({
        type: 'heading',
        attrs: { src: origin.id, level, props: propsOf(node, source) },
        content: text(stringProp(node, 'title') ?? ''),
      });
      result.push(...sections(node.children as RootContent[], origin, level + 1));
      const next = list[index + 1];
      if (next && !(isJsx(next) && HEADINGS.includes(next.name ?? ''))) result.push({ type: 'sectionEnd', attrs: { level } });
    });
    flush();
    return result;
  }

  const content = sections(parseMdx(source).children, root, 2);
  for (const origin of origins.values()) {
    const last = origin.children.at(-1);
    if (last !== undefined) origins.get(last)!.last = true;
  }
  const imported = { source, origins, content };
  const remember = (item: Item) => {
    const origin = origins.get(item.node.attrs?.src);
    if (origin) origin.own = ownState(item);
    item.children.forEach(remember);
  };
  toItems(content).forEach(remember);
  return imported;
}

// ── document → MDX ──────────────────────────────────────────────────────────
const NO_PROPS: Prop[] = [];
const props = (node: JSONContent): Prop[] => node.attrs?.props ?? NO_PROPS;
const plain = (node: JSONContent): string => node.text ?? (node.content ?? []).map(plain).join('');
const isEmpty = (node: JSONContent) => node.type === 'paragraph' && !node.content?.length;

/** Whether the block came from the file, and wasn't added since. */
const hasSource = (node: JSONContent) => typeof node.attrs?.src === 'number';

/** Everything but the children; decides whether the original text still fits. */
function ownState({ node, tag }: Item): string {
  if (tag) return JSON.stringify([tag.name, tag.props]);
  const { type, attrs = {}, content } = node;
  if (type === 'bulletList' || type === 'listItem') return type;
  if (type === 'orderedList') return `ol ${attrs.start ?? 1}`;
  // The editor orders formatting its own way, and joins neighbouring texts that look the same.
  const inline: [string | undefined, string, string][] = [];
  for (const child of content ?? []) {
    const marks = (child.marks ?? []).map((mark) => (mark.type === 'link' ? `link ${mark.attrs?.href}` : mark.type)).sort().join();
    const previous = inline.at(-1);
    if (child.type === 'text' && previous?.[0] === 'text' && previous[2] === marks) previous[1] += child.text;
    else inline.push([child.type, child.text ?? child.attrs?.raw ?? '', marks]);
  }
  return JSON.stringify([type, attrs.level, attrs.language, attrs.raw, attrs.imageId, attrs.caption, inline]);
}

/** Nests the flat blocks into sections, and turns grids into table tags. */
function toItems(content: JSONContent[]): Item[] {
  const result: Item[] = [];
  const open: { level: number; item: Item }[] = [];
  const ids = new Set<string>();
  const sources = new Set<number>();
  const copies = new Set<JSONContent>();
  for (const node of content) {
    if (node.type !== 'heading') continue;
    const id = propValues(props(node)).id;
    if (typeof id !== 'string') continue;
    if (ids.has(id) && (!hasSource(node) || sources.has(node.attrs!.src))) copies.add(node);
    ids.add(id);
    if (hasSource(node)) sources.add(node.attrs!.src);
  }
  for (const node of content) {
    if (node.type === 'sectionEnd' || node.type === 'heading') {
      const level: number = node.attrs?.level ?? 2;
      while (open.length && open.at(-1)!.level >= level) open.pop();
    }
    if (node.type === 'sectionEnd') continue;
    const target = open.at(-1)?.item.children ?? result;
    if (node.type !== 'heading') {
      target.push(toItem(node));
      continue;
    }
    const title = plain(node).trim();
    if (!title && !hasSource(node)) continue;
    let attributes = copies.has(node) ? props(node).filter((prop) => prop.name !== 'id') : props(node);
    if (!attributes.some((prop) => prop.name === 'id')) {
      const base = slug(title) || 'section';
      let id = base;
      for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
      ids.add(id);
      attributes = [{ name: 'id', raw: `"${id}"` }, ...attributes];
    }
    if (propValues(attributes).title !== title) attributes = setProp(attributes, 'title', title || 'Untitled');
    const item: Item = { node, tag: { name: open.length ? 'Sub' : 'Section', props: attributes }, children: [] };
    target.push(item);
    open.push({ level: open.length ? node.attrs?.level : 2, item });
  }
  return result;
}

function toItem(node: JSONContent): Item {
  const children = () => (node.content ?? []).map(toItem);
  const tagged = (name: string, attributes = props(node), content = children()): Item => ({
    node,
    tag: { name, props: attributes },
    children: content.every((child) => isEmpty(child.node) && !hasSource(child.node)) ? [] : content,
  });
  switch (node.type) {
    case 'tipBox':
      return tagged('NoteBox');
    case 'foldOut': {
      const title = node.attrs?.title || 'Click to show';
      return tagged('Reveal', propValues(props(node)).title === title ? props(node) : setProp(props(node), 'title', title));
    }
    case 'component':
      return tagged(node.attrs?.name);
    case 'table': {
      const [first, ...rest] = node.content ?? [];
      const header = first?.content?.every((cell) => cell.type === 'tableHeader') ? first : undefined;
      const labels = props(node).some((prop) => prop.name === 'labelColumn');
      const cells = (row: JSONContent, name: string) =>
        (row.content ?? []).slice(labels ? 1 : 0).map((cell): Item => ({ ...toItem(cell), tag: { name, props: props(cell) } }));
      const rows = (header ? rest : (node.content ?? [])).map((row): Item => {
        const label = labels ? row.content?.[0] : undefined;
        return {
          node: row,
          tag: { name: 'TableRow', props: label ? [{ name: 'label', raw: rawValue(plain(label)) }] : [] },
          children: cells(row, 'TableCell'),
        };
      });
      return { node, tag: { name: 'Table', props: props(node) }, children: [...(header ? cells(header, 'TableColumn') : []), ...rows] };
    }
    case 'tableCell':
    case 'tableHeader':
      return { node, children: children().filter((child, _index, all) => all.length > 1 || !isEmpty(child.node)) };
    case 'bulletList':
    case 'orderedList':
      return { node, children: children() };
    case 'listItem': {
      const content = children();
      const blank = content.length === 1 && isEmpty(content[0].node) && !hasSource(content[0].node);
      return { node, children: blank ? [] : content };
    }
    default:
      return { node, children: [] };
  }
}

export function slug(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export interface Exported {
  source: string;
  /** Start in `source` of each top-level block of the document, by index. */
  starts: number[];
}

export function exportMdx(content: JSONContent[], original?: Imported): Exported {
  const origins = original?.origins ?? new Map<number, Origin>();
  const file = original?.source ?? '';
  const used = new Set<number>();
  const known = new Map<Item, Origin>();
  // The empty line the editor keeps at the end is where the next text goes, not a gap.
  let length = content.length;
  while (length && isEmpty(content[length - 1]) && !hasSource(content[length - 1])) length--;
  const items = toItems(content.slice(0, length));
  // A split block leaves two with the same number: only the first keeps the original text.
  const claim = (item: Item) => {
    const src = item.node.attrs?.src;
    if (typeof src === 'number' && origins.has(src) && !used.has(src)) {
      used.add(src);
      known.set(item, origins.get(src)!);
    }
    item.children.forEach(claim);
  };
  items.forEach(claim);

  const intact = (item: Item): boolean => {
    const origin = known.get(item);
    return (
      Boolean(origin) &&
      origin!.own === ownState(item) &&
      origin!.children.length === item.children.length &&
      item.children.every((child, index) => known.get(child)?.id === origin!.children[index] && intact(child))
    );
  };

  /** Comments and imports in a gap, which are kept even when the blocks around it changed. */
  const remarks = (gap: string, indent: string) =>
    (gap.match(/\{\s*\/\*[\s\S]*?\*\/\s*\}|^(?:import|export)\s.*$/gm) ?? []).map((remark) => `${remark}\n\n${indent}`).join('');

  const starts = new Map<JSONContent, number>();
  let output = '';

  const lastIndent = (gap: string) => gap.match(/\n([ \t]*)$/)?.[1];

  function writeChildren(children: Item[], origin: Origin | undefined, indent: string, tagName: string | undefined, isRoot = false) {
    if (!children.length) {
      if (origin && !origin.children.length) output += file.slice(origin.openEnd, origin.closeStart);
      return;
    }
    const firstOrigin = origin?.children.length ? origins.get(origin.children[0]) : undefined;
    const originalGap = firstOrigin ? file.slice(origin!.openEnd, firstOrigin.start) : undefined;
    const inner = isRoot ? '' : ((originalGap !== undefined ? lastIndent(originalGap) : undefined) ?? (tagName ? `${indent}  ` : indent));
    const isBare = (item: Item) => Boolean(item.node.attrs?.bare);
    // Text next to its tag only works alone: <FaqQuestion>Text</FaqQuestion>.
    const oneLine = children.length === 1 && isBare(children[0]) && !plain(children[0].node).includes('\n');
    const mixed = children.length > 1 && children.some(isBare);

    children.forEach((child, index) => {
      const own = known.get(child);
      const previous = index ? known.get(children[index - 1]) : undefined;
      const sameParent = own && origin && own.parent === origin.id;
      const adjacent = !mixed && sameParent && (index ? previous && own.previous === previous.id : own.previous === undefined);
      const gapStart = own && (own.previous !== undefined ? origins.get(own.previous)!.end : origins.get(own.parent)!.openEnd);
      const gap = own ? file.slice(gapStart!, own.start) : '';
      if (adjacent) output += gap;
      else {
        if (index) {
          const before = children[index - 1];
          const close = child.node.type === 'listItem' || (COMPACT.test(before.tag?.name ?? '') && COMPACT.test(child.tag?.name ?? ''));
          output += close ? `\n${inner}` : `\n\n${inner}`;
        } else if (!oneLine && !isRoot && child.node.type !== 'listItem') output += `\n${inner}`;
        output += remarks(gap, inner);
      }
      write(child, inner);
    });

    const last = known.get(children.at(-1)!);
    if (!mixed && last?.last && last.parent === origin?.id) output += file.slice(last.end, origin.closeStart);
    else if (isRoot) output += '\n';
    else if (!oneLine) output += `\n${indent}`;
  }

  function writeOpen(tag: NonNullable<Item['tag']>, origin: Origin | undefined, empty: boolean): string {
    if (!origin) return writeTag(tag.name, tag.props, empty ? ' />' : '>');
    const [name, before] = JSON.parse(origin.own) as [string, Prop[]];
    let open = file.slice(origin.start, origin.openEnd);
    const selfClosed = /\/\s*>$/.test(open);
    if (name !== tag.name || JSON.stringify(before) !== JSON.stringify(tag.props)) {
      // Change only the attributes that are different, so a tag spread over several lines stays that way.
      const element = firstElement(selfClosed ? open : `${open}</${name}>`);
      const spans = new Map((element?.attributes ?? []).map((entry) => [(entry as { name: string }).name, offsets(entry as { position?: Nodes['position'] })]));
      const edits: [number, number, string][] = [];
      for (const prop of before) {
        const next = tag.props.find((entry) => entry.name === prop.name);
        const span = spans.get(prop.name);
        if (!span || next?.raw === prop.raw) continue;
        if (next) edits.push([...span, writeProp(next)]);
        else edits.push([span[0] - (open.slice(0, span[0]).match(/\s+$/)?.[0].length ?? 0), span[1], '']);
      }
      for (const [from, to, value] of edits.sort((a, b) => b[0] - a[0])) open = open.slice(0, from) + value + open.slice(to);
      const added = tag.props.filter((prop) => !before.some((entry) => entry.name === prop.name));
      if (added.length) open = open.replace(/\s*(\/?)>$/, (_, slash) => ` ${added.map(writeProp).join(' ')}${slash ? ' /' : ''}>`);
      if (name !== tag.name) open = open.replace(`<${name}`, `<${tag.name}`);
    }
    if (selfClosed && !empty) open = open.replace(/\s*\/\s*>$/, '>');
    return open;
  }

  function write(item: Item, given: string) {
    // Files aren't always indented evenly: go by the line being written.
    const line = output.slice(output.lastIndexOf('\n') + 1);
    const indent = /\S/.test(line) ? given : line;
    const { node, tag, children } = item;
    const origin = known.get(item);
    starts.set(node, output.length);
    if (origin && intact(item)) {
      const shift = output.length - origin.start;
      const mark = (child: Item) => {
        const own = known.get(child);
        if (own) starts.set(child.node, own.start + shift);
        child.children.forEach(mark);
      };
      children.forEach(mark);
      output += file.slice(origin.start, origin.end);
      return;
    }

    if (tag) {
      const open = writeOpen(tag, origin, !children.length);
      output += open;
      if (/\/>$/.test(open)) return;
      writeChildren(children, origin, indent, tag.name);
      const close = origin && origin.closeStart < origin.end ? file.slice(origin.closeStart, origin.end) : '';
      output += close === `</${tag.name}>` ? close : `</${tag.name}>`;
      return;
    }

    switch (node.type) {
      case 'bulletList':
      case 'orderedList': {
        const ordered = node.type === 'orderedList';
        const spaced = origin && /\n[ \t]*\n/.test(origin.children[1] ? file.slice(origins.get(origin.children[0])!.end, origins.get(origin.children[1])!.start) : '');
        children.forEach((child, index) => {
          const own = known.get(child);
          const previous = index ? known.get(children[index - 1]) : undefined;
          if (index) {
            output +=
              own && previous && own.previous === previous.id && own.parent === previous.parent
                ? file.slice(previous.end, own.start)
                : `${spaced ? '\n' : ''}\n${indent}`;
          }
          starts.set(child.node, output.length);
          if (own && intact(child)) {
            write(child, indent);
            return;
          }
          const originalMarker = own && own.parent === origin?.id ? file.slice(own.start, own.openEnd) : '';
          const marker = /^(?:[-*+]|\d+[.)])[ \t]+$/.test(originalMarker) ? originalMarker : ordered ? `${(node.attrs?.start ?? 1) + index}. ` : '- ';
          output += marker;
          writeItem(child, own, indent + ' '.repeat(marker.length));
        });
        return;
      }
      case 'codeBlock': {
        const value = plain(node);
        const fence = '`'.repeat(Math.max(3, ...[...value.matchAll(/`{3,}/g)].map(([run]) => run.length + 1)));
        output += [`${fence}${node.attrs?.language ?? ''}`, ...value.split('\n'), fence].join(`\n${indent}`);
        return;
      }
      case 'codeBox':
        output += node.attrs?.raw;
        return;
      case 'image':
        output += `![${(node.attrs?.caption ?? '').replace(/[\\[\]]/g, '\\$&').replace(/\s*\n\s*/g, ' ')}](${encodeURI(decodeURI(node.attrs?.imageId ?? '')).replace(/[()]/g, '\\$&')})`;
        return;
      case 'smallHeading':
        output += `${'#'.repeat(node.attrs?.level ?? 3)} ${writeInline(node.content).replace(/\n\s*/g, ' ')}`;
        return;
      default:
        output += isEmpty(node) ? '<br />' : writeInline(node.content).replace(/\n/g, `\n${indent}`);
    }
  }

  /** The blocks of a list item, after its bullet. */
  function writeItem(item: Item, origin: Origin | undefined, indent: string) {
    if (origin && !origin.children.length) output += remarks(file.slice(origin.openEnd, origin.end), indent).replace(/\s+/g, ' ');
    item.children.forEach((child, index) => {
      const own = known.get(child);
      const previous = index ? known.get(item.children[index - 1]) : undefined;
      if (index) {
        const isList = /List$/.test(child.node.type ?? '');
        output +=
          own && previous && own.previous === previous.id && own.parent === previous.parent
            ? file.slice(previous.end, own.start)
            : `${isList ? '' : '\n'}\n${indent}`;
      }
      if (index === 0 && isEmpty(child.node)) starts.set(child.node, output.length);
      else write(child, own && origin && own.parent === origin.id && index ? (lastIndent(file.slice(0, own.start)) ?? indent) : indent);
    });
  }

  const rootOrigin = origins.get(ROOT);
  if (rootOrigin && !items.length) output = '';
  else writeChildren(items, rootOrigin, '', undefined, true);
  let last = 0;
  return { source: output, starts: content.map((node) => (last = starts.get(node) ?? last)) };
}

// ── inline text ─────────────────────────────────────────────────────────────
const PUNCTUATION = /[\p{P}\p{S}]/u;

function escapeText(value: string): string {
  return value
    .replace(/[\\`*{<]/g, '\\$&')
    .replace(/(^|[^\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, (match) => match.replace('_', '\\_'))
    .replace(/~~/g, '\\~~')
    .replace(/\](?=[([])/g, '\\]')
    .replace(/&(?=#?\w+;)/g, '&amp;');
}

/** Characters that would start a list, heading or quote at the beginning of a line. */
const escapeStart = (value: string) =>
  value
    .replace(/^([#>+-]|={3,}|~{3,})/, '\\$1')
    .replace(/^(\d+)([.)])(?=\s|$)/, '$1\\$2')
    .replace(/^(import|export)(?=\s)/, (word) => `{'${word}'}`);

const WRITERS: Record<string, [mark: string, tag: string]> = { bold: ['**', 'strong'], italic: ['*', 'em'], strike: ['', 's'] };

export function writeInline(nodes: JSONContent[] = []): string {
  type Marks = NonNullable<JSONContent['marks']>;
  const ORDER = ['link', 'bold', 'italic', 'strike', 'code'];
  const same = (a: Marks[number] | undefined, b: Marks[number] | undefined) => a?.type === b?.type && a?.attrs?.href === b?.attrs?.href;

  const run = (list: { node: JSONContent; marks: Marks }[], before: string, after: string, inLink = false): string => {
    let result = '';
    for (let index = 0; index < list.length; ) {
      const [mark] = list[index].marks;
      if (!mark || mark.type === 'code') {
        const { node } = list[index++];
        if (node.type === 'hardBreak') result += '<br />';
        else if (node.attrs?.raw) result += node.attrs.raw;
        else if (mark) {
          const ticks = '`'.repeat(node.text!.includes('`') ? 2 : 1);
          const space = /^`|`$/.test(node.text!) ? ' ' : '';
          result += `${ticks}${space}${node.text}${space}${ticks}`;
        } else result += inLink ? escapeText(node.text ?? '').replace(/\\?([[\]])/g, '\\$1') : escapeText(node.text ?? '');
        continue;
      }
      let end = index;
      while (end < list.length && same(list[end].marks[0], mark)) end++;
      const inside = list.slice(index, end).map(({ node, marks }) => ({ node, marks: marks.slice(1) }));
      const written = run(inside, '', '', inLink || mark.type === 'link');
      // Marks can't start or end with a space.
      const lead = written.match(/^\s*/)![0];
      const content = written.trim();
      const trail = content ? written.slice(lead.length + content.length) : '';
      index = end;
      if (!content) {
        result += lead;
        continue;
      }
      if (mark.type === 'link') {
        const href = String(mark.attrs?.href ?? '').replace(/[()\s]/g, (char) => (char === '(' ? '%28' : char === ')' ? '%29' : '%20'));
        result += `${lead}[${content}](${href})${trail}`;
        continue;
      }
      const [symbol, tag] = WRITERS[mark.type] ?? ['', 'span'];
      const previous = (lead || result || before).at(-1) ?? ' ';
      const following = trail[0] ?? (list[end] ? (run(list.slice(end, end + 1), '', '')[0] ?? ' ') : after) ?? ' ';
      const inner = [...content];
      const edge = (char: string) => !char || /\s/.test(char) || PUNCTUATION.test(char);
      const works =
        symbol &&
        (!PUNCTUATION.test(inner[0]) || edge(previous)) &&
        (!PUNCTUATION.test(inner.at(-1)!) || edge(following)) &&
        previous !== '*' &&
        following !== '*';
      result += lead + (works ? `${symbol}${content}${symbol}` : `<${tag}>${content}</${tag}>`) + trail;
    }
    return result;
  };

  const list = nodes.map((node) => ({
    node,
    marks: [...(node.marks ?? [])].sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type)),
  }));
  return run(list, ' ', ' ')
    .split('\n')
    .map((line) => escapeStart(line.trimStart()))
    .join('\n')
    .trim();
}
