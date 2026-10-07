// Wave 5: the accuracy pipeline per PS sim/battle-actions.ts hitStepAccuracy (+ the abilities / items that feed it).
// The hit chance is read from the willHit roll resolveTurn asks for; no roll = the move can't miss.
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { getHitAccuracy } from '../accuracy';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const moves: Record<string, any> = {
  Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 },
  Hypnosis: { name: 'Hypnosis', type: 'psychic', category: 'status', power: 0, accuracy: 60 },
  'Zap Cannon': { name: 'Zap Cannon', type: 'electric', category: 'special', power: 120, accuracy: 50 },
  'Dynamic Punch': { name: 'Dynamic Punch', type: 'fighting', category: 'physical', power: 100, accuracy: 50 },
  'Focus Blast': { name: 'Focus Blast', type: 'fighting', category: 'special', power: 120, accuracy: 70 },
  'Fire Blast': { name: 'Fire Blast', type: 'fire', category: 'special', power: 110, accuracy: 85 },
  Swift: { name: 'Swift', type: 'normal', category: 'special', power: 60, accuracy: null },
  Toxic: { name: 'Toxic', type: 'poison', category: 'status', power: 0, accuracy: 90 },
  Fissure: { name: 'Fissure', type: 'ground', category: 'physical', power: 0, accuracy: 30 },
  'Sheer Cold': { name: 'Sheer Cold', type: 'ice', category: 'special', power: 0, accuracy: 30 },
  Thunder: { name: 'Thunder', type: 'electric', category: 'special', power: 110, accuracy: 70 },
  Hurricane: { name: 'Hurricane', type: 'flying', category: 'special', power: 110, accuracy: 70 },
  Blizzard: { name: 'Blizzard', type: 'ice', category: 'special', power: 110, accuracy: 70 }
};
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], moves_details: moves, ...extra
});
/** The willHit chance of a's move on t (true = no roll: can't miss; undefined = no hit check at all). */
const hitChance = (a: any, t: any, moveName: string, others: any[] = [], session: Record<string, any> = {}, targetActs = false) => {
  const active = [a, t, ...others];
  const queued_actions: any = { [a.id]: { pokemonId: a.id, type: 'FIGHT', moveName, targetIds: [t.id] } };
  if (targetActs) queued_actions[t.id] = { pokemonId: t.id, type: 'FIGHT', moveName: 'Tackle', targetIds: [a.id] };
  const res = resolveTurn(active, active, { active_pokemon_ids: active.map(c => c.id), queued_actions, ...session }, {});
  const roll = res.rolls.find((r: any) => r.key.startsWith(`willHit_${a.id}_`));
  return { chance: roll ? roll.chance : true, res };
};

describe('accuracy and evasion stages (PS hitStepAccuracy: one clamped stage, trunc)', () => {
  // acc +1, eva +2 -> stage -1 -> trunc(100 * 3 / 4) = 75 (two multipliers gave 100 * 4/3 * 3/5 = 80)
  it('combines the accuracy and evasion stages into one stage', () => {
    expect(hitChance(mon('a', 'player', { stat_stages: { accuracy: 1 } }), mon('t', 'opponent', { stat_stages: { evasion: 2 } }), 'Tackle').chance).toBe(75);
  });

  // acc +4, eva -4 -> 8 clamped to 6 -> trunc(30 * 9 / 3) = 90 (separately 30 * 7/3 * 7/3 = 163 -> always hit)
  it('clamps the combined stage to +-6', () => {
    const a = mon('a', 'player', { stat_stages: { accuracy: 4 } });
    expect(getHitAccuracy(a, mon('t', 'opponent', { stat_stages: { evasion: -4 } }), { ...moves['Zap Cannon'], accuracy: 30 }, {})).toBe(90);
  });

  it('never-miss moves (PS accuracy: true; PokéAPI null) and Toxic from a Poison type ignore evasion', () => {
    const evasive = mon('t', 'opponent', { stat_stages: { evasion: 6 } });
    expect(hitChance(mon('a', 'player'), evasive, 'Swift').chance).toBe(true);
    expect(hitChance(mon('a', 'player', { types: ['poison'] }), evasive, 'Toxic').chance).toBe(true);
    // a non-Poison user: trunc(90 * 3 / 9) = 30
    expect(hitChance(mon('a', 'player'), evasive, 'Toxic').chance).toBe(30);
  });
});

