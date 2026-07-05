import { evaluateMathExpression } from './formulaEvaluator';
import FormulaConstants from '../engine/data/FormulaConstants.json';

/**
 * Interface for input parameters to the catch mechanics calculator.
 */
export interface CatchParams {
  hpMax: number;
  hpCurrent: number;
  baseCatchRate: number;
  isUltraBeast: boolean;
  ballName: string;
  ballBonus: number;
  statusBonus: number;
  isShiny: boolean;
  additionalModifier: number;
}

/**
 * Interface for output results of the catch mechanics calculator.
 */
export interface CatchResults {
  baseDC: number;
  playerModifier: number;
  aCurrent: number;
  isAutoCatch: boolean;
  error?: string;
}

/**
 * Calculates the D&D Catch Mechanics for a Pokémon encounter.
 *
 * @param {CatchParams} params - The combat and ball settings parameters
 * @returns {CatchResults} The computed catch requirements and modifiers
 */
export function calculateCatchMechanics(params: CatchParams): CatchResults {
  const {
    hpMax, hpCurrent, baseCatchRate, isUltraBeast,
    ballName, ballBonus, statusBonus, isShiny, additionalModifier
  } = params;

  // Safety check to prevent divide-by-zero
  if (hpMax <= 0) {
    return {
      baseDC: 20,
      playerModifier: 0,
      aCurrent: 0,
      isAutoCatch: false,
      error: "Invalid HP"
    };
  }

  // ==========================================
  // 1. CALCULATE THE TARGET'S STATIC BASE DC
  // (Assumes Full HP, Normal Pokéball, No Status)
  // ==========================================
  const baseDC = evaluateMathExpression(FormulaConstants.CATCH_BASE_DC.formula, {
    catchRate: baseCatchRate
  });

  // ==========================================
  // 2. CALCULATE CURRENT MODIFIED CATCH RATE (a)
  // ==========================================
  // Handle Beast Ball logic (x5 for UBs, x0.1 for normal Pokémon)
  let currentBallBonus = ballBonus;
  if (ballName === 'Beast Ball') {
    currentBallBonus = isUltraBeast ? 5.0 : 0.1;
  }

  const hpFactor = evaluateMathExpression(FormulaConstants.CATCH_HP_FACTOR.formula, {
    hpMax,
    hpCurrent
  });
  const shinyBonus = isShiny ? 3 : 1;

  const aCurrent = evaluateMathExpression(FormulaConstants.CATCH_CURRENT_RATE.formula, {
    hpFactor,
    baseCatchRate,
    ballBonus: currentBallBonus,
    statusBonus,
    shinyBonus
  });

  // ==========================================
  // 3. CHECK FOR GUARANTEED CATCH
  // ==========================================
  if (aCurrent >= 255 || ballName === 'Master Ball') {
    return {
      baseDC: baseDC,
      playerModifier: 0,
      aCurrent: aCurrent,
      isAutoCatch: true
    };
  }

  // ==========================================
  // 4. CALCULATE PLAYER'S CATCH MODIFIER
  // ==========================================
  // Find what the DC *would* be with their current advantages
  const safeACurrent = Math.max(0, aCurrent);
  const currentDC = evaluateMathExpression(FormulaConstants.CATCH_CURRENT_DC.formula, {
    currentCatchRate: safeACurrent
  });

  // The difference between the static Base DC and the current easier DC becomes their modifier
  const playerModifier = (baseDC - currentDC) + additionalModifier;

  return {
    baseDC: baseDC,
    playerModifier: playerModifier,
    aCurrent: aCurrent,
    isAutoCatch: false
  };
}
