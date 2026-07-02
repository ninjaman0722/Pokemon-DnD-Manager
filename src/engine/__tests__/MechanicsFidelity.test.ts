import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { broadcastBattleEvent } from '../rules/RuleEvaluator';

describe('VTT Pokémon RPG Mechanics Fidelity Integration Tests', () => {

  const createMockPokemon = (id: string, side: 'player' | 'opponent', abilityId: string = 'none', extra = {}): any => ({
    id,
    name: id.toUpperCase(),
    side,
    level: 50,
    types: ['normal'],
    ability_id: abilityId,
    current_hp: 100,
    max_hp: 100,
    base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
    stat_stages: { attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
    status_conditions: [] as any[],
    moves_details: {
      'Leer': {
        name: 'Leer',
        type: 'normal',
        category: 'status',
        power: 0,
        base_power: 0,
        accuracy: 100,
        target: { name: 'selected-pokemon' },
        stat_changes: [{ stat: { name: 'defense' }, change: -1 }],
        meta: { stat_chance: 100 }
      },
      'Tickle': {
        name: 'Tickle',
        type: 'normal',
        category: 'status',
        power: 0,
        base_power: 0,
        accuracy: 100,
        target: { name: 'selected-pokemon' },
        stat_changes: [
          { stat: { name: 'attack' }, change: -1 },
          { stat: { name: 'defense' }, change: -1 }
        ],
        meta: { stat_chance: 100 }
      },
      'Superpower': {
        name: 'Superpower',
        type: 'fighting',
        category: 'physical',
        power: 120,
        base_power: 120,
        accuracy: 100,
        target: { name: 'user' },
        stat_changes: [
          { stat: { name: 'attack' }, change: -1 },
          { stat: { name: 'defense' }, change: -1 }
        ],
        meta: { stat_chance: 100 }
      },
      'Slash': {
        name: 'Slash',
        type: 'normal',
        category: 'physical',
        power: 70,
        base_power: 70,
        accuracy: 100
      }
    },
    ...extra
  });

  describe('1. Contrary & Simple Compounding', () => {
    it('should compound Contrary and Simple sequentially', () => {
      const target = createMockPokemon('target', 'opponent');
      target.custom_ability = {
        triggers: [
          { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'multiply_stat_stages', parameters: { target: 'self', multiplier: -1 } }] },
          { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'multiply_stat_stages', parameters: { target: 'self', multiplier: 2 } }] }
        ]
      };

      const attacker = createMockPokemon('attacker', 'player');
      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Leer', targetIds: ['target'] }
        },
        active_pokemon_ids: ['attacker', 'target']
      };

      const res = resolveTurn([attacker, target], [attacker, target], session, {});
      const updatedTarget = res.updatedCombatants?.find(c => c.id === 'target') || target;
      
      // Leer drops Defense by 1 stage.
      // -1 -> inverted by Contrary to +1 -> doubled by Simple to +2.
      expect(updatedTarget.stat_stages.defense).toBe(2);
    });
  });

  describe('2. Mold Breaker Bypass', () => {
    it('should ignore target Contrary and Simple if attacker has Mold Breaker and action is opponent-caused', () => {
      const target = createMockPokemon('target', 'opponent');
      target.custom_ability = {
        triggers: [
          { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'multiply_stat_stages', parameters: { target: 'self', multiplier: -1 } }] }
        ]
      };

      const attacker = createMockPokemon('attacker', 'player');
      attacker.custom_ability = {
        triggers: [
          { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'bypass_abilities', parameters: { target: 'self' } }] }
        ]
      };

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Leer', targetIds: ['target'] }
        },
        active_pokemon_ids: ['attacker', 'target']
      };

      const res = resolveTurn([attacker, target], [attacker, target], session, {});
      const updatedTarget = res.updatedCombatants?.find(c => c.id === 'target') || target;
      
      // Contrary is bypassed: defense should fall by normal -1 instead of rising
      expect(updatedTarget.stat_stages.defense).toBe(-1);
    });

    it('should NOT ignore target Contrary and Simple if stat changes are self-inflicted', () => {
      const target = createMockPokemon('target', 'opponent');
      target.custom_ability = {
        triggers: [
          { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'multiply_stat_stages', parameters: { target: 'self', multiplier: -1 } }] }
        ]
      };

      // Target uses Close Combat (or a move that drops its own stats)
      // For simplicity, we can evaluate a self-inflicted drop.
      // Let's configure a mock move with self-drop triggers.
      const attacker = createMockPokemon('attacker', 'player');
      attacker.custom_ability = {
        triggers: [
          { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'bypass_abilities', parameters: { target: 'self' } }] }
        ]
      };

      const session = {
        queued_actions: {
          'target': { pokemonId: 'target', type: 'FIGHT' as const, moveName: 'Superpower', targetIds: ['attacker'] } // Superpower lowers user's Attack/Defense
        },
        active_pokemon_ids: ['attacker', 'target']
      };

      const res = resolveTurn([attacker, target], [attacker, target], session, {});
      const updatedTarget = res.updatedCombatants?.find(c => c.id === 'target') || target;

      // User's self-inflicted drop should still be inverted to +1 despite attacker's Mold Breaker
      expect(updatedTarget.stat_stages.attack).toBe(1);
    });

    it('should bypass Eiscue Ice Face hit negation if attacker has Mold Breaker', () => {
      const target = createMockPokemon('target', 'opponent', 'none', { species_id: 'eiscue' });
      target.custom_ability = {
        triggers: [
          { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'ice_face_active', parameters: { target: 'self' } }] }
        ]
      };

      const attacker = createMockPokemon('attacker', 'player');
      attacker.custom_ability = {
        triggers: [
          { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'bypass_abilities', parameters: { target: 'self' } }] }
        ]
      };

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['target'] }
        },
        active_pokemon_ids: ['attacker', 'target']
      };

      const res = resolveTurn([attacker, target], [attacker, target], session, {});
      const updatedTarget = res.updatedCombatants?.find(c => c.id === 'target') || target;
      
      // Target should take normal physical damage, and form should NOT change to eiscue-noice
      expect(res.hpUpdates['target']).toBeLessThan(target.max_hp);
      expect(updatedTarget.species_id).toBe('eiscue'); // Not changed to eiscue-noice
    });
  });

  describe('3. Defiant & Competitive Timing', () => {
    it('should trigger Defiant/Competitive exactly once after a multi-stat drop', () => {
      const target = createMockPokemon('target', 'opponent');
      target.custom_ability = {
        triggers: [
          { event: { id: 'on_stat_drop', parameters: {} }, conditions: [], actions: [{ id: 'modify_stat', parameters: { target: 'self', stat: 'Attack', stages: 2 } }] }
        ]
      };

      const attacker = createMockPokemon('attacker', 'player');
      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Tickle', targetIds: ['target'] } // Lowers Atk & Def by 1
        },
        active_pokemon_ids: ['attacker', 'target']
      };

      const res = resolveTurn([attacker, target], [attacker, target], session, {});
      const updatedTarget = res.updatedCombatants?.find(c => c.id === 'target') || target;
      
      // Tickle lowers Attack by 1, then Defiant raises Attack by 2 -> Net Attack stage should be +1 (+2 - 1)
      // Defense stage should still be -1 (as it is not boosted by Defiant)
      expect(updatedTarget.stat_stages.attack).toBe(1);
      expect(updatedTarget.stat_stages.defense).toBe(-1);
    });
  });

  describe('4. Cramorant Gulp Missile Faint Queuing & De-hardcoded Defense Drop', () => {
    it('should queue the attacker to pendingFaints if fainted by Gulp Missile spit-back', () => {
      const target = createMockPokemon('cramorant', 'opponent', 'none', { species_id: 'cramorant-gulping' });
      target.custom_ability = {
        triggers: [
          { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'gulp_missile_active', parameters: { target: 'self' } }] }
        ]
      };

      const attacker = createMockPokemon('attacker', 'player', 'none', { current_hp: 10, max_hp: 100 });
      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['cramorant'] }
        },
        active_pokemon_ids: ['attacker', 'cramorant']
      };

      const res = resolveTurn([attacker, target], [attacker, target], session, {});
      
      expect(res.hpUpdates['attacker']).toBe(0);
      expect(res.logs.some(l => l.includes("fainted from Gulp Missile spit-back"))).toBe(true);
    });

    it('should respect target Contrary and Clear Body properties on Gulp Missile Defense drop', () => {
      const target = createMockPokemon('cramorant', 'opponent', 'none', { species_id: 'cramorant-gulping' });
      target.custom_ability = {
        triggers: [
          { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'gulp_missile_active', parameters: { target: 'self' } }] }
        ]
      };

      const attacker = createMockPokemon('attacker', 'player');
      attacker.custom_ability = {
        triggers: [
          { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'multiply_stat_stages', parameters: { target: 'self', multiplier: -1 } }] }
        ]
      };

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['cramorant'] }
        },
        active_pokemon_ids: ['attacker', 'cramorant']
      };

      const res = resolveTurn([attacker, target], [attacker, target], session, {});
      const updatedAttacker = res.updatedCombatants?.find(c => c.id === 'attacker') || attacker;
      
      // Cramorant spit-back lowers Defense by 1 -> Inverted to +1 by Contrary
      expect(updatedAttacker.stat_stages.defense).toBe(1);
    });

    it('should ignore Gulp Missile spit-back entirely if attacker has Mold Breaker', () => {
      const target = createMockPokemon('cramorant', 'opponent', 'none', { species_id: 'cramorant-gulping' });
      target.custom_ability = {
        triggers: [
          { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'gulp_missile_active', parameters: { target: 'self' } }] }
        ]
      };

      const attacker = createMockPokemon('attacker', 'player');
      attacker.custom_ability = {
        triggers: [
          { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'bypass_abilities', parameters: { target: 'self' } }] }
        ]
      };

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['cramorant'] }
        },
        active_pokemon_ids: ['attacker', 'cramorant']
      };

      const res = resolveTurn([attacker, target], [attacker, target], session, {});
      const updatedAttacker = res.updatedCombatants?.find(c => c.id === 'attacker') || attacker;
      const updatedTarget = res.updatedCombatants?.find(c => c.id === 'cramorant') || target;
      
      // Attacker should take NO spit-back damage and Defense should not drop
      expect(updatedAttacker.current_hp).toBe(100);
      expect(updatedAttacker.stat_stages.defense).toBe(0);
      expect(updatedTarget.species_id).toBe('cramorant-gulping'); // Form remains unchanged because Gulp Missile was ignored!
    });
  });

  describe('5. Eiscue Ice Face Stat Swapping', () => {
    it('should swap stats on Ice Face break and restore them in Snow weather', () => {
      const target = createMockPokemon('eiscue', 'opponent', 'none', {
        species_id: 'eiscue',
        base_stats: { hp: 75, attack: 80, defense: 110, 'special-attack': 65, 'special-defense': 90, speed: 50 }
      });
      target.custom_ability = {
        triggers: [
          { event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'ice_face_active', parameters: { target: 'self' } }] }
        ]
      };

      const attacker = createMockPokemon('attacker', 'player');
      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['eiscue'] }
        },
        active_pokemon_ids: ['attacker', 'eiscue']
      };

      // 1. Break Ice Face Form
      const res = resolveTurn([attacker, target], [attacker, target], session, {});
      const updatedTarget = res.updatedCombatants?.find(c => c.id === 'eiscue') || target;
      expect(updatedTarget.species_id).toBe('eiscue-noice');
      // Verify high speed base stat configuration (130 Speed, 70 Defense)
      expect(updatedTarget.base_stats.speed).toBe(130);
      expect(updatedTarget.base_stats.defense).toBe(70);

      // 2. Summon Hail/Snow Weather to Restore Mask
      const weatherSession = {
        queued_actions: {},
        active_pokemon_ids: ['eiscue'],
        field_effects: { weather: 'Hail' }
      };
      const resWeather = resolveTurn([updatedTarget], [updatedTarget], weatherSession, {});
      const restoredTarget = resWeather.updatedCombatants?.find(c => c.id === 'eiscue') || updatedTarget;
      expect(restoredTarget.species_id).toBe('eiscue');
      expect(restoredTarget.base_stats.speed).toBe(50);
      expect(restoredTarget.base_stats.defense).toBe(110);
    });
  });

  describe('6. White Herb Timing', () => {
    it('should restore all lowered stats at the end of resolution with White Herb', () => {
      const target = createMockPokemon('target', 'opponent');
      target.held_item_id = 'white-herb';
      
      // Simulate Leer used on target
      const attacker = createMockPokemon('attacker', 'player');
      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Leer', targetIds: ['target'] }
        },
        active_pokemon_ids: ['attacker', 'target']
      };

      const res = resolveTurn([attacker, target], [attacker, target], session, {});
      const updatedTarget = res.updatedCombatants?.find(c => c.id === 'target') || target;
      
      expect(updatedTarget.stat_stages.defense).toBe(0); // Lowered by Leer, then restored by White Herb
      expect(updatedTarget.held_item_consumed).toBe(true);
      expect(res.logs.some(l => l.includes("White Herb restored"))).toBe(true);
    });

    it('should NOT consume White Herb on start of turn if stats were already lowered previously', () => {
      const target = createMockPokemon('target', 'opponent');
      target.held_item_id = 'white-herb';
      target.stat_stages = { attack: -1, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 };

      // Simulate a turn ending/starting with no active drop occurring
      const session = {
        queued_actions: {},
        active_pokemon_ids: ['target']
      };

      const res = resolveTurn([target], [target], session, {});
      const updatedTarget = res.updatedCombatants?.find(c => c.id === 'target') || target;
      
      // Stats should not be restored and White Herb should not be consumed because no drop occurred during the turn resolution
      expect(updatedTarget.stat_stages.attack).toBe(-1);
      expect(updatedTarget.held_item_consumed).toBeFalsy();
    });
  });

  describe('7. Anger Shell Limit Enforcements', () => {
    it('should trigger Anger Shell only once per battle', () => {
      const target = createMockPokemon('target', 'opponent', 'none', { current_hp: 100, max_hp: 100 });
      target.custom_ability = {
        triggers: [
          {
            event: { id: 'on_hp_drops_below', parameters: { threshold: 50 } },
            conditions: [],
            actions: [
              { id: 'modify_stat', parameters: { target: 'self', stat: 'Attack', stages: 1 } },
              { id: 'display_badge', parameters: { text: "Anger Shell Triggered!" } }
            ]
          }
        ]
      };
      // Enable anger shell
      target.ability_id = 'anger-shell';

      // 1. Initial drop below 50%
      target.current_hp = 40;
      const engine = { combatants: [target] };
      const res1 = broadcastBattleEvent(engine, 'on_hp_drops_below', {
        attacker: target,
        target: target,
        damage_taken: 60,
        isTargetOfMoveDamage: true
      });
      
      expect(res1[0].statModifications.some(m => m.stat === 'attack' && m.stages === 1)).toBe(true);
      expect(target.anger_shell_triggered).toBe(true);

      // Reset stages for test tracking
      target.stat_stages.attack = 0;

      // 2. Heal back up and drop again
      target.current_hp = 90;
      target.current_hp = 40;
      const res2 = broadcastBattleEvent(engine, 'on_hp_drops_below', {
        attacker: target,
        target: target,
        damage_taken: 50,
        isTargetOfMoveDamage: true
      });
      
      // Anger shell should not trigger again
      expect(res2.length).toBe(0);
    });
  });

});
