import { describe, it, expect } from 'vitest';
import { fieldOptions } from '../fieldOptions';

describe('fieldOptions', () => {
  it('lists engine weathers once (no move-name aliases), "Clear" first, then custom ones of that kind', () => {
    const weather = fieldOptions('weather', ['Acid Rain', 'sun']);
    expect(weather[0]).toBe('Clear');
    expect(weather).toEqual(expect.arrayContaining(['Sun', 'Rain', 'Sandstorm', 'Hail', 'Snow']));
    expect(weather).not.toContain('Sunny Day');
    expect(weather).not.toContain('sun'); // duplicate of Sun
    expect(weather[weather.length - 1]).toBe('Acid Rain');
  });

  it('terrain and room names are the engine keys', () => {
    expect(fieldOptions('terrain')).toEqual(['None', 'Grassy', 'Electric', 'Psychic', 'Misty']);
    expect(fieldOptions('room', ['Gravity Room'])).toEqual(['None', 'Trick Room', 'Magic Room', 'Wonder Room', 'Gravity Room']);
  });
});
