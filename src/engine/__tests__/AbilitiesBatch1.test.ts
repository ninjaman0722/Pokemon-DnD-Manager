import { describe, it, expect } from 'vitest';
import { isImmuneToStatus } from '../CombatantProperties';
import { resolveTurn } from '../TurnResolver';
import { broadcastBattleEvent } from '../rules/RuleEvaluator';

describe('Batch 1 Abilities Integration Tests', () => {

  // Helper mock templates
  const createMockPokemon = (id: string, side: 'player' | 'opponent', abilityId: string, extra = {}) => ({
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
    ...extra
  });

  describe('1. Centralized Status Immunities', () => {
    it('isImmuneToStatus helper checks correctly', () => {
      expect(isImmuneToStatus('limber', 'paralyzed')).toBe(true);
      expect(isImmuneToStatus('limber', 'paralysis')).toBe(true);
      expect(isImmuneToStatus('limber', 'sleep')).toBe(false);

      expect(isImmuneToStatus('insomnia', 'asleep')).toBe(true);
      expect(isImmuneToStatus('insomnia', 'sleep')).toBe(true);

      expect(isImmuneToStatus('immunity', 'poisoned')).toBe(true);
      expect(isImmuneToStatus('immunity', 'badly poisoned')).toBe(true);

      expect(isImmuneToStatus('own-tempo', 'confused')).toBe(true);
      expect(isImmuneToStatus('own-tempo', 'confusion')).toBe(true);

      expect(isImmuneToStatus('oblivious', 'infatuated')).toBe(true);
      expect(isImmuneToStatus('oblivious', 'taunted')).toBe(true);
    });

    it('should cure status on turn start if immune', () => {
      const pika = createMockPokemon('pika', 'player', 'limber');
      pika.status_conditions = [{ type: 'Paralyzed', turns_active: 0 }];

      const session = { queued_actions: {}, active_pokemon_ids: ['pika'] };
      const res = resolveTurn([pika], [pika], session, {});

      expect(res.statusUpdates['pika']).toEqual([]);
      expect(res.logs.some(l => l.toLowerCase().includes("limber cured its status"))).toBe(true);
    });

    it('should block secondary status effects when immune', () => {
      const pika = createMockPokemon('pika', 'player', 'limber');
      const foe = createMockPokemon('foe', 'opponent', 'none');
      
      const session = {
        queued_actions: {
          'foe': { pokemonId: 'foe', type: 'FIGHT' as const, moveName: 'Thunderbolt', targetIds: ['pika'] }
        },
        active_pokemon_ids: ['pika', 'foe']
      };

      // Mock secondary effect triggers
      const overrides = {
        'willApplyEffect_foe_Thunderbolt_on_pika': true
      };

      const res = resolveTurn([pika, foe], [pika, foe], session, overrides);
      expect(res.logs.some(l => l.toLowerCase().includes("limber prevented paralyzed"))).toBe(true);
    });
  });

  describe('2. Damp explosion prevention', () => {
    it('should fail self-destruct move if a combatant has Damp', () => {
      const actor = createMockPokemon('actor', 'player', 'none');
      const wetGuy = createMockPokemon('wet', 'opponent', 'damp');

      const session = {
        queued_actions: {
          'actor': { pokemonId: 'actor', type: 'FIGHT' as const, moveName: 'Self-Destruct', targetIds: ['wet'] }
        },
        active_pokemon_ids: ['actor', 'wet']
      };

      const res = resolveTurn([actor, wetGuy], [actor, wetGuy], session, {});
      expect(res.logs.some(l => l.includes("Damp prevented the explosion"))).toBe(true);
    });
  });

  describe('3. Cloud Nine weather suppression', () => {
    it('should suppress sandstorm end-of-turn damage if Cloud Nine is active', () => {
      const cloudy = createMockPokemon('cloudy', 'player', 'cloud-nine');
      const rockGuy = createMockPokemon('rocky', 'opponent', 'none');

      const session = {
        queued_actions: {},
        active_pokemon_ids: ['cloudy', 'rocky'],
        field_effects: { weather: 'Sandstorm' }
      };

      const res = resolveTurn([cloudy, rockGuy], [cloudy, rockGuy], session, {});
      // No buffeting log since Cloud Nine suppressed weather
      expect(res.logs.some(l => l.includes("buffeted by the sandstorm"))).toBe(false);
    });
  });

  describe('4. Type Absorptions', () => {
    it('Volt Absorb should negate damage and heal target by 25% Max HP', () => {
      const elecTarget = createMockPokemon('elecTarget', 'player', 'volt-absorb', { current_hp: 50 });
      const attacker = createMockPokemon('attacker', 'opponent', 'none');

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Thunderbolt', targetIds: ['elecTarget'] }
        },
        active_pokemon_ids: ['elecTarget', 'attacker']
      };

      const res = resolveTurn([elecTarget, attacker], [elecTarget, attacker], session, {});
      
      expect(res.hpUpdates['elecTarget']).toBe(75); // 50 + 25
      expect(res.logs.some(l => l.includes("Volt Absorb absorbed the move"))).toBe(true);
    });

    it('Water Absorb should negate damage and heal target by 25% Max HP', () => {
      const waterTarget = createMockPokemon('waterTarget', 'player', 'water-absorb', { current_hp: 50 });
      const attacker = createMockPokemon('attacker', 'opponent', 'none');

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Water Pulse', targetIds: ['waterTarget'] }
        },
        active_pokemon_ids: ['waterTarget', 'attacker']
      };

      const res = resolveTurn([waterTarget, attacker], [waterTarget, attacker], session, {});
      
      expect(res.hpUpdates['waterTarget']).toBe(75); // 50 + 25
      expect(res.logs.some(l => l.includes("Water Absorb absorbed the move"))).toBe(true);
    });

    it('Flash Fire should negate Fire moves and set flash_fire_active', () => {
      const fireTarget = createMockPokemon('fireTarget', 'player', 'flash-fire', { current_hp: 100 });
      const attacker = createMockPokemon('attacker', 'opponent', 'none');

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Flamethrower', targetIds: ['fireTarget'] }
        },
        active_pokemon_ids: ['fireTarget', 'attacker']
      };

      const res = resolveTurn([fireTarget, attacker], [fireTarget, attacker], session, {});
      
      expect(res.logs.some(l => l.includes("Flash Fire absorbed the move"))).toBe(true);
    });
  });

  describe('5. Compound Eyes & Sand Veil accuracy calculations', () => {
    it('Compound Eyes should boost accuracy', () => {
      const bug = createMockPokemon('bug', 'player', 'compound-eyes');
      const action = { 'bug': { pokemonId: 'bug', type: 'FIGHT' as const, moveName: 'Thunderbolt', targetIds: ['target'] } };
      bug.moves_details['Thunderbolt'].accuracy = 70; // 70 * 1.3 = 91%
      
      const target = createMockPokemon('target', 'opponent', 'none');
      const { rolls } = resolveTurn([bug, target], [bug, target], { queued_actions: action, active_pokemon_ids: ['bug', 'target'] }, {});
      const hitRoll = rolls.find(r => r.key === 'willHit_bug_with_Thunderbolt_on_target');
      expect(hitRoll?.chance).toBe(91);
      expect(hitRoll?.label).toContain('(91%)');
    });

    it('Sand Veil should reduce attacker accuracy in Sandstorm', () => {
      const attacker = createMockPokemon('attacker', 'player', 'none');
      const sandVeiler = createMockPokemon('target', 'opponent', 'sand-veil');
      const action = { 'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Thunderbolt', targetIds: ['target'] } };
      attacker.moves_details['Thunderbolt'].accuracy = 100; // 100 * 0.8 = 80%

      const session = { field_effects: { weather: 'Sandstorm' }, queued_actions: action, active_pokemon_ids: ['attacker', 'target'] };
      const { rolls } = resolveTurn([attacker, sandVeiler], [attacker, sandVeiler], session, {});
      expect(rolls.find(r => r.key === 'willHit_attacker_with_Thunderbolt_on_target')?.chance).toBe(80);
    });
  });

  describe('6. Color Change & Rough Skin', () => {
    it('Color Change shifts type to the type of damage move taken', () => {
      const chameleon = createMockPokemon('chameleon', 'player', 'color-change');
      const attacker = createMockPokemon('attacker', 'opponent', 'none');

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Thunderbolt', targetIds: ['chameleon'] }
        },
        active_pokemon_ids: ['chameleon', 'attacker']
      };

      const res = resolveTurn([chameleon, attacker], [chameleon, attacker], session, {});
      expect(res.logs.some(l => l.includes("Color Change changed its type to electric"))).toBe(true);
    });

    it('Rough Skin inflicts recoil on physical contact move', () => {
      const spiny = createMockPokemon('spiny', 'player', 'rough-skin');
      const attacker = createMockPokemon('attacker', 'opponent', 'none');

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['spiny'] }
        },
        active_pokemon_ids: ['spiny', 'attacker']
      };

      const res = resolveTurn([spiny, attacker], [spiny, attacker], session, {});
      expect(res.logs.some(l => l.includes("took Rough Skin recoil"))).toBe(true);
      expect(res.hpUpdates['attacker']).toBe(88); // 100 - Math.floor(100/8) = 100 - 12 = 88
    });
  });

  describe('7. Shield Dust secondary effect blocking', () => {
    it('Shield Dust prevents secondary ailments', () => {
      const dusty = createMockPokemon('dusty', 'player', 'shield-dust');
      const attacker = createMockPokemon('attacker', 'opponent', 'none');

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Thunderbolt', targetIds: ['dusty'] }
        },
        active_pokemon_ids: ['dusty', 'attacker']
      };

      const overrides = {
        'willApplyEffect_attacker_Thunderbolt_on_dusty': true
      };

      const res = resolveTurn([dusty, attacker], [dusty, attacker], session, overrides);
      expect(res.logs.some(l => l.includes("Shield Dust blocked the secondary effect"))).toBe(true);
      expect(dusty.status_conditions).toEqual([]);
    });
  });

  describe('8. Shadow Tag Switch Trapping', () => {
    it('blocks switching if opposing active tagger exists', () => {
      const switcher = createMockPokemon('switcher', 'player', 'none');
      const tagger = createMockPokemon('tagger', 'opponent', 'shadow-tag');

      const session = {
        queued_actions: {
          'switcher': { pokemonId: 'switcher', type: 'SWITCH' as const, newPokemonId: 'bench' }
        },
        active_pokemon_ids: ['switcher', 'tagger']
      };

      const bench = createMockPokemon('bench', 'player', 'none');
      const res = resolveTurn([switcher, tagger], [switcher, tagger, bench], session, {});

      expect(res.logs.some(l => l.includes("is trapped by TAGGER's Shadow Tag and cannot switch"))).toBe(true);
      expect(res.sessionUpdates.active_pokemon_ids).toContain('switcher');
      expect(res.sessionUpdates.active_pokemon_ids).not.toContain('bench');
    });
  });

  describe('9. Wonder Guard super-effective filter', () => {
    it('Wonder Guard blocks normal/ineffective damage moves', () => {
      const shed = createMockPokemon('shed', 'player', 'wonder-guard');
      const attacker = createMockPokemon('attacker', 'opponent', 'none');

      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['shed'] }
        },
        active_pokemon_ids: ['shed', 'attacker']
      };

      const res = resolveTurn([shed, attacker], [shed, attacker], session, {});
      expect(res.logs.some(l => l.includes("Wonder Guard blocked the attack"))).toBe(true);
    });
  });

  describe('10. Intimidate Entry Application & Blocking & Reversal', () => {
    it('Intimidate lowers opponent attack stage', () => {
      const intimidator = createMockPokemon('intimidator', 'player', 'intimidate') as any;
      const victim = createMockPokemon('victim', 'opponent', 'none') as any;

      const rules = [
        {
          event: { id: "on_enter_field", parameters: {} },
          conditions: [],
          actions: [
            { id: "modify_stat", parameters: { target: "all_enemies", stat: "Attack", stages: -1, source: "intimidate" } }
          ]
        }
      ];

      const engine = {
        combatants: [intimidator, victim]
      };

      intimidator.custom_ability = { triggers: rules };
      broadcastBattleEvent(engine, 'on_enter_field', { attacker: intimidator });

      expect(victim.stat_stages.attack).toBe(-1);
    });

    it('Oblivious blocks Intimidate', () => {
      const intimidator = createMockPokemon('intimidator', 'player', 'intimidate') as any;
      const victim = createMockPokemon('victim', 'opponent', 'oblivious') as any;

      const rules = [
        {
          event: { id: "on_enter_field", parameters: {} },
          conditions: [],
          actions: [
            { id: "modify_stat", parameters: { target: "all_enemies", stat: "Attack", stages: -1, source: "intimidate" } }
          ]
        }
      ];

      const engine = {
        combatants: [intimidator, victim]
      };

      intimidator.custom_ability = { triggers: rules };
      broadcastBattleEvent(engine, 'on_enter_field', { attacker: intimidator });

      expect(victim.stat_stages.attack).toBe(0);
    });

    it('Guard Dog reverses Intimidate to boost Attack', () => {
      const intimidator = createMockPokemon('intimidator', 'player', 'intimidate') as any;
      const victim = createMockPokemon('victim', 'opponent', 'guard-dog') as any;

      const rules = [
        {
          event: { id: "on_enter_field", parameters: {} },
          conditions: [],
          actions: [
            { id: "modify_stat", parameters: { target: "all_enemies", stat: "Attack", stages: -1, source: "intimidate" } }
          ]
        }
      ];

      const engine = {
        combatants: [intimidator, victim]
      };

      intimidator.custom_ability = { triggers: rules };
      broadcastBattleEvent(engine, 'on_enter_field', { attacker: intimidator });

      expect(victim.stat_stages.attack).toBe(1);
    });
  });

});
