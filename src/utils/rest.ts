import type { PokemonInstance, Trainer } from '../schema';
import { isPlayerTrainer } from './trainerRole';

const CLEAR_STAGES = { hp: 0, attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0, accuracy: 0, evasion: 0 };

/**
 * The rest types (TARGET Decision 16). `full` is also the after-battle NPC heal (engine/battleSetup battleEndUpdates).
 * - quick: HP only; a fainted Pokémon stays fainted.
 * - rest: HP and status; fainted Pokémon are revived to full.
 * - full: HP, status and PP (a Pokémon Center); fainted Pokémon are revived to full.
 */
export type RestKind = 'quick' | 'rest' | 'full';

export const REST_KINDS: { kind: RestKind; label: string; text: string }[] = [
  { kind: 'quick', label: 'Quick rest', text: 'HP only. Fainted Pokémon stay fainted.' },
  { kind: 'rest', label: 'Rest', text: 'HP and status. Fainted Pokémon are revived to full HP.' },
  { kind: 'full', label: 'Full rest', text: 'HP, status and PP, like a Pokémon Center. Fainted Pokémon are revived to full HP.' },
];

/** Firestore updates for one Pokémon after a rest of this kind. Every rest clears stat stages. */
export function restUpdates(p: PokemonInstance, kind: RestKind) {
  const maxHp = p.max_hp || 100;
  const fainted = !(Number(p.current_hp) > 0);
  const updates: Record<string, any> = {
    current_hp: kind === 'quick' && fainted ? 0 : maxHp,
    stat_stages: { ...CLEAR_STAGES },
  };
  if (kind !== 'quick') updates.status_conditions = [];
  if (kind === 'full') {
    const moves: Record<string, any> = (p as any).moves_details || {};
    // PP back to the move's max (the engine reads `pp`: OUTSIDE.md 3.4); unknown max: dropped, so it loads full
    updates.moves_details = Object.fromEntries(
      Object.entries(moves).map(([key, m]) => {
        if (!m) return [key, m];
        const { current_pp: _old, pp: _pp, ...rest } = m;
        return [key, Number(m.max_pp) > 0 ? { ...rest, pp: Number(m.max_pp) } : rest];
      }),
    );
  }
  return updates;
}

/**
 * Who a rest covers (TARGET Decision 16): 'party' = every player trainer in the campaign (NPCs never), or the chosen
 * trainers. Each trainer's Pokémon are the ones it owns (party and PC). Returns the trainers and their Pokémon.
 */
export function restTargets(
  trainers: Trainer[],
  pokemon: PokemonInstance[],
  scope: 'party' | 'chosen',
  chosenIds: string[] = [],
): { trainers: Trainer[]; pokemon: PokemonInstance[] } {
  const picked = scope === 'party' ? trainers.filter(isPlayerTrainer) : trainers.filter(t => chosenIds.includes(t.id));
  const ids = new Set(picked.map(t => t.id));
  return { trainers: picked, pokemon: pokemon.filter(p => !!p.owner_id && ids.has(p.owner_id)) };
}

/** The confirm line: "Full rest for 4 trainers: 18 Pokémon". */
export function restSummary(kind: RestKind, trainerCount: number, pokemonCount: number): string {
  const label = REST_KINDS.find(k => k.kind === kind)!.label;
  return `${label} for ${trainerCount} trainer${trainerCount === 1 ? '' : 's'}: ${pokemonCount} Pokémon`;
}
