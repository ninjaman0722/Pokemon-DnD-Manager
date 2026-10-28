import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AddPokemonModal from '../AddPokemonModal';
import { fetchPokemonList, fetchPokemonData, fetchNatures } from '../../../../utils/pokeApi/pokemon';
import { getCustomList } from '../../../../firebase/db';

vi.mock('../../../../utils/pokeApi/pokemon', () => ({
  fetchPokemonList: vi.fn(),
  fetchPokemonData: vi.fn(),
  fetchNatures: vi.fn()
}));
vi.mock('../../../../utils/pokeApi/moves', () => ({ fetchMoveList: vi.fn() }));
vi.mock('../../../../utils/pokeApi/items', () => ({ fetchItemList: vi.fn() }));

vi.mock('../../../../hooks/useFirebaseSync', () => ({
  useFirebaseSync: vi.fn(() => ({ data: { blacklist: {} } }))
}));

vi.mock('../../../../firebase/db', () => ({
  getCustomList: vi.fn()
}));

vi.mock('../../../../utils/pokemonUtils', () => ({
  calculateMaxHp: vi.fn(() => 100)
}));

describe('AddPokemonModal', () => {
  let onCloseMock: any;
  let onAddMock: any;

  beforeEach(() => {
    vi.clearAllMocks();
    onCloseMock = vi.fn();
    onAddMock = vi.fn();
    
    (fetchPokemonList as any).mockResolvedValue(['pikachu', 'charmander', 'squirtle']);
    (fetchNatures as any).mockResolvedValue(['hardy', 'adamant']);
    (getCustomList as any).mockResolvedValue([]);
    
    (fetchPokemonData as any).mockResolvedValue({
      id: 'pikachu',
      name: 'pikachu',
      level: 5,
      base_stats: { hp: 35 },
      current_hp: 35,
      max_hp: 35,
      available_abilities: [{ name: 'static', is_hidden: false }],
      status_conditions: [],
      _meta: {
        gender_rate: 4,
        level_up_moves: []
      }
    });
  });

  it('does not render when isOpen is false', () => {
    const { container } = render(<AddPokemonModal isOpen={false} onClose={onCloseMock} onAdd={onAddMock} />);
    expect(container.innerHTML).toBe('');
  });

  it('fetches and displays pokemon list when open', async () => {
    render(<AddPokemonModal isOpen={true} onClose={onCloseMock} onAdd={onAddMock} />);
    
    expect(fetchPokemonList).toHaveBeenCalled();
    
    await waitFor(() => {
      expect(screen.getByText('Pikachu')).toBeDefined();
    });
  });

  it('allows selecting a pokemon and transitioning to customize step', async () => {
    render(<AddPokemonModal isOpen={true} onClose={onCloseMock} onAdd={onAddMock} />);
    
    await waitFor(() => {
      expect(screen.getByText('Pikachu')).toBeDefined();
    });
    
    // Select button for pikachu
    const selectButtons = screen.getAllByRole('button', { name: /Select/i });
    
    await act(async () => {
      fireEvent.click(selectButtons[0]);
    });
    
    expect(fetchPokemonData).toHaveBeenCalledWith('pikachu', 5, '');
    
    await waitFor(() => {
      expect(screen.getByText('Customize Pokémon')).toBeDefined();
    });
    
    // Should see Add to Party button
    const addButton = screen.getByText(/Add to Party/i);
    expect(addButton).toBeDefined();
  });

  it('submits customized pokemon and calls onAdd', async () => {
    render(<AddPokemonModal isOpen={true} onClose={onCloseMock} onAdd={onAddMock} />);
    
    await waitFor(() => {
      expect(screen.getByText('Pikachu')).toBeDefined();
    });
    
    const selectButtons = screen.getAllByRole('button', { name: /Select/i });
    
    await act(async () => {
      fireEvent.click(selectButtons[0]);
    });
    
    await waitFor(() => {
      expect(screen.getByText('Customize Pokémon')).toBeDefined();
    });
    
    const addButton = screen.getByText(/Add to Party/i);
    fireEvent.click(addButton);
    
    expect(onAddMock).toHaveBeenCalledWith(expect.objectContaining({
      name: 'pikachu',
      ability_id: 'static',
      level: 5
    }));
    expect(onCloseMock).toHaveBeenCalled();
  });

  it("is shiny only when the DM ticks Shiny: no app-side chance (TARGET Decision 17, OUTSIDE.md 9.3)", async () => {
    const rnd = vi.spyOn(Math, 'random').mockReturnValue(0);
    for (const tick of [false, true]) {
      onAddMock.mockClear();
      const { unmount } = render(<AddPokemonModal isOpen={true} onClose={onCloseMock} onAdd={onAddMock} />);
      await waitFor(() => expect(screen.getByText('Pikachu')).toBeDefined());
      await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: /Select/i })[0]); });
      await waitFor(() => expect(screen.getByText('Customize Pokémon')).toBeDefined());
      expect(screen.queryByText(/Random \(1%\)/)).toBeNull();
      if (tick) fireEvent.click(screen.getByRole('checkbox', { name: 'Shiny' }));
      fireEvent.click(screen.getByText(/Add to Party/i));
      expect(onAddMock).toHaveBeenCalledWith(expect.objectContaining({ is_shiny: tick }));
      unmount();
    }
    rnd.mockRestore();
  });
});
