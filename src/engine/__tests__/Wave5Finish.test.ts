// Wave 5 closing MED findings (PS data/*.ts, cited per test). L50, base 100, 200 max HP everywhere.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { getPassiveStatMultiplier, getDamageModifiers, typeMultiplierIgnoringImmunity } from '../CombatantProperties';
import { calculateBaseRawDamage } from '../DamageCalculator';
import { handleFaintAbilities } from '../turn/TurnShared';
import { rollHitTargets } from '../battleSetup';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const status = (name: string, extra: Record<string, any> = {}) => ({ name, type: 'normal', category: 'status', power: 0, accuracy: null, ...extra });
const moves: Record<string, any> = {
  Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 },
  Swift: { name: 'Swift', type: 'normal', category: 'special', power: 60, accuracy: null },
  Splash: status('Splash'),
  'Shadow Ball': { name: 'Shadow Ball', type: 'ghost', category: 'special', power: 80, accuracy: 100 },
  'Ice Beam': { name: 'Ice Beam', type: 'ice', category: 'special', power: 90, accuracy: 100 },
  Ember: { name: 'Ember', type: 'fire', category: 'special', power: 40, accuracy: 100 },
  Scald: { name: 'Scald', type: 'water', category: 'special', power: 80, accuracy: 100 },
  'Flame Wheel': { name: 'Flame Wheel', type: 'fire', category: 'physical', power: 60, accuracy: 100 },
  'Hyper Voice': { name: 'Hyper Voice', type: 'normal', category: 'special', power: 90, accuracy: 100 },
  Sing: status('Sing', { accuracy: 55 }),
  'Bullet Seed': { name: 'Bullet Seed', type: 'grass', category: 'physical', power: 25, accuracy: 100 },
  'Population Bomb': { name: 'Population Bomb', type: 'normal', category: 'physical', power: 20, accuracy: 90 }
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
const stage = (c: any, re: RegExp) => Object.entries(c.stat_stages || {}).find(([k]) => re.test(k))?.[1] ?? 0;
const has = (c: any, re: RegExp) => (c.status_conditions || []).some((s: any) => re.test(s.type));
void stage; void has; void turn;

describe('Plus / Minus (PS data/abilities.ts minus.onModifySpA / plus.onModifySpA: an ally with Plus or Minus)', () => {
  const spa = (holder: any, others: any[]) => getPassiveStatMultiplier(holder, { battleEngine: { combatants: [holder, ...others] } }, 'special-attack');
  it('1.5x Sp. Atk only while another ally has Plus or Minus; never Attack', () => {
    const a = mon('a', 'player', { ability_id: 'minus' });
    expect(spa(a, [mon('b', 'player', { ability_id: 'plus' })])).toBe(1.5);
    expect(spa(a, [mon('b', 'player', { ability_id: 'minus' })])).toBe(1.5);
    expect(spa(a, [mon('t', 'opponent', { ability_id: 'plus' })])).toBe(1);
    expect(spa(a, [])).toBe(1);
    expect(getPassiveStatMultiplier(a, { battleEngine: { combatants: [a, mon('b', 'player', { ability_id: 'plus' })] } }, 'attack')).toBe(1);
    expect(spa(mon('p', 'player', { ability_id: 'plus' }), [mon('b', 'player', { ability_id: 'minus', current_hp: 0 })])).toBe(1);
  });
  it('homebrew: an ability keyed on other_allies having a listed ability does the same', () => {
    const custom_ability = { id: 'duet', triggers: [{ event: { id: 'passive' }, conditions: [{ id: 'check_ability', parameters: { target: 'other_allies', operator: 'Equal To', value: 'duet,plus' } }], actions: [{ id: 'multiply_stat', parameters: { target: 'self', stat: 'Sp. Atk', multiplier: 1.5 } }] }] };
    const a = mon('a', 'player', { ability_id: 'duet', custom_ability });
    expect(spa(a, [mon('b', 'player', { ability_id: 'plus' })])).toBe(1.5);
    expect(spa(a, [])).toBe(1);
  });
});

