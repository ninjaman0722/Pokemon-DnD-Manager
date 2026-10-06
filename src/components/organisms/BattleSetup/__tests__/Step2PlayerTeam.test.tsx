import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import Step2PlayerTeam from '../Step2PlayerTeam';

describe('Step2PlayerTeam', () => {
  const dummyTrainers: any = [
    { 
      id: 't1', 
      name: 'Ash', 
      role: 'Player', 
      categoryId: 'default',
      active_party: ['p1', 'p2']
    }
  ];

  const dummyPokemonInstances: any = [
    { id: 'p1', name: 'Pikachu', owner_id: 't1', sprite_url: '', is_shiny: false, gender: 'Male', current_hp: 35, sprites: {} },
    { id: 'p2', name: 'Bulbasaur', owner_id: 't1', sprite_url: '', is_shiny: false, gender: 'Male', current_hp: 45, sprites: {} },
    { id: 'p3', name: 'Squirtle', owner_id: 't2', sprite_url: '', is_shiny: false, gender: 'Male', current_hp: 45, sprites: {} }
  ];

  const Wrapper = ({ initialPlayerTrainerIds = ['t1'], initialPlayerTeamIds = ['p1'] }) => {
    const [playerTeamIds, setPlayerTeamIds] = React.useState(initialPlayerTeamIds);
    return (
      <Step2PlayerTeam
        trainers={dummyTrainers}
        pokemonInstances={dummyPokemonInstances}
        playerTrainerIds={initialPlayerTrainerIds}
        playerTeamIds={playerTeamIds}
        setPlayerTeamIds={setPlayerTeamIds}
      />
    );
  };

  it('renders correct message when no player trainers selected', () => {
    render(<Wrapper initialPlayerTrainerIds={[]} />);
    expect(screen.getByText('No player trainers selected in Step 1.')).toBeDefined();
  });

  it('renders trainer party and allows selecting pokemon', () => {
    render(<Wrapper initialPlayerTrainerIds={['t1']} initialPlayerTeamIds={[]} />);
    
    expect(screen.getByText("Ash's Party")).toBeDefined();
    
    // Both pokemon in active_party should be visible
    expect(screen.getByText('Pikachu')).toBeDefined();
    expect(screen.getByText('Bulbasaur')).toBeDefined();
    
    const pikachuCard = screen.getByRole('button', { name: /Pikachu/ });
    fireEvent.click(pikachuCard!);
    
    // Check if slot indicator appears
    expect(screen.getByText('Slot 1')).toBeDefined();
  });

  it('allows deselecting a pokemon', () => {
    render(<Wrapper initialPlayerTrainerIds={['t1']} initialPlayerTeamIds={['p1']} />);
    
    // Initially Slot 1 should be visible
    expect(screen.getByText('Slot 1')).toBeDefined();
    
    const pikachuCard = screen.getByRole('button', { name: /Pikachu/ });
    fireEvent.click(pikachuCard!);
    
    // Should be deselected
    expect(screen.queryByText('Slot 1')).toBeNull();
  });
});
