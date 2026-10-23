import { describe, it, expect, vi, beforeEach } from 'vitest';

const setDoc = vi.fn(async () => {});
const deleteDoc = vi.fn(async () => {});
const getDocs = vi.fn(async () => ({ docs: [{ data: () => ({ name: 'Shadow' }) }] }));

vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, ...path: string[]) => path.join('/'),
  // doc(collection) = a new doc with a Firestore auto-id
  doc: (_db: unknown, ...path: string[]) => path.length ? path.join('/') : { id: 'AutoId123' },
  setDoc: (...args: unknown[]) => (setDoc as any)(...args),
  deleteDoc: (...args: unknown[]) => (deleteDoc as any)(...args),
  getDocs: (...args: unknown[]) => (getDocs as any)(...args),
  updateDoc: vi.fn(), onSnapshot: vi.fn(), query: vi.fn(), where: vi.fn(), arrayUnion: vi.fn(), arrayRemove: vi.fn(),
}));
vi.mock('../config', () => ({ db: {} }));

import { saveCustom, getCustomList, deleteCustom } from '../db';
import { displayName } from '../../utils/slug';

describe('custom homebrew collections', () => {
  beforeEach(() => vi.clearAllMocks());

  it('a new entry gets an hb- id from a Firestore auto-id (IDS_PLAN phase 1)', async () => {
    const id = await saveCustom('camp1', 'moves', { name: 'Big Bang Punch' });
    expect(id).toBe('hb-autoid123');
    expect(setDoc).toHaveBeenCalledWith('campaigns/camp1/custom_moves/hb-autoid123', { name: 'Big Bang Punch', id: 'hb-autoid123' });
  });

  it('a rename saves to the same doc: the id never follows the name (no fork)', async () => {
    const id = await saveCustom('camp1', 'moves', { id: 'hb-abc', name: 'Bigger Bang Punch' });
    expect(id).toBe('hb-abc');
    expect(setDoc).toHaveBeenCalledWith('campaigns/camp1/custom_moves/hb-abc', { name: 'Bigger Bang Punch', id: 'hb-abc' });
    expect(displayName('hb-abc')).toBe('Bigger Bang Punch');
  });

  it('an override keeps the official id', async () => {
    expect(await saveCustom('camp1', 'environments', { id: 'rain', name: 'Rain', type: 'weather' })).toBe('rain');
  });

  it('lists a kind, and returns [] without a campaign', async () => {
    expect(await getCustomList('camp1', 'types')).toEqual([{ name: 'Shadow' }]);
    expect(getDocs).toHaveBeenCalledWith('campaigns/camp1/custom_types');
    expect(await getCustomList('', 'types')).toEqual([]);
  });

  it('deletes by kind and id', async () => {
    await saveCustom('camp1', 'pokemon', { id: 'hb-mew3', name: 'Mewthree' });
    await deleteCustom('camp1', 'pokemon', 'hb-mew3');
    expect(deleteDoc).toHaveBeenCalledWith('campaigns/camp1/custom_pokemon/hb-mew3');
    expect(displayName('hb-mew3')).toBe('Missing: hb-mew3');
  });
});
