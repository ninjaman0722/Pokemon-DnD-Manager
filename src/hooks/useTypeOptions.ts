import { useDynamicList } from './useDynamicList';

/** The 18 official types (PokéAPI's list without unknown / shadow / stellar). */
export const OFFICIAL_TYPES = [
  'Normal', 'Fire', 'Water', 'Electric', 'Grass', 'Ice', 'Fighting', 'Poison',
  'Ground', 'Flying', 'Psychic', 'Bug', 'Rock', 'Ghost', 'Dragon', 'Dark', 'Steel', 'Fairy'
];
const OFFICIAL = new Set([...OFFICIAL_TYPES.map(t => t.toLowerCase()), 'stellar']);

/**
 * Every type picker's options (the ONE list; typeLists.test.ts fails on a second copy): the 18 official types, then
 * the campaign's own from the Type editor ('hb-…' ids), kept live. Show a value with displayName (a homebrew id
 * shows its name). `all` is official followed by custom.
 */
export function useTypeOptions(campaignId?: string) {
  const list = useDynamicList('type', campaignId);
  const custom = list.filter(t => !OFFICIAL.has(t.toLowerCase()));
  return { official: OFFICIAL_TYPES, custom, all: [...OFFICIAL_TYPES, ...custom] };
}
