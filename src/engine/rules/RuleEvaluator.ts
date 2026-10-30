// The rule engine: evaluates the Rule schema used by abilities, items, moves, fields, statuses and trainer skills,
// official and homebrew alike.
//   runRules(event, rules, owner, ctx)      one combatant's rules; effects are applied at once (turn pipeline)
//   broadcastBattleEvent(engine, event, ctx) every combatant's ability/item/perk rules plus the move's own
//   evaluateRuleBlock(rule, user, ctx)       checks the conditions, then runs each action's handler
// The parts: ruleBasics (the Rule schema, context, small helpers), conditions (evaluateCondition), formula
// (evaluateFormula), actions/<kind>.ts (one handler per action id; actions/shared for their common helpers).
// CombatantProperties imports these modules and they import it back; that is safe because neither side calls the
// other while loading.

import { ABILITIES_ACTIONS } from './actions/abilities';
import {
  type ActionHandler,
  type CombatantState,
  type EvaluationContext,
  MAX_STAGE,
  type Rule,
  type RuleExecutionResult,
  engineState,
  eventTargetOf,
  fillLog,
  isTrue,
  nameOf,
  norm,
  optionalNumber,
  resolveTargets
} from './ruleBasics';
import { DAMAGE_ACTIONS } from './actions/damage';
import { FIELD_ACTIONS } from './actions/field';
import { ITEMS_ACTIONS } from './actions/items';
import { MOVES_ACTIONS } from './actions/moves';
import { STATS_ACTIONS } from './actions/stats';
import { STATUS_ACTIONS } from './actions/status';
import { TrainerSkillMechanics } from '../data/skills';
import { abilityLabel, berryScaledParams, checkDynamicProperty, doesAttackerBypassAbilities, formatAbilityName, getHolderPassives, getPassiveActionParameters, isAbilityBypassedFor, isAbilitySuppressed, isBreakableAbility, isCombatantLevitating } from '../CombatantProperties';
import { evaluateStatStageReduction, isImmuneToStatus } from '../immunity';
import { adjustedThreshold, evaluateAllConditions } from './conditions';
import { applyFormChange } from '../formChange';
import { getAbilityTriggers, getItemTriggers } from './triggers';
import {
  getStatStageValue,
  hasStatus,
  isMajorStatus,
  isVolatileStatus,
  moveHasFlag,
  normalizeStatKey,
  setStatStageValue,
  statusDuration,
  statusId,
  statusMatches,
  statusRules,
  storedStatusName,
  logName
} from './ruleHelpers';
import { itemUsedUp, layerBoostsOf, statusTurns } from './actions/shared';

/** Every action that has an effect here, by id (rules/actions/<kind>.ts). */
export const ACTION_HANDLERS: Record<string, ActionHandler> = {
  ...DAMAGE_ACTIONS, ...STATUS_ACTIONS, ...STATS_ACTIONS, ...ITEMS_ACTIONS, ...FIELD_ACTIONS, ...ABILITIES_ACTIONS, ...MOVES_ACTIONS
};

/**
 * Parses and executes a rule block. `user` owns the rule. Most effects come back as intents in the result
 * (applied by applyRuleResult); a few (form flags, items, copied abilities, cures) change the combatants directly.
 */
/**
 * A deal_damage with no log_text followed by a display_badge on the same target (burn, poison, toxic, sandstorm, hail,
 * Black Sludge, and any homebrew rule written the same way) is ONE damage message: the badge's text becomes the
 * damage's log_text, with the HP actually lost (`(-[amount] HP)` added when the text has no [amount]). PS logs one
 * `-damage|POKEMON|HP|[from] brn` per residual hit (sim/battle.ts spreadDamage); a separate badge printed a second
 * line, and one that still claimed damage when Magic Guard stopped it (PS magicguard.onDamage).
 */
export function withDamageLogsFolded(actions: Rule['actions']): Rule['actions'] {
  const out: any[] = [];
  for (let i = 0; i < (actions || []).length; i++) {
    const a: any = actions[i], next: any = actions[i + 1];
    const p = a?.parameters || {};
    if (a?.id === 'deal_damage' && !p.log_text && next?.id === 'display_badge' && next.parameters?.text &&
      next.parameters.target === p.target) {
      const text = String(next.parameters.text);
      out.push({ ...a, parameters: { ...p, log_text: /\[amount\]/.test(text) ? text : `${text} (-[amount] HP)` } });
      i++;
      continue;
    }
    out.push(a);
  }
  return out;
}

