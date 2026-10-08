// Wave 6: Last Respects, Lash Out, Retaliate (PS data/moves.ts basePowerCallback / onBasePower) and the weight changers
// (PS sim/pokemon.ts getWeight runEvent('ModifyWeight'): data/abilities.ts heavymetal / lightmetal, data/items.ts
// floatstone, data/moves.ts autotomize). L50, base 100 everywhere (120), Water user and target: no STAB, neutral,
// so damage = floor(22 * BP / 50) + 2.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const atk = (name: string, type: string, power: number) => ({ name, type, category: 'physical', power, accuracy: 100 });
const moves: Record<string, any> = {
  'Last Respects': atk('Last Respects', 'ghost', 50),
  'Lash Out': atk('Lash Out', 'dark', 75),
  Retaliate: atk('Retaliate', 'normal', 70),
  'Low Kick': atk('Low Kick', 'fighting', 0),
  Leer: { name: 'Leer', type: 'normal', category: 'status', power: 0, accuracy: 100 },
  Splash: { name: 'Splash', type: 'normal', category: 'status', power: 0, accuracy: null },
  Autotomize: { name: 'Autotomize', type: 'steel', category: 'status', power: 0, accuracy: null }
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['water'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const run = (move: string, user: Record<string, any> = {}, target: Record<string, any> = {}, opts: { foeMove?: string; bench?: any[]; session?: Record<string, any> } = {}) => {
  const a = mon('a', 'player', user), t = mon('t', 'opponent', target);
  const res = resolveTurn([a, t], [a, t, ...(opts.bench || [])], {
    active_pokemon_ids: ['a', 't'], ...opts.session,
    queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['t'] }, t: { pokemonId: 't', type: 'FIGHT', moveName: opts.foeMove || 'Splash', targetIds: ['a'] } }
  }, {});
  return { damage: 200 - res.updatedCombatants!.find((c: any) => c.id === 't').current_hp, res, a: res.updatedCombatants!.find((c: any) => c.id === 'a') };
};
const hb = (name: string, actions: any[], extra: Record<string, any> = {}) => ({ ...atk(name, 'ghost', 1), id: name.toLowerCase(), custom: true, priority: 0, flags: ['protect'],
  triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions }], ...extra });

describe('Last Respects: 50 + 50 per fainted ally (PS data/moves.ts lastrespects.basePowerCallback, side.totalFainted)', () => {
  it('official: none fainted 50 BP = 24; two fainted on the bench 150 BP = 68', () => {
    expect(run('Last Respects').damage).toBe(24);
    const fainted = [mon('x', 'player', { current_hp: 0 }), mon('y', 'player', { current_hp: 0 }), mon('z', 'opponent', { current_hp: 0 })];
    expect(run('Last Respects', {}, {}, { bench: fainted }).damage).toBe(68);
  });
  it('homebrew: a custom move reading [user.side_fainted]', () => {
    const Wail = hb('Wail', [{ id: 'move_override', parameters: { base_power: '25 + 25 * [user.side_fainted]' } }]);
    expect(run('Wail', { moves_details: { ...moves, Wail } }, {}, { bench: [mon('x', 'player', { current_hp: 0 })] }).damage).toBe(24); // 50 BP
  });
});

describe('Lash Out doubles after the user\'s stats were lowered this turn (PS data/moves.ts lashout.onBasePower statsLoweredThisTurn)', () => {
  it('official: 75 BP = 35; after a faster foe\'s Leer (Defense -1) 150 BP = 68', () => {
    expect(run('Lash Out').damage).toBe(35);
    expect(run('Lash Out', {}, { base_stats: { ...stats, speed: 150 } }, { foeMove: 'Leer' }).damage).toBe(68);
  });
  it('official: the flag ends with the turn', () => {
    expect(run('Lash Out', {}, { base_stats: { ...stats, speed: 150 } }, { foeMove: 'Leer' }).a.stats_lowered_this_turn).toBeUndefined();
  });
  it('homebrew: a custom move gated on stats_lowered_this_turn', () => {
    const Spite = hb('Spite Bite', [{ id: 'multiply_base_power', parameters: { multiplier: 2 } }]);
    Spite.triggers[0].conditions = [{ id: 'check_combatant_field', parameters: { target: 'self', field: 'stats_lowered_this_turn', operator: 'True' } }] as any;
    Spite.power = 75; Spite.type = 'dark';
    expect(run('Spite Bite', { moves_details: { ...moves, 'Spite Bite': Spite } }, { base_stats: { ...stats, speed: 150 } }, { foeMove: 'Leer' }).damage).toBe(68);
  });
});

describe('Retaliate doubles if an ally fainted last turn (PS data/moves.ts retaliate.onBasePower side.faintedLastTurn)', () => {
  it('official: 70 BP = 32; the turn after an ally fainted 140 BP = 63', () => {
    expect(run('Retaliate').damage).toBe(32);
    expect(run('Retaliate', {}, {}, { session: { field_effects: { fainted_last_turn: ['player'] } } }).damage).toBe(63);
    expect(run('Retaliate', {}, {}, { session: { field_effects: { fainted_last_turn: ['opponent'] } } }).damage).toBe(32);
  });
  it('official: a faint this turn marks the side for the next turn', () => {
    const { res } = run('Retaliate', {}, { current_hp: 10 });
    expect(res.sessionUpdates.field_effects.fainted_last_turn).toEqual(['opponent']);
  });
});

describe('Weight changers (PS sim/pokemon.ts getWeight: ModifyWeight, at least 0.1 kg)', () => {
  it('official: Low Kick on 100 kg = 100 BP = 46; Heavy Metal 200 kg = 120 BP = 54; Light Metal / Float Stone 50 kg = 80 BP = 37', () => {
    expect(run('Low Kick', {}, { weight: 100 }).damage).toBe(46);
    expect(run('Low Kick', {}, { weight: 100, ability_id: 'heavy-metal' }).damage).toBe(54);
    expect(run('Low Kick', {}, { weight: 100, ability_id: 'light-metal' }).damage).toBe(37);
    expect(run('Low Kick', {}, { weight: 100, held_item_id: 'float-stone' }).damage).toBe(37);
  });
  it('official: Autotomize makes the user 100 kg lighter (min 0.1 kg) and +2 Speed, until it switches out', () => {
    const { a } = run('Autotomize', { weight: 150 });
    expect(a.weight).toBe(50);
    expect(a.original_weight).toBe(150);
    expect(a.stat_stages.speed).toBe(2);
    expect(run('Autotomize', { weight: 60 }).a.weight).toBe(0.1);
  });
  it('homebrew: a custom ability with a weight multiplier (x3: 30 kg -> 90 kg = 80 BP = 37)', () => {
    const custom_ability = { triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'modify_weight', parameters: { multiplier: 3 } }] }] };
    expect(run('Low Kick', {}, { weight: 30, custom_ability }).damage).toBe(37);
  });
});
