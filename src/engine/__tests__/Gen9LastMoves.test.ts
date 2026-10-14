// The last Gen 9 moves the PS audit left without a handler (DOCS/ps-audit/moves.md Part 3): Ally Switch, Uproar and
// Revival Blessing. L50, base 100 everywhere (stat 120); players are Water, foes Normal. Tackle (40 BP) from a Normal
// foe: floor(22 * 40 / 50) + 2 = 19, STAB psModify(19, 1.5) = 28. Uproar (90 BP, special) from a Water user on a
// Normal foe: floor(22 * 90 / 50) + 2 = 41 (unanswered damage rolls take the max).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const mv = (name: string, type: string, category: string, power: number, accuracy: number | null = 100, pp = 10) => ({ name, type, category, power, accuracy, pp });
const moves: Record<string, any> = {
  Splash: mv('Splash', 'normal', 'status', 0, null), Tackle: mv('Tackle', 'normal', 'physical', 40),
  'Ally Switch': mv('Ally Switch', 'psychic', 'status', 0, null, 15), Uproar: mv('Uproar', 'normal', 'special', 90),
  Spore: mv('Spore', 'grass', 'status', 0), Rest: mv('Rest', 'psychic', 'status', 0, null),
  'Revival Blessing': mv('Revival Blessing', 'normal', 'status', 0, null, 1)
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: side === 'player' ? ['water'] : ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { ...stats, speed: side === 'player' ? 150 : 100 }, stat_stages: {}, status_conditions: [], turns_on_field: 1,
  moves_details: JSON.parse(JSON.stringify(moves)), ...extra
});
const fight = (id: string, moveName: string, target: string) => ({ pokemonId: id, type: 'FIGHT', moveName, targetIds: [target] });
/** One turn: `active` on the field (in slot order), `bench` behind them, `actions` by Pokémon id. */
const run = (active: any[], actions: Record<string, any>, bench: any[] = [], answers: Record<string, any> = {}, session: any = {}) => {
  const res = resolveTurn(active, [...active, ...bench], { active_pokemon_ids: active.map(c => c.id), ...session, queued_actions: actions }, answers);
  const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id) || [...active, ...bench].find(c => c.id === id);
  return { res, get, logs: res.logs as string[] };
};
const types = (c: any) => (c.status_conditions || []).map((s: any) => s.type);
const hb = (name: string, type: string, category: string, power: number, rules: any[], extra: Record<string, any> = {}) =>
  ({ ...mv(name, type, category, power, null), id: name.toLowerCase(), custom: true, priority: 0, flags: [], triggers: rules, ...extra });
const passive = (id: string, parameters: Record<string, any> = {}) => ({ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id, parameters }] });

describe('Ally Switch (PS data/moves.ts allyswitch)', () => {
  const doubles = (aExtra: Record<string, any> = {}, answers: Record<string, any> = {}, aMove = 'Ally Switch') => {
    const a = mon('a', 'player', aExtra), b = mon('b', 'player'), f = mon('f', 'opponent'), g = mon('g', 'opponent');
    return run([a, b, f, g], { a: fight('a', aMove, 'a'), b: fight('b', 'Splash', 'b'), f: fight('f', 'Tackle', 'a'), g: fight('g', 'Splash', 'g') }, [], answers);
  };
  it('official: +2 priority, swaps slots with the ally (swapPosition), so the foe\'s Tackle aimed at its slot hits the ally', () => {
    const { res, get, logs } = doubles();
    expect(res.sessionUpdates.active_pokemon_ids).toEqual(['b', 'a', 'f', 'g']);
    expect([get('a').current_hp, get('b').current_hp]).toEqual([200, 172]);
    expect(logs.some(l => /switched places/.test(l))).toBe(true);
    // the allyswitch volatile starts its counter (condition.onStart counter = 3, duration 2)
    expect(get('a').status_conditions).toEqual([expect.objectContaining({ type: 'Ally Switch', counter: 3 })]);
  });
  it('official: fails without an ally to swap with (onHit: not doubles / no ally in the new position)', () => {
    const a = mon('a', 'player'), f = mon('f', 'opponent');
    const { res, logs } = run([a, f], { a: fight('a', 'Ally Switch', 'a'), f: fight('f', 'Splash', 'f') });
    expect(res.sessionUpdates.active_pokemon_ids).toEqual(['a', 'f']);
    expect(logs).toContain('❌ But it failed!');
  });
  it('official: used again the next turn it works only on a 1-in-counter roll (condition.onRestart randomChance(1, counter); counter x3, max 729)', () => {
    const again = { status_conditions: [{ type: 'Ally Switch', is_volatile: true, counter: 3, turns_left: 1 }] };
    const first = doubles(again);
    expect(first.res.rolls).toEqual(expect.arrayContaining([expect.objectContaining({ key: 'allyswitch_a', chance: 100 / 3 })]));
    // unanswered = fails: no swap, the counter goes (delete pokemon.volatiles['allyswitch'])
    expect(first.res.sessionUpdates.active_pokemon_ids).toEqual(['a', 'b', 'f', 'g']);
    expect(first.get('a').status_conditions).toEqual([]);
    const lucky = doubles(again, { allyswitch_a: true });
    expect(lucky.res.sessionUpdates.active_pokemon_ids).toEqual(['b', 'a', 'f', 'g']);
    expect(lucky.get('a').status_conditions).toEqual([expect.objectContaining({ type: 'Ally Switch', counter: 9 })]);
  });
  it('homebrew: swap_with_ally plus its own stall_counter status on a custom move', () => {
    const Shuffle = hb('Shuffle', 'normal', 'status', 0, [passive('swap_with_ally'), passive('stall_counter', { counter_status: 'Shuffling' })], { priority: 2 });
    const user = { moves_details: { ...moves, Shuffle } };
    const { res, get } = doubles(user, {}, 'Shuffle');
    expect(res.sessionUpdates.active_pokemon_ids).toEqual(['b', 'a', 'f', 'g']);
    expect([get('a').current_hp, get('b').current_hp]).toEqual([200, 172]);
    expect(get('a').status_conditions).toEqual([expect.objectContaining({ type: 'Shuffling', counter: 3, turns_left: 1 })]);
    const again = doubles({ ...user, status_conditions: [{ type: 'Shuffling', is_volatile: true, counter: 3, turns_left: 1 }] }, {}, 'Shuffle');
    expect(again.res.rolls.map((r: any) => r.key)).toContain('shuffling_a');
    expect(again.res.sessionUpdates.active_pokemon_ids).toEqual(['a', 'b', 'f', 'g']);
  });
});
