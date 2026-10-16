import { describe, it, expect } from 'vitest';
import { displayName } from '../slug';

describe('displayName (the single label rule)', () => {
  it('title-cases raw data words split by spaces, hyphens or underscores', () => {
    expect(displayName('modest')).toBe('Modest');
    expect(displayName('miracle-seed')).toBe('Miracle Seed');
    expect(displayName('solar_power')).toBe('Solar Power');
    expect(displayName('ice beam')).toBe('Ice Beam');
  });

  it('keeps inner capitals and handles empty values', () => {
    expect(displayName('TM12')).toBe('TM12');
    expect(displayName('')).toBe('');
    expect(displayName(undefined)).toBe('');
  });
});
