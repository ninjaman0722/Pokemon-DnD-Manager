import { renderHook } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { usePokemonStats } from '../usePokemonStats';

vi.mock('../../utils/constants', () => ({
  NATURE_MODIFIERS: {
    Adamant: { up: 'attack', down: 'special-attack' },
    Hardy: { up: 'none', down: 'none' }
  }
}));

describe('usePokemonStats', () => {
  const baseStats = {
    hp: 45,
    attack: 49,
    defense: 49,
    'special-attack': 65,
    'special-defense': 65,
    speed: 45
  };

  it('calculates stats correctly with neutral nature', () => {
    const { result } = renderHook(() => usePokemonStats({ baseStats, level: 50, nature: 'Hardy' }));
    
    // Formula: core = floor(((2 * base + 31) * level) / 100)
    // HP = core + level + 10
    // Other = floor((core + 5) * natureMult)
    
    // HP: core = floor(((90 + 31) * 50) / 100) = floor(60.5) = 60
    // HP = 60 + 50 + 10 = 120
    expect(result.current.maxHp).toBe(120);
    expect(result.current.currentStats.hp).toBe(120);

    // Attack: core = floor(((98 + 31) * 50) / 100) = floor(64.5) = 64
    // Other = floor((64 + 5) * 1) = 69
    expect(result.current.currentStats.attack).toBe(69);
  });

  it('applies nature modifiers correctly', () => {
    const { result } = renderHook(() => usePokemonStats({ baseStats, level: 50, nature: 'Adamant' }));
    
    // Adamant boosts attack by 10%, lowers SpA by 10%
    
    // Attack: core = 64, 64+5 = 69, 69 * 1.1 = 75.9 -> floor(75.9) = 75
    expect(result.current.currentStats.attack).toBe(75);
    
    // SpA: core = floor(((130 + 31) * 50) / 100) = floor(80.5) = 80
    // Other = floor((80 + 5) * 0.9) = floor(85 * 0.9) = floor(76.5) = 76
    expect(result.current.currentStats['special-attack']).toBe(76);
  });

  it('defaults to Hardy if nature is empty', () => {
    const { result } = renderHook(() => usePokemonStats({ baseStats, level: 50, nature: '' }));
    expect(result.current.currentStats.attack).toBe(69);
  });
});
