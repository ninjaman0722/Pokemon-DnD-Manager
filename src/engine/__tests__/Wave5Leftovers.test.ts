// Wave 5 leftovers: PARTLY / open MED findings (PS data/*.ts, cited per test). L50, base 100, 200 max HP everywhere.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { AbilityMechanics } from '../data/abilities';
import { runRules } from '../rules/RuleEvaluator';
import { getAbilityTriggers } from '../rules/triggers';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const status = (name: string, extra: Record<string, any> = {}) => ({ name, type: 'normal', category: 'status', power: 0, accuracy: null, ...extra });
const moves: Record<string, any> = {
  Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 },
  Splash: status('Splash')
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const turn = (active: any[], plan: Record<string, [string, string]>, answers: Record<string, any> = {}, session: Record<string, any> = {}) => {
  const queued_actions = Object.fromEntries(Object.entries(plan).map(([id, [moveName, t]]) => [id, { pokemonId: id, type: 'FIGHT', moveName, targetIds: [t] }]));
  const res = resolveTurn(active, active, { active_pokemon_ids: active.map(c => c.id), queued_actions, ...session }, answers);
  return Object.assign((id: string) => res.updatedCombatants!.find((c: any) => c.id === id), { res });
};
void turn;

describe('Wonder Guard lets Struggle through (PS data/abilities.ts wonderguard.onTryHit: move.id === \'struggle\' returns)', () => {
  // Struggle 50 BP, Atk = Def 120, max roll, no crit: int(int(22 * 50) / 50) + 2 = 24 (Struggle is typeless: no STAB)
  const hpLost = (holder: any, move: string) => {
    const get = turn([mon('a', 'player', { moves_details: { ...moves, Struggle: { name: 'Struggle', type: 'normal', category: 'physical', power: 50, accuracy: null } } }), holder],
      { a: [move, 'shed'] }, { [`isCrit_a_with_${move}_on_shed`]: false, [`damageRoll_a_with_${move}_on_shed`]: 100 });
    return 200 - get('shed').current_hp;
  };
  it('official: a neutral Tackle does nothing, Struggle hits', () => {
    expect(hpLost(mon('shed', 'opponent', { ability_id: 'wonder-guard' }), 'Tackle')).toBe(0);
    expect(hpLost(mon('shed', 'opponent', { ability_id: 'wonder-guard' }), 'Struggle')).toBeGreaterThan(0);
  });
  it('homebrew: a copy of the official rules behaves the same', () => {
    const shed = () => mon('shed', 'opponent', { ability_id: 'guard', custom_ability: { id: 'guard', triggers: JSON.parse(JSON.stringify(AbilityMechanics['wonder-guard'])) } });
    expect(hpLost(shed(), 'Tackle')).toBe(0);
    expect(hpLost(shed(), 'Struggle')).toBeGreaterThan(0);
  });
});

describe('Aftermath has no fixed-damage exclusion (PS data/abilities.ts aftermath.onDamagingHit: !target.hp && checkMoveMakesContact)', () => {
  const toss = { name: 'Seismic Toss', type: 'fighting', category: 'physical', power: 0, accuracy: 100, flags: ['contact'] };
  const attackerHp = (holder: any) => {
    const get = turn([mon('a', 'opponent', { moves_details: { ...moves, 'Seismic Toss': toss } }), holder], { a: ['Seismic Toss', 'h'] }, { willHit_a_with_Seismic_Toss_on_h: true });
    return get('a').current_hp;
  };
  it('official: a Seismic Toss KO costs the attacker 1/4 of its max HP (200 -> 150)', () => {
    expect(attackerHp(mon('h', 'player', { ability_id: 'aftermath', current_hp: 5 }))).toBe(150);
  });
  it('homebrew: a copy of the official rules does the same', () => {
    const custom_ability = { id: 'boom', triggers: JSON.parse(JSON.stringify(AbilityMechanics.aftermath)) };
    expect(attackerHp(mon('h', 'player', { ability_id: 'boom', custom_ability, current_hp: 5 }))).toBe(150);
  });
});

