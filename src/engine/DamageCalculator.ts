import { getPassiveStatMultiplier, getPassiveDamageMultiplier, checkDynamicProperty, getDynamicStabMultiplier, getModifiedMoveType, getMovePassiveParams } from './CombatantProperties';
import { NATURE_MODIFIERS } from '../utils/constants';
import { evaluateAllConditions } from './rules/RuleEvaluator';
import { WeatherMechanics, TerrainMechanics, RoomMechanics } from './data/fields';
import { MoveMechanics } from './data/MoveMechanics';
import { getTypeMultiplier } from './TypeDictionary';
import BattleConstants from './data/BattleConstants.json';
import { evaluateMathExpression } from '../utils/formulaEvaluator';
import FormulaConstants from './data/FormulaConstants.json';
import { rollFor } from './rolls';

interface AttackingStatsData {
  level: number;
  types?: string[];
  base_stats: Record<string, number>;
  stat_stages?: Record<string, number>;
  nature?: string;
  [key: string]: any;
}

interface DefendingStatsData {
  level: number;
  types?: string[];
  base_stats: Record<string, number>;
  stat_stages?: Record<string, number>;
  nature?: string;
  [key: string]: any;
}

interface MoveDataForDamage {
  category: string;
  type: string;
  base_power?: number;
  power?: number;
  [key: string]: any;
}

/**
 * Standard official Pokemon damage formula (excluding RNG/Variance which is handled by DM's dice roll)
 * Base Raw Damage = (((2 * Level / 5 + 2) * Power * (A / D)) / 50 + 2) * Type Multiplier * STAB * Item/Ability Multipliers * Weather Multiplier
 * 
 * @param attacker - The attacking Pokemon's stats and details
 * @param defender - The defending Pokemon's stats and details
 * @param move - The move being used
 * @param typeMultiplier - The calculated type effectiveness multiplier (default 1)
 * @param otherMultipliers - Any additional multipliers from items, abilities (default 1)
 * @param weather - Dynamic field weather condition
 * @param isCritical - If the move is a critical hit
 * @param state - The optional battle state/session context
 * @returns The raw base damage (rounded down as per official mechanics)
 */
/** Moves whose damage ignores the damage formula (Seismic Toss, Psywave, OHKO moves): no damage roll or crit. */
export function isFixedDamageMove(move: { id?: string; name?: string }): boolean {
  const rules = MoveMechanics[(move.id || move.name || '').toLowerCase().trim().replace(/[\s_]+/g, '-')] || [];
  return rules.some(r => r.actions.some(a => a.id === 'fixed_damage_move' || a.id === 'ohko_move'));
}

