import { describe, it, expect } from 'vitest';
import { translateMoveToRules } from '../PokeApiTranslator';

describe('PokeApiTranslator', () => {
  it('returns empty array if move has no meta and no stat changes', () => {
    const rules = translateMoveToRules({});
    expect(rules).toEqual([]);
  });

  it('translates status ailments correctly', () => {
    const mockMove = {
      target: { name: 'selected-pokemon' },
      meta: {
        ailment: { name: 'paralysis' },
        ailment_chance: 30,
      },
    };

    const rules = translateMoveToRules(mockMove);
    expect(rules.length).toBe(1);
    expect(rules[0].event.id).toBe('on_attack_hit');
    expect(rules[0].actions[0]).toEqual({
      id: 'apply_status',
      parameters: {
        target: 'target',
        status_name: 'Paralyzed',
        chance: 30,
        is_secondary: false,
      },
    });
  });

  it('translates stat changes correctly', () => {
    const mockMove = {
      target: { name: 'user' },
      base_power: 0,
      stat_changes: [
        {
          change: 1,
          stat: { name: 'defense' },
        },
      ],
      meta: {
        stat_chance: 0,
      },
    };

    const rules = translateMoveToRules(mockMove);
    expect(rules.length).toBe(1);
    expect(rules[0].actions[0]).toEqual({
      id: 'modify_stat',
      parameters: {
        target: 'self',
        stat: 'Defense',
        stages: 1,
        chance: 100, // 0 in PokeAPI denotes 100% chance for status moves
        is_secondary: false,
      },
    });
  });

  it('translates flinch chance correctly', () => {
    const mockMove = {
      target: { name: 'selected-pokemon' },
      power: 80,
      meta: {
        flinch_chance: 10,
      },
    };

    const rules = translateMoveToRules(mockMove);
    expect(rules.length).toBe(1);
    expect(rules[0].actions[0]).toEqual({
      id: 'apply_status',
      parameters: {
        target: 'target',
        status_name: 'Flinched',
        chance: 10,
        is_secondary: true, // power > 0 means secondary effect
      },
    });
  });

  it('translates healing correctly', () => {
    const mockMove = {
      meta: {
        healing: 50,
      },
    };

    const rules = translateMoveToRules(mockMove);
    expect(rules[0].actions[0]).toEqual({
      id: 'restore_hp',
      parameters: {
        target: 'self',
        heal_type: 'Percent Max HP',
        amount: '50',
      },
    });
  });

  it('translates positive drain (lifesteal) correctly', () => {
    const mockMove = {
      meta: {
        drain: 50,
      },
    };

    const rules = translateMoveToRules(mockMove);
    expect(rules[0].actions[0]).toEqual({
      id: 'restore_hp',
      parameters: {
        target: 'self',
        heal_type: 'Percent Damage Dealt',
        amount: '50',
      },
    });
  });

  it('translates negative drain (recoil) correctly', () => {
    const mockMove = {
      meta: {
        drain: -25,
      },
    };

    const rules = translateMoveToRules(mockMove);
    expect(rules[0].actions[0]).toEqual({
      id: 'deal_damage',
      parameters: {
        target: 'self',
        damage_type: 'Percent Damage Dealt',
        amount: '25',
      },
    });
  });
});
