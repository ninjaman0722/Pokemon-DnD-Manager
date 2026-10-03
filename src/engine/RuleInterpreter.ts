import { formatAbilityName, isImmuneToStatus, doesAttackerBypassAbilities, evaluateStatStageReduction, hasShieldDustEffect, isCombatantLevitating, checkDynamicProperty, resolveCustomAbilityLog, getPassiveActionParameters, getAbilityStatusOverrideKey, getModifiedMoveType, getModifiedMovePriority } from './CombatantProperties';
import { calculateBaseRawDamage, getEffectiveStat } from './DamageCalculator';
import { MoveMechanics } from './data/MoveMechanics';
import { getTypeMultiplier } from './TypeDictionary';
import { AbilityMechanics } from './data/abilities';
const MAX_DICE = 100;

export interface Rule {
  event: { id: string; parameters: any };
  conditions: Array<{ id: string; parameters: any; group?: number }>;
  actions: Array<{ id: string; parameters: any }>;
}

export interface InterpreterContext {
  attacker: any; // user of the rule
  target?: any; // the specific target of the event
  defender?: any; // the defender/target of the move
  move?: any; // the move being used
  activeCombatants: any[];
  session: any;
  actionDetails?: any; // specific details from the event (e.g., damageDealt, source)
  dmOverrides?: Record<string, any>;
  eventId?: string;
  isHazard?: boolean;
  typeMultiplier?: number;
  isCritical?: boolean;
  damage_taken?: number;
  damageType?: string;
  calculated_damage?: number;
  damage?: number;
}

export interface RuleExecutionResult {
  logs: string[];
  hpUpdates: Record<string, number>;
  statusUpdates: Record<string, any[]>;
  statStageUpdates: Record<string, Record<string, number>>;
  skipTurn?: boolean;
}



export class RuleInterpreter {
  
  /**
   * Main entry point to evaluate a set of rules against a specific event.
   */
  static evaluate(eventId: string, rules: Rule[], context: InterpreterContext): RuleExecutionResult {
    const result: RuleExecutionResult = {
      logs: [],
      hpUpdates: {},
      statusUpdates: {},
      statStageUpdates: {}
    };
    context.eventId = eventId;

    // Filter rules that match the triggering event
    const matchedRules = rules.filter(r => r.event.id === eventId);
    
    for (const rule of matchedRules) {
      if (!this.checkEventParameters(rule.event, context)) continue;
      
      let allConditionsMet = true;
      if (rule.conditions && rule.conditions.length > 0) {
        const groups: Record<number, any[]> = {};
        for (const cond of rule.conditions) {
          const groupId = cond.group || 0;
          if (!groups[groupId]) groups[groupId] = [];
          groups[groupId].push(cond);
        }

        let anyGroupPassed = false;
        for (const groupId in groups) {
          const groupConditions = groups[groupId];
          let groupPassed = true;
          for (const cond of groupConditions) {
            if (!this.evaluateCondition(cond, context)) {
              groupPassed = false;
              break;
            }
          }
          if (groupPassed) {
            anyGroupPassed = true;
            break;
          }
        }
        allConditionsMet = anyGroupPassed;
      }

      if (allConditionsMet) {
        for (const action of rule.actions) {
          this.executeAction(action, context, result);
        }
      }
    }

    return result;
  }

  // --- INTERNAL ---

  private static checkEventParameters(event: { id: string, parameters: any }, context: InterpreterContext): boolean {
    const p = event.parameters;
    if (event.id === 'on_attack_hit' && p?.move_type && p.move_type !== 'Any') {
      const actualType = context.actionDetails?.moveCategory || context.move?.category;
      if (actualType && actualType.toLowerCase() !== p.move_type.toLowerCase()) {
        return false;
      }
    }
    if (event.id === 'on_damage_taken' && p?.damage_type && p.damage_type !== 'Any') {
      const isPhysical = (context.move?.category || context.actionDetails?.moveCategory || '').toLowerCase() === 'physical';
      if (p.damage_type.toLowerCase() === 'physical' && !isPhysical) {
        return false;
      }
      if (p.damage_type.toLowerCase() === 'special' && isPhysical) {
        return false;
      }
    }
    if (event.id === 'on_hp_drops_below' && p?.threshold) {
      const percent = (context.attacker.current_hp / context.attacker.max_hp) * 100;
      let threshold = p.threshold;
      const engineContext = { session: context.session, battleEngine: { weather: context.session?.field_effects?.weather || 'Clear', combatants: context.activeCombatants } };
      if (threshold === 25 && checkDynamicProperty(context.attacker, engineContext, 'gluttony_active')) {
        threshold = 50;
      }
      if (percent > threshold) return false;
    }
    return true;
  }