export function calculateBaseRawDamage(
  attacker: AttackingStatsData | null | undefined, 
  defender: DefendingStatsData | null | undefined, 
  move: MoveDataForDamage | null | undefined, 
  typeMultiplier: number = 1, 
  otherMultipliers: number = 1,
  weather?: string,
  isCritical: boolean = false,
  state?: any,
  random: number = 1
): number {
  // 1. Validate required data
  if (!attacker || !defender || !move) return 0;

  const moveNameLower = (move.id || move.name || '').toLowerCase().trim().replace(/[\s_]+/g, '-');

  // Type immunities still apply to fixed-damage moves (e.g. Seismic Toss doesn't hit Ghost-types)
  if (typeMultiplier === 0) return 0;

  // Fixed damage overrides via MoveMechanics actions
  const rules = MoveMechanics[moveNameLower] || [];
  const ohkoAction = rules.find(r => r.actions.some(a => a.id === 'ohko_move'))
    ?.actions.find(a => a.id === 'ohko_move');

  const fixedDamageAction = rules.find(r => r.actions.some(a => a.id === 'fixed_damage_move'))
    ?.actions.find(a => a.id === 'fixed_damage_move');

  if (ohkoAction) {
    return defender.current_hp !== undefined ? defender.current_hp : (defender.max_hp || 100);
  }

  if (fixedDamageAction) {
    const p = fixedDamageAction.parameters;
    if (p.damage_type === 'flat') {
      return p.value ?? 40;
    }
    if (p.damage_type === 'level_scaled') {
      return attacker.level || 50;
    }
    if (p.damage_type === 'half_target_hp') {
      const defenderHP = defender.current_hp !== undefined ? defender.current_hp : (defender.max_hp || 100);
      return Math.max(1, Math.floor(defenderHP / 2));
    }
    if (p.damage_type === 'match_hp') {
      const attackerHP = attacker.current_hp !== undefined ? attacker.current_hp : (attacker.max_hp || 100);
      const defenderHP = defender.current_hp !== undefined ? defender.current_hp : (defender.max_hp || 100);
      return Math.max(0, defenderHP - attackerHP);
    }
    if (p.damage_type === 'psywave') {
      const percent: number = rollFor(`psywave_${attacker.id}_on_${defender.id}`, `Psywave power for ${attacker.name || attacker.species_id || 'the user'}, as % of its level`, { min: 50, max: 150, assume: 100 });
      return Math.max(1, Math.floor(((attacker.level || 50) * percent) / 100));
    }
    if (p.damage_type === 'user_hp') {
      return attacker.current_hp !== undefined ? attacker.current_hp : (attacker.max_hp || 100);
    }
  }
  
  let isCrit = isCritical;
  const combatContext = { 
    battleEngine: state?.battleEngine || state || {}, 
    attacker, 
    target: defender, 
    defender, 
    move 
  };

  if (checkDynamicProperty(attacker, state, 'always_critical', undefined, combatContext)) {
    isCrit = true;
  }
  if (isCrit && checkDynamicProperty(defender, state, 'critical_immunity')) {
    isCrit = false;
  }
  
  // Support both custom homebrew moves (base_power) and official database moves (power)
  let power = move.base_power !== undefined ? move.base_power : move.power;
  const powerOverride = getMovePassiveParams(attacker, move, state, 'move_override').find(p => p.base_power)?.base_power;
  if (powerOverride) power = powerOverride;
  if (!power || power === 0) return 0; // Status moves or missing power

  const attackerHasUnaware = checkDynamicProperty(attacker, state, 'ignore_stat_stages', { target: 'opponent' }, combatContext);
  const defenderHasUnaware = checkDynamicProperty(defender, state, 'ignore_stat_stages', { target: 'opponent' }, combatContext);

  const ignoreAttackerStages = defenderHasUnaware;
  const ignoreDefenderStages = attackerHasUnaware;
  
  // 2. Determine attacking and defending stats based on move category
  const overrideDefendingStatAction = rules.find(r => r.actions.some(a => a.id === 'override_defending_stat'))?.actions.find(a => a.id === 'override_defending_stat');
  const customDefenseStat = overrideDefendingStatAction?.parameters?.stat;

  let attackStat: number, defenseStat: number;
  if (move.category === 'physical') {
    const scaleByStatAction = rules.find(r => r.actions.some(a => a.id === 'scale_by_stat'))
      ?.actions.find(a => a.id === 'scale_by_stat');
    const offenseStatToUse = scaleByStatAction?.parameters?.stat || 'attack';
    attackStat = getEffectiveStat(
      attacker, 
      offenseStatToUse, 
      combatContext, 
      isCrit, 
      false,
      ignoreAttackerStages
    );
    defenseStat = getEffectiveStat(defender, customDefenseStat || 'defense', combatContext, isCrit, true, ignoreDefenderStages);
  } else if (move.category === 'special') {
    attackStat = getEffectiveStat(attacker, 'special-attack', combatContext, isCrit, false, ignoreAttackerStages);
    defenseStat = getEffectiveStat(defender, customDefenseStat || 'special-defense', combatContext, isCrit, true, ignoreDefenderStages);
  } else {
    // Status moves do 0 direct damage
    return 0;
  }

  // Prevent division by zero
  if (defenseStat <= 0) defenseStat = 1;

  // 3. Check for STAB (Same Type Attack Bonus)
  const attackerTypes = attacker.types ? attacker.types.map(t => t.toLowerCase()) : [];
  const modifiedMoveType = getModifiedMoveType(attacker, move.type || 'Normal', state);
  const isStab = modifiedMoveType && attackerTypes.includes(modifiedMoveType.toLowerCase());
  const stabMultiplier = isStab 
    ? getDynamicStabMultiplier(attacker, state, combatContext, BattleConstants.DEFAULT_STAB_MULTIPLIER) 
    : 1.0;

  const activeWeather = weather || state?.battleEngine?.weather || state?.session?.field_effects?.weather || '';
  const weatherMultiplier = fieldMultiplier(WeatherMechanics, activeWeather, 'multiply_damage', attacker, combatContext);

  const activeTerrain = state?.battleEngine?.terrain || state?.session?.field_effects?.terrain || '';
  const terrainMultiplier = fieldMultiplier(TerrainMechanics, activeTerrain, 'multiply_damage', attacker, combatContext);

  const passiveDamageMult = getPassiveDamageMultiplier(attacker, defender, move, state, typeMultiplier, isCrit);

  // 4. Core Formula (Data-Driven)
  const otherMult = otherMultipliers * weatherMultiplier * terrainMultiplier * passiveDamageMult;
  const finalDamage = evaluateMathExpression(FormulaConstants.DAMAGE_FORMULA.formula, {
    level: attacker.level || 50,
    power: power,
    attack: attackStat,
    defense: defenseStat,
    random,
    stab: stabMultiplier,
    type: typeMultiplier,
    other: otherMult
  });

  return Math.floor(finalDamage);
}

