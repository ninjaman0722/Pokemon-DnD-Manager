import { describe, it, expect } from 'vitest';
import { resolveTurn, resolveCleanupStep } from '../TurnResolver';
import { WeatherMechanics, TerrainMechanics } from '../data/fields';

import { MoveMechanics } from '../data/MoveMechanics';
import { TypeEffectiveness, getTypeMultiplier } from '../TypeDictionary';
import { TrainerSkillMechanics } from '../data/skills';
import { checkDynamicProperty } from '../CombatantProperties';
import { calculateBaseRawDamage, getEffectiveStat } from '../DamageCalculator';
import { calculateTurnPreview } from '../TurnPreviewCalculator';

describe('VTT Dynamic Campaign Homebrew Integration Tests', () => {

  const createMockPokemon = (id: string, side: 'player' | 'opponent', extra = {}): any => ({
    id,
    name: id.toUpperCase(),
    side,
    level: 50,
    types: ['normal'],
    ability_id: 'none',
    current_hp: 100,
    max_hp: 100,
    base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
    stat_stages: { attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
    status_conditions: [] as any[],
    moves_details: {},
    ...extra
  });

  it('should dynamically resolve custom type effectiveness injected into TypeEffectiveness', () => {
    // 1. Inject custom type "nuclear"
    TypeEffectiveness['nuclear'] = {
      weak_to: ['fire'],
      resistant_to: ['water'],
      immune_to: []
    };

    // Verify type multiplier works based on our new injected type data
    expect(getTypeMultiplier('fire', ['nuclear'])).toBe(2); // nuclear is weak to fire
    expect(getTypeMultiplier('water', ['nuclear'])).toBe(0.5); // nuclear is resistant to water

    // Clean up
    delete TypeEffectiveness['nuclear'];
  });

  it('should dynamically run custom weather rules in both resolveTurn and resolveCleanupStep', () => {
    // 1. Register custom weather "acid-rain"
    // Acid rain deals 10 HP damage to any non-Poison Pokémon at turn end.
    WeatherMechanics['acid-rain'] = [
      {
        event: { id: 'on_turn_end', parameters: {} },
        conditions: [
          {
            id: 'check_type',
            parameters: { target: 'self', operator: 'Not Equal To', type_value: 'poison' }
          }
        ],
        actions: [
          {
            id: 'deal_damage',
            parameters: { target: 'self', damage_type: 'Flat HP', amount: '10' }
          },
          {
            id: 'display_badge',
            parameters: { target: 'self', text: '🧪 [name] is hurt by the Acid Rain!' }
          }
        ]
      }
    ];

    const normalPika = createMockPokemon('pika', 'player', { types: ['electric'], current_hp: 100 });
    const poisonArbok = createMockPokemon('arbok', 'opponent', { types: ['poison'], current_hp: 100 });

    const session = {
      queued_actions: {},
      active_pokemon_ids: ['pika', 'arbok'],
      field_effects: { weather: 'acid-rain' }
    };

    // Test resolveTurn (bulk resolution)
    const resTurn = resolveTurn([normalPika, poisonArbok], [normalPika, poisonArbok], session, {});
    expect(resTurn.hpUpdates['pika']).toBe(90); // normal type took 10 damage
    expect(resTurn.hpUpdates['arbok']).toBeUndefined(); // poison type did not take damage
    expect(resTurn.logs.some(l => l.toLowerCase().includes('pika is hurt by the acid rain!'))).toBe(true);

    // Reset HP for next test
    normalPika.current_hp = 100;
    poisonArbok.current_hp = 100;

    // Test resolveCleanupStep (step-by-step resolution)
    const resCleanup = resolveCleanupStep([normalPika, poisonArbok], session);
    expect(resCleanup.hpUpdates['pika']).toBe(90); // normal type took 10 damage
    expect(resCleanup.hpUpdates['arbok']).toBeUndefined(); // poison type did not take damage
    expect(resCleanup.logs.some(l => l.toLowerCase().includes('pika is hurt by the acid rain!'))).toBe(true);

    // Clean up
    delete WeatherMechanics['acid-rain'];
  });

  it('should dynamically run custom terrain rules in both resolveTurn and resolveCleanupStep', () => {
    // 1. Register custom terrain "cyber-field"
    // Cyber Field restores 10 HP to Electric Pokémon at turn end.
    TerrainMechanics['cyber-field'] = [
      {
        event: { id: 'on_turn_end', parameters: {} },
        conditions: [
          {
            id: 'check_type',
            parameters: { target: 'self', operator: 'Equal To', type_value: 'electric' }
          }
        ],
        actions: [
          {
            id: 'restore_hp',
            parameters: { target: 'self', heal_type: 'Flat HP', amount: '10' }
          },
          {
            id: 'display_badge',
            parameters: { target: 'self', text: '🌐 Cyber Field boosted [name]!' }
          }
        ]
      }
    ];

    const normalPika = createMockPokemon('pika', 'player', { types: ['electric'], current_hp: 80 });
    const normalRat = createMockPokemon('rattata', 'opponent', { types: ['normal'], current_hp: 80 });

    const session = {
      queued_actions: {},
      active_pokemon_ids: ['pika', 'rattata'],
      field_effects: { terrain: 'cyber-field' }
    };

    // Test resolveTurn
    const resTurn = resolveTurn([normalPika, normalRat], [normalPika, normalRat], session, {});
    expect(resTurn.hpUpdates['pika']).toBe(90); // Electric healed
    expect(resTurn.hpUpdates['rattata']).toBeUndefined(); // normal did not heal
    expect(resTurn.logs.some(l => l.toLowerCase().includes('cyber field boosted pika!'))).toBe(true);

    // Reset HP for next test
    normalPika.current_hp = 80;
    normalRat.current_hp = 80;

    // Test resolveCleanupStep
    const resCleanup = resolveCleanupStep([normalPika, normalRat], session);
    expect(resCleanup.hpUpdates['pika']).toBe(90); // Electric healed
    expect(resCleanup.hpUpdates['rattata']).toBeUndefined(); // normal did not heal
    expect(resCleanup.logs.some(l => l.toLowerCase().includes('cyber field boosted pika!'))).toBe(true);

    // Clean up
    delete TerrainMechanics['cyber-field'];
  });

  it('should dynamically run custom move rules on hit', () => {
    // 1. Register a custom move "plasma-punch"
    // Plasma Punch applies Paralysis to target on hit (100% chance).
    MoveMechanics['plasma-punch'] = [
      {
        event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } },
        conditions: [],
        actions: [
          {
            id: 'apply_status',
            parameters: { target: 'target', status_name: 'Paralyzed', chance: 100 }
          }
        ]
      }
    ];

    const pika = createMockPokemon('pika', 'player');
    const target = createMockPokemon('eevee', 'opponent');

    const session = {
      queued_actions: {
        'pika': {
          type: 'FIGHT',
          moveName: 'plasma-punch',
          targetIds: ['eevee']
        }
      },
      active_pokemon_ids: ['pika', 'eevee'],
      field_effects: {}
    };

    const res = resolveTurn([pika, target], [pika, target], session, {});
    // Verify move secondary action triggered
    expect(res.statusUpdates['eevee']).toBeDefined();
    expect(res.statusUpdates['eevee'].some(s => s.type === 'Paralyzed')).toBe(true);

    // Clean up
    delete MoveMechanics['plasma-punch'];
  });

  it('should evaluate custom type offensive strengths and weaknesses bi-directionally', () => {
    // 1. Inject custom type "cyber"
    TypeEffectiveness['cyber'] = {
      weak_to: [],
      resistant_to: [],
      immune_to: [],
      strong_against: ['water'],
      weak_against: ['steel'],
      no_effect_against: []
    };

    // 2. Validate bi-directional evaluations
    expect(getTypeMultiplier('cyber', ['water'])).toBe(2);       // Cyber is strong against Water
    expect(getTypeMultiplier('cyber', ['steel'])).toBe(0.5);     // Cyber is weak against Steel
    expect(getTypeMultiplier('water', ['cyber'])).toBe(1);       // Neutral defensively unless specified

    // 3. Clean up
    delete TypeEffectiveness['cyber'];
  });

  it('should evaluate Trainer passive perks and skill triggers in the combat loop', () => {
    // 1. Register trainer skills
    TrainerSkillMechanics['rallying-cry'] = [
      {
        event: { id: 'on_turn_start', parameters: {} },
        conditions: [],
        actions: [
          {
            id: 'modify_stat',
            parameters: { target: 'self', stat: 'Attack', stages: 1 }
          }
        ]
      }
    ];
    TrainerSkillMechanics['mystic-shield'] = [
      {
        event: { id: 'passive', parameters: {} },
        conditions: [],
        actions: [
          {
            id: 'critical_immunity',
            parameters: { target: 'self' }
          }
        ]
      }
    ];

    // 2. Create mock Pokémon with active Trainer perks
    const pika = createMockPokemon('pika', 'player', { active_perks: ['rallying-cry', 'mystic-shield'] });
    const target = createMockPokemon('eevee', 'opponent');

    // Test CombatantProperties integration
    expect(checkDynamicProperty(pika, {}, 'critical_immunity')).toBe(true);

    const session = {
      queued_actions: {},
      active_pokemon_ids: ['pika', 'eevee'],
      field_effects: {},
      turn_order: [{ id: 'pika', initiative: 20 }, { id: 'eevee', initiative: 10 }],
      current_turn_index: 0
    };

    // Test RuleEvaluator integration during turn resolution
    const res = resolveTurn([pika, target], [pika, target], session, {});
    
    // Verify rallying cry boosted pika's attack
    expect(res.statStageUpdates['pika']).toBeDefined();
    expect(res.statStageUpdates['pika'].attack).toBe(1);

    // Clean up
    delete TrainerSkillMechanics['rallying-cry'];
    delete TrainerSkillMechanics['mystic-shield'];
  });

  it('should apply data-driven weather damage multipliers (Sunny Day)', () => {
    const pika = createMockPokemon('pika', 'player');
    const target = createMockPokemon('eevee', 'opponent');
    const fireMove = { category: 'special', type: 'Fire', base_power: 80 };
    const waterMove = { category: 'special', type: 'Water', base_power: 80 };

    // Under clear weather
    const clearFire = calculateBaseRawDamage(pika, target, fireMove, 1, 1, 'Clear', false);
    const clearWater = calculateBaseRawDamage(pika, target, waterMove, 1, 1, 'Clear', false);

    // Under Sunny Day
    const sunnyFire = calculateBaseRawDamage(pika, target, fireMove, 1, 1, 'sunny day', false);
    const sunnyWater = calculateBaseRawDamage(pika, target, waterMove, 1, 1, 'sunny day', false);

    expect(sunnyFire).toBe(Math.floor(clearFire * 1.5));
    expect(sunnyWater).toBe(Math.floor(clearWater * 0.5));
  });

  it('should apply data-driven weather/terrain stat multipliers (Sandstorm Rock Sp. Def)', () => {
    const rockPika = createMockPokemon('rocky', 'player', { types: ['rock'] });
    
    const clearState = {
      battleEngine: {
        weather: 'Clear',
        combatants: [rockPika]
      }
    };
    
    const sandstormState = {
      battleEngine: {
        weather: 'sandstorm',
        combatants: [rockPika]
      }
    };

    const clearSpDef = getEffectiveStat(rockPika, 'special-defense', clearState);
    const sandstormSpDef = getEffectiveStat(rockPika, 'special-defense', sandstormState);

    expect(clearSpDef).toBe(120);
    expect(sandstormSpDef).toBe(180); // 1.5x boost
  });

  it('should swap defenses under Wonder Room', () => {
    const pika = createMockPokemon('pika', 'player', {
      base_stats: { hp: 100, attack: 100, defense: 70, 'special-attack': 100, 'special-defense': 120, speed: 100 }
    });
    
    const clearState = {
      battleEngine: {
        room: 'None',
        combatants: [pika]
      }
    };

    const wonderState = {
      battleEngine: {
        room: 'wonder room',
        combatants: [pika]
      }
    };

    const clearDef = getEffectiveStat(pika, 'defense', clearState);
    const clearSpDef = getEffectiveStat(pika, 'special-defense', clearState);
    expect(clearDef).toBe(90);
    expect(clearSpDef).toBe(140);

    const wonderDef = getEffectiveStat(pika, 'defense', wonderState);
    const wonderSpDef = getEffectiveStat(pika, 'special-defense', wonderState);
    expect(wonderDef).toBe(140);
    expect(wonderSpDef).toBe(90);
  });

  it('should reverse speed priority order under Trick Room', () => {
    const fastPika = createMockPokemon('fast', 'player', {
      base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 150 }
    });
    const slowEevee = createMockPokemon('slow', 'opponent', {
      base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 50 }
    });

    const queuedActions = {
      'fast': { pokemonId: 'fast', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['slow'] },
      'slow': { pokemonId: 'slow', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['fast'] }
    };

    const clearPreview = calculateTurnPreview([fastPika, slowEevee], queuedActions, false);
    const trickPreview = calculateTurnPreview([fastPika, slowEevee], queuedActions, true);

    // Under clear room: fastPika goes first, then slowEevee
    expect(clearPreview.previewActions[0].pokemonId).toBe('fast');
    expect(clearPreview.previewActions[1].pokemonId).toBe('slow');

    // Under Trick Room: slowEevee goes first, then fastPika
    expect(trickPreview.previewActions[0].pokemonId).toBe('slow');
    expect(trickPreview.previewActions[1].pokemonId).toBe('fast');
  });

  it('should suppress held items under Magic Room', () => {
    const pika = createMockPokemon('pika', 'player', { held_item_id: 'custom-item' });
    pika.held_item = {
      triggers: [
        {
          event: { id: 'passive', parameters: {} },
          conditions: [],
          actions: [
            { id: 'critical_immunity', parameters: { target: 'self' } }
          ]
        }
      ]
    };

    const clearState = {
      battleEngine: {
        room: 'None',
        combatants: [pika]
      }
    };

    const magicState = {
      battleEngine: {
        room: 'magic room',
        combatants: [pika]
      }
    };

    // Under clear room, item works
    expect(checkDynamicProperty(pika, clearState, 'critical_immunity')).toBe(true);

    // Under Magic Room, item is suppressed
    expect(checkDynamicProperty(pika, magicState, 'critical_immunity')).toBe(false);
  });

});
