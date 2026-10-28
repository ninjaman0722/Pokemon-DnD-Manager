// Battle-mechanics audit fixes (DOCS/ps-audit/2026-10/BATTLE.md G1-G16). L50, base 100 everywhere (stat 120): a Water
// user vs a Normal target, so a neutral non-STAB hit deals floor(22 * BP / 50) + 2 (unanswered damage rolls take 100).
import { describe, it, expect } from 'vitest';
import { resolveTurn, resolveReplacementEntries } from '../TurnResolver';
import { MoveMechanics } from '../data/MoveMechanics';
import { StatusMechanics } from '../data/statuses';
import { isOfficialSpecies } from '../officialSpecies';
import { applyFormChange, suffixedSpecies } from '../formChange';
import { formChangeTargets } from '../formTargets';
import { disabledMoveReason, getTargetOptions, mustStruggle, spreadTargetsKey } from '../battleSetup';
import { previewTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const mv = (name: string, type: string, category: string, power: number, accuracy: number | null = 100, extra: Record<string, any> = {}) =>
  ({ name, type, category, power, accuracy, pp: 10, max_pp: 10, ...extra });
const moves: Record<string, any> = {
  Splash: mv('Splash', 'normal', 'status', 0, null), Tackle: mv('Tackle', 'normal', 'physical', 40),
  'Knock Off': mv('Knock Off', 'dark', 'physical', 65), 'Thunder Wave': mv('Thunder Wave', 'electric', 'status', 0, 90),
  Fly: mv('Fly', 'flying', 'physical', 90, 95), 'Solar Beam': mv('Solar Beam', 'grass', 'special', 120),
  'U-turn': mv('U-turn', 'bug', 'physical', 70), 'Close Combat': mv('Close Combat', 'fighting', 'physical', 120),
  Recover: mv('Recover', 'normal', 'status', 0, null), Roost: mv('Roost', 'flying', 'status', 0, null),
  'Stomping Tantrum': mv('Stomping Tantrum', 'ground', 'physical', 75), 'Pollen Puff': mv('Pollen Puff', 'bug', 'special', 90), 'Shell Smash': mv('Shell Smash', 'normal', 'status', 0, null), 'Draco Meteor': mv('Draco Meteor', 'dragon', 'special', 130, 90), 'Baton Pass': mv('Baton Pass', 'normal', 'status', 0, null),
  Earthquake: mv('Earthquake', 'ground', 'physical', 100, 100, { target: 'all-other-pokemon' }),
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: side === 'player' ? ['water'] : ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { ...stats, speed: side === 'player' ? 150 : 100 }, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const selfMoves = ['Recover', 'Roost', 'Shell Smash', 'Baton Pass', 'Splash'];
const turn = (move: string, user: Record<string, any> = {}, foe: Record<string, any> = {}, session: any = {}) => {
  const a = mon('a', 'player', user), f = mon('f', 'opponent', foe);
  const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'], ...session,
    queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: [selfMoves.includes(move) ? 'a' : 'f'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] } } }, {});
  const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
  return { res, a: get('a'), f: get('f'), dealt: 200 - get('f').current_hp, logs: res.logs as string[] };
};

describe('G4: Knock Off 1.5x against a removable item (PS data/moves.ts knockoff.onBasePower)', () => {
  it('official: 65 BP -> modify(65, 1.5) = 97 BP -> 44 vs a Leftovers holder; 30 with no item; the item is knocked off', () => {
    const held = turn('Knock Off', {}, { held_item_id: 'leftovers' });
    expect([held.dealt, held.f.held_item_id || null]).toEqual([44, null]);
    expect(turn('Knock Off').dealt).toBe(30);
  });
  it('official: no boost when the item can\'t be taken (singleEvent TakeItem: a Mega Stone on its own species)', () => {
    expect(turn('Knock Off', {}, { species_id: 'charizard', held_item_id: 'charizardite-x' }).dealt).toBe(30);
  });
  it('official: Sticky Hold blocks the removal but not the boost (it is the ability\'s onTakeItem, not the item\'s)', () => {
    const r = turn('Knock Off', {}, { held_item_id: 'expert-belt', ability_id: 'sticky-hold' });
    expect([r.dealt, r.f.held_item_id]).toEqual([44, 'expert-belt']);
  });
  it('homebrew: a custom move with the same rule (holds a removable item -> 1.5x base power)', () => {
    const Swipe = { ...mv('Swipe', 'dark', 'physical', 65), id: 'swipe', custom: true, priority: 0, flags: ['protect'],
      triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [{ id: 'check_held_item', parameters: { target: 'target', operator: 'Removable Item' } }],
        actions: [{ id: 'multiply_base_power', parameters: { multiplier: 1.5 } }] }] };
    const md = { moves_details: { ...moves, Swipe } };
    expect([turn('Swipe', md, { held_item_id: 'expert-belt' }).dealt, turn('Swipe', md).dealt]).toEqual([44, 30]);
    expect(MoveMechanics['knock-off']).toBeDefined();
  });
});

