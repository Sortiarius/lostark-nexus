/** What a document can contain in the editor. `mdx/document.ts` turns these nodes into MDX and back. */
import { Extension, mergeAttributes, Node, type Editor, type NodeViewRendererProps } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import Code from '@tiptap/extension-code';
import CodeBlock from '@tiptap/extension-code-block';
import { BulletList, ListItem, OrderedList } from '@tiptap/extension-list';
import Heading from '@tiptap/extension-heading';
import { Paragraph } from '@tiptap/extension-paragraph';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { Placeholder } from '@tiptap/extensions';
import StarterKit from '@tiptap/starter-kit';
import { BLOCKS } from './guideBlocks';
import { button, el } from './form';
import type { MentionLooks } from './messages';
import { propValues, type Prop } from './mdx/document';

export interface EditorHost {
  imageUrl: (path: string) => string | undefined;
  look: (tag: string) => MentionLooks[string] | undefined;
  /** Called when more looks or pictures are known; returns a function that stops it. */
  onLooks: (listener: () => void) => () => void;
  /** Opens the settings of the block or mention at a position. */
  edit: (position: number) => void;
  /** Adds a new block at the end of the one at a position. */
  addInside: (position: number, name: string) => void;
}

/** Marks which file the `src` numbers belong to, so blocks pasted from another one don't get mixed up. */
let sourceKey = 'none';
let documentId = '';
export function setDocument(id: string, key: string) {
  documentId = id;
  sourceKey = key;
}

/** An attribute that keeps its type when it is copied and pasted. */
const json = (name: string, fallback: unknown = null, options: object = {}) => ({
  [name]: {
    default: fallback,
    parseHTML: (element: HTMLElement) => {
      try {
        return JSON.parse(element.getAttribute(`data-${name}`) ?? '') as unknown;
      } catch {
        return fallback;
      }
    },
    renderHTML: (attrs: Record<string, unknown>) =>
      JSON.stringify(attrs[name]) === JSON.stringify(fallback) ? {} : { [`data-${name}`]: JSON.stringify(attrs[name]) },
    ...options,
  },
});

/** Where a block was in the opened file. */
const source = {
  src: {
    default: null,
    keepOnSplit: false,
    parseHTML: (element: HTMLElement) => {
      const [key, number] = (element.getAttribute('data-src') ?? '').split(':');
      return key === sourceKey && number ? Number(number) : null;
    },
    renderHTML: (attrs: Record<string, unknown>) => (attrs.src === null ? {} : { 'data-src': `${sourceKey}:${String(attrs.src)}` }),
  },
};

const SourceAttributes = Extension.create({
  name: 'sourceAttributes',
  addGlobalAttributes: () => [
    {
      types: ['paragraph', 'heading', 'smallHeading', 'bulletList', 'orderedList', 'listItem', 'table', 'tableRow', 'tableCell', 'tableHeader', 'tipBox', 'foldOut', 'image', 'component', 'codeBlock', 'codeBox'],
      attributes: source,
    },
    { types: ['heading', 'table', 'tableCell', 'tableHeader', 'tipBox', 'foldOut', 'component'], attributes: json('props', [], { keepOnSplit: false }) },
    { types: ['paragraph'], attributes: json('bare', false, { keepOnSplit: false }) },
  ],
});

/** Everything that can be inside another block. Headings and the ends of sections can't. */
const INNER = 'inner+';

/** Moves the block at a position past its neighbour. */
function move(editor: Editor, position: number, direction: -1 | 1) {
  const { state } = editor;
  const node = state.doc.nodeAt(position);
  const $position = state.doc.resolve(position);
  const index = $position.index();
  const neighbour = node && $position.parent.maybeChild(index + direction);
  if (!node || !neighbour) return;
  // The start of a section stays where it is.
  if (neighbour.type.name === 'heading' && direction < 0 && index === 1) return;
  const target = direction < 0 ? position - neighbour.nodeSize : position + neighbour.nodeSize;
  editor.view.dispatch(state.tr.delete(position, position + node.nodeSize).insert(target, node).scrollIntoView());
}

