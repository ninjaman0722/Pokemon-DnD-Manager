import { describe, it, expect, vi } from 'vitest';

vi.mock('../pokeApi/cache', () => ({
  fetchCached: vi.fn(async () => ({ results: [{ name: 'bulbasaur', url: 'https://pokeapi.co/api/v2/pokemon/1/' }] })),
  getCachedCustomPokemonList: vi.fn(async () => [{ id: 'hb-astrolux1', name: 'Astrolux', types: ['hb-cosmic1'] }]),
}));

import { fetchPokemonListWithIds } from '../pokeApi/pokemon';

// UI_AUDIT #9: the Compendium keys homebrew species by id; a name slug here listed each one twice
describe('fetchPokemonListWithIds', () => {
  it("gives a homebrew species its id as the slug", async () => {
    const list = await fetchPokemonListWithIds(1, 'camp1');
    expect(list.find((p: any) => p.isCustom)?.slug).toBe('hb-astrolux1');
  });
});
