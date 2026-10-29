import { collection, doc, setDoc, updateDoc, deleteDoc, onSnapshot, getDocs, query, where, arrayUnion, arrayRemove, deleteField } from 'firebase/firestore';
import { db } from './config';
import type { PokemonInstance, Trainer, Campaign } from '../schema';
import { rememberLabels, forgetLabel } from '../utils/slug';
import type { ReferenceSources } from '../utils/references';
import type { BanKind } from '../utils/policy';
import { DATA_VERSION } from './migrations/idsMigration';
import type { HomebrewVisibility } from '../utils/discovery';

// --- Campaigns ---

export const createCampaign = async (name: string, dm_id: string) => {
  const colRef = collection(db, 'campaigns');
  const newDocRef = doc(colRef);
  await setDoc(newDocRef, {
    name,
    dm_id,
    player_ids: [],
    data_version: DATA_VERSION // born on ids: no migration to run (DOCS/homebrew/IDS_PLAN.md)
  });
  return newDocRef.id;
};

export const joinCampaign = async (campaignId: string, playerId: string) => {
  const campaignRef = doc(db, 'campaigns', campaignId);
  await updateDoc(campaignRef, {
    player_ids: arrayUnion(playerId)
  });
};

export const leaveCampaign = async (campaignId: string, playerId: string) => {
  const campaignRef = doc(db, 'campaigns', campaignId);
  await updateDoc(campaignRef, {
    player_ids: arrayRemove(playerId)
  });
};

export const updateCampaign = async (campaignId: string, updates: Partial<Campaign>) => {
  await updateDoc(doc(db, 'campaigns', campaignId), updates);
};

/** A homebrew entry's player visibility (utils/discovery.ts): 'listed' / 'hidden' are stored, 'discovered' (the
 *  default) removes the override. */
export const setHomebrewVisibility = async (campaignId: string, id: string, value: HomebrewVisibility) => {
  await updateDoc(doc(db, 'campaigns', campaignId), { [`homebrew_visibility.${id}`]: value === 'discovered' ? deleteField() : value });
};

export const deleteCampaign = async (campaignId: string) => {
  // Cascading delete: Remove all trainers and pokemon in this campaign
  const trainersQ = query(collection(db, 'trainers'), where('campaign_id', '==', campaignId));
  const trainersSnap = await getDocs(trainersQ);
  for (const d of trainersSnap.docs) {
    await deleteTrainer(d.id);
  }

  const categoriesQ = query(collection(db, 'trainer_categories'), where('campaign_id', '==', campaignId));
  const categoriesSnap = await getDocs(categoriesQ);
  for (const d of categoriesSnap.docs) {
    await deleteDoc(doc(db, 'trainer_categories', d.id));
  }

  await deleteDoc(doc(db, 'campaigns', campaignId));
};

// Generic real-time listener for a single document
export const subscribeToDocument = (
  collectionName: string, 
  documentId: string, 
  callback: (data: any) => void,
  onError?: (err: any) => void
) => {
  const docRef = doc(db, collectionName, documentId);
  return onSnapshot(
    docRef, 
    (docSnap) => {
      if (docSnap.exists()) {
        callback({ id: docSnap.id, ...docSnap.data() });
      } else {
        console.log('No such document!');
        if (onError) onError(new Error('No such document'));
      }
    },
    (err) => {
      console.error(`Error subscribing to document ${collectionName}/${documentId}:`, err);
      if (onError) onError(err);
    }
  );
};

// Generic real-time listener for a collection
export const subscribeToCollection = (
  collectionName: string,
  callback: (data: any[]) => void,
  q?: any,
  onError?: (err: any) => void
) => {
  const colRef = q ? q : collection(db, collectionName);
  return onSnapshot(
    colRef,
    (snapshot: any) => {
      const data = snapshot.docs.map((doc: any) => ({
        id: doc.id,
        ...doc.data()
      }));
      callback(data);
    },
    (err: any) => {
      console.error(`Error subscribing to collection ${collectionName}:`, err);
      if (onError) onError(err);
    }
  );
};

// --- Trainer Categories ---