describe('Status berries are eaten at once (PS data/items.ts rawstberry.onUpdate, lumberry.onAfterSetStatus; sim/battle.ts runAction eachEvent(\'Update\'))', () => {
  const wisp = { name: 'Will-O-Wisp', type: 'fire', category: 'status', power: null, accuracy: 85, meta: { ailment: { name: 'burn' }, ailment_chance: 0 } };
  const fast = { ...stats, speed: 150 };
  const burnTurn = (holder: any, foeExtra: Record<string, any> = {}) => turn(
    [mon('a', 'opponent', { base_stats: fast, moves_details: { ...moves, 'Will-O-Wisp': wisp }, ...foeExtra }), holder],
    { a: ['Will-O-Wisp', 'h'], h: ['Splash', 'h'] }, { 'willHit_a_with_Will-O-Wisp_on_h': true });
  const burned = (c: any) => (c.status_conditions || []).some((s: any) => /burn/i.test(s.type));
  it('official: Rawst Berry cures the burn right after Will-O-Wisp, so there is no end-of-turn burn damage', () => {
    const h = burnTurn(mon('h', 'player', { held_item_id: 'rawst-berry', types: ['water'] }))('h');
    expect(burned(h)).toBe(false);
    expect(h.current_hp).toBe(200);
    expect(h.held_item_consumed).toBe(true);
  });
  it('official: Lum Berry too', () => {
    const h = burnTurn(mon('h', 'player', { held_item_id: 'lum-berry', types: ['water'] }))('h');
    expect(burned(h)).toBe(false);
    expect(h.current_hp).toBe(200);
  });
  it('a foe\'s Unnerve stops it (PS unnerve.onFoeTryEatItem): the burn stays and chips 1/16 = 12', () => {
    const h = burnTurn(mon('h', 'player', { held_item_id: 'rawst-berry', types: ['water'] }), { ability_id: 'unnerve' })('h');
    expect(burned(h)).toBe(true);
    expect(h.current_hp).toBe(188);
    expect(h.held_item_consumed).toBeFalsy();
  });
  it('homebrew: an item with the same on_update rule cures at once; one on on_turn_start waits a turn', () => {
    const item = (event: string) => ({ id: 'bb', triggers: [{ event: { id: event }, conditions: [{ id: 'check_status', parameters: { target: 'self', operator: 'Specific Status', status_value: 'burn' } }],
      actions: [{ id: 'cure_status', parameters: { target: 'self', status_name: 'burn' } }, { id: 'consume_held_item', parameters: { target: 'self' } }] }] });
    expect(burnTurn(mon('h', 'player', { held_item_id: 'bb', custom_held_item: item('on_update'), types: ['water'] }))('h').current_hp).toBe(200);
    expect(burnTurn(mon('h', 'player', { held_item_id: 'bb', custom_held_item: item('on_turn_start'), types: ['water'] }))('h').current_hp).toBe(188);
  });
});

describe('Unnerve stops status-cure berries too (PS unnerve.onFoeTryEatItem: return !this.effectState.unnerved)', () => {
  const run = (foe: any) => turn([foe, mon('h', 'player', { held_item_id: 'cheri-berry', status_conditions: [{ type: 'Paralyzed' }] })],
    { a: ['Splash', 'a'] })('h');
  it('official: a paralysed Cheri Berry holder can\'t eat it while a foe has Unnerve or As One', () => {
    expect(run(mon('a', 'opponent', { ability_id: 'unnerve' })).held_item_consumed).toBeFalsy();
    expect(run(mon('a', 'opponent', { ability_id: 'as-one-glastrier' })).held_item_consumed).toBeFalsy();
    expect(run(mon('a', 'opponent')).held_item_consumed).toBe(true);
  });
  it('homebrew: a foe ability built only from block_berry_consumption does the same', () => {
    const custom_ability = { id: 'tense', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'block_berry_consumption', parameters: {} }] }] };
    expect(run(mon('a', 'opponent', { ability_id: 'tense', custom_ability })).held_item_consumed).toBeFalsy();
  });
});

describe('Imposter (PS data/abilities.ts imposter.onSwitchIn: foe.active[length - 1 - position]; sim/pokemon.ts transformInto)', () => {
  const enter = (user: any, field: any[]) => { runRules('on_enter_field', getAbilityTriggers(user), { attacker: user, activeCombatants: field, session: {} }); return user; };
  const foeA = () => mon('fa', 'opponent', { types: ['fire'], stat_stages: { attack: 2, speed: -1 }, status_conditions: [{ type: 'Focus Energy' }, { type: 'Confused' }], moves_details: { Tackle: { ...moves.Tackle, pp: 35 } } });
  const foeB = () => mon('fb', 'opponent', { types: ['water'] });
  const check = (ability: Record<string, any>) => {
    const ditto = mon('d', 'player', ability);
    enter(ditto, [ditto, foeA()]);
    expect(ditto.types).toEqual(['fire']);
    expect(ditto.stat_stages).toEqual({ attack: 2, speed: -1 });
    expect(ditto.status_conditions.map((s: any) => s.type)).toEqual(['Focus Energy']);
    expect(ditto.moves_details.Tackle.pp).toBe(5);
    // doubles: position 0 faces the foe in the last slot, position 1 the first
    const d0 = mon('d0', 'player', ability), d1 = mon('d1', 'player', ability);
    enter(d0, [d0, d1, foeA(), foeB()]);
    enter(d1, [d0, d1, foeA(), foeB()]);
    expect(d0.types).toEqual(['water']);
    expect(d1.types).toEqual(['fire']);
    // a fainted target: no transform
    const d2 = mon('d2', 'player', ability);
    enter(d2, [d2, { ...foeA(), current_hp: 0 }]);
    expect(d2.types).toEqual(['normal']);
  };
  it('official: copies stat stages, crit volatiles and 5 PP moves, from the foe opposite', () => check({ ability_id: 'imposter' }));
  it('homebrew: an ability with only the imposter_transform action does the same', () => check({ ability_id: 'mimic',
    custom_ability: { id: 'mimic', triggers: [{ event: { id: 'on_enter_field' }, conditions: [], actions: [{ id: 'imposter_transform', parameters: {} }] }] } }));
});

