// Which homebrew a player may see in the compendium (DOCS/homebrew/TARGET.md Decision 3, UI_AUDIT #17).
//
// A homebrew entry ('hb-…' id) is shown to a player once their campaign has shown it to them: owned, held or known by
// their Pokémon, in their bag, or seen in a battle they took part in. Battle sightings are kept on the player's trainer
// as `discovered: { <id>: true }`, written by the DM's battle page (the DM may write any field of a trainer in their
// campaign; a player may not touch `discovered`: firestore.rules). The DM overrides it per entry in the campaign's
// `homebrew_visibility` map: 'listed' (always shown) or 'hidden' (never); no entry = 'discovered'.
// The DM always sees everything, and official entries (and overrides of them, which keep the official id) are never
// filtered.
import { isHomebrewId } from './slug';

export type HomebrewVisibility = 'discovered' | 'listed' | 'hidden';

export const VISIBILITY_OPTIONS: { value: HomebrewVisibility; label: string }[] = [
  { value: 'discovered', label: 'Once discovered' },
  { value: 'listed', label: 'Always listed' },
  { value: 'hidden', label: 'Hidden' },
];

const homebrew = (ids: unknown[]): string[] => ids.filter(isHomebrewId).map(id => String(id));

/** What a Pokémon carries that a player can see: species, types and statuses. */
const visibleIdsOf = (p: any): unknown[] => [
  p?.species_id, ...(p?.types || []), ...(p?.status_conditions || []).flatMap((s: any) => [s?.type, s?.name]),
];

/** Every homebrew id a Pokémon owns, holds or knows (plus what anyone can see of it). */
export const ownedHomebrewIds = (p: any): string[] =>
  homebrew([...visibleIdsOf(p), p?.ability_id, p?.held_item_id, p?.pokeball, ...(p?.moveset || [])]);

/**
 * What a battle shows its players: every Pokémon on the field (species, types, statuses), the moves queued this round,
 * and the field (weather, terrain, room, each side's hazards and side conditions).
 */
export function battleHomebrewIds(onField: any[], session: any): string[] {
  const fe = session?.field_effects || {};
  const sides = ['player', 'opponent'].flatMap(side => [
    ...Object.keys(fe[`${side}Hazards`] || {}), ...Object.keys(fe[`${side}SideConditions`] || {}),
  ]);
  const queued = Object.values(session?.queued_actions || {}).map((a: any) => a?.moveName);
  return [...new Set(homebrew([...onField.flatMap(visibleIdsOf), ...queued, fe.weather, fe.terrain, fe.room, ...sides]))];
}

/** A player's discoveries: their trainers' battle sightings and bags, and everything their Pokémon carry. */
export function playerDiscoveries(trainers: any[], pokemon: any[]): Set<string> {
  const ids = new Set(trainers.map(t => t.id));
  return new Set([
    ...trainers.flatMap(t => [...Object.keys(t.discovered || {}), ...homebrew(Object.keys(t.inventory || {}))]),
    ...pokemon.filter(p => ids.has(p.owner_id)).flatMap(ownedHomebrewIds),
  ]);
}

/** Whether a player sees this compendium entry. */
export function visibleToPlayer(id: string, visibility: Record<string, string> | undefined, discovered: Set<string>): boolean {
  if (!isHomebrewId(id)) return true;
  const v = visibility?.[id];
  if (v === 'listed') return true;
  if (v === 'hidden') return false;
  return discovered.has(id);
}

/** The trainer update that records `ids` it hasn't discovered yet (`discovered.<id>` paths), or null. */
export function discoveryUpdate(trainer: any, ids: string[]): Record<string, true> | null {
  const missing = ids.filter(id => !trainer?.discovered?.[id]);
  return missing.length ? Object.fromEntries(missing.map(id => [`discovered.${id}`, true])) : null;
}
