import { describe, it, expect } from 'vitest';
import { getTypeMultiplier } from '../TypeDictionary';

describe('TypeEffectiveness Engine', () => {
  it('should return 1 for neutral damage', () => {
    expect(getTypeMultiplier('normal', ['water'])).toBe(1);
  });

  it('should return 2 for super effective damage', () => {
    expect(getTypeMultiplier('electric', ['water'])).toBe(2);
    expect(getTypeMultiplier('fire', ['grass'])).toBe(2);
  });

  it('should return 0.5 for not very effective damage', () => {
    expect(getTypeMultiplier('water', ['grass'])).toBe(0.5);
    expect(getTypeMultiplier('fire', ['water'])).toBe(0.5);
  });

  it('should return 0 for immunities', () => {
    expect(getTypeMultiplier('electric', ['ground'])).toBe(0);
    expect(getTypeMultiplier('normal', ['ghost'])).toBe(0);
    expect(getTypeMultiplier('poison', ['steel'])).toBe(0);
  });

  it('should handle dual types - 4x weakness', () => {
    // Charizard (Fire/Flying) hit by Rock
    expect(getTypeMultiplier('rock', ['fire', 'flying'])).toBe(4);
  });

  it('should handle dual types - 0.25x resistance', () => {
    // Scizor (Bug/Steel) hit by Grass
    expect(getTypeMultiplier('grass', ['bug', 'steel'])).toBe(0.25);
  });

  it('should handle dual types - immunity overriding weakness', () => {
    // Skarmory (Steel/Flying) hit by Ground
    // Steel is weak to Ground, but Flying is immune
    expect(getTypeMultiplier('ground', ['steel', 'flying'])).toBe(0);
  });

  it('should handle dual types - neutral interaction (weakness + resistance)', () => {
    // Water/Flying hit by Ice
    // Flying weak to Ice (2x), Water resists Ice (0.5x) => 1x
    expect(getTypeMultiplier('ice', ['water', 'flying'])).toBe(1);
  });

  it('should handle unknown types gracefully', () => {
    expect(getTypeMultiplier('nuclear', ['water'])).toBe(1);
    expect(getTypeMultiplier('fire', ['nuclear'])).toBe(1);
  });
});
