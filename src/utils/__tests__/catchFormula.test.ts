import { describe, it, expect } from 'vitest';
import { calculateCatchMechanics } from '../catchFormula';
import { baseCatchDC } from '../catchFormula';
import { ballCatch } from '../../engine/catching';

describe('calculateCatchMechanics', () => {
  it('calculates standard static base DC and player modifier at full HP', () => {
    const params = {
      hpMax: 100,
      hpCurrent: 100,
      baseCatchRate: 45, // typical starter catch rate is 45
      ballBonus: 1.0,
      statusBonus: 1.0,
      isShiny: false,
      additionalModifier: 0,
    };

    const results = calculateCatchMechanics(params);

    // Static base DC calculation:
    // aBase = (1 / 3) * 45 = 15
    // baseFourthRoot = Math.pow(15 / 255, 0.25) ≈ 0.4925
    // baseDC = Math.max(2, 21 - Math.round(20 * 0.4925)) = 21 - 10 = 11
    expect(results.baseDC).toBe(11);
    expect(results.isAutoCatch).toBe(false);
    expect(results.error).toBeUndefined();
    expect(results.aCurrent).toBeGreaterThan(0);
  });

  it('guarantees auto-catch for Master Ball', () => {
    const params = {
      hpMax: 500,
      hpCurrent: 500,
      baseCatchRate: 3, // very low catch rate (e.g., legendary)
      ballBonus: 1.0,
      autoCatch: true,
      statusBonus: 1.0,
      isShiny: false,
      additionalModifier: 0,
    };

    const results = calculateCatchMechanics(params);
    expect(results.isAutoCatch).toBe(true);
    expect(results.playerModifier).toBe(0);
  });

  it('guarantees auto-catch when current catch rate (aCurrent) exceeds 255', () => {
    const params = {
      hpMax: 100,
      hpCurrent: 10,
      baseCatchRate: 255, // maximum base catch rate
      ballBonus: 2.0, // x2 bonus
      statusBonus: 2.0, // status multiplier
      isShiny: false,
      additionalModifier: 0,
    };

    const results = calculateCatchMechanics(params);
    expect(results.isAutoCatch).toBe(true);
    expect(results.aCurrent).toBeGreaterThanOrEqual(255);
  });

  it('handles negative or zero max HP by returning an error', () => {
    const paramsZero = {
      hpMax: 0,
      hpCurrent: 0,
      baseCatchRate: 45,
      ballBonus: 1.0,
      statusBonus: 1.0,
      isShiny: false,
      additionalModifier: 0,
    };

    const resultsZero = calculateCatchMechanics(paramsZero);
    expect(resultsZero.error).toBe('Invalid HP');
    expect(resultsZero.baseDC).toBe(20);
    expect(resultsZero.playerModifier).toBe(0);

    const paramsNegative = {
      ...paramsZero,
      hpMax: -10,
    };
    const resultsNegative = calculateCatchMechanics(paramsNegative);
    expect(resultsNegative.error).toBe('Invalid HP');
  });

  it('handles Beast Ball modifier correctly on Ultra Beasts vs normal Pokémon', () => {
    // 1. On an Ultra Beast
    const paramsUB = {
      hpMax: 100,
      hpCurrent: 50,
      baseCatchRate: 45,
      ballBonus: ballCatch('beast-ball', { name: 'Nihilego' }).multiplier, // 5 (PS tag Ultra Beast)
      statusBonus: 1.0,
      isShiny: false,
      additionalModifier: 0,
    };
    const resultsUB = calculateCatchMechanics(paramsUB);

    // 2. On a non-Ultra Beast
    const paramsNormal = {
      ...paramsUB,
      ballBonus: ballCatch('beast-ball', { name: 'Pikachu' }).multiplier, // 0.1
    };
    const resultsNormal = calculateCatchMechanics(paramsNormal);

    // Beast ball multiplier for UB (5.0) vs Normal (0.1)
    // The ratio should be exactly 50x difference in aCurrent
    expect(resultsUB.aCurrent).toBeCloseTo(resultsNormal.aCurrent * 50, 4);
  });

  it('handles additionalModifier parameter by adding it to playerModifier', () => {
    const paramsWithoutMod = {
      hpMax: 100,
      hpCurrent: 50,
      baseCatchRate: 45,
      ballBonus: 1.0,
      statusBonus: 1.0,
      isShiny: false,
      additionalModifier: 0,
    };
    const resultsWithout = calculateCatchMechanics(paramsWithoutMod);

    const paramsWithMod = {
      ...paramsWithoutMod,
      additionalModifier: 5,
    };
    const resultsWith = calculateCatchMechanics(paramsWithMod);

    expect(resultsWith.playerModifier).toBe(resultsWithout.playerModifier + 5);
  });

  it('ensures safety boundaries when negative current HP or excessive current HP is provided', () => {
    // Current HP negative
    const paramsNegativeCurrent = {
      hpMax: 100,
      hpCurrent: -50,
      baseCatchRate: 45,
      ballBonus: 1.0,
      statusBonus: 1.0,
      isShiny: false,
      additionalModifier: 0,
    };
    const resultsNegativeCurrent = calculateCatchMechanics(paramsNegativeCurrent);
    // Should run successfully and compute high modifier / catch rate
    expect(resultsNegativeCurrent.error).toBeUndefined();
    expect(resultsNegativeCurrent.aCurrent).toBeGreaterThan(0);

    // Current HP higher than Max HP (e.g. temporary/overheal logic if possible, or input bug)
    const paramsExcessiveCurrent = {
      hpMax: 100,
      hpCurrent: 200, // hpFactor will be ((3*100) - (2*200)) / 300 = -100 / 300 = -1/3
      baseCatchRate: 45,
      ballBonus: 1.0,
      statusBonus: 1.0,
      isShiny: false,
      additionalModifier: 0,
    };
    const resultsExcessiveCurrent = calculateCatchMechanics(paramsExcessiveCurrent);
    expect(resultsExcessiveCurrent.error).toBeUndefined();
    expect(resultsExcessiveCurrent.aCurrent).toBeLessThan(0);
    // Since aCurrent is negative, safeACurrent should be 0, yielding currentDC = 21, hence playerModifier should be baseDC - 21
    expect(resultsExcessiveCurrent.playerModifier).toBe(resultsExcessiveCurrent.baseDC - 21);
  });

  it('one base DC everywhere (Compendium, Pokédex editor, battle): Mewtwo (3) DC 16, Caterpie (255) DC 6 (OUTSIDE.md 5.4)', () => {
    expect(baseCatchDC(3)).toBe(16);
    expect(baseCatchDC(255)).toBe(6);
    expect(baseCatchDC(190)).toBe(calculateCatchMechanics({ hpMax: 10, hpCurrent: 10, baseCatchRate: 190, ballBonus: 1, statusBonus: 1, isShiny: false, additionalModifier: 0 }).baseDC);
  });
});
