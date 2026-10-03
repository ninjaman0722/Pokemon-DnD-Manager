import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import Step4Review from '../Step4Review';

describe('Step4Review', () => {
  const dummyPokemonInstances: any = [
    { id: 'p1', name: 'pikachu', nickname: 'Sparky', sprite_url: '', is_shiny: false, gender: 'Male', current_hp: 35, max_hp: 35, level: 5, sprites: {} },
    { id: 'p2', name: 'bulbasaur', nickname: '', sprite_url: '', is_shiny: false, gender: 'Male', current_hp: 45, max_hp: 45, level: 5, sprites: {} },
    { id: 'p3', name: 'squirtle', nickname: '', sprite_url: '', is_shiny: false, gender: 'Male', current_hp: 45, max_hp: 45, level: 5, sprites: {} }
  ];

  const dummyCustomOpponents: any = [
    { id: 'wild_1', name: 'pidgey', nickname: '', sprite_url: '', is_shiny: false, gender: 'Female', current_hp: 30, max_hp: 30, level: 3, sprites: {} }
  ];

  it('renders asymmetric warning when teams are unbalanced', () => {
    render(
      <Step4Review
        battleType="TRAINER"
        playerTeamIds={['p1']}
        opponentTeamIds={['p2', 'p3']}
        pokemonInstances={dummyPokemonInstances}
        customOpponents={[]}
        raidMultiplier={1}
      />
    );
    
    expect(screen.getByText('Asymmetric Encounter Detected')).toBeDefined();
    expect(screen.getByText(/Player team has 1 Pokémon and Opponent team has 2 Pokémon/i)).toBeDefined();
  });

  it('renders correctly for TRAINER battle', () => {
    render(
      <Step4Review
        battleType="TRAINER"
        playerTeamIds={['p1', 'p2']}
        opponentTeamIds={['p3']}
        pokemonInstances={dummyPokemonInstances}
        customOpponents={[]}
        raidMultiplier={1}
      />
    );
    
    expect(screen.getByText('Sparky')).toBeDefined(); // Player pokemon
    expect(screen.getByText('bulbasaur')).toBeDefined(); // Player pokemon
    expect(screen.getByText('squirtle')).toBeDefined(); // Opponent pokemon
  });

  it('renders correctly for WILD battle', () => {
    render(
      <Step4Review
        battleType="WILD"
        playerTeamIds={['p1']}
        opponentTeamIds={[]}
        pokemonInstances={dummyPokemonInstances}
        customOpponents={dummyCustomOpponents}
        raidMultiplier={1}
      />
    );
    
    expect(screen.getByText('Sparky')).toBeDefined();
    expect(screen.getByText('pidgey')).toBeDefined();
  });

  it('renders correctly for BOSS battle and applies raid multiplier', () => {
    render(
      <Step4Review
        battleType="BOSS"
        playerTeamIds={['p1']}
        opponentTeamIds={[]}
        pokemonInstances={dummyPokemonInstances}
        customOpponents={dummyCustomOpponents}
        raidMultiplier={10}
      />
    );
    
    expect(screen.getByText('Sparky')).toBeDefined();
    expect(screen.getByText('pidgey')).toBeDefined();
    expect(screen.getByText('Boss')).toBeDefined();
    
    // Check if HP is multiplied (30 max hp * 10 = 300)
    expect(screen.getByText('Lv. 3 • 300/300 HP')).toBeDefined();
  });
});
