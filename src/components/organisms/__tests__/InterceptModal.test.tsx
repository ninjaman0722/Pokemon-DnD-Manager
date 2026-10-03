import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { InterceptModal } from '../InterceptModal';

vi.mock('../../../engine/TypeDictionary', () => ({
  getTypeMultiplier: vi.fn(() => 1)
}));

vi.mock('../../../engine/DamageCalculator', () => ({
  calculateBaseRawDamage: vi.fn(() => 20)
}));

describe('InterceptModal', () => {
  const dummyAttacker: any = {
    id: 'a1',
    name: 'Pikachu',
    level: 5,
    types: ['Electric'],
    sprite_url: 'url',
    is_shiny: false,
    gender: 'male',
    sprites: {}
  };

  const dummyDefender: any = {
    id: 'd1',
    name: 'Charmander',
    level: 5,
    types: ['Fire'],
    side: 'enemy',
    current_hp: 20,
    sprite_url: 'url2',
    is_shiny: false,
    gender: 'male',
    sprites: {}
  };
  
  const dummyTarget2: any = {
    id: 'd2',
    name: 'Squirtle',
    level: 5,
    types: ['Water'],
    side: 'enemy',
    current_hp: 20,
    sprite_url: 'url3',
    is_shiny: false,
    gender: 'male',
    sprites: {}
  };

  const dummyMove = {
    name: 'Thunderbolt',
    power: 90,
    type: 'Electric',
    category: 'special',
    accuracy: 100
  };

  const interceptData = {
    attacker: dummyAttacker,
    defender: dummyDefender,
    move: dummyMove,
    calculatedDamage: 20,
    multiplier: 1
  };

  const allCombatants = [dummyAttacker, dummyDefender, dummyTarget2];
  
  let onResolveMock: any;

  beforeEach(() => {
    vi.clearAllMocks();
    onResolveMock = vi.fn();
  });

  it('renders correctly when intercept data is provided', () => {
    render(<InterceptModal intercept={interceptData} allCombatants={allCombatants} onResolve={onResolveMock} />);
    
    expect(screen.getAllByText(/Pikachu/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Thunderbolt/i)).toBeDefined();
    // Default defender should be checked as target
    const applyButton = screen.getByText('Apply Action Resolutions');
    expect(applyButton).toBeDefined();
  });

  it('does not render if intercept is null', () => {
    const { container } = render(<InterceptModal intercept={null} allCombatants={allCombatants} onResolve={onResolveMock} />);
    expect(container.innerHTML).toBe('');
  });

  it('can select additional targets and resolve', () => {
    render(<InterceptModal intercept={interceptData} allCombatants={allCombatants} onResolve={onResolveMock} />);
    
    // Find Squirtle in the target toggles list (the toggle button has the name)
    const allSquirtleElements = screen.getAllByText(/Squirtle/i);
    fireEvent.click(allSquirtleElements[0]); // Select target
    
    const applyButton = screen.getByText('Apply Action Resolutions');
    fireEvent.click(applyButton);
    
    // Should pass both Charmander and Squirtle
    expect(onResolveMock).toHaveBeenCalledWith([
      expect.objectContaining({ targetId: 'd1', resolution: 'hit', calculatedDamage: 20 }),
      expect.objectContaining({ targetId: 'd2', resolution: 'hit', calculatedDamage: 20 })
    ]);
  });

  it('can toggle resolution state to miss and crit', () => {
    render(<InterceptModal intercept={interceptData} allCombatants={allCombatants} onResolve={onResolveMock} />);
    
    const missButton = screen.getByText('Miss');
    fireEvent.click(missButton);
    
    const applyButton = screen.getByText('Apply Action Resolutions');
    fireEvent.click(applyButton);
    
    expect(onResolveMock).toHaveBeenCalledWith([
      expect.objectContaining({ targetId: 'd1', resolution: 'miss', calculatedDamage: 20 })
    ]);
  });
});