describe('Speed Boost (PS data/abilities.ts speedboost.onResidual: `if (pokemon.activeTurns)`)', () => {
  const switchTurn = (bench: any) => {
    const active = [mon('a', 'player'), mon('t', 'opponent')];
    const queued_actions = { a: { pokemonId: 'a', type: 'SWITCH', newPokemonId: 'b', actionDetails: { newPokemonId: 'b' } } };
    const res = resolveTurn(active, [...active, bench], { active_pokemon_ids: ['a', 't'], queued_actions }, {});
    return res.updatedCombatants!.find((c: any) => c.id === 'b');
  };
  it('+1 Speed at the end of a turn it started on the field (leads included), none on the turn it switched in', () => {
    expect(stage(turn([mon('a', 'player', { ability_id: 'speed-boost' }), mon('t', 'opponent')], {})('a'), /^speed$/)).toBe(1);
    expect(stage(turn([mon('a', 'player', { ability_id: 'speed-boost', turns_on_field: undefined }), mon('t', 'opponent')], {})('a'), /^speed$/)).toBe(1);
    const b = switchTurn(mon('b', 'player', { ability_id: 'speed-boost', turns_on_field: undefined }));
    expect(b).toBeTruthy();
    expect(stage(b, /^speed$/)).toBe(0);
    expect(b.turns_on_field).toBe(1);
  });
  it('homebrew: an on_turn_end boost gated on check_turns_on_field > 0 does the same', () => {
    const custom_ability = { id: 'rev', triggers: [{ event: { id: 'on_turn_end' }, conditions: [{ id: 'check_turns_on_field', parameters: { target: 'self', operator: 'Greater Than', turns: 0 } }], actions: [{ id: 'modify_stat', parameters: { target: 'self', stat: 'Attack', stages: 1 } }] }] };
    expect(stage(switchTurn(mon('b', 'player', { ability_id: 'rev', custom_ability, turns_on_field: undefined })), /^attack$/)).toBe(0);
    expect(stage(turn([mon('a', 'player', { ability_id: 'rev', custom_ability }), mon('t', 'opponent')], {})('a'), /^attack$/)).toBe(1);
  });
});

describe('Technician (PS data/abilities.ts technician.onBasePower: the base power the move is used with <= 60)', () => {
  const tech = mon('a', 'player', { ability_id: 'technician' });
  const plain = mon('a', 'player');
  const foe = mon('t', 'opponent');
  const state = { battleEngine: { combatants: [tech, foe] } };
  const phys = (power: any, extra: Record<string, any> = {}) => ({ name: 'X', type: 'normal', category: 'physical', power, ...extra });
  const dmg = (who: any, move: any) => calculateBaseRawDamage(who, foe, move, 1, 1, undefined, false, { battleEngine: { combatants: [who, foe] } }, 1);
  it('a 40 BP move hits like a 60 BP one; a variable-power move with no fixed power (null) gets nothing', () => {
    expect(dmg(tech, phys(40))).toBe(dmg(plain, phys(60)));
    expect(getDamageModifiers(tech, foe, phys(null), state, 'base_power')).toEqual([]);
    expect(getDamageModifiers(tech, foe, phys(0), state, 'base_power')).toEqual([]);
    expect(getDamageModifiers(tech, foe, phys(60), state, 'base_power')).toEqual([1.5]);
  });
  it('homebrew: a variable-power move overriding its power to 120 is not boosted (the override is the power compared)', () => {
    const override = [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'move_override', parameters: { base_power: 120 } }] }];
    const move = phys(0, { custom: true, triggers: override });
    expect(dmg(tech, move)).toBe(dmg(plain, move));
    expect(dmg(plain, move)).toBe(dmg(plain, phys(120)));
  });
});

