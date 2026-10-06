import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

describe('VTT Weather, Terrain, and Hazards Integration Tests', () => {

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
    stat_stages: { attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
    status_conditions: [] as any[],
    moves_details: {},
    ...extra
  });

  describe('1. Entry Hazards', () => {
    it('should damage grounded Pokémon on Spikes, but NOT levitating ones', () => {
      // On the field since an earlier turn, so it doesn't enter again (turns_on_field)
      const active = createMockPokemon('active', 'player', 'none', { turns_on_field: 1 });
      const benchedGrounded = createMockPokemon('grounded', 'player', 'none', { current_hp: 100 });
      const benchedLevitating = createMockPokemon('floater', 'player', 'levitate');
      benchedLevitating.ability = {
        name: 'Levitate',
        triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'levitate_ground_immune', parameters: { target: 'self' } }] }]
      };

      const session = {
        queued_actions: {
          'active': { pokemonId: 'active', type: 'SWITCH' as const, newPokemonId: 'grounded' }
        },
        active_pokemon_ids: ['active'],
        field_effects: {
          playerHazards: { 'Spikes': true }
        }
      };

      // 1. Grounded pokemon switches in
      const res1 = resolveTurn([active], [active, benchedGrounded], session, {});
      expect(res1.hpUpdates['grounded']).toBe(88); // 100 - 12 = 88
      expect(res1.logs.some(l => l.includes("took 12 damage from Spikes"))).toBe(true);

      // 2. Levitating pokemon switches in
      session.queued_actions['active'] = { pokemonId: 'active', type: 'SWITCH' as const, newPokemonId: 'floater' };
      active.turns_on_field = 1; // the first switch-out cleared it on the original
      const res2 = resolveTurn([active], [active, benchedLevitating], session, {});
      expect(res2.hpUpdates['floater']).toBeUndefined(); // No damage!
      expect(res2.logs.some(l => l.includes("from Spikes"))).toBe(false);
    });

    it('should damage any Pokémon on Stealth Rock', () => {
      const active = createMockPokemon('active', 'player', 'none');
      const benched = createMockPokemon('benched', 'player', 'none', { current_hp: 100 });

      const session = {
        queued_actions: {
          'active': { pokemonId: 'active', type: 'SWITCH' as const, newPokemonId: 'benched' }
        },
        active_pokemon_ids: ['active'],
        field_effects: {
          playerHazards: { 'Stealth Rock': true }
        }
      };

      const res = resolveTurn([active], [active, benched], session, {});
      expect(res.hpUpdates['benched']).toBe(88); // 100 - 12 = 88
      expect(res.logs.some(l => l.includes("damage from Stealth Rock"))).toBe(true);
    });

    it('should drop Speed stage of grounded Pokémon on Sticky Web', () => {
      const active = createMockPokemon('active', 'player', 'none');
      const benched = createMockPokemon('benched', 'player', 'none');

      const session = {
        queued_actions: {
          'active': { pokemonId: 'active', type: 'SWITCH' as const, newPokemonId: 'benched' }
        },
        active_pokemon_ids: ['active'],
        field_effects: {
          playerHazards: { 'Sticky Web': true }
        }
      };

      const res = resolveTurn([active], [active, benched], session, {});
      const updatedBenched = res.updatedCombatants!.find(c => c.id === 'benched');
      expect(updatedBenched.stat_stages.speed).toBe(-1);
      expect(res.logs.some(l => l.includes("caught in a Sticky Web"))).toBe(true);
    });
  });

  describe('2. Weather Turn-End Damage', () => {
    it('should damage normal Pokémon, but NOT rock types or sandstorm immune ones', () => {
      const normal = createMockPokemon('normal', 'player', 'none', { current_hp: 100 });
      const rocky = createMockPokemon('rocky', 'player', 'none', { types: ['rock'], current_hp: 100 });
      const immuneGuy = createMockPokemon('immune', 'player', 'sand-force', { current_hp: 100 });
      immuneGuy.ability = {
        name: 'Sand Force',
        triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'sandstorm_immune', parameters: { target: 'self' } }] }]
      };

      const session = {
        queued_actions: {},
        active_pokemon_ids: ['normal', 'rocky', 'immune'],
        field_effects: {
          weather: 'Sandstorm'
        }
      };

      const res = resolveTurn([normal, rocky, immuneGuy], [normal, rocky, immuneGuy], session, {});

      expect(res.hpUpdates['normal']).toBe(94); // 100 - 6 = 94
      expect(res.hpUpdates['rocky']).toBeUndefined(); // Immune by type!
      expect(res.hpUpdates['immune']).toBeUndefined(); // Immune by property!
      expect(res.logs.some(l => l.includes("buffeted by the sandstorm"))).toBe(true);
    });
  });

  describe('3. Terrain Ticks', () => {
    it('should heal grounded Pokémon below max HP, but NOT levitating ones', () => {
      const normal = createMockPokemon('normal', 'player', 'none', { current_hp: 80 });
      const floater = createMockPokemon('floater', 'player', 'levitate', { current_hp: 80 });
      floater.ability = {
        name: 'Levitate',
        triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'levitate_ground_immune', parameters: { target: 'self' } }] }]
      };

      const session = {
        queued_actions: {},
        active_pokemon_ids: ['normal', 'floater'],
        field_effects: {
          terrain: 'Grassy'
        }
      };

      const res = resolveTurn([normal, floater], [normal, floater], session, {});

      expect(res.hpUpdates['normal']).toBe(86); // 80 + 6 = 86
      expect(res.hpUpdates['floater']).toBeUndefined(); // Levitating, no healing!
      expect(res.logs.some(l => l.includes("Grassy Terrain healed"))).toBe(true);
    });
  });

});
