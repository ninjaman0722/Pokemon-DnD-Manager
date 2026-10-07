// Wave 3 (e): move volatiles per PS data/moves.ts / data/conditions.ts: Leech Seed, binding moves (partiallytrapped,
// Binding Band, Grip Claw), Taunt, Encore, Torment and Disable, with their PS durations.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = (speed: number) => ({ hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed });
const move = (name: string, extra: Record<string, any> = {}) => ({ name, type: 'normal', category: 'physical', power: 40, accuracy: 100, ...extra });
const status = (name: string, type = 'normal') => move(name, { type, category: 'status', power: 0 });
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats(100), stat_stages: {}, status_conditions: [], turns_on_field: 1,
  moves_details: {
    Tackle: move('Tackle'), 'Swords Dance': status('Swords Dance'), 'Leech Seed': status('Leech Seed', 'grass'),
    Bind: move('Bind', { power: 15 }), Taunt: status('Taunt', 'dark'), Encore: status('Encore'),
    Torment: status('Torment', 'dark'), Disable: status('Disable')
  },
  ...extra
});
const fight = (id: string, moveName: string, target: string) => ({ [id]: { pokemonId: id, type: 'FIGHT', moveName, targetIds: [target] } });

const battle = (active: any[], bench: any[] = []) => {
  let everyone = [...active, ...bench];
  const session: any = { field_effects: {}, active_pokemon_ids: active.map(c => c.id) };
  const turn = (queued: Record<string, any> = {}, answers: Record<string, any> = {}) => {
    session.queued_actions = queued;
    const current = everyone.filter(c => session.active_pokemon_ids.includes(c.id));
    const res = resolveTurn(current, everyone, session, answers);
    const byId = new Map(res.updatedCombatants!.map(c => [c.id, c]));
    everyone = everyone.map(c => byId.get(c.id) || c);
    Object.assign(session, res.sessionUpdates);
    return res;
  };
  return { turn, get: (id: string) => everyone.find(c => c.id === id), session };
};
const has = (c: any, re: RegExp) => c.status_conditions.find((s: any) => re.test(s.type));
const noDamage = (user: string, moveName: string, target: string) => ({ [`expectedDamage_${user}_${moveName.replace(/ /g, '_')}_${target}`]: 0 });

describe('Leech Seed (PS data/moves.ts leechseed)', () => {
  it('drains 1/8 of the seeded max HP to the seeder each turn (onResidual: damage(baseMaxhp / 8), heal(damage))', () => {
    const b = battle([mon('user', 'player', { current_hp: 100, base_stats: stats(150) }), mon('foe', 'opponent')]);
    b.turn(fight('user', 'Leech Seed', 'foe'));
    expect(b.get('foe').current_hp).toBe(175);
    expect(b.get('user').current_hp).toBe(125);
    b.turn();
    expect(b.get('foe').current_hp).toBe(150);
    expect(b.get('user').current_hp).toBe(150);
  });

  it('Grass types are immune (leechseed.onTryImmunity)', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent', { types: ['grass'] })]);
    b.turn(fight('user', 'Leech Seed', 'foe'));
    expect(has(b.get('foe'), /leech/i)).toBeUndefined();
  });

  it('Big Root on the seeder boosts the heal (PS bigroot.onTryHeal: leechseed, chainModify([5324, 4096])): 25 -> 32', () => {
    const b = battle([mon('user', 'player', { current_hp: 100, held_item_id: 'big-root' }), mon('foe', 'opponent', {
      status_conditions: [{ type: 'Leech Seed', turns_active: 0, is_volatile: true, source_id: 'user', source_side: 'player' }] })]);
    b.turn();
    expect(b.get('user').current_hp).toBe(132);
  });

  it('heals whoever took the seeder\'s place (PS getAtSlot(sourceSlot))', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent', {
      status_conditions: [{ type: 'Leech Seed', turns_active: 0, is_volatile: true, source_id: 'gone', source_side: 'player' }] })]);
    b.get('user').current_hp = 100;
    b.turn();
    expect(b.get('user').current_hp).toBe(125);
  });
});

