import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import Step3OpponentTeam from '../Step3OpponentTeam';

vi.mock('../../modals/AddPokemonModal', () => ({
  default: ({ isOpen, onAdd }: any) => isOpen ? (
    <div data-testid="add-pokemon-modal">
      <button onClick={() => onAdd({ id: 'wild_pika', name: 'pikachu', max_hp: 35, level: 5 })}>Simulate Add Wild</button>
    </div>
  ) : null
}));

describe('Step3OpponentTeam', () => {
  const dummyTrainers: any = [
    { 
      id: 't2', 
      name: 'Gary', 
      role: 'NPC', 
      categoryId: 'default',
      active_party: ['p3', 'p4']
    }
  ];

  const dummyPokemonInstances: any = [
    { id: 'p3', name: 'Squirtle', owner_id: 't2', sprite_url: '', is_shiny: false, gender: 'Male', current_hp: 45, max_hp: 45, level: 5, sprites: {} },
    { id: 'p4', name: 'Pidgey', owner_id: 't2', sprite_url: '', is_shiny: false, gender: 'Female', current_hp: 30, max_hp: 30, level: 3, sprites: {} }
  ];

  const Wrapper = ({ 
    battleType = 'TRAINER', 
    initialOpponentTrainerIds = ['t2'], 
    initialOpponentTeamIds = [], 
    customOpponents = [] 
  }) => {
    const [opponentTeamIds, setOpponentTeamIds] = React.useState<string[]>(initialOpponentTeamIds);
    const [customOpps, setCustomOpps] = React.useState<any[]>(customOpponents);
    
    return (
      <Step3OpponentTeam
        battleType={battleType}
        trainers={dummyTrainers}
        pokemonInstances={dummyPokemonInstances}
        opponentTrainerIds={initialOpponentTrainerIds}
        opponentTeamIds={opponentTeamIds}
        setOpponentTeamIds={setOpponentTeamIds}
        customOpponents={customOpps}
        setCustomOpponents={setCustomOpps}
        raidMultiplier={1}
      />
    );
  };

  it('renders correctly for TRAINER battle type', () => {
    render(<Wrapper />);
    expect(screen.getByText("Gary's Party")).toBeDefined();
    expect(screen.getByText('Squirtle')).toBeDefined();
    expect(screen.getByText('Pidgey')).toBeDefined();
  });

  it('allows selecting pokemon for TRAINER battle type', () => {
    render(<Wrapper />);
    
    const squirtleCard = screen.getByRole('button', { name: /Squirtle/ });
    fireEvent.click(squirtleCard!);
    
    expect(screen.getByText('Slot 1')).toBeDefined();
  });

  it('renders wild encounter UI for WILD battle type', () => {
    render(<Wrapper battleType="WILD" />);
    
    expect(screen.getByText('Generate Wild Encounter')).toBeDefined();
    expect(screen.getByText('Add Wild Opponent')).toBeDefined();
  });

  it('allows adding and removing wild opponents', () => {
    render(<Wrapper battleType="WILD" />);
    
    // Add opponent
    const addButton = screen.getByText('Add Wild Opponent');
    fireEvent.click(addButton);
    
    expect(screen.getByTestId('add-pokemon-modal')).toBeDefined();
    
    const simulateAddButton = screen.getByText('Simulate Add Wild');
    fireEvent.click(simulateAddButton);
    
    expect(screen.getByText('pikachu')).toBeDefined();
    
    // Remove opponent
    const removeButtons = screen.getAllByRole('button');
    // The last button is the trash icon
    fireEvent.click(removeButtons[removeButtons.length - 1]);
    
    expect(screen.queryByText('pikachu')).toBeNull();
  });
});
