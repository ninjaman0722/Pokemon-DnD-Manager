import { describe, it, expect, vi } from 'vitest';
import { evaluateFormula } from '../rules/formula';
import { evaluateRuleBlock, broadcastBattleEvent } from '../rules/RuleEvaluator';

describe('RuleEvaluator - Phase 5.4 Rule Engine', () => {
  const mockUser = {
    id: 'charizard',
    name: 'Charizard',
    level: 50,
    types: ['fire', 'flying'],
    current_hp: 100,
    max_hp: 150,
    base_stats: { hp: 78, attack: 84, defense: 78, "special-attack": 109, "special-defense": 85, speed: 100 },
    status_conditions: [{ type: 'burned', turns_active: 1 }],
    stat_stages: { attack: 0, defense: 0, speed: 0 }
  };

  const mockTarget = {
    id: 'bulbasaur',
    name: 'Bulbasaur',
    level: 10,
    types: ['grass', 'poison'],
    current_hp: 30,
    max_hp: 30,
    base_stats: { hp: 45, attack: 49, defense: 49, "special-attack": 65, "special-defense": 65, speed: 45 },
    status_conditions: [],
    stat_stages: { attack: 0, defense: 0 }
  };

  describe('evaluateFormula', () => {
    it('should correctly parse simple numbers', () => {
      expect(evaluateFormula('15', mockUser)).toBe(15);
    });

    it('should substitute user level and max_hp', () => {
      // Level = 50 -> 50 * 2 = 100
      expect(evaluateFormula('[user.level] * 2', mockUser)).toBe(100);
      // Max HP = 150 -> 150 * 1/10 = 15
      expect(evaluateFormula('[user.max_hp] * 1/10', mockUser)).toBe(15);
    });

    it('should substitute target stats', () => {
      // Target Max HP = 30 -> 30 * 0.5 = 15
      expect(evaluateFormula('[target.max_hp] * 0.5', mockUser, mockTarget)).toBe(15);
    });

    it('counts dice notation as 0 with a warning (the program never rolls)', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const random = vi.spyOn(Math, 'random');
      expect(evaluateFormula('1d20', mockUser)).toBe(0);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('dice notation'));
      expect(random).not.toHaveBeenCalled();
      warn.mockRestore();
      random.mockRestore();
    });
  });

  describe('evaluateRuleBlock & Actions', () => {
    it('should execute deal_damage action on correct target', () => {
      const ruleBlock = {
        event: { id: 'on_turn_start' },
        conditions: [],
        actions: [
          {
            id: 'deal_damage',
            parameters: {
              target: 'target',
              damage_type: 'Flat HP',
              amount: '10'
            }
          }
        ]
      };

      const context = {
        battleEngine: null,
        target: mockTarget
      };

      const res = evaluateRuleBlock(ruleBlock, mockUser, context);
      expect(res.damageDealt.length).toBe(1);
      expect(res.damageDealt[0].targetId).toBe('bulbasaur');
      expect(res.damageDealt[0].amount).toBe(10);
      expect(res.damageDealt[0].isFlat).toBe(true);
    });

    it('stored ids naming Object.prototype members fail closed: no condition passes, no action runs', () => {
      // The condition checks and action handlers are maps keyed by id; a homebrew id like 'constructor' must not
      // reach an inherited member (an unknown condition id fails closed, an unknown action does nothing)
      const deal = { id: 'deal_damage', parameters: { target: 'target', damage_type: 'Flat HP', amount: '10' } };
      for (const id of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
        const gated = evaluateRuleBlock({ event: { id: 'on_turn_start' }, conditions: [{ id, parameters: {} }], actions: [deal] } as any,
          mockUser, { battleEngine: null, target: mockTarget } as any);
        expect(gated.damageDealt).toEqual([]);
        expect(() => evaluateRuleBlock({ event: { id: 'on_turn_start' }, conditions: [], actions: [{ id, parameters: {} }] } as any,
          mockUser, { battleEngine: null, target: mockTarget } as any)).not.toThrow();
      }
    });

    it('should block actions if conditions are not met', () => {
      const ruleBlock = {
        event: { id: 'on_turn_start' },
        conditions: [
          {
            id: 'check_type',
            parameters: {
              target: 'self',
              operator: 'Equal To',
              type_value: 'Water' // User is Fire/Flying, so this condition fails
            }
          }
        ],
        actions: [
          {
            id: 'deal_damage',
            parameters: {
              target: 'target',
              damage_type: 'Flat HP',
              amount: '20'
            }
          }
        ]
      };

      const context = {
        battleEngine: null,
        target: mockTarget
      };

      const res = evaluateRuleBlock(ruleBlock, mockUser, context);
      expect(res.damageDealt.length).toBe(0); // Condition failed, no actions executed
    });

    it('should execute restore_hp and modify_stat actions', () => {
      const ruleBlock = {
        event: { id: 'on_turn_start' },
        conditions: [],
        actions: [
          {
            id: 'restore_hp',
            parameters: {
              target: 'self',
              heal_type: 'Percent Max HP',
              amount: '20' // 20% of 150 = 30 HP
            }
          },
          {
            id: 'modify_stat',
            parameters: {
              target: 'self',
              stat: 'Attack',
              stages: 2
            }
          }
        ]
      };

      const res = evaluateRuleBlock(ruleBlock, mockUser, { battleEngine: null });
      expect(res.healingApplied.length).toBe(1);
      expect(res.healingApplied[0].targetId).toBe('charizard');
      expect(res.healingApplied[0].amount).toBe(30);

      expect(res.statModifications.length).toBe(1);
      expect(res.statModifications[0].targetId).toBe('charizard');
      expect(res.statModifications[0].stat).toBe('attack');
      expect(res.statModifications[0].stages).toBe(2);
    });
  });

  describe('broadcastBattleEvent Integration', () => {
    it('should trigger custom ability rule block and apply mutations', () => {
      const engine: any = { combatants: [] };
      
      const charizardWithAbility = {
        ...mockUser,
        custom_ability: {
          name: 'Solar Flare',
          triggers: [
            {
              event: { id: 'on_turn_start' },
              conditions: [],
              actions: [
                {
                  id: 'modify_stat',
                  parameters: {
                    target: 'self',
                    stat: 'Sp. Atk',
                    stages: 1
                  }
                },
                {
                  id: 'display_badge',
                  parameters: {
                    text: '[Solar Flare Activated for [user.name]!]'
                  }
                }
              ]
            }
          ]
        }
      };

      engine.combatants = [charizardWithAbility];
      
      const results = broadcastBattleEvent(engine, 'on_turn_start', { attacker: charizardWithAbility });
      
      expect(results.length).toBe(1);
      expect(results[0].badges).toContain('[Solar Flare Activated for Charizard!]');
      expect(results[0].statModifications[0].stat).toBe('special-attack');
      expect(results[0].statModifications[0].stages).toBe(1);

      // Verify that engine state mutated directly
      const charizardInEngine = engine.combatants[0];
      expect(charizardInEngine.stat_stages['special-attack']).toBe(1);
    });
  });

  describe('Extended Rules Customizability', () => {
    it('should support min, max, abs, floor, ceil, round in evaluateFormula', () => {
      expect(evaluateFormula('min(10, [user.level])', mockUser)).toBe(10);
      expect(evaluateFormula('max(50, [user.level] * 2)', mockUser)).toBe(100);
      expect(evaluateFormula('abs(-15)', mockUser)).toBe(15);
      expect(evaluateFormula('floor(5.9)', mockUser)).toBe(5);
      expect(evaluateFormula('ceil(5.1)', mockUser)).toBe(6);
      expect(evaluateFormula('round(5.5)', mockUser)).toBe(6);
    });

    it('counts a formula with inline dice notation as 0', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      expect(evaluateFormula('1d1 + [user.level]', mockUser)).toBe(0);
      expect(evaluateFormula('2 d 6', mockUser)).toBe(0);
      expect(warn).toHaveBeenCalledTimes(2);
      warn.mockRestore();
    });

    it('should evaluate formulas as float when specified', () => {
      expect(evaluateFormula('[user.level] * 0.25', mockUser, undefined, undefined, true)).toBe(12.5);
    });

    it('should evaluate modify_stat stages dynamically', () => {
      const ruleBlock = {
        event: { id: 'on_turn_start' },
        conditions: [],
        actions: [
          {
            id: 'modify_stat',
            parameters: {
              target: 'self',
              stat: 'Attack',
              stages: '[user.level] / 25', // 50 / 25 = 2 stages
              chance: '50 + 50' // 100% chance
            }
          }
        ]
      };
      const res = evaluateRuleBlock(ruleBlock, mockUser, { battleEngine: null });
      expect(res.statModifications[0].stages).toBe(2);
    });

    it('should handle check_chance condition dynamically', () => {
      const ruleBlock = {
        event: { id: 'on_turn_start' },
        conditions: [
          {
            id: 'check_chance',
            parameters: {
              chance: '50 + 50', // 100% chance
              operator: 'Normal'
            }
          }
        ],
        actions: [
          {
            id: 'deal_damage',
            parameters: {
              target: 'target',
              damage_type: 'Flat HP',
              amount: '10'
            }
          }
        ]
      };
      const res = evaluateRuleBlock(ruleBlock, mockUser, { battleEngine: null, target: mockTarget });
      expect(res.damageDealt.length).toBe(1);
    });
  });
});