describe('G3: status moves with ignoreImmunity: false check type immunity (PS data/moves.ts thunderwave, sim/battle-actions.ts hitStepTypeImmunity)', () => {
  const par = (c: any) => c.status_conditions.some((x: any) => /paraly/i.test(x.type));
  it('official: Thunder Wave doesn\'t affect a Ground type, and asks no hit roll (type immunity comes before accuracy)', () => {
    const r = turn('Thunder Wave', {}, { types: ['ground'] });
    expect(par(r.f)).toBe(false);
    expect(r.res.rolls.some((x: any) => x.key.startsWith('willHit_a'))).toBe(false);
    expect(r.logs.some(l => l.includes("doesn't affect f"))).toBe(true);
  });
  it('official: Thunder Wave still paralyzes a Normal type (90% hit roll), and an Electric type stays immune (status_immunities)', () => {
    const r = turn('Thunder Wave');
    expect([par(r.f), r.res.rolls.some((x: any) => x.key.startsWith('willHit_a'))]).toEqual([true, true]);
    expect(par(turn('Thunder Wave', {}, { types: ['electric'] }).f)).toBe(false);
  });
  it('homebrew: a custom Electric status move opts in with ignoreImmunity: false; without it the Ground type is paralyzed', () => {
    const rule = [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'target', status_name: 'paralysis', chance: 100 } }] }];
    const hb = (name: string, extra: Record<string, any>) => ({ ...mv(name, 'electric', 'status', 0, null), id: name.toLowerCase(), custom: true, priority: 0, flags: ['protect'], triggers: rule, ...extra });
    const md = { moves_details: { ...moves, Jolt: hb('Jolt', { ignoreImmunity: false }), Buzz: hb('Buzz', {}) } };
    expect([par(turn('Jolt', md, { types: ['ground'] }).f), par(turn('Buzz', md, { types: ['ground'] }).f)]).toEqual([false, true]);
  });
});

