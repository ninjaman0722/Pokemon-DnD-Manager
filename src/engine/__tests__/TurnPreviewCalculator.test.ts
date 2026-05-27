import { describe, it, expect } from 'vitest';
import { calculateTurnPreview } from '../TurnPreviewCalculator';

describe('TurnPreviewCalculator Engine', () => {
  const pika = {
    id: 'pika',
    name: 'Pikachu',
    level: 50,
    types: ['electric'],
    base_stats: { hp: 35, attack: 55, defense: 40, 'special-attack': 50, 'special-defense': 50, speed: 90 },
    stat_stages: { hp: 0, attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
    status_conditions: [],
    current_hp: 120,
    max_hp: 120,
    ability_id: 'static',
    held_item_id: null,
    moves_details: {
      tackle: {
        name: 'tackle',
        power: 40,
        accuracy: 100,
        type: 'normal',
        category: 'physical'
      }
    }
  };

  const eevee = {
    id: 'eevee',
    name: 'Eevee',
    level: 50,
    types: ['normal'],
    base_stats: { hp: 55, attack: 55, defense: 50, 'special-attack': 45, 'special-defense': 65, speed: 55 },
    stat_stages: { hp: 0, attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
    status_conditions: [],
    current_hp: 140,
    max_hp: 140,
    ability_id: 'run-away',
    held_item_id: null,
    moves_details: {
      tackle: {
        name: 'tackle',
        power: 40,
        accuracy: 100,
        type: 'normal',
        category: 'physical'
      }
    }
  };

  it('should generate sleep wake-up overrides and immobilize', () => {
    const asleepEevee = {
      ...eevee,
      status_conditions: [{ type: 'Asleep', turns_active: 0 }]
    };

    const actions = {
      eevee: {
        pokemonId: 'eevee',
        type: 'FIGHT' as const,
        moveName: 'tackle',
        targetIds: ['pika']
      }
    };

    // Case 1: wake up is undefined/false -> immobilized
    const { previewActions, chanceEvents } = calculateTurnPreview([pika, asleepEevee], actions, false, {});
    expect(chanceEvents.some(e => e.key === 'willWakeUp_eevee')).toBe(true);
    
    const eeveePreview = previewActions.find(p => p.pokemonId === 'eevee');
    expect(eeveePreview?.resolutionText).toBe('💤 Fast asleep!');

    // Case 2: wake up is overridden to true -> moves and hits!
    const { previewActions: preview2 } = calculateTurnPreview([pika, asleepEevee], actions, false, { willWakeUp_eevee: true });
    const eeveePreview2 = preview2.find(p => p.pokemonId === 'eevee');
    expect(eeveePreview2?.resolutionText).toBeUndefined(); // Acts successfully
  });

  it('should trigger contact abilities like static', () => {
    const actions = {
      eevee: {
        pokemonId: 'eevee',
        type: 'FIGHT' as const,
        moveName: 'tackle',
        targetIds: ['pika']
      }
    };

    const { chanceEvents } = calculateTurnPreview([pika, eevee], actions, false, {});
    // Eevee uses physical Tackle on Pika (who has Static), should trigger Static contact check
    expect(chanceEvents.some(e => e.key === 'willTriggerStatic_pika_on_eevee')).toBe(true);
  });

  it('should automate held berry cures like chesto-berry', () => {
    const asleepEevee = {
      ...eevee,
      held_item_id: 'chesto-berry',
      status_conditions: [{ type: 'Asleep', turns_active: 0 }]
    };

    const actions = {
      eevee: {
        pokemonId: 'eevee',
        type: 'FIGHT' as const,
        moveName: 'tackle',
        targetIds: ['pika']
      }
    };

    const { previewActions, chanceEvents } = calculateTurnPreview([pika, asleepEevee], actions, false, {});
    // Chesto berry cures sleep instantly at start of turn, so no wake-up chance is generated
    expect(chanceEvents.some(e => e.key === 'willWakeUp_eevee')).toBe(false);
    
    const eeveePreview = previewActions.find(p => p.pokemonId === 'eevee');
    expect(eeveePreview?.resolutionText).toBe('🍓 Ate held chesto berry!');
  });
});
