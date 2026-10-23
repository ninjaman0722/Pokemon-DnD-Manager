// Wave 7 LOW findings, part 4 (DOCS/ps-audit, grouped by root cause). Same setup as Wave7Lows.test.ts: L50, base 100
// everywhere (120); a Water user (Speed 150) vs a Normal target: damage = floor(22 * BP / 50) + 2 (unanswered rolls
// take the max).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { getEffectiveSpeed } from '../turnOrder';
import { evaluateAllConditions } from '../rules/conditions';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const mv = (name: string, type: string, category: string, power: number, accuracy: number | null = 100) => ({ name, type, category, power, accuracy, pp: 10 });
const moves: Record<string, any> = {
  Splash: mv('Splash', 'normal', 'status', 0, null), Tackle: mv('Tackle', 'normal', 'physical', 40),
  'Triple Kick': mv('Triple Kick', 'fighting', 'physical', 10, 90), Recover: mv('Recover', 'normal', 'status', 0, null),
  'Confuse Ray': mv('Confuse Ray', 'ghost', 'status', 0), Yawn: mv('Yawn', 'normal', 'status', 0, null),
  Surf: mv('Surf', 'water', 'special', 90), Acupressure: mv('Acupressure', 'normal', 'status', 0, null), 'Solar Beam': mv('Solar Beam', 'grass', 'special', 120), 'Sunny Day': mv('Sunny Day', 'fire', 'status', 0, null), Ember: mv('Ember', 'fire', 'special', 40), Stockpile: mv('Stockpile', 'normal', 'status', 0, null), 'Spit Up': mv('Spit Up', 'normal', 'special', 0), Toxic: mv('Toxic', 'poison', 'status', 0, 90), 'Poison Gas': mv('Poison Gas', 'poison', 'status', 0, 90), 'Swords Dance': mv('Swords Dance', 'normal', 'status', 0, null), 'Thunder Wave': mv('Thunder Wave', 'electric', 'status', 0, 90), 'Rain Dance': mv('Rain Dance', 'water', 'status', 0, null)
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: side === 'player' ? ['water'] : ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: { ...stats, speed: side === 'player' ? 150 : 100 }, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const selfMoves = ['Splash', 'Acupressure', 'Sunny Day', 'Stockpile', 'Recover', 'Swords Dance', 'Rain Dance'];
const turnBase = (move: string, user: Record<string, any> = {}, foe: Record<string, any> = {}, session: any = {}, answers: any = {}) => {
  const a = mon('a', 'player', user), f = mon('f', 'opponent', foe);
  const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'], ...session,
    queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: [selfMoves.includes(move) ? 'a' : 'f'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] } } }, answers);
  const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
  return { res, a: get('a'), f: get('f'), logs: res.logs as string[] };
};
const turn = turnBase;
const rollKeys = (res: any): string[] => (res.rolls || []).map((r: any) => r.key);
const hitRolls = (res: any) => rollKeys(res).filter(k => k.startsWith('willHit_'));

describe('Loaded Dice / Skill Link drop multiaccuracy (PS data/items.ts loadeddice.onModifyMove, abilities.ts skilllink.onModifyMove: delete move.multiaccuracy)', () => {
  it('official: Triple Kick rolls accuracy for each hit; with Loaded Dice or Skill Link only once', () => {
    expect(hitRolls(turn('Triple Kick').res)).toHaveLength(3);
    expect(hitRolls(turn('Triple Kick', { held_item_id: 'loaded-dice' }).res)).toHaveLength(1);
    expect(hitRolls(turn('Triple Kick', { ability_id: 'skill-link' }).res)).toHaveLength(1);
  });
  it('homebrew: a custom item with multi_hit_min drops it too (homebrew could already)', () => {
    const custom_held_item = { name: 'Weighted Die', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'multi_hit_min', parameters: { min_hits: 4 } }] }] };
    expect(hitRolls(turn('Triple Kick', { held_item_id: 'weighted-die', custom_held_item }).res)).toHaveLength(1);
  });
});

