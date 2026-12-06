/**
 * Build-time resolution of engravings for the `Engravings` component: an
 * author writes a label ("Grudge") and gets the engraving's icon and
 * max-level effect out of the generated database.
 *
 * Data comes from `src/data/engravings.json`
 * (regenerate with `npm run data:engravings`).
 */
import data from '../data/engravings.json';
import { img } from './skills';

export interface Engraving {
  /** Localized engraving name. */
  name: string;
  /** ExclusiveClass — 0 means the engraving is available to every class. */
  class: number;
  type: 'combat' | 'class';
  maxLevel: number;
  /** Ability points needed at max level (5 per level → 15). */
  points: number;
  /** Icon slug, e.g. "buff_71". */
  icon: string;
  /** AGS CDN location of the same icon. */
  cdn: string;
  /** Path relative to /images, e.g. "images/engravings/buff_71.png". */
  image: string | null;
  /** Effect at max level, game colors as HTML. */
  effect: string;
}

const payload = data as unknown as {
  classes: Record<string, string>;
  engravings: Record<string, Engraving>;
};

export const engravings = payload.engravings;
export const engravingClasses = payload.classes;

let index: Map<string, string[]> | undefined;

function nameIndex(): Map<string, string[]> {
  if (!index) {
    index = new Map();
    for (const [id, engraving] of Object.entries(engravings)) {
      const list = index.get(engraving.name);
      if (list) list.push(id);
      else index.set(engraving.name, [id]);
    }
  }
  return index;
}

export interface EngravingRefOptions {
  label: string;
  /** Explicit engraving id — always wins. */
  id?: string;
}

export interface EngravingRef {
  id?: string;
  engraving?: Engraving;
  /** Set when the label cannot be resolved — log it during the build. */
  warning?: string;
}

/**
 * Resolve `label` to an engraving. Names are unique across the game, so the
 * label alone is enough; `id` exists as an escape hatch.
 */
export function resolveEngraving({ label, id }: EngravingRefOptions): EngravingRef {
  if (id) {
    const engraving = engravings[id];
    return engraving
      ? { id, engraving }
      : { warning: `no engraving with id "${id}" (label "${label}")` };
  }

  const matches = nameIndex().get(label);
  if (!matches || !matches.length) return { warning: `no engraving named "${label}"` };
  if (matches.length > 1)
    return { id: matches[0], engraving: engravings[matches[0]], warning: `several engravings named "${label}"` };

  return { id: matches[0], engraving: engravings[matches[0]] };
}

export interface EngravingTipPayload {
  name: string;
  image: string;
  effect: string;
}

/** Tooltip payload: the engraving's effect at max level. */
export function engravingTip(engraving: Engraving): EngravingTipPayload {
  return {
    name: engraving.name,
    image: engraving.image ? img(engraving.image) : (engraving.cdn ?? ''),
    effect: engraving.effect,
  };
}
