import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useFirebaseSync } from '../useFirebaseSync';
import { subscribeToDocument } from '../../firebase/db';

vi.mock('../../firebase/db', () => ({
  subscribeToDocument: vi.fn(),
}));

describe('useFirebaseSync Hook', () => {
  const mockUnsubscribe = vi.fn();
  let latestCallback: (data: any) => void = () => {};

  beforeEach(() => {
    vi.clearAllMocks();
    mockUnsubscribe.mockClear();
    
    // Default implementation for subscribeToDocument
    (subscribeToDocument as any).mockImplementation((_coll: string, _id: string, cb: (data: any) => void) => {
      latestCallback = cb;
      return mockUnsubscribe;
    });
  });

  it('does not subscribe if documentId is empty', () => {
    const { result } = renderHook(() => useFirebaseSync('users', ''));

    expect(subscribeToDocument).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(true);
    expect(result.current.data).toBeNull();
  });

  it('subscribes to document and manages loading states', async () => {
    const { result } = renderHook(() => useFirebaseSync('users', 'user_123'));

    expect(subscribeToDocument).toHaveBeenCalledWith('users', 'user_123', expect.any(Function), expect.any(Function));
    expect(result.current.loading).toBe(true);
    expect(result.current.data).toBeNull();

    // Trigger update from subscription
    act(() => {
      latestCallback({ uid: 'user_123', name: 'Ash' });
    });

    expect(result.current.loading).toBe(false);
    expect(result.current.data).toEqual({ uid: 'user_123', name: 'Ash' });
  });

  it('triggers updates when document content changes', () => {
    const { result } = renderHook(() => useFirebaseSync('users', 'user_123'));

    // First update
    act(() => {
      latestCallback({ uid: 'user_123', name: 'Ash' });
    });
    expect(result.current.data).toEqual({ uid: 'user_123', name: 'Ash' });

    // Second update
    act(() => {
      latestCallback({ uid: 'user_123', name: 'Ash Ketchum', level: 10 });
    });
    expect(result.current.data).toEqual({ uid: 'user_123', name: 'Ash Ketchum', level: 10 });
  });

  it('unsubscribes and resubscribes when documentId changes', () => {
    const { result, rerender } = renderHook(
      ({ collection, id }) => useFirebaseSync(collection, id),
      { initialProps: { collection: 'users', id: 'user_123' } }
    );

    expect(subscribeToDocument).toHaveBeenCalledTimes(1);

    // Rerender with a different document ID
    rerender({ collection: 'users', id: 'user_456' });

    // Should call unsubscribe for the first document
    expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
    // Should start subscription for the new document
    expect(subscribeToDocument).toHaveBeenCalledTimes(2);
    expect(subscribeToDocument).toHaveBeenLastCalledWith('users', 'user_456', expect.any(Function), expect.any(Function));
    expect(result.current.loading).toBe(true);
  });

  it('calls unsubscribe on unmount', () => {
    const { unmount } = renderHook(() => useFirebaseSync('users', 'user_123'));

    expect(mockUnsubscribe).not.toHaveBeenCalled();

    unmount();

    expect(mockUnsubscribe).toHaveBeenCalledTimes(1);
  });
});
