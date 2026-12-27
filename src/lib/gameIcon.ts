/**
 * Name → game icon lookup for `GameIcon`. Every registry keeps its own
 * resolver (skills, engravings, cores, ark passives, tripods); this module
 * only picks the first match and returns the icon plus the tooltip payload
 * that `initArkTooltip` reads from the page.
 */
import type { ArkTipKind } from './arkTooltip';
import { resolveArkGridCore, coreTip } from './arkgrid';
import { resolveArkPassive, passiveTipPayload } from './arkpassive';
import { resolveEngraving, engravingTip } from './engravings';
import { resolveSkill, skillTip } from './skills';
import { findTripod, resolveTripodSkill, tripodKey, tripodTip } from './tripods';
import { resolveItem, itemTip } from './items';

export interface GameIconRef {
  name: string;
  /** Pins the lookup to one registry. Without it, the first match wins. */
  kind?: ArkTipKind;
  /** Skill that owns the tripod. Given → only tripods are searched. */
  skill?: string;
  /** PCClass number or name, for ark passives shared between classes. */
  class?: number | string;
  /** Item id, for items that share a name with another item. */
  id?: string;
}

export interface GameIconResult {
  src: string;
  alt: string;
  tipKind?: ArkTipKind;
  tipId?: string;
  payload?: Record<string, unknown>;
  /** Set when the name is ambiguous or missing — log it during the build. */
  warning?: string;
}

export function resolveGameIcon({ name, kind, skill, class: classRef, id }: GameIconRef): GameIconResult {
  const finders: Record<ArkTipKind, () => GameIconResult | undefined> = {
    skill: () => {
      const match = resolveSkill(name);
      if (!match.id || !match.skill) return undefined;
      const tip = skillTip(match.id, match.skill);
      return {
        src: tip.tip.image,
        alt: tip.tip.name,
        tipKind: 'skill',
        tipId: tip.key,
        payload: { [tip.key]: tip.tip },
        warning: match.warning,
      };
    },

    engraving: () => {
      const match = resolveEngraving({ label: name });
      if (!match.id || !match.engraving) return undefined;
      const tip = engravingTip(match.engraving);
      return {
        src: tip.image,
        alt: tip.name,
        tipKind: 'engraving',
        tipId: match.id,
        payload: { [match.id]: tip },
        warning: match.warning,
      };
    },

    core: () => {
      const match = resolveArkGridCore({ label: name });
      if (!match.key || !match.entry) return undefined;
      const tip = coreTip(match.entry, match.id!);
      return {
        src: tip.image,
        alt: tip.name,
        tipKind: 'core',
        tipId: match.key,
        payload: { [match.key]: tip },
      };
    },

    passive: () => {
      const match = resolveArkPassive({ label: name, class: classRef });
      if (!match.id || !match.node) return undefined;
      const tip = passiveTipPayload(match.node);
      return {
        src: tip.image,
        alt: tip.name,
        tipKind: 'passive',
        tipId: match.id,
        payload: { [match.id]: tip },
        warning: match.warning,
      };
    },

    tripod: () => {
      if (!skill) return undefined;
      const owner = resolveTripodSkill(skill);
      if (!owner.skillId || !owner.skill) return undefined;
      const found = findTripod(owner.skill, { name });
      if (!found.tripod || found.tier === undefined) return undefined;
      const key = tripodKey(owner.skillId, found.tripod);
      const tip = tripodTip(found.tripod, found.tier);
      return {
        src: tip.image,
        alt: tip.name,
        tipKind: 'tripod',
        tipId: key,
        payload: { [key]: tip },
      };
    },

    item: () => {
      const match = resolveItem({ name, id });
      if (!match.id || !match.item) return undefined;
      const tip = itemTip(match.id, match.item);
      return {
        src: tip.tip.image,
        alt: tip.tip.name,
        tipKind: 'item',
        tipId: tip.key,
        payload: { [tip.key]: tip.tip },
        warning: match.warning,
      };
    },
  };

  const order: ArkTipKind[] = kind
    ? [kind]
    : skill
      ? ['tripod']
      : ['skill', 'engraving', 'core', 'passive', 'item'];
  for (const candidate of order) {
    const found = finders[candidate]();
    if (found) return found;
  }

  const where = skill ? ` on ${skill}` : '';
  return { src: '', alt: name, warning: `no game icon named "${name}"${where}` };
}
