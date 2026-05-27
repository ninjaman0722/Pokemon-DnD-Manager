import { describe, it, expect, beforeEach } from 'vitest';
import { BattleEngine } from '../BattleEngine';

describe('BattleEngine - Phase 5.1 Combat Loop', () => {
  let engine;

  const mockPlayer = {
    id: 'p1',
    name: 'Pikachu',
    base_stats: { speed: 90 },
    stat_stages: { speed: 0, attack: 2 }, // Pikachu has boosted attack
    status_conditions: [{ type: 'confusion', is_volatile: true }, { type: 'burn', is_volatile: false }]
  };

  const mockPlayer2 = {
    id: 'p2',
    name: 'Squirtle',
    base_stats: { speed: 43 },
    stat_stages: { speed: 0 },
    status_conditions: []
  };

  const mockEnemy = {
    id: 'e1',
    name: 'Geodude',
    base_stats: { speed: 20 },
    stat_stages: { speed: 0 },
    status_conditions: []
  };

  beforeEach(() => {
    engine = new BattleEngine();
    engine.initializeField([mockPlayer, mockPlayer2], [mockEnemy]);
  });

  it('should initialize field and turn order correctly', () => {
    expect(engine.combatants.length).toBe(3);
    expect(engine.turnOrder.length).toBe(3);
    
    // Turn order should be sorted by initiative (Speed). Pikachu > Squirtle > Geodude
    expect(engine.turnOrder[0].id).toBe('p1');
    expect(engine.turnOrder[2].id).toBe('e1');
  });

  it('should correctly advance the turn index', () => {
    expect(engine.currentTurnIndex).toBe(0);
    
    const state = engine.nextTurn();
    expect(state.currentTurnIndex).toBe(1);
    expect(state.activeCombatantId).toBe('p2');
    expect(state.round).toBe(1);
  });

  it('should correctly progress the round when turn index reaches the end', () => {
    engine.nextTurn(); // P2's turn
    engine.nextTurn(); // E1's turn
    const state = engine.nextTurn(); // Back to P1, Round 2

    expect(state.currentTurnIndex).toBe(0);
    expect(state.activeCombatantId).toBe('p1');
    expect(state.round).toBe(2);
  });

  it('should clear stat stages and volatile statuses upon switching out', () => {
    engine.switchCombatant('p1', 'p2');
    
    const pikachuAfterSwitch = engine.combatants.find(c => c.id === 'p1');
    
    // Stat stages should reset to 0
    expect(pikachuAfterSwitch.stat_stages.attack).toBe(0);
    
    // Volatile status (confusion) should be removed, but Burn should remain
    expect(pikachuAfterSwitch.status_conditions.length).toBe(1);
    expect(pikachuAfterSwitch.status_conditions[0].type).toBe('burn');
  });
});
