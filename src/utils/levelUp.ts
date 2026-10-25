// The one level-up step (TARGET.md Decision 10: game XP, milestone levelling and Rare Candy all run the same flow).
// For now Rare Candy calls it; the XP and milestone systems will call it later. It recalculates HP for the new level,
// lists the level-up moves learned at levels in (old, new], and leaves the evolution check to the summary's Evolve
// button (utils/evolutionRules.ts reads the new level).
import type { PokemonInstance } from '../schema';
import { calcHp } from './pokemonUtils';

export interface LevelUpResult {
  updates: Partial<PokemonInstance>;
  /** Level-up moves for levels in (old, new], in order: offered to the trainer (empty slots get them). */
  newMoves: string[];
}

/**
 * `pokemon` at `toLevel` (1-100). Stats are derived from base stats, level and nature wherever they are shown, so only
 * max HP is stored; current HP keeps its share of max HP (the app's existing rule for a level change, EditPokemonModal).
 * New moves go into learned_moves and fill empty moveset slots; with four moves known they wait in the summary.
 */
export function levelUpTo(pokemon: PokemonInstance, toLevel: number, levelUpMoves: { level: number; name: string }[] = []): LevelUpResult | null {
  const from = Number(pokemon.level) || 1;
  const to = Math.min(100, Math.max(1, Math.floor(Number(toLevel))));
  if (!(to > from)) return null;
  const oldMax = Number(pokemon.max_hp) || 1;
  const max_hp = calcHp(pokemon.base_stats?.hp, to);
  const current_hp = pokemon.current_hp > 0 ? Math.max(1, Math.round(max_hp * (pokemon.current_hp / oldMax))) : 0;
  const known = new Set([...(pokemon.moveset || []), ...(pokemon.learned_moves || [])].filter(Boolean) as string[]);
  const newMoves = [...new Set(levelUpMoves.filter(m => m.level > from && m.level <= to).sort((a, b) => a.level - b.level).map(m => m.name))]
    .filter(m => !known.has(m));
  const updates: Partial<PokemonInstance> = { level: to, max_hp, current_hp };
  if (newMoves.length) {
    updates.learned_moves = [...(pokemon.learned_moves || []), ...newMoves];
    const moveset = [...(pokemon.moveset || [])];
    while (moveset.length < 4) moveset.push(null);
    for (const m of newMoves) {
      const free = moveset.findIndex(x => !x);
      if (free < 0) break;
      moveset[free] = m;
    }
    updates.moveset = moveset;
  }
  return { updates, newMoves };
}
