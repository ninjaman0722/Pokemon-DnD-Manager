// PP Up and PP Max (OUTSIDE.md 3.5). Bulbapedia "PP Up": it "raises the PP of a selected move by 1/5 of the move's
// base PP, until 3 PP Ups or one PP Max have been used on the Pokémon's move. It cannot be used on Sketch or Revival
// Blessing." PokéAPI pp-up: "Raises a move's max PP by 20%"; pp-max: "by 60%". A Pokémon stores the count per move
// (pp_ups); the battle setup (engine/battleSetup.ts buildCombatants) raises the loaded max PP by it.

export const MAX_PP_UPS = 3;

/** Max PP of a move with `ups` PP Ups: base + floor(base / 5) per PP Up, up to 3 (Gen 3+: 40 base PP -> 64). */
export const ppWithUps = (basePp: number, ups: number | undefined): number => {
  const base = Number(basePp);
  const n = Math.max(0, Math.min(MAX_PP_UPS, Math.floor(Number(ups) || 0)));
  return base > 0 ? base + Math.floor(base / 5) * n : base;
};

/** Moves a PP Up can't be used on. */
export const PP_UP_EXCLUDED = new Set(['sketch', 'revival-blessing']);

/** The base PP behind a max PP that already has `ups` PP Ups in it (stored records keep only the raised max). */
export const basePpOf = (maxPp: number, ups: number | undefined): number => {
  const max = Number(maxPp);
  for (let b = max; b > 0; b--) if (ppWithUps(b, ups) === max) return b;
  return max;
};
