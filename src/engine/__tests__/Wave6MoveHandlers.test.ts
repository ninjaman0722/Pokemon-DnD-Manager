// Wave 6 move handlers (PS data/moves.ts onTry / onTryImmunity / beforeMoveCallback / onHit ...), from the inventory
// in DOCS/ps-audit/FIX_PLAN.md. L50, base 100 everywhere (120): a Water user vs a Normal target, damage =
// floor(22 * BP / 50) + 2 (no STAB, neutral; unanswered rolls take the max / no secondary).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const mv = (name: string, type: string, category: string, power: number, accuracy: number | null = 100, pp = 10) => ({ name, type, category, power, accuracy, pp });
export const moves: Record<string, any> = {
  Tackle: mv('Tackle', 'normal', 'physical', 40),
  'Quick Attack': mv('Quick Attack', 'normal', 'physical', 40),
  Splash: mv('Splash', 'normal', 'status', 0, null),
  Snore: mv('Snore', 'normal', 'special', 50),
  'Dream Eater': mv('Dream Eater', 'psychic', 'special', 100),
  'Sucker Punch': mv('Sucker Punch', 'dark', 'physical', 70),
  'Upper Hand': mv('Upper Hand', 'fighting', 'physical', 65),
  Poltergeist: mv('Poltergeist', 'ghost', 'physical', 110),
  'Steel Roller': mv('Steel Roller', 'steel', 'physical', 130),
  'Focus Punch': mv('Focus Punch', 'fighting', 'physical', 150),
  'Dark Void': mv('Dark Void', 'dark', 'status', 0, 50),
  'Ice Spinner': mv('Ice Spinner', 'ice', 'physical', 80)
};
export const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: side === 'player' ? ['water'] : ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { ...stats, speed: side === 'player' ? 150 : 100 }, stat_stages: {}, status_conditions: [], turns_on_field: 1,
  moves_details: JSON.parse(JSON.stringify(moves)), ...extra
});
/** a (fast, Water) uses `move` on f (Normal); f uses `foeMove` on a. */
export const turn = (move: string, user: Record<string, any> = {}, foe: Record<string, any> = {}, opts: { foeMove?: string; session?: any; dm?: Record<string, any> } = {}) => {
  const a = mon('a', 'player', user), f = mon('f', 'opponent', foe);
  const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'], ...opts.session,
    queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['f'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: opts.foeMove || 'Splash', targetIds: [opts.foeMove && opts.foeMove !== 'Splash' ? 'a' : 'f'] } }
  }, opts.dm || {});
  const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
  return { res, a: get('a'), f: get('f'), dealt: 200 - get('f').current_hp, taken: 200 - get('a').current_hp, logs: res.logs as string[] };
};
const asleep = { status_conditions: [{ type: 'Asleep', turns_left: 3 }] };
const hb = (name: string, type: string, power: number, rules: any[], category = 'physical') =>
  ({ ...mv(name, type, category, power), id: name.toLowerCase(), custom: true, priority: 0, flags: ['protect'], triggers: rules });
const fails = (conditions: any[], extra: Record<string, any> = {}) => ({ event: { id: 'passive', parameters: {} }, conditions, actions: [{ id: 'move_fails', parameters: extra }] });

