import { campaignRegistry } from './data/registry';
interface TypeRelation {
  weak_to: string[];
  resistant_to: string[];
  immune_to: string[];
  color_hex?: string;
  strong_against?: string[];
  weak_against?: string[];
  no_effect_against?: string[];
  /** Statuses a Pokémon of this type can't get: 'poison', 'burn', 'paralysis', 'freeze'. */
  status_immunities?: string[];
}

export const TypeEffectiveness: Record<string, TypeRelation> = campaignRegistry({
  normal: { weak_to: ["fighting"], resistant_to: [], immune_to: ["ghost"] },
  fire: { weak_to: ["water", "ground", "rock"], resistant_to: ["fire", "grass", "ice", "bug", "steel", "fairy"], immune_to: [], status_immunities: ["burn"] },
  water: { weak_to: ["electric", "grass"], resistant_to: ["fire", "water", "ice", "steel"], immune_to: [] },
  electric: { weak_to: ["ground"], resistant_to: ["electric", "flying", "steel"], immune_to: [], status_immunities: ["paralysis"] },
  // PS data/moves.ts leechseed.onTryImmunity: `return !target.hasType('Grass')`
  grass: { weak_to: ["fire", "ice", "poison", "flying", "bug"], resistant_to: ["water", "electric", "grass", "ground"], immune_to: [], status_immunities: ["leechseed"] },
  ice: { weak_to: ["fire", "fighting", "rock", "steel"], resistant_to: ["ice"], immune_to: [], status_immunities: ["freeze"] },
  fighting: { weak_to: ["flying", "psychic", "fairy"], resistant_to: ["bug", "rock", "dark"], immune_to: [] },
  poison: { weak_to: ["ground", "psychic"], resistant_to: ["grass", "fighting", "poison", "bug", "fairy"], immune_to: [], status_immunities: ["poison"] },
  ground: { weak_to: ["water", "grass", "ice"], resistant_to: ["poison", "rock"], immune_to: ["electric"] },
  flying: { weak_to: ["electric", "ice", "rock"], resistant_to: ["grass", "fighting", "bug"], immune_to: ["ground"] },
  psychic: { weak_to: ["bug", "ghost", "dark"], resistant_to: ["fighting", "psychic"], immune_to: [] },
  bug: { weak_to: ["fire", "flying", "rock"], resistant_to: ["grass", "fighting", "ground"], immune_to: [] },
  rock: { weak_to: ["water", "grass", "fighting", "ground", "steel"], resistant_to: ["normal", "fire", "poison", "flying"], immune_to: [] },
  ghost: { weak_to: ["ghost", "dark"], resistant_to: ["poison", "bug"], immune_to: ["normal", "fighting"], status_immunities: ["trapped"] },
  dragon: { weak_to: ["ice", "dragon", "fairy"], resistant_to: ["fire", "water", "electric", "grass"], immune_to: [] },
  dark: { weak_to: ["fighting", "bug", "fairy"], resistant_to: ["ghost", "dark"], immune_to: ["psychic"] },
  steel: { weak_to: ["fire", "fighting", "ground"], resistant_to: ["normal", "grass", "ice", "flying", "psychic", "bug", "rock", "dragon", "steel", "fairy"], immune_to: ["poison"], status_immunities: ["poison"] },
  fairy: { weak_to: ["poison", "steel"], resistant_to: ["fighting", "bug", "dark"], immune_to: ["dragon"] }
});

/**
 * Calculates the damage multiplier based on attack type and defending types.
 * @param attackType - The type of the attacking move
 * @param defenderTypes - Array of types of the defending Pokemon
 * @param customTypes - Optional dictionary of custom types from the campaign
 * @returns The final type multiplier (e.g., 0, 0.5, 1, 2, 4)
 */
export function getTypeMultiplier(
  attackType: string, 
  defenderTypes: string[],
  customTypes: Record<string, TypeRelation> = {}
): number {
  if (!attackType || !defenderTypes || defenderTypes.length === 0) {
    return 1;
  }

  // Normalize custom types keys
  const normalizedCustomTypes: Record<string, TypeRelation> = {};
  for (const [key, val] of Object.entries(customTypes)) {
    normalizedCustomTypes[key.toLowerCase()] = val;
  }

  const mergedTypes = { ...TypeEffectiveness, ...normalizedCustomTypes };
  const attackerTypeData = mergedTypes[attackType.toLowerCase()];
  
  // If the attack type is somehow invalid or missing, default to neutral damage
  if (!attackerTypeData) {
    console.warn(`Unknown attack type: ${attackType}`);
    return 1;
  }

  let finalMultiplier = 1;
  const lowerAttacker = attackType.toLowerCase();

  for (const defType of defenderTypes) {
    const dType = defType.toLowerCase();
    
    // Check if defender type is valid
    if (!mergedTypes[dType]) {
      console.warn(`Unknown defender type: ${dType}`);
      continue;
    }

    const defenderTypeData = mergedTypes[dType];

    // 1. Immunity Check (either defender is immune, or attacker has no effect)
    const isImmune = 
      (defenderTypeData.immune_to || []).map(x => x.toLowerCase()).includes(lowerAttacker) ||
      (attackerTypeData.no_effect_against || []).map(x => x.toLowerCase()).includes(dType);
    
    if (isImmune) {
      return 0; // Immunity overrides all
    }

    // 2. Super Effective Check (defender is weak, or attacker is strong)
    const isSuperEffective = 
      (defenderTypeData.weak_to || []).map(x => x.toLowerCase()).includes(lowerAttacker) ||
      (attackerTypeData.strong_against || []).map(x => x.toLowerCase()).includes(dType);

    // 3. Not Very Effective Check (defender is resistant, or attacker is weak)
    const isNotVeryEffective = 
      (defenderTypeData.resistant_to || []).map(x => x.toLowerCase()).includes(lowerAttacker) ||
      (attackerTypeData.weak_against || []).map(x => x.toLowerCase()).includes(dType);

    if (isSuperEffective && !isNotVeryEffective) {
      finalMultiplier *= 2;
    } else if (isNotVeryEffective && !isSuperEffective) {
      finalMultiplier *= 0.5;
    }
  }

  return finalMultiplier;
}