describe('G2: a two-turn move locks the user in (PS data/conditions.ts twoturnmove.onLockMove; test/sim/misc/twoturnmoves.js)', () => {
  /** Turn 1 `first`, turn 2 the player queues `second` (or a switch); f Tackles a both turns. */
  const twoTurns = (first: string, second: any, aExtra: Record<string, any> = {}) => {
    const a = mon('a', 'player', aExtra), f = mon('f', 'opponent'), b = mon('b', 'player');
    const q = (aAction: any) => ({ a: { pokemonId: 'a', ...aAction }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Tackle', targetIds: ['a'] } });
    const r1 = resolveTurn([a, f], [a, f, b], { active_pokemon_ids: ['a', 'f'], queued_actions: q({ type: 'FIGHT', moveName: first, targetIds: ['f'] }) }, {});
    const a1 = r1.updatedCombatants!.find((c: any) => c.id === 'a'), f1 = r1.updatedCombatants!.find((c: any) => c.id === 'f');
    const r2 = resolveTurn([a1, f1], [a1, f1, b], { ...r1.sessionUpdates, active_pokemon_ids: ['a', 'f'], queued_actions: q(second) }, {});
    const get = (id: string) => r2.updatedCombatants!.find((c: any) => c.id === id);
    return { a1, f1, r2, a: get('a'), f: get('f'), logs: r2.logs as string[] };
  };
  it('official: Fly turn 2 with Tackle queued -> Fly hits (90 BP: 41) and a is hittable again (f\'s Tackle 28 lands)', () => {
    const t = twoTurns('Fly', { type: 'FIGHT', moveName: 'Tackle', targetIds: ['f'] });
    expect(t.f1.current_hp).toBe(200);
    expect(t.logs.some(l => /a used Tackle/.test(l))).toBe(false);
    // f (Normal) takes Fly 90 BP from a Water user: floor(22 * 90 / 50) + 2 = 41; a takes f's STAB Tackle on turn 2: 28
    expect([200 - t.f.current_hp, 200 - t.a.current_hp]).toEqual([41, 28]);
    expect(t.a.status_conditions.some((s: any) => /semi_invulnerable|charging/.test(s.type))).toBe(false);
  });
  it('official: the charged Solar Beam fires on turn 2 even when a switch was queued (a hard lock traps: sim/pokemon.ts getMoveRequestData)', () => {
    const t = twoTurns('Solar Beam', { type: 'SWITCH', newPokemonId: 'b' });
    // 120 BP, no STAB: floor(22 * 120 / 50) + 2 = 54
    expect([200 - t.f.current_hp, t.r2.sessionUpdates.active_pokemon_ids?.includes('a') ?? true]).toEqual([54, true]);
  });
  it('official: while charging, every other move is greyed out (Locked) and the charged move is not', () => {
    const { a1 } = twoTurns('Solar Beam', { type: 'FIGHT', moveName: 'Solar Beam', targetIds: ['f'] });
    expect([disabledMoveReason(a1, 'Tackle'), disabledMoveReason(a1, 'Solar Beam')]).toEqual(['Locked', null]);
  });
  it('official: the second turn uses no PP (PS runMove: a locked move skips deductPP)', () => {
    const t = twoTurns('Solar Beam', { type: 'FIGHT', moveName: 'Solar Beam', targetIds: ['f'] });
    const pp = (c: any) => c.moves_details['Solar Beam'].pp;
    expect([pp(t.a1), pp(t.a)]).toEqual([9, 9]);
  });
  it('homebrew: a custom charge_move is locked in the same way', () => {
    const Burrow = { ...mv('Burrow', 'ground', 'physical', 80), id: 'burrow', custom: true, priority: 0, flags: ['protect', 'contact'],
      triggers: [{ event: { id: 'on_before_move', parameters: {} }, conditions: [], actions: [{ id: 'charge_move', parameters: { charge_turns: 1, semi_invulnerable: 'underground', charge_message: 'burrowed!' } }] }] };
    const t = twoTurns('Burrow', { type: 'FIGHT', moveName: 'Tackle', targetIds: ['f'] }, { moves_details: { ...moves, Burrow } });
    // 80 BP Ground, no STAB: floor(22 * 80 / 50) + 2 = 37
    expect([200 - t.f.current_hp, t.a.status_conditions.length]).toEqual([37, 0]);
  });
});

describe('G1: pivots switch out right after their action (PS sim/battle.ts runAction: switchFlag -> mid-turn switch request)', () => {
  const fight = (id: string, moveName: string, target: string) => ({ pokemonId: id, type: 'FIGHT', moveName, targetIds: [target] });
  const run = (active: any[], bench: any[], actions: Record<string, any>, answers: Record<string, any> = {}) => {
    const res = resolveTurn(active, [...active, ...bench], { active_pokemon_ids: active.map(c => c.id), queued_actions: actions }, answers);
    const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
    return { res, get, ids: res.sessionUpdates.active_pokemon_ids, logs: res.logs as string[] };
  };
  it('official: fast U-turn (data/moves.ts uturn selfSwitch) -> the replacement is in before the foe\'s Tackle and takes it', () => {
    const t = run([mon('a', 'player'), mon('f', 'opponent')], [mon('b', 'player')], { a: fight('a', 'U-turn', 'f'), f: fight('f', 'Tackle', 'a') });
    // U-turn 70 BP, no STAB: floor(22 * 70 / 50) + 2 = 32; f's STAB Tackle on b: psModify(19, 1.5) = 28
    expect([200 - t.get('f').current_hp, t.get('a').current_hp, 200 - t.get('b').current_hp]).toEqual([32, 200, 28]);
    expect([t.ids, t.res.sessionUpdates.phase]).toEqual([['b', 'f'], 'ACTION_SELECTION']);
  });
  it('official: with two on the bench the trainer\'s pick is asked (pivotSwitch_<id>) and the answer comes in', () => {
    const active = [mon('a', 'player'), mon('f', 'opponent')], bench = [mon('b', 'player'), mon('c', 'player')];
    const acts = { a: fight('a', 'U-turn', 'f'), f: fight('f', 'Tackle', 'a') };
    const roll = run(active, bench, acts).res.rolls.find((r: any) => r.key === 'pivotSwitch_a');
    expect(roll?.choices?.map((c: any) => c.value)).toEqual(['b', 'c']);
    const t = run(active, bench, acts, { pivotSwitch_a: 'c' });
    expect([t.ids, 200 - t.get('c').current_hp]).toEqual([['c', 'f'], 28]);
  });
  it('official: in a multi battle the pick is only from the pivot\'s own trainer (PS sim/side.ts: each player switches in from their own team)', () => {
    const ash = { owner_id: 'ash' }, misty = { owner_id: 'misty' };
    const active = [mon('a', 'player', ash), mon('z', 'player', misty), mon('f', 'opponent')];
    const acts = { a: fight('a', 'U-turn', 'f'), z: fight('z', 'Splash', 'z'), f: fight('f', 'Splash', 'f') };
    const roll = run(active, [mon('b', 'player', ash), mon('m', 'player', misty), mon('c', 'player', ash)], acts).res.rolls.find((r: any) => r.key === 'pivotSwitch_a');
    expect(roll?.choices?.map((c: any) => c.value)).toEqual(['b', 'c']);
    // only the partner has a Pokémon left: a can't switch (PS canSwitch counts the player's own team)
    expect(run(active, [mon('m', 'player', misty)], acts).ids).toEqual(['a', 'z', 'f']);
  });
  it('official: Eject Button in doubles (data/items.ts ejectbutton): the replacement takes the second Tackle', () => {
    const t = run([mon('a', 'player'), mon('b', 'player'), mon('f', 'opponent', { held_item_id: 'eject-button' }), mon('g', 'opponent')], [mon('h', 'opponent')],
      { a: fight('a', 'Tackle', 'f'), b: fight('b', 'Tackle', 'f'), f: fight('f', 'Splash', 'f'), g: fight('g', 'Splash', 'g') });
    // a Water user's Tackle on a Normal foe, no STAB: 19 each
    expect([200 - t.get('f').current_hp, 200 - t.get('h').current_hp]).toEqual([19, 19]);
    expect(t.ids).toEqual(['a', 'b', 'h', 'g']);
  });
  it('official: Baton Pass +2 Atk arrives before the foe moves; the receiver takes the Tackle', () => {
    const t = run([mon('a', 'player', { stat_stages: { attack: 2 } }), mon('f', 'opponent')], [mon('b', 'player')], { a: fight('a', 'Baton Pass', 'a'), f: fight('f', 'Tackle', 'a') });
    expect([t.get('b').stat_stages.attack, 200 - t.get('b').current_hp, t.get('a').current_hp]).toEqual([2, 28, 200]);
  });
  it('official: the residuals land on the replacement, not the pivot (Leftovers +12 on b; a\'s poison doesn\'t tick on the bench)', () => {
    const t = run([mon('a', 'player', { status_conditions: [{ type: 'Poisoned' }] }), mon('f', 'opponent')], [mon('b', 'player', { current_hp: 100, held_item_id: 'leftovers' })],
      { a: fight('a', 'U-turn', 'f'), f: fight('f', 'Tackle', 'a') });
    // b: 100 - 28 + floor(200 / 16) = 84
    expect([t.get('b').current_hp, t.get('a').current_hp]).toEqual([84, 200]);
  });
  it('homebrew: a custom pivot_move switches out at once in the same way', () => {
    const Hop = { ...mv('Hop', 'bug', 'physical', 70), id: 'hop', custom: true, priority: 0, flags: ['protect'],
      triggers: [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'pivot_move', parameters: { pivot_type: 'standard' } }] }] };
    const t = run([mon('a', 'player', { moves_details: { ...moves, Hop } }), mon('f', 'opponent')], [mon('b', 'player')], { a: fight('a', 'Hop', 'f'), f: fight('f', 'Tackle', 'a') });
    expect([t.ids, 200 - t.get('b').current_hp, t.get('a').current_hp]).toEqual([['b', 'f'], 28, 200]);
  });
});

