// Helpers the rule actions share with each other and with RuleEvaluator's applyRuleResult.

import {
  type CombatantState,
  type EvaluationContext,
  type RuleExecutionResult,
  engineState,
  eventTargetOf,
  nameOf,
  norm,
  optionalNumber,
  slug
} from '../ruleBasics';
import {
  abilityLabel,
  checkDynamicProperty,
  formatAbilityName,
  getHolderPassives,
  getPassiveActionParameters
} from '../../CombatantProperties';
import { evaluateAllConditions } from '../conditions';
import { evaluateFormula } from '../formula';
import { getAbilityTriggers } from '../triggers';
import { itemLockedTo } from '../../transformations';
import { rollFor, secondaryRollKey } from '../../rolls';
import { statusDuration, statusId, statusMatches, statusRules } from '../ruleHelpers';

/** Multiplier from t's own on_damage_calculation rules for indirect damage (0 = blocked, e.g. Magic Guard). */
/** PS magicguard onDamage: the Pokémon takes no damage except a move's direct hit (contact recoil, Mind Blown...). */
export function blocksIndirectDamage(t: any, state: { session?: any; battleEngine?: any }): boolean {
  return checkDynamicProperty(t, state.session, 'magic_guard') ||
    indirectDamageMultiplier(t, 1, t, { session: state.session, battleEngine: state.battleEngine } as EvaluationContext) === 0;
}

export function indirectDamageMultiplier(t: CombatantState, amount: number, user: CombatantState, context: EvaluationContext): number {
  let mult = 1.0;
  for (const rule of getAbilityTriggers(t)) {
    if (rule.event?.id !== 'on_damage_calculation') continue;
    const calcContext: EvaluationContext = {
      ...context,
      attacker: context.attacker || user,
      target: t,
      defender: t,
      calculated_damage: amount,
      damageType: 'indirect',
      eventId: 'on_damage_calculation'
    };
    if (!evaluateAllConditions(rule.conditions, t, calcContext)) continue;
    for (const act of rule.actions || []) {
      if (act.id !== 'multiply_damage') continue;
      const m = evaluateFormula(String(act.parameters?.multiplier), t, t, calcContext, true);
      if (!isNaN(m)) mult *= m;
    }
  }
  return mult;
}

/** Applies t's modify_status_damage effects (Heatproof halving burn) to an amount of `kind` damage. */
export function statusDamageModifier(t: CombatantState, kind: string, amount: number, context: EvaluationContext, matches = (s: string) => s === kind) {
  let source = '';
  for (const act of getPassiveActionParameters(t, context.session, 'modify_status_damage')) {
    const status = norm(act.parameters?.status_name);
    const m = parseFloat(act.parameters?.multiplier);
    if (status && matches(status) && !isNaN(m)) {
      amount = Math.floor(amount * m);
      source = act.sourceName;
    }
  }
  return { amount, source };
}

/**
 * Whether a chance effect applies; the DM rolls it (see rollFor). Secondary effects are suppressed by the
 * user's suppress_secondary_effects (Sheer Force), blocked by the target's Shield Dust, and their chance
 * scaled by secondary_chance_multiplier (Serene Grace). `what` names the effect in the roll prompt.
 */
export function chanceApplies(params: Record<string, any>, chance: number, user: CombatantState, t: CombatantState, context: EvaluationContext, result: RuleExecutionResult, what: string, key?: string): boolean {
  if (params.is_secondary !== true) {
    return rollFor(key || `chance_${context.eventId || 'event'}_${slug(what)}_${user.id}_on_${t.id}`, `${nameOf(user)}: ${what}?`, { chance }, context.dmOverrides);
  }
  const state = engineState(context);
  if (checkDynamicProperty(user, state, 'suppress_secondary_effects')) return false;
  // Shield Dust is breakable; Covert Cloak (an item) is not (PS shielddust flags.breakable; isAbilityBypassedFor)
  if (checkDynamicProperty(t, { ...state, attacker: user }, 'shield_dust_effect')) {
    const source = getPassiveActionParameters(t, state, 'shield_dust_effect')[0]?.sourceName || 'Shield Dust';
    result.badges.push(`🛡️ ${nameOf(t)}'s ${source} blocked the secondary effect!`);
    return false;
  }
  let finalChance = chance;
  // (and the Water Pledge rainbow on the user's side: PS waterpledge.condition.onModifyMove)
  for (const act of getHolderPassives(user, state, 'secondary_chance_multiplier')) {
    const m = parseFloat(act.parameters?.multiplier);
    finalChance *= isNaN(m) ? 2 : m;
  }
  if (key) return rollFor(key, `${nameOf(user)}'s ${abilityLabel(user)}: ${what}?`, { chance: finalChance }, context.dmOverrides);
  const moveName = context.move?.name || context.actionDetails?.moveName || '';
  // One roll per secondary and per hit (secondaryRollKey); the target is the move's target, also for a `self` part
  const rollTarget = eventTargetOf(context) || t;
  const effectKey = secondaryRollKey(user.id, moveName, rollTarget.id, Number(params.secondary_index) || 0, Number(context.actionDetails?.hitIndex) || 0);
  return rollFor(effectKey, `${nameOf(user)}'s ${moveName.replace(/-/g, ' ')}: ${what}?`, { chance: finalChance }, context.dmOverrides);
}

/**
 * PS sim/pokemon.ts transformInto: the user copies the target's stats (not HP), types, ability, weight, stat stages, the crit
 * volatiles and its moves at 5 PP (all undone on switch-out). Fails on a fainted target, one behind a Substitute, or
 * when either one has already transformed.
 */
