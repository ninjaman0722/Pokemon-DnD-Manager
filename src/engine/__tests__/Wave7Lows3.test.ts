// Wave 7 LOW findings, part 3 (DOCS/ps-audit, grouped by root cause). Same setup as Wave7Lows.test.ts: L50, base 100
// everywhere (120); a Water user (Speed 150) vs a Normal target: damage = floor(22 * BP / 50) + 2 (unanswered rolls
// take the max).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { StatusMechanics } from '../data/statuses';
import { disabledMoveReason, getMultiHitRange } from '../battleSetup';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const mv = (name: string, type: string, category: string, power: number, accuracy: number | null = 100) => ({ name, type, category, power, accuracy, pp: 10 });
const moves: Record<string, any> = {
  Splash: mv('Splash', 'normal', 'status', 0, null), Tackle: mv('Tackle', 'normal', 'physical', 40),
  Nightmare: mv('Nightmare', 'ghost', 'status', 0), Ingrain: mv('Ingrain', 'grass', 'status', 0, null),
  'Aqua Ring': mv('Aqua Ring', 'water', 'status', 0, null), 'Salt Cure': mv('Salt Cure', 'rock', 'physical', 40),
  Attract: mv('Attract', 'normal', 'status', 0), 'Baton Pass': mv('Baton Pass', 'normal', 'status', 0, null),
  'Shed Tail': mv('Shed Tail', 'normal', 'status', 0, null), 'Power Trick': mv('Power Trick', 'psychic', 'status', 0, null),
  'Water Shuriken': { ...mv('Water Shuriken', 'water', 'special', 15), priority: 1 }, 'Stuff Cheeks': mv('Stuff Cheeks', 'normal', 'status', 0, null), 'Power Shift': mv('Power Shift', 'normal', 'status', 0, null), 'Speed Swap': mv('Speed Swap', 'psychic', 'status', 0, null), Feint: { ...mv('Feint', 'normal', 'physical', 30), priority: 2 }, 'Hyperspace Fury': mv('Hyperspace Fury', 'dark', 'physical', 100, null)
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: side === 'player' ? ['water'] : ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { ...stats, speed: side === 'player' ? 150 : 100 }, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const selfMoves = ['Splash', 'Ingrain', 'Aqua Ring', 'Baton Pass', 'Shed Tail', 'Power Trick', 'Power Shift', 'Stuff Cheeks'];
const turn = (move: string, user: Record<string, any> = {}, foe: Record<string, any> = {}, session: any = {}, answers: any = {}) => {
  const a = mon('a', 'player', user), f = mon('f', 'opponent', foe);
  const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'], ...session,
    queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: [selfMoves.includes(move) ? 'a' : 'f'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] } } }, answers);
  const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
  return { res, a: get('a'), f: get('f'), logs: res.logs as string[] };
};
const types = (c: any) => c.status_conditions.map((s: any) => s.type);

const rollKeys = (res: any) => (res.rolls || []).map((r: any) => r.key);

