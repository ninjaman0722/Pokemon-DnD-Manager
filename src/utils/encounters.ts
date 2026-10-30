// Encounters (DOCS/encounters/DESIGN.md §3-4, TARGET Decision 24): regions → locations → sections, each section a
// table of species with weights. The app never rolls: it builds the table, shows each entry's % and d100 range, and
// the table rolls (PROJECT_STANDARDS §1). Storage (firebase/encounters.ts):
//   campaigns/{id}/regions/{regionId}                      { name, order }
//   campaigns/{id}/regions/{regionId}/locations/{locId}    { name, order, sections: EncounterSection[] }
// A location holds its sections inline (one read per location; a section of a few hundred entries is ~20 KB, far
// below Firestore's 1 MiB document limit). DM only in firestore.rules; players get a view in phase 7.
import LINES from '../engine/data/speciesLines.json';
import SPECIES from '../engine/data/pokeapiSpecies.json';
import { HABITATS, habitatsOf, type Habitat } from '../engine/habitats';
import { banOf } from './policy';
import { levellingOf } from './levelling';
import { isHomebrewId } from './slug';
import { inGroup, type RosterLine, type RosterSpecies } from './roster';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'very_rare' | 'legendary';
export const RARITIES: { id: Rarity; label: string }[] = [
  { id: 'common', label: 'Common' },
  { id: 'uncommon', label: 'Uncommon' },
  { id: 'rare', label: 'Rare' },
  { id: 'very_rare', label: 'Very rare' },
  { id: 'legendary', label: 'Legendary' },
];
/** Kendon's defaults (DESIGN.md §7 answer 2); the campaign's `encounter_rarity_weights` overrides each. */
export const DEFAULT_RARITY_WEIGHTS: Record<Rarity, number> = { common: 40, uncommon: 20, rare: 8, very_rare: 3, legendary: 1 };

export type LevelMode = 'relative' | 'fixed';
export interface SectionLevels { mode: LevelMode; min: number; max: number }
export interface EncounterEntry {
  speciesId: string;
  /** Overrides the rarity's weight */
  weight?: number;
  /** Overrides the species' campaign rarity for this section */
  rarity?: Rarity;
  /** Overrides the section's level range (offsets in relative mode, levels in fixed mode) */
  levelMin?: number;
  levelMax?: number;
  /** Legacy (before the pool held only what the DM adds): marked an entry added from outside the habitats */
  outside?: boolean;
  /** Optional: when this entry can appear (DESIGN.md §3). Unset or empty = any. */
  conditions?: EntryConditions;
  /** Optional: its weight per time of day (imported regions whose rates change with the time); `weight` otherwise */
  timeWeights?: Partial<Record<TimeOfDay, number>>;
}

/** Times of day (Gen IV+ morning/day/evening/night; DESIGN.md §3 conditions). */
export type TimeOfDay = 'morning' | 'day' | 'evening' | 'night';
export const TIMES_OF_DAY: { id: TimeOfDay; label: string }[] = [
  { id: 'morning', label: 'Morning' }, { id: 'day', label: 'Day' }, { id: 'evening', label: 'Evening' }, { id: 'night', label: 'Night' },
];
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export const SEASONS: { id: Season; label: string }[] = [
  { id: 'spring', label: 'Spring' }, { id: 'summer', label: 'Summer' }, { id: 'autumn', label: 'Autumn' }, { id: 'winter', label: 'Winter' },
];
/** An entry's conditions: each list is the values it appears in (weather = the app's weather ids, homebrew 'hb-…' too). */
export interface EntryConditions { time?: TimeOfDay[]; weather?: string[]; season?: Season[] }
/** The DM's current conditions (campaign `encounter_conditions`); an unset one hides nothing. */
export interface CurrentConditions { time?: TimeOfDay | ''; weather?: string; season?: Season | '' }
type CondKey = keyof EntryConditions;
const COND_KEYS: CondKey[] = ['time', 'weather', 'season'];

