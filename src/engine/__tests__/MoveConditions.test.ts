// Wave 5 group 2: move conditions (PS data/moves.ts, cited per test). L50, base 100, 200 max HP everywhere.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const status = (name: string, extra: Record<string, any> = {}) => ({ name, type: 'normal', category: 'status', power: 0, accuracy: null, ...extra });
const moves: Record<string, any> = {
  Yawn: status('Yawn'),
  'Perish Song': status('Perish Song'),
  Curse: status('Curse', { type: 'ghost' }),
  Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 }
};
const hbMove = (name: string, statusName: string) => status(name, {
  custom: true, triggers: [{ event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'target', status_name: statusName } }] }]
});
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const turn = (active: any[], plan: Record<string, [string, string]>, answers: Record<string, any> = {}) => {
  const queued_actions = Object.fromEntries(Object.entries(plan).map(([id, [moveName, t]]) => [id, { pokemonId: id, type: 'FIGHT', moveName, targetIds: [t] }]));
  const res = resolveTurn(active, active, { active_pokemon_ids: active.map(c => c.id), queued_actions }, answers);
  return Object.assign((id: string) => res.updatedCombatants!.find((c: any) => c.id === id), { res });
};
const has = (c: any, re: RegExp) => (c.status_conditions || []).some((s: any) => re.test(s.type));
const atk = (c: any, re: RegExp) => Object.entries(c.stat_stages || {}).find(([k]) => re.test(k))?.[1] ?? 0;

describe('Yawn (PS data/moves.ts yawn: onTryHit, condition duration 2, onEnd trySetStatus slp)', () => {
  it('the target falls asleep at the end of the next turn, not this one', () => {
    const first = turn([mon('a', 'player'), mon('t', 'opponent')], { a: ['Yawn', 't'] });
    expect(has(first('t'), /yawn/i)).toBe(true);
    expect(has(first('t'), /asleep/i)).toBe(false);
    const second = turn([mon('a', 'player'), first('t')], {}, { statusTurns_slp_t: 2 });
    expect(has(second('t'), /yawn/i)).toBe(false);
    expect(has(second('t'), /asleep/i)).toBe(true);
  });

  it('fails on a target with a status or one that cannot sleep (Insomnia)', () => {
    expect(has(turn([mon('a', 'player'), mon('t', 'opponent', { status_conditions: [{ type: 'Paralyzed' }] })], { a: ['Yawn', 't'] })('t'), /yawn/i)).toBe(false);
    expect(has(turn([mon('a', 'player'), mon('t', 'opponent', { ability_id: 'insomnia' })], { a: ['Yawn', 't'] })('t'), /yawn/i)).toBe(false);
  });

  it('homebrew: a custom move applying Yawn behaves the same', () => {
    const first = turn([mon('a', 'player', { moves_details: { Drowse: hbMove('Drowse', 'Yawn') } }), mon('t', 'opponent')], { a: ['Drowse', 't'] });
    expect(has(first('t'), /yawn/i)).toBe(true);
    expect(has(turn([mon('a', 'player'), first('t')], {}, { statusTurns_slp_t: 2 })('t'), /asleep/i)).toBe(true);
  });
});

describe('Perish Song (PS data/moves.ts perishsong.onHitField, condition duration 4, onEnd faint)', () => {
  it('every active Pokémon gets a count of 3 after the turn it is used; Soundproof is spared', () => {
    const get = turn([mon('a', 'player'), mon('t', 'opponent'), mon('s', 'opponent', { ability_id: 'soundproof' })], { a: ['Perish Song', 't'] });
    for (const id of ['a', 't']) expect(get(id).status_conditions.find((s: any) => /perish/i.test(s.type))?.turns_left).toBe(3);
    expect(has(get('s'), /perish/i)).toBe(false);
    expect(get.res.logs.some((l: string) => l.includes('perish count fell to 3'))).toBe(true);
  });

  it('faints when the count runs out (fourth end of turn)', () => {
    const get = turn([mon('a', 'player', { status_conditions: [{ type: 'Perish Song', turns_left: 1, is_volatile: true }] }), mon('t', 'opponent')], {});
    expect(get('a').current_hp).toBe(0);
  });

  it('homebrew: a custom move applying Perish Song starts the same count', () => {
    const get = turn([mon('a', 'player', { moves_details: { Dirge: hbMove('Dirge', 'Perish Song') } }), mon('t', 'opponent')], { a: ['Dirge', 't'] });
    expect(get('t').status_conditions.find((s: any) => /perish/i.test(s.type))?.turns_left).toBe(3);
  });
});

