// Wave 6, crash damage (PS data/moves.ts highjumpkick / jumpkick / axekick / supercellslam hasCrashDamage onMoveFail,
// steelbeam mindBlownRecoil + onMoveFail; sim/battle-actions.ts useMoveInner MoveFail, applyRecoilDamage). 200 max HP.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const moves: Record<string, any> = {
  'High Jump Kick': { name: 'High Jump Kick', type: 'fighting', category: 'physical', power: 130, accuracy: 90 },
  'Steel Beam': { name: 'Steel Beam', type: 'steel', category: 'special', power: 140, accuracy: 95 },
  Dive2: { name: 'Dive2', id: 'dive2', custom: true, priority: 0, flags: ['protect'], type: 'normal', category: 'physical', power: 100, accuracy: 90,
    triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'crash_damage', parameters: { fraction: '1/4' } }] }] }
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const use = (move: string, hit: boolean, user: Record<string, any> = {}, target: Record<string, any> = {}) => {
  const a = mon('a', 'player', user), t = mon('t', 'opponent', target);
  const key = `willHit_a_with_${move.replace(/ /g, '_')}_on_t`;
  const res = resolveTurn([a, t], [a, t], { active_pokemon_ids: ['a', 't'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['t'] } } }, { [key]: hit });
  const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
  return { user: 200 - get('a').current_hp, target: 200 - get('t').current_hp };
};

describe('High Jump Kick crashes for half max HP when it hits no one (PS highjumpkick.onMoveFail: damage(baseMaxhp / 2))', () => {
  it('official: a miss costs 100 of 200', () => {
    expect(use('High Jump Kick', false).user).toBe(100);
  });
  it('official: a hit costs nothing', () => {
    const r = use('High Jump Kick', true, {}, { types: ['water'] });
    expect(r.user).toBe(0);
    expect(r.target).toBeGreaterThan(0);
  });
  it('official: a Ghost type is immune, so it crashes', () => {
    expect(use('High Jump Kick', true, {}, { types: ['ghost'] }).user).toBe(100);
  });
  it('official: Magic Guard prevents the crash', () => {
    expect(use('High Jump Kick', false, { ability_id: 'magic-guard' }).user).toBe(0);
  });
  it('homebrew: crash_damage with 1/4 costs 50 on a miss', () => {
    expect(use('Dive2', false).user).toBe(50);
  });
});

describe('Struggle loses a quarter of max HP (PS struggle struggleRecoil: directDamage(round(baseMaxhp / 4)))', () => {
  const st = { Struggle: { name: 'Struggle', type: 'normal', category: 'physical', power: 50, accuracy: null } };
  it('official: 50 of 200, even with Magic Guard or Rock Head', () => {
    expect(use('Struggle', true, { moves_details: st }).user).toBe(50);
    expect(use('Struggle', true, { moves_details: st, ability_id: 'magic-guard' }).user).toBe(50);
    expect(use('Struggle', true, { moves_details: st, ability_id: 'rock-head' }).user).toBe(50);
  });
  it('homebrew: a custom move with the same on_after_move direct deal_damage', () => {
    const Flail2 = { name: 'Flail2', id: 'flail2', custom: true, priority: 0, flags: ['protect'], type: 'normal', category: 'physical', power: 50, accuracy: null,
      triggers: [{ event: { id: 'on_after_move', parameters: {} }, conditions: [], actions: [{ id: 'deal_damage', parameters: { target: 'self', damage_type: 'direct', amount: '1/4' } }] }] };
    expect(use('Flail2', true, { moves_details: { Flail2 }, ability_id: 'magic-guard' }).user).toBe(50);
  });
});

describe('Steel Beam costs half max HP hit or miss (PS steelbeam mindBlownRecoil / onMoveFail)', () => {
  it('official: on a hit the user loses 100 and the target takes damage', () => {
    const r = use('Steel Beam', true);
    expect(r.user).toBe(100);
    expect(r.target).toBeGreaterThan(0);
  });
  it('official: on a miss the user still loses 100', () => {
    expect(use('Steel Beam', false).user).toBe(100);
  });
});
