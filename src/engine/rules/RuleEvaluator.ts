export interface CombatantState {
  id: string;
  name: string;
  level: number;
  types: string[];
  current_hp: number;
  max_hp: number;
  base_stats: {
    hp: number;
    attack: number;
    defense: number;
    "special-attack": number;
    "special-defense": number;
    speed: number;
    [key: string]: number;
  };
  status_conditions: Array<{ type: string; turns_active?: number; is_volatile?: boolean }>;
  stat_stages: Record<string, number>;
  side?: 'player' | 'opponent';
  ability_id?: string;
  held_item_id?: string | null;
  [key: string]: any;
}

export interface RuleBlock {
  event: {
    id: string;
    parameters?: Record<string, any>;
  };
  conditions: Array<{
    id: string;
    parameters?: Record<string, any>;
  }>;
  actions: Array<{
    id: string;
    parameters?: Record<string, any>;
  }>;
}

export interface EvaluationContext {
  battleEngine: any; // Refers to BattleEngine instance
  attacker?: CombatantState;
  target?: CombatantState;
  defender?: CombatantState;
  move?: any;
  damage_dealt?: number;
  damage_taken?: number;
  [key: string]: any;
}

export interface RuleExecutionResult {
  badges: string[];
  damageDealt: Array<{ targetId: string; amount: number; isFlat: boolean }>;
  healingApplied: Array<{ targetId: string; amount: number }>;
  statModifications: Array<{ targetId: string; stat: string; stages: number }>;
  statusApplications: Array<{ targetId: string; status: string }>;
}

/**
 * Parses and evaluates mathematical expressions and variables in homebrew rules.
 * Supports formulas like "[user.max_hp] * 1/16", "[user.level] * 2", "1d6", "10", etc.
 */
export function evaluateFormula(formula: string, user: CombatantState, target?: CombatantState, context?: EvaluationContext): number {
  if (!formula) return 0;
  let parsed = formula.trim();

  // 1. Substitute variables
  parsed = parsed.replace(/\[user\.level\]/g, String(user.level || 1));
  parsed = parsed.replace(/\[user\.max_hp\]/g, String(user.max_hp || 1));
  if (target) {
    parsed = parsed.replace(/\[target\.max_hp\]/g, String(target.max_hp || 1));
  }
  if (context) {
    if (context.damage_dealt !== undefined) {
      parsed = parsed.replace(/\[damage_dealt\]/g, String(context.damage_dealt));
    }
    if (context.damage_taken !== undefined) {
      parsed = parsed.replace(/\[damage_taken\]/g, String(context.damage_taken));
    }
  }

  // 2. Parse D&D Dice Notation (e.g. 1d6, 2d8)
  const diceRegex = /(\d+)d(\d+)/i;
  let match;
  while ((match = diceRegex.exec(parsed)) !== null) {
    const numDice = parseInt(match[1]);
    const diceSides = parseInt(match[2]);
    let totalRoll = 0;
    for (let i = 0; i < numDice; i++) {
      // Simulate physical roll: return average or random
      // For VTT simulation, we can simulate actual randomness
      totalRoll += Math.floor(Math.random() * diceSides) + 1;
    }
    parsed = parsed.replace(match[0], String(totalRoll));
  }

  // 3. Math expression evaluation
  try {
    // Sanitize input to only permit numbers, basic operators (+, -, *, /, .), and whitespace
    const sanitized = parsed.replace(/[^0-9+\-*/().\s]/g, '');
    if (sanitized) {
      // Safe evaluation using Function
      const evaluator = new Function(`return ${sanitized};`);
      const result = evaluator();
      return isNaN(result) ? 0 : Math.floor(result);
    }
  } catch (e) {
    console.error(`Failed to evaluate custom formula: ${formula}`, e);
  }

  // Fallback to integer conversion if simple
  const intVal = parseInt(parsed);
  return isNaN(intVal) ? 0 : intVal;
}

/**
 * Resolves targets based on the selected targets ID.
 */
export function resolveTargets(targetId: string, user: CombatantState, context: EvaluationContext): CombatantState[] {
  switch (targetId) {
    case 'self':
      return [user];
    case 'target':
    case 'defender':
      return context.target ? [context.target] : (context.defender ? [context.defender] : []);
    case 'attacker':
      return context.attacker ? [context.attacker] : [];
    default: {
      const engine = context.battleEngine;
      if (!engine) return [user];

      const userSide = user.side || 'player';
      if (targetId === 'all_allies') {
        return engine.combatants.filter((c: CombatantState) => c.side === userSide);
      }
      if (targetId === 'all_enemies') {
        const enemySide = userSide === 'opponent' ? 'player' : 'opponent';
        return engine.combatants.filter((c: CombatantState) => c.side === enemySide);
      }
      if (targetId === 'everyone') {
        return engine.combatants;
      }
      return [user];
    }
  }
}

