// Wave 5 closing MED findings (PS data/*.ts, cited per test). L50, base 100, 200 max HP everywhere.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { getPassiveStatMultiplier } from '../CombatantProperties';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const status = (name: string, extra: Record<string, any> = {}) => ({ name, type: 'normal', category: 'status', power: 0, accuracy: null, ...extra });
const moves: Record<string, any> = {
  Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 },
  Swift: { name: 'Swift', type: 'normal', category: 'special', power: 60, accuracy: null },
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
const stage = (c: any, re: RegExp) => Object.entries(c.stat_stages || {}).find(([k]) => re.test(k))?.[1] ?? 0;
const has = (c: any, re: RegExp) => (c.status_conditions || []).some((s: any) => re.test(s.type));
void stage; void has; void turn;

describe('Plus / Minus (PS data/abilities.ts minus.onModifySpA / plus.onModifySpA: an ally with Plus or Minus)', () => {
  const spa = (holder: any, others: any[]) => getPassiveStatMultiplier(holder, { battleEngine: { combatants: [holder, ...others] } }, 'special-attack');
  it('1.5x Sp. Atk only while another ally has Plus or Minus; never Attack', () => {
    const a = mon('a', 'player', { ability_id: 'minus' });
    expect(spa(a, [mon('b', 'player', { ability_id: 'plus' })])).toBe(1.5);
    expect(spa(a, [mon('b', 'player', { ability_id: 'minus' })])).toBe(1.5);
    expect(spa(a, [mon('t', 'opponent', { ability_id: 'plus' })])).toBe(1);
    expect(spa(a, [])).toBe(1);
    expect(getPassiveStatMultiplier(a, { battleEngine: { combatants: [a, mon('b', 'player', { ability_id: 'plus' })] } }, 'attack')).toBe(1);
    expect(spa(mon('p', 'player', { ability_id: 'plus' }), [mon('b', 'player', { ability_id: 'minus', current_hp: 0 })])).toBe(1);
  });
  it('homebrew: an ability keyed on other_allies having a listed ability does the same', () => {
    const custom_ability = { id: 'duet', triggers: [{ event: { id: 'passive' }, conditions: [{ id: 'check_ability', parameters: { target: 'other_allies', operator: 'Equal To', value: 'duet,plus' } }], actions: [{ id: 'multiply_stat', parameters: { target: 'self', stat: 'Sp. Atk', multiplier: 1.5 } }] }] };
    const a = mon('a', 'player', { ability_id: 'duet', custom_ability });
    expect(spa(a, [mon('b', 'player', { ability_id: 'plus' })])).toBe(1.5);
    expect(spa(a, [])).toBe(1);
  });
});