  private static evaluateCondition(condition: { id: string, parameters: any }, context: InterpreterContext): boolean {
    const p = condition.parameters;
    const targetEntity = this.resolveTarget(p.target || 'self', context);
    if (!targetEntity) return false;

    if (condition.id === 'check_type') {
      const hasType = targetEntity.types?.some((t: string) => t.toLowerCase() === p.type_value?.toLowerCase());
      return p.operator === 'Equal To' ? hasType : !hasType;
    }
    
    if (condition.id === 'check_species') {
      const expected = (p.species_id || '').toLowerCase();
      const targetsToCheck = this.resolveAllTargets(p.target || 'self', context);
      if (targetsToCheck.length === 0) return false;
      const hasMatch = targetsToCheck.some(t => (t.species_id || '').toLowerCase() === expected);
      return p.operator === 'Not Equal To' ? !hasMatch : hasMatch;
    }
    
    if (condition.id === 'check_weather') {
      const activeWeather = (context.session?.field_effects?.weather || context.session?.weather || (context as any).weather || 'none').toLowerCase();
      const expected = (p.value || p.weather_value || 'none').toLowerCase();
      let matches = activeWeather === expected;
      if (expected === 'sun' || expected === 'sunny') {
        matches = ['sun', 'sunny', 'harsh sunlight', 'harsh-sunlight', 'drought'].includes(activeWeather);
      } else if (expected === 'rain' || expected === 'rainy') {
        matches = ['rain', 'rainy', 'heavy rain', 'heavy-rain', 'drizzle'].includes(activeWeather);
      } else if (expected === 'sandstorm') {
        matches = ['sandstorm', 'sand'].includes(activeWeather);
      } else if (expected === 'hail' || expected === 'snow') {
        matches = ['hail', 'snow', 'snowy', 'chilly-reception'].includes(activeWeather);
      }
      return p.operator === 'Equal To' ? matches : !matches;
    }

    if (condition.id === 'check_combatant_field') {
      const fieldVal = targetEntity[p.field];
      const op = p.operator;
      const expected = p.value;

      if (op === 'True') return fieldVal === true;
      if (op === 'False') return fieldVal === false || fieldVal === undefined || fieldVal === null;
      if (op === 'Null') return fieldVal === null || fieldVal === undefined;
      if (op === 'Not Null') return fieldVal !== null && fieldVal !== undefined;

      const strVal = String(fieldVal || '').toLowerCase();
      const strExp = String(expected || '').toLowerCase();
      if (op === 'Not Equal To') return strVal !== strExp;
      return strVal === strExp;
    }

    if (condition.id === 'check_terrain') {
      const activeTerrain = (context.session?.field_effects?.terrain || 'none').toLowerCase();
      const expectedTerrain = (p.value || p.terrain_value || 'none').toLowerCase();
      const matches = activeTerrain === expectedTerrain;
      return p.operator === 'Equal To' ? matches : !matches;
    }

    if (condition.id === 'check_attacker_is_ally') {
      if (!context.attacker) return false;
      const isAlly = context.attacker.side === targetEntity.side && context.attacker.id !== targetEntity.id;
      return p.operator === 'Not Equal To' ? !isAlly : isAlly;
    }

    if (condition.id === 'check_target_is_ally') {
      const target = context.target || context.defender;
      if (!target) return false;
      const isAlly = target.side === targetEntity.side && target.id !== targetEntity.id;
      return p.operator === 'Not Equal To' ? !isAlly : isAlly;
    }

    if (condition.id === 'check_target_is_self') {
      const target = context.target || context.defender;
      if (!target) return false;
      const isSelf = target.id === targetEntity.id;
      return p.operator === 'Not Equal To' ? !isSelf : isSelf;
    }

    if (condition.id === 'check_attacker_is_enemy') {
      if (!context.attacker) return false;
      const isEnemy = context.attacker.side !== targetEntity.side;
      return p.operator === 'Not Equal To' ? !isEnemy : isEnemy;
    }

    if (condition.id === 'check_target_relationship') {
      const target = context.target || context.defender;
      if (!target) return false;
      const rel = p.value;
      let matches = false;
      if (rel === 'Self') {
        matches = target.id === targetEntity.id;
      } else if (rel === 'Ally') {
        matches = target.side === targetEntity.side && target.id !== targetEntity.id;
      } else if (rel === 'Self or Ally') {
        matches = target.side === targetEntity.side;
      }
      return p.operator === 'Not Equal To' ? !matches : matches;
    }

    if (condition.id === 'check_move_priority') {
      const moveObj = context.actionDetails?.move || context.session?.active_move || context.move || {};
      const priority = getModifiedMovePriority(context.attacker, moveObj, context.session);
      const targetVal = p.value !== undefined ? p.value : 0;
      const op = (p.operator || '').toLowerCase().trim().replace(/\s+/g, ' ');
      if (op === 'less than') return priority < targetVal;
      if (op === 'greater than') return priority > targetVal;
      if (op === 'less than or equal to' || op === '<=') return priority <= targetVal;
      if (op === 'greater than or equal to' || op === '>=') return priority >= targetVal;
      return priority === targetVal;
    }

    if (condition.id === 'check_damage_category') {
      const isIndirect = context.isHazard === true ||
        (context.move?.category || '').toLowerCase() === 'status' ||
        (context.actionDetails?.damageType || '').toLowerCase() === 'indirect' ||
        (context.damageType || '').toLowerCase() === 'indirect' ||
        (!context.move && !context.actionDetails?.move);
      const expected = (p.value || p.category || 'attack move').toLowerCase().trim().replace(/[\s_()&-]+/g, '');
      
      let matches = false;
      if (['direct', 'attack', 'attackmove'].includes(expected)) {
        matches = !isIndirect;
      } else if (['indirect', 'nonattack', 'nonattackindirect', 'passive'].includes(expected)) {
        matches = isIndirect;
      }
      
      return p.operator === 'Not Equal To' ? !matches : matches;
    }

    if (condition.id === 'check_damage_will_ko') {
      const damage = context.calculated_damage !== undefined ? context.calculated_damage :
        (context.damage !== undefined ? context.damage :
        (context.damage_taken !== undefined ? context.damage_taken :
        (context.actionDetails?.damage !== undefined ? context.actionDetails.damage :
        (context.actionDetails?.damageTaken !== undefined ? context.actionDetails.damageTaken : 0))));
      const target = context.target || context.defender || targetEntity;
      if (!target) return false;
      const currentHp = target.current_hp !== undefined ? target.current_hp : target.hp;
      return damage >= currentHp;
    }

    if (condition.id === 'check_move_effectiveness') {
      const typeMultiplier = context.typeMultiplier !== undefined ? context.typeMultiplier : (context.actionDetails?.typeMultiplier !== undefined ? context.actionDetails.typeMultiplier : 1.0);
      const targetVal = p.value !== undefined ? p.value : 1.0;
      const op = (p.operator || '').toLowerCase().trim().replace(/\s+/g, ' ');
      if (op === 'less than' || op === '<') return typeMultiplier < targetVal;
      if (op === 'greater than' || op === '>') return typeMultiplier > targetVal;
      if (op === 'less than or equal to' || op === '<=') return typeMultiplier <= targetVal;
      if (op === 'greater than or equal to' || op === '>=') return typeMultiplier >= targetVal;
      if (op === 'not equal to' || op === '!=') return typeMultiplier !== targetVal;
      return typeMultiplier === targetVal;
    }

    if (condition.id === 'check_status') {
      const statuses = targetEntity.status_conditions || [];
      if (p.operator === 'Any Status') return statuses.length > 0;
      if (p.operator === 'No Status') return statuses.length === 0;
      if (p.operator === 'Specific Status') {
        const expected = (p.status_value || '').toLowerCase();
        const isComatose = checkDynamicProperty(targetEntity, { session: context.session, battleEngine: { combatants: context.activeCombatants } }, 'comatose_status_treatment') ||
          ['comatose'].includes(targetEntity.ability_id?.toLowerCase() || '');
        if (isComatose && ['sleep', 'asleep'].includes(expected)) {
          return true;
        }
        const aliasMap: Record<string, string> = {
          'paralysis': 'paralyzed', 'paralyzed': 'paralysis',
          'sleep': 'asleep', 'asleep': 'sleep',
          'poison': 'poisoned', 'poisoned': 'poison',
          'confusion': 'confused', 'confused': 'confusion'
        };
        const hasSpecific = statuses.some((s: any) => {
          const actual = s.type.toLowerCase();
          return actual === expected || aliasMap[actual] === expected;
        });

        return hasSpecific;
      }
      if (p.operator === 'Not Equal To') {
        const expected = (p.status_value || '').toLowerCase();
        if (expected === 'no status' || expected === 'no_status') {
          return statuses.length > 0;
        }
        const aliasMap: Record<string, string> = {
          'paralysis': 'paralyzed', 'paralyzed': 'paralysis',
          'sleep': 'asleep', 'asleep': 'sleep',
          'poison': 'poisoned', 'poisoned': 'poison',
          'confusion': 'confused', 'confused': 'confusion'
        };
        const hasSpecific = statuses.some((s: any) => {
          const actual = s.type.toLowerCase();
          return actual === expected || aliasMap[actual] === expected;
        });
        return !hasSpecific;
      }
    }

    if (condition.id === 'check_hp_percent') {
      const pct = (targetEntity.current_hp / targetEntity.max_hp) * 100;
      let threshold = p.threshold !== undefined ? p.threshold : (p.value !== undefined ? p.value : 100);
      
      const engineContext = { session: context.session, battleEngine: { weather: context.session?.field_effects?.weather || 'Clear', combatants: context.activeCombatants } };
      if (threshold === 25 && checkDynamicProperty(targetEntity, engineContext, 'gluttony_active')) {
        threshold = 50;
      }
      
      if (p.operator === 'Less Than') return pct < threshold;
      if (p.operator === 'Greater Than') return pct > threshold;
      if (p.operator === 'Less Than or Equal To') return pct <= threshold;
      if (p.operator === 'Greater Than or Equal To') return pct >= threshold;
      return pct === threshold;
    }

    if (condition.id === 'check_stat_stage') {
      const stat = p.stat || 'Attack';
      const stage = p.stage !== undefined ? p.stage : 0;
      
      if (stat.toLowerCase() === 'any') {
        const stages = targetEntity.stat_stages || {};
        const statKeys = ['attack', 'defense', 'special-attack', 'special-defense', 'speed', 'accuracy', 'evasion'];
        for (const k of statKeys) {
          const currentStage = RuleInterpreter.getStatStageValue(stages, k);
          if (p.operator === 'Equal To' && currentStage === stage) return true;
          if (p.operator === 'Less Than' && currentStage < stage) return true;
          if (p.operator === 'Greater Than' && currentStage > stage) return true;
          if (p.operator === 'Less Than or Equal To' && currentStage <= stage) return true;
          if (p.operator === 'Greater Than or Equal To' && currentStage >= stage) return true;
          if (!p.operator && currentStage === stage) return true;
        }
        return false;
      }
      
      const currentStage = RuleInterpreter.getStatStageValue(targetEntity.stat_stages, stat);
      if (p.operator === 'Equal To') return currentStage === stage;
      if (p.operator === 'Less Than') return currentStage < stage;
      if (p.operator === 'Greater Than') return currentStage > stage;
      if (p.operator === 'Less Than or Equal To') return currentStage <= stage;
      if (p.operator === 'Greater Than or Equal To') return currentStage >= stage;
      return currentStage === stage;
    }

    if (condition.id === 'check_grounded') {
      const engineContext = { session: context.session, battleEngine: { weather: context.session?.field_effects?.weather || 'Clear', combatants: context.activeCombatants } };
      const isFloating = isCombatantLevitating(targetEntity, engineContext);
      return !isFloating;
    }

    if (condition.id === 'check_dynamic_property') {
      const selector = p.target || 'self';
      const targets = this.resolveAllTargets(selector, context);
      if (targets.length === 0) return false;
      const engineContext = { session: context.session, battleEngine: { weather: context.session?.field_effects?.weather || 'Clear', combatants: context.activeCombatants } };
      const expectedParams = p.expected_params;
      const hasProp = targets.some(target => checkDynamicProperty(target, engineContext, p.property_name, expectedParams));
      return p.operator === 'Equal To' ? hasProp : !hasProp;
    }

    if (condition.id === 'check_move_flag') {
      const moveObj = context.actionDetails?.move || context.session?.active_move || (context as any).move || {};
      const expectedFlag = (p.flag_value || '').toLowerCase().trim();
      const flags = moveObj.flags || [];
      let hasFlag = flags.map((f: string) => f.toLowerCase()).includes(expectedFlag);
      if (expectedFlag === 'contact' && flags.length === 0) {
        const cat = (moveObj.category || moveObj.damage_class || '').toLowerCase();
        if (cat === 'physical') {
          hasFlag = true;
        }
      }
      return p.operator === 'Not Equal To' ? !hasFlag : hasFlag;
    }

    if (condition.id === 'check_is_attacker') {
      const isAttacker = context.attacker ? targetEntity.id === context.attacker.id : false;
      return p.operator === 'Not Equal To' ? !isAttacker : isAttacker;
    }

    if (condition.id === 'check_is_target' || condition.id === 'check_is_defender') {
      const targetId = context.target?.id || context.defender?.id;
      const isTarget = targetId ? targetEntity.id === targetId : false;
      return p.operator === 'Not Equal To' ? !isTarget : isTarget;
    }

    if (condition.id === 'check_turns_on_field') {
      const actualTurns = targetEntity.turns_on_field || 0;
      const expectedTurns = p.turns !== undefined ? p.turns : 0;
      if (p.operator === 'Equal To') return actualTurns === expectedTurns;
      if (p.operator === 'Less Than') return actualTurns < expectedTurns;
      if (p.operator === 'Greater Than') return actualTurns > expectedTurns;
      if (p.operator === 'Less Than or Equal To') return actualTurns <= expectedTurns;
      if (p.operator === 'Greater Than or Equal To') return actualTurns >= expectedTurns;
      return actualTurns === expectedTurns;
    }

    if (condition.id === 'check_move_name') {
      const moveObj = context.actionDetails?.move || context.session?.active_move || (context as any).move || {};
      const expected = (p.value || '').toLowerCase().trim();
      const actual = (moveObj.name || moveObj.id || '').toLowerCase().trim();
      const matches = actual === expected;
      return p.operator === 'Not Equal To' ? !matches : matches;
    }

    if (condition.id === 'check_move_type') {
      const moveObj = context.actionDetails?.move || context.session?.active_move || (context as any).move || {};
      if (!moveObj) return false;
      const expected = (p.value || '').toLowerCase();
      if (p.move_property === 'Category') {
        const matches = (moveObj.category || '').toLowerCase() === expected;
        return p.operator === 'Not Equal To' ? !matches : matches;
      } else {
        const moveType = getModifiedMoveType(context.attacker, moveObj.type || 'Normal', context.session);
        const matches = moveType.toLowerCase() === expected;
        return p.operator === 'Not Equal To' ? !matches : matches;
      }
    }

    if (condition.id === 'check_original_move_type') {
      const moveObj = context.actionDetails?.move || context.session?.active_move || (context as any).move || {};
      if (!moveObj) return false;
      const expected = (p.value || '').toLowerCase();
      const origType = (moveObj.originalType || moveObj.type || 'Normal').toLowerCase();
      const matches = origType === expected;
      return p.operator === 'Not Equal To' ? !matches : matches;
    }

    if (condition.id === 'check_move_is_direct_damage') {
      const moveObj = context.actionDetails?.move || context.session?.active_move || (context as any).move || {};
      if (!moveObj) return false;
      const mName = (moveObj.id || moveObj.name || '').toLowerCase().trim().replace(/[\s_]+/g, '-');
      
      const directDamageMoves = [
        'bide', 'comeuppance', 'counter', 'dragon-rage', 'endeavor', 'final-gambit', 
        'guardian-of-alola', 'metal-burst', 'mirror-coat', 'natures-madness', 
        'night-shade', 'psywave', 'ruination', 'seismic-toss', 'shadow-half', 
        'sonic-boom', 'super-fang'
      ];
      
      let isDirect = directDamageMoves.includes(mName);
      if (!isDirect) {
        const rules = MoveMechanics[mName] || [];
        isDirect = rules.some((r: any) => r.actions?.some((a: any) => a.id === 'fixed_damage_move'));
      }
      
      return p.operator === 'Not Equal To' ? !isDirect : isDirect;
    }

    if (condition.id === 'check_ability') {
      const selector = p.target || 'self';
      const targets = this.resolveAllTargets(selector, context);
      if (targets.length === 0) return false;
      
      const expected = (p.value || '').toLowerCase().trim().replace(/[\s_]+/g, '-');
      const hasAbility = targets.some(tgt => {
        if (!tgt || tgt.current_hp <= 0) return false;
        if (tgt.ability_suppressed) return false;
        const abId = (tgt.ability_id || '').toLowerCase().trim().replace(/[\s_]+/g, '-');
        const customAbId = (tgt.custom_ability?.id || '').toLowerCase().trim().replace(/[\s_]+/g, '-');
        return abId === expected || customAbId === expected;
      });
      
      return p.operator === 'Equal To' ? hasAbility : !hasAbility;
    }

    if (condition.id === 'check_move_category') {
      const moveObj = context.actionDetails?.move || context.session?.active_move || (context as any).move || {};
      if (!moveObj) return false;
      const expected = (p.value || p.category_value || '').toLowerCase();
      if (expected === 'any') return p.operator !== 'Not Equal To';
      const actual = (moveObj.category || '').toLowerCase();
      const matches = actual === expected;
      return p.operator === 'Not Equal To' ? !matches : matches;
    }

    if (condition.id === 'check_move_action') {
      const moveObj = context.actionDetails?.move || context.session?.active_move || (context as any).move || {};
      const moveName = moveObj.name || moveObj.id || '';
      const targetActionId = p.action_id || '';
      const moveNameLower = moveName.toLowerCase().trim().replace(/[\s_]+/g, '-').replace(/'/g, '');
      const rules = MoveMechanics[moveNameLower] || [];
      let hasAction = false;
      for (const rule of rules) {
        for (const action of rule.actions) {
          if (action.id === targetActionId) {
            hasAction = true;
            break;
          }
        }
        if (hasAction) break;
      }
      return p.operator === 'Not Equal To' ? !hasAction : hasAction;
    }

    if (condition.id === 'check_move_secondary') {
      const moveObj = context.actionDetails?.move || context.session?.active_move || (context as any).move || {};
      const hasSecondary = (
        moveObj.rules?.some((r: any) => r.actions?.some((a: any) => a.parameters?.is_secondary === true)) ||
        (moveObj.meta?.ailment && moveObj.meta.ailment.name !== 'none') ||
        (moveObj.stat_changes && moveObj.stat_changes.length > 0) ||
        (moveObj.meta?.flinch_chance > 0)
      ) || false;
      return p.operator === 'Not Equal To' ? !hasSecondary : hasSecondary;
    }

    if (condition.id === 'check_is_last') {
      const combatants = context.activeCombatants || [];
      if (combatants.length <= 1) return true;
      let isLast = true;
      const userSpeed = targetEntity.stats?.speed || targetEntity.base_stats?.speed || targetEntity.speed || 0;
      for (const other of combatants) {
        if (other.id !== targetEntity.id && other.current_hp > 0) {
          const otherSpeed = other.stats?.speed || other.base_stats?.speed || other.speed || 0;
          if (userSpeed > otherSpeed) {
            isLast = false;
            break;
          }
        }
      }
      return p.operator === 'Not Equal To' ? !isLast : isLast;
    }

    if (condition.id === 'check_type_effectiveness') {
      const typeMultiplier = context.actionDetails?.typeMultiplier !== undefined ? context.actionDetails.typeMultiplier : (context.typeMultiplier !== undefined ? context.typeMultiplier : 1.0);
      if (p.operator === 'Super Effective') return typeMultiplier > 1.0;
      if (p.operator === 'Not Very Effective') return typeMultiplier < 1.0 && typeMultiplier > 0;
      if (p.operator === 'Immune') return typeMultiplier === 0;
      return typeMultiplier === 1.0;
    }

    if (condition.id === 'check_critical') {
      return context.actionDetails?.isCritical === true || context.isCritical === true;
    }

    if (condition.id === 'check_chance') {
      let chance = this.parseDynamicAmount(p.chance !== undefined ? p.chance : '100', context);
      const overrideKey = p.override_key;
      
      if (overrideKey === 'willWakeUp' && context.attacker) {
        const engineContext = { session: context.session, battleEngine: { weather: context.session?.field_effects?.weather || 'Clear', combatants: context.activeCombatants } };
        if (checkDynamicProperty(context.attacker, engineContext, 'early_bird_active')) {
          chance = chance * 2;
        }
      }

      let resultVal = false;
      
      const cacheKey = overrideKey ? `chance_result_${overrideKey}` : null;
      if (cacheKey && context.actionDetails && context.actionDetails[cacheKey] !== undefined) {
        resultVal = context.actionDetails[cacheKey];
      } else {
        if (overrideKey && context.dmOverrides) {
          const fullKey = `${overrideKey}_${context.attacker.id}`;
          if (context.dmOverrides[fullKey] !== undefined) {
            resultVal = context.dmOverrides[fullKey] === true;
          } else {
            resultVal = Math.random() * 100 <= chance;
          }
        } else {
          resultVal = Math.random() * 100 <= chance;
        }
        if (cacheKey && context.actionDetails) {
          context.actionDetails[cacheKey] = resultVal;
        }
      }
      return p.operator === 'Invert' ? !resultVal : resultVal;
    }

    return true; // Unknown condition, default to passing
  }

  private static executeAction(action: { id: string, parameters: any }, context: InterpreterContext, result: RuleExecutionResult) {
    const p = action.parameters;
    const targets = this.resolveAllTargets(p.target || 'self', context);

    for (const target of targets) {
      const name = target.name || target.species_id;

      if (action.id === 'deal_damage') {
        const requiredStatus = (p.only_if_status || '').toLowerCase().trim();
        if (requiredStatus) {
          const statuses = target.status_conditions || [];
          const aliasMap: Record<string, string> = {
            'paralysis': 'paralyzed', 'paralyzed': 'paralysis',
            'sleep': 'asleep', 'asleep': 'sleep',
            'poison': 'poisoned', 'poisoned': 'poison',
            'confusion': 'confused', 'confused': 'confusion'
          };
          const hasStatus = statuses.some((s: any) => {
            const actual = s.type.toLowerCase();
            return actual === requiredStatus || aliasMap[actual] === requiredStatus;
          });
          if (!hasStatus) continue;
        }

        // Evaluate target's damage calculation rules dynamically (e.g. Magic Guard)
        let mult = 1.0;
        const targetAbId = target.ability_id?.toLowerCase() || '';
        const targetFallbackTriggers = targetAbId ? (AbilityMechanics[targetAbId] || []) : [];
        const targetRules = target.custom_ability?.triggers || target.ability?.triggers || targetFallbackTriggers;
        if (targetRules && targetRules.length > 0) {
          const matchedCalculationRules = targetRules.filter((r: any) => r.event?.id === 'on_damage_calculation');
          for (const rule of matchedCalculationRules) {
            const indirectContext: InterpreterContext = {
              ...context,
              attacker: context.attacker || target,
              target: target,
              defender: target,
              calculated_damage: p.damage_type === 'Percent Max HP' ? Math.floor((target.max_hp * this.parseDynamicAmount(p.amount, context)) / 100) : this.parseDynamicAmount(p.amount, context),
              damageType: 'indirect',
              eventId: 'on_damage_calculation'
            };
            if (this.checkEventParameters(rule.event, indirectContext)) {
              let allConditionsMet = true;
              if (rule.conditions && rule.conditions.length > 0) {
                const groups: Record<number, any[]> = {};
                for (const cond of rule.conditions) {
                  const groupId = cond.group || 0;
                  if (!groups[groupId]) groups[groupId] = [];
                  groups[groupId].push(cond);
                }
                let anyGroupPassed = false;
                for (const groupId in groups) {
                  const groupConditions = groups[groupId];
                  let groupPassed = true;
                  for (const cond of groupConditions) {
                    if (!this.evaluateCondition(cond, indirectContext)) {
                      groupPassed = false;
                      break;
                    }
                  }
                  if (groupPassed) {
                    anyGroupPassed = true;
                    break;
                  }
                }
                allConditionsMet = anyGroupPassed;
              }
              if (allConditionsMet) {
                for (const act of rule.actions) {
                  if (act.id === 'multiply_damage') {
                    const parsedMult = parseFloat(act.parameters?.multiplier);
                    if (!isNaN(parsedMult)) {
                      mult *= parsedMult;
                    }
                  }
                }
              }
            }
          }
        }

        const damageTypeLower = (p.damage_type || p.type || '').toLowerCase();
        const isIndirect = damageTypeLower !== 'physical' && damageTypeLower !== 'special' && damageTypeLower !== 'direct';
        const hasLegacyMagicGuard = isIndirect && checkDynamicProperty(target, context.session, 'magic_guard');
        if (mult === 0 || hasLegacyMagicGuard) {
          const abName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Ability');
          const msg = resolveCustomAbilityLog(target, 'magic_guard_block', "[name]'s [ability] protected it from indirect damage!", {
            '[name]': name,
            '[ability]': abName
          });
          result.logs.push(msg);
          continue;
        }

        let amt = this.parseDynamicAmount(p.amount, context);
        if (p.damage_type === 'Percent Max HP') {
          amt = Math.floor((target.max_hp * amt) / 100);
        }
        const damageType = (p.damage_type || '').toLowerCase();
        const statusMods = getPassiveActionParameters(target, context.session, 'modify_status_damage');
        let statusModSourceName = '';
        for (const act of statusMods) {
          const actStatus = (act.parameters?.status_name || '').toLowerCase();
          if (actStatus === damageType) {
            const multVal = parseFloat(act.parameters?.multiplier);
            if (!isNaN(multVal)) {
              amt = Math.floor(amt * multVal);
              statusModSourceName = act.sourceName;
            }
          }
        }

        amt = Math.floor(amt * mult);

        target.current_hp = Math.max(0, target.current_hp - amt);
        result.hpUpdates[target.id] = target.current_hp;
        if (p.log_text) {
          const abName = context.attacker?.ability_id ? formatAbilityName(context.attacker.ability?.name || context.attacker.custom_ability?.name || context.attacker.ability_id) : 'Ability';
          const logMsg = p.log_text
            .replace(/\[name\]/g, name)
            .replace(/\[amount\]/g, amt.toString())
            .replace(/\[ability\]/g, abName);
          result.logs.push(logMsg);
        } else if (statusModSourceName) {
          result.logs.push(`💥 ${name} took ${amt} damage from its ${damageType}! (${statusModSourceName})`);
        } else {
          const user = context.attacker;
          const userName = user?.name || user?.species_id || '';
          const abName = user?.ability_id ? formatAbilityName(user.ability?.name || user.custom_ability?.name || user.ability_id) : '';
          if (userName && abName) {
            result.logs.push(`💥 ${name} took ${amt} damage from ${userName}'s ${abName}!`);
          } else {
            result.logs.push(`💥 ${name} took ${amt} damage from the effect!`);
          }
        }
      }
      
      else if (action.id === 'restore_hp') {
        const isPercent = p.heal_type === 'Percent Max HP';
        const isDmgPercent = p.heal_type === 'Percent of Damage Dealt' || p.heal_type === 'Percent Damage Dealt';
        const rawAmount = this.parseDynamicAmount(p.amount, context);
        let finalAmt = 0;

        if (isDmgPercent) {
          const dmgDealt = context.actionDetails?.damageDealt !== undefined ? context.actionDetails.damageDealt : (context.actionDetails?.damageTaken !== undefined ? context.actionDetails.damageTaken : 0);
          const parsedPct = parseFloat(p.amount);
          const pct = !isNaN(parsedPct) ? parsedPct : rawAmount;
          finalAmt = Math.floor((dmgDealt * pct) / 100);
        } else if (isPercent) {
          finalAmt = Math.floor((target.max_hp * rawAmount) / 100);
        } else {
          finalAmt = rawAmount;
        }

        if (isDmgPercent) {
          const drainingBoosts = getPassiveActionParameters(target, null, 'draining_boost');
          if (drainingBoosts.length > 0) {
            let mult = 1.3;
            const paramMult = parseFloat(drainingBoosts[0].parameters?.multiplier);
            if (!isNaN(paramMult)) {
              mult = paramMult;
            }
            finalAmt = Math.floor(finalAmt * mult);
          }
        }

        target.current_hp = Math.min(target.max_hp, target.current_hp + finalAmt);
        result.hpUpdates[target.id] = target.current_hp;
        result.logs.push(`💚 ${name} restored ${finalAmt} HP!`);
      }

      else if (action.id === 'modify_stat') {
        const chance = this.parseDynamicAmount(p.chance !== undefined ? p.chance : '100', context);
        const isSecondary = p.is_secondary === true;
        let shouldApply = true;

        if (isSecondary) {
          const attackerAbility = context.attacker?.ability_id?.toLowerCase() || '';
          if (attackerAbility === 'sheer-force') {
            shouldApply = false;
          } else {
            const engineContext = { session: context.session, battleEngine: { combatants: context.activeCombatants } };
            const attackerBypasses = doesAttackerBypassAbilities(context.attacker, engineContext);
            const hasShieldDust = !attackerBypasses && hasShieldDustEffect(target, engineContext);

            if (hasShieldDust) {
              shouldApply = false;
              const targetAbName = target.ability?.name || target.custom_ability?.name || 'Shield Dust';
              result.logs.push(`🛡️ ${name}'s ${targetAbName} blocked the secondary effect!`);
            } else {
              let finalChance = chance;
              if (attackerAbility === 'serene-grace') {
                finalChance = chance * 2;
              }
              if (context.dmOverrides) {
                const moveName = context.actionDetails?.moveName || '';
                const effectKey = `willApplyEffect_${moveName.replace(/ /g, '_')}_on_${target.id}`;
                if (context.dmOverrides[effectKey] !== undefined) {
                  shouldApply = context.dmOverrides[effectKey] === true;
                } else {
                  shouldApply = Math.random() * 100 <= finalChance;
                }
              } else {
                shouldApply = Math.random() * 100 <= finalChance;
              }
            }
          }
        } else {
          shouldApply = Math.random() * 100 <= chance;
        }

        if (shouldApply) {
          const stat = p.stat?.toLowerCase().replace(' ', '-').replace('.', '');
          let stages = this.parseDynamicAmount(p.stages !== undefined ? p.stages : '0', context);
          
          const engineContext = { session: context.session, battleEngine: { combatants: context.activeCombatants } };
          const isOpponentCaused = context.isHazard || (context.attacker && context.attacker.id !== target.id);
          const attackerBypasses = isOpponentCaused && doesAttackerBypassAbilities(context.attacker, engineContext);

          if (stages !== 0 && !attackerBypasses) {
            const multiplyActions = getPassiveActionParameters(target, engineContext, 'multiply_stat_stages');
            for (const act of multiplyActions) {
              const multVal = parseFloat(act.parameters?.multiplier);
              if (!isNaN(multVal)) {
                stages *= multVal;
                const verb = multVal < 0 ? 'inverted' : multVal > 1 ? 'doubled' : 'modified';
                const icon = multVal < 0 ? '🔄' : '✨';
                result.logs.push(`${icon} ${name}'s ${act.sourceName} ${verb} the stat modification!`);
              }
            }
          }

          let isBlocked = false;

          if (stages < 0) {
            const blockAttackerBypasses = doesAttackerBypassAbilities(context.attacker, engineContext);
            if (!blockAttackerBypasses) {
              let isIntimidate = p.source === 'intimidate';
              if (!isIntimidate) {
                const attacker = context.attacker;
                if (attacker) {
                  const abName = (attacker.ability_id || attacker.custom_ability?.name || attacker.ability?.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                  if (abName.includes('intimidate')) {
                    isIntimidate = true;
                  }
                }
              }
              const reductionResult = evaluateStatStageReduction(target, stat, isIntimidate, engineContext);
              
              if (reductionResult.isBlocked) {
                isBlocked = true;
                const abName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id);
                const msg = resolveCustomAbilityLog(target, 'stat_drop_block', "[name]'s [ability] blocked the stat reduction!", {
                  '[name]': name,
                  '[ability]': abName
                });
                result.logs.push(msg);
              } else if (reductionResult.modifyInstead !== undefined) {
                stages = reductionResult.modifyInstead;
                const abName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id);
                const msg = resolveCustomAbilityLog(target, 'stat_drop_boost_instead', "[name]'s [ability] boosted its [stat] instead!", {
                  '[name]': name,
                  '[ability]': abName,
                  '[stat]': stat
                });
                result.logs.push(msg);
              }
            }
          }

          if (!isBlocked) {
            const currentStages = target.stat_stages || {};
            const currentVal = RuleInterpreter.getStatStageValue(currentStages, stat);
            const newStage = Math.max(-6, Math.min(6, currentVal + stages));
            
            RuleInterpreter.setStatStageValue(currentStages, stat, newStage);
            result.statStageUpdates[target.id] = currentStages;
            target.stat_stages = currentStages; // inline mutate for subsequent rules
            
            const direction = stages > 0 ? 'rose' : 'fell';
            result.logs.push(`📈 ${name}'s ${stat} ${direction}!`);

            if (newStage < currentVal) {
              target.stat_was_lowered = true;
              if (isOpponentCaused) {
                target.stat_dropped_by_opponent = true;
              }
            }
          }
        }
      }

      else if (action.id === 'apply_status') {
        const chance = this.parseDynamicAmount(p.chance !== undefined ? p.chance : '100', context);
        const isSecondary = p.is_secondary === true;
        let shouldApply = true;

        let overrideKey: string | null = null;
        if (context.dmOverrides && context.attacker) {
          const userAbility = context.attacker.ability_id || context.attacker.custom_ability?.name || context.attacker.ability?.name || '';
          if (userAbility) {
            if (context.eventId === 'on_attack_hit' && p.target === 'attacker') {
              overrideKey = getAbilityStatusOverrideKey(userAbility, p.status_name || '', context.attacker.id, target.id);
            } else {
              const cleanAb = userAbility.toLowerCase().replace(/[^a-z0-9]/g, '');
              const cleanStatus = (p.status_name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
              overrideKey = `willTriggerAbilityStatus_${cleanAb}_${cleanStatus}_${context.attacker.id}`;
            }
          }
        }

        if (overrideKey && context.dmOverrides && context.dmOverrides[overrideKey] !== undefined) {
          shouldApply = context.dmOverrides[overrideKey] === true;
        } else {
          if (isSecondary) {
            const attackerAbility = context.attacker?.ability_id?.toLowerCase() || '';
            if (attackerAbility === 'sheer-force') {
              shouldApply = false;
            } else {
              const engineContext = { session: context.session, battleEngine: { combatants: context.activeCombatants } };
              const attackerBypasses = doesAttackerBypassAbilities(context.attacker, engineContext);
              const hasShieldDust = !attackerBypasses && hasShieldDustEffect(target, engineContext);

              if (hasShieldDust) {
                shouldApply = false;
                const targetAbName = target.ability?.name || target.custom_ability?.name || 'Shield Dust';
                result.logs.push(`🛡️ ${name}'s ${targetAbName} blocked the secondary effect!`);
              } else {
                let finalChance = chance;
                if (attackerAbility === 'serene-grace') {
                  finalChance = chance * 2;
                }
                if (context.dmOverrides) {
                  const moveName = context.actionDetails?.moveName || '';
                  const effectKey = `willApplyEffect_${moveName.replace(/ /g, '_')}_on_${target.id}`;
                  if (context.dmOverrides[effectKey] !== undefined) {
                    shouldApply = context.dmOverrides[effectKey] === true;
                  } else {
                    shouldApply = Math.random() * 100 <= finalChance;
                  }
                } else {
                  shouldApply = Math.random() * 100 <= finalChance;
                }
              }
            }
          } else {
            shouldApply = Math.random() * 100 <= chance;
          }
        }

        if (shouldApply) {
          const engineContext = { session: context.session, battleEngine: { combatants: context.activeCombatants } };
          const attackerBypasses = doesAttackerBypassAbilities(context.attacker, engineContext);
          const isImmune = !attackerBypasses && isImmuneToStatus(target, p.status_name, engineContext);
          if (isImmune) {
            const abName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id);
            const msg = resolveCustomAbilityLog(target, 'status_immunity_block', "[name]'s [ability] prevented [status]!", {
              '[name]': name,
              '[ability]': abName,
              '[status]': p.status_name
            });
            result.logs.push(msg);
          } else {
            target.status_conditions = target.status_conditions || [];
            if (!target.status_conditions.some((s: any) => s.type.toLowerCase() === p.status_name.toLowerCase())) {
              target.status_conditions.push({ type: p.status_name, turns_active: 0 });
              result.statusUpdates[target.id] = target.status_conditions;
              result.logs.push(`💫 ${name} was afflicted with ${p.status_name}!`);
            }
          }
        }
      }

      else if (action.id === 'disable_move') {
        const moveName = context.actionDetails?.moveName || context.session?.active_move?.name || '';
        if (moveName) {
          target.status_conditions = target.status_conditions || [];
          if (!target.status_conditions.some((s: any) => s.type.toLowerCase() === 'disabled')) {
            target.status_conditions.push({
              type: 'disabled',
              turns_active: 0,
              disabled_move: moveName
            });
            result.statusUpdates[target.id] = target.status_conditions;
            result.logs.push(`🔒 ${name}'s ${moveName} was disabled!`);
          }
        }
      }

      else if (action.id === 'set_weather') {
        const chance = this.parseDynamicAmount(p.chance !== undefined ? p.chance : '100', context);
        if (Math.random() * 100 <= chance) {
          if (context.session) {
            context.session.field_effects = context.session.field_effects || {};
            context.session.field_effects.weather = p.weather_name;
          }
          result.logs.push(`🌧️ ${name}'s Ability summoned ${p.weather_name}!`);
        }
      }

      else if (action.id === 'set_terrain') {
        const chance = this.parseDynamicAmount(p.chance !== undefined ? p.chance : '100', context);
        if (Math.random() * 100 <= chance) {
          if (context.session) {
            context.session.field_effects = context.session.field_effects || {};
            context.session.field_effects.terrain = p.terrain_name;
          }
          result.logs.push(`🌿 ${name} created ${p.terrain_name} Terrain!`);
        }
      }
      else if (action.id === 'consume_held_item') {
        const prevItem = target.held_item_id;
        target.held_item_id = null;
        target.held_item_consumed = true;
        const cleanName = prevItem ? prevItem.replace(/-/g, ' ') : 'item';
        result.logs.push(`🍓 ${name} consumed their held ${cleanName}!`);
      }

      else if (action.id === 'cure_status') {
        const statusToCure = p.status_name?.toLowerCase() || 'any';
        const initialLength = target.status_conditions?.length || 0;
        if (target.status_conditions) {
          if (statusToCure === 'any' || statusToCure === 'all') {
            target.status_conditions = [];
          } else {
            target.status_conditions = target.status_conditions.filter((sc: any) => {
              const scType = sc.type.toLowerCase();
              const targetType = statusToCure;
              const aliasMap: Record<string, string> = {
                'paralysis': 'paralyzed', 'paralyzed': 'paralysis',
                'sleep': 'asleep', 'asleep': 'sleep',
                'poison': 'poisoned', 'poisoned': 'poison',
                'confusion': 'confused', 'confused': 'confusion'
              };
              return scType !== targetType && aliasMap[scType] !== targetType;
            });
          }
          if (target.status_conditions.length < initialLength) {
            result.statusUpdates[target.id] = target.status_conditions;
            const abName = context.attacker?.ability_id ? formatAbilityName(context.attacker.ability?.name || context.attacker.custom_ability?.name || context.attacker.ability_id) : 'Ability';
            let logMsg = p.log_text || `✨ ${name} was cured of their status!`;
            logMsg = logMsg
              .replace(/\[name\]/g, name)
              .replace(/\[ability\]/g, abName);
            result.logs.push(logMsg);
          }
        }
      }

      else if (action.id === 'change_form') {
        if (target.current_hp <= 0) continue;
        const speciesId = p.species_id || '';
        const hpChange = this.parseDynamicAmount(p.hp_change !== undefined ? p.hp_change : '0', context);
        let stats: Record<string, number> | undefined;
        if (p.stats) {
          try {
            stats = typeof p.stats === 'string' ? JSON.parse(p.stats) : p.stats;
          } catch (e) {
            console.error("Failed to parse base stats override:", e);
          }
        }
        let types: string[] | undefined;
        if (p.types) {
          types = typeof p.types === 'string' ? p.types.split(',').map((t: string) => t.trim()) : p.types;
        }
        const spriteUrl = p.sprite_url;

        target.species_id = speciesId;
        if (hpChange) {
          target.max_hp = (target.max_hp || 0) + hpChange;
          target.current_hp = Math.min(target.max_hp, (target.current_hp || 0) + hpChange);
          result.hpUpdates[target.id] = target.current_hp;
        }
        if (stats) {
          target.stats = { ...(target.stats || {}), ...stats };
        }
        if (types) {
          target.types = types;
        }
        if (spriteUrl) {
          target.sprite_url = spriteUrl;
        }
        if (p.log_text) {
          let replacedText = p.log_text.replace(/\[user\.name\]/g, context.attacker.name || context.attacker.species_id);
          if (context.target) {
            replacedText = replacedText.replace(/\[target\.name\]/g, context.target.name || context.target.species_id);
          }
          replacedText = replacedText.replace(/\[name\]/g, name);
          result.logs.push(replacedText);
        }
      }

      else if (action.id === 'display_badge') {
        const badgeText = p.text || '[EFFECT ACTIVATED]';
        let replacedText = badgeText
          .replace(/\[user\.name\]/g, context.attacker?.name || context.attacker?.species_id || 'Pokemon')
          .replace(/\[name\]/g, name);
        if (context.target) {
          replacedText = replacedText
            .replace(/\[target\.name\]/g, context.target.name || context.target.species_id || 'target')
            .replace(/\[target\]/g, context.target.name || context.target.species_id || 'target');
        }
        if (context.attacker) {
          replacedText = replacedText
            .replace(/\[attacker\.name\]/g, context.attacker.name || context.attacker.species_id || 'attacker')
            .replace(/\[attacker\]/g, context.attacker.name || context.attacker.species_id || 'attacker');
        }
        if (p.amount !== undefined) {
          let formulaVal = this.parseDynamicAmount(p.amount, context);
          const statusMods = getPassiveActionParameters(target, context.session, 'modify_status_damage');
          let statusModSourceName = '';
          for (const act of statusMods) {
            const actStatus = (act.parameters?.status_name || '').toLowerCase();
            if (badgeText.toLowerCase().includes(actStatus)) {
              const multVal = parseFloat(act.parameters?.multiplier);
              if (!isNaN(multVal)) {
                formulaVal = Math.floor(formulaVal * multVal);
                statusModSourceName = act.sourceName;
              }
            }
          }
          replacedText = replacedText.replace(/\[amount\]/g, String(formulaVal));
          if (statusModSourceName) {
            replacedText += ` (${statusModSourceName})`;
          }
        }
        result.logs.push(replacedText);
      }

      else if (action.id === 'on_ko_stat_boost' || action.id === 'boost_highest_stat') {
        const highestStat = getHighestBaseStatKey(target);
        const stages = { ...(target.stat_stages || {}) };
        let keyToBoost = highestStat;
        if (highestStat === 'special-attack' && stages['special_attack'] !== undefined) {
          keyToBoost = 'special_attack';
        } else if (highestStat === 'special-defense' && stages['special_defense'] !== undefined) {
          keyToBoost = 'special_defense';
        }
        const stageDelta = p?.stages !== undefined ? parseInt(p.stages) : 1;
        stages[keyToBoost] = Math.max(-6, Math.min(6, (stages[keyToBoost] || 0) + stageDelta));
        target.stat_stages = stages;
        result.statStageUpdates[target.id] = stages;
        const formattedStatName = keyToBoost.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
        const abName = target.ability_id ? formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id) : 'Beast Boost';
        result.logs.push(`🌀 ${name}'s ${abName} raised its highest stat, ${formattedStatName}!`);
      }


      else if (action.id === 'damage_on_ko') {
        if (context.attacker) {
          const revenge = (context as any).damage_taken || context.actionDetails?.damageTaken || target.max_hp || 0;
          context.attacker.current_hp = Math.max(0, context.attacker.current_hp - revenge);
          result.hpUpdates[context.attacker.id] = context.attacker.current_hp;
          result.logs.push(`💥 ${name}'s Innards Out dealt flat ${revenge} damage to ${context.attacker.name || context.attacker.species_id}!`);
        }
      }

      else if (action.id === 'restore_lowered_stats') {
        const stages = target.stat_stages || {};
        let restoredAny = false;
        const statKeys = ['attack', 'defense', 'special-attack', 'special-defense', 'speed', 'accuracy', 'evasion'];
        for (const k of statKeys) {
          const val = RuleInterpreter.getStatStageValue(stages, k);
          if (val < 0) {
            RuleInterpreter.setStatStageValue(stages, k, 0);
            restoredAny = true;
          }
        }
        if (restoredAny) {
          result.statStageUpdates[target.id] = stages;
          target.stat_stages = stages;
          let sourceName = 'White Herb';
          if (target.held_item_id && !target.held_item_consumed) {
            sourceName = target.held_item?.name || formatAbilityName(target.held_item_id);
          } else if (target.ability_id) {
            sourceName = target.ability?.name || target.custom_ability?.name || formatAbilityName(target.ability_id);
          }
          result.logs.push(`✨ ${name}'s ${sourceName} restored its lowered stat stages!`);
        }
      }

      else if (action.id === 'skip_turn') {
        result.skipTurn = true;
      }

      else if (action.id === 'block_move') {
        const abName = target.ability_id ? formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id) : 'Ability';
        const attackerName = context.attacker ? (context.attacker.name || context.attacker.species_id) : '';
        
        let logMsg = p.log_text || "[attacker]'s [move] was blocked by [name]'s [ability]!";
        logMsg = logMsg
          .replace(/\[attacker\]/g, attackerName)
          .replace(/\[move\]/g, (context.move?.name || context.move?.id || 'Move').replace(/-/g, ' '))
          .replace(/\[name\]/g, target.name || target.species_id)
          .replace(/\[ability\]/g, abName);
        result.logs.push(logMsg);
        
        (result as any).blockMove = true;
      }

