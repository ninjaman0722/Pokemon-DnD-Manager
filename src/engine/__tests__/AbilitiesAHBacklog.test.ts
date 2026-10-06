import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { calculateTurnPreview } from '../TurnPreviewCalculator';
import { AbilityMechanics } from '../data/abilities';
import { isImmuneToStatus } from '../CombatantProperties';
import { broadcastBattleEvent } from '../rules/RuleEvaluator';

describe('Abilities A-H Backlog - Generalized Rules Engine Tests', () => {

  const createMockPokemon = (id: string, side: 'player' | 'opponent', abilityId: string, extra = {}): any => ({
    id,
    name: id.toUpperCase(),
    species_id: id,
    side,
    level: 50,
    types: ['normal'],
    ability_id: abilityId,
    current_hp: 100,
    max_hp: 100,
    base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
    stat_stages: { attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0, accuracy: 0, evasion: 0 },
    status_conditions: [] as any[],
    moves_details: {
      'Flamethrower': { name: 'Flamethrower', type: 'fire', category: 'special', base_power: 90, flags: ['protect', 'mirror'] },
      'Slash': { name: 'Slash', type: 'normal', category: 'physical', base_power: 70, flags: ['contact'] },
      'Toxic': { name: 'Toxic', type: 'poison', category: 'status', base_power: null, priority: 0 },
      'Dragon Dance': { name: 'Dragon Dance', type: 'dragon', category: 'status', base_power: null, flags: ['dance'], priority: 0 },
      'Self-Destruct': { name: 'Self-Destruct', type: 'normal', category: 'physical', base_power: 200, priority: 0 },
      'Shadow Ball': { name: 'Shadow Ball', type: 'ghost', category: 'special', base_power: 80, flags: ['bullet'] },
      'Hyper Voice': { name: 'Hyper Voice', type: 'normal', category: 'special', base_power: 90, flags: ['sound'] }
    } as Record<string, any>,
    custom_ability: undefined as any,
    ...extra
  });

  it('everyone_except_self target selector filters out the user', () => {
    const user = createMockPokemon('p1', 'player', 'none');
    const target1 = createMockPokemon('p2', 'player', 'none');
    const target2 = createMockPokemon('o1', 'opponent', 'none');
    
    // Simulate Cotton Down on_damage_taken rule
    AbilityMechanics['cotton-down'] = [
      {
        event: { id: 'on_damage_taken', parameters: {} },
        conditions: [],
        actions: [
          {
            id: 'modify_stat',
            parameters: {
              target: 'everyone_except_self',
              stat: 'Speed',
              stages: -1
            }
          }
        ]
      }
    ];

    const session = {
      queued_actions: {
        'o1': { type: 'FIGHT' as const, actionDetails: { moveName: 'Slash', targetIds: ['p1'] } }
      },
      field_effects: { weather: 'Clear' }
    };

    user.ability_id = 'cotton-down';
    const res = resolveTurn([user, target1, target2], [user, target1, target2], session, {});
    
    const p1 = res.updatedCombatants!.find(c => c.id === 'p1');
    const p2 = res.updatedCombatants!.find(c => c.id === 'p2');
    const o1 = res.updatedCombatants!.find(c => c.id === 'o1');

    expect(p1.stat_stages.speed).toBe(0); // User is unaffected
    expect(p2.stat_stages.speed).toBe(-1); // Ally is affected
    expect(o1.stat_stages.speed).toBe(-1); // Opponent is affected
  });

  it('block_item_effect blocks berry and specific item consumption', () => {
    const actor = createMockPokemon('actor', 'player', 'none');
    actor.held_item_id = 'sitrus-berry';
    actor.status_conditions = [{ type: 'Asleep', turns_active: 1 }];

    const opponent = createMockPokemon('opponent', 'opponent', 'none');
    
    // Test Tag Block
    opponent.ability_id = 'unnerve';
    AbilityMechanics['unnerve'] = [
      {
        event: { id: 'passive', parameters: {} },
        conditions: [],
        actions: [
          {
            id: 'block_item_effect',
            parameters: {
              item_tag: 'berry'
            }
          }
        ]
      }
    ];

    let preview = calculateTurnPreview(
      [actor, opponent],
      { 'actor': { pokemonId: 'actor', type: 'FIGHT', moveName: 'Slash' } },
      false,
      {},
      { field_effects: {} },
      [actor, opponent]
    );
    expect(preview.previewActions[0].resolutionText).toBe('💤 Fast asleep!'); // Berry curing is blocked

    // Test Specific Item ID Block
    opponent.ability_id = 'custom-item-block';
    AbilityMechanics['custom-item-block'] = [
      {
        event: { id: 'passive', parameters: {} },
        conditions: [],
        actions: [
          {
            id: 'block_item_effect',
            parameters: {
              item: 'sitrus-berry'
            }
          }
        ]
      }
    ];

    preview = calculateTurnPreview(
      [actor, opponent],
      { 'actor': { pokemonId: 'actor', type: 'FIGHT', moveName: 'Slash' } },
      false,
      {},
      { field_effects: {} },
      [actor, opponent]
    );
    expect(preview.previewActions[0].resolutionText).toBe('💤 Fast asleep!'); // Berry curing is blocked
  });

  it('bypass_status_immunity bypasses Steel/Poison type immunity to Poison status', () => {
    const attacker = createMockPokemon('attacker', 'player', 'corrosion');
    const steelTarget = createMockPokemon('steel', 'opponent', 'none');
    steelTarget.types = ['steel'];

    AbilityMechanics['corrosion'] = [
      {
        event: { id: 'passive', parameters: {} },
        conditions: [],
        actions: [
          {
            id: 'bypass_status_immunity',
            parameters: {
              status: 'poison',
              bypass_type: 'steel, poison'
            }
          }
        ]
      }
    ];

    const state = {
      attacker,
      battleEngine: {
        combatants: [attacker, steelTarget]
      }
    };

    expect(isImmuneToStatus(steelTarget, 'poison', state)).toBe(false); // Bypassed!
  });

  it('copy_move_by_flag copies dance moves', () => {
    const actor = createMockPokemon('actor', 'player', 'none');
    const dancer = createMockPokemon('dancer', 'opponent', 'dancer');
    
    AbilityMechanics['dancer'] = [
      {
        event: { id: 'passive', parameters: {} },
        conditions: [],
        actions: [
          {
            id: 'copy_move_by_flag',
            parameters: {
              move_flag: 'dance'
            }
          }
        ]
      }
    ];

    const session = {
      queued_actions: {
        'actor': { type: 'FIGHT' as const, actionDetails: { moveName: 'Dragon Dance', targetIds: ['actor'] } }
      },
      field_effects: { weather: 'Clear' }
    };

    const res = resolveTurn([actor, dancer], [actor, dancer], session, {});
    expect(res.logs.some(l => l.includes('mirrored') || l.includes('mirrors'))).toBe(true);
  });

  it('damage_shield blocks first physical/special attack and inflicts recoil', () => {
    const attacker = createMockPokemon('attacker', 'player', 'none');
    const target = createMockPokemon('shielded', 'opponent', 'disguise');
    target.species_id = 'mimikyu';

    AbilityMechanics['disguise'] = [
      {
        event: { id: 'passive', parameters: {} },
        conditions: [
          {
            id: 'check_combatant_field',
            parameters: {
              target: 'self',
              field: 'disguise_busted',
              operator: 'False'
            }
          }
        ],
        actions: [
          {
            id: 'damage_shield',
            parameters: {
              state_field: 'disguise_busted',
              recoil_percent: 12.5,
              blocked_categories: 'physical, special'
            }
          }
        ]
      },
      { event: { id: 'on_hit_taken', parameters: { hit_result: 'Blocked' } }, conditions: [], actions: [{ id: 'change_form', parameters: { target: 'self', form_suffix: '-busted' } }] }
    ];

    const session = {
      queued_actions: {
        'attacker': { type: 'FIGHT' as const, actionDetails: { moveName: 'Slash', targetIds: ['shielded'] } }
      },
      field_effects: { weather: 'Clear' }
    };

    const res = resolveTurn([attacker, target], [attacker, target], session, {});
    const finalTarget = res.updatedCombatants!.find(c => c.id === 'shielded');
    expect(finalTarget.disguise_busted).toBe(true);
    expect(finalTarget.species_id).toBe('mimikyu-busted');
    expect(finalTarget.current_hp).toBe(88); // 100 - 12 (12.5% max HP)
  });

  it('reset_stat_stages clears ally stat changes', () => {
    const actor = createMockPokemon('med', 'player', 'curious-medicine');
    const ally = createMockPokemon('ally', 'player', 'none');
    ally.stat_stages.attack = 2;
    ally.stat_stages.defense = -1;

    AbilityMechanics['curious-medicine'] = [
      {
        event: { id: 'on_enter_field', parameters: {} },
        conditions: [],
        actions: [
          {
            id: 'reset_stat_stages',
            parameters: {
              target: 'all_allies'
            }
          }
        ]
      }
    ];

    const mockEngine = {
      combatants: [actor, ally]
    };
    broadcastBattleEvent(mockEngine, 'on_enter_field', {
      attacker: actor
    });

    expect(ally.stat_stages.attack).toBe(0);
    expect(ally.stat_stages.defense).toBe(0);
  });

  it('boost_highest_stat raises highest stat stage by 1', () => {
    const actor = createMockPokemon('beast', 'player', 'beast-boost');
    actor.base_stats = { hp: 100, attack: 120, defense: 80, 'special-attack': 70, 'special-defense': 70, speed: 100 };
    
    const opponent = createMockPokemon('victim', 'opponent', 'none');
    opponent.current_hp = 10;

    AbilityMechanics['beast-boost'] = [
      {
        event: { id: 'on_fainting', parameters: {} },
        conditions: [{ id: 'check_is_attacker', parameters: {} }],
        actions: [
          {
            id: 'boost_highest_stat',
            parameters: {
              target: 'self'
            }
          }
        ]
      }
    ];

    const session = {
      queued_actions: {
        'beast': { type: 'FIGHT' as const, actionDetails: { moveName: 'Slash', targetIds: ['victim'] } }
      },
      field_effects: { weather: 'Clear' }
    };

    const res = resolveTurn([actor, opponent], [actor, opponent], session, {});
    const finalActor = res.updatedCombatants!.find(c => c.id === 'beast');
    expect(finalActor.stat_stages.attack).toBe(1); // Attack was highest
  });

  describe('Anticipation Shudder tests', () => {
    it('Anticipation shudder - default check: super effective, OHKO, self-destruct', () => {
      const actor = createMockPokemon('anti', 'player', 'anticipation');
      actor.types = ['grass']; // Weak to Fire
      
      const opponent1 = createMockPokemon('opp1', 'opponent', 'none');
      opponent1.moves_details = {
        'Flamethrower': { name: 'Flamethrower', type: 'fire', category: 'special', base_power: 90 }
      };

      const opponent2 = createMockPokemon('opp2', 'opponent', 'none');
      opponent2.moves_details = {
        'Tackle': { name: 'Tackle', type: 'normal', category: 'physical', base_power: 40 }
      };

      AbilityMechanics['anticipation'] = [
        {
          event: { id: 'on_enter_field', parameters: {} },
          conditions: [],
          actions: [
            {
              id: 'anticipation_shudder',
              parameters: {
                log_text: '😰 [name] shuddered with Anticipation!',
                check_super_effective: 'True',
                check_ohko: 'True',
                check_self_destruct: 'True'
              }
            }
          ]
        }
      ];

      // Test 1: Opponent has super effective move (Flamethrower)
      const mockEngineSE = {
        combatants: [actor, opponent1]
      };
      const resSE = broadcastBattleEvent(mockEngineSE, 'on_enter_field', { attacker: actor });
      const badgesSE = resSE.flatMap(r => r.badges || []);
      expect(badgesSE).toContain('😰 ANTI shuddered with Anticipation!');

      // Test 2: Opponent only has normal move (Tackle)
      const mockEngineNormal = {
        combatants: [actor, opponent2]
      };
      const resNormal = broadcastBattleEvent(mockEngineNormal, 'on_enter_field', { attacker: actor });
      const badgesNormal = resNormal.flatMap(r => r.badges || []);
      expect(badgesNormal).not.toContain('😰 ANTI shuddered with Anticipation!');
    });

    it('Anticipation shudder - custom parameters (custom types, custom log, disabled defaults)', () => {
      const actor = createMockPokemon('anti-custom', 'player', 'anticipation-custom');
      actor.types = ['grass']; // Weak to Fire, but SE checks are disabled!
      
      const opponentSE = createMockPokemon('opp-se', 'opponent', 'none');
      opponentSE.moves_details = {
        'Flamethrower': { name: 'Flamethrower', type: 'fire', category: 'special', base_power: 90 }
      };

      const opponentCustomType = createMockPokemon('opp-custom-type', 'opponent', 'none');
      opponentCustomType.moves_details = {
        'Water Gun': { name: 'Water Gun', type: 'water', category: 'special', base_power: 40 }
      };

      AbilityMechanics['anticipation-custom'] = [
        {
          event: { id: 'on_enter_field', parameters: {} },
          conditions: [],
          actions: [
            {
              id: 'anticipation_shudder',
              parameters: {
                log_text: '🧬 [name] sensed water!',
                check_super_effective: 'False',
                check_ohko: 'False',
                check_self_destruct: 'False',
                custom_move_types: 'water'
              }
            }
          ]
        }
      ];

      // Test 1: Opponent has Flamethrower (SE but SE checks disabled)
      const mockEngineSE = {
        combatants: [actor, opponentSE]
      };
      const resSE = broadcastBattleEvent(mockEngineSE, 'on_enter_field', { attacker: actor });
      const badgesSE = resSE.flatMap(r => r.badges || []);
      expect(badgesSE).not.toContain('🧬 ANTI-CUSTOM sensed water!');

      // Test 2: Opponent has Water Gun (custom type check active)
      const mockEngineWater = {
        combatants: [actor, opponentCustomType]
      };
      const resWater = broadcastBattleEvent(mockEngineWater, 'on_enter_field', { attacker: actor });
      const badgesWater = resWater.flatMap(r => r.badges || []);
      expect(badgesWater).toContain('🧬 ANTI-CUSTOM sensed water!');
    });
  });
});