describe('Curse (PS data/moves.ts curse: onTryHit, onHit directDamage(maxhp / 2), condition.onResidual damage(baseMaxhp / 4))', () => {
  it('Ghost user: pays 100 of 200 HP; the target loses 50 at the end of each turn', () => {
    const get = turn([mon('a', 'player', { types: ['ghost'] }), mon('t', 'opponent')], { a: ['Curse', 't'] });
    expect(get('a').current_hp).toBe(100);
    expect(has(get('t'), /curse/i)).toBe(true);
    expect(get('t').current_hp).toBe(150);
  });

  it('Magic Guard: the user still pays, a cursed holder takes no damage', () => {
    const get = turn([mon('a', 'player', { types: ['ghost'], ability_id: 'magic-guard' }), mon('t', 'opponent', { ability_id: 'magic-guard' })], { a: ['Curse', 't'] });
    expect(get('a').current_hp).toBe(100);
    expect(has(get('t'), /curse/i)).toBe(true);
    expect(get('t').current_hp).toBe(200);
  });

  it('non-Ghost user: -1 Speed, +1 Attack, +1 Defense, no curse', () => {
    const get = turn([mon('a', 'player'), mon('t', 'opponent')], { a: ['Curse', 't'] });
    expect(atk(get('a'), /^spe/i)).toBe(-1);
    expect(atk(get('a'), /^att/i)).toBe(1);
    expect(atk(get('a'), /^def/i)).toBe(1);
    expect(get('a').current_hp).toBe(200);
    expect(has(get('t'), /curse/i)).toBe(false);
  });

  it('homebrew: a custom move applying Curse deals 1/4 per turn', () => {
    const get = turn([mon('a', 'player', { moves_details: { Hex2: hbMove('Hex2', 'Curse') } }), mon('t', 'opponent')], { a: ['Hex2', 't'] });
    expect(get('t').current_hp).toBe(150);
  });
});

describe('Weather-scaled heals (PS data/moves.ts synthesis / shoreup / floralhealing / junglehealing onHit, PS modify)', () => {
  const healMoves: Record<string, any> = {
    Synthesis: status('Synthesis', { type: 'grass' }), 'Shore Up': status('Shore Up', { type: 'ground' }),
    'Floral Healing': status('Floral Healing', { type: 'fairy' }), 'Jungle Healing': status('Jungle Healing', { type: 'grass' })
  };
  const run = (move: string, weather: string, extra: Record<string, any> = {}, target = 'a', terrain?: string) => {
    const active = [mon('a', 'player', { current_hp: 10, types: ['rock'], moves_details: healMoves }), mon('b', 'player', { current_hp: 10, ...extra }), mon('t', 'opponent')];
    const res = resolveTurn(active, active, {
      active_pokemon_ids: ['a', 'b', 't'], field_effects: { weather, ...(terrain ? { terrain } : {}) },
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: [target] } }
    }, {});
    return (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
  };
  // 200 max HP: modify(200, 0.5) = 100, modify(200, 0.667) = (200 * 2732 + 2047) >> 12 = 133, modify(200, 0.25) = 50
  it('Synthesis heals 1/2 in clear weather, 133 in sun (and harsh sun), 50 in rain / sand / snow', () => {
    expect(run('Synthesis', 'Clear')('a').current_hp).toBe(110);
    expect(run('Synthesis', 'Sunshine')('a').current_hp).toBe(143);
    expect(run('Synthesis', 'Harsh Sunshine')('a').current_hp).toBe(143);
    for (const w of ['Rain', 'Sandstorm', 'Snow']) expect(run('Synthesis', w)('a').current_hp).toBe(60);
  });

  it('Shore Up heals 133 in sand, else 1/2; Floral Healing heals the target 133 on Grassy Terrain, else 1/2', () => {
    expect(run('Shore Up', 'Sandstorm')('a').current_hp).toBe(143);
    expect(run('Shore Up', 'Sunshine')('a').current_hp).toBe(110);
    expect(run('Floral Healing', 'Clear', {}, 'b', 'Grassy')('b').current_hp).toBe(155); // + floor(200 / 16) = 12 Grassy Terrain heal at the end of the turn
    expect(run('Floral Healing', 'Clear', {}, 'b')('b').current_hp).toBe(110);
  });

  it("Jungle Healing heals the user's side 1/4 and cures their status", () => {
    const get = run('Jungle Healing', 'Clear', { status_conditions: [{ type: 'Paralyzed' }] });
    expect(get('a').current_hp).toBe(60);
    expect(get('b').current_hp).toBe(60);
    expect(get('b').status_conditions.length).toBe(0);
    expect(get('t').current_hp).toBe(200);
  });
});

