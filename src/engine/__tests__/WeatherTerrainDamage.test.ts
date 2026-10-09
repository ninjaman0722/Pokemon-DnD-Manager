import { describe, it, expect, afterEach } from 'vitest';
import { calculateAttackDamage, calculateBaseRawDamage } from '../DamageCalculator';
import { resolveTurn } from '../TurnResolver';
import { calculateTurnPreview } from '../TurnPreviewCalculator';
import { WeatherMechanics, TerrainMechanics } from '../data/fields';

// Every Pokémon here: level 50, base 100 everywhere -> each stat is int((2 * 100 + 31) * 50 / 100) + 5 = 120,
// so Atk / Def cancel and PS getDamage's base is int(int(22 * BP * 120) / 120) / 50) + 2 = int(22 * BP / 50) + 2.
// Rounding helpers (PS sim/battle.ts): modify(x, m) = int((x * int(m * 4096) + 2047) / 4096);
// randomizer(x) = int(int(x * roll) / 100). Order (sim/battle-actions.ts modifyDamage): weather -> crit -> roll -> STAB
// -> type -> burn -> final modifiers. Terrain is a base-power modifier (data/moves.ts *terrain onBasePower).
const mon = (id: string, side: 'player' | 'opponent', extra: Record<string, any> = {}): any => ({
  id,
  name: id.toUpperCase(),
  side,
  level: 50,
  types: ['normal'],
  ability_id: 'none',
  current_hp: 300,
  max_hp: 300,
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  stat_stages: { attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
  status_conditions: [] as any[],
  moves_details: {},
  ...extra
});

const surf = { name: 'Surf', type: 'water', category: 'special', power: 90 };
const field = (weather: string, terrain: string, combatants: any[]) => ({ battleEngine: { weather, terrain, combatants } });

describe('Weather and terrain in move damage (PS sim/battle-actions.ts getDamage + modifyDamage)', () => {
  afterEach(() => {
    delete WeatherMechanics['scorching sun'];
    delete TerrainMechanics['mossy'];
  });

  it('rain boosts Water 1.5x at the weather step (PS data/conditions.ts raindance onWeatherModifyDamage)', () => {
    const a = mon('a', 'player'); const t = mon('t', 'opponent');
    // base int(22 * 90 / 50) + 2 = 41; clear: 41. Rain: modify(41, 1.5) = int((251904 + 2047) / 4096) = 61
    expect(calculateBaseRawDamage(a, t, surf, 1, 1, undefined, false, field('Clear', '', [a, t]))).toBe(41);
    expect(calculateBaseRawDamage(a, t, surf, 1, 1, undefined, false, field('Rain', '', [a, t]))).toBe(61);
    // Rain Dance counts_as rain and shares its rules
    expect(calculateBaseRawDamage(a, t, surf, 1, 1, undefined, false, field('Rain Dance', '', [a, t]))).toBe(61);
    // roll 85 after the weather step: int(int(61 * 85) / 100) = int(51.85) = 51
    expect(calculateBaseRawDamage(a, t, surf, 1, 1, undefined, false, field('Rain', '', [a, t]), 0.85)).toBe(51);
  });

  it('rain, then crit, then roll, then STAB, in PS modifyDamage order', () => {
    const a = mon('a', 'player', { types: ['water'] }); const t = mon('t', 'opponent');
    // 41 -> rain 61 -> crit int(61 * 1.5) = 91 -> roll 85: int(7735 / 100) = 77 -> STAB modify(77, 1.5) = int(115.99) = 115
    expect(calculateBaseRawDamage(a, t, surf, 1, 1, undefined, true, field('Rain', '', [a, t]), 0.85)).toBe(115);
  });

  it('sun halves Water (PS data/conditions.ts sunnyday onWeatherModifyDamage chainModify(0.5))', () => {
    const a = mon('a', 'player'); const t = mon('t', 'opponent');
    // modify(41, 0.5) = int((41 * 2048 + 2047) / 4096) = int(20.99) = 20
    expect(calculateBaseRawDamage(a, t, surf, 1, 1, undefined, false, field('Sun', '', [a, t]))).toBe(20);
    expect(calculateBaseRawDamage(a, t, surf, 1, 1, undefined, false, field('Sunny Day', '', [a, t]))).toBe(20);
  });

  it('Cloud Nine suppresses the weather modifier (PS sim/field.ts suppressingWeather)', () => {
    const a = mon('a', 'player'); const t = mon('t', 'opponent', { ability_id: 'cloud-nine' });
    expect(calculateBaseRawDamage(a, t, surf, 1, 1, undefined, false, field('Rain', '', [a, t]))).toBe(41);
  });

  it('Electric Terrain boosts a grounded attacker only (PS data/moves.ts electricterrain onBasePower [5325, 4096])', () => {
    const bolt = { name: 'Thunderbolt', type: 'electric', category: 'special', power: 90 };
    const grounded = mon('a', 'player'); const flier = mon('f', 'player', { types: ['flying'] }); const t = mon('t', 'opponent');
    // BP modify(90, 5325/4096) = int((479250 + 2047) / 4096) = 117 -> int(22 * 117 / 50) + 2 = 51 + 2 = 53
    expect(calculateBaseRawDamage(grounded, t, bolt, 1, 1, undefined, false, field('Clear', 'Electric', [grounded, t]))).toBe(53);
    // A Flying-type attacker isn't grounded: base 41
    expect(calculateBaseRawDamage(flier, t, bolt, 1, 1, undefined, false, field('Clear', 'Electric', [flier, t]))).toBe(41);
  });

  it('Grassy Terrain halves Earthquake on a grounded target (PS data/moves.ts grassyterrain onBasePower)', () => {
    const eq = { name: 'Earthquake', type: 'ground', category: 'physical', power: 100 };
    const a = mon('a', 'player'); const t = mon('t', 'opponent');
    // clear: int(22 * 100 / 50) + 2 = 46. Grassy: BP modify(100, 0.5) = int((204800 + 2047) / 4096) = 50 -> 22 + 2 = 24
    expect(calculateBaseRawDamage(a, t, eq, 1, 1, undefined, false, field('Clear', '', [a, t]))).toBe(46);
    expect(calculateBaseRawDamage(a, t, eq, 1, 1, undefined, false, field('Clear', 'Grassy', [a, t]))).toBe(24);
    // not against a target underground (PS: !defender.isSemiInvulnerable()), where dig.condition.onSourceModifyDamage
    // doubles it instead: 46 x 2 = 92
    const dug = mon('d', 'opponent', { status_conditions: [{ type: 'semi_invulnerable_underground', is_volatile: true }] });
    expect(calculateBaseRawDamage(a, dug, eq, 1, 1, undefined, false, field('Clear', 'Grassy', [a, dug]))).toBe(92);
  });

  it('Misty Terrain halves Dragon moves against a grounded target (PS data/moves.ts mistyterrain onBasePower)', () => {
    const pulse = { name: 'Dragon Pulse', type: 'dragon', category: 'special', power: 85 };
    const a = mon('a', 'player'); const t = mon('t', 'opponent'); const flier = mon('f', 'opponent', { types: ['flying'] });
    // BP modify(85, 0.5) = int((174080 + 2047) / 4096) = 42 -> int(22 * 42 / 50) + 2 = 18 + 2 = 20
    expect(calculateBaseRawDamage(a, t, pulse, 1, 1, undefined, false, field('Clear', 'Misty', [a, t]))).toBe(20);
    // a Flying-type target isn't grounded: int(22 * 85 / 50) + 2 = 39 (the attacker's grounding doesn't matter)
    expect(calculateBaseRawDamage(a, flier, pulse, 1, 1, undefined, false, field('Clear', 'Misty', [a, flier]))).toBe(39);
  });

  it('burn halves physical damage after type effectiveness (PS modifyDamage: modify(damage, 0.5))', () => {
    const tackle = { name: 'Tackle', type: 'normal', category: 'physical', power: 40 };
    const a = mon('a', 'player', { status_conditions: [{ type: 'Burned' }] }); const t = mon('t', 'opponent');
    // base int(22 * 40 / 50) + 2 = 19 -> STAB modify(19, 1.5) = 28 -> burn modify(28, 0.5) = int((57344 + 2047) / 4096) = 14
    expect(calculateBaseRawDamage(a, t, tackle, 1, 1, undefined, false, field('Clear', '', [a, t]))).toBe(14);
  });

  it('homebrew: a weather that only counts_as sun boosts Fire; a homebrew terrain multiplies base power', () => {
    WeatherMechanics['scorching sun'] = [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'counts_as', parameters: { weather: 'sun' } }] }];
    TerrainMechanics['mossy'] = [{
      event: { id: 'passive' },
      conditions: [{ id: 'check_grounded', parameters: { target: 'attacker' } }, { id: 'check_move_type', parameters: { operator: 'Equal To', value: 'Grass' } }],
      actions: [{ id: 'multiply_base_power', parameters: { multiplier: 1.5 } }]
    }];
    const a = mon('a', 'player'); const t = mon('t', 'opponent');
    const flamethrower = { name: 'Flamethrower', type: 'fire', category: 'special', power: 90 };
    // 41 -> sun modify(41, 1.5) = 61, exactly like official sun
    expect(calculateBaseRawDamage(a, t, flamethrower, 1, 1, undefined, false, field('Scorching Sun', '', [a, t]))).toBe(61);
    expect(calculateBaseRawDamage(a, t, flamethrower, 1, 1, undefined, false, field('Sun', '', [a, t]))).toBe(61);
    // BP modify(90, 1.5) = int((552960 + 2047) / 4096) = 135 -> int(22 * 135 / 50) + 2 = 59 + 2 = 61
    const energyBall = { name: 'Energy Ball', type: 'grass', category: 'special', power: 90 };
    expect(calculateBaseRawDamage(a, t, energyBall, 1, 1, undefined, false, field('Clear', 'Mossy', [a, t]))).toBe(61);
  });

  describe('live path (resolveTurn) and preview share the same function', () => {
    const setup = (weather: string, terrain = '', move: any = surf) => {
      const a = mon('a', 'player', { moves_details: { [move.name]: { ...move, accuracy: 100 } } });
      const t = mon('t', 'opponent');
      const session = {
        active_pokemon_ids: ['a', 't'],
        field_effects: { weather, terrain },
        queued_actions: { a: { pokemonId: 'a', type: 'FIGHT' as const, moveName: move.name, targetIds: ['t'] } }
      };
      return { a, t, session };
    };

    it('resolveTurn applies rain to Surf and Electric Terrain to Thunderbolt', () => {
      const rain = setup('Rain');
      const res = resolveTurn([rain.a, rain.t], [rain.a, rain.t], rain.session, { isCrit_a_with_Surf_on_t: false, damageRoll_a_with_Surf_on_t: 100 });
      expect(300 - res.hpUpdates['t']).toBe(61);

      const bolt = { name: 'Thunderbolt', type: 'electric', category: 'special', power: 90 };
      const terrain = setup('Clear', 'Electric', bolt);
      const res2 = resolveTurn([terrain.a, terrain.t], [terrain.a, terrain.t], terrain.session, { isCrit_a_with_Thunderbolt_on_t: false, damageRoll_a_with_Thunderbolt_on_t: 100 });
      expect(300 - res2.hpUpdates['t']).toBe(53);
    });

    it('extreme weather makes the move fail (PS data/conditions.ts primordialsea / desolateland onTryMove)', () => {
      const ember = { name: 'Ember', type: 'fire', category: 'special', power: 40 };
      const { a, t, session } = setup('Heavy Rain', '', ember);
      const res = resolveTurn([a, t], [a, t], session, { isCrit_a_with_Ember_on_t: false, damageRoll_a_with_Ember_on_t: 100 });
      expect(res.hpUpdates['t']).toBeUndefined();
      expect(res.logs.some((l: string) => l.includes('fizzled out in the heavy rain'))).toBe(true);
      // Heavy rain still counts as rain for Water: 61
      const water = setup('Heavy Rain');
      const res2 = resolveTurn([water.a, water.t], [water.a, water.t], water.session, { isCrit_a_with_Surf_on_t: false, damageRoll_a_with_Surf_on_t: 100 });
      expect(300 - res2.hpUpdates['t']).toBe(61);
    });

    it('the intercept modal (calculateAttackDamage) gets the same rain boost from the field it is given', () => {
      const a = mon('a', 'player'); const t = mon('t', 'opponent');
      expect(calculateAttackDamage(a, t, surf, false, field('Rain', '', [a, t])).damage).toBe(61);
    });

    it('the preview shows the 85-100 range with the weather applied', () => {
      const { a, t, session } = setup('Rain');
      const { previewActions } = calculateTurnPreview([a, t], session.queued_actions, false, {}, session);
      const res = previewActions[0].targetResolutions[0];
      expect(res.minDamage).toBe(51);
      expect(res.expectedDamage).toBe(61);
    });
  });
});
