import { describe, it, expect } from 'vitest';
import { rollAbility, rollGender, rollNature } from '../wildPokemon';

describe('wild Pokémon creation choices (shared by Add wild opponent and encounters)', () => {
  it('gender follows PokéAPI gender_rate (eighths female)', () => {
    expect(rollGender(-1)).toBe('Genderless');
    expect(rollGender(0)).toBe('Male');
    expect(rollGender(8)).toBe('Female');
  });
  it('the ability is never the hidden one when a standard one exists', () => {
    for (let i = 0; i < 20; i++) expect(rollAbility([{ name: 'overgrow' }, { name: 'chlorophyll', is_hidden: true }])).toBe('overgrow');
    expect(rollAbility([{ name: 'only', is_hidden: true }])).toBe('only');
    expect(rollAbility([])).toBe('');
  });
  it('a nature from the list, Hardy when there is none', () => {
    expect(rollNature(['bold'])).toBe('bold');
    expect(rollNature([])).toBe('Hardy');
  });
});
