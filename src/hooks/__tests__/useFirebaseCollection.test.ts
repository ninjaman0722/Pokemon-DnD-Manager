import { renderHook, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useFirebaseCollection } from '../useFirebaseCollection';
import { subscribeToCollection } from '../../firebase/db';

vi.mock('../../firebase/config', () => ({
  db: {}
}));

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  query: vi.fn((q) => q),
  orderBy: vi.fn(),
  where: vi.fn()
}));

vi.mock('../../firebase/db', () => ({
  subscribeToCollection: vi.fn()
}));

describe('useFirebaseCollection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads data from firestore', async () => {
    let callback: (data: any[]) => void = () => {};
    (subscribeToCollection as any).mockImplementation((_name: any, cb: any) => {
      callback = cb;
      return () => {};
    });

    const { result } = renderHook(() => useFirebaseCollection('test_collection'));
    
    expect(result.current.loading).toBe(true);
    expect(result.current.data).toEqual([]);
    
    // Simulate firestore callback
    act(() => {
      callback([{ id: '1', name: 'Test' }]);
    });
    
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    
    expect(result.current.data).toEqual([{ id: '1', name: 'Test' }]);
  });

  it('handles filters correctly', () => {
    renderHook(() => useFirebaseCollection('test_collection', undefined, { field: 'campaign_id', operator: '==', value: 'campaign123' }));
    expect(subscribeToCollection).toHaveBeenCalled();
  });

  it('re-subscribes when the filter operator changes dynamically', () => {
    const unsubscribeMock = vi.fn();
    (subscribeToCollection as any).mockReturnValue(unsubscribeMock);

    // Initial render with a filter
    const { rerender } = renderHook(
      ({ filter }) => useFirebaseCollection('test_collection', undefined, filter),
      {
        initialProps: {
          filter: { field: 'campaign_id', operator: '==' as any, value: 'campaign123' as any }
        }
      }
    );

    expect(subscribeToCollection).toHaveBeenCalledTimes(1);
    expect(unsubscribeMock).not.toHaveBeenCalled();

    // Rerender with a different filter operator
    rerender({
      filter: { field: 'campaign_id', operator: 'in' as any, value: ['campaign123'] }
    });

    // Check that unsubscribe was called and a new subscription was created
    expect(unsubscribeMock).toHaveBeenCalledTimes(1);
    expect(subscribeToCollection).toHaveBeenCalledTimes(2);
  });
});