      else if (action.id === 'heal_percent') {
        let percent = parseFloat(p.percent !== undefined ? p.percent : (p.amount !== undefined ? p.amount : 33));
        if (percent > 0 && percent <= 1.0) {
          percent = percent * 100;
        }
        const finalAmt = Math.floor((target.max_hp * percent) / 100);
        target.current_hp = Math.min(target.max_hp, target.current_hp + finalAmt);
        result.hpUpdates[target.id] = target.current_hp;
        const abName = context.attacker?.ability_id ? formatAbilityName(context.attacker.ability?.name || context.attacker.custom_ability?.name || context.attacker.ability_id) : 'Ability';
        let logMsg = p.log_text || `💚 ${name} restored ${finalAmt} HP!`;
        logMsg = logMsg
          .replace(/\[name\]/g, name)
          .replace(/\[amount\]/g, finalAmt.toString())
          .replace(/\[ability\]/g, abName);
        result.logs.push(logMsg);
      }

      else if (action.id === 'truant_alternate') {
        if (target.truant_turn) {
          target.truant_turn = false;
          target.status_conditions = target.status_conditions || [];
          if (!target.status_conditions.some((s: any) => s.type.toLowerCase() === 'loafing')) {
            target.status_conditions.push({ type: 'loafing', turns_active: 0, is_volatile: true });
          }
        } else {
          target.truant_turn = true;
        }
      }

