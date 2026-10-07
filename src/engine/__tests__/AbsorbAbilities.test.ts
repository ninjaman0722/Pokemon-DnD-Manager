// Wave 2 (f): absorb abilities give their PS boost (data/abilities.ts onTryHit: this.boost(...); return null), Lightning
// Rod / Storm Drain draw single-target moves (onAnyRedirectTarget), Flash Fire's 1.5x (flashfire condition
// onModifyAtk / onModifySpA). L50, every base stat 100 -> stats 120 (floor(231 * 50 / 100) + 5).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { calculateBaseRawDamage } from '../DamageCalculator';
import { revertCombatantState } from '../turn/TurnShared';

const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['bug'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: {}, status_conditions: [], moves_details: {}, ...extra
});
const MOVES: Record<string, any> = {
  Thunderbolt: { name: 'Thunderbolt', type: 'electric', category: 'special', power: 90, accuracy: 100 },
  'Giga Drain': { name: 'Giga Drain', type: 'grass', category: 'special', power: 75, accuracy: 100 },
  'Water Gun': { name: 'Water Gun', type: 'water', category: 'special', power: 40, accuracy: 100 },
  Ember: { name: 'Ember', type: 'fire', category: 'special', power: 40, accuracy: 100 },
  Gust: { name: 'Gust', type: 'flying', category: 'special', power: 40, accuracy: 100 },
  'Ice Beam': { name: 'Ice Beam', type: 'ice', category: 'special', power: 90, accuracy: 100 },
  Tailwind: { name: 'Tailwind', type: 'flying', category: 'status', power: 0, accuracy: null }
};
const attacker = (id: string, side: string, move: string, extra: Record<string, any> = {}) =>
  mon(id, side, { moves_details: { [move]: MOVES[move] }, ...extra });
/** One turn: `user` uses `move` on `target`; every chance roll takes its default (hit, no crit, max damage). */
const turn = (combatants: any[], user: string, move: string, target: string) => {
  const session: any = { queued_actions: { [user]: { pokemonId: user, type: 'FIGHT', moveName: move, targetIds: [target] } }, active_pokemon_ids: combatants.map(c => c.id), field_effects: {} };
  const res = resolveTurn(combatants, combatants, session, {});
  return { res, get: (id: string) => res.updatedCombatants!.find((c: any) => c.id === id) };
};

