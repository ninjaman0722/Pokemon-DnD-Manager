import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RuleInterpreter } from '../RuleInterpreter';
import type { Rule, InterpreterContext } from '../RuleInterpreter';
import * as CombatantProperties from '../CombatantProperties';

// Mock CombatantProperties to control dynamic check outcomes
vi.mock('../CombatantProperties', async (importOriginal) => {
  const original = await importOriginal<typeof import('../CombatantProperties')>();
  return {
    ...original,
    checkDynamicProperty: vi.fn(original.checkDynamicProperty),
    isCombatantLevitating: vi.fn(original.isCombatantLevitating),
    isImmuneToStatus: vi.fn(original.isImmuneToStatus),
    doesAttackerBypassAbilities: vi.fn(original.doesAttackerBypassAbilities),
    hasShieldDustEffect: vi.fn(original.hasShieldDustEffect),
    evaluateStatStageReduction: vi.fn(original.evaluateStatStageReduction),
    getPassiveActionParameters: vi.fn(original.getPassiveActionParameters),
  };
});

describe('RuleInterpreter', () => {
  let mockAttacker: any;
  let mockTarget: any;
  let mockContext: InterpreterContext;

  beforeEach(() => {
    vi.clearAllMocks();

    mockAttacker = {
      id: 'attacker-1',
      name: 'Pikachu',
      species_id: 'pikachu',
      types: ['Electric'],
      current_hp: 80,
      max_hp: 100,
      level: 50,
      stat_stages: { attack: 0, defense: 0, speed: 0 },
      base_stats: { attack: 55, defense: 40, 'special-attack': 50, 'special-defense': 50, speed: 90 },
      side: 'player',
    };

    mockTarget = {
      id: 'target-1',
      name: 'Squirtle',
      species_id: 'squirtle',
      types: ['Water'],
      current_hp: 100,
      max_hp: 100,
      level: 50,
      stat_stages: { attack: 0, defense: 0, speed: 0 },
      base_stats: { attack: 48, defense: 65, 'special-attack': 50, 'special-defense': 64, speed: 43 },
      side: 'opponent',
    };

    mockContext = {
      attacker: mockAttacker,
      target: mockTarget,
      activeCombatants: [mockAttacker, mockTarget],
      session: {
        field_effects: {
          weather: 'Clear',
          terrain: 'None',
        },
      },
    };
  });

  describe('Event Matching & Basic Evaluation', () => {
    it('evaluates and executes actions when event matches and conditions are met', () => {
      const rule: Rule = {
        event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } },
        conditions: [
          {
            id: 'check_type',
            parameters: { target: 'target', type_value: 'Water', operator: 'Equal To' },
          },
        ],
        actions: [
          {
            id: 'deal_damage',
            parameters: { target: 'target', amount: '10', damage_type: 'flat' },
          },
        ],
      };

      const result = RuleInterpreter.evaluate('on_attack_hit', [rule], mockContext);
      expect(result.hpUpdates['target-1']).toBe(90);
      expect(result.logs[0]).toContain('Squirtle took 10 damage');
    });

    it('skips execution if event does not match eventId', () => {
      const rule: Rule = {
        event: { id: 'on_faint', parameters: {} },
        conditions: [],
        actions: [
          {
            id: 'deal_damage',
            parameters: { target: 'target', amount: '10' },
          },
        ],
      };

      const result = RuleInterpreter.evaluate('on_attack_hit', [rule], mockContext);
      expect(result.hpUpdates['target-1']).toBeUndefined();
      expect(result.logs.length).toBe(0);
    });

    it('skips execution if event parameters do not match', () => {
      const rule: Rule = {
        event: { id: 'on_attack_hit', parameters: { move_type: 'Physical' } },
        conditions: [],
        actions: [
          {
            id: 'deal_damage',
            parameters: { target: 'target', amount: '10' },
          },
        ],
      };

      // Set move category to Special
      mockContext.move = { category: 'Special' };

      const result = RuleInterpreter.evaluate('on_attack_hit', [rule], mockContext);
      expect(result.hpUpdates['target-1']).toBeUndefined();
    });
  });

  describe('Condition Evaluations', () => {
    it('evaluates check_species condition', () => {
      const rule: Rule = {
        event: { id: 'on_attack_hit', parameters: {} },
        conditions: [
          {
            id: 'check_species',
            parameters: { target: 'attacker', species_id: 'pikachu', operator: 'Equal To' },
          },
        ],
        actions: [{ id: 'display_badge', parameters: { text: 'Pika!' } }],
      };

      const result = RuleInterpreter.evaluate('on_attack_hit', [rule], mockContext);
      expect(result.logs[0]).toBe('Pika!');
    });

    it('evaluates check_weather condition', () => {
      mockContext.session.field_effects.weather = 'Rain';
      const rule: Rule = {
        event: { id: 'on_attack_hit', parameters: {} },
        conditions: [
          {
            id: 'check_weather',
            parameters: { weather_value: 'Rain', operator: 'Equal To' },
          },
        ],
        actions: [{ id: 'display_badge', parameters: { text: 'It is raining!' } }],
      };

      const result = RuleInterpreter.evaluate('on_attack_hit', [rule], mockContext);
      expect(result.logs[0]).toBe('It is raining!');
    });

    it('evaluates check_hp_percent condition', () => {
      mockAttacker.current_hp = 20; // 20% of 100
      const rule: Rule = {
        event: { id: 'on_attack_hit', parameters: {} },
        conditions: [
          {
            id: 'check_hp_percent',
            parameters: { target: 'attacker', threshold: 25, operator: 'Less Than' },
          },
        ],
        actions: [{ id: 'display_badge', parameters: { text: 'Low HP!' } }],
      };

      const result = RuleInterpreter.evaluate('on_attack_hit', [rule], mockContext);
      expect(result.logs[0]).toBe('Low HP!');
    });

    it('evaluates check_stat_stage condition', () => {
      mockAttacker.stat_stages.attack = 2;
      const rule: Rule = {
        event: { id: 'on_attack_hit', parameters: {} },
        conditions: [
          {
            id: 'check_stat_stage',
            parameters: { target: 'attacker', stat: 'Attack', stage: 1, operator: 'Greater Than' },
          },
        ],
        actions: [{ id: 'display_badge', parameters: { text: 'Attack Boosted!' } }],
      };

      const result = RuleInterpreter.evaluate('on_attack_hit', [rule], mockContext);
      expect(result.logs[0]).toBe('Attack Boosted!');
    });

    it('evaluates check_grounded condition', () => {
      vi.mocked(CombatantProperties.isCombatantLevitating).mockReturnValue(false);
      const rule: Rule = {
        event: { id: 'on_attack_hit', parameters: {} },
        conditions: [
          {
            id: 'check_grounded',
            parameters: { target: 'attacker' },
          },
        ],
        actions: [{ id: 'display_badge', parameters: { text: 'Grounded!' } }],
      };

      const result = RuleInterpreter.evaluate('on_attack_hit', [rule], mockContext);
      expect(result.logs[0]).toBe('Grounded!');
    });

    it('evaluates check_chance condition with override', () => {
      const rule: Rule = {
        event: { id: 'on_attack_hit', parameters: {} },
        conditions: [
          {
            id: 'check_chance',
            parameters: { chance: 0, override_key: 'test_chance' },
          },
        ],
        actions: [{ id: 'display_badge', parameters: { text: 'Lucky!' } }],
      };

      mockContext.dmOverrides = { 'test_chance_attacker-1': true };

      const result = RuleInterpreter.evaluate('on_attack_hit', [rule], mockContext);
      expect(result.logs[0]).toBe('Lucky!');
    });
  });

  describe('Actions Execution', () => {
    it('executes restore_hp with percent max hp', () => {
      mockAttacker.current_hp = 50;
      const rule: Rule = {
        event: { id: 'on_attack_hit', parameters: {} },
        conditions: [],
        actions: [
          {
            id: 'restore_hp',
            parameters: { target: 'attacker', heal_type: 'Percent Max HP', amount: '25' },
          },
        ],
      };

      const result = RuleInterpreter.evaluate('on_attack_hit', [rule], mockContext);
      expect(result.hpUpdates['attacker-1']).toBe(75);
      expect(result.logs[0]).toContain('Pikachu restored 25 HP');
    });

    it('executes modify_stat with Contrary (invert)', () => {
      vi.mocked(CombatantProperties.getPassiveActionParameters).mockImplementation((_c, _s, actionId) => {
        if (actionId === 'multiply_stat_stages') {
          return [{ parameters: { multiplier: -1 }, sourceName: 'Contrary' }];
        }
        return [];
      });
      vi.mocked(CombatantProperties.evaluateStatStageReduction).mockReturnValue({ isBlocked: false });

      const rule: Rule = {
        event: { id: 'on_attack_hit', parameters: {} },
        conditions: [],
        actions: [
          {
            id: 'modify_stat',
            parameters: { target: 'attacker', stat: 'Attack', stages: '2' },
          },
        ],
      };

      const result = RuleInterpreter.evaluate('on_attack_hit', [rule], mockContext);
      expect(result.statStageUpdates['attacker-1'].attack).toBe(-2);
      expect(result.logs[0]).toContain('inverted');
    });

    it('executes modify_stat with Simple (double)', () => {
      vi.mocked(CombatantProperties.getPassiveActionParameters).mockImplementation((_c, _s, actionId) => {
        if (actionId === 'multiply_stat_stages') {
          return [{ parameters: { multiplier: 2 }, sourceName: 'Simple' }];
        }
        return [];
      });
      vi.mocked(CombatantProperties.evaluateStatStageReduction).mockReturnValue({ isBlocked: false });

      const rule: Rule = {
        event: { id: 'on_attack_hit', parameters: {} },
        conditions: [],
        actions: [
          {
            id: 'modify_stat',
            parameters: { target: 'attacker', stat: 'Attack', stages: '1' },
          },
        ],
      };

      const result = RuleInterpreter.evaluate('on_attack_hit', [rule], mockContext);
      expect(result.statStageUpdates['attacker-1'].attack).toBe(2);
      expect(result.logs[0]).toContain('doubled');
    });

    it('executes apply_status when target is not immune', () => {
      vi.mocked(CombatantProperties.isImmuneToStatus).mockReturnValue(false);

      const rule: Rule = {
        event: { id: 'on_attack_hit', parameters: {} },
        conditions: [],
        actions: [
          {
            id: 'apply_status',
            parameters: { target: 'target', status_name: 'Paralyzed', chance: 100 },
          },
        ],
      };

      const result = RuleInterpreter.evaluate('on_attack_hit', [rule], mockContext);
      expect(result.statusUpdates['target-1']).toEqual([{ type: 'Paralyzed', turns_active: 0 }]);
      expect(result.logs[0]).toContain('afflicted with Paralyzed');
    });

    it('blocks apply_status when target is immune', () => {
      vi.mocked(CombatantProperties.isImmuneToStatus).mockReturnValue(true);

      const rule: Rule = {
        event: { id: 'on_attack_hit', parameters: {} },
        conditions: [],
        actions: [
          {
            id: 'apply_status',
            parameters: { target: 'target', status_name: 'Paralyzed', chance: 100 },
          },
        ],
      };

      const result = RuleInterpreter.evaluate('on_attack_hit', [rule], mockContext);
      expect(result.statusUpdates['target-1']).toBeUndefined();
      expect(result.logs[0]).toContain('prevented Paralyzed');
    });

    it('executes set_weather', () => {
      const rule: Rule = {
        event: { id: 'on_attack_hit', parameters: {} },
        conditions: [],
        actions: [
          {
            id: 'set_weather',
            parameters: { weather_name: 'Rain' },
          },
        ],
      };

      const result = RuleInterpreter.evaluate('on_attack_hit', [rule], mockContext);
      expect(mockContext.session.field_effects.weather).toBe('Rain');
      expect(result.logs[0]).toContain('summoned Rain');
    });

    it('executes cure_status', () => {
      mockTarget.status_conditions = [{ type: 'paralysis', turns_active: 1 }];

      const rule: Rule = {
        event: { id: 'on_attack_hit', parameters: {} },
        conditions: [],
        actions: [
          {
            id: 'cure_status',
            parameters: { target: 'target', status_name: 'Paralysis' },
          },
        ],
      };

      const result = RuleInterpreter.evaluate('on_attack_hit', [rule], mockContext);
      expect(result.statusUpdates['target-1']).toEqual([]);
      expect(result.logs[0]).toContain('cured');
    });

    it('executes change_form', () => {
      const rule: Rule = {
        event: { id: 'on_attack_hit', parameters: {} },
        conditions: [],
        actions: [
          {
            id: 'change_form',
            parameters: {
              target: 'attacker',
              species_id: 'mega-pikachu',
              hp_change: 20,
              stats: '{"attack":100}',
              types: 'Electric,Dragon',
              sprite_url: 'mega-pika.png',
              log_text: '[name] Mega Evolved!',
            },
          },
        ],
      };

      const result = RuleInterpreter.evaluate('on_attack_hit', [rule], mockContext);
      expect(mockAttacker.species_id).toBe('mega-pikachu');
      expect(mockAttacker.max_hp).toBe(120);
      expect(mockAttacker.stats.attack).toBe(100);
      expect(mockAttacker.types).toEqual(['Electric', 'Dragon']);
      expect(mockAttacker.sprite_url).toBe('mega-pika.png');
      expect(result.logs[0]).toBe('Pikachu Mega Evolved!');
    });

    it('executes on_ko_stat_boost (Beast Boost)', () => {
      mockAttacker.base_stats = { attack: 130, defense: 90, 'special-attack': 95, 'special-defense': 95, speed: 103 };
      mockAttacker.stat_stages = { attack: 0 };
      const rule: Rule = {
        event: { id: 'on_attack_hit', parameters: {} },
        conditions: [],
        actions: [
          {
            id: 'on_ko_stat_boost',
            parameters: { target: 'attacker' },
          },
        ],
      };

      const result = RuleInterpreter.evaluate('on_attack_hit', [rule], mockContext);
      expect(result.statStageUpdates['attacker-1'].attack).toBe(1);
      expect(result.logs[0]).toContain('Beast Boost raised its highest stat, Attack');
    });
  });
});