export const createTrainerCategory = async (name: string, campaignId: string, isDefault = false) => {
  const colRef = collection(db, 'trainer_categories');
  const newDocRef = doc(colRef);
  await setDoc(newDocRef, {
    name,
    campaign_id: campaignId,
    isDefault,
    order: Date.now()
  });
  return newDocRef.id;
};

export const deleteTrainerCategory = async (categoryId: string) => {
  // Cascading delete: Remove all trainers in this category
  const q = query(collection(db, 'trainers'), where('categoryId', '==', categoryId));
  const snap = await getDocs(q);
  for (const d of snap.docs) {
    await deleteTrainer(d.id);
  }

  await deleteDoc(doc(db, 'trainer_categories', categoryId));
};

// --- Trainers ---

export const createTrainer = async (trainerData: Omit<Trainer, 'id'>) => {
  const colRef = collection(db, 'trainers');
  const newDocRef = doc(colRef);
  await setDoc(newDocRef, trainerData);
  return newDocRef.id;
};

/** Every trainer field except money and the bag: those go through the logged bag writer (firebase/bagLog.ts, BAG_MONEY.md). */
export const updateTrainer = async (trainerId: string, updates: Partial<Omit<Trainer, 'money' | 'inventory'>>) => {
  if ('money' in updates || 'inventory' in updates) {
    throw new Error('Money and bag changes go through the bag writer (firebase/bagLog.ts commitBagChange), so they are logged.');
  }
  await updateDoc(doc(db, 'trainers', trainerId), updates);
};

export const deleteTrainer = async (trainerId: string) => {
  // Cascading delete: Remove all pokemon owned by this trainer
  const q = query(collection(db, 'pokemon_instances'), where('owner_id', '==', trainerId));
  const snap = await getDocs(q);
  // Await every delete so a failure stops the cascade instead of orphaning pokemon that point at a deleted trainer
  await Promise.all(snap.docs.map(d => deleteDoc(doc(db, 'pokemon_instances', d.id))));

  await deleteDoc(doc(db, 'trainers', trainerId));
};

// --- Sessions ---

export const createSession = async (roomId: string, dmId: string) => {
  const sessionRef = doc(db, 'sessions', roomId);
  await setDoc(sessionRef, {
    id: roomId,
    dm_id: dmId,
    active_players: [],
    combat_active: false,
    turn_order: [],
    current_turn_index: 0,
    combat_mode: 'simultaneous',
    field_effects: {
      weather: null,
      terrain: null,
      hazards: []
    }
  });
};

export const updateSession = async (roomId: string, updates: any) => {
  const sessionRef = doc(db, 'sessions', roomId);
  await updateDoc(sessionRef, updates);
};

// --- Pokemon Instances ---

export const createPokemon = async (pokemonData: Omit<PokemonInstance, 'id'>) => {
  const colRef = collection(db, 'pokemon_instances');
  const newDocRef = doc(colRef);
  await setDoc(newDocRef, { ...pokemonData, id: newDocRef.id });
  return newDocRef.id;
};

export const updatePokemon = async (pokemonId: string, updates: Partial<PokemonInstance>) => {
  const pokemonRef = doc(db, 'pokemon_instances', pokemonId);
  await updateDoc(pokemonRef, updates);
};

export const deletePokemon = async (pokemonId: string) => {
  await deleteDoc(doc(db, 'pokemon_instances', pokemonId));
};

// --- Homebrew Engine & Custom Collections ---

// Each kind lives in campaigns/{campaignId}/custom_{kind}, keyed by the entry's id (DOCS/homebrew/IDS_PLAN.md):
// 'hb-<auto id>' for homebrew, the official id for a campaign override. The name is only a label.
export type CustomKind = 'pokemon' | 'items' | 'moves' | 'abilities' | 'types' | 'conditions' | 'environments' | 'hazards' | 'skills' | 'side_conditions';

/** A new homebrew id: 'hb-' + a Firestore auto-id, lowercased (registry keys are lowercase). Fixed at creation. */
export const newHomebrewId = (campaignId: string, kind: CustomKind) =>
  `hb-${doc(collection(db, 'campaigns', campaignId, `custom_${kind}`)).id.toLowerCase()}`;