describe('Beast Boost (PS data/abilities.ts beastboost.onSourceAfterFaint: source.getBestStat(true, true))', () => {
  // Base Atk 100 / Spe 98 with a Timid nature (+Spe, -Atk): the actual Speed is higher, so Speed rises (the base stat was used before)
  const timid = { base_stats: { ...stats, speed: 98 }, nature: 'Timid' };
  it('raises the highest actual stat (nature counts), ignoring stat stages', () => {
    const a = turn([mon('a', 'player', { ability_id: 'beast-boost', ...timid, stat_stages: { attack: 2 } }), mon('t', 'opponent', { current_hp: 1 })], { a: ['Tackle', 't'] })('a');
    expect(stage(a, /^speed$/)).toBe(1);
    expect(stage(a, /^attack$/)).toBe(2);
  });
  it('homebrew: boost_highest_stat on a custom KO ability does the same', () => {
    const custom_ability = { id: 'apex', triggers: [{ event: { id: 'on_fainting' }, conditions: [{ id: 'check_is_attacker', parameters: {} }], actions: [{ id: 'boost_highest_stat', parameters: { target: 'self' } }] }] };
    const a = turn([mon('a', 'player', { ability_id: 'apex', custom_ability, ...timid }), mon('t', 'opponent', { current_hp: 1 })], { a: ['Tackle', 't'] })('a');
    expect(stage(a, /^speed$/)).toBe(1);
  });
});

describe('Bulletproof (PS data/abilities.ts bulletproof.onTryHit: move.flags.bullet; flags breakable)', () => {
  const blocked = (attacker: any, move: string, target: any) => {
    const get = turn([attacker, target], { a: [move, 't'] }, { willHit_a_with_Population_Bomb_on_t: true });
    return get.res.logs.some((l: string) => /immune to bullet/i.test(l)) && get('t').current_hp === 200;
  };
  const bp = () => mon('t', 'opponent', { types: ['normal'], ability_id: 'bulletproof' });
  it('blocks bullet-flag moves only (Shadow Ball yes, Population Bomb no), and Mold Breaker ignores it', () => {
    expect(blocked(mon('a', 'player'), 'Shadow Ball', mon('t', 'opponent', { types: ['psychic'], ability_id: 'bulletproof' }))).toBe(true);
    expect(blocked(mon('a', 'player'), 'Population Bomb', bp())).toBe(false);
    expect(blocked(mon('a', 'player', { ability_id: 'mold-breaker' }), 'Shadow Ball', mon('t', 'opponent', { types: ['psychic'], ability_id: 'bulletproof' }))).toBe(false);
  });
  it('homebrew: a Bullet Moves immunity ability does the same, Mold Breaker included', () => {
    const custom_ability = { id: 'armor', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'immunity', parameters: { immunity_type: 'Move Attribute', attribute: 'Bullet Moves' } }] }] };
    const t = () => mon('t', 'opponent', { types: ['psychic'], ability_id: 'armor', custom_ability });
    expect(blocked(mon('a', 'player'), 'Shadow Ball', t())).toBe(true);
    expect(blocked(mon('a', 'player', { ability_id: 'mold-breaker' }), 'Shadow Ball', t())).toBe(false);
  });
});

describe('Battle Bond, Gen 9 (PS data/abilities.ts battlebond.onSourceAfterFaint: boost atk/spa/spe once; species greninjabond)', () => {
  const move = { name: 'Water Shuriken', category: 'special', type: 'water' };
  const ko = (koer: any) => handleFaintAbilities(koer, mon('f', 'opponent', { current_hp: 0 }), [koer], {}, [], 10, {}, move, [koer, mon('bench', 'opponent')]);
  it('+1 Attack, Sp. Atk and Speed on a KO, no form change; Ash-Greninja (Past form) does not boost', () => {
    const g = mon('g', 'player', { species_id: 'greninja-battle-bond', ability_id: 'battle-bond' });
    ko(g);
    expect([stage(g, /^attack$/), stage(g, /^special-attack$/), stage(g, /^speed$/), g.species_id]).toEqual([1, 1, 1, 'greninja-battle-bond']);
    const ash = mon('g', 'player', { species_id: 'greninja-ash', ability_id: 'battle-bond' });
    ko(ash);
    expect(stage(ash, /^speed$/)).toBe(0);
  });
  it('homebrew: an on_foe_ko once rule with modify_stat boosts the same way', () => {
    const boost = (stat: string) => ({ id: 'modify_stat', parameters: { target: 'self', stat, stages: 1 } });
    const custom_ability = { id: 'bond', triggers: [{ event: { id: 'on_foe_ko' }, conditions: [], actions: [boost('Attack'), boost('Sp. Atk'), boost('Speed')], once: true }] };
    const d = mon('d', 'player', { ability_id: 'bond', custom_ability });
    ko(d); ko(d);
    expect([stage(d, /^attack$/), stage(d, /^special-attack$/), stage(d, /^speed$/)]).toEqual([1, 1, 1]);
  });
});