describe('Volatiles: Nightmare, Ingrain / Aqua Ring, Salt Cure (PS data/moves.ts nightmare / ingrain / aquaring / saltcure conditions)', () => {
  const asleep = (turns_left: number) => ({ status_conditions: [{ type: 'Asleep', turns_left }] });
  it('official: Nightmare on a sleeper: floor(200 / 4) = 50 a turn (onResidual order 11); it fails on an awake target', () => {
    const n = turn('Nightmare', {}, asleep(3));
    expect([n.f.current_hp, types(n.f)]).toEqual([150, ['Asleep', 'Nightmare']]);
    expect(types(turn('Nightmare').f)).toEqual([]);
  });
  it('official: Nightmare works on a Comatose target, and ends when the sleeper wakes (sim/pokemon.ts removeVolatile(\'nightmare\'))', () => {
    expect(turn('Nightmare', {}, { ability_id: 'comatose' }).f.current_hp).toBe(150);
    // it wakes (sleep counter 1 -> 0) before its own move: no damage at the end of the turn
    const woke = turn('Splash', { status_conditions: [{ type: 'Asleep', turns_left: 1 }, { type: 'Nightmare', is_volatile: true }] });
    expect([woke.a.current_hp, types(woke.a)]).toEqual([200, []]);
  });
  it('official (already): Ingrain / Aqua Ring heal floor(200 / 16) = 12 a turn; Salt Cure 1/8, 1/4 on Steel', () => {
    expect([turn('Ingrain', { current_hp: 100 }).a.current_hp, turn('Aqua Ring', { current_hp: 100 }).a.current_hp]).toEqual([112, 112]);
    // Salt Cure: 19 then 25 (200 / 8); vs Steel 9 (x0.5) then 50
    expect([turn('Salt Cure').f.current_hp, turn('Salt Cure', {}, { types: ['steel'] }).f.current_hp]).toEqual([156, 141]);
  });
  it('homebrew: a custom status hurting only while asleep (homebrew could already: check_status in its rule)', () => {
    const custom = 'dreadful dream';
    StatusMechanics[custom] = [{ event: { id: 'on_turn_end', parameters: {} },
      conditions: [{ id: 'check_status', parameters: { target: 'self', operator: 'Specific Status', status_value: 'Asleep' } }],
      actions: [{ id: 'deal_damage', parameters: { target: 'self', damage_type: 'Flat HP', amount: '1/4' } }] }] as any;
    expect(turn('Splash', { status_conditions: [{ type: 'Asleep', turns_left: 3 }, { type: 'Dreadful Dream', is_volatile: true }] }).a.current_hp).toBe(150);
    expect(turn('Splash', { status_conditions: [{ type: 'Dreadful Dream', is_volatile: true }] }).a.current_hp).toBe(200);
    delete StatusMechanics[custom];
  });
});