describe('G7: Neutralizing Gas stops an entering Intimidate (PS data/abilities.ts neutralizinggas, onSwitchInPriority 2; pokemon.ignoringAbility)', () => {
  /** a (player) and f (opponent) enter together (turns_on_field unset); f's Intimidate vs a's ability */
  const leads = (aExtra: Record<string, any>) => {
    const a = mon('a', 'player', { turns_on_field: undefined, ...aExtra }), f = mon('f', 'opponent', { ability_id: 'intimidate', turns_on_field: undefined });
    const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'], queued_actions: {} }, {});
    return res.updatedCombatants!.find((c: any) => c.id === 'a');
  };
  it('official: both leads enter; the Gas holder\'s Attack is unchanged (test/sim/abilities/neutralizinggas.js); without Gas, -1', () => {
    expect(leads({ ability_id: 'neutralizing-gas' }).stat_stages.attack || 0).toBe(0);
    expect(leads({}).stat_stages.attack).toBe(-1);
  });
  it('official: the Gas holder is already out and an Intimidate Pokémon switches in: still nothing', () => {
    const a = mon('a', 'player', { ability_id: 'neutralizing-gas' }), f = mon('f', 'opponent'), g = mon('g', 'opponent', { ability_id: 'intimidate' });
    const res = resolveTurn([a, f], [a, f, g], { active_pokemon_ids: ['a', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Splash', targetIds: ['a'] }, f: { pokemonId: 'f', type: 'SWITCH', newPokemonId: 'g' } } }, {});
    expect(res.updatedCombatants!.find((c: any) => c.id === 'a').stat_stages.attack || 0).toBe(0);
  });
  it('homebrew: a custom ability with suppress_field_abilities does the same', () => {
    const custom_ability = { name: 'Smog Cloud', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'suppress_field_abilities', parameters: {} }] }] };
    expect(leads({ ability_id: 'smog-cloud', custom_ability }).stat_stages.attack || 0).toBe(0);
  });
});

