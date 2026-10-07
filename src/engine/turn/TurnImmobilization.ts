import { StatusMechanics } from '../data/statuses';
import { applyRuleUpdates } from './TurnShared';
import { checkDynamicProperty, resolveCustomAbilityLog, formatAbilityName } from '../CombatantProperties';
import { runRules } from '../rules/RuleEvaluator';
import { getAbilityTriggers, getItemTriggers } from '../rules/triggers';
import { statusId } from '../rules/ruleHelpers';

export function checkImmobilization(
  actor: any,
  activeStates: any[],
  session: any,
  dmOverrides: Record<string, any>,
  hpUpdates: Record<string, number>,
  statusUpdates: Record<string, any[]>,
  statStageUpdates: Record<string, Record<string, number>>,
  nextLogs: string[],
  move?: any
): boolean {
  const actorLogName = actor.name || actor.species_id;
  let isImmobilized = false;
  const engineContext = { session, battleEngine: { weather: session?.field_effects?.weather || 'Clear', combatants: activeStates } };

  // Legacy skip_every_other_turn check (Truant property fallback)
  if (checkDynamicProperty(actor, engineContext, 'skip_every_other_turn')) {
    if (actor.truant_turn) {
      actor.truant_turn = false;
      if (!actor.status_conditions?.some((s: any) => s.type.toLowerCase() === 'loafing')) {
        actor.status_conditions = [...(actor.status_conditions || []), { type: 'loafing', turns_active: 0, is_volatile: true }];
        statusUpdates[actor.id] = actor.status_conditions;
      }
      const abName = formatAbilityName(actor.ability?.name || actor.custom_ability?.name || actor.ability_id || 'Ability');
      const msg = resolveCustomAbilityLog(actor, 'skip_turn', `💤 [name] is loafing around!`, {
        '[name]': actorLogName,
        '[ability]': abName
      });
      nextLogs.push(msg);
      return true;
    } else {
      actor.truant_turn = true;
    }
  }

  // Evaluate custom on_before_move_execution rules for the actor (e.g. Truant)
  const allRules = [...getAbilityTriggers(actor), ...getItemTriggers(actor)];
  
  if (allRules.length > 0) {
    const beforeMoveRules = allRules.filter((r: any) => r.event?.id === 'on_before_move_execution');
    if (beforeMoveRules.length > 0) {
      const ctx = {
        attacker: actor,
        target: null,
        defender: null,
        activeCombatants: activeStates,
        session,
        dmOverrides
      };
      const res = runRules('on_before_move_execution', beforeMoveRules, ctx);
      if (res.blockMove || res.skipTurn) {
        applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
        if (res.statusUpdates[actor.id] !== undefined) {
          actor.status_conditions = res.statusUpdates[actor.id];
          statusUpdates[actor.id] = actor.status_conditions;
        }
        return true;
      }
    }
  }

  // Recharge check
  if (actor.status_conditions?.some((s: any) => ['recharge', 'must_recharge', 'must-recharge'].includes(s.type.toLowerCase()))) {
    actor.status_conditions = actor.status_conditions.filter((s: any) => !['recharge', 'must_recharge', 'must-recharge'].includes(s.type.toLowerCase()));
    statusUpdates[actor.id] = actor.status_conditions;
    nextLogs.push(`💤 ${actorLogName} must recharge from using its last move!`);
    isImmobilized = true;
  } else {
    // Generic status immobilization checks via on_before_move trigger
    const activeConditions = actor.status_conditions || [];
    const actionDetails: Record<string, any> = {};
    for (const cond of activeConditions) {
      const type = (cond.type || cond || '').toLowerCase();
      const rules = StatusMechanics[type] || [];
      if (rules.length > 0) {
        const ctx = {
          attacker: actor,
          target: null,
          defender: null,
          activeCombatants: activeStates,
          session,
          dmOverrides,
          move,
          actionDetails: { ...actionDetails, move, moveName: move?.name, moveCategory: move?.category }
        };
        const res = runRules('on_before_move', rules, ctx);
        if (res.skipTurn) {
          isImmobilized = true;
        }
        applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
        // PS flinch.onBeforeMove: this.runEvent('Flinch', pokemon) (Steadfast: +1 Speed)
        if (res.skipTurn && statusId(type) === 'flinch') {
          const flinchRes = runRules('on_flinch', getAbilityTriggers(actor), { attacker: actor, activeCombatants: activeStates, session, dmOverrides });
          applyRuleUpdates(flinchRes, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
        }
        if (res.statusUpdates[actor.id] !== undefined) {
          actor.status_conditions = res.statusUpdates[actor.id];
          statusUpdates[actor.id] = actor.status_conditions;
        }
        if (isImmobilized) {
          break;
        }
      }
    }
  }

  return isImmobilized;
}
