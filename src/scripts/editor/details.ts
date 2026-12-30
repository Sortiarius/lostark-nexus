/** The settings of a page (frontmatter) that the "Details" dialog shows, by kind of page. */
import type { CollectionsFile } from '../../lib/editorRefs';
import type { Field } from './form';
import type { Front, Kind } from './messages';

const text = (name: string, label: string, help?: string, placeholder?: string): Field => ({ name, label, type: 'text', help, placeholder });
const RATING = 'From 0 to 10. Leave empty to hide it.';

export function detailFields(kind: Kind, front: Front, site: CollectionsFile | undefined): Field[] {
  const spec: Field = {
    name: 'spec',
    label: 'Class and specialization',
    type: 'select',
    options: (site?.specs ?? [])
      .map((entry) => ({
        value: entry.id,
        label: String(entry.data.label).replace(/\[\[(?:\w+:)?([^\]|]+)[^\]]*\]\]/g, '$1'),
        group: String(site!.classes.find((cls) => cls.id === entry.data.class)?.data.title ?? entry.data.class),
      }))
      .sort((a, b) => a.group.localeCompare(b.group) || a.label.localeCompare(b.label)),
  };
  if (kind === 'article') {
    return [
      text('subtitle', 'Category', 'The small line above the title.', 'Ark Grid'),
      { name: 'summary', label: 'Summary', type: 'long', help: 'One sentence, shown in search and on the home page.' },
      { name: 'heroImage', label: 'Cover image', type: 'image' },
      text('editors', 'Your name'),
      { name: 'tags', label: 'Tags', type: 'lines', help: 'One per line.' },
      text('path', 'Page address'),
      text('navGroup', 'Group in the Guides menu', 'Leave empty to keep it out of the menu.', 'Ark Grid'),
      text('note', 'Note under the cover'),
    ];
  }
  if (kind === 'build') {
    return [
      spec,
      text('label', 'Build name', 'On the button that opens this build.', '333 Possession'),
      { name: 'subtitle', label: 'Line above the title', type: 'text' },
      { name: 'summary', label: 'Summary', type: 'long', help: 'One sentence, shown on the class page.' },
      { name: 'icon', label: 'Build icon', type: 'text', suggest: 'skill', help: 'The name of a skill.' },
      { name: 'cores', label: 'Ark Grid cores', type: 'lines', help: 'One per line. Write “A or B” when either one works.' },
      text('editors', 'Your name', 'Leave empty to show the editors of the specialization.'),
      { name: 'ratings.difficulty', label: 'Difficulty', type: 'number', help: RATING },
      { name: 'ratings.ceiling', label: 'Ceiling', type: 'number', help: RATING },
      { name: 'ratings.popularity', label: 'Popularity', type: 'number', help: RATING },
      { name: 'heroImage', label: 'Artwork', type: 'image', help: 'Leave empty to use the artwork of the class.' },
      { name: 'note', label: 'Note under the title', type: 'long' },
      { name: 'order', label: 'Position among the builds', type: 'number', help: 'Lower numbers come first.' },
    ];
  }
  return [text('label', 'Heading'), ...(front.spec ? [spec] : [{ name: 'summary', label: 'Summary', type: 'long' } satisfies Field, { name: 'code', label: 'Skill code', type: 'long', extra: true } satisfies Field])];
}

/** `ratings.difficulty` is a setting inside another; cores can have alternatives. */
export function getDetail(front: Front, name: string): unknown {
  const [key, inner] = name.split('.');
  if (inner) return (front[key] as Front | undefined)?.[inner];
  if (key === 'cores' && Array.isArray(front.cores)) return front.cores.map((core) => (Array.isArray(core) ? core.join(' or ') : core));
  return front[key];
}

export function setDetail(front: Front, name: string, value: unknown): Front {
  const [key, inner] = name.split('.');
  const next = { ...front };
  if (inner) {
    const group = { ...(front[key] as Front | undefined), [inner]: value };
    if (value === undefined) delete group[inner];
    value = Object.keys(group).length ? group : undefined;
  } else if (key === 'cores' && Array.isArray(value)) {
    value = value.map((core: string) => (/\sor\s/.test(core) ? core.split(/\s+or\s+/) : core));
  }
  if (value === undefined || (Array.isArray(value) && !value.length)) delete next[key];
  else next[key] = value;
  return next;
}
