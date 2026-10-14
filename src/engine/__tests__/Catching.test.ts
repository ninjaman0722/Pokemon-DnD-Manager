// Poké Balls are item data (CLEANUP_PLAN 3.10, Kendon answer 6): on_catch_attempt rules give the catch multiplier or an
// auto-catch; catching itself stays the d20 DC system (a deliberate difference: PS has no catching).
import { describe, it, expect, afterEach } from 'vitest';
import { ballCatch, catchBalls, allPokeBalls } from '../catching';
import { ItemMechanics } from '../data/items';
import { calculateCatchMechanics } from '../../utils/catchFormula';

const wild = (extra: Record<string, any> = {}) => ({ id: 'w', name: 'Pikachu', species_id: '25', types: ['Electric'], current_hp: 50, max_hp: 100, status_conditions: [], ...extra });

describe('official balls (the multipliers the catch assistant always used)', () => {
  it('Poké x1, Great x1.5, Ultra x2, Master auto-catch; Beast x5 on an Ultra Beast (PS pokedex tag), x0.1 otherwise', () => {
    expect(ballCatch('poke-ball', wild())).toEqual({ multiplier: 1, autoCatch: false });
    expect(ballCatch('great-ball', wild()).multiplier).toBe(1.5);
    expect(ballCatch('ultra-ball', wild()).multiplier).toBe(2);
    expect(ballCatch('master-ball', wild()).autoCatch).toBe(true);
    expect(ballCatch('beast-ball', wild()).multiplier).toBe(0.1);
    // a PokéAPI instance stores the Dex number: the tag is found by name (the old list compared species_id)
    expect(ballCatch('beast-ball', wild({ name: 'Nihilego', species_id: '793' })).multiplier).toBe(5);
    expect(ballCatch('net-ball', wild())).toEqual({ multiplier: 1, autoCatch: false });
  });

  it('the catch assistant offers the balls with catch data; any ball can hold a Pokémon', () => {
    expect(catchBalls()).toEqual(['poke-ball', 'great-ball', 'ultra-ball', 'master-ball', 'beast-ball']);
    expect(allPokeBalls()).toContain('cherish-ball');
  });
});

describe('homebrew balls built from rules', () => {
  afterEach(() => { delete ItemMechanics['dream catcher']; delete ItemMechanics['sure shot ball']; });

  it('a "Dream Catcher": x4 on a sleeping Pokémon, x1 otherwise, through the same d20 DC', () => {
    ItemMechanics['dream catcher'] = [
      { event: { id: 'on_catch_attempt', parameters: {} }, conditions: [], actions: [{ id: 'catch_multiplier', parameters: { multiplier: 1 } }] },
      { event: { id: 'on_catch_attempt', parameters: {} }, conditions: [{ id: 'check_status', parameters: { target: 'self', operator: 'Specific Status', status_value: 'sleep' } }],
        actions: [{ id: 'catch_multiplier', parameters: { multiplier: 4 } }] }
    ];
    expect(ballCatch('dream catcher', wild()).multiplier).toBe(1);
    expect(ballCatch('dream catcher', wild({ status_conditions: [{ type: 'Asleep' }] })).multiplier).toBe(4);
    expect(catchBalls()).toContain('dream catcher');
    const dc = (ballBonus: number) => calculateCatchMechanics({ hpMax: 100, hpCurrent: 50, baseCatchRate: 45, ballBonus, statusBonus: 1, isShiny: false, additionalModifier: 0 }).playerModifier;
    expect(dc(4)).toBeGreaterThan(dc(1));
  });

  it('a homebrew ball with auto_catch, and one gated on the target\'s type', () => {
    ItemMechanics['sure shot ball'] = [{ event: { id: 'on_catch_attempt', parameters: {} },
      conditions: [{ id: 'check_type', parameters: { target: 'self', operator: 'Equal To', type_value: 'Water' } }], actions: [{ id: 'auto_catch', parameters: {} }] }];
    expect(ballCatch('sure shot ball', wild()).autoCatch).toBe(false);
    expect(ballCatch('sure shot ball', wild({ types: ['Water'] })).autoCatch).toBe(true);
  });
});
