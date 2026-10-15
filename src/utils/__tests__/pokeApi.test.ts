import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchCached } from '../pokeApi/cache';
import { fetchEvolutionTree } from '../pokeApi/evolution';
import { fetchMoveData } from '../pokeApi/moves';
import { fetchPokemonData } from '../pokeApi/pokemon';
import { getCustomList } from '../../firebase/db';

vi.mock('../../firebase/db', () => ({
  getCustomList: vi.fn(async () => []),
}));

describe('pokeApi cache and evolution tree construction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('fetchCached caching and network bloat prevention', () => {
    it('only calls global fetch once for the same URL, serving from cache subsequently', async () => {
      const mockData = { name: 'bulbasaur', height: 7 };
      const fetchSpy = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockData,
      });
      global.fetch = fetchSpy;

      const url = 'https://pokeapi.co/api/v2/pokemon/bulbasaur-caching-test';
      
      const res1 = await fetchCached(url);
      const res2 = await fetchCached(url);

      expect(res1).toEqual(mockData);
      expect(res2).toEqual(mockData);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    it('throws error when response is not ok', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
      });

      const url = 'https://pokeapi.co/api/v2/pokemon/nonexistent-caching-test';
      await expect(fetchCached(url)).rejects.toThrow('HTTP 404');
    });
  });

  describe('fetchEvolutionTree structure building', () => {
    it('correctly parses regional variants, Mega, and Gigantamax form nodes', async () => {
      const mockSpeciesResponse = {
        id: 3,
        name: 'venusaur',
        gender_rate: 1,
        has_gender_differences: false,
        evolution_chain: {
          url: 'https://pokeapi.co/api/v2/evolution-chain/1/'
        }
      };

      const mockChainResponse = {
        chain: {
          species: {
            name: 'bulbasaur',
            url: 'https://pokeapi.co/api/v2/pokemon-species/1/'
          },
          evolution_details: [],
          evolves_to: [
            {
              species: {
                name: 'ivysaur',
                url: 'https://pokeapi.co/api/v2/pokemon-species/2/'
              },
              evolution_details: [{ trigger: { name: 'level-up' }, min_level: 16 }],
              evolves_to: [
                {
                  species: {
                    name: 'venusaur',
                    url: 'https://pokeapi.co/api/v2/pokemon-species/3/'
                  },
                  evolution_details: [{ trigger: { name: 'level-up' }, min_level: 32 }],
                  evolves_to: []
                }
              ]
            }
          ]
        }
      };

      const mockBulbasaurSpecies = { name: 'bulbasaur', varieties: [{ is_default: true, pokemon: { name: 'bulbasaur', url: '...' } }] };
      const mockIvysaurSpecies = { name: 'ivysaur', varieties: [{ is_default: true, pokemon: { name: 'ivysaur', url: '...' } }] };
      const mockVenusaurSpecies = {
        name: 'venusaur',
        varieties: [
          { is_default: true, pokemon: { name: 'venusaur', url: '...' } },
          { is_default: false, pokemon: { name: 'venusaur-mega', url: 'https://pokeapi.co/api/v2/pokemon/10033/' } },
          { is_default: false, pokemon: { name: 'venusaur-gmax', url: 'https://pokeapi.co/api/v2/pokemon/10195/' } }
        ]
      };

      global.fetch = vi.fn().mockImplementation((url: string) => {
        if (url.includes('pokemon-species/venusaur')) return Promise.resolve({ ok: true, json: async () => mockSpeciesResponse });
        if (url.includes('evolution-chain/1')) return Promise.resolve({ ok: true, json: async () => mockChainResponse });
        if (url.includes('pokemon-species/1') || url.endsWith('pokemon-species/bulbasaur')) return Promise.resolve({ ok: true, json: async () => mockBulbasaurSpecies });
        if (url.includes('pokemon-species/2') || url.endsWith('pokemon-species/ivysaur')) return Promise.resolve({ ok: true, json: async () => mockIvysaurSpecies });
        if (url.includes('pokemon-species/3') || url.endsWith('pokemon-species/venusaur')) return Promise.resolve({ ok: true, json: async () => mockVenusaurSpecies });
        return Promise.resolve({ ok: true, json: async () => ({}) });
      });

      const trees = await fetchEvolutionTree('venusaur');

      expect(trees).toHaveLength(1);
      const bulbasaurNode = trees[0];
      expect(bulbasaurNode.rawName).toBe('bulbasaur');
      expect(bulbasaurNode.evolves_to).toHaveLength(1);

      const ivysaurNode = bulbasaurNode.evolves_to[0];
      expect(ivysaurNode.rawName).toBe('ivysaur');
      expect(ivysaurNode.evolves_to).toHaveLength(1);

      const venusaurNode = ivysaurNode.evolves_to[0];
      expect(venusaurNode.rawName).toBe('venusaur');
      expect(venusaurNode.evolves_to).toHaveLength(2);

      const megaNode = venusaurNode.evolves_to.find(node => node.rawName === 'venusaur-mega');
      expect(megaNode).toBeDefined();
      expect(megaNode?.methodType).toBe('form');
      expect(megaNode?.method).toBe('Mega');

      const gmaxNode = venusaurNode.evolves_to.find(node => node.rawName === 'venusaur-gmax');
      expect(gmaxNode).toBeDefined();
      expect(gmaxNode?.methodType).toBe('form');
      expect(gmaxNode?.method).toBe('Gigantamax');
    });
  });

  it('a homebrew move keeps the PS fields Move Forge sets (CLEANUP_PLAN 3.3)', async () => {
    vi.mocked(getCustomList).mockResolvedValueOnce([{ id: 'thorn-shield', name: 'Thorn Shield', category: 'status', critRatio: 2, willCrit: false, stallingMove: true, breaksProtect: true }] as any);
    const m: any = await fetchMoveData('thorn-shield', 'camp');
    expect(m).toMatchObject({ custom: true, critRatio: 2, willCrit: false, stallingMove: true, breaksProtect: true });
  });

  it('a homebrew species\' Bestiary tags reach the new Pokémon (check_species_tag)', async () => {
    vi.mocked(getCustomList).mockResolvedValueOnce([{ id: 'voidling', name: 'Voidling', types: ['Dark'], tags: ['ultrabeast'],
      base_stats: { hp: 50, attack: 50, defense: 50, 'special-attack': 50, 'special-defense': 50, speed: 50 } }] as any);
    const p: any = await fetchPokemonData('Voidling', 10, 'tags-camp');
    expect(p.tags).toEqual(['ultrabeast']);
  });
});