function blockButtons({ editor, getPos }: Pick<NodeViewRendererProps, 'editor' | 'getPos'>, label: string, edit?: () => void): HTMLElement {
  const at = (action: (position: number) => void) => () => {
    const position = getPos();
    if (position !== undefined) action(position);
  };
  const small = (text: string, name: string, action: () => void) => {
    const element = button(text, action, 'ed-card-button');
    element.setAttribute('aria-label', `${name}: ${label}`);
    element.title = name;
    return element;
  };
  return el(
    'span',
    { className: 'ed-card-buttons', contentEditable: 'false' },
    ...(edit ? [small('Edit', 'Edit', edit)] : []),
    small('↑', 'Move up', at((position) => move(editor, position, -1))),
    small('↓', 'Move down', at((position) => move(editor, position, 1))),
    small('×', 'Remove', at((position) => {
      const node = editor.state.doc.nodeAt(position);
      if (node) editor.chain().deleteRange({ from: position, to: position + node.nodeSize }).focus().run();
    }))
  );
}

const editAt = (host: EditorHost, { getPos }: Pick<NodeViewRendererProps, 'getPos'>) => () => {
  const position = getPos();
  if (position !== undefined) host.edit(position);
};

/** Sets one attribute of the node a node view belongs to. */
function setAttribute({ editor, getPos }: Pick<NodeViewRendererProps, 'editor' | 'getPos'>, name: string, value: string) {
  const position = getPos();
  if (position !== undefined) editor.view.dispatch(editor.state.tr.setNodeAttribute(position, name, value));
}

function textInput(className: string, label: string, value: string, onInput: (value: string) => void): HTMLInputElement {
  const input = el('input', { type: 'text', className, value, placeholder: label });
  input.setAttribute('aria-label', label);
  input.addEventListener('input', () => onInput(input.value));
  return input;
}

/** First useful text of a tag, until the preview has sent how it looks. */
function tagName(tag: string): string {
  const values = tagValues(tag);
  return String(values.label || values.name || values.path || tag);
}

export function tagValues(tag: string): Record<string, unknown> {
  const props = [...tag.matchAll(/\s([\w-]+)(?:=("[^"]*"|\{[^}]*\}))?/g)].map(([, name, raw]): Prop => ({ name, raw: raw ?? null }));
  return propValues(props);
}

/** A skill, item, class, … in the text: icon and name. */
const Mention = Node.create<{ host: EditorHost }>({
  name: 'mention',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => json('raw', ''),
  parseHTML: () => [{ tag: 'span[data-mention]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-mention': '' }), tagName(node.attrs.raw)],
  renderText: ({ node }) => tagName(node.attrs.raw),
  addNodeView() {
    const { host } = this.options;
    return (props) => {
      const { raw } = props.node.attrs as { raw: string };
      const icon = el('img', { alt: '' });
      const name = el('b');
      const dom = el('span', { className: 'ed-mention', title: 'Double-click to change' }, icon, name);
      dom.dataset.kind = raw.match(/^<(\w+)/)?.[1] ?? '';
      const draw = () => {
        const look = host.look(raw);
        name.textContent = look ? look.name : tagName(raw);
        icon.hidden = !look?.icon;
        if (look?.icon) icon.src = look.icon;
        if (look?.color) name.style.color = look.color;
      };
      draw();
      const stop = host.look(raw) ? undefined : host.onLooks(draw);
      dom.addEventListener('dblclick', editAt(host, props));
      return { dom, destroy: stop };
    };
  },
});

/** Code in a line of text that the editor has no tool for. Kept as it is. */
const CodeInline = Node.create<{ host: EditorHost }>({
  name: 'codeInline',
  group: 'inline',
  inline: true,
  atom: true,
  addAttributes: () => json('raw', ''),
  parseHTML: () => [{ tag: 'span[data-code-inline]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-code-inline': '' }), node.attrs.raw],
  addNodeView() {
    const { host } = this.options;
    return (props) => {
      const dom = el('span', { className: 'ed-code-inline', title: 'Code. Double-click to change' }, props.node.attrs.raw);
      dom.addEventListener('dblclick', editAt(host, props));
      return { dom };
    };
  },
});

/** The same for a whole block. */
const CodeBox = Node.create<{ host: EditorHost }>({
  name: 'codeBox',
  group: 'block inner',
  atom: true,
  addAttributes: () => json('raw', ''),
  parseHTML: () => [{ tag: 'div[data-code-box]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-code-box': '' })],
  addNodeView() {
    const { host } = this.options;
    return (props) => {
      const head = el('div', { className: 'ed-card-head' }, el('span', { className: 'ed-card-label' }, 'Code'), blockButtons(props, 'Code', editAt(host, props)));
      return { dom: el('div', { className: 'ed-card' }, head, el('pre', { className: 'ed-code-box' }, props.node.attrs.raw)), ignoreMutation: () => true };
    };
  },
});

