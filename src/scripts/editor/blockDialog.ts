/** The "Edit" dialog of guide blocks, mentions, tables and pieces of code. */
import type { Editor } from '@tiptap/core';
import { BLOCKS } from './guideBlocks';
import { buildForm, fits, type Field, type FormHost } from './form';
import { firstElement, importMdx, newBlocks, parseTag, propValues, setProp, slug, writeTag, type Prop } from './mdx/document';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const NAMES: Record<string, string> = { foldOut: 'Reveal', table: 'Table', tableHeader: 'TableColumn', tableCell: 'TableCell' };

/** A setting without a field of its own, by its value. */
function plainField(name: string, value: unknown): Field {
  const label = name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (letter) => letter.toUpperCase());
  if (typeof value === 'boolean') return { name, label, type: 'check' };
  if (typeof value === 'number') return { name, label, type: 'number' };
  if (typeof value === 'string') return { name, label, type: value.length > 60 ? 'long' : 'text' };
  return { name, label, type: 'code' };
}

const isValid = (source: string) => {
  try {
    importMdx(source);
    return true;
  } catch {
    return false;
  }
};

interface Tab {
  id: string;
  label?: string;
  active?: boolean;
}

export function createBlockDialog(editor: () => Editor, host: FormHost) {
  const dialog = $<HTMLDialogElement>('block');
  const form = $<HTMLElement>('blockForm');
  const error = $<HTMLElement>('blockError');
  let save: (() => string | undefined) | undefined;

  dialog.addEventListener('submit', (event) => {
    if ((event.submitter as HTMLButtonElement | null)?.value !== 'save') return;
    const problem = save?.();
    if (!problem) return;
    event.preventDefault();
    error.textContent = problem;
    error.hidden = false;
  });

  function show(title: string, fields: HTMLElement[], onSave: () => string | undefined) {
    $('blockTitle').textContent = title;
    form.replaceChildren(...fields);
    error.hidden = true;
    save = onSave;
    dialog.showModal();
    form.querySelector<HTMLElement>('input, select, textarea')?.focus();
  }

  function editCode(position: number, raw: string) {
    let next = raw;
    const [wrap] = buildForm([{ name: 'raw', label: 'Code', type: 'code', help: 'MDX, exactly as it is in the file.' }], { raw }, (_, value) => (next = String(value ?? '')), host);
    show('Code', [wrap], () => {
      if (!next.trim()) return 'To take the code out, close this and remove the block.';
      if (!isValid(next)) return 'This code has a mistake: check that every tag and bracket is closed.';
      const { state, view } = editor();
      view.dispatch(state.tr.setNodeAttribute(position, 'raw', next));
      return undefined;
    });
  }

  /** Every tab has a panel with its id. New tabs get one, and removed tabs take theirs with them. */
  function saveTabs(position: number, props: Prop[]) {
    const { state, view } = editor();
    const node = state.doc.nodeAt(position)!;
    const tabs = (propValues(props).tabs ?? []) as Tab[];
    const taken = new Set(tabs.map((tab) => tab.id));
    const base = slug(tabs.find((tab) => tab.id)?.id.replace(/-?\d*$/, '') ?? '') || 'tab';
    for (const tab of tabs) {
      if (tab.id) continue;
      let id = `${base}-${slug(tab.label ?? '') || 'tab'}`;
      for (let n = 2; taken.has(id); n++) id = `${base}-${slug(tab.label ?? '') || 'tab'}-${n}`;
      taken.add((tab.id = id));
    }
    const first = tabs.find((tab) => tab.active) ?? tabs[0];
    const panels = new Map<string, unknown>();
    node.forEach((child) => {
      const id = propValues(child.attrs.props ?? []).id;
      if (typeof id === 'string') panels.set(id, child.toJSON());
    });
    const content = tabs.map((tab) => {
      const panel = (panels.get(tab.id) ?? newBlocks(`<Panel id="${tab.id}">\n\nText\n\n</Panel>`)[0]) as { attrs: { props: Prop[] } };
      const isOpen = propValues(panel.attrs.props).active === true;
      return isOpen === (tab === first) ? panel : { ...panel, attrs: { ...panel.attrs, props: setProp(panel.attrs.props, 'active', tab === first) } };
    });
    const ordered = tabs.map(({ id, label, active: _, ...rest }) => ({ id, ...rest, label: label ?? '', ...(first?.id === id ? { active: true } : {}) }));
    const same = JSON.stringify(propValues(node.attrs.props).tabs) === JSON.stringify(ordered);
    const nextProps = same ? props.map((prop) => (prop.name === 'tabs' ? (node.attrs.props as Prop[]).find((entry) => entry.name === 'tabs')! : prop)) : setProp(props, 'tabs', ordered);
    const next = state.schema.nodeFromJSON({ ...node.toJSON(), attrs: { ...node.attrs, props: nextProps }, content });
    view.dispatch(state.tr.replaceWith(position, position + node.nodeSize, next));
  }

  /** Opens the settings of the node at a position. */
  function edit(position: number) {
    const { state, view } = editor();
    const node = state.doc.nodeAt(position);
    if (!node) return;
    const type = node.type.name;
    const tag = type === 'mention' ? parseTag(node.attrs.raw) : undefined;
    if (type === 'codeBox' || type === 'codeInline' || (type === 'mention' && !tag)) return editCode(position, node.attrs.raw);

    const name = tag?.name ?? (type === 'component' ? node.attrs.name : type === 'heading' ? 'Section' : NAMES[type]);
    let props: Prop[] = tag?.props ?? node.attrs.props ?? [];
    const values = propValues(props);
    const known = BLOCKS[name]?.fields ?? [];
    // The fold-out's title and the text of a heading are typed in place; ids are the editor's business.
    const hidden = ['foldOut', 'heading'].includes(type) ? ['title', 'id'] : name === 'Panel' ? ['id', 'active'] : type === 'table' ? ['labelColumn'] : [];
    const others = props.filter((prop) => !hidden.includes(prop.name) && !known.some((field) => field.name === prop.name));
    const fields = [...known, ...others.map((prop) => plainField(prop.name, values[prop.name]))].map((field): Field => {
      const prop = props.find((entry) => entry.name === field.name);
      return prop && (!(field.name in values) || !fits(field, values[field.name])) ? { ...field, type: 'code', suggest: undefined, help: 'Code, exactly as it is in the file.' } : field;
    });
    const shown = Object.fromEntries(fields.map((field) => [field.name, field.type === 'code' ? (props.find((prop) => prop.name === field.name)?.raw ?? '') : values[field.name]]));

    const controls = buildForm(
      fields,
      shown,
      (key, value) => {
        const field = fields.find((entry) => entry.name === key)!;
        if (field.type === 'code') {
          const raw = String(value ?? '').trim();
          props = raw ? props.map((prop) => (prop.name === key ? { name: key, raw } : prop)) : props.filter((prop) => prop.name !== key);
        } else props = setProp(props, key, key === 'highlight' && /^\d+$/.test(String(value)) ? Number(value) : value);
      },
      host
    );
    show(BLOCKS[name]?.label ?? name, controls.length ? controls : [Object.assign(document.createElement('p'), { textContent: 'This block has no settings.' })], () => {
      try {
        if (!firstElement(writeTag(name, props, ' />'))) throw new Error();
      } catch {
        return 'One of the settings has a mistake: check that every quote and bracket is closed.';
      }
      if (name === 'Tabs' || name === 'TabBox') {
        saveTabs(position, props);
        return undefined;
      }
      view.dispatch(
        type === 'mention'
          ? editor().state.tr.setNodeAttribute(position, 'raw', writeTag(name, props, ' />'))
          : editor().state.tr.setNodeAttribute(position, 'props', props)
      );
      return undefined;
    });
  }

  return edit;
}
