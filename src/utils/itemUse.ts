// The checks a bag item needs before it is used or given (OUTSIDE.md 3.2, 3.7): a TM's move must be in the Pokémon's
// machine learnset, and campaign bans stop using or equipping a banned item and learning a banned move.
import type { PokemonInstance } from '../schema';
import type { ItemUseGuards } from './pokemonUtils';
import { fetchPokemonLearnset } from './pokeApi/pokemon';
import { banOf, type BanKind } from './policy';
import { fetchEvolutionOptions } from './pokeApi/evolution';
import { evolvesWithItem } from './evolutionRules';
import { EXP_CANDY } from './experience';
import { fetchExperienceData } from './pokeApi/experience';

const isMachine = (item: any) => ['tm', 'tr', 'hm', 'machines'].includes(String(item?.category || ''));

/** The guards for using `item` on `pokemon`: the TM learnset (loaded only for a TM) and the campaign's team bans. */
export async function itemUseGuards(pokemon: PokemonInstance, item: any, blacklist: unknown, campaignId?: string): Promise<ItemUseGuards> {
  const isBanned = (kind: BanKind, id: string) => banOf(blacklist, kind, id).teamBlocked;
  if (item?.id === 'rare-candy') {
    const learnset = await fetchPokemonLearnset(pokemon.species_id, campaignId);
    return { isBanned, levelUpMoves: learnset?.levelUp || [] };
  }
  if (Object.hasOwn(EXP_CANDY, String(item?.id))) {
    const [learnset, growth] = await Promise.all([
      fetchPokemonLearnset(pokemon.species_id, campaignId),
      pokemon.growth_rate ? Promise.resolve({ growth_rate: pokemon.growth_rate }) : fetchExperienceData(pokemon.species_id),
    ]);
    return { isBanned, levelUpMoves: learnset?.levelUp || [], growthRate: growth.growth_rate };
  }
  if (item?.category === 'evolution' || item?.evolution_item === true) {
    // A stone that can't evolve this Pokémon has no effect (and is kept); one that can is used from the Evolve wizard
    const options = await fetchEvolutionOptions(pokemon.species_id, campaignId).catch(() => null);
    return options ? { isBanned, evolvesWith: (id: string) => evolvesWithItem(options, id) } : { isBanned };
  }
  if (!isMachine(item)) return { isBanned };
  const learnset = await fetchPokemonLearnset(pokemon.species_id, campaignId);
  // A learnset that failed to load (empty everywhere) can't refuse anything
  if (!learnset || !(learnset.machine.length || learnset.levelUp.length)) return { isBanned };
  const machine = new Set(learnset.machine);
  return { isBanned, canLearn: (move: string) => machine.has(move) };
}

/** Why an item can't be given to hold, or null: a banned item can't be equipped (TARGET.md Decision 4). */
export const giveItemBlocked = (itemKey: string, blacklist: unknown): string | null =>
  banOf(blacklist, 'items', itemKey).teamBlocked ? `${itemKey.replace(/-/g, ' ')} is banned in this campaign.` : null;