describe('binding moves (PS data/conditions.ts partiallytrapped)', () => {
  it('Bind: the DM rolls 4-5 turns; 1/8 a turn, then freed (duration random(5, 7) = 5 -> 4 damage ticks)', () => {
    const b = battle([mon('user', 'player', { base_stats: stats(150) }), mon('foe', 'opponent')]);
    const first = b.turn(fight('user', 'Bind', 'foe'), { ...noDamage('user', 'Bind', 'foe'), statusTurns_partiallytrapped_foe: 4 });
    expect(first.rolls.find(r => r.key === 'statusTurns_partiallytrapped_foe')).toMatchObject({ min: 4, max: 5 });
    expect(b.get('foe').current_hp).toBe(175);
    b.turn(); b.turn(); b.turn();
    expect(b.get('foe').current_hp).toBe(100);
    const last = b.turn();
    expect(last.logs.some(l => l.includes('foe was freed!'))).toBe(true);
    expect(b.get('foe').current_hp).toBe(100);
  });

  it('a bound Pokémon can\'t switch while the user is in; a Ghost type can (PS onTrapPokemon, Ghost trap immunity)', () => {
    const bound = [{ type: 'Partially Trapped', turns_active: 0, is_volatile: true, turns_left: 4, divisor: 8, source_id: 'user', source_side: 'player' }];
    const b = battle([mon('user', 'player'), mon('foe', 'opponent', { status_conditions: bound })], [mon('bench', 'opponent')]);
    const res = b.turn({ foe: { pokemonId: 'foe', type: 'SWITCH', newPokemonId: 'bench' } });
    expect(res.logs.some(l => l.includes('cannot switch'))).toBe(true);
    expect(b.session.active_pokemon_ids).toContain('foe');
    const g = battle([mon('user', 'player'), mon('foe', 'opponent', { types: ['ghost'], status_conditions: bound })], [mon('bench', 'opponent')]);
    g.turn({ foe: { pokemonId: 'foe', type: 'SWITCH', newPokemonId: 'bench' } });
    expect(g.session.active_pokemon_ids).toContain('bench');
  });

  it('it ends silently once the binder has left (PS partiallytrapped.onResidual: !source.isActive)', () => {
    const bound = [{ type: 'Partially Trapped', turns_active: 0, is_volatile: true, turns_left: 4, divisor: 8, source_id: 'user', source_side: 'player' }];
    const b = battle([mon('user', 'player'), mon('foe', 'opponent', { status_conditions: bound })], [mon('bench', 'player')]);
    b.turn({ user: { pokemonId: 'user', type: 'SWITCH', newPokemonId: 'bench' } });
    expect(b.get('foe').current_hp).toBe(200);
    expect(has(b.get('foe'), /trapped/i)).toBeUndefined();
  });

  it('Binding Band: 1/6 (floor(200 / 6) = 33); Grip Claw: 8 turns, no roll (PS boundDivisor / durationCallback)', () => {
    const b = battle([mon('user', 'player', { base_stats: stats(150), held_item_id: 'binding-band' }), mon('foe', 'opponent')]);
    b.turn(fight('user', 'Bind', 'foe'), { ...noDamage('user', 'Bind', 'foe'), statusTurns_partiallytrapped_foe: 5 });
    expect(b.get('foe').current_hp).toBe(167);
    const c = battle([mon('user', 'player', { base_stats: stats(150), held_item_id: 'grip-claw' }), mon('foe', 'opponent')]);
    const res = c.turn(fight('user', 'Bind', 'foe'), noDamage('user', 'Bind', 'foe'));
    expect(res.rolls.some(r => r.key.startsWith('statusTurns_'))).toBe(false);
    expect(has(c.get('foe'), /trapped/i).turns_left).toBe(7); // 8, minus this turn's residual
  });

  it('homebrew: a custom trapping move with a fixed 2 turns of damage', () => {
    const vines = { name: 'Vine Snare', custom: true, type: 'grass', category: 'physical', power: 20, accuracy: 100,
      triggers: [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [
        { id: 'apply_status', parameters: { target: 'target', status_name: 'Partially Trapped', duration: 2 } }] }] };
    const b = battle([mon('user', 'player', { base_stats: stats(150), moves_details: { 'Vine Snare': vines } }), mon('foe', 'opponent')]);
    b.turn(fight('user', 'Vine Snare', 'foe'), noDamage('user', 'Vine Snare', 'foe'));
    b.turn();
    expect(b.get('foe').current_hp).toBe(150);
    expect(b.turn().logs.some(l => l.includes('foe was freed!'))).toBe(true);
    expect(b.get('foe').current_hp).toBe(150);
  });
});

