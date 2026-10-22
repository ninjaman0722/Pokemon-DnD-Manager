// Natures from PokéAPI are stored lowercase ('bold'), the nature table is keyed 'Bold'. The lookup must not care,
// or a PokéAPI-made Pokémon has no nature effect in the editor's stats or in battle (PS: Bold = +Def -Atk).
import { describe, it, expect } from 'vitest';
import { calculateAllStats, natureInfoOf } from '../pokemonUtils';
import { getEffectiveStat } from '../../engine/DamageCalculator';

const base = { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 };

describe('nature lookup ignores case', () => {
  it('natureInfoOf reads lowercase PokéAPI natures', () => {
    expect(natureInfoOf('bold')).toEqual({ up: 'defense', down: 'attack' });
    expect(natureInfoOf(' Bold ')).toEqual({ up: 'defense', down: 'attack' });
    expect(natureInfoOf(undefined)).toEqual({ up: 'none', down: 'none' });
    expect(natureInfoOf('not-a-nature')).toEqual({ up: 'none', down: 'none' });
  });

  it('calculateAllStats applies a lowercase nature', () => {
    const lower = calculateAllStats(base, 50, 'bold');
    const upper = calculateAllStats(base, 50, 'Bold');
    expect(lower).toEqual(upper);
    expect(lower.defense).toBe(132); // L50 base 100: floor((115 + 5) * 1.1) = 132
    expect(lower.defense).toBeGreaterThan(lower['special-defense']);
    expect(lower.attack).toBeLessThan(lower['special-defense']);
  });

  it('battle stats (getEffectiveStat) apply a lowercase nature', () => {
    const mon = { base_stats: base, level: 50, nature: 'bold', stat_stages: {} } as any;
    const neutral = { ...mon, nature: 'Hardy' };
    expect(getEffectiveStat(mon, 'defense')).toBeGreaterThan(getEffectiveStat(neutral, 'defense'));
    expect(getEffectiveStat(mon, 'attack')).toBeLessThan(getEffectiveStat(neutral, 'attack'));
  });
});
