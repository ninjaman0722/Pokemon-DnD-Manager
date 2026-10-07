// Wave 5 (1b): badge-only weather / stat abilities as data rules (PS data/abilities.ts). max HP 200, L50, stats 120.
// Weather residual (PS onWeather, residual order 1): heal / damage = trunc(200 / 16) = 12, trunc(200 / 8) = 25.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { calculateBaseRawDamage, getEffectiveStat } from '../DamageCalculator';
import { AbilityMechanics } from '../data/abilities';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const ember = { name: 'Ember', type: 'fire', category: 'special', power: 40, accuracy: 100 };
const spore = { name: 'Spore', type: 'grass', category: 'status', power: 0, accuracy: 100 };
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['bug'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: { Ember: ember, Spore: spore }, ...extra
});
const turn = (active: any[], weather?: string, queued: Record<string, [string, string]> = {}) => {
  const queued_actions = Object.fromEntries(Object.entries(queued).map(([id, [moveName, t]]) => [id, { pokemonId: id, type: 'FIGHT', moveName, targetIds: [t] }]));
  const session: any = { field_effects: weather ? { weather, weather_turns: 5 } : {}, active_pokemon_ids: active.map(c => c.id), queued_actions };
  const res = resolveTurn(active, active, session, {});
  return (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
};
const hurt = (c: any) => ({ ...c, current_hp: 100 });

describe('weather abilities (PS onWeather / onImmunity)', () => {
  it('Ice Body heals 1/16 in hail and snow and takes no hail damage; a plain Pokémon takes 1/16 (icebody)', () => {
    const get = turn([hurt(mon('a', 'player', { ability_id: 'ice-body' })), mon('b', 'opponent')], 'Hail');
    expect(get('a').current_hp).toBe(112);
    expect(get('b').current_hp).toBe(188);
    expect(turn([hurt(mon('a', 'player', { ability_id: 'ice-body' })), mon('b', 'opponent')], 'Snow')('a').current_hp).toBe(112);
  });

  it('Rain Dish heals 1/16 in rain (raindish)', () => {
    expect(turn([hurt(mon('a', 'player', { ability_id: 'rain-dish' })), mon('b', 'opponent')], 'Rain')('a').current_hp).toBe(112);
    expect(turn([hurt(mon('a', 'player', { ability_id: 'rain-dish' })), mon('b', 'opponent')])('a').current_hp).toBe(100);
  });

  it('Solar Power loses 1/8 in sun (solarpower.onWeather)', () => {
    expect(turn([mon('a', 'player', { ability_id: 'solar-power' }), mon('b', 'opponent')], 'Sunshine')('a').current_hp).toBe(175);
  });

  it('Overcoat, Sand Veil, Sand Rush, Sand Force and Safety Goggles take no sandstorm damage; Overcoat, Snow Cloak and the Goggles no hail damage', () => {
    for (const extra of [{ ability_id: 'overcoat' }, { ability_id: 'sand-veil' }, { ability_id: 'sand-rush' }, { ability_id: 'sand-force' }, { held_item_id: 'safety-goggles' }]) {
      expect(turn([mon('a', 'player', extra), mon('b', 'opponent')], 'Sandstorm')('a').current_hp).toBe(200);
    }
    for (const extra of [{ ability_id: 'overcoat' }, { ability_id: 'snow-cloak' }, { held_item_id: 'safety-goggles' }]) {
      expect(turn([mon('a', 'player', extra), mon('b', 'opponent')], 'Hail')('a').current_hp).toBe(200);
    }
    expect(turn([mon('a', 'player'), mon('b', 'opponent')], 'Sandstorm')('a').current_hp).toBe(188);
  });

  it('Overcoat blocks powder moves (overcoat.onTryHit move.flags.powder)', () => {
    const get = turn([mon('a', 'player'), mon('b', 'opponent', { ability_id: 'overcoat' })], undefined, { a: ['Spore', 'b'] });
    expect(get('b').status_conditions).toEqual([]);
  });

  // BP modify(40, 5325/4096) = trunc(215047 / 4096) = 52: int(int(22 * 52) / 50) + 2 = 24 (19 without)
  it('Sand Force: Rock / Ground / Steel moves x5325/4096 in sandstorm (sandforce.onBasePower)', () => {
    const a = mon('a', 'player', { ability_id: 'sand-force' });
    const d = mon('d', 'opponent');
    const rock = { name: 'Rock Throw', type: 'rock', category: 'physical', power: 40 };
    const dmg = (move: any, weather: string) => calculateBaseRawDamage(a, d, move, 1, 1, weather, false, { battleEngine: { weather, combatants: [a, d] } });
    expect(dmg(rock, 'Sandstorm')).toBe(24);
    expect(dmg({ ...rock, type: 'steel' }, 'Sandstorm')).toBe(24);
    expect(dmg(rock, 'Clear')).toBe(19);
    expect(dmg({ ...rock, type: 'normal' }, 'Sandstorm')).toBe(19);
  });
});

describe('stat abilities', () => {
  it('Slow Start halves Attack and Speed for its first 5 turns on the field (slowstart counter 5)', () => {
    const r = (tof: number) => mon('regigigas', 'player', { ability_id: 'slow-start', turns_on_field: tof });
    expect([getEffectiveStat(r(0), 'attack'), getEffectiveStat(r(4), 'speed'), getEffectiveStat(r(5), 'attack')]).toEqual([60, 60, 120]);
  });

  it('Steam Engine: +6 Speed when hit by Water or Fire; Thermal Exchange: +1 Attack when hit by Fire (onDamagingHit)', () => {
    const se = turn([mon('a', 'player'), mon('b', 'opponent', { ability_id: 'steam-engine' })], undefined, { a: ['Ember', 'b'] })('b');
    expect(se.stat_stages.speed).toBe(6);
    const te = turn([mon('a', 'player'), mon('b', 'opponent', { ability_id: 'thermal-exchange' })], undefined, { a: ['Ember', 'b'] })('b');
    expect(te.stat_stages.attack).toBe(1);
  });

  it('homebrew: copies of the Ice Body and Slow Start rules behave the same', () => {
    const custom = (id: string) => ({ ability_id: 'homebrew', custom_ability: { id: 'homebrew', name: 'Homebrew', triggers: AbilityMechanics[id] } });
    expect(turn([hurt(mon('a', 'player', custom('ice-body'))), mon('b', 'opponent')], 'Hail')('a').current_hp).toBe(112);
    expect(getEffectiveStat(mon('a', 'player', { ...custom('slow-start'), turns_on_field: 0 }), 'attack')).toBe(60);
  });
});
