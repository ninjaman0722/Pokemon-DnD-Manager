import { collection, doc, setDoc, updateDoc, deleteDoc, onSnapshot, getDocs, query, where, arrayUnion, arrayRemove } from 'firebase/firestore';
import { db } from './config';
import type { PokemonInstance, Trainer, Campaign } from '../schema';

// --- Campaigns ---

export const createCampaign = async (name: string, dm_id: string) => {
  if (!db) return;
  const colRef = collection(db, 'campaigns');
  const newDocRef = doc(colRef);
  await setDoc(newDocRef, {
    name,
    dm_id,
    player_ids: []
  });
  return newDocRef.id;
};

export const joinCampaign = async (campaignId: string, playerId: string) => {
  if (!db) return;
  const campaignRef = doc(db, 'campaigns', campaignId);
  await updateDoc(campaignRef, {
    player_ids: arrayUnion(playerId)
  });
};

export const leaveCampaign = async (campaignId: string, playerId: string) => {
  if (!db) return;
  const campaignRef = doc(db, 'campaigns', campaignId);
  await updateDoc(campaignRef, {
    player_ids: arrayRemove(playerId)
  });
};

export const updateCampaign = async (campaignId: string, updates: Partial<Campaign>) => {
  if (!db) return;
  await updateDoc(doc(db, 'campaigns', campaignId), updates);
};

export const deleteCampaign = async (campaignId: string) => {
  if (!db) return;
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
  if (!db) return () => {};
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
  if (!db) return () => {};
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
  if (!db) return;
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
  if (!db) return;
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
  if (!db) return;
  const colRef = collection(db, 'trainers');
  const newDocRef = doc(colRef);
  await setDoc(newDocRef, trainerData);
  return newDocRef.id;
};

export const updateTrainer = async (trainerId: string, updates: Partial<Trainer>) => {
  if (!db) return;
  await updateDoc(doc(db, 'trainers', trainerId), updates);
};

export const deleteTrainer = async (trainerId: string) => {
  if (!db) return;
  // Cascading delete: Remove all pokemon owned by this trainer
  const q = query(collection(db, 'pokemon_instances'), where('owner_id', '==', trainerId));
  const snap = await getDocs(q);
  // Await every delete so a failure stops the cascade instead of orphaning pokemon that point at a deleted trainer
  await Promise.all(snap.docs.map(d => deleteDoc(doc(db, 'pokemon_instances', d.id))));

  await deleteDoc(doc(db, 'trainers', trainerId));
};

// --- Sessions ---

export const createSession = async (roomId: string, dmId: string) => {
  if (!db) return;
  const sessionRef = doc(db, 'sessions', roomId);
  await setDoc(sessionRef, {
    id: roomId,
    dm_id: dmId,
    active_players: [],
    combat_active: false,
    turn_order: [],
    current_turn_index: 0,
    combat_mode: 'simultaneous',
    execution_phase: 'planning',
    playback_history: [],
    field_effects: {
      weather: null,
      terrain: null,
      hazards: []
    }
  });
};

export const updateSession = async (roomId: string, updates: any) => {
  if (!db) return;
  const sessionRef = doc(db, 'sessions', roomId);
  await updateDoc(sessionRef, updates);
};

// --- Pokemon Instances ---

export const createPokemon = async (pokemonData: Omit<PokemonInstance, 'id'>) => {
  if (!db) return;
  const colRef = collection(db, 'pokemon_instances');
  const newDocRef = doc(colRef);
  await setDoc(newDocRef, { ...pokemonData, id: newDocRef.id });
  return newDocRef.id;
};

export const updatePokemon = async (pokemonId: string, updates: Partial<PokemonInstance>) => {
  if (!db) return;
  const pokemonRef = doc(db, 'pokemon_instances', pokemonId);
  await updateDoc(pokemonRef, updates);
};

export const deletePokemon = async (pokemonId: string) => {
  if (!db) return;
  await deleteDoc(doc(db, 'pokemon_instances', pokemonId));
};

// --- Homebrew Engine & Custom Collections ---

export const saveCustomPokemon = async (campaignId: string, pokemonData: any) => {
  if (!db) return;
  const colRef = collection(db, 'campaigns', campaignId, 'custom_pokemon');
  const docId = pokemonData.name.toLowerCase().replace(/\s+/g, '-');
  const docRef = doc(colRef, docId);
  await setDoc(docRef, { ...pokemonData, id: docId });
  return docId;
};

export const saveCustomItem = async (campaignId: string, itemData: any) => {
  if (!db) return;
  const colRef = collection(db, 'campaigns', campaignId, 'custom_items');
  const docId = itemData.name.toLowerCase().replace(/\s+/g, '-');
  const docRef = doc(colRef, docId);
  await setDoc(docRef, { ...itemData, id: docId });
  return docId;
};

export const saveCustomMove = async (campaignId: string, moveData: any) => {
  if (!db) return;
  const colRef = collection(db, 'campaigns', campaignId, 'custom_moves');
  const docId = moveData.name.toLowerCase().replace(/\s+/g, '-');
  const docRef = doc(colRef, docId);
  await setDoc(docRef, { ...moveData, id: docId });
  return docId;
};

export const saveCustomAbility = async (campaignId: string, abilityData: any) => {
  if (!db) return;
  const colRef = collection(db, 'campaigns', campaignId, 'custom_abilities');
  const docId = abilityData.name.toLowerCase().replace(/\s+/g, '-');
  const docRef = doc(colRef, docId);
  await setDoc(docRef, { ...abilityData, id: docId });
  return docId;
};

export const getCustomPokemonList = async (campaignId: string) => {
  if (!db || !campaignId) return [];
  const colRef = collection(db, 'campaigns', campaignId, 'custom_pokemon');
  const snap = await getDocs(colRef);
  return snap.docs.map(doc => doc.data());
};