describe('G8: White Herb undoes the holder\'s own drops (PS data/items.ts whiteherb.onAnyAfterMove; test/sim/items/whiteherb.js)', () => {
  it('official: Close Combat -> Def / SpD back to 0 and the herb is used up; Draco Meteor\'s -2 SpA too', () => {
    const cc = turn('Close Combat', { held_item_id: 'white-herb' });
    expect([cc.a.stat_stages.defense || 0, cc.a.stat_stages['special-defense'] || 0, !!cc.a.held_item_consumed]).toEqual([0, 0, true]);
    expect(turn('Draco Meteor', { held_item_id: 'white-herb' }).a.stat_stages['special-attack'] || 0).toBe(0);
    // without the herb the drops stay
    expect(turn('Close Combat').a.stat_stages.defense).toBe(-1);
  });
  it('official: Shell Smash keeps the +2s and loses the -1s (whiteherb restores only negative boosts)', () => {
    const a = mon('a', 'player', { held_item_id: 'white-herb' }), f = mon('f', 'opponent');
    const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Shell Smash', targetIds: ['a'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] } } }, {});
    const st = res.updatedCombatants!.find((c: any) => c.id === 'a').stat_stages;
    expect([st.attack, st['special-attack'], st.speed, st.defense || 0, st['special-defense'] || 0]).toEqual([2, 2, 2, 0, 0]);
  });
  it('homebrew: a custom item with the same on_stat_drop rule', () => {
    const charm = { held_item_id: 'hb-charm', custom_held_item: { name: 'Charm', triggers: [{ event: { id: 'on_stat_drop', parameters: {} },
      conditions: [{ id: 'check_stat_stage', parameters: { target: 'self', stat: 'any', operator: 'Less Than', stage: 0 } }],
      actions: [{ id: 'restore_lowered_stats', parameters: { target: 'self' } }] }] } };
    expect(turn('Close Combat', charm).a.stat_stages.defense || 0).toBe(0);
  });
});

describe('G12: a single-target move can be aimed at the ally (PS target normal / any: data/moves.ts healpulse, pollenpuff)', () => {
  const field = [mon('a', 'player'), mon('b', 'player'), mon('f', 'opponent'), mon('g', 'opponent')];
  it('official: getTargetOptions(selected-pokemon) lists the foes first, then the ally, never the user', () => {
    expect(getTargetOptions('selected-pokemon', field[0], field).potentialIds).toEqual(['f', 'g', 'b']);
  });
  it('official: Pollen Puff on the ally heals floor(200 / 2) = 100 and deals no damage (pollenpuff.onTryHit / onHit)', () => {
    const b = { ...field[1], current_hp: 80 };
    const res = resolveTurn([field[0], b, field[2], field[3]], [field[0], b, field[2], field[3]], { active_pokemon_ids: ['a', 'b', 'f', 'g'],
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Pollen Puff', targetIds: ['b'] } } }, {});
    expect(res.updatedCombatants!.find((c: any) => c.id === 'b').current_hp).toBe(180);
  });
  it('homebrew: a custom selected-pokemon move can pick the ally too', () => {
    expect(getTargetOptions('selected-pokemon', field[1], field).potentialIds).toContain('a');
  });
});

describe('G6: PP is enforced and Struggle exists (PS sim/side.ts chooseMove, data/moves.ts struggle, sim/battle-actions.ts runMove)', () => {
  const noPP = (names: string[]) => Object.fromEntries(Object.entries(moves).map(([k, m]) => [k, names.includes(k) ? { ...m, pp: 0 } : m]));
  it('official: a 0-PP move is greyed out ("No PP"); with every move at 0 the Pokémon must Struggle', () => {
    const some = mon('a', 'player', { moves_details: noPP(['Tackle']), moveset: ['Tackle', 'Splash'] });
    expect([disabledMoveReason(some, 'Tackle'), disabledMoveReason(some, 'Splash'), mustStruggle(some)]).toEqual(['No PP', null, false]);
    const none = mon('a', 'player', { moves_details: { Tackle: { ...moves.Tackle, pp: 0 }, Splash: { ...moves.Splash, pp: 0 } } });
    expect(mustStruggle(none)).toBe(true);
  });
  it('official: a 0-PP move that was queued anyway fails (runMove: cant nopp)', () => {
    const r = turn('Tackle', { moves_details: noPP(['Tackle']) });
    expect([r.dealt, r.logs.some(l => /no PP left for Tackle/.test(l))]).toEqual([0, true]);
  });
  it('official: all at 0 PP -> Struggle: typeless 50 BP hits a Ghost for floor(22 * 50 / 50) + 2 = 24, recoil round(200 / 4) = 50; no Struggle left in the moves', () => {
    const user = { moves_details: { Tackle: { ...moves.Tackle, pp: 0 }, Splash: { ...moves.Splash, pp: 0 } } };
    const r = turn('Tackle', user, { types: ['ghost'] });
    expect([r.dealt, r.a.current_hp]).toEqual([24, 150]);
    expect(Object.keys(r.a.moves_details)).toEqual(['Tackle', 'Splash']);
  });
  it('official: Struggle KOs a 1-HP Wonder Guard Shedinja (test/sim/moves/struggle.js)', () => {
    const user = { moves_details: { Tackle: { ...moves.Tackle, pp: 0 }, Splash: { ...moves.Splash, pp: 0 } } };
    const r = turn('Tackle', user, { types: ['bug', 'ghost'], ability_id: 'wonder-guard', current_hp: 1, max_hp: 1 });
    expect([r.f.current_hp, r.a.current_hp]).toEqual([0, 150]);
  });
  it('homebrew: a custom move at 0 PP is greyed out and fails the same way', () => {
    const Zap = { ...mv('Zap', 'electric', 'special', 40), id: 'zap', custom: true, priority: 0, flags: ['protect'], pp: 0, triggers: [] };
    const md = { moves_details: { ...moves, Zap } };
    expect(disabledMoveReason(mon('a', 'player', md), 'Zap')).toBe('No PP');
    expect(turn('Zap', md).dealt).toBe(0);
  });
});

describe('G5: speed ties are rolled (PS sim/battle.ts speedSort shuffles tied actions)', () => {
  const tied = (answers: Record<string, any> = {}, aExtra: Record<string, any> = {}) => {
    const a = mon('a', 'player', { base_stats: { ...stats }, ...aExtra }), f = mon('f', 'opponent');
    return resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Tackle', targetIds: ['f'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Tackle', targetIds: ['a'] } } }, answers);
  };
  const order = (res: any) => res.actions.map((x: any) => x.pokemonId);
  it('official: two 120-Speed Pokémon record one 50/50 roll; unanswered the first listed goes first, the answer flips it', () => {
    const res = tied();
    const rolls = res.rolls.filter((r: any) => r.key.startsWith('speedTie_'));
    expect(rolls.map((r: any) => [r.key, r.choices.map((c: any) => c.value)])).toEqual([['speedTie_a_f', ['a', 'f']]]);
    expect(order(res)).toEqual(['a', 'f']);
    expect(order(tied({ speedTie_a_f: 'f' }))).toEqual(['f', 'a']);
  });
  it('official: no roll when the Speeds differ', () => {
    expect(tied({}, { base_stats: { ...stats, speed: 150 } }).rolls.some((r: any) => r.key.startsWith('speedTie_'))).toBe(false);
  });
  it('homebrew: a custom ability that leaves Speed alone still gets the tie roll', () => {
    const custom_ability = { name: 'Drag', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'modify_stat_multiplier', parameters: { stat: 'speed', multiplier: 1 } }] }] };
    expect(tied({}, { ability_id: 'drag', custom_ability }).rolls.some((r: any) => r.key === 'speedTie_a_f')).toBe(true);
  });
});

