/**
 * Shared skill registry: lets MDX authors write short ids ("astaros")
 * instead of repeating icon paths and display names everywhere.
 * Add new skills here, or pass an explicit path/name for anything custom.
 *
 * Skill *icons* are resolved from `src/data/skills.json` by display name and
 * hot-linked from the AGS CDN — there are far too many skills to keep them in
 * `public/`. The registry paths below remain as a fallback for names the
 * database does not know.
 */
import type { ImageMetadata } from 'astro';
import skillsData from '../data/skills.json';
// Classes not in the global data yet (Tracer), from the KR client, in English.
import krSkillsData from '../data/kr/skills.en.json';
import { combatDetails, type CombatDetail, type SkillCombat } from './skillCombat';
import { skillSubtypeOf, type SkillSubtype } from './skillSubtype';

export type SkillRef = string | { icon: string; label?: string };

export interface Skill {
  /** Display name used for alt text / labels. */
  name: string;
  /** Path relative to /images, e.g. "skills/astaros.webp". */
  icon: string;
}

/** One entry of `src/data/skills.json`. */
export interface SkillEntry {
  name: string;
  /** LearnClass — 0 means the skill is shared between classes. */
  class: number;
  /** Icon slug, e.g. "se_skill_01_15". */
  icon: string;
  /** https://cdn.ags.lol/icon/<slug>.png */
  cdn: string;
  maxLevel: number;
  /** Cooldown in seconds (0 when the skill has none). */
  cooldown: number;
  /** IdentityCategory code (0 = none), the same at every level. */
  subtype: number;
  /** Raw combat codes, the same at every level. */
  combat: SkillCombat;
  /** Effect text per level — levels[0] is level 1. */
  levels: string[];
}

const payload = skillsData as unknown as {
  classes: Record<string, string>;
  skills: Record<string, SkillEntry>;
};

const kr = krSkillsData as unknown as typeof payload;

export const allSkills: Record<string, SkillEntry> = { ...payload.skills, ...kr.skills };
export const skillClasses: Record<string, string> = { ...payload.classes, ...kr.classes };

/** KR skills whose name a global skill already has (Stand Up, Multishot): reachable by id
 *  only, so global guides resolve those names as before. */
const globalNames = new Set(Object.values(payload.skills).map((skill) => skill.name));
const unnamed = new Set(Object.keys(kr.skills).filter((id) => globalNames.has(kr.skills[id].name)));

const registry: Record<string, Skill> = {
  astaros: { name: 'Astaros', icon: 'skills/astaros.webp' },
  gluttony: { name: 'Gluttony', icon: 'skills/gluttony.webp' },
  vestige: { name: 'Vestige', icon: 'skills/vestige.webp' },
  guillotine: { name: 'Guillotine Swing', icon: 'skills/guillotine.webp' },
  reaperscythe: { name: "Reaper's Scythe", icon: 'skills/reaperscythe.webp' },
  deathorder: { name: 'Death Order', icon: 'skills/deathorder.webp' },
  deathyard: { name: 'Death Yard', icon: 'skills/deathyard.webp' },
  souldrain: { name: 'Soul Drain', icon: 'skills/souldrain.webp' },
  fatalfinale: { name: 'Fatal Finale', icon: 'skills/fatalfinale.webp' },
  deathlord: { name: 'Deathlord Mode', icon: 'skills/deathlord.webp' },
  lunaticedge: { name: 'Lunatic Edge', icon: 'skills/lunaticedge.webp' },
  awakening: { name: 'Awakening', icon: 'skills/awakening.webp' },
};

// ── name index (built once — the JSON is a few MB) ──────────────────────────
let index: Map<string, string[]> | undefined;

function nameIndex(): Map<string, string[]> {
  if (!index) {
    index = new Map();
    for (const [id, skill] of Object.entries(allSkills)) {
      if (unnamed.has(id)) continue;
      const list = index.get(skill.name);
      if (list) list.push(id);
      else index.set(skill.name, [id]);
    }
  }
  return index;
}

