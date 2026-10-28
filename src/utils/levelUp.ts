// The one level-up step (TARGET.md Decision 10: game XP, milestone, party level sync and Rare Candy all run it).
// levelUpTo recalculates HP for the new level and lists the level-up moves learned at levels in (old, new].
// levelUpWrite is what every level gain stores: the level, HP and friendship at once, and the moves waiting in
// `pending_level_up` for the one level-up dialog (organisms/modals/LevelUpDialog), where each is learned or skipped
// (resolveLevelUp) and a level-up evolution is offered (utils/evolutionRules.ts levelUpEvolutionReady).
import type { PokemonInstance } from '../schema';
import { calcHp, calculateAllStats, statNatureOf } from './pokemonUtils';
import { friendshipAfter, type FriendshipEvent } from './friendship';
import { experienceForLevel } from './experience';

export interface LevelUpResult {
  updates: Partial<PokemonInstance>;
  /** Level-up moves for levels in (old, new], in order: offered to the trainer (empty slots get them). */
  newMoves: string[];
}

/**
 * Current HP after max HP changes (a level-up or an evolution): it rises (or falls) by the same amount as max HP, so
 * the damage taken is kept. Bulbapedia "Rare Candy": a fainted Pokémon levelled up has "its remaining HP ... equal to
 * the amount its maximum HP increased", so a fainted one gets the gain (a fainted Shedinja gains none and stays
 * fainted, as in Gen VI+). PS sim/pokemon.ts (max HP change): `Math.max(1, newMaxHP - (this.maxhp - this.hp))` for a
 * Pokémon that hasn't fainted.
 */
export function hpAfterMaxChange(current: number, oldMax: number, newMax: number): number {
  const cur = Math.max(0, Number(current) || 0);
  const gained = Number(newMax) - (Number(oldMax) || 0);
  if (!(cur > 0)) return Math.max(0, Math.min(newMax, gained));
  return Math.max(1, Math.min(newMax, cur + gained));
}

/**
 * The moves a Pokémon is offered (level-up, evolution): the ones it doesn't know yet go into learned_moves and fill
 * empty moveset slots in order; with four moves known they wait in the summary's Moves tab.
 */
