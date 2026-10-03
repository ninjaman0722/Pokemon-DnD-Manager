import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PCBoxGrid } from '../PCBoxGrid';
import type { Trainer, PokemonInstance } from '../../../schema';

vi.mock('../../../store/zustand/useDragStore', () => ({
  useDragStore: vi.fn((selector) => {
    // Return mock values for the store selectors
    const state = {
      heldPokemon: null,
      setHeldPokemon: vi.fn()
    };
    return selector(state);
  })
}));

describe('PCBoxGrid', () => {
  const mockTrainer = {
    id: 't1',
    name: 'Ash',
    campaign_id: 'c1',
    user_id: 'u1',
    is_dm: false,
    inventory: {},
    active_perks: [],
    categoryId: 'c1',
    money: 1000,
    active_party: ['p1'],
    pc_boxes: [
      {
        boxID: 'b1',
        boxName: 'Box 1',
        pokemon: Array(30).fill(null)
      }
    ],
    role: 'PLAYER',
    pokedex_seen: [],
    pokedex_caught: []
  };

  const mockPokemon = {
    id: 'p1',
    species_id: 'pikachu',
    name: 'pikachu',
    level: 5,
    owner_id: 'u1',
    campaign_id: 'c1',
    current_hp: 20,
    max_hp: 20,
    types: ['electric'],
    base_stats: { hp: 35, attack: 55, defense: 40, 'special-attack': 50, 'special-defense': 50, speed: 90 },
    nature: 'hardy',
    ability: 'static',
    moveset: ['tackle'],
    status_conditions: [],
    stat_stages: {},
    held_item: null,
    friendship: 0,
    gender: 'Male',
    is_shiny: false,
    experience: 0,
    original_trainer: 'Ash',
    catch_date: Date.now(),
    catch_location: 'Pallet Town',
    pokeball_type: 'poke-ball',
    sprite_url: 'url'
  };

  it('renders box name and navigation controls', () => {
    const onTrainerUpdate = vi.fn();
    render(
      <PCBoxGrid 
        trainer={mockTrainer as unknown as Trainer}
        allPokemon={[mockPokemon as unknown as PokemonInstance]}
        onTrainerUpdate={onTrainerUpdate}
      />
    );

    // Box title
    expect(screen.getByText('Box 1')).toBeDefined();
    // Navigation indicators
    expect(screen.getByText(/Box 1 of 1/i)).toBeDefined();
  });
});
