import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { InventoryGrid } from '../InventoryGrid';
import { useInventory } from '../../../hooks/useInventory';
import type { Trainer } from '../../../schema';

// Mock useInventory hook
const mockSetActivePocket = vi.fn();
const mockSetTabSearchTerm = vi.fn();
const mockSetSortBy = vi.fn();
const mockSetSearchTerm = vi.fn();
const mockSetQuantityToAdd = vi.fn();
const mockHandleAddItem = vi.fn();
const mockHandleActionClick = vi.fn();
const mockHandleQuantityChange = vi.fn();
const mockResetAction = vi.fn();

vi.mock('../../../hooks/useInventory', () => ({
  useInventory: vi.fn(() => ({
    pockets: ['pokeballs', 'medicine', 'berries', 'Search'],
    activePocket: 'pokeballs',
    setActivePocket: mockSetActivePocket,
    tabSearchTerm: '',
    setTabSearchTerm: mockSetTabSearchTerm,
    sortBy: 'name-asc',
    setSortBy: mockSetSortBy,
    searchTerm: '',
    setSearchTerm: mockSetSearchTerm,
    quantityToAdd: 1,
    setQuantityToAdd: mockSetQuantityToAdd,
    isAdding: false,
    isFetchingList: false,
    error: null,
    usingItemKey: null,
    activeAction: null,
    evaluatingTm: null,
    tmCompatibility: {},
    inventory: {
      'poke-ball': { id: 'poke-ball', name: 'Poke Ball', quantity: 5, category: 'pokeballs', effect_text: 'Catch Pokemon' },
      'potion': { id: 'potion', name: 'Potion', quantity: 10, category: 'medicine', effect_text: 'Heal 20 HP' }
    },
    inventoryItems: [
      { id: 'poke-ball', name: 'Poke Ball', quantity: 5, category: 'pokeballs', effect_text: 'Catch Pokemon' }
    ],
    filteredSearchList: [],
    handleAddItem: mockHandleAddItem,
    handleActionClick: mockHandleActionClick,
    handleQuantityChange: mockHandleQuantityChange,
    resetAction: mockResetAction
  }))
}));

describe('InventoryGrid', () => {
  const mockTrainer: Partial<Trainer> = {
    id: 't1',
    name: 'Red',
    inventory: {}
  };

  it('renders pocket tabs and search bar', () => {
    render(
      <InventoryGrid
        trainer={mockTrainer as Trainer}
        partyPokemon={[]}
        onUpdateInventory={vi.fn()}
        onUseItem={vi.fn()}
        onGiveItem={vi.fn()}
      />
    );

    // Verify pocket tabs are rendered
    expect(screen.getAllByText('pokeballs').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Search').length).toBeGreaterThan(0);

    // Verify sort by select dropdown
    expect(screen.getByRole('combobox')).toBeDefined();

    // Verify search input
    expect(screen.getByPlaceholderText('Filter pokeballs...')).toBeDefined();
  });

  it('renders items in the active pocket', () => {
    render(
      <InventoryGrid
        trainer={mockTrainer as Trainer}
        partyPokemon={[]}
        onUpdateInventory={vi.fn()}
        onUseItem={vi.fn()}
        onGiveItem={vi.fn()}
      />
    );

    // Verify item card elements
    expect(screen.getByText('Poke Ball')).toBeDefined();
    expect(screen.getByDisplayValue('5')).toBeDefined();
  });

  it('handles pocket changes and search filtering inputs', () => {
    render(
      <InventoryGrid
        trainer={mockTrainer as Trainer}
        partyPokemon={[]}
        onUpdateInventory={vi.fn()}
        onUseItem={vi.fn()}
        onGiveItem={vi.fn()}
      />
    );

    // Click search pocket tab
    fireEvent.click(screen.getAllByText('Search')[0]);
    expect(mockSetActivePocket).toHaveBeenCalledWith('Search');

    // Type in filter input
    const filterInput = screen.getByPlaceholderText('Filter pokeballs...');
    fireEvent.change(filterInput, { target: { value: 'ultra' } });
    expect(mockSetTabSearchTerm).toHaveBeenCalledWith('ultra');
  });

  it('renders DM Add Item Panel in DM view', () => {
    render(
      <InventoryGrid
        trainer={mockTrainer as Trainer}
        partyPokemon={[]}
        onUpdateInventory={vi.fn()}
        onUseItem={vi.fn()}
        onGiveItem={vi.fn()}
        isPlayerView={false}
      />
    );

    // Search database input should be present
    expect(screen.getByPlaceholderText('Search database to add item...')).toBeDefined();
  });

  it('PP Up asks for one of the Pokémon\'s moves after the Pokémon, and passes it on (OUTSIDE.md 3.5)', () => {
    const base = (useInventory as any).getMockImplementation()();
    (useInventory as any).mockReturnValueOnce({ ...base, usingItemKey: 'pp-up', activeAction: 'USE',
      inventory: { ...base.inventory, 'pp-up': { id: 'pp-up', name: 'pp-up', quantity: 1, category: 'vitamins', effect_text: '' } } })
      .mockReturnValue({ ...base, usingItemKey: 'pp-up', activeAction: 'USE',
        inventory: { ...base.inventory, 'pp-up': { id: 'pp-up', name: 'pp-up', quantity: 1, category: 'vitamins', effect_text: '' } } });
    const onUseItem = vi.fn();
    const pika: any = { id: 'p1', name: 'pikachu', nickname: 'Sparky', level: 20, current_hp: 50, max_hp: 50, moveset: ['thunderbolt', 'quick-attack'],
      moves_details: { thunderbolt: { pp: 10, max_pp: 15 } }, sprite_url: '' };
    render(<InventoryGrid trainer={mockTrainer as Trainer} partyPokemon={[pika]} onUpdateInventory={vi.fn()} onUseItem={onUseItem} onGiveItem={vi.fn()} />);
    fireEvent.click(screen.getByText('Sparky'));
    expect(onUseItem).not.toHaveBeenCalled();
    expect(screen.getByText('10/15 PP')).toBeDefined();
    fireEvent.click(screen.getByText('Thunderbolt'));
    expect(onUseItem).toHaveBeenCalledWith('p1', 'pp-up', expect.objectContaining({ id: 'pp-up' }), 'thunderbolt');
    (useInventory as any).mockImplementation(() => base);
  });
});
