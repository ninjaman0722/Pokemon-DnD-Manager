import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useHomebrewSync } from '../useHomebrewSync';
import { collection, onSnapshot } from 'firebase/firestore';
import { AbilityMechanics } from '../../engine/data/abilities';
import { WeatherMechanics, TerrainMechanics } from '../../engine/data/fields';
import { TypeEffectiveness } from '../../engine/TypeDictionary';

vi.mock('../../firebase/config', () => ({
  db: { mock: true }
}));

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  onSnapshot: vi.fn(() => vi.fn()) // returns unsubscribe function
}));

describe('useHomebrewSync Hook', () => {
  let callbacks: Record<string, (snap: any) => void> = {};

  beforeEach(() => {
    vi.clearAllMocks();
    callbacks = {};

    // Mock collection path to capture the names
    vi.mocked(collection).mockImplementation((_db: any, ...paths: string[]) => {
      const collName = paths[paths.length - 1];
      return { _name: collName } as any;
    });

    // Mock onSnapshot to store callbacks by collection name
    vi.mocked(onSnapshot).mockImplementation((ref: any, cb: any) => {
      const name = (ref as any)?._name || 'unknown';
      callbacks[name] = cb;
      return () => {
        // Return a mock unsubscribe function
      };
    });
  });

  it('subscribes to custom collections and registers mechanics; an entry named like an official one replaces it until removed', () => {
    // Overgrow is official: the campaign's copy overrides it, and removing the copy puts the official rules back
    const official = AbilityMechanics['overgrow'];
    expect(official).toBeDefined();
    const { unmount } = renderHook(() => useHomebrewSync('room_123'));

    // 12 listeners: custom_conditions four times (rules, durations, Volatile box, pill / cure / catch fields: GAPS C1),
    // custom_items twice (rules, Fling / berry / take-lock data: GAPS B5), custom_side_conditions (CLEANUP_PLAN 3.11);
    // custom_moves are not mirrored (a homebrew move carries its own triggers, GAPS A2)
    expect(onSnapshot).toHaveBeenCalledTimes(12);
    expect(callbacks['custom_side_conditions']).toBeDefined();
    expect(callbacks['custom_abilities']).toBeDefined();

    // Test docChanges: 'added'
    const mockSnap = {
      docChanges: () => [
        {
          type: 'added',
          doc: {
            id: 'ability_1',
            data: () => ({ name: 'Overgrow', triggers: ['trigger1'] })
          }
        }
      ]
    };

    callbacks['custom_abilities'](mockSnap);

    // Verify key registered in AbilityMechanics
    expect(AbilityMechanics['overgrow']).toEqual(['trigger1']);

    // Test docChanges: 'modified' (e.g. triggers updated)
    const mockSnapModified = {
      docChanges: () => [
        {
          type: 'modified',
          doc: {
            id: 'ability_1',
            data: () => ({ name: 'Overgrow', triggers: ['trigger1', 'trigger2'] })
          }
        }
      ]
    };

    callbacks['custom_abilities'](mockSnapModified);
    expect(AbilityMechanics['overgrow']).toEqual(['trigger1', 'trigger2']);

    // Test docChanges: 'removed'
    const mockSnapRemoved = {
      docChanges: () => [
        {
          type: 'removed',
          doc: {
            id: 'ability_1',
            data: () => ({ name: 'Overgrow' })
          }
        }
      ]
    };

    callbacks['custom_abilities'](mockSnapRemoved);
    expect(AbilityMechanics['overgrow']).toBe(official);

    // Verify cleanup deletes keys that were registered
    // Register again
    callbacks['custom_abilities'](mockSnap);
    expect(AbilityMechanics['overgrow']).toEqual(['trigger1']);

    // Unmount hook
    unmount();
    expect(AbilityMechanics['overgrow']).toBe(official);
  });

  const snap = (type: string, id: string, data: any) => ({ docChanges: () => [{ type, doc: { id, data: () => data } }] });

  it('maps custom types, follows renames and cleans up on unmount', () => {
    const { unmount } = renderHook(() => useHomebrewSync('room_123'));
    callbacks['custom_types'](snap('added', 't1', { name: 'Shadow', weak_to: ['Fairy'], strong_against: ['Psychic'], color_hex: '#333', status_immunities: ['Sleep'] }));
    expect(TypeEffectiveness['shadow']).toMatchObject({ weak_to: ['fairy'], strong_against: ['psychic'], resistant_to: [], color_hex: '#333', status_immunities: ['sleep'] });

    callbacks['custom_types'](snap('modified', 't1', { name: 'Umbra' }));
    expect(TypeEffectiveness['shadow']).toBeUndefined();
    expect(TypeEffectiveness['umbra']).toBeDefined();

    unmount();
    expect(TypeEffectiveness['umbra']).toBeUndefined();
  });

  it('routes environments by type, returns their names and cleans up on unmount', () => {
    const { result, unmount } = renderHook(() => useHomebrewSync('room_123'));
    act(() => callbacks['custom_environments'](snap('added', 'e1', { name: 'Acid Rain', type: 'weather', triggers: ['t'] })));
    expect(WeatherMechanics['acid rain']).toEqual(['t']);
    expect(result.current.customWeathers).toEqual(['Acid Rain']);

    act(() => callbacks['custom_environments'](snap('modified', 'e1', { name: 'Acid Rain', type: 'terrain', triggers: ['t'] })));
    expect(WeatherMechanics['acid rain']).toBeUndefined();
    expect(TerrainMechanics['acid rain']).toEqual(['t']);
    expect(result.current.customWeathers).toEqual([]);
    expect(result.current.customTerrains).toEqual(['Acid Rain']);

    unmount();
    expect(TerrainMechanics['acid rain']).toBeUndefined();
  });
});
