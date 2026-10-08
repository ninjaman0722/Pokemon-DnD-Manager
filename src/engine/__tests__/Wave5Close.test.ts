// Wave 5 close-out: the last open / PARTLY MED findings (PS data/*.ts, cited per test). L50, base 100, 200 max HP everywhere.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const status = (name: string, extra: Record<string, any> = {}) => ({ name, type: 'normal', category: 'status', power: 0, accuracy: null, ...extra });
const moves: Record<string, any> = {
  Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 },
  Splash: status('Splash')
};
const hbMove = (name: string, actions: any[], extra: Record<string, any> = {}) => status(name, {
  id: name.toLowerCase().replace(/ /g, '-'), custom: true, priority: 0, flags: [],
  triggers: [{ event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } }, conditions: [], actions }], ...extra
});
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const turn = (active: any[], plan: Record<string, [string, string]>, answers: Record<string, any> = {}, session: Record<string, any> = {}, all?: any[]) => {
  const queued_actions = Object.fromEntries(Object.entries(plan).map(([id, [moveName, t]]) => [id, { pokemonId: id, type: 'FIGHT', moveName, targetIds: [t] }]));
  const res = resolveTurn(active, all || active, { active_pokemon_ids: active.map(c => c.id), queued_actions, ...session }, answers);
  return Object.assign((id: string) => res.updatedCombatants!.find((c: any) => c.id === id), { res });
};
const has = (c: any, re: RegExp) => (c.status_conditions || []).some((s: any) => re.test(s.type));
void has;

describe('Aqua Ring / Ingrain heal 1/16 at the end of every turn (PS data/moves.ts aquaring / ingrain condition.onResidual heal(baseMaxhp / 16); data/items.ts bigroot.onTryHeal)', () => {
  const healMoves = { ...moves, 'Aqua Ring': status('Aqua Ring', { type: 'water' }), Ingrain: status('Ingrain', { type: 'grass' }) };
  const use = (move: string, extra: Record<string, any> = {}) =>
    turn([mon('a', 'player', { current_hp: 100, moves_details: healMoves, ...extra }), mon('f', 'opponent')], { a: [move, 'a'] });
  it('official: Aqua Ring heals floor(200 / 16) = 12 the same turn', () => {
    const get = use('Aqua Ring');
    expect(has(get('a'), /aqua ring/i)).toBe(true);
    expect(get('a').current_hp).toBe(112);
  });
  it('official: Big Root makes it modify(12, 5324/4096) = 16', () => {
    expect(use('Aqua Ring', { held_item_id: 'big-root' })('a').current_hp).toBe(116);
  });
  it('official: Ingrain heals 12 and keeps the user from switching out', () => {
    const get = use('Ingrain');
    expect(get('a').current_hp).toBe(112);
    const a = get('a');
    const res = resolveTurn([a, mon('f', 'opponent')], [a, mon('f', 'opponent'), mon('x', 'player')], { active_pokemon_ids: ['a', 'f'], queued_actions: { a: { pokemonId: 'a', type: 'SWITCH', newPokemonId: 'x' } } }, {});
    expect(res.logs.some((l: string) => l.includes('switched out'))).toBe(false);
  });
  it('official: Ingrain grounds a Flying type (Earthquake hits it: floor(22 * 100 / 50) + 2 = 46)', () => {
    const quake = { Earthquake: { name: 'Earthquake', type: 'ground', category: 'physical', power: 100, accuracy: 100 } };
    const bird = mon('b', 'player', { types: ['flying'], status_conditions: [{ type: 'Ingrain', is_volatile: true }] });
    const get = turn([bird, mon('d', 'opponent', { moves_details: quake })], { d: ['Earthquake', 'b'] });
    expect(get('b').current_hp).toBe(200 - 46 + 12);
  });
  it('homebrew: a custom move applying Aqua Ring does the same', () => {
    const ring = { Ring: hbMove('Ring', [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Aqua Ring' } }]) };
    expect(turn([mon('a', 'player', { current_hp: 100, moves_details: ring }), mon('f', 'opponent')], { a: ['Ring', 'a'] })('a').current_hp).toBe(112);
  });
});
