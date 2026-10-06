import type { PCBox, PokemonInstance } from '../schema';

export type BoxSortKey = 'name' | 'level' | 'bst' | 'type';

const bst = (p: PokemonInstance) => Object.values(p.base_stats).reduce((sum, v) => sum + v, 0);

const COMPARE: Record<BoxSortKey, (a: PokemonInstance, b: PokemonInstance) => number> = {
  name: (a, b) => a.name.localeCompare(b.name),
  level: (a, b) => b.level - a.level,
  bst: (a, b) => bst(b) - bst(a),
  type: (a, b) => (a.types[0] || '').localeCompare(b.types[0] || ''),
};

/** Copy of `boxes` with each box in `boxIds` sorted by `key` and packed to the front (30 slots). */
export function sortBoxes(boxes: PCBox[], boxIds: string[], key: BoxSortKey, allPokemon: PokemonInstance[]): PCBox[] {
  return boxes.map((box) => {
    if (!boxIds.includes(box.boxID)) return structuredClone(box);
    const sorted = box.pokemon
      .map((id) => (id ? allPokemon.find((p) => p.id === id) : undefined))
      .filter((p): p is PokemonInstance => p !== undefined)
      .sort(COMPARE[key])
      .map((p) => p.id);
    return { ...structuredClone(box), pokemon: Array.from({ length: 30 }, (_, i) => sorted[i] ?? null) };
  });
}
