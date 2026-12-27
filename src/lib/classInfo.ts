/**
 * Data for the Class Info section of the class pages (src/components/guide/ClassInfo.astro):
 * the class's skills as the Tracer showcase's skill window lays them out, and its Ark
 * Passive in the reworked, per-spec form (from the KR client, see
 * scripts/build-kr-arkpassive.mjs).
 *
 * Skills come from the global data, grouped like Tracer's windowSkills() (src/lib/tracer.ts):
 *   - Awakening & Hyper Awakening: 300 s cooldown
 *   - Skills: max level above 1, with tripods (drops leftover entries such as Berserker's
 *     Charge Strike); SkillWindow's splitBySubtype gives one row per skill type
 *   - Hyper Awakening Techniques: level-1 skills with a cooldown of 40 s or more
 *   - Form skills (FORM_SUBTYPES): Machinist's Hypersync and Shadowhunter's Demon skills,
 *     in their own type row
 * Skills are deduplicated by name, in game (id) order. Summoner's commands ("Pauru - Flame
 * Breath") sit with their summon; Guardian Knight's Manifestation skills note the
 * Incarnation skill they turn into (TRANSFORMS). Each skill lists the class's Ark Grid cores
 * that name it in their effects (skillCores).
 */
import { allSkills, resolveSkill, skillClasses, type SkillEntry } from './skills';
import { skillSubtypeOf } from './skillSubtype';
import { tripodImage, tripodSkills } from './tripods';
import type { ArkPassiveNode } from './arkpassive';
import { arkGridCores } from './arkgrid';
import type { WindowSkill } from './tracer';
import krArkPassive from '../data/kr/arkpassive-classes.en.json';

/** LearnClass code of a class by its title ("Guardian Knight" → 702), else undefined. */
export function classCode(title: string): number | undefined {
  const key = (name: string) => name.toLowerCase().replace(/[^a-z]/g, '');
  const found = Object.entries(skillClasses).find(([, name]) => key(name) === key(title));
  return found ? Number(found[0]) : undefined;
}

/**
 * Skills that only exist in a form the class's engraving turns on (Machinist's Hypersync,
 * Shadowhunter's Demonic Mode), by IdentityCategory code: level 1, a 2–39 s cooldown and
 * damage, which leaves out the form toggles, its dash and Stand Up.
 */
const FORM_SUBTYPES: Record<number, number> = { 505: 48, 403: 40 };

/**
 * Skills that turn into another in a mode: [skill, its other form]. From the game data
 * (EFTable_Skill: ChangeSkill2 under ConditionValue2 1, Incarnation Mode).
 */
const TRANSFORMS: Record<number, { mode: string; pairs: [string, string][] }> = {
  702: {
    mode: 'Incarnation Mode',
    pairs: [
      ['49200', '49210'], // Vengeful Blow → Avenging Spear
      ['49220', '49230'], // Spinning Flame → Abaddon's Flame
      ['49240', '49250'], // Soaring Strike → Wing Lash
      ['49260', '49270'], // Blaze Sweep → Blazing Flash
      ['49280', '49290'], // Rending Finisher → Exploding Finisher
    ],
  },
};

const plain = (html: string) => html.replace(/<[^>]+>/g, '');

function windowSkill(id: string, skill: SkillEntry, kind: WindowSkill['kind']): WindowSkill {
  const tripods = tripodSkills[id];
  return {
    id,
    name: skill.name,
    icon: skill.cdn,
    cooldown: skill.cooldown,
    maxLevel: skill.maxLevel,
    kind,
    subtype: skillSubtypeOf(skill.class, skill.subtype, skill.name),
    description: skill.levels[skill.levels.length - 1] ?? '',
    tiers: tripods
      ? ['1', '2', '3'].map((tier) =>
          (tripods.tiers[tier] ?? []).map((tripod) => ({ name: tripod.name, image: tripodImage(tripod), effect: tripod.effect }))
        )
      : [],
  };
}