const TipBox = Node.create({
  name: 'tipBox',
  group: 'block inner',
  content: INNER,
  defining: true,
  parseHTML: () => [{ tag: 'div[data-tip-box]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-tip-box': '', class: 'ed-tip' }), 0],
});

const FoldOut = Node.create<{ host: EditorHost }>({
  name: 'foldOut',
  group: 'block inner',
  content: INNER,
  defining: true,
  addAttributes: () => json('title', ''),
  parseHTML: () => [{ tag: 'div[data-fold-out]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-fold-out': '' }), 0],
  addNodeView() {
    const { host } = this.options;
    return (props) => {
      const contentDOM = el('div', { className: 'ed-fold-body' });
      const title = textInput('ed-fold-title', 'Title readers click to open', props.node.attrs.title, (value) => setAttribute(props, 'title', value));
      title.addEventListener('keydown', (event) => {
        const position = props.getPos();
        if (event.key !== 'Enter' || position === undefined) return;
        event.preventDefault();
        props.editor.view.focus();
        props.editor.commands.setTextSelection(position + 2);
      });
      const head = el('div', { className: 'ed-fold-head' }, title, blockButtons(props, 'Fold-out', editAt(host, props)));
      return {
        dom: el('div', { className: 'ed-fold' }, head, contentDOM),
        contentDOM,
        update(node) {
          if (node.type.name !== 'foldOut') return false;
          if (title.value !== node.attrs.title) title.value = node.attrs.title;
          return true;
        },
        stopEvent: (event) => head.contains(event.target as globalThis.Node),
        ignoreMutation: (mutation) => !contentDOM.contains(mutation.target),
      };
    };
  },
});

