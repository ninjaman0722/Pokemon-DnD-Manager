import { describe, it, expect, beforeEach } from 'vitest';
import {
  calculateStat,
  calculateAllStats,
  calculateMaxHp,
  applyPokemonItemEffect,
  calculateGiveItemUpdates,
} from '../pokemonUtils';
import type { PokemonInstance, InventoryItem } from '../../schema';

describe('pokemonUtils', () => {
  describe('Stat Calculations', () => {
    it('calculates HP stat correctly', () => {
      // Base HP 80, Level 50
      // core = floor(((2 * 80 + 31) * 50) / 100) = floor(191 * 50 / 100) = 95
      // HP = core + level + 10 = 95 + 50 + 10 = 155
      const hp = calculateStat('hp', 80, 50, 'Hardy', true);
      expect(hp).toBe(155);
    });

    it('calculates non-HP stat with nature bonus/penalty', () => {
      // Base Attack 100, Level 50, Adamant nature (+attack)
      // core = floor(((2 * 100 + 31) * 50) / 100) = 115
      // Stat = floor((115 + 5) * 1.1) = 132
      const atkAdamant = calculateStat('attack', 100, 50, 'Adamant');
      expect(atkAdamant).toBe(132);

      // Modest nature (-attack)
      // Stat = floor((115 + 5) * 0.9) = 108
      const atkModest = calculateStat('attack', 100, 50, 'Modest');
      expect(atkModest).toBe(108);
    });

    it('calculates all stats at once', () => {
      const baseStats = {
        hp: 80,
        attack: 100,
        defense: 80,
        'special-attack': 60,
        'special-defense': 60,
        speed: 100,
      };

      const finalStats = calculateAllStats(baseStats, 50, 'Adamant');
      expect(finalStats.hp).toBe(155);
      expect(finalStats.attack).toBe(132);
      expect(finalStats.defense).toBe(100);
      expect(finalStats.speed).toBe(120);
    });

    it('calculates max HP helper', () => {
      expect(calculateMaxHp(80, 50)).toBe(155);
    });
  });

  describe('applyPokemonItemEffect', () => {
    let mockPokemon: PokemonInstance;
    let mockInventory: Record<string, InventoryItem>;

    beforeEach(() => {
      mockPokemon = {
        id: 'pika-1',
        name: 'Pikachu',
        species_id: 'pikachu',
        current_hp: 40,
        max_hp: 100,
        nature: 'Hardy',
        ability_id: 'Static',
        types: ['Electric'],
        learned_moves: ['thunderbolt'],
        moveset: ['thunderbolt', '', '', ''],
        available_abilities: [
          { name: 'Static', is_hidden: false },
          { name: 'Lightning Rod', is_hidden: true },
        ],
      } as any;

      mockInventory = {
        potion: { id: 'potion', name: 'Potion', quantity: 3, category: 'healing', effect_text: 'Heals 20 HP', sprite_url: '' },
        revive: { id: 'revive', name: 'Revive', quantity: 2, category: 'healing', effect_text: 'Revives fainted Pokemon to 50% HP', sprite_url: '' },
        'antidote': { id: 'antidote', name: 'Antidote', quantity: 1, category: 'status-cures', effect_text: 'Cures poison', sprite_url: '' },
        'tm-thunder': { id: 'tm-thunder', name: 'TM Thunder', quantity: 1, category: 'machines', effect_text: 'Teaches Thunder', sprite_url: '' },
      };
    });

    it('applies Potion to heal HP and decrements inventory', () => {
      const result = applyPokemonItemEffect(mockPokemon, mockInventory, 'potion', mockInventory.potion);
      expect(result.pokemonUpdates?.current_hp).toBe(60);
      expect(result.inventoryUpdates?.potion.quantity).toBe(2);
    });

    it('prevents using healing potions on fainted Pokemon', () => {
      mockPokemon.current_hp = 0;
      const result = applyPokemonItemEffect(mockPokemon, mockInventory, 'potion', mockInventory.potion);
      expect(result.error?.title).toBe('Cannot Use Item');
      expect(result.pokemonUpdates).toBeUndefined();
    });

    it('allows using Revive on fainted Pokemon to restore 50% HP', () => {
      mockPokemon.current_hp = 0;
      mockPokemon.status_conditions = [{ type: 'Burned', turns_active: 0 }] as any;
      const result = applyPokemonItemEffect(mockPokemon, mockInventory, 'revive', mockInventory.revive);
      expect(result.pokemonUpdates?.current_hp).toBe(50);
      expect(result.pokemonUpdates?.status_conditions).toEqual([]);
      expect(result.inventoryUpdates?.revive.quantity).toBe(1);
    });

    it('cures Poisoned status with Antidote', () => {
      mockPokemon.status_conditions = [{ type: 'Poisoned', turns_active: 0 }] as any;
      const result = applyPokemonItemEffect(mockPokemon, mockInventory, 'antidote', mockInventory.antidote);
      expect(result.pokemonUpdates?.status_conditions).toEqual([]);
    });

    it('teaches move via TM', () => {
      const result = applyPokemonItemEffect(mockPokemon, mockInventory, 'tm-thunder', mockInventory['tm-thunder']);
      expect(result.pokemonUpdates?.learned_moves).toContain('thunder');
      expect(result.pokemonUpdates?.moveset).toContain('thunder');
    });

    it('a Mint changes the stat nature, not the nature (Bulbapedia "Mint"; OUTSIDE.md 1.4)', () => {
      const mintItem = { name: 'Adamant Mint', category: 'vitamins', effect_text: 'Changes nature to Adamant' };
      const result = applyPokemonItemEffect(mockPokemon, {}, 'adamant-mint', mintItem);
      expect(result.pokemonUpdates).toEqual({ stat_nature: 'adamant' });
    });

    it('swaps hidden ability with Ability Patch', () => {
      const patchItem = { id: 'ability-patch', name: 'Ability Patch', category: 'other', effect_text: 'Swaps to hidden ability' };
      const result = applyPokemonItemEffect(mockPokemon, {}, 'ability-patch', patchItem);
      expect(result.pokemonUpdates?.ability_id).toBe('Lightning Rod');
    });

    // OUTSIDE.md 6.1: the bag runs the items' on_bag_use rules (data/items.ts, Gen 7+ values), the same data as in battle
    it('heals by the item data, not the name: Super Potion 60, Hyper Potion 120, Fresh Water 30', () => {
      mockPokemon.current_hp = 10; mockPokemon.max_hp = 200;
      const use = (id: string) => applyPokemonItemEffect(mockPokemon, { [id]: { id, name: id, quantity: 1, category: 'healing', effect_text: 'Restores 20 HP', sprite_url: '' } }, id, { id, name: id, category: 'healing', effect_text: 'Restores 20 HP' });
      expect(use('super-potion').pokemonUpdates?.current_hp).toBe(70);
      expect(use('hyper-potion').pokemonUpdates?.current_hp).toBe(130);
      expect(use('fresh-water').pokemonUpdates?.current_hp).toBe(40);
    });

    it('Max Ether, PP Max and Super Repel never heal HP; an item with no rules is kept ("It won\'t have any effect")', () => {
      mockPokemon.current_hp = 10; mockPokemon.max_hp = 200;
      for (const id of ['max-ether', 'pp-max', 'super-repel']) {
        const inv = { [id]: { id, name: id.replace('-', ' '), quantity: 1, category: 'other', effect_text: '', sprite_url: '' } };
        const res = applyPokemonItemEffect(mockPokemon, inv, id, inv[id]);
        expect(res.pokemonUpdates?.current_hp).toBeUndefined();
        expect(res.inventoryUpdates).toBeUndefined();
      }
    });

    it('Ether restores PP out of battle; Antidote on a sleeping Pokémon has no effect and is kept', () => {
      (mockPokemon as any).moves_details = { thunderbolt: { name: 'thunderbolt', pp: 3, max_pp: 15 } };
      const ether = applyPokemonItemEffect(mockPokemon, {}, 'ether', { name: 'Ether', category: 'pp-recovery', effect_text: '' }, 'thunderbolt');
      expect((ether.pokemonUpdates as any)?.moves_details?.thunderbolt.pp).toBe(13);
      mockPokemon.status_conditions = [{ type: 'Asleep', turns_active: 0 }] as any;
      const antidote = applyPokemonItemEffect(mockPokemon, mockInventory, 'antidote', mockInventory.antidote);
      expect(antidote.error?.title).toBe('No Effect');
      expect(antidote.inventoryUpdates).toBeUndefined();
    });

    // OUTSIDE.md 3.2 / 3.7: the bag checks the machine learnset and the campaign's bans; a refused item is kept
    it('a TM outside the machine learnset, a banned TM move or a banned item is refused and not spent', () => {
      const surf = { id: 'tm-surf', name: 'TM Surf', quantity: 1, category: 'machines', effect_text: '', sprite_url: '' };
      const inv = { 'tm-surf': surf };
      const cant = applyPokemonItemEffect(mockPokemon, inv, 'tm-surf', surf, undefined, { canLearn: m => m === 'thunder' });
      expect(cant.error?.title).toBe("Can't Learn");
      expect(cant.inventoryUpdates).toBeUndefined();
      expect(applyPokemonItemEffect(mockPokemon, inv, 'tm-surf', surf, undefined, { canLearn: () => true }).pokemonUpdates?.learned_moves).toContain('surf');
      const banned = (kind: string, id: string) => (kind === 'moves' && id === 'surf') || (kind === 'items' && id === 'potion');
      expect(applyPokemonItemEffect(mockPokemon, inv, 'tm-surf', surf, undefined, { canLearn: () => true, isBanned: banned }).error?.title).toBe('Banned');
      expect(applyPokemonItemEffect(mockPokemon, mockInventory, 'potion', mockInventory.potion, undefined, { isBanned: banned }).error?.title).toBe('Banned');
    });
  });

  describe('calculateGiveItemUpdates', () => {
    it('manages inventory when giving an item to a Pokemon', () => {
      const pokemon = {
        id: 'pika-1',
        held_item_id: null,
      } as any;

      const inventory = {
        'light-ball': { id: 'light-ball', name: 'Light Ball', quantity: 2, category: 'other', effect_text: '', sprite_url: '' },
      };

      const result = calculateGiveItemUpdates(pokemon, inventory, 'light-ball');
      expect(result.pokemonUpdates.held_item_id).toBe('light-ball');
      expect(result.inventoryUpdates['light-ball'].quantity).toBe(1);
    });

    it('returns old held item to inventory when swapped', () => {
      const pokemon = {
        id: 'pika-1',
        held_item_id: 'choice-band',
      } as any;

      const inventory = {
        'choice-specs': { id: 'choice-specs', name: 'Choice Specs', quantity: 1, category: 'other', effect_text: '', sprite_url: '' },
      };

      const result = calculateGiveItemUpdates(pokemon, inventory, 'choice-specs');
      expect(result.pokemonUpdates.held_item_id).toBe('choice-specs');
      expect(result.inventoryUpdates['choice-specs']).toBeUndefined(); // quantity became 0, removed
      expect(result.inventoryUpdates['choice-band'].quantity).toBe(1); // returned old held item
    });
  });
});