describe('Ice Face restores its mask only when hail / snow starts or on entry (PS data/abilities.ts iceface.onWeatherChange / onStart)', () => {
  const noice = (extra: Record<string, any> = {}) => mon('e', 'opponent', { ability_id: 'ice-face', species_id: 'eiscue-noice', types: ['ice'],
    form_base: { species_id: 'eiscue', types: ['ice'], base_stats: stats }, ...extra });
  const snowscape = status('Snowscape');
  it('official: snow already up -> stays Noice; Snowscape this turn -> mask back', () => {
    expect(turn([mon('a', 'player'), noice()], { a: ['Splash', 'a'] }, {}, { field_effects: { weather: 'Snow' } })('e').species_id).toBe('eiscue-noice');
    const get = turn([mon('a', 'player', { moves_details: { ...moves, Snowscape: snowscape } }), noice()], { a: ['Snowscape', 'a'] });
    expect(get.res.updatedCombatants!.length).toBe(2);
    expect(get('e').species_id).toBe('eiscue');
  });
  it('homebrew: an ability with the same on_weather_change rule does the same', () => {
    const custom_ability = { id: 'mask', triggers: JSON.parse(JSON.stringify(AbilityMechanics['ice-face'])) };
    expect(turn([mon('a', 'player'), noice({ ability_id: 'mask', custom_ability })], { a: ['Splash', 'a'] }, {}, { field_effects: { weather: 'Snow' } })('e').species_id).toBe('eiscue-noice');
    const get = turn([mon('a', 'player', { moves_details: { ...moves, Snowscape: snowscape } }), noice({ ability_id: 'mask', custom_ability })], { a: ['Snowscape', 'a'] });
    expect(get('e').species_id).toBe('eiscue');
  });
});

describe('Mimicry follows the terrain mid-battle (PS data/abilities.ts mimicry.onTerrainChange)', () => {
  const eterrain = status('Electric Terrain');
  const check = (ability: Record<string, any>) => {
    const holder = () => mon('m', 'opponent', { types: ['ground', 'steel'], ...ability });
    const setter = () => mon('a', 'player', { moves_details: { ...moves, 'Electric Terrain': eterrain } });
    expect(turn([setter(), holder()], { a: ['Electric Terrain', 'a'] })('m').types).toEqual(['Electric']);
    // the terrain ends at the end of the turn (1 turn left): its own types come back
    const back = turn([mon('a', 'player'), { ...holder(), types: ['Electric'], original_types: ['ground', 'steel'] }], { a: ['Splash', 'a'] }, {}, { field_effects: { terrain: 'Electric', terrain_turns: 1 } })('m');
    expect(back.types).toEqual(['ground', 'steel']);
  };
  it('official: Electric Terrain set this turn -> Electric', () => check({ ability_id: 'mimicry' }));
  it('homebrew: an ability built only from type_changes_with_terrain does the same', () => check({ ability_id: 'chameleon',
    custom_ability: { id: 'chameleon', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'type_changes_with_terrain', parameters: {} }] }] } }));
});

