import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useInventory } from '../useInventory';
import { fetchItemList, fetchItemData, fetchItemCategories, fetchItemPockets } from '../../utils/pokeApi/items';
import type { Trainer, PokemonInstance } from '../../schema';
import { rememberLabels } from '../../utils/slug';

vi.mock('../../utils/pokeApi/items', () => ({
  fetchItemList: vi.fn(),
  fetchItemData: vi.fn(),
  fetchItemCategories: vi.fn(),
  fetchItemPockets: vi.fn()
}));
vi.mock('../../utils/pokeApi/moves', () => ({ fetchMoveData: vi.fn() }));
vi.mock('../../utils/pokeApi/pokemon', () => ({ fetchPokemonLearnset: vi.fn() }));

describe('useInventory', () => {
  const dummyTrainer = {
    id: 't1',
    name: 'Ash',
    role: 'Trainer',
    categoryId: 'cat1',
    campaign_id: 'camp1',
    is_dm: false,
    money: 1000,
    inventory: {
      'potion': {
        id: 'potion',
        name: 'Potion',
        quantity: 5,
        category: 'healing',
        sprite_url: 'url',
        effect_text: 'heals 20 hp'
      }
    },
    active_party: [],
    pc_boxes: [],
    active_perks: []
  };

  const dummyParty = [
    { id: 'p1', name: 'pikachu', species_id: 'pikachu', nickname: '', gender: 'Male', level: 5, nature: 'Hardy', ability_id: 'static', moveset: [], base_stats: {hp: 1, attack: 1, defense: 1, 'special-attack': 1, 'special-defense': 1, speed: 1}, current_hp: 1, max_hp: 1, status_conditions: [], stat_stages: {attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0, evasion: 0, accuracy: 0}, owner_id: 't1', campaign_id: 'camp1', types: [] }
  ];

  let updateInventoryMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    updateInventoryMock = vi.fn();
    
    (fetchItemPockets as any).mockResolvedValue(['healing', 'machines', 'berries']);
    (fetchItemCategories as any).mockResolvedValue([
      { name: 'healing', pocket: 'healing' },
      { name: 'machines', pocket: 'machines' }
    ]);
    (fetchItemList as any).mockResolvedValue(['potion', 'antidote']);
  });

  // UI_AUDIT #3: the bag's add-item search lists the campaign's homebrew items, found by name
  it("searches the campaign's homebrew items by name", async () => {
    rememberLabels([{ id: 'hb-comet1', name: 'Comet Ball' }]);
    (fetchItemList as any).mockImplementation(async (_limit: number, campaignId?: string) => (campaignId === 'camp1' ? ['hb-comet1', 'potion'] : ['potion']));
    const { result } = renderHook(() => useInventory(dummyTrainer as unknown as Trainer, dummyParty as unknown as PokemonInstance[], updateInventoryMock));
    await waitFor(() => expect(result.current.isFetchingList).toBe(false));
    act(() => result.current.setSearchTerm('comet'));
    expect(result.current.filteredSearchList).toContain('hb-comet1');
  });

  it('initializes and fetches API data correctly', async () => {
    const { result } = renderHook(() => useInventory(dummyTrainer as unknown as Trainer, dummyParty as unknown as PokemonInstance[], updateInventoryMock));
    
    expect(result.current.isFetchingList).toBe(true);
    
    await waitFor(() => {
      expect(result.current.isFetchingList).toBe(false);
    });
    
    expect(result.current.pockets).toContain('healing');
    expect(result.current.inventoryItems.length).toBe(1);
    expect(result.current.inventoryItems[0].name).toBe('Potion');
  });

  it('can add a new item', async () => {
    (fetchItemData as any).mockResolvedValue({
      id: 'antidote',
      name: 'Antidote',
      category: 'healing',
      sprite_url: 'url2',
      effect_text: 'cures poison',
      cost: 100
    });

    const { result } = renderHook(() => useInventory(dummyTrainer as unknown as Trainer, dummyParty as unknown as PokemonInstance[], updateInventoryMock));
    
    await waitFor(() => {
      expect(result.current.isFetchingList).toBe(false);
    });
    
    await act(async () => {
      await result.current.handleAddItem('antidote');
    });
    
    expect(fetchItemData).toHaveBeenCalledWith('antidote', 'camp1');
    expect(updateInventoryMock).toHaveBeenCalledWith(expect.objectContaining({
      'potion': expect.any(Object),
      'antidote': expect.objectContaining({ quantity: 1 })
    }));
  });

  it('can update item quantity', async () => {
    const { result } = renderHook(() => useInventory(dummyTrainer as unknown as Trainer, dummyParty as unknown as PokemonInstance[], updateInventoryMock));
    
    act(() => {
      result.current.handleQuantityChange('potion', 10);
    });
    
    expect(updateInventoryMock).toHaveBeenCalledWith({
      'potion': expect.objectContaining({ quantity: 10 })
    });
  });

  it('removes item if quantity drops to 0', async () => {
    const { result } = renderHook(() => useInventory(dummyTrainer as unknown as Trainer, dummyParty as unknown as PokemonInstance[], updateInventoryMock));
    
    act(() => {
      result.current.handleQuantityChange('potion', 0);
    });
    
    expect(updateInventoryMock).toHaveBeenCalledWith({});
  });
});
