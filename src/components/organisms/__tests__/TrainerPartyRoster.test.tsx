import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { TrainerPartyRoster } from '../TrainerPartyRoster';
import type { Trainer, PokemonInstance } from '../../../schema';

vi.mock('../../../store/zustand/useDragStore', () => ({
  useDragStore: vi.fn((selector) => {
    const state = {
      heldPokemon: null,
      setHeldPokemon: vi.fn()
    };
    return selector(state);
  })
}));

describe('TrainerPartyRoster', () => {
  const mockTrainer: Partial<Trainer> = {
    id: 't1',
    name: 'Red',
    active_party: ['p1']
  };

  const mockPokemon: Partial<PokemonInstance> = {
    id: 'p1',
    species_id: 'charizard',
    name: 'Charizard',
    nickname: 'Zardy',
    level: 50,
    owner_id: 't1',
    current_hp: 100,
    max_hp: 150,
    types: ['fire', 'flying'],
    gender: 'Male',
    is_shiny: false,
    pokeball: 'poke-ball',
    status_conditions: []
  };

  it('renders party slots correctly with pokemon and empty slots', () => {
    const onSlotClick = vi.fn();
    const onHoverPokemon = vi.fn();
    render(
      <TrainerPartyRoster
        trainer={mockTrainer as Trainer}
        trainerParty={[mockPokemon as PokemonInstance]}
        onSlotClick={onSlotClick}
        onHoverPokemon={onHoverPokemon}
      />
    );

    // Verify pokemon name/nickname is rendered
    expect(screen.getByText('Zardy')).toBeDefined();
    expect(screen.getByText('Lv. 50')).toBeDefined();

    // Verify HP values
    expect(screen.getByText('100 / 150')).toBeDefined();

    // Verify empty slots are rendered (6 slots total, so 5 empty slots)
    const emptySlots = screen.getAllByText('Empty Slot');
    expect(emptySlots.length).toBe(5);
  });

  it('handles slot click and hover events', () => {
    const onSlotClick = vi.fn();
    const onHoverPokemon = vi.fn();
    render(
      <TrainerPartyRoster
        trainer={mockTrainer as Trainer}
        trainerParty={[mockPokemon as PokemonInstance]}
        onSlotClick={onSlotClick}
        onHoverPokemon={onHoverPokemon}
      />
    );

    // Hover over pokemon slot
    const zardyCard = screen.getByText('Zardy').closest('div');
    if (zardyCard) {
      fireEvent.mouseEnter(zardyCard);
      expect(onHoverPokemon).toHaveBeenCalledWith('p1');

      fireEvent.mouseLeave(zardyCard);
      expect(onHoverPokemon).toHaveBeenCalledWith(null);
    }

    // Click slot
    fireEvent.click(screen.getByText('Zardy'));
    expect(onSlotClick).toHaveBeenCalledWith({ type: 'ROSTER', index: 0 });
  });

  it('renders DM editing/remove actions in DM view', () => {
    const onSlotClick = vi.fn();
    const onHoverPokemon = vi.fn();
    const onEditPokemon = vi.fn();
    const onRemovePokemon = vi.fn();
    
    render(
      <TrainerPartyRoster
        trainer={mockTrainer as Trainer}
        trainerParty={[mockPokemon as PokemonInstance]}
        onSlotClick={onSlotClick}
        onHoverPokemon={onHoverPokemon}
        onEditPokemon={onEditPokemon}
        onRemovePokemon={onRemovePokemon}
        isPlayerView={false}
      />
    );

    // Edit and Remove buttons should be present in sliding action bar (visible on hover)
    const editBtn = screen.getByRole('button', { name: /edit/i });
    const removeBtn = screen.getByRole('button', { name: /remove/i });
    expect(editBtn).toBeDefined();
    expect(removeBtn).toBeDefined();

    fireEvent.click(editBtn);
    expect(onEditPokemon).toHaveBeenCalledWith('p1');

    fireEvent.click(removeBtn);
    expect(onRemovePokemon).toHaveBeenCalled();
  });

  it('renders advanced summary button in Player View', () => {
    const onSlotClick = vi.fn();
    const onHoverPokemon = vi.fn();
    const onEditPokemon = vi.fn();

    render(
      <TrainerPartyRoster
        trainer={mockTrainer as Trainer}
        trainerParty={[mockPokemon as PokemonInstance]}
        onSlotClick={onSlotClick}
        onHoverPokemon={onHoverPokemon}
        onEditPokemon={onEditPokemon}
        isPlayerView={true}
      />
    );

    // In player view, "View Advanced Summary" button is directly visible
    const advSummaryBtn = screen.getByRole('button', { name: /view advanced summary/i });
    expect(advSummaryBtn).toBeDefined();

    fireEvent.click(advSummaryBtn);
    expect(onEditPokemon).toHaveBeenCalledWith('p1');
  });
});
