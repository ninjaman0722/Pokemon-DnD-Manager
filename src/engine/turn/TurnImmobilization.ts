import { StatusMechanics } from '../data/statuses';
import { RuleInterpreter } from '../RuleInterpreter';
import { applyInterpreterResult } from './TurnShared';
import { checkDynamicProperty, resolveCustomAbilityLog, formatAbilityName } from '../CombatantProperties';
import { AbilityMechanics } from '../data/abilities';
import { ItemMechanics } from '../data/items';

export function checkImmobilization(
  actor: any,
  activeStates: any[],
  session: any,
  dmOverrides: Record<string, any>,
  hpUpdates: Record<string, number>,
  statusUpdates: Record<string, any[]>,
  statStageUpdates: Record<string, Record<string, number>>,
  nextLogs: string[]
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
  const abId = actor.ability_id?.toLowerCase() || '';
  const fallbackRules = abId ? (AbilityMechanics[abId] || []) : [];
  const actorRules = actor.custom_ability?.triggers || actor.ability?.triggers || fallbackRules;
  const itemTriggers = (!actor.held_item_consumed) ? (actor.custom_held_item?.triggers || actor.held_item?.triggers || ItemMechanics[actor.held_item_id?.toLowerCase()]) : [];
  const allRules = [...(actorRules || []), ...(itemTriggers || [])];
  
  if (allRules && allRules.length > 0) {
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
      const res = RuleInterpreter.evaluate('on_before_move_execution', beforeMoveRules, ctx);
      if ((res as any).blockMove || res.skipTurn) {
        applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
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
          actionDetails
        };
        const res = RuleInterpreter.evaluate('on_before_move', rules, ctx);
        if (res.skipTurn) {
          isImmobilized = true;
        }
        applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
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