      else if (action.id === 'confusion_self_damage') {
        const selfDmg = Math.max(1, calculateBaseRawDamage(target, target, { name: 'Confusion Self-Damage', category: 'physical', type: 'none', base_power: 40 }, 1, 1));
        target.current_hp = Math.max(0, target.current_hp - selfDmg);
        result.hpUpdates[target.id] = target.current_hp;
        result.logs.push(`💫 ${name} hurt itself in confusion! (-${selfDmg} HP)`);
      }

      else if (action.id === 'moody_trigger') {
        const { boostStat, lowerStat, nextStages } = RuleInterpreter.getRandomMoodyStats(target.stat_stages || {});
        target.stat_stages = nextStages;
        result.statStageUpdates[target.id] = nextStages;
        result.logs.push(`🔮 Moody triggered on ${name}: rose +2 ${boostStat.replace('-', ' ')}, lowered -1 ${lowerStat.replace('-', ' ')}!`);
      }
      
      else if (action.id === 'download_boost') {
        const opponents = context.activeCombatants.filter((c: any) => c.side !== target.side && c.current_hp > 0);
        if (opponents.length > 0) {
          let totalDef = 0;
          let totalSpDef = 0;
          for (const opp of opponents) {
            totalDef += getEffectiveStat(opp, 'defense', context.session);
            totalSpDef += getEffectiveStat(opp, 'special-defense', context.session);
          }
          let statToBoost = 'attack';
          if (totalSpDef <= totalDef) {
            statToBoost = 'special-attack';
          }
          const stages = target.stat_stages || {};
          const currentVal = RuleInterpreter.getStatStageValue(stages, statToBoost);
          const newStage = Math.min(6, currentVal + 1);
          RuleInterpreter.setStatStageValue(stages, statToBoost, newStage);
          target.stat_stages = stages;
          result.statStageUpdates[target.id] = stages;
          const abName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Download');
          const statLabel = statToBoost === 'special-attack' ? 'Sp. Atk' : 'Attack';
          
          let log = `${name}'s ${abName} raised its ${statLabel}!`;
          if (p && p.log_text) {
            log = p.log_text
              .replace(/\[name\]/g, name)
              .replace(/\[ability\]/g, abName)
              .replace(/\[stat\]/g, statLabel);
          }
          result.logs.push(log);
        }
      }
      
