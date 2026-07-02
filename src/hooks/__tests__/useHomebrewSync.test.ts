import { renderHook } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useHomebrewSync } from '../useHomebrewSync';
import { collection, onSnapshot } from 'firebase/firestore';
import { AbilityMechanics } from '../../engine/data/abilities';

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

  it('subscribes to custom collections and registers mechanics', () => {
    const { unmount } = renderHook(() => useHomebrewSync('room_123'));

    expect(onSnapshot).toHaveBeenCalledTimes(8);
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
    expect(AbilityMechanics['overgrow']).toBeUndefined();

    // Verify cleanup deletes keys that were registered
    // Register again
    callbacks['custom_abilities'](mockSnap);
    expect(AbilityMechanics['overgrow']).toEqual(['trigger1']);

    // Unmount hook
    unmount();
    expect(AbilityMechanics['overgrow']).toBeUndefined();
  });
});