describe('weather accuracy (PS data/moves.ts thunder / hurricane / blizzard onModifyMove)', () => {
  const w = (weather: string) => ({ field_effects: { weather } });
  it('Thunder / Hurricane never miss in rain (Heavy Rain too) and are 50% in sun; Blizzard never misses in hail / snow', () => {
    expect(hitChance(mon('a', 'player'), mon('t', 'opponent'), 'Thunder', [], w('Rain')).chance).toBe(true);
    expect(hitChance(mon('a', 'player'), mon('t', 'opponent'), 'Hurricane', [], w('Heavy Rain')).chance).toBe(true);
    expect(hitChance(mon('a', 'player'), mon('t', 'opponent'), 'Thunder', [], w('Sunshine')).chance).toBe(50);
    expect(hitChance(mon('a', 'player'), mon('t', 'opponent'), 'Hurricane', [], w('Harsh Sunshine')).chance).toBe(50);
    expect(hitChance(mon('a', 'player'), mon('t', 'opponent'), 'Blizzard', [], w('Snow')).chance).toBe(true);
    expect(hitChance(mon('a', 'player'), mon('t', 'opponent'), 'Blizzard', [], w('Hail')).chance).toBe(true);
    expect(hitChance(mon('a', 'player'), mon('t', 'opponent'), 'Thunder').chance).toBe(70);
  });

  it('Cloud Nine hides the weather (PS effectiveWeather), so Thunder keeps 70', () => {
    expect(hitChance(mon('a', 'player'), mon('t', 'opponent'), 'Thunder', [mon('c9', 'opponent', { ability_id: 'cloud-nine' })], w('Rain')).chance).toBe(70);
  });

  it('homebrew: a set_accuracy passive on a custom move', () => {
    const bolt = { name: 'Storm Bolt', custom: true, type: 'electric', category: 'special', power: 90, accuracy: 60,
      triggers: [{ event: { id: 'passive' }, conditions: [{ id: 'check_weather', parameters: { operator: 'Equal To', weather_value: 'Sandstorm' } }], actions: [{ id: 'set_accuracy', parameters: { accuracy: 'always' } }] }] };
    expect(getHitAccuracy(mon('a', 'player'), mon('t', 'opponent'), bolt, { battleEngine: { weather: 'Sandstorm' } })).toBe(true);
    expect(getHitAccuracy(mon('a', 'player'), mon('t', 'opponent'), bolt, { battleEngine: { weather: 'Rain' } })).toBe(60);
  });
});

describe('OHKO moves (PS hitStepAccuracy move.ohko)', () => {
  it('30 + the level difference, ignoring stages; immune when the target is higher level', () => {
    // L60 vs L50: 30 + 10 = 40, the +6 evasion doesn't count
    expect(hitChance(mon('a', 'player', { level: 60 }), mon('t', 'opponent', { stat_stages: { evasion: 6 } }), 'Fissure').chance).toBe(40);
    const { chance, res } = hitChance(mon('a', 'player', { level: 50 }), mon('t', 'opponent', { level: 51 }), 'Fissure');
    expect(chance).toBe(true);
    expect(res.updatedCombatants!.find((c: any) => c.id === 't').current_hp).toBe(200);
    expect(res.logs.some((l: string) => l.includes('unaffected by the one-hit KO'))).toBe(true);
  });

  it('Sheer Cold: 20 from a non-Ice user, Ice types are immune (ohko: "Ice")', () => {
    expect(hitChance(mon('a', 'player', { level: 55 }), mon('t', 'opponent'), 'Sheer Cold').chance).toBe(25);
    expect(hitChance(mon('a', 'player', { level: 55, types: ['ice'] }), mon('t', 'opponent'), 'Sheer Cold').chance).toBe(35);
    const hit = hitChance(mon('a', 'player', { types: ['ice'] }), mon('t', 'opponent', { types: ['ice'] }), 'Sheer Cold');
    expect(hit.res.updatedCombatants!.find((c: any) => c.id === 't').current_hp).toBe(200);
  });
});

