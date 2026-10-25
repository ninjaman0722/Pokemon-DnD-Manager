import type { PokemonInstance } from '../schema';

const CLEAR_STAGES = { hp: 0, attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0, accuracy: 0, evasion: 0 };

/**
 * Firestore updates for one Pokémon after resting. Both kinds restore all PP and clear stat stages.
 * 'full' (Pokémon Center / Long Rest) restores HP and cures status; 'short' recovers 50% max HP and keeps status.
 */
export function restUpdates(p: PokemonInstance, kind: 'full' | 'short') {
  const maxHp = p.max_hp || 100;
  const moves: Record<string, any> = (p as any).moves_details || {};
  const moves_details = Object.fromEntries(
    // PP back to the move's max (the engine reads `pp`: OUTSIDE.md 3.4); unknown max: dropped, so it loads full
    Object.entries(moves).map(([key, m]) => {
      if (!m) return [key, m];
      const { current_pp: _old, pp: _pp, ...rest } = m;
      return [key, Number(m.max_pp) > 0 ? { ...rest, pp: Number(m.max_pp) } : rest];
    }),
  );
  return kind === 'full'
    ? { current_hp: maxHp, status_conditions: [], moves_details, stat_stages: { ...CLEAR_STAGES } }
    : { current_hp: Math.min(maxHp, (p.current_hp || 0) + Math.floor(maxHp * 0.5)), moves_details, stat_stages: { ...CLEAR_STAGES } };
}
