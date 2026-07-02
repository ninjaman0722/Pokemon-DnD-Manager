import { getEffectiveStat } from './DamageCalculator';
import { checkDynamicProperty } from './CombatantProperties';

export interface CombatantSpeedData {
  status_conditions?: Array<{ type: string; [key: string]: any }>;
  base_stats: {
    speed: number;
    [key: string]: number;
  };
  stat_stages?: Record<string, number>;
}

export interface MovePriorityData {
  priority?: number;
}

/**
 * Calculates the initiative score for a Pokemon's turn strictly matching Pokémon Base Game mechanics
 * or adapting to D&D Tabletop rules.
 * 
 * In Strict Base Game mode:
 * Priority Bracket = Move Priority * 10000
 * Speed Factor = Effective Speed (halved if paralyzed)
 * If Trick Room is active, Speed Factor = 10000 - Effective Speed (slower moves first)
 * Initiative Score = Priority Bracket + Speed Factor + Dice Roll
 * 
 * @param pokemon - The Pokemon object
 * @param move - The move being used (optional, defaults to 0 priority)
 * @param diceRoll - The result of the d20 roll (optional, default 0 for strict speed)
 * @param isTrickRoom - Whether Trick Room is active on the field
 * @returns The final initiative score
 */
export function calculateInitiative(
  pokemon: CombatantSpeedData | null | undefined, 
  move: MovePriorityData | null = null, 
  diceRoll: number = 0,
  isTrickRoom: boolean = false
): number {
  if (!pokemon) return 0;

  // 1. Calculate the effective speed, including any stat stages
  let effectiveSpeed = getEffectiveStat(pokemon, 'speed');
  
  // 2. Status Condition: Paralysis cuts speed in half (50%)
  const isParalyzed = pokemon.status_conditions?.some(
    cond => ['paralyzed', 'paralysis'].includes(cond.type.toLowerCase())
  );
  if (isParalyzed) {
    effectiveSpeed = Math.floor(effectiveSpeed * 0.5);
  }

  // 3. Move priority
  const priority = move && move.priority !== undefined ? move.priority : 0;
  const priorityBracket = priority * 10000;
  
  // 4. Trick Room handling (slower Pokémon go first within the same priority bracket)
  let speedContribution = effectiveSpeed;
  if (isTrickRoom) {
    // Slower goes first (floor at 1, max speed cap for calculation 9999)
    speedContribution = Math.max(1, 10000 - effectiveSpeed);
  }

  // 5. Final Score
  // If diceRoll is active, it adds tabletop variance. Otherwise it is 100% strict speed math.
  let initiativeScore = priorityBracket + speedContribution + diceRoll;

  // Check for Stall / moves_last modifiers
  if (checkDynamicProperty(pokemon as any, null, 'moves_last') || 
      ['stall'].includes((pokemon as any).ability_id?.toLowerCase() || '') ||
      ['lagging-tail', 'full-incense'].includes((pokemon as any).held_item_id?.toLowerCase() || '')) {
    initiativeScore -= 20000;
  }

  return initiativeScore;
}