/**
 * Display name behind a reference. Icon paths are resolved through their
 * basename (`skills/deathlord.webp` → registry → "Deathlord Mode"); an
 * unknown basename is marked `quiet` so an explicit path never produces a
 * "no skill named …" warning — it simply falls back to the path itself.
 */
function displayNameOf(ref: SkillRef): { name: string; quiet: boolean } | null {
  if (typeof ref !== 'string') {
    if (ref.label) return { name: ref.label, quiet: false };
    return displayNameOf(ref.icon);
  }
  if (ref.includes('/')) {
    const base = ref.split('/').pop()?.replace(/\.\w+$/, '') ?? '';
    const known = registry[base];
    if (known) return { name: known.name, quiet: false };
    return { name: base, quiet: true };
  }
  const known = registry[ref];
  return { name: known ? known.name : ref, quiet: false };
}

/** "Last Request#38230" → the name and the database id it is pinned to. */
function splitPinnedId(name: string): { name: string; id?: string } {
  const match = name.match(/^(.+)#(\d+)$/);
  return match ? { name: match[1], id: match[2] } : { name };
}

export interface ResolvedSkill {
  name: string;
  id?: string;
  skill?: SkillEntry;
  /** Set when the name is unknown or ambiguous — log it during the build. */
  warning?: string;
}

/**
 * Resolve a skill reference (registry id, display name or icon path) to its
 * database entry. Names are unique per class, so a name shared by several
 * skills ("Dash", "Stand Up", …) is resolved to a real skill-sheet icon and
 * reported as ambiguous. Append the id to pin it: "Last Request#38230".
 */
export function resolveSkill(ref: SkillRef): ResolvedSkill {
  // A numeric skill id reaches skills whose name is shared (KR Multishot vs the global vehicle skill).
  if (typeof ref === 'string' && /^\d+$/.test(ref) && allSkills[ref]) {
    return { name: allSkills[ref].name, id: ref, skill: allSkills[ref] };
  }
  const display = displayNameOf(ref);
  if (!display) return { name: typeof ref === 'string' ? ref : (ref.label ?? '') };
  const { name: fullName, quiet } = display;
  const { name, id: pinned } = splitPinnedId(fullName);
  if (!name) return { name: '' };
  if (pinned) {
    const skill = allSkills[pinned];
    return skill?.name === name
      ? { name, id: pinned, skill }
      : { name, warning: `no skill "${name}" with id ${pinned}` };
  }

  const miss = (): ResolvedSkill => (quiet ? { name } : { name, warning: `no skill named "${name}"` });

  const ids = nameIndex().get(name);
  if (!ids || !ids.length) return miss();
  if (ids.length === 1) return { name, id: ids[0], skill: allSkills[ids[0]] };

  // prefer real skill-sheet icons over vehicle/buff/card-deck lookalikes
  const ranked = [...ids].sort((a, b) => rank(allSkills[a]) - rank(allSkills[b]));
  const picked = allSkills[ranked[0]];
  return {
    name,
    id: ranked[0],
    skill: picked,
    warning: `${ids.length} skills named "${name}" — using ${picked.icon} (pin it with "Name#id")`,
  };
}

const classKey = (name: string) => name.toLowerCase().replace(/[^a-z]/g, '');

/**
 * Pin a skill name to one class, for names several classes share: "Last Request" with
 * class "Gunslinger" becomes "Last Request#38230". References that already carry an id,
 * icon paths, `{ icon, label }` objects and names that are no skill stay as they are.
 */
export function pinSkill<T extends SkillRef | undefined>(ref: T, className?: string): T {
  if (!className || typeof ref !== 'string' || ref.includes('/') || /^\d+$/.test(ref)) return ref;
  const name = registry[ref]?.name ?? ref;
  const ids = nameIndex().get(name);
  if (splitPinnedId(name).id || !ids) return ref;

  const code = Object.keys(skillClasses).find((id) => classKey(skillClasses[id]) === classKey(className));
  if (code === undefined) {
    console.warn(`[skills] no class named "${className}" (skill "${name}")`);
    return ref;
  }
  const own = ids.filter((id) => allSkills[id].class === Number(code));
  if (!own.length) {
    // class 0 is shared by every class
    if (!ids.some((id) => allSkills[id].class === 0)) console.warn(`[skills] ${className} has no skill named "${name}"`);
    return ref;
  }
  const [best] = own.sort((a, b) => rank(allSkills[a]) - rank(allSkills[b]));
  return `${name}#${best}` as T;
}

function rank(skill: SkillEntry): number {
  if (/_skill_/.test(skill.icon)) return 0;
  if (/^(vehicle|buff|ar_carddeck)/.test(skill.icon)) return 2;
  return 1;
}

/** Resolve a skill reference to its icon URL — the CDN when the skill is
 *  known, otherwise the explicit path / registry path as a fallback. */
export function skillIcon(ref: SkillRef): string {
  if (typeof ref !== 'string') {
    if (ref.icon) {
      const resolved = resolveSkill(ref);
      if (resolved.skill) return resolved.skill.cdn;
      return img(ref.icon);
    }
    return '';
  }
  const resolved = resolveSkill(ref);
  if (resolved.skill) return resolved.skill.cdn;
  if (ref.includes('/')) return img(ref);
  const known = registry[ref];
  if (known) return img(known.icon);
  return `/images/skills/${ref}.webp`;
}

/** Resolve a skill reference to a human readable label. */
export function skillName(ref: SkillRef, fallback?: string): string {
  if (typeof ref !== 'string') return ref.label ?? fallback ?? ref.icon;
  const known = registry[ref];
  if (known) return known.name;
  if (ref.includes('/')) {
    const base = ref.split('/').pop() ?? ref;
    return fallback ?? base.replace(/\.\w+$/, '');
  }
  return fallback ?? splitPinnedId(ref).name;
}

/** Prefix a relative asset path with /images (leaves absolute URLs alone). Optimized assets from `image()` return their URL. */
export function img(path: string | ImageMetadata): string {
  if (typeof path !== 'string') return path.src;
  if (/^(https?:)?\/\//.test(path) || path.startsWith('/')) return path;
  // both "skills/astaros.webp" and "images/skills/astaros.webp" are accepted
  return `/images/${path.replace(/^\.?\//, '').replace(/^images\//, '')}`;
}

/** "Lvl 7" / "Lv.14" → 7 / 14, undefined when there is no number. */
export function skillLevelFrom(value?: string): number | undefined {
  if (!value) return undefined;
  const match = value.match(/\d+/);
  return match ? Number(match[0]) : undefined;
}

export interface SkillTipPayload {
  name: string;
  image: string;
  cooldown: number;
  /** Class subtype shown under the name, e.g. Holy Skill; absent when the skill has none. */
  subtype?: SkillSubtype;
  /** Weak Point, attack type, counter, stagger and super armor lines, shown under the description. */
  details: CombatDetail[];
  effect: string;
}

/**
 * Tooltip payload for one skill at one level: `level` is clamped to
 * 1…maxLevel and defaults to the max level.
 *
 * The returned key is `<id>@<level>` rather than the plain skill id, because
 * the same skill can be referenced at different levels on one page (a card
 * showing "Lvl 7" next to a rotation at max level) and payloads are merged by
 * key on the client.
 */
export function skillTip(
  id: string,
  skill: SkillEntry,
  level?: number
): { key: string; tip: SkillTipPayload } {
  const at = level && level >= 1 && level <= skill.maxLevel ? level : skill.maxLevel;
  return {
    key: `${id}@${at}`,
    tip: {
      name: skill.name,
      image: skill.cdn,
      cooldown: skill.cooldown,
      subtype: skillSubtypeOf(skill.class, skill.subtype, skill.name),
      details: combatDetails(skill.combat),
      effect: skill.levels[at - 1] ?? '',
    },
  };
}