describe('ModifyAccuracy abilities and items (chainModify, then the stage)', () => {
  // modify(100, 5325/4096) = trunc((532500 + 2047) / 4096) = 130; stage -1: trunc(130 * 3 / 4) = 97 (was round(97.5) = 98)
  it('Compound Eyes x5325/4096 before the stage (compoundeyes.onSourceModifyAccuracy)', () => {
    expect(hitChance(mon('a', 'player', { ability_id: 'compound-eyes', stat_stages: { accuracy: -1 } }), mon('t', 'opponent'), 'Tackle').chance).toBe(97);
  });

  // modify(100, 3277/4096) = trunc(329747 / 4096) = 80; special moves keep 100
  it('Hustle x3277/4096 on physical moves only (hustle.onSourceModifyAccuracy)', () => {
    expect(hitChance(mon('a', 'player', { ability_id: 'hustle' }), mon('t', 'opponent'), 'Tackle').chance).toBe(80);
    expect(hitChance(mon('a', 'player', { ability_id: 'hustle' }), mon('t', 'opponent'), 'Swift').chance).toBe(true);
  });

  // ally move: modify(50, 4506/4096) = trunc((225300 + 2047) / 4096) = 55
  it("Victory Star boosts the holder's and its allies' moves (victorystar.onAnyModifyAccuracy)", () => {
    const star = mon('star', 'player', { ability_id: 'victory-star' });
    expect(hitChance(mon('a', 'player'), mon('t', 'opponent'), 'Zap Cannon', [star]).chance).toBe(55);
    expect(hitChance(mon('a', 'player'), mon('t', 'opponent'), 'Zap Cannon', [mon('foe', 'opponent', { ability_id: 'victory-star' })]).chance).toBe(50);
  });

  // 100: modify(100, 3277/4096) = 80; Tangled Feet: modify(100, 0.5) = 50
  it('Sand Veil in sandstorm, Snow Cloak in hail, Tangled Feet while confused; Mold Breaker ignores them (breakable)', () => {
    const sand = { field_effects: { weather: 'Sandstorm' } };
    expect(hitChance(mon('a', 'player'), mon('t', 'opponent', { ability_id: 'sand-veil' }), 'Tackle', [], sand).chance).toBe(80);
    expect(hitChance(mon('a', 'player', { ability_id: 'mold-breaker' }), mon('t', 'opponent', { ability_id: 'sand-veil' }), 'Tackle', [], sand).chance).toBe(true);
    expect(hitChance(mon('a', 'player'), mon('t', 'opponent', { ability_id: 'snow-cloak' }), 'Tackle', [], { field_effects: { weather: 'Hail' } }).chance).toBe(80);
    const confused = mon('t', 'opponent', { ability_id: 'tangled-feet', status_conditions: [{ type: 'confusion', turns_left: 3 }] });
    expect(hitChance(mon('a', 'player'), confused, 'Tackle').chance).toBe(50);
  });

  // Bright Powder / Lax Incense: modify(100, 3686/4096) = trunc(370647 / 4096) = 90
  it('Bright Powder and Lax Incense cut moves at the holder (brightpowder / laxincense.onModifyAccuracy)', () => {
    for (const item of ['bright-powder', 'lax-incense']) {
      expect(hitChance(mon('a', 'player'), mon('t', 'opponent', { held_item_id: item }), 'Tackle').chance).toBe(90);
    }
  });

  // Wide Lens: modify(50, 4505/4096) = trunc((225250 + 2047) / 4096) = 55; Zoom Lens: modify(50, 4915/4096) = trunc(247797 / 4096) = 60
  it("Wide Lens always; Zoom Lens only when the target won't move after the holder (zoomlens: !queue.willMove(target))", () => {
    expect(hitChance(mon('a', 'player', { held_item_id: 'wide-lens' }), mon('t', 'opponent'), 'Zap Cannon').chance).toBe(55);
    // the faster holder moves first: the target still has to move
    const zoom = () => mon('a', 'player', { held_item_id: 'zoom-lens', base_stats: { ...stats, speed: 150 } });
    expect(hitChance(zoom(), mon('t', 'opponent'), 'Zap Cannon', [], {}, true).chance).toBe(50);
    // the target has no action this turn (old code: only when the holder was the slowest by raw Speed)
    expect(hitChance(zoom(), mon('t', 'opponent'), 'Zap Cannon').chance).toBe(60);
  });
});