/** A picture. The document holds its path in the file; the picture itself is in the draft's image store. */
const Picture = Node.create<{ host: EditorHost }>({
  name: 'image',
  group: 'block inner',
  atom: true,
  draggable: true,
  addAttributes: () => ({ ...json('imageId', ''), ...json('caption', '') }),
  parseHTML: () => [{ tag: 'figure[data-imageid]' }],
  // The document tells where to find the picture when it is pasted into another one.
  renderHTML: ({ HTMLAttributes }) => ['figure', mergeAttributes(HTMLAttributes, { 'data-document': documentId })],
  addNodeView() {
    const { host } = this.options;
    return (props) => {
      const { imageId, caption } = props.node.attrs as { imageId: string; caption: string };
      const address = () => host.imageUrl(imageId) ?? (/^(https?:)?\//.test(imageId) ? imageId : undefined);
      let url = address();
      const draw = () =>
        url
          ? el('img', { src: url, alt: caption })
          : el('div', { className: 'ed-figure-missing' }, `The picture ${imageId.replace(/^.*\//, '')} is missing. Remove it and add it again.`);
      let picture = draw();
      // A pasted picture arrives a moment after its place in the text.
      const stop = host.onLooks(() => {
        if (url || !address()) return;
        url = address();
        const next = draw();
        picture.replaceWith(next);
        picture = next;
      });
      const input = textInput('ed-caption', 'Write a caption', caption, (value) => setAttribute(props, 'caption', value));
      const buttons = blockButtons(props, 'Image');
      return {
        dom: el('figure', { className: 'ed-figure' }, picture, input, buttons),
        update(node) {
          if (node.type.name !== 'image' || node.attrs.imageId !== imageId) return false;
          if (input.value !== node.attrs.caption) input.value = node.attrs.caption;
          return true;
        },
        destroy: stop,
        stopEvent: (event) => event.target === input || buttons.contains(event.target as globalThis.Node),
        ignoreMutation: () => true,
      };
    };
  },
});

/** Settings of a block in a few words, for its card. */
function summary(node: ProseMirrorNode, parent: ProseMirrorNode | null): string {
  const block = BLOCKS[node.attrs.name];
  const values = propValues(node.attrs.props);
  if (node.attrs.name === 'Panel' && parent) {
    const tabs = propValues(parent.attrs.props ?? []).tabs;
    const tab = Array.isArray(tabs) && tabs.find((entry: { id?: string }) => entry?.id === values.id);
    if (tab) return String((tab as { label?: string }).label ?? '');
  }
  if (node.attrs.name === 'ArkItem') return [values.label, values.value].filter(Boolean).join(' ');
  const value = block?.title ? values[block.title] : (values.title ?? values.name ?? values.label);
  if (Array.isArray(value)) {
    return value.map((entry: unknown) => (typeof entry === 'string' ? entry : ((entry as { label?: string } | null)?.label ?? ''))).filter(Boolean).join(', ');
  }
  return value === undefined ? '' : String(value);
}

/** Blocks whose cards are small, because there are many in a row. */
const SMALL = ['ArkItem', 'ArkRow', 'TierClass', 'ChaosSkill', 'Resource', 'ArcanaCard'];

/** Any guide component without its own node: a card with its settings, and its contents inside. */
const Component = Node.create<{ host: EditorHost }>({
  name: 'component',
  group: 'block inner',
  content: 'inner*',
  defining: true,
  isolating: true,
  addAttributes: () => json('name', ''),
  parseHTML: () => [{ tag: 'div[data-component]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-component': '' }), 0],
  addNodeView() {
    const { host } = this.options;
    return (props) => {
      const { name } = props.node.attrs as { name: string };
      const block = BLOCKS[name];
      const label = block?.label ?? name;
      const title = el('strong', { className: 'ed-card-title' });
      const editable = !block || block.fields.length > 0 || props.node.attrs.props.length > 0;
      const edit = editAt(host, props);
      const head = el('div', { className: 'ed-card-head', contentEditable: 'false' }, el('span', { className: 'ed-card-label' }, label), title, blockButtons(props, label, editable ? edit : undefined));
      if (editable) head.addEventListener('dblclick', edit);
      const contentDOM = el('div', { className: 'ed-card-body' });
      const adders = [...(block?.children ?? []), ...(block?.text ? ['text'] : [])].map((child) =>
        button(child === 'text' ? 'Add text' : `Add ${BLOCKS[child].label.toLowerCase()}`, () => {
          const position = props.getPos();
          if (position !== undefined) host.addInside(position, child);
        }, 'ed-card-add')
      );
      const foot = el('div', { className: 'ed-card-foot', contentEditable: 'false' }, ...adders);
      const dom = el('div', { className: `ed-card${SMALL.includes(name) ? ' ed-card--small' : ''}` }, head, contentDOM, foot);
      dom.dataset.block = name;
      const draw = (node: ProseMirrorNode) => {
        const position = props.getPos();
        title.textContent = summary(node, position === undefined ? null : props.editor.state.doc.resolve(position).parent);
        // Text is typed into the block once there is some.
        adders.forEach((adder) => (adder.hidden = adder.textContent === 'Add text' && node.childCount > 0));
        foot.hidden = adders.every((adder) => adder.hidden);
        contentDOM.hidden = !node.childCount;
      };
      draw(props.node);
      return {
        dom,
        contentDOM,
        update(node) {
          if (node.type.name !== 'component' || node.attrs.name !== name) return false;
          draw(node);
          return true;
        },
        stopEvent: (event) => (head.contains(event.target as globalThis.Node) || foot.contains(event.target as globalThis.Node)) && !event.type.startsWith('drag'),
        ignoreMutation: (mutation) => mutation.type !== 'selection' && (mutation.target === contentDOM || !contentDOM.contains(mutation.target)),
      };
    };
  },
});