describe("Body Press (PS data/moves.ts bodypress overrideOffensiveStat 'def')", () => {
  // Fighting 80 BP into a Fire type, no STAB: floor(floor(22 * 80 * A / D) / 50) + 2; A = D -> 37, A = 2D -> 72
  const press = { 'Body Press': { name: 'Body Press', type: 'fighting', category: 'physical', power: 80, accuracy: 100 } };
  const hit = (stages: Record<string, number>, movesDetails: any = press, move = 'Body Press') =>
    200 - turn([mon('a', 'player', { stat_stages: stages, moves_details: movesDetails }), mon('t', 'opponent', { types: ['fire'] })], { a: [move, 't'] })('t').current_hp;
  it("uses the user's Defense and its stages, not Attack", () => {
    expect(hit({})).toBe(37);
    expect(hit({ defense: 2 })).toBe(72);
    expect(hit({ attack: 2 })).toBe(37);
  });

  it('homebrew: scale_by_stat on a special move uses that stat too', () => {
    const beam = { Shellbeam: { name: 'Shellbeam', custom: true, type: 'fighting', category: 'special', power: 80, accuracy: 100, triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'scale_by_stat', parameters: { stat: 'defense' } }] }] } };
    expect(hit({ defense: 2 }, beam, 'Shellbeam')).toBe(72);
  });
});

describe('Charge-turn boosts (PS data/moves.ts meteorbeam / electroshot onTryMove: boost before the Power Herb / rain check; geomancy boosts on the hit)', () => {
  const sp = (c: any) => atk(c, /^special-?attack$|^spa$|^special_attack$/i);
  const charge: Record<string, any> = {
    'Meteor Beam': { name: 'Meteor Beam', type: 'rock', category: 'special', power: 120, accuracy: 100 },
    'Electro Shot': { name: 'Electro Shot', type: 'electric', category: 'special', power: 130, accuracy: 100 },
    Geomancy: status('Geomancy', { type: 'fairy' }),
    'Star Beam': { name: 'Star Beam', custom: true, type: 'rock', category: 'special', power: 120, accuracy: 100, triggers: [{ event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'charge_move', parameters: { charge_turns: 1, stat_boost: 'special-attack' } }] }] }
  };
  const two = (move: string, extra: Record<string, any> = {}, field: Record<string, any> = {}) => {
    const run = (a: any) => {
      const active = [a, mon('t', 'opponent', { current_hp: 999, max_hp: 999 })];
      const res = resolveTurn(active, active, { active_pokemon_ids: ['a', 't'], field_effects: field, queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: [move === 'Geomancy' ? 'a' : 't'] } } }, {});
      return res.updatedCombatants!.find((c: any) => c.id === 'a');
    };
    const first = run(mon('a', 'player', { moves_details: charge, ...extra }));
    return [first, run(first)];
  };
  it('Meteor Beam: +1 SpA on the charge turn and nothing more on the hit', () => {
    const [first, second] = two('Meteor Beam');
    expect(sp(first)).toBe(1);
    expect(sp(second)).toBe(1);
  });
  it('Electro Shot: +1 SpA on the charge turn (not on the hit)', () => {
    expect(sp(two('Electro Shot')[0])).toBe(1);
    expect(sp(two('Electro Shot')[1])).toBe(1);
  });
  it('Geomancy: no boost while charging, +2 SpA on the turn it is used', () => {
    const [first, second] = two('Geomancy');
    expect(sp(first)).toBe(0);
    expect(sp(second)).toBe(2);
  });
  // PS electroshot.onTryMove: `['raindance', 'primordialsea'].includes(attacker.effectiveWeather())` fires at once
  const firstTurn = (move: string, weather: string, foeExtra: Record<string, any> = {}) => {
    const active = [mon('a', 'player', { moves_details: charge }), mon('t', 'opponent', { current_hp: 999, max_hp: 999, ...foeExtra })];
    const res = resolveTurn(active, active, { active_pokemon_ids: ['a', 't'], field_effects: { weather }, queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['t'] } } }, {});
    return { a: res.updatedCombatants!.find((c: any) => c.id === 'a'), t: res.updatedCombatants!.find((c: any) => c.id === 't') };
  };
  it('Electro Shot fires on turn 1 in rain or heavy rain (+1 SpA first); a foe\'s Cloud Nine makes it charge', () => {
    for (const weather of ['Rain', 'Heavy Rain']) {
      const { a, t } = firstTurn('Electro Shot', weather);
      expect(sp(a)).toBe(1);
      expect(t.current_hp).toBeLessThan(999);
    }
    const nine = firstTurn('Electro Shot', 'Rain', { ability_id: 'cloud-nine' });
    expect(sp(nine.a)).toBe(1);
    expect(nine.t.current_hp).toBe(999);
  });
  it('homebrew: a charge_move with bypass_weather rain does the same', () => {
    charge['Rain Beam'] = { ...charge['Star Beam'], name: 'Rain Beam', triggers: [{ event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'charge_move', parameters: { charge_turns: 1, stat_boost: 'special-attack', bypass_weather: 'rain' } }] }] };
    expect(firstTurn('Rain Beam', 'Rain').t.current_hp).toBeLessThan(999);
    expect(firstTurn('Rain Beam', 'Rain', { ability_id: 'cloud-nine' }).t.current_hp).toBe(999);
  });
  it('homebrew: a charge_move stat_boost still raises when Power Herb skips the charge', () => {
    const [first] = two('Star Beam', { held_item_id: 'power-herb' });
    expect(first.held_item_id).toBeFalsy();
    expect(sp(first)).toBe(1);
  });
});

