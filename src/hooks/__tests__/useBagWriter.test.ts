import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const commit = vi.fn(async (_o: any) => 'e1');
vi.mock('../../firebase/bagLog', () => ({ commitBagChange: (o: any) => commit(o) }));

import { useBagWriter } from '../useBagWriter';
import { useAuthStore } from '../../store/zustand/useAuthStore';
import { useDialogStore } from '../../store/zustand/useDialogStore';

const trainer = { id: 'tA', money: 1000, inventory: {} };
const campaign = (o: object = {}) => ({ id: 'c1', dm_id: 'dm', ...o });
const as = (uid: string) => useAuthStore.setState({ user: { uid, displayName: uid, email: `${uid}@x` } as any });

const write = async (c: object, next: object, action: 'edit' | 'use' = 'edit') => {
  const { result } = renderHook(() => useBagWriter(c as any, 'c1'));
  let p!: Promise<boolean>;
  act(() => { p = result.current.write(trainer, next as any, 'edit', action); });
  // close the info / blocked dialog if one opened
  await act(async () => { await Promise.resolve(); if (useDialogStore.getState().dialog) useDialogStore.getState().close(undefined as any); });
  return p;
};

beforeEach(() => { commit.mockClear(); if (useDialogStore.getState().dialog) useDialogStore.getState().close(undefined as any); });

describe('useBagWriter: every bag write is a logged delta, routed by the campaign mode', () => {
  it('Open mode: a player change is applied with its log entry', async () => {
    as('alice');
    expect(await write(campaign(), { money: 1200 })).toBe(true);
    expect(commit).toHaveBeenCalledWith(expect.objectContaining({
      campaignId: 'c1', kind: 'edit', status: 'applied', actor: expect.objectContaining({ uid: 'alice', role: 'player' }),
      changes: [{ trainerId: 'tA', delta: { money: 200 } }],
    }));
  });

  it('approval: a player change becomes a pending request; item use is refused', async () => {
    as('alice');
    await write(campaign({ open_oversight: 'approval' }), { money: 900 });
    expect(commit.mock.calls[0][0].status).toBe('pending');
    commit.mockClear();
    expect(await write(campaign({ open_oversight: 'approval' }), { money: 900 }, 'use')).toBe(false);
    expect(commit).not.toHaveBeenCalled();
  });

  it('DM only: nothing a player does is written; the DM still writes, logged as DM', async () => {
    as('alice');
    expect(await write(campaign({ bag_mode: 'dm_only' }), { money: 5 })).toBe(false);
    expect(commit).not.toHaveBeenCalled();
    as('dm');
    expect(await write(campaign({ bag_mode: 'dm_only' }), { money: 5 })).toBe(true);
    expect(commit.mock.calls[0][0]).toMatchObject({ status: 'applied', actor: { role: 'dm' } });
  });

  it('Shop mode: a player can\'t edit the bag directly', async () => {
    as('alice');
    expect(await write(campaign({ bag_mode: 'shop' }), { money: 99999 })).toBe(false);
    expect(commit).not.toHaveBeenCalled();
  });

  it('no change, no entry', async () => {
    as('alice');
    expect(await write(campaign(), { money: 1000 })).toBe(true);
    expect(commit).not.toHaveBeenCalled();
  });
});
