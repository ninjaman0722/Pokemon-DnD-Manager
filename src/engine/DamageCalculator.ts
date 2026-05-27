export interface AttackingStatsData {
  level: number;
  types?: string[];
  base_stats: Record<string, number>;
  stat_stages?: Record<string, number>;
  [key: string]: any;
}

export interface DefendingStatsData {
  level: number;
  types?: string[];
  base_stats: Record<string, number>;
  stat_stages?: Record<string, number>;
  [key: string]: any;
}

export interface MoveDataForDamage {
  category: string;
  type: string;
  base_power?: number;
  power?: number;
  [key: string]: any;
}

/**
 * Standard official Pokemon damage formula (excluding RNG/Variance which is handled by DM's dice roll)
 * Base Raw Damage = (((2 * Level / 5 + 2) * Power * (A / D)) / 50 + 2) * Type Multiplier * STAB * Item/Ability Multipliers
 * 
 * @param attacker - The attacking Pokemon's stats and details
 * @param defender - The defending Pokemon's stats and details
 * @param move - The move being used
 * @param typeMultiplier - The calculated type effectiveness multiplier (default 1)
 * @param otherMultipliers - Any additional multipliers from items, abilities, weather (default 1)
 * @returns The raw base damage (rounded down as per official mechanics)
 */
export function calculateBaseRawDamage(
  attacker: AttackingStatsData | null | undefined, 
  defender: DefendingStatsData | null | undefined, 
  move: MoveDataForDamage | null | undefined, 
  typeMultiplier: number = 1, 
  otherMultipliers: number = 1
): number {
  // 1. Validate required data
  if (!attacker || !defender || !move) return 0;
  
  // Support both custom homebrew moves (base_power) and official database moves (power)
  const power = move.base_power !== undefined ? move.base_power : move.power;
  if (!power || power === 0) return 0; // Status moves or missing power

  // 2. Determine attacking and defending stats based on move category
  let attackStat: number, defenseStat: number;
  if (move.category === 'physical') {
    attackStat = getEffectiveStat(attacker, 'attack');
    defenseStat = getEffectiveStat(defender, 'defense');
  } else if (move.category === 'special') {
    attackStat = getEffectiveStat(attacker, 'special-attack');
    defenseStat = getEffectiveStat(defender, 'special-defense');
  } else {
    // Status moves do 0 direct damage
    return 0;
  }

  // Prevent division by zero
  if (defenseStat <= 0) defenseStat = 1;

  // 3. Check for STAB (Same Type Attack Bonus)
  // Ensure we compare lowercased types to avoid capitalization mismatch issues
  const attackerTypes = attacker.types ? attacker.types.map(t => t.toLowerCase()) : [];
  const isStab = move.type && attackerTypes.includes(move.type.toLowerCase());
  const stabMultiplier = isStab ? 1.5 : 1;

  // 4. Core Formula
  const levelFactor = (2 * attacker.level) / 5 + 2;
  const statRatio = attackStat / defenseStat;
  
  const baseDamage = ((levelFactor * power * statRatio) / 50) + 2;
  
  // 5. Apply Multipliers
  const finalDamage = baseDamage * stabMultiplier * typeMultiplier * otherMultipliers;

  // Official Pokemon math rounds down at the end
  return Math.floor(finalDamage);
}

/**
 * Calculates the effective stat by applying stat stages (-6 to +6)
 * @param pokemon - The Pokemon object
 * @param statName - The name of the stat (e.g., 'attack', 'defense')
 * @returns The effective stat number
 */
export function getEffectiveStat(pokemon: { base_stats: Record<string, number>; stat_stages?: Record<string, number> }, statName: string): number {
  const baseValue = pokemon.base_stats[statName] || 1;
  const stage = pokemon.stat_stages ? (pokemon.stat_stages[statName] || 0) : 0;
  
  // Stat stage multiplier formula: (stage + 2) / 2 for positive, 2 / (abs(stage) + 2) for negative
  let multiplier = 1;
  if (stage > 0) {
    multiplier = (stage + 2) / 2;
  } else if (stage < 0) {
    multiplier = 2 / (Math.abs(stage) + 2);
  }

  return Math.floor(baseValue * multiplier);
}