describe('2-5 hit count (PS sim/battle-actions.ts hitStepMoveHitLoop: sample 35/35/15/15)', () => {
  it('the table picks 2/3/4/5 hits with the PS odds shown; the answer sets the hits; Skill Link needs no roll', () => {
    const get = turn([mon('a', 'player'), mon('t', 'opponent', { types: ['water'] })], { a: ['Bullet Seed', 't'] });
    const roll = get.res.rolls.find((r: any) => r.key === 'hitCount_a_Bullet_Seed');
    expect(roll?.choices?.map((c: any) => c.label)).toEqual(['2 hits (35%)', '3 hits (35%)', '4 hits (15%)', '5 hits (15%)']);
    expect(rollHitTargets(mon('a', 'player'), 'Bullet Seed', ['t'])).toEqual(['t', 't']);
    const hpAfter = (n: string) => turn([mon('a', 'player'), mon('t', 'opponent', { types: ['water'] })], { a: ['Bullet Seed', 't'] }, { hitCount_a_Bullet_Seed: n })('t').current_hp;
    const perHit = 200 - hpAfter('2');
    expect(perHit % 2).toBe(0);
    expect(200 - hpAfter('4')).toBe(perHit * 2);
    const sl = turn([mon('a', 'player', { ability_id: 'skill-link' }), mon('t', 'opponent')], { a: ['Bullet Seed', 't'] });
    expect(sl.res.rolls.some((r: any) => r.key.startsWith('hitCount_'))).toBe(false);
  });
  it('Loaded Dice: 4 or 5 hits at 50% each (PS loadeddice: 5 - random(2))', () => {
    const get = turn([mon('a', 'player', { held_item_id: 'loaded-dice' }), mon('t', 'opponent')], { a: ['Bullet Seed', 't'] });
    expect(get.res.rolls.find((r: any) => r.key === 'hitCount_a_Bullet_Seed')?.choices?.map((c: any) => c.label)).toEqual(['4 hits (50%)', '5 hits (50%)']);
  });
  it('homebrew: a 2-3 hit custom move asks the same roll with even odds', () => {
    const Flurry = { name: 'Flurry', type: 'normal', category: 'physical', power: 20, accuracy: 100, custom: true, triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'multi_hit_move', parameters: { min_hits: 2, max_hits: 3 } }] }] };
    const a = mon('a', 'player', { moves_details: { ...moves, Flurry } });
    const get = turn([a, mon('t', 'opponent')], { a: ['Flurry', 't'] });
    expect(get.res.rolls.find((r: any) => r.key === 'hitCount_a_Flurry')?.choices?.map((c: any) => c.label)).toEqual(['2 hits (50%)', '3 hits (50%)']);
  });
});

describe('Sun freeze immunity (PS data/conditions.ts sunnyday / desolateland onImmunity: frz)', () => {
  const freezeIn = (weather: string, extra: any[] = [], moveName = 'Ice Beam', attacker = mon('a', 'player')) =>
    has(turn([attacker, mon('t', 'opponent'), ...extra], { a: [moveName, 't'] }, { willApplyEffect_a_Ice_Beam_on_t: true }, { field_effects: { weather } })('t'), /frozen|freeze/i);
  it('no freezing in sun or harsh sunshine; Cloud Nine turns the immunity off', () => {
    expect(freezeIn('clear')).toBe(true);
    expect(freezeIn('Sunny Day')).toBe(false);
    expect(freezeIn('Harsh Sunshine')).toBe(false);
    expect(freezeIn('Sunny Day', [mon('c', 'opponent', { ability_id: 'cloud-nine' })])).toBe(true);
  });
  it('homebrew: a custom move that freezes is blocked in sun the same way', () => {
    const Chill = status('Chill', { custom: true, triggers: [{ event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'target', status_name: 'Frozen' } }] }] });
    const a = mon('a', 'player', { moves_details: { ...moves, Chill } });
    expect(freezeIn('clear', [], 'Chill', a)).toBe(true);
    expect(freezeIn('Sunny Day', [], 'Chill', a)).toBe(false);
  });
});