/** The campaign's remembered current conditions (only known keys, strings). */
export function currentConditionsOf(campaign: Campaign): CurrentConditions {
  const c = (campaign?.encounter_conditions || {}) as Record<string, unknown>;
  return Object.fromEntries(COND_KEYS.filter(k => typeof c[k] === 'string' && c[k]).map(k => [k, c[k]])) as CurrentConditions;
}

/** Does an entry fit the current conditions? Each condition the entry lists must include the current value, when one is set. */
export function entryFits(e: EncounterEntry, now: CurrentConditions): boolean {
  return COND_KEYS.every(k => {
    const want = e.conditions?.[k] as string[] | undefined;
    const cur = now[k];
    return !want?.length || !cur || want.includes(cur);
  });
}

/** An entry's conditions without empty lists (undefined when none are set), for saving. */
export function cleanConditions(c: EntryConditions | undefined): EntryConditions | undefined {
  const out = Object.fromEntries(COND_KEYS.filter(k => c?.[k]?.length).map(k => [k, c![k]])) as EntryConditions;
  return Object.keys(out).length ? out : undefined;
}

/** A short label for an entry's conditions ('Night · Rain'), or '' when it has none. */
export function conditionsLabel(c: EntryConditions | undefined, weatherLabel: (id: string) => string = id => id): string {
  const name = (list: { id: string; label: string }[], id: string) => list.find(x => x.id === id)?.label || id;
  return [
    (c?.time || []).map(t => name(TIMES_OF_DAY, t)).join('/'),
    (c?.weather || []).map(weatherLabel).join('/'),
    (c?.season || []).map(t => name(SEASONS, t)).join('/'),
  ].filter(Boolean).join(' · ');
}
export interface EncounterSection {
  id: string;
  name: string;
  /** The editor's habitat filter, remembered so reopening shows the same candidates (it never fills the pool) */
  habitats: Habitat[];
  method?: string;
  levels: SectionLevels;
  entries: EncounterEntry[];
}
export interface EncounterLocation { id: string; name: string; order: number; sections: EncounterSection[] }
export interface EncounterRegion { id: string; name: string; order: number }
/** Where an encounter happened, for the player area map (phase 7). */
export interface EncounterArea { regionId: string; regionName: string; locationId: string; locationName: string; order?: number }
/** What 'Start battle' hands Battle Setup (router state `wildOpponent`); `area` = the location it was rolled in. */
export interface WildPick { speciesId: string; level: number; shiny: boolean; area?: EncounterArea }

/** A player's area map doc (firebase/areaMap.ts): only the location names and what the party has seen or caught there. */
export interface AreaMapDoc { id: string; region_id?: string; region_name?: string; location_name?: string; order?: number; visited?: boolean; seen?: Record<string, boolean>; caught?: Record<string, boolean> }
/** 'Pokémon found here': seen or caught, caught first then by name order of the ids. */
export function foundHere(a: Pick<AreaMapDoc, 'seen' | 'caught'>): { speciesId: string; caught: boolean }[] {
  const ids = new Set([...Object.keys(a.seen || {}).filter(k => a.seen![k]), ...Object.keys(a.caught || {}).filter(k => a.caught![k])]);
  return [...ids].map(speciesId => ({ speciesId, caught: !!a.caught?.[speciesId] })).sort((x, y) => Number(y.caught) - Number(x.caught) || x.speciesId.localeCompare(y.speciesId));
}
/** Visited area docs grouped by region (regions and locations in order). */
export function areasByRegion(docs: AreaMapDoc[]): { region: string; locations: AreaMapDoc[] }[] {
  const groups = new Map<string, AreaMapDoc[]>();
  for (const d of docs.filter(x => x.visited)) groups.set(d.region_name || 'Unknown region', [...(groups.get(d.region_name || 'Unknown region') || []), d]);
  return [...groups].map(([region, locations]) => ({ region, locations: locations.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.location_name).localeCompare(String(b.location_name))) }));
}

