/** Tabletop catch DC from a (modified) catch rate: max(2, 21 - round(20 * (rate / 255) ^ 0.25)). */
const catchDC = (rate: number) => {
  const dc = Math.max(2, 21 - Math.round(20 * Math.pow(Number(rate) / 255, 0.25)));
  return Number.isFinite(dc) ? dc : 0;
};

/** The catch DC at full HP, no status, in a Poké Ball: the one number the Compendium, the Pokédex editor and the catch
 *  assistant all show (OUTSIDE.md 5.4). */
export const baseCatchDC = (catchRate: number): number => catchDC((1 / 3) * Number(catchRate));

/**
 * Interface for input parameters to the catch mechanics calculator.
 */
interface CatchParams {
  hpMax: number;
  hpCurrent: number;
  baseCatchRate: number;
  /** The ball's catch multiplier (engine/catching.ts ballCatch: its on_catch_attempt rules). */
  ballBonus: number;
  /** Added to the catch rate before the multipliers (catch_rate_modifier: Heavy Ball); the rate stays at least 1. */
  rateModifier?: number;
  /** The ball always catches (auto_catch: Master Ball). */
  autoCatch?: boolean;
  statusBonus: number;
  /** Added to the DC: the campaign conditions' catch_dc_modifier (Status editor; -2 = two easier). */
  statusDcModifier?: number;
  isShiny: boolean;
  additionalModifier: number;
}

/**
 * Interface for output results of the catch mechanics calculator.
 */
interface CatchResults {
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
    hpMax, hpCurrent, baseCatchRate, ballBonus, rateModifier = 0, autoCatch, statusBonus, statusDcModifier = 0, isShiny, additionalModifier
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
  const baseDC = baseCatchDC(baseCatchRate);

  // ==========================================
  // 2. CALCULATE CURRENT MODIFIED CATCH RATE (a)
  // ==========================================
  const hpFactor = ((3 * hpMax) - (2 * hpCurrent)) / (3 * hpMax);
  const shinyBonus = isShiny ? 3 : 1;

  const ballRate = rateModifier ? Math.max(1, Number(baseCatchRate) + Number(rateModifier)) : baseCatchRate;
  const rate = hpFactor * ballRate * ballBonus * statusBonus * shinyBonus;
  const aCurrent = Number.isFinite(rate) ? rate : 0;

  // ==========================================
  // 3. CHECK FOR GUARANTEED CATCH
  // ==========================================
  if (aCurrent >= 255 || autoCatch) {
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
  const currentDC = catchDC(safeACurrent);

  // The difference between the static Base DC and the current easier DC becomes their modifier
  // A campaign condition that lowers the DC by 2 is +2 on the roll
  const playerModifier = (baseDC - currentDC) - (Number(statusDcModifier) || 0) + additionalModifier;

  return {
    baseDC: baseDC,
    playerModifier: playerModifier,
    aCurrent: aCurrent,
    isAutoCatch: false
  };
}
