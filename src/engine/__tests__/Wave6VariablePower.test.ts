// Wave 6, variable power (PS data/moves.ts basePowerCallback, cited per test). L50, every stat base 100 (120) unless
// set, 200 max HP, so damage = floor(22 * BP / 50) + 2 at the max roll with no STAB (Normal user, neutral target).
import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { evaluateFormula } from '../rules/RuleEvaluator';

const stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };
const atk = (name: string, type: string, category: string, power: number) => ({ name, type, category, power, accuracy: 100 });
const moves: Record<string, any> = {
  Tackle: atk('Tackle', 'normal', 'physical', 40),
  Eruption: atk('Eruption', 'fire', 'special', 150),
  'Water Spout': atk('Water Spout', 'water', 'special', 150),
  Flail: atk('Flail', 'normal', 'physical', 0),
  Reversal: atk('Reversal', 'fighting', 'physical', 0),
  'Low Kick': atk('Low Kick', 'fighting', 'physical', 0),
  'Heavy Slam': atk('Heavy Slam', 'steel', 'physical', 0),
  'Gyro Ball': atk('Gyro Ball', 'steel', 'physical', 0),
  'Electro Ball': atk('Electro Ball', 'electric', 'special', 0),
  'Crush Grip': atk('Crush Grip', 'normal', 'physical', 0),
  'Hard Press': atk('Hard Press', 'steel', 'physical', 0),
  'Stored Power': atk('Stored Power', 'psychic', 'special', 20),
  'Rage Fist': atk('Rage Fist', 'ghost', 'physical', 50)
};
const hb = (name: string, formula: string) => ({
  ...atk(name, 'normal', 'physical', 1), id: name.toLowerCase(), custom: true, priority: 0, flags: ['protect'],
  triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'move_override', parameters: { base_power: formula } }] }]
});
const mon = (id: string, side: string, extra: Record<string, any> = {}): any => ({
  id, name: id, side, level: 50, types: ['normal'], current_hp: 200, max_hp: 200, ability_id: 'none',
  base_stats: stats, stat_stages: {}, status_conditions: [], turns_on_field: 1, moves_details: moves, ...extra
});
const run = (move: string, user: Record<string, any> = {}, target: Record<string, any> = {}) => {
  const a = mon('a', 'player', user), t = mon('t', 'opponent', target);
  const res = resolveTurn([a, t], [a, t], { active_pokemon_ids: ['a', 't'], queued_actions: { a: { pokemonId: 'a', type: 'FIGHT', moveName: move, targetIds: ['t'] } } }, {});
  const after = res.updatedCombatants!.find((c: any) => c.id === 't');
  return (target.current_hp ?? 200) - after.current_hp;
};

describe('Eruption / Water Spout scale with the user\'s HP (PS data/moves.ts eruption.basePowerCallback; sim/battle-actions.ts clampIntRange(bp, 1))', () => {
  it('official: 150 BP at full HP = 68; at 100/200 HP 75 BP = 35; at 1 HP floor(0.75) clamps to 1 BP = 2', () => {
    expect(run('Eruption')).toBe(68);
    expect(run('Eruption', { current_hp: 100 })).toBe(35);
    expect(run('Water Spout', { current_hp: 1 })).toBe(2);
  });
  it('homebrew: a custom move with the same HP formula', () => {
    expect(run('Spout', { types: ['water'], current_hp: 100, moves_details: { Spout: hb('Spout', 'max(1, 150 * [user.current_hp] / [user.max_hp])') } })).toBe(35);
  });
});

describe('Flail / Reversal grow as the user\'s HP falls (PS data/moves.ts flail.basePowerCallback ratio = max(floor(hp * 48 / maxhp), 1))', () => {
  it('official: ratio 48 -> 20 BP = 10; ratio 24 -> 40 BP = 19; ratio 2 -> 150 BP = 68 (Water user: no STAB)', () => {
    const water = { types: ['water'] };
    expect(run('Flail', water)).toBe(10);
    expect(run('Flail', { ...water, current_hp: 100 })).toBe(19);
    expect(run('Flail', { ...water, current_hp: 10 })).toBe(68);
  });
  it('official: Reversal at 1 HP: ratio 1 -> 200 BP = floor(22 * 200 / 50) + 2 = 90', () => {
    expect(run('Reversal', { current_hp: 1 }, { types: ['water'] })).toBe(90);
  });
});

describe('Low Kick / Heavy Slam use weight (PS data/moves.ts lowkick / heavyslam basePowerCallback, target.getWeight())', () => {
  it('official: Low Kick (into Water): 5 kg -> 20 BP = 10; 120 kg -> 100 BP = 46; 200 kg -> 120 BP = 54', () => {
    expect(run('Low Kick', {}, { types: ['water'], weight: 5 })).toBe(10);
    expect(run('Low Kick', {}, { types: ['water'], weight: 120 })).toBe(46);
    expect(run('Low Kick', {}, { types: ['water'], weight: 200 })).toBe(54);
  });
  it('official: Heavy Slam from 400 kg: vs 250 kg (<2x) 40 BP = 19; vs 100 kg (4x) 100 BP = 46; vs 80 kg (5x) 120 BP = 54', () => {
    expect(run('Heavy Slam', { weight: 400 }, { weight: 250 })).toBe(19);
    expect(run('Heavy Slam', { weight: 400 }, { weight: 100 })).toBe(46);
    expect(run('Heavy Slam', { weight: 400 }, { weight: 80 })).toBe(54);
  });
  it('homebrew: a custom move with a weight step table via comparisons', () => {
    const Stomp = hb('Stomp', '20 + 40 * ([target.weight] >= 100)');
    expect(run('Stomp', { types: ['water'], moves_details: { Stomp } }, { weight: 120 })).toBe(28); // 60 BP
    expect(run('Stomp', { types: ['water'], moves_details: { Stomp } }, { weight: 5 })).toBe(10); // 20 BP
  });
});