describe('absorb boosts (PS data/abilities.ts onTryHit)', () => {
  for (const [ability, move, stat, stages] of [
    ['motor-drive', 'Thunderbolt', 'speed', 1],
    ['sap-sipper', 'Giga Drain', 'attack', 1],
    ['storm-drain', 'Water Gun', 'special-attack', 1],
    ['lightning-rod', 'Thunderbolt', 'special-attack', 1],
    ['well-baked-body', 'Ember', 'defense', 2]
  ] as const) {
    it(`${ability}: ${move} does nothing and raises ${stat} by ${stages}`, () => {
      const { get } = turn([attacker('foe', 'player', move), mon('holder', 'opponent', { ability_id: ability })], 'foe', move, 'holder');
      expect(get('holder').current_hp).toBe(200);
      expect(get('holder').stat_stages[stat]).toBe(stages);
    });
  }

  it('Motor Drive at +6 Speed still absorbs, the boost just fails (motordrive: if (!this.boost) add -immune; return null)', () => {
    const { get } = turn([attacker('foe', 'player', 'Thunderbolt'), mon('holder', 'opponent', { ability_id: 'motor-drive', stat_stages: { speed: 6 } })], 'foe', 'Thunderbolt', 'holder');
    expect(get('holder').current_hp).toBe(200);
    expect(get('holder').stat_stages.speed).toBe(6);
  });

  it('Wind Rider absorbs a wind move for +1 Attack, but not its own Tailwind (windrider onTryHit: target !== source && flags.wind; the +1 is onSideConditionStart)', () => {
    const { get } = turn([attacker('foe', 'player', 'Gust'), mon('holder', 'opponent', { ability_id: 'wind-rider' })], 'foe', 'Gust', 'holder');
    expect(get('holder').current_hp).toBe(200);
    expect(get('holder').stat_stages.attack).toBe(1);
    const own = turn([attacker('holder', 'opponent', 'Tailwind', { ability_id: 'wind-rider' }), mon('foe', 'player')], 'holder', 'Tailwind', 'holder');
    expect(own.get('holder').stat_stages.attack).toBe(1); // onSideConditionStart only, not +2
  });

  it('Lightning Rod draws a single-target Electric move off its partner (lightningrod onAnyRedirectTarget)', () => {
    const { res, get } = turn([attacker('foe', 'player', 'Thunderbolt'), mon('partner', 'opponent'), mon('rod', 'opponent', { ability_id: 'lightning-rod' })], 'foe', 'Thunderbolt', 'partner');
    expect(get('partner').current_hp).toBe(200);
    expect(get('rod').current_hp).toBe(200);
    expect(get('rod').stat_stages['special-attack']).toBe(1);
    expect(res.logs.some((l: string) => l.includes('drew in the move'))).toBe(true);
  });

  it('Storm Drain doesn\'t draw an Electric move (stormdrain: move.type !== "Water" -> return)', () => {
    const { get } = turn([attacker('foe', 'player', 'Thunderbolt'), mon('partner', 'opponent'), mon('drain', 'opponent', { ability_id: 'storm-drain' })], 'foe', 'Thunderbolt', 'partner');
    expect(get('partner').current_hp).toBeLessThan(200);
    expect(get('drain').current_hp).toBe(200);
  });

  it('Flash Fire: absorbs Fire, then its own Fire moves get 1.5x until it switches out (flashfire condition onModifySpA)', () => {
    const { get } = turn([attacker('foe', 'player', 'Ember'), mon('holder', 'opponent', { ability_id: 'flash-fire' })], 'foe', 'Ember', 'holder');
    const holder = get('holder');
    expect(holder.current_hp).toBe(200);
    expect(holder.powered_up_by_fire).toBe(true);
    const target = mon('t', 'player');
    const ember = { name: 'Ember', type: 'fire', category: 'special', base_power: 40 };
    const state = { battleEngine: { combatants: [holder, target] } };
    // SpA modify(120, 1.5) = 180: int(int(22 * 40 * 180 / 120) / 50) + 2 = int(1320 / 50) + 2 = 28 (19 without)
    expect(calculateBaseRawDamage(holder, target, ember, 1, 1, 'clear', false, state)).toBe(28);
    revertCombatantState(holder);
    expect(calculateBaseRawDamage(holder, target, ember, 1, 1, 'clear', false, state)).toBe(19);
  });
});

describe('homebrew absorbs take the same path', () => {
  it('a homebrew Ice absorb that raises Defense by 1', () => {
    const custom = mon('holder', 'opponent', { ability_id: 'frost-sink', custom_ability: { name: 'Frost Sink', triggers: [{
      event: { id: 'passive', parameters: {} }, conditions: [],
      actions: [{ id: 'absorb_damage', parameters: { type: 'Ice', effect: 'Nullify Only', boost_stat: 'Defense', boost_stages: 1 } }]
    }] } });
    const { get } = turn([attacker('foe', 'player', 'Ice Beam'), custom], 'foe', 'Ice Beam', 'holder');
    expect(get('holder').current_hp).toBe(200);
    expect(get('holder').stat_stages.defense).toBe(1);
  });

  it('a homebrew Water "Power Up Offense" gives its Water moves 1.5x, like Flash Fire', () => {
    const custom = mon('holder', 'opponent', { ability_id: 'tide', custom_ability: { name: 'Tide', triggers: [{
      event: { id: 'passive', parameters: {} }, conditions: [],
      actions: [{ id: 'absorb_damage', parameters: { type: 'Water', effect: 'Power Up Offense' } }]
    }] } });
    const { get } = turn([attacker('foe', 'player', 'Water Gun'), custom], 'foe', 'Water Gun', 'holder');
    const holder = get('holder');
    const state = { battleEngine: { combatants: [holder] } };
    expect(calculateBaseRawDamage(holder, mon('t', 'player'), { name: 'Water Gun', type: 'water', category: 'special', base_power: 40 }, 1, 1, 'clear', false, state)).toBe(28);
  });
});