export function evaluateRuleBlock(rule: Rule, user: CombatantState, context: EvaluationContext): RuleExecutionResult {
  const result: RuleExecutionResult = {
    badges: [],
    damageDealt: [],
    healingApplied: [],
    statModifications: [],
    statusApplications: []
  };

  if (!evaluateAllConditions(rule.conditions, user, context)) return result;

  for (const action of withDamageLogsFolded(rule.actions || [])) {
    const params = berryScaledParams(action.parameters || {}, user, engineState(context));
    // No target given: the event's target when there is one, otherwise the rule's owner.
    const targets = resolveTargets(params.target || (context.target || context.defender ? 'target' : 'self'), user, context);
    const userName = nameOf(user);

    // Every action id is a handler in rules/actions/<kind>.ts; anything else is a passive property read by
    // CombatantProperties, not an effect to run here.
    if (Object.hasOwn(ACTION_HANDLERS, action.id)) {
      ACTION_HANDLERS[action.id]({ action, params, targets, user, userName, context, result, evaluateRuleBlock });
    }
  }

  return result;
}

/**
 * A status as it starts on `t`: its stored name, whether it's volatile, who caused it (source_id / source_side) and
 * its length (`turns_left`): the rule's `duration`, or a DM roll in `duration_min`-`duration_max`, else the official
 * length (data/statuses.ts StatusDurations; PS durations and durationCallbacks). Rolled only once the status sticks.
 */
/** A while_status condition's status is on the Pokémon (Comatose counts as asleep: PS nightmare.onStart). */
export const hasWhileStatus = (c: any, status: string, state: any) =>
  hasStatus(c, status) || (statusMatches(status, 'slp') && checkDynamicProperty(c, state, 'comatose_status_treatment'));

function newStatusEntry(t: any, app: { status: string; sourceId?: string; params?: Record<string, any> }, state: { combatants: any[] }): any | null {
  const type = storedStatusName(app.status);
  const spec = statusDuration(type) || {};
  const entry: any = { type, turns_active: 0, is_volatile: isVolatileStatus(type), ...(spec.values || {}) };
  if (spec.max_layers || optionalNumber(app.params?.max_layers)) entry.layers = 1;
  // Encore / Disable lock onto the Pokémon's last move (PS effectState.move) and fail without a usable one
  if (spec.last_move) {
    const last = t.last_move_used;
    if (!last || (spec.last_move.fail_flag && moveHasFlag({ name: last }, spec.last_move.fail_flag))) return null;
    entry.move = last;
  }
  const source = app.sourceId ? state.combatants.find((c: any) => c.id === app.sourceId) : undefined;
  // PS yawn.onTryHit: `if (target.status || !target.runStatusImmunity('slp')) return false;`
  if (spec.while_status && !hasWhileStatus(t, spec.while_status, state)) return null;
  if (spec.needs_status && ((t.status_conditions || []).some((sc: any) => isMajorStatus(sc.type)) || isImmuneToStatus(t, spec.needs_status, state))) return null;
  const cancelled = (t.status_conditions || []).filter((sc: any) => (spec.cancels || []).includes(String(sc.type).toLowerCase()));
  if (spec.needs_airborne && !isCombatantLevitating(t, state) && cancelled.length === 0) return null;
  if (cancelled.length) t.status_conditions = t.status_conditions.filter((sc: any) => !cancelled.includes(sc));
  // PS roost.onType: the type goes for the duration; switching out restores original_types (revertCombatantState)
  if (spec.removes_type && (t.types || []).some((x: string) => norm(x) === spec.removes_type)) {
    entry.types_was = [...t.types];
    if (t.original_types === undefined) {
      t.original_types = [...t.types];
      entry.set_original_types = true;
    }
    const left = spec.replace_with ? t.types.map((x: string) => norm(x) === spec.removes_type ? spec.replace_with : x)
      : t.types.filter((x: string) => norm(x) !== spec.removes_type);
    t.types = left.length ? left : ['normal'];
  }
  if (spec.opposite_gender && source) {
    const g = (c: any) => String(c.gender || '').charAt(0).toUpperCase();
    const known = (x: string) => x === 'M' || x === 'F' || x === 'G';
    if (known(g(t)) && known(g(source)) && !((g(t) === 'M' && g(source) === 'F') || (g(t) === 'F' && g(source) === 'M'))) return null;
  }
  if (entry.is_volatile && source && source.id !== t.id) Object.assign(entry, { source_id: source.id, source_side: source.side });
  let turns = statusTurns(t, type, app.params || {}, source);
  // PS taunt/encore/disable onStart: one more turn if the Pokémon has already acted, one less if it's still to move
  if (turns !== undefined && !(optionalNumber(app.params?.duration) !== undefined)) {
    if (spec.if_acted && t.has_acted) turns += spec.if_acted;
    if (spec.if_pending && t.pending_action) turns += spec.if_pending;
  }
  // The source's item can set a number on it (Binding Band: PS boundDivisor = 6)
  for (const act of source ? getPassiveActionParameters(source, state, 'set_status_value') : []) {
    const p = act.parameters || {};
    if (statusMatches(type, p.status) && p.field) entry[p.field] = Number(p.value);
  }
  if (turns !== undefined) entry.turns_left = turns;
  return entry;
}

