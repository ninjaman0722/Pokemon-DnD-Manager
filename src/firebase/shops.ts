// Shops (TARGET Decisions 11, 19): DM-stocked, opened and closed by the DM; players buy and sell in Shop mode.
// Purchases and sales are one transaction with the bag, the stock and the log (firebase/bagLog.ts commitBagChange).
import { doc, setDoc, updateDoc, deleteDoc, collection, deleteField } from 'firebase/firestore';
import { db } from './config';
import { commitBagChange, type BagActor } from './bagLog';
import { displayName } from '../utils/slug';
import { buyDelta, sellDelta, BagError, type BagItem, type Shop, type ShopEntry } from '../utils/bagMoney';

const shopsCol = (campaignId: string) => collection(db, 'campaigns', campaignId, 'shops');
const shopDoc = (campaignId: string, shopId: string) => doc(db, 'campaigns', campaignId, 'shops', shopId);

export async function createShop(campaignId: string, name: string, id?: string): Promise<string> {
  const ref = id ? shopDoc(campaignId, id) : doc(shopsCol(campaignId));
  await setDoc(ref, { name, open: false, items: {}, stock: {}, order: Date.now() });
  return ref.id;
}

export const updateShop = (campaignId: string, shopId: string, updates: Record<string, unknown>) =>
  updateDoc(shopDoc(campaignId, shopId), updates);

export const deleteShop = (campaignId: string, shopId: string) => deleteDoc(shopDoc(campaignId, shopId));

/** Stock an item (price and stock; stock null = unlimited). */
export const stockShopItem = (campaignId: string, shopId: string, itemId: string, entry: ShopEntry, stock: number | null) =>
  updateDoc(shopDoc(campaignId, shopId), {
    [`items.${itemId}`]: JSON.parse(JSON.stringify(entry)),
    [`stock.${itemId}`]: stock === null ? deleteField() : Math.max(0, Math.round(stock)),
  });

export const removeShopItem = (campaignId: string, shopId: string, itemId: string) =>
  updateDoc(shopDoc(campaignId, shopId), { [`items.${itemId}`]: deleteField(), [`stock.${itemId}`]: deleteField() });

const label = (item: { name?: string }, id: string) => displayName(String(item?.name || id));

/** Money down, item into the bag, stock down, logged as 'buy'. */
export async function buyFromShop(campaignId: string, shop: Shop, trainerId: string, itemId: string, qty: number, actor: BagActor) {
  const entry = shop.items?.[itemId];
  if (!entry) throw new BagError('This shop doesn’t sell that.');
  if (!Number.isInteger(qty) || qty < 1) throw new BagError('Pick how many to buy.');
  return commitBagChange({
    campaignId, actor, kind: 'buy', strict: true,
    summary: `Bought ${qty}× ${label(entry.item, itemId)} for ₽${(entry.price * qty).toLocaleString()} at ${shop.name}`,
    changes: [{ trainerId, delta: buyDelta(entry, itemId, qty) }],
    shop: { shopId: shop.id, items: { [itemId]: -qty } },
  });
}

/** Money up at the sell price, item out of the bag, logged as 'sell' (shops don't restock from sales, as in the games). */
export async function sellToShop(campaignId: string, shop: Shop, trainerId: string, item: BagItem, itemId: string, qty: number, unitPrice: number, actor: BagActor) {
  if (!Number.isInteger(qty) || qty < 1) throw new BagError('Pick how many to sell.');
  return commitBagChange({
    campaignId, actor, kind: 'sell', strict: true,
    summary: `Sold ${qty}× ${label(item, itemId)} for ₽${(unitPrice * qty).toLocaleString()} at ${shop.name}`,
    changes: [{ trainerId, delta: sellDelta(item, itemId, qty, unitPrice) }],
    shop: { shopId: shop.id, items: {} },
  });
}