/**
 * Checks if a condition is satisfied.
 */
export function evaluateCondition(cond: { id: string; parameters?: Record<string, any> }, user: CombatantState, context: EvaluationContext): boolean {
  const params = cond.parameters || {};
  
  switch (cond.id) {
    case 'check_type': {
      const selector = params.target || 'self';
      const resolved = resolveTargets(selector, user, context)[0];
      if (!resolved) return false;
      const operandType = (params.type_value || '').toLowerCase();
      const hasType = resolved.types.map(t => t.toLowerCase()).includes(operandType);
      return params.operator === 'Not Equal To' ? !hasType : hasType;
    }

    case 'check_weather': {
      const activeWeather = (context.battleEngine?.weather || 'clear').toLowerCase();
      const expectedWeather = (params.weather_value || 'clear').toLowerCase();
      const matches = activeWeather === expectedWeather;
      return params.operator === 'Not Equal To' ? !matches : matches;
    }

    case 'check_status': {
      const selector = params.target || 'self';
      const resolved = resolveTargets(selector, user, context)[0];
      if (!resolved) return false;
      
      const conditions = resolved.status_conditions || [];
      const hasAny = conditions.length > 0;
      
      if (params.operator === 'Any Status') {
        return hasAny;
      } else if (params.operator === 'No Status') {
        return !hasAny;
      } else if (params.operator === 'Specific Status') {
        const expected = (params.status_value || '').toLowerCase();
        return conditions.some(c => c.type.toLowerCase() === expected);
      }
      return false;
    }

    default:
      return true;
  }
}

/**
 * Parses and executes a rule block, generating VTT updates and state alterations.
 */
export function evaluateRuleBlock(
  rule: RuleBlock,
  user: CombatantState,
  context: EvaluationContext
): RuleExecutionResult {
  const result: RuleExecutionResult = {
    badges: [],
    damageDealt: [],
    healingApplied: [],
    statModifications: [],
    statusApplications: []
  };

  // 1. Evaluate all conditions (ALL must be true)
  if (rule.conditions && rule.conditions.length > 0) {
    for (const cond of rule.conditions) {
      if (!evaluateCondition(cond, user, context)) {
        return result; // Condition failed, halt rule execution
      }
    }
  }

  // 2. Execute all actions
  if (rule.actions && rule.actions.length > 0) {
    for (const action of rule.actions) {
      const params = action.parameters || {};
      const targetSelector = params.target || 'target';
      const targets = resolveTargets(targetSelector, user, context);

      switch (action.id) {
        case 'deal_damage': {
          const dmgFormula = params.amount || '0';
          const isPercent = params.damage_type === 'Percent Max HP';
          
          for (const t of targets) {
            const rawAmount = evaluateFormula(dmgFormula, user, t, context);
            const finalDmg = isPercent ? Math.floor((t.max_hp * rawAmount) / 100) : rawAmount;
            
            result.damageDealt.push({
              targetId: t.id,
              amount: finalDmg,
              isFlat: params.damage_type === 'Flat HP' || isPercent
            });
          }
          break;
        }

        case 'restore_hp': {
          const healFormula = params.amount || '0';
          const isPercent = params.heal_type === 'Percent Max HP';
          const isDmgPercent = params.heal_type === 'Percent of Damage Dealt';

          for (const t of targets) {
            let finalHeal = 0;
            if (isDmgPercent && context.damage_dealt !== undefined) {
              const pct = evaluateFormula(healFormula, user, t, context);
              finalHeal = Math.floor((context.damage_dealt * pct) / 100);
            } else {
              const rawAmount = evaluateFormula(healFormula, user, t, context);
              finalHeal = isPercent ? Math.floor((t.max_hp * rawAmount) / 100) : rawAmount;
            }

            result.healingApplied.push({
              targetId: t.id,
              amount: finalHeal
            });
          }
          break;
        }

        case 'modify_stat': {
          let stat = (params.stat || 'Attack').toLowerCase();
          if (stat === 'sp. atk' || stat === 'sp. attack' || stat === 'special-atk') {
            stat = 'special-attack';
          } else if (stat === 'sp. def' || stat === 'sp. defense' || stat === 'special-def') {
            stat = 'special-defense';
          }
          const stages = parseInt(params.stages) || 0;
          for (const t of targets) {
            result.statModifications.push({
              targetId: t.id,
              stat,
              stages
            });
          }
          break;
        }

        case 'apply_status': {
          const status = params.status_name || '';
          const chance = params.chance !== undefined ? parseInt(params.chance) : 100;
          
          if (Math.random() * 100 <= chance && status) {
            for (const t of targets) {
              result.statusApplications.push({
                targetId: t.id,
                status
              });
            }
          }
          break;
        }

        case 'display_badge': {
          const badgeText = params.text || '[EFFECT ACTIVATED]';
          // Replace brackets with context-replaced text
          let replacedText = badgeText.replace(/\[user\.name\]/g, user.name);
          if (context.target) {
            replacedText = replacedText.replace(/\[target\.name\]/g, context.target.name);
          }
          result.badges.push(replacedText);
          break;
        }
      }
    }
  }

  return result;
}