      else if (action.id === 'frisk_opponents') {
        const opponents = context.activeCombatants.filter((c: any) => c.side !== target.side && c.current_hp > 0);
        const abName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Frisk');
        for (const opp of opponents) {
          const oppName = opp.name || opp.species_id;
          if (opp.held_item_id && !opp.held_item_consumed) {
            const itemName = opp.held_item?.name || formatAbilityName(opp.held_item_id);
            let log = `${name}'s ${abName} frisked ${oppName} and found its ${itemName}!`;
            if (p && p.log_text) {
              log = p.log_text
                .replace(/\[name\]/g, name)
                .replace(/\[ability\]/g, abName)
                .replace(/\[target\]/g, oppName)
                .replace(/\[item\]/g, itemName);
            }
            result.logs.push(log);
          } else {
            let log = `${name}'s ${abName} frisked ${oppName}, but found nothing!`;
            if (p && p.log_text_empty) {
              log = p.log_text_empty
                .replace(/\[name\]/g, name)
                .replace(/\[ability\]/g, abName)
                .replace(/\[target\]/g, oppName);
            }
            result.logs.push(log);
          }
        }
      }
      
      else if (action.id === 'pickpocket_steal') {
        const victim = context.activeCombatants?.find((c: any) => c.id !== target.id);
        if (victim && victim.held_item_id && !victim.held_item_consumed && !target.held_item_id) {
          const stolenItemId = victim.held_item_id;
          const stolenItem = victim.held_item;
          const stolenCustomItem = victim.custom_held_item;

          // Remove from victim
          victim.held_item_id = null;
          victim.held_item = null;
          victim.custom_held_item = null;

          // Assign to target
          target.held_item_id = stolenItemId;
          target.held_item = stolenItem;
          target.custom_held_item = stolenCustomItem;
          target.held_item_consumed = false;

          const abName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Pickpocket');
          const itemName = target.held_item?.name || formatAbilityName(stolenItemId);
          const victimName = victim.name || victim.species_id;
          
          let log = `${name}'s ${abName} stole the ${itemName} from ${victimName}!`;
          if (p && p.log_text) {
            log = p.log_text
              .replace(/\[name\]/g, name)
              .replace(/\[ability\]/g, abName)
              .replace(/\[item\]/g, itemName)
              .replace(/\[target\]/g, victimName);
          }
          result.logs.push(log);
        }
      }
      