export function offerMoves(pokemon: Pick<PokemonInstance, 'moveset' | 'learned_moves'>, moves: string[]): { updates: Partial<PokemonInstance>; newMoves: string[] } {
  const known = new Set([...(pokemon.moveset || []), ...(pokemon.learned_moves || [])].filter(Boolean) as string[]);
  const newMoves = [...new Set(moves)].filter(m => m && !known.has(m));
  const updates: Partial<PokemonInstance> = {};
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

/**
 * `pokemon` at `toLevel` (1-100). Stats are derived from base stats, level and nature wherever they are shown, so only
 * max HP is stored; current HP rises by the max HP gained (hpAfterMaxChange). New moves are offered (offerMoves).
 * Friendship rises for each level gained (utils/friendship.ts, Gen 9 "Level up"). Rare Candy passes 'vitamin' instead:
 * it counts as a vitamin, once (Bulbapedia "Friendship": the vitamins are "... PP Max, and Rare Candy"; the BDSP
 * table's level-up row says "excluding Rare Candy").
 */
export function levelUpTo(pokemon: PokemonInstance, toLevel: number, levelUpMoves: { level: number; name: string }[] = [],
  opts: { friendship?: FriendshipEvent } = {}): LevelUpResult | null {
  const from = Number(pokemon.level) || 1;
  const to = Math.min(100, Math.max(1, Math.floor(Number(toLevel))));
  if (!(to > from)) return null;
  const oldMax = Number(pokemon.max_hp) || calcHp(pokemon.base_stats?.hp, from);
  const max_hp = calcHp(pokemon.base_stats?.hp, to);
  const current_hp = hpAfterMaxChange(pokemon.current_hp, oldMax, max_hp);
  const offered = offerMoves(pokemon, levelUpMoves.filter(m => m.level > from && m.level <= to).sort((a, b) => a.level - b.level).map(m => m.name));
  let friendship = pokemon.friendship;
  if (opts.friendship) friendship = friendshipAfter(friendship, opts.friendship);
  else for (let l = from; l < to; l++) friendship = friendshipAfter(friendship, 'level-up');
  return { updates: { level: to, max_hp, current_hp, friendship, ...offered.updates }, newMoves: offered.newMoves };
}

/**
 * A wild Pokémon's moves: the last four distinct level-up moves at or below its level, in one game's learnset.
 * Bulbapedia "Wild Pokémon": "a wild Pokémon's moveset will generally consist of the most recent four moves its
 * species would know by leveling-up" (OUTSIDE.md 9.2).
 */
export function wildMoveset(levelUpMoves: { level: number; name: string }[] = [], level: number): string[] {
  const known: string[] = [];
  for (const m of [...levelUpMoves].filter(m => Number(m.level) <= Number(level)).sort((a, b) => a.level - b.level)) {
    const at = known.indexOf(m.name);
    if (at >= 0) known.splice(at, 1);
    known.push(m.name);
  }
  return known.slice(-4);
}

/**
 * The level-up moves an evolved species learns on evolving at `level`. Bulbapedia "Evolution": "When a Pokémon evolves,
 * it immediately attempts to learn all moves that the evolved form can learn at its current level. Additionally,
 * starting in Generation VII, some Pokémon have Evolution moves ... regardless of level". PokéAPI lists Evolution moves
 * as level-up moves at level 0 (charizard: air-slash, level 0, scarlet-violet). Evolution moves come first.
 */
export function movesOnEvolving(levelUpMoves: { level: number; name: string }[] = [], level: number): string[] {
  const at = (n: number) => levelUpMoves.filter(m => Number(m.level) === n).map(m => m.name);
  return [...new Set([...at(0), ...(Number(level) > 0 ? at(Number(level)) : [])])];
}

/** A level gain waiting for the level-up dialog: the levels passed and the level-up moves offered for them. */
export interface PendingLevelUp { from: number; to: number; moves: string[] }

/**
 * What a level gain writes: levelUpTo's level, max HP, current HP and friendship (plus `extra`, e.g. experience), and
 * the moves offered, kept in `pending_level_up` for the level-up dialog instead of being placed. A gain before the
 * last one was resolved merges into it (one dialog lists the moves of every level passed).
 */
export function levelUpWrite(pokemon: PokemonInstance, toLevel: number, levelUpMoves: { level: number; name: string }[] = [],
  opts: { friendship?: FriendshipEvent } = {}): Partial<PokemonInstance> | null {
  const up = levelUpTo(pokemon, toLevel, levelUpMoves, opts);
  if (!up) return null;
  const prev = pokemon.pending_level_up;
  const { moveset: _m, learned_moves: _l, ...rest } = up.updates;
  const pending: PendingLevelUp = {
    from: Number(prev?.from) || Number(pokemon.level) || 1,
    to: Number(up.updates.level),
    moves: [...new Set([...(prev?.moves || []), ...up.newMoves])],
  };
  // A Pokémon that tracks experience (XP mode) has at least the new level's minimum, so its XP bar and level agree
  const experience = pokemon.experience != null ? { experience: Math.max(Number(pokemon.experience) || 0, experienceForLevel(pokemon.growth_rate, pending.to)) } : {};
  return { ...rest, ...experience, pending_level_up: pending };
}

/**
 * The DM's plain Level number (Edit Pokémon). Raising goes through levelUpWrite like every level gain (LEVELLING.md):
 * HP, friendship per level, and the moves of every level passed wait for the level-up dialog. Lowering only
 * recalculates: max HP for the level, current HP by the max HP change, tracked experience into the level's range; no
 * move is offered or taken away, and a pending gain above the new level is dropped. Null = the level didn't change.
 */
export function levelEditWrite(pokemon: PokemonInstance, toLevel: number, levelUpMoves: { level: number; name: string }[] = []): Partial<PokemonInstance> | null {
  const from = Number(pokemon.level) || 1;
  const to = Math.min(100, Math.max(1, Math.floor(Number(toLevel) || from)));
  if (to === from) return null;
  if (to > from) return levelUpWrite(pokemon, to, levelUpMoves);
  const oldMax = Number(pokemon.max_hp) || calcHp(pokemon.base_stats?.hp, from);
  const max_hp = calcHp(pokemon.base_stats?.hp, to);
  const out: Partial<PokemonInstance> = { level: to, max_hp, current_hp: hpAfterMaxChange(pokemon.current_hp, oldMax, max_hp) };
  if (pokemon.experience != null) {
    const xp = Number(pokemon.experience) || 0;
    out.experience = Math.min(Math.max(xp, experienceForLevel(pokemon.growth_rate, to)), experienceForLevel(pokemon.growth_rate, to + 1) - 1);
  }
  if (pokemon.pending_level_up && Number(pokemon.pending_level_up.to) > to) out.pending_level_up = null;
  return out;
}

/** A pending move's choice: skip it, learn it into a free slot ('learn'), or learn it in place of a known move (its id). */
export type MoveChoice = 'skip' | 'learn' | string;

/** The moveset after the choices for the first `upTo` pending moves (the dialog's working moveset; max four). */
export function movesetAfterChoices(moveset: (string | null)[] = [], pending: string[] = [], choices: Record<string, MoveChoice> = {}, upTo = pending.length): string[] {
  const set = moveset.filter((m): m is string => !!m);
  for (const move of pending.slice(0, upTo)) {
    const c = choices[move] ?? 'skip';
    if (c === 'learn' && set.length < 4) set.push(move);
    else if (c !== 'skip' && c !== 'learn' && set.includes(c)) set[set.indexOf(c)] = move;
  }
  return set;
}

/**
 * The dialog's answer: learned moves go into the moveset (a free slot, or in place of the move the trainer forgot;
 * four at most, as in the games: Bulbapedia "Move" > "a Pokémon can only know up to four moves at once"), skipped ones
 * are not learned. learned_moves keeps every move learned (the summary's swap list), and the pending entry is cleared.
 */
export function resolveLevelUp(pokemon: Pick<PokemonInstance, 'moveset' | 'learned_moves' | 'pending_level_up'>, choices: Record<string, MoveChoice> = {}): Partial<PokemonInstance> {
  const pending = pokemon.pending_level_up?.moves || [];
  const moveset = movesetAfterChoices(pokemon.moveset || [], pending, choices);
  const learned = pending.filter(m => moveset.includes(m));
  return {
    moveset,
    learned_moves: [...new Set([...(pokemon.learned_moves || []), ...moveset, ...learned])],
    pending_level_up: null,
  };
}

/** The six stats at a level (the dialog's before / after; same formula as everywhere: calculateAllStats). */
export const statsAtLevel = (pokemon: Pick<PokemonInstance, 'base_stats' | 'nature' | 'stat_nature'>, level: number) =>
  calculateAllStats(pokemon.base_stats, level, statNatureOf(pokemon));
