// Encounter regions, locations and sections in Firestore (utils/encounters.ts has the model and the maths).
//   campaigns/{id}/regions/{regionId}                     { name, order }
//   campaigns/{id}/regions/{regionId}/locations/{locId}   { name, order, sections[] }
// DM only (firestore.rules). A region delete removes its locations first, so nothing is left orphaned.
import { collection, doc, setDoc, updateDoc, deleteDoc, getDocs, writeBatch } from 'firebase/firestore';
import { db } from './config';
import type { EncounterSection } from '../utils/encounters';

export const regionsCol = (campaignId: string) => collection(db, 'campaigns', campaignId, 'regions');
const regionDoc = (campaignId: string, regionId: string) => doc(db, 'campaigns', campaignId, 'regions', regionId);
export const locationsCol = (campaignId: string, regionId: string) => collection(db, 'campaigns', campaignId, 'regions', regionId, 'locations');
const locationDoc = (campaignId: string, regionId: string, locationId: string) =>
  doc(db, 'campaigns', campaignId, 'regions', regionId, 'locations', locationId);

export async function createRegion(campaignId: string, name: string, order: number): Promise<string> {
  const ref = doc(regionsCol(campaignId));
  await setDoc(ref, { name, order });
  return ref.id;
}

export const updateRegion = (campaignId: string, regionId: string, updates: { name?: string; order?: number }) =>
  updateDoc(regionDoc(campaignId, regionId), updates);

export async function deleteRegion(campaignId: string, regionId: string) {
  const locs = await getDocs(locationsCol(campaignId, regionId));
  const batch = writeBatch(db);
  locs.docs.forEach(d => batch.delete(d.ref));
  batch.delete(regionDoc(campaignId, regionId));
  await batch.commit();
}

export async function createLocation(campaignId: string, regionId: string, name: string, order: number): Promise<string> {
  const ref = doc(locationsCol(campaignId, regionId));
  await setDoc(ref, { name, order, sections: [] });
  return ref.id;
}

export const updateLocation = (campaignId: string, regionId: string, locationId: string, updates: { name?: string; order?: number; sections?: EncounterSection[] }) =>
  updateDoc(locationDoc(campaignId, regionId, locationId), JSON.parse(JSON.stringify(updates)));

export const deleteLocation = (campaignId: string, regionId: string, locationId: string) =>
  deleteDoc(locationDoc(campaignId, regionId, locationId));

/** Write a new order (index = order) for regions or locations in one batch. */
export async function reorder(campaignId: string, ids: string[], regionId?: string) {
  const batch = writeBatch(db);
  ids.forEach((id, order) => batch.update(regionId ? locationDoc(campaignId, regionId, id) : regionDoc(campaignId, id), { order }));
  await batch.commit();
}

/** A whole region at once (Import region, Start from template): the region doc and every location, in batches. */
export async function createRegionWithLocations(campaignId: string, name: string, order: number,
  locations: { name: string; order: number; sections: EncounterSection[] }[], extra: Record<string, unknown> = {}): Promise<string> {
  const ref = doc(regionsCol(campaignId));
  await setDoc(ref, { name, order, ...extra });
  for (let i = 0; i < locations.length; i += 400) {
    const batch = writeBatch(db);
    locations.slice(i, i + 400).forEach(l => batch.set(doc(locationsCol(campaignId, ref.id)), JSON.parse(JSON.stringify(l))));
    await batch.commit();
  }
  return ref.id;
}
