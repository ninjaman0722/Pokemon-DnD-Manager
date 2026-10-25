// Battle-mechanics audit fixes (DOCS/ps-audit/2026-10/BATTLE.md G1-G16). L50, base 100 everywhere (stat 120): a Water
// user vs a Normal target, so a neutral non-STAB hit deals floor(22 * BP / 50) + 2 (unanswered damage rolls take 100).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { MoveMechanics } from '../data/MoveMechanics';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const mv = (name: string, type: string, category: string, power: number, accuracy: number | null = 100, extra: Record<string, any> = {}) =>
  ({ name, type, category, power, accuracy, pp: 10, max_pp: 10, ...extra });
const moves: Record<string, any> = {
  Splash: mv('Splash', 'normal', 'status', 0, null), Tackle: mv('Tackle', 'normal', 'physical', 40),
  'Knock Off': mv('Knock Off', 'dark', 'physical', 65), 'Thunder Wave': mv('Thunder Wave', 'electric', 'status', 0, 90),
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: side === 'player' ? ['water'] : ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { ...stats, speed: side === 'player' ? 150 : 100 }, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const turn = (move: string, user: Record<string, any> = {}, foe: Record<string, any> = {}, session: any = {}) => {
  const a = mon('a', 'player', user), f = mon('f', 'opponent', foe);
  const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'], ...session,
    queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['f'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] } } }, {});
  const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
  return { res, a: get('a'), f: get('f'), dealt: 200 - get('f').current_hp, logs: res.logs as string[] };
};

describe('G4: Knock Off 1.5x against a removable item (PS data/moves.ts knockoff.onBasePower)', () => {
  it('official: 65 BP -> modify(65, 1.5) = 97 BP -> 44 vs a Leftovers holder; 30 with no item; the item is knocked off', () => {
    const held = turn('Knock Off', {}, { held_item_id: 'leftovers' });
    expect([held.dealt, held.f.held_item_id || null]).toEqual([44, null]);
    expect(turn('Knock Off').dealt).toBe(30);
  });
  it('official: no boost when the item can\'t be taken (singleEvent TakeItem: a Mega Stone on its own species)', () => {
    expect(turn('Knock Off', {}, { species_id: 'charizard', held_item_id: 'charizardite-x' }).dealt).toBe(30);
  });
  it('official: Sticky Hold blocks the removal but not the boost (it is the ability\'s onTakeItem, not the item\'s)', () => {
    const r = turn('Knock Off', {}, { held_item_id: 'expert-belt', ability_id: 'sticky-hold' });
    expect([r.dealt, r.f.held_item_id]).toEqual([44, 'expert-belt']);
  });
  it('homebrew: a custom move with the same rule (holds a removable item -> 1.5x base power)', () => {
    const Swipe = { ...mv('Swipe', 'dark', 'physical', 65), id: 'swipe', custom: true, priority: 0, flags: ['protect'],
      triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [{ id: 'check_held_item', parameters: { target: 'target', operator: 'Removable Item' } }],
        actions: [{ id: 'multiply_base_power', parameters: { multiplier: 1.5 } }] }] };
    const md = { moves_details: { ...moves, Swipe } };
    expect([turn('Swipe', md, { held_item_id: 'expert-belt' }).dealt, turn('Swipe', md).dealt]).toEqual([44, 30]);
    expect(MoveMechanics['knock-off']).toBeDefined();
  });
});

describe('G3: status moves with ignoreImmunity: false check type immunity (PS data/moves.ts thunderwave, sim/battle-actions.ts hitStepTypeImmunity)', () => {
  const par = (c: any) => c.status_conditions.some((x: any) => /paraly/i.test(x.type));
  it('official: Thunder Wave doesn\'t affect a Ground type, and asks no hit roll (type immunity comes before accuracy)', () => {
    const r = turn('Thunder Wave', {}, { types: ['ground'] });
    expect(par(r.f)).toBe(false);
    expect(r.res.rolls.some((x: any) => x.key.startsWith('willHit_a'))).toBe(false);
    expect(r.logs.some(l => l.includes("doesn't affect f"))).toBe(true);
  });
  it('official: Thunder Wave still paralyzes a Normal type (90% hit roll), and an Electric type stays immune (status_immunities)', () => {
    const r = turn('Thunder Wave');
    expect([par(r.f), r.res.rolls.some((x: any) => x.key.startsWith('willHit_a'))]).toEqual([true, true]);
    expect(par(turn('Thunder Wave', {}, { types: ['electric'] }).f)).toBe(false);
  });
  it('homebrew: a custom Electric status move opts in with ignoreImmunity: false; without it the Ground type is paralyzed', () => {
    const rule = [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'target', status_name: 'paralysis', chance: 100 } }] }];
    const hb = (name: string, extra: Record<string, any>) => ({ ...mv(name, 'electric', 'status', 0, null), id: name.toLowerCase(), custom: true, priority: 0, flags: ['protect'], triggers: rule, ...extra });
    const md = { moves_details: { ...moves, Jolt: hb('Jolt', { ignoreImmunity: false }), Buzz: hb('Buzz', {}) } };
    expect([par(turn('Jolt', md, { types: ['ground'] }).f), par(turn('Buzz', md, { types: ['ground'] }).f)]).toEqual([false, true]);
  });
});