function checkWonderRoomSwap(state: any): boolean {
  if (!state) return false;
  const session = state.session || state;
  const room = (state?.battleEngine?.room || session?.field_effects?.room || session?.room || '').toLowerCase();
  if (room) {
    const rules = RoomMechanics[room] || [];
    for (const rule of rules) {
      if (rule.event?.id === 'passive') {
        const context = { session, battleEngine: state.battleEngine || state, ...state };
        if (evaluateAllConditions(rule.conditions, {} as any, context)) {
          for (const action of rule.actions) {
            if (action.id === 'swap_defenses') {
              return true;
            }
          }
        }
      }
    }
  }
  return false;
}

/**
 * Calculates the effective stat by applying level scaling, nature modifiers, stat stages (-6 to +6), status multipliers, and passive multipliers
 * @param pokemon - The Pokemon object
 * @param statName - The name of the stat (e.g., 'attack', 'defense')
 * @param state - The optional battle state for context-dependent passive multipliers
 * @param isCritical - Whether the calculation is for a critical hit
 * @param isDefense - Whether this is a defending stat
 * @param ignoreStatStages - If true, ignores the pokemon's stat stages (for Unaware)
 * @returns The effective stat number
 */
export function getEffectiveStat(
  pokemon: { 
    base_stats: Record<string, number>; 
    stat_stages?: Record<string, number>; 
    level?: number; 
    nature?: string; 
    types?: string[]; 
    [key: string]: any 
  }, 
  statName: string, 
  state?: any,
  isCritical: boolean = false,
  isDefense: boolean = false,
  ignoreStatStages: boolean = false
): number {
  let targetStatName = statName;
  const isSwapDefenses = checkWonderRoomSwap(state);
  if (isSwapDefenses) {
    if (statName.toLowerCase() === 'defense') {
      targetStatName = 'special-defense';
    } else if (['special-defense', 'special_defense', 'sp. def', 'sp-def', 'sp.def', 'special defense'].includes(statName.toLowerCase())) {
      targetStatName = 'defense';
    }
  }

  const baseValue = pokemon.base_stats[targetStatName] || 1;
  const level = pokemon.level;
  
  let scaledBase = baseValue;
  if (level !== undefined && level !== null) {
    if (targetStatName.toLowerCase() === 'hp') {
      scaledBase = evaluateMathExpression(FormulaConstants.STAT_HP_FORMULA.formula, {
        base: baseValue,
        level: level
      });
    } else {
      const nature = pokemon.nature || 'Hardy';
      const natureInfo = NATURE_MODIFIERS[nature] || NATURE_MODIFIERS['Hardy'] || { up: 'none', down: 'none' };
      
      const normalize = (s: string) => s.toLowerCase().trim();
      const up = normalize(natureInfo.up);
      const down = normalize(natureInfo.down);
      const target = normalize(targetStatName);
      
      let natureMult = 1.0;
      if (up === target) natureMult = 1.1;
      else if (down === target) natureMult = 0.9;
      
      scaledBase = evaluateMathExpression(FormulaConstants.STAT_OTHER_FORMULA.formula, {
        base: baseValue,
        level: level,
        nature: natureMult
      });
    }
  }

  const getStage = (stages: Record<string, number> | undefined, key: string) => {
    if (!stages) return 0;
    const lowerKey = key.toLowerCase();
    
    for (const [k, v] of Object.entries(stages)) {
      const kl = k.toLowerCase().trim();
      if (kl === lowerKey) return v;
      if (lowerKey === 'attack' && (kl === 'atk' || kl === 'attack')) return v;
      if (lowerKey === 'defense' && (kl === 'def' || kl === 'defense')) return v;
      if (lowerKey === 'special-attack' && (kl === 'sp-atk' || kl === 'sp. atk' || kl === 'sp.atk' || kl === 'special-attack' || kl === 'special attack')) return v;
      if (lowerKey === 'special-defense' && (kl === 'sp-def' || kl === 'sp. def' || kl === 'sp.def' || kl === 'special-defense' || kl === 'special defense')) return v;
      if (lowerKey === 'speed' && (kl === 'spe' || kl === 'speed')) return v;
    }
    return 0;
  };

  let stage = ignoreStatStages ? 0 : getStage(pokemon.stat_stages, targetStatName);
  
  if (isCritical) {
    if (!isDefense && stage < 0) {
      stage = 0;
    } else if (isDefense && stage > 0) {
      stage = 0;
    }
  }

  let stageMultiplier = 1;
  const isAccEva = ['accuracy', 'evasion'].includes(targetStatName.toLowerCase());
  
  if (isAccEva) {
    if (stage > 0) {
      stageMultiplier = evaluateMathExpression(FormulaConstants.STAGE_ACC_EVA_POS.formula, { stage });
    } else if (stage < 0) {
      stageMultiplier = evaluateMathExpression(FormulaConstants.STAGE_ACC_EVA_NEG.formula, { stage });
    }
  } else {
    if (stage > 0) {
      stageMultiplier = evaluateMathExpression(FormulaConstants.STAGE_COMBAT_POS.formula, { stage });
    } else if (stage < 0) {
      stageMultiplier = evaluateMathExpression(FormulaConstants.STAGE_COMBAT_NEG.formula, { stage });
    }
  }
  
  const passiveMultiplier = getPassiveStatMultiplier(pokemon, state, targetStatName);

  const fieldContext = { session: state?.session || state, battleEngine: state?.battleEngine || state };
  const isTargetStat = (p: any) => normalizeStatName(p?.stat || '') === normalizeStatName(targetStatName);
  const activeWeather = state?.battleEngine?.weather || state?.session?.field_effects?.weather || state?.weather || '';
  const activeTerrain = state?.battleEngine?.terrain || state?.session?.field_effects?.terrain || state?.terrain || '';
  const fieldStatMultiplier =
    fieldMultiplier(WeatherMechanics, activeWeather, 'multiply_stat', pokemon, fieldContext, isTargetStat) *
    fieldMultiplier(TerrainMechanics, activeTerrain, 'multiply_stat', pokemon, fieldContext, isTargetStat);
  
  return Math.floor(scaledBase * stageMultiplier * passiveMultiplier * fieldStatMultiplier);
}

