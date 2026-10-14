// Wave 7 LOW findings, part 4 (DOCS/ps-audit, grouped by root cause). Same setup as Wave7Lows.test.ts: L50, base 100
// everywhere (120); a Water user (Speed 150) vs a Normal target: damage = floor(22 * BP / 50) + 2 (unanswered rolls
// take the max).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const mv = (name: string, type: string, category: string, power: number, accuracy: number | null = 100) => ({ name, type, category, power, accuracy, pp: 10 });
const moves: Record<string, any> = {
  Splash: mv('Splash', 'normal', 'status', 0, null), Tackle: mv('Tackle', 'normal', 'physical', 40),
  'Triple Kick': mv('Triple Kick', 'fighting', 'physical', 10, 90)
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: side === 'player' ? ['water'] : ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { ...stats, speed: side === 'player' ? 150 : 100 }, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const selfMoves = ['Splash'];
const turn = (move: string, user: Record<string, any> = {}, foe: Record<string, any> = {}, session: any = {}, answers: any = {}) => {
  const a = mon('a', 'player', user), f = mon('f', 'opponent', foe);
  const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'], ...session,
    queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: [selfMoves.includes(move) ? 'a' : 'f'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] } } }, answers);
  const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
  return { res, a: get('a'), f: get('f'), logs: res.logs as string[] };
};
const rollKeys = (res: any): string[] => (res.rolls || []).map((r: any) => r.key);
const hitRolls = (res: any) => rollKeys(res).filter(k => k.startsWith('willHit_'));

describe('Loaded Dice / Skill Link drop multiaccuracy (PS data/items.ts loadeddice.onModifyMove, abilities.ts skilllink.onModifyMove: delete move.multiaccuracy)', () => {
  it('official: Triple Kick rolls accuracy for each hit; with Loaded Dice or Skill Link only once', () => {
    expect(hitRolls(turn('Triple Kick').res)).toHaveLength(3);
    expect(hitRolls(turn('Triple Kick', { held_item_id: 'loaded-dice' }).res)).toHaveLength(1);
    expect(hitRolls(turn('Triple Kick', { ability_id: 'skill-link' }).res)).toHaveLength(1);
  });
  it('homebrew: a custom item with multi_hit_min drops it too (homebrew could already)', () => {
    const custom_held_item = { name: 'Weighted Die', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'multi_hit_min', parameters: { min_hits: 4 } }] }] };
    expect(hitRolls(turn('Triple Kick', { held_item_id: 'weighted-die', custom_held_item }).res)).toHaveLength(1);
  });
});

describe('Trapping abilities: only Shadow Tag exempts its own holder (PS data/abilities.ts shadowtag / arenatrap / magnetpull onFoeTrapPokemon)', () => {
  /** a (player) tries to switch out for b; f is the foe */
  const switchOut = (aExtra: Record<string, any>, fExtra: Record<string, any>) => {
    const a = mon('a', 'player', aExtra), b = mon('b', 'player'), f = mon('f', 'opponent', fExtra);
    const res = resolveTurn([a, f], [a, b, f], { active_pokemon_ids: ['a', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'SWITCH', newPokemonId: 'b' }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] } } }, {});
    return res.sessionUpdates.active_pokemon_ids.includes('a');
  };
  it('official: an Arena Trap or Magnet Pull holder is trapped by a foe\'s Arena Trap / Magnet Pull; a Shadow Tag holder escapes Shadow Tag only', () => {
    expect(switchOut({ ability_id: 'arena-trap' }, { ability_id: 'arena-trap' })).toBe(true);
    expect(switchOut({ ability_id: 'magnet-pull', types: ['steel'] }, { ability_id: 'magnet-pull' })).toBe(true);
    expect(switchOut({ ability_id: 'shadow-tag' }, { ability_id: 'arena-trap' })).toBe(true);
    expect(switchOut({ ability_id: 'shadow-tag' }, { ability_id: 'shadow-tag' })).toBe(false);
    expect(switchOut({ ability_id: 'arena-trap' }, { ability_id: 'shadow-tag' })).toBe(true);
    expect(switchOut({}, {})).toBe(false);
  });
  it('homebrew: a custom trap_opponents holder is trapped by a foe with the same custom ability', () => {
    const custom_ability = { name: 'Snare', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'trap_opponents', parameters: {} }] }] };
    expect(switchOut({ custom_ability, ability_id: 'snare' }, { custom_ability, ability_id: 'snare' })).toBe(true);
  });
});