describe('Endure leaves the user at 1 HP against a move that would KO it (PS data/moves.ts endure: volatileStatus endure, condition.onDamage, priority 4)', () => {
  const run = (endure: any) => {
    const get = turn([mon('a', 'player', { base_stats: { ...stats, speed: 150 } }), mon('e', 'opponent', { current_hp: 10, moves_details: { ...moves, Endure: endure } })],
      { a: ['Tackle', 'e'], e: ['Endure', 'e'] }, { willHit_a_with_Tackle_on_e: true });
    return get('e');
  };
  it('official: Endure moves first (+4) and the Tackle leaves it at 1; the volatile is gone after the turn', () => {
    const e = run(status('Endure'));
    expect(e.current_hp).toBe(1);
    expect(e.status_conditions.some((s: any) => /endure/i.test(s.type))).toBe(false);
  });
  it('homebrew: a custom +4 move that applies the Endure status does the same', () => {
    const brace = { ...status('Brace'), id: 'brace', custom: true, priority: 4, flags: [],
      triggers: [{ event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Endure', chance: 100 } }] }] };
    const get = turn([mon('a', 'player', { base_stats: { ...stats, speed: 150 } }), mon('e', 'opponent', { current_hp: 10, moves_details: { ...moves, Brace: brace } })],
      { a: ['Tackle', 'e'], e: ['Brace', 'e'] }, { willHit_a_with_Tackle_on_e: true });
    expect(get('e').current_hp).toBe(1);
  });
});

describe('Tidy Up removes every Substitute (PS data/moves.ts tidyup.onHit: active.removeVolatile(\'substitute\'))', () => {
  const subbed = () => mon('s', 'opponent', { substitute_hp: 50, status_conditions: [{ type: 'substitute', is_volatile: true }] });
  const run = (move: string, details: any) => turn([mon('a', 'player', { moves_details: { ...moves, [move]: details } }), subbed()], { a: [move, 'a'] })('s');
  it('official: the foe\'s Substitute is gone', () => {
    const s = run('Tidy Up', status('Tidy Up'));
    expect(s.substitute_hp ?? 0).toBe(0);
    expect(s.status_conditions.some((c: any) => /substitute/i.test(c.type))).toBe(false);
  });
  it('homebrew: a custom move curing "substitute" on everyone does the same', () => {
    const sweep = { ...status('Sweep'), id: 'sweep', custom: true, priority: 0, flags: [],
      triggers: [{ event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } }, conditions: [], actions: [{ id: 'cure_status', parameters: { target: 'everyone', status_name: 'substitute' } }] }] };
    expect(run('Sweep', sweep).substitute_hp ?? 0).toBe(0);
  });
});

describe('Smack Down cancels a Fly / Bounce in progress (PS data/moves.ts smackdown.condition.onStart: removeVolatile(\'fly\'), queue.cancelMove)', () => {
  const extra = {
    'Smack Down': { name: 'Smack Down', type: 'rock', category: 'physical', power: 50, accuracy: 100 },
    // like Smack Down, it reaches a Pokémon in the sky (bypass_semi_invulnerability flying)
    Swat: { ...status('Swat'), custom: true, triggers: [{ event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'bypass_semi_invulnerability', parameters: { bypasses: 'flying' } }, { id: 'apply_status', parameters: { target: 'target', status_name: 'Smack Down' } }] }] }
  };
  const flying = () => mon('f', 'opponent', { status_conditions: [{ type: 'charging_fly', is_volatile: true }, { type: 'semi_invulnerable_flying', is_volatile: true }] });
  const check = (move: string) => {
    const f = turn([mon('a', 'player', { moves_details: { ...moves, ...extra } }), flying()], { a: [move, 'f'] }, { [`willHit_a_with_${move.replace(/ /g, '_')}_on_f`]: true })('f');
    const types = f.status_conditions.map((s: any) => String(s.type).toLowerCase());
    expect(types.some((t: string) => /smack/.test(t))).toBe(true);
    expect(types).not.toContain('charging_fly');
    expect(types).not.toContain('semi_invulnerable_flying');
  };
  it('official: a grounded-type Pokémon mid Fly is hit, grounded, and its Fly is cancelled', () => check('Smack Down'));
  it('homebrew: a custom move applying Smack Down does the same', () => check('Swat'));
});

describe('Life Dew heals the user and its allies by 1/4 (PS data/moves.ts lifedew: heal [1, 4], target allies)', () => {
  const field = (move: string, details: any) => turn([
    mon('a', 'player', { current_hp: 100, moves_details: { ...moves, [move]: details } }), mon('b', 'player', { current_hp: 100 }), mon('f', 'opponent', { current_hp: 100 })
  ], { a: [move, 'a'] });
  it('official: both allies +50 (200 / 4), the foe nothing', () => {
    const get = field('Life Dew', { ...status('Life Dew'), type: 'water' });
    expect([get('a').current_hp, get('b').current_hp, get('f').current_hp]).toEqual([150, 150, 100]);
  });
  it('homebrew: a custom move restoring 25% on all_allies after the move does the same', () => {
    const dew = { ...status('Dew'), id: 'dew', custom: true, priority: 0, flags: [],
      triggers: [{ event: { id: 'on_after_move' }, conditions: [], actions: [{ id: 'restore_hp', parameters: { target: 'all_allies', heal_type: 'Percent Max HP', amount: '25' } }] }] };
    const get = field('Dew', dew);
    expect([get('a').current_hp, get('b').current_hp, get('f').current_hp]).toEqual([150, 150, 100]);
  });
});

