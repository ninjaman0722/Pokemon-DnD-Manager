import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

// Gen 8+ dynamic speed. PS sim/battle.ts runAction (end): `if (this.gen >= 8 && queue.peek()?.choice === 'move')`
// updateSpeed() for every active Pokémon, getActionSpeed(action) for each queued action (sim/battle.ts getActionSpeed:
// the move's priority again through ModifyPriority, plus its fractional priority; the speed from pokemon.getActionSpeed,
// Trick Room read live), then queue.sort() (comparePriority: order, priority, speed). Prioritized actions keep order 3
// (queue.prioritizeAction: Round, After You, Pledges), Quash 201.
//
// Speeds by hand, L50, IV 31, no EVs, neutral nature: floor((2 * base + 31) * 50 / 100) + 5.
// base 100 -> 120, base 80 -> floor(191 / 2) + 5 = 100, base 90 -> floor(211 / 2) + 5 = 110,
// base 60 -> floor(151 / 2) + 5 = 80, base 40 -> floor(111 / 2) + 5 = 60.

const moves: Record<string, any> = {
  Tackle: { name: 'Tackle', power: 40, accuracy: 100, type: 'normal', category: 'physical' },
  'Low Sweep': { name: 'Low Sweep', power: 65, accuracy: 100, type: 'fighting', category: 'physical' },
  'Knock Off': { name: 'Knock Off', power: 65, accuracy: 100, type: 'dark', category: 'physical' },
  'Rain Dance': { name: 'Rain Dance', power: 0, accuracy: null, type: 'water', category: 'status', target: 'entire-field' },
  'Grassy Terrain': { name: 'Grassy Terrain', power: 0, accuracy: null, type: 'grass', category: 'status', target: 'entire-field' },
  'Grassy Glide': { name: 'Grassy Glide', power: 55, accuracy: 100, type: 'grass', category: 'physical' }
};

const mon = (id: string, side: string, speed: number, extra: any = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], ability_id: 'none', held_item_id: null,
  current_hp: 300, max_hp: 300,
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed },
  stat_stages: { attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
  status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});

/** Who used a move, in log order */
function order(active: any[], plan: Record<string, [string, string]>) {
  const queued_actions = Object.fromEntries(Object.entries(plan).map(([id, [moveName, target]]) =>
    [id, { pokemonId: id, type: 'FIGHT', moveName, targetIds: [target] }]));
  const session = { queued_actions, active_pokemon_ids: active.map(c => c.id), field_effects: { weather: 'Clear' } };
  const res = resolveTurn(active, active, session, {});
  return res.logs.map(l => /^⚔️ (\w+) used /.exec(l)?.[1]).filter(Boolean);
}

describe('gen 8+ dynamic speed: the resolver re-sorts the queue after each action (PS sim/battle.ts runAction)', () => {
  it('a Speed drop mid-turn moves the target behind a slower Pokémon (Low Sweep: PS lowsweep secondary spe -1)', () => {
    // a 120 Low Sweeps b 110 -> b: floor(110 * 2 / 3) = 73 < c 100, so c moves before b
    const a = mon('a', 'player', 100), b = mon('b', 'opponent', 90), c = mon('c', 'opponent', 80);
    expect(order([a, b, c], { a: ['Low Sweep', 'b'], b: ['Tackle', 'a'], c: ['Tackle', 'a'] })).toEqual(['a', 'c', 'b']);
  });

  it('Unburden doubles Speed as soon as the item is gone (PS knockoff.onAfterHit takeItem -> unburden.onTakeItem)', () => {
    // a 120 Knocks Off b's Leftovers -> b (Unburden) 60 * 2 = 120 > c 100: b moves before c
    const a = mon('a', 'player', 100);
    const b = mon('b', 'opponent', 40, { ability_id: 'unburden', held_item_id: 'leftovers' });
    const c = mon('c', 'opponent', 80);
    expect(order([a, b, c], { a: ['Knock Off', 'b'], b: ['Tackle', 'a'], c: ['Tackle', 'a'] })).toEqual(['a', 'b', 'c']);
  });

  it('rain set mid-turn speeds up a Swift Swim ally for the rest of the turn (PS swiftswim.onModifySpe)', () => {
    // a 120 sets rain -> b (Swift Swim) 80 * 2 = 160 > c 100
    const a = mon('a', 'player', 100), b = mon('b', 'player', 60, { ability_id: 'swift-swim' }), c = mon('c', 'opponent', 80);
    expect(order([a, b, c], { a: ['Rain Dance', 'a'], b: ['Tackle', 'c'], c: ['Tackle', 'a'] })).toEqual(['a', 'b', 'c']);
  });

  it('priority is read again too: Grassy Glide gets +1 once Grassy Terrain is up (PS getActionSpeed ModifyPriority, grassyglide.onModifyPriority)', () => {
    // a 120 sets Grassy Terrain; b's Grassy Glide (60) is now +1 and moves before c's Tackle (100, +0)
    const a = mon('a', 'player', 100), b = mon('b', 'player', 40), c = mon('c', 'opponent', 80);
    expect(order([a, b, c], { a: ['Grassy Terrain', 'a'], b: ['Grassy Glide', 'c'], c: ['Tackle', 'a'] })).toEqual(['a', 'b', 'c']);
  });

  it('without a change the order stays by Speed', () => {
    const a = mon('a', 'player', 100), b = mon('b', 'opponent', 90), c = mon('c', 'opponent', 80);
    expect(order([a, b, c], { a: ['Tackle', 'b'], b: ['Tackle', 'a'], c: ['Tackle', 'a'] })).toEqual(['a', 'b', 'c']);
  });
});