/** A Markdown heading inside a box. The page's own headings start sections, which only work outside. */
const SmallHeading = Node.create({
  name: 'smallHeading',
  group: 'block inner',
  content: 'inline*',
  defining: true,
  addAttributes: () => json('level', 3),
  parseHTML: () => [{ tag: 'p[data-small-heading]' }],
  renderHTML: ({ HTMLAttributes }) => ['p', mergeAttributes(HTMLAttributes, { 'data-small-heading': '', class: 'ed-small-heading' }), 0],
});

/** Text below it belongs to the section around the last one, not to that one. */
const SectionEnd = Node.create({
  name: 'sectionEnd',
  group: 'block',
  atom: true,
  addAttributes: () => json('level', 2),
  parseHTML: () => [{ tag: 'div[data-section-end]' }],
  renderHTML: ({ node, HTMLAttributes }) => [
    'div',
    mergeAttributes(HTMLAttributes, { 'data-section-end': '', class: 'ed-section-end' }),
    node.attrs.level === 2 ? 'End of the section' : 'End of the subheading',
  ],
});

export function extensions(host: EditorHost) {
  return [
    StarterKit.configure({
      paragraph: false,
      heading: false,
      blockquote: false,
      horizontalRule: false,
      underline: false,
      bulletList: false,
      orderedList: false,
      listItem: false,
      code: false,
      codeBlock: false,
      link: { openOnClick: false, defaultProtocol: 'https' },
    }),
    SourceAttributes,
    Paragraph.extend({ group: 'block inner' }),
    Heading.configure({ levels: [2, 3, 4, 5, 6] }),
    BulletList.extend({ group: 'block list inner' }),
    OrderedList.extend({ group: 'block list inner' }),
    // Boxes, tables and images added in a list go below it; opened files can have them in a point.
    ListItem.extend({ content: INNER }),
    CodeBlock.extend({ group: 'block inner' }).configure({ HTMLAttributes: { class: 'ed-code-block' } }),
    // The other formatting may be around code.
    Code.extend({ excludes: '' }),
    Table.extend({ group: 'block inner' }).configure({ resizable: false }),
    TableRow,
    TableCell.extend({ content: INNER }),
    TableHeader.extend({ content: INNER }),
    Placeholder.configure({
      placeholder: ({ node, editor }: { node: ProseMirrorNode; editor: Editor }) => {
        if (node.type.name === 'heading') return node.attrs.level === 2 ? 'Section heading' : 'Subheading';
        return editor.state.selection.$from.depth === 1 ? 'Write here…' : '';
      },
    }),
    Mention.configure({ host }),
    CodeInline.configure({ host }),
    CodeBox.configure({ host }),
    TipBox,
    FoldOut.configure({ host }),
    Picture.configure({ host }),
    Component.configure({ host }),
    SmallHeading,
    SectionEnd,
  ];
}

/**
 * Pasted pages start at heading 1, which is the title here: move everything down a level.
 * Google Docs also wraps the text in a <b> that isn't bold.
 */
export function cleanPastedHtml(html: string): string {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  parsed.querySelectorAll('b[id^="docs-internal-guid"]').forEach((wrapper) => wrapper.replaceWith(...wrapper.childNodes));
  const shift = parsed.querySelector('h1') ? 1 : 0;
  parsed.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((heading) => {
    if (!shift && heading.hasAttribute('data-src')) return;
    const level = Math.min(4, Number(heading.tagName[1]) + shift);
    const moved = parsed.createElement(`h${level}`);
    for (const { name, value } of heading.attributes) if (name.startsWith('data-')) moved.setAttribute(name, value);
    moved.append(...heading.childNodes);
    heading.replaceWith(moved);
  });
  return parsed.body.innerHTML;
}
