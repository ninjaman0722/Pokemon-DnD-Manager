// Wave 3 (b): sleep is a counter set when it starts (PS data/conditions.ts slp: startTime = random(2, 5), time-- before
// each move, wake at 0; Early Bird counts twice; Rest sets time 3; Sleep Talk / Snore are sleepUsable).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { launchResetUpdates } from '../battleSetup';

const stats = (speed: number) => ({ hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed });
const move = (name: string, extra: Record<string, any> = {}) => ({ name, type: 'normal', category: 'physical', power: 40, accuracy: 100, ...extra });
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats(100), stat_stages: {}, status_conditions: [], turns_on_field: 1,
  moves_details: {
    Tackle: move('Tackle'), Spore: move('Spore', { type: 'grass', category: 'status', power: 0 }),
    Rest: move('Rest', { type: 'psychic', category: 'status', power: 0 }), Snore: move('Snore', { category: 'special', power: 50 })
  },
  ...extra
});
const fight = (id: string, moveName: string, target: string) => ({ [id]: { pokemonId: id, type: 'FIGHT', moveName, targetIds: [target] } });

/** Turns in a row like the DM page: the combatants carry over. */
const battle = (combatants: any[]) => {
  let current = combatants;
  const turn = (queued: Record<string, any>, answers: Record<string, any> = {}) => {
    const session = { queued_actions: queued, active_pokemon_ids: current.map(c => c.id), field_effects: {} };
    const res = resolveTurn(current, current, session, answers);
    current = res.updatedCombatants!;
    return res;
  };
  return { turn, get: (id: string) => current.find(c => c.id === id) };
};
const sleepOf = (c: any) => c.status_conditions.find((s: any) => s.type === 'Asleep');