describe('Gyro Ball / Electro Ball use the Speed ratio (PS data/moves.ts gyroball / electroball basePowerCallback)', () => {
  // Speed: base 25 -> floor(81 * 50 / 100) + 5 = 45; base 100 -> 120
  const slow = { base_stats: { ...stats, speed: 25 } };
  it('official: Gyro Ball, 45 Spe into 120 Spe: floor(25 * 120 / 45) + 1 = 67 BP = 31', () => {
    expect(run('Gyro Ball', slow)).toBe(31);
  });
  it('official: Electro Ball, 120 Spe into 45 Spe: ratio 2 -> 80 BP = 37; equal speed -> 60 BP = 28', () => {
    expect(run('Electro Ball', {}, slow)).toBe(37);
    expect(run('Electro Ball')).toBe(28);
  });
});

describe('Crush Grip / Hard Press use the target\'s HP (PS data/moves.ts crushgrip / hardpress basePowerCallback)', () => {
  it('official: Crush Grip at full HP 120 BP = 54; at 100/200: floor(floor((120 * 204800 + 2047) / 4096) / 100) = 60 BP = 28', () => {
    const water = { types: ['water'] };
    expect(run('Crush Grip', water)).toBe(54);
    expect(run('Crush Grip', water, { current_hp: 100 })).toBe(28);
  });
  it('official: Hard Press at 100/200: 50 BP = 24', () => {
    expect(run('Hard Press', {}, { current_hp: 100 })).toBe(24);
  });
});

describe('Stored Power counts positive stages; Rage Fist counts hits taken (PS data/moves.ts storedpower / ragefist basePowerCallback; sim/pokemon.ts positiveBoosts, battle-actions.ts timesAttacked)', () => {
  it('official: Stored Power at +2 Atk, +1 Spe, -1 Def: 20 + 20 * 3 = 80 BP = 37', () => {
    expect(run('Stored Power', { stat_stages: { attack: 2, speed: 1, defense: -1 } })).toBe(37);
  });
  it('official: Rage Fist after 2 hits: 150 BP = 68 (Water target); capped at 350 BP = 156', () => {
    expect(run('Rage Fist', { times_attacked: 2 }, { types: ['water'] })).toBe(68);
    expect(run('Rage Fist', { times_attacked: 10 }, { types: ['water'] })).toBe(156);
  });
  it('official: every hit taken counts toward Rage Fist', () => {
    const a = mon('a', 'player'), t = mon('t', 'opponent');
    const res = resolveTurn([a, t], [a, t], { active_pokemon_ids: ['a', 't'], queued_actions: { t: { pokemonId: 't', type: 'FIGHT', moveName: 'Tackle', targetIds: ['a'] } } }, {});
    expect(res.updatedCombatants!.find((c: any) => c.id === 'a').times_attacked).toBe(1);
  });
  it('homebrew: custom moves on [user.positive_boosts] and [user.times_attacked]', () => {
    const Charge = hb('Charge', '20 * [user.positive_boosts]'), Grudge = hb('Grudge', '25 * [user.times_attacked]');
    expect(run('Charge', { types: ['water'], stat_stages: { speed: 3 }, moves_details: { Charge } })).toBe(28); // 60 BP
    expect(run('Grudge', { types: ['water'], times_attacked: 4, moves_details: { Grudge } })).toBe(46); // 100 BP
  });
});

describe('Fury Cutter doubles on each consecutive use (PS data/moves.ts furycutter basePowerCallback, condition multiplier <<= 1 up to 4, clamp 160)', () => {
  const fc = { 'Fury Cutter': atk('Fury Cutter', 'bug', 'physical', 40) };
  const use = (extra: Record<string, any>) => run('Fury Cutter', { moves_details: fc, ...extra });
  it('official: first use 40 BP = 19; second in a row 80 BP = 37; third 160 BP = 72; fourth stays 160', () => {
    expect(use({})).toBe(19);
    expect(use({ last_move_used: 'Fury Cutter', move_streak: 0 })).toBe(37);
    expect(use({ last_move_used: 'Fury Cutter', move_streak: 1 })).toBe(72);
    expect(use({ last_move_used: 'Fury Cutter', move_streak: 2 })).toBe(72);
  });
  it('official: a failed Fury Cutter starts the chain over: 40 BP = 19', () => {
    expect(use({ last_move_used: 'Fury Cutter', move_streak: 1, last_move_failed: true })).toBe(19);
  });
});

describe('Formula comparisons cannot assign', () => {
  it('a bare = is stripped, so a stored formula can\'t overwrite Math.floor', () => {
    const user = mon('a', 'player');
    expect(evaluateFormula('3 >= 2', user)).toBe(1);
    evaluateFormula('Math.floor = 0', user);
    expect(typeof Math.floor).toBe('function');
  });
});
