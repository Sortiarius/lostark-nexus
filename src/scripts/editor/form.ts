/** Builds the settings forms: of the page (title, tags, ratings…) and of each guide block. */
import type { RefKind } from '../../lib/editorRefs';

export interface Field {
  name: string;
  label: string;
  /**
   * `lines` is a list of texts, one per line; `rows` a list of objects, one per table row;
   * `code` anything else, as it is written in the file.
   */
  type: 'text' | 'long' | 'number' | 'check' | 'select' | 'color' | 'lines' | 'rows' | 'image' | 'code';
  help?: string;
  placeholder?: string;
  options?: { value: string; label: string; group?: string }[];
  /** Suggests names of this kind while typing. */
  suggest?: RefKind;
  /** Only shown when it is set. */
  extra?: boolean;
  /** Columns of `rows`. */
  columns?: Field[];
  /** Column of `rows` that is written as plain text when the others are empty. */
  simple?: string;
}

export interface FormHost {
  /** Fills a <datalist> with the names of a kind; returns its id. */
  suggestions: (kind: RefKind) => string;
  imageUrl: (path: string) => string | undefined;
  /** Lets the user choose an image; gives back its path. */
  pickImage: (chosen: (path: string) => void) => void;
}

let nextId = 0;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}

export const button = (text: string, onClick: () => void, className = 'ed-btn'): HTMLButtonElement => {
  const element = el('button', { type: 'button', className, textContent: text });
  element.addEventListener('click', onClick);
  return element;
};

type Row = Record<string, unknown>;

/** Whether a value can be edited with the field, or is something more special. */
export function fits(field: Field, value: unknown): boolean {
  if (value === undefined || value === null) return true;
  switch (field.type) {
    case 'lines':
      return Array.isArray(value) && value.every((entry) => typeof entry === 'string');
    case 'rows':
      return Array.isArray(value) && value.every((entry) => (typeof entry === 'string' ? Boolean(field.simple) : Boolean(entry) && typeof entry === 'object' && !Array.isArray(entry) && field.columns!.every((column) => fits(column, (entry as Row)[column.name]))));
    case 'check':
      return typeof value === 'boolean' || value === 'true';
    case 'number':
      return typeof value === 'number';
    default:
      return typeof value === 'string' || typeof value === 'number';
  }
}

