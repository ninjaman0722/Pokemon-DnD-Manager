import { describe, it, expect, vi, beforeEach } from 'vitest';

const setDoc = vi.fn(async () => {});
const deleteDoc = vi.fn(async () => {});
const getDocs = vi.fn(async () => ({ docs: [{ data: () => ({ name: 'Shadow' }) }] }));

vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, ...path: string[]) => path.join('/'),
  doc: (_db: unknown, ...path: string[]) => path.join('/'),
  setDoc: (...args: unknown[]) => (setDoc as any)(...args),
  deleteDoc: (...args: unknown[]) => (deleteDoc as any)(...args),
  getDocs: (...args: unknown[]) => (getDocs as any)(...args),
  updateDoc: vi.fn(), onSnapshot: vi.fn(), query: vi.fn(), where: vi.fn(), arrayUnion: vi.fn(), arrayRemove: vi.fn(),
}));
vi.mock('../config', () => ({ db: {} }));

import { saveCustom, getCustomList, deleteCustom } from '../db';

describe('custom homebrew collections', () => {
  beforeEach(() => vi.clearAllMocks());

  it('saves to campaigns/{id}/custom_{kind} under the slugged name', async () => {
    const id = await saveCustom('camp1', 'moves', { name: 'Big Bang Punch' });
    expect(id).toBe('big-bang-punch');
    expect(setDoc).toHaveBeenCalledWith('campaigns/camp1/custom_moves/big-bang-punch', { name: 'Big Bang Punch', id: 'big-bang-punch' });
  });

  it('lists a kind, and returns [] without a campaign', async () => {
    expect(await getCustomList('camp1', 'types')).toEqual([{ name: 'Shadow' }]);
    expect(getDocs).toHaveBeenCalledWith('campaigns/camp1/custom_types');
    expect(await getCustomList('', 'types')).toEqual([]);
  });

  it('deletes by kind and id', async () => {
    await deleteCustom('camp1', 'pokemon', 'mewthree');
    expect(deleteDoc).toHaveBeenCalledWith('campaigns/camp1/custom_pokemon/mewthree');
  });
});
