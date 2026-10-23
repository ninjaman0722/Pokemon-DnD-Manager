// Wave 6: moves whose power depends on what happened this turn or the turns before (PS data/moves.ts echoedvoice,
// fusionbolt / fusionflare, round, firepledge / waterpledge / grasspledge). L50, base 100 everywhere (120): neutral,
// no STAB, damage = floor(22 * BP / 50) + 2 (the unanswered damage roll is 100).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const special = (name: string, type: string, power: number) => ({ name, type, category: 'special', power, accuracy: 100 });
const moves: Record<string, any> = {
  'Echoed Voice': special('Echoed Voice', 'normal', 40),
  'Fusion Flare': special('Fusion Flare', 'fire', 100),
  'Fusion Bolt': { name: 'Fusion Bolt', type: 'electric', category: 'physical', power: 100, accuracy: 100 },
  Round: special('Round', 'normal', 60),
  'Fire Pledge': special('Fire Pledge', 'fire', 80),
  'Grass Pledge': special('Grass Pledge', 'grass', 80),
  'Water Pledge': special('Water Pledge', 'water', 80),
  Splash: { name: 'Splash', type: 'normal', category: 'status', power: 0, accuracy: null }
};
const mon = (id: string, side: string, speed: number, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['water'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { ...stats, speed }, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
/** a (fast) and b (slow) on the player side, f (Normal type) on the other; each plan entry is [move, target]. */
const turn = (plan: Record<string, [string, string]>, opts: { speeds?: Record<string, number>; extra?: Record<string, any>; session?: any } = {}) => {
  const sp = { a: 150, b: 50, f: 100, ...opts.speeds };
  const active = [mon('a', 'player', sp.a, opts.extra?.a), mon('b', 'player', sp.b, opts.extra?.b), mon('f', 'opponent', sp.f, { types: ['normal'], ...opts.extra?.f })];
  const queued_actions = Object.fromEntries(Object.entries(plan).map(([id, [moveName, t]]) => [id, { pokemonId: id, type: 'FIGHT', moveName, targetIds: [t] }]));
  const res = resolveTurn(active, active, { active_pokemon_ids: ['a', 'b', 'f'], queued_actions, ...opts.session }, {});
  return { res, lost: (id: string) => 200 - res.updatedCombatants!.find((c: any) => c.id === id).current_hp };
};
const hb = (name: string, type: string, power: number, rules: any[]) => ({ ...special(name, type, power), id: name.toLowerCase(), custom: true, priority: 0, flags: ['protect'], triggers: rules });
const passive = (conditions: any[], actions: any[]) => ({ event: { id: 'passive', parameters: {} }, conditions, actions });

describe('Echoed Voice: x1..x5 for each turn in a row it is used (PS data/moves.ts echoedvoice, pseudoWeather duration 2)', () => {
  it('official: 40 BP = 19, then 80 BP = 37 the next turn, and the counter lapses after a turn without it', () => {
    const t1 = turn({ a: ['Echoed Voice', 'f'] });
    expect(t1.lost('f')).toBe(19);
    const field = t1.res.sessionUpdates.field_effects;
    expect(field.counters.echoed_voice).toEqual({ value: 1, fresh: false });
    const t2 = turn({ a: ['Echoed Voice', 'f'] }, { session: { field_effects: field } });
    expect(t2.lost('f')).toBe(37);
    const t3 = turn({ a: ['Splash', 'a'] }, { session: { field_effects: t2.res.sessionUpdates.field_effects } });
    expect(t3.res.sessionUpdates.field_effects.counters.echoed_voice).toBeUndefined();
  });
  it('official: two users in one turn share one step (onFieldRestart only once per turn); it caps at x5', () => {
    const both = turn({ a: ['Echoed Voice', 'f'], b: ['Echoed Voice', 'f'] }, { session: { field_effects: { counters: { echoed_voice: { value: 2, fresh: false } } } } });
    expect(both.lost('f')).toBe(54 * 2); // 120 BP each
    expect(turn({ a: ['Echoed Voice', 'f'] }, { session: { field_effects: { counters: { echoed_voice: { value: 5, fresh: false } } } } }).lost('f')).toBe(90); // 200 BP
  });
  it('homebrew: a custom move with its own field counter', () => {
    const Chant = hb('Chant', 'normal', 20, [
      passive([], [{ id: 'field_counter', parameters: { name: 'chant', max: 3 } }]),
      passive([], [{ id: 'move_override', parameters: { base_power: '[move.base_power] * max(1, [field.chant])' } }])
    ]);
    const extra = { a: { moves_details: { ...moves, Chant } } };
    expect(turn({ a: ['Chant', 'f'] }, { extra, session: { field_effects: { counters: { chant: { value: 1, fresh: false } } } } }).lost('f')).toBe(19); // 40 BP
  });
});

describe('Fusion Bolt / Fusion Flare double right after the other (PS data/moves.ts fusionbolt.onBasePower lastSuccessfulMoveThisTurn)', () => {
  it('official: Bolt alone 100 BP = 46; after an ally\'s Flare this turn 200 BP = 90', () => {
    expect(turn({ a: ['Splash', 'a'], b: ['Fusion Bolt', 'f'] }).lost('f')).toBe(46);
    expect(turn({ a: ['Fusion Flare', 'f'], b: ['Fusion Bolt', 'f'] }, { speeds: { f: 10 } }).lost('f')).toBe(46 + 90);
  });
  it('official: a move in between breaks it (only the last successful move counts)', () => {
    expect(turn({ a: ['Fusion Flare', 'f'], f: ['Splash', 'f'], b: ['Fusion Bolt', 'f'] }).lost('f')).toBe(46 + 46);
  });
  it('homebrew: a custom move doubled after a named move', () => {
    const Spark = hb('Spark Chain', 'electric', 100, [passive([{ id: 'check_turn_move', parameters: { move: ['fusion-flare'], which: 'Last Successful', operator: 'Equal To' } }], [{ id: 'multiply_base_power', parameters: { multiplier: 2 } }])]);
    expect(turn({ a: ['Fusion Flare', 'f'], b: ['Spark Chain', 'f'] }, { speeds: { f: 10 }, extra: { b: { moves_details: { ...moves, 'Spark Chain': Spark } } } }).lost('f')).toBe(46 + 90);
  });
});

describe('Round calls the next Round forward and that one doubles (PS data/moves.ts round.onTry prioritizeAction, basePowerCallback)', () => {
  it('official: the slow ally\'s Round moves ahead of the foe and is 120 BP (28 + 54)', () => {
    const { res, lost } = turn({ a: ['Round', 'f'], f: ['Splash', 'f'], b: ['Round', 'f'] });
    expect(lost('f')).toBe(28 + 54);
    const logs: string[] = res.logs;
    expect(logs.findIndex(l => l.includes('b used Round'))).toBeLessThan(logs.findIndex(l => l.includes('f used Splash')));
  });
  it('homebrew: a custom move that calls itself forward and doubles', () => {
    const Chorus = hb('Chorus', 'normal', 60, [
      passive([], [{ id: 'call_forward', parameters: { move: ['Chorus'] } }]),
      passive([{ id: 'check_turn_move', parameters: { move: ['chorus'], which: 'Any Earlier', operator: 'Equal To' } }], [{ id: 'move_override', parameters: { base_power: '[move.base_power] * 2' } }])
    ]);
    const md = { moves_details: { ...moves, Chorus } };
    expect(turn({ a: ['Chorus', 'f'], f: ['Splash', 'f'], b: ['Chorus', 'f'] }, { extra: { a: md, b: md } }).lost('f')).toBe(28 + 54);
  });
});

describe('Pledges combine (PS data/moves.ts firepledge / waterpledge / grasspledge onPrepareHit, basePowerCallback 150, forceSTAB, side conditions)', () => {
  it('official: Fire + Grass = one 150 BP Fire move with STAB (102) and a sea of fire on the foes\' side (1/8 = 25 at the end of the turn)', () => {
    const { res, lost } = turn({ a: ['Fire Pledge', 'f'], b: ['Grass Pledge', 'f'] });
    expect(lost('f')).toBe(102 + 25);
    expect(res.logs.some((l: string) => l.includes('a is waiting'))).toBe(true);
    expect(res.sessionUpdates.field_effects.opponentSideConditions['Fire Pledge']).toBe(3);
  });
  it('official: Fire + Water = Water, rainbow on the user\'s side; Water + Grass = Grass, swamp quarters the foes\' Speed', () => {
    const rainbow = turn({ a: ['Fire Pledge', 'f'], b: ['Water Pledge', 'f'] });
    expect(rainbow.lost('f')).toBe(102);
    expect(rainbow.res.sessionUpdates.field_effects.playerSideConditions['Water Pledge']).toBe(3);
    const swamp = turn({ a: ['Water Pledge', 'f'], b: ['Grass Pledge', 'f'] });
    expect(swamp.lost('f')).toBe(102);
    expect(swamp.res.sessionUpdates.field_effects.opponentSideConditions['Grass Pledge']).toBe(3);
  });
  it('official: the rainbow doubles the side\'s secondary chances (Headbutt flinch 30% -> 60%)', () => {
    const Headbutt = { name: 'Headbutt', type: 'normal', category: 'physical', power: 70, accuracy: 100 };
    const rainbow = { field_effects: { playerSideConditions: { 'Water Pledge': 3 } } };
    const { res } = turn({ a: ['Headbutt', 'f'] }, { extra: { a: { moves_details: { ...moves, Headbutt } } }, session: rainbow });
    expect(res.rolls.find((r: any) => /flinch/i.test(r.label))?.chance).toBe(60);
  });
  it('official: alone a Pledge is 80 BP (37), nothing is set', () => {
    const { res, lost } = turn({ a: ['Fire Pledge', 'f'] });
    expect(lost('f')).toBe(37);
    expect(res.sessionUpdates.field_effects.opponentSideConditions).toBeUndefined();
  });
  it('homebrew: a custom pair of combo moves', () => {
    const combo = [{ id: 'check_combatant_field', parameters: { target: 'self', field: 'combo_source', operator: 'Equal To', value: 'spark' } }];
    const Spark = hb('Spark', 'electric', 40, [passive([], [{ id: 'combo_move', parameters: { partners: ['Storm'] } }])]);
    const Storm = hb('Storm', 'electric', 40, [passive(combo, [{ id: 'move_override', parameters: { base_power: '150' } }, { id: 'force_stab', parameters: {} }])]);
    const md = { moves_details: { ...moves, Spark, Storm } };
    expect(turn({ a: ['Spark', 'f'], b: ['Storm', 'f'] }, { extra: { a: md, b: md } }).lost('f')).toBe(102);
  });
});