type Campaign = Record<string, any> | null | undefined;
/** A homebrew species doc, as far as encounters read it. */
export interface EncounterCustomDoc { id: string; name?: string; sprite_url?: string; types?: string[]; catch_rate?: number; base_species_id?: string | null; habitats?: string[]; is_legendary?: boolean }

/** How a section is met (optional, a label for the DM). */
export const METHODS: { id: string; label: string }[] = [
  { id: 'walk', label: 'Walking (grass, cave floor)' }, { id: 'surf', label: 'Surfing' }, { id: 'fish', label: 'Fishing' },
  { id: 'headbutt', label: 'Headbutt' }, { id: 'rock-smash', label: 'Rock Smash' }, { id: 'overworld', label: 'Overworld' },
];

const num = (v: unknown, fallback: number) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

/** The campaign's weight per rarity tier (unset or invalid → the default; never negative). */
export function rarityWeightsOf(campaign: Campaign): Record<Rarity, number> {
  const stored = (campaign?.encounter_rarity_weights || {}) as Record<string, unknown>;
  return Object.fromEntries(RARITIES.map(({ id }) => [id, Math.max(0, num(stored[id], DEFAULT_RARITY_WEIGHTS[id]))])) as Record<Rarity, number>;
}

/** Any stored spelling of a rarity ('Common', 'Epic' from the Compendium drawer, 'very rare') → a Rarity, or undefined. */
export function normaliseRarity(v: unknown): Rarity | undefined {
  const s = String(v ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (s === 'epic') return 'very_rare';
  return RARITIES.some(r => r.id === s) ? (s as Rarity) : undefined;
}

/**
 * The rarity tier a catch rate implies, with thresholds between the games' usual rates: 255/190/120 (Caterpie, Pidgey,
 * Pikachu's 190) common; 90-60 (most middle stages) uncommon; 45-25 (starters, most final stages) rare; below 25
 * (Beldum 3) very rare. Legendary and mythical species are always 'legendary'.
 */
export function rarityFromCatchRate(rate: number | undefined, legendary = false): Rarity {
  if (legendary) return 'legendary';
  const r = num(rate, 45);
  if (r >= 120) return 'common';
  if (r >= 60) return 'uncommon';
  if (r >= 25) return 'rare';
  return 'very_rare';
}

type LineRow = [number, number, number, number, string[], number?];
const LINE_ROWS = LINES.species as unknown as Record<string, LineRow>;
const BATTLE_FORMS = new Set(LINES.battleForms as string[]);
const ROWS = SPECIES.pokemon as unknown as [string, number, number, string[]][];
const DEX_OF = new Map(ROWS.map(([slug, , dex]) => [slug, dex]));

/** An official species' catch rate and legendary/mythical flag (a form uses its species'). */
export function officialCatchInfo(speciesId: string): { catchRate?: number; legendary: boolean } {
  const row = LINE_ROWS[String(DEX_OF.get(speciesId) ?? '')];
  return row ? { catchRate: row[5], legendary: !!(row[3] & 3) } : { legendary: false };
}

const customOf = (id: string, docs: EncounterCustomDoc[]) => docs.find(d => d.id === id);

/** The species' campaign rarity: `spawnRarities` first, else derived from catch rate + legendary status. */
export function defaultRarityOf(speciesId: string, campaign: Campaign, customDocs: EncounterCustomDoc[] = []): Rarity {
  const set = normaliseRarity(campaign?.spawnRarities?.[speciesId]);
  if (set) return set;
  if (isHomebrewId(speciesId)) {
    const doc = customOf(speciesId, customDocs);
    const base = doc?.base_species_id ? officialCatchInfo(doc.base_species_id) : { legendary: false } as { catchRate?: number; legendary: boolean };
    return rarityFromCatchRate(doc?.catch_rate ?? base.catchRate, !!doc?.is_legendary || base.legendary);
  }
  const info = officialCatchInfo(speciesId);
  return rarityFromCatchRate(info.catchRate, info.legendary);
}

// Old names the Compendium drawer stored in biomeOverrides before the Bulbapedia habitat list (phase 2)
const LEGACY_BIOMES: Record<string, Habitat[]> = { water: ['Lake/River', 'Ocean'], urban: ['Town/Urban'], snow: ['Polar/Snow'] };
// A homebrew species' habitats until the DM sets them: a guess from its types (DESIGN.md §2 point 5)
const TYPE_GUESS: Record<string, Habitat[]> = {
  grass: ['Grassland', 'Forest'], bug: ['Forest', 'Grassland'], water: ['Lake/River', 'Ocean'], fire: ['Volcano', 'Mountain'],
  rock: ['Mountain', 'Cave'], ground: ['Desert', 'Cave'], ice: ['Polar/Snow'], flying: ['Sky', 'Grassland'],
  poison: ['Swamp'], ghost: ['Ruins'], electric: ['Town/Urban'], steel: ['Cave', 'Town/Urban'], dragon: ['Mountain'],
  psychic: ['Ruins'], fairy: ['Forest'], dark: ['Forest', 'Cave'], fighting: ['Mountain'], normal: ['Grassland', 'Town/Urban'],
};

/** Stored habitat names (any case, legacy biome names) → Habitats. */
export function normaliseHabitats(list: unknown): Habitat[] {
  const out = new Set<Habitat>();
  for (const v of Array.isArray(list) ? list : []) {
    const s = String(v ?? '').trim().toLowerCase();
    const known = HABITATS.find(h => h.toLowerCase() === s);
    if (known) out.add(known);
    else (LEGACY_BIOMES[s] || []).forEach(h => out.add(h));
  }
  return [...out];
}

/** A species' habitats in this campaign: the DM's `biomeOverrides`, else Bulbapedia's (homebrew: its own, its base's, or a type guess). */
export function campaignHabitatsOf(speciesId: string, campaign: Campaign, customDocs: EncounterCustomDoc[] = []): Habitat[] {
  const override = campaign?.biomeOverrides?.[speciesId];
  if (Array.isArray(override) && override.length) return normaliseHabitats(override);
  if (!isHomebrewId(speciesId)) return habitatsOf(speciesId);
  const doc = customOf(speciesId, customDocs);
  if (doc?.habitats?.length) return normaliseHabitats(doc.habitats);
  if (doc?.base_species_id) { const h = habitatsOf(doc.base_species_id); if (h.length) return h; }
  return [...new Set((doc?.types || []).flatMap(t => TYPE_GUESS[String(t).toLowerCase()] || []))];
}

const POKEMON_NUMBER = new Map(ROWS.map(([slug, pid]) => [slug, pid]));
/** The classic front sprite of a species (PokéAPI front_default by pokemon number; homebrew: its own or its base's). */
export function spriteUrlOf(speciesId: string, customDocs: (EncounterCustomDoc & { sprite_url?: string })[] = []): string | undefined {
  const doc = isHomebrewId(speciesId) ? customDocs.find(d => d.id === speciesId) : undefined;
  if (doc?.sprite_url) return doc.sprite_url;
  const pid = POKEMON_NUMBER.get(doc?.base_species_id || speciesId);
  return pid ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${pid}.png` : undefined;
}

/** Every species a wild encounter can be: official species and forms (no Megas or other battle-only forms) plus homebrew. */
export function wildCandidateIds(customDocs: EncounterCustomDoc[] = []): string[] {
  return [...ROWS.map(([slug]) => slug).filter(id => !BATTLE_FORMS.has(id)), ...customDocs.map(d => d.id)];
}

/** What a section stores: its entries without unset fields (Firestore refuses undefined). */
export function savedEntries(entries: EncounterEntry[]): EncounterEntry[] {
  return entries.map(e => JSON.parse(JSON.stringify({ ...e, conditions: cleanConditions(e.conditions) })));
}

/**
 * The section editor's 'Find Pokémon' filters (DESIGN.md §3 "Building a section"). They only narrow the candidate
 * list; nothing is in a section's pool until the DM adds it. Every set filter must match; an empty one is ignored.
 */
export interface CandidateFilter {
  habitats?: Habitat[];
  gen?: number;
  dex?: string;
  type?: string;
  rarity?: Rarity;
  query?: string;
  /** Include Wild-banned species (DM only) */
  showHidden?: boolean;
}

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

/**
 * The species the filters show, in roster order (by evolution line), leaving out battle-only forms and `exclude`
 * (what's already in the pool). Generation, regional Pokédex and type come from the roster's data (utils/roster.ts
 * over speciesLines.json); habitats from campaignHabitatsOf (biomeOverrides first).
 */
export function findCandidates(lines: RosterLine[], f: CandidateFilter, campaign: Campaign, customDocs: EncounterCustomDoc[] = [], exclude: Set<string> = new Set()): RosterSpecies[] {
  const want = new Set(f.habitats || []);
  const q = fold(f.query || '');
  return lines.flatMap(l => l.species).filter(s =>
    !s.battleForm && !exclude.has(s.id)
    && (f.showHidden || !banOf(campaign?.blacklist, 'pokemon', s.id).wildBlocked)
    && (!f.gen || inGroup(s, { kind: 'gen', gen: f.gen }))
    && (!f.dex || inGroup(s, { kind: 'dex', dex: f.dex }))
    && (!f.type || inGroup(s, { kind: 'type', type: f.type }))
    && (!q || fold(s.label).includes(q) || fold(s.id).includes(q))
    && (!f.rarity || defaultRarityOf(s.id, campaign, customDocs) === f.rarity)
    && (!want.size || campaignHabitatsOf(s.id, campaign, customDocs).some(h => want.has(h))));
}

/** An entry's weight: its weight for the current time of day (timeWeights), else its own, else its rarity's (the entry's override, else the species' campaign rarity). */
export function entryWeight(e: EncounterEntry, campaign: Campaign, customDocs: EncounterCustomDoc[] = [], now: CurrentConditions = {}): number {
  const timed = now.time ? e.timeWeights?.[now.time] : undefined;
  if (timed !== undefined && Number.isFinite(Number(timed))) return Math.max(0, Number(timed));
  if (e.weight !== undefined && e.weight !== null && Number.isFinite(Number(e.weight))) return Math.max(0, Number(e.weight));
  return rarityWeightsOf(campaign)[normaliseRarity(e.rarity) || defaultRarityOf(e.speciesId, campaign, customDocs)];
}

export interface TableRow { entry: EncounterEntry; weight: number; percent: number; from: number; to: number; /** The exact share in % (not rounded to d100 faces) */ exact: number }

/**
 * The % table: each entry's share of 100 d100 faces (largest remainder, so the percentages are whole numbers that sum
 * to exactly 100), then consecutive ranges (01-40, 41-60, ...). An entry whose share rounds to 0 still gets one face,
 * taken from the largest row, so everything listed can come up. Weight-0 entries are left out. Over 100 entries, the
 * smallest beyond 100 get percent 0 and no range (from = to = 0).
 */
export function encounterTable(entries: EncounterEntry[], campaign: Campaign, customDocs: EncounterCustomDoc[] = [], now: CurrentConditions = {}): TableRow[] {
  const weighted = entries.map(entry => ({ entry, weight: entryWeight(entry, campaign, customDocs, now) })).filter(r => r.weight > 0);
  const total = weighted.reduce((s, r) => s + r.weight, 0);
  if (!total) return [];
  const exact = weighted.map(r => (r.weight / total) * 100);
  const faces = exact.map(Math.floor);
  let left = 100 - faces.reduce((s, f) => s + f, 0);
  const byRemainder = exact.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; left > 0 && k < byRemainder.length; k++, left--) faces[byRemainder[k][1]]++;
  // every listed entry gets at least one face while there are faces to give
  const order = exact.map((x, i) => [x, i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(([, i]) => i);
  for (const i of [...order].reverse()) {
    if (faces[i] > 0) continue;
    const donor = order.reduce((best, j) => (faces[j] > faces[best] ? j : best), order[0]);
    if (faces[donor] <= 1) break;
    faces[donor]--; faces[i]++;
  }
  let next = 1;
  return weighted.map((r, i) => {
    const row = { ...r, percent: faces[i], exact: exact[i], from: faces[i] ? next : 0, to: faces[i] ? next + faces[i] - 1 : 0 };
    next += faces[i];
    return row;
  });
}

/** A d100 face as the table reads it: 01-99, and 100 as '00'. */
/** A share for display: whole numbers as they are, small ones to one decimal ('0.4%'), never a misleading '0%'. */
export const shareLabel = (pct: number) => (pct <= 0 ? '0%' : pct >= 10 || Number.isInteger(pct) ? `${Math.round(pct)}%` : pct < 0.1 ? '<0.1%' : `${Math.round(pct * 10) / 10}%`);

export const d100Label = (n: number) => (n === 100 ? '00' : String(n).padStart(2, '0'));
export const rangeLabel = (r: Pick<TableRow, 'from' | 'to'>) =>
  !r.from ? '–' : r.from === r.to ? d100Label(r.from) : `${d100Label(r.from)}–${d100Label(r.to)}`;
/** The row a rolled d100 lands on (1-100; 0 and '00' count as 100). */
export const rowForRoll = (rows: TableRow[], roll: number) => {
  const n = Number(roll) === 0 ? 100 : Number(roll);
  return rows.find(r => r.from && n >= r.from && n <= r.to);
};

/** A new section's levels: relative (party level −5..−2) in party-level mode, otherwise fixed 3–6 (DESIGN.md §3). */
export function defaultSectionLevels(campaign: Campaign): SectionLevels {
  return levellingOf(campaign).levelling_mode === 'party_level' ? { mode: 'relative', min: -5, max: -2 } : { mode: 'fixed', min: 3, max: 6 };
}

const clampLevel = (n: number) => Math.min(100, Math.max(1, Math.round(n)));

/**
 * The levels an encounter suggests for this entry: relative = the party level plus the offsets, fixed = the range;
 * an entry's own range wins over the section's. Clamped to 1-100, min ≤ max.
 */
export function suggestedLevels(section: Pick<EncounterSection, 'levels'>, entry: EncounterEntry | undefined, campaign: Campaign): { min: number; max: number } {
  const lv = section.levels || defaultSectionLevels(campaign);
  const lo = num(entry?.levelMin ?? lv.min, 0), hi = num(entry?.levelMax ?? lv.max, lo);
  const base = lv.mode === 'relative' ? levellingOf(campaign).party_level : 0;
  const a = clampLevel(base + Math.min(lo, hi)), b = clampLevel(base + Math.max(lo, hi));
  return { min: a, max: b };
}

/** What a location's delete confirm says it contains. */
export function locationSummary(loc: Pick<EncounterLocation, 'sections'>): string {
  const sections = loc.sections?.length || 0;
  const entries = (loc.sections || []).reduce((s, x) => s + (x.entries?.length || 0), 0);
  return `${sections} section${sections === 1 ? '' : 's'} and ${entries} Pokémon entr${entries === 1 ? 'y' : 'ies'}`;
}

/** Move an item one place up (-1) or down (+1) in a list; out of range = unchanged. */
export function moveInList<T>(list: T[], index: number, dir: -1 | 1): T[] {
  const j = index + dir;
  if (index < 0 || j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[index], next[j]] = [next[j], next[index]];
  return next;
}

/** A new section with the campaign's default levels. */
export function newSection(id: string, name: string, campaign: Campaign): EncounterSection {
  return { id, name, habitats: [], levels: defaultSectionLevels(campaign), entries: [] };
}

/** Start battle marks the species discovered for the party, as battles do (utils/discovery.ts): each player trainer. */
export function encounterDiscoveryWrites(trainers: { id: string; user_id?: string; discovered?: Record<string, boolean> }[], speciesId: string) {
  return trainers.filter(t => t.user_id && !t.discovered?.[speciesId]).map(t => ({ id: t.id, update: { [`discovered.${speciesId}`]: true as const } }));
}
