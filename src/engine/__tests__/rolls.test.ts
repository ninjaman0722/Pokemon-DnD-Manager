import { describe, it, expect, vi, afterEach } from 'vitest';
import { resolveTurn, dryRunTurn } from '../TurnResolver';
import { unansweredRolls, rollFor, recordRolls, isAnswered, type Roll } from '../rolls';

const mon = (id: string, side: 'player' | 'opponent', extra: Record<string, any> = {}): any => ({
  id,
  name: id.toUpperCase(),
  side,
  level: 50,
  types: ['normal'],
  ability_id: 'none',
  current_hp: 200,
  max_hp: 200,
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: { attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
  status_conditions: [] as any[],
  moves_details: {},
  ...extra
});

const fight = (pokemonId: string, moveName: string, targetIds: string[]) => ({ pokemonId, type: 'FIGHT' as const, moveName, targetIds });

/** Answers every unanswered roll: yes, the last choice, the lowest number. */
const answerAll = (rolls: Roll[], answers: Record<string, any>) => {
  for (const r of rolls) {
    if (isAnswered(r, answers[r.key])) continue;
    answers[r.key] = r.choices ? r.choices[r.choices.length - 1].value : r.min !== undefined ? r.min : true;
  }
};

describe('The program never rolls', () => {
  afterEach(() => vi.restoreAllMocks());

  // Doubles: multi-hit Rock Blast, Thunderbolt's secondary paralysis, Psywave, Whirlwind (two benched allies),
  // Moody at turn end and Harvest at turn end, all in one round.
  const setup = () => {
    const harvester = mon('harvester', 'player', {
      ability_id: 'harvest',
      held_item_id: 'sitrus-berry',
      held_item_consumed: true,
      base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 90 },
      moves_details: { 'Rock Blast': { name: 'Rock Blast', type: 'rock', category: 'physical', power: 25, accuracy: 90 } }
    });
    const psy = mon('psy', 'player', {
      base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 150 },
      moves_details: { Psywave: { name: 'Psywave', type: 'psychic', category: 'special', power: 1, accuracy: 100 } }
    });
    const moody = mon('moody', 'opponent', {
      ability_id: 'moody',
      base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 80 },
      moves_details: {
        Thunderbolt: { name: 'Thunderbolt', type: 'electric', category: 'special', power: 90, accuracy: 100, meta: { ailment: { name: 'paralysis' }, ailment_chance: 10 } }
      }
    });
    const blower = mon('blower', 'opponent', {
      base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 10 },
      moves_details: { Whirlwind: { name: 'Whirlwind', type: 'normal', category: 'status', power: null, accuracy: null } }
    });
    const benchA = mon('benchA', 'player');
    const benchB = mon('benchB', 'player');
    const active = [harvester, psy, moody, blower];
    const all = [...active, benchA, benchB];
    const session = {
      active_pokemon_ids: active.map(c => c.id),
      field_effects: { weather: 'Clear' },
      queued_actions: {
        psy: fight('psy', 'Psywave', ['moody']),
        harvester: fight('harvester', 'Rock Blast', ['moody', 'moody']),
        moody: fight('moody', 'Thunderbolt', ['harvester']),
        blower: fight('blower', 'Whirlwind', ['psy'])
      }
    };
    return { active, all, session };
  };

  it('resolves a turn of multi-hit, secondary effects, Psywave, Moody, a forced switch and Harvest without Math.random', () => {
    const random = vi.spyOn(Math, 'random');
    const answers: Record<string, any> = {};

    // Dry runs list the rolls; answering may reveal more, so repeat until none are left
    let rolls: Roll[] = [];
    for (let i = 0; i < 10; i++) {
      const { active, all, session } = setup();
      rolls = dryRunTurn(active, all, session, answers);
      if (unansweredRolls(rolls, answers).length === 0) break;
      answerAll(rolls, answers);
    }
    expect(unansweredRolls(rolls, answers)).toEqual([]);

    const keys = rolls.map(r => r.key);
    expect(keys).toEqual(expect.arrayContaining([
      'psywave_psy_on_moody',
      'willHit_harvester_with_Rock_Blast_on_moody',
      'damageRoll_harvester_with_Rock_Blast_on_moody',
      'damageRoll_harvester_with_Rock_Blast_on_moody_hit_1',
      'isCrit_harvester_with_Rock_Blast_on_moody',
      'isCrit_harvester_with_Rock_Blast_on_moody_hit_1',
      'willApplyEffect_moody_Thunderbolt_on_harvester',
      'forcedSwitch_psy',
      'moodyRaise_moody',
      'moodyLower_moody',
      'harvest_harvester'
    ]));
    expect(rolls.find(r => r.key === 'forcedSwitch_psy')?.choices?.map(c => c.value)).toEqual(['benchA', 'benchB']);
    expect(rolls.find(r => r.key === 'psywave_psy_on_moody')).toMatchObject({ min: 50, max: 150 });

    const { active, all, session } = setup();
    const res = resolveTurn(active, all, session, answers);
    expect(unansweredRolls(res.rolls, answers)).toEqual([]);
    expect(random).not.toHaveBeenCalled();

    // The answers were used: Psywave at 50% of level 50, the last bench pick, Moody's last stat choices, Harvest yes
    expect(res.logs.some(l => l.includes('BENCHB was forced onto the field'))).toBe(true);
    expect(res.logs).toContain('💥 MOODY took 25 damage.');
    expect(res.logs.some(l => l.includes('Moody triggered on MOODY: rose +2 speed, lowered -1 special defense'))).toBe(true);
    expect(res.logs.some(l => l.includes('harvested'))).toBe(true);
    expect(res.statusUpdates['harvester']?.some((s: any) => s.type === 'Paralyzed')).toBe(true);
  });

  it('returns an unanswered roll as pending instead of rolling it', () => {
    const random = vi.spyOn(Math, 'random');
    const attacker = mon('attacker', 'player', { moves_details: { Slam: { name: 'Slam', type: 'normal', category: 'physical', power: 80, accuracy: 75 } } });
    const target = mon('target', 'opponent');
    const session = { active_pokemon_ids: ['attacker', 'target'], queued_actions: { attacker: fight('attacker', 'Slam', ['target']) } };

    const res = resolveTurn([attacker, target], [attacker, target], session, {});
    const pending = unansweredRolls(res.rolls, {});
    expect(pending.map(r => r.key)).toContain('willHit_attacker_with_Slam_on_target');
    expect(pending.find(r => r.key === 'willHit_attacker_with_Slam_on_target')?.label).toBe("ATTACKER's Slam hits TARGET? (75%)");
    expect(random).not.toHaveBeenCalled();

    // Answering "miss" removes the rolls behind the hit (crit, damage) and nothing is left pending
    const miss = { willHit_attacker_with_Slam_on_target: false };
    const missed = resolveTurn([attacker, target], [attacker, target], session, miss);
    expect(missed.rolls.map(r => r.key)).toEqual(['willHit_attacker_with_Slam_on_target']);
    expect(unansweredRolls(missed.rolls, miss)).toEqual([]);
    expect(missed.logs.some(l => l.includes('missed'))).toBe(true);
  });

  it("uses the DM's damage roll (85-100) at PS's step (sim/battle.ts randomizer, after crit, before STAB)", () => {
    const attacker = mon('attacker', 'player', { moves_details: { Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100 } } });
    const target = mon('target', 'opponent');
    const session = { active_pokemon_ids: ['attacker', 'target'], queued_actions: { attacker: fight('attacker', 'Tackle', ['target']) } };
    const answers = (roll: number) => ({ isCrit_attacker_with_Tackle_on_target: false, damageRoll_attacker_with_Tackle_on_target: roll });

    // PS getDamage/modifyDamage, Level 50, 40 power, Attack = Defense: int(int(22 * 40 * A / A) / 50) + 2 = 17 + 2 = 19
    // randomizer: int(int(19 * roll) / 100); then STAB modify(x, 1.5) = int((x * 6144 + 2047) / 4096)
    const hpAfter = (roll: number) =>
      resolveTurn([attacker, target], [attacker, target], session, answers(roll)).hpUpdates['target'];
    expect(200 - hpAfter(100)).toBe(28); // 19 -> int(28.99) = 28
    expect(200 - hpAfter(85)).toBe(24);  // int(16.15) = 16 -> int(24.49) = 24
    expect(200 - hpAfter(93)).toBe(25);  // int(17.67) = 17 -> int(25.99) = 25

    // An out-of-range answer doesn't count: the roll stays pending
    const bad = { ...answers(84) };
    expect(unansweredRolls(resolveTurn([attacker, target], [attacker, target], session, bad).rolls, bad).map(r => r.key))
      .toEqual(['damageRoll_attacker_with_Tackle_on_target']);
  });

  it('asks for a contact ability roll only when its holder is the one hit', () => {
    const tackle = { Tackle: { name: 'Tackle', type: 'normal', category: 'physical', power: 40, accuracy: 100, flags: ['contact'] } };
    const attacker = mon('attacker', 'player', { ability_id: 'static', moves_details: tackle });
    const target = mon('target', 'opponent', { ability_id: 'static' });
    const bystander = mon('bystander', 'opponent', { ability_id: 'flame-body' });
    const session = { active_pokemon_ids: ['attacker', 'target', 'bystander'], queued_actions: { attacker: fight('attacker', 'Tackle', ['target']) } };
    const keys = resolveTurn([attacker, target, bystander], [attacker, target, bystander], session, {}).rolls.map(r => r.key);
    expect(keys).toContain('willTriggerAbilityStatus_static_paralyzed_target_on_attacker');
    expect(keys).not.toContain('willTriggerAbilityStatus_static_paralyzed_attacker_on_attacker');
    expect(keys.some(k => k.startsWith('willTriggerAbilityStatus_flamebody_'))).toBe(false);
  });

  it('dry runs leave the page state untouched', () => {
    const { active, all, session } = setup();
    const before = JSON.stringify({ active, all, session });
    dryRunTurn(active, all, session, {});
    expect(JSON.stringify({ active, all, session })).toBe(before);
  });

  it('rollFor answers forced outcomes without asking and shows exact percentages', () => {
    const { result, rolls } = recordRolls({}, () => [
      rollFor('a', 'Sure thing?', { chance: 100 }),
      rollFor('b', 'Never?', { chance: 0 }),
      rollFor('c', 'Only one choice', { choices: [{ value: 'x', label: 'X' }] }),
      rollFor('d', 'Critical hit?', { chance: 100 / 24 })
    ]);
    expect(result).toEqual([true, false, 'x', false]);
    expect(rolls).toEqual([{ key: 'd', label: 'Critical hit? (4.17%)', chance: 100 / 24 }]);
  });
});
