// Wave 6 lock-in moves: Outrage / Thrash / Petal Dance / Raging Fury (PS data/conditions.ts lockedmove) and Rollout /
// Ice Ball with Defense Curl (PS data/moves.ts rollout / iceball / defensecurl). L50, base 100 everywhere (120), Water
// types: no STAB, neutral, damage = floor(22 * BP / 50) + 2.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const phys = (name: string, type: string, power: number, accuracy = 100) => ({ name, type, category: 'physical', power, accuracy });
const moves: Record<string, any> = {
  Outrage: phys('Outrage', 'dragon', 120),
  Thrash: phys('Thrash', 'normal', 120),
  Rollout: phys('Rollout', 'rock', 30, 90),
  'Defense Curl': { name: 'Defense Curl', type: 'normal', category: 'status', power: 0, accuracy: null },
  Splash: { name: 'Splash', type: 'normal', category: 'status', power: 0, accuracy: null }
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['water'], current_hp: 300, max_hp: 300, ability_id: 'none',
  base_stats: { ...stats, speed: side === 'player' ? 150 : 100 }, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
/** One turn: `a` uses `move` on `t` (t Splashes); returns the updated pair and the damage t took. */
const turn = (a: any, t: any, move: string, answers: Record<string, any> = {}) => {
  const res = resolveTurn([a, t], [a, t], {
    active_pokemon_ids: ['a', 't'],
    queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: [move === 'Defense Curl' ? 'a' : 't'] }, t: { pokemonId: 't', type: 'FIGHT', moveName: 'Splash', targetIds: ['t'] } }
  }, answers);
  const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
  return { a: get('a'), t: get('t'), damage: t.current_hp - get('t').current_hp, logs: res.logs as string[], rolls: res.rolls };
};
const has = (c: any, re: RegExp) => (c.status_conditions || []).some((s: any) => re.test(s.type));

describe('Outrage locks the user in for 2-3 turns, then confuses it (PS data/conditions.ts lockedmove)', () => {
  it('official: the DM rolls the length; turn 2 is forced (no PP) and ends in confusion', () => {
    const t1 = turn(mon('a', 'player'), mon('t', 'opponent'), 'Outrage', { lockTurns_a: 2 });
    expect(t1.damage).toBe(54);
    expect(t1.rolls.some((r: any) => r.key === 'lockTurns_a')).toBe(true);
    expect(has(t1.a, /locked move/i)).toBe(true);
    const pp = t1.a.moves_details.Outrage.pp;
    const t2 = turn(t1.a, t1.t, 'Splash');
    expect(t2.logs.some(l => l.includes('locked into Outrage'))).toBe(true);
    expect(t2.damage).toBe(54);
    expect(t2.a.moves_details.Outrage.pp).toBe(pp);
    expect(has(t2.a, /locked move/i)).toBe(false);
    expect(has(t2.a, /confus/i)).toBe(true);
  });
  it('official: a 3-turn run is still locked after turn 2; a miss ends it early without confusion', () => {
    const t1 = turn(mon('a', 'player'), mon('t', 'opponent'), 'Thrash', { lockTurns_a: 3 });
    const t2 = turn(t1.a, t1.t, 'Thrash');
    expect(has(t2.a, /locked move/i)).toBe(true);
    expect(has(t2.a, /confus/i)).toBe(false);
    const missed = turn(t1.a, t1.t, 'Thrash', { willHit_a_with_Thrash_on_t: false });
    expect(has(missed.a, /locked move/i)).toBe(false);
    expect(has(missed.a, /confus/i)).toBe(false);
  });
  it('homebrew: a custom rampage move with lock_move', () => {
    const Frenzy = { ...phys('Frenzy', 'normal', 120), id: 'frenzy', custom: true, priority: 0, flags: ['protect', 'contact'],
      triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'lock_move', parameters: { min_turns: 2, max_turns: 2, confuse_after: true } }] }] };
    const md = { moves_details: { ...moves, Frenzy } };
    const t1 = turn(mon('a', 'player', md), mon('t', 'opponent'), 'Frenzy');
    const t2 = turn(t1.a, t1.t, 'Splash');
    expect(t2.damage).toBe(54);
    expect(has(t2.a, /confus/i)).toBe(true);
  });
});

describe('Rollout doubles each hit in a row, x2 after Defense Curl (PS data/moves.ts rollout.basePowerCallback, defensecurl volatile)', () => {
  it('official: 30 BP = 15, then 60 BP = 28 (locked, the queued move is ignored); a miss ends the run', () => {
    const t1 = turn(mon('a', 'player'), mon('t', 'opponent'), 'Rollout');
    expect(t1.damage).toBe(15);
    const t2 = turn(t1.a, t1.t, 'Splash');
    expect(t2.damage).toBe(28);
    const t3 = turn(t2.a, t2.t, 'Rollout', { willHit_a_with_Rollout_on_t: false });
    expect(has(t3.a, /locked move/i)).toBe(false);
  });
  it('official: Defense Curl raises Defense and leaves its volatile; Rollout after it is 60 BP = 28, then 120 BP = 54', () => {
    const curl = turn(mon('a', 'player'), mon('t', 'opponent'), 'Defense Curl');
    expect(curl.a.stat_stages.defense).toBe(1);
    expect(has(curl.a, /defense curl/i)).toBe(true);
    const r1 = turn(curl.a, curl.t, 'Rollout');
    expect(r1.damage).toBe(28);
    expect(turn(r1.a, r1.t, 'Rollout').damage).toBe(54);
  });
  it('official: the run ends after the fifth hit', () => {
    let s = turn(mon('a', 'player', { current_hp: 999, max_hp: 999 }), mon('t', 'opponent', { current_hp: 999, max_hp: 999 }), 'Rollout');
    for (let i = 0; i < 4; i++) s = turn(s.a, s.t, 'Rollout');
    expect(has(s.a, /locked move/i)).toBe(false);
  });
  it('homebrew: a custom snowball move reading [user.lock_hits]', () => {
    const Snowball = { ...phys('Snowball', 'normal', 30), id: 'snowball', custom: true, priority: 0, flags: ['protect'],
      triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'lock_move', parameters: { min_turns: 3, max_turns: 3 } }] },
        { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'move_override', parameters: { base_power: '[move.base_power] * (1 + [user.lock_hits])' } }] }] };
    const t1 = turn(mon('a', 'player', { moves_details: { ...moves, Snowball } }), mon('t', 'opponent'), 'Snowball');
    expect(turn(t1.a, t1.t, 'Splash').damage).toBe(28); // 60 BP
  });
});
