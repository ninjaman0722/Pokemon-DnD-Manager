// Firestore side of the names -> ids migration (idsMigration.ts holds the logic and is tested without Firestore).
import { collection, doc, getDoc, getDocs, query, where, writeBatch } from 'firebase/firestore';
import { db } from '../config';
import { CUSTOM_KINDS, migrateCampaignData, type CampaignSnapshot, type MigrationIO } from './idsMigration';

export function firestoreMigrationIO(campaignId: string): MigrationIO {
  return {
    async read(): Promise<CampaignSnapshot> {
      const campaign = (await getDoc(doc(db, 'campaigns', campaignId))).data() || {};
      const custom: CampaignSnapshot['custom'] = {};
      for (const kind of CUSTOM_KINDS) {
        const snap = await getDocs(collection(db, 'campaigns', campaignId, `custom_${kind}`));
        custom[kind] = snap.docs.map(d => ({ docId: d.id, data: d.data() }));
      }
      const byCampaign = async (name: string) =>
        (await getDocs(query(collection(db, name), where('campaign_id', '==', campaignId)))).docs.map(d => ({ ...d.data(), id: d.id }));
      const session = await getDoc(doc(db, 'sessions', campaignId));
      return {
        campaignId, campaign, custom,
        trainers: await byCampaign('trainers'),
        pokemon: await byCampaign('pokemon_instances'),
        session: session.exists() ? session.data() : null,
      };
    },
    async commit(ops) {
      const batch = writeBatch(db);
      for (const op of ops) {
        const ref = doc(db, op.path[0], ...op.path.slice(1));
        if (op.op === 'delete') batch.delete(ref);
        else if (op.op === 'update') batch.update(ref, op.data);
        else batch.set(ref, op.data);
      }
      await batch.commit();
    },
    newId: (kind) => doc(collection(db, 'campaigns', campaignId, `custom_${kind}`)).id,
  };
}

export const migrateCampaign = (campaignId: string) => migrateCampaignData(firestoreMigrationIO(campaignId));