describe('sleep (PS data/conditions.ts slp)', () => {
  it('Spore: the DM rolls 1-3 turns asleep; with 2 the foe sleeps through 2 moves and wakes on the 3rd', () => {
    const b = battle([mon('user', 'player', { base_stats: stats(150) }), mon('foe', 'opponent')]);
    const first = b.turn(fight('user', 'Spore', 'foe'), { statusTurns_slp_foe: 2 });
    expect(first.rolls.find(r => r.key === 'statusTurns_slp_foe')).toMatchObject({ min: 1, max: 3 });
    expect(sleepOf(b.get('foe')).turns_left).toBe(3); // PS time = startTime = 3
    for (let t = 0; t < 2; t++) {
      const res = b.turn(fight('foe', 'Tackle', 'user'));
      expect(res.logs.some(l => l.includes('foe is fast asleep'))).toBe(true);
    }
    expect(b.get('user').current_hp).toBe(200);
    const wake = b.turn(fight('foe', 'Tackle', 'user'));
    expect(wake.logs.some(l => l.includes('foe woke up!'))).toBe(true);
    expect(b.get('user').current_hp).toBeLessThan(200);
    expect(sleepOf(b.get('foe'))).toBeUndefined();
  });

  it('the counter only runs before its moves, not at the end of the turn', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent', { status_conditions: [{ type: 'Asleep', turns_active: 0, turns_left: 2 }] })]);
    b.turn({});
    b.turn({});
    expect(sleepOf(b.get('foe')).turns_left).toBe(2);
  });

  it('Early Bird counts down twice: a 3-turn sleep (time 4) lasts 1 move (PS slp.onBeforeMove earlybird time--)', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent', { ability_id: 'early-bird', status_conditions: [{ type: 'Asleep', turns_active: 0, turns_left: 4 }] })]);
    expect(b.turn(fight('foe', 'Tackle', 'user')).logs.some(l => l.includes('fast asleep'))).toBe(true);
    expect(b.turn(fight('foe', 'Tackle', 'user')).logs.some(l => l.includes('foe woke up!'))).toBe(true);
  });

  it('Rest: cures a burn, heals to full and sleeps exactly 2 turns (PS rest: setStatus slp, time = 3, heal)', () => {
    const b = battle([mon('user', 'player', { current_hp: 100, status_conditions: [{ type: 'Burned', turns_active: 2 }] }), mon('foe', 'opponent')]);
    const res = b.turn(fight('user', 'Rest', 'user'));
    expect(res.hpUpdates.user).toBe(200);
    expect(b.get('user').status_conditions.map((s: any) => s.type)).toEqual(['Asleep']);
    expect(sleepOf(b.get('user')).turns_left).toBe(3);
    expect(res.rolls.some(r => r.key.startsWith('statusTurns_'))).toBe(false);
    b.turn(fight('user', 'Tackle', 'foe'));
    b.turn(fight('user', 'Tackle', 'foe'));
    expect(b.get('foe').current_hp).toBe(200);
    expect(b.turn(fight('user', 'Tackle', 'foe')).logs.some(l => l.includes('user woke up!'))).toBe(true);
  });

  it('Rest fails at full HP (PS rest.onTry)', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent')]);
    b.turn(fight('user', 'Rest', 'user'));
    expect(b.get('user').status_conditions).toEqual([]);
  });

  it('Snore works while asleep (PS snore sleepUsable)', () => {
    const b = battle([mon('user', 'player', { status_conditions: [{ type: 'Asleep', turns_active: 0, turns_left: 3 }] }), mon('foe', 'opponent')]);
    const res = b.turn(fight('user', 'Snore', 'foe'));
    expect(res.logs.some(l => l.includes('used Snore'))).toBe(true);
    expect(b.get('foe').current_hp).toBeLessThan(200);
  });

  it('a sleep set by hand gets its length rolled at its first move', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent', { status_conditions: [{ type: 'Asleep', turns_active: 0 }] })]);
    const res = b.turn(fight('foe', 'Tackle', 'user'), { statusTurns_slp_foe: 1 });
    expect(res.rolls.some(r => r.key === 'statusTurns_slp_foe')).toBe(true);
    expect(res.logs.some(l => l.includes('fast asleep'))).toBe(true); // time 2 -> 1
    expect(b.turn(fight('foe', 'Tackle', 'user')).logs.some(l => l.includes('foe woke up!'))).toBe(true);
  });

  it('homebrew: a sleep move with a fixed duration of 1, and a custom sleep-usable move', () => {
    const lullaby = { name: 'Lullaby', custom: true, type: 'normal', category: 'status', power: 0, accuracy: 100,
      triggers: [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [
        { id: 'apply_status', parameters: { target: 'target', status_name: 'sleep', duration: 1 } }] }] };
    const sleepwalk = { name: 'Sleepwalk Jab', custom: true, type: 'normal', category: 'physical', power: 40, accuracy: 100, flags: ['sleepusable'] };
    const b = battle([mon('user', 'player', { base_stats: stats(150), moves_details: { Lullaby: lullaby } }),
      mon('foe', 'opponent', { moves_details: { Tackle: move('Tackle'), 'Sleepwalk Jab': sleepwalk } })]);
    b.turn(fight('user', 'Lullaby', 'foe'));
    expect(sleepOf(b.get('foe')).turns_left).toBe(2);
    b.turn(fight('foe', 'Sleepwalk Jab', 'user'));
    expect(b.get('user').current_hp).toBeLessThan(200);
    expect(b.turn(fight('foe', 'Tackle', 'user')).logs.some(l => l.includes('foe woke up!'))).toBe(true);
  });

  it('battle launch clears the counters: the next battle rolls a fresh sleep length', () => {
    const reset = launchResetUpdates({ status_conditions: [{ type: 'Asleep', turns_active: 3, turns_left: 2 }, { type: 'Confused', is_volatile: true }] })!;
    expect(reset.status_conditions).toEqual([{ type: 'Asleep', turns_active: 0 }]);
  });
});