/** One input. `change` gets undefined when it is empty. */
function input(field: Field, value: unknown, change: (value: unknown) => void, host: FormHost, id: string): HTMLElement {
  switch (field.type) {
    case 'check': {
      const element = el('input', { type: 'checkbox', id, checked: Boolean(value) });
      element.addEventListener('change', () => change(element.checked || undefined));
      return element;
    }
    case 'select': {
      const element = el('select', { id });
      const options = field.options ?? [];
      const current = String(value ?? '');
      if (!current) element.append(el('option', { value: '', textContent: 'Choose…' }));
      if (current && !options.some((option) => option.value === current)) element.append(el('option', { value: current, textContent: current }));
      const groups = new Map<string, HTMLOptGroupElement>();
      for (const { value: optionValue, label, group } of options) {
        const option = el('option', { value: optionValue, textContent: label });
        if (!group) element.append(option);
        else {
          if (!groups.has(group)) {
            groups.set(group, el('optgroup', { label: group }));
            element.append(groups.get(group)!);
          }
          groups.get(group)!.append(option);
        }
      }
      element.value = current;
      element.addEventListener('change', () => change(element.value || undefined));
      return element;
    }
    case 'long':
    case 'code':
    case 'lines': {
      const text = field.type === 'lines' ? ((value as string[]) ?? []).join('\n') : String(value ?? '');
      const element = el('textarea', { id, value: text, rows: Math.min(10, Math.max(2, text.split('\n').length + 1)), placeholder: field.placeholder ?? '' });
      if (field.type === 'code') {
        element.className = 'ed-code';
        element.spellcheck = false;
      }
      element.addEventListener('input', () => {
        if (field.type !== 'lines') change(element.value || undefined);
        else change(element.value.split('\n').map((line) => line.trim()).filter(Boolean));
      });
      return element;
    }
    case 'image': {
      const picture = el('img', { alt: '' });
      const wrap = el('div', { className: 'ed-cover', id });
      const draw = (path: string) => {
        const url = path && (host.imageUrl(path) ?? (/^(https?:)?\//.test(path) ? path : ''));
        picture.hidden = !url;
        if (url) picture.src = url;
        choose.textContent = path ? 'Replace' : 'Choose image';
        remove.hidden = !path;
      };
      const set = (path: string) => {
        draw(path);
        change(path || undefined);
      };
      const choose = button('Choose image', () => host.pickImage(set), 'ed-btn ed-btn--outline');
      const remove = button('Remove', () => set(''));
      wrap.append(picture, choose, remove);
      draw(String(value ?? ''));
      return wrap;
    }
    default: {
      const element = el('input', { id, type: field.type, value: String(value ?? (field.type === 'color' ? '#c8a96e' : '')), placeholder: field.placeholder ?? '', autocomplete: 'off' });
      if (field.type === 'number') element.step = 'any';
      if (field.suggest) element.setAttribute('list', host.suggestions(field.suggest));
      element.addEventListener('input', () => {
        if (field.type === 'number') change(element.value === '' || Number.isNaN(element.valueAsNumber) ? undefined : element.valueAsNumber);
        else change(element.value || undefined);
      });
      return element;
    }
  }
}

function rows(field: Field, value: unknown, change: (value: unknown) => void, host: FormHost, id: string): HTMLElement {
  const columns = field.columns!;
  let list: Row[] = ((value as unknown[]) ?? []).map((entry) => (typeof entry === 'string' ? { [field.simple!]: entry } : { ...(entry as Row) }));
  const box = el('div', { className: 'ed-rows', id });
  const report = () =>
    change(
      list
        .map((row) => Object.fromEntries(Object.entries(row).filter(([, entry]) => entry !== undefined)))
        .filter((row) => Object.keys(row).length)
        .map((row) => (field.simple && Object.keys(row).length === 1 && field.simple in row ? row[field.simple] : row))
    );
  const draw = (focus = -1) => {
    const head = el('div', { className: 'ed-row ed-row-head' }, ...columns.map((column) => el('span', {}, column.label)), el('span'));
    box.replaceChildren(
      ...(list.length ? [head] : []),
      ...list.map((row, index) => {
        const cells = columns.map((column) => {
          const cell = input(column, row[column.name], (next) => {
            row[column.name] = next;
            report();
          }, host, `field-${(nextId += 1)}`);
          cell.setAttribute('aria-label', `${column.label}, ${index + 1}`);
          return cell;
        });
        const move = (to: number) => {
          list.splice(to, 0, ...list.splice(index, 1));
          report();
          draw();
        };
        const up = button('↑', () => move(index - 1), 'ed-btn ed-btn--icon');
        const down = button('↓', () => move(index + 1), 'ed-btn ed-btn--icon');
        const remove = button('×', () => {
          list = list.filter((_, other) => other !== index);
          report();
          draw();
        }, 'ed-btn ed-btn--icon');
        up.disabled = !index;
        down.disabled = index === list.length - 1;
        [[up, 'Move up'], [down, 'Move down'], [remove, 'Remove']].forEach(([element, label]) => (element as HTMLElement).setAttribute('aria-label', `${label} ${index + 1}`));
        const line = el('div', { className: 'ed-row' }, ...cells, el('span', { className: 'ed-row-actions' }, up, down, remove));
        if (index === focus) queueMicrotask(() => cells[0].focus());
        return line;
      }),
      button('Add', () => {
        // A new color or option starts with what the input shows.
        list.push(Object.fromEntries(columns.filter((column) => column.type === 'color').map((column) => [column.name, '#c8a96e'])));
        draw(list.length - 1);
      }, 'ed-btn ed-btn--outline')
    );
    box.style.setProperty('--columns', String(columns.length));
  };
  draw();
  return box;
}

export function buildForm(fields: Field[], values: Record<string, unknown>, change: (name: string, value: unknown) => void, host: FormHost): HTMLElement[] {
  return fields
    .filter((field) => !field.extra || values[field.name] !== undefined)
    .map((field) => {
      const id = `field-${(nextId += 1)}`;
      const set = (value: unknown) => change(field.name, value);
      const control = field.type === 'rows' ? rows(field, values[field.name], set, host, id) : input(field, values[field.name], set, host, id);
      const grouped = field.type === 'rows' || field.type === 'image';
      const label = grouped ? el('span', { className: 'ed-field-label', id: `${id}-label` }, field.label) : el('label', { htmlFor: id }, field.label);
      if (grouped) {
        control.setAttribute('role', 'group');
        control.setAttribute('aria-labelledby', `${id}-label`);
      }
      const wrap = el('div', { className: `ed-field${field.type === 'check' ? ' ed-field--check' : ''}` }, ...(field.type === 'check' ? [control, label] : [label, control]));
      wrap.dataset.field = field.name;
      if (field.help) {
        wrap.append(el('p', { id: `${id}-help` }, field.help));
        control.setAttribute('aria-describedby', `${id}-help`);
      }
      return wrap;
    });
}