describe('Trapping abilities: only Shadow Tag exempts its own holder (PS data/abilities.ts shadowtag / arenatrap / magnetpull onFoeTrapPokemon)', () => {
  /** a (player) tries to switch out for b; f is the foe */
  const switchOut = (aExtra: Record<string, any>, fExtra: Record<string, any>) => {
    const a = mon('a', 'player', aExtra), b = mon('b', 'player'), f = mon('f', 'opponent', fExtra);
    const res = resolveTurn([a, f], [a, b, f], { active_pokemon_ids: ['a', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'SWITCH', newPokemonId: 'b' }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] } } }, {});
    return res.sessionUpdates.active_pokemon_ids.includes('a');
  };
  it('official: an Arena Trap or Magnet Pull holder is trapped by a foe\'s Arena Trap / Magnet Pull; a Shadow Tag holder escapes Shadow Tag only', () => {
    expect(switchOut({ ability_id: 'arena-trap' }, { ability_id: 'arena-trap' })).toBe(true);
    expect(switchOut({ ability_id: 'magnet-pull', types: ['steel'] }, { ability_id: 'magnet-pull' })).toBe(true);
    expect(switchOut({ ability_id: 'shadow-tag' }, { ability_id: 'arena-trap' })).toBe(true);
    expect(switchOut({ ability_id: 'shadow-tag' }, { ability_id: 'shadow-tag' })).toBe(false);
    expect(switchOut({ ability_id: 'arena-trap' }, { ability_id: 'shadow-tag' })).toBe(true);
    expect(switchOut({}, {})).toBe(false);
  });
  it('homebrew: a custom trap_opponents holder is trapped by a foe with the same custom ability', () => {
    const custom_ability = { name: 'Snare', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'trap_opponents', parameters: {} }] }] };
    expect(switchOut({ custom_ability, ability_id: 'snare' }, { custom_ability, ability_id: 'snare' })).toBe(true);
  });
});

describe('Re-checked, already fixed: Dancer, Huge Power vs Gastro Acid, Quick Feet vs paralysis, hail immunities', () => {
  const ab = (name: string, actions: any[]) => ({ name, triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions }] });
  it('official: Dancer copies Swords Dance but not Rain Dance (PS dance flag, not the name; already since Wave 1 flags)', () => {
    expect(turn('Swords Dance', {}, { ability_id: 'dancer' }).f.stat_stages.attack).toBe(2);
    expect(turn('Rain Dance', {}, { ability_id: 'dancer' }).logs.some(l => l.includes('mirrored'))).toBe(false);
  });
  it('official: Huge Power is off under Gastro Acid (PS sim/pokemon.ts ignoringAbility): Tackle 19, not 37', () => {
    expect(turn('Tackle', { ability_id: 'huge-power', status_conditions: [{ type: 'gastro-acid', is_volatile: true }] }).f.current_hp).toBe(181);
  });
  it('official: a paralysed Quick Feet holder has 170 x 1.5 = 255 Speed, not halved (PS par.onModifySpe: !hasAbility(\'quickfeet\'))', () => {
    expect(getEffectiveSpeed(mon('a', 'player', { ability_id: 'quick-feet', status_conditions: [{ type: 'Paralyzed' }] }))).toBe(255);
  });
  it('official: Overcoat, Safety Goggles and Snow Cloak take no hail damage (PS onImmunity \'hail\'); others take 200 / 16 = 12', () => {
    for (const x of [{ ability_id: 'overcoat' }, { held_item_id: 'safety-goggles' }, { ability_id: 'snow-cloak' }])
      expect(turn('Splash', x, {}, { field_effects: { weather: 'Hail' } }).a.current_hp).toBe(200);
    expect(turn('Splash', {}, {}, { field_effects: { weather: 'Hail' } }).a.current_hp).toBe(188);
  });
  it('homebrew: custom copy_move_by_flag, multiply_stat under Gastro Acid, ignore_status_effect and a hail immunity (homebrew could already)', () => {
    const dancer = ab('Mimic Step', [{ id: 'copy_move_by_flag', parameters: { move_flag: 'dance' } }]);
    expect(turn('Swords Dance', {}, { ability_id: 'mimic-step', custom_ability: dancer }).f.stat_stages.attack).toBe(2);
    const power = ab('Brawn', [{ id: 'multiply_stat', parameters: { target: 'self', stat: 'Attack', multiplier: 2 } }]);
    expect(turn('Tackle', { ability_id: 'brawn', custom_ability: power, status_conditions: [{ type: 'gastro-acid', is_volatile: true }] }).f.current_hp).toBe(181);
    const feet = ab('Spry', [{ id: 'ignore_status_effect', parameters: { target: 'self', status: 'paralysis', effect: 'speed_penalty' } }]);
    expect(getEffectiveSpeed(mon('a', 'player', { ability_id: 'spry', custom_ability: feet, status_conditions: [{ type: 'Paralyzed' }] }))).toBe(170);
    const coat = ab('Fur', [{ id: 'immunity', parameters: { immunity_type: 'Hail Damage' } }]);
    expect(turn('Splash', { ability_id: 'fur', custom_ability: coat }, {}, { field_effects: { weather: 'Hail' } }).a.current_hp).toBe(200);
  });
});

