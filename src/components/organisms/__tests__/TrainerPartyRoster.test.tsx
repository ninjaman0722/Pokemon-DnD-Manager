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

  it('renders a tile per party Pokémon and one add tile for the free slots', () => {
    render(
      <TrainerPartyRoster
        trainer={mockTrainer as Trainer}
        trainerParty={[mockPokemon as PokemonInstance]}
        onSlotClick={vi.fn()}
        onAddPokemonClick={vi.fn()}
      />
    );

    expect(screen.getByText('Zardy')).toBeDefined();
    expect(screen.getByText('Lv 50')).toBeDefined();
    expect(screen.getByText('100 / 150')).toBeDefined();
    expect(screen.getAllByTestId('pokemon-tile').length).toBe(1);
    expect(screen.getByText('5 slots free')).toBeDefined();
  });

  it('selects a tile on tap when onSelectPokemon is given, otherwise picks it up', () => {
    const onSlotClick = vi.fn();
    const onSelectPokemon = vi.fn();
    const onHoverPokemon = vi.fn();
    const { rerender } = render(
      <TrainerPartyRoster
        trainer={mockTrainer as Trainer}
        trainerParty={[mockPokemon as PokemonInstance]}
        onSlotClick={onSlotClick}
        onSelectPokemon={onSelectPokemon}
        onHoverPokemon={onHoverPokemon}
      />
    );
    const tile = screen.getByTestId('pokemon-tile');
    fireEvent.mouseEnter(tile);
    expect(onHoverPokemon).toHaveBeenCalledWith('p1');
    fireEvent.click(tile);
    expect(onSelectPokemon).toHaveBeenCalledWith('p1');
    expect(onSlotClick).not.toHaveBeenCalled();

    rerender(
      <TrainerPartyRoster trainer={mockTrainer as Trainer} trainerParty={[mockPokemon as PokemonInstance]} onSlotClick={onSlotClick} />
    );
    fireEvent.click(screen.getByTestId('pokemon-tile'));
    expect(onSlotClick).toHaveBeenCalledWith({ type: 'ROSTER', index: 0 });
  });

  it('drag and drop goes through the slot handler: pick up on drag start, place on drop', () => {
    const onSlotClick = vi.fn();
    render(
      <TrainerPartyRoster
        trainer={{ ...mockTrainer, active_party: ['p1', 'p2'] } as Trainer}
        trainerParty={[mockPokemon as PokemonInstance, { ...mockPokemon, id: 'p2', nickname: 'Second' } as PokemonInstance]}
        onSlotClick={onSlotClick}
      />
    );
    const [first, second] = screen.getAllByTestId('pokemon-tile');
    expect(first.getAttribute('draggable')).toBe('true');
    fireEvent.dragStart(first, { dataTransfer: { setDragImage: vi.fn(), effectAllowed: '' } });
    expect(onSlotClick).toHaveBeenCalledWith({ type: 'ROSTER', index: 0 });
    fireEvent.drop(second);
    expect(onSlotClick).toHaveBeenLastCalledWith({ type: 'ROSTER', index: 1 });
  });

  it('shows Edit and To PC on every tile in the DM view (always visible, not on hover)', () => {
    const onEditPokemon = vi.fn();
    const onMoveToPc = vi.fn();
    render(
      <TrainerPartyRoster
        trainer={mockTrainer as Trainer}
        trainerParty={[mockPokemon as PokemonInstance]}
        onSlotClick={vi.fn()}
        onEditPokemon={onEditPokemon}
        onMoveToPc={onMoveToPc}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /edit/i }));
    expect(onEditPokemon).toHaveBeenCalledWith('p1');
    fireEvent.click(screen.getByRole('button', { name: /move zardy to pc/i }));
    expect(onMoveToPc).toHaveBeenCalledWith('p1');
  });

  it('renders advanced summary button in Player View', () => {
    const onEditPokemon = vi.fn();
    render(
      <TrainerPartyRoster
        trainer={mockTrainer as Trainer}
        trainerParty={[mockPokemon as PokemonInstance]}
        onSlotClick={vi.fn()}
        onEditPokemon={onEditPokemon}
        isPlayerView={true}
      />
    );

    const advSummaryBtn = screen.getByRole('button', { name: /view advanced summary/i });
    fireEvent.click(advSummaryBtn);
    expect(onEditPokemon).toHaveBeenCalledWith('p1');
    expect(screen.getByTestId('pokemon-tile').getAttribute('draggable')).toBe('false');
  });
});
