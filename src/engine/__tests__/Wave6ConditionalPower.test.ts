// Wave 6, conditional power (PS data/moves.ts basePowerCallback / onBasePower, cited per test). L50, every stat base
// 100 (120), 200 max HP, max damage roll: damage = floor(22 * BP / 50) + 2 with no STAB (Normal user, neutral target).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const atk = (name: string, type: string, category: string, power: number, extra: Record<string, any> = {}) => ({ name, type, category, power, accuracy: 100, ...extra });
const moves: Record<string, any> = {
  Tackle: atk('Tackle', 'normal', 'physical', 40),
  Splash: atk('Splash', 'normal', 'status', 0, { accuracy: null }),
  Facade: atk('Facade', 'normal', 'physical', 70),
  Hex: atk('Hex', 'ghost', 'special', 65),
  Venoshock: atk('Venoshock', 'poison', 'special', 65),
  Brine: atk('Brine', 'water', 'special', 65),
  Acrobatics: atk('Acrobatics', 'flying', 'physical', 55),
  Payback: atk('Payback', 'dark', 'physical', 50),
  Avalanche: atk('Avalanche', 'ice', 'physical', 60, { priority: -4 }),
  'Collision Course': atk('Collision Course', 'fighting', 'physical', 100),
  'Expanding Force': atk('Expanding Force', 'psychic', 'special', 80),
  Psyblade: atk('Psyblade', 'psychic', 'physical', 80),
  'Rising Voltage': atk('Rising Voltage', 'electric', 'special', 70),
  'Grav Apple': atk('Grav Apple', 'grass', 'physical', 80),
  'Fickle Beam': atk('Fickle Beam', 'dragon', 'special', 80)
};
const hb = (name: string, conditions: any[], multiplier = '2') => ({
  ...atk(name, 'normal', 'physical', 50), id: name.toLowerCase(), custom: true, priority: 0, flags: ['protect'],
  triggers: [{ event: { id: 'passive', parameters: {} }, conditions, actions: [{ id: 'multiply_base_power', parameters: { multiplier } }] }]
});
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
/** HP the target lost to the user's move (the target's own move, if any, aims at the user). */
const duel = (move: string, user: Record<string, any> = {}, target: Record<string, any> = {}, opts: { targetMove?: string; session?: Record<string, any>; answers?: Record<string, any> } = {}) => {
  const a = mon('a', 'player', user), t = mon('t', 'opponent', target);
  const queued_actions: Record<string, any> = { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['t'] } };
  if (opts.targetMove) queued_actions.t = { pokemonId: 't', type: 'FIGHT', moveName: opts.targetMove, targetIds: ['a'] };
  const res = resolveTurn([a, t], [a, t], { active_pokemon_ids: ['a', 't'], queued_actions, ...(opts.session || {}) }, opts.answers || {});
  return (target.current_hp ?? 200) - res.updatedCombatants!.find((c: any) => c.id === 't').current_hp;
};
const st = (type: string) => [{ type }];
const fast = { base_stats: { ...stats, speed: 150 } };

describe('Facade doubles with a status and skips the burn drop (PS data/moves.ts facade.onBasePower; sim/battle-actions.ts modifyDamage brn && id !== facade)', () => {
  it('official: 70 BP = 32; burned: 140 BP and no burn halving = 63', () => {
    const water = { types: ['water'] };
    expect(duel('Facade', water)).toBe(32);
    expect(duel('Facade', { ...water, status_conditions: st('Burned') })).toBe(63);
  });
});

describe('Hex / Venoshock / Brine double against a weakened target (PS data/moves.ts hex.basePowerCallback, venoshock / brine onBasePower)', () => {
  it('official: Hex 65 BP = 30; into a paralysed Water type 130 BP = 59', () => {
    expect(duel('Hex', {}, { types: ['water'] })).toBe(30);
    expect(duel('Hex', {}, { types: ['water'], status_conditions: st('Paralyzed') })).toBe(59);
  });
  it('official: Venoshock into a poisoned target 130 BP = 59 (+ 25 poison at the end of the turn)', () => {
    expect(duel('Venoshock')).toBe(30);
    expect(duel('Venoshock', {}, { status_conditions: st('Poisoned') })).toBe(59 + 25);
  });
  it('official: Brine at exactly half HP 130 BP = 59; at 101/200 65 BP = 30', () => {
    expect(duel('Brine', {}, { current_hp: 100 })).toBe(59);
    expect(duel('Brine', {}, { current_hp: 101 })).toBe(30);
  });
  it('homebrew: a custom move doubling with check_hp_percent', () => {
    const Finish = hb('Finish', [{ id: 'check_hp_percent', parameters: { target: 'target', operator: 'Less Than or Equal To', threshold: 50 } }]);
    // 50 BP x2 = 100, Water user (no STAB): 46
    expect(duel('Finish', { types: ['water'], moves_details: { Finish } }, { current_hp: 100 })).toBe(46);
  });
});