/**
 * Applies one rule result's intents (damage, healing, stat stages, statuses, form changes) to `combatants`.
 * `attacker` is the event's attacker: it decides Mold Breaker-style bypasses and "dropped by an opponent".
 */
function applyRuleResult(res: RuleExecutionResult, state: { combatants: any[] }, attacker?: any, eventTarget?: any) {
  const find = (id: string) => state.combatants.find((c: CombatantState) => c.id === id);

  for (const dmg of res.damageDealt) {
    const t = find(dmg.targetId);
    if (t) t.current_hp = Math.max(0, t.current_hp - dmg.amount);
  }

  for (const heal of res.healingApplied) {
    const t = find(heal.targetId);
    // PS healblock.condition.onTryHeal: return false
    if (t && heal.amount > 0 && checkDynamicProperty(t, state, 'block_healing')) {
      res.badges.push(`🚫 ${t.name}'s healing was blocked!`);
      continue;
    }
    if (t) t.current_hp = Math.min(t.max_hp, t.current_hp + heal.amount);
  }

  const herbsUsed = new Set<any>();
  // applies every queued stat change not applied yet (a stacking status's layer boosts queue more further down)
  let statsDone = 0;
  const applyStatMods = () => { for (; statsDone < res.statModifications.length; statsDone++) {
    const mod = res.statModifications[statsDone];
    const t = find(mod.targetId);
    if (!t) continue;
    const stat = normalizeStatKey(mod.stat);
    let stages = mod.stages;
    const cause = (mod.sourceId && find(mod.sourceId)) || attacker;
    // PS intimidate.onStart: `if (target.volatiles['substitute']) this.add('-immune', target)` (no boost event at all)
    if (mod.source === 'intimidate' && stages < 0 && (t.substitute_hp > 0 || (t.status_conditions || []).some((s: any) => statusId(s.type) === 'substitute'))) {
      res.badges.push(`🛡️ ${t.name}'s Substitute kept off the Intimidate!`);
      continue;
    }
    const isOpponentCaused = !!mod.foeCaused || (!!cause && cause.id !== t.id);
    // Mold Breaker ignores breakable Simple / Contrary / Clear Body... (PS ignoringAbility), only for its own effects
    const abilityIgnored = isOpponentCaused && !!cause && cause.id !== t.id && isBreakableAbility(t) && doesAttackerBypassAbilities(cause, state);
    // PS adrenalineorb.onAfterBoost: Intimidate raises Speed even when an ability / Clear Amulet blocks the drop, but
    // not when Attack is already at -6 (boost.atk === 0) or Speed at +6; the orb is used up (intimidate_reaction
    // with even_if_blocked)
    if (mod.source === 'intimidate' && stages < 0 && getStatStageValue(t.stat_stages || {}, stat) > -6) {
      for (const p of getPassiveActionParameters(t, state, 'intimidate_reaction')) {
        if (!isTrue(p.parameters?.even_if_blocked)) continue;
        const boostStat = p.parameters?.stat || 'Speed';
        if (getStatStageValue(t.stat_stages || {}, normalizeStatKey(boostStat)) >= 6) continue;
        res.statModifications.push({ targetId: t.id, stat: boostStat, stages: Number(p.parameters?.stages) || 1, sourceId: t.id });
        if (isTrue(p.parameters?.consume)) herbsUsed.add(t);
      }
    }
    if (stages !== 0 && !abilityIgnored) {
      for (const act of getPassiveActionParameters(t, state, 'multiply_stat_stages')) {
        const m = parseFloat(act.parameters?.multiplier);
        if (isNaN(m)) continue;
        stages *= m;
        const verb = m < 0 ? 'inverted' : m > 1 ? 'doubled' : 'modified';
        res.badges.push(`${m < 0 ? '🔄' : '✨'} ${t.name}'s ${act.sourceName} ${verb} the stat modification!`);
      }
    }
    // PS mirrorarmor.onTryBoost: a drop from another Pokémon goes back to it (not one already bounced; not at -6)
    if (stages < 0 && !abilityIgnored && cause && cause.id !== t.id && mod.source !== 'mirror_armor' &&
        checkDynamicProperty(t, state, 'mirror_armor')) {
      if (getStatStageValue(t.stat_stages || {}, stat) === -6) continue;
      if (cause.current_hp > 0) {
        res.badges.push(`🪞 ${t.name}'s ${abilityLabel(t)} reflected the stat drop!`);
        res.statModifications.push({ targetId: cause.id, stat: mod.stat, stages, sourceId: t.id, source: 'mirror_armor' });
      }
      continue;
    }
    // PS clearbody / hypercutter / bigpecks / keeneye / clearamulet.onTryBoost: `if (source && target === source) return;`
    if (stages < 0 && !abilityIgnored && isOpponentCaused) {
      // the cause is the attacker the immunities see (Mist: PS mist.onTryBoost `source && target !== source`)
      const reduction = evaluateStatStageReduction(t, stat, mod.source === 'intimidate', { battleEngine: state, session: (state as any).session, attacker: cause });
      const abName = t.ability?.name || t.custom_ability?.name || (t.ability_id ? logName(t.ability_id) : '') || 'Ability';
      if (reduction.isBlocked) {
        res.badges.push(`🛡️ ${t.name}'s ${abName} blocked the stat reduction!`);
        continue;
      }
      if (reduction.modifyInstead !== undefined) {
        stages = reduction.modifyInstead;
        res.badges.push(`🛡️ ${t.name}'s ${abName} boosted its ${stat} instead!`);
      }
    }
    // PS rattled.onAfterBoost: an Intimidate Attack drop that went through raises another stat
    if (mod.source === 'intimidate' && stages < 0) {
      for (const p of getPassiveActionParameters(t, state, 'intimidate_reaction')) {
        if (isTrue(p.parameters?.even_if_blocked)) continue;
        res.statModifications.push({ targetId: t.id, stat: p.parameters?.stat || 'Speed', stages: Number(p.parameters?.stages) || 1, sourceId: t.id });
      }
    }
    t.stat_stages = t.stat_stages || {};
    const current = getStatStageValue(t.stat_stages, stat);
    const next = Math.max(-MAX_STAGE, Math.min(MAX_STAGE, current + stages));
    if (next === current) continue;
    setStatStageValue(t.stat_stages, stat, next);
    const diff = next - current;
    // PS stockpile.condition: `if (curDef !== target.boosts.def) this.effectState.def--` (layers that changed the stat)
    if (mod.countIn) mod.countIn.boosted = { ...(mod.countIn.boosted || {}), [mod.stat]: (Number(mod.countIn.boosted?.[mod.stat]) || 0) + 1 };
    const degree = Math.abs(diff) === 2 ? 'sharply ' : Math.abs(diff) >= 3 ? 'drastically ' : '';
    res.badges.push(mod.logText ? fillLog(mod.logText, { '[name]': t.name, '[stat]': stat }) : `📈 ${t.name}'s ${stat} ${degree}${diff > 0 ? 'rose' : 'fell'}!`);
    // PS opportunist / mirrorherb.onFoeAfterBoost: a foe's rise (not a copied one) is copied by the holder
    if (diff > 0 && mod.source !== 'opportunist') {
      for (const c of state.combatants) {
        if (c.side === t.side || c.current_hp <= 0) continue;
        const copy = getPassiveActionParameters(c, state, 'opportunist')[0];
        if (!copy) continue;
        res.statModifications.push({ targetId: c.id, stat: mod.stat, stages: diff, sourceId: c.id, source: 'opportunist' });
        if (copy.parameters?.consume === true || norm(copy.parameters?.consume) === 'true') herbsUsed.add(c);
      }
    }
    // PS pokemon.statsRaisedThisTurn (Burning Jealousy, Alluring Voice); cleared at the end of the turn
    if (diff > 0) t.stats_raised_this_turn = true;
    if (diff < 0) {
      t.stat_was_lowered = true;
      t.stats_lowered_this_turn = true; // PS pokemon.statsLoweredThisTurn (Lash Out); cleared at the end of the turn
      // PS ejectpack.onAfterBoost: any lowered stat arms the pack (it fires after the move / at the end of the turn)
      if (getPassiveActionParameters(t, state, 'eject_on_drop').some((p: any) => p.source === 'item')) t.eject_pack_pending = true;
      if (isOpponentCaused) t.stat_dropped_by_opponent = true;
    }
  } };
  applyStatMods();

  for (const app of res.statusApplications) {
    const t = find(app.targetId);
    if (!t) continue;
    // Mold Breaker drops only breakable ability immunities (Limber, Insomnia...), never type ones (isAbilityBypassedFor)
    // the attacker is the one the immunities see (Safeguard: PS `target !== source`)
    if (isImmuneToStatus(t, app.status, attacker && attacker.id !== t.id ? { ...state, battleEngine: state, attacker } : state)) {
      const abName = t.ability?.name || t.custom_ability?.name || (t.ability_id ? logName(t.ability_id) : '') || 'Ability';
      res.badges.push(`🛡️ ${t.name}'s ${abName} prevented ${app.status}!`);
      continue;
    }
    // PS uproar.condition.onAnySetStatus: while a Pokémon with a block_status_field passive (the Uproar volatile; any
    // homebrew status, ability or item) is out, nobody on the field gets that status, Rest and Yawn included
    const fieldBlock = state.combatants.filter((c: any) => c.current_hp > 0)
      .flatMap((c: any) => getHolderPassives(c, state, 'block_status_field'))
      .find((p: any) => statusMatches(app.status, p.parameters?.status || 'sleep'));
    if (fieldBlock) {
      res.badges.push(fillLog(fieldBlock.parameters?.log_text || `🚫 ${t.name} can't get ${app.status} right now!`, { '[name]': t.name }));
      continue;
    }
    t.status_conditions = t.status_conditions || [];
    // `replace`: the new major status takes the old one's place (PS rest onHit: setStatus, not trySetStatus)
    if ((app.params?.replace === true || norm(app.params?.replace) === 'true') && isMajorStatus(app.status)) {
      t.status_conditions = t.status_conditions.filter((sc: any) => !isMajorStatus(sc.type) || statusMatches(sc.type, app.status));
    }
    // One major status at a time (PS pokemon.setStatus fails if it has one); no doubled volatiles. Any spelling.
    const blockedByMajor = isMajorStatus(app.status) && t.status_conditions.some((sc: any) => isMajorStatus(sc.type));
    if (blockedByMajor) continue;
    const existing = t.status_conditions.find((sc: any) => statusMatches(sc.type, app.status) && statusMatches(app.status, sc.type));
    if (existing) {
      // A layered condition stacks instead (PS stockpile.condition.onRestart: layers++ up to 3)
      const maxLayers = optionalNumber(app.params?.max_layers) ?? statusDuration(app.status)?.max_layers;
      if (maxLayers && (Number(existing.layers) || 1) < maxLayers) {
        existing.layers = (Number(existing.layers) || 1) + 1;
        res.badges.push(`✨ ${t.name}'s ${existing.type} rose to ${existing.layers}!`);
        // PS stockpile.condition.onRestart: boost({def: 1, spd: 1}) again
        for (const [stat, stages] of Object.entries(layerBoostsOf(existing.type, existing))) res.statModifications.push({ targetId: t.id, stat, stages, sourceId: t.id, countIn: existing });
      }
      continue;
    }
    const entry = newStatusEntry(t, app, state);
    if (!entry) {
      res.badges.push(`❌ But it failed against ${t.name}!`);
      continue;
    }
    t.status_conditions.push(entry);
    const by = app.sourceId ? find(app.sourceId) : undefined;
    res.badges.push(app.params?.log_text
      ? fillLog(app.params.log_text, { '[name]': t.name, '[status]': entry.type, '[ability]': by ? abilityLabel(by) : 'Ability' })
      : `✨ ${t.name} was afflicted with ${logName(entry.type)}!`);
    // PS stockpile.condition.onStart: boost({def: 1, spd: 1}), counted on the entry (homebrew: apply_status layer_boosts)
    if (app.params?.layer_boosts) entry.layer_boosts = layerBoostsOf(entry.type, app.params);
    if (Object.keys(layerBoostsOf(entry.type, entry)).length) entry.boosted = {};
    for (const [stat, stages] of Object.entries(layerBoostsOf(entry.type, entry))) res.statModifications.push({ targetId: t.id, stat, stages, sourceId: t.id, countIn: entry });
    // PS synchronize.onAfterSetStatus: a burn / paralysis / poison from another Pokémon is passed back to it
    const giver = app.sourceId && app.sourceId !== t.id ? find(app.sourceId) : null;
    if (giver && giver.current_hp > 0 && !app.params?.synchronized && ['brn', 'par', 'psn', 'tox'].includes(statusId(entry.type)) &&
        checkDynamicProperty(t, state, 'synchronize')) {
      res.statusApplications.push({ targetId: giver.id, status: app.status, sourceId: t.id, params: { synchronized: true } });
      res.badges.push(`🔁 ${t.name}'s ${abilityLabel(t)} passed the ${entry.type} status back!`);
    }
    // PS poisonpuppeteer.onAnyAfterSetStatus: a poison from the holder's move also confuses (add_status_on_inflict)
    if (giver && giver.current_hp > 0 && app.moveCaused) {
      for (const p of getPassiveActionParameters(giver, state, 'add_status_on_inflict')) {
        if (p.parameters?.add_status && statusMatches(entry.type, p.parameters?.status)) {
          res.statusApplications.push({ targetId: t.id, status: p.parameters.add_status, sourceId: giver.id, params: {} });
          res.badges.push(`🎭 ${giver.name}'s ${abilityLabel(giver)} acted on ${t.name}!`);
        }
      }
    }
    // PS destinyknot.onAttract: the holder's infatuation goes back to its source too (pass_status_back {status})
    if (giver && giver.current_hp > 0 && !app.params?.synchronized &&
        getPassiveActionParameters(t, state, 'pass_status_back').some((p: any) => statusMatches(entry.type, p.parameters?.status))) {
      res.statusApplications.push({ targetId: giver.id, status: app.status, sourceId: t.id, params: { synchronized: true } });
      res.badges.push(`🔁 ${t.name}'s ${t.held_item?.name || formatAbilityName(String(t.held_item_id || ''))} passed the ${entry.type} back!`);
    }
    // `heal_percent`: heal once the status sticks (PS rest onHit: `if (!result) return result; ... this.heal(target.maxhp)`)
    const healPercent = optionalNumber(app.params?.heal_percent);
    if (healPercent && t.current_hp < t.max_hp) {
      const heal = Math.min(t.max_hp - t.current_hp, Math.floor(t.max_hp * healPercent / 100));
      t.current_hp += heal;
      res.badges.push(`💚 ${t.name} restored ${heal} HP!`);
    }
  }

  applyStatMods();
  // PS mirrorherb.onUse: the herb is used up once it has copied (all of one effect's rises)
  for (const c of herbsUsed) {
    res.badges.push(`🌿 ${nameOf(c)} used up its ${logName(c.held_item_id || 'item')}!`);
    const herb = c.held_item_id;
    c.held_item_id = null;
    c.held_item_consumed = true;
    c.item_lost = true;
    res.badges.push(...itemUsedUp(c, herb, state.combatants, state));
  }

  for (const fc of res.formChanges || []) {
    const t = find(fc.targetId);
    if (!t) continue;
    if (!applyFormChange(t, fc)) continue;
    if (fc.logText) {
      let text = fc.logText.replace(/\[user\.name\]/g, nameOf(t)).replace(/\[name\]/g, nameOf(t));
      if (eventTarget) text = text.replace(/\[target\.name\]/g, nameOf(eventTarget));
      res.badges.push(text);
    }
  }
}