export function transformInto(user: any, target: any): boolean {
  const hasSub = (c: any) => c.substitute_hp > 0 || (c.status_conditions || []).some((s: any) => statusId(s.type) === 'substitute');
  if (!target || target.current_hp <= 0 || hasSub(target) || target.transformed || user.transformed) return false;
  user.original_moves_details = { ...user.moves_details };
  user.original_stats = { ...user.base_stats };
  if (user.original_types === undefined) user.original_types = [...(user.types || [])];
  user.original_sprite = user.sprite_url;
  user.original_ability_id = user.ability_id || 'none';
  user.base_stats = { ...target.base_stats, hp: user.base_stats?.hp };
  user.moves_details = Object.fromEntries(Object.entries(target.moves_details || {}).map(([k, m]: [string, any]) => [k, { ...m, pp: 5 }]));
  user.types = [...(target.types || [])];
  // PS transformInto: this.weighthg = pokemon.weighthg
  if (target.weight !== undefined) { user.original_weight = user.weight ?? null; user.weight = target.weight; }
  user.sprite_url = target.sprite_url;
  user.ability_id = target.ability_id;
  user.stat_stages = { ...(target.stat_stages || {}) };
  user.transformed = true;
  copyCritVolatiles(user, target);
  return true;
}

/**
 * After a Pokémon's item is used up (PS sim/pokemon.ts useItem / eatItem, Fling, Natural Gift, Air Balloon): lastItem
 * (Recycle, Harvest, Pickup), usedItemThisTurn (Pickup), then runEvent('AfterUseItem'): an ally with give_item_to_ally
 * (Symbiosis, PS symbiosis.onAllyAfterUseItem) passes its own item over, not one locked to it. Returns the log lines.
 */
export function itemUsedUp(t: any, item: string | null | undefined, combatants: any[], state: any): string[] {
  if (item) t.last_item = item;
  t.used_item_this_turn = true; // cleared at the end of the turn
  const giver = combatants.find((c: any) => c.id !== t.id && c.side === t.side && c.current_hp > 0 &&
    c.held_item_id && !c.held_item_consumed && !itemLockedTo(c, c.held_item_id) && checkDynamicProperty(c, state, 'give_item_to_ally'));
  if (!giver || t.current_hp <= 0) return [];
  Object.assign(t, { held_item_id: giver.held_item_id, held_item: giver.held_item ?? null, held_item_consumed: false });
  Object.assign(giver, { held_item_id: null, held_item: null, item_lost: true });
  return [`🤝 ${nameOf(giver)} shared its ${formatAbilityName(String(t.held_item_id))} with ${nameOf(t)}!`];
}

/** A stacking status's per-layer boosts (StatusDurations layer_boosts, or a homebrew entry's own). */
export function layerBoostsOf(type: string, entryOrParams?: any): Record<string, number> {
  const own = entryOrParams?.layer_boosts;
  const raw = own ? (typeof own === 'string' ? (() => { try { return JSON.parse(own); } catch { return {}; } })() : own)
    : statusDuration(type)?.layer_boosts;
  return Object.fromEntries(Object.entries(raw || {}).map(([k, v]) => [k, Number(v) || 0]).filter(([, v]) => v));
}

/** The crit volatiles go with copied stat changes (PS transformInto, psychup.onHit, costar.onStart): the user drops its own
 *  Focus Energy / Dragon Cheer / Laser Focus and takes the source's. */
export function copyCritVolatiles(user: any, from: any) {
  const crit = (s: any) => statusRules(s?.type).some(r => r.event?.id === 'passive' && r.actions?.some(a => a.id === 'copied_with_boosts'));
  user.status_conditions = [...(user.status_conditions || []).filter((s: any) => !crit(s)),
    ...(from.status_conditions || []).filter(crit).map((s: any) => ({ ...s }))];
}

/** The roll key for a status's length on `t`. */
export const statusTurnsKey = (type: string, id: string) => `statusTurns_${statusId(type).replace(/[^a-z0-9]/g, '')}_${id}`;

/**
 * A status's starting `turns_left`: the rule's `duration`, or a DM roll in `duration_min`-`duration_max`, else the
 * official length (StatusDurations: fixed, or rolled), plus its `add`. Undefined: it has no length.
 */
export function statusTurns(t: any, type: string, p: Record<string, any> = {}, source?: any): number | undefined {
  const spec = statusDuration(type) || {};
  // The source's item can fix the length (Grip Claw: PS partiallytrapped.durationCallback `return 8`)
  for (const act of source ? getPassiveActionParameters(source, null, 'extend_status_duration') : []) {
    if (statusMatches(type, act.parameters?.status) && Number(act.parameters?.turns) > 0) return Number(act.parameters.turns);
  }
  const min = optionalNumber(p.duration_min) ?? spec.roll?.[0];
  const max = optionalNumber(p.duration_max) ?? spec.roll?.[1];
  let turns = optionalNumber(p.duration);
  if (turns === undefined && min !== undefined && max !== undefined) {
    const label = (spec.label || `How many turns does [name]'s ${type} last?`).replace('[name]', nameOf(t));
    turns = rollFor(statusTurnsKey(type, t.id), label, { min, max });
  }
  turns = turns === undefined ? spec.turns : turns + (spec.add || 0);
  return turns !== undefined && turns > 0 ? turns : undefined;
}