      else if (action.id === 'copy_ally_stat_stages') {
        const activeAlly = context.activeCombatants.find((c: any) => c.side === target.side && c.id !== target.id && c.current_hp > 0);
        if (activeAlly) {
          const copiedStages = JSON.parse(JSON.stringify(activeAlly.stat_stages || {}));
          target.stat_stages = copiedStages;
          result.statStageUpdates[target.id] = copiedStages;
          const abName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Costar');
          const allyName = activeAlly.name || activeAlly.species_id;
          
          let log = `${name}'s ${abName} copied ${allyName}'s stat changes!`;
          if (p && p.log_text) {
            log = p.log_text
              .replace(/\[name\]/g, name)
              .replace(/\[ability\]/g, abName)
              .replace(/\[target\]/g, allyName);
          }
          result.logs.push(log);
        }
      }

      else if (action.id === 'reset_stat_stages') {
        const resetStages = {
          attack: 0,
          defense: 0,
          'special-attack': 0,
          'special-defense': 0,
          speed: 0,
          accuracy: 0,
          evasion: 0
        };
        target.stat_stages = resetStages;
        result.statStageUpdates[target.id] = resetStages;
        const abName = context.attacker?.ability_id ? formatAbilityName(context.attacker.ability?.name || context.attacker.custom_ability?.name || context.attacker.ability_id) : 'Ability';
        let log = `${name}'s stat changes were reset!`;
        if (p && p.log_text) {
          log = p.log_text
            .replace(/\[name\]/g, name)
            .replace(/\[ability\]/g, abName);
        }
        result.logs.push(log);
      }

