// Official species ids from PokéAPI (data/pokeapiSpecies.json, written by scripts/build-pokeapi-species.mjs).
// A species id is the PokéAPI `pokemon` slug ('charizard', 'charizard-mega-x', 'raichu-alola'); a form is a species
// row whose base_species_id is its species' default variety (TARGET.md §1). The National Dex number is a label only.
import DATA from './data/pokeapiSpecies.json';

type Row = [slug: string, pokemonId: number, dex: number, types: string[]];
const ROWS = DATA.pokemon as Row[];
const BY_NUMBER = new Map<number, string>();
const BY_SLUG = new Map<string, { pokemonId: number; dex: number; types: string[] }>();
const FORMS = new Map<string, string[]>();
for (const [slug, pokemonId, dex, types] of ROWS) {
  BY_NUMBER.set(pokemonId, slug);
  BY_SLUG.set(slug, { pokemonId, dex, types });
}
for (const [slug, pokemonId, dex] of ROWS) {
  if (pokemonId === dex) continue;
  const base = BY_NUMBER.get(dex)!;
  FORMS.set(base, [...(FORMS.get(base) || []), slug]);
}

const key = (id: unknown) => String(id ?? '').toLowerCase().trim().replace(/[\s_]+/g, '-').replace(/[.'’:]/g, '');

/** The species id of a PokéAPI pokemon number: a National Dex number ('26' -> 'raichu') or a form's number ('10100' -> 'raichu-alola'). */
export const speciesIdOfNumber = (n: unknown): string | undefined => BY_NUMBER.get(Number(n));

/**
 * The official species id a name stands for: the id itself ('Raichu-Alola' -> 'raichu-alola'), or a species name
 * whose default variety carries a form word ('lycanroc' -> 'lycanroc-midday'). undefined when it is not official.
 */
export function officialSpeciesId(name: unknown): string | undefined {
  const k = key(name);
  if (!k) return undefined;
  if (BY_SLUG.has(k)) return k;
  for (const [slug, row] of BY_SLUG) if (row.pokemonId === row.dex && slug.startsWith(`${k}-`)) return slug;
  return undefined;
}

/** Whether `id` is an official species id. */
export const isOfficialSpecies = (id: unknown): boolean => BY_SLUG.has(key(id));

/** The PokéAPI /pokemon/ slug to fetch for a species id or name: a species whose default variety PokéAPI renamed
 *  ('pyroar' -> 'pyroar-male', Oct 2026) resolves through the snapshot; anything else (homebrew, numbers) as given. */
export const pokemonSlug = (name: string): string => (isOfficialSpecies(name) ? name : officialSpeciesId(name) ?? name);

/** The National Dex number of an official species id ('raichu-alola' -> 26); undefined for homebrew. */
export const dexNumberOf = (id: unknown): number | undefined => BY_SLUG.get(key(id))?.dex;

/** PokéAPI's pokemon number of an official species id ('raichu-alola' -> 10100): its sprite file. */
export const pokemonIdOf = (id: unknown): number | undefined => BY_SLUG.get(key(id))?.pokemonId;

/** PokéAPI's types of an official species id. */
export const officialTypesOf = (id: unknown): string[] => BY_SLUG.get(key(id))?.types || [];

/** The base species of an official form ('raichu-alola' -> 'raichu'); undefined for a base species or homebrew. */
export function officialBaseOf(id: unknown): string | undefined {
  const row = BY_SLUG.get(key(id));
  return row && row.pokemonId !== row.dex ? BY_NUMBER.get(row.dex) : undefined;
}

/**
 * The base species of a Pokémon or species row: its own `base_species_id` (a homebrew form names its base), else
 * PokéAPI's ('raichu-alola' -> 'raichu'). undefined for a base species.
 */
export const baseSpeciesIdOf = (c: { species_id?: unknown; base_species_id?: unknown } | null | undefined): string | undefined =>
  (typeof c?.base_species_id === 'string' && c.base_species_id) || officialBaseOf(c?.species_id);

/** The official forms of a base species ('raichu' -> ['raichu-alola']). */
export const officialFormsOf = (baseId: unknown): string[] => FORMS.get(key(baseId)) || [];

/** What PokéAPI's /pokemon-species endpoint takes for a species id: its dex number (forms share their base's). */
export const pokeApiSpeciesKey = (id: unknown): string => String(dexNumberOf(id) ?? key(id));