/** A once-per-battle rule's key: a hash of its content. */
function onceKey(rule: Rule): string {
  let hash = 0;
  for (const ch of JSON.stringify(rule)) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return hash.toString(36);
}

/**
 * Runs an owned rule. A once-per-battle rule is only used up when its conditions pass, so "once, when HP drops to half"
 * isn't spent by an earlier hit that left HP above half. Conditions are checked once (a roll prompt isn't asked twice).
 */
function evaluateOwnedRule(rule: Rule, owner: any, context: EvaluationContext): RuleExecutionResult | null {
  if (!rule.once) return evaluateRuleBlock(rule, owner, context);
  const key = onceKey(rule);
  owner.once_rules_fired = owner.once_rules_fired || [];
  if (owner.once_rules_fired.includes(key)) return null;
  if (!evaluateAllConditions(rule.conditions, owner, context)) return null;
  owner.once_rules_fired.push(key);
  return evaluateRuleBlock({ ...rule, conditions: [] }, owner, context);
}

/** Rules a combatant brings to a broadcast: ability, held item, trainer perks. */
const ownedRules = (c: any, abilityIgnored = false): Rule[] => [
  ...(abilityIgnored ? [] : getAbilityTriggers(c)),
  ...getItemTriggers(c),
  ...(c.active_perks || []).flatMap((perk: string) => TrainerSkillMechanics[perk.toLowerCase()] || []),
  // a status's own hit reactions (PS beakblast.condition.onHit: contact burns the attacker)
  ...(c.status_conditions || []).flatMap((s: any) => statusRules(s?.type)).filter((r: Rule) => r.event?.id === 'on_attack_hit')
];