describe('Intimidate vs a Substitute (PS data/abilities.ts intimidate.onStart: target.volatiles[\'substitute\'] -> -immune)', () => {
  /** g (opponent, gExtra) switches in for f while a, behind a Substitute or not, uses Splash */
  const enter = (aExtra: Record<string, any>, gExtra: Record<string, any>) => {
    const a = mon('a', 'player', aExtra), f = mon('f', 'opponent'), g = mon('g', 'opponent', gExtra);
    const res = resolveTurn([a, f], [a, f, g], { active_pokemon_ids: ['a', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Splash', targetIds: ['a'] }, f: { pokemonId: 'f', type: 'SWITCH', newPokemonId: 'g' } } }, {});
    return res.updatedCombatants!.find((c: any) => c.id === 'a');
  };
  it('official: Intimidate lowers Attack by 1, but not through a Substitute (nor does Adrenaline Orb react)', () => {
    expect(enter({}, { ability_id: 'intimidate' }).stat_stages.attack).toBe(-1);
    const subbed = enter({ substitute_hp: 50, held_item_id: 'adrenaline-orb' }, { ability_id: 'intimidate' });
    expect([subbed.stat_stages.attack || 0, subbed.stat_stages.speed || 0]).toEqual([0, 0]);
  });
  it('homebrew: a custom entry ability whose drop counts as Intimidate (modify_stat source intimidate) is kept off too', () => {
    const custom_ability = { name: 'Glare', triggers: [{ event: { id: 'on_enter_field', parameters: {} }, conditions: [],
      actions: [{ id: 'modify_stat', parameters: { target: 'all_enemies', stat: 'Defense', stages: -1, source: 'intimidate' } }] }] };
    expect(enter({ substitute_hp: 50 }, { ability_id: 'glare', custom_ability }).stat_stages.defense || 0).toBe(0);
    expect(enter({}, { ability_id: 'glare', custom_ability }).stat_stages.defense).toBe(-1);
  });
});

describe('Innards Out vs Magic Guard (PS innardsout.onDamagingHit this.damage(); magicguard.onDamage: effect.effectType !== \'Move\')', () => {
  it('official: KOing an Innards Out holder at 15 HP costs the attacker 15, nothing with Magic Guard', () => {
    expect(turn('Tackle', {}, { ability_id: 'innards-out', current_hp: 15 }).a.current_hp).toBe(185);
    expect(turn('Tackle', { ability_id: 'magic-guard' }, { ability_id: 'innards-out', current_hp: 15 }).a.current_hp).toBe(200);
  });
  it('homebrew: a custom damage_on_ko ability vs a custom indirect-damage immunity', () => {
    const custom_ability = { name: 'Burst', triggers: [{ event: { id: 'on_fainting', parameters: {} }, conditions: [{ id: 'check_is_target', parameters: {} }], actions: [{ id: 'damage_on_ko', parameters: {} }] }] };
    const guard = { name: 'Ward', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'immunity', parameters: { immunity_type: 'Indirect/Passive Damage' } }] }] };
    expect(turn('Tackle', { ability_id: 'ward', custom_ability: guard }, { ability_id: 'burst', custom_ability, current_hp: 15 }).a.current_hp).toBe(200);
  });
});

describe('Harvest brings back Berries only (PS data/abilities.ts harvest.onResidual: items.get(pokemon.lastItem).isBerry)', () => {
  const sun = { field_effects: { weather: 'Sun' } };
  it('official: in sun Harvest restores a used Sitrus Berry, not a used White Herb', () => {
    expect(turn('Splash', { ability_id: 'harvest', held_item_id: 'sitrus-berry', held_item_consumed: true }, {}, sun).a.held_item_consumed).toBe(false);
    expect(turn('Splash', { ability_id: 'harvest', held_item_id: 'white-herb', held_item_consumed: true }, {}, sun).a.held_item_consumed).toBe(true);
  });
  it('official: a Sitrus Berry eaten this turn (Tackle takes 110 -> 91 HP, +50) comes back at the end of the turn in sun', () => {
    const r = turn('Tackle', {}, { ability_id: 'harvest', held_item_id: 'sitrus-berry', current_hp: 110 }, sun);
    expect([r.f.current_hp, r.f.held_item_id, !!r.f.held_item_consumed]).toEqual([141, 'sitrus-berry', false]);
  });
  it('homebrew: a custom harvest_active ability restores a custom berry but not a Focus Sash', () => {
    const custom_ability = { name: 'Orchard', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'harvest_active', parameters: {} }] }] };
    const run = (held_item_id: string) => turn('Splash', { ability_id: 'orchard', custom_ability, held_item_id, held_item_consumed: true }, {}, sun).a.held_item_consumed;
    expect([run('glow-berry'), run('focus-sash')]).toEqual([false, true]);
  });
});

