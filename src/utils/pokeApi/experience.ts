// PokéAPI data for game XP (utils/experience.ts holds the formula and the growth curves)
import { fetchCached } from './cache';
import { pokeApiSpeciesKey } from '../../engine/officialSpecies';
import { DEFAULT_RATE, GROWTH_RATES } from '../experience';

/** A species' growth rate and base experience (PokéAPI pokemon-species.growth_rate, pokemon.base_experience). */
export async function fetchExperienceData(speciesId: string): Promise<{ growth_rate: string; base_experience: number }> {
  const [species, pokemon] = await Promise.all([
    fetchCached(`https://pokeapi.co/api/v2/pokemon-species/${pokeApiSpeciesKey(speciesId)}`).catch(() => null),
    fetchCached(`https://pokeapi.co/api/v2/pokemon/${speciesId}`).catch(() => null),
  ]);
  return {
    growth_rate: species?.growth_rate?.name && species.growth_rate.name in GROWTH_RATES ? species.growth_rate.name : DEFAULT_RATE,
    base_experience: Number(pokemon?.base_experience) || 0,
  };
}
