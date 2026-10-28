import { describe, it, expect } from 'vitest';
import {
  abilityModifier, formatModifier, readAbilityScores, pointBuyCost, isPointBuyValid,
  isStandardArrayValid, isManualValid, areScoresValid, abilityScoreMethodOf, playersMayEditAbilityScores,
  POINT_BUY_COSTS, type AbilityScores,
} from '../abilityScores';

const s = (str: number, dex: number, con: number, int: number, wis: number, cha: number): AbilityScores =>
  ({ str, dex, con, int, wis, cha });

describe('ability modifier (SRD: floor((score - 10) / 2))', () => {
  it('normal, boundary and extreme scores', () => {
    expect(abilityModifier(10)).toBe(0);
    expect(abilityModifier(11)).toBe(0);
    expect(abilityModifier(15)).toBe(2);
    expect(abilityModifier(9)).toBe(-1);
    expect(abilityModifier(8)).toBe(-1);
    expect(abilityModifier(7)).toBe(-2);
    expect(abilityModifier(1)).toBe(-5);
    expect(abilityModifier(30)).toBe(10);
  });

  it('formats with a sign: +2, +0, −1', () => {
    expect(formatModifier(2)).toBe('+2');
    expect(formatModifier(0)).toBe('+0');
    expect(formatModifier(-1)).toBe('\u22121');
  });
});

describe('reading stored scores', () => {
  it('missing fields read as 10', () => {
    expect(readAbilityScores(undefined)).toEqual(s(10, 10, 10, 10, 10, 10));
    expect(readAbilityScores({ str: 15, wis: 'x' })).toEqual(s(15, 10, 10, 10, 10, 10));
  });
});

describe('point buy (SRD 5.2.1 Ability Score Point Costs, 27 points)', () => {
  it('uses the SRD cost table', () => {
    expect(POINT_BUY_COSTS).toEqual({ 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 });
    expect(pointBuyCost(s(8, 8, 8, 8, 8, 8))).toBe(0);
    expect(pointBuyCost(s(15, 15, 15, 8, 8, 8))).toBe(27);
    expect(pointBuyCost(s(14, 10, 10, 10, 10, 10))).toBe(17);
  });

  it('spending exactly 27 is allowed; 28 is not', () => {
    expect(isPointBuyValid(s(15, 15, 15, 8, 8, 8))).toBe(true);
    expect(isPointBuyValid(s(15, 15, 15, 9, 8, 8))).toBe(false);
  });

  it('scores outside 8-15 are not point-buy scores', () => {
    expect(pointBuyCost(s(16, 8, 8, 8, 8, 8))).toBeNull();
    expect(isPointBuyValid(s(7, 8, 8, 8, 8, 8))).toBe(false);
  });
});

describe('standard array (15, 14, 13, 12, 10, 8), each used once', () => {
  it('accepts any assignment of the array', () => {
    expect(isStandardArrayValid(s(15, 14, 13, 12, 10, 8))).toBe(true);
    expect(isStandardArrayValid(s(8, 10, 12, 13, 14, 15))).toBe(true);
  });

  it('rejects a value used twice or a value not in the array', () => {
    expect(isStandardArrayValid(s(15, 15, 13, 12, 10, 8))).toBe(false);
    expect(isStandardArrayValid(s(15, 14, 13, 12, 10, 9))).toBe(false);
    expect(isStandardArrayValid(s(10, 10, 10, 10, 10, 10))).toBe(false);
  });
});

describe('manual and method dispatch', () => {
  it('manual allows 1-30 integers', () => {
    expect(isManualValid(s(1, 30, 10, 10, 10, 10))).toBe(true);
    expect(isManualValid(s(0, 10, 10, 10, 10, 10))).toBe(false);
    expect(isManualValid(s(31, 10, 10, 10, 10, 10))).toBe(false);
  });

  it('checks the campaign method', () => {
    const arr = s(15, 14, 13, 12, 10, 8);
    expect(areScoresValid(arr, 'standard_array')).toBe(true);
    expect(areScoresValid(s(18, 10, 10, 10, 10, 10), 'standard_array')).toBe(false);
    expect(areScoresValid(s(18, 10, 10, 10, 10, 10), 'manual')).toBe(true);
    expect(areScoresValid(s(15, 15, 15, 8, 8, 8), 'point_buy')).toBe(true);
  });
});

describe('campaign settings defaults', () => {
  it("method defaults to 'manual'; players may edit unless the campaign says false", () => {
    expect(abilityScoreMethodOf(undefined)).toBe('manual');
    expect(abilityScoreMethodOf({ ability_score_method: 'point_buy' })).toBe('point_buy');
    expect(abilityScoreMethodOf({ ability_score_method: 'rolled' })).toBe('manual');
    expect(playersMayEditAbilityScores(undefined)).toBe(true);
    expect(playersMayEditAbilityScores({ players_edit_ability_scores: false })).toBe(false);
  });
});
