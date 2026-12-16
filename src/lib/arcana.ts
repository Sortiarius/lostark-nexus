/**
 * Arcana cards (Arcanist identity). Each card's art is hot-linked from the AGS
 * CDN as `ar_carddeck_<id>.png`. The ids follow the skill database's card-deck
 * tooltip numbers, checked against the card art. Sovereign shares id 14 with
 * Empress in that database; the art matched 14, so Sovereign uses it here.
 */

export interface ArcanaCardEntry {
  name: string;
  /** CDN image number: https://cdn.ags.lol/icon/ar_carddeck_<id>.png */
  id: number;
  /** Effect text, shown under the card in the identity grid. */
  effect: string;
}

export const ARCANA_CARDS: ArcanaCardEntry[] = [
  { name: 'Three-Headed Snake', id: 8, effect: 'Basic Attack changes into 3 directions for 16s. On hit, earn 1 stack. Damage to foes +100%. Damage to Challenge or lower monsters +400%.' },
  { name: 'Mayhem', id: 11, effect: 'For 30s, Atk. Speed +5% for 4s every time skills are used, up to 15%.' },
  { name: 'Corrosion', id: 4, effect: 'For 30s, gain a 30% chance of +10% Damage to the foe for 5s.' },
  { name: 'Joy', id: 16, effect: 'Remaining cooldown for all skills -15%. 50% chance of reducing cooldown by 30%. Does not apply to Awakening, movement skills, and Stand Up.' },
  { name: 'Twisted Fate', id: 12, effect: 'For 4s, your skill Damage doesn’t increase or increases up to 40%. Upon activation it can be 0/10/20/40%.' },
  { name: 'Ghost', id: 1, effect: 'Ignore collision with monsters. Move Speed +20% for 16s.' },
  { name: 'Cull', id: 9, effect: 'For 4s, Crit Rate for all skill attacks 100% and Crit Damage +50%. (Duration is increased to 6s with the Empress ark passive.)' },
  { name: 'Balance', id: 10, effect: 'For 30s, your Stacking skills are enhanced and grant you 1 more stack with each hit. (Disabled with the Emperor ark passive enlightenment tree.)' },
  { name: 'Judgment', id: 3, effect: 'For 6s, Ruin skills always trigger the 4 stack effect, regardless of the actual number of stacks cast upon foes. (Disabled with the Emperor ark passive enlightenment tree.)' },
  { name: 'Moon', id: 2, effect: 'Cooldown -20% for 30s.' },
  { name: 'Star', id: 5, effect: 'MP freezes for 3s. MP Cost on skill use -100%. Instantly recover 50% of Max MP. MP Recovery +20% for 12s.' },
  { name: 'Clown', id: 15, effect: 'Obtain the most recently used card.' },
  { name: 'Royal', id: 7, effect: 'Fills empty card slots. You can obtain up to 2 cards.' },
  { name: 'Wheel of Fortune', id: 6, effect: 'The cooldown of the next skill decreases by 100%. (Consumed upon use of Spacebar, Stand Up or Just Guard.)' },
  { name: 'Emperor', id: 13, effect: 'Inflicts damage to foes within a 14 meter radius. (Only obtainable with the Emperor ark passive enlightenment tree.)' },
  { name: 'Chancellor', id: 17, effect: 'For 10s, Crit Rate of Normal skills increased by 20%. (Only obtainable with the Emperor ark passive enlightenment tree.)' },
  { name: 'Sovereign', id: 14, effect: 'For 4s, Damage dealt by Normal skills increased by 50%. (Only obtainable with the Emperor ark passive enlightenment tree.)' },
  { name: 'Knight of the Empress', id: 18, effect: 'Inflicts damage to foes within a 6 meter radius, and draws 1 card afterwards per target hit. (Only obtainable with the Empress Knight ark passive.)' },
];

const byName = new Map(ARCANA_CARDS.map((card) => [card.name.toLowerCase(), card]));

/** The card with this name, case-insensitive. */
export function arcanaCard(name: string): ArcanaCardEntry | undefined {
  return byName.get(name.trim().toLowerCase());
}

/** CDN art URL for a card id. */
export function arcanaIcon(id: number): string {
  return `https://cdn.ags.lol/icon/ar_carddeck_${id}.png`;
}
