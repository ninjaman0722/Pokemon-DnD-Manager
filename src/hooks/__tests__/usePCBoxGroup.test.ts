import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { sortBoxes } from '../../utils/pcBoxSort';
import { usePCBoxGroup } from '../usePCBoxGroup';
import { deletePokemon } from '../../firebase/db';
import { showConfirm } from '../../store/zustand/useDialogStore';

vi.mock('../../firebase/db', () => ({ deletePokemon: vi.fn(async () => {}) }));
vi.mock('../../store/zustand/useDialogStore', () => ({ showAlert: vi.fn(), showConfirm: vi.fn(async () => true) }));

const empty = (n = 30) => Array(n).fill(null);
const mon = (id: string, name: string, level: number) => ({ id, name, level, types: ['normal'], base_stats: { hp: level } }) as any;

describe('sortBoxes', () => {
  it('sorts only the chosen boxes and packs them to the front', () => {
    const boxes = [
      { boxID: 'a', boxName: 'A', pokemon: [null, 'p2', null, 'p1', ...empty(26)] },
      { boxID: 'b', boxName: 'B', pokemon: [null, 'p3', ...empty(28)] },
    ];
    const all = [mon('p1', 'Abra', 5), mon('p2', 'Zubat', 9), mon('p3', 'Onix', 1)];
    const out = sortBoxes(boxes, ['a'], 'name', all);
    expect(out[0].pokemon.slice(0, 3)).toEqual(['p1', 'p2', null]);
    expect(out[0].pokemon).toHaveLength(30);
    expect(out[1].pokemon[1]).toBe('p3');
    expect(sortBoxes(boxes, ['a'], 'level', all)[0].pokemon.slice(0, 2)).toEqual(['p2', 'p1']);
  });
});

describe('usePCBoxGroup', () => {
  it('drops the selected group into empty slots from the clicked one, wrapping around', async () => {
    const boxes = [{ boxID: 'a', boxName: 'A', pokemon: ['p1', 'p2', ...empty(28)] }];
    boxes[0].pokemon[29] = 'p3';
    const save = vi.fn(async () => {});
    const { result } = renderHook(() => usePCBoxGroup(boxes, 0, save));

    act(() => result.current.toggleActive());
    act(() => result.current.toggle('p1', 0));
    act(() => result.current.toggle('p2', 1));
    await act(async () => { await result.current.fillAndDrop(28); });

    const saved = (save.mock.calls[0] as any)[0].pc_boxes[0].pokemon;
    // Slot 29 is taken, so the search wraps to 0; 0 and 1 still hold the group when slots are counted.
    expect(saved[28]).toBe('p1');
    expect(saved[2]).toBe('p2');
    expect(saved[0]).toBeNull();
    expect(saved[1]).toBeNull();
    expect(saved[29]).toBe('p3');
    expect(result.current.active).toBe(false);
  });

  it('release empties the slots and deletes the Pokémon records', async () => {
    const boxes = [{ boxID: 'a', boxName: 'A', pokemon: ['p1', 'p2', ...empty(28)] }];
    const save = vi.fn(async () => {});
    const { result } = renderHook(() => usePCBoxGroup(boxes, 0, save));

    act(() => result.current.toggleActive());
    act(() => result.current.toggle('p1', 0));
    await act(async () => { await result.current.release(); });

    expect(showConfirm).toHaveBeenCalled();
    expect((save.mock.calls[0] as any)[0].pc_boxes[0].pokemon.slice(0, 2)).toEqual([null, 'p2']);
    expect(deletePokemon).toHaveBeenCalledTimes(1);
    expect(deletePokemon).toHaveBeenCalledWith('p1');
  });
});
