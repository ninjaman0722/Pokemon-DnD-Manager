// Wave 6: Beat Up (PS data/moves.ts beatup: onModifyMove move.allies = the user and every ally that hasn't fainted and
// has no status, multihit = their number; basePowerCallback 5 + floor(species base Atk / 10) per striker). L50, user
// base Attack 100 (120), target Defense 120, Water types (Dark: no STAB, neutral): damage = floor(22 * BP / 50) + 2.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const moves: Record<string, any> = {
  'Beat Up': { name: 'Beat Up', type: 'dark', category: 'physical', power: 0, accuracy: 100 },
  Splash: { name: 'Splash', type: 'normal', category: 'status', power: 0, accuracy: null }
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['water'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const bench = [
  mon('x', 'player', { base_stats: { ...stats, attack: 130 } }),
  mon('y', 'player', { base_stats: { ...stats, attack: 80 }, current_hp: 0 }),
  mon('z', 'player', { base_stats: { ...stats, attack: 50 }, status_conditions: [{ type: 'Poisoned' }] })
];
const run = (move: string, user: Record<string, any> = {}) => {
  const a = mon('a', 'player', user), t = mon('t', 'opponent');
  const res = resolveTurn([a, t], [a, t, ...bench], {
    active_pokemon_ids: ['a', 't'],
    queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['t'] }, t: { pokemonId: 't', type: 'FIGHT', moveName: 'Splash', targetIds: ['t'] } }
  }, {});
  return { damage: 200 - res.updatedCombatants!.find((c: any) => c.id === 't').current_hp, res };
};

describe('Beat Up: one hit per healthy party member, each from its base Attack', () => {
  it('official: the user (15 BP = 8) and the healthy ally (base 130: 18 BP = 9); the fainted and poisoned ones sit out', () => {
    const { damage } = run('Beat Up');
    expect(damage).toBe(8 + 9);
  });
  it('homebrew: a custom move hitting once per striker with its own power formula', () => {
    const GangUp = { name: 'Gang Up', type: 'dark', category: 'physical', power: 1, accuracy: 100, id: 'gang-up', custom: true, priority: 0, flags: ['protect'],
      triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'move_override', parameters: { hits: '[user.party_strikers]', base_power: 'floor([user.striker_attack] / 5)' } }] }] };
    expect(run('Gang Up', { moves_details: { ...moves, 'Gang Up': GangUp } }).damage).toBe(10 + 13);
  });
});
