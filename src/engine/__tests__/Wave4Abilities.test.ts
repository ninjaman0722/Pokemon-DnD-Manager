import { describe, it, expect } from 'vitest';
import { getEffectiveStat } from '../DamageCalculator';

// Wave 4 per-entry HIGH findings (DOCS/ps-audit/abilities-m-z.md). Numbers are hand-derived from PS.
// Without a level, getEffectiveStat starts from the raw stat, so a stat of 100 is 100 before modifiers.
const mon = (id: string, extra: Record<string, any> = {}): any => ({
  id, name: id, species_id: id, side: 'player', types: ['Normal'],
  current_hp: 100, max_hp: 100, stat_stages: {}, status_conditions: [],
  base_stats: { hp: 100, attack: 100, defense: 100, 'special-attack': 100, 'special-defense': 100, speed: 100 },
  ...extra
});
const field = (c: any, f: { weather?: string; terrain?: string } = {}) =>
  ({ battleEngine: { combatants: [c], weather: f.weather, terrain: f.terrain }, session: { field_effects: { ...f } } });
const homebrew = (...triggers: any[]) => ({ id: 'homebrew', name: 'Homebrew', triggers });

describe('Orichalcum Pulse / Hadron Engine (PS data/abilities.ts orichalcumpulse.onModifyAtk, hadronengine.onModifySpA)', () => {
  // PS chainModify([5461, 4096]) then modify: trunc((100 * 5461 + 2047) / 4096) = trunc(548147 / 4096) = 133
  it('official: Orichalcum Pulse gives 5461/4096 Attack in sun (100 -> 133), nothing without sun', () => {
    const k = mon('koraidon', { ability_id: 'orichalcum-pulse' });
    expect(getEffectiveStat(k, 'attack', field(k, { weather: 'Sunshine' }))).toBe(133);
    expect(getEffectiveStat(k, 'attack', field(k, { weather: 'Harsh Sunshine' }))).toBe(133);
    expect(getEffectiveStat(k, 'attack', field(k))).toBe(100);
    expect(getEffectiveStat(k, 'special-attack', field(k, { weather: 'Sunshine' }))).toBe(100);
  });

  it('official: Hadron Engine gives 5461/4096 Sp. Atk in Electric Terrain (100 -> 133)', () => {
    const m = mon('miraidon', { ability_id: 'hadron-engine' });
    expect(getEffectiveStat(m, 'special-attack', field(m, { terrain: 'Electric' }))).toBe(133);
    expect(getEffectiveStat(m, 'special-attack', field(m))).toBe(100);
  });

  it('homebrew: the same passive multiply_stat + check_weather rule boosts a custom ability the same way', () => {
    const c = mon('custom', {
      ability_id: 'homebrew', custom_ability: homebrew({
        event: { id: 'passive' }, conditions: [{ id: 'check_weather', parameters: { operator: 'Equal To', weather_value: 'Sunshine' } }],
        actions: [{ id: 'multiply_stat', parameters: { stat: 'Attack', multiplier: '5461/4096' } }]
      })
    });
    expect(getEffectiveStat(c, 'attack', field(c, { weather: 'Sunshine' }))).toBe(133);
  });
});
