// Wave 5 close-out: the last open / PARTLY MED findings (PS data/*.ts, cited per test). L50, base 100, 200 max HP everywhere.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { AbilityMechanics } from '../data/abilities';
import { CustomItemData } from '../psMoves';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const status = (name: string, extra: Record<string, any> = {}) => ({ name, type: 'normal', category: 'status', power: 0, accuracy: null, ...extra });
const moves: Record<string, any> = {
  Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 },
  Splash: status('Splash')
};
const hbMove = (name: string, actions: any[], extra: Record<string, any> = {}) => status(name, {
  id: name.toLowerCase().replace(/ /g, '-'), custom: true, priority: 0, flags: [],
  triggers: [{ event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } }, conditions: [], actions }], ...extra
});
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const turn = (active: any[], plan: Record<string, [string, string]>, answers: Record<string, any> = {}, session: Record<string, any> = {}, all?: any[]) => {
  const queued_actions = Object.fromEntries(Object.entries(plan).map(([id, [moveName, t]]) => [id, { pokemonId: id, type: 'FIGHT', moveName, targetIds: [t] }]));
  const res = resolveTurn(active, all || active, { active_pokemon_ids: active.map(c => c.id), queued_actions, ...session }, answers);
  return Object.assign((id: string) => res.updatedCombatants!.find((c: any) => c.id === id), { res });
};
const has = (c: any, re: RegExp) => (c.status_conditions || []).some((s: any) => re.test(s.type));
void has;

