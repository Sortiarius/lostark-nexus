/**
 * Inline references in plain-text frontmatter, e.g. a spec tagline or a build
 * summary. `RichText.astro` turns them into the matching guide chips with
 * tooltips; `plainText` reduces them to their labels for places that only
 * accept a string, such as `<meta>` descriptions.
 *
 *   [[skill:Astaros@14]]            Skill, at level 14
 *   [[skill:Last Request#38230]]    Skill by id, for names shared by several classes
 *   [[core:Soul Core#673012433]]    Ark Grid core, explicit id
 *   [[engraving:Grudge]]            Engraving
 *   [[passive:Soul Guide@2/5]]      Ark passive, at rank 2/5
 *   [[tripod:Death Yard/Cry of the Dead]]   Tripod by name
 *   [[tripod:Death Yard/2.2]]               Tripod by tier.option
 *   [[tripod:Last Request#38230/Double Shot]]  Tripod of a skill by id
 *   [[article:ark-grid]]                    Article link with hover preview
 *   [[article:ark-grid|nopreview]]          Article link without hover preview
 *   [[item:Ark Grid Stone]]                 Item by name
 *   [[item:Ark Grid Stone#1234]]            Item by id, for shared names
 *   [[item:Order Astrogem: Stability@Epic]] Item at a rank, for items sold at several ranks
 *   [[icon:legion-raid]]                    Minimap icon with its name
 *   [[icon:legion-raid|Legion Raids]]       Minimap icon with another label
 *   [[icon:legion-raid|nolabel]]            Minimap icon on its own
 *   [[arcana:Emperor]]                      Arcanist Arcana card
 *
 * `@value` and `#id` are optional and can be combined in either order.
 */
import { resolveMapIcon } from './mapIcons.ts';

export type RichSegment =
  | { type: 'text'; value: string }
  | { type: 'skill'; name: string; level?: string; id?: string }
  | { type: 'core'; name: string; id?: string }
  | { type: 'engraving'; name: string; id?: string }
  | { type: 'passive'; name: string; value?: string; id?: string }
  | { type: 'tripod'; skill: string; skillId?: string; name?: string; tier?: number; option?: number }
  | { type: 'item'; name: string; id?: string; grade?: string }
  | { type: 'article'; path: string; preview: boolean }
  | { type: 'icon'; id: string; label?: string | false }
  | { type: 'arcana'; name: string };

const REF = /\[\[(skill|core|engraving|passive|tripod|item|article|icon|arcana):([^\]]+)\]\]/g;

function splitBody(body: string): { target: string; value?: string; id?: string } {
  let rest = body.trim();
  let id: string | undefined;
  let value: string | undefined;
  const hash = rest.indexOf('#');
  if (hash >= 0) {
    // "Name#id@value" means the same as "Name@value#id"
    const [pinned, after] = rest.slice(hash + 1).split('@');
    id = pinned.trim();
    rest = rest.slice(0, hash) + (after === undefined ? '' : `@${after}`);
  }
  const at = rest.indexOf('@');
  if (at >= 0) {
    value = rest.slice(at + 1).trim();
    rest = rest.slice(0, at);
  }
  return { target: rest.trim(), value, id };
}

function refSegment(kind: string, body: string): RichSegment {
  if (kind === 'article') {
    const [path, flag] = body.split('|').map((part) => part.trim());
    return { type: 'article', path, preview: flag !== 'nopreview' };
  }
  if (kind === 'icon') {
    const [id, label] = body.split('|').map((part) => part.trim());
    return { type: 'icon', id, label: label === 'nolabel' ? false : label || undefined };
  }
  if (kind === 'arcana') return { type: 'arcana', name: body.trim() };
  if (kind === 'tripod') {
    // the id belongs to the skill, so split off the tripod first
    const slash = body.indexOf('/');
    const { target: skill, id: skillId } = splitBody(slash >= 0 ? body.slice(0, slash) : body);
    const tripod = slash >= 0 ? body.slice(slash + 1).trim() : '';
    const position = tripod.match(/^(\d+)\.(\d+)$/);
    return position
      ? { type: 'tripod', skill, skillId, tier: Number(position[1]), option: Number(position[2]) }
      : { type: 'tripod', skill, skillId, name: tripod };
  }
  const { target, value, id } = splitBody(body);
  switch (kind) {
    case 'skill':
      return { type: 'skill', name: target, level: value, id };
    case 'core':
      return { type: 'core', name: target, id };
    case 'engraving':
      return { type: 'engraving', name: target, id };
    case 'passive':
      return { type: 'passive', name: target, value, id };
    default:
      return { type: 'item', name: target, id, grade: value };
  }
}

export function richSegments(text: string): RichSegment[] {
  const segments: RichSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(REF)) {
    const index = match.index ?? 0;
    if (index > last) segments.push({ type: 'text', value: text.slice(last, index) });
    segments.push(refSegment(match[1], match[2]));
    last = index + match[0].length;
  }
  if (last < text.length) segments.push({ type: 'text', value: text.slice(last) });
  return segments;
}

function labelOf(segment: Exclude<RichSegment, { type: 'text' }>): string {
  if (segment.type === 'article') return segment.path;
  if (segment.type === 'icon') {
    return segment.label === false ? '' : (segment.label ?? resolveMapIcon(segment.id).name);
  }
  if (segment.type === 'tripod') {
    return segment.name ?? `${segment.tier}.${segment.option}`;
  }
  return segment.name;
}

export function plainText(text: string): string {
  return richSegments(text)
    .map((segment) => (segment.type === 'text' ? segment.value : labelOf(segment)))
    .join('');
}
