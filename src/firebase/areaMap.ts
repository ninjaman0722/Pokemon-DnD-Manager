// The player area map (DOCS/encounters/DESIGN.md §6 phase 7): one player-readable doc per location with ONLY what the
// party knows, never the encounter pools.
//   campaigns/{id}/area_map/{locationId}   { region_id, region_name, location_name, order, visited, seen: {species: true}, caught: {species: true} }
// The DM writes it (marking a location visited, Start battle from one of its sections, a catch from that battle);
// players read the visited docs while the campaign's `player_area_map` toggle is on (firestore.rules).
import { doc, setDoc } from 'firebase/firestore';
import { db } from './config';
import type { EncounterArea } from '../utils/encounters';

export const areaMapPath = (campaignId: string) => `campaigns/${campaignId}/area_map`;
const areaDoc = (campaignId: string, locationId: string) => doc(db, 'campaigns', campaignId, 'area_map', locationId);
const names = (a: EncounterArea) => ({ region_id: a.regionId, region_name: a.regionName, location_name: a.locationName, order: a.order ?? 0 });

/** The DM marks a location visited (or not). */
export const setAreaVisited = (campaignId: string, area: EncounterArea, visited: boolean) =>
  setDoc(areaDoc(campaignId, area.locationId), { ...names(area), visited }, { merge: true });

/** A battle started from one of the location's sections: visited, and the species seen there. */
export const recordAreaSeen = (campaignId: string, area: EncounterArea, speciesId: string) =>
  setDoc(areaDoc(campaignId, area.locationId), { ...names(area), visited: true, seen: { [speciesId]: true } }, { merge: true });

/** A catch in a battle that started there. */
export const recordAreaCaught = (campaignId: string, area: EncounterArea, speciesId: string) =>
  setDoc(areaDoc(campaignId, area.locationId), { ...names(area), visited: true, seen: { [speciesId]: true }, caught: { [speciesId]: true } }, { merge: true });
