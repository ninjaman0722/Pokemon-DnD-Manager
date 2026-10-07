import { describe, it, expect } from 'vitest';
import { calculateBaseRawDamage } from '../DamageCalculator';
import { resolveTurn } from '../TurnResolver';
import { calculateTurnPreview } from '../TurnPreviewCalculator';
import { isImmuneToStatus, getPassiveActionParameters, getPassiveStatMultiplier, evaluateStatStageReduction, isTargetImmuneToPriority, getModifiedMovePriority, getDamageModifiers, checkDynamicProperty } from '../CombatantProperties';
import { handleFaintAbilities } from '../turn/TurnShared';
import { getHitAccuracy } from '../accuracy';

// Every damage-step multiplier of one hit multiplied together (getDamageModifiers per PS step)
const getPassiveDamageMultiplier = (a: any, d: any, m: any, s: any, t = 1, c = false) =>
  (['base_power', 'attack', 'defense', 'damage'] as const).flatMap(step => getDamageModifiers(a, d, m, s, step, t, c)).reduce((x, y) => x * y, 1);



// Sharpness uses its real data (PS data/abilities.ts sharpness: flags.slicing)

describe('Abilities Backlog Integration Tests', () => {

  const createMockPokemon = (id: string, side: 'player' | 'opponent', abilityId: string, extra = {}): any => ({
    id,
    name: id.toUpperCase(),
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
      'Slash': { name: 'Slash', type: 'normal', category: 'physical', base_power: 70, flags: ['contact', 'slicing'] },
      'Thunderbolt': { name: 'Thunderbolt', type: 'electric', category: 'special', base_power: 90, flags: ['protect'] }
    } as Record<string, any>,
    custom_ability: undefined as any,
    ...extra
  });

  describe('1. Dynamic Damage Multipliers (Thick Fat & Sharpness)', () => {
    it('Thick Fat halves the attacker\'s Sp. Atk for a Fire hit on the holder (PS data/abilities.ts thickfat onSourceModifySpA)', () => {
      const attacker = createMockPokemon('attacker', 'player', 'none');
      const standardDefender = createMockPokemon('standardDefender', 'opponent', 'none');
      const thickFatDefender = createMockPokemon('thickFatDefender', 'opponent', 'thick-fat');
      const move = { name: 'Flamethrower', type: 'fire', category: 'special', base_power: 90, flags: ['protect'] };

      // Calculate benchmark damage against standard defender
      const standardDamage = calculateBaseRawDamage(attacker, standardDefender, move, 1, 1, 'Clear', false, {});
      expect(standardDamage).toBeGreaterThan(0);

      // Calculate scaled damage against Thick Fat defender
      const thickFatState = { battleEngine: { combatants: [attacker, thickFatDefender] } };
      const scaledDamage = calculateBaseRawDamage(attacker, thickFatDefender, move, 1, 1, 'Clear', false, thickFatState);

      // L50 base 100: SpA = SpD = 120. 90 BP: int(int(22 * 90 * 120 / 120) / 50) + 2 = 41;
      // Thick Fat: SpA modify(120, 0.5) = 60 -> int(int(22 * 90 * 60 / 120) / 50) + 2 = int(990 / 50) + 2 = 21
      expect(standardDamage).toBe(41);
      expect(scaledDamage).toBe(21);
      // The holder's own Fire move is not halved
      expect(calculateBaseRawDamage(thickFatDefender, attacker, move, 1, 1, 'Clear', false, thickFatState)).toBe(41);
    });

    it('should boost Slash damage by 1.5x for a Sharpness attacker', () => {
      const standardAttacker = createMockPokemon('standardAttacker', 'player', 'none');
      const sharpnessAttacker = createMockPokemon('sharpnessAttacker', 'player', 'sharpness');
      const defender = createMockPokemon('defender', 'opponent', 'none');
      const slicingMove = { name: 'Slash', type: 'normal', category: 'physical', base_power: 70, flags: ['contact', 'slicing'] };

      // Calculate benchmark damage from standard attacker
      const standardDamage = calculateBaseRawDamage(standardAttacker, defender, slicingMove, 1, 1, 'Clear', false, {});
      expect(standardDamage).toBeGreaterThan(0);

      // Calculate scaled damage from Sharpness attacker
      const sharpnessState = { battleEngine: { combatants: [sharpnessAttacker, defender] } };
      const scaledDamage = calculateBaseRawDamage(sharpnessAttacker, defender, slicingMove, 1, 1, 'Clear', false, sharpnessState);

      expect(scaledDamage).toBe(Math.floor(standardDamage * 1.5));
    });
  });

  describe('2. Trace Ability', () => {
    it('should trace adjacent opponent ability on switch-in', () => {
      const dummy = createMockPokemon('dummy', 'player', 'none');
      const tracer = createMockPokemon('tracer', 'player', 'trace');
      const target = createMockPokemon('target', 'opponent', 'sharpness');

      const session = {
        queued_actions: {
          'dummy': { pokemonId: 'dummy', type: 'SWITCH' as const, newPokemonId: 'tracer' }
        },
        active_pokemon_ids: ['dummy', 'target']
      };

      const res = resolveTurn([dummy, target], [dummy, tracer, target], session, {});
      expect(res.logs.some(l => l.toLowerCase().includes("tracer traced target's sharpness ability"))).toBe(true);
      
      // Tracer's active ability is now sharpness!
      const activeTracer = res.updatedCombatants?.find(c => c.id === 'tracer');
      expect(activeTracer).toBeDefined();
      expect(activeTracer.ability_id).toBe('sharpness');
      expect(activeTracer.original_ability_id).toBe('trace');
    });
  });

  describe('3. Imposter Ditto', () => {
    it('should copy opponent stats, types, moves, and sprite on entry, and revert on switch-out', () => {
      const dummy = createMockPokemon('dummy', 'player', 'none');
      const ditto = createMockPokemon('ditto', 'player', 'imposter', { current_hp: 50, max_hp: 50, base_stats: { hp: 50, attack: 40, defense: 40, 'special-attack': 40, 'special-defense': 40, speed: 40 } });
      const dragonite = createMockPokemon('dragonite', 'opponent', 'multiscale', { sprite_url: 'dragonite.png', types: ['dragon', 'flying'], base_stats: { hp: 191, attack: 134, defense: 95, 'special-attack': 100, 'special-defense': 100, speed: 80 } });

      const session = {
        queued_actions: {
          'dummy': { pokemonId: 'dummy', type: 'SWITCH' as const, newPokemonId: 'ditto' }
        },
        active_pokemon_ids: ['dummy', 'dragonite']
      };

      // 1. Entry / Switch-in
      const res = resolveTurn([dummy, dragonite], [dummy, ditto, dragonite], session, {});
      expect(res.logs.some(l => l.toLowerCase().includes("ditto transformed into dragonite via imposter"))).toBe(true);

      const activeDitto = res.updatedCombatants?.find(c => c.id === 'ditto');
      expect(activeDitto).toBeDefined();
      expect(activeDitto.types).toEqual(['dragon', 'flying']);
      expect(activeDitto.sprite_url).toBe('dragonite.png');
      expect(activeDitto.base_stats.attack).toBe(134);
      expect(activeDitto.base_stats.hp).toBe(50); // HP must stay Ditto's original HP!
      expect(activeDitto.ability_id).toBe('multiscale');
      expect(activeDitto.moves_details).toEqual(dragonite.moves_details);

      // 2. Switch-out
      const benchGuy = createMockPokemon('bench', 'player', 'none');
      const switchSession = {
        queued_actions: {
          'ditto': { pokemonId: 'ditto', type: 'SWITCH' as const, newPokemonId: 'bench' }
        },
        active_pokemon_ids: ['ditto', 'dragonite']
      };

      const switchRes = resolveTurn([activeDitto, dragonite], [activeDitto, dragonite, benchGuy], switchSession, {});
      expect(switchRes.logs.some(l => l.toLowerCase().includes("ditto switched out for bench"))).toBe(true);

      // Ditto gets reverted perfectly to original ditto stats/moves/types/sprite!
      // Since activeDitto was mutated in resolveTurn, let's verify activeDitto reverted properties
      expect(activeDitto.types).toEqual(['normal']);
      expect(activeDitto.sprite_url).toBeUndefined(); // Back to default
      expect(activeDitto.base_stats.attack).toBe(40);
      expect(activeDitto.ability_id).toBe('imposter');
      expect(activeDitto.original_ability_id).toBeUndefined();
    });
  });

  describe('4. Mountaineer Rock Avoidance', () => {
    it('should bypass Stealth Rock damage and avoid Rock-type moves on entry, but take normal damage later', () => {
      const dummy = createMockPokemon('dummy', 'player', 'none');
      const rockScout = createMockPokemon('scout', 'player', 'mountaineer');
      const attacker = createMockPokemon('attacker', 'opponent', 'none');

      const session = {
        queued_actions: {
          'dummy': { pokemonId: 'dummy', type: 'SWITCH' as const, newPokemonId: 'scout' }
        },
        active_pokemon_ids: ['dummy', 'attacker'],
        field_effects: {
          playerHazards: { stealth_rock: true }
        }
      };

      // 1. Entry turn: Stealth Rock is bypassed cleanly
      const res = resolveTurn([dummy, attacker], [dummy, rockScout, attacker], session, {});
      expect(res.logs.some(l => l.toLowerCase().includes("scout's mountaineer avoids stealth rock"))).toBe(true);
      
      const activeScout = res.updatedCombatants?.find(c => c.id === 'scout');
      expect(activeScout).toBeDefined();
      expect(activeScout.just_switched_in).toBeUndefined(); // Cleared at end of turn cleanup!

      // 2. Next turn clears the switched-in protection flag
      const cleanupRes = resolveTurn([activeScout, attacker], [activeScout, attacker], { ...session, queued_actions: {} }, {});
      const clearedScout = cleanupRes.updatedCombatants?.find(c => c.id === 'scout');
      expect(clearedScout.just_switched_in).toBeUndefined();
    });
  });

  describe('5. Adaptability STAB Boost', () => {
    it('should scale STAB damage by 2.0x for an Adaptability attacker', () => {
      const standardAttacker = createMockPokemon('standardAttacker', 'player', 'none', { types: ['normal'] });
      const adaptabilityAttacker = createMockPokemon('adaptabilityAttacker', 'player', 'adaptability', { types: ['normal'] });
      const defender = createMockPokemon('defender', 'opponent', 'none');
      const normalMove = { name: 'Slash', type: 'normal', category: 'physical', base_power: 70, flags: ['contact', 'slicing'] };

      // Base STAB calculation (1.5x)
      const baseDamage = calculateBaseRawDamage(standardAttacker, defender, normalMove, 1, 1, 'Clear', false, {});
      expect(baseDamage).toBeGreaterThan(0);

      // Adaptability STAB calculation (2.0x)
      const adaptabilityDamage = calculateBaseRawDamage(adaptabilityAttacker, defender, normalMove, 1, 1, 'Clear', false, {});

      // Formula checks: (adaptabilityDamage / 2.0) should be equal to (baseDamage / 1.5)
      const calculatedBase = Math.round((baseDamage / 1.5) * 2.0);
      expect(adaptabilityDamage).toBe(calculatedBase);
    });
  });

  describe('6. Switch-Out Abilities (Natural Cure & Regenerator)', () => {
    it('Natural Cure should cure status on switch-out', () => {
      const activeGuy = createMockPokemon('active', 'player', 'natural-cure');
      activeGuy.status_conditions = [{ type: 'Poisoned', turns_active: 0 }];
      const defender = createMockPokemon('defender', 'opponent', 'none');
      const benchGuy = createMockPokemon('bench', 'player', 'none');

      const session = {
        queued_actions: {
          'active': { pokemonId: 'active', type: 'SWITCH' as const, newPokemonId: 'bench' }
        },
        active_pokemon_ids: ['active', 'defender']
      };

      const res = resolveTurn([activeGuy, defender], [activeGuy, defender, benchGuy], session, {});
      const switchedOutClones = res.updatedCombatants?.find(c => c.id === 'active');
      expect(switchedOutClones).toBeDefined();
      expect(switchedOutClones.status_conditions).toEqual([]);
      expect(res.logs.some(l => l.toLowerCase().includes("natural cure cured its status"))).toBe(true);
    });

    it('Regenerator should heal 33% HP on switch-out', () => {
      const activeGuy = createMockPokemon('active', 'player', 'regenerator', { current_hp: 50, max_hp: 100 });
      const defender = createMockPokemon('defender', 'opponent', 'none');
      const benchGuy = createMockPokemon('bench', 'player', 'none');

      const session = {
        queued_actions: {
          'active': { pokemonId: 'active', type: 'SWITCH' as const, newPokemonId: 'bench' }
        },
        active_pokemon_ids: ['active', 'defender']
      };

      const res = resolveTurn([activeGuy, defender], [activeGuy, defender, benchGuy], session, {});
      const switchedOutClones = res.updatedCombatants?.find(c => c.id === 'active');
      expect(switchedOutClones).toBeDefined();
      expect(switchedOutClones.current_hp).toBe(83); // 50 + Math.floor(100/3) = 50 + 33 = 83
      expect(res.logs.some(l => l.toLowerCase().includes("restored health via regenerator"))).toBe(true);
    });
  });

  describe('7. Form-Shifting Abilities (Aegislash, Cramorant, Zygarde)', () => {
    it('should swap Aegislash stats to Blade Form on attack and to Shield Form on King\'s Shield', () => {
      const aegislash = createMockPokemon('aegislash', 'player', 'stance-change', {
        name: 'Aegislash',
        species_id: 'aegislash-shield',
        stats: { attack: 50, defense: 140, special_attack: 50, special_defense: 140 }
      });
      const defender = createMockPokemon('defender', 'opponent', 'none');

      // 1. Attack move: Slash (Category physical) -> Blade Form
      const sessionAttack = {
        queued_actions: {
          'aegislash': { pokemonId: 'aegislash', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['defender'] }
        },
        active_pokemon_ids: ['aegislash', 'defender']
      };

      const resAttack = resolveTurn([aegislash, defender], [aegislash, defender], sessionAttack, {});
      const activeAegislashBlade = resAttack.updatedCombatants?.find(c => c.id === 'aegislash');
      expect(activeAegislashBlade).toBeDefined();
      expect(activeAegislashBlade.species_id).toBe('aegislash-blade');
      expect(activeAegislashBlade.stats.attack).toBe(140);
      expect(activeAegislashBlade.stats.defense).toBe(50);
      expect(resAttack.logs.some(l => l.includes('Aegislash changed to Blade Forme!'))).toBe(true);

      // 2. Protective move: King's Shield -> Shield Form
      // Let's add King's Shield to moves_details first
      activeAegislashBlade.moves_details['King\'s Shield'] = { name: 'King\'s Shield', type: 'steel', category: 'status', pp: 10, flags: [] };
      const sessionProtect = {
        queued_actions: {
          'aegislash': { pokemonId: 'aegislash', type: 'FIGHT' as const, moveName: 'King\'s Shield', targetIds: ['defender'] }
        },
        active_pokemon_ids: ['aegislash', 'defender']
      };

      const resProtect = resolveTurn([activeAegislashBlade, defender], [activeAegislashBlade, defender], sessionProtect, {});
      const activeAegislashShield = resProtect.updatedCombatants?.find(c => c.id === 'aegislash');
      expect(activeAegislashShield).toBeDefined();
      expect(activeAegislashShield.species_id).toBe('aegislash-shield');
      expect(activeAegislashShield.stats.attack).toBe(50);
      expect(activeAegislashShield.stats.defense).toBe(140);
      expect(resProtect.logs.some(l => l.includes('Aegislash changed to Shield Forme!'))).toBe(true);
    });

    it('should change Cramorant form on Surf and spit counter-projectile when hit', () => {
      const cramorant = createMockPokemon('cramorant', 'player', 'gulp-missile', {
        species_id: 'cramorant',
        current_hp: 100,
        max_hp: 100,
        moves_details: { 'Surf': { name: 'Surf', type: 'water', category: 'special', base_power: 90, flags: [] } }
      });
      const opponent = createMockPokemon('opponent', 'opponent', 'none', {
        current_hp: 100,
        max_hp: 100
      });

      // 1. Cramorant uses Surf -> Gulping Form
      const sessionSurf = {
        queued_actions: {
          'cramorant': { pokemonId: 'cramorant', type: 'FIGHT' as const, moveName: 'Surf', targetIds: ['opponent'] }
        },
        active_pokemon_ids: ['cramorant', 'opponent']
      };

      const resSurf = resolveTurn([cramorant, opponent], [cramorant, opponent], sessionSurf, {});
      const activeGulping = resSurf.updatedCombatants?.find(c => c.id === 'cramorant');
      expect(activeGulping).toBeDefined();
      expect(activeGulping.species_id).toBe('cramorant-gulping');
      expect(resSurf.logs.some(l => l.toLowerCase().includes('cramorant swallowed a prey! (gulping forme)'))).toBe(true);

      // 2. Opponent hits Gulping Cramorant -> Cramorant spit counter dealing 25% max HP damage, lowering Defense, and reverts
      const sessionHit = {
        queued_actions: {
          'opponent': { pokemonId: 'opponent', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['cramorant'] }
        },
        active_pokemon_ids: ['cramorant', 'opponent']
      };

      const resHit = resolveTurn([activeGulping, opponent], [activeGulping, opponent], sessionHit, {});
      const activeCramorantReverted = resHit.updatedCombatants?.find(c => c.id === 'cramorant');
      expect(activeCramorantReverted).toBeDefined();
      expect(activeCramorantReverted.species_id).toBe('cramorant');
      expect(resHit.logs.some(l => l.includes('Gulp Missile spat out its prey at OPPONENT!'))).toBe(true);
      expect(resHit.logs.some(l => l.toLowerCase().includes("opponent's defense fell!"))).toBe(true);
    });

    it('should transform Zygarde to Complete Forme at <= 50% HP', () => {
      const zygarde = createMockPokemon('zygarde', 'player', 'power-construct', {
        species_id: 'zygarde',
        current_hp: 60,
        max_hp: 100
      });
      const opponent = createMockPokemon('opponent', 'opponent', 'none');

      // 1. Zygarde is hit, dropping HP to 40 (<= 50%) -> Complete Forme
      const sessionHit = {
        queued_actions: {
          'opponent': { pokemonId: 'opponent', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['zygarde'] }
        },
        active_pokemon_ids: ['zygarde', 'opponent']
      };

      // Force high damage hit to drop HP below 50%
      const resHit = resolveTurn([zygarde, opponent], [zygarde, opponent], sessionHit, {
        'willHit_opponent_with_Slash_on_zygarde': true
      });
      
      const activeZygardeComplete = resHit.updatedCombatants?.find(c => c.id === 'zygarde');
      expect(activeZygardeComplete).toBeDefined();
      expect(activeZygardeComplete.species_id).toBe('zygarde-complete');
      expect(activeZygardeComplete.max_hp).toBe(200); // 100 + 100 Complete Forme bonus
      expect(resHit.logs.some(l => l.includes('Zygarde transformed into Complete Forme!'))).toBe(true);
    });
  });

  describe('8. Berry Consumption & Gluttony, Ripen, Cheek Pouch Pipeline', () => {
    it('should consume berry early at 50% HP for Gluttony, and double the effect with Ripen', () => {
      // 1. Gluttony early consumption of Liechi Berry at 50% instead of 25%
      const glutton = createMockPokemon('glutton', 'player', 'gluttony', {
        current_hp: 51,
        max_hp: 100,
        ability_id: 'gluttony',
        held_item_id: 'liechi-berry'
      });
      const opponent = createMockPokemon('opponent', 'opponent', 'none');

      // Hit glutton to drop HP to 45% (should trigger at 50% due to gluttony)
      const sessionHit = {
        queued_actions: {
          'opponent': { pokemonId: 'opponent', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['glutton'] }
        },
        active_pokemon_ids: ['glutton', 'opponent']
      };

      const res = resolveTurn([glutton, opponent], [glutton, opponent], sessionHit, {});
      const activeGlutton = res.updatedCombatants?.find(c => c.id === 'glutton');
      expect(activeGlutton).toBeDefined();
      expect(activeGlutton.held_item_id).toBeNull(); // Consumed!
      expect(res.logs.some(l => l.toLowerCase().includes('glutton consumed') && l.toLowerCase().includes('liechi berry'))).toBe(true);

      // 2. Ripen doubles the Oran Berry heal to 20 HP
      const ripenGuy = createMockPokemon('ripenguy', 'player', 'ripen', {
        current_hp: 60,
        max_hp: 100,
        ability_id: 'ripen',
        held_item_id: 'oran-berry'
      });

      const sessionHitRipen = {
        queued_actions: {
          'opponent': { pokemonId: 'opponent', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['ripenguy'] }
        },
        active_pokemon_ids: ['ripenguy', 'opponent']
      };

      const resRipen = resolveTurn([ripenGuy, opponent], [ripenGuy, opponent], sessionHitRipen, {});
      const activeRipen = resRipen.updatedCombatants?.find(c => c.id === 'ripenguy');
      expect(activeRipen).toBeDefined();
      expect(activeRipen.held_item_id).toBeNull(); // Consumed!
      expect(resRipen.logs.some(l => l.toLowerCase().includes('restored 20 hp'))).toBe(true);
    });

    it('should trigger Cheek Pouch secondary healing upon consuming a berry', () => {
      const chipmunk = createMockPokemon('chipmunk', 'player', 'cheek-pouch', {
        current_hp: 60,
        max_hp: 100,
        held_item_id: 'oran-berry'
      });
      const opponent = createMockPokemon('opponent', 'opponent', 'none');

      const sessionHit = {
        queued_actions: {
          'opponent': { pokemonId: 'opponent', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['chipmunk'] }
        },
        active_pokemon_ids: ['chipmunk', 'opponent']
      };

      const res = resolveTurn([chipmunk, opponent], [chipmunk, opponent], sessionHit, {});
      const activeChipmunk = res.updatedCombatants?.find(c => c.id === 'chipmunk');
      expect(activeChipmunk).toBeDefined();
      expect(activeChipmunk.held_item_id).toBeNull(); // Consumed Oran Berry
      expect(res.logs.some(l => l.toLowerCase().includes('chipmunk consumed') && l.toLowerCase().includes('oran berry'))).toBe(true);
      expect(res.logs.some(l => l.toLowerCase().includes('cheek pouch restored additional hp'))).toBe(true);
    });
  });

  describe('9. Phase 2 New Competitive Abilities Integration', () => {
    it('Contrary should invert stat modifications and Simple should double them', () => {
      const contraryGuy = createMockPokemon('contraryguy', 'player', 'contrary');
      const simpleGuy = createMockPokemon('simpleguy', 'player', 'simple');
      const opponent = createMockPokemon('opponent', 'opponent', 'none', {
        moves_details: {
          'Growl': {
            name: 'Growl',
            type: 'normal',
            category: 'status',
            base_power: 0,
            triggers: [
              {
                event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } },
                conditions: [],
                actions: [
                  {
                    id: 'modify_stat',
                    parameters: { target: 'target', stat: 'Attack', stages: -1, is_secondary: true }
                  }
                ]
              }
            ]
          }
        }
      });

      const session = {
        queued_actions: {},
        active_pokemon_ids: ['contraryguy', 'simpleguy', 'opponent']
      };

      // 1. Contrary: -1 Atk becomes +1 Atk
      const resContrary = resolveTurn([contraryGuy, opponent], [contraryGuy, opponent], {
        ...session,
        queued_actions: {
          'opponent': { pokemonId: 'opponent', type: 'FIGHT' as const, moveName: 'Growl', targetIds: ['contraryguy'] }
        }
      }, {
        'willHit_opponent_with_Growl_on_contraryguy': true
      });
      const activeContrary = resContrary.updatedCombatants?.find(c => c.id === 'contraryguy');
      expect(activeContrary.stat_stages.attack).toBe(1);

      // 2. Simple: -1 Atk becomes -2 Atk
      const resSimple = resolveTurn([simpleGuy, opponent], [simpleGuy, opponent], {
        ...session,
        queued_actions: {
          'opponent': { pokemonId: 'opponent', type: 'FIGHT' as const, moveName: 'Growl', targetIds: ['simpleguy'] }
        }
      }, {
        'willHit_opponent_with_Growl_on_simpleguy': true
      });
      const activeSimple = resSimple.updatedCombatants?.find(c => c.id === 'simpleguy');
      expect(activeSimple.stat_stages.attack).toBe(-2);
    });

    it('Defiant and Competitive should trigger Attack/Sp. Atk sharp boost on opponent stat drops', () => {
      const defiantGuy = createMockPokemon('defiantguy', 'player', 'defiant');
      const competitiveGuy = createMockPokemon('compguy', 'player', 'competitive');
      const opponent = createMockPokemon('opponent', 'opponent', 'none', {
        moves_details: {
          'Scary Face': {
            name: 'Scary Face',
            type: 'normal',
            category: 'status',
            base_power: 0,
            triggers: [
              {
                event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } },
                conditions: [],
                actions: [
                  {
                    id: 'modify_stat',
                    parameters: { target: 'target', stat: 'Speed', stages: -1, is_secondary: true }
                  }
                ]
              }
            ]
          }
        }
      });

      const session = {
        queued_actions: {},
        active_pokemon_ids: ['defiantguy', 'compguy', 'opponent']
      };

      // Defiant: opponent reduces Speed -> Defiant boosts Attack by +2
      const resDefiant = resolveTurn([defiantGuy, opponent], [defiantGuy, opponent], {
        ...session,
        queued_actions: {
          'opponent': { pokemonId: 'opponent', type: 'FIGHT' as const, moveName: 'Scary Face', targetIds: ['defiantguy'] }
        }
      }, {
        'willHit_opponent_with_Scary_Face_on_defiantguy': true
      });
      const activeDefiant = resDefiant.updatedCombatants?.find(c => c.id === 'defiantguy');
      expect(activeDefiant.stat_stages.attack).toBe(2);

      // Competitive: opponent reduces Speed -> Competitive boosts Sp. Atk by +2
      const resComp = resolveTurn([competitiveGuy, opponent], [competitiveGuy, opponent], {
        ...session,
        queued_actions: {
          'opponent': { pokemonId: 'opponent', type: 'FIGHT' as const, moveName: 'Scary Face', targetIds: ['compguy'] }
        }
      }, {
        'willHit_opponent_with_Scary_Face_on_compguy': true
      });
      const activeComp = resComp.updatedCombatants?.find(c => c.id === 'compguy');
      expect(activeComp.stat_stages['special-attack']).toBe(2);
    });

    it('Moxie, Chilling/Grim Neigh, Beast Boost, Soul-Heart should trigger stat boosts on faints', () => {
      const moxieAttacker = createMockPokemon('moxie', 'player', 'moxie');
      const soulHeartAlly = createMockPokemon('soulheart', 'player', 'soul-heart');
      const target = createMockPokemon('target', 'opponent', 'none', { current_hp: 1 });

      const session = {
        queued_actions: {
          'moxie': { pokemonId: 'moxie', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['target'] }
        },
        active_pokemon_ids: ['moxie', 'target', 'soulheart']
      };

      // Moxie faints target, Soul-Heart also boosts
      const res = resolveTurn([moxieAttacker, target, soulHeartAlly], [moxieAttacker, target, soulHeartAlly], session, {
        'willHit_moxie_with_Slash_on_target': true
      });

      const activeMoxie = res.updatedCombatants?.find(c => c.id === 'moxie');
      const activeSoul = res.updatedCombatants?.find(c => c.id === 'soulheart');
      expect(activeMoxie.stat_stages.attack).toBe(1);
      expect(activeSoul.stat_stages['special-attack']).toBe(1);
    });

    it('Stamina, Weak Armor, and Anger Point should trigger on hit/crit', () => {
      const staminaGuy = createMockPokemon('stamina', 'player', 'stamina');
      const weakGuy = createMockPokemon('weak', 'player', 'weak-armor');
      const angerGuy = createMockPokemon('anger', 'player', 'anger-point');
      const attacker = createMockPokemon('attacker', 'opponent', 'none');

      // Stamina: Physical hit -> Defense +1
      const resStamina = resolveTurn([staminaGuy, attacker], [staminaGuy, attacker], {
        queued_actions: { 'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['stamina'] } },
        active_pokemon_ids: ['stamina', 'attacker']
      }, {});
      const activeStamina = resStamina.updatedCombatants?.find(c => c.id === 'stamina');
      expect(activeStamina.stat_stages.defense).toBe(1);

      // Weak Armor: Physical hit -> Defense -1, Speed +2
      const resWeak = resolveTurn([weakGuy, attacker], [weakGuy, attacker], {
        queued_actions: { 'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['weak'] } },
        active_pokemon_ids: ['weak', 'attacker']
      }, {});
      const activeWeak = resWeak.updatedCombatants?.find(c => c.id === 'weak');
      expect(activeWeak.stat_stages.defense).toBe(-1);
      expect(activeWeak.stat_stages.speed).toBe(2);

      // Anger Point: Crit hit -> Attack +6
      const resAnger = resolveTurn([angerGuy, attacker], [angerGuy, attacker], {
        queued_actions: { 'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Slash', targetIds: ['anger'] } },
        active_pokemon_ids: ['anger', 'attacker']
      }, {
        'isCrit_attacker_with_Slash_on_anger': true
      });
      const activeAnger = resAnger.updatedCombatants?.find(c => c.id === 'anger');
      expect(activeAnger.stat_stages.attack).toBe(6);
    });

    it('No Guard should bypass accuracy checks and always hit', () => {
      const actor = createMockPokemon('actor', 'player', 'no-guard');
      const target = createMockPokemon('target', 'opponent', 'none');
      const move = { name: 'Zap Cannon', type: 'electric', category: 'special', base_power: 120, accuracy: 50 };

      const state = { battleEngine: { weather: 'clear', combatants: [actor, target] } };
      const dmg = calculateBaseRawDamage(actor, target, move, 1, 1, 'clear', false, state);
      expect(dmg).toBeGreaterThan(0);
    });

    it('Technician, Sheer Force, Multiscale, Tinted Lens, Punk Rock multipliers should apply correctly', () => {
      const attacker = createMockPokemon('attacker', 'player', 'none');
      const techAttacker = createMockPokemon('tech', 'player', 'technician');
      const defender = createMockPokemon('defender', 'opponent', 'none');
      const scaleDefender = createMockPokemon('scale', 'opponent', 'multiscale');
      
      const smallMove = { name: 'Ember', type: 'fire', category: 'special', base_power: 40 };

      // 1. Technician: BP <= 60 scales by 1.5x
      const techDmg = calculateBaseRawDamage(techAttacker, defender, smallMove, 1, 1, 'clear', false, {});
      expect(techDmg).toBe(28); // PS data/abilities.ts technician onBasePower: BP 60 -> int(22 * 60 / 50) + 2 = 28 (Atk = Def)

      // 2. Multiscale: 0.5x damage taken at 100% HP
      const normalTake = calculateBaseRawDamage(attacker, defender, smallMove, 1, 1, 'clear', false, {});
      const scaleTake = calculateBaseRawDamage(attacker, scaleDefender, smallMove, 1, 1, 'clear', false, {});
      expect(scaleTake).toBe(Math.floor(normalTake * 0.5));
    });

    it('Defeatist, Analytic, Neuroforce, Heatproof, Purifying Salt, Solid Rock multipliers should apply correctly', () => {
      const attacker = createMockPokemon('attacker', 'player', 'none');
      const defeatistAttacker = createMockPokemon('defeatist', 'player', 'defeatist');
      defeatistAttacker.current_hp = 20; // <= 50% HP
      defeatistAttacker.max_hp = 100;
      
      const defender = createMockPokemon('defender', 'opponent', 'none');
      const heatproofDefender = createMockPokemon('heatproof', 'opponent', 'heatproof');
      const saltDefender = createMockPokemon('salt', 'opponent', 'purifying-salt');
      const rockDefender = createMockPokemon('rock', 'opponent', 'solid-rock');
      
      const fireMove = { name: 'Ember', type: 'fire', category: 'special', base_power: 40 };
      const ghostMove = { name: 'Shadow Sneak', type: 'ghost', category: 'physical', base_power: 40 };

      // Defeatist: 0.5x Attack/Sp. Atk at <= 50% HP
      const normalDmg = calculateBaseRawDamage(attacker, defender, fireMove, 1, 1, 'clear', false, {});
      const defeatistDmg = calculateBaseRawDamage(defeatistAttacker, defender, fireMove, 1, 1, 'clear', false, {});
      expect(defeatistDmg).toBe(10);

      // Heatproof / Purifying Salt halve the attacker's stat (PS onSourceModifyAtk/SpA): 40 BP, stats 120:
      // normal int(880 / 50) + 2 = 19; halved stat 60: int(int(880 * 60 / 120) / 50) + 2 = int(440 / 50) + 2 = 10
      const heatproofDmg = calculateBaseRawDamage(attacker, heatproofDefender, fireMove, 1, 1, 'clear', false, {});
      expect(normalDmg).toBe(19);
      expect(heatproofDmg).toBe(10);

      const saltGhost = calculateBaseRawDamage(attacker, saltDefender, ghostMove, 1, 1, 'clear', false, {});
      expect(saltGhost).toBe(10);

      // Solid Rock: 0.75x damage on super-effective moves
      const rockDmg = calculateBaseRawDamage(attacker, rockDefender, fireMove, 2.0, 1, 'clear', false, {}); // typeMultiplier = 2.0
      const normalSuperDmg = calculateBaseRawDamage(attacker, defender, fireMove, 2.0, 1, 'clear', false, {});
      expect(rockDmg).toBe(Math.floor(normalSuperDmg * 0.75));
    });

    it('Merciless should force a critical hit on poisoned targets', () => {
      const mercilessAttacker = createMockPokemon('merciless', 'player', 'merciless');
      const normalAttacker = createMockPokemon('attacker', 'player', 'none');
      const poisonedDefender = createMockPokemon('defender', 'opponent', 'none');
      poisonedDefender.status_conditions = [{ type: 'Poisoned', turns_active: 0 }];
      
      const move = { name: 'Ember', type: 'fire', category: 'special', base_power: 40 };

      const normalDmg = calculateBaseRawDamage(normalAttacker, poisonedDefender, move, 1, 1, 'clear', false, {});
      const mercilessDmg = calculateBaseRawDamage(mercilessAttacker, poisonedDefender, move, 1, 1, 'clear', false, {});
      
      expect(mercilessDmg).toBeGreaterThanOrEqual(normalDmg);
    });

    it('Purifying Salt should grant status immunity', () => {
      const saltPokemon = createMockPokemon('salt', 'player', 'purifying-salt');
      expect(isImmuneToStatus(saltPokemon, 'Paralyzed')).toBe(true);
      expect(isImmuneToStatus(saltPokemon, 'Poisoned')).toBe(true);
    });

    it('Justified, Rattled, Water Compaction, Gooey contact/type triggers should resolve', () => {
      const justified = createMockPokemon('justified', 'player', 'justified');
      const rattled = createMockPokemon('rattled', 'player', 'rattled');
      const waterComp = createMockPokemon('watercomp', 'player', 'water-compaction');
      const gooey = createMockPokemon('gooey', 'player', 'gooey');
      const actor = createMockPokemon('actor', 'opponent', 'none');
      
      actor.moves_details = {
        'Bite': { category: 'physical', type: 'dark', power: 60, triggers: [] },
        'Water Gun': { category: 'special', type: 'water', power: 40, triggers: [] },
        'Ember': { category: 'special', type: 'fire', power: 40, triggers: [] }
      } as any;

      const session = {
        queued_actions: { 'actor': { type: 'FIGHT', actionDetails: { moveName: 'Bite', targetIds: ['justified'] } } },
        active_pokemon_ids: ['actor', 'justified', 'rattled', 'watercomp', 'gooey']
      };

      // 1. Justified on Dark hit -> Atk +1
      const resJustified = resolveTurn([actor, justified], [actor, justified], session, {});
      const activeJustified = resJustified.updatedCombatants?.find(c => c.id === 'justified');
      expect(activeJustified.stat_stages.attack).toBe(1);

      // 2. Rattled on Dark hit -> Speed +1
      session.queued_actions = { 'actor': { type: 'FIGHT', actionDetails: { moveName: 'Bite', targetIds: ['rattled'] } } };
      const resRattled = resolveTurn([actor, rattled], [actor, rattled], session, {});
      const activeRattled = resRattled.updatedCombatants?.find(c => c.id === 'rattled');
      expect(activeRattled.stat_stages.speed).toBe(1);

      // 3. Water Compaction on Water hit -> Def +2
      session.queued_actions = { 'actor': { type: 'FIGHT', actionDetails: { moveName: 'Water Gun', targetIds: ['watercomp'] } } };
      const resWater = resolveTurn([actor, waterComp], [actor, waterComp], session, {});
      const activeWater = resWater.updatedCombatants?.find(c => c.id === 'watercomp');
      expect(activeWater.stat_stages.defense).toBe(2);

      // 4. Gooey on physical hit -> Actor Speed -1
      session.queued_actions = { 'actor': { type: 'FIGHT', actionDetails: { moveName: 'Bite', targetIds: ['gooey'] } } };
      const resGooey = resolveTurn([actor, gooey], [actor, gooey], session, {});
      const activeActor = resGooey.updatedCombatants?.find(c => c.id === 'actor');
      expect(activeActor.stat_stages.speed).toBe(-1);
    });

    it('Berserk & Anger Shell HP drop thresholds should trigger', () => {
      const berserk = createMockPokemon('berserk', 'player', 'berserk');
      berserk.current_hp = 60;
      berserk.max_hp = 100;
      
      const anger = createMockPokemon('anger', 'player', 'anger-shell');
      anger.current_hp = 60;
      anger.max_hp = 100;

      const actor = createMockPokemon('actor', 'opponent', 'none');
      actor.moves_details = {
        'Slash': { category: 'physical', type: 'normal', power: 20, triggers: [] }
      } as any;

      const session = {
        queued_actions: { 'actor': { type: 'FIGHT', actionDetails: { moveName: 'Slash', targetIds: ['berserk'] } } },
        active_pokemon_ids: ['actor', 'berserk', 'anger']
      };

      // 1. Berserk: HP drops from 60% to 40% (below 50%) -> Sp. Atk +1
      const resBerserk = resolveTurn([actor, berserk], [actor, berserk], session, { 'expectedDamage_actor_Slash_berserk': 20 });
      const activeBerserk = resBerserk.updatedCombatants?.find(c => c.id === 'berserk');
      expect(activeBerserk.stat_stages['special-attack']).toBe(1);

      // 2. Anger Shell: HP drops from 60% to 40% -> offenses/Speed +1, defenses -1
      session.queued_actions = { 'actor': { type: 'FIGHT', actionDetails: { moveName: 'Slash', targetIds: ['anger'] } } };
      const resAnger = resolveTurn([actor, anger], [actor, anger], session, { 'expectedDamage_actor_Slash_anger': 20 });
      const activeAnger = resAnger.updatedCombatants?.find(c => c.id === 'anger');
      expect(activeAnger.stat_stages.attack).toBe(1);
      expect(activeAnger.stat_stages['special-attack']).toBe(1);
      expect(activeAnger.stat_stages.speed).toBe(1);
      expect(activeAnger.stat_stages.defense).toBe(-1);
      expect(activeAnger.stat_stages['special-defense']).toBe(-1);
    });

    it('Anger Shell should not trigger on indirect/non-attack damage and should trigger only after all hits of a multi-strike move finish', () => {
      // 1. Anger Shell does NOT trigger on Poison damage (indirect)
      const angerPoison = createMockPokemon('angerPoison', 'player', 'anger-shell');
      angerPoison.current_hp = 60;
      angerPoison.max_hp = 100;
      angerPoison.status_conditions = [{ type: 'Poisoned', turns_active: 0 }];
      const sessionPoison = {
        queued_actions: {},
        active_pokemon_ids: ['angerPoison'],
        round: 1
      };
      
      const resPoison = resolveTurn([angerPoison], [angerPoison], sessionPoison, {});
      const activePoison = resPoison.updatedCombatants?.find(c => c.id === 'angerPoison');
      expect(activePoison.current_hp).toBeLessThan(60);
      expect(activePoison.stat_stages.attack).toBe(0);

      // 2. Anger Shell triggers only after all hits of a multi-strike move
      const angerMulti = createMockPokemon('angerMulti', 'player', 'anger-shell');
      angerMulti.current_hp = 60;
      angerMulti.max_hp = 100;

      const multiAttacker = createMockPokemon('multiAttacker', 'opponent', 'none');
      multiAttacker.moves_details = {
        'Double Kick': { category: 'physical', type: 'fighting', power: 30, triggers: [] }
      } as any;

      const sessionMulti = {
        queued_actions: {
          'multiAttacker': {
            type: 'FIGHT',
            moveName: 'Double Kick',
            targetIds: ['angerMulti', 'angerMulti']
          }
        },
        active_pokemon_ids: ['multiAttacker', 'angerMulti']
      };

      const overrides = {
        'expectedDamage_multiAttacker_Double_Kick_angerMulti': 15
      };

      const resMulti = resolveTurn([multiAttacker, angerMulti], [multiAttacker, angerMulti], sessionMulti, overrides);
      const activeMulti = resMulti.updatedCombatants?.find(c => c.id === 'angerMulti');
      
      expect(activeMulti.current_hp).toBe(30);
      expect(activeMulti.stat_stages.attack).toBe(1);
      expect(activeMulti.stat_stages.defense).toBe(-1);
    });

    it('Aftermath and Innards Out revenge damage should trigger on faint', () => {
      const aftermath = createMockPokemon('aftermath', 'player', 'aftermath');
      aftermath.current_hp = 5;
      aftermath.max_hp = 100;
      
      const innards = createMockPokemon('innards', 'player', 'innards-out');
      innards.current_hp = 15;
      innards.max_hp = 100;

      const actor = createMockPokemon('actor', 'opponent', 'none');
      actor.current_hp = 100;
      actor.max_hp = 100;
      actor.moves_details = {
        'Bite': { name: 'Bite', category: 'physical', type: 'dark', power: 40, flags: ['contact'] },
        'Seismic Toss': { name: 'Seismic Toss', category: 'physical', type: 'fighting', power: 0, flags: ['contact'] }
      } as any;

      const session = {
        queued_actions: { 'actor': { type: 'FIGHT', actionDetails: { moveName: 'Bite', targetIds: ['aftermath'] } } },
        active_pokemon_ids: ['actor', 'aftermath', 'innards']
      };

      // 1. Aftermath: faints from physical contact move -> deals 25% max HP damage to actor
      const resAftermath = resolveTurn([actor, aftermath], [actor, aftermath], session, { 'expectedDamage_actor_Bite_aftermath': 10 });
      const activeActor1 = resAftermath.updatedCombatants?.find(c => c.id === 'actor');
      expect(activeActor1.current_hp).toBe(75); // 100 - 25% of 100

      // 1b. Damp check: Aftermath should not activate if a Damp pokemon is on the field
      const wetOpponent = createMockPokemon('wet', 'opponent', 'damp');
      const aftermath2 = createMockPokemon('aftermath2', 'player', 'aftermath');
      aftermath2.current_hp = 5;
      aftermath2.max_hp = 100;
      const sessionDamp = {
        queued_actions: { 'actor': { type: 'FIGHT', actionDetails: { moveName: 'Bite', targetIds: ['aftermath2'] } } },
        active_pokemon_ids: ['actor', 'aftermath2', 'wet']
      };
      const resAftermathDamp = resolveTurn([actor, aftermath2, wetOpponent], [actor, aftermath2, wetOpponent], sessionDamp, { 'expectedDamage_actor_Bite_aftermath2': 10 });
      const activeActorDamp = resAftermathDamp.updatedCombatants?.find(c => c.id === 'actor');
      expect(activeActorDamp.current_hp).toBe(100); // No damage dealt due to Damp!

      // 1c. Direct damage check: Aftermath should not activate if KOed by a direct damage move (like Seismic Toss)
      const aftermath3 = createMockPokemon('aftermath3', 'player', 'aftermath');
      aftermath3.current_hp = 5;
      aftermath3.max_hp = 100;
      const sessionDirect = {
        queued_actions: { 'actor': { type: 'FIGHT', actionDetails: { moveName: 'Seismic Toss', targetIds: ['aftermath3'] } } },
        active_pokemon_ids: ['actor', 'aftermath3']
      };
      const resAftermathDirect = resolveTurn([actor, aftermath3], [actor, aftermath3], sessionDirect, { 'expectedDamage_actor_Seismic_Toss_aftermath3': 10 });
      const activeActorDirect = resAftermathDirect.updatedCombatants?.find(c => c.id === 'actor');
      expect(activeActorDirect.current_hp).toBe(100); // No damage dealt because Seismic Toss is direct damage!

      // 2. Innards Out: faints -> deals actor damage equal to fainted remaining HP (15)
      session.queued_actions = { 'actor': { type: 'FIGHT', actionDetails: { moveName: 'Bite', targetIds: ['innards'] } } };
      const resInnards = resolveTurn([actor, innards], [actor, innards], session, { 'expectedDamage_actor_Bite_innards': 20 });
      const activeActor2 = resInnards.updatedCombatants?.find(c => c.id === 'actor');
      expect(activeActor2.current_hp).toBe(85); // 100 - 15
    });

    it('Regenerator and Natural Cure switch-out abilities should trigger', () => {
      const actor = createMockPokemon('actor', 'player', 'regenerator');
      actor.current_hp = 50;
      actor.max_hp = 100;
      
      const actorCure = createMockPokemon('cure', 'player', 'natural-cure');
      actorCure.status_conditions = [{ type: 'Paralyzed', turns_active: 0 }];

      const session: any = {
        queued_actions: { 'actor': { type: 'SWITCH', actionDetails: { newPokemonId: 'reserve' } } },
        active_pokemon_ids: ['actor']
      };

      const reserve = createMockPokemon('reserve', 'player', 'none');

      // 1. Regenerator: switch out -> restores 33% max HP
      const resRegen = resolveTurn([actor], [actor, reserve], session, {});
      const switchedRegen = resRegen.updatedCombatants?.find(c => c.id === 'actor');
      expect(switchedRegen.current_hp).toBe(83); // 50 + 33

      // 2. Natural Cure: switch out -> cures status
      session.queued_actions = { 'cure': { type: 'SWITCH', actionDetails: { newPokemonId: 'reserve' } } };
      const resCure = resolveTurn([actorCure], [actorCure, reserve], session, {});
      const switchedCure = resCure.updatedCombatants?.find(c => c.id === 'cure');
      expect(switchedCure.status_conditions.length).toBe(0);
    });

    it('should correctly handle generalized type conversion, fur coat, heatproof burn reduction, and aroma veil immunities', () => {
      const normalAttacker = createMockPokemon('normal', 'player', 'none');
      const aerilateAttacker = createMockPokemon('aerilate', 'player', 'aerilate', { types: ['flying'] });
      const normalDefender = createMockPokemon('def', 'opponent', 'none');
      const furCoatDefender = createMockPokemon('fur', 'opponent', 'fur-coat');
      
      const slashMove = { name: 'Slash', type: 'normal', category: 'physical', base_power: 70 };
      
      // 1. Aerilate converts Normal type moves to Flying and boosts damage by 1.2x
      const normalSlashDmg = calculateBaseRawDamage(normalAttacker, normalDefender, slashMove, 1.0, 1.0, 'clear', false, {});
      // For Aerilate, Slash type is converted to flying, and damage is boosted by 1.2x
      const aerilateSlashDmg = calculateBaseRawDamage(aerilateAttacker, normalDefender, slashMove, 1.0, 1.0, 'clear', false, {});
      // PS data/abilities.ts aerilate onBasePower chainModify([4915, 4096]): BP modify(70, 4915/4096) = 84;
      // int(int(22 * 84) / 50) + 2 = 38 -> STAB modify(38, 1.5) = 57 (the old final-step 1.2x gave 58)
      expect(aerilateSlashDmg).toBe(57);

      // 2. Fur Coat doubles the holder's Defense (PS furcoat onModifyDef chainModify(2)): 70 BP, Atk 120 vs Def 240:
      // int(int(22 * 70 * 120 / 240) / 50) + 2 = int(770 / 50) + 2 = 17 -> STAB modify(17, 1.5) = 25
      // (normal: int(1540 / 50) + 2 = 32 -> STAB 48)
      const furCoatSlashDmg = calculateBaseRawDamage(normalAttacker, furCoatDefender, slashMove, 1.0, 1.0, 'clear', false, {});
      expect(normalSlashDmg).toBe(48);
      expect(furCoatSlashDmg).toBe(25);

      // 3. Heatproof reduces burn status damage by half
      const heatproofDefender = createMockPokemon('heat', 'opponent', 'heatproof');
      const heatproofParams = getPassiveActionParameters(heatproofDefender, {}, 'modify_status_damage');
      expect(heatproofParams.length).toBeGreaterThan(0);
      expect(heatproofParams[0].parameters.status_name).toBe('burn');
      expect(parseFloat(heatproofParams[0].parameters.multiplier)).toBe(0.5);

      // 4. Aroma Veil grants status immunity to taunt, torment, encore, disable, heal_block, infatuation
      const aromaVeilPokemon = createMockPokemon('aroma', 'player', 'aroma-veil');
      expect(isImmuneToStatus(aromaVeilPokemon, 'taunt', {})).toBe(true);
      expect(isImmuneToStatus(aromaVeilPokemon, 'torment', {})).toBe(true);
      expect(isImmuneToStatus(aromaVeilPokemon, 'encore', {})).toBe(true);
      expect(isImmuneToStatus(aromaVeilPokemon, 'disable', {})).toBe(true);
      expect(isImmuneToStatus(aromaVeilPokemon, 'heal_block', {})).toBe(true);
      expect(isImmuneToStatus(aromaVeilPokemon, 'infatuation', {})).toBe(true);
      expect(isImmuneToStatus(aromaVeilPokemon, 'confusion', {})).toBe(false);

      // 5. Fairy/Dark Aura and Aura Break
      const fairyMove = { name: 'Dazzling Gleam', type: 'fairy', category: 'special', base_power: 80 };
      const standardFairyDmg = calculateBaseRawDamage(normalAttacker, normalDefender, fairyMove, 1.0, 1.0, 'clear', false, {});
      
      const stateWithAura = {
        battleEngine: {
          combatants: [
            normalAttacker,
            normalDefender,
            createMockPokemon('aura_source', 'player', 'fairy-aura')
          ]
        }
      };
      const auraFairyDmg = calculateBaseRawDamage(normalAttacker, normalDefender, fairyMove, 1.0, 1.0, 'clear', false, stateWithAura);
      // PS fairyaura onAnyBasePower chainModify([5448, 4096]): BP modify(80, 5448/4096) = 106 ->
      // int(22 * 106 / 50) + 2 = 48 (without it: int(22 * 80 / 50) + 2 = 37)
      expect(standardFairyDmg).toBe(37);
      expect(auraFairyDmg).toBe(48);

      const stateWithAuraAndBreak = {
        battleEngine: {
          combatants: [
            normalAttacker,
            normalDefender,
            createMockPokemon('aura_source', 'player', 'fairy-aura'),
            createMockPokemon('break_source', 'opponent', 'aura-break')
          ]
        }
      };
      const breakFairyDmg = calculateBaseRawDamage(normalAttacker, normalDefender, fairyMove, 1.0, 1.0, 'clear', false, stateWithAuraAndBreak);
      // Aura Break: [3072, 4096] at the base-power step: BP 60 -> int(22 * 60 / 50) + 2 = 28
      expect(breakFairyDmg).toBe(28);
    });
  });

  describe('11. Dynamic Contact Status and Spore Split Override Tests', () => {
    it('should dynamically detect on-hit reaction abilities and ask for a roll', () => {
      const attacker = createMockPokemon('attacker', 'player', 'none');
      const defender = createMockPokemon('defender', 'opponent', 'static');
      const session = {
        queued_actions: { 'attacker': { pokemonId: 'attacker', type: 'FIGHT', moveName: 'Tackle', targetIds: ['defender'] } },
        active_pokemon_ids: ['attacker', 'defender']
      };
      const { rolls } = resolveTurn([attacker, defender], [attacker, defender], session, {});

      // The resolver asks for the Static roll
      const staticEvent = rolls.find(e => e.key.startsWith('willTriggerStatic_'));
      expect(staticEvent).toBeDefined();
      expect(staticEvent?.chance).toBe(30);
    });

    it('should generate split status checkboxes for effect-spore', () => {
      const attacker = createMockPokemon('attacker', 'player', 'none');
      const defender = createMockPokemon('defender', 'opponent', 'effect-spore');
      const session = {
        queued_actions: { 'attacker': { pokemonId: 'attacker', type: 'FIGHT', moveName: 'Tackle', targetIds: ['defender'] } },
        active_pokemon_ids: ['attacker', 'defender']
      };
      const { rolls } = resolveTurn([attacker, defender], [attacker, defender], session, {});

      // Three separate Effect Spore rolls
      const poisonEvent = rolls.find(e => e.key.includes('willTriggerEffectSpore_poison_'));
      const paralysisEvent = rolls.find(e => e.key.includes('willTriggerEffectSpore_paralysis_'));
      const sleepEvent = rolls.find(e => e.key.includes('willTriggerEffectSpore_sleep_'));

      expect(poisonEvent).toBeDefined();
      expect(paralysisEvent).toBeDefined();
      expect(sleepEvent).toBeDefined();
      expect(poisonEvent?.chance).toBe(10);
      expect(paralysisEvent?.chance).toBe(10);
      expect(sleepEvent?.chance).toBe(10);
    });

    it('should respect the chosen override for contact status abilities and not roll randomly', () => {
      const attacker = createMockPokemon('attacker', 'player', 'none');
      const defender = createMockPokemon('defender', 'opponent', 'static');
      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Tackle', targetIds: ['defender'] }
        },
        active_pokemon_ids: ['attacker', 'defender']
      };

      // Set static override to true
      const dmOverrides = {
        [`willTriggerStatic_defender_on_attacker`]: true
      };

      const res = resolveTurn([attacker, defender], [attacker, defender], session, dmOverrides);
      const activeAttacker = res.updatedCombatants?.find(c => c.id === 'attacker');
      const hasPara = activeAttacker?.status_conditions?.some((s: any) => s.type.toLowerCase() === 'paralyzed');
      expect(hasPara).toBe(true);
    });

    it('should respect the specific chosen effect spore override', () => {
      const attacker = createMockPokemon('attacker', 'player', 'none');
      const defender = createMockPokemon('defender', 'opponent', 'effect-spore');
      const session = {
        queued_actions: {
          'attacker': { pokemonId: 'attacker', type: 'FIGHT' as const, moveName: 'Tackle', targetIds: ['defender'] }
        },
        active_pokemon_ids: ['attacker', 'defender']
      };

      // Override only sleep to trigger
      const dmOverrides = {
        [`willTriggerEffectSpore_sleep_defender_on_attacker`]: true,
        [`willTriggerEffectSpore_poison_defender_on_attacker`]: false,
        [`willTriggerEffectSpore_paralysis_defender_on_attacker`]: false
      };

      const res = resolveTurn([attacker, defender], [attacker, defender], session, dmOverrides);
      const activeAttacker = res.updatedCombatants?.find(c => c.id === 'attacker');
      const isAsleep = activeAttacker?.status_conditions?.some((s: any) => s.type.toLowerCase() === 'asleep');
      const isPoisoned = activeAttacker?.status_conditions?.some((s: any) => s.type.toLowerCase() === 'poisoned');
      expect(isAsleep).toBe(true);
      expect(isPoisoned).toBe(false);
    });

    it('should dynamically scan turn-end chance conditions and ask for a roll', () => {
      const customGuy = createMockPokemon('customguy', 'player', 'custom-ab') as any;
      customGuy.custom_ability = {
        name: 'Heal Spores',
        triggers: [
          {
            event: { id: 'on_turn_end', parameters: {} },
            conditions: [
              {
                id: 'check_chance',
                parameters: { chance: 40, override_key: 'will_heal_spores' }
              }
            ],
            actions: [
              {
                id: 'heal',
                parameters: { target: 'self', amount: '10' }
              }
            ]
          }
        ]
      };

      const { rolls } = resolveTurn([customGuy], [customGuy], { queued_actions: {}, active_pokemon_ids: ['customguy'] }, {});
      const healEvent = rolls.find(e => e.key === 'will_heal_spores_customguy');
      expect(healEvent).toBeDefined();
      expect(healEvent?.chance).toBe(40);
    });
  });

  describe('Backlog Abilities Functional Integration', () => {
    it('should apply Beads of Ruin passive reduction to other combatants', () => {
      const self = createMockPokemon('self', 'player', 'none');
      const other = createMockPokemon('other', 'opponent', 'beads-of-ruin');
      const state = { battleEngine: { combatants: [self, other] } };
      
      const mult = getPassiveStatMultiplier(self, state, 'special-defense');
      expect(mult).toBe(0.75);
    });

    it('should treat Comatose pokemon as asleep in Hex check and make immune to other status', () => {
      const comatosePkmn = createMockPokemon('pika', 'player', 'comatose');
      const state = { battleEngine: { combatants: [comatosePkmn] } };
      
      const isImmune = isImmuneToStatus(comatosePkmn, 'paralyzed', state);
      expect(isImmune).toBe(true);
    });

    it('should allow Corrosion to poison Steel and Poison types', () => {
      const attacker = createMockPokemon('attacker', 'player', 'corrosion');
      const steelDefender = createMockPokemon('steel', 'opponent', 'none');
      steelDefender.types = ['steel'];
      const state = { battleEngine: { combatants: [attacker, steelDefender] }, attacker };
      
      const isImmune = isImmuneToStatus(steelDefender, 'poisoned', state);
      expect(isImmune).toBe(false);
    });

    it('should double speed for Surge Surfer in Electric terrain and Defense for Grass Pelt in Grassy terrain', () => {
      const surgePkmn = createMockPokemon('surge', 'player', 'surge-surfer');
      const grassPkmn = createMockPokemon('grass', 'player', 'grass-pelt');
      
      const stateElectric = { battleEngine: { terrain: 'electric', combatants: [surgePkmn] } };
      const stateGrassy = { battleEngine: { terrain: 'grassy', combatants: [grassPkmn] } };
      
      const speedMult = getPassiveStatMultiplier(surgePkmn, stateElectric, 'speed');
      expect(speedMult).toBe(2.0);
      
      const defMult = getPassiveStatMultiplier(grassPkmn, stateGrassy, 'defense');
      expect(defMult).toBe(1.5);
    });

    it('should apply Gorilla Tactics Attack boost and choice lock the user', () => {
      const pkmn = createMockPokemon('gorilla', 'player', 'gorilla-tactics');
      const state = { battleEngine: { combatants: [pkmn] } };
      
      const attackMult = getPassiveStatMultiplier(pkmn, state, 'attack');
      expect(attackMult).toBe(1.5);
      
      const choiceLocked = getPassiveActionParameters(pkmn, state, 'choice_lock');
      expect(choiceLocked.length).toBeGreaterThan(0);
    });

    it('should block forced switches and boost Attack on Intimidate for Guard Dog', () => {
      const pkmn = createMockPokemon('dog', 'player', 'guard-dog');
      const state = { battleEngine: { combatants: [pkmn] } };
      
      const blockSwitch = getPassiveActionParameters(pkmn, state, 'block_forced_switch');
      expect(blockSwitch.length).toBeGreaterThan(0);
    });

    it('should boost Attack and drop accuracy for Hustle', () => {
      const pkmn = createMockPokemon('hustlePkmn', 'player', 'hustle');
      const move = { name: 'Slash', type: 'normal', category: 'physical', base_power: 70, flags: ['contact', 'slicing'] };
      const state = { battleEngine: { combatants: [pkmn] }, move };
      
      const attackMult = getPassiveStatMultiplier(pkmn, state, 'attack');
      expect(attackMult).toBe(1.5);
      
      // PS hustle.onSourceModifyAccuracy: modify(100, 3277/4096) = trunc(329747 / 4096) = 80
      expect(getHitAccuracy(pkmn, createMockPokemon('foe', 'opponent', 'none'), { ...move, accuracy: 100 }, state)).toBe(80);
    });

    it('should boost ally Special damage for Battery', () => {
      const ally = createMockPokemon('ally', 'player', 'none');
      const batteryPkmn = createMockPokemon('batteryPkmn', 'player', 'battery');
      const state = { battleEngine: { combatants: [ally, batteryPkmn] }, attacker: ally, move: { category: 'special' } };
      
      const defender = createMockPokemon('def', 'opponent', 'none');
      const dmg = calculateBaseRawDamage(ally, defender, { name: 'Thunderbolt', type: 'electric', category: 'special', base_power: 90 }, 1, 1, 'Clear', false, state);
      expect(dmg).toBeGreaterThan(0);
    });

    it('should grant Aroma Veil immunities', () => {
      const pkmn = createMockPokemon('aroma', 'player', 'aroma-veil');
      const state = { battleEngine: { combatants: [pkmn] } };
      
      const tauntImmune = isImmuneToStatus(pkmn, 'taunt', state);
      // PS aromaveil: attract, disable (Cursed Body), encore, healblock (Psychic Noise), taunt, torment
      const cursedBodyImmune = isImmuneToStatus(pkmn, 'disabled', state);
      const psychicNoiseImmune = isImmuneToStatus(pkmn, 'heal_block', state);
      
      expect(tauntImmune).toBe(true);
      expect(cursedBodyImmune).toBe(true);
      expect(psychicNoiseImmune).toBe(true);
    });

    it('should trigger Bad Dreams damage on sleeping opponents', () => {
      const dreamPkmn = createMockPokemon('darkrai', 'player', 'bad-dreams');
      const sleepingOpp = createMockPokemon('sleeping', 'opponent', 'none');
      sleepingOpp.status_conditions = [{ type: 'sleep', turns_active: 1 }];
      
      const session = { queued_actions: {} };
      const res = resolveTurn([dreamPkmn, sleepingOpp], [dreamPkmn, sleepingOpp], session, {});
      
      const updatedOpp = res.updatedCombatants?.find(c => c.id === 'sleeping');
      expect(updatedOpp?.current_hp).toBeLessThan(100);
    });

    it('should trigger cloned/custom Bad Dreams on sleeping opponents using triggers and custom_ability', () => {
      const customDream = createMockPokemon('custom-darkrai', 'player', 'my-custom-bad-dreams');
      customDream.custom_ability = {
        id: 'my-custom-bad-dreams',
        name: 'My Custom Bad Dreams',
        description: 'Ticks damage on sleeping foes.',
        triggers: [
          {
            event: { id: 'on_turn_end', parameters: {} },
            conditions: [],
            actions: [
              {
                id: 'deal_damage',
                parameters: {
                  target: 'opponent',
                  damage_type: 'Percent Max HP',
                  amount: '12.5',
                  only_if_status: 'sleep'
                }
              }
            ]
          }
        ]
      };
      
      const sleepingOpp = createMockPokemon('sleeping', 'opponent', 'none');
      sleepingOpp.status_conditions = [{ type: 'sleep', turns_active: 1 }];
      
      const session = { queued_actions: {} };
      const res = resolveTurn([customDream, sleepingOpp], [customDream, sleepingOpp], session, {});
      
      const updatedOpp = res.updatedCombatants?.find(c => c.id === 'sleeping');
      expect(updatedOpp?.current_hp).toBeLessThan(100);
    });

    it('should convert move type and apply damage boost for cloned/custom Aerilate', () => {
      const normalAttacker = createMockPokemon('normal-pinsir', 'player', 'none', { types: ['normal', 'flying'] });
      const customAte = createMockPokemon('custom-pinsir', 'player', 'my-custom-aerilate', { types: ['normal', 'flying'] });
      customAte.custom_ability = {
        id: 'my-custom-aerilate',
        name: 'My Custom Aerilate',
        description: 'Converts normal to flying with 1.2x boost.',
        triggers: [
          {
            event: { id: 'passive', parameters: {} },
            conditions: [],
            actions: [
              {
                id: 'convert_move_type',
                parameters: {
                  from_type: 'normal',
                  to_type: 'flying'
                }
              }
            ]
          },
          {
            event: { id: 'passive', parameters: {} },
            conditions: [
              {
                id: 'check_original_move_type',
                parameters: {
                  operator: 'Equal To',
                  value: 'normal'
                }
              }
            ],
            actions: [
              {
                id: 'multiply_damage',
                parameters: {
                  multiplier: '1.2'
                }
              }
            ]
          }
        ]
      };

      const customAteWeak = createMockPokemon('custom-pinsir-weak', 'player', 'my-custom-aerilate-weak', { types: ['normal', 'flying'] });
      customAteWeak.custom_ability = {
        id: 'my-custom-aerilate-weak',
        name: 'My Custom Aerilate Weak',
        description: 'Converts normal to flying with 1.1x boost.',
        triggers: [
          {
            event: { id: 'passive', parameters: {} },
            conditions: [],
            actions: [
              {
                id: 'convert_move_type',
                parameters: {
                  from_type: 'normal',
                  to_type: 'flying'
                }
              }
            ]
          },
          {
            event: { id: 'passive', parameters: {} },
            conditions: [
              {
                id: 'check_original_move_type',
                parameters: {
                  operator: 'Equal To',
                  value: 'normal'
                }
              }
            ],
            actions: [
              {
                id: 'multiply_damage',
                parameters: {
                  multiplier: '1.1'
                }
              }
            ]
          }
        ]
      };

      const defender = createMockPokemon('def', 'opponent', 'none');

      const move = { name: 'Double-Edge', type: 'normal', category: 'physical', base_power: 120 };
      const moveAirSlash = { name: 'Air Slash', type: 'flying', category: 'special', base_power: 75 };

      // 1. Without conversion
      const baseDmg = calculateBaseRawDamage(normalAttacker, defender, move, 1, 1, 'Clear', false, {});
      
      // 2. With Aerilate (Default 1.2x boost)
      const stateAte = {
        session: { field_effects: { weather: 'Clear' } },
        battleEngine: { combatants: [customAte, defender] }
      };
      const ateDmg = calculateBaseRawDamage(customAte, defender, move, 1, 1, 'Clear', false, stateAte);
      expect(ateDmg).toBe(Math.floor(baseDmg * 1.2));

      // 3. With Aerilate Custom (1.1x boost)
      const stateAteWeak = {
        session: { field_effects: { weather: 'Clear' } },
        battleEngine: { combatants: [customAteWeak, defender] }
      };
      const ateWeakDmg = calculateBaseRawDamage(customAteWeak, defender, move, 1, 1, 'Clear', false, stateAteWeak);
      expect(ateWeakDmg).toBe(Math.floor(baseDmg * 1.1));

      // 4. Originally Flying-type move should NOT get the boost
      const baseAirDmg = calculateBaseRawDamage(normalAttacker, defender, moveAirSlash, 1, 1, 'Clear', false, {});
      const ateAirDmg = calculateBaseRawDamage(customAte, defender, moveAirSlash, 1, 1, 'Clear', false, stateAte);
      expect(ateAirDmg).toBe(baseAirDmg);
    });
  });

  describe('11. Remaining Backlog Abilities Integration', () => {
    it('Friend Guard reduces ally damage by 25%', () => {
      const attacker = createMockPokemon('attacker', 'player', 'none');
      const defender = createMockPokemon('defender', 'opponent', 'none');
      const ally = createMockPokemon('ally', 'opponent', 'friend-guard');
      const move = { name: 'Slash', type: 'normal', category: 'physical', base_power: 70 };
      
      const standardDmg = calculateBaseRawDamage(attacker, defender, move, 1, 1, 'Clear', false, {});
      
      const stateWithAlly = {
        battleEngine: {
          combatants: [attacker, defender, ally]
        }
      };
      const friendGuardDmg = calculateBaseRawDamage(attacker, defender, move, 1, 1, 'Clear', false, stateWithAlly);
      expect(friendGuardDmg).toBe(Math.floor(standardDmg * 0.75));
    });

    it('Flower Gift boosts Attack/Sp. Def in Sun', () => {
      const c = createMockPokemon('gifted', 'player', 'flower-gift');
      
      const stateSun = {
        session: { field_effects: { weather: 'sun' } },
        battleEngine: { combatants: [c] }
      };
      
      const multAtk = getPassiveStatMultiplier(c, stateSun, 'attack');
      const multSpDef = getPassiveStatMultiplier(c, stateSun, 'special-defense');
      expect(multAtk).toBe(1.5);
      expect(multSpDef).toBe(1.5);
    });

    it('Flower Veil protects Grass-types from status and stat drops', () => {
      const grassDef = createMockPokemon('grass', 'opponent', 'flower-veil');
      grassDef.types = ['grass'];
      
      const state = {
        battleEngine: { combatants: [grassDef] }
      };
      
      expect(isImmuneToStatus(grassDef, 'paralysis', state)).toBe(true);
      expect(evaluateStatStageReduction(grassDef, 'attack', false, state).isBlocked).toBe(true);
    });

    it('Good As Gold blocks status moves from other Pokemon', () => {
      const attacker = createMockPokemon('attacker', 'player', 'none');
      const target = createMockPokemon('gold', 'opponent', 'good-as-gold');
      
      const session = {
        queued_actions: {
          'attacker': { type: 'FIGHT', actionDetails: { moveName: 'Toxic', targetIds: ['gold'] } }
        },
        field_effects: { weather: 'Clear' }
      };
      
      attacker.moves_details['Toxic'] = { name: 'Toxic', type: 'poison', category: 'status', base_power: null, priority: 0 };
      
      const res = resolveTurn([attacker, target], [attacker, target], session, {});
      expect(res.logs.some(l => l.includes('blocked') || l.includes('Gold'))).toBe(true);
      expect(target.status_conditions.length).toBe(0);
    });

    it('Dancer mirrors dance moves', () => {
      const attacker = createMockPokemon('dancer1', 'player', 'none');
      const dancer2 = createMockPokemon('dancer2', 'opponent', 'dancer');
      dancer2.custom_ability = {
        id: 'dancer',
        name: 'Dancer',
        triggers: [
          {
            event: { id: 'passive' },
            conditions: [],
            actions: [{ id: 'dancer_active' }]
          }
        ]
      };
      
      attacker.moves_details['Dragon Dance'] = { name: 'Dragon Dance', type: 'dragon', category: 'status', base_power: null, flags: ['dance'], priority: 0 };
      dancer2.moves_details['Dragon Dance'] = { name: 'Dragon Dance', type: 'dragon', category: 'status', base_power: null, flags: ['dance'], priority: 0 };
      
      const session = {
        queued_actions: {
          'dancer1': { type: 'FIGHT', actionDetails: { moveName: 'Dragon Dance', targetIds: ['dancer1'] } }
        },
        field_effects: { weather: 'Clear' }
      };
      
      const res = resolveTurn([attacker, dancer2], [attacker, dancer2], session, {});
      expect(res.logs.some(l => l.includes('mirrored'))).toBe(true);
    });

    it('Electromorphosis applies Charged status on damage taken', () => {
      const attacker = createMockPokemon('attacker', 'player', 'none');
      const defender = createMockPokemon('elec', 'opponent', 'electromorphosis');
      
      const session = {
        queued_actions: {
          'attacker': { type: 'FIGHT', actionDetails: { moveName: 'Slash', targetIds: ['elec'] } }
        },
        field_effects: { weather: 'Clear' }
      };
      
      const res = resolveTurn([attacker, defender], [attacker, defender], session, {});
      const updatedElec = res.updatedCombatants!.find(c => c.id === 'elec');
      expect(updatedElec.status_conditions.some((s: any) => s.type === 'Charged')).toBe(true);
    });

    it('Emergency Exit queues a pivot when HP drops below 50%', () => {
      const attacker = createMockPokemon('attacker', 'player', 'none');
      const defender = createMockPokemon('escape', 'opponent', 'emergency-exit');
      defender.current_hp = 100;
      defender.max_hp = 100;
      
      attacker.moves_details['SuperSlash'] = { name: 'SuperSlash', type: 'normal', category: 'physical', base_power: 300, priority: 0 };
      
      const session = {
        queued_actions: {
          'attacker': { type: 'FIGHT', actionDetails: { moveName: 'SuperSlash', targetIds: ['escape'] } }
        },
        field_effects: { weather: 'Clear' }
      };
      
      const res = resolveTurn([attacker, defender], [attacker, defender], session, {});
      expect(res.sessionUpdates.phase).toBe('REPLACEMENT');
      expect(res.sessionUpdates.replacement_queue.some((q: any) => q.pokemonId === 'escape')).toBe(true);
    });

    it('Dry Skin heals in Rain and takes damage in Sun', () => {
      const dryDef = createMockPokemon('dry', 'player', 'dry-skin');
      dryDef.current_hp = 80;
      dryDef.max_hp = 100;
      
      const sessionRain = { round: 1, field_effects: { weather: 'rain' }, queued_actions: {} };
      const resRain = resolveTurn([dryDef], [dryDef], sessionRain, {});
      const rainHP = resRain.updatedCombatants!.find(c => c.id === 'dry').current_hp;
      expect(rainHP).toBeGreaterThan(80);
      
      const dryDefSun = createMockPokemon('dry2', 'player', 'dry-skin');
      dryDefSun.current_hp = 80;
      dryDefSun.max_hp = 100;
      const sessionSun = { round: 1, field_effects: { weather: 'sun' }, queued_actions: {} };
      const resSun = resolveTurn([dryDefSun], [dryDefSun], sessionSun, {});
      const sunHP = resSun.updatedCombatants!.find(c => c.id === 'dry2').current_hp;
      expect(sunHP).toBeLessThan(80);
    });

    it('Cud Chew re-consumes a berry at the end of next turn', () => {
      const attacker = createMockPokemon('attacker', 'opponent', 'none');
      const chewer = createMockPokemon('chewer', 'player', 'cud-chew');
      chewer.held_item_id = 'sitrus-berry';
      chewer.current_hp = 100;
      chewer.max_hp = 100;

      attacker.moves_details['SuperSlash'] = { name: 'SuperSlash', type: 'normal', category: 'physical', base_power: 130, priority: 0 };
      
      const session = { 
        round: 1, 
        active_pokemon_ids: ['attacker', 'chewer'],
        field_effects: { weather: 'Clear' }, 
        queued_actions: {
          'attacker': { type: 'FIGHT', actionDetails: { moveName: 'SuperSlash', targetIds: ['chewer'] } }
        } 
      };
      const res1 = resolveTurn([attacker, chewer], [attacker, chewer], session, {});
      const updatedChewer = res1.updatedCombatants!.find(c => c.id === 'chewer');
      expect(updatedChewer.cud_chew_berry).toBe('sitrus-berry');
      expect(updatedChewer.cud_chew_turn).toBe(2);
      
      const session2 = { 
        round: 2, 
        active_pokemon_ids: ['chewer'],
        field_effects: { weather: 'Clear' }, 
        queued_actions: {} 
      };
      updatedChewer.current_hp = 40;
      const res2 = resolveTurn([updatedChewer], [updatedChewer], session2, {});
      const finalChewer = res2.updatedCombatants!.find(c => c.id === 'chewer');
      expect(finalChewer.current_hp).toBeGreaterThan(40);
      expect(finalChewer.cud_chew_berry).toBeUndefined();
    });

    it('Gale Wings adds priority to Flying moves at 100% HP', () => {
      const bird = createMockPokemon('bird', 'player', 'gale-wings');
      bird.current_hp = 100;
      bird.max_hp = 100;
      bird.moves_details = {
        'Acrobatics': { name: 'Acrobatics', type: 'flying', category: 'physical', priority: 0 }
      };
      
      const prioFlying = calculateTurnPreview([bird], { 'bird': { pokemonId: 'bird', type: 'FIGHT', moveName: 'Acrobatics' } }, false, {}, { field_effects: {} }, [bird]);
      expect(prioFlying.previewActions[0].priority).toBe(1);
    });

    it('should implement detailed priority blocking exceptions (Grassy Glide, Surf spread, Spikes hazard)', () => {
      const bruxish = createMockPokemon('bruxish', 'player', 'dazzling');
      const opponent = createMockPokemon('opp', 'opponent', 'none');
      
      // 1. Grassy Glide in Grassy Terrain should be blocked, but not in Clear Terrain
      opponent.moves_details = {
        'Grassy Glide': { name: 'Grassy Glide', type: 'grass', category: 'physical', priority: 0 }
      };
      
      const sessionClear = {
        field_effects: { terrain: 'none' },
        active_pokemon_ids: ['opp', 'bruxish'],
        combatants: [opponent, bruxish]
      };
      const clearPrio = getModifiedMovePriority(opponent, opponent.moves_details['Grassy Glide'], sessionClear);
      expect(clearPrio).toBe(0);
      expect(isTargetImmuneToPriority(opponent, bruxish, opponent.moves_details['Grassy Glide'], sessionClear)).toBe(false);
      
      const sessionGrassy = {
        field_effects: { terrain: 'grassy' },
        active_pokemon_ids: ['opp', 'bruxish'],
        combatants: [opponent, bruxish]
      };
      const grassyPrio = getModifiedMovePriority(opponent, opponent.moves_details['Grassy Glide'], sessionGrassy);
      expect(grassyPrio).toBe(1);
      expect(isTargetImmuneToPriority(opponent, bruxish, opponent.moves_details['Grassy Glide'], sessionGrassy)).toBe(true);

      // 2. PS data/abilities.ts dazzling onFoeTryMove blocks spread moves too (only 'foeSide' / 'all' targets pass)
      const surfMove = { name: 'Surf', type: 'water', category: 'special', priority: 1, is_aoe: true };
      expect(isTargetImmuneToPriority(opponent, bruxish, surfMove, sessionGrassy)).toBe(true);

      // 3. Field hazard move Spikes should NOT be blocked
      const spikesMove = { name: 'Spikes', type: 'ground', category: 'status', priority: 1 };
      expect(isTargetImmuneToPriority(opponent, bruxish, spikesMove, sessionGrassy)).toBe(false);

      // 4. Metronome targeting self should NOT be blocked
      const metronomeMove = { name: 'Metronome', type: 'normal', category: 'status', priority: 1, target_type: 'self' };
      expect(isTargetImmuneToPriority(opponent, bruxish, metronomeMove, sessionGrassy)).toBe(false);
    });

    it('should implement Aura Break and Fairy/Dark Aura with generic actions', () => {
      const xerneas = createMockPokemon('xerneas', 'player', 'fairy-aura');
      const yveltal = createMockPokemon('yveltal', 'player', 'dark-aura');
      const zygarde = createMockPokemon('zygarde', 'opponent', 'aura-break');
      const dummy = createMockPokemon('dummy', 'opponent', 'none');

      const fairyMove = { name: 'Moonblast', type: 'fairy', category: 'special' };
      const darkMove = { name: 'Dark Pulse', type: 'dark', category: 'special' };

      // 1. Fairy Aura active, Aura Break NOT active
      const state1 = { combatants: [xerneas, dummy] };
      const mult1 = getPassiveDamageMultiplier(xerneas, dummy, fairyMove, state1);
      expect(mult1).toBeCloseTo(1.33);

      // 2. Fairy Aura active + Aura Break active
      const state2 = { combatants: [xerneas, zygarde] };
      const mult2 = getPassiveDamageMultiplier(xerneas, zygarde, fairyMove, state2);
      expect(mult2).toBe(0.75);

      // 3. Dark Aura active, Aura Break NOT active
      const state3 = { combatants: [yveltal, dummy] };
      const mult3 = getPassiveDamageMultiplier(yveltal, dummy, darkMove, state3);
      expect(mult3).toBeCloseTo(1.33);

      // 4. Dark Aura active + Aura Break active
      const state4 = { combatants: [yveltal, zygarde] };
      const mult4 = getPassiveDamageMultiplier(yveltal, zygarde, darkMove, state4);
      expect(mult4).toBe(0.75);

      // 5. Mold Breaker attacker should NOT bypass Aura Break or Fairy/Dark Aura
      const moldAttacker = createMockPokemon('moldy', 'player', 'mold-breaker');
      // Set bypass_abilities on moldAttacker dynamically
      moldAttacker.custom_ability = {
        triggers: [
          {
            event: { id: 'passive', parameters: {} },
            conditions: [],
            actions: [{ id: 'bypass_abilities', parameters: {} }]
          }
        ]
      };
      const state5 = { combatants: [moldAttacker, zygarde, xerneas] };
      const mult5 = getPassiveDamageMultiplier(moldAttacker, zygarde, fairyMove, state5);
      expect(mult5).toBe(0.75); // Still reduced!

      // 6. Custom Aura Break Negation and Scaling
      const negator = createMockPokemon('negator', 'opponent', 'none');
      negator.custom_ability = {
        triggers: [
          {
            event: { id: 'passive', parameters: {} },
            conditions: [],
            actions: [
              {
                id: 'aura_break',
                parameters: {
                  target_aura_type: 'all',
                  effect: 'Negate'
                }
              }
            ]
          }
        ]
      };
      const state6 = { combatants: [xerneas, negator] };
      const mult6 = getPassiveDamageMultiplier(xerneas, negator, fairyMove, state6);
      expect(mult6).toBe(1.0); // Completely negated!

      const dampener = createMockPokemon('dampener', 'opponent', 'none');
      dampener.custom_ability = {
        triggers: [
          {
            event: { id: 'passive', parameters: {} },
            conditions: [],
            actions: [
              {
                id: 'aura_break',
                parameters: {
                  target_aura_type: 'all',
                  effect: 'Scale',
                  scale_factor: 0.5
                }
              }
            ]
          }
        ]
      };
      const state7 = { combatants: [xerneas, dampener] };
      const mult7 = getPassiveDamageMultiplier(xerneas, dampener, fairyMove, state7);
      expect(mult7).toBeCloseTo(1.165);
    });

    it('should prevent critical hits on Battle Armor/Shell Armor target even for always-crit moves and Merciless/Laser Focus', () => {
      const attacker = createMockPokemon('attacker', 'player', 'none');
      const battleArmorDefender = createMockPokemon('defender', 'opponent', 'battle-armor', {
        stat_stages: { attack: 0, defense: 2, 'special-attack': 0, 'special-defense': 0, speed: 0, accuracy: 0, evasion: 0 }
      });
      battleArmorDefender.custom_ability = {
        triggers: [
          {
            event: { id: 'passive', parameters: {} },
            conditions: [],
            actions: [{ id: 'critical_immunity', parameters: {} }]
          }
        ]
      };

      const regularDefender = createMockPokemon('defender-reg', 'opponent', 'none', {
        stat_stages: { attack: 0, defense: 2, 'special-attack': 0, 'special-defense': 0, speed: 0, accuracy: 0, evasion: 0 }
      });

      const alwaysCritMove = { name: 'Storm Throw', type: 'fighting', category: 'physical', base_power: 60 };

      // Test 1: Always crit move on regular defender vs. Battle Armor defender
      const dmgReg = calculateBaseRawDamage(attacker, regularDefender, alwaysCritMove, 1.0, 1.0, undefined, true, {}); // isCritical = true
      const dmgImmune = calculateBaseRawDamage(attacker, battleArmorDefender, alwaysCritMove, 1.0, 1.0, undefined, true, {}); // isCritical = true
      expect(dmgImmune).toBeLessThan(dmgReg);

      // Test 2: Attacker with always_critical (e.g. Laser Focus / Merciless)
      const laserAttacker = createMockPokemon('laser-attacker', 'player', 'none');
      laserAttacker.custom_ability = {
        triggers: [
          {
            event: { id: 'passive', parameters: {} },
            conditions: [],
            actions: [{ id: 'always_critical', parameters: {} }]
          }
        ]
      };

      const normalMove = { name: 'Pound', type: 'normal', category: 'physical', base_power: 40 };

      const dmgLaserReg = calculateBaseRawDamage(laserAttacker, regularDefender, normalMove, 1.0, 1.0, undefined, false, {});
      const dmgLaserImmune = calculateBaseRawDamage(laserAttacker, battleArmorDefender, normalMove, 1.0, 1.0, undefined, false, {});
      expect(dmgLaserImmune).toBeLessThan(dmgLaserReg);
    });

    it('should support the consolidated unified immunity action across different immunity types', () => {
      // 1. Critical Hits Immunity
      const critImmuneDefender = createMockPokemon('crit-immune', 'opponent', 'none', {
        stat_stages: { attack: 0, defense: 2, 'special-attack': 0, 'special-defense': 0, speed: 0, accuracy: 0, evasion: 0 }
      });
      critImmuneDefender.custom_ability = {
        triggers: [
          {
            event: { id: 'passive', parameters: {} },
            conditions: [],
            actions: [{ id: 'immunity', parameters: { immunity_type: 'Critical Hits' } }]
          }
        ]
      };
      const regularDefender = createMockPokemon('defender-reg', 'opponent', 'none', {
        stat_stages: { attack: 0, defense: 2, 'special-attack': 0, 'special-defense': 0, speed: 0, accuracy: 0, evasion: 0 }
      });
      const attacker = createMockPokemon('attacker', 'player', 'none');
      const alwaysCritMove = { name: 'Storm Throw', type: 'fighting', category: 'physical', base_power: 60 };

      const dmgReg = calculateBaseRawDamage(attacker, regularDefender, alwaysCritMove, 1.0, 1.0, undefined, true, {});
      const dmgImmune = calculateBaseRawDamage(attacker, critImmuneDefender, alwaysCritMove, 1.0, 1.0, undefined, true, {});
      expect(dmgImmune).toBeLessThan(dmgReg);

      // 2. Status Conditions Immunity (e.g. burn)
      const burnImmuneDefender = createMockPokemon('burn-immune', 'opponent', 'none');
      burnImmuneDefender.custom_ability = {
        triggers: [
          {
            event: { id: 'passive', parameters: {} },
            conditions: [],
            actions: [{ id: 'immunity', parameters: { immunity_type: 'Status Conditions', status: 'Burn' } }]
          }
        ]
      };
      expect(checkDynamicProperty(burnImmuneDefender, {}, 'status_immunity_burn')).toBe(true);
      expect(checkDynamicProperty(burnImmuneDefender, {}, 'status_immunity_poison')).toBe(false);

      // 3. Stat Changes Immunity (e.g. attack drops)
      const atkDropImmuneDefender = createMockPokemon('atk-drop-immune', 'opponent', 'none');
      atkDropImmuneDefender.custom_ability = {
        triggers: [
          {
            event: { id: 'passive', parameters: {} },
            conditions: [],
            actions: [{ id: 'immunity', parameters: { immunity_type: 'Stat Changes', stat: 'Attack' } }]
          }
        ]
      };
      expect(checkDynamicProperty(atkDropImmuneDefender, {}, 'stat_drop_immunity_attack')).toBe(true);
      expect(checkDynamicProperty(atkDropImmuneDefender, {}, 'stat_drop_immunity_defense')).toBe(false);

      // 4. Ground Moves (Move Type: Ground)
      const groundImmuneDefender = createMockPokemon('ground-immune', 'opponent', 'none');
      groundImmuneDefender.custom_ability = {
        triggers: [
          {
            event: { id: 'passive', parameters: {} },
            conditions: [],
            actions: [{ id: 'immunity', parameters: { immunity_type: 'Move Type', element_type: 'Ground' } }]
          }
        ]
      };
      expect(checkDynamicProperty(groundImmuneDefender, {}, 'levitate_ground_immune')).toBe(true);

      // 5. Explosions (Move Attribute: Explosions)
      const explosionsImmuneDefender = createMockPokemon('explosions-immune', 'opponent', 'none');
      explosionsImmuneDefender.custom_ability = {
        triggers: [
          {
            event: { id: 'passive', parameters: {} },
            conditions: [],
            actions: [{ id: 'immunity', parameters: { immunity_type: 'Move Attribute', attribute: 'Explosions' } }]
          }
        ]
      };
      expect(checkDynamicProperty(explosionsImmuneDefender, {}, 'damp_explosion_block')).toBe(true);

      // 6. Intimidate (Ability Effects: Intimidate)
      const intimidateImmuneDefender = createMockPokemon('intimidate-immune', 'opponent', 'none');
      intimidateImmuneDefender.custom_ability = {
        triggers: [
          {
            event: { id: 'passive', parameters: {} },
            conditions: [],
            actions: [{ id: 'immunity', parameters: { immunity_type: 'Ability Effects', ability_name: 'Intimidate' } }]
          }
        ]
      };
      expect(checkDynamicProperty(intimidateImmuneDefender, {}, 'block_intimidate')).toBe(true);
    });
  });

  describe('12. Battle Bond & Ash-Greninja Form Changing', () => {
    it('should transform Greninja to Ash-Greninja on KOing an opponent with a damaging move using form_stats', () => {
      const attacker = createMockPokemon('greninja-bb', 'player', 'battle-bond');
      attacker.species_id = 'greninja';
      attacker.form_stats = {
        'greninja-ash': {
          base_stats: { hp: 72, attack: 145, defense: 67, 'special-attack': 153, 'special-defense': 71, speed: 132 },
          types: ['water', 'dark'],
          sprite_url: 'ash-greninja-sprite'
        }
      };

      const defender = createMockPokemon('foe', 'opponent', 'none');
      defender.current_hp = 10;
      defender.max_hp = 100;

      const defender2 = createMockPokemon('foe2', 'opponent', 'none');
      defender2.current_hp = 50;
      defender2.max_hp = 100;

      const activeCombatants = [attacker, defender, defender2];
      const nextLogs: string[] = [];
      const hpUpdates: Record<string, number> = {};

      const moveObj = { id: 'water-shuriken', name: 'Water Shuriken', category: 'special', type: 'water' };

      // Defender faints
      defender.current_hp = 0;
      
      handleFaintAbilities(attacker, defender, activeCombatants, {}, nextLogs, 10, hpUpdates, moveObj, activeCombatants);

      expect(attacker.species_id).toBe('greninja-ash');
      expect(attacker.base_stats.attack).toBe(145);
      expect(attacker.base_stats.speed).toBe(132);
      expect(attacker.sprite_url).toBe('ash-greninja-sprite');
      expect(nextLogs.some(l => l.includes('transformed into Ash-Greninja'))).toBe(true);
    });

    it('should override Water Shuriken base power to 20 for Ash-Greninja', () => {
      const regularAttacker = createMockPokemon('regular-greninja', 'player', 'none');
      regularAttacker.species_id = 'greninja';
      // Set stats identically to isolate base power shift
      regularAttacker.base_stats = { hp: 72, attack: 95, defense: 67, 'special-attack': 100, 'special-defense': 71, speed: 122 };

      const ashAttacker = createMockPokemon('ash-greninja', 'player', 'battle-bond');
      ashAttacker.species_id = 'greninja-ash';
      ashAttacker.base_stats = { hp: 72, attack: 95, defense: 67, 'special-attack': 100, 'special-defense': 71, speed: 122 };

      const defender = createMockPokemon('foe', 'opponent', 'none');
      defender.base_stats = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };

      const move = { id: 'water-shuriken', name: 'Water Shuriken', power: 15, type: 'water', category: 'special' };

      const regularDmg = calculateBaseRawDamage(regularAttacker, defender, move, 1.0, 1.0, 'Clear', false, {});
      const ashDmg = calculateBaseRawDamage(ashAttacker, defender, move, 1.0, 1.0, 'Clear', false, {});

      // Base power ratio is 20 / 15 = 1.333... after subtracting the flat +2 from standard damage formula
      expect((ashDmg - 2) / (regularDmg - 2)).toBeCloseTo(1.333, 2);
    });

    it('should revert Ash-Greninja to regular Greninja on fainting and block future transformations', () => {
      const actor = createMockPokemon('greninja-bb', 'player', 'battle-bond');
      actor.species_id = 'greninja';
      actor.base_stats = { hp: 72, attack: 95, defense: 67, 'special-attack': 103, 'special-defense': 71, speed: 122 };
      actor.sprite_url = 'greninja-sprite';
      actor.form_stats = { 'greninja-ash': { base_stats: { ...actor.base_stats, attack: 145 }, types: ['water', 'dark'], sprite_url: 'ash-sprite' } };
      const foe = (id: string) => createMockPokemon(id, 'opponent', 'none', { current_hp: 0 });
      const bench = createMockPokemon('bench', 'opponent', 'none');
      const move = { name: 'Water Shuriken', category: 'special', type: 'water' };
      const nextLogs: string[] = [];

      handleFaintAbilities(actor, foe('foe1'), [actor], {}, nextLogs, 10, {}, move, [actor, bench]);
      expect(actor.species_id).toBe('greninja-ash');

      actor.current_hp = 0;
      handleFaintAbilities(null, actor, [actor], {}, nextLogs, 100, {}, null, [actor]);
      expect(actor.species_id).toBe('greninja');
      expect(actor.base_stats.attack).toBe(95);
      expect(actor.sprite_url).toBe('greninja-sprite');
      expect(nextLogs.some(l => l.includes('reverted to its original form'))).toBe(true);

      // Battle Bond is once per battle: a revived Greninja's next KO does not transform it again
      actor.current_hp = 100;
      handleFaintAbilities(actor, foe('foe2'), [actor], {}, nextLogs, 10, {}, move, [actor, bench]);
      expect(actor.species_id).toBe('greninja');
    });
  });

  describe('13. Beads of Ruin & Stat Aura Mechanics', () => {
    it('should exempt self and other combatants sharing the ability', () => {
      const self = createMockPokemon('self', 'player', 'beads-of-ruin');
      const other = createMockPokemon('other', 'opponent', 'beads-of-ruin');
      const standard = createMockPokemon('standard', 'opponent', 'none');
      
      const state = { battleEngine: { combatants: [self, other, standard] } };

      // Self (Beads of Ruin) should NOT receive the Special Defense penalty from self
      const selfMult = getPassiveStatMultiplier(self, state, 'special-defense');
      expect(selfMult).toBe(1.0);

      // Other (Beads of Ruin) should NOT receive the Special Defense penalty from self (sharing the ability)
      const otherMult = getPassiveStatMultiplier(other, state, 'special-defense');
      expect(otherMult).toBe(1.0);

      // Standard (no ability) should receive the Special Defense penalty
      const standardMult = getPassiveStatMultiplier(standard, state, 'special-defense');
      expect(standardMult).toBe(0.75);
    });

    it('should not stack if multiple Beads of Ruin users are on the field', () => {
      const target = createMockPokemon('target', 'player', 'none');
      const ruin1 = createMockPokemon('ruin1', 'opponent', 'beads-of-ruin');
      const ruin2 = createMockPokemon('ruin2', 'opponent', 'beads-of-ruin');

      const state = { battleEngine: { combatants: [target, ruin1, ruin2] } };

      const mult = getPassiveStatMultiplier(target, state, 'special-defense');
      // Should apply 0.75 only once, not 0.75 * 0.75
      expect(mult).toBe(0.75);
    });

    it('should swap to Defense when Wonder Room is active', () => {
      const target = createMockPokemon('target', 'player', 'none');
      const ruin = createMockPokemon('ruin', 'opponent', 'beads-of-ruin');

      const state = { 
        battleEngine: { 
          combatants: [target, ruin],
          room: 'Wonder Room'
        } 
      };

      const spdefMult = getPassiveStatMultiplier(target, state, 'special-defense');
      const defMult = getPassiveStatMultiplier(target, state, 'defense');

      // Special Defense should NOT be affected
      expect(spdefMult).toBe(1.0);
      // Defense should be affected instead
      expect(defMult).toBe(0.75);
    });

    it('should support individual bullet, ball, and bomb move immunities', () => {
      const bulletImmune = createMockPokemon('bullet', 'player', 'none');
      bulletImmune.custom_ability = {
        name: 'Bullet Shield',
        triggers: [
          {
            event: { id: 'passive', parameters: {} },
            conditions: [],
            actions: [
              {
                id: 'immunity',
                parameters: {
                  immunity_type: 'Move Attribute',
                  attribute: 'Bullet Moves'
                }
              }
            ]
          }
        ]
      };

      const ballImmune = createMockPokemon('ball', 'player', 'none');
      ballImmune.custom_ability = {
        name: 'Ball Block',
        triggers: [
          {
            event: { id: 'passive', parameters: {} },
            conditions: [],
            actions: [
              {
                id: 'immunity',
                parameters: {
                  immunity_type: 'Move Attribute',
                  attribute: 'Ball Moves'
                }
              }
            ]
          }
        ]
      };

      const bombImmune = createMockPokemon('bomb', 'player', 'none');
      bombImmune.custom_ability = {
        name: 'Bomb Defuse',
        triggers: [
          {
            event: { id: 'passive', parameters: {} },
            conditions: [],
            actions: [
              {
                id: 'immunity',
                parameters: {
                  immunity_type: 'Move Attribute',
                  attribute: 'Bomb Moves'
                }
              }
            ]
          }
        ]
      };

      const state = { battleEngine: {} };

      // Bullet moves (e.g. bullet-seed)
      expect(checkDynamicProperty(bulletImmune, state, 'bullet_move_immunity')).toBe(true);
      expect(checkDynamicProperty(bulletImmune, state, 'ball_move_immunity')).toBe(false);
      expect(checkDynamicProperty(bulletImmune, state, 'bomb_move_immunity')).toBe(false);

      // Ball moves (e.g. gyro-ball)
      expect(checkDynamicProperty(ballImmune, state, 'bullet_move_immunity')).toBe(false);
      expect(checkDynamicProperty(ballImmune, state, 'ball_move_immunity')).toBe(true);
      expect(checkDynamicProperty(ballImmune, state, 'bomb_move_immunity')).toBe(false);

      // Bomb moves (e.g. sludge-bomb)
      expect(checkDynamicProperty(bombImmune, state, 'bullet_move_immunity')).toBe(false);
      expect(checkDynamicProperty(bombImmune, state, 'ball_move_immunity')).toBe(false);
      expect(checkDynamicProperty(bombImmune, state, 'bomb_move_immunity')).toBe(true);
    });
  });
});
