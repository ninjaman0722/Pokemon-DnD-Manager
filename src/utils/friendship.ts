// Friendship changes between battles (OUTSIDE.md 7.2), from the Gen 9 table (Scarlet and Violet) in Bulbapedia
// "Friendship" §Generation IX "Modification" (fetched 2026-10-27). The change depends on the current friendship band:
// 0-99, 100-159, 160+ (most actions stop raising it at 160; Berries still reach 255). Only the events the app has:
// levelling up, Rare Candy, vitamins, EV feathers, the friendship Berries, the bitter herbal medicines and fainting.
// Not modelled: fainting against a foe 30+ levels higher (-5/-10), walking, battle items, picnics, Soothe Bell.

export type FriendshipEvent = 'level-up' | 'vitamin' | 'ev-item' | 'friendship-berry' | 'herbal-medicine' | 'faint';

/** Change per band [0-99, 100-159, 160+], Bulbapedia "Friendship" Gen IX table. */
const CHANGES: Record<FriendshipEvent, [number, number, number]> = {
  'level-up': [3, 2, 0],
  // "Using a vitamin": HP Up, Protein, Iron, Calcium, Zinc, Carbos, PP Up, PP Max and Rare Candy (the table's note)
  vitamin: [4, 2, 0],
  // "Using other EV-raising items" (the feathers)
  'ev-item': [2, 1, 0],
  // "Using friendship-raising Berries": Pomeg, Kelpsy, Qualot, Hondew, Grepa, Tamato
  'friendship-berry': [10, 5, 1],
  // "Using Energy Powder, Heal Powder, Energy Root or Revival Herb"
  'herbal-medicine': [-5, -5, -10],
  // "Fainting ... If opponent is less than 30 levels higher": -1 (the 30+ levels case, -5/-10, needs the attacker's
  // level, which the turn result doesn't carry: not modelled)
  faint: [-1, -1, -1],
};

export const FRIENDSHIP_MAX = 255;

/** Which friendship event a bag item is, if any (item ids are PokéAPI slugs). */
const ITEM_EVENTS: Record<string, FriendshipEvent> = {
  'hp-up': 'vitamin', protein: 'vitamin', iron: 'vitamin', calcium: 'vitamin', zinc: 'vitamin', carbos: 'vitamin',
  'pp-up': 'vitamin', 'pp-max': 'vitamin', 'rare-candy': 'vitamin',
  'health-feather': 'ev-item', 'muscle-feather': 'ev-item', 'resist-feather': 'ev-item', 'genius-feather': 'ev-item',
  'clever-feather': 'ev-item', 'swift-feather': 'ev-item',
  'pomeg-berry': 'friendship-berry', 'kelpsy-berry': 'friendship-berry', 'qualot-berry': 'friendship-berry',
  'hondew-berry': 'friendship-berry', 'grepa-berry': 'friendship-berry', 'tamato-berry': 'friendship-berry',
  'energy-powder': 'herbal-medicine', 'heal-powder': 'herbal-medicine', 'energy-root': 'herbal-medicine', 'revival-herb': 'herbal-medicine',
};

export const friendshipEventOfItem = (itemId: string): FriendshipEvent | undefined =>
  Object.hasOwn(ITEM_EVENTS, itemId) ? ITEM_EVENTS[itemId] : undefined;

/** Items whose only effect the app models is friendship (their EV change isn't tracked: TARGET.md Decision 14). */
export const isFriendshipOnlyItem = (itemId: string): boolean => {
  const event = friendshipEventOfItem(itemId);
  return event === 'vitamin' ? !['pp-up', 'pp-max', 'rare-candy'].includes(itemId) : event === 'ev-item' || event === 'friendship-berry';
};

/** Friendship after one event, kept within 0-255. A Pokémon saved without friendship counts as 70 (the old default). */
export function friendshipAfter(friendship: number | undefined | null, event: FriendshipEvent): number {
  const f = Math.max(0, Math.min(FRIENDSHIP_MAX, Number.isFinite(Number(friendship)) && friendship !== null && friendship !== undefined ? Number(friendship) : 70));
  const [low, mid, high] = CHANGES[event];
  const change = f < 100 ? low : f < 160 ? mid : high;
  return Math.max(0, Math.min(FRIENDSHIP_MAX, f + change));
}
