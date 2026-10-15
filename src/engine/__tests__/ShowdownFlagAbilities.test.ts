import { describe, it, expect } from 'vitest';
import { getDamageModifiers } from '../damageModifiers';
import { getModifiedMovePriority, isTargetImmuneToPriority } from '../priorityCrit';
import { evaluateTypeInterception } from '../immunity';
import { resolveTurn } from '../TurnResolver';
import { withShowdownData } from '../psMoves';

// Every damage-step multiplier of one hit multiplied together (getDamageModifiers per PS step)
const getPassiveDamageMultiplier = (a: any, d: any, m: any, s: any, t = 1, c = false) =>
  (['base_power', 'attack', 'defense', 'damage'] as const).flatMap(step => getDamageModifiers(a, d, m, s, step, t, c)).reduce((x, y) => x * y, 1);


// Abilities that only needed PS move flags or priority (DOCS/ps-audit/FIX_PLAN.md Wave 1). Each case cites the
// PS data/abilities.ts handler; the official move's flags/priority come from PS data/moves.ts via psMoves.json.
const mon = (id: string, side: 'player' | 'opponent', extra: Record<string, any> = {}): any => ({
  id, name: id.toUpperCase(), side, level: 50, types: ['normal'], ability_id: 'none',
  current_hp: 200, max_hp: 200,
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: {}, status_conditions: [] as any[], moves_details: {},
  ...extra
});
const official = (id: string, category = 'physical', type = 'normal') => withShowdownData({ id, name: id.replace(/-/g, ' '), category, type, power: 60 });
/** The holder's passive damage multiplier for `moveId` against a plain foe. */
const boost = (ability: string, moveId: string, category = 'physical') => {
  const attacker = mon('a', 'player', { ability_id: ability });
  const foe = mon('b', 'opponent');
  return getPassiveDamageMultiplier(attacker, foe, official(moveId, category), { battleEngine: { combatants: [attacker, foe] } });
};

describe('flag-based power abilities (PS onBasePower on move.flags)', () => {
  it('Iron Fist: flags.punch (Mach Punch yes, Tackle no)', () => {
    expect(boost('iron-fist', 'mach-punch')).toBeCloseTo(1.2);
    expect(boost('iron-fist', 'tackle')).toBe(1);
  });
  it('Strong Jaw: flags.bite (Crunch yes, Tackle no)', () => {
    expect(boost('strong-jaw', 'crunch')).toBeCloseTo(1.5);
    expect(boost('strong-jaw', 'tackle')).toBe(1);
  });
  it('Sharpness: flags.slicing (Leaf Blade yes, Tackle no)', () => {
    expect(boost('sharpness', 'leaf-blade')).toBeCloseTo(1.5);
    expect(boost('sharpness', 'tackle')).toBe(1);
  });
  it('Mega Launcher: flags.pulse (Dark Pulse yes, Shadow Ball no)', () => {
    expect(boost('mega-launcher', 'dark-pulse', 'special')).toBeCloseTo(1.5);
    expect(boost('mega-launcher', 'shadow-ball', 'special')).toBe(1);
  });
  it('Reckless: move.recoil || move.hasCrashDamage (Brave Bird, High Jump Kick yes; Tackle no)', () => {
    expect(boost('reckless', 'brave-bird')).toBeCloseTo(1.2);
    expect(boost('reckless', 'high-jump-kick')).toBeCloseTo(1.2);
    expect(boost('reckless', 'tackle')).toBe(1);
  });
  it('Sheer Force: moves with secondaries (Flamethrower yes; Close Combat, whose drop is `self`, no)', () => {
    expect(boost('sheer-force', 'flamethrower', 'special')).toBeCloseTo(1.3);
    expect(boost('sheer-force', 'close-combat')).toBe(1);
  });
  it('Tough Claws: flags.contact (Tackle yes, Earthquake no)', () => {
    expect(boost('tough-claws', 'tackle')).toBeCloseTo(1.3);
    expect(boost('tough-claws', 'earthquake')).toBe(1);
  });
  it("Wind Rider makes its holder immune to wind moves (PS windrider onTryHit, target !== source), not its own Hurricane", () => {
    const holder = mon('a', 'player', { ability_id: 'wind-rider' });
    const foe = mon('b', 'opponent');
    const state = { battleEngine: { combatants: [holder, foe] } };
    // Now an absorb (Wave 2f): the executor skips it for the holder's own moves (target !== source)
    expect(evaluateTypeInterception(holder, 'flying', 'special', 1, state, official('hurricane', 'special', 'flying'))).toMatchObject({ wasAbsorbed: true, boost: { stat: 'Attack', stages: 1 } });
    expect(evaluateTypeInterception(holder, 'flying', 'special', 1, state, official('aerial-ace', 'physical', 'flying')).wasAbsorbed).toBe(false);
    expect(getPassiveDamageMultiplier(holder, foe, official('hurricane', 'special', 'flying'), state)).toBe(1);
  });
});

describe('priority abilities (PS onModifyPriority)', () => {
  it('Prankster +1 on status moves; Gale Wings +1 on Flying moves at full HP; Triage +3 on flags.heal (Drain Punch)', () => {
    expect(getModifiedMovePriority(mon('a', 'player', { ability_id: 'prankster' }), official('thunder-wave', 'status', 'electric'))).toBe(1);
    expect(getModifiedMovePriority(mon('a', 'player', { ability_id: 'gale-wings' }), official('brave-bird', 'physical', 'flying'))).toBe(1);
    expect(getModifiedMovePriority(mon('a', 'player', { ability_id: 'gale-wings', current_hp: 199 }), official('brave-bird', 'physical', 'flying'))).toBe(0);
    expect(getModifiedMovePriority(mon('a', 'player', { ability_id: 'triage' }), official('drain-punch', 'physical', 'fighting'))).toBe(3);
  });

  it('Queenly Majesty, Dazzling and Armor Tail block a foe\'s Quick Attack (PS onFoeTryMove move.priority > 0.1), not Tackle', () => {
    for (const ability of ['queenly-majesty', 'dazzling', 'armor-tail']) {
      const foe = mon('opp', 'opponent');
      const holder = mon('holder', 'player', { ability_id: ability });
      const state = { battleEngine: { combatants: [foe, holder] } };
      expect(isTargetImmuneToPriority(foe, holder, official('quick-attack'), state)).toBe(true);
      expect(isTargetImmuneToPriority(foe, holder, official('tackle'), state)).toBe(false);
    }
  });
});

describe('contact abilities (PS onDamagingHit + checkMoveMakesContact)', () => {
  const run = (moveId: string, category: string, ability: string) => {
    const attacker = mon('attacker', 'player', { moves_details: { [moveId]: official(moveId, category) } });
    const target = mon('target', 'opponent', { ability_id: ability });
    return resolveTurn([attacker, target], [attacker, target], {
      active_pokemon_ids: ['attacker', 'target'],
      queued_actions: { attacker: { pokemonId: 'attacker', type: 'FIGHT', moveName: moveId, targetIds: ['target'] } }
    }, {});
  };
  it('Static asks for its 30% roll on contact (Tackle, special Grass Knot), never on Earthquake', () => {
    const staticRoll = (res: any) => res.rolls.some((r: any) => r.key.startsWith('willTriggerAbilityStatus_static_paralyzed_'));
    expect(staticRoll(run('tackle', 'physical', 'static'))).toBe(true);
    expect(staticRoll(run('grass-knot', 'special', 'static'))).toBe(true);
    expect(staticRoll(run('earthquake', 'physical', 'static'))).toBe(false);
  });
});
