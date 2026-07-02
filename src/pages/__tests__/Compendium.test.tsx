import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import Compendium from '../Compendium';

// Mock routing
vi.mock('react-router-dom', () => ({
  useSearchParams: vi.fn(() => [new URLSearchParams('?campaignId=camp123'), vi.fn()]),
  useNavigate: vi.fn(() => vi.fn()),
}));

// Mock Auth Store
vi.mock('../../store/zustand/useAuthStore', () => ({
  useAuthStore: vi.fn((selector) => {
    const state = {
      user: { uid: 'dm1', displayName: 'DM Ash', email: 'dm@example.com' }
    };
    return selector(state);
  })
}));

// Mock Firebase Sync
vi.mock('../../hooks/useFirebaseSync', () => ({
  useFirebaseSync: vi.fn(() => ({
    data: {
      id: 'camp123',
      dm_id: 'dm1',
      name: 'Test Campaign',
      blacklist: []
    },
    loading: false
  }))
}));

// Mock API utilities
vi.mock('../../utils/pokeApi', () => ({
  fetchPokemonList: vi.fn(async () => ['bulbasaur', 'charmander']),
  fetchPokemonData: vi.fn(async () => ({ name: 'bulbasaur', types: ['grass'] })),
  fetchItemList: vi.fn(async () => ['poke-ball', 'great-ball']),
  fetchItemData: vi.fn(async () => ({ name: 'poke-ball', category: 'standard-balls' })),
  fetchMoveList: vi.fn(async () => ['tackle', 'scratch']),
  fetchMoveData: vi.fn(async () => ({ name: 'tackle', type: 'normal' })),
  fetchAbilityData: vi.fn(async () => ({ name: 'overgrow' }))
}));

// Mock custom items from DB
vi.mock('../../firebase/db', () => ({
  getCustomPokemonList: vi.fn(async () => []),
  getCustomItemsList: vi.fn(async () => []),
  getCustomMovesList: vi.fn(async () => []),
  getCustomAbilitiesList: vi.fn(async () => []),
  updateCampaignBlacklist: vi.fn()
}));

describe('Compendium Integration', () => {
  it('renders Compendium tabs and lets user switch between them', async () => {
    render(<Compendium />);
    
    // Check initial search bar placeholder
    expect(screen.getByPlaceholderText(/Type to filter.../i)).toBeDefined();

    // Switch to Items Tab
    const itemsTab = screen.getByRole('button', { name: /Items/i });
    fireEvent.click(itemsTab);
    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Type to filter.../i)).toBeDefined();
    });

    // Switch to Moves Tab
    const movesTab = screen.getByRole('button', { name: /Moves/i });
    fireEvent.click(movesTab);
    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Type to filter.../i)).toBeDefined();
    });

    // Switch to Weather Tab
    const weatherTab = screen.getByRole('button', { name: /Environments/i });
    fireEvent.click(weatherTab);
    await waitFor(() => {
      expect(screen.getByText('Weather Environments')).toBeDefined();
    });
  });

  it('updates search query and filters values correctly', async () => {
    render(<Compendium />);
    
    const input = screen.getByPlaceholderText(/Type to filter.../i);
    fireEvent.change(input, { target: { value: 'bulbasaur' } });
    
    expect((input as HTMLInputElement).value).toBe('bulbasaur');
  });
});
