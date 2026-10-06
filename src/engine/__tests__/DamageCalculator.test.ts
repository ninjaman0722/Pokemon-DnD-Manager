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
      // PS sim/battle-actions.ts getDamage + modifyDamage. Atk 120, Def 70, BP 75, Lv 50:
      // int(int(int(22 * 75 * 120) / 70) / 50) + 2 = int(int(198000 / 70) / 50) + 2 = int(2828 / 50) + 2 = 58
      // roll 100: 58; STAB modify(58, 1.5) = int((58 * 6144 + 2047) / 4096) = 87
      const damage = calculateBaseRawDamage(mockAttacker, mockDefender, mockPhysicalMove, 1, 1);
      expect(damage).toBe(87);
    });

    it('should calculate correct damage for a special move', () => {
      // PS getDamage: int(int(22 * 90 * 120 / 70) / 50) + 2 = int(3394 / 50) + 2 = 69
      // STAB modify(69, 1.5) = int((69 * 6144 + 2047) / 4096) = int(103.99) = 103 (103.5 rounds down: PS modify)
      const damage = calculateBaseRawDamage(mockAttacker, mockDefender, mockSpecialMove, 1, 1);
      expect(damage).toBe(103);
    });

    it('should calculate correct damage for a move using "power" instead of "base_power"', () => {
      const mockMoveWithPower = {
        name: 'Fire Blast',
        type: 'fire',
        category: 'special',
        power: 110
      };
      // PS getDamage: int(int(22 * 110 * 120 / 70) / 50) + 2 = int(4148 / 50) + 2 = 84; STAB modify(84, 1.5) = int(126.49) = 126
      const damage = calculateBaseRawDamage(mockAttacker, mockDefender, mockMoveWithPower, 1, 1);
      expect(damage).toBe(126);
    });

    it('should apply STAB correctly even if attacker types have mixed/upper capitalization', () => {
      const capitalizedAttacker = {
        ...mockAttacker,
        types: ['Fire', 'Flying']
      };
      const damage = calculateBaseRawDamage(capitalizedAttacker, mockDefender, mockPhysicalMove, 1, 1);
      expect(damage).toBe(87); // STAB successfully applied because fire is matches Fire
    });

    it('should apply type multiplier correctly', () => {
      // Fire vs Grass (2x effective). PS modifyDamage: 58 -> STAB 87 -> doubled after STAB = 174
      const damage = calculateBaseRawDamage(mockAttacker, mockDefender, mockPhysicalMove, 2, 1);
      expect(damage).toBe(174);
    });

    it('should return 0 damage for status moves', () => {
      const damage = calculateBaseRawDamage(mockAttacker, mockDefender, mockStatusMove, 1, 1);
      expect(damage).toBe(0);
    });

    it('should apply other multipliers correctly (e.g. Choice Band)', () => {
      // Final modifier (PS runEvent ModifyDamage): modify(87, 1.5) = int((87 * 6144 + 2047) / 4096) = 130
      const damage = calculateBaseRawDamage(mockAttacker, mockDefender, mockPhysicalMove, 1, 1.5);
      expect(damage).toBe(130);
    });
  });

  describe('getEffectiveStat', () => {
    it('should return base stat when stage is 0', () => {
      expect(getEffectiveStat(mockAttacker, 'attack')).toBe(120);
    });

    it('should calculate +2 stage correctly (x2 multiplier)', () => {
      const buffedAttacker = { ...mockAttacker, stat_stages: { 'attack': 2 } };
      expect(getEffectiveStat(buffedAttacker, 'attack')).toBe(240);
    });

    it('should calculate +6 stage correctly (x4 multiplier)', () => {
      const maxBuffedAttacker = { ...mockAttacker, stat_stages: { 'attack': 6 } };
      expect(getEffectiveStat(maxBuffedAttacker, 'attack')).toBe(480);
    });

    it('should calculate -2 stage correctly (x0.5 multiplier)', () => {
      const debuffedAttacker = { ...mockAttacker, stat_stages: { 'attack': -2 } };
      expect(getEffectiveStat(debuffedAttacker, 'attack')).toBe(60);
    });

    it('should calculate -6 stage correctly (x0.25 multiplier)', () => {
      const maxDebuffedAttacker = { ...mockAttacker, stat_stages: { 'attack': -6 } };
      expect(getEffectiveStat(maxDebuffedAttacker, 'attack')).toBe(30);
    });
  });

  describe('Level and Nature scaling', () => {
    it('should correctly scale stats by level and nature', () => {
      // Hardy: no modifier
      const hardyPoke = {
        level: 50,
        nature: 'Hardy',
        base_stats: { 'attack': 100 }
      };
      // ((2 * 100 + 31) * 50 / 100) = 115; + 5 = 120
      expect(getEffectiveStat(hardyPoke, 'attack')).toBe(120);

      // Lonely: +Attack, -Defense
      const lonelyPoke = {
        level: 50,
        nature: 'Lonely',
        base_stats: { 'attack': 100, 'defense': 100 }
      };
      // Attack: floor(120 * 1.1) = 132
      // Defense: floor(120 * 0.9) = 108
      expect(getEffectiveStat(lonelyPoke, 'attack')).toBe(132);
      expect(getEffectiveStat(lonelyPoke, 'defense')).toBe(108);

      // Adamant: +Attack, -Special-Attack
      const adamantPoke = {
        level: 50,
        nature: 'Adamant',
        base_stats: { 'attack': 100, 'special-attack': 100 }
      };
      // Attack: floor(120 * 1.1) = 132
      // Special-Attack: floor(120 * 0.9) = 108
      expect(getEffectiveStat(adamantPoke, 'attack')).toBe(132);
      expect(getEffectiveStat(adamantPoke, 'special-attack')).toBe(108);
    });
  });

  describe('Weather Math', () => {
    it('should boost Fire-type moves and reduce Water-type moves under Sun', () => {
      const fireMove = { name: 'Ember', type: 'fire', category: 'special', base_power: 40 };
      const waterMove = { name: 'Water Gun', type: 'water', category: 'special', base_power: 40 };
      const attacker = { level: 50, types: ['fire'], base_stats: { 'special-attack': 100 } };
      const defender = { level: 50, types: ['grass'], base_stats: { 'special-defense': 100 } };

      const damageFireClear = calculateBaseRawDamage(attacker, defender, fireMove, 1, 1, 'Clear');
      const damageFireSun = calculateBaseRawDamage(attacker, defender, fireMove, 1, 1, 'Sun');
      // Sun multiplies Fire move damage by 1.5
      expect(damageFireSun).toBeGreaterThan(damageFireClear);

      const damageWaterClear = calculateBaseRawDamage(attacker, defender, waterMove, 1, 1, 'Clear');
      const damageWaterSun = calculateBaseRawDamage(attacker, defender, waterMove, 1, 1, 'Sun');
      // Sun multiplies Water move damage by 0.5
      expect(damageWaterSun).toBeLessThan(damageWaterClear);
    });

    it('should boost Rock-type Special Defense by 1.5x under Sandstorm', () => {
      const rockDefender = {
        level: 50,
        types: ['rock'],
        base_stats: { 'special-defense': 100 }
      };
      const normalDefender = {
        level: 50,
        types: ['normal'],
        base_stats: { 'special-defense': 100 }
      };

      const spDefNormalClear = getEffectiveStat(normalDefender, 'special-defense', { weather: 'Clear' });
      const spDefNormalSand = getEffectiveStat(normalDefender, 'special-defense', { weather: 'Sandstorm' });
      expect(spDefNormalClear).toBe(120);
      expect(spDefNormalSand).toBe(120); // No boost for non-Rock types

      const spDefRockClear = getEffectiveStat(rockDefender, 'special-defense', { weather: 'Clear' });
      const spDefRockSand = getEffectiveStat(rockDefender, 'special-defense', { weather: 'Sandstorm' });
      expect(spDefRockClear).toBe(120);
      expect(spDefRockSand).toBe(Math.floor(120 * 1.5)); // 1.5x boost
    });
  });

  describe('Critical Hits Stat Stage Ignoring', () => {
    it('should ignore negative attack stages and positive defense stages on critical hits', () => {
      const debuffedAttacker = {
        level: 50,
        base_stats: { 'attack': 100 },
        stat_stages: { 'attack': -2 } // -2 stage
      };
      const buffedAttacker = {
        level: 50,
        base_stats: { 'attack': 100 },
        stat_stages: { 'attack': 2 } // +2 stage
      };
      const buffedDefender = {
        level: 50,
        base_stats: { 'defense': 100 },
        stat_stages: { 'defense': 2 } // +2 stage
      };
      const debuffedDefender = {
        level: 50,
        base_stats: { 'defense': 100 },
        stat_stages: { 'defense': -2 } // -2 stage
      };

      // Critical hit: ignore negative attacker stages (so -2 Attack becomes 0)
      const atkStageNegativeCrit = getEffectiveStat(debuffedAttacker, 'attack', {}, true, false);
      expect(atkStageNegativeCrit).toBe(120); // Ignored, so base value 120

      // Critical hit: keep positive attacker stages (so +2 Attack stays +2)
      const atkStagePositiveCrit = getEffectiveStat(buffedAttacker, 'attack', {}, true, false);
      expect(atkStagePositiveCrit).toBe(240); // Kept, so 240

      // Critical hit: ignore positive defender stages (so +2 Defense becomes 0)
      const defStagePositiveCrit = getEffectiveStat(buffedDefender, 'defense', {}, true, true);
      expect(defStagePositiveCrit).toBe(120); // Ignored, so 120

      // Critical hit: keep negative defender stages (so -2 Defense stays -2)
      const defStageNegativeCrit = getEffectiveStat(debuffedDefender, 'defense', {}, true, true);
      expect(defStageNegativeCrit).toBe(60); // Kept, so 60
    });
  });

  describe('Burn status attack drop', () => {
    it('should halve the attack/damage of physical moves for non-Guts targets', () => {
      const normalAttacker = {
        level: 50,
        types: ['fire'],
        base_stats: { 'attack': 100, 'defense': 100, 'special-attack': 100, 'special-defense': 100 },
        stat_stages: { 'attack': 0 }
      };

      const burnedAttacker = {
        ...normalAttacker,
        status_conditions: [{ type: 'burn' }]
      };

      const defender = {
        level: 50,
        types: ['grass'],
        base_stats: { 'attack': 100, 'defense': 100, 'special-attack': 100, 'special-defense': 100 },
        stat_stages: { 'defense': 0 }
      };

      const physicalMove = { name: 'Fire Punch', type: 'fire', category: 'physical', base_power: 75 };
      const specialMove = { name: 'Flamethrower', type: 'fire', category: 'special', base_power: 75 };

      // Under clear weather:
      // Normal physical damage
      const dmgNormalPhys = calculateBaseRawDamage(normalAttacker, defender, physicalMove, 1, 1);
      // Burned physical damage: should be calculated using half of normal Attack stat
      const dmgBurnedPhys = calculateBaseRawDamage(burnedAttacker, defender, physicalMove, 1, 1);

      // Normal special damage
      const dmgNormalSpec = calculateBaseRawDamage(normalAttacker, defender, specialMove, 1, 1);
      // Burned special damage: should not be affected by burn drop (remains same)
      const dmgBurnedSpec = calculateBaseRawDamage(burnedAttacker, defender, specialMove, 1, 1);

      expect(dmgBurnedPhys).toBeLessThan(dmgNormalPhys);
      expect(dmgBurnedSpec).toBe(dmgNormalSpec);
    });
  });

  describe('Guts Burn Bypass', () => {
    it('should bypass the burn Attack penalty and get 1.5x Attack boost if the attacker has Guts', () => {
      const gutsBurnedAttacker = {
        level: 50,
        types: ['fire'],
        ability_id: 'guts',
        base_stats: { 'attack': 100, 'defense': 100, 'special-attack': 100, 'special-defense': 100 },
        stat_stages: { 'attack': 0 },
        status_conditions: [{ type: 'burn' }]
      };

      const gutsCleanAttacker = {
        level: 50,
        types: ['fire'],
        ability_id: 'guts',
        base_stats: { 'attack': 100, 'defense': 100, 'special-attack': 100, 'special-defense': 100 },
        stat_stages: { 'attack': 0 },
        status_conditions: []
      };

      const defender = {
        level: 50,
        types: ['grass'],
        base_stats: { 'attack': 100, 'defense': 100, 'special-attack': 100, 'special-defense': 100 },
        stat_stages: { 'defense': 0 }
      };

      const physicalMove = { name: 'Fire Punch', type: 'fire', category: 'physical', base_power: 75 };

      // Guts clean physical damage (no status boost)
      const dmgClean = calculateBaseRawDamage(gutsCleanAttacker, defender, physicalMove, 1, 1);
      // Guts burned physical damage (ignoring burn penalty, 1.5x boost)
      const dmgBurned = calculateBaseRawDamage(gutsBurnedAttacker, defender, physicalMove, 1, 1);

      // Verify that dmgBurned is significantly higher than dmgClean (1.5x boost)
      expect(dmgBurned).toBeGreaterThan(dmgClean);

      // Let's verify the effective stat directly:
      // Clean attacker Attack: 120
      const statClean = getEffectiveStat(gutsCleanAttacker, 'attack', { move: physicalMove });
      expect(statClean).toBe(120);

      // Burned attacker Attack: 120 * 1.5 = 180
      const statBurned = getEffectiveStat(gutsBurnedAttacker, 'attack', { move: physicalMove });
      expect(statBurned).toBe(180);
    });
  });

  describe('Psyshock Custom Defending Stat', () => {
    it('should target physical defense instead of special defense for Psyshock/Psystrike/Secret Sword', () => {
      const attacker = {
        level: 50,
        types: ['psychic'],
        base_stats: { 'special-attack': 100 }
      };
      
      // Defender has high special defense, low physical defense
      const defender = {
        level: 50,
        types: ['normal'],
        base_stats: { 'defense': 50, 'special-defense': 150 }
      };

      const psyshockMove = {
        id: 'psyshock',
        name: 'Psyshock',
        type: 'psychic',
        category: 'special',
        base_power: 80
      };

      const normalSpecialMove = {
        id: 'psychic',
        name: 'Psychic',
        type: 'psychic',
        category: 'special',
        base_power: 80
      };

      // Since Psyshock targets physical defense (50), the damage should be higher than Psychic which targets special defense (150)
      const psyshockDamage = calculateBaseRawDamage(attacker, defender, psyshockMove, 1, 1);
      const psychicDamage = calculateBaseRawDamage(attacker, defender, normalSpecialMove, 1, 1);

      expect(psyshockDamage).toBeGreaterThan(psychicDamage);
    });
  });

  describe('Adaptability STAB boost', () => {
    it('should boost STAB multiplier from 1.5x to 2.0x for Adaptability users', () => {
      const normalAttacker = {
        level: 50,
        types: ['fire'],
        base_stats: { 'attack': 100, 'defense': 100, 'special-attack': 100, 'special-defense': 100 },
        stat_stages: { 'attack': 0 }
      };

      const adaptabilityAttacker = {
        ...normalAttacker,
        ability_id: 'adaptability'
      };

      const defender = {
        level: 50,
        types: ['grass'],
        base_stats: { 'attack': 100, 'defense': 100, 'special-attack': 100, 'special-defense': 100 },
        stat_stages: { 'defense': 0 }
      };

      const fireMove = { name: 'Fire Punch', type: 'fire', category: 'physical', base_power: 75 };

      // Normal STAB damage (1.5x multiplier)
      const dmgNormal = calculateBaseRawDamage(normalAttacker, defender, fireMove, 1, 1);
      // Adaptability STAB damage (2.0x multiplier)
      const dmgAdaptability = calculateBaseRawDamage(adaptabilityAttacker, defender, fireMove, 1, 1);

      // (dmgAdaptability / 2.0) should be approximately (dmgNormal / 1.5)
      const ratioNormal = dmgNormal / 1.5;
      const ratioAdaptability = dmgAdaptability / 2.0;
      expect(Math.abs(ratioNormal - ratioAdaptability)).toBeLessThan(2);
    });
  });

});