describe('No Guard, evasion-ignoring abilities and Unaware', () => {
  it('No Guard on either side: the move can\'t miss (noguard.onAnyAccuracy)', () => {
    expect(hitChance(mon('a', 'player', { ability_id: 'no-guard' }), mon('t', 'opponent'), 'Zap Cannon').chance).toBe(true);
    expect(hitChance(mon('a', 'player'), mon('t', 'opponent', { ability_id: 'no-guard' }), 'Zap Cannon').chance).toBe(true);
  });

  // eva +2: trunc(100 * 3 / 5) = 60 without; Keen Eye / Mind's Eye / Illuminate skip it (move.ignoreEvasion)
  it("Keen Eye, Mind's Eye and Illuminate ignore the target's evasion stage", () => {
    const evasive = () => mon('t', 'opponent', { stat_stages: { evasion: 2 } });
    expect(hitChance(mon('a', 'player'), evasive(), 'Tackle').chance).toBe(60);
    for (const ability_id of ['keen-eye', 'minds-eye', 'illuminate']) {
      expect(hitChance(mon('a', 'player', { ability_id }), evasive(), 'Tackle').chance).toBe(true);
    }
  });

  it("Unaware ignores the attacker's accuracy stage on it and the target's evasion stage on its own moves (unaware.onAnyModifyBoost)", () => {
    expect(hitChance(mon('a', 'player', { stat_stages: { accuracy: 2 } }), mon('t', 'opponent', { ability_id: 'unaware' }), 'Hypnosis').chance).toBe(60);
    expect(hitChance(mon('a', 'player', { ability_id: 'unaware' }), mon('t', 'opponent', { stat_stages: { evasion: 1 } }), 'Tackle').chance).toBe(true);
  });
});

describe('homebrew: the same through data', () => {
  const custom = (...actions: any[]) => ({ id: 'homebrew', name: 'Homebrew', triggers: actions.map(([id, parameters, owner]) => ({ event: { id: 'passive', parameters: owner ? { owner } : {} }, conditions: [], actions: [{ id, parameters }] })) });
  it('modify_accuracy with an owner, and ignore_evasion', () => {
    // the target's own x0.5: modify(100, 0.5) = 50
    expect(hitChance(mon('a', 'player'), mon('t', 'opponent', { ability_id: 'homebrew', custom_ability: custom(['modify_accuracy', { multiplier: '1/2' }, 'Target']) }), 'Tackle').chance).toBe(50);
    // the attacker's: modify(50, 1.5) = 75
    expect(hitChance(mon('a', 'player', { ability_id: 'homebrew', custom_ability: custom(['modify_accuracy', { multiplier: '1.5' }, 'Attacker']) }), mon('t', 'opponent'), 'Zap Cannon').chance).toBe(75);
    expect(hitChance(mon('a', 'player', { ability_id: 'homebrew', custom_ability: custom(['ignore_evasion', {}]) }), mon('t', 'opponent', { stat_stages: { evasion: 2 } }), 'Tackle').chance).toBe(true);
  });

  it('a homebrew OHKO move: ohko_move base_accuracy / target_immunity_type / non_type_accuracy', () => {
    const quake = { name: 'Doom Quake', custom: true, type: 'ground', category: 'physical', power: 0, accuracy: 50,
      triggers: [{ event: { id: 'on_attack_hit' }, conditions: [], actions: [{ id: 'ohko_move', parameters: { base_accuracy: 40, target_immunity_type: 'flying', non_type_accuracy: 25 } }] }] };
    // a Flying user: 40 + (52 - 50) = 42; any other: 25 + 2 = 27
    const a = mon('a', 'player', { level: 52, types: ['flying'] });
    expect(getHitAccuracy(a, mon('t', 'opponent'), quake, {})).toBe(42);
    expect(getHitAccuracy({ ...a, types: ['ground'] }, mon('t', 'opponent'), quake, {})).toBe(27);
    expect(getHitAccuracy(a, mon('t', 'opponent', { types: ['flying'] }), quake, {})).toBe('immune');
  });
});
