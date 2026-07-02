import { describe, it, expect } from 'vitest';
import {
  checkDynamicProperty,
  isImmuneToStatus,
  evaluateTypeInterception,
  evaluateStatStageReduction,
} from '../CombatantProperties';
import { getEffectiveStat } from '../DamageCalculator';
import { calculateInitiative } from '../InitiativeTracker';

describe('CombatantProperties & Stat Engines', () => {
  describe('checkDynamicProperty', () => {
    it('returns true if combatant has the specified passive ability trigger', () => {
      const combatant = {
        ability_id: 'sturdy',
        ability: {
          triggers: [
            {
              event: { id: 'passive' },
              conditions: [],
              actions: [{ id: 'survive_fatal_hit', parameters: { target: 'self' } }],
            },
          ],
        },
      };

      expect(checkDynamicProperty(combatant, null, 'survive_fatal_hit')).toBe(true);
    });

    it('handles status immunities mapping correctly', () => {
      const combatant = {
        ability_id: 'limber',
        ability: {
          triggers: [
            {
              event: { id: 'passive' },
              conditions: [],
              actions: [{ id: 'block_status', parameters: { status: 'Paralysis' } }],
            },
          ],
        },
      };

      expect(checkDynamicProperty(combatant, null, 'status_immunity_paralysis')).toBe(true);
      expect(checkDynamicProperty(combatant, null, 'status_immunity_paralyzed')).toBe(true);
      expect(checkDynamicProperty(combatant, null, 'status_immunity_burn')).toBe(false);
    });

    it('handles stat drop immunities correctly', () => {
      const combatant = {
        ability_id: 'clear-body',
        ability: {
          triggers: [
            {
              event: { id: 'passive' },
              conditions: [],
              actions: [{ id: 'ignore_stat_drops', parameters: { stat: 'all' } }],
            },
          ],
        },
      };

      expect(checkDynamicProperty(combatant, null, 'stat_drop_immunity_all')).toBe(true);
      expect(checkDynamicProperty(combatant, null, 'stat_drop_immunity_attack')).toBe(true);
    });
  });

  describe('isImmuneToStatus', () => {
    it('resolves status immunity check', () => {
      const combatant = {
        ability_id: 'limber',
        ability: {
          triggers: [
            {
              event: { id: 'passive' },
              conditions: [],
              actions: [{ id: 'block_status', parameters: { status: 'Paralysis' } }],
            },
          ],
        },
      };

      expect(isImmuneToStatus(combatant, 'Paralysis')).toBe(true);
      expect(isImmuneToStatus(combatant, 'Burned')).toBe(false);
    });
  });

  describe('evaluateTypeInterception', () => {
    it('returns wasAbsorbed true if absorb_damage is registered for type', () => {
      const combatant = {
        ability_id: 'volt-absorb',
        ability: {
          triggers: [
            {
              event: { id: 'passive' },
              conditions: [],
              actions: [{ id: 'absorb_damage', parameters: { type: 'Electric', effect: 'Heal 25%' } }],
            },
          ],
        },
      };

      const result = evaluateTypeInterception(combatant, 'Electric', 'special', 1.0);
      expect(result.wasAbsorbed).toBe(true);
      expect(result.healPercent).toBe(0.25);
    });

    it('respects Wonder Guard shield', () => {
      const combatant = {
        ability_id: 'wonder-guard',
        ability: {
          triggers: [
            {
              event: { id: 'passive' },
              conditions: [],
              actions: [{ id: 'wonder_guard_shield', parameters: { target: 'self' } }],
            },
          ],
        },
      };

      // Not super effective (typeMultiplier <= 1)
      const resNormal = evaluateTypeInterception(combatant, 'Normal', 'physical', 1.0);
      expect(resNormal.wasAbsorbed).toBe(true);
      expect(resNormal.blockedByWonderGuard).toBe(true);

      // Super effective (typeMultiplier > 1)
      const resSuper = evaluateTypeInterception(combatant, 'Fire', 'physical', 2.0);
      expect(resSuper.wasAbsorbed).toBe(false);
    });
  });

  describe('evaluateStatStageReduction', () => {
    it('blocks stat reduction if stat drop immunity exists', () => {
      const combatant = {
        ability_id: 'clear-body',
        ability: {
          triggers: [
            {
              event: { id: 'passive' },
              conditions: [],
              actions: [{ id: 'ignore_stat_drops', parameters: { stat: 'Attack' } }],
            },
          ],
        },
      };

      expect(evaluateStatStageReduction(combatant, 'attack', false).isBlocked).toBe(true);
      expect(evaluateStatStageReduction(combatant, 'defense', false).isBlocked).toBe(false);
    });
  });

  describe('getEffectiveStat (Stats Calculations)', () => {
    it('calculates stats using level scaling and nature modifiers', () => {
      const pokemon = {
        base_stats: { attack: 100 },
        level: 50,
        nature: 'Adamant', // +Attack, -Sp.Atk
      };

      // Math: core = floor((2 * 100 + 31) * 50 / 100) = floor(231 * 50 / 100) = 115
      // scaledBase = floor((115 + 5) * 1.1) = 132
      const effAtk = getEffectiveStat(pokemon, 'attack');
      expect(effAtk).toBe(132);
    });

    it('adjusts stats based on positive/negative stat stages', () => {
      const pokemon = {
        base_stats: { attack: 100 },
        level: 50,
        nature: 'Hardy',
        stat_stages: { attack: 2 },
      };

      // core = floor(231 * 50 / 100) = 115
      // scaledBase = floor(115 + 5) = 120
      // stageMultiplier = (2 + 2) / 2 = 2.0
      // final = 120 * 2 = 240
      const effAtk = getEffectiveStat(pokemon, 'attack');
      expect(effAtk).toBe(240);
    });

    it('ignores positive defense/negative attack stages on critical hits', () => {
      const attacker = {
        base_stats: { attack: 100 },
        level: 50,
        nature: 'Hardy',
        stat_stages: { attack: -2 },
      };

      const defender = {
        base_stats: { defense: 100 },
        level: 50,
        nature: 'Hardy',
        stat_stages: { defense: 2 },
      };

      // Attacker negative stage is ignored (treated as 0) on crit
      const effAtk = getEffectiveStat(attacker, 'attack', null, true, false);
      expect(effAtk).toBe(120);

      // Defender positive stage is ignored (treated as 0) on crit
      const effDef = getEffectiveStat(defender, 'defense', null, true, true);
      expect(effDef).toBe(120);
    });
  });

  describe('calculateInitiative (Speed Bracket Adjustments)', () => {
    const defaultPokemon = {
      base_stats: { speed: 100 },
      level: 50,
      nature: 'Hardy',
      stat_stages: { speed: 0 },
    };

    it('computes basic initiative based on effective speed', () => {
      const score = calculateInitiative(defaultPokemon);
      // Effective speed = 120 (core: floor(231*50/100) = 115 -> 120)
      // Bracket = 0
      // Score = 120
      expect(score).toBe(120);
    });

    it('applies move priority brackets', () => {
      const score = calculateInitiative(defaultPokemon, { priority: 1 });
      // Bracket = 1 * 10000 = 10000
      // Speed = 120
      expect(score).toBe(10120);
    });

    it('cuts speed in half if fainted/paralyzed', () => {
      const paralyzedPokemon = {
        ...defaultPokemon,
        status_conditions: [{ type: 'Paralyzed' }],
      };
      const score = calculateInitiative(paralyzedPokemon);
      expect(score).toBe(60); // 120 / 2 = 60
    });

    it('inverts speed order if Trick Room is active', () => {
      const score = calculateInitiative(defaultPokemon, null, 0, true);
      // Trick Room: 10000 - 120 = 9880
      expect(score).toBe(9880);
    });

    it('handles moves_last ability correctly', () => {
      const slowPoke = {
        ...defaultPokemon,
        ability_id: 'stall',
        ability: {
          triggers: [
            {
              event: { id: 'passive' },
              conditions: [],
              actions: [{ id: 'moves_last', parameters: { target: 'self' } }],
            },
          ],
        },
      };

      const score = calculateInitiative(slowPoke);
      expect(score).toBe(120 - 20000);
    });
  });
});