describe('Shed Tail (PS data/moves.ts shedtail onTryHit / onHit directDamage(ceil(maxhp / 2)); substitute hp floor(maxhp / 4))', () => {
  const tail = { 'Shed Tail': status('Shed Tail') };
  const use = (hp: number, movesDetails: any = tail, move = 'Shed Tail') =>
    turn([mon('a', 'player', { max_hp: 201, current_hp: hp, moves_details: movesDetails }), mon('t', 'opponent')], { a: [move, 't'] });
  it('costs ceil(201 / 2) = 101 and makes a 50 HP substitute; fails at 101 HP', () => {
    const get = use(201);
    expect(get('a').current_hp).toBe(100);
    expect(get('a').substitute_hp).toBe(50);
    expect(use(101)('a').current_hp).toBe(101);
  });
  it('homebrew: substitute_move with cost_rounding ceil and sub_hp_percent 25', () => {
    const doll = { Doll: status('Doll', { custom: true, triggers: [{ event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'substitute_move', parameters: { hp_cost_percent: 50, cost_rounding: 'ceil', sub_hp_percent: 25 } }] }] }) };
    const get = use(201, doll, 'Doll');
    expect(get('a').current_hp).toBe(100);
    expect(get('a').substitute_hp).toBe(50);
  });
});

