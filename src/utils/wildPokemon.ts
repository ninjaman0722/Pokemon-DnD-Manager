// A new wild Pokémon, built the way Battle Setup's 'Add wild opponent' builds one (AddPokemonModal's Random choices):
// PokéAPI data at the level, a random nature, a random non-hidden ability, gender by the species' gender rate, and the
// game's wild moveset. Creation-time randomness is allowed (PROJECT_STANDARDS §1); shininess is the DM's tick.
import type { PokemonInstance } from '../schema';
import { fetchPokemonData, fetchNatures } from './pokeApi/pokemon';
import { wildMoveset } from './levelUp';

const pickOne = <T,>(list: T[]): T | undefined => list[Math.floor(Math.random() * list.length)];

export const rollNature = (natures: string[]) => pickOne(natures) || 'Hardy';

export function rollAbility(available: { name: string; is_hidden?: boolean }[] = []): string {
  const chosen = pickOne(available.filter(a => !a.is_hidden));
  return chosen ? chosen.name : (available[0]?.name || '');
}

/** gender_rate is PokéAPI's eighths female (-1 genderless). */
export function rollGender(genderRate: number | undefined): 'Male' | 'Female' | 'Genderless' {
  if (genderRate === -1) return 'Genderless';
  const femaleChance = genderRate !== undefined ? (genderRate / 8) * 100 : 50;
  return Math.random() * 100 < femaleChance ? 'Female' : 'Male';
}

export async function createWildPokemon(speciesId: string, level: number, campaignId: string, shiny = false): Promise<PokemonInstance> {
  const data: any = await fetchPokemonData(speciesId, level, campaignId);
  const natures = await fetchNatures();
  const meta = data._meta || {};
  const moves = meta.level_up_moves ? wildMoveset(meta.level_up_moves, data.level ?? level) : [];
  return {
    ...data,
    nature: rollNature(natures),
    ability_id: rollAbility(data.available_abilities),
    gender: rollGender(meta.gender_rate),
    is_shiny: shiny,
    moveset: [0, 1, 2, 3].map(i => moves[i] || null),
    owner_id: 'wild',
  } as PokemonInstance;
}
