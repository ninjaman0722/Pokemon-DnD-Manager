// Bag & money writes (TARGET Decisions 11 and 19). Every change to a trainer's money or bag goes through here, in
// one Firestore transaction with its log entry in campaigns/{id}/bag_log. The trainer doc carries `bag_log_id`
// (the entry written with it): firestore.rules requires a player's money/bag write to point at a fresh log entry of
// their own in the same transaction, so a player can't change a bag without logging it.
import { collection, doc, runTransaction, serverTimestamp, type DocumentReference } from 'firebase/firestore';
import { db } from './config';
import {
  applyBagDelta, describeDelta, invertDelta, isEmptyDelta, snapshotOf, bagStateOf, BagError,
  type BagDelta, type BagLogKind, type BagLogEntry, type BagSnapshot,
} from '../utils/bagMoney';

export interface BagActor { uid: string; role: 'dm' | 'player'; name: string }
export interface BagChange { trainerId: string; delta: BagDelta }
/** A shop's stock change in the same transaction (buying takes stock; unlimited stock = no entry). */
export interface ShopStockChange { shopId: string; items: Record<string, number> }

export interface CommitOptions {
  campaignId: string;
  actor: BagActor;
  kind: BagLogKind;
  changes: BagChange[];
  /** 'pending' = an approval request: only the log entry is written */
  status?: 'applied' | 'pending';
  summary?: string;
  shop?: ShopStockChange;
  /** false = stop at 0 instead of refusing (a DM undo after the player already spent it) */
  strict?: boolean;
  /** the entry an undo reverts */
  reverts?: string;
}

const logCol = (campaignId: string) => collection(db, 'campaigns', campaignId, 'bag_log');
const entryRef = (campaignId: string, id: string) => doc(db, 'campaigns', campaignId, 'bag_log', id);
const shopRef = (campaignId: string, shopId: string) => doc(db, 'campaigns', campaignId, 'shops', shopId);

/** Writes the trainers' new money/bag and the log entry together. Returns the entry id. */
export async function commitBagChange(o: CommitOptions): Promise<string> {
  const changes = o.changes.filter(c => !isEmptyDelta(c.delta));
  if (!changes.length) throw new BagError('Nothing changed.');
  const logRef = doc(logCol(o.campaignId));
  const status = o.status || 'applied';

  await runTransaction(db, async (tx) => {
    const refs = changes.map(c => doc(db, 'trainers', c.trainerId));
    const snaps = await Promise.all(refs.map(r => tx.get(r)));
    const shopSnap = o.shop ? await tx.get(shopRef(o.campaignId, o.shop.shopId)) : null;
    if (o.reverts) {
      const reverted = await tx.get(entryRef(o.campaignId, o.reverts));
      if (reverted.data()?.status !== 'applied') throw new BagError('Only an applied change can be undone.');
      tx.update(entryRef(o.campaignId, o.reverts), { status: 'reverted', decided_by: o.actor.uid });
    }

    const before: Record<string, BagSnapshot> = {};
    const after: Record<string, BagSnapshot> = {};
    const writes: [DocumentReference, Record<string, unknown>][] = [];
    changes.forEach((c, i) => {
      if (!snaps[i].exists()) throw new BagError('That trainer no longer exists.');
      const state = bagStateOf(snaps[i].data());
      before[c.trainerId] = snapshotOf(state, c.delta);
      if (status === 'pending') return;
      const next = applyBagDelta(state, c.delta, o.strict !== false);
      after[c.trainerId] = snapshotOf(next, c.delta);
      writes.push([refs[i], { money: next.money, inventory: next.inventory, bag_log_id: logRef.id }]);
    });

    if (o.shop && status === 'applied') {
      const shop = shopSnap?.data();
      if (!shop || shop.open !== true) throw new BagError('This shop is closed.');
      const stockUpdates: Record<string, unknown> = {};
      for (const [itemId, qty] of Object.entries(o.shop.items)) {
        const stock = shop.stock?.[itemId];
        if (stock === undefined || stock === null) continue; // unlimited
        const left = Number(stock) + qty;
        if (left < 0) throw new BagError(`Only ${Number(stock)} left in stock.`);
        stockUpdates[`stock.${itemId}`] = left;
      }
      // the shop points at its log entry too: firestore.rules lets a player change stock only with their own 'buy' entry
      if (Object.keys(stockUpdates).length) tx.update(shopRef(o.campaignId, o.shop.shopId), { ...stockUpdates, bag_log_id: logRef.id });
    }

    for (const [ref, data] of writes) tx.update(ref, data);
    const deltas = Object.fromEntries(changes.map(c => [c.trainerId, c.delta]));
    tx.set(logRef, {
      campaign_id: o.campaignId,
      trainer_ids: changes.map(c => c.trainerId),
      deltas,
      before,
      after,
      kind: o.kind,
      summary: o.summary || changes.map(c => describeDelta(c.delta)).join('; '),
      actor_uid: o.actor.uid,
      actor_role: o.actor.role,
      actor_name: o.actor.name,
      status,
      at: serverTimestamp(),
      ...(o.shop ? { shop_id: o.shop.shopId } : {}),
      ...(o.reverts ? { reverts: o.reverts } : {}),
    });
  });
  return logRef.id;
}

/** DM undo: applies the entry's opposite to the bags as they are now (stopping at 0), marks it reverted, and logs the undo. */
export async function revertBagEntry(campaignId: string, entry: BagLogEntry, actor: BagActor): Promise<string> {
  if (entry.status !== 'applied') throw new BagError('Only an applied change can be undone.');
  return commitBagChange({
    campaignId, actor, kind: 'undo', strict: false, reverts: entry.id,
    summary: `Undid: ${entry.summary}`,
    changes: entry.trainer_ids.map(t => ({ trainerId: t, delta: invertDelta(entry.deltas[t] || {}) })),
  });
}

/** DM approval: the request is applied to the bags as they are now (refused if the money or items are gone). */
export async function approveBagEntry(campaignId: string, entry: BagLogEntry, actor: BagActor): Promise<void> {
  if (entry.status !== 'pending') throw new BagError('This request was already decided.');
  await runTransaction(db, async (tx) => {
    const ref = entryRef(campaignId, entry.id);
    const fresh = await tx.get(ref);
    if (fresh.data()?.status !== 'pending') throw new BagError('This request was already decided.');
    const refs = entry.trainer_ids.map(t => doc(db, 'trainers', t));
    const snaps = await Promise.all(refs.map(r => tx.get(r)));
    const before: Record<string, BagSnapshot> = {};
    const after: Record<string, BagSnapshot> = {};
    const writes: [DocumentReference, Record<string, unknown>][] = [];
    entry.trainer_ids.forEach((t, i) => {
      const delta = entry.deltas[t] || {};
      const state = bagStateOf(snaps[i].data());
      const next = applyBagDelta(state, delta, true);
      before[t] = snapshotOf(state, delta);
      after[t] = snapshotOf(next, delta);
      writes.push([refs[i], { money: next.money, inventory: next.inventory, bag_log_id: entry.id }]);
    });
    for (const [r, data] of writes) tx.update(r, data);
    tx.update(ref, { status: 'applied', before, after, decided_by: actor.uid });
  });
}

export async function rejectBagEntry(campaignId: string, entry: BagLogEntry, actor: BagActor): Promise<void> {
  if (entry.status !== 'pending') throw new BagError('This request was already decided.');
  await runTransaction(db, async (tx) => { tx.update(entryRef(campaignId, entry.id), { status: 'rejected', decided_by: actor.uid }); });
}
