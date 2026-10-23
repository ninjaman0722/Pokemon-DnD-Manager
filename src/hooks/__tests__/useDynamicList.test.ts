import { renderHook, act, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDynamicList } from '../useDynamicList';
import { displayName } from '../../utils/slug';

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
vi.mock('../../utils/pokeApi/moves', () => ({ fetchMoveList: vi.fn(async () => ['tackle']) }));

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

  it("lists ids, not names: built-in statuses plus the campaign's homebrew doc ids, labelled by displayName (IDS_PLAN phase 2)", () => {
    const { result } = renderHook(() => useDynamicList('status', 'campaign-123'));
    act(() => callbacks['custom_conditions']({ docs: [{ id: 'hb-drench', data: () => ({ name: 'Drenched' }) }] }));
    expect(result.current).toContain('hb-drench');
    expect(result.current).not.toContain('Drenched');
    expect(displayName('hb-drench')).toBe('Drenched');
    expect(result.current).toContain('Burn');
  });

  it('offers the kinds that were free text before: abilities, side conditions, rooms, moves, species', () => {
    const { result: abilities } = renderHook(() => useDynamicList('ability', 'campaign-123'));
    act(() => callbacks['custom_abilities']({ docs: [{ id: 'hb-a1', data: () => ({ name: 'Fraying' }) }] }));
    expect(abilities.current).toEqual(expect.arrayContaining(['intimidate', 'hb-a1']));
    const { result: sides } = renderHook(() => useDynamicList('side_condition', 'campaign-123'));
    expect(sides.current).toEqual(expect.arrayContaining(['tailwind']));
    const { result: rooms } = renderHook(() => useDynamicList('room', 'campaign-123'));
    act(() => callbacks['custom_environments'](envDocs({ name: 'Gloom Room', type: 'room' })));
    expect(rooms.current).toEqual(expect.arrayContaining(['Trick Room', 'env-0']));
  });

  it('weather and terrain lists are the engine names plus custom environments of that kind only', () => {
    const { result: weather } = renderHook(() => useDynamicList('weather', 'campaign-123'));
    act(() => callbacks['custom_environments'](envDocs({ name: 'Acid Rain', type: 'weather' }, { name: 'Swamp', type: 'terrain' })));
    expect(weather.current[0]).toBe('Clear');
    expect(weather.current).toContain('env-0'); // the doc id
    expect(weather.current).not.toContain('Swamp');

    const { result: terrain } = renderHook(() => useDynamicList('terrain', 'campaign-123'));
    act(() => callbacks['custom_environments'](envDocs({ name: 'Acid Rain', type: 'weather' }, { name: 'Swamp', type: 'terrain' })));
    expect(terrain.current).toEqual(['None', 'Grassy', 'Electric', 'Psychic', 'Misty', 'env-1']);
  });

  it('PokeAPI type and item slugs merged with homebrew ids, sorted by label', async () => {
    const { result: types } = renderHook(() => useDynamicList('type', 'campaign-123'));
    await waitFor(() => expect(types.current).toEqual(['fire', 'water']));
    act(() => callbacks['custom_types']({ docs: [{ id: 'hb-t1', data: () => ({ name: 'Shadow' }) }] }));
    expect(types.current).toEqual(['fire', 'hb-t1', 'water']);

    const { result: items } = renderHook(() => useDynamicList('item', 'campaign-123'));
    act(() => callbacks['custom_items']({ docs: [{ id: 'hb-i1', data: () => ({ name: 'Custom Potion' }) }] }));
    await waitFor(() => expect(items.current).toEqual(['hb-i1', 'poke-ball', 'potion']));
  });

  it('returns the fixed move categories', () => {
    expect(renderHook(() => useDynamicList('move_category')).result.current).toEqual(['Physical', 'Special', 'Status', 'Any']);
  });
});
