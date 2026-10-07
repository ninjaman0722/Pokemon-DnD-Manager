import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';

describe('VTT Move Secondary Effects Integration Tests', () => {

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
    moves_details: {
      'Thunderbolt': { 
        name: 'Thunderbolt', 
        type: 'electric', 
        category: 'special', 
        base_power: 90, 
        accuracy: 100,
        power: 90, // Include power so it maps to isSecondary in translation
        meta: { ailment: { name: 'paralysis' }, ailment_chance: 10 }
      },
      'Sludge Bomb': {
        name: 'Sludge Bomb',
        type: 'poison',
        category: 'special',
        base_power: 90,
        accuracy: 100,
        power: 90,
        meta: { ailment: { name: 'poison' }, ailment_chance: 30 }
      },
      'Thunder Wave': {
        name: 'Thunder Wave',
        type: 'electric',
        category: 'status',
        base_power: 0,
        accuracy: 90,
        power: null, // Status move has no power
        meta: { ailment: { name: 'paralysis' }, ailment_chance: 0 } // PokéAPI ailment chance 0 = 100%
      },
      'Acid': {
        name: 'Acid',
        type: 'poison',
        category: 'special',
        base_power: 40,
        accuracy: 100,
        power: 40,
        stat_changes: [{ change: -1, stat: { name: 'special-defense' } }],
        meta: { stat_chance: 10 }
      }
    },
    ...extra
  });

  describe('1. DM Overrides for Secondary Status Effects', () => {
    it('should apply secondary paralysis on Thunderbolt hit when override is true', () => {
      const pika = createMockPokemon('pika', 'player', 'none');
      const target = createMockPokemon('target', 'opponent', 'none');

      const session = {
        queued_actions: {
          'pika': { pokemonId: 'pika', type: 'FIGHT' as const, moveName: 'Thunderbolt', targetIds: ['target'] }
        },
        active_pokemon_ids: ['pika', 'target']
      };

      const overrides = {
        'expectedDamage_pika_Thunderbolt_target': 10,
        'willApplyEffect_pika_Thunderbolt_on_target': true
      };

      const res = resolveTurn([pika, target], [pika, target], session, overrides);

      expect(res.statusUpdates['target']).toEqual([expect.objectContaining({ type: 'Paralyzed', turns_active: 0 })]);
      expect(res.logs.some(l => l.includes("afflicted with Paralyzed"))).toBe(true);
    });

    it('should NOT apply secondary paralysis on Thunderbolt hit when override is false', () => {
      const pika = createMockPokemon('pika', 'player', 'none');
      const target = createMockPokemon('target', 'opponent', 'none');

      const session = {
        queued_actions: {
          'pika': { pokemonId: 'pika', type: 'FIGHT' as const, moveName: 'Thunderbolt', targetIds: ['target'] }
        },
        active_pokemon_ids: ['pika', 'target']
      };

      const overrides = {
        'expectedDamage_pika_Thunderbolt_target': 10,
        'willApplyEffect_pika_Thunderbolt_on_target': false
      };

      const res = resolveTurn([pika, target], [pika, target], session, overrides);

      expect(res.statusUpdates['target']).toBeUndefined();
      expect(res.logs.some(l => l.includes("afflicted with Paralyzed"))).toBe(false);
    });
  });

  describe('2. Shield Dust Secondary Effect Block', () => {
    it('should block Sludge Bomb secondary poison when defender has Shield Dust', () => {
      const pika = createMockPokemon('pika', 'player', 'none');
      const target = createMockPokemon('target', 'opponent', 'shield-dust'); // Custom Shield Dust ability
      target.ability = { name: 'Shield Dust', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'shield_dust_effect', parameters: {} }] }] };

      const session = {
        queued_actions: {
          'pika': { pokemonId: 'pika', type: 'FIGHT' as const, moveName: 'Sludge Bomb', targetIds: ['target'] }
        },
        active_pokemon_ids: ['pika', 'target']
      };

      const overrides = {
        'expectedDamage_pika_Sludge_Bomb_target': 10,
        'willApplyEffect_pika_Sludge_Bomb_on_target': true // Attempt to force it
      };

      const res = resolveTurn([pika, target], [pika, target], session, overrides);

      expect(res.statusUpdates['target']).toBeUndefined();
      expect(res.logs.some(l => l.includes("Shield Dust blocked the secondary effect"))).toBe(true);
    });

    it('should NOT block primary status move Thunder Wave paralysis when defender has Shield Dust', () => {
      const pika = createMockPokemon('pika', 'player', 'none');
      const target = createMockPokemon('target', 'opponent', 'shield-dust');
      target.ability = { name: 'Shield Dust', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'shield_dust_effect', parameters: {} }] }] };

      const session = {
        queued_actions: {
          'pika': { pokemonId: 'pika', type: 'FIGHT' as const, moveName: 'Thunder Wave', targetIds: ['target'] }
        },
        active_pokemon_ids: ['pika', 'target']
      };

      const overrides = {
        // Status move, so no expectedDamage key needed
      };

      const res = resolveTurn([pika, target], [pika, target], session, overrides);

      expect(res.statusUpdates['target']).toEqual([expect.objectContaining({ type: 'Paralyzed', turns_active: 0 })]);
      expect(res.logs.some(l => l.includes("afflicted with Paralyzed"))).toBe(true);
      expect(res.logs.some(l => l.includes("Shield Dust blocked"))).toBe(false);
    });
  });

  describe('3. Stat Drop Secondary Effects', () => {
    it('should block secondary Special Defense drop from Acid when defender has Shield Dust', () => {
      const pika = createMockPokemon('pika', 'player', 'none');
      const target = createMockPokemon('target', 'opponent', 'shield-dust');
      target.ability = { name: 'Shield Dust', triggers: [{ event: { id: 'passive' }, conditions: [], actions: [{ id: 'shield_dust_effect', parameters: {} }] }] };

      const session = {
        queued_actions: {
          'pika': { pokemonId: 'pika', type: 'FIGHT' as const, moveName: 'Acid', targetIds: ['target'] }
        },
        active_pokemon_ids: ['pika', 'target']
      };

      const overrides = {
        'expectedDamage_pika_Acid_target': 5,
        'willApplyEffect_pika_Acid_on_target': true
      };

      const res = resolveTurn([pika, target], [pika, target], session, overrides);

      const updatedTarget = res.updatedCombatants!.find(c => c.id === 'target');
      expect(updatedTarget.stat_stages['special-defense']).toBe(0);
      expect(res.logs.some(l => l.includes("Shield Dust blocked the secondary effect"))).toBe(true);
    });

    it('should apply secondary Special Defense drop from Acid when override is true and defender has no Shield Dust', () => {
      const pika = createMockPokemon('pika', 'player', 'none');
      const target = createMockPokemon('target', 'opponent', 'none');

      const session = {
        queued_actions: {
          'pika': { pokemonId: 'pika', type: 'FIGHT' as const, moveName: 'Acid', targetIds: ['target'] }
        },
        active_pokemon_ids: ['pika', 'target']
      };

      const overrides = {
        'expectedDamage_pika_Acid_target': 5,
        'willApplyEffect_pika_Acid_on_target': true
      };

      const res = resolveTurn([pika, target], [pika, target], session, overrides);

      const updatedTarget = res.updatedCombatants!.find(c => c.id === 'target');
      expect(updatedTarget.stat_stages['special-defense']).toBe(-1);
      expect(res.logs.some(l => l.includes("special-defense fell"))).toBe(true);
    });
  });

});