describe('Grudge empties the PP of the move that KOs the user (PS data/moves.ts grudge: volatileStatus grudge, condition.onFaint pp = 0, onBeforeMove removeVolatile)', () => {
  const run = (move: string, details: any, gExtra: Record<string, any> = {}) => {
    const tackle = { ...moves.Tackle, pp: 30 };
    const get = turn([
      mon('a', 'player', { moves_details: { Tackle: tackle } }),
      mon('g', 'opponent', { current_hp: 5, base_stats: { ...stats, speed: 150 }, moves_details: { ...moves, [move]: details }, ...gExtra })
    ], { g: [move, 'g'], a: ['Tackle', 'g'] }, { willHit_a_with_Tackle_on_g: true });
    return get;
  };
  it('official: Grudge first, then the Tackle KO drops Tackle to 0 PP', () => {
    const get = run('Grudge', { ...status('Grudge'), type: 'ghost' });
    expect(get('g').current_hp).toBe(0);
    expect(get('a').moves_details.Tackle.pp).toBe(0);
  });
  it('official: without Grudge the Tackle keeps its PP (30 - 1)', () => {
    expect(run('Splash', status('Splash'))('a').moves_details.Tackle.pp).toBe(29);
  });
  it('official: the volatile ends when the holder moves again (onBeforeMove): a Grudge left from last turn does nothing once it Splashes', () => {
    const get = run('Splash', status('Splash'), { status_conditions: [{ type: 'Grudge', is_volatile: true }] });
    expect(get('a').moves_details.Tackle.pp).toBe(29);
  });
  it('homebrew: a custom move applying the Grudge status does the same', () => {
    const spite = { ...status('Spite Curse'), id: 'spite-curse', custom: true, priority: 0, flags: [],
      triggers: [{ event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Grudge', chance: 100 } }] }] };
    expect(run('Spite Curse', spite)('a').moves_details.Tackle.pp).toBe(0);
  });
});

describe('Fairy Lock: nobody can switch next turn (PS data/moves.ts fairylock: pseudoWeather, duration 2, onTrapPokemon tryTrap)', () => {
  const bench = mon('b', 'opponent');
  const lockTurn = (move: string, details: any) => {
    const active = [mon('a', 'player', { moves_details: { ...moves, [move]: details } }), mon('x', 'opponent')];
    const res = resolveTurn(active, [...active, bench], { active_pokemon_ids: ['a', 'x'], field_effects: {},
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['a'] } } }, {});
    return res.sessionUpdates.field_effects;
  };
  const switchTurn = (field: any, x: any = mon('x', 'opponent')) => {
    const active = [mon('a', 'player'), x];
    const res = resolveTurn(active, [...active, bench], { active_pokemon_ids: ['a', 'x'], field_effects: JSON.parse(JSON.stringify(field)),
      queued_actions: { x: { pokemonId: 'x', type: 'SWITCH', newPokemonId: 'b' } } }, {});
    return { switched: res.sessionUpdates.active_pokemon_ids.includes('b'), field: res.sessionUpdates.field_effects };
  };
  const check = (move: string, details: any) => {
    const field = lockTurn(move, details);
    const next = switchTurn(field);
    expect(next.switched).toBe(false);
    // it lasts 2 turns (this one included): the turn after that, switching works again
    expect(switchTurn(next.field).switched).toBe(true);
    // Ghost types can't be trapped (PS tryTrap: runStatusImmunity('trapped'))
    expect(switchTurn(field, mon('x', 'opponent', { types: ['ghost'] })).switched).toBe(true);
  };
  it('official: Fairy Lock', () => check('Fairy Lock', { ...status('Fairy Lock'), type: 'fairy' }));
  it('homebrew: a custom move setting the Fairy Lock field condition on both sides does the same', () => check('Lockdown', { ...status('Lockdown'), id: 'lockdown', custom: true, priority: 0, flags: [],
    triggers: [{ event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } }, conditions: [], actions: [{ id: 'set_side_condition', parameters: { condition: 'Fairy Lock', turns: 2, side: 'Both Sides' } }] }] }));
});

describe('Gravity (PS data/moves.ts gravity: pseudoWeather, 5 turns; onModifyAccuracy 6840/4096; isGrounded; flags.gravity moves fail)', () => {
  const extra = {
    Hypno: { name: 'Hypno', type: 'normal', category: 'physical', power: 40, accuracy: 50 },
    Earthquake: { name: 'Earthquake', type: 'ground', category: 'physical', power: 100, accuracy: 100 },
    Bounce: { name: 'Bounce', type: 'flying', category: 'physical', power: 85, accuracy: 85 },
    Gravity: { ...status('Gravity'), type: 'psychic' },
    'Heavy Field': { ...status('Heavy Field'), id: 'heavy-field', custom: true, priority: 0, flags: [],
      triggers: [{ event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } }, conditions: [], actions: [{ id: 'set_side_condition', parameters: { condition: 'Gravity', turns: 5, side: 'Both Sides' } }] }] }
  };
  const gravityField = () => ({ playerSideConditions: { Gravity: 3 }, opponentSideConditions: { Gravity: 3 } });
  const fight = (move: string, field: any, foe: any = mon('f', 'opponent')) => {
    const active = [mon('a', 'player', { moves_details: { ...moves, ...extra } }), foe];
    return resolveTurn(active, active, { active_pokemon_ids: ['a', 'f'], field_effects: field,
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: [/Gravity|Heavy/.test(move) ? 'a' : 'f'] } } }, {});
  };
  const after = (res: any, id: string) => res.updatedCombatants.find((c: any) => c.id === id);
  it('a 50% move asks 83% (tr((50 * 6840 + 2047) / 4096) = 83)', () => {
    expect(fight('Hypno', gravityField()).rolls!.find((r: any) => r.key === 'willHit_a_with_Hypno_on_f')!.label).toMatch(/\(83%\)/);
    expect(fight('Hypno', {}).rolls!.find((r: any) => r.key === 'willHit_a_with_Hypno_on_f')!.label).toMatch(/\(50%\)/);
  });
  it('a Flying type is grounded, so Earthquake hits it', () => {
    expect(after(fight('Earthquake', {}, mon('f', 'opponent', { types: ['flying'] })), 'f').current_hp).toBe(200);
    expect(after(fight('Earthquake', gravityField(), mon('f', 'opponent', { types: ['flying'] })), 'f').current_hp).toBeLessThan(200);
  });
  it('Bounce (flags.gravity) can\'t be used', () => {
    const res = fight('Bounce', gravityField());
    expect(after(res, 'a').status_conditions.some((s: any) => /bounce/.test(s.type))).toBe(false);
    expect(res.logs.some((l: string) => /because of gravity/.test(l))).toBe(true);
  });
  it('official: the move sets it for 5 turns (4 left after this one) and brings a Fly user down', () => {
    const res = fight('Gravity', {}, mon('f', 'opponent', { status_conditions: [{ type: 'charging_fly', is_volatile: true }, { type: 'semi_invulnerable_flying', is_volatile: true }] }));
    expect(res.sessionUpdates.field_effects.playerSideConditions.Gravity).toBe(4);
    expect(res.sessionUpdates.field_effects.opponentSideConditions.Gravity).toBe(4);
    expect(after(res, 'f').status_conditions).toEqual([]);
  });
  it('homebrew: a custom move setting the Gravity field condition on both sides does the same', () => {
    const field = fight('Heavy Field', {}).sessionUpdates.field_effects;
    expect(after(fight('Earthquake', field, mon('f', 'opponent', { types: ['flying'] })), 'f').current_hp).toBeLessThan(200);
  });
});

