import { describe, it, expect } from 'vitest';
import { calculateBaseRawDamage, getEffectiveStat } from '../DamageCalculator';

describe('DamageCalculator Engine', () => {
  
  const mockAttacker = {
    level: 50,
    types: ['fire'],
    base_stats: {
      'attack': 100,
      'defense': 100,
      'special-attack': 100,
      'special-defense': 100,
      'speed': 100
    },
    stat_stages: {
      'attack': 0,
      'special-attack': 0
    }
  };

  const mockDefender = {
    level: 50,
    types: ['grass'],
    base_stats: {
      'attack': 100,
      'defense': 50,
      'special-attack': 100,
      'special-defense': 50,
      'speed': 100
    },
    stat_stages: {
      'defense': 0,
      'special-defense': 0
    }
  };

  const mockPhysicalMove = {
    name: 'Fire Punch',
    type: 'fire',
    category: 'physical',
    base_power: 75
  };

  const mockSpecialMove = {
    name: 'Flamethrower',
    type: 'fire',
    category: 'special',
    base_power: 90
  };

  const mockStatusMove = {
    name: 'Will-O-Wisp',
    type: 'fire',
    category: 'status',
    base_power: 0
  };

  describe('calculateBaseRawDamage', () => {
    it('should calculate correct damage for a physical move', () => {
      // Level = 50
      // Power = 75
      // A (100) / D (50) = 2
      // Base: ((2 * 50 / 5 + 2) * 75 * 2) / 50 + 2 = (22 * 75 * 2 / 50) + 2 = 3300/50 + 2 = 68
      // STAB: 68 * 1.5 = 102
      // Final: 102
      const damage = calculateBaseRawDamage(mockAttacker, mockDefender, mockPhysicalMove, 1, 1);
      expect(damage).toBe(102);
    });

    it('should calculate correct damage for a special move', () => {
      // Power = 90
      // Base: ((22) * 90 * 2) / 50 + 2 = 3960/50 + 2 = 79.2 + 2 = 81.2
      // STAB: 81.2 * 1.5 = 121.8
      // Math.floor(121.8) = 121
      const damage = calculateBaseRawDamage(mockAttacker, mockDefender, mockSpecialMove, 1, 1);
      expect(damage).toBe(121);
    });

    it('should calculate correct damage for a move using "power" instead of "base_power"', () => {
      const mockMoveWithPower = {
        name: 'Fire Blast',
        type: 'fire',
        category: 'special',
        power: 110
      };
      // LevelFactor = 22
      // Ratio = 2
      // Base = (22 * 110 * 2)/50 + 2 = 4840/50 + 2 = 96.8 + 2 = 98.8
      // STAB = 98.8 * 1.5 = 148.2 -> Math.floor = 148
      const damage = calculateBaseRawDamage(mockAttacker, mockDefender, mockMoveWithPower, 1, 1);
      expect(damage).toBe(148);
    });

    it('should apply STAB correctly even if attacker types have mixed/upper capitalization', () => {
      const capitalizedAttacker = {
        ...mockAttacker,
        types: ['Fire', 'Flying']
      };
      const damage = calculateBaseRawDamage(capitalizedAttacker, mockDefender, mockPhysicalMove, 1, 1);
      expect(damage).toBe(102); // STAB successfully applied because fire is matches Fire
    });

    it('should apply type multiplier correctly', () => {
      // Fire vs Grass (2x effective)
      const damage = calculateBaseRawDamage(mockAttacker, mockDefender, mockPhysicalMove, 2, 1);
      // Base without type multiplier = 102
      // 102 * 2 = 204
      expect(damage).toBe(204);
    });

    it('should return 0 damage for status moves', () => {
      const damage = calculateBaseRawDamage(mockAttacker, mockDefender, mockStatusMove, 1, 1);
      expect(damage).toBe(0);
    });

    it('should apply other multipliers correctly (e.g. Choice Band)', () => {
      // Base without multiplier = 102
      // Choice band = 1.5
      const damage = calculateBaseRawDamage(mockAttacker, mockDefender, mockPhysicalMove, 1, 1.5);
      expect(damage).toBe(153);
    });
  });

  describe('getEffectiveStat', () => {
    it('should return base stat when stage is 0', () => {
      expect(getEffectiveStat(mockAttacker, 'attack')).toBe(100);
    });

    it('should calculate +2 stage correctly (x2 multiplier)', () => {
      const buffedAttacker = { ...mockAttacker, stat_stages: { 'attack': 2 } };
      expect(getEffectiveStat(buffedAttacker, 'attack')).toBe(200);
    });

    it('should calculate +6 stage correctly (x4 multiplier)', () => {
      const maxBuffedAttacker = { ...mockAttacker, stat_stages: { 'attack': 6 } };
      expect(getEffectiveStat(maxBuffedAttacker, 'attack')).toBe(400);
    });

    it('should calculate -2 stage correctly (x0.5 multiplier)', () => {
      const debuffedAttacker = { ...mockAttacker, stat_stages: { 'attack': -2 } };
      expect(getEffectiveStat(debuffedAttacker, 'attack')).toBe(50);
    });

    it('should calculate -6 stage correctly (x0.25 multiplier)', () => {
      const maxDebuffedAttacker = { ...mockAttacker, stat_stages: { 'attack': -6 } };
      expect(getEffectiveStat(maxDebuffedAttacker, 'attack')).toBe(25);
    });
  });

});
