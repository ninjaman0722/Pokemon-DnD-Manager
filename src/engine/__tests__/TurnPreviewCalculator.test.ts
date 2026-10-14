import { describe, it, expect } from 'vitest';
import { calculateTurnPreview } from '../TurnPreviewCalculator';
import { resolveTurn } from '../TurnResolver';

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

    // Case 1: a sleep set by hand has no counter yet: the resolver asks for its length (PS slp startTime), and the
    // preview assumes it stays asleep
    const { previewActions } = calculateTurnPreview([pika, asleepEevee], actions, false, {});
    const { rolls } = resolveTurn([pika, asleepEevee], [pika, asleepEevee], { queued_actions: actions, active_pokemon_ids: ['pika', 'eevee'] }, {});
    expect(rolls.some(e => e.key === 'statusTurns_slp_eevee')).toBe(true);
    
    const eeveePreview = previewActions.find(p => p.pokemonId === 'eevee');
    expect(eeveePreview?.resolutionText).toBe('💤 Fast asleep!');

    // Case 2: the counter runs out on this move (PS time 1 -> 0) -> wakes, moves and hits!
    const wakingEevee = { ...asleepEevee, status_conditions: [{ type: 'Asleep', turns_active: 0, turns_left: 1 }] };
    const { previewActions: preview2 } = calculateTurnPreview([pika, wakingEevee], actions, false, {});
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

    const { rolls } = resolveTurn([pika, eevee], [pika, eevee], { queued_actions: actions, active_pokemon_ids: ['pika', 'eevee'] }, {});
    // Eevee uses physical Tackle on Pika (who has Static), should ask for the Static roll
    expect(rolls.some(e => e.key === 'willTriggerAbilityStatus_static_paralyzed_pika_on_eevee')).toBe(true);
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

    const { previewActions } = calculateTurnPreview([pika, asleepEevee], actions, false, {});
    // Chesto berry cures sleep instantly at start of turn, so no wake-up roll is asked
    const { rolls } = resolveTurn([pika, asleepEevee], [pika, asleepEevee], { queued_actions: actions, active_pokemon_ids: ['pika', 'eevee'] }, {});
    expect(rolls.some(e => e.key === 'statusTurns_slp_eevee')).toBe(false);
    
    const eeveePreview = previewActions.find(p => p.pokemonId === 'eevee');
    expect(eeveePreview?.resolutionText).toBe('🍓 Ate held chesto berry!');
  });

  it('should generate previews for multi-target / AoE moves hitting multiple targets', () => {
    const targetA = { ...pika, id: 'targetA', name: 'Pikachu A' };
    const targetB = { ...eevee, id: 'targetB', name: 'Eevee B' };
    const attacker = {
      ...pika,
      id: 'attacker',
      name: 'Surf Attacker',
      moves_details: {
        surf: {
          name: 'surf',
          power: 90,
          accuracy: 100,
          type: 'water',
          category: 'special'
        }
      }
    };

    const actions = {
      attacker: {
        pokemonId: 'attacker',
        type: 'FIGHT' as const,
        moveName: 'surf',
        targetIds: ['targetA', 'targetB']
      }
    };

    const { previewActions } = calculateTurnPreview([attacker, targetA, targetB], actions, false, {});
    const surfPreview = previewActions.find(p => p.pokemonId === 'attacker');
    expect(surfPreview).toBeDefined();
    expect(surfPreview?.targetResolutions.length).toBe(2);
    expect(surfPreview?.targetResolutions[0].targetId).toBe('targetA');
    expect(surfPreview?.targetResolutions[1].targetId).toBe('targetB');
    expect(surfPreview?.targetResolutions[0].expectedDamage).toBeGreaterThan(0);
    expect(surfPreview?.targetResolutions[1].expectedDamage).toBeGreaterThan(0);
  });

  it('should resolve and preview moves targeting an ally on the same side', () => {
    const ally = { ...pika, id: 'ally', name: 'Ally Pikachu', side: 'player' };
    const attacker = {
      ...eevee,
      id: 'attacker',
      name: 'Tackle Attacker',
      side: 'player',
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

    const actions = {
      attacker: {
        pokemonId: 'attacker',
        type: 'FIGHT' as const,
        moveName: 'tackle',
        targetIds: ['ally']
      }
    };

    const { previewActions } = calculateTurnPreview([attacker, ally], actions, false, {});
    const tacklePreview = previewActions.find(p => p.pokemonId === 'attacker');
    expect(tacklePreview).toBeDefined();
    expect(tacklePreview?.targetResolutions.length).toBe(1);
    expect(tacklePreview?.targetResolutions[0].targetId).toBe('ally');
    expect(tacklePreview?.targetResolutions[0].expectedDamage).toBeGreaterThan(0);
  });

  it('should calculate confusion self-injury damage with PS getConfusionDamage and the damage roll', () => {
    const confusedEevee = {
      ...eevee,
      status_conditions: [{ type: 'Confused', turns_active: 0 }]
    };

    const actions = {
      eevee: {
        pokemonId: 'eevee',
        type: 'FIGHT' as const,
        moveName: 'tackle',
        targetIds: ['pika']
      }
    };

    // Case 1: its counter runs out on this move (PS confusion time 1 -> 0): snaps out -> acts normally
    const snappingEevee = { ...confusedEevee, status_conditions: [{ type: 'Confused', turns_active: 0, turns_left: 1, is_volatile: true }] };
    const { previewActions: snapPreview } = calculateTurnPreview([pika, snappingEevee], actions, false, {});
    const eeveeSnapPreview = snapPreview.find(p => p.pokemonId === 'eevee');
    expect(eeveeSnapPreview?.resolutionText).toBeUndefined();

    // Case 2: hurts itself in confusion. PS sim/battle-actions.ts getConfusionDamage(pokemon, 40):
    // Eevee Lv 50, Atk int(141 * 50 / 100) + 5 = 75, Def int(131 * 50 / 100) + 5 = 70
    // int(int(22 * 40 * 75 / 70) / 50) + 2 = int(942 / 50) + 2 = 20; roll 85: int(20 * 85 / 100) = 17
    const { previewActions: hurtPreview } = calculateTurnPreview([pika, confusedEevee], actions, false, { willHurtSelfInConfusion_eevee: true });
    const eeveeHurtPreview = hurtPreview.find(p => p.pokemonId === 'eevee');
    expect(eeveeHurtPreview?.resolutionText).toBe('💫 Hurt itself in confusion! (-17–20 HP)');
    const { previewActions: rolled } = calculateTurnPreview([pika, confusedEevee], actions, false, { willHurtSelfInConfusion_eevee: true, confusionDamageRoll_eevee: 85 });
    expect(rolled.find(p => p.pokemonId === 'eevee')?.resolutionText).toBe('💫 Hurt itself in confusion! (-17 HP)');
  });
});
