import { describe, it, expect } from 'vitest';
import { calculateCatchDC } from '../CatchMechanics';

describe('CatchMechanics Engine', () => {
  const healthyPokemon = {
    max_hp: 100,
    current_hp: 100,
    status_conditions: []
  };

  const halfHpPokemon = {
    max_hp: 100,
    current_hp: 50,
    status_conditions: []
  };

  const lowHpPokemon = {
    max_hp: 100,
    current_hp: 20, // 20%
    status_conditions: []
  };

  const oneHpPokemon = {
    max_hp: 100,
    current_hp: 1, // 1%
    status_conditions: []
  };

  const sleepingPokemon = {
    max_hp: 100,
    current_hp: 100,
    status_conditions: [{ type: 'sleep', turns_active: 1 }]
  };

  const schemaAsleepPokemon = {
    max_hp: 100,
    current_hp: 100,
    status_conditions: [{ type: 'Asleep', turns_active: 1 }]
  };

  const paralyzedPokemon = {
    max_hp: 100,
    current_hp: 100,
    status_conditions: [{ type: 'paralysis', turns_active: 0 }]
  };

  const schemaParalyzedPokemon = {
    max_hp: 100,
    current_hp: 100,
    status_conditions: [{ type: 'Paralyzed', turns_active: 0 }]
  };

  // Legendary (Catch Rate 3)
  const legendaryCatchRate = 3; 
  // Base DC = 30 - Math.floor(3/10) = 30 - 0 = 30

  // Standard (Catch Rate 45) e.g. Pikachu
  const standardCatchRate = 45;
  // Base DC = 30 - Math.floor(45/10) = 30 - 4 = 26

  // Easy (Catch Rate 255) e.g. Caterpie
  const easyCatchRate = 255;
  // Base DC = 30 - Math.floor(255/10) = 30 - 25 = 5

  it('should calculate base DC correctly for a Legendary at full HP', () => {
    // 30 - 0 = 30
    const dc = calculateCatchDC(healthyPokemon, legendaryCatchRate);
    expect(dc).toBe(30);
  });

  it('should calculate base DC correctly for an easy Pokemon at full HP', () => {
    // 30 - 25 = 5
    const dc = calculateCatchDC(healthyPokemon, easyCatchRate);
    expect(dc).toBe(5);
  });

  it('should apply HP modifiers correctly (-2 for 50%)', () => {
    // Base 26, -2 for 50% HP = 24
    const dc = calculateCatchDC(halfHpPokemon, standardCatchRate);
    expect(dc).toBe(24);
  });

  it('should apply HP modifiers correctly (-5 for <= 25%)', () => {
    // Base 26, -5 for 20% HP = 21
    const dc = calculateCatchDC(lowHpPokemon, standardCatchRate);
    expect(dc).toBe(21);
  });

  it('should apply HP modifiers correctly (-8 for <= 5%)', () => {
    // Base 26, -8 for 1% HP = 18
    const dc = calculateCatchDC(oneHpPokemon, standardCatchRate);
    expect(dc).toBe(18);
  });

  it('should apply strong status modifier correctly (-5 for sleep)', () => {
    // Base 26, -5 for Sleep = 21
    const dc = calculateCatchDC(sleepingPokemon, standardCatchRate);
    expect(dc).toBe(21);
  });

  it('should apply strong status modifier correctly for schema-compliant Asleep status (-5)', () => {
    const dc = calculateCatchDC(schemaAsleepPokemon, standardCatchRate);
    expect(dc).toBe(21);
  });

  it('should apply weak status modifier correctly (-2 for paralysis)', () => {
    // Base 26, -2 for Paralysis = 24
    const dc = calculateCatchDC(paralyzedPokemon, standardCatchRate);
    expect(dc).toBe(24);
  });

  it('should apply weak status modifier correctly for schema-compliant Paralyzed status (-2)', () => {
    const dc = calculateCatchDC(schemaParalyzedPokemon, standardCatchRate);
    expect(dc).toBe(24);
  });

  it('should stack HP and Status modifiers', () => {
    // 1% HP Pokemon that is also Sleeping
    const lowHpAsleep = { ...oneHpPokemon, status_conditions: [{ type: 'sleep' }] };
    
    // Base: 26 (Standard)
    // HP Mod: -8 (1%)
    // Status Mod: -5 (Sleep)
    // Total: 26 - 8 - 5 = 13
    const dc = calculateCatchDC(lowHpAsleep, standardCatchRate);
    expect(dc).toBe(13);
  });

  it('should not let the final DC drop below 1', () => {
    // Caterpie (Base 5) at 1% HP (-8) and Asleep (-5)
    // 5 - 8 - 5 = -8, should floor at 1
    const lowHpAsleep = { ...oneHpPokemon, status_conditions: [{ type: 'sleep' }] };
    const dc = calculateCatchDC(lowHpAsleep, easyCatchRate);
    expect(dc).toBe(1);
  });
});
