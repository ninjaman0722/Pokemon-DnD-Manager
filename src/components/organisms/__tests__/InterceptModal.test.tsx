import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { InterceptModal } from '../InterceptModal';
import { calculateAttackDamage } from '../../../engine/DamageCalculator';

vi.mock('../../../engine/DamageCalculator', () => ({
  calculateAttackDamage: vi.fn((_attacker: any, _target: any, _move: any, isCrit: boolean) => ({ damage: isCrit ? 30 : 20, multiplier: 1 }))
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
    move: dummyMove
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

  it('asks for the damage roll (85-100) and applies the damage at that roll', () => {
    const original = vi.mocked(calculateAttackDamage).getMockImplementation()!;
    vi.mocked(calculateAttackDamage).mockImplementation((_a: any, _t: any, _m: any, _crit: boolean, _s?: any, random = 1) => ({ damage: Math.floor(40 * random), multiplier: 1 }));
    try {
      render(<InterceptModal intercept={interceptData} allCombatants={allCombatants} onResolve={onResolveMock} />);
      expect(screen.getByText('34–40')).toBeDefined();
      const apply = screen.getByRole('button', { name: /Roll for damage first/i }) as HTMLButtonElement;
      expect(apply.disabled).toBe(true);

      fireEvent.change(screen.getByLabelText(/Damage roll on Charmander/i), { target: { value: '90' } });
      fireEvent.click(screen.getByText('Apply Action Resolutions'));
      expect(onResolveMock).toHaveBeenCalledWith([expect.objectContaining({ targetId: 'd1', resolution: 'hit', calculatedDamage: 36 })]);
    } finally {
      vi.mocked(calculateAttackDamage).mockImplementation(original);
    }
  });
});