describe('Sap Sipper also takes an ally\'s Grass move on its own side (PS data/abilities.ts sapsipper.onAllyTryHitSide: boost atk +1)', () => {
  const run = (sipper: Record<string, any>, move: string, details: any) => {
    const active = [mon('a', 'player', { moves_details: { ...moves, [move]: details } }), mon('s', 'player', sipper), mon('f', 'opponent')];
    const res = resolveTurn(active, active, { active_pokemon_ids: ['a', 's', 'f'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['a'] } } }, {});
    return res.updatedCombatants!.find((c: any) => c.id === 's').stat_stages?.attack || 0;
  };
  const aroma = { ...status('Aromatherapy'), type: 'grass' };
  it('official: an ally\'s Aromatherapy (Grass, PS target allyTeam) gives the holder +1 Atk; a non-Grass side move doesn\'t', () => {
    expect(run({ ability_id: 'sap-sipper' }, 'Aromatherapy', aroma)).toBe(1);
    expect(run({ ability_id: 'sap-sipper' }, 'Aromatherapy', { ...aroma, type: 'normal' })).toBe(0);
    expect(run({}, 'Aromatherapy', aroma)).toBe(0);
  });
  it('homebrew: an ability built from absorb_damage with ally_side, and a custom team-side Grass move, do the same', () => {
    const custom_ability = { id: 'leafy', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'absorb_damage', parameters: { type: 'Grass', effect: 'Nullify Only', boost_stat: 'Attack', boost_stages: 1, ally_side: true } }] }] };
    const bloom = { ...status('Bloom'), type: 'grass', id: 'bloom', custom: true, target: 'user-and-allies', flags: [], triggers: [] };
    expect(run({ ability_id: 'leafy', custom_ability }, 'Bloom', bloom)).toBe(1);
  });
});

