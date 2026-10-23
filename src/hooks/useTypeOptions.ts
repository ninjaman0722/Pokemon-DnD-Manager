import { useDynamicList } from './useDynamicList';

/** The 18 official types (PokéAPI's list without unknown / shadow / stellar). */
export const OFFICIAL_TYPES = [
  'Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison',
  'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'
];
const OFFICIAL = new Set([...OFFICIAL_TYPES.map(t => t.toLowerCase()), 'stellar']);

/** Types a move or a matchup can use: the 18 official ones, and the campaign's own (Type editor), kept live. */
export function useTypeOptions(campaignId?: string) {
  const all = useDynamicList('type', campaignId);
  return { official: OFFICIAL_TYPES, custom: all.filter(t => !OFFICIAL.has(t.toLowerCase())) };
}