describe('Purifying Salt blocks major statuses and Yawn, not confusion (PS purifyingsalt.onSetStatus, onTryAddVolatile: yawn only)', () => {
  const kinds = (r: any) => r.f.status_conditions.map((s: any) => s.type);
  const turn = (move: string, user: any, foe: any, session: any = {}) => turnBase(move, user, { types: ['water'], ...foe }, session);
  it('official: Confuse Ray confuses a Purifying Salt holder; Yawn and Thunder Wave don\'t land; Misty Terrain still stops confusion', () => {
    expect(kinds(turn('Confuse Ray', {}, { ability_id: 'purifying-salt' })).length).toBe(1);
    expect(kinds(turn('Yawn', {}, { ability_id: 'purifying-salt' }))).toEqual([]);
    expect(kinds(turn('Thunder Wave', {}, { ability_id: 'purifying-salt' }))).toEqual([]);
    expect(kinds(turn('Confuse Ray', {}, {}, { field_effects: { terrain: 'Misty' }, terrain: 'Misty' }))).toEqual([]);
  });
  it('homebrew: a custom status_immunity_all ability lets confusion through too', () => {
    const custom_ability = { name: 'Brine', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'status_immunity_all', parameters: {} }] }] };
    expect(kinds(turn('Confuse Ray', {}, { ability_id: 'brine', custom_ability })).length).toBe(1);
    expect(kinds(turn('Thunder Wave', {}, { ability_id: 'brine', custom_ability }))).toEqual([]);
  });
});


describe('Move heals round (PS sim/battle-actions.ts moveHit: Math.round(baseMaxhp * heal[0] / heal[1]), gen 5+)', () => {
  it('official: Recover at 1 / 201 HP heals round(100.5) = 101, not 100', () => {
    expect(turn('Recover', { max_hp: 201, current_hp: 1 }).a.current_hp).toBe(102);
    expect(turn('Recover', { max_hp: 200, current_hp: 1 }).a.current_hp).toBe(101);
  });
  it('homebrew: a custom heal move with restore_hp rounding Round (the default still floors)', () => {
    const heal = (rounding?: string) => ({ ...mv('Mend', 'normal', 'status', 0, null), custom: true, priority: 0, flags: [], triggers: [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [],
      actions: [{ id: 'restore_hp', parameters: { target: 'self', heal_type: 'Percent Max HP', amount: '50', ...(rounding ? { rounding } : {}) } }] }] });
    const run = (rounding?: string) => {
      const a = mon('a', 'player', { max_hp: 201, current_hp: 1, moves_details: { ...moves, Mend: heal(rounding) } }), f = mon('f', 'opponent');
      const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Mend', targetIds: ['a'] } } }, {});
      return res.updatedCombatants!.find((c: any) => c.id === 'a').current_hp;
    };
    expect([run('Round'), run()]).toEqual([102, 101]);
  });
});

describe('Direct-damage moves are PS damageCallback / damage moves only (PS data/moves.ts: bide uses beforeMoveCallback)', () => {
  const direct = (move: any) => evaluateAllConditions([{ id: 'check_move_is_direct_damage', parameters: { operator: 'Equal To' } }] as any, mon('a', 'player'), { move } as any);
  it('official: Seismic Toss and Super Fang are, Bide / Guardian of Alola (Z) / Shadow Half (not a PS move) are not', () => {
    expect([direct({ name: 'Seismic Toss' }), direct({ name: 'Super Fang' })]).toEqual([true, true]);
    expect([direct({ name: 'Bide' }), direct({ name: 'Guardian of Alola' }), direct({ name: 'Shadow Half' })]).toEqual([false, false, false]);
  });
  it('homebrew: a custom move with its own fixed_damage_move rule counts', () => {
    expect(direct({ name: 'Sunder', custom: true, triggers: [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [], actions: [{ id: 'fixed_damage_move', parameters: { damage_type: 'level' } }] }] })).toBe(true);
  });
});