/**
 * Whether `combatant`'s rule belongs to this event, the way PS picks handlers: a hit's on_attack_hit rule is the
 * attacker's (onSourceDamagingHit / onAfterMoveSecondarySelf: Poison Touch, Life Orb, Shell Bell) unless the rule
 * says it is the target's (`owner: target`, PS onDamagingHit: Static, Justified...); on_damage_taken is the
 * damaged Pokémon's. Bystanders never react. Older rules without `owner` that test check_is_target are the target's.
 */
function ownsEventRule(rule: Rule, combatant: any, eventName: string, context: EvaluationContext): boolean {
  if (eventName === 'on_attack_hit') {
    const asksTarget = (rule.conditions || []).some(c => c.id === 'check_is_target' || c.id === 'check_is_defender');
    const owner = norm(rule.event?.parameters?.owner) || (asksTarget ? 'target' : 'attacker');
    const holder = owner === 'target' ? eventTargetOf(context) : context.attacker;
    return !!holder && holder.id === combatant.id;
  }
  if (eventName === 'on_damage_taken') {
    const damaged = context.defender || context.target;
    return !!damaged && damaged.id === combatant.id;
  }
  // PS onAfterMoveSecondarySelf (Life Orb, Shell Bell), onStart/onSwitchIn (Intimidate, Drizzle) and onSwitchOut
  // (Regenerator): the move's user, the Pokémon entering, the Pokémon leaving
  if (['on_after_move', 'on_enter_field', 'on_switch_out'].includes(eventName)) return !!context.attacker && context.attacker.id === combatant.id;
  // PS onAllyFaint (Receiver, Power of Alchemy): the fainted Pokémon's teammates still standing
  if (eventName === 'on_ally_faint') {
    const fainted = eventTargetOf(context);
    return !!fainted && fainted.side === combatant.side && fainted.id !== combatant.id && combatant.current_hp > 0;
  }
  return true;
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
  const fullContext: EvaluationContext = { ...eventContext, battleEngine: engine, eventId: eventName };
  const results: RuleExecutionResult[] = [];

  // While a Mold Breaker user's move runs, others' breakable abilities are ignored (Dazzling, Armor Tail, Queenly
  // Majesty...: PS sim/battle.ts suppressingAbility needs an activeMove)
  const duringMove = eventName === 'on_before_move_execution' || eventName === 'on_attack_hit';
  for (const combatant of engine.combatants) {
    // A suppressed ability does nothing (PS pokemon.ignoringAbility: Neutralizing Gas, Gastro Acid), switch-ins included
    // (neutralizinggas.onSwitchInPriority 2 starts it before Intimidate's onStart)
    const ignored = isAbilitySuppressed(combatant, { battleEngine: engine }) ||
      (duringMove && isAbilityBypassedFor(combatant, { battleEngine: engine, attacker: eventContext.attacker }));
    for (const rule of ownedRules(combatant, ignored)) {
      if (rule.event?.id !== eventName || !ownsEventRule(rule, combatant, eventName, fullContext)) continue;
      if (!checkEventParameters(rule.event, fullContext, combatant)) continue;
      const res = evaluateOwnedRule(rule, combatant, { ...fullContext, ownedRule: true });
      if (res) results.push(res);
    }
  }

  // The move's own rules (official PS effects, MoveMechanics, homebrew triggers) run for its user when it connects
  const mover = fullContext.attacker || fullContext.target;
  if ((eventName === 'on_attack_hit' || eventName === 'on_after_move') && fullContext.move?.triggers && mover) {
    for (const rule of fullContext.move.triggers) {
      if (rule.event?.id === eventName && checkEventParameters(rule.event, fullContext, mover)) {
        results.push(evaluateRuleBlock(rule, mover, fullContext));
      }
    }
  }

  // The session and move ride along so status immunities can read the field (sun: no freezing) and the move
  // (sound moves go through a Substitute)
  const applyState = { ...engine, session: engine.session ?? eventContext.session, move: eventContext.move };
  for (const res of results) applyRuleResult(res, applyState, eventContext.attacker, eventContext.target);
  return results;
}