/** The class's skills for <SkillWindow splitBySubtype>, and the names to link in their text. */
export function classSkills(code: number): { skills: WindowSkill[]; linkNames: string[] } {
  const kindOf = (id: string, skill: SkillEntry): WindowSkill['kind'] | undefined => {
    if (skill.cooldown === 300) return 'awakening';
    if (skill.maxLevel > 1) return tripodSkills[id] ? 'normal' : undefined;
    if (FORM_SUBTYPES[code] === skill.subtype && skill.cooldown >= 2 && skill.cooldown < 40) {
      return /Damage/.test(plain(skill.levels.at(-1) ?? '')) ? 'normal' : undefined;
    }
    return skill.cooldown >= 40 ? 'technique' : undefined;
  };

  const own = Object.entries(allSkills).filter(([, skill]) => skill.class === code);
  const ownNames = new Set(own.map(([, skill]) => skill.name));
  /** "Pauru - Flame Breath" → "Pauru": a command for a summon, when the class has that skill. */
  const commandedBy = (name: string) => {
    const parent = name.match(/^(.+?) - .+$/)?.[1];
    return parent && ownNames.has(parent) ? parent : undefined;
  };

  const seen = new Set<string>();
  const skills: WindowSkill[] = [];
  for (const [id, skill] of own) {
    if (seen.has(skill.name) || commandedBy(skill.name)) continue;
    const kind = kindOf(id, skill);
    if (!kind) continue;
    seen.add(skill.name);
    skills.push(windowSkill(id, skill, kind));
  }

  // Summon commands, after the summon they belong to (the entry with tripods, when there is one).
  for (const [id, skill] of own) {
    const parentName = commandedBy(skill.name);
    const parent = parentName && skills.find((s) => s.name === parentName);
    if (!parent || seen.has(skill.name)) continue;
    const best = own.find(([other, s]) => s.name === skill.name && tripodSkills[other]) ?? [id, skill];
    seen.add(skill.name);
    skills.push({ ...windowSkill(best[0], best[1], parent.kind), commandOf: parent.id });
  }

  for (const [from, to] of TRANSFORMS[code]?.pairs ?? []) {
    const a = skills.find((s) => s.id === from);
    const b = skills.find((s) => s.id === to);
    if (!a || !b) continue;
    a.becomes = { name: b.name, mode: TRANSFORMS[code].mode };
    b.replaces = { name: a.name, mode: TRANSFORMS[code].mode };
  }

  const cores = skillCores(code, skills.map((s) => s.name));
  for (const skill of skills) {
    if (cores.has(skill.name)) skill.cores = cores.get(skill.name);
  }

  // The class's own names that resolve to this class (not a shared skill of the same name).
  const linkNames = [...ownNames].filter((name) => resolveSkill(name).skill?.class === code);
  return { skills, linkNames };
}

/**
 * Skill name → the class's Ancient cores whose effects name it. Longer names are matched
 * first and blanked out, so "Blink Explosion" doesn't count as "Explosion". Cores that only
 * name a skill type ("Lightning Skill", "Casting Control Skill") match none.
 */
function skillCores(code: number, names: string[]): Map<string, { id: string; name: string }[]> {
  const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const sorted = [...names].sort((a, b) => b.length - a.length);
  const out = new Map<string, { id: string; name: string }[]>();
  // (the entries carry class and plain-text effects; the tooltip type leaves them out)
  const entries = Object.entries(arkGridCores) as [string, { name: string; class: number; effects: Record<string, string> }][];
  for (const [id, core] of entries) {
    if (core.class !== code) continue;
    let text = Object.values(core.effects).join(' ');
    for (const name of sorted) {
      const pattern = new RegExp(`(?<![A-Za-z])${escape(name)}(?![A-Za-z])`, 'g');
      if (!pattern.test(text)) continue;
      text = text.replace(pattern, ' ');
      out.set(name, [...(out.get(name) ?? []), { id, name: core.name }]);
    }
  }
  return out;
}

// ── Ark Passive (reworked) ──────────────────────────────────────────────────

export interface ClassArkNode extends ArkPassiveNode {
  learnLevel: number;
}

export interface ClassArkSpec {
  /** "205/igniter" */
  id: string;
  /** Spec name, the same as the global spec's Ark Passive name ("Igniter"). */
  name: string;
  /** ArkPassiveGroup.Index: the spec's place in the class. */
  index: number;
  description: string;
  /** Combat stats the spec grants on its own. */
  base: { crit: number; spec: number; swift: number; prowess: number };
  /** The six nodes, learned at levels 50–60, with their ids. */
  nodes: (ClassArkNode & { id: string })[];
}

const ap = krArkPassive as unknown as {
  specs: Record<string, Omit<ClassArkSpec, 'id' | 'nodes'> & { class: number; nodes: string[] }>;
  nodes: Record<string, ClassArkNode>;
};

/** The class's reworked Ark Passive, one entry per spec in game order; empty when not built yet. */
export function classArkPassive(code: number): ClassArkSpec[] {
  return Object.entries(ap.specs)
    .filter(([, spec]) => spec.class === code)
    .map(([id, spec]) => ({ ...spec, id, nodes: spec.nodes.map((node) => ({ ...ap.nodes[node], id: node })) }))
    .sort((a, b) => a.index - b.index);
}