describe('G10: faint replacements enter before the next turn\'s choices (PS sim/battle.ts checkFainted + runSwitch)', () => {
  it('official: an Intimidate replacement drops the foe\'s Attack in the saved state, before the next turn', () => {
    const a = mon('a', 'player'), g = mon('g', 'opponent', { ability_id: 'intimidate', turns_on_field: undefined });
    const r = resolveReplacementEntries([a, g], [a, g], { active_pokemon_ids: ['a', 'g'], field_effects: {} });
    expect(r!.updatedCombatants.find((c: any) => c.id === 'a').stat_stages.attack).toBe(-1);
    expect(r!.statStageUpdates.a.attack).toBe(-1);
    // and it has entered: the next resolve doesn't run its entry again
    expect(r!.updatedCombatants.find((c: any) => c.id === 'g').turns_on_field).toBe(0);
  });
  it('official: a Drought replacement sets Sun; Stealth Rock hits it on the way in (1/8 of 200 = 25, neutral)', () => {
    const a = mon('a', 'player'), g = mon('g', 'opponent', { ability_id: 'drought', turns_on_field: undefined });
    const r = resolveReplacementEntries([a, g], [a, g], { active_pokemon_ids: ['a', 'g'], field_effects: { opponentHazards: { 'Stealth Rock': 1 } } });
    expect(String(r!.sessionUpdates.field_effects.weather)).toMatch(/sun/i);
    expect(r!.hpUpdates.g).toBe(175);
  });
  it('official: nothing waiting -> null (nothing to save)', () => {
    expect(resolveReplacementEntries([mon('a', 'player'), mon('f', 'opponent')], [], { active_pokemon_ids: ['a', 'f'] })).toBeNull();
  });
  it('homebrew: a custom on_enter_field ability runs at the replacement too', () => {
    const custom_ability = { name: 'Glare', triggers: [{ event: { id: 'on_enter_field', parameters: {} }, conditions: [],
      actions: [{ id: 'modify_stat', parameters: { target: 'all_enemies', stat: 'Speed', stages: -1 } }] }] };
    const a = mon('a', 'player'), g = mon('g', 'opponent', { ability_id: 'glare', custom_ability, turns_on_field: undefined });
    const r = resolveReplacementEntries([a, g], [a, g], { active_pokemon_ids: ['a', 'g'], field_effects: {} });
    expect(r!.updatedCombatants.find((c: any) => c.id === 'a').stat_stages.speed).toBe(-1);
  });
});