describe('Acrobatics / Payback / Avalanche (PS data/moves.ts acrobatics / payback / avalanche basePowerCallback)', () => {
  it('official: Acrobatics with no item 110 BP = 50; holding one 55 BP = 26', () => {
    expect(duel('Acrobatics')).toBe(50);
    expect(duel('Acrobatics', { held_item_id: 'leftovers' })).toBe(26);
  });
  it('official: Payback after the target moved 100 BP = 46; before it moves 50 BP = 24', () => {
    expect(duel('Payback', {}, fast, { targetMove: 'Splash' })).toBe(46);
    expect(duel('Payback', fast, {}, { targetMove: 'Splash' })).toBe(24);
  });
  it('official: Payback on a target that just switched in stays 50 BP = 24 (PS newlySwitched)', () => {
    expect(duel('Payback', {}, { just_switched_in: true })).toBe(24);
  });
  it('official: Avalanche after the target hit the user 120 BP = 54; after a Splash 60 BP = 28', () => {
    expect(duel('Avalanche', {}, {}, { targetMove: 'Tackle' })).toBe(54);
    expect(duel('Avalanche', {}, {}, { targetMove: 'Splash' })).toBe(28);
  });
  it('homebrew: a custom move gated on check_damaged_by_target', () => {
    const Payback2 = hb('Payback2', [{ id: 'check_damaged_by_target', parameters: { operator: 'Equal To' } }]);
    const slow = { types: ['water'], base_stats: { ...stats, speed: 50 }, moves_details: { ...moves, Payback2 } };
    expect(duel('Payback2', slow, {}, { targetMove: 'Tackle' })).toBe(46);
    expect(duel('Payback2', slow, {}, { targetMove: 'Splash' })).toBe(24);
  });
});

describe('Collision Course / terrain and Gravity moves / Fickle Beam (PS data/moves.ts collisioncourse / expandingforce / psyblade / risingvoltage / gravapple / ficklebeam)', () => {
  it('official: Collision Course super effective: BP modify(100, 5461/4096) = 133, floor(22 * 133 / 50) + 2 = 60, x2 = 120; neutral 100 BP = 46', () => {
    expect(duel('Collision Course')).toBe(120);
    expect(duel('Collision Course', {}, { types: ['water'] })).toBe(46);
  });
  it('official: Psyblade in Electric Terrain 120 BP = 54; no terrain 80 BP = 37', () => {
    expect(duel('Psyblade', {}, {}, { session: { field_effects: { terrain: 'Electric' } } })).toBe(54);
    expect(duel('Psyblade')).toBe(37);
  });
  it('official: Expanding Force in Psychic Terrain chains 1.5 with the terrain 5325/4096: BP 156 = 70', () => {
    expect(duel('Expanding Force', {}, {}, { session: { field_effects: { terrain: 'Psychic' } } })).toBe(70);
  });
  it('official: Rising Voltage in Electric Terrain on a grounded target: 140 x 5325/4096 = 182 BP = 82', () => {
    expect(duel('Rising Voltage', {}, {}, { session: { field_effects: { terrain: 'Electric' } } })).toBe(82);
  });
  it('official: Grav Apple under Gravity 120 BP = 54', () => {
    const gravity = { field_effects: { playerSideConditions: { Gravity: 5 }, opponentSideConditions: { Gravity: 5 } } };
    expect(duel('Grav Apple', {}, {}, { session: gravity })).toBe(54);
  });
  it('official: Fickle Beam asks the table for its 30%: yes 160 BP = 72, no 80 BP = 37', () => {
    expect(duel('Fickle Beam', {}, {}, { answers: { fickleBeam_a: true } })).toBe(72);
    expect(duel('Fickle Beam', {}, {}, { answers: { fickleBeam_a: false } })).toBe(37);
  });
});