/** Saves an entry under its id (a rename updates the same doc); an entry without one is new and gets an 'hb-' id. */
export const saveCustom = async (campaignId: string, kind: CustomKind, data: any) => {
  const docId = data.id || newHomebrewId(campaignId, kind);
  await setDoc(doc(db, 'campaigns', campaignId, `custom_${kind}`, docId), { ...data, id: docId });
  rememberLabels([{ id: docId, name: data.name }]);
  return docId;
};

export const getCustomList = async (campaignId: string, kind: CustomKind): Promise<any[]> => {
  if (!campaignId) return [];
  const snap = await getDocs(collection(db, 'campaigns', campaignId, `custom_${kind}`));
  const list = snap.docs.map(d => d.data());
  rememberLabels(list);
  return list;
};

/** What can refer to a homebrew entry: the campaign's custom docs, its Pokémon and its trainers (utils/references.ts). */
export const getReferenceSources = async (campaignId: string): Promise<ReferenceSources> => {
  const kinds: CustomKind[] = ['pokemon', 'items', 'moves', 'abilities', 'types', 'conditions', 'environments', 'hazards', 'skills', 'side_conditions'];
  const custom = Object.fromEntries(await Promise.all(kinds.map(async (k) => [k, await getCustomList(campaignId, k)])));
  const byCampaign = async (name: string) => (await getDocs(query(collection(db, name), where('campaign_id', '==', campaignId)))).docs.map(d => ({ ...d.data(), id: d.id }));
  return { custom, pokemon: await byCampaign('pokemon_instances'), trainers: await byCampaign('trainers') };
};

export const deleteCustom = async (campaignId: string, kind: CustomKind, docId: string) => {
  await deleteDoc(doc(db, 'campaigns', campaignId, `custom_${kind}`, docId));
  forgetLabel(docId);
};

/** One entry's ban, kept per kind (`blacklist.<kind>.<id>`, utils/policy.ts; campaign data_version 5). */
export const updateCampaignBlacklist = async (
  campaignId: string,
  kind: BanKind,
  id: string,
  rules: { teamBlocked: boolean; wildBlocked: boolean }
) => {
  const campaignRef = doc(db, 'campaigns', campaignId);
  await updateDoc(campaignRef, {
    [`blacklist.${kind}.${id}`]: rules
  });
};

/** Many bans of one kind in one write (the campaign roster's bulk actions): `{ <id>: { teamBlocked, wildBlocked } }`. */
export const updateCampaignBans = async (campaignId: string, kind: BanKind, rules: Record<string, { teamBlocked: boolean; wildBlocked: boolean }>) => {
  const ids = Object.keys(rules);
  if (!ids.length) return;
  await updateDoc(doc(db, 'campaigns', campaignId), Object.fromEntries(ids.map(id => [`blacklist.${kind}.${id}`, rules[id]])));
};

export const updateCampaignSpawnRarity = async (
  campaignId: string,
  slug: string,
  rarity: string
): Promise<void> => {
  const campaignRef = doc(db, 'campaigns', campaignId);
  await updateDoc(campaignRef, {
    [`spawnRarities.${slug}`]: rarity
  });
};

export const updateCampaignBiomeOverride = async (
  campaignId: string,
  slug: string,
  biomes: string[]
): Promise<void> => {
  const campaignRef = doc(db, 'campaigns', campaignId);
  await updateDoc(campaignRef, {
    [`biomeOverrides.${slug}`]: biomes
  });
};

export const updateCampaignItemEconomics = async (
  campaignId: string,
  slug: string,
  cost: number,
  availability: string
): Promise<void> => {
  const campaignRef = doc(db, 'campaigns', campaignId);
  await updateDoc(campaignRef, {
    [`itemEconomics.${slug}`]: { cost, availability }
  });
};

export const updateCampaignMoveRestraint = async (
  campaignId: string,
  slug: string,
  restricted: boolean,
  specialTraining: boolean
): Promise<void> => {
  const campaignRef = doc(db, 'campaigns', campaignId);
  await updateDoc(campaignRef, {
    [`moveRestraints.${slug}`]: { restricted, specialTraining }
  });
};
