// Official species habitats (DOCS/encounters/DESIGN.md §2), from data/habitats.json, written by
// scripts/build-habitats.mjs from Bulbapedia (CC BY-NC-SA 2.5, credited in the file's _meta; DOCS/DATA_SOURCES.md).
import DATA from './data/habitats.json';
import { officialBaseOf } from './officialSpecies';

export type Habitat =
  | 'Grassland' | 'Forest' | 'Mountain' | 'Cave' | 'Desert' | 'Polar/Snow' | 'Swamp' | 'Bamboo' | 'Beach' | 'Town/Urban'
  | 'Ruins' | 'Lake/River' | 'Ocean' | 'Underwater' | 'Sky' | 'Volcano' | 'Space/Distortion';
export type HabitatStatus = 'wild' | 'gift/story-only' | 'unobtainable-in-wild';
export interface HabitatEntry {
  habitats: Habitat[];
  status: HabitatStatus;
  source: 'bulbapedia';
  /** Where a gift / story-only Pokémon is met (e.g. 'Cerulean Cave'). */
  story_location?: string;
  /** Set when the species has no rows of its own and took its pre-evolution's habitats. */
  inherited_from?: string;
}

export const HABITAT_META = DATA._meta;
export const HABITATS = DATA._meta.habitats as Habitat[];
const SPECIES = DATA.species as Record<string, HabitatEntry>;

/** The habitat entry of an official species id; a form without its own entry (Megas, Gigantamax) uses its base's. */
export function habitatEntryOf(speciesId: string): HabitatEntry | undefined {
  const id = String(speciesId || '').toLowerCase();
  if (Object.hasOwn(SPECIES, id)) return SPECIES[id];
  const base = officialBaseOf(id);
  return base && Object.hasOwn(SPECIES, base) ? SPECIES[base] : undefined;
}

/** Habitats of an official species id, most frequent first ([] for unknown and homebrew ids). */
export const habitatsOf = (speciesId: string): Habitat[] => habitatEntryOf(speciesId)?.habitats ?? [];

/** Every species id with its own entry. */
export const habitatSpeciesIds = (): string[] => Object.keys(SPECIES);
