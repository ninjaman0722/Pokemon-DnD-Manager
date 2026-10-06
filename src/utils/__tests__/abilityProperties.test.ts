import { describe, it, expect } from 'vitest';
import { extractAbilityProperties, buildAbilityDocument } from '../abilityProperties';

const passive = (actions: any[], conditions: any[] = []) => ({ event: { id: 'passive' }, conditions, actions });

describe('extractAbilityProperties', () => {
  it('maps plain flag actions, including aliases', () => {
    const p = extractAbilityProperties([passive([{ id: 'survive_fatal_hit' }, { id: 'choice_lock' }, { id: 'corrosion' }])]);
    expect(p.sturdy_survival).toBe(true);
    expect(p.choice_lock_active).toBe(true);
    expect(p.corrosion_active).toBe(true);
  });

  it('ignores non-passive triggers', () => {
    const p = extractAbilityProperties([{ event: { id: 'on_switch_in' }, actions: [{ id: 'magic_guard' }] }]);
    expect(p.magic_guard).toBeUndefined();
  });

  it('handles the immunity action variants', () => {
    const p = extractAbilityProperties([passive([
      { id: 'immunity', parameters: { immunity_type: 'Status Conditions', status: 'Burn' } },
      { id: 'immunity', parameters: { immunity_type: 'stat changes', stat: 'all' } },
      { id: 'immunity', parameters: { immunity_type: 'Critical Hits' } },
      { id: 'immunity', parameters: { immunity_type: 'move attribute', attribute: 'Bullet/Ball/Bomb Moves' } },
      { id: 'immunity', parameters: { immunity_type: 'move type', element_type: 'Ground' } },
      { id: 'immunity', parameters: { immunity_type: 'ability effects', ability_name: 'Intimidate' } },
    ])]);
    expect(p.status_immunities).toEqual(['burn']);
    expect(p.stat_drop_immunity).toHaveLength(7);
    expect(p.critical_immunity).toBe(true);
    expect(p.bulletproof_immunity).toBe(true);
    expect(p.levitate_ground_immune).toBe(true);
    expect(p.block_intimidate).toBe(true);
  });

  it('derives Ruin flags, recoil, accuracy and weather evasion', () => {
    const p = extractAbilityProperties([
      passive([{ id: 'stat_aura', parameters: { stat: 'Sp. Def', multiplier: 0.75 } }]),
      passive([{ id: 'contact_recoil', parameters: { percent: '12.5' } }]),
      passive([{ id: 'multiply_stat', parameters: { stat: 'accuracy', multiplier: '1.3' } }]),
      passive([{ id: 'multiply_stat', parameters: { stat: 'evasion', multiplier: '1.25' } }], [{ id: 'check_weather', parameters: { weather_value: 'Sandstorm' } }]),
      passive([{ id: 'absorb_damage', parameters: { type: 'Water', effect: 'Heal 25%' } }, { id: 'absorb_damage', parameters: { type: 'Fire', effect: 'Boost Fire' } }]),
    ]);
    expect(p.stat_aura).toBe(true);
    expect(p.beads_of_ruin_active).toBe(true);
    expect(p.contact_recoil_percent).toBe(0.125);
    expect(p.accuracy_multiplier).toBe(1.3);
    expect(p.weather_evasion).toEqual({ sandstorm: 0.8 });
    expect(p.heal_on_type).toEqual(['Water']);
    expect(p.power_up_on_type).toEqual({ Fire: 'Boost Fire' });
  });
});

describe('buildAbilityDocument', () => {
  it('keeps only set properties and non-empty logs', () => {
    const doc = buildAbilityDocument({
      id: 'x', name: 'X', description: 'd',
      triggers: [passive([{ id: 'magic_guard' }], [{ id: 'check_turns_on_field' }])],
      custom_logs: {},
    });
    expect(doc).toEqual({
      id: 'x', name: 'X', description: 'd',
      triggers: [passive([{ id: 'magic_guard' }], [{ id: 'check_turns_on_field' }])],
      magic_guard: true,
      has_duration_condition: true,
    });
  });
});