describe('Taunt / Encore / Torment / Disable (PS data/moves.ts conditions)', () => {
  it('Taunt on a slower foe: its status moves fail for 3 turns, this one included (duration 3)', () => {
    const b = battle([mon('user', 'player', { base_stats: stats(150) }), mon('foe', 'opponent')]);
    const t1 = b.turn({ ...fight('user', 'Taunt', 'foe'), ...fight('foe', 'Swords Dance', 'foe') });
    expect(t1.logs.some(l => l.includes("foe can't use a status move after the taunt"))).toBe(true);
    b.turn(fight('foe', 'Swords Dance', 'foe'));
    const t3 = b.turn(fight('foe', 'Swords Dance', 'foe'));
    expect(t3.logs.some(l => l.includes("foe's taunt wore off"))).toBe(true);
    expect(b.get('foe').stat_stages.attack ?? 0).toBe(0);
    b.turn(fight('foe', 'Swords Dance', 'foe'));
    expect(b.get('foe').stat_stages.attack).toBe(2);
  });

  it('Taunt after the foe already moved lasts one turn longer (onStart: !queue.willMove(target): duration++)', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent', { base_stats: stats(150) })]);
    b.turn({ ...fight('user', 'Taunt', 'foe'), ...fight('foe', 'Tackle', 'user') });
    expect(has(b.get('foe'), /taunt/i).turns_left).toBe(3);
  });

  it('Encore locks the foe into its last move for 3 turns (onOverrideAction)', () => {
    const b = battle([mon('user', 'player', { base_stats: stats(150) }), mon('foe', 'opponent', { last_move_used: 'Tackle' })]);
    const t1 = b.turn({ ...fight('user', 'Encore', 'foe'), ...fight('foe', 'Swords Dance', 'foe') });
    expect(t1.logs.some(l => l.includes('foe must use Tackle because of Encore'))).toBe(true);
    expect(b.get('foe').stat_stages.attack ?? 0).toBe(0);
  });

  it('Encore fails without a last move, or on Encore itself (failencore)', () => {
    const b = battle([mon('user', 'player'), mon('foe', 'opponent')]);
    b.turn(fight('user', 'Encore', 'foe'));
    expect(has(b.get('foe'), /encore/i)).toBeUndefined();
    const c = battle([mon('user', 'player'), mon('foe', 'opponent', { last_move_used: 'Encore' })]);
    c.turn(fight('user', 'Encore', 'foe'));
    expect(has(c.get('foe'), /encore/i)).toBeUndefined();
  });

  it('Torment: the same move can\'t be used twice in a row', () => {
    const b = battle([mon('user', 'player', { base_stats: stats(150) }), mon('foe', 'opponent', { last_move_used: 'Tackle' })]);
    const res = b.turn({ ...fight('user', 'Torment', 'foe'), ...fight('foe', 'Tackle', 'user') });
    expect(res.logs.some(l => l.includes("foe can't use Tackle twice in a row"))).toBe(true);
    expect(b.get('user').current_hp).toBe(200);
  });

  it('Disable on a foe still to move: its last move is blocked for 4 turns (duration 5, -1 for willMove)', () => {
    const b = battle([mon('user', 'player', { base_stats: stats(150) }), mon('foe', 'opponent', { last_move_used: 'Tackle' })]);
    b.turn({ ...fight('user', 'Disable', 'foe'), ...fight('foe', 'Tackle', 'user') });
    expect(b.get('user').current_hp).toBe(200);
    for (let t = 0; t < 3; t++) b.turn(fight('foe', 'Tackle', 'user'));
    expect(b.get('user').current_hp).toBe(200);
    expect(has(b.get('foe'), /disable/i)).toBeUndefined();
    b.turn(fight('foe', 'Tackle', 'user'));
    expect(b.get('user').current_hp).toBeLessThan(200);
  });
});
