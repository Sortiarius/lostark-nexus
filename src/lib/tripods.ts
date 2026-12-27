/**
 * Skill tripods: resolves the tripod selection on a skill card and individual
 * tripods for inline mentions out of `src/data/tripods.json`.
 *
 * Tripods are grouped per skill and per tier, so the position inside a tier
 * array + 1 is the option number (Mokokompendium's `tripodnumber(slot)`).
 */
import data from '../data/tripods.json';
// Classes not in the global data yet (Tracer), from the KR client, in English.
import krData from '../data/kr/tripods.en.json';
import { img, resolveSkill, type SkillRef } from './skills';

export interface Tripod {
  /** SkillFeature.SecondaryKey — 1…8, unique within the skill. */
  slot: number;
  name: string;
  /** Icon slug, e.g. "tripod_tier_1_97". */
  icon: string;
  /** https://cdn.ags.lol/icon/<slug>.png */
  cdn: string;
  /** Path relative to /images, e.g. "images/tripods/tripod_tier_1_97.png". */
  image: string | null;
  /** Description at the skill's max level, game colors as HTML. */
  effect: string;
}

export interface TripodSkill {
  name: string;
  /** Tripods per tier in slot order — index + 1 is the option number. */
  tiers: Record<string, Tripod[]>;
}

const payload = data as unknown as { skills: Record<string, TripodSkill> };
const kr = krData as unknown as typeof payload;
export const tripodSkills: Record<string, TripodSkill> = { ...payload.skills, ...kr.skills };

export interface ResolvedTripodSkill {
  skillId?: string;
  skill?: TripodSkill;
  /** Set when the skill itself is unknown — log it when tripods are needed. */
  warning?: string;
}

/** Skill reference (display name, registry id or icon path) → its tripods. */
export function resolveTripodSkill(ref: SkillRef): ResolvedTripodSkill {
  const match = resolveSkill(ref);
  if (!match.id) return { warning: match.warning ?? `no skill named "${match.name}"` };
  return { skillId: match.id, skill: tripodSkills[match.id] };
}

// ── selection: "1-(2|3)-X" or ['1', '2|3'] ─────────────────────────────────
export interface TripodChoice {
  tier: number;
  /** Option numbers within the tier (1-based); "X"/empty = no tripod. */
  options: number[];
}

export function parseTripodSelection(selection?: string | string[]): TripodChoice[] {
  if (!selection) return [];
  const parts = Array.isArray(selection) ? selection : selection.split('-');
  return parts
    .map((part, index) => ({
      tier: index + 1,
      // digits only: "1", "2|3" and "(2|3)" all mean the same options,
      // while "X"/"" means no tripod in that tier
      options: (String(part).match(/\d+/g) ?? []).map(Number),
    }))
    .filter((choice) => choice.options.length > 0);
}

export interface SelectedTripod {
  tier: number;
  option: number;
  tripod: Tripod;
  /** Payload/trigger key: `<skillId>@<slot>`. */
  key: string;
}

export function tripodKey(skillId: string, tripod: Tripod): string {
  return `${skillId}@${tripod.slot}`;
}

/** Resolve a parsed selection; `missing` lists options the skill does not have. */
export function selectTripods(
  skillId: string,
  skill: TripodSkill,
  selection: TripodChoice[]
): { items: SelectedTripod[]; missing: string[] } {
  const items: SelectedTripod[] = [];
  const missing: string[] = [];
  for (const { tier, options } of selection) {
    const list = skill.tiers[String(tier)] ?? [];
    for (const option of options) {
      const tripod = list[option - 1];
      if (!tripod) {
        missing.push(`tier ${tier} option ${option}`);
        continue;
      }
      items.push({ tier, option, tripod, key: tripodKey(skillId, tripod) });
    }
  }
  return { items, missing };
}

// ── lookup by name or by tier + option (inline mentions) ───────────────────
export function findTripod(
  skill: TripodSkill,
  needle: { name?: string; tier?: number; option?: number }
): { tripod?: Tripod; tier?: number; warning?: string } {
  if (needle.tier !== undefined && needle.option !== undefined) {
    const tripod = skill.tiers[String(needle.tier)]?.[needle.option - 1];
    return tripod
      ? { tripod, tier: needle.tier }
      : { warning: `${skill.name} has no tripod at tier ${needle.tier} option ${needle.option}` };
  }
  if (needle.name) {
    for (const tier of ['1', '2', '3']) {
      const tripod = (skill.tiers[tier] ?? []).find((t) => t.name === needle.name);
      if (tripod) return { tripod, tier: Number(tier) };
    }
    return { warning: `no tripod named "${needle.name}" on ${skill.name}` };
  }
  return { warning: 'pass a tripod name or a tier and option' };
}

// ── rendering ──────────────────────────────────────────────────────────────
export function tripodImage(tripod: Tripod): string {
  return tripod.image ? img(tripod.image) : tripod.cdn;
}

export interface TripodTipPayload {
  name: string;
  tier: number;
  image: string;
  effect: string;
}

export function tripodTip(tripod: Tripod, tier: number): TripodTipPayload {
  return {
    name: tripod.name,
    tier,
    image: tripodImage(tripod),
    effect: tripod.effect,
  };
}
