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

  describe('Custom Types Integration', () => {
    const customTypes = {
      cyber: {
        weak_to: ['fire'],
        resistant_to: ['electric'],
        immune_to: ['water'],
        strong_against: ['water', 'grass'],
        weak_against: ['steel', 'fire'],
        no_effect_against: ['ghost']
      }
    };

    it('should evaluate custom attacking type offensive relationships (strong_against, weak_against, no_effect_against)', () => {
      // 1. strong_against
      expect(getTypeMultiplier('cyber', ['water'], customTypes)).toBe(2);
      expect(getTypeMultiplier('cyber', ['grass'], customTypes)).toBe(2);

      // 2. weak_against
      expect(getTypeMultiplier('cyber', ['steel'], customTypes)).toBe(0.5);
      expect(getTypeMultiplier('cyber', ['fire'], customTypes)).toBe(0.5);

      // 3. no_effect_against
      expect(getTypeMultiplier('cyber', ['ghost'], customTypes)).toBe(0);
    });

    it('should evaluate custom defending type defensive relationships (weak_to, resistant_to, immune_to)', () => {
      // 1. weak_to
      expect(getTypeMultiplier('fire', ['cyber'], customTypes)).toBe(2);

      // 2. resistant_to
      expect(getTypeMultiplier('electric', ['cyber'], customTypes)).toBe(0.5);

      // 3. immune_to
      expect(getTypeMultiplier('water', ['cyber'], customTypes)).toBe(0);
    });

    it('should support bi-directional combinations of custom-to-custom type interactions', () => {
      const customTypesBi = {
        light: {
          weak_to: ['dark'],
          resistant_to: [],
          immune_to: [],
          strong_against: ['dark'],
          weak_against: [],
          no_effect_against: []
        },
        dark: {
          weak_to: ['light'],
          resistant_to: [],
          immune_to: [],
          strong_against: ['light'],
          weak_against: [],
          no_effect_against: []
        }
      };

      // Attacker: Light (strong_against Dark) -> Defender: Dark (weak_to Light)
      // Since both match, it should be 2x (it only applies once because isSuperEffective checks OR)
      expect(getTypeMultiplier('light', ['dark'], customTypesBi)).toBe(2);

      // Attacker: Dark (strong_against Light) -> Defender: Light (weak_to Dark)
      expect(getTypeMultiplier('dark', ['light'], customTypesBi)).toBe(2);
    });

    it('should combine custom and standard types correctly for dual types', () => {
      // Defender is a dual type: standard normal + custom cyber
      // Normal is immune to ghost, cyber is no_effect_against ghost
      expect(getTypeMultiplier('ghost', ['normal', 'cyber'], customTypes)).toBe(0);

      // Fire vs normal/cyber: fire vs normal = 1x, fire vs cyber (weak_to fire) = 2x => 2x
      expect(getTypeMultiplier('fire', ['normal', 'cyber'], customTypes)).toBe(2);

      // Electric vs normal/cyber: electric vs normal = 1x, electric vs cyber (resistant_to electric) = 0.5x => 0.5x
      expect(getTypeMultiplier('electric', ['normal', 'cyber'], customTypes)).toBe(0.5);
    });
  });
});