/**
 * Central event broadcaster. Gathers rules from combatants and moves,
 * checks matches, and applies state mutations.
 */
export function broadcastBattleEvent(
  engine: any,
  eventName: string,
  eventContext: Omit<EvaluationContext, 'battleEngine'>
): RuleExecutionResult[] {
  const fullContext: EvaluationContext = {
    ...eventContext,
    battleEngine: engine
  };

  const allResults: RuleExecutionResult[] = [];

  // Gather combatants who have active homebrew configurations
  for (const combatant of engine.combatants) {
    // 1. Check Custom Abilities
    if (combatant.custom_ability?.triggers) {
      for (const rule of combatant.custom_ability.triggers) {
        if (rule.event?.id === eventName) {
          const res = evaluateRuleBlock(rule, combatant, fullContext);
          allResults.push(res);
        }
      }
    }

    // 2. Check Custom Held Items
    if (combatant.custom_held_item?.triggers) {
      for (const rule of combatant.custom_held_item.triggers) {
        if (rule.event?.id === eventName) {
          const res = evaluateRuleBlock(rule, combatant, fullContext);
          allResults.push(res);
        }
      }
    }
  }

  // 3. Check Active Move (if connecting)
  if (eventName === 'on_attack_hit' && fullContext.move?.triggers) {
    const attacker = fullContext.attacker || fullContext.target;
    if (attacker) {
      for (const rule of fullContext.move.triggers) {
        if (rule.event?.id === eventName) {
          const res = evaluateRuleBlock(rule, attacker, fullContext);
          allResults.push(res);
        }
      }
    }
  }

  // Apply mutations directly back to engine state
  for (const res of allResults) {
    // Apply damage
    for (const dmg of res.damageDealt) {
      const target = engine.combatants.find((c: CombatantState) => c.id === dmg.targetId);
      if (target) {
        target.current_hp = Math.max(0, target.current_hp - dmg.amount);
      }
    }

    // Apply healing
    for (const heal of res.healingApplied) {
      const target = engine.combatants.find((c: CombatantState) => c.id === heal.targetId);
      if (target) {
        target.current_hp = Math.min(target.max_hp, target.current_hp + heal.amount);
      }
    }

    // Apply stat adjustments
    for (const mod of res.statModifications) {
      const target = engine.combatants.find((c: CombatantState) => c.id === mod.targetId);
      if (target) {
        target.stat_stages = target.stat_stages || {};
        const currentStage = target.stat_stages[mod.stat] || 0;
        target.stat_stages[mod.stat] = Math.max(-6, Math.min(6, currentStage + mod.stages));
      }
    }

    // Apply status conditions
    for (const app of res.statusApplications) {
      const target = engine.combatants.find((c: CombatantState) => c.id === app.targetId);
      if (target) {
        target.status_conditions = target.status_conditions || [];
        // Prevent duplicate major status conditions
        const isMajor = ['asleep', 'frozen', 'paralyzed', 'poisoned', 'badly poisoned', 'burned'].includes(app.status.toLowerCase());
        const hasMajor = target.status_conditions.some((sc: any) => 
          ['asleep', 'frozen', 'paralyzed', 'poisoned', 'badly poisoned', 'burned'].includes(sc.type.toLowerCase())
        );

        if (!isMajor || !hasMajor) {
          target.status_conditions.push({
            type: app.status,
            turns_active: 0,
            is_volatile: ['confused', 'flinch', 'infatuated'].includes(app.status.toLowerCase())
          });
        }
      }
    }
  }

  return allResults;
}
