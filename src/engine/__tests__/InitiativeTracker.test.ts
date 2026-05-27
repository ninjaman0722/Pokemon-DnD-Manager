import { describe, it, expect } from 'vitest';
import { calculateInitiative } from '../InitiativeTracker';

describe('InitiativeTracker Engine', () => {
  const mockPokemon = {
    base_stats: {
      speed: 100
    },
    stat_stages: {
      speed: 0
    }
  };

  const slowPokemon = {
    base_stats: {
      speed: 30
    },
    stat_stages: {
      speed: 0
    }
  };

  const priorityMove = {
    priority: 1
  };

  const negativePriorityMove = {
    priority: -1
  };

  const normalMove = {
    priority: 0
  };

  it('should calculate base initiative correctly with a dice roll', () => {
    // Speed: 100
    // Dice: 10
    // Priority: 0
    // Total: 0 + 100 + 10 = 110
    const score = calculateInitiative(mockPokemon, normalMove, 10);
    expect(score).toBe(110);
  });

  it('should calculate initiative correctly with negative speed modifier', () => {
    // Speed: 30
    // Dice: 15
    // Priority: 0
    // Total: 0 + 30 + 15 = 45
    const score = calculateInitiative(slowPokemon, normalMove, 15);
    expect(score).toBe(45);
  });

  it('should apply positive move priority correctly', () => {
    // Speed: 100
    // Dice: 5
    // Priority: 1 -> 10000
    // Total: 10000 + 100 + 5 = 10105
    const score = calculateInitiative(mockPokemon, priorityMove, 5);
    expect(score).toBe(10105);
  });

  it('should apply negative move priority correctly', () => {
    // Speed: 100
    // Dice: 15
    // Priority: -1 -> -10000
    // Total: -10000 + 100 + 15 = -9885
    const score = calculateInitiative(mockPokemon, negativePriorityMove, 15);
    expect(score).toBe(-9885);
  });

  it('should factor in stat stage changes for speed', () => {
    // Speed: 100, Stage: +2 (multiplier x2) -> Effective: 200
    // Dice: 10
    // Priority: 0
    // Total: 0 + 200 + 10 = 210
    const buffedPokemon = {
      base_stats: { speed: 100 },
      stat_stages: { speed: 2 }
    };
    const score = calculateInitiative(buffedPokemon, normalMove, 10);
    expect(score).toBe(210);
  });

  it('should handle missing move or dice roll gracefully', () => {
    // Speed: 100
    // Priority: 0, Dice: 0
    // Total: 0 + 100 + 0 = 100
    const score = calculateInitiative(mockPokemon);
    expect(score).toBe(100);
  });

  it('should apply paralysis speed penalty (50% cut)', () => {
    // Speed: 100, Paralyzed -> Effective: 50
    // Dice: 10
    // Priority: 0
    // Total: 0 + 50 + 10 = 60
    const paralyzedPokemon = {
      base_stats: { speed: 100 },
      stat_stages: { speed: 0 },
      status_conditions: [{ type: 'Paralyzed', turns_active: 0 }]
    };
    const score = calculateInitiative(paralyzedPokemon, normalMove, 10);
    expect(score).toBe(60);
  });

  it('should reverse speed priority when Trick Room is active', () => {
    // Speed: 100 -> In Trick Room: 10000 - 100 = 9900
    // Dice: 5
    // Priority: 0
    // Total: 0 + 9900 + 5 = 9905
    const scoreA = calculateInitiative(mockPokemon, normalMove, 5, true);
    expect(scoreA).toBe(9905);

    // Speed: 30 -> In Trick Room: 10000 - 30 = 9970
    // Dice: 5
    // Priority: 0
    // Total: 0 + 9970 + 5 = 9975
    const scoreB = calculateInitiative(slowPokemon, normalMove, 5, true);
    expect(scoreB).toBe(9975);

    // Slower pokemon B (Speed 30) should have higher score than faster pokemon A (Speed 100)
    expect(scoreB).toBeGreaterThan(scoreA);
  });
});
