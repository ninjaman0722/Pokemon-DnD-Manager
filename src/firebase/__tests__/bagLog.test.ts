import { describe, it, expect, vi, beforeEach } from 'vitest';
import { store, firestoreFake, logEntries } from './helpers/firestoreFake';

vi.mock('firebase/firestore', async () => (await import('./helpers/firestoreFake')).firestoreFake);
vi.mock('../config', () => ({ db: {} }));

import { commitBagChange, revertBagEntry, approveBagEntry, rejectBagEntry, type BagActor } from '../bagLog';
import type { BagLogEntry } from '../../utils/bagMoney';

const dm: BagActor = { uid: 'dm', role: 'dm', name: 'Kendon' };
const alice: BagActor = { uid: 'alice', role: 'player', name: 'alice' };
const potion = { id: 'potion', name: 'Potion', quantity: 1, category: 'healing' };
const trainer = (money: number, inventory: Record<string, any> = {}) => ({ campaign_id: 'c1', user_id: 'alice', money, inventory });
const entry = (id: string) => ({ id, ...store.get(`campaigns/c1/bag_log/${id}`) }) as BagLogEntry;

beforeEach(() => {
  store.clear();
  store.set('trainers/tA', trainer(1000, { potion: { ...potion, quantity: 2 } }));
  store.set('trainers/tB', trainer(50));
});

describe('bag log writes (one transaction: the bags, then the entry)', () => {
  it('applies a change, points the trainer at its entry, and records who / what / before / after', async () => {
    const id = await commitBagChange({ campaignId: 'c1', actor: alice, kind: 'edit', changes: [{ trainerId: 'tA', delta: { money: -200, items: { potion: { qty: 1, item: potion } } } }] });
    expect(store.get('trainers/tA')).toMatchObject({ money: 800, bag_log_id: id, inventory: { potion: { quantity: 3 } } });
    const e = entry(id);
    expect(e).toMatchObject({ status: 'applied', kind: 'edit', actor_uid: 'alice', actor_role: 'player', trainer_ids: ['tA'], at: 'SERVER_TS', campaign_id: 'c1' });
    expect(e.before.tA).toEqual({ money: 1000, items: { potion: 2 } });
    expect(e.after.tA).toEqual({ money: 800, items: { potion: 3 } });
    expect(e.summary).toBe('\u2212₽200, Potion +1');
  });

  it('refuses to spend money or items that are not there, writing nothing', async () => {
    await expect(commitBagChange({ campaignId: 'c1', actor: alice, kind: 'buy', changes: [{ trainerId: 'tB', delta: { money: -100 } }] })).rejects.toThrow(/Not enough money/);
    expect(store.get('trainers/tB').money).toBe(50);
    expect(logEntries('c1')).toHaveLength(0);
  });

  it('a pending request writes only the entry; approval applies it to the bag as it is then', async () => {
    const id = await commitBagChange({ campaignId: 'c1', actor: alice, kind: 'edit', status: 'pending', changes: [{ trainerId: 'tA', delta: { money: 500 } }] });
    expect(store.get('trainers/tA').money).toBe(1000);
    expect(entry(id)).toMatchObject({ status: 'pending', before: { tA: { money: 1000 } }, after: {} });
    store.get('trainers/tA').money = 1100; // the DM changed it meanwhile
    await approveBagEntry('c1', entry(id), dm);
    expect(store.get('trainers/tA').money).toBe(1600);
    expect(entry(id)).toMatchObject({ status: 'applied', decided_by: 'dm', before: { tA: { money: 1100 } }, after: { tA: { money: 1600 } } });
    await expect(approveBagEntry('c1', entry(id), dm)).rejects.toThrow(/already decided/);
  });

  it('a rejected request never touches the bag', async () => {
    const id = await commitBagChange({ campaignId: 'c1', actor: alice, kind: 'edit', status: 'pending', changes: [{ trainerId: 'tA', delta: { money: 500 } }] });
    await rejectBagEntry('c1', entry(id), dm);
    expect(store.get('trainers/tA').money).toBe(1000);
    expect(entry(id).status).toBe('rejected');
  });

  it('DM undo applies the opposite to the current bag, marks the entry reverted and logs the undo; only once', async () => {
    const id = await commitBagChange({ campaignId: 'c1', actor: alice, kind: 'edit', changes: [{ trainerId: 'tA', delta: { money: 300, items: { potion: { qty: -2, item: potion } } } }] });
    expect(store.get('trainers/tA').inventory.potion).toBeUndefined();
    const undoId = await revertBagEntry('c1', entry(id), dm);
    expect(store.get('trainers/tA')).toMatchObject({ money: 1000, inventory: { potion: { name: 'Potion', quantity: 2 } } });
    expect(entry(id).status).toBe('reverted');
    expect(entry(undoId)).toMatchObject({ kind: 'undo', reverts: id, actor_role: 'dm', status: 'applied' });
    await expect(revertBagEntry('c1', { ...entry(id), status: 'applied' }, dm)).rejects.toThrow(/Only an applied change/);
  });

  it('an undo after the player spent the money stops at 0 instead of failing', async () => {
    const id = await commitBagChange({ campaignId: 'c1', actor: dm, kind: 'edit', changes: [{ trainerId: 'tB', delta: { money: 500 } }] });
    store.get('trainers/tB').money = 100;
    await revertBagEntry('c1', entry(id), dm);
    expect(store.get('trainers/tB').money).toBe(0);
  });
});

describe('trades: both trainers in one transaction and one entry', () => {
  it('moves money and items from the giver to the receiver; refuses if the giver lacks them', async () => {
    const id = await commitBagChange({ campaignId: 'c1', actor: alice, kind: 'trade', changes: [
      { trainerId: 'tA', delta: { money: -300, items: { potion: { qty: -1, item: potion } } } },
      { trainerId: 'tB', delta: { money: 300, items: { potion: { qty: 1, item: potion } } } },
    ] });
    expect(store.get('trainers/tA')).toMatchObject({ money: 700, inventory: { potion: { quantity: 1 } }, bag_log_id: id });
    expect(store.get('trainers/tB')).toMatchObject({ money: 350, inventory: { potion: { name: 'Potion', quantity: 1 } }, bag_log_id: id });
    expect(entry(id).trainer_ids).toEqual(['tA', 'tB']);
    await expect(commitBagChange({ campaignId: 'c1', actor: alice, kind: 'trade', changes: [
      { trainerId: 'tA', delta: { money: -5000 } }, { trainerId: 'tB', delta: { money: 5000 } },
    ] })).rejects.toThrow(/Not enough money/);
    expect(store.get('trainers/tB').money).toBe(350);
  });
});

void firestoreFake;