export const getCustomItemsList = async (campaignId: string) => {
  if (!db || !campaignId) return [];
  const colRef = collection(db, 'campaigns', campaignId, 'custom_items');
  const snap = await getDocs(colRef);
  return snap.docs.map(doc => doc.data());
};

export const getCustomMovesList = async (campaignId: string) => {
  if (!db || !campaignId) return [];
  const colRef = collection(db, 'campaigns', campaignId, 'custom_moves');
  const snap = await getDocs(colRef);
  return snap.docs.map(doc => doc.data());
};

export const getCustomAbilitiesList = async (campaignId: string) => {
  if (!db || !campaignId) return [];
  const colRef = collection(db, 'campaigns', campaignId, 'custom_abilities');
  const snap = await getDocs(colRef);
  return snap.docs.map(doc => doc.data());
};

export const deleteCustomAbility = async (campaignId: string, docId: string) => {
  if (!db) return;
  await deleteDoc(doc(db, 'campaigns', campaignId, 'custom_abilities', docId));
};

export const deleteCustomMove = async (campaignId: string, docId: string) => {
  if (!db) return;
  await deleteDoc(doc(db, 'campaigns', campaignId, 'custom_moves', docId));
};

export const deleteCustomItem = async (campaignId: string, docId: string) => {
  if (!db) return;
  await deleteDoc(doc(db, 'campaigns', campaignId, 'custom_items', docId));
};


export const deleteCustomPokemon = async (campaignId: string, docId: string) => {
  if (!db) return;
  await deleteDoc(doc(db, 'campaigns', campaignId, 'custom_pokemon', docId));
};

export const updateCampaignBlacklist = async (
  campaignId: string, 
  entityName: string, 
  rules: { teamBlocked: boolean; wildBlocked: boolean }
) => {
  if (!db) return;
  const campaignRef = doc(db, 'campaigns', campaignId);
  await updateDoc(campaignRef, {
    [`blacklist.${entityName}`]: rules
  });
};

export const updateCampaignSpawnRarity = async (
  campaignId: string,
  slug: string,
  rarity: string
): Promise<void> => {
  if (!db) return;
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
  if (!db) return;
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
  if (!db) return;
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
  if (!db) return;
  const campaignRef = doc(db, 'campaigns', campaignId);
  await updateDoc(campaignRef, {
    [`moveRestraints.${slug}`]: { restricted, specialTraining }
  });
};

export const saveCustomType = async (campaignId: string, typeData: any) => {
  if (!db) return;
  const colRef = collection(db, 'campaigns', campaignId, 'custom_types');
  const docId = typeData.name.toLowerCase().replace(/\s+/g, '-');
  const docRef = doc(colRef, docId);
  await setDoc(docRef, { ...typeData, id: docId });
  return docId;
};

export const getCustomTypesList = async (campaignId: string) => {
  if (!db || !campaignId) return [];
  const colRef = collection(db, 'campaigns', campaignId, 'custom_types');
  const snap = await getDocs(colRef);
  return snap.docs.map(doc => doc.data());
};

export const saveCustomCondition = async (campaignId: string, conditionData: any) => {
  if (!db) return;
  const colRef = collection(db, 'campaigns', campaignId, 'custom_conditions');
  const docId = conditionData.name.toLowerCase().replace(/\s+/g, '-');
  const docRef = doc(colRef, docId);
  await setDoc(docRef, { ...conditionData, id: docId });
  return docId;
};

export const getCustomConditionsList = async (campaignId: string) => {
  if (!db || !campaignId) return [];
  const colRef = collection(db, 'campaigns', campaignId, 'custom_conditions');
  const snap = await getDocs(colRef);
  return snap.docs.map(doc => doc.data());
};

export const saveCustomEnvironment = async (campaignId: string, environmentData: any) => {
  if (!db) return;
  const colRef = collection(db, 'campaigns', campaignId, 'custom_environments');
  const docId = environmentData.name.toLowerCase().replace(/\s+/g, '-');
  const docRef = doc(colRef, docId);
  await setDoc(docRef, { ...environmentData, id: docId });
  return docId;
};

export const getCustomEnvironmentsList = async (campaignId: string) => {
  if (!db || !campaignId) return [];
  const colRef = collection(db, 'campaigns', campaignId, 'custom_environments');
  const snap = await getDocs(colRef);
  return snap.docs.map(doc => doc.data());
};

export const saveCustomHazard = async (campaignId: string, hazardData: any) => {
  if (!db) return;
  const colRef = collection(db, 'campaigns', campaignId, 'custom_hazards');
  const docId = hazardData.name.toLowerCase().replace(/\s+/g, '-');
  const docRef = doc(colRef, docId);
  await setDoc(docRef, { ...hazardData, id: docId });
  return docId;
};

export const getCustomHazardsList = async (campaignId: string) => {
  if (!db || !campaignId) return [];
  const colRef = collection(db, 'campaigns', campaignId, 'custom_hazards');
  const snap = await getDocs(colRef);
  return snap.docs.map(doc => doc.data());
};

export const saveCustomSkill = async (campaignId: string, skillData: any) => {
  if (!db) return;
  const colRef = collection(db, 'campaigns', campaignId, 'custom_skills');
  const docId = skillData.name.toLowerCase().replace(/\s+/g, '-');
  const docRef = doc(colRef, docId);
  await setDoc(docRef, { ...skillData, id: docId });
  return docId;
};

export const getCustomSkillsList = async (campaignId: string) => {
  if (!db || !campaignId) return [];
  const colRef = collection(db, 'campaigns', campaignId, 'custom_skills');
  const snap = await getDocs(colRef);
  return snap.docs.map(doc => doc.data());
};