describe('Parental Bond: the second hit is its own hit at 0.25 (PS data/abilities.ts parentalbond.onPrepareHit; sim/battle-actions.ts modifyDamage bondModifier)', () => {
  // Tackle 40 BP, Atk = Def 120, STAB: hit 1 at roll 100 = 19 -> STAB tr((19 * 6144 + 2047) / 4096) = 28;
  // hit 2: 19 -> modify(19, 0.25) = tr((19 * 1024 + 2047) / 4096) = 5 -> roll 85: 4 -> STAB tr((4 * 6144 + 2047) / 4096) = 6
  const run = (ability: Record<string, any>) => {
    const active = [mon('a', 'player', ability), mon('f', 'opponent')];
    const res = resolveTurn(active, active, { active_pokemon_ids: ['a', 'f'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Tackle', targetIds: ['f'] } } },
      { damageRoll_a_with_Tackle_on_f: 100, damageRoll_a_with_Tackle_on_f_hit_1: 85 });
    return { lost: 200 - res.updatedCombatants!.find((c: any) => c.id === 'f').current_hp, keys: res.rolls!.map((r: any) => r.key) };
  };
  const spread = (ability: Record<string, any>) => {
    const surf = { name: 'Surf', type: 'water', category: 'special', power: 90, accuracy: 100 };
    const active = [mon('a', 'player', { ...ability, moves_details: { ...moves, Surf: surf } }), mon('x', 'opponent'), mon('y', 'opponent')];
    const res = resolveTurn(active, active, { active_pokemon_ids: ['a', 'x', 'y'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Surf', targetIds: ['x', 'y'] } } }, {});
    return res.rolls!.filter((r: any) => r.key.startsWith('damageRoll_')).length;
  };
  const check = (ability: Record<string, any>) => {
    const { lost, keys } = run(ability);
    expect(lost).toBe(28 + 6);
    expect(keys).toContain('isCrit_a_with_Tackle_on_f_hit_1');
    // a spread move hits each target once (PS: no Parental Bond on move.spreadHit)
    expect(spread(ability)).toBe(2);
  };
  it('official: Parental Bond', () => check({ ability_id: 'parental-bond' }));
  it('homebrew: an ability built only from multi_hit_parental_bond does the same', () => check({ ability_id: 'twin',
    custom_ability: { id: 'twin', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'multi_hit_parental_bond', parameters: { second_hit_multiplier: 0.25 } }] }] } }));
});

describe('Sleep Talk uses one of the user\'s other moves, picked by the table (PS data/moves.ts sleeptalk: onTry slp / Comatose; onHit sample, nosleeptalk / charge excluded)', () => {
  const extra = { 'Solar Beam': { name: 'Solar Beam', type: 'grass', category: 'special', power: 120, accuracy: 100 } };
  const run = (move: string, details: any, answers: Record<string, any>, sleeper: Record<string, any> = { status_conditions: [{ type: 'Asleep', turns_left: 2 }] }) => {
    const active = [mon('a', 'player', { moves_details: { ...moves, ...extra, [move]: details }, ...sleeper }), mon('f', 'opponent')];
    const res = resolveTurn(active, active, { active_pokemon_ids: ['a', 'f'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['a'] } } }, answers);
    return { f: res.updatedCombatants!.find((c: any) => c.id === 'f'), roll: res.rolls!.find((r: any) => r.key === 'calledMove_a') };
  };
  const check = (move: string, details: any) => {
    const { f, roll } = run(move, details, { calledMove_a: 'Tackle', willHit_a_with_Tackle_on_f: true });
    // the pick list: Tackle and Splash (Solar Beam has flags.charge; never itself)
    expect(roll!.choices!.map((c: any) => c.value)).toEqual(['Tackle', 'Splash']);
    expect(f.current_hp).toBeLessThan(200);
    // awake: it fails
    expect(run(move, details, { calledMove_a: 'Tackle' }, {}).f.current_hp).toBe(200);
  };
  it('official: Sleep Talk calls Tackle while asleep', () => check('Sleep Talk', { ...status('Sleep Talk') }));
  it('official: Comatose counts as asleep', () => {
    expect(run('Sleep Talk', status('Sleep Talk'), { calledMove_a: 'Tackle', willHit_a_with_Tackle_on_f: true }, { ability_id: 'comatose' }).f.current_hp).toBeLessThan(200);
  });
  it('homebrew: a custom move with call_own_move does the same', () => check('Dream Echo', { ...status('Dream Echo'), id: 'dream-echo', custom: true, priority: 0, flags: ['sleepusable'],
    triggers: [{ event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } }, conditions: [], actions: [{ id: 'call_own_move', parameters: { requires_status: 'sleep', exclude_flags: 'nosleeptalk, charge' } }] }] }));
});

describe('Healing Wish / Lunar Dance heal the Pokémon that comes in next (PS data/moves.ts healingwish: selfdestruct ifHit, slotCondition onSwap heal(maxhp) + clearStatus)', () => {
  const check = (move: string, details: any) => {
    const active = [mon('a', 'player', { moves_details: { ...moves, [move]: details } }), mon('f', 'opponent')];
    const res = resolveTurn(active, active, { active_pokemon_ids: ['a', 'f'], field_effects: {}, queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['a'] } } }, {});
    expect(res.updatedCombatants!.find((c: any) => c.id === 'a').current_hp).toBe(0);
    const field = res.sessionUpdates.field_effects;
    // the replacement, hurt and burned, enters next turn (no turns_on_field yet: resolvePendingEntries)
    const b = { ...mon('b', 'player', { current_hp: 50, status_conditions: [{ type: 'Burned' }] }), turns_on_field: undefined };
    const next = resolveTurn([b, mon('f', 'opponent')], [b, mon('f', 'opponent')], { active_pokemon_ids: ['b', 'f'], field_effects: JSON.parse(JSON.stringify(field)), queued_actions: {} }, {});
    const healed = next.updatedCombatants!.find((c: any) => c.id === 'b');
    expect(healed.current_hp).toBe(200);
    expect(healed.status_conditions).toEqual([]);
    expect(Object.keys(next.sessionUpdates.field_effects.playerSideConditions || {})).toEqual([]);
    // a healthy entrant leaves the wish for a later one (PS onSwap: only if hp < maxhp or status)
    const fresh = { ...mon('c', 'player'), turns_on_field: undefined };
    const kept = resolveTurn([fresh, mon('f', 'opponent')], [fresh, mon('f', 'opponent')], { active_pokemon_ids: ['c', 'f'], field_effects: JSON.parse(JSON.stringify(field)), queued_actions: {} }, {});
    expect(Object.keys(kept.sessionUpdates.field_effects.playerSideConditions)).toHaveLength(1);
  };
  it('official: Healing Wish', () => check('Healing Wish', { ...status('Healing Wish'), type: 'psychic' }));
  it('official: Lunar Dance', () => check('Lunar Dance', { ...status('Lunar Dance'), type: 'psychic' }));
  it('homebrew: a custom move that faints the user and starts the Healing Wish side condition does the same', () => check('Last Gift', { ...status('Last Gift'), id: 'last-gift', custom: true, priority: 0, flags: [],
    triggers: [{ event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } }, conditions: [], actions: [{ id: 'self_destruct_move', parameters: { when: 'ifHit' } }, { id: 'set_side_condition', parameters: { condition: 'Healing Wish' } }] }] }));
});