describe('Fail checks (PS onTry / onTryImmunity / beforeMoveCallback)', () => {
  it('official: Snore only while asleep (snore.onTry): 0 awake, 24 asleep', () => {
    expect(turn('Snore').dealt).toBe(0);
    expect(turn('Snore', asleep).dealt).toBe(24);
  });
  it('official: Dream Eater only on a sleeping target (dreameater.onTryImmunity): 0, then 46', () => {
    expect(turn('Dream Eater').dealt).toBe(0);
    expect(turn('Dream Eater', {}, asleep).dealt).toBe(46);
  });
  it('official: Sucker Punch needs the target to be about to attack (suckerpunch.onTry queue.willMove): 32 vs Tackle, 0 vs Splash', () => {
    expect(turn('Sucker Punch', {}, {}, { foeMove: 'Tackle' }).dealt).toBe(32);
    expect(turn('Sucker Punch', {}, {}, { foeMove: 'Splash' }).dealt).toBe(0);
  });
  it('official: Upper Hand needs a priority attack (upperhand.onTry move.priority > 0.1): 30 x2 (Fighting on Normal) = 60 vs Quick Attack, 0 vs Tackle', () => {
    expect(turn('Upper Hand', {}, {}, { foeMove: 'Quick Attack' }).dealt).toBe(60);
    expect(turn('Upper Hand', {}, {}, { foeMove: 'Tackle' }).dealt).toBe(0);
  });
  it('official: Poltergeist fails on a target without an item, or whose item is used up (poltergeist.onTry !!target.item)', () => {
    expect(turn('Poltergeist', {}, { types: ['psychic'] }).dealt).toBe(0);
    expect(turn('Poltergeist', {}, { types: ['psychic'], held_item_id: 'sitrus-berry', held_item_consumed: true }).dealt).toBe(0);
    expect(turn('Poltergeist', {}, { types: ['psychic'], held_item_id: 'leftovers' }).dealt).toBeGreaterThan(0);
  });
  it('official: Steel Roller fails with no terrain and clears the terrain it hits in (steelroller onTry / onHit clearTerrain)', () => {
    expect(turn('Steel Roller').dealt).toBe(0);
    const t = turn('Steel Roller', {}, {}, { session: { field_effects: { terrain: 'Electric', terrain_turns: 5 } } });
    expect(t.dealt).toBe(59); // floor(22*130/50)+2
    expect(String(t.res.sessionUpdates.field_effects.terrain || 'none').toLowerCase()).toMatch(/none|^$/);
    // PS icespinner.onAfterHit: hits normally (37) and clears the terrain too
    const spin = turn('Ice Spinner', {}, {}, { session: { field_effects: { terrain: 'Psychic', terrain_turns: 5 } } });
    expect(spin.dealt).toBe(37);
    expect(String(spin.res.sessionUpdates.field_effects.terrain || 'none').toLowerCase()).toMatch(/none|^$/);
  });
  it('official: Focus Punch fails without spending PP after a damaging hit this turn (focuspunch beforeMoveCallback lostFocus)', () => {
    // the foe is faster here, so its Tackle lands first
    const hit = turn('Focus Punch', { base_stats: { ...stats, speed: 50 } }, {}, { foeMove: 'Tackle' });
    expect(hit.dealt).toBe(0);
    expect(hit.a.moves_details['Focus Punch'].pp).toBe(10);
    expect(turn('Focus Punch', { base_stats: { ...stats, speed: 50 } }).dealt).toBe(136); // (floor(22*150/50)+2) x2 Fighting on Normal
  });
  it('official: only Darkrai can use Dark Void (darkvoid.onTry)', () => {
    const sleeps = (t: any) => t.f.status_conditions.some((s: any) => /sleep|asleep/i.test(s.type));
    expect(sleeps(turn('Dark Void', {}, {}, { dm: { 'willHit_a_with_Dark_Void_on_f': true } }))).toBe(false);
    expect(sleeps(turn('Dark Void', { species_id: 'darkrai' }, {}, { dm: { 'willHit_a_with_Dark_Void_on_f': true } }))).toBe(true);
  });
  it('homebrew: a custom move gated by check_pending_move, and a custom before_pp failure', () => {
    const Ambush = hb('Ambush', 'dark', 70, [fails([{ id: 'check_pending_move', parameters: { target: 'target', operator: 'Not Equal To', category: 'Attacking' } }])]);
    const Brace = hb('Brace', 'fighting', 150, [fails([{ id: 'check_combatant_field', parameters: { target: 'self', field: 'hit_this_turn', operator: 'Not Null' } }], { before_pp: true })]);
    const md = { moves_details: { ...JSON.parse(JSON.stringify(moves)), Ambush, Brace } };
    expect(turn('Ambush', md, {}, { foeMove: 'Splash' }).dealt).toBe(0);
    expect(turn('Ambush', md, {}, { foeMove: 'Tackle' }).dealt).toBeGreaterThan(0);
    expect(turn('Brace', { ...md, base_stats: { ...stats, speed: 50 } }, {}, { foeMove: 'Tackle' }).a.moves_details.Brace.pp).toBe(10);
  });
});
