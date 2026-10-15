import { describe, it, expect } from 'vitest';
import { isImmuneToStatus } from '../immunity';
import { getPassiveStatMultiplier, getDamageModifiers } from '../damageModifiers';
import { resolveTurn } from '../TurnResolver';
import { broadcastBattleEvent, runRules } from '../rules/RuleEvaluator';
import * as TurnShared from '../turn/TurnShared';
import * as TurnImmobilization from '../turn/TurnImmobilization';

// Every damage-step multiplier of one hit multiplied together (getDamageModifiers per PS step)
const getPassiveDamageMultiplier = (a: any, d: any, m: any, s: any, t = 1, c = false) =>
  (['base_power', 'attack', 'defense', 'damage'] as const).flatMap(step => getDamageModifiers(a, d, m, s, step, t, c)).reduce((x, y) => x * y, 1);


describe('Homebrew Dynamic Property Integration Tests', () => {

  // Helper mock template
  const createMockPokemon = (id: string, side: 'player' | 'opponent', extra = {}): any => ({
    id,
    name: id.toUpperCase(),
    side,
    level: 50,
    types: ['normal'],
    ability_id: 'custom-homebrew',
    current_hp: 100,
    max_hp: 100,
    base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
    stat_stages: { attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
    status_conditions: [] as any[],
    moves_details: {
      'Thunderbolt': { 
        name: 'Thunderbolt', 
        type: 'electric', 
        category: 'special', 
        base_power: 90, 
        accuracy: 100,
        meta: { ailment: { name: 'paralysis' } }
      },
      'Water Pulse': { name: 'Water Pulse', type: 'water', category: 'special', base_power: 60, accuracy: 100 },
      'Flamethrower': { name: 'Flamethrower', type: 'fire', category: 'special', base_power: 90, accuracy: 100 },
      'Slash': { name: 'Slash', type: 'normal', category: 'physical', base_power: 70, accuracy: 100 },
      'Self-Destruct': { name: 'Self-Destruct', type: 'normal', category: 'physical', base_power: 200, accuracy: 100 }
    },
    custom_ability: {},
    ...extra
  });

  const getPassiveTrigger = (property: string) => ({
    event: { id: 'passive', parameters: {} },
    conditions: [],
    actions: [{ id: property, parameters: { target: 'self' } }]
  });

  describe('1. Status Immunities Property', () => {
    it('isImmuneToStatus resolves correctly for custom status_immunities', () => {
      const poke = createMockPokemon('test', 'player');
      poke.custom_ability = { 
        triggers: [
          getPassiveTrigger('status_immunity_asleep'),
          getPassiveTrigger('status_immunity_paralyzed')
        ] 
      };
      
      expect(isImmuneToStatus(poke, 'asleep')).toBe(true);
      expect(isImmuneToStatus(poke, 'sleep')).toBe(true);
      expect(isImmuneToStatus(poke, 'paralyzed')).toBe(true);
      expect(isImmuneToStatus(poke, 'burned')).toBe(false);
    });

    it('should cure status at turn start based on dynamic status_immunities', () => {
      const poke = createMockPokemon('test', 'player');
      poke.status_conditions = [{ type: 'Asleep', turns_active: 0 }];
      poke.custom_ability = { 
        name: 'Sleep Block',
        triggers: [getPassiveTrigger('status_immunity_asleep')]
      };

      const session = { queued_actions: {}, active_pokemon_ids: ['test'] };
      const res = resolveTurn([poke], [poke], session, {});

      expect(res.statusUpdates['test']).toEqual([]);
      expect(res.logs.some(l => l.toLowerCase().includes("sleep block cured its status"))).toBe(true);
    });
  });

  describe('2. Weather Suppression Property', () => {
    it('should suppress weather effects if suppresses_weather is true', () => {
      const poke = createMockPokemon('suppressor', 'player');
      poke.custom_ability = { 
        name: 'Weather Eraser',
        triggers: [getPassiveTrigger('suppress_weather')]
      };

      const session = { 
        queued_actions: {}, 
        active_pokemon_ids: ['suppressor'],
        field_effects: { weather: 'Sandstorm' }
      };
      
      const res = resolveTurn([poke], [poke], session, {});
      expect(res.logs.some(l => l.includes("buffeted by the sandstorm"))).toBe(false);
    });
  });

  describe('3. Accuracy & Weather Evasion Properties', () => {
    // PS hitStepAccuracy: modify(50, 1.5) = 75
    it('should boost accuracy in the resolver hit roll with a passive multiply_stat accuracy', () => {
      const actor = createMockPokemon('actor', 'player');
      actor.custom_ability = { triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'multiply_stat', parameters: { stat: 'accuracy', multiplier: 1.5 } }] }] };
      actor.moves_details['Slash'].accuracy = 50;

      const target = createMockPokemon('target', 'opponent');
      const queuedActions = {
        'actor': { pokemonId: 'actor', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['target'] }
      };

      const { rolls } = resolveTurn([actor, target], [actor, target], { queued_actions: queuedActions, active_pokemon_ids: ['actor', 'target'] }, {});

      const accEvent = rolls.find(r => r.key === 'willHit_actor_with_Slash_on_target');
      expect(accEvent?.chance).toBe(75);
    });

    it('should drop accuracy in the resolver hit roll with a weather-gated passive multiply_stat evasion', () => {
      const actor = createMockPokemon('actor', 'player');
      const target = createMockPokemon('target', 'opponent');
      target.custom_ability = { triggers: [{ event: { id: 'passive' }, conditions: [{ id: 'check_weather', parameters: { operator: 'Equal To', weather_value: 'Sandstorm' } }], actions: [{ id: 'multiply_stat', parameters: { stat: 'evasion', multiplier: 2 } }] }] };

      const queuedActions = {
        'actor': { pokemonId: 'actor', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['target'] }
      };
      const session = { 
        active_pokemon_ids: ['actor', 'target'],
        field_effects: { weather: 'Sandstorm' }
      };

      const { rolls } = resolveTurn([actor, target], [actor, target], { ...session, queued_actions: queuedActions }, {});

      const accEvent = rolls.find(r => r.key === 'willHit_actor_with_Slash_on_target');
      expect(accEvent?.chance).toBe(50);
    });

    it('should adjust accuracy in the resolver hit roll when accuracy or evasion stages are modified', () => {
      const actor = createMockPokemon('actor', 'player');
      actor.stat_stages = { accuracy: -1 } as any; // -1 stage = 75% accuracy
      actor.moves_details['Slash'].accuracy = 100; // 100 * 0.75 = 75%

      const target = createMockPokemon('target', 'opponent');
      const queuedActions = {
        'actor': { pokemonId: 'actor', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['target'] }
      };

      const { rolls } = resolveTurn([actor, target], [actor, target], { queued_actions: queuedActions, active_pokemon_ids: ['actor', 'target'] }, {});

      const accEvent = rolls.find(r => r.key === 'willHit_actor_with_Slash_on_target');
      expect(accEvent?.chance).toBe(75);
    });
  });

  describe('4. Critical Hit Immunity Property', () => {
    it('should block critical hit rolls when critical_immunity is true', () => {
      const actor = createMockPokemon('actor', 'player');
      const target = createMockPokemon('target', 'opponent');
      target.custom_ability = { 
        name: 'Iron Wall',
        triggers: [getPassiveTrigger('critical_immunity')]
      };

      const queuedActions = {
        'actor': { pokemonId: 'actor', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['target'] }
      };

      const { rolls } = resolveTurn([actor, target], [actor, target], { queued_actions: queuedActions, active_pokemon_ids: ['actor', 'target'] }, {});

      // No critical hit roll is asked against a crit-immune target (and it would be asked otherwise)
      expect(rolls.some(r => r.key.startsWith('isCrit_'))).toBe(false);
      const plain = createMockPokemon('target', 'opponent');
      const control = resolveTurn([actor, plain], [actor, plain], { queued_actions: queuedActions, active_pokemon_ids: ['actor', 'target'] }, {});
      // PS data/moves.ts slash "critRatio: 2" -> sim/battle-actions.ts getDamage critMult[2] = 8 -> 12.5%
      expect(control.rolls.find(r => r.key === 'isCrit_actor_with_Slash_on_target')?.label).toContain('(12.5%)');
    });
  });

  describe('5. Type Absorption Properties', () => {
    it('should absorb Electric moves and heal if electric is in heal_on_type', () => {
      const actor = createMockPokemon('actor', 'player');
      const target = createMockPokemon('target', 'opponent');
      target.current_hp = 50;
      target.custom_ability = { 
        name: 'Electro Drain',
        triggers: [
          {
            event: { id: 'passive', parameters: {} },
            conditions: [],
            actions: [
              {
                id: 'absorb_damage',
                parameters: {
                  target: 'self',
                  type: 'Electric',
                  effect: 'Heal 25%'
                }
              }
            ]
          }
        ]
      };

      const session = {
        queued_actions: {
          'actor': { pokemonId: 'actor', type: 'FIGHT' as const, moveName: 'Thunderbolt', targetIds: ['target'] }
        },
        active_pokemon_ids: ['actor', 'target']
      };

      const res = resolveTurn([target, actor], [target, actor], session, {});
      expect(res.hpUpdates['target']).toBe(75); // 50 + 25
      expect(res.logs.some(l => l.toLowerCase().includes("electro drain absorbed the move"))).toBe(true);
    });

    it('should absorb Fire moves and power up user when fire matches power_up_on_type', () => {
      const actor = createMockPokemon('actor', 'player');
      const target = createMockPokemon('target', 'opponent');
      target.custom_ability = { 
        name: 'Pyro Boost',
        triggers: [
          {
            event: { id: 'passive', parameters: {} },
            conditions: [],
            actions: [
              {
                id: 'absorb_damage',
                parameters: {
                  target: 'self',
                  type: 'Fire',
                  effect: 'Power Up Offense'
                }
              }
            ]
          }
        ]
      };

      const session = {
        queued_actions: {
          'actor': { pokemonId: 'actor', type: 'FIGHT' as const, moveName: 'Flamethrower', targetIds: ['target'] }
        },
        active_pokemon_ids: ['actor', 'target']
      };

      const res = resolveTurn([target, actor], [target, actor], session, {});
      expect(res.logs.some(l => l.toLowerCase().includes("pyro boost absorbed the move"))).toBe(true);
    });
  });

  describe('6. Sturdy Survival Property', () => {
    it('should survive a single lethal hit at 1 HP when sturdy_survival is true', () => {
      const actor = createMockPokemon('actor', 'player');
      const target = createMockPokemon('target', 'opponent');
      target.current_hp = 2;
      target.max_hp = 2;
      target.custom_ability = { 
        name: 'Dynamic Sturdy',
        triggers: [getPassiveTrigger('survive_fatal_hit')]
      };

      const session = {
        queued_actions: {
          'actor': { pokemonId: 'actor', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['target'] }
        },
        active_pokemon_ids: ['actor', 'target']
      };

      const overrides = {
        'willHit_actor_with_Slash_on_target': true,
        'isCrit_actor_with_Slash_on_target': false
      };
      
      const res = resolveTurn([target, actor], [target, actor], session, overrides);

      expect(res.hpUpdates['target']).toBe(1);
      expect(res.logs.some(l => l.toLowerCase().includes("hung on with dynamic sturdy"))).toBe(true);
    });
  });

  describe('7. Color Change Property', () => {
    it('should shift type to match damage taken if color_change_on_hit is true', () => {
      const actor = createMockPokemon('actor', 'player');
      const target = createMockPokemon('target', 'opponent');
      target.custom_ability = { name: 'Adaptability', triggers: [getPassiveTrigger('color_change_on_hit')] };

      const session = {
        queued_actions: {
          'actor': { pokemonId: 'actor', type: 'FIGHT' as const, moveName: 'Thunderbolt', targetIds: ['target'] }
        },
        active_pokemon_ids: ['actor', 'target']
      };

      const res = resolveTurn([target, actor], [target, actor], session, {});
      expect(res.logs.some(l => l.toLowerCase().includes("adaptability changed its type to electric"))).toBe(true);
    });
  });

  describe('8. Contact Recoil Property', () => {
    it('should inflict contact recoil when contact_recoil_percent is configured', () => {
      const actor = createMockPokemon('actor', 'player');
      const target = createMockPokemon('target', 'opponent');
      target.custom_ability = { name: 'Spiky Carapace', triggers: [{ event: { id: 'passive', parameters: {} }, conditions: [], actions: [{ id: 'contact_recoil', parameters: { percent: 25 } }] }] };

      const session = {
        queued_actions: {
          'actor': { pokemonId: 'actor', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['target'] }
        },
        active_pokemon_ids: ['actor', 'target']
      };

      const res = resolveTurn([target, actor], [target, actor], session, {});
      expect(res.hpUpdates['actor']).toBe(75);
      expect(res.logs.some(l => l.toLowerCase().includes("spiky carapace recoil"))).toBe(true);
    });
  });

  describe('9. Secondary Effect Shielding Property', () => {
    it('should block secondary status applications when shield_dust_effect is true', () => {
      const actor = createMockPokemon('actor', 'player');
      const target = createMockPokemon('target', 'opponent');
      target.custom_ability = { 
        name: 'Pollen Shield',
        triggers: [getPassiveTrigger('shield_dust_effect')]
      };

      const session = {
        queued_actions: {
          'actor': { pokemonId: 'actor', type: 'FIGHT' as const, moveName: 'Thunderbolt', targetIds: ['target'] }
        },
        active_pokemon_ids: ['actor', 'target']
      };

      const overrides = {
        'willApplyEffect_actor_Thunderbolt_on_target': true
      };

      const res = resolveTurn([target, actor], [target, actor], session, overrides);
      expect(res.logs.some(l => l.toLowerCase().includes("pollen shield blocked the secondary effect"))).toBe(true);
    });
  });

  describe('10. Stat Drop & Intimidate Interceptions', () => {
    it('should block Attack reduction when stat_drop_immunity is true', () => {
      const target = createMockPokemon('target', 'opponent');
      target.custom_ability = { 
        name: 'Unbreakable',
        triggers: [getPassiveTrigger('stat_drop_immunity_all')]
      };
      
      const intimidator = createMockPokemon('intimidator', 'player');
      intimidator.custom_ability = { triggers: [
        {
          event: { id: 'on_enter_field', parameters: {} },
          conditions: [],
          actions: [
            { id: 'modify_stat', parameters: { target: 'all_enemies', stat: 'Attack', stages: -1, source: 'intimidate' } }
          ]
        }
      ]};

      const engine = {
        combatants: [intimidator, target]
      };

      broadcastBattleEvent(engine, 'on_enter_field', { attacker: intimidator });

      expect(target.stat_stages.attack).toBe(0);
    });

    it('should boost Attack instead of dropping when Intimidate triggers and intimidate_boost: attack is active', () => {
      const target = createMockPokemon('target', 'opponent');
      target.custom_ability = { 
        name: 'Alpha Presence',
        triggers: [getPassiveTrigger('intimidate_boost_attack')]
      };
      
      const intimidator = createMockPokemon('intimidator', 'player');
      intimidator.custom_ability = { triggers: [
        {
          event: { id: 'on_enter_field', parameters: {} },
          conditions: [],
          actions: [
            { id: 'modify_stat', parameters: { target: 'all_enemies', stat: 'Attack', stages: -1, source: 'intimidate' } }
          ]
        }
      ]};

      const engine = {
        combatants: [intimidator, target]
      };

      broadcastBattleEvent(engine, 'on_enter_field', { attacker: intimidator });

      expect(target.stat_stages.attack).toBe(1);
    });
  });

  describe('11. Explosion & Dampening', () => {
    it('should suppress explosions when damp_explosion_block is true', () => {
      const actor = createMockPokemon('bomber', 'player');
      const target = createMockPokemon('dampener', 'opponent');
      target.custom_ability = { 
        name: 'Water Curtain',
        triggers: [getPassiveTrigger('damp_explosion_block')]
      };

      const session = {
        queued_actions: {
          'bomber': { pokemonId: 'bomber', type: 'FIGHT' as const, moveName: 'Self-Destruct', targetIds: ['dampener'] }
        },
        active_pokemon_ids: ['bomber', 'dampener']
      };

      const res = resolveTurn([actor, target], [actor, target], session, {});
      expect(res.logs.some(l => l.toLowerCase().includes("water curtain prevented the explosion"))).toBe(true);
    });
  });

  describe('12. Ground / Levitation Immunity', () => {
    it('should suppress terrain ticks if levitate_ground_immune is true', () => {
      const poke = createMockPokemon('floater', 'player');
      poke.current_hp = 50;
      poke.custom_ability = { 
        triggers: [getPassiveTrigger('levitate_ground_immune')]
      };

      const session = {
        queued_actions: {},
        active_pokemon_ids: ['floater'],
        field_effects: { terrain: 'Grassy' }
      };

      const res = resolveTurn([poke], [poke], session, {});
      expect(res.logs.some(l => l.includes("Grassy Terrain healed"))).toBe(false);
    });
  });

  describe('13. Newly Automated Complex Abilities', () => {

    it('should evaluate Comatose status immunity and sleep treatment', () => {
      const poke = createMockPokemon('comatose_poke', 'player');
      const checkSleepRule = {
        event: { id: 'on_turn_start', parameters: {} },
        conditions: [{ id: 'check_status', parameters: { target: 'self', operator: 'Specific Status', status_value: 'sleep' } }],
        actions: [{ id: 'display_badge', parameters: { text: 'Evaluated As Asleep' } }]
      };
      poke.custom_ability = {
        triggers: [
          getPassiveTrigger('comatose_status_treatment'),
          checkSleepRule
        ]
      };
      
      // Should be immune to non-volatile statuses
      expect(isImmuneToStatus(poke, 'poison', { session: {} })).toBe(true);
      expect(isImmuneToStatus(poke, 'burn', { session: {} })).toBe(true);
      expect(isImmuneToStatus(poke, 'sleep', { session: {} })).toBe(true);
      
      const res = resolveTurn([poke], [poke], { queued_actions: {}, active_pokemon_ids: ['comatose_poke'] }, {});
      expect(res.logs.some(l => l.includes('Evaluated As Asleep'))).toBe(true);
    });

    it('should alternate Truant turns skipping every second turn', () => {
      const truantPoke = createMockPokemon('truant_poke', 'player');
      truantPoke.custom_ability = {
        triggers: [getPassiveTrigger('skip_every_other_turn')]
      };
      truantPoke.moves_details['Slash'] = { name: 'Slash', type: 'normal', category: 'physical', base_power: 70, accuracy: 100 };
      
      const session = {
        queued_actions: {
          'truant_poke': { pokemonId: 'truant_poke', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['truant_poke'] }
        },
        active_pokemon_ids: ['truant_poke']
      };

      // Turn 1: Should proceed, setting truant_turn = true
      const res1 = resolveTurn([truantPoke], [truantPoke], JSON.parse(JSON.stringify(session)), {});
      const updatedPoke1 = res1.updatedCombatants!.find((c: any) => c.id === 'truant_poke');
      expect(updatedPoke1.truant_turn).toBe(true);

      // Turn 2: Should loaf, skipping turn and resetting truant_turn = false
      const res2 = resolveTurn([updatedPoke1], [updatedPoke1], JSON.parse(JSON.stringify(session)), {});
      const updatedPoke2 = res2.updatedCombatants!.find((c: any) => c.id === 'truant_poke');
      expect(res2.logs.some(l => l.includes('loafing around'))).toBe(true);
      expect(updatedPoke2.truant_turn).toBe(false);
    });

    it('should apply Slow Start halving and end after 5 turns', () => {
      const slowPoke = createMockPokemon('slow_poke', 'player');
      slowPoke.custom_ability = {
        triggers: [
          {
            event: { id: 'passive', parameters: {} },
            conditions: [
              {
                id: 'check_turns_on_field',
                parameters: {
                  target: 'self',
                  operator: 'Less Than',
                  turns: 5
                }
              }
            ],
            actions: [
              {
                id: 'multiply_stat',
                parameters: {
                  stat: 'attack',
                  multiplier: 0.5
                }
              },
              {
                id: 'multiply_stat',
                parameters: {
                  stat: 'speed',
                  multiplier: 0.5
                }
              }
            ]
          }
        ],
        custom_logs: {
          slow_start_end: "[name] finally got its act together!"
        }
      };
      
      const session = {
        queued_actions: {},
        active_pokemon_ids: ['slow_poke'],
        field_effects: { weather: 'Clear' }
      };

      // Under 5 turns, Attack and Speed should be halved (base is 100)
      slowPoke.turns_on_field = 0;
      expect(getPassiveStatMultiplier(slowPoke, session, 'attack')).toBe(0.5);
      expect(getPassiveStatMultiplier(slowPoke, session, 'speed')).toBe(0.5);

      // Resolve turn cleanup to increment turns
      const s = JSON.parse(JSON.stringify(session));
      const res = resolveTurn([slowPoke], [slowPoke], s, {});
      const updatedPoke1 = res.updatedCombatants!.find((c: any) => c.id === 'slow_poke');
      expect(updatedPoke1.turns_on_field).toBe(1);

      // Advance turns to 5
      updatedPoke1.turns_on_field = 4;
      const res5 = resolveTurn([updatedPoke1], [updatedPoke1], s, {});
      const updatedPoke5 = res5.updatedCombatants!.find((c: any) => c.id === 'slow_poke');
      expect(updatedPoke5.turns_on_field).toBe(5);
      expect(res5.logs.some(l => l.includes('got its act together'))).toBe(true);
      expect(getPassiveStatMultiplier(updatedPoke5, session, 'attack')).toBe(1);
    });

    it('Perish Body contact check and Perish Song tick down', () => {
      const actor = createMockPokemon('actor', 'player');
      const target = createMockPokemon('target', 'opponent');
      target.custom_ability = {
        triggers: [getPassiveTrigger('perish_body_contact_trigger')]
      };

      const session = {
        queued_actions: {
          'actor': { pokemonId: 'actor', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['target'] }
        },
        active_pokemon_ids: ['actor', 'target']
      };

      const overrides = {
        'willHit_actor_with_Slash_on_target': true,
        'isCrit_actor_with_Slash_on_target': false
      };
      const res = resolveTurn([actor, target], [actor, target], session, overrides);
      const updatedActor = res.updatedCombatants!.find((c: any) => c.id === 'actor');
      const updatedTarget = res.updatedCombatants!.find((c: any) => c.id === 'target');
      expect(updatedActor.status_conditions.some((s: any) => s.type === 'Perish Song')).toBe(true);
      expect(updatedTarget.status_conditions.some((s: any) => s.type === 'Perish Song')).toBe(true);

      // Perish Song count ticks down (PS perishsong.condition duration 4: the last tick faints)
      updatedActor.status_conditions = [{ type: 'Perish Song', turns_left: 1 }];
      const resDeath = resolveTurn([updatedActor], [updatedActor], { queued_actions: {}, active_pokemon_ids: ['actor'] }, {});
      const deadActor = resDeath.updatedCombatants!.find((c: any) => c.id === 'actor');
      expect(deadActor.current_hp).toBe(0);
      expect(resDeath.logs.some(l => l.includes('fainted'))).toBe(true);
    });

    it('Illusion Disguise entry and damage break', () => {
      const zoroark = createMockPokemon('zoroark', 'player');
      zoroark.custom_ability = {
        triggers: [getPassiveTrigger('illusion_on_entry')]
      };
      
      const ally = createMockPokemon('ally', 'player');
      ally.sprite_url = 'ally_sprite.png';

      // Entry phase
      const activeStates = [zoroark, ally];
      TurnShared.handleEntryFieldResolution(zoroark, activeStates, { field_effects: {} }, {}, {}, {}, []);
      expect(zoroark.illusion_active).toBe(true);
      expect(zoroark.sprite_url).toBe('ally_sprite.png');

      // Break on damage
      const session = {
        queued_actions: {
          'ally': { pokemonId: 'ally', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['zoroark'] }
        },
        active_pokemon_ids: ['zoroark', 'ally']
      };
      const overrides = {
        'willHit_ally_with_Slash_on_zoroark': true,
        'isCrit_ally_with_Slash_on_zoroark': false
      };
      const res = resolveTurn([zoroark, ally], [zoroark, ally], session, overrides);
      const brokenZoroark = res.updatedCombatants!.find((c: any) => c.id === 'zoroark');
      expect(brokenZoroark.illusion_active).toBe(false);
      expect(res.logs.some(l => l.includes('Illusion was broken'))).toBe(true);
    });

    it('Libero/Protean move type change', () => {
      const actor = createMockPokemon('libero_poke', 'player');
      actor.custom_ability = {
        triggers: [getPassiveTrigger('type_change_on_move_use')]
      };
      
      const target = createMockPokemon('target', 'opponent');
      const session = {
        queued_actions: {
          'libero_poke': { pokemonId: 'libero_poke', type: 'FIGHT' as const, moveName: 'Thunderbolt', targetIds: ['target'] }
        },
        active_pokemon_ids: ['libero_poke', 'target']
      };

      const overrides = {
        'willHit_libero_poke_with_Thunderbolt_on_target': true,
        'isCrit_libero_poke_with_Thunderbolt_on_target': false
      };
      const res = resolveTurn([actor, target], [actor, target], session, overrides);
      const updatedActor = res.updatedCombatants!.find((c: any) => c.id === 'libero_poke');
      expect(updatedActor.types).toEqual(['electric']);
      expect(res.logs.some(l => l.toLowerCase().includes('changed its type to electric'))).toBe(true);
    });

    it('Magic Guard indirect damage block', () => {
      const mguard = createMockPokemon('mguard', 'player');
      const rule = {
        event: { id: 'on_turn_end', parameters: {} },
        conditions: [],
        actions: [{ id: 'deal_damage', parameters: { target: 'self', amount: '10', damage_type: 'sandstorm' } }]
      };
      mguard.custom_ability = {
        triggers: [
          getPassiveTrigger('magic_guard'),
          rule
        ]
      };

      const res = resolveTurn([mguard], [mguard], { queued_actions: {}, active_pokemon_ids: ['mguard'] }, {});
      const updatedMguard = res.updatedCombatants!.find((c: any) => c.id === 'mguard');
      expect(updatedMguard.current_hp).toBe(100); // no damage taken
      expect(res.logs.some(l => l.includes('protected it from indirect damage'))).toBe(true);
    });

    it('Download boost', () => {
      const downloadPoke = createMockPokemon('download_poke', 'player');
      downloadPoke.custom_ability = {
        triggers: [{
          event: { id: 'on_enter_field', parameters: {} },
          conditions: [],
          actions: [{ id: 'download_boost', parameters: { target: 'self' } }]
        }]
      };

      const foe = createMockPokemon('foe', 'opponent');
      foe.base_stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 120, speed: 100 }; // SpDef > Def
      
      const engine = {
        combatants: [downloadPoke, foe],
        session: {}
      };

      broadcastBattleEvent(engine, 'on_enter_field', { attacker: downloadPoke });
      // Special Defense is higher, so Download should raise Attack
      expect(downloadPoke.stat_stages.attack).toBe(1);
    });

    it('Frisk opponents', () => {
      const friskPoke = createMockPokemon('frisk_poke', 'player');
      friskPoke.custom_ability = {
        triggers: [{
          event: { id: 'on_enter_field', parameters: {} },
          conditions: [],
          actions: [{ id: 'frisk_opponents', parameters: { target: 'self' } }]
        }]
      };

      const foe = createMockPokemon('foe', 'opponent');
      foe.held_item_id = 'leftovers';
      foe.held_item = { name: 'Leftovers' };

      const res = runRules('on_enter_field', friskPoke.custom_ability.triggers, {
        attacker: friskPoke,
        activeCombatants: [friskPoke, foe],
        session: {}
      });
      expect(res.logs.some((l: any) => l.includes('frisked FOE and found its Leftovers'))).toBe(true);
    });

    it('Pickpocket steal', () => {
      const thief = createMockPokemon('thief', 'opponent');
      thief.held_item_id = null;
      thief.held_item = null;
      thief.custom_ability = {
        triggers: [{
          event: { id: 'on_attack_hit', parameters: {} },
          conditions: [{ id: 'check_move_flag', parameters: { flag_value: 'contact' } }],
          actions: [{ id: 'pickpocket_steal', parameters: { target: 'self' } }]
        }]
      };

      const attacker = createMockPokemon('attacker', 'player');
      attacker.held_item_id = 'choice-band';
      attacker.held_item = { name: 'Choice Band' };

      const res = runRules('on_attack_hit', thief.custom_ability.triggers, {
        attacker: thief,
        target: attacker,
        activeCombatants: [attacker, thief],
        move: { flags: ['contact'] },
        session: {}
      });

      expect(thief.held_item_id).toBe('choice-band');
      expect(attacker.held_item_id).toBeNull();
      expect(res.logs.some((l: any) => l.includes('stole the Choice Band from ATTACKER'))).toBe(true);
    });

    it('Costar copy ally stat stages', () => {
      const costarPoke = createMockPokemon('costar_poke', 'player');
      costarPoke.custom_ability = {
        triggers: [{
          event: { id: 'on_enter_field', parameters: {} },
          conditions: [],
          actions: [{ id: 'copy_ally_stat_stages', parameters: { target: 'self' } }]
        }]
      };

      const ally = createMockPokemon('ally', 'player');
      ally.stat_stages = { attack: 2, speed: 1 } as any;

      runRules('on_enter_field', costarPoke.custom_ability.triggers, {
        attacker: costarPoke,
        activeCombatants: [costarPoke, ally],
        session: {}
      });

      expect(costarPoke.stat_stages.attack).toBe(2);
      expect(costarPoke.stat_stages.speed).toBe(1);
    });

    describe('Custom Ability Log Overrides', () => {
      it('uses custom logs for Truant skip turn', () => {
        const actor = createMockPokemon('actor', 'player');
        actor.ability_id = 'custom-truant';
        actor.custom_ability = {
          name: 'Custom Truant',
          triggers: [getPassiveTrigger('skip_every_other_turn')],
          custom_logs: {
            skip_turn: '[name] custom loafs around!'
          }
        };
        actor.truant_turn = true;

        const nextLogs: string[] = [];
        const isSkip = TurnImmobilization.checkImmobilization(
          actor,
          [actor],
          {}, // session
          {}, // dmOverrides
          {}, // hpUpdates
          {}, // statusUpdates
          {}, // statStageUpdates
          nextLogs
        );

        expect(isSkip).toBe(true);
        expect(nextLogs).toContain('ACTOR custom loafs around!');
      });

      it('uses custom logs for Magic Guard block', () => {
        const mguard = createMockPokemon('mguard', 'player');
        mguard.custom_ability = {
          name: 'Custom Magic Guard',
          triggers: [getPassiveTrigger('magic_guard')],
          custom_logs: {
            magic_guard_block: '[name] blocked indirect dmg via [ability]!'
          }
        };

        const rule = {
          event: { id: 'on_turn_end', parameters: {} },
          conditions: [],
          actions: [{ id: 'deal_damage', parameters: { target: 'self', amount: '10', type: 'Indirect' } }]
        };

        const res = runRules('on_turn_end', [rule], {
          attacker: mguard,
          activeCombatants: [mguard],
          session: {}
        });

        expect(res.logs).toContain('MGUARD blocked indirect dmg via Custom Magic Guard!');
      });

      it('uses custom logs for download_boost custom action', () => {
        const downloadPoke = createMockPokemon('download_poke', 'player');
        downloadPoke.custom_ability = {
          name: 'Download',
          triggers: [{
            event: { id: 'on_enter_field', parameters: {} },
            conditions: [],
            actions: [{ 
              id: 'download_boost', 
              parameters: { 
                target: 'self',
                log_text: '[name] triggered custom [ability] raising [stat]!'
              } 
            }]
          }]
        };

        const foe = createMockPokemon('foe', 'opponent');
        foe.base_stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 120, speed: 100 }; // SpDef > Def
        
        const res = runRules('on_enter_field', downloadPoke.custom_ability.triggers, {
          attacker: downloadPoke,
          activeCombatants: [downloadPoke, foe],
          session: {}
        });

        expect(res.logs).toContain('DOWNLOAD_POKE triggered custom Download raising Attack!');
      });
    });

    describe('13. Relational and Complex Custom Abilities Integration Tests', () => {
      it('verifies custom Aura that reduces enemy damage', () => {
        const defender = createMockPokemon('defender', 'player');
        defender.custom_ability = {
          name: 'Custom Shield Aura',
          triggers: [{
            event: { id: 'on_damage_calculation', parameters: {} },
            conditions: [{
              id: 'check_attacker_is_enemy',
              parameters: { operator: 'Equal To' }
            }],
            actions: [{
              id: 'multiply_damage',
              parameters: { multiplier: '0.5' }
            }]
          }]
        };

        const attacker = createMockPokemon('attacker', 'opponent');
        const move = { name: 'Tackle', type: 'normal', category: 'physical' };

        const state = {
          battleEngine: {
            combatants: [attacker, defender]
          }
        };

        const multiplier = getPassiveDamageMultiplier(attacker, defender, move, state, 1.0, false);

        expect(multiplier).toBe(0.5);
      });

      it('verifies custom Shield that blocks all damage except from super-effective moves', () => {
        const defender = createMockPokemon('defender', 'player');
        defender.types = ['fire'];
        defender.custom_ability = {
          name: 'Custom Hard Shield',
          triggers: [{
            event: { id: 'on_damage_calculation', parameters: {} },
            conditions: [{
              id: 'check_move_effectiveness',
              parameters: { operator: '<=', value: 1.0 }
            }],
            actions: [{
              id: 'multiply_damage',
              parameters: { multiplier: '0.0' }
            }]
          }]
        };

        const attacker = createMockPokemon('attacker', 'opponent');
        const fireMove = { name: 'Ember', type: 'fire', category: 'special' };
        
        const state = {
          battleEngine: { combatants: [attacker, defender] }
        };

        const multFire = getPassiveDamageMultiplier(attacker, defender, fireMove, state, 0.5, false);
        expect(multFire).toBe(0.0);

        const multWater = getPassiveDamageMultiplier(attacker, defender, { name: 'Water Gun', type: 'water', category: 'special' }, state, 2.0, false);
        expect(multWater).toBe(1.0);
      });

      it('verifies custom Curse that blocks move execution under custom relational conditions', () => {
        const defender = createMockPokemon('defender', 'player');
        defender.custom_ability = {
          name: 'Priority Jammer',
          triggers: [{
            event: { id: 'on_before_move_execution', parameters: {} },
            conditions: [
              {
                id: 'check_attacker_is_enemy',
                parameters: { operator: 'Equal To' }
              },
              {
                id: 'check_move_priority',
                parameters: { operator: '>=', value: 1 }
              }
            ],
            actions: [{
              id: 'block_move',
              parameters: { log_text: '[attacker] is jammed by [name]!' }
            }]
          }]
        };

        const attacker = createMockPokemon('attacker', 'opponent');
        const priorityMove = { name: 'Quick Attack', type: 'normal', category: 'physical', priority: 1 };
        
        const engine = {
          combatants: [attacker, defender],
          session: {}
        };

        const res = broadcastBattleEvent(engine, 'on_before_move_execution', {
          attacker: attacker,
          target: defender,
          defender: defender,
          move: priorityMove
        });

        expect(res.length).toBe(1);
        expect(res[0].blockMove).toBe(true);
        expect(res[0].badges).toContain('ATTACKER is jammed by DEFENDER!');
      });
    });
  });
});