describe('Aqua Ring / Ingrain heal 1/16 at the end of every turn (PS data/moves.ts aquaring / ingrain condition.onResidual heal(baseMaxhp / 16); data/items.ts bigroot.onTryHeal)', () => {
  const healMoves = { ...moves, 'Aqua Ring': status('Aqua Ring', { type: 'water' }), Ingrain: status('Ingrain', { type: 'grass' }) };
  const use = (move: string, extra: Record<string, any> = {}) =>
    turn([mon('a', 'player', { current_hp: 100, moves_details: healMoves, ...extra }), mon('f', 'opponent')], { a: [move, 'a'] });
  it('official: Aqua Ring heals floor(200 / 16) = 12 the same turn', () => {
    const get = use('Aqua Ring');
    expect(has(get('a'), /aqua ring/i)).toBe(true);
    expect(get('a').current_hp).toBe(112);
  });
  it('official: Big Root makes it modify(12, 5324/4096) = 16', () => {
    expect(use('Aqua Ring', { held_item_id: 'big-root' })('a').current_hp).toBe(116);
  });
  it('official: Ingrain heals 12 and keeps the user from switching out', () => {
    const get = use('Ingrain');
    expect(get('a').current_hp).toBe(112);
    const a = get('a');
    const res = resolveTurn([a, mon('f', 'opponent')], [a, mon('f', 'opponent'), mon('x', 'player')], { active_pokemon_ids: ['a', 'f'], queued_actions: { a: { pokemonId: 'a', type: 'SWITCH', newPokemonId: 'x' } } }, {});
    expect(res.logs.some((l: string) => l.includes('switched out'))).toBe(false);
  });
  it('official: Ingrain grounds a Flying type (Earthquake hits it: floor(22 * 100 / 50) + 2 = 46)', () => {
    const quake = { Earthquake: { name: 'Earthquake', type: 'ground', category: 'physical', power: 100, accuracy: 100 } };
    const bird = mon('b', 'player', { types: ['flying'], status_conditions: [{ type: 'Ingrain', is_volatile: true }] });
    const get = turn([bird, mon('d', 'opponent', { moves_details: quake })], { d: ['Earthquake', 'b'] });
    expect(get('b').current_hp).toBe(200 - 46 + 12);
  });
  it('homebrew: a custom move applying Aqua Ring does the same', () => {
    const ring = { Ring: hbMove('Ring', [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Aqua Ring' } }]) };
    expect(turn([mon('a', 'player', { current_hp: 100, moves_details: ring }), mon('f', 'opponent')], { a: ['Ring', 'a'] })('a').current_hp).toBe(112);
  });
});

describe('Screens: Reflect / Light Screen / Aurora Veil (PS data/moves.ts reflect / lightscreen / auroraveil condition.onAnyModifyDamage, durationCallback lightclay; brickbreak / psychicfangs onTryHit; defog onHit)', () => {
  // Tackle with STAB, max roll: floor(22 * 40 / 50) + 2 = 19, modify(19, 1.5) = 28. Ember (no STAB) = 19.
  const ember = { Ember: { name: 'Ember', type: 'fire', category: 'special', power: 40, accuracy: 100 } };
  const hit = (move: string, sideConditions: Record<string, any>, extra: { allies?: boolean; answers?: Record<string, any> } = {}) => {
    const active = [mon('a', 'opponent', { moves_details: { ...moves, ...ember } }), mon('t', 'player'), ...(extra.allies ? [mon('u', 'player')] : [])];
    const get = turn(active, { a: [move, 't'] }, extra.answers || {}, { field_effects: { playerSideConditions: sideConditions } });
    return 200 - get('t').current_hp;
  };
  it('official: Reflect halves a physical hit: modify(28, 0.5) = 14; Light Screen leaves it alone', () => {
    expect(hit('Tackle', {})).toBe(28);
    expect(hit('Tackle', { Reflect: 3 })).toBe(14);
    expect(hit('Tackle', { 'Light Screen': 3 })).toBe(28);
  });
  it('official: Light Screen halves a special hit: modify(19, 0.5) = 9', () => {
    expect(hit('Ember', { 'Light Screen': 3 })).toBe(9);
  });
  it('official: doubles (2 on the side) use 2732/4096: modify(28, 2732/4096) = 19', () => {
    expect(hit('Tackle', { Reflect: 3 }, { allies: true })).toBe(19);
  });
  it('official: a crit ignores it: floor(19 * 1.5) = 28, modify(28, 1.5) = 42', () => {
    expect(hit('Tackle', { Reflect: 3 }, { answers: { isCrit_a_with_Tackle_on_t: true } })).toBe(42);
  });
  it('official: Aurora Veil covers both categories once (with Reflect up a physical hit is still only halved)', () => {
    expect(hit('Tackle', { 'Aurora Veil': 3 })).toBe(14);
    expect(hit('Ember', { 'Aurora Veil': 3 })).toBe(9);
    expect(hit('Tackle', { 'Aurora Veil': 3, Reflect: 3 })).toBe(14);
  });
  const setUp = (move: string, extra: Record<string, any> = {}, weather?: string) => {
    const active = [mon('a', 'player', { moves_details: { [move]: status(move, { type: 'psychic' }) }, ...extra }), mon('f', 'opponent')];
    const res = resolveTurn(active, active, { active_pokemon_ids: ['a', 'f'], field_effects: weather ? { weather } : {}, queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['a'] } } }, {});
    return res.sessionUpdates.field_effects.playerSideConditions || {};
  };
  it('official: the moves set 5 turns (4 left after this one), 8 with Light Clay; Aurora Veil fails without hail / snow', () => {
    expect(setUp('Reflect')).toEqual({ Reflect: 4 });
    expect(setUp('Light Screen', { held_item_id: 'light-clay' })).toEqual({ 'Light Screen': 7 });
    expect(setUp('Aurora Veil')).toEqual({});
    expect(setUp('Aurora Veil', {}, 'Snow')).toEqual({ 'Aurora Veil': 4 });
    expect(setUp('Safeguard')).toEqual({ Safeguard: 4 });
    expect(setUp('Mist')).toEqual({ Mist: 4 });
  });
  it('official: Brick Break shatters the screens before it hits (Fighting 75 into Normal: (floor(22 * 75 / 50) + 2) x 2 = 70)', () => {
    const bb = { 'Brick Break': { name: 'Brick Break', type: 'fighting', category: 'physical', power: 75, accuracy: 100 } };
    const active = [mon('a', 'opponent', { moves_details: bb }), mon('t', 'player')];
    const get = turn(active, { a: ['Brick Break', 't'] }, {}, { field_effects: { playerSideConditions: { Reflect: 3, 'Light Screen': 3, Tailwind: 2 } } });
    expect(200 - get('t').current_hp).toBe(70);
    expect(get.res.sessionUpdates.field_effects.playerSideConditions).toEqual({ Tailwind: 1 });
  });
  it('official: Defog clears the target side\'s screens, Safeguard and Mist', () => {
    const defog = { Defog: status('Defog', { type: 'flying' }) };
    const get = turn([mon('a', 'opponent', { moves_details: defog }), mon('t', 'player')], { a: ['Defog', 't'] }, {}, { field_effects: { playerSideConditions: { Reflect: 3, Safeguard: 3, Mist: 3 } } });
    expect(get.res.sessionUpdates.field_effects.playerSideConditions).toEqual({});
  });
  it('homebrew: custom moves with set_side_condition Reflect / remove_side_conditions do the same', () => {
    const wall = { Wall: hbMove('Wall', [{ id: 'set_side_condition', parameters: { condition: 'Reflect', turns: 5 } }]) };
    const active = [mon('a', 'player', { moves_details: wall, held_item_id: 'light-clay' }), mon('f', 'opponent')];
    const res = resolveTurn(active, active, { active_pokemon_ids: ['a', 'f'], field_effects: {}, queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Wall', targetIds: ['a'] } } }, {});
    expect(res.sessionUpdates.field_effects.playerSideConditions).toEqual({ Reflect: 7 });
    const smash = { Smash: { name: 'Smash', id: 'smash', custom: true, priority: 0, flags: ['contact', 'protect'], type: 'normal', category: 'physical', power: 40, accuracy: 100,
      triggers: [{ event: { id: 'on_try_hit', parameters: {} }, conditions: [], actions: [{ id: 'remove_side_conditions', parameters: { side: 'Target Side', conditions: ['Reflect'] } }] }] } };
    const get = turn([mon('a', 'opponent', { moves_details: smash }), mon('t', 'player')], { a: ['Smash', 't'] }, {}, { field_effects: { playerSideConditions: { Reflect: 3 } } });
    expect(200 - get('t').current_hp).toBe(28);
  });
});

describe('Safeguard and Mist (PS data/moves.ts safeguard.condition.onSetStatus / onTryAddVolatile; mist.condition.onTryBoost)', () => {
  const foeMoves = { ...moves, 'Will-O-Wisp': status('Will-O-Wisp', { type: 'fire', accuracy: 85 }), 'Confuse Ray': status('Confuse Ray', { type: 'ghost', accuracy: 100 }), Growl: status('Growl', { accuracy: 100 }) };
  const run = (move: string, side: Record<string, any>, foeExtra: Record<string, any> = {}) => turn(
    [mon('f', 'opponent', { moves_details: foeMoves, ...foeExtra }), mon('t', 'player')], { f: [move, 't'] },
    { 'willHit_f_with_Will-O-Wisp_on_t': true }, { field_effects: { playerSideConditions: side } })('t');
  it('official: Safeguard stops a foe\'s burn and confusion', () => {
    expect(has(run('Will-O-Wisp', {}), /burn/i)).toBe(true);
    expect(has(run('Will-O-Wisp', { Safeguard: 3 }), /burn/i)).toBe(false);
    expect(has(run('Confuse Ray', { Safeguard: 3 }), /confus/i)).toBe(false);
  });
  it('official: an Infiltrator foe gets through Safeguard', () => {
    expect(has(run('Will-O-Wisp', { Safeguard: 3 }, { ability_id: 'infiltrator' }), /burn/i)).toBe(true);
  });
  it('official: Mist stops a foe\'s drop; the user\'s own Close Combat drops still happen', () => {
    expect(run('Growl', {}).stat_stages.attack).toBe(-1);
    expect(run('Growl', { Mist: 3 }).stat_stages.attack ?? 0).toBe(0);
    const cc = { 'Close Combat': { name: 'Close Combat', type: 'fighting', category: 'physical', power: 120, accuracy: 100 } };
    const self = turn([mon('t', 'player', { moves_details: cc }), mon('f', 'opponent', { current_hp: 999, max_hp: 999 })], { t: ['Close Combat', 'f'] }, {}, { field_effects: { playerSideConditions: { Mist: 3 } } })('t');
    expect(self.stat_stages.defense).toBe(-1);
  });
});

describe('Wide Guard / Quick Guard / Crafty Shield (PS data/moves.ts wideguard / quickguard / craftyshield condition.onTryHit, duration 1)', () => {
  const foeMoves: Record<string, any> = { ...moves,
    Earthquake: { name: 'Earthquake', type: 'ground', category: 'physical', power: 100, accuracy: 100, target: 'all-other-pokemon' },
    'Quick Attack': { name: 'Quick Attack', type: 'normal', category: 'physical', power: 40, accuracy: 100 },
    Growl: status('Growl', { accuracy: 100 }), Feint: { name: 'Feint', type: 'normal', category: 'physical', power: 30, accuracy: 100 } };
  const run = (guard: string, move: string, foeExtra: Record<string, any> = {}) => {
    const active = [mon('f', 'opponent', { moves_details: foeMoves, ...foeExtra }), mon('t', 'player')];
    return turn(active, { f: [move, 't'] }, {}, { field_effects: { playerSideConditions: guard ? { [guard]: 1 } : {} } })('t');
  };
  it('official: Wide Guard stops Earthquake, not Tackle', () => {
    expect(run('Wide Guard', 'Earthquake').current_hp).toBe(200);
    expect(run('Wide Guard', 'Tackle').current_hp).toBeLessThan(200);
  });
  it('official: Quick Guard stops Quick Attack (+1) and a Prankster status move, not Tackle; Feint breaks through', () => {
    expect(run('Quick Guard', 'Quick Attack').current_hp).toBe(200);
    expect(run('Quick Guard', 'Tackle').current_hp).toBeLessThan(200);
    expect(run('', 'Growl', { ability_id: 'prankster' }).stat_stages.attack).toBe(-1);
    expect(run('Quick Guard', 'Growl', { ability_id: 'prankster' }).stat_stages.attack ?? 0).toBe(0);
    expect(run('Quick Guard', 'Feint').current_hp).toBeLessThan(200);
  });
  it('official: Crafty Shield stops Growl, not Tackle', () => {
    expect(run('Crafty Shield', 'Growl').stat_stages.attack ?? 0).toBe(0);
    expect(run('Crafty Shield', 'Tackle').current_hp).toBeLessThan(200);
  });
  it('official: Wide Guard the move sets a one-turn condition that guards the rest of the turn', () => {
    const wg = { ...foeMoves, 'Wide Guard': status('Wide Guard', { type: 'rock' }) };
    const active = [mon('w', 'player', { moves_details: wg }), mon('f', 'opponent', { moves_details: foeMoves })];
    const res = resolveTurn(active, active, { active_pokemon_ids: ['w', 'f'], field_effects: {}, queued_actions: {
      w: { pokemonId: 'w', type: 'FIGHT', moveName: 'Wide Guard', targetIds: ['w'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Earthquake', targetIds: ['w'] } } }, {});
    expect(res.updatedCombatants!.find((c: any) => c.id === 'w').current_hp).toBe(200);
    expect(res.sessionUpdates.field_effects.playerSideConditions).toEqual({});
  });
  it('homebrew: a custom move starting Wide Guard does the same', () => {
    const hb = { ...foeMoves, Bulwark: hbMove('Bulwark', [{ id: 'set_side_condition', parameters: { condition: 'Wide Guard', turns: 1 } }], { priority: 3 }) };
    const active = [mon('w', 'player', { moves_details: hb }), mon('f', 'opponent', { moves_details: foeMoves })];
    const res = resolveTurn(active, active, { active_pokemon_ids: ['w', 'f'], field_effects: {}, queued_actions: {
      w: { pokemonId: 'w', type: 'FIGHT', moveName: 'Bulwark', targetIds: ['w'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Earthquake', targetIds: ['w'] } } }, {});
    expect(res.updatedCombatants!.find((c: any) => c.id === 'w').current_hp).toBe(200);
  });
});

describe('Wish heals the user\'s place by half the wisher\'s max HP at the end of the next turn (PS data/moves.ts wish: slotCondition, condition.onResidual order 4, onEnd heal(effectState.hp))', () => {
  const run = (moveName: string, details: any) => {
    const a = mon('a', 'player', { max_hp: 201, current_hp: 50, moves_details: { ...moves, [moveName]: details } });
    const first = resolveTurn([a, mon('f', 'opponent')], [a, mon('f', 'opponent')], { active_pokemon_ids: ['a', 'f'], field_effects: {}, queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName, targetIds: ['a'] } } }, {});
    const a1 = first.updatedCombatants!.find((c: any) => c.id === 'a');
    expect(a1.current_hp).toBe(50);
    // the next turn a teammate is in its place: it gets floor(201 / 2) = 100
    const b = mon('b', 'player', { current_hp: 10 });
    const second = resolveTurn([b, mon('f', 'opponent')], [b, mon('f', 'opponent'), a1], { active_pokemon_ids: ['b', 'f'], field_effects: JSON.parse(JSON.stringify(first.sessionUpdates.field_effects)), queued_actions: {} }, {});
    expect(second.updatedCombatants!.find((c: any) => c.id === 'b').current_hp).toBe(110);
    expect(second.sessionUpdates.field_effects.playerSideConditions).toEqual({});
  };
  it('official: Wish', () => run('Wish', status('Wish')));
  it('homebrew: set_side_condition Wish with a value', () => run('Star Wish', hbMove('Star Wish', [{ id: 'set_side_condition', parameters: { condition: 'Wish', turns: 2, value: '[user.max_hp] / 2' } }])));
});

describe("Soak / Magic Powder / Reflect Type change types until switch-out (PS data/moves.ts soak / magicpowder / reflecttype onHit; sim/pokemon.ts setType)", () => {
  const tm = { ...moves, Soak: status('Soak', { type: 'water', accuracy: 100 }), 'Magic Powder': status('Magic Powder', { type: 'psychic', accuracy: 100 }), 'Reflect Type': status('Reflect Type', { accuracy: null }) };
  const use = (move: string, t: Record<string, any> = {}, a: Record<string, any> = {}) =>
    turn([mon('a', 'player', { moves_details: tm, ...a }), mon('t', 'opponent', { types: ['fire', 'flying'], ...t })], { a: [move, 't'] });
  it('official: Soak makes the target pure Water, Magic Powder pure Psychic', () => {
    expect(use('Soak')('t').types).toEqual(['water']);
    expect(use('Magic Powder')('t').types).toEqual(['psychic']);
  });
  it('official: Soak fails on a pure Water type and on Arceus', () => {
    expect(use('Soak', { types: ['water'] }).res.logs.some((l: string) => l.includes('failed'))).toBe(true);
    expect(use('Soak', { species_id: 'arceus-fire' })('t').types).toEqual(['fire', 'flying']);
  });
  it('official: Reflect Type gives the user the target\'s types; switching out restores them', () => {
    const get = use('Reflect Type');
    expect(get('a').types).toEqual(['fire', 'flying']);
    expect(get('a').original_types).toEqual(['normal']);
  });
  it('homebrew: set_type in a custom move', () => {
    const sap = { Sap: hbMove('Sap', [{ id: 'set_type', parameters: { target: 'target', mode: 'Add', types: ['grass'] } }]) };
    const get = turn([mon('a', 'player', { moves_details: sap }), mon('t', 'opponent', { types: ['fire', 'flying'] })], { a: ['Sap', 't'] });
    expect(get('t').types).toEqual(['fire', 'flying', 'grass']);
  });
});

describe('Transform copies the target (PS data/moves.ts transform.onHit; sim/pokemon.ts transformInto)', () => {
  const ember = { Ember: { name: 'Ember', type: 'fire', category: 'special', power: 40, accuracy: 100, pp: 25 } };
  const foe = (extra: Record<string, any> = {}) => mon('t', 'opponent', { types: ['fire'], ability_id: 'blaze', base_stats: { ...stats, hp: 50, attack: 150 }, stat_stages: { attack: 2 }, moves_details: ember, ...extra });
  const check = (details: any, t = foe()) => {
    const get = turn([mon('a', 'player', { moves_details: { [details.name]: details } }), t], { a: [details.name, 't'] });
    return get('a');
  };
  it('official: types, stats but HP, ability, stages and moves at 5 PP; undone data kept for switch-out', () => {
    const a = check(status('Transform'));
    expect(a.types).toEqual(['fire']);
    expect(a.base_stats.attack).toBe(150);
    expect(a.base_stats.hp).toBe(100);
    expect(a.ability_id).toBe('blaze');
    expect(a.stat_stages.attack).toBe(2);
    expect(a.moves_details.Ember.pp).toBe(5);
    expect(a.original_moves_details.Transform).toBeTruthy();
  });
  it('official: fails against a Substitute', () => {
    expect(check(status('Transform'), foe({ substitute_hp: 30 })).types).toEqual(['normal']);
  });
  it('homebrew: the transform action on a custom move', () => {
    expect(check(hbMove('Shift', [{ id: 'transform', parameters: { target: 'target' } }])).types).toEqual(['fire']);
  });
});

describe('Variable power: Stomping Tantrum / Temper Flare / Assurance / Belch (PS data/moves.ts basePowerCallback, belch.onTry)', () => {
  // Ground 75 BP into a Fire type, Normal user (no STAB): floor(22 * 75 / 50) + 2 = 35, 2x = 70; doubled 150 BP: 68 x 2 = 136
  const vp: Record<string, any> = {
    'Stomping Tantrum': { name: 'Stomping Tantrum', type: 'ground', category: 'physical', power: 75, accuracy: 100 },
    Assurance: { name: 'Assurance', type: 'dark', category: 'physical', power: 60, accuracy: 100 },
    Belch: { name: 'Belch', type: 'poison', category: 'special', power: 120, accuracy: 90 },
    Rage2: { name: 'Rage2', id: 'rage2', custom: true, priority: 0, flags: ['protect'], type: 'ground', category: 'physical', power: 75, accuracy: 100,
      triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [{ id: 'check_combatant_field', parameters: { target: 'self', field: 'previous_move_failed', operator: 'True' } }], actions: [{ id: 'move_override', parameters: { base_power: '[move.base_power] * 2' } }] }] }
  };
  const tantrum = (move: string, failed: boolean) => 200 - turn([mon('a', 'player', { moves_details: vp, last_move_failed: failed }), mon('t', 'opponent', { types: ['fire'] })], { a: [move, 't'] })('t').current_hp;
  it('official: Stomping Tantrum doubles after a failed move: 70 -> 136', () => {
    expect(tantrum('Stomping Tantrum', false)).toBe(70);
    expect(tantrum('Stomping Tantrum', true)).toBe(136);
  });
  it('homebrew: move_override with a formula and the same condition', () => {
    expect(tantrum('Rage2', true)).toBe(136);
  });
  it('official: Assurance doubles against a target already hit this turn (Dark 60 into Normal: 28 -> 120 BP: 54)', () => {
    // floor(22 * 60 / 50) + 2 = 28; 120 BP: floor(22 * 120 / 50) + 2 = 54
    const run = (hitFirst: boolean) => {
      const active = [mon('h', 'player', { base_stats: { ...stats, speed: 150 } }), mon('a', 'player', { moves_details: vp }), mon('t', 'opponent')];
      const plan: Record<string, [string, string]> = { a: ['Assurance', 't'] };
      if (hitFirst) plan.h = ['Tackle', 't'];
      return 200 - turn(active, plan)('t').current_hp - (hitFirst ? 28 : 0);
    };
    expect(run(false)).toBe(28);
    expect(run(true)).toBe(54);
  });
  it('official: Belch fails unless the user has eaten a Berry this battle', () => {
    const run = (extra: Record<string, any>) => 200 - turn([mon('a', 'player', { moves_details: vp, ...extra }), mon('t', 'opponent')], { a: ['Belch', 't'] }, { willHit_a_with_Belch_on_t: true })('t').current_hp;
    expect(run({})).toBe(0);
    expect(run({ ate_berry: true })).toBeGreaterThan(0);
  });
});

describe("Fling throws the held item (PS data/moves.ts fling.onPrepareHit; data/items.ts <item>.fling)", () => {
  const fl = { Fling: { name: 'Fling', type: 'dark', category: 'physical', power: 0, accuracy: 100 } };
  const run = (extra: Record<string, any>, t: Record<string, any> = {}) =>
    turn([mon('a', 'player', { moves_details: fl, ...extra }), mon('t', 'opponent', t)], { a: ['Fling', 't'] }, { willHit_a_with_Fling_on_t: true });
  it('official: Flame Orb (30 BP) burns: floor(22 * 30 / 50) + 2 = 15, then 1/16 = 12 burn; the item is gone', () => {
    const get = run({ held_item_id: 'flame-orb' });
    expect(has(get('t'), /burn/i)).toBe(true);
    expect(get('t').current_hp).toBe(200 - 15 - 12);
    expect(get('a').held_item_id).toBeFalsy();
  });
  it('official: Iron Ball is 130 BP: floor(22 * 130 / 50) + 2 = 59', () => {
    expect(200 - run({ held_item_id: 'iron-ball' })('t').current_hp).toBe(59);
  });
  it('official: fails without an item', () => {
    const get = run({});
    expect(get('t').current_hp).toBe(200);
    expect(get.res.logs.some((l: string) => l.includes('failed'))).toBe(true);
  });
  it('official: a flung Sitrus Berry (10 BP: 6) is eaten by the target: +50', () => {
    expect(run({ held_item_id: 'sitrus-berry' }, { current_hp: 100 })('t').current_hp).toBe(100 - 6 + 50);
  });
  it('homebrew: a custom item with a fling power (CustomItemData, as useHomebrewSync writes it) and a custom move using [user.fling_power] + fling_item', () => {
    const toss = { Toss: { name: 'Toss', id: 'toss', custom: true, priority: 0, flags: ['protect'], type: 'dark', category: 'physical', power: 0, accuracy: 100, triggers: [
      { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'move_override', parameters: { base_power: '[user.fling_power]' } }] },
      { event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'fling_item', parameters: {} }] }] } };
    CustomItemData['rock'] = { fling: { basePower: 130 } };
    try {
      const get = turn([mon('a', 'player', { moves_details: toss, held_item_id: 'rock' }), mon('t', 'opponent')], { a: ['Toss', 't'] });
      expect(200 - get('t').current_hp).toBe(59);
      expect(get('a').held_item_id).toBeFalsy();
    } finally { delete CustomItemData['rock']; }
  });
});

describe('Commander also starts when Dondozo comes in later, and ends when it faints (PS data/abilities.ts commander.onAnySwitchIn / onUpdate)', () => {
  const later = (ability: Record<string, any>) => {
    const tatsu = mon('t', 'player', { species_id: 'tatsugiri', ...ability });
    const pika = mon('p', 'player', { species_id: 'pikachu' });
    const zozo = { ...mon('d', 'player', { species_id: 'dondozo' }), turns_on_field: undefined };
    const foe = mon('f', 'opponent', { stat_stages: { speed: -1 } });
    const active = [tatsu, pika, foe];
    const res = resolveTurn(active, [...active, zozo], { active_pokemon_ids: ['t', 'p', 'f'], queued_actions: {
      p: { pokemonId: 'p', type: 'SWITCH', newPokemonId: 'd' },
      f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Tackle', targetIds: ['t'] }
    } }, { willHit_f_with_Tackle_on_t: true });
    return (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
  };
  const freed = (ability: Record<string, any>) => {
    const tatsu = mon('t', 'player', { species_id: 'tatsugiri', status_conditions: [{ type: 'Commanding', is_volatile: true }], ...ability });
    const zozo = mon('d', 'player', { species_id: 'dondozo', current_hp: 0 });
    const active = [tatsu, zozo, mon('f', 'opponent')];
    return turn(active, {})('t');
  };
  it('official: a Dondozo switching in makes the Tatsugiri command (+2 for Dondozo, the foe\'s Tackle can\'t hit)', () => {
    const get = later({ ability_id: 'commander' });
    expect(get('d').stat_stages).toMatchObject({ attack: 2, speed: 2 });
    expect(get('t').current_hp).toBe(200);
  });
  it('official: once the Dondozo has fainted the Tatsugiri is no longer commanding', () => {
    expect(has(freed({ ability_id: 'commander' }), /commanding/i)).toBe(false);
  });
  it('homebrew: a copy of the official rules behaves the same', () => {
    const custom = () => ({ ability_id: 'captain', custom_ability: { id: 'captain', triggers: JSON.parse(JSON.stringify(AbilityMechanics.commander)) } });
    expect(later(custom())('d').stat_stages).toMatchObject({ attack: 2 });
    expect(has(freed(custom()), /commanding/i)).toBe(false);
  });
});

describe('Chilly Reception / Teatime (PS data/moves.ts chillyreception: weather snowscape + selfSwitch; teatime.onHitField eatItem(true))', () => {
  it('official: Chilly Reception starts snow and switches the user out', () => {
    const cr = { 'Chilly Reception': status('Chilly Reception', { type: 'ice' }) };
    const active = [mon('a', 'player', { moves_details: cr }), mon('f', 'opponent')];
    const res = resolveTurn(active, [...active, mon('b', 'player')], { active_pokemon_ids: ['a', 'f'], field_effects: {}, queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Chilly Reception', targetIds: ['a'] } } }, {});
    expect(res.sessionUpdates.field_effects.weather).toBe('Snow');
    // the user switches out at once (BATTLE.md G1: PS runAction switch request)
    expect(res.sessionUpdates.active_pokemon_ids).toEqual(['b', 'f']);
  });
  const tea = (move: string, details: any) => turn([
    mon('a', 'player', { moves_details: { [move]: details }, held_item_id: 'sitrus-berry' }),
    mon('f', 'opponent', { current_hp: 150, held_item_id: 'sitrus-berry' }),
    mon('g', 'opponent', { held_item_id: 'leftovers' })
  ], { a: [move, 'a'] });
  it('official: Teatime makes every Berry holder eat it now (Sitrus at 150/200: +50); other items stay', () => {
    const get = tea('Teatime', status('Teatime'));
    expect(get('f').current_hp).toBe(200);
    expect(get('f').held_item_id).toBeFalsy();
    expect(get('a').held_item_id).toBeFalsy();
    expect(get('a').ate_berry).toBe(true);
    expect(get('g').held_item_id).toBe('leftovers');
  });
  it('homebrew: eat_berry on everyone', () => {
    expect(tea('Picnic', hbMove('Picnic', [{ id: 'eat_berry', parameters: { target: 'everyone' } }]))('f').current_hp).toBe(200);
  });
});

describe('Ability-changing moves (PS data/moves.ts worryseed / simplebeam / entrainment / roleplay / skillswap / coreenforcer; sim/pokemon.ts setAbility)', () => {
  const am = { ...moves, 'Worry Seed': status('Worry Seed', { type: 'grass', accuracy: 100 }), 'Simple Beam': status('Simple Beam', { accuracy: 100 }),
    Entrainment: status('Entrainment', { accuracy: 100 }), 'Role Play': status('Role Play', { type: 'psychic' }), 'Skill Swap': status('Skill Swap', { type: 'psychic' }),
    'Core Enforcer': { name: 'Core Enforcer', type: 'dragon', category: 'special', power: 100, accuracy: 100 } };
  const use = (move: string, t: Record<string, any> = {}, a: Record<string, any> = {}) =>
    turn([mon('a', 'player', { ability_id: 'blaze', moves_details: am, ...a }), mon('t', 'opponent', { ability_id: 'levitate', ...t })], { a: [move, 't'] });
  it('official: Worry Seed -> Insomnia (and wakes it), Simple Beam -> Simple', () => {
    const ws = use('Worry Seed', { status_conditions: [{ type: 'Asleep', turns_left: 3 }] })('t');
    expect(ws.ability_id).toBe('insomnia');
    expect(has(ws, /asleep/i)).toBe(false);
    expect(ws.original_ability_id).toBe('levitate');
    expect(use('Simple Beam')('t').ability_id).toBe('simple');
    expect(use('Worry Seed', { ability_id: 'truant' })('t').ability_id).toBe('truant');
  });
  it("official: Entrainment gives the user's ability; Role Play copies the target's; Skill Swap trades", () => {
    expect(use('Entrainment')('t').ability_id).toBe('blaze');
    expect(use('Role Play')('a').ability_id).toBe('levitate');
    const sw = use('Skill Swap');
    expect([sw('a').ability_id, sw('t').ability_id]).toEqual(['levitate', 'blaze']);
  });
  it('official: Core Enforcer suppresses a target that has already moved, not one still to move', () => {
    const slow = use('Core Enforcer', { base_stats: { ...stats, speed: 150 } }, {});
    const after = turn([mon('a', 'player', { moves_details: am }), mon('t', 'opponent', { ability_id: 'levitate', base_stats: { ...stats, speed: 150 } })], { a: ['Core Enforcer', 't'], t: ['Tackle', 'a'] });
    expect(has(after('t'), /gastro/i)).toBe(true);
    expect(has(slow('t'), /gastro/i)).toBe(false);
  });
  it('homebrew: set_ability on a custom move', () => {
    const hb = { Swap: hbMove('Swap', [{ id: 'set_ability', parameters: { target: 'self', from: 'Target', swap: true } }]) };
    const get = turn([mon('a', 'player', { ability_id: 'blaze', moves_details: hb }), mon('t', 'opponent', { ability_id: 'levitate' })], { a: ['Swap', 't'] });
    expect([get('a').ability_id, get('t').ability_id]).toEqual(['levitate', 'blaze']);
  });
});

describe('Heal Block / Psychic Noise and Magnet Rise (PS data/moves.ts healblock condition onBeforeMove / onTryHeal, psychicnoise durationCallback 2; magnetrise.condition.onImmunity)', () => {
  const hm = { ...moves, 'Psychic Noise': { name: 'Psychic Noise', type: 'psychic', category: 'special', power: 75, accuracy: 100 }, Recover: status('Recover'), 'Magnet Rise': status('Magnet Rise', { type: 'electric' }) };
  it('official: Psychic Noise heal-blocks for 2 turns (1 left after this one); Recover then fails and Leftovers does nothing', () => {
    const get = turn([mon('a', 'player', { moves_details: hm, base_stats: { ...stats, speed: 150 } }), mon('t', 'opponent', { held_item_id: 'leftovers', moves_details: hm })], { a: ['Psychic Noise', 't'], t: ['Recover', 't'] });
    const t = get('t');
    expect(t.status_conditions.find((s: any) => /heal block/i.test(s.type))?.turns_left).toBe(1);
    // floor(22 * 75 / 50) + 2 = 35; no Recover, no Leftovers
    expect(t.current_hp).toBe(165);
  });
  it('official: Magnet Rise makes Earthquake miss; it fails under Gravity', () => {
    const quake = { Earthquake: { name: 'Earthquake', type: 'ground', category: 'physical', power: 100, accuracy: 100 } };
    const rise = (field: Record<string, any>) => turn([mon('a', 'player', { moves_details: hm, base_stats: { ...stats, speed: 150 } }), mon('d', 'opponent', { moves_details: quake })], { a: ['Magnet Rise', 'a'], d: ['Earthquake', 'a'] }, {}, { field_effects: field })('a');
    expect(rise({}).current_hp).toBe(200);
    expect(rise({ playerSideConditions: { Gravity: 3 }, opponentSideConditions: { Gravity: 3 } }).current_hp).toBeLessThan(200);
  });
  it('homebrew: custom moves applying Heal Block / Magnet Rise', () => {
    const hb = { ...hm, Hush: hbMove('Hush', [{ id: 'apply_status', parameters: { target: 'target', status_name: 'Heal Block' } }]) };
    const get = turn([mon('a', 'player', { moves_details: hb, base_stats: { ...stats, speed: 150 } }), mon('t', 'opponent', { current_hp: 100, moves_details: hm })], { a: ['Hush', 't'], t: ['Recover', 't'] });
    expect(get('t').current_hp).toBe(100);
  });
});

describe('Metronome / Copycat / Assist / Instruct (PS data/moves.ts metronome / copycat / assist / instruct onHit; useMove)', () => {
  const cm = { Metronome: status('Metronome'), Copycat: status('Copycat'), Assist: status('Assist'), Instruct: status('Instruct', { type: 'psychic' }) };
  it('official: Metronome uses the move the table picks from every flags.metronome move (Tackle with STAB: 28), no PP of its own', () => {
    const get = turn([mon('a', 'player', { moves_details: cm }), mon('f', 'opponent')], { a: ['Metronome', 'f'] }, { calledMove_a: 'Tackle' });
    expect(200 - get('f').current_hp).toBe(28);
    expect(get.res.logs.some((l: string) => l.includes('Tackle'))).toBe(true);
  });
  it('official: Copycat repeats the last move used in the battle', () => {
    const get = turn([mon('a', 'player', { moves_details: cm }), mon('f', 'opponent', { base_stats: { ...stats, speed: 150 } })], { a: ['Copycat', 'f'], f: ['Tackle', 'a'] });
    expect(200 - get('f').current_hp).toBe(28);
    const none = turn([mon('a', 'player', { moves_details: cm }), mon('f', 'opponent')], { a: ['Copycat', 'f'] });
    expect(none('f').current_hp).toBe(200);
  });
  it("official: Assist uses a teammate's move (Ember, no STAB: 19)", () => {
    const ember = { Ember: { name: 'Ember', type: 'fire', category: 'special', power: 40, accuracy: 100 } };
    const a = mon('a', 'player', { moves_details: cm });
    const get = turn([a, mon('f', 'opponent')], { a: ['Assist', 'f'] }, { calledMove_a: 'Ember' }, {}, [a, mon('f', 'opponent'), mon('b', 'player', { moves_details: ember })]);
    expect(200 - get('f').current_hp).toBe(19);
  });
  it('official: Instruct makes the target use its last move again (with PP)', () => {
    const tackle = { Tackle: { ...moves.Tackle, pp: 10 } };
    const get = turn([mon('a', 'player', { moves_details: cm, base_stats: { ...stats, speed: 150 } }), mon('b', 'player', { moves_details: tackle, last_move_used: 'Tackle' }), mon('f', 'opponent')], { a: ['Instruct', 'b'] });
    expect(200 - get('f').current_hp).toBe(28);
    expect(get('b').moves_details.Tackle.pp).toBe(9);
  });
  it('homebrew: call_own_move from Any with a required flag', () => {
    const hb = { Chaos: hbMove('Chaos', [{ id: 'call_own_move', parameters: { from: 'Any', require_flag: 'metronome' } }]) };
    const get = turn([mon('a', 'player', { moves_details: hb }), mon('f', 'opponent')], { a: ['Chaos', 'f'] }, { calledMove_a: 'Tackle' });
    expect(200 - get('f').current_hp).toBe(28);
  });
});

describe("Lunar Dance restores the entrant's PP too (PS data/moves.ts lunardance condition.onSwap: moveSlot.pp = moveSlot.maxpp)", () => {
  const check = (move: string, details: any) => {
    const active = [mon('a', 'player', { moves_details: { ...moves, [move]: details } }), mon('f', 'opponent')];
    const res = resolveTurn(active, active, { active_pokemon_ids: ['a', 'f'], field_effects: {}, queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['a'] } } }, {});
    // a healthy entrant whose Tackle is down to 3 of 35 PP (PS base PP)
    const b = { ...mon('b', 'player', { moves_details: { Tackle: { ...moves.Tackle, pp: 3 } } }), turns_on_field: undefined };
    const next = resolveTurn([b, mon('f', 'opponent')], [b, mon('f', 'opponent')], { active_pokemon_ids: ['b', 'f'], field_effects: JSON.parse(JSON.stringify(res.sessionUpdates.field_effects)), queued_actions: {} }, {});
    return next.updatedCombatants!.find((c: any) => c.id === 'b').moves_details.Tackle.pp;
  };
  it('official: Lunar Dance', () => expect(check('Lunar Dance', { ...status('Lunar Dance'), type: 'psychic' })).toBe(35));
  it('official: Healing Wish leaves PP alone', () => expect(check('Healing Wish', { ...status('Healing Wish'), type: 'psychic' })).toBe(3));
});

describe('restore_pp (homebrew)', () => {
  it('homebrew: a custom move restoring its user\'s PP to the PS base PP', () => {
    const hb = { Refresh: hbMove('Refresh', [{ id: 'restore_pp', parameters: { target: 'self' } }]), Tackle: { ...moves.Tackle, pp: 3 } };
    expect(turn([mon('a', 'player', { moves_details: hb }), mon('f', 'opponent')], { a: ['Refresh', 'a'] })('a').moves_details.Tackle.pp).toBe(35);
  });
});

describe('First-turn moves: Fake Out / First Impression / Mat Block (PS data/moves.ts fakeout / firstimpression / matblock onTry: activeMoveActions > 1)', () => {
  const fm = { ...moves, 'Fake Out': { name: 'Fake Out', type: 'normal', category: 'physical', power: 40, accuracy: 100, priority: 3 }, 'Mat Block': status('Mat Block', { type: 'fighting' }) };
  it('official: Fake Out hits and flinches on the first turn out, fails after', () => {
    const first = turn([mon('a', 'player', { moves_details: fm }), mon('f', 'opponent')], { a: ['Fake Out', 'f'], f: ['Tackle', 'a'] });
    expect(200 - first('f').current_hp).toBe(28);
    expect(first('a').current_hp).toBe(200);
    const second = turn([first('a'), first('f')], { a: ['Fake Out', 'f'] });
    expect(second('f').current_hp).toBe(first('f').current_hp);
  });
  it('official: Mat Block guards the side from Tackle on the first turn only', () => {
    const run = (extra: Record<string, any>) => turn([mon('a', 'player', { moves_details: fm, ...extra }), mon('f', 'opponent', { stat_stages: { speed: -1 } })], { a: ['Mat Block', 'a'], f: ['Tackle', 'a'] })('a').current_hp;
    expect(run({})).toBe(200);
    expect(run({ move_actions: 1 })).toBeLessThan(200);
  });
  it('homebrew: move_fails gated on move_actions', () => {
    const hb = { Jab: { name: 'Jab', id: 'jab', custom: true, priority: 0, flags: ['protect'], type: 'normal', category: 'physical', power: 40, accuracy: 100,
      triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [{ id: 'check_combatant_field', parameters: { target: 'self', field: 'move_actions', operator: 'Greater Than', value: 1 } }], actions: [{ id: 'move_fails', parameters: {} }] }] } };
    expect(turn([mon('a', 'player', { moves_details: hb, move_actions: 1 }), mon('f', 'opponent')], { a: ['Jab', 'f'] })('f').current_hp).toBe(200);
    expect(turn([mon('a', 'player', { moves_details: hb }), mon('f', 'opponent')], { a: ['Jab', 'f'] })('f').current_hp).toBe(172);
  });
});