describe('Roost and Smack Down (PS data/moves.ts roost.condition.onType, smackdown.condition / sim/pokemon.ts isGrounded)', () => {
  // Earthquake 100 BP from a Normal type into a neutral target: floor(22 * 100 / 50) + 2 = 46
  const quake = { Earthquake: { name: 'Earthquake', type: 'ground', category: 'physical', power: 100, accuracy: 100 } };
  const extra = {
    Roost: status('Roost', { type: 'flying' }),
    'Smack Down': { name: 'Smack Down', type: 'rock', category: 'physical', power: 50, accuracy: 100 },
    Perch: status('Perch', { custom: true, triggers: [{ event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Roost' } }] }] }),
    Swat: status('Swat', { custom: true, triggers: [{ event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'target', status_name: 'Smack Down' } }] }] })
  };
  const bird = (types: string[]) => mon('b', 'player', { types, current_hp: 50, moves_details: { ...moves, ...extra } });
  const digger = () => mon('d', 'opponent', { stat_stages: { speed: -1 }, moves_details: { ...quake, ...extra } });
  it('Roost: the user loses Flying for the rest of the turn (pure Flying becomes Normal), then gets it back', () => {
    for (const types of [['normal', 'flying'], ['flying']]) {
      const get = turn([bird(types), digger()], { b: ['Roost', 'b'], d: ['Earthquake', 'b'] });
      expect(get('b').current_hp).toBe(150 - 46);
      expect(get('b').types).toEqual(types);
    }
    expect(turn([bird(['normal', 'flying']), digger()], { d: ['Earthquake', 'b'] })('b').current_hp).toBe(50);
  });
  it('Smack Down grounds an airborne target for the next Earthquake; not applied to grounded ones', () => {
    const first = turn([mon('a', 'player', { moves_details: { ...moves, ...extra } }), mon('f', 'opponent', { types: ['normal', 'flying'] }), mon('g', 'opponent')], { a: ['Smack Down', 'f'] });
    expect(has(first('f'), /smack/i)).toBe(true);
    const ground = turn([mon('a', 'player', { moves_details: { ...moves, ...extra } }), mon('g', 'opponent')], { a: ['Smack Down', 'g'] });
    expect(has(ground('g'), /smack/i)).toBe(false);
    const hp = first('f').current_hp;
    expect(turn([mon('q', 'player', { moves_details: quake }), first('f')], { q: ['Earthquake', 'f'] })('f').current_hp).toBe(hp - 46);
  });
  it('homebrew: custom moves applying Roost / Smack Down do the same', () => {
    const get = turn([bird(['normal', 'flying']), digger()], { b: ['Perch', 'b'], d: ['Earthquake', 'b'] });
    expect(get('b').current_hp).toBe(50 - 46);
    const swat = turn([mon('a', 'player', { moves_details: { ...moves, ...extra } }), mon('f', 'opponent', { types: ['normal', 'flying'] })], { a: ['Swat', 'f'] });
    expect(turn([mon('q', 'player', { moves_details: quake }), swat('f')], { q: ['Earthquake', 'f'] })('f').current_hp).toBe(200 - 46);
  });
});

describe('Counter / Mirror Coat / Metal Burst (PS data/moves.ts counter / mirrorcoat / metalburst damageCallback)', () => {
  // Tackle from a Normal type: floor(22 * 40 / 50) + 2 = 19, STAB modify(19, 1.5) = 28; Ember (no STAB) = 19
  const back: Record<string, any> = {
    Counter: { name: 'Counter', type: 'fighting', category: 'physical', power: 0, accuracy: 100 },
    'Mirror Coat': { name: 'Mirror Coat', type: 'psychic', category: 'special', power: 0, accuracy: 100 },
    'Metal Burst': { name: 'Metal Burst', type: 'steel', category: 'physical', power: 0, accuracy: 100 },
    // PokéAPI gives Comeuppance power 1 (DOCS/SHOWDOWN_REFERENCE.md); PS: no base power, damageCallback
    Comeuppance: { name: 'Comeuppance', type: 'dark', category: 'physical', power: 1, accuracy: 100 },
    Payback3: { name: 'Payback3', custom: true, type: 'normal', category: 'physical', power: 0, accuracy: 100, triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'fixed_damage_move', parameters: { damage_type: 'returned_hit', category: 'physical', multiplier: 3 } }] }] }
  };
  const duel = (hit: string, reply: string) => turn([
    mon('a', 'player', { moves_details: { ...moves, Ember: { name: 'Ember', type: 'fire', category: 'special', power: 40, accuracy: 100 } } }),
    mon('c', 'opponent', { stat_stages: { speed: -6 }, moves_details: back })
  ], { a: [hit, 'c'], c: [reply, 'a'] });
  it('Counter returns 2x a physical hit; fails against a special one', () => {
    const get = duel('Tackle', 'Counter');
    expect(get('c').current_hp).toBe(172);
    expect(get('a').current_hp).toBe(144);
    expect(duel('Ember', 'Counter')('a').current_hp).toBe(200);
  });
  it('Mirror Coat returns 2x a special hit; Metal Burst 1.5x either', () => {
    expect(duel('Ember', 'Mirror Coat')('a').current_hp).toBe(200 - 38);
    expect(duel('Tackle', 'Mirror Coat')('a').current_hp).toBe(200);
    expect(duel('Tackle', 'Metal Burst')('a').current_hp).toBe(200 - 42);
  });
  it('Comeuppance returns 1.5x the last hit of either category (PS comeuppance damageCallback): Tackle 28 -> 42, Ember 19 -> 28', () => {
    expect(duel('Tackle', 'Comeuppance')('a').current_hp).toBe(200 - 42);
    expect(duel('Ember', 'Comeuppance')('a').current_hp).toBe(200 - 28);
  });
  it('homebrew: returned_hit with its own multiplier', () => {
    expect(duel('Tackle', 'Payback3')('a').current_hp).toBe(200 - 84);
  });
});