describe('Infatuation ends with its source (PS data/moves.ts attract.condition.onUpdate: !source.isActive)', () => {
  /** a (infatuated by f) Tackles while f switches out for g; returns the roll keys and a's statuses. */
  const afterSwitch = (a: any) => {
    const f = mon('f', 'opponent', { gender: 'female' }), g = mon('g', 'opponent');
    const res = resolveTurn([a, f], [a, f, g], { active_pokemon_ids: ['a', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Tackle', targetIds: ['g'] }, f: { pokemonId: 'f', type: 'SWITCH', newPokemonId: 'g' } } }, { isImmobilizedByLove_a: true });
    return { keys: rollKeys(res), a: res.updatedCombatants!.find((c: any) => c.id === 'a'), g: res.updatedCombatants!.find((c: any) => c.id === 'g') };
  };
  it('official: the source switching out first frees the Pokémon before its move: no love roll, the Tackle lands (19)', () => {
    const r = afterSwitch(mon('a', 'player', { gender: 'male', status_conditions: [{ type: 'Infatuated', is_volatile: true, source_id: 'f', source_side: 'opponent' }] }));
    expect([r.keys.includes('isImmobilizedByLove_a'), types(r.a), r.g.current_hp]).toEqual([false, [], 181]);
    // with the source still in: immobilized (the DM answered the 50%)
    const stay = turn('Tackle', { gender: 'male', status_conditions: [{ type: 'Infatuated', is_volatile: true, source_id: 'f', source_side: 'opponent' }] }, { gender: 'female' }, {}, { isImmobilizedByLove_a: true });
    expect(stay.f.current_hp).toBe(200);
  });
  it('homebrew: infatuation from a custom Cute Charm-style ability carries its source and ends the same way', () => {
    const custom_ability = { name: 'Lovestruck', triggers: [{ event: { id: 'on_attack_hit', parameters: { owner: 'Target' } }, conditions: [],
      actions: [{ id: 'apply_status', parameters: { target: 'attacker', status_name: 'Infatuated', chance: 100, is_secondary: false } }] }] };
    const hit = turn('Tackle', { gender: 'male' }, { gender: 'female', custom_ability });
    expect(hit.a.status_conditions[0]).toMatchObject({ type: 'Infatuated', source_id: 'f' });
    const r = afterSwitch({ ...hit.a, current_hp: 200 });
    expect([r.keys.includes('isImmobilizedByLove_a'), types(r.a), r.g.current_hp]).toEqual([false, [], 181]);
  });
});

describe('Baton Pass hands on the stages and the copyable volatiles (PS data/moves.ts batonpass selfSwitch copyvolatile; sim/pokemon.ts copyVolatileFrom)', () => {
  const vol = (type: string, extra: any = {}) => ({ type, is_volatile: true, ...extra });
  /** a uses `move` (bench b comes in at once: BATTLE.md G1); returns b as it is on the field at the end of the turn. */
  const pass = (move: string, user: Record<string, any>) => {
    const a = mon('a', 'player', user), f = mon('f', 'opponent'), b = mon('b', 'player', { status_conditions: [{ type: 'Burned' }] });
    const res = resolveTurn([a, f], [a, f, b], { active_pokemon_ids: ['a', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['a'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] } } }, {});
    const nb = res.updatedCombatants!.find((c: any) => c.id === 'b');
    expect(res.sessionUpdates.active_pokemon_ids).toEqual(['b', 'f']);
    return { b: { stat_stages: nb.stat_stages, battle_state: nb.substitute_hp ? { substitute_hp: nb.substitute_hp } : {}, status_conditions: nb.status_conditions } };
  };
  const user = { stat_stages: { attack: 2 }, substitute_hp: 50,
    status_conditions: [vol('Focus Energy'), vol('Leech Seed', { source_id: 'f' }), vol('Aqua Ring'), vol('Confused', { turns_left: 3 }), vol('Infatuated', { source_id: 'f' }), vol('Salt Cure', { source_id: 'f' })] };
  it('official: +2 Attack, the substitute, Focus Energy, Leech Seed, Aqua Ring and confusion pass; infatuation and Salt Cure (noCopy) don\'t', () => {
    const { b } = pass('Baton Pass', user);
    expect(b!.stat_stages).toEqual({ attack: 2 });
    expect(b!.battle_state).toEqual({ substitute_hp: 50 });
    expect(types(b)).toEqual(['Burned', 'Focus Energy', 'Leech Seed', 'Aqua Ring', 'Confused']);
  });
  it('official: the receiver\'s Tackle with the passed +2: floor(22 * 40 * 240 / 120 / 50) + 2 = 37', () => {
    const { b } = pass('Baton Pass', user);
    expect(turn('Tackle', { stat_stages: b!.stat_stages }).f.current_hp).toBe(200 - 37);
  });
  it('official: Shed Tail hands on only the substitute (floor(200 / 4) = 50), no stages or volatiles (copyVolatileFrom shedtail)', () => {
    const { b } = pass('Shed Tail', user);
    expect([b!.stat_stages, b!.battle_state, types(b)]).toEqual([{}, { substitute_hp: 50 }, ['Burned']]);
  });
  it('homebrew: a custom move with pivot_move baton-pass hands on the same; a plain pivot hands on nothing', () => {
    const relay = (pivot_type: string) => ({ ...mv('Relay', 'normal', 'status', 0, null), custom: true, priority: 0, flags: [],
      triggers: [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'pivot_move', parameters: { pivot_type } }] }] });
    selfMoves.push('Relay');
    const hb = pass('Relay', { ...user, moves_details: { ...moves, Relay: relay('baton-pass') } });
    expect([hb.b!.stat_stages, types(hb.b)]).toEqual([{ attack: 2 }, ['Burned', 'Focus Energy', 'Leech Seed', 'Aqua Ring', 'Confused']]);
    const plain = pass('Relay', { ...user, moves_details: { ...moves, Relay: relay('standard') } }).b;
    expect([plain.stat_stages, plain.battle_state, types(plain)]).toEqual([{}, {}, ['Burned']]);
  });
  it('homebrew (CLEANUP_PLAN 3.9): the pass_stat_stages / pass_substitute booleans; a substitute-only pass hands on just the doll', () => {
    const relay = (parameters: Record<string, any>) => ({ ...mv('Relay', 'normal', 'status', 0, null), custom: true, priority: 0, flags: [],
      triggers: [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'pivot_move', parameters }] }] });
    const all = pass('Relay', { ...user, moves_details: { ...moves, Relay: relay({ pass_stat_stages: true, pass_substitute: true }) } });
    expect([all.b!.stat_stages, all.b!.battle_state]).toEqual([{ attack: 2 }, { substitute_hp: 50 }]);
    const doll = pass('Relay', { ...user, moves_details: { ...moves, Relay: relay({ pass_substitute: true }) } });
    expect([doll.b!.stat_stages, doll.b!.battle_state, types(doll.b)]).toEqual([{}, { substitute_hp: 50 }, ['Burned']]);
  });
});