describe('Costar copies the crit volatiles too (PS data/abilities.ts costar.onStart volatilesToCopy)', () => {
  /** c (player, cExtra) switches in for a next to ally b (Focus Energy, +2 Attack) */
  const enter = (cExtra: Record<string, any>) => {
    const a = mon('a', 'player'), b = mon('b', 'player', { stat_stages: { attack: 2 }, status_conditions: [{ type: 'Focus Energy', is_volatile: true }] });
    const c = mon('c', 'player', cExtra), f = mon('f', 'opponent');
    const res = resolveTurn([a, b, f], [a, b, c, f], { active_pokemon_ids: ['a', 'b', 'f'], queued_actions: { a: { pokemonId: 'a', type: 'SWITCH', newPokemonId: 'c' } } }, {});
    const got = res.updatedCombatants!.find((x: any) => x.id === 'c');
    return [got.stat_stages.attack, got.status_conditions.map((s: any) => s.type)];
  };
  it('official: a Costar entrant takes the ally\'s +2 Attack and its Focus Energy', () => {
    expect(enter({ ability_id: 'costar' })).toEqual([2, ['Focus Energy']]);
  });
  it('homebrew: a custom copy_ally_stat_stages ability does the same', () => {
    const custom_ability = { name: 'Echo', triggers: [{ event: { id: 'on_enter_field', parameters: {} }, conditions: [], actions: [{ id: 'copy_ally_stat_stages', parameters: {} }] }] };
    expect(enter({ ability_id: 'echo', custom_ability })).toEqual([2, ['Focus Energy']]);
  });
});

describe('Flower Gift is Cherrim\'s, in the boosted Pokémon\'s own weather (PS data/abilities.ts flowergift.onAllyModifyAtk)', () => {
  /** a uses Tackle at f in sun, next to ally b */
  const tackle = (bExtra: Record<string, any>, aExtra: Record<string, any> = {}) => {
    const a = mon('a', 'player', aExtra), b = mon('b', 'player', bExtra), f = mon('f', 'opponent');
    const res = resolveTurn([a, b, f], [a, b, f], { active_pokemon_ids: ['a', 'b', 'f'], field_effects: { weather: 'Sun' },
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Tackle', targetIds: ['f'] } } }, {});
    return 200 - res.updatedCombatants!.find((c: any) => c.id === 'f').current_hp;
  };
  it('official: a Cherrim ally\'s Flower Gift: Attack 180, floor(floor(22 * 40 * 180 / 120) / 50) + 2 = 28; not from a non-Cherrim holder, not under a Utility Umbrella', () => {
    expect(tackle({ ability_id: 'flower-gift', species_id: 'cherrim' })).toBe(28);
    expect(tackle({ ability_id: 'flower-gift', species_id: 'cherrim', name: 'Cherrim-Sunshine' })).toBe(28);
    expect(tackle({ ability_id: 'flower-gift', species_id: 'bulbasaur' })).toBe(19);
    expect(tackle({ ability_id: 'flower-gift', species_id: 'cherrim' }, { held_item_id: 'utility-umbrella' })).toBe(19);
  });
  it('homebrew: a custom flower_gift_active ability gated on check_species, and Utility Umbrella on the boosted ally', () => {
    const custom_ability = { name: 'Bloom', triggers: [{ event: { id: 'passive', parameters: {} },
      conditions: [{ id: 'check_species', parameters: { target: 'self', operator: 'Equal To', species_id: 'sunflora' } }], actions: [{ id: 'flower_gift_active', parameters: {} }] }] };
    expect(tackle({ ability_id: 'bloom', custom_ability, species_id: 'sunflora' })).toBe(28);
    expect(tackle({ ability_id: 'bloom', custom_ability, species_id: 'sunflora' }, { held_item_id: 'utility-umbrella' })).toBe(19);
  });
});

describe('Protean / Libero (PS data/abilities.ts protean.onPrepareHit: only a real change uses it up; off when suppressed)', () => {
  const lc = (c: any) => c.types.map((t: string) => t.toLowerCase());
  it('official: a Water Protean user\'s Surf changes nothing and keeps Protean for later; Tackle makes it Normal; Gastro Acid stops it', () => {
    const surf = turn('Surf', { ability_id: 'protean' }).a;
    expect([lc(surf), !!surf.type_changed_this_switch]).toEqual([['water'], false]);
    const tackle = turn('Tackle', { ability_id: 'libero' }).a;
    expect([lc(tackle), tackle.type_changed_this_switch]).toEqual([['normal'], true]);
    expect(lc(turn('Tackle', { ability_id: 'protean', status_conditions: [{ type: 'gastro-acid', is_volatile: true }] }).a)).toEqual(['water']);
  });
  it('homebrew: a custom type_change_on_move_use ability keeps its once-per-switch use after a same-type move', () => {
    const custom_ability = { name: 'Shift', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'type_change_on_move_use', parameters: {} }] }] };
    expect(!!turn('Surf', { ability_id: 'shift', custom_ability }).a.type_changed_this_switch).toBe(false);
  });
});

