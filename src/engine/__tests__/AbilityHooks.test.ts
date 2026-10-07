// Wave 5 group 1c: badge-only abilities that needed a small engine hook (PS data/abilities.ts, cited per test).
// L50, base 100 everywhere.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const moves: Record<string, any> = {
  Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 },
  'Double-Edge': { name: 'Double-Edge', type: 'normal', category: 'physical', power: 120, accuracy: 100 }
};
export const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
export const turn = (active: any[], plan: Record<string, [string, string]>, answers: Record<string, any> = {}) => {
  const queued_actions = Object.fromEntries(Object.entries(plan).map(([id, [moveName, t]]) => [id, { pokemonId: id, type: 'FIGHT', moveName, targetIds: [t] }]));
  const res = resolveTurn(active, active, { active_pokemon_ids: active.map(c => c.id), queued_actions }, answers);
  return Object.assign((id: string) => res.updatedCombatants!.find((c: any) => c.id === id), { res });
};
const custom = (actionId: string) => ({ id: 'hb', name: 'Homebrew', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: actionId, parameters: {} }] }] });

describe('Rock Head (rockhead.onDamage: effect.id recoil -> null)', () => {
  // Double-Edge on a Fire type: floor(22 * 120 / 50) + 2 = 54, STAB 81; recoil round(81 * 33 / 100) = 27
  it('takes no recoil; without it the user loses 27', () => {
    expect(turn([mon('a', 'player'), mon('t', 'opponent', { types: ['fire'] })], { a: ['Double-Edge', 't'] })('a').current_hp).toBe(173);
    const get = turn([mon('a', 'player', { ability_id: 'rock-head' }), mon('t', 'opponent', { types: ['fire'] })], { a: ['Double-Edge', 't'] });
    expect(get('a').current_hp).toBe(200);
    expect(get('t').current_hp).toBe(119);
  });

  it('homebrew: recoil_immunity', () => {
    expect(turn([mon('a', 'player', { ability_id: 'hb', custom_ability: custom('recoil_immunity') }), mon('t', 'opponent', { types: ['fire'] })], { a: ['Double-Edge', 't'] })('a').current_hp).toBe(200);
  });
});
