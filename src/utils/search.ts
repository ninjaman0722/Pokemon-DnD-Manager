/**
 * Filters `list` to the entries containing `query` and puts the best matches first:
 * an exact match, then names starting with the query, then the rest, each in list order.
 * Rank before any `.slice(0, n)`, or an exact name late in a long list (Poké Ball among
 * 2,000 items) never shows up.
 */
export function rankedMatches<T>(list: T[], query: string, normalize: (value: T) => string): T[] {
  const q = query;
  return list
    .map((value, index) => ({ value, index, text: normalize(value) }))
    .filter(entry => entry.text.includes(q))
    .map(entry => ({ ...entry, rank: entry.text === q ? 0 : entry.text.startsWith(q) ? 1 : 2 }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(entry => entry.value);
}
