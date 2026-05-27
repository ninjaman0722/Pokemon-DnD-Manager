export interface TypeRelation {
  weak_to: string[];
  resistant_to: string[];
  immune_to: string[];
}

export const TypeEffectiveness: Record<string, TypeRelation> = {
  normal: { weak_to: ["fighting"], resistant_to: [], immune_to: ["ghost"] },
  fire: { weak_to: ["water", "ground", "rock"], resistant_to: ["fire", "grass", "ice", "bug", "steel", "fairy"], immune_to: [] },
  water: { weak_to: ["electric", "grass"], resistant_to: ["fire", "water", "ice", "steel"], immune_to: [] },
  electric: { weak_to: ["ground"], resistant_to: ["electric", "flying", "steel"], immune_to: [] },
  grass: { weak_to: ["fire", "ice", "poison", "flying", "bug"], resistant_to: ["water", "electric", "grass", "ground"], immune_to: [] },
  ice: { weak_to: ["fire", "fighting", "rock", "steel"], resistant_to: ["ice"], immune_to: [] },
  fighting: { weak_to: ["flying", "psychic", "fairy"], resistant_to: ["bug", "rock", "dark"], immune_to: [] },
  poison: { weak_to: ["ground", "psychic"], resistant_to: ["grass", "fighting", "poison", "bug", "fairy"], immune_to: [] },
  ground: { weak_to: ["water", "grass", "ice"], resistant_to: ["poison", "rock"], immune_to: ["electric"] },
  flying: { weak_to: ["electric", "ice", "rock"], resistant_to: ["grass", "fighting", "bug"], immune_to: ["ground"] },
  psychic: { weak_to: ["bug", "ghost", "dark"], resistant_to: ["fighting", "psychic"], immune_to: [] },
  bug: { weak_to: ["fire", "flying", "rock"], resistant_to: ["grass", "fighting", "ground"], immune_to: [] },
  rock: { weak_to: ["water", "grass", "fighting", "ground", "steel"], resistant_to: ["normal", "fire", "poison", "flying"], immune_to: [] },
  ghost: { weak_to: ["ghost", "dark"], resistant_to: ["poison", "bug"], immune_to: ["normal", "fighting"] },
  dragon: { weak_to: ["ice", "dragon", "fairy"], resistant_to: ["fire", "water", "electric", "grass"], immune_to: [] },
  dark: { weak_to: ["fighting", "bug", "fairy"], resistant_to: ["ghost", "dark"], immune_to: ["psychic"] },
  steel: { weak_to: ["fire", "fighting", "ground"], resistant_to: ["normal", "grass", "ice", "flying", "psychic", "bug", "rock", "dragon", "steel", "fairy"], immune_to: ["poison"] },
  fairy: { weak_to: ["poison", "steel"], resistant_to: ["fighting", "bug", "dark"], immune_to: ["dragon"] }
};

/**
 * Calculates the damage multiplier based on attack type and defending types.
 * @param attackType - The type of the attacking move
 * @param defenderTypes - Array of types of the defending Pokemon
 * @returns The final type multiplier (e.g., 0, 0.5, 1, 2, 4)
 */
export function getTypeMultiplier(attackType: string, defenderTypes: string[]): number {
  if (!attackType || !defenderTypes || defenderTypes.length === 0) {
    return 1;
  }

  const attackerTypeData = TypeEffectiveness[attackType.toLowerCase()];
  
  // If the attack type is somehow invalid or missing, default to neutral damage
  if (!attackerTypeData) {
    console.warn(`Unknown attack type: ${attackType}`);
    return 1;
  }

  let finalMultiplier = 1;

  for (const defType of defenderTypes) {
    const dType = defType.toLowerCase();
    
    // Check if defender type is valid
    if (!TypeEffectiveness[dType]) {
      console.warn(`Unknown defender type: ${dType}`);
      continue;
    }

    // Now we check how the defender's type reacts to the attack type
    const defenderTypeData = TypeEffectiveness[dType];

    if (defenderTypeData.immune_to.includes(attackType.toLowerCase())) {
      return 0; // Immunity nullifies all damage, stop calculating
    } else if (defenderTypeData.weak_to.includes(attackType.toLowerCase())) {
      finalMultiplier *= 2;
    } else if (defenderTypeData.resistant_to.includes(attackType.toLowerCase())) {
      finalMultiplier *= 0.5;
    }
  }

  return finalMultiplier;
}