describe('Poison Puppeteer (PS data/abilities.ts poisonpuppeteer.onAnyAfterSetStatus: Pecharunt\'s move poisons -> also confusion)', () => {
  const kinds = (r: any) => r.f.status_conditions.map((s: any) => s.type).sort();
  it('official: Pecharunt\'s Toxic badly poisons and confuses; not from a non-Pecharunt holder; Thunder Wave doesn\'t confuse', () => {
    expect(kinds(turn('Toxic', { ability_id: 'poison-puppeteer', species_id: 'pecharunt' }))).toEqual(['Badly Poisoned', 'Confused']);
    expect(kinds(turn('Toxic', { ability_id: 'poison-puppeteer', species_id: 'muk' }))).toEqual(['Badly Poisoned']);
    expect(kinds(turn('Thunder Wave', { ability_id: 'poison-puppeteer', species_id: 'pecharunt' }))).toEqual(['Paralyzed']);
  });
  it('homebrew: a custom add_status_on_inflict ability (paralysis -> confusion)', () => {
    const custom_ability = { name: 'Puppet Strings', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'add_status_on_inflict', parameters: { status: 'paralysis', add_status: 'Confused' } }] }] };
    expect(kinds(turn('Thunder Wave', { ability_id: 'puppet-strings', custom_ability }))).toEqual(['Confused', 'Paralyzed']);
  });
});

describe('Pickup (PS data/abilities.ts pickup.onResidual: an item another Pokémon used up this turn)', () => {
  it('official: the itemless Pickup user takes the Sitrus Berry the foe ate this turn; not when it holds an item, nor a berry eaten earlier', () => {
    const r = turn('Tackle', { ability_id: 'pickup' }, { held_item_id: 'sitrus-berry', current_hp: 110 });
    expect([r.a.held_item_id, r.f.last_item]).toEqual(['sitrus-berry', undefined]);
    expect(turn('Tackle', { ability_id: 'pickup', held_item_id: 'leftovers' }, { held_item_id: 'sitrus-berry', current_hp: 110 }).a.held_item_id).toBe('leftovers');
    expect(turn('Splash', { ability_id: 'pickup' }, { last_item: 'sitrus-berry', held_item_consumed: true }).a.held_item_id).toBeFalsy();
  });
  it('homebrew: a custom pickup_active ability', () => {
    const custom_ability = { name: 'Scavenge', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'pickup_active', parameters: {} }] }] };
    expect(turn('Tackle', { ability_id: 'scavenge', custom_ability }, { held_item_id: 'sitrus-berry', current_hp: 110 }).a.held_item_id).toBe('sitrus-berry');
  });
});

describe('Power Construct (PS powerconstruct.onResidual order 29; sim/pokemon.ts formeChange isPermanent -> updateMaxHp)', () => {
  const zygarde = (extra: Record<string, any>) => ({ species_id: 'zygarde', ability_id: 'power-construct',
    base_stats: { ...stats, hp: 108, speed: 150 }, max_hp: 183, ...extra });
  it('official: Zygarde hit to 81 / 183 becomes Complete at the end of the turn: base HP 216 -> 291 max HP, 291 - 102 = 189 HP', () => {
    const r = turnBase('Splash', {}, zygarde({ current_hp: 100 }));
    const hit = turnBase('Tackle', {}, zygarde({ current_hp: 100 }));
    expect([r.f.species_id, hit.f.species_id, hit.f.max_hp, hit.f.current_hp]).toEqual(['zygarde', 'zygarde-complete', 291, 189]);
  });
  it('official: below half at the start of the turn it still changes only at the end, after the moves', () => {
    const r = turnBase('Splash', {}, zygarde({ current_hp: 80 }));
    const at = (s: string) => r.logs.findIndex(l => l.includes(s));
    expect(r.f.species_id).toBe('zygarde-complete');
    expect(at('Complete Forme')).toBeGreaterThan(at('used Splash'));
  });
  it('homebrew: a custom on_turn_end change_form into a form with another base HP keeps the damage taken (homebrew stats JSON)', () => {
    const custom_ability = { name: 'Swell', triggers: [{ event: { id: 'on_turn_end', parameters: {} }, conditions: [],
      actions: [{ id: 'change_form', parameters: { target: 'self', form_suffix: '-big', stats: JSON.stringify({ ...stats, hp: 150 }) } }] }] };
    // base HP 100 -> 150 at L50: 175 -> 225, so 200 max HP becomes 250 and 150 / 200 becomes 200
    const r = turnBase('Splash', { ability_id: 'swell', custom_ability, current_hp: 150 });
    expect([r.a.max_hp, r.a.current_hp]).toEqual([250, 200]);
  });
});