      else if (action.id === 'copy_ability' || action.id === 'trace_opponent_ability' || action.id === 'copy_ability_on_ally_faint') {
        const selector = p.target_selector || p.target || 'opponent';
        let candidates: any[] = [];

        if (selector === 'opponent') {
          candidates = context.activeCombatants.filter((c: any) => c.side !== target.side && c.current_hp > 0 && c.ability_id && !['trace', 'imposter', 'none', 'receiver', 'power-of-alchemy', 'battle-bond'].includes(c.ability_id.toLowerCase()));
        } else if (selector === 'ally') {
          candidates = context.activeCombatants.filter((c: any) => c.side === target.side && c.id !== target.id && c.current_hp > 0 && c.ability_id && !['trace', 'imposter', 'none', 'receiver', 'power-of-alchemy', 'battle-bond'].includes(c.ability_id.toLowerCase()));
        } else if (selector === 'fainted_ally') {
          if (context.target && context.target.side === target.side && context.target.id !== target.id) {
            candidates = [context.target];
          } else {
            candidates = context.activeCombatants.filter((c: any) => c.side === target.side && c.id !== target.id && c.current_hp <= 0 && c.ability_id && !['trace', 'imposter', 'none', 'receiver', 'power-of-alchemy', 'battle-bond'].includes(c.ability_id.toLowerCase()));
          }
        } else {
          const resolved = this.resolveAllTargets(selector, context)[0];
          if (resolved && resolved.ability_id && !['trace', 'imposter', 'none', 'battle-bond'].includes(resolved.ability_id.toLowerCase())) {
            candidates = [resolved];
          }
        }

        if (candidates.length > 0) {
          const targetOpp = candidates[Math.floor(Math.random() * candidates.length)];
          target.original_ability_id = target.ability_id || 'none';
          target.ability_id = targetOpp.ability_id;
          target.ability = targetOpp.ability;
          target.custom_ability = targetOpp.custom_ability;

          const abName = formatAbilityName(targetOpp.ability_id);
          const verb = (action.id === 'copy_ability_on_ally_faint' || selector === 'fainted_ally') ? 'copied fainted' : 'traced';
          result.logs.push(`🧬 ${name} ${verb} ${targetOpp.name || targetOpp.species_id}'s ${abName} ability!`);
        }
      }
      else if (action.id === 'anticipation_shudder') {
        const engine = context.activeCombatants;
        if (!engine) continue;
        
        const params = action.parameters || {};
        const checkSE = params.check_super_effective !== 'False';
        const checkOHKO = params.check_ohko !== 'False';
        const checkSelfDestruct = params.check_self_destruct !== 'False';
        
        const customNames = (params.custom_move_names || '')
          .split(',')
          .map((s: string) => s.trim().toLowerCase())
          .filter(Boolean);
          
        const customTypes = (params.custom_move_types || '')
          .split(',')
          .map((s: string) => s.trim().toLowerCase())
          .filter(Boolean);

        const opponents = context.activeCombatants.filter((c: any) => c.side !== target.side && c.current_hp > 0);
        let shudders = false;
        
        const ohkoMoves = ['fissure', 'horn drill', 'guillotine', 'sheer cold'];

        for (const opp of opponents) {
          const moves = opp.moves_details ? Object.values(opp.moves_details) : [];
          for (const moveAny of moves) {
            const move = moveAny as any;
            if (!move || !move.type) continue;
            
            const mName = (move.name || '').toLowerCase();
            const mType = (move.type || '').toLowerCase();
            
            // 1. Super effective check
            if (checkSE) {
              const mult = getTypeMultiplier(move.type, target.types);
              if (mult > 1) {
                shudders = true;
                break;
              }
            }
            
            // 2. OHKO check
            if (checkOHKO && ohkoMoves.includes(mName)) {
              shudders = true;
              break;
            }
            
            // 3. Self-destruct/explosion check
            if (checkSelfDestruct && (mName.includes('self-destruct') || mName.includes('explosion'))) {
              shudders = true;
              break;
            }

            // 4. Custom move names check
            if (customNames.includes(mName)) {
              shudders = true;
              break;
            }

            // 5. Custom move types check
            if (customTypes.includes(mType)) {
              shudders = true;
              break;
            }
          }
          if (shudders) break;
        }

        if (shudders) {
          const logTemplate = params.log_text || '😰 [name] shuddered with Anticipation!';
          const formattedLog = logTemplate.replace(/\[name\]/g, target.name || '');
          result.logs.push(formattedLog);
        }
      }
    }
  }

  private static getRandomMoodyStats(currentStages: Record<string, number>) {
    const stats = ['attack', 'defense', 'special-attack', 'special-defense', 'speed'];
    const boostStat = stats[Math.floor(Math.random() * stats.length)];
    const lowerStats = stats.filter(s => s !== boostStat);
    const lowerStat = lowerStats[Math.floor(Math.random() * lowerStats.length)];
    
    const nextStages = { ...currentStages };
    nextStages[boostStat] = Math.min(6, (nextStages[boostStat] || 0) + 2);
    nextStages[lowerStat] = Math.max(-6, (nextStages[lowerStat] || 0) - 1);
    return { boostStat, lowerStat, nextStages };
  }

  // --- UTILITIES ---

  private static resolveTarget(targetString: string, context: InterpreterContext): any | null {
    const all = this.resolveAllTargets(targetString, context);
    if (all.length > 0) return all[0];

    if (targetString === 'self' || targetString === 'attacker') return context.attacker;
    if (targetString === 'target' || targetString === 'opponent' || targetString === 'opponents') {
      if (context.target) return context.target;
      if (context.activeCombatants && context.attacker) {
        return context.activeCombatants.find(c => c.side !== context.attacker.side) || null;
      }
      return null;
    }
    return null;
  }

  private static resolveAllTargets(targetString: string, context: InterpreterContext): any[] {
    if (targetString === 'self' || targetString === 'attacker') return [context.attacker];
    if (targetString === 'target') return context.target ? [context.target] : [];
    
    if (targetString === 'all_allies') {
      return context.activeCombatants.filter(c => c.side === context.attacker.side);
    }
    if (targetString === 'all_enemies' || targetString === 'opponent' || targetString === 'opponents') {
      return context.activeCombatants.filter(c => c.side !== context.attacker.side);
    }
    if (targetString === 'everyone_except_self' || targetString === 'all_others') {
      return context.activeCombatants.filter(c => c.id !== context.attacker.id);
    }
    if (targetString === 'everyone') {
      return context.activeCombatants;
    }
    return [];
  }

  private static parseDynamicAmount(amountStr: string, context: InterpreterContext, asFloat = false): number {
    if (!amountStr) return 0;
    
    let str = String(amountStr).trim();
    const user = context.attacker;
    const target = context.target || context.defender;

    // Variable replacement
    str = str.replace(/\[user\.level\]/g, String(user?.level || 1));
    str = str.replace(/\[user\.max_hp\]/g, String(user?.max_hp || 1));
    str = str.replace(/\[user\.current_hp\]/g, String(user?.current_hp || 0));
    
    if (target) {
      str = str.replace(/\[target\.max_hp\]/g, String(target.max_hp || 1));
      str = str.replace(/\[target\.current_hp\]/g, String(target.current_hp || 0));
    }

    if (user) {
      if (str.includes('[user.attack]')) str = str.replace(/\[user\.attack\]/g, String(getEffectiveStat(user, 'attack', context.session)));
      if (str.includes('[user.defense]')) str = str.replace(/\[user\.defense\]/g, String(getEffectiveStat(user, 'defense', context.session)));
      if (str.includes('[user.special-attack]')) str = str.replace(/\[user\.special-attack\]/g, String(getEffectiveStat(user, 'special-attack', context.session)));
      if (str.includes('[user.special-defense]')) str = str.replace(/\[user\.special-defense\]/g, String(getEffectiveStat(user, 'special-defense', context.session)));
      if (str.includes('[user.speed]')) str = str.replace(/\[user\.speed\]/g, String(getEffectiveStat(user, 'speed', context.session)));
      
      const getStage = (ent: any, key: string) => {
        return ent.stat_stages?.[key] !== undefined ? ent.stat_stages[key] : 0;
      };
      str = str.replace(/\[user\.stat_stage\.attack\]/g, String(getStage(user, 'attack')));
      str = str.replace(/\[user\.stat_stage\.defense\]/g, String(getStage(user, 'defense')));
      str = str.replace(/\[user\.stat_stage\.special-attack\]/g, String(getStage(user, 'special-attack')));
      str = str.replace(/\[user\.stat_stage\.special-defense\]/g, String(getStage(user, 'special-defense')));
      str = str.replace(/\[user\.stat_stage\.speed\]/g, String(getStage(user, 'speed')));
      str = str.replace(/\[user\.stat_stage\.accuracy\]/g, String(getStage(user, 'accuracy')));
      str = str.replace(/\[user\.stat_stage\.evasion\]/g, String(getStage(user, 'evasion')));
    }

    if (target) {
      if (str.includes('[target.attack]')) str = str.replace(/\[target\.attack\]/g, String(getEffectiveStat(target, 'attack', context.session)));
      if (str.includes('[target.defense]')) str = str.replace(/\[target\.defense\]/g, String(getEffectiveStat(target, 'defense', context.session)));
      if (str.includes('[target.special-attack]')) str = str.replace(/\[target\.special-attack\]/g, String(getEffectiveStat(target, 'special-attack', context.session)));
      if (str.includes('[target.special-defense]')) str = str.replace(/\[target\.special-defense\]/g, String(getEffectiveStat(target, 'special-defense', context.session)));
      if (str.includes('[target.speed]')) str = str.replace(/\[target\.speed\]/g, String(getEffectiveStat(target, 'speed', context.session)));
      
      const getStage = (ent: any, key: string) => {
        return ent.stat_stages?.[key] !== undefined ? ent.stat_stages[key] : 0;
      };
      str = str.replace(/\[target\.stat_stage\.attack\]/g, String(getStage(target, 'attack')));
      str = str.replace(/\[target\.stat_stage\.defense\]/g, String(getStage(target, 'defense')));
      str = str.replace(/\[target\.stat_stage\.special-attack\]/g, String(getStage(target, 'special-attack')));
      str = str.replace(/\[target\.stat_stage\.special-defense\]/g, String(getStage(target, 'special-defense')));
      str = str.replace(/\[target\.stat_stage\.speed\]/g, String(getStage(target, 'speed')));
      str = str.replace(/\[target\.stat_stage\.accuracy\]/g, String(getStage(target, 'accuracy')));
      str = str.replace(/\[target\.stat_stage\.evasion\]/g, String(getStage(target, 'evasion')));
    }

    str = str.replace(/\[turns_on_field\]/g, String(user?.turns_on_field || 0));

    if (context.move) {
      str = str.replace(/\[move\.base_power\]/g, String(context.move.base_power || 0));
      str = str.replace(/\[move\.accuracy\]/g, String(context.move.accuracy || 100));
    }

    str = str.replace(/\[damage_dealt\]/g, String(context.actionDetails?.damageDealt || context.actionDetails?.damage_dealt || 0));
    str = str.replace(/\[damage_taken\]/g, String(context.actionDetails?.damageTaken || context.actionDetails?.damage_taken || context.damage_taken || 0));
    str = str.replace(/\[status\.turns_active\]/g, String(context.actionDetails?.turnsActive !== undefined ? context.actionDetails.turnsActive : 1));

    // Handle fractions (e.g. 1/16, 1/8 of target.max_hp)
    if (str.match(/^\d+\/\d+$/)) {
      const [num, den] = str.split('/');
      return Math.floor((user?.max_hp || 100) * (parseInt(num) / parseInt(den)));
    }

    // Handle Dice (e.g. 1d6, 2d8) using regex-based loop
    const diceRegex = /(\d+)d(\d+)/i;
    let match;
    while ((match = diceRegex.exec(str)) !== null) {
      const numDice = Math.min(parseInt(match[1]), MAX_DICE); // ponytail: hard cap so a stored "99999999999d1" cannot freeze the tab
      const diceSides = parseInt(match[2]);
      let totalRoll = 0;
      for (let i = 0; i < numDice; i++) {
        totalRoll += Math.floor(Math.random() * diceSides) + 1;
      }
      str = str.replace(match[0], String(totalRoll));
    }

    // Support Math functions (min, max, abs, floor, ceil, round)
    str = str.replace(/\bmin\b/gi, 'Math.min');
    str = str.replace(/\bmax\b/gi, 'Math.max');
    str = str.replace(/\babs\b/gi, 'Math.abs');
    str = str.replace(/\bfloor\b/gi, 'Math.floor');
    str = str.replace(/\bceil\b/gi, 'Math.ceil');
    str = str.replace(/\bround\b/gi, 'Math.round');

    // Try basic math evaluation safely for numbers and operators
    try {
      const sanitized = str.replace(/[^0-9+\-*/().\s,a-zA-Z]/g, '');
      if (sanitized) {
        const words = sanitized.match(/[a-zA-Z]+/g) || [];
        const allowedWords = ['Math', 'min', 'max', 'abs', 'floor', 'ceil', 'round'];
        const allWordsAllowed = words.every(w => allowedWords.includes(w));
        if (allWordsAllowed) {
          const evaluator = new Function(`return ${sanitized};`);
          const result = evaluator();
          return isNaN(result) ? 0 : (asFloat ? result : Math.floor(result));
        } else {
          console.warn(`Formula contains disallowed words: ${words}`);
        }
      }
    } catch {
      // Ignore math errors and fall back to parseFloat
      const intVal = parseFloat(str);
      return isNaN(intVal) ? 0 : (asFloat ? intVal : Math.floor(intVal));
    }

    const intVal = parseFloat(str);
    return isNaN(intVal) ? 0 : (asFloat ? intVal : Math.floor(intVal));
  }

  private static getStatStageValue(stages: Record<string, number> | undefined, statKey: string): number {
    if (!stages) return 0;
    const sk = statKey.toLowerCase().trim();
    if (sk === 'sp-atk' || sk === 'sp. atk' || sk === 'sp.atk' || sk === 'special-attack' || sk === 'special attack' || sk === 'special_attack' || sk === 'spatk') {
      return stages['special-attack'] !== undefined ? stages['special-attack'] : (stages['special_attack'] !== undefined ? stages['special_attack'] : (stages['sp-atk'] || 0));
    }
    if (sk === 'sp-def' || sk === 'sp. def' || sk === 'sp.def' || sk === 'special-defense' || sk === 'special defense' || sk === 'special_defense' || sk === 'spdef') {
      return stages['special-defense'] !== undefined ? stages['special-defense'] : (stages['special_defense'] !== undefined ? stages['special_defense'] : (stages['sp-def'] || 0));
    }
    if (sk === 'attack' || sk === 'atk') {
      return stages['attack'] !== undefined ? stages['attack'] : (stages['atk'] || 0);
    }
    if (sk === 'defense' || sk === 'def') {
      return stages['defense'] !== undefined ? stages['defense'] : (stages['def'] || 0);
    }
    if (sk === 'speed' || sk === 'spe') {
      return stages['speed'] !== undefined ? stages['speed'] : (stages['spe'] || 0);
    }
    return stages[sk] || 0;
  }

  private static setStatStageValue(stages: Record<string, number>, statKey: string, newStage: number): void {
    const sk = statKey.toLowerCase().trim();
    if (sk === 'sp-atk' || sk === 'sp. atk' || sk === 'sp.atk' || sk === 'special-attack' || sk === 'special attack' || sk === 'special_attack' || sk === 'spatk') {
      if (stages['special-attack'] !== undefined) stages['special-attack'] = newStage;
      else if (stages['special_attack'] !== undefined) stages['special_attack'] = newStage;
      else if (stages['sp-atk'] !== undefined) stages['sp-atk'] = newStage;
      else stages['special-attack'] = newStage;
      return;
    }
    if (sk === 'sp-def' || sk === 'sp. def' || sk === 'sp.def' || sk === 'special-defense' || sk === 'special defense' || sk === 'special_defense' || sk === 'spdef') {
      if (stages['special-defense'] !== undefined) stages['special-defense'] = newStage;
      else if (stages['special_defense'] !== undefined) stages['special-defense'] = newStage;
      else if (stages['sp-def'] !== undefined) stages['sp-def'] = newStage;
      else stages['special-defense'] = newStage;
      return;
    }
    if (sk === 'attack' || sk === 'atk') {
      if (stages['attack'] !== undefined) stages['attack'] = newStage;
      else if (stages['atk'] !== undefined) stages['atk'] = newStage;
      else stages['attack'] = newStage;
      return;
    }
    if (sk === 'defense' || sk === 'def') {
      if (stages['defense'] !== undefined) stages['defense'] = newStage;
      else if (stages['def'] !== undefined) stages['def'] = newStage;
      else stages['defense'] = newStage;
      return;
    }
    if (sk === 'speed' || sk === 'spe') {
      if (stages['speed'] !== undefined) stages['speed'] = newStage;
      else if (stages['spe'] !== undefined) stages['spe'] = newStage;
      else stages['speed'] = newStage;
      return;
    }
    stages[sk] = newStage;
  }
}

function getHighestBaseStatKey(pokemon: any): string {
  const stats = pokemon.base_stats || {};
  const attack = stats.attack !== undefined ? stats.attack : (stats.Attack || 0);
  const defense = stats.defense !== undefined ? stats.defense : (stats.Defense || 0);
  const spAtk = stats['special-attack'] !== undefined ? stats['special-attack'] : (stats.special_attack !== undefined ? stats.special_attack : (stats['Sp. Atk'] || 0));
  const spDef = stats['special-defense'] !== undefined ? stats['special-defense'] : (stats.special_defense !== undefined ? stats.special_defense : (stats['Sp. Def'] || 0));
  const speed = stats.speed !== undefined ? stats.speed : (stats.Speed || 0);

  const values = [
    { key: 'attack', val: attack },
    { key: 'defense', val: defense },
    { key: 'special-attack', val: spAtk },
    { key: 'special-defense', val: spDef },
    { key: 'speed', val: speed }
  ];

  let highest = values[0];
  for (let i = 1; i < values.length; i++) {
    if (values[i].val > highest.val) {
      highest = values[i];
    }
  }
  return highest.key;
}