describe("Trapping (PS data/conditions.ts trapped; data/moves.ts meanlook / jawlock / octolock; data/abilities.ts magnetpull)", () => {
  const trapMoves: Record<string, any> = {
    'Mean Look': status('Mean Look', { type: 'normal' }),
    'Jaw Lock': { name: 'Jaw Lock', type: 'dark', category: 'physical', power: 80, accuracy: 100 },
    Octolock: status('Octolock', { type: 'fighting', accuracy: 100 }),
    Snare: status('Snare', { custom: true, triggers: [{ event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'target', status_name: 'Trapped' } }] }] })
  };
  const switches = (active: any[], who: string, bench = 'x') => {
    const all = [...active, mon(bench, active.find(c => c.id === who).side)];
    const res = resolveTurn(active, all, { active_pokemon_ids: active.map(c => c.id), queued_actions: { [who]: { pokemonId: who, type: 'SWITCH', newPokemonId: bench } } }, {});
    return res.logs.some((l: string) => l.includes('switched out'));
  };
  it('Mean Look traps the target until its user leaves; Ghost types are immune', () => {
    const get = turn([mon('a', 'player', { moves_details: trapMoves }), mon('t', 'opponent')], { a: ['Mean Look', 't'] });
    expect(has(get('t'), /trapped/i)).toBe(true);
    expect(switches([get('a'), get('t')], 't')).toBe(false);
    expect(switches([get('t')], 't')).toBe(true);
    expect(has(turn([mon('a', 'player', { moves_details: trapMoves }), mon('g', 'opponent', { types: ['ghost'] })], { a: ['Mean Look', 'g'] })('g'), /trapped/i)).toBe(false);
  });
  it('Jaw Lock traps both; Octolock traps and lowers Def / SpD by 1 each turn', () => {
    const jaw = turn([mon('a', 'player', { moves_details: trapMoves }), mon('t', 'opponent')], { a: ['Jaw Lock', 't'] });
    expect(switches([jaw('a'), jaw('t')], 'a')).toBe(false);
    expect(switches([jaw('a'), jaw('t')], 't')).toBe(false);
    const oct = turn([mon('a', 'player', { moves_details: trapMoves }), mon('t', 'opponent')], { a: ['Octolock', 't'] })('t');
    expect(atk(oct, /^def/i)).toBe(-1);
    expect(atk(oct, /^special-?def/i)).toBe(-1);
  });
  it('Magnet Pull traps Steel-type foes only', () => {
    expect(switches([mon('m', 'player', { ability_id: 'magnet-pull' }), mon('s', 'opponent', { types: ['steel'] })], 's')).toBe(false);
    expect(switches([mon('m', 'player', { ability_id: 'magnet-pull' }), mon('s', 'opponent')], 's')).toBe(true);
  });
  it('homebrew: a custom move applying Trapped', () => {
    const get = turn([mon('a', 'player', { moves_details: trapMoves }), mon('t', 'opponent')], { a: ['Snare', 't'] });
    expect(switches([get('a'), get('t')], 't')).toBe(false);
  });
});

