import { describe, it, expect } from 'vitest';
import { resolveTurn } from '../TurnResolver';
import { StatusMechanics } from '../data/statuses';

describe('VTT Dynamic Status Conditions Integration Tests', () => {

  const createMockPokemon = (id: string, side: 'player' | 'opponent', extra = {}): any => ({
    id,
    name: id.toUpperCase(),
    side,
    level: 50,
    types: ['normal'],
    ability_id: 'none',
    current_hp: 100,
    max_hp: 100,
    base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
    stat_stages: { attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0 },
    status_conditions: [] as any[],
    moves_details: {},
    ...extra
  });

  it('should apply burn damage (1/16 max HP) at turn end', () => {
    const pika = createMockPokemon('pika', 'player', {
      current_hp: 100,
      status_conditions: [{ type: 'burned', turns_active: 0 }]
    });

    const session = {
      queued_actions: {},
      active_pokemon_ids: ['pika'],
      field_effects: {}
    };

    const res = resolveTurn([pika], [pika], session, {});
    expect(res.hpUpdates['pika']).toBe(94); // 100 - 6 = 94
    expect(res.logs.some(l => l.includes("takes damage from its burn"))).toBe(true);
  });

  it('should apply poison damage (1/8 max HP) at turn end', () => {
    const pika = createMockPokemon('pika', 'player', {
      current_hp: 100,
      status_conditions: [{ type: 'poisoned', turns_active: 0 }]
    });

    const session = {
      queued_actions: {},
      active_pokemon_ids: ['pika'],
      field_effects: {}
    };

    const res = resolveTurn([pika], [pika], session, {});
    expect(res.hpUpdates['pika']).toBe(88); // 100 - 12 = 88
    expect(res.logs.some(l => l.includes("is hurt by poison"))).toBe(true);
  });

  it('should apply badly poisoned damage scaling over time (turnsActive * 1/16)', () => {
    const pika = createMockPokemon('pika', 'player', {
      current_hp: 100,
      status_conditions: [{ type: 'badly poisoned', turns_active: 0 }]
    });

    const session = {
      queued_actions: {},
      active_pokemon_ids: ['pika'],
      field_effects: {}
    };

    // Turn 1 tick: T = 1, deals 1/16 (6 damage)
    const res1 = resolveTurn([pika], [pika], session, {});
    expect(res1.hpUpdates['pika']).toBe(94);
    
    // Turn 2 tick: T = 2, deals 2/16 (12 damage)
    const pikaTurn2 = res1.updatedCombatants!.find(c => c.id === 'pika')!;
    const res2 = resolveTurn([pikaTurn2], [pikaTurn2], session, {});
    expect(res2.hpUpdates['pika']).toBe(82); // 94 - 12 = 82
    expect(res2.logs.some(l => l.includes("takes heavy damage from poison"))).toBe(true);
  });

  it('should dynamically resolve homebrew custom status conditions added to StatusMechanics', () => {
    // Register a custom DM homebrew status 'bleed' that deals 10 HP damage at turn end
    StatusMechanics['bleed'] = [
      {
        event: { id: 'on_turn_end', parameters: {} },
        conditions: [],
        actions: [
          { id: 'deal_damage', parameters: { target: 'self', amount: '10' } },
          { id: 'display_badge', parameters: { target: 'self', text: '💥 [name] is bleeding!' } }
        ]
      }
    ];

    const pika = createMockPokemon('pika', 'player', {
      current_hp: 100,
      status_conditions: [{ type: 'bleed', turns_active: 0 }]
    });

    const session = {
      queued_actions: {},
      active_pokemon_ids: ['pika'],
      field_effects: {}
    };

    const res = resolveTurn([pika], [pika], session, {});
    expect(res.hpUpdates['pika']).toBe(90); // 100 - 10 = 90
    expect(res.logs.some(l => l.toLowerCase().includes("pika is bleeding"))).toBe(true);

    // Clean up to prevent test leakage
    delete StatusMechanics['bleed'];
  });

});