describe('G14: Magic Room stops end-of-turn item effects (PS sim/pokemon.ts ignoringItem; test/sim/moves/magicroom.js)', () => {
  const room = { field_effects: { room: 'Magic Room', room_turns: 3 } };
  it('official: Leftovers heals floor(200 / 16) = 12 normally, nothing under Magic Room', () => {
    expect(turn('Splash', { held_item_id: 'leftovers', current_hp: 100 }).a.current_hp).toBe(112);
    expect(turn('Splash', { held_item_id: 'leftovers', current_hp: 100 }, {}, room).a.current_hp).toBe(100);
  });
  it('homebrew: a custom held item with an end-of-turn heal is stopped the same way', () => {
    const custom_held_item = { name: 'Snack', triggers: [{ event: { id: 'on_turn_end', parameters: {} }, conditions: [],
      actions: [{ id: 'restore_hp', parameters: { target: 'self', heal_type: 'Flat HP', amount: '10' } }] }] };
    const user = { held_item_id: 'hb-snack', custom_held_item, current_hp: 100 };
    expect([turn('Splash', user).a.current_hp, turn('Splash', user, {}, room).a.current_hp]).toEqual([110, 100]);
  });
});

describe('G13: form changes land on real PokéAPI species rows (PS data/abilities.ts disguise / iceface / shieldsdown)', () => {
  it('official: Disguise busts mimikyu-disguised -> mimikyu-busted, Ice Face eiscue-ice -> eiscue-noice (rows in pokeapiSpecies.json)', () => {
    const r = turn('Tackle', {}, { species_id: 'mimikyu-disguised', ability_id: 'disguise', types: ['ghost', 'fairy'] });
    expect(r.f.species_id).toBe('mimikyu-busted');
    const e = turn('Tackle', {}, { species_id: 'eiscue-ice', ability_id: 'ice-face', types: ['ice'] });
    expect(e.f.species_id).toBe('eiscue-noice');
    for (const id of ['mimikyu-busted', 'eiscue-noice', 'mimikyu-totem-busted']) expect(isOfficialSpecies(id)).toBe(true);
    expect(suffixedSpecies('mimikyu-totem-disguised', '-busted')).toBe('mimikyu-totem-busted');
    expect(suffixedSpecies('cramorant', '-gulping')).toBe('cramorant-gulping');
  });
  it('official: Shields Down keeps Minior\'s colour (minior-blue-meteor <-> minior-blue), and the prefetch asks for those rows', () => {
    const r = turn('Tackle', {}, { species_id: 'minior-blue-meteor', ability_id: 'shields-down', types: ['rock', 'flying'], current_hp: 105 });
    expect(r.f.species_id).toBe('minior-blue');
    expect(formChangeTargets({ species_id: 'minior-blue-meteor', ability_id: 'shields-down' })).toContain('minior-blue');
    expect(formChangeTargets({ species_id: 'mimikyu-disguised', ability_id: 'disguise' })).toContain('mimikyu-busted');
  });
  it('homebrew: a homebrew species keeps the plain appended suffix', () => {
    const c: any = { species_id: 'hb-abc', base_stats: {}, types: ['normal'] };
    applyFormChange(c, { suffix: '-angry' });
    expect(c.species_id).toBe('hb-abc-angry');
  });
});

describe('G15: residual damage is logged with its own source, not the holder\'s ability', () => {
  it('official: sandstorm chip names the sandstorm, not Speed Boost; poison names the poison', () => {
    const sand = turn('Splash', { ability_id: 'speed-boost', types: ['water'] }, {}, { field_effects: { weather: 'Sandstorm', weather_turns: 5 } });
    // one line per residual hit (ResidualLog.test.ts): the weather's own text with the HP lost
    const line = sand.logs.find(l => /a is buffeted by the sandstorm! \(-12 HP\)/.test(l));
    expect(line).toBeDefined();
    expect(line).not.toMatch(/Speed Boost/);
    const psn = turn('Splash', { status_conditions: [{ type: 'Poisoned' }] });
    expect(psn.logs.find(l => /a is hurt by poison! \(-25 HP\)/.test(l))).not.toMatch(/None/);
  });
  it('homebrew: a custom status with an end-of-turn deal_damage names the status', () => {
    StatusMechanics['smoggy'] = [{ event: { id: 'on_turn_end', parameters: {} }, conditions: [],
      actions: [{ id: 'deal_damage', parameters: { target: 'self', damage_type: 'Flat HP', amount: '10' } }] }] as any;
    const r = turn('Splash', { status_conditions: [{ type: 'Smoggy', is_volatile: true }], ability_id: 'speed-boost' });
    delete StatusMechanics['smoggy'];
    expect(r.logs.find(l => /a took 10 damage/.test(l))).toMatch(/smoggy/i);
  });
});

