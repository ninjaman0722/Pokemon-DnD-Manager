// Region templates (DOCS/encounters/DESIGN.md §5, phase 6): a DM's own copies of a region with its locations and
// sections, stored under their account and reusable in any of their campaigns.
//   users/{uid}/region_templates/{id}   { name, created_at, locations: [{ name, order, sections[] }] }
// One doc per template (a whole imported region is ~100-150 KB, far below Firestore's 1 MiB limit). Owner only
// (firestore.rules). Species bans are not part of a template: the campaign's roster applies wherever it is used.
import { collection, doc, setDoc, deleteDoc, getDocs } from 'firebase/firestore';
import { db } from './config';
import { locationsCol, createRegionWithLocations } from './encounters';
import type { EncounterLocation } from '../utils/encounters';

export interface RegionTemplate { id: string; name: string; created_at?: string; locations: Omit<EncounterLocation, 'id'>[] }

export const templatesPath = (uid: string) => `users/${uid}/region_templates`;
const templatesCol = (uid: string) => collection(db, 'users', uid, 'region_templates');

/** Firestore's document limit is 1 MiB; refuse well before it with a clear message. */
export const TEMPLATE_MAX_BYTES = 900_000;

/** The template a region makes: its locations in order, sections as they are (ids kept, Firestore-safe). */
export function templateOf(name: string, locations: EncounterLocation[]): Omit<RegionTemplate, 'id'> {
  const ordered = [...locations].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  return JSON.parse(JSON.stringify({ name, locations: ordered.map((l, i) => ({ name: l.name, order: i, sections: l.sections || [] })) }));
}

export async function saveRegionTemplate(uid: string, campaignId: string, regionId: string, name: string): Promise<string> {
  const snap = await getDocs(locationsCol(campaignId, regionId));
  const t = templateOf(name, snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<EncounterLocation, 'id'>) })));
  if (JSON.stringify(t).length > TEMPLATE_MAX_BYTES) throw new Error('This region is too big for one template (over 900 KB). Split it into smaller regions first.');
  const ref = doc(templatesCol(uid));
  await setDoc(ref, { ...t, created_at: new Date().toISOString() });
  return ref.id;
}

export const deleteRegionTemplate = (uid: string, templateId: string) => deleteDoc(doc(db, 'users', uid, 'region_templates', templateId));

/** Start from template: a new region in the campaign, a copy of the template's locations and sections. */
export const startFromTemplate = (campaignId: string, t: RegionTemplate, order: number) =>
  createRegionWithLocations(campaignId, t.name, order, t.locations.map((l, i) => ({ name: l.name, order: i, sections: l.sections || [] })), { source: { template: t.id } });