const normalizeStatName = (s: string) => {
  const val = s.toLowerCase().trim();
  if (val === 'special-attack' || val === 'special_attack' || val === 'sp. atk' || val === 'sp-atk' || val === 'sp.atk' || val === 'special attack') return 'spatk';
  if (val === 'special-defense' || val === 'special_defense' || val === 'sp. def' || val === 'sp-def' || val === 'sp.def' || val === 'special defense') return 'spdef';
  return val.replace(/[^a-z]/g, '');
};

/**
 * Product of the `multiplier` on a weather's or terrain's passive actions with this id,
 * for rules whose conditions hold for the Pokémon (and whose parameters pass `matches`).
 */
function fieldMultiplier(
  mechanics: Record<string, any[]>,
  fieldName: string,
  actionId: string,
  pokemon: any,
  context: any,
  matches: (params: any) => boolean = () => true
): number {
  let mult = 1.0;
  if (!fieldName) return mult;
  for (const rule of mechanics[fieldName.toLowerCase()] || []) {
    if (rule.event?.id !== 'passive' || !evaluateAllConditions(rule.conditions, pokemon, context)) continue;
    for (const action of rule.actions) {
      if (action.id === actionId && action.parameters?.multiplier !== undefined && matches(action.parameters)) {
        mult *= parseFloat(action.parameters.multiplier);
      }
    }
  }
  return mult;
}

/**
 * Damage one attack deals to one target, as the DM resolves it by hand (intercept flow):
 * applies type changes (e.g. Aerilate), type effectiveness and the critical-hit multiplier.
 */
export function calculateAttackDamage(
  attacker: AttackingStatsData,
  target: DefendingStatsData,
  move: { category: string; type: string; power: number },
  isCrit: boolean,
  state?: any,
  random: number = 1
): { damage: number; multiplier: number } {
  const moveType = getModifiedMoveType(attacker, move.type, state);
  const multiplier = getTypeMultiplier(moveType, target.types || []);
  let damage = calculateBaseRawDamage(
    attacker,
    target,
    { category: move.category, type: moveType, originalType: move.type, power: move.power },
    multiplier,
    1,
    undefined,
    isCrit,
    state,
    random
  );
  if (isCrit) {
    damage = Math.floor(damage * evaluateMathExpression(FormulaConstants.CRITICAL_HIT_MULTIPLIER.formula, {}));
  }
  return { damage, multiplier };
}
