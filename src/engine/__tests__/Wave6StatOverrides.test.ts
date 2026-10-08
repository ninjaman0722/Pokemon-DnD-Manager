// Wave 6, stat-calc overrides (PS data/moves.ts foulplay overrideOffensivePokemon, darkestlariat / sacredsword
// ignoreDefensive; sim/battle-actions.ts getDamage). L50, every stat base 100 (120), 200 max HP, max roll, no STAB.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const atk = (name: string, type: string, power: number) => ({ name, type, category: 'physical', power, accuracy: 100 });
const moves: Record<string, any> = {
  'Foul Play': atk('Foul Play', 'dark', 95),
  'Darkest Lariat': atk('Darkest Lariat', 'dark', 85),
  'Sacred Sword': atk('Sacred Sword', 'fighting', 90)
};
const hb = (name: string, power: number, actionId: string) => ({
  ...atk(name, 'dark', power), id: name.toLowerCase(), custom: true, priority: 0, flags: ['protect'],
  triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: actionId, parameters: {} }] }]
});
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const run = (move: string, user: Record<string, any> = {}, target: Record<string, any> = {}) => {
  const a = mon('a', 'player', user), t = mon('t', 'opponent', target);
  const res = resolveTurn([a, t], [a, t], { active_pokemon_ids: ['a', 't'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['t'] } } }, {});
  return 200 - res.updatedCombatants!.find((c: any) => c.id === 't').current_hp;
};
// Target base Attack 150 -> floor(331 * 50 / 100) + 5 = 170
const strong = { base_stats: { ...stats, attack: 150 } };

describe('Foul Play uses the target\'s Attack and stages (PS data/moves.ts foulplay overrideOffensivePokemon: target)', () => {
  it('official: floor(floor(22 * 95 * 170 / 120) / 50) + 2 = 61 (with the user\'s own 120 it would be 43)', () => {
    expect(run('Foul Play', {}, strong)).toBe(61);
  });
  it('official: the target\'s +2 counts: 340 Atk -> floor(floor(22 * 95 * 340 / 120) / 50) + 2 = 120', () => {
    expect(run('Foul Play', {}, { ...strong, stat_stages: { attack: 2 } })).toBe(120);
  });
  it('official: the user\'s own stages don\'t: user +6, target 0 stays 61', () => {
    expect(run('Foul Play', { stat_stages: { attack: 6 } }, strong)).toBe(61);
  });
  it('homebrew: a custom move with use_target_offense (70 BP): floor(floor(22 * 70 * 170 / 120) / 50) + 2 = 45', () => {
    expect(run('Mirror', { moves_details: { Mirror: hb('Mirror', 70, 'use_target_offense') } }, strong)).toBe(45);
  });
});

describe('Darkest Lariat / Sacred Sword ignore the target\'s Defense stages (PS ignoreDefensive: true)', () => {
  it('official: into +2 Def, Darkest Lariat 85 BP still does floor(22 * 85 / 50) + 2 = 39 (not 20)', () => {
    expect(run('Darkest Lariat', {}, { stat_stages: { defense: 2 } })).toBe(39);
  });
  it('official: Sacred Sword into a +6 Def Water type: floor(22 * 90 / 50) + 2 = 41', () => {
    expect(run('Sacred Sword', {}, { types: ['water'], stat_stages: { defense: 6 } })).toBe(41);
  });
  it('homebrew: a custom move with ignore_defense_stages (85 BP) = 39', () => {
    expect(run('Pierce', { moves_details: { Pierce: hb('Pierce', 85, 'ignore_defense_stages') } }, { stat_stages: { defense: 2 } })).toBe(39);
  });
});
