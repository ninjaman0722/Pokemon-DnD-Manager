// The last Gen 9 moves the PS audit left without a handler (DOCS/ps-audit/moves.md Part 3): Ally Switch, Uproar and
// Revival Blessing. L50, base 100 everywhere (stat 120); players are Water, foes Normal. Tackle (40 BP) from a Normal
// foe: floor(22 * 40 / 50) + 2 = 19, STAB psModify(19, 1.5) = 28. Uproar (90 BP, special) from a Water user on a
// Normal foe: floor(22 * 90 / 50) + 2 = 41 (unanswered damage rolls take the max).
import { describe, it, expect, afterEach } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { StatusMechanics } from '../data/statuses';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const mv = (name: string, type: string, category: string, power: number, accuracy: number | null = 100, pp = 10) => ({ name, type, category, power, accuracy, pp });
const moves: Record<string, any> = {
  Splash: mv('Splash', 'normal', 'status', 0, null), Tackle: mv('Tackle', 'normal', 'physical', 40),
  'Ally Switch': mv('Ally Switch', 'psychic', 'status', 0, null, 15), Uproar: mv('Uproar', 'normal', 'special', 90),
  Spore: mv('Spore', 'grass', 'status', 0), Roar: mv('Roar', 'normal', 'status', 0, null), Rest: mv('Rest', 'psychic', 'status', 0, null),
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
const asleep = { status_conditions: [{ type: 'Asleep', turns_left: 3 }] };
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

describe('Uproar (PS data/moves.ts uproar)', () => {
  afterEach(() => { delete StatusMechanics['din']; });
  it('official: wakes the sleeping foe (onTryHit cureStatus) and starts the Uproar volatile for 3 turns (self volatileStatus, duration 3)', () => {
    const a = mon('a', 'player'), f = mon('f', 'opponent', asleep);
    const { get, logs } = run([a, f], { a: fight('a', 'Uproar', 'f'), f: fight('f', 'Splash', 'f') });
    expect(types(get('f'))).toEqual([]);
    expect(get('f').current_hp).toBe(159);
    // duration 3, one end of turn gone
    expect(get('a').status_conditions).toEqual([expect.objectContaining({ type: 'Uproar', move: 'Uproar', turns_left: 2 })]);
    expect(logs.some(l => /uproar/i.test(l))).toBe(true);
  });
  it('official: the user is locked into it (onLockMove) without spending PP, and it ends after its third turn', () => {
    const locked = { status_conditions: [{ type: 'Uproar', is_volatile: true, move: 'Uproar', turns_left: 1 }] };
    const a = mon('a', 'player', locked), f = mon('f', 'opponent');
    const { get, logs } = run([a, f], { a: fight('a', 'Splash', 'a'), f: fight('f', 'Splash', 'f') });
    expect(get('f').current_hp).toBe(159);
    expect(get('a').moves_details.Uproar.pp).toBe(10);
    expect(types(get('a'))).toEqual([]);
    expect(logs.some(l => /calmed down/.test(l))).toBe(true);
  });
  it('official: while it lasts nobody falls asleep: Spore, Rest (no heal) and Yawn\'s sleep all fail (condition.onAnySetStatus slp -> null)', () => {
    const roaring = { status_conditions: [{ type: 'Uproar', is_volatile: true, move: 'Uproar', turns_left: 2 }] };
    // a (faster) is locked into Uproar; f tries Spore on a, then Rest at 100/200 HP
    const spore = run([mon('a', 'player', roaring), mon('f', 'opponent')], { a: fight('a', 'Splash', 'a'), f: fight('f', 'Spore', 'a') });
    expect(types(spore.get('a'))).toEqual(['Uproar']);
    const rest = run([mon('a', 'player', roaring), mon('f', 'opponent', { current_hp: 100 })], { a: fight('a', 'Splash', 'a'), f: fight('f', 'Rest', 'f') });
    expect(types(rest.get('f'))).toEqual([]);
    expect(rest.get('f').current_hp).toBe(100 - 41);
    // Yawn's sleep at its end (yawn.condition.onEnd trySetStatus) fails too
    const yawned = run([mon('a', 'player', roaring), mon('f', 'opponent', { status_conditions: [{ type: 'Yawn', is_volatile: true, turns_left: 1 }] })],
      { a: fight('a', 'Splash', 'a'), f: fight('f', 'Splash', 'f') });
    expect(types(yawned.get('f'))).toEqual([]);
    // without the uproar the same Spore puts it to sleep
    expect(types(run([mon('a', 'player'), mon('f', 'opponent')], { a: fight('a', 'Splash', 'a'), f: fight('f', 'Spore', 'a') }).get('a'))).toEqual(['Asleep']);
  });
  it('official: it ends early when the user leaves the field (a volatile), so sleep works again', () => {
    const roaring = { status_conditions: [{ type: 'Uproar', is_volatile: true, move: 'Uproar', turns_left: 2 }] };
    // PS uproar.condition onLockMove: a hard lock traps (sim/pokemon.ts getMoveRequestData), so a queued switch
    // becomes the Uproar (41 to f); f's Roar then drags a out and c comes in
    const a = mon('a', 'player', roaring), c = mon('c', 'player'), f = mon('f', 'opponent');
    const t1 = run([a, f], { a: { pokemonId: 'a', type: 'SWITCH', newPokemonId: 'c' }, f: fight('f', 'Roar', 'a') }, [c], { forcedSwitch_a: 'c' });
    expect(t1.get('f').current_hp).toBe(200 - 41);
    expect(t1.res.sessionUpdates.active_pokemon_ids).toEqual(['c', 'f']);
    const c1 = t1.get('c'), f1 = t1.get('f');
    const t2 = run([c1, f1], { c: fight('c', 'Splash', 'c'), f: fight('f', 'Spore', 'c') }, [t1.get('a')]);
    expect(types(t2.get('c'))).toEqual(['Asleep']);
  });
  it('homebrew: a custom status with block_status_field + locks_move, and a custom move waking everyone on use', () => {
    StatusMechanics['din'] = [passive('block_status_field', { status: 'sleep' }), passive('locks_move')] as any;
    const Racket = hb('Racket', 'normal', 'special', 90, [
      { event: { id: 'on_try_hit', parameters: {} }, conditions: [], actions: [{ id: 'cure_status', parameters: { target: 'everyone', status_name: 'sleep' } }] },
      { event: { id: 'on_after_move', parameters: {} }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Din', duration: 2 } }] }
    ], { accuracy: 100 });
    const md = { moves_details: { ...moves, Racket } };
    const first = run([mon('a', 'player', md), mon('f', 'opponent', asleep)], { a: fight('a', 'Racket', 'f'), f: fight('f', 'Splash', 'f') });
    expect(types(first.get('f'))).toEqual([]);
    const din = first.get('a').status_conditions.find((s: any) => s.type === 'Din');
    expect(din).toMatchObject({ turns_left: 1 });
    // next turn: locked into Racket, and f's Spore fails
    const second = run([mon('a', 'player', { ...md, status_conditions: [{ ...din, move: 'Racket' }] }), mon('f', 'opponent')],
      { a: fight('a', 'Splash', 'a'), f: fight('f', 'Spore', 'a') });
    expect(second.get('f').current_hp).toBe(159);
    expect(types(second.get('a'))).toEqual([]);
    expect(second.get('a').status_conditions.some((s: any) => s.type === 'Asleep')).toBe(false);
  });
});

describe('Revival Blessing (PS data/moves.ts revivalblessing; sim/battle.ts runAction revivalblessing)', () => {
  const fainted = (id: string, extra: Record<string, any> = {}) => mon(id, 'player', { current_hp: 0, ...extra });
  it('official: the trainer picks a fainted party member, which comes back at half its max HP with no status (sethp(maxhp / 2))', () => {
    const a = mon('a', 'player'), f = mon('f', 'opponent');
    const c = fainted('c'), d = fainted('d', { max_hp: 201, status_conditions: [{ type: 'Burned' }] });
    const ask = run([a, f], { a: fight('a', 'Revival Blessing', 'a'), f: fight('f', 'Splash', 'f') }, [c, d]);
    expect(ask.res.rolls).toEqual(expect.arrayContaining([expect.objectContaining({ key: 'revive_a', choices: [{ value: 'c', label: 'C' }, { value: 'd', label: 'D' }] })]));
    const { res, logs } = run([a, f], { a: fight('a', 'Revival Blessing', 'a'), f: fight('f', 'Splash', 'f') }, [c, d], { revive_a: 'd' });
    expect(res.hpUpdates.d).toBe(100);
    expect(res.statusUpdates.d).toEqual([]);
    expect(res.hpUpdates.c).toBeUndefined();
    expect(logs.some(l => /d was revived/.test(l))).toBe(true);
  });
  it('official: fails when no party member has fainted (onTryHit)', () => {
    const { res, logs } = run([mon('a', 'player'), mon('f', 'opponent')], { a: fight('a', 'Revival Blessing', 'a'), f: fight('f', 'Splash', 'f') }, [mon('c', 'player'), fainted('x', { side: 'opponent' })]);
    expect(logs).toContain('❌ But it failed!');
    expect(res.rolls.map((r: any) => r.key)).not.toContain('revive_a');
  });
  it('official: an ally that fainted in its active slot comes straight back into it (instaswitch), so no replacement is asked for', () => {
    const a = mon('a', 'player', { base_stats: { ...stats, speed: 50 } }), b = mon('b', 'player', { current_hp: 10, ability_id: 'intimidate' });
    const f = mon('f', 'opponent'), g = mon('g', 'opponent');
    const { res, get } = run([a, b, f, g], { a: fight('a', 'Revival Blessing', 'a'), b: fight('b', 'Splash', 'b'), f: fight('f', 'Tackle', 'b'), g: fight('g', 'Splash', 'g') });
    expect(res.hpUpdates.b).toBe(100);
    expect(res.sessionUpdates.active_pokemon_ids).toEqual(['a', 'b', 'f', 'g']);
    expect(res.sessionUpdates.replacement_queue).toBeUndefined();
    expect(res.sessionUpdates.phase).toBe('ACTION_SELECTION');
    // it switched back in at once (PS instaswitch -> runSwitch): its Intimidate hits both foes
    expect([get('f').stat_stages.attack, get('g').stat_stages.attack]).toEqual([-1, -1]);
  });
  it('homebrew: revive_party_member on a custom move, at its own share of max HP', () => {
    const Rekindle = hb('Rekindle', 'fire', 'status', 0, [passive('revive_party_member', { hp_percent: 25 })]);
    const { res } = run([mon('a', 'player', { moves_details: { ...moves, Rekindle } }), mon('f', 'opponent')],
      { a: fight('a', 'Rekindle', 'a'), f: fight('f', 'Splash', 'f') }, [fainted('c')]);
    expect(res.hpUpdates.c).toBe(50);
  });
});