describe('Commander (PS data/abilities.ts commander.onUpdate; data/conditions.ts commanding / commanded)', () => {
  const run = (ability: Record<string, any>, allySpecies = 'dondozo') => {
    const tatsu = { ...mon('t', 'player', { species_id: 'tatsugiri-curly', ...ability }), turns_on_field: undefined };
    const ally = { ...mon('d', 'player', { species_id: allySpecies }), turns_on_field: undefined };
    const active = [tatsu, ally, mon('f', 'opponent')];
    const res = resolveTurn(active, active, { active_pokemon_ids: ['t', 'd', 'f'], queued_actions: {
      f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Tackle', targetIds: ['t'] },
      t: { pokemonId: 't', type: 'FIGHT', moveName: 'Tackle', targetIds: ['f'] }
    } }, { willHit_f_with_Tackle_on_t: true, willHit_t_with_Tackle_on_f: true });
    return (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
  };
  const check = (ability: Record<string, any>) => {
    const get = run(ability);
    // only the Dondozo gets +2 (ours used to boost Tatsugiri too)
    expect(get('d').stat_stages).toMatchObject({ attack: 2, defense: 2, speed: 2 });
    expect(get('t').stat_stages?.attack || 0).toBe(0);
    // the commanding Tatsugiri can't be hit and skips its own move
    expect(get('t').current_hp).toBe(200);
    expect(get('f').current_hp).toBe(200);
    // no Dondozo: nothing happens
    const alone = run(ability, 'pikachu');
    expect(alone('d').stat_stages?.attack || 0).toBe(0);
    expect(alone('t').current_hp).toBeLessThan(200);
  };
  it('official: Commander', () => check({ ability_id: 'commander' }));
  it('homebrew: a copy of the official rules behaves the same', () => check({ ability_id: 'captain', custom_ability: { id: 'captain', triggers: JSON.parse(JSON.stringify(AbilityMechanics.commander)) } }));
});

describe('Item-taking moves and Sticky Hold (PS data/moves.ts thief / covet / knockoff onAfterHit, trick / switcheroo onHit; data/abilities.ts stickyhold.onTakeItem)', () => {
  const extra = {
    Thief: { name: 'Thief', type: 'dark', category: 'physical', power: 60, accuracy: 100 },
    'Knock Off': { name: 'Knock Off', type: 'dark', category: 'physical', power: 65, accuracy: 100 },
    Trick: { ...status('Trick'), type: 'psychic', accuracy: 100 }
  };
  const run = (move: string, user: Record<string, any>, foe: Record<string, any>, movesExtra: Record<string, any> = {}) => {
    const active = [mon('a', 'player', { moves_details: { ...moves, ...extra, ...movesExtra }, ...user }), mon('f', 'opponent', foe)];
    const res = resolveTurn(active, active, { active_pokemon_ids: ['a', 'f'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['f'] } } },
      { [`willHit_a_with_${move.replace(/ /g, '_')}_on_f`]: true });
    const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
    return [get('a').held_item_id ?? null, get('f').held_item_id ?? null];
  };
  it('official: Thief takes the item, Knock Off removes it, Trick swaps', () => {
    expect(run('Thief', {}, { held_item_id: 'leftovers' })).toEqual(['leftovers', null]);
    expect(run('Knock Off', { held_item_id: 'life-orb' }, { held_item_id: 'leftovers' })).toEqual(['life-orb', null]);
    expect(run('Trick', { held_item_id: 'choice-scarf' }, { held_item_id: 'leftovers' })).toEqual(['leftovers', 'choice-scarf']);
  });
  it('official: Sticky Hold keeps the item against all three', () => {
    for (const move of ['Thief', 'Knock Off', 'Trick']) expect(run(move, { held_item_id: move === 'Thief' ? null : 'choice-scarf' }, { held_item_id: 'leftovers', ability_id: 'sticky-hold' })[1]).toBe('leftovers');
  });
  it('homebrew: a custom move with pickpocket_steal discard, against a homebrew sticky_hold ability, does the same', () => {
    const swat = { name: 'Swat', type: 'dark', category: 'physical', power: 50, accuracy: 100, custom: true, flags: ['contact', 'protect'],
      triggers: [{ event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } }, conditions: [], actions: [{ id: 'pickpocket_steal', parameters: { discard: true } }] }] };
    expect(run('Swat', { held_item_id: 'life-orb' }, { held_item_id: 'leftovers' }, { Swat: swat })).toEqual(['life-orb', null]);
    const glue = { id: 'glue', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'sticky_hold', parameters: {} }] }] };
    expect(run('Swat', {}, { held_item_id: 'leftovers', ability_id: 'glue', custom_ability: glue }, { Swat: swat })[1]).toBe('leftovers');
  });
});
