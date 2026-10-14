// Species data from Pokémon Showdown's data/pokedex.ts (generated into data/psPokedex.json by npm run build:ps-data):
// every species' weight, the battle-only forms special transformations move into, and the transformations themselves.
import PS_POKEDEX from './data/psPokedex.json';
import { toPsId } from './psMoves';

export interface PsForm {
  name: string;
  base: string;
  types: string[];
  base_stats: Record<string, number>;
  ability: string;
  weight: number;
}

const WEIGHTS = PS_POKEDEX.weights as Record<string, number>;
const FORMS = PS_POKEDEX.forms as Record<string, PsForm>;
const NFE = new Set(PS_POKEDEX.nfe as string[]);
const TAGS = PS_POKEDEX.tags as Record<string, string[]>;

/** PokéAPI form names whose PS id differs ('necrozma-dusk' is PS Necrozma-Dusk-Mane, 'ogerpon-wellspring-mask' Ogerpon-Wellspring). */
const ALIASES: Record<string, string> = {
  necrozmadusk: 'necrozmaduskmane',
  necrozmadawn: 'necrozmadawnwings',
  ogerponwellspringmask: 'ogerponwellspring',
  ogerponhearthflamemask: 'ogerponhearthflame',
  ogerponcornerstonemask: 'ogerponcornerstone',
};

/** The PS species id of a species name / id ('Charizard-Mega-X', 'charizard-mega-x' -> 'charizardmegax'); '' if PS has none. */
export function psSpeciesId(name: unknown): string {
  const raw = String(name ?? '').toLowerCase().trim();
  if (!raw || /^\d+$/.test(raw)) return '';
  const id = ALIASES[toPsId(raw)] || toPsId(raw);
  if (id in WEIGHTS) return id;
  // PokéAPI's default-form names carry a form word PS leaves off ('aegislash-shield', 'mimikyu-disguised')
  const parts = raw.split('-');
  for (let n = parts.length - 1; n > 0; n--) {
    const shorter = toPsId(parts.slice(0, n).join('-'));
    if (shorter in WEIGHTS) return shorter;
  }
  return '';
}

/** A combatant's PS species id, from its species id, else its species name. */
export const speciesIdOf = (c: any): string => psSpeciesId(c?.species_id) || psSpeciesId(c?.name);

/** PS species.nfe (it can still evolve; Eviolite) of `c`'s species before any in-battle form change (PS baseSpecies).
 *  A homebrew species says so itself (`nfe: true`). */
export const isNfe = (c: any): boolean => c?.nfe === true || NFE.has(speciesIdOf(c?.form_base?.species_id ? c.form_base : c));

/**
 * Whether `c`'s species has a tag: PS pokedex tags ('Ultra Beast' -> ultrabeast, mythical, restrictedlegendary,
 * sublegendary, paradox; any form of a tagged species), or the instance's own `tags` (homebrew).
 */
export function hasSpeciesTag(c: any, tag: string): boolean {
  const t = toPsId(tag);
  if (!t) return false;
  if ((c?.tags || []).some((x: unknown) => toPsId(x) === t)) return true;
  const id = speciesIdOf(c);
  return !!id && (TAGS[t] || []).some(s => s === id || s === baseSpeciesOf(id));
}

/** A battle-only form's PS data (Megas, Primals, Ultra Necrozma, Ogerpon / Terapagos forms). */
export const getPsForm = (id: unknown): PsForm | undefined => FORMS[ALIASES[toPsId(id)] || toPsId(id)];

/** The base species of a PS species id ('charizardmegax' -> 'charizard', 'ogerponwellspring' -> 'ogerpon'). */
export const baseSpeciesOf = (id: string): string => FORMS[id]?.base || id;

/**
 * A species' weight in kg (PS weightkg), by species name or id, or a numeric National Dex id for the base form.
 * undefined for homebrew species.
 */
export function speciesWeight(species: unknown): number | undefined {
  const raw = String(species ?? '').trim();
  if (/^\d+$/.test(raw)) return WEIGHTS[raw];
  const id = psSpeciesId(raw);
  return id ? WEIGHTS[id] : undefined;
}

/** PS ability name -> our ability id ('Tough Claws' -> 'tough-claws', 'Embody Aspect (Teal)' -> 'embody-aspect-teal'). */
export const abilityIdOf = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
