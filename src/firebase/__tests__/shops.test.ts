import { describe, it, expect, vi, beforeEach } from 'vitest';
import { store, logEntries } from './helpers/firestoreFake';

vi.mock('firebase/firestore', async () => ({ ...(await import('./helpers/firestoreFake')).firestoreFake, setDoc: vi.fn(), updateDoc: vi.fn(), deleteDoc: vi.fn(), deleteField: vi.fn() }));
vi.mock('../config', () => ({ db: {} }));

import { buyFromShop, sellToShop } from '../shops';
import type { Shop } from '../../utils/bagMoney';

const alice = { uid: 'alice', role: 'player' as const, name: 'alice' };
const potion = { id: 'potion', name: 'Potion', quantity: 1, category: 'healing' };
const shopDoc = (o: Partial<Shop> = {}): Shop => ({ id: 'main', name: 'Poké Mart', open: true, items: { potion: { price: 300, item: potion }, 'poke-ball': { price: 200, item: { id: 'poke-ball', name: 'Poké Ball', quantity: 1 } } }, stock: { potion: 3 }, ...o });

beforeEach(() => {
  store.clear();
  store.set('trainers/tA', { campaign_id: 'c1', money: 1000, inventory: {} });
  store.set('campaigns/c1/shops/main', shopDoc());
});

describe('shop purchases and sales: bag, money, stock and log in one transaction', () => {
  it('buying takes the money, adds the item, lowers the stock and logs a buy', async () => {
    const id = await buyFromShop('c1', shopDoc(), 'tA', 'potion', 2, alice);
    expect(store.get('trainers/tA')).toMatchObject({ money: 400, inventory: { potion: { name: 'Potion', quantity: 2 } }, bag_log_id: id });
    expect(store.get('campaigns/c1/shops/main')).toMatchObject({ stock: { potion: 1 }, bag_log_id: id });
    expect(logEntries('c1')[0]).toMatchObject({ kind: 'buy', shop_id: 'main', summary: 'Bought 2× Potion for ₽600 at Poké Mart', before: { tA: { money: 1000 } }, after: { tA: { money: 400 } } });
  });

  it('unlimited stock stays unlimited', async () => {
    await buyFromShop('c1', shopDoc(), 'tA', 'poke-ball', 3, alice);
    expect(store.get('campaigns/c1/shops/main').stock).toEqual({ potion: 3 });
    expect(store.get('trainers/tA').money).toBe(400);
  });

  it('refuses: not enough money, out of stock, a closed shop; nothing is written', async () => {
    await expect(buyFromShop('c1', shopDoc(), 'tA', 'poke-ball', 6, alice)).rejects.toThrow(/Not enough money/);
    store.get('trainers/tA').money = 5000;
    await expect(buyFromShop('c1', shopDoc(), 'tA', 'potion', 4, alice)).rejects.toThrow(/Only 3 left/);
    store.get('trainers/tA').money = 1000;
    store.set('campaigns/c1/shops/main', shopDoc({ open: false }));
    await expect(buyFromShop('c1', shopDoc(), 'tA', 'potion', 1, alice)).rejects.toThrow(/closed/);
    expect(store.get('trainers/tA').money).toBe(1000);
    expect(logEntries('c1')).toHaveLength(0);
  });

  it('selling pays the given price, removes the item, leaves the stock alone, logs a sale', async () => {
    store.set('trainers/tA', { campaign_id: 'c1', money: 0, inventory: { potion: { ...potion, quantity: 2 } } });
    await sellToShop('c1', shopDoc(), 'tA', potion, 'potion', 2, 150, alice);
    expect(store.get('trainers/tA')).toMatchObject({ money: 300, inventory: {} });
    expect(store.get('campaigns/c1/shops/main').stock).toEqual({ potion: 3 });
    expect(logEntries('c1')[0]).toMatchObject({ kind: 'sell', summary: 'Sold 2× Potion for ₽300 at Poké Mart' });
    await expect(sellToShop('c1', shopDoc(), 'tA', potion, 'potion', 1, 150, alice)).rejects.toThrow(/Not enough Potion/);
  });
});
