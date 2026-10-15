import { renderHook, act, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDynamicList } from '../useDynamicList';

const unsubs: ReturnType<typeof vi.fn>[] = [];
const callbacks: Record<string, (snap: any) => void> = {};
const mockCollection = vi.fn((_db: any, ...path: string[]) => ({ path }));
const mockOnSnapshot = vi.fn((ref: any, cb: any, _err?: any) => {
  callbacks[ref.path[ref.path.length - 1]] = cb;
  const unsub = vi.fn();
  unsubs.push(unsub);
  return unsub;
});

vi.mock('firebase/firestore', () => ({
  collection: (db: any, ...path: string[]) => mockCollection(db, ...path),
  onSnapshot: (ref: any, cb: any, err?: any) => mockOnSnapshot(ref, cb, err),
}));
vi.mock('../../firebase/config', () => ({ db: { mockDb: true } }));
vi.mock('../../utils/pokeApi/items', () => ({ fetchItemList: vi.fn(async () => ['potion', 'poke-ball']) }));
vi.mock('../../utils/pokeApi/pokemon', () => ({ fetchTypes: vi.fn(async () => ['fire', 'water']) }));

const docs = (...names: (string | undefined)[]) => ({
  docs: names.map((name, i) => ({ id: `doc-${i}`, data: () => (name ? { name } : {}) })),
});
const envDocs = (...envs: { name: string; type: string }[]) => ({
  docs: envs.map((env, i) => ({ id: `env-${i}`, data: () => env })),
});

describe('useDynamicList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    unsubs.length = 0;
    for (const k of Object.keys(callbacks)) delete callbacks[k];
  });

  it('listens to the one campaign subcollection its source needs, and unsubscribes on unmount', () => {
    const { unmount } = renderHook(() => useDynamicList('status', 'campaign-123'));
    expect(mockCollection).toHaveBeenCalledTimes(1);
    expect(mockCollection).toHaveBeenCalledWith({ mockDb: true }, 'campaigns', 'campaign-123', 'custom_conditions');
    unmount();
    expect(unsubs[0]).toHaveBeenCalledTimes(1);
  });

  it('does not subscribe without a campaign or for fixed lists', () => {
    renderHook(() => useDynamicList('weather'));
    renderHook(() => useDynamicList('terrain'));
    renderHook(() => useDynamicList('move_category', 'campaign-123'));
    expect(mockOnSnapshot).not.toHaveBeenCalled();
  });

  it('merges built-in names with homebrew names, sorted, falling back to the doc id', () => {
    const { result } = renderHook(() => useDynamicList('status', 'campaign-123'));
    act(() => callbacks['custom_conditions'](docs('Drenched', undefined)));
    expect(result.current).toContain('Drenched');
    expect(result.current).toContain('doc-1');
    expect(result.current).toContain('Burn');
  });

  it('weather and terrain lists are the engine names plus custom environments of that kind only', () => {
    const { result: weather } = renderHook(() => useDynamicList('weather', 'campaign-123'));
    act(() => callbacks['custom_environments'](envDocs({ name: 'Acid Rain', type: 'weather' }, { name: 'Swamp', type: 'terrain' })));
    expect(weather.current[0]).toBe('Clear');
    expect(weather.current).toContain('Acid Rain');
    expect(weather.current).not.toContain('Swamp');

    const { result: terrain } = renderHook(() => useDynamicList('terrain', 'campaign-123'));
    act(() => callbacks['custom_environments'](envDocs({ name: 'Acid Rain', type: 'weather' }, { name: 'Swamp', type: 'terrain' })));
    expect(terrain.current).toEqual(['None', 'Grassy', 'Electric', 'Psychic', 'Misty', 'Swamp']);
  });

  it('title-cases PokeAPI types and items merged with homebrew ones', async () => {
    const { result: types } = renderHook(() => useDynamicList('type', 'campaign-123'));
    await waitFor(() => expect(types.current).toEqual(['Fire', 'Water']));
    act(() => callbacks['custom_types'](docs('Shadow')));
    expect(types.current).toEqual(['Fire', 'Shadow', 'Water']);

    const { result: items } = renderHook(() => useDynamicList('item', 'campaign-123'));
    act(() => callbacks['custom_items'](docs('custom-potion')));
    await waitFor(() => expect(items.current).toEqual(['Custom Potion', 'Poke Ball', 'Potion']));
  });

  it('returns the fixed move categories', () => {
    expect(renderHook(() => useDynamicList('move_category')).result.current).toEqual(['Physical', 'Special', 'Status', 'Any']);
  });
});