describe('G9: heal moves fail at full HP (PS sim/battle-actions.ts moveHit heal check; test/sim/moves/roost.js)', () => {
  it('official: Recover at full HP fails; at 100 / 200 it heals round(200 / 2) = 100', () => {
    const full = turn('Recover');
    expect([full.a.last_move_failed, full.logs.some(l => /But it failed/.test(l))]).toEqual([true, true]);
    expect(turn('Recover', { current_hp: 100 }).a.current_hp).toBe(200);
  });
  it('official: Roost at full HP fails before its volatile, so the Flying type stays', () => {
    const r = turn('Roost', { types: ['flying'] });
    expect([r.a.types, r.a.status_conditions.length]).toEqual([['flying'], 0]);
  });
  it('official: Stomping Tantrum after the failed Recover doubles: 150 BP -> floor(22 * 150 / 50) + 2 = 68 (no STAB)', () => {
    const t1 = turn('Recover');
    const a = t1.a, f = t1.f;
    const res = resolveTurn([a, f], [a, f], { ...t1.res.sessionUpdates, active_pokemon_ids: ['a', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Stomping Tantrum', targetIds: ['f'] } } }, {});
    expect(200 - res.updatedCombatants!.find((c: any) => c.id === 'f').current_hp).toBe(68);
  });
  it('homebrew: a custom heal move keeps its own rules (no PS heal data, no automatic failure)', () => {
    const Mend = { ...mv('Mend', 'normal', 'status', 0, null), id: 'mend', custom: true, priority: 0, flags: [],
      triggers: [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'restore_hp', parameters: { target: 'self', heal_type: 'Flat HP', amount: '10' } }] }] };
    selfMoves.push('Mend');
    expect(turn('Mend', { moves_details: { ...moves, Mend } }).a.last_move_failed || false).toBe(false);
  });
});

describe('Decision 12: free-roaming spread targets (TARGET.md; PS sim/battle-actions.ts modifyDamage: spread 0.75 when targets.length > 1)', () => {
  /** a (+ ally b) uses `move` with the foes f, g, h out; `chosen` = the DM's ticked hit list (undefined = the default) */
  const quake = (chosen?: string[], move = 'Earthquake', md: Record<string, any> = moves) => {
    const active = [mon('a', 'player', { moves_details: md }), mon('b', 'player'), mon('f', 'opponent'), mon('g', 'opponent'), mon('h', 'opponent')];
    const all = ['b', 'f', 'g', 'h'];
    const session = { active_pokemon_ids: active.map(c => c.id), queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: all } } };
    const answers = chosen ? { [spreadTargetsKey('a', move)]: chosen } : {};
    const res = resolveTurn(active, active, session, answers);
    const lost = Object.fromEntries(all.map(id => [id, 200 - res.updatedCombatants!.find((c: any) => c.id === id).current_hp]));
    return { lost, preview: previewTurn(active, active, session, answers).actions.find((x: any) => x.pokemonId === 'a') };
  };
  it('official: Earthquake defaults to every other Pokémon (ally included), each at modify(46, 0.75) = 34', () => {
    const r = quake();
    expect(r.lost).toEqual({ b: 34, f: 34, g: 34, h: 34 });
    expect(r.preview?.spread?.candidates.map((c: any) => c.id)).toEqual(['b', 'f', 'g', 'h']);
    expect(r.preview?.spread?.key).toBe('spreadTargets_a_Earthquake');
  });
  it('official: the DM unticks two (out of range on the map): the other two take 34 each (still a spread hit)', () => {
    const r = quake(['g', 'b']);
    expect(r.lost).toEqual({ b: 34, f: 0, g: 34, h: 0 });
    expect(r.preview?.spread?.selected).toEqual(['b', 'g']);
  });
  it('official: unticked down to one target: no spread modifier, floor(22 * 100 / 50) + 2 = 46', () => {
    expect(quake(['f']).lost).toEqual({ b: 0, f: 46, g: 0, h: 0 });
  });
  it('homebrew: a custom all-opponents move takes the DM\'s list the same way', () => {
    const Tremor = { ...mv('Tremor', 'ground', 'physical', 100, 100, { target: 'all-opponents' }), id: 'tremor', custom: true, priority: 0, flags: ['protect'] };
    const md = { ...moves, Tremor };
    expect(quake(undefined, 'Tremor', md).lost).toEqual({ b: 0, f: 34, g: 34, h: 34 });
    expect(quake(['h'], 'Tremor', md).lost).toEqual({ b: 0, f: 0, g: 0, h: 46 });
  });
  it('official: no slot cap on targets: in a 6 v 6 a single-target move can pick any of the 11 others, allies included', () => {
    const active = [...[1, 2, 3, 4, 5, 6].map(n => mon(`p${n}`, 'player')), ...[1, 2, 3, 4, 5, 6].map(n => mon(`o${n}`, 'opponent'))];
    const opts = getTargetOptions('selected-pokemon', active[0], active);
    expect(opts.potentialIds.length).toBe(11);
    expect(getTargetOptions('all-other-pokemon', active[0], active).initialSelected.length).toBe(11);
  });
});