describe('Power Trick / Power Shift / Speed Swap swap the stored stats until switch-out (PS data/moves.ts powertrick / powershift condition, speedswap.onHit)', () => {
  // base Defense 150: 2 * 150 + 31 = 331 / 2 + 5 = 170 at L50; Attack 120
  const tank = { base_stats: { ...stats, defense: 150, speed: 150 } };
  it('official: Power Trick makes Attack 170 / Defense 120; the next Tackle deals floor(floor(22 * 40 * 170 / 120) / 50) + 2 = 26; again swaps back', () => {
    const one = turn('Power Trick', tank);
    expect(one.a.stored_stats).toEqual({ attack: 170, defense: 120 });
    expect(200 - turn('Tackle', { ...tank, stored_stats: one.a.stored_stats }).f.current_hp).toBe(26);
    expect(turn('Power Trick', { ...tank, stored_stats: one.a.stored_stats }).a.stored_stats).toEqual({ attack: 120, defense: 170 });
  });
  it('official: Power Shift swaps Attack and Defense only (PS gen 9 powershift), not the special stats', () => {
    expect(turn('Power Shift', { base_stats: { ...stats, defense: 150, 'special-defense': 150 } }).a.stored_stats).toEqual({ attack: 170, defense: 120 });
  });
  it('official: Speed Swap trades the stored Speed (170 <-> 120), so the foe moves first next turn', () => {
    const r = turn('Speed Swap', tank);
    expect([r.a.stored_stats.speed, r.f.stored_stats.speed]).toEqual([120, 170]);
  });
  it('homebrew: a custom move with swap_stats_move attack_defense does the same', () => {
    const Flip = { ...mv('Flip', 'normal', 'status', 0, null), custom: true, priority: 0, flags: [],
      triggers: [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'swap_stats_move', parameters: { swap_type: 'attack_defense' } }] }] };
    selfMoves.push('Flip');
    expect(turn('Flip', { ...tank, moves_details: { ...moves, Flip } }).a.stored_stats).toEqual({ attack: 170, defense: 120 });
  });
});

describe('Stuff Cheeks needs and eats a Berry (PS data/moves.ts stuffcheeks onTry isBerry, onHit boost def 2 + eatItem(true))', () => {
  it('official: with a Sitrus Berry at 100 / 200: +2 Defense and the Berry is eaten (+50 HP); without one it fails', () => {
    const r = turn('Stuff Cheeks', { current_hp: 100, held_item_id: 'sitrus-berry' });
    expect([r.a.stat_stages.defense, r.a.current_hp, r.a.held_item_consumed]).toEqual([2, 150, true]);
    const none = turn('Stuff Cheeks', { held_item_id: 'leftovers' });
    expect(none.a.stat_stages.defense || 0).toBe(0);
    // greyed out in the move pickers without a Berry (onDisableMove)
    expect([disabledMoveReason(mon('a', 'player', { held_item_id: 'leftovers' }), 'Stuff Cheeks'), disabledMoveReason(mon('a', 'player', { held_item_id: 'oran-berry' }), 'Stuff Cheeks')]).toEqual(['Unusable', null]);
  });
  it('homebrew: a custom move gated on check_held_item No Berry that eats the Berry', () => {
    const Munch = { ...mv('Munch', 'normal', 'status', 0, null), custom: true, priority: 0, flags: [], triggers: [
      { event: { id: 'passive', parameters: {} }, conditions: [{ id: 'check_held_item', parameters: { target: 'self', operator: 'No Berry' } }], actions: [{ id: 'move_fails', parameters: {} }] },
      { event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'modify_stat', parameters: { target: 'self', stat: 'Defense', stages: 2 } }, { id: 'eat_berry', parameters: { target: 'self' } }] }] };
    selfMoves.push('Munch');
    const md = { moves_details: { ...moves, Munch } };
    expect(turn('Munch', { ...md, current_hp: 100, held_item_id: 'sitrus-berry' }).a.current_hp).toBe(150);
    expect(turn('Munch', { ...md, held_item_id: 'leftovers' }).a.stat_stages.defense || 0).toBe(0);
  });
});

