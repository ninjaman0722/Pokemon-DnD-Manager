// Levelling: the per-campaign mode (DOCS/homebrew/TARGET.md Decisions 10 and 20, DOCS/homebrew/LEVELLING.md).
// Stored as flat fields on the campaign doc, like the Bag & money settings (utils/bagMoney.ts). Every mode ends in the
// shared level-up step (utils/levelUp.ts levelUpTo) and the one level-up dialog (organisms/modals/LevelUpDialog).
import type { PokemonInstance, Trainer } from '../schema';
import { fetchPokemonLearnset } from './pokeApi/pokemon';
import { levelUpWrite } from './levelUp';
import { isPlayerTrainer } from './trainerRole';
import { experienceOf, levelForExperience } from './experience';
import { fetchExperienceData } from './pokeApi/experience';

export type LevellingMode = 'xp' | 'milestone' | 'party_level';

export interface LevellingSettings {
  levelling_mode: LevellingMode;
  /** The party's shared level (party_level mode): player Pokémon are raised to it, opponents default to it. */
  party_level: number;
  /**
   * XP mode: party members that didn't battle get half (Gen VI+ Exp. Share, Bulbapedia "Experience" > s: "2 when
   * calculating the experience of a Pokémon that did not participate in battle and if Exp. Share is turned on").
   */
  exp_share: boolean;
}

export const DEFAULT_LEVELLING: LevellingSettings = { levelling_mode: 'milestone', party_level: 5, exp_share: true };

export const LEVELLING_MODES: { id: LevellingMode; label: string; help: string }[] = [
  { id: 'milestone', label: 'Milestone', help: 'You level Pokémon up by hand with the Level up button.' },
  { id: 'party_level', label: 'Party level', help: 'One shared level. Raising it raises every player Pokémon, party and PC; catches join at it.' },
  { id: 'xp', label: 'Game XP', help: 'Pokémon gain experience after each battle (the games’ formula); you can add bonus XP.' },
];

const clampLevel = (v: unknown, fallback: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 1 ? Math.min(100, n) : fallback;
};

/** The campaign's levelling settings, with defaults for anything unset or invalid. */
export function levellingOf(campaign: Record<string, unknown> | null | undefined): LevellingSettings {
  const c = campaign || {};
  const mode = LEVELLING_MODES.some(m => m.id === c.levelling_mode) ? (c.levelling_mode as LevellingMode) : DEFAULT_LEVELLING.levelling_mode;
  return {
    levelling_mode: mode,
    party_level: clampLevel(c.party_level, DEFAULT_LEVELLING.party_level),
    exp_share: c.exp_share === undefined ? DEFAULT_LEVELLING.exp_share : c.exp_share !== false,
  };
}

/**
 * The level-up writes for a group of Pokémon (milestone, party level, catch sync, XP): each one below its target
 * level goes through levelUpWrite (levelUpTo + the moves pending for the dialog). Never lowers a level. `extra` adds
 * fields to each write (experience). The learnset is loaded once per species.
 */
export async function levelUpBatch(
  pokemon: PokemonInstance[],
  targetLevel: (p: PokemonInstance) => number,
  campaignId?: string,
  extra?: (p: PokemonInstance) => Partial<PokemonInstance>,
): Promise<{ id: string; updates: Partial<PokemonInstance> }[]> {
  const learnsets = new Map<string, Promise<{ level: number; name: string }[]>>();
  const learnset = (species: string) => {
    if (!learnsets.has(species)) learnsets.set(species, fetchPokemonLearnset(species, campaignId).then((l: any) => l?.levelUp || []).catch(() => []));
    return learnsets.get(species)!;
  };
  const out: { id: string; updates: Partial<PokemonInstance> }[] = [];
  for (const p of pokemon) {
    const to = Math.min(100, Math.floor(Number(targetLevel(p))));
    const more = extra?.(p) || {};
    if (!(to > (Number(p.level) || 1))) {
      if (Object.keys(more).length) out.push({ id: p.id, updates: more });
      continue;
    }
    const updates = levelUpWrite(p, to, await learnset(p.species_id || p.name));
    if (updates) out.push({ id: p.id, updates: { ...updates, ...more } });
  }
  return out;
}

/** Every Pokémon the players own, party and PC (party level mode: boxed Pokémon follow the party level, Decision 20). */
export const playerOwnedPokemon = (trainers: Trainer[], pokemon: PokemonInstance[]): PokemonInstance[] => {
  const players = new Set(trainers.filter(isPlayerTrainer).map(t => t.id));
  return pokemon.filter(p => !!p.owner_id && players.has(p.owner_id));
};

/** The party Pokémon of the chosen trainers (milestone 'Level up' by trainer). */
export const partyPokemonOf = (trainers: Trainer[], pokemon: PokemonInstance[], trainerIds: string[]): PokemonInstance[] =>
  trainers.filter(t => trainerIds.includes(t.id)).flatMap(t => (t.active_party || []).map(id => pokemon.find(p => p.id === id)).filter((p): p is PokemonInstance => !!p));

/**
 * The level a new Pokémon starts at in party level mode: the party level plus the encounter's offset (Decision 20:
 * "wild and NPC levels default to the party level, and the DM can set an offset"), 1-100. null in other modes.
 */
export function defaultNewLevel(campaign: Record<string, unknown> | null | undefined, offset = 0): number | null {
  const s = levellingOf(campaign);
  if (s.levelling_mode !== 'party_level') return null;
  return Math.min(100, Math.max(1, s.party_level + Math.round(Number(offset) || 0)));
}

/**
 * Level sync on a catch (Decision 20): in party level mode a player's catch below the party level is raised to it
 * through the shared step (moves pending for the level-up dialog); never lowered. null when nothing changes.
 */
export async function catchSyncWrite(caught: PokemonInstance, catcher: Trainer, campaign: Record<string, unknown> | null | undefined): Promise<Partial<PokemonInstance> | null> {
  const s = levellingOf(campaign);
  if (s.levelling_mode !== 'party_level' || !isPlayerTrainer(catcher)) return null;
  const [w] = await levelUpBatch([caught], () => s.party_level, (campaign as any)?.id);
  return w?.updates ?? null;
}

/**
 * Give experience (XP mode: the End-battle award, the DM's bonus XP): the total rises, and a Pokémon whose total
 * reaches a new level of its growth rate levels up through levelUpBatch (the level-up dialog follows). The growth rate
 * is loaded from PokéAPI the first time and stored with the experience.
 */
export async function experienceWrites(pokemon: PokemonInstance[], amounts: Record<string, number>, campaignId?: string) {
  const targets = pokemon.filter(p => Number(amounts[p.id]) > 0);
  const rates = new Map<string, string>();
  for (const p of targets) {
    if (p.growth_rate) rates.set(p.id, p.growth_rate);
    else rates.set(p.id, (await fetchExperienceData(p.species_id || p.name)).growth_rate);
  }
  const totals = new Map(targets.map(p => [p.id, experienceOf({ ...p, growth_rate: rates.get(p.id) }) + Math.floor(Number(amounts[p.id]))]));
  return levelUpBatch(
    targets.map(p => ({ ...p, growth_rate: rates.get(p.id), experience: totals.get(p.id) })),
    p => levelForExperience(rates.get(p.id), totals.get(p.id)!),
    campaignId,
    p => ({ experience: totals.get(p.id)!, growth_rate: rates.get(p.id)! }),
  );
}
