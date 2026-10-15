import { describe, it, expect } from 'vitest';
import { rankedMatches } from '../search';

describe('rankedMatches', () => {
  it('puts the exact name first, then prefixes, then the rest, before any slice', () => {
    const items = ['blue-poke-ball-pick', 'koraidons-poke-ball', 'left-poke-ball', 'poke-ball-cover', 'poke-ball', 'potion'];
    expect(rankedMatches(items, 'poke-ball', s => s)).toEqual(['poke-ball', 'poke-ball-cover', 'blue-poke-ball-pick', 'koraidons-poke-ball', 'left-poke-ball']);
  });

  it('keeps list order within a rank and drops non-matches', () => {
    expect(rankedMatches(['Mewtwo', 'Mew', 'Pikachu'], 'mew', s => s.toLowerCase())).toEqual(['Mew', 'Mewtwo']);
  });
});
