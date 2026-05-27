export interface CatchPokemonData {
  max_hp?: number;
  current_hp?: number;
  status_conditions?: Array<{ type: string; [key: string]: any }>;
}

/**
 * Calculates the inverted Difficulty Class (DC) for catching a Pokemon using a d20 roll.
 * The system converts the official Catch Rate (3-255) into a base DC, then applies modifiers
 * based on current HP percentage and active status conditions.
 *
 * Base DC = 30 - Math.floor(Catch Rate / 10)
 *
 * @param pokemon - The target Pokemon object (must contain max_hp, current_hp, status_conditions)
 * @param catchRate - The official species catch rate from PokeAPI (3-255)
 * @returns The final DC target the player must roll >= to catch
 */
export function calculateCatchDC(pokemon: CatchPokemonData | null | undefined, catchRate: number | null | undefined): number {
  if (!pokemon || catchRate === undefined || catchRate === null) return 20;

  // 1. Calculate Base DC
  // PokeAPI catch rates range from 3 (hardest, e.g. Mewtwo) to 255 (easiest, e.g. Caterpie)
  let baseDC = 30 - Math.floor(catchRate / 10);
  
  // Floor the Base DC at 1 so negative DCs don't occur for very high catch rates
  if (baseDC < 1) baseDC = 1;

  // 2. HP Modifier
  // The lower the HP percentage, the lower the DC.
  // We'll map the HP % to a scale:
  // 100% HP -> DC modifier: 0
  // 50% HP  -> DC modifier: -2
  // 25% HP  -> DC modifier: -5
  // 1% HP   -> DC modifier: -8
  const maxHp = pokemon.max_hp || 1;
  const currentHp = pokemon.current_hp || 1;
  const hpPercentage = (currentHp / maxHp) * 100;

  let hpModifier = 0;
  if (hpPercentage <= 5) {
    hpModifier = -8;
  } else if (hpPercentage <= 25) {
    hpModifier = -5;
  } else if (hpPercentage <= 50) {
    hpModifier = -2;
  }

  // 3. Status Condition Modifier
  // Sleep/Freeze = -5 DC
  // Paralyze/Poison/Burn = -2 DC
  let statusModifier = 0;
  if (pokemon.status_conditions && pokemon.status_conditions.length > 0) {
    // Check highest priority status condition (assuming one major status at a time)
    const statusType = pokemon.status_conditions[0].type.toLowerCase();
    
    if (['asleep', 'frozen', 'sleep', 'freeze'].includes(statusType)) {
      statusModifier = -5;
    } else if (['paralyzed', 'poisoned', 'badly poisoned', 'burned', 'paralysis', 'poison', 'bad_poison', 'burn'].includes(statusType)) {
      statusModifier = -2;
    }
  }

  // 4. Calculate Final DC
  let finalDC = baseDC + hpModifier + statusModifier;

  // Ensure DC doesn't drop below 1 (a natural 1 always misses/fails in D&D, but DC 1 is the floor)
  if (finalDC < 1) finalDC = 1;

  return finalDC;
}
