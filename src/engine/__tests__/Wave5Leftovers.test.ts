// Wave 5 leftovers: PARTLY / open MED findings (PS data/*.ts, cited per test). L50, base 100, 200 max HP everywhere.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { AbilityMechanics } from '../data/abilities';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const status = (name: string, extra: Record<string, any> = {}) => ({ name, type: 'normal', category: 'status', power: 0, accuracy: null, ...extra });
const moves: Record<string, any> = {
  Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 },
  Splash: status('Splash')
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const turn = (active: any[], plan: Record<string, [string, string]>, answers: Record<string, any> = {}, session: Record<string, any> = {}) => {
  const queued_actions = Object.fromEntries(Object.entries(plan).map(([id, [moveName, t]]) => [id, { pokemonId: id, type: 'FIGHT', moveName, targetIds: [t] }]));
  const res = resolveTurn(active, active, { active_pokemon_ids: active.map(c => c.id), queued_actions, ...session }, answers);
  return Object.assign((id: string) => res.updatedCombatants!.find((c: any) => c.id === id), { res });
};
void turn;

describe('Wonder Guard lets Struggle through (PS data/abilities.ts wonderguard.onTryHit: move.id === \'struggle\' returns)', () => {
  // Struggle 50 BP, Atk = Def 120, max roll, no crit: int(int(22 * 50) / 50) + 2 = 24 (Struggle is typeless: no STAB)
  const hpLost = (holder: any, move: string) => {
    const get = turn([mon('a', 'player', { moves_details: { ...moves, Struggle: { name: 'Struggle', type: 'normal', category: 'physical', power: 50, accuracy: null } } }), holder],
      { a: [move, 'shed'] }, { [`isCrit_a_with_${move}_on_shed`]: false, [`damageRoll_a_with_${move}_on_shed`]: 100 });
    return 200 - get('shed').current_hp;
  };
  it('official: a neutral Tackle does nothing, Struggle hits', () => {
    expect(hpLost(mon('shed', 'opponent', { ability_id: 'wonder-guard' }), 'Tackle')).toBe(0);
    expect(hpLost(mon('shed', 'opponent', { ability_id: 'wonder-guard' }), 'Struggle')).toBeGreaterThan(0);
  });
  it('homebrew: a copy of the official rules behaves the same', () => {
    const shed = () => mon('shed', 'opponent', { ability_id: 'guard', custom_ability: { id: 'guard', triggers: JSON.parse(JSON.stringify(AbilityMechanics['wonder-guard'])) } });
    expect(hpLost(shed(), 'Tackle')).toBe(0);
    expect(hpLost(shed(), 'Struggle')).toBeGreaterThan(0);
  });
});

describe('Aftermath has no fixed-damage exclusion (PS data/abilities.ts aftermath.onDamagingHit: !target.hp && checkMoveMakesContact)', () => {
  const toss = { name: 'Seismic Toss', type: 'fighting', category: 'physical', power: 0, accuracy: 100, flags: ['contact'] };
  const attackerHp = (holder: any) => {
    const get = turn([mon('a', 'opponent', { moves_details: { ...moves, 'Seismic Toss': toss } }), holder], { a: ['Seismic Toss', 'h'] }, { willHit_a_with_Seismic_Toss_on_h: true });
    return get('a').current_hp;
  };
  it('official: a Seismic Toss KO costs the attacker 1/4 of its max HP (200 -> 150)', () => {
    expect(attackerHp(mon('h', 'player', { ability_id: 'aftermath', current_hp: 5 }))).toBe(150);
  });
  it('homebrew: a copy of the official rules does the same', () => {
    const custom_ability = { id: 'boom', triggers: JSON.parse(JSON.stringify(AbilityMechanics.aftermath)) };
    expect(attackerHp(mon('h', 'player', { ability_id: 'boom', custom_ability, current_hp: 5 }))).toBe(150);
  });
});
