// Form data for a combatant's `form_stats` (prefetched before the battle, because the engine resolves synchronously):
// PokéAPI's /pokemon/<form> (or the campaign's homebrew species) and PokéAPI's data for the moves a form swaps in
// (Crowned Zacian's Behemoth Blade). PokéAPI is the source; the engine falls back to Showdown's data only for a form
// or move PokéAPI doesn't have (DOCS/SHOWDOWN_REFERENCE.md "Data source rule", DOCS/DATA_SOURCES.md).

import { fetchPokemonData } from './pokemon';
import { fetchMoveData } from './moves';
import { toPsId } from '../../engine/psMoves';

/** PokéAPI's slug for a PS id or name ('Behemoth Blade' -> 'behemoth-blade', "King's Shield" -> 'king-s-shield'). */
export const pokeApiSlug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** The PokéAPI fields of a move kept in form_stats (no `ps` / undefined fields: it is saved to Firestore). */
const MOVE_FIELDS = ['name', 'type', 'category', 'power', 'accuracy', 'pp', 'max_pp', 'priority', 'target', 'effect_text'];

/**
 * One form_stats entry: base stats, types, sprite, weight and ability of `form`, and, for each of `moves` (move names
 * the form swaps in), the move's PokéAPI data keyed by PS id. A move PokéAPI can't load is left out (PS fills it).
 */
export async function fetchFormData(form: string, level: number, campaignId?: string, moves: string[] = []) {
  const data: any = await fetchPokemonData(form, level, campaignId);
  const entry: Record<string, any> = {
    base_stats: data.base_stats, types: data.types || [], sprite_url: data.sprite_url || '', weight: data.weight ?? null, ability_id: data.ability_id || ''
  };
  if (moves.length) {
    entry.moves = {};
    for (const move of moves) {
      try {
        const m: any = await fetchMoveData(pokeApiSlug(move), campaignId);
        entry.moves[toPsId(move)] = Object.fromEntries(MOVE_FIELDS.filter(k => m[k] !== undefined).map(k => [k, m[k]]));
      } catch (e) {
        console.error('Failed to prefetch move data for', move, e);
      }
    }
  }
  return entry;
}