describe('Stockpile takes back only the stages its layers gave (PS stockpile.condition onStart / onRestart effectState.def--, onEnd)', () => {
  const pile = (c: any) => c.status_conditions.find((x: any) => x.type === 'Stockpile');
  it('official: at +6 Defense a layer raises only Sp. Def; Spit Up then lowers Sp. Def by 1 and leaves Defense at +6', () => {
    const s1 = turn('Stockpile', { stat_stages: { defense: 6 } }).a;
    expect([s1.stat_stages, pile(s1).boosted]).toEqual([{ defense: 6, 'special-defense': 1 }, { 'special-defense': 1 }]);
    const spit = turn('Spit Up', { stat_stages: s1.stat_stages, status_conditions: s1.status_conditions }).a;
    expect([spit.stat_stages, pile(spit)]).toEqual([{ defense: 6, 'special-defense': 0 }, undefined]);
  });
  it('official: a full stockpile from 0 gives and takes back 3 of each', () => {
    let a = turn('Stockpile').a;
    a = turn('Stockpile', { stat_stages: a.stat_stages, status_conditions: a.status_conditions }).a;
    a = turn('Stockpile', { stat_stages: a.stat_stages, status_conditions: a.status_conditions }).a;
    expect([pile(a).layers, pile(a).boosted]).toEqual([3, { defense: 3, 'special-defense': 3 }]);
    expect(turn('Spit Up', { stat_stages: a.stat_stages, status_conditions: a.status_conditions }).a.stat_stages).toEqual({ defense: 0, 'special-defense': 0 });
  });
  it('homebrew: a custom stacking status with apply_status layer_boosts, taken back by cure_status', () => {
    const Brace = { ...mv('Brace', 'normal', 'status', 0, null), custom: true, priority: 0, flags: [], triggers: [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [],
      actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Braced', max_layers: 2, layer_boosts: '{"attack": 1}' } }] }] };
    const Let = { ...mv('Let Go', 'normal', 'status', 0, null), custom: true, priority: 0, flags: [], triggers: [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [],
      actions: [{ id: 'cure_status', parameters: { target: 'self', status_name: 'Braced' } }] }] };
    const run = (move: string, a: any) => {
      const me = mon('a', 'player', { ...a, moves_details: { ...moves, Brace, 'Let Go': Let } }), f = mon('f', 'opponent');
      const res = resolveTurn([me, f], [me, f], { active_pokemon_ids: ['a', 'f'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['a'] } } }, {});
      return res.updatedCombatants!.find((c: any) => c.id === 'a');
    };
    const braced = run('Brace', { stat_stages: { attack: 6 } });
    expect(braced.stat_stages.attack).toBe(6);
    expect(run('Let Go', { stat_stages: braced.stat_stages, status_conditions: braced.status_conditions }).stat_stages.attack).toBe(6);
    expect(run('Let Go', run('Brace', {})).stat_stages.attack).toBe(0);
  });
});

describe('Forecast changes Castform the moment the weather changes (PS forecast.onWeatherChange / onStart)', () => {
  /** Castform (a, faster) uses `move` (Sunny Day sets the sun), then the foe uses Ember on it */
  const run = (aExtra: Record<string, any>, move = 'Sunny Day') => {
    const a = mon('a', 'player', { name: 'Castform', species_id: 'castform', types: ['normal'], ...aExtra }), f = mon('f', 'opponent');
    const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['a'] }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Ember', targetIds: ['a'] } } }, {});
    const at = (s: string) => (res.logs as string[]).findIndex(l => l.includes(s));
    return { a: res.updatedCombatants!.find((c: any) => c.id === 'a'), changedBeforeEmber: at('transformed') >= 0 && at('transformed') < at('f used Ember') };
  };
  it('official: Castform turns Fire right after its own Sunny Day, before the foe\'s Ember', () => {
    const r = run({ ability_id: 'forecast' });
    expect([r.a.species_id, r.changedBeforeEmber]).toEqual(['castform-sunny', true]);
  });
  it('official: a Castform switching into rain becomes Rainy on entry (onStart); into clear weather nothing happens', () => {
    const a = mon('a', 'player'), f = mon('f', 'opponent'), c = mon('c', 'player', { name: 'Castform', species_id: 'castform', types: ['normal'], ability_id: 'forecast' });
    const clear = resolveTurn([a, f], [a, c, f], { active_pokemon_ids: ['a', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'SWITCH', newPokemonId: 'c' } } }, {});
    expect((clear.logs as string[]).some(l => l.includes('transformed'))).toBe(false);
    const res = resolveTurn([a, f], [a, c, f], { active_pokemon_ids: ['a', 'f'], field_effects: { weather: 'Rain' },
      queued_actions: { a: { pokemonId: 'a', type: 'SWITCH', newPokemonId: 'c' }, f: { pokemonId: 'f', type: 'FIGHT', moveName: 'Splash', targetIds: ['f'] } } }, {});
    const at = (s: string) => (res.logs as string[]).findIndex(l => l.includes(s));
    expect(at('transformed')).toBeGreaterThanOrEqual(0);
    expect(at('transformed')).toBeLessThan(at('f used Splash'));
  });
  it('homebrew: a custom on_weather_change change_form ability (homebrew could already)', () => {
    const custom_ability = { name: 'Sunshade', triggers: [{ event: { id: 'on_weather_change', parameters: {} }, conditions: [{ id: 'check_weather', parameters: { target: 'self', operator: 'Equal To', weather_value: 'Sun' } }],
      actions: [{ id: 'change_form', parameters: { target: 'self', form_suffix: '-sunny', types: ['fire'], log_text: '[name] transformed!' } }] }] };
    expect(run({ ability_id: 'sunshade', custom_ability }).changedBeforeEmber).toBe(true);
  });
});

