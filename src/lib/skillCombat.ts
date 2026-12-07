/**
 * Combat details shown on skill tooltips. `skills.json` stores the raw codes
 * from the Skill table; the labels below map them to text, using the same
 * wording and order as Mokokompendium.
 *
 * A code without a label (including 0) adds no line to the tooltip.
 */

export interface SkillCombat {
  /** Weak Point level, 0 when the skill applies no Weak Point. */
  weakPoint: number;
  stagger: number;
  superArmor: number;
  directionalAttack: number;
  counterAttack: number;
}

const DIRECTIONAL_ATTACK: Record<number, string> = {
  1: 'Attack type: Back Attack',
  2: 'Attack type: Frontal Attack',
  3: 'Attack type: Frontal Attack, Back Attack',
};

const COUNTER_ATTACK: Record<number, string> = {
  1: 'Counter: Yes',
};

const STAGGER: Record<number, string> = {
  1: 'Stagger: Low',
  2: 'Stagger: Mid',
  3: 'Stagger: Mid-high',
  4: 'Stagger: High',
  5: 'Stagger: Max',
};

const SUPER_ARMOR: Record<number, string> = {
  1: 'Super Armor: Paralysis Immunity',
  2: 'Super Armor: Push Immunity',
  3: 'Super Armor: Push Immunity, Status Ailment Immunity',
};

/** One tooltip line. Weak Point is yellow; everything else is orange. */
export interface CombatDetail {
  text: string;
  tone: 'yellow' | 'orange';
}

/** Tooltip lines for one skill, in display order. */
export function combatDetails(combat: SkillCombat | undefined): CombatDetail[] {
  if (!combat) return [];
  const lines: CombatDetail[] = [];
  if (combat.weakPoint > 0) lines.push({ text: `Weak Point: Lv. ${combat.weakPoint}`, tone: 'yellow' });
  for (const text of [
    DIRECTIONAL_ATTACK[combat.directionalAttack],
    COUNTER_ATTACK[combat.counterAttack],
    STAGGER[combat.stagger],
    SUPER_ARMOR[combat.superArmor],
  ]) {
    if (text) lines.push({ text, tone: 'orange' });
  }
  return lines;
}
