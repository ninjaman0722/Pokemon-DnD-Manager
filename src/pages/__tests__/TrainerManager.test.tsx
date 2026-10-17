import { vi } from 'vitest';

// Mock routing
vi.mock('react-router-dom', () => ({
  useParams: vi.fn(() => ({})),
  useSearchParams: vi.fn(() => [new URLSearchParams('?campaignId=camp123'), vi.fn()]),
  useNavigate: vi.fn(() => vi.fn()),
}));

// Mock Zustand Drag Store
vi.mock('../../store/zustand/useDragStore', () => ({
  useDragStore: vi.fn((selector) => {
    const state = {
      heldPokemon: null,
      setHeldPokemon: vi.fn(),
      mousePos: { x: 0, y: 0 },
      setMousePos: vi.fn()
    };
    return selector(state);
  })
}));

const mockToggleCategory = vi.fn();
const mockNewCategory = vi.fn();
const mockSaveTrainerProfile = vi.fn();
const mockSetSelectedTrainerId = vi.fn();

// Mock useTrainerManager matching the relative path of the module
vi.mock('../../hooks/useTrainerManager', () => ({
  useTrainerManager: vi.fn(() => ({
    selectedTrainerId: 't1',
    setSelectedTrainerId: mockSetSelectedTrainerId,
    rosterView: 'ROSTER',
    setRosterView: vi.fn(),
    expandedCategories: { 'default': true },
    isEditingProfile: false,
    setIsEditingProfile: vi.fn(),
    isAddModalOpen: false,
    setIsAddModalOpen: vi.fn(),
    editingPokemonId: null,
    setEditingPokemonId: vi.fn(),
    editForm: { name: 'Ash Ketchum', role: 'Trainer', money: 1500, user_id: 'trainer1' },
    setEditForm: vi.fn(),
    timeOfDay: 'day',
    weather: 'clear',
    campaign: { id: 'camp123', name: 'Kanto Adventure', timeOfDay: 'day', weather: 'clear' },
    displayCategories: [
      { id: 'default', name: 'Players', isDefault: true, order: -1, campaign_id: 'camp123' },
      { id: 'cat2', name: 'Gym Leaders', order: 1, campaign_id: 'camp123' }
    ],
    selectedTrainer: { id: 't1', name: 'Ash Ketchum', role: 'Trainer', money: 1500, user_id: 'trainer1', inventory: {}, categoryId: 'default', active_party: ['p1'] },
    trainerParty: [
      { id: 'p1', name: 'Pikachu', nickname: 'Sparky', level: 25, current_hp: 40, max_hp: 40, types: ['electric'], owner_id: 't1', is_shiny: false, base_stats: { hp: 35, attack: 55, defense: 40, 'special-attack': 50, 'special-defense': 50, speed: 90 } }
    ],
    trainers: [
      { id: 't1', name: 'Ash Ketchum', role: 'Trainer', money: 1500, user_id: 'trainer1', inventory: {}, categoryId: 'default', active_party: ['p1'] }
    ],
    pokemonInstances: [
      { id: 'p1', name: 'Pikachu', nickname: 'Sparky', level: 25, current_hp: 40, max_hp: 40, types: ['electric'], owner_id: 't1', is_shiny: false, base_stats: { hp: 35, attack: 55, defense: 40, 'special-attack': 50, 'special-defense': 50, speed: 90 } }
    ],
    availableWeatherOptions: [
      { value: 'clear', label: 'Clear' },
      { value: 'rain', label: 'Rain' }
    ],
    DEFAULT_TIME_OPTIONS: [
      { value: 'day', label: 'Day' },
      { value: 'night', label: 'Night' },
      { value: 'dusk', label: 'Dusk' }
    ],
    catsLoading: false,
    trainersLoading: false,
    toggleCategory: mockToggleCategory,
    handleNewCategory: mockNewCategory,
    handleSaveProfile: mockSaveTrainerProfile,
    handleDeleteCategory: vi.fn(),
    handleNewTrainer: vi.fn(),
    handleDeleteTrainer: vi.fn(),
  }))
}));

// Mock DB functions called statically
vi.mock('../../firebase/db', () => ({
  updatePokemon: vi.fn(),
  updateTrainer: vi.fn(),
  subscribeToDocument: vi.fn(() => () => {}),
  subscribeToCollection: vi.fn(() => () => {})
}));

import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import TrainerManager from '../TrainerManager';

describe('TrainerManager Integration', () => {
  it('renders trainer selection side panel and details header', () => {
    render(<TrainerManager />);
    
    // Check main header
    expect(screen.getByText('Trainer Manager')).toBeDefined();
    
    // Check trainer profile header displays selected trainer info
    expect(screen.getAllByText('Ash Ketchum').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Trainer').length).toBeGreaterThan(0);
    expect(screen.getByText(/₽\s*1,500/)).toBeDefined();
  });

  it('shows the first party Pokémon in the summary panel without hovering, with labelled Time/Weather in the header', () => {
    render(<TrainerManager />);
    const summary = screen.getByRole('region', { name: 'Summary' });
    expect(summary.textContent).toContain('Sparky');
    expect(summary.textContent).toContain('Pikachu');
    expect(screen.getByLabelText('Time of day')).toBeDefined();
    expect(screen.getByLabelText('Weather')).toBeDefined();
    expect(screen.getByRole('button', { name: /Move Sparky to PC/i })).toBeDefined();
  });

  it('allows clicking new category buttons and triggers handlers', () => {
    render(<TrainerManager />);
    
    // Click custom category button in layout
    const newCategoryBtn = screen.getByRole('button', { name: /New Category/i });
    expect(newCategoryBtn).toBeDefined();
    fireEvent.click(newCategoryBtn);
    expect(mockNewCategory).toHaveBeenCalled();
  });
});