describe('Strong Winds (PS data/conditions.ts deltastream.onEffectiveness: super effective on Flying -> neutral on it)', () => {
  const winds = (types: string[], moveType: string, weather = 'Strong Winds', extra: any[] = []) =>
    typeMultiplierIgnoringImmunity(null, moveType, types, { session: { field_effects: { weather } }, battleEngine: { combatants: extra } });
  it('Ice on Dragon/Flying is 2x, Rock on Flying 1x, Electric on Water/Flying 2x; other types keep their weaknesses; Air Lock ends it', () => {
    expect(winds(['dragon', 'flying'], 'ice')).toBe(2);
    expect(winds(['flying'], 'rock')).toBe(1);
    expect(winds(['water', 'flying'], 'electric')).toBe(2);
    expect(winds(['grass'], 'fire')).toBe(2);
    expect(winds(['dragon', 'flying'], 'ice', 'clear')).toBe(4);
    expect(winds(['dragon', 'flying'], 'ice', 'Strong Winds', [mon('x', 'player', { ability_id: 'air-lock' })])).toBe(4);
  });
  it('in a turn: Ice Beam on a Dragon/Flying target does the damage it does to a pure Dragon one', () => {
    const lost = (types: string[]) => 200 - turn([mon('a', 'player'), mon('t', 'opponent', { types })], { a: ['Ice Beam', 't'] }, {}, { field_effects: { weather: 'Strong Winds' } })('t').current_hp;
    expect(lost(['dragon', 'flying'])).toBe(lost(['dragon']));
  });
  it('homebrew: a custom ability that summons Strong Winds (set_weather) gets the same effect', () => {
    const custom_ability = { id: 'gale', triggers: [{ event: { id: 'on_enter_field' }, conditions: [], actions: [{ id: 'set_weather', parameters: { weather_name: 'Strong Winds' } }] }] };
    const get = turn([mon('a', 'player', { ability_id: 'gale', custom_ability, turns_on_field: undefined }), mon('t', 'opponent', { types: ['dragon', 'flying'] })], { a: ['Ice Beam', 't'] });
    const dragon = turn([mon('a', 'player'), mon('t', 'opponent', { types: ['dragon'] })], { a: ['Ice Beam', 't'] });
    expect(get('t').current_hp).toBe(dragon('t').current_hp);
  });
});

describe('Freeze thaws (PS data/conditions.ts frz: onBeforeMove defrost flag, onDamagingHit Fire, onAfterMoveSecondary thawsTarget)', () => {
  const frozen = () => [{ type: 'Frozen' }];
  const stillFrozen = (c: any) => has(c, /frozen|freeze/i);
  it('a defrost move thaws its user with no roll; other moves roll the 20%', () => {
    const get = turn([mon('a', 'player', { status_conditions: frozen() }), mon('t', 'opponent')], { a: ['Flame Wheel', 't'] });
    expect(stillFrozen(get('a'))).toBe(false);
    expect(get('t').current_hp).toBeLessThan(200);
    expect(get.res.rolls.some((r: any) => /willThaw/.test(r.key))).toBe(false);
    const tackle = turn([mon('a', 'player', { status_conditions: frozen() }), mon('t', 'opponent')], { a: ['Tackle', 't'] });
    expect(tackle.res.rolls.some((r: any) => /willThaw/.test(r.key))).toBe(true);
    expect(stillFrozen(tackle('a'))).toBe(true);
  });
  it('a damaging Fire hit or Scald (thawsTarget) thaws the target; a Normal hit does not', () => {
    const hitBy = (moveName: string) => stillFrozen(turn([mon('a', 'player'), mon('t', 'opponent', { status_conditions: frozen() })], { a: [moveName, 't'] })('t'));
    expect(hitBy('Ember')).toBe(false);
    expect(hitBy('Scald')).toBe(false);
    expect(hitBy('Tackle')).toBe(true);
  });
  it('homebrew: a custom Fire move thaws the target, and a custom move flagged defrost thaws its user', () => {
    const Blaze = { name: 'Blaze', type: 'fire', category: 'physical', power: 50, accuracy: 100, custom: true, flags: ['contact', 'protect'] };
    const Thaw = { name: 'Thaw', type: 'normal', category: 'physical', power: 50, accuracy: 100, custom: true, flags: ['protect', 'defrost'] };
    const a = (extra: any = {}) => mon('a', 'player', { moves_details: { ...moves, Blaze, Thaw }, ...extra });
    expect(stillFrozen(turn([a(), mon('t', 'opponent', { status_conditions: frozen() })], { a: ['Blaze', 't'] })('t'))).toBe(false);
    expect(stillFrozen(turn([a({ status_conditions: frozen() }), mon('t', 'opponent')], { a: ['Thaw', 't'] })('a'))).toBe(false);
  });
});