describe('Water Shuriken as Ash-Greninja needs Battle Bond and no Transform (PS watershuriken.basePowerCallback, battlebond.onModifyMove)', () => {
  const ash = (extra: Record<string, any> = {}) => mon('a', 'player', { species_id: 'greninja-ash', name: 'Greninja-Ash', ability_id: 'battle-bond', ...extra });
  it('official: Greninja-Ash with Battle Bond: 3 hits of 20 BP (each floor(22 * 20 / 50) + 2 = 10, STAB 15: 45 in all)', () => {
    expect(getMultiHitRange('Water Shuriken', ash())).toMatchObject({ minHits: 3, maxHits: 3 });
    expect(200 - turn('Water Shuriken', { species_id: 'greninja-ash', name: 'Greninja-Ash', ability_id: 'battle-bond' }).f.current_hp).toBe(45);
  });
  it('official: without Battle Bond (ability lost) or once transformed, it is a normal 2-5 hit, 15 BP move', () => {
    expect(getMultiHitRange('Water Shuriken', ash({ ability_id: 'none' }))).toMatchObject({ minHits: 2, maxHits: 5 });
    expect(getMultiHitRange('Water Shuriken', ash({ transformed: true }))).toMatchObject({ minHits: 2, maxHits: 5 });
  });
  it('homebrew: a custom move_override gated on check_ability (homebrew could already)', () => {
    const Star = { ...mv('Star', 'water', 'special', 15), custom: true, priority: 0, flags: ['protect'], triggers: [
      { event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'multi_hit_move', parameters: { min_hits: 2, max_hits: 5 } }] },
      { event: { id: 'passive', parameters: {} }, conditions: [{ id: 'check_ability', parameters: { target: 'self', operator: 'Equal To', value: 'battle-bond' } }],
        actions: [{ id: 'move_override', parameters: { hits: 3 } }] }] };
    expect(getMultiHitRange('Star', mon('a', 'player', { ability_id: 'battle-bond', moves_details: { Star } }))).toMatchObject({ minHits: 3 });
    expect(getMultiHitRange('Star', mon('a', 'player', { moves_details: { Star } }))).toMatchObject({ minHits: 2, maxHits: 5 });
  });
});

describe('breaksProtect lifts Wide / Quick Guard; Hyperspace Fury is Hoopa-Unbound\'s (PS sim/battle-actions.ts hitStepBreakProtect, hyperspacefury.onTry)', () => {
  const guarded = (g: string) => ({ field_effects: { opponentSideConditions: { [g]: 1 } } });
  it('official: Feint gets through Quick Guard and removes it (and Wide Guard) for the rest of the turn: floor(22 * 30 / 50) + 2 = 15', () => {
    const r = turn('Feint', {}, {}, guarded('Quick Guard'));
    expect(200 - r.f.current_hp).toBe(15);
    expect(r.logs.some(l => l.includes('broke through Quick Guard'))).toBe(true);
    expect(turn('Feint', {}, {}, guarded('Wide Guard')).logs.some(l => l.includes('broke through Wide Guard'))).toBe(true);
    // Tackle doesn't break the guards
    expect(turn('Tackle', {}, {}, guarded('Quick Guard')).logs.some(l => l.includes('broke through'))).toBe(false);
  });
  it('official: Hyperspace Fury fails unless the user is Hoopa-Unbound', () => {
    expect(turn('Hyperspace Fury', { species_id: 'hoopa' }).f.current_hp).toBe(200);
    expect(turn('Hyperspace Fury', { species_id: 'hoopa-unbound' }).f.current_hp).toBeLessThan(200);
  });
  it('homebrew: a custom move only one species can use (check_species Not Equal To + move_fails; homebrew could already)', () => {
    const Rift = { ...mv('Rift', 'dark', 'physical', 100), custom: true, priority: 0, flags: [], triggers: [
      { event: { id: 'passive', parameters: {} }, conditions: [{ id: 'check_species', parameters: { target: 'self', operator: 'Not Equal To', species_id: 'hoopa-unbound' } }], actions: [{ id: 'move_fails', parameters: {} }] }] };
    expect(turn('Rift', { species_id: 'hoopa', moves_details: { ...moves, Rift } }).f.current_hp).toBe(200);
  });
});
