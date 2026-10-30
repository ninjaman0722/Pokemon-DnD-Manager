// Importing a real region (DOCS/encounters/DESIGN.md §5, phase 5). The data is built once from Bulbapedia's per-location
// encounter tables by scripts/build-region-imports.mjs into src/engine/data/regions/<game>.json (CC BY-NC-SA 2.5, credited
// to Bulbapedia); the app only reads those files and never calls Bulbapedia. One location page = one location, one
// encounter table = one section, the real rates as weights and the level ranges as fixed levels; in a party-level
// campaign the levels become offsets from the section's median level.
import INDEX from '../engine/data/regions/index.json';
import { levellingOf } from './levelling';
import type { EncounterEntry, EncounterSection, TimeOfDay } from './encounters';

export interface RegionGame { game: string; label: string; region: string; gen: number; locations: number }
/** The games a region can be imported from (every built region file). */
export const REGION_GAMES: RegionGame[] = INDEX.games;

interface ImportEntry { speciesId: string; weight: number; levelMin: number; levelMax: number; conditions?: { time?: TimeOfDay[] }; timeWeights?: Partial<Record<TimeOfDay, number>> }
interface ImportSection { name: string; method?: string; entries: ImportEntry[] }
export interface RegionData { game: string; label: string; region: string; gen: number; locations: { name: string; sections: ImportSection[] }[] }

// Each region file is its own chunk, loaded only when the DM imports it
const FILES = import.meta.glob<{ default: RegionData }>('../engine/data/regions/*.json');
export async function loadRegionData(game: string): Promise<RegionData> {
  const load = FILES[`../engine/data/regions/${game}.json`];
  if (!load || game === 'index') throw new Error(`No region data for '${game}'`);
  return (await load()).default;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

/**
 * One imported table as a section. Fixed levels: the section spans every entry's range and an entry keeps its own
 * range when it differs. Party-level campaigns: the same, as offsets from the section's median level (the median of
 * the entries' middle levels), so the party level stands for the table's typical level.
 */
export function importedSection(s: ImportSection, id: string, relative: boolean): EncounterSection {
  const lo = Math.min(...s.entries.map(e => e.levelMin)), hi = Math.max(...s.entries.map(e => e.levelMax));
  const base = relative ? median(s.entries.map(e => Math.round((e.levelMin + e.levelMax) / 2))) : 0;
  const entries: EncounterEntry[] = s.entries.map(e => ({
    speciesId: e.speciesId,
    weight: e.weight,
    ...(e.levelMin !== lo || e.levelMax !== hi ? { levelMin: e.levelMin - base, levelMax: e.levelMax - base } : {}),
    ...(e.conditions ? { conditions: e.conditions } : {}),
    ...(e.timeWeights ? { timeWeights: e.timeWeights } : {}),
  }));
  return { id, name: s.name, habitats: [], ...(s.method ? { method: s.method } : {}), levels: { mode: relative ? 'relative' : 'fixed', min: lo - base, max: hi - base }, entries };
}

/** The region an import creates: its name and its locations with their sections, in the file's order. */
export function importedRegion(data: RegionData, campaign: Record<string, any> | null | undefined) {
  const relative = levellingOf(campaign).levelling_mode === 'party_level';
  return {
    name: `${data.region} (${data.label})`,
    locations: data.locations.map((l, i) => ({
      name: l.name, order: i,
      sections: l.sections.map((s, j) => importedSection(s, `s-${i}-${j}`, relative)),
    })),
  };
}