describe('Symbiosis after any used-up item (PS symbiosis.onAllyAfterUseItem; sim/pokemon.ts useItem -> runEvent AfterUseItem)', () => {
  /** a (Power Herb) uses Solar Beam next to ally b (bExtra, holding Leftovers) */
  const run = (bExtra: Record<string, any>) => {
    const a = mon('a', 'player', { held_item_id: 'power-herb' }), b = mon('b', 'player', { held_item_id: 'leftovers', ...bExtra }), f = mon('f', 'opponent');
    const res = resolveTurn([a, b, f], [a, b, f], { active_pokemon_ids: ['a', 'b', 'f'],
      queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Solar Beam', targetIds: ['f'] } } }, {});
    const get = (id: string) => res.updatedCombatants!.find((c: any) => c.id === id);
    return [get('a').held_item_id, get('b').held_item_id, get('a').last_item];
  };
  it('official: the Power Herb user gets the Symbiosis ally\'s Leftovers once the herb is used (and remembers the herb)', () => {
    expect(run({ ability_id: 'symbiosis' })).toEqual(['leftovers', null, 'power-herb']);
    expect(run({})).toEqual([null, 'leftovers', 'power-herb']);
  });
  it('homebrew: a custom give_item_to_ally ability does the same', () => {
    const custom_ability = { name: 'Share', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'give_item_to_ally', parameters: {} }] }] };
    expect(run({ ability_id: 'share', custom_ability }).slice(0, 2)).toEqual(['leftovers', null]);
  });
});

describe('Acupressure (PS data/moves.ts acupressure.onHit: +2 to a random boost below +6, accuracy / evasion included; this.sample)', () => {
  it('official: the table picks the stat (randomStat_<id>); evasion can be picked; all at +6 = it fails', () => {
    const r = turn('Acupressure', {}, {}, {}, { randomStat_a: 'evasion' });
    expect(r.a.stat_stages.evasion).toBe(2);
    expect(r.res.rolls!.find((x: any) => x.key === 'randomStat_a')?.choices?.map((c: any) => c.value)).toContain('accuracy');
    const maxed = { attack: 6, defense: 6, 'special-attack': 6, 'special-defense': 6, speed: 6, accuracy: 6, evasion: 6 };
    expect(turn('Acupressure', { stat_stages: maxed }).logs.some(l => l.includes('But it failed'))).toBe(true);
  });
  it('homebrew: a custom move with boost_random_stat include_accuracy_evasion', () => {
    const Focus = { ...mv('Focus', 'normal', 'status', 0, null), custom: true, priority: 0, flags: [], triggers: [{ event: { id: 'on_attack_hit', parameters: {} }, conditions: [],
      actions: [{ id: 'boost_random_stat', parameters: { target: 'self', stages: 1, include_accuracy_evasion: true } }] }] };
    const a = mon('a', 'player', { moves_details: { ...moves, Focus } }), f = mon('f', 'opponent');
    const res = resolveTurn([a, f], [a, f], { active_pokemon_ids: ['a', 'f'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: 'Focus', targetIds: ['a'] } } }, { randomStat_a: 'accuracy' });
    expect(res.updatedCombatants!.find((c: any) => c.id === 'a').stat_stages.accuracy).toBe(1);
  });
});