describe('Substitute bypass (PS data/moves.ts substitute.condition.onTryPrimaryHit: bypasssub flag, move.infiltrates; abilities.ts infiltrator)', () => {
  const subbed = () => mon('t', 'opponent', { substitute_hp: 50, status_conditions: [{ type: 'Substitute', is_volatile: true }] });
  const hit = (moveName: string, attacker = mon('a', 'player')) =>
    turn([attacker, subbed()], { a: [moveName, 't'] }, { willHit_a_with_Sing_on_t: true });
  it('a sound move hits through it (damage and status); a normal hit is taken by the Substitute', () => {
    const tackle = hit('Tackle');
    expect(tackle('t').current_hp).toBe(200);
    expect(tackle('t').substitute_hp).toBeLessThan(50);
    const voice = hit('Hyper Voice');
    expect(voice('t').current_hp).toBeLessThan(200);
    expect(voice('t').substitute_hp).toBe(50);
    expect(has(hit('Sing')('t'), /asleep|sleep/i)).toBe(true);
  });
  it('Infiltrator: every move goes around it', () => {
    const get = hit('Tackle', mon('a', 'player', { ability_id: 'infiltrator' }));
    expect(get('t').current_hp).toBeLessThan(200);
    expect(get('t').substitute_hp).toBe(50);
  });
  it('homebrew: an infiltrates ability and a custom move flagged bypasssub do the same', () => {
    const custom_ability = { id: 'ghostly', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'infiltrates', parameters: {} }] }] };
    expect(hit('Tackle', mon('a', 'player', { ability_id: 'ghostly', custom_ability }))('t').current_hp).toBeLessThan(200);
    const Howl = { name: 'Howl', type: 'normal', category: 'special', power: 50, accuracy: 100, custom: true, flags: ['protect', 'bypasssub'] };
    expect(hit('Howl', mon('a', 'player', { moves_details: { ...moves, Howl } }))('t').current_hp).toBeLessThan(200);
  });
});

describe('Metronome item (PS data/items.ts metronome.condition: onTryMove streak, onModifyDamage dmgMod[min(5, n)] / 4096)', () => {
  const foe = mon('t', 'opponent');
  const mods = (holder: any) => getDamageModifiers(holder, foe, moves.Tackle, { battleEngine: { combatants: [holder, foe] } }, 'damage');
  it('1x, then 4915/4096, 5734/4096 ... capped at 2x for the same move in a row; a different move or a miss resets it', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(n => mods(mon('a', 'player', { held_item_id: 'metronome', move_streak: n })).reduce((a, b) => a * b, 1) * 4096))
      .toEqual([4096, 4915, 5734, 6553, 7372, 8192, 8192]);
    let a = mon('a', 'player', { held_item_id: 'metronome' });
    const streaks: number[] = [];
    for (const [moveName, answers] of [['Tackle', {}], ['Tackle', {}], ['Tackle', { willHit_a_with_Tackle_on_t: false }], ['Tackle', {}], ['Ember', {}]] as const) {
      a = turn([a, mon('t', 'opponent')], { a: [moveName, 't'] }, answers)('a');
      streaks.push(a.move_streak);
    }
    expect(streaks).toEqual([0, 1, 2, 0, 0]);
  });
  it('homebrew: a custom item using [user.move_streak] scales the same way', () => {
    const custom_held_item = { id: 'drum', triggers: [{ event: { id: 'passive', parameters: { owner: 'Attacker' } }, conditions: [], actions: [{ id: 'multiply_damage', parameters: { multiplier: '1 + 0.5 * [user.move_streak]' } }] }] };
    expect(mods(mon('a', 'player', { held_item_id: 'drum', custom_held_item, move_streak: 2 }))).toEqual([2]);
  });
});
