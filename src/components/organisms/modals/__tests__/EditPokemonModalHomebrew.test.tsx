// UI_AUDIT #8: Edit Pokémon loaded a homebrew Pokémon's move, ability and learnset without the campaign, so the
// fetchers went to PokéAPI and never found the campaign docs (move stuck on "Loading…", ability "No description").
import { describe, it, expect, vi } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import EditPokemonModal from '../EditPokemonModal';
import { fetchMoveData } from '../../../../utils/pokeApi/moves';
import { fetchAbilityData, fetchPokemonLearnset } from '../../../../utils/pokeApi/pokemon';

// The fetchers find a homebrew entry only when given its campaign (as the real ones do: getCustomList(campaignId, …)).
vi.mock('../../../../utils/pokeApi/moves', () => ({
  fetchMoveData: vi.fn(async (id: string, campaignId?: string) => {
    if (campaignId === 'camp-1' && id === 'hb-comet') return { id, name: 'Comet Strike', type: 'normal', power: 80, pp: 10, max_pp: 10 };
    throw new Error('PokéAPI 404');
  }),
  fetchMoveList: vi.fn(async () => []),
}));
vi.mock('../../../../utils/pokeApi/pokemon', () => ({
  fetchAbilityData: vi.fn(async (id: string, campaignId?: string) => {
    if (campaignId === 'camp-1' && id === 'hb-starborn') return { id, name: 'Starborn', effect_text: 'Born of stars.' };
    throw new Error('PokéAPI 404');
  }),
  fetchPokemonLearnset: vi.fn(async (id: string, campaignId?: string) =>
    campaignId === 'camp-1' && id === 'hb-astrolux'
      ? { levelUp: [{ level: 1, name: 'hb-comet' }], machine: [], egg: [], tutor: [] }
      : { levelUp: [], machine: [], egg: [], tutor: [] }),
  fetchSpeciesData: vi.fn(async () => null),
  fetchTypes: vi.fn(async () => []),
}));
vi.mock('../../../../utils/pokeApi/evolution', () => ({ fetchEvolutionOptions: vi.fn(async () => []) }));
vi.mock('../../../../utils/pokeApi/items', () => ({ fetchItemList: vi.fn(async () => []) }));

const astrolux: any = {
  id: 'p1', name: 'Astrolux', species_id: 'hb-astrolux', campaign_id: 'camp-1', level: 10, current_hp: 30,
  base_stats: { hp: 80, attack: 80, defense: 80, 'special-attack': 80, 'special-defense': 80, speed: 80 },
  ivs: {}, evs: {}, types: ['normal'], moveset: ['hb-comet'], ability_id: 'hb-starborn', status_conditions: [],
  nature: 'hardy',
};

describe('Edit Pokémon loads homebrew with the campaign (UI_AUDIT #8)', () => {
  it('passes the campaign to the move, ability and learnset fetchers', async () => {
    render(<EditPokemonModal pokemon={astrolux} isOpen onClose={() => {}} onSave={() => {}} />);
    await waitFor(() => expect(fetchMoveData).toHaveBeenCalledWith('hb-comet', 'camp-1'));
    expect(fetchAbilityData).toHaveBeenCalledWith('hb-starborn', 'camp-1');
    expect(fetchPokemonLearnset).toHaveBeenCalledWith('hb-astrolux', 'camp-1');
  });
});