describe('Multi-accuracy moves (PS sim/battle-actions.ts hitStepMoveHitLoop multiaccuracy; data/moves.ts triplekick basePowerCallback)', () => {
  // Triple Kick into a Fire type, no STAB: BP 10 / 20 / 30 -> floor(22 * BP / 50) + 2 = 6 / 10 / 15
  const kicks: Record<string, any> = {
    'Triple Kick': { name: 'Triple Kick', type: 'fighting', category: 'physical', power: 10, accuracy: 90 },
    Stomp3: { name: 'Stomp3', custom: true, type: 'fighting', category: 'physical', power: 10, accuracy: 90, triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'multi_accuracy', parameters: { escalating_power: true } }] }] }
  };
  const kick = (move: string, answers: Record<string, any> = {}, extra: Record<string, any> = {}) => {
    const active = [mon('a', 'player', { moves_details: kicks, ...extra }), mon('t', 'opponent', { types: ['fire'] })];
    const res = resolveTurn(active, active, { active_pokemon_ids: ['a', 't'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['t', 't', 't'] } } }, answers);
    return 200 - res.updatedCombatants!.find((c: any) => c.id === 't').current_hp;
  };
  it('power rises 10 / 20 / 30; a miss on a later hit ends the move', () => {
    expect(kick('Triple Kick')).toBe(31);
    expect(kick('Triple Kick', { willHit_a_with_Triple_Kick_on_t_hit_1: false })).toBe(6);
    expect(kick('Triple Kick', { willHit_a_with_Triple_Kick_on_t_hit_2: false })).toBe(16);
  });
  it('Skill Link skips the later accuracy checks', () => {
    expect(kick('Triple Kick', { willHit_a_with_Triple_Kick_on_t_hit_1: false }, { ability_id: 'skill-link' })).toBe(31);
  });
  it('homebrew: multi_accuracy with escalating_power', () => {
    expect(kick('Stomp3')).toBe(31);
    expect(kick('Stomp3', { willHit_a_with_Stomp3_on_t_hit_1: false })).toBe(6);
  });
});

describe('Pinch HP berries confuse a nature that dislikes them (PS data/items.ts figyberry / wikiberry onEat: getNature().minus)', () => {
  // Tackle with STAB = 28: 60 -> 32 HP (16%), the berry heals floor(200 / 3) = 66 -> 98
  const bite = (extra: Record<string, any>) => turn([mon('a', 'player'), mon('t', 'opponent', { current_hp: 60, ...extra })], { a: ['Tackle', 't'] })('t');
  it('Figy Berry: Modest (-Atk) holder heals and is confused; Adamant only heals', () => {
    const modest = bite({ held_item_id: 'figy-berry', nature: 'Modest' });
    expect(modest.current_hp).toBe(98);
    expect(has(modest, /confus/i)).toBe(true);
    const adamant = bite({ held_item_id: 'figy-berry', nature: 'Adamant' });
    expect(adamant.current_hp).toBe(98);
    expect(has(adamant, /confus/i)).toBe(false);
    expect(has(bite({ held_item_id: 'wiki-berry', nature: 'adamant' }), /confus/i)).toBe(true);
  });
  it('homebrew: check_nature_lowers in a custom rule', () => {
    const ab = { id: 'hb', name: 'Homebrew', triggers: [{ event: { id: 'passive' }, conditions: [{ id: 'check_nature_lowers', parameters: { target: 'self', operator: 'Equal To', stat: 'speed' } }], actions: [{ id: 'status_immunity_all', parameters: {} }] }] };
    const toxic = { Toxic: { name: 'Toxic', type: 'poison', category: 'status', power: 0, accuracy: null } };
    const hit = (nature: string) => turn([mon('a', 'player', { moves_details: toxic }), mon('t', 'opponent', { ability_id: 'hb', custom_ability: ab, nature })], { a: ['Toxic', 't'] })('t');
    expect(has(hit('Brave'), /poison/i)).toBe(false);
    expect(has(hit('Hardy'), /poison/i)).toBe(true);
  });
});

describe('Starf Berry (PS data/items.ts starfberry.onEat: +2 to a random stat below +6; Ripen doubles)', () => {
  const eat = (answers: Record<string, any>, extra: Record<string, any> = {}) =>
    turn([mon('a', 'player'), mon('t', 'opponent', { current_hp: 60, held_item_id: 'starf-berry', ...extra })], { a: ['Tackle', 't'] }, answers)('t');
  it('the table picks the stat: +2 there (+4 with Ripen)', () => {
    const t = eat({ randomStat_t: 'speed' });
    expect(atk(t, /^speed$/i)).toBe(2);
    expect(atk(t, /^attack$/i)).toBe(0);
    expect(atk(eat({ randomStat_t: 'defense' }, { ability_id: 'ripen' }), /^defense$/i)).toBe(4);
  });
  it('homebrew: boost_random_stat on a custom move', () => {
    const luck = { Luck: status('Luck', { custom: true, triggers: [{ event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'boost_random_stat', parameters: { target: 'self', stages: 1 } }] }] }) };
    expect(atk(turn([mon('a', 'player', { moves_details: luck }), mon('t', 'opponent')], { a: ['Luck', 'a'] }, { randomStat_a: 'special-defense' })('a'), /^special-?defense$/i)).toBe(1);
  });
});