interface RuleRunResult {
  logs: string[];
  hpUpdates: Record<string, number>;
  statusUpdates: Record<string, any[]>;
  statStageUpdates: Record<string, Record<string, number>>;
  skipTurn?: boolean;
  blockMove?: boolean;
}

/**
 * Runs `rules` for `eventId` on behalf of `context.attacker` (the rules' owner) and applies their effects straight
 * away. `context` also carries activeCombatants, session, dmOverrides, actionDetails, move, target...
 * Returns the logs plus the HP / statuses / stat stages that changed, keyed by combatant id.
 */
export function runRules(eventId: string, rules: Rule[] | undefined, context: Record<string, any>): RuleRunResult {
  const out: RuleRunResult = { logs: [], hpUpdates: {}, statusUpdates: {}, statStageUpdates: {} };
  const matching = (rules || []).filter(r => r.event?.id === eventId);
  const owner = context.attacker;
  if (matching.length === 0 || !owner) return out;

  const active: any[] = context.activeCombatants || [];
  const combatants = active.includes(owner) ? active : [...active, owner];
  const field = context.session?.field_effects || {};
  const ctx: EvaluationContext = {
    ...context,
    activeCombatants: combatants,
    battleEngine: { weather: field.weather || 'Clear', terrain: field.terrain || 'none', combatants },
    eventId
  };

  const snapshot = (c: any) => [c.current_hp, JSON.stringify(c.status_conditions ?? null), JSON.stringify(c.stat_stages ?? null)];
  const before = new Map(combatants.map(c => [c, snapshot(c)]));

  for (const rule of matching) {
    if (!checkEventParameters(rule.event, ctx, owner)) continue;
    const res = evaluateOwnedRule(rule, owner, ctx);
    if (!res) continue;
    applyRuleResult(res, { ...ctx.battleEngine, session: ctx.session, move: ctx.move }, ctx.attacker, ctx.target);
    out.logs.push(...res.badges);
    if (res.skipTurn) out.skipTurn = true;
    if (res.blockMove) out.blockMove = true;
  }

  for (const c of combatants) {
    const [hp, statuses, stages] = before.get(c)!;
    const [hpNow, statusesNow, stagesNow] = snapshot(c);
    if (hpNow !== hp) out.hpUpdates[c.id] = c.current_hp;
    if (statusesNow !== statuses) out.statusUpdates[c.id] = c.status_conditions;
    if (stagesNow !== stages) out.statStageUpdates[c.id] = c.stat_stages;
  }
  return out;
}

/** Event parameters: move category for hits, damage source for damage taken, HP threshold for the owner. */
function checkEventParameters(
  event: { id: string; parameters?: Record<string, any> } | undefined,
  context: EvaluationContext,
  owner?: any
): boolean {
  if (!event || !event.parameters) return true;
  const p = event.parameters;
  const category = norm(context.move?.category || context.actionDetails?.moveCategory);

  if (event.id === 'on_attack_hit' && p.move_type && p.move_type !== 'Any') {
    if (category && category !== norm(p.move_type)) return false;
  }

  if (event.id === 'on_damage_taken' && p.damage_type && p.damage_type !== 'Any') {
    const isPhysical = category === 'physical';
    if (norm(p.damage_type) === 'physical' && !isPhysical) return false;
    if (norm(p.damage_type) === 'special' && isPhysical) return false;
  }

  if (event.id === 'on_hit_taken' && p.hit_result && p.hit_result !== 'Any' && p.hit_result !== context.hitResult) return false;

  if (event.id === 'on_hp_drops_below' && p.threshold && owner?.max_hp) {
    const percent = (owner.current_hp / owner.max_hp) * 100;
    if (percent > adjustedThreshold(owner, p.threshold, context)) return false;
  }

  return true;
}
