import { planTurnActions, type PlannedAction } from './turn/turnPlan';
import { buildTurnOrder, getEffectiveSpeed, isSpeedReversed } from './turnOrder';

import { runRules } from './rules/RuleEvaluator';

import { getAbilityTriggers } from './rules/triggers';
import { engineContextOf } from './rules/ruleHelpers';

// Shared and sub-module imports
import { applyRuleUpdates, handleEntryFieldResolution, maintainStrongWeather } from './turn/TurnShared';

import { recordRolls, unansweredRolls, DAMAGE_ROLL_MIN, type Roll } from './rolls';
import { applyTransformation, markTransformationUsed, transformationOption, type Transformation } from './transformations';
import { createTurnState, runTurnStart, createRunUpdate, type EntryResult, type TurnResolutionResult } from './turn/turnState';
import { runAction, resortQueue, runPivotSwitches } from './turn/turnActions';
import { runResiduals } from './turn/residuals';
import { finishTurn } from './turn/turnEnd';

/**
 * Resolves a round. Never rolls: each chance event is a rollFor answered from dmOverrides. Run it on copies
 * first (dryRunTurn) to list the rolls the turn needs, and only save a result whose rolls are all answered.
 */
export function resolveTurn(
  activeCombatants: any[],
  combatantsAll: any[],
  session: any,
  dmOverrides: Record<string, any>
): TurnResolutionResult {
  // Switch-ins first: leads at battle start and Pokémon sent in after a faint enter before this turn's moves
  const entered = JSON.parse(JSON.stringify(activeCombatants));
  const entry = recordRolls(dmOverrides, () => resolvePendingEntries(entered, session, combatantsAll));
  // Mega Evolution / Ultra Burst / a signature Terastallization chosen with this turn's moves run inside runTurn,
  // after the switches and before the first move (BATTLE.md G11)
  // The queue as the turn starts: order and starting targets; its only rolls are the order's (Quick Claw, Quick Draw).
  const order = recordRolls(dmOverrides, () => planTurnActions(
    entered,
    session.queued_actions || {},
    isSpeedReversed(session, entered),
    dmOverrides,
    session,
    combatantsAll
  ));
  const previewActions = order.result;
  const { result, rolls } = recordRolls(dmOverrides, () => runTurn(previewActions, entered, combatantsAll, session, dmOverrides, entry.result));
  const all = [...entry.rolls, ...order.rolls, ...rolls];
  return { ...result, actions: previewActions, rolls: all.filter((r, i) => all.findIndex(o => o.key === r.key) === i) };
}

/**
 * Switch-in effects for the active Pokémon that haven't entered the field yet (no turns_on_field: the leads at battle
 * start, a replacement sent in after a faint, a Pokémon the DM deployed): hazards, then their on_enter_field rules
 * (Intimidate, Download, weather and terrain setters, Trace, Imposter...). PS sim/battle.ts runAction 'start' switches
 * every lead in, and sim/battle-actions.ts runSwitch runs all their SwitchIn handlers in one speed-sorted pass
 * (fieldEvent('SwitchIn'); Trick Room reverses it), so the slower weather setter's weather stays.
 */
function resolvePendingEntries(activeStates: any[], session: any, roster: any[] = []): EntryResult {
  const out: EntryResult = { logs: [], hpUpdates: {}, statusUpdates: {}, statStageUpdates: {} };
  // A strong weather whose source fainted last turn ends before the replacements come in
  maintainStrongWeather(session, activeStates, out.logs);
  const pending = activeStates.filter(c => c.current_hp > 0 && c.turns_on_field === undefined);
  if (pending.length === 0) return out;
  const ctx = engineContextOf(session, activeStates);
  pending.sort((a, b) => getEffectiveSpeed(b, ctx) - getEffectiveSpeed(a, ctx));
  if (isSpeedReversed(session, activeStates)) pending.reverse();
  for (const c of pending) {
    handleEntryFieldResolution(c, activeStates, session, out.hpUpdates, out.statusUpdates, out.statStageUpdates, out.logs, roster);
  }
  return out;
}

/**
 * Runs the transformations toggled on this turn's FIGHT actions (`transform: true`), Mega Evolution and Ultra Burst
 * first, then Terastallization, each group fastest first (PS sim/battle-queue.ts orders megaEvo 104 < terastallize
 * 106, then speed). The new ability starts at once (PS formeChange isPermanent -> setAbility -> Start: Mega
 * Charizard Y's Drought, Embody Aspect).
 */
function resolveQueuedTransformations(actives: any[], session: any, out: EntryResult = { logs: [], hpUpdates: {}, statusUpdates: {}, statStageUpdates: {} }): EntryResult {
  const queued = session.queued_actions || {};
  const ctx = engineContextOf(session, actives);
  const chosen = actives
    .filter(c => c.current_hp > 0 && queued[c.id]?.transform && queued[c.id]?.type === 'FIGHT')
    .map(c => ({ c, t: transformationOption(c, session) }))
    .filter((x): x is { c: any; t: Transformation } => !!x.t)
    .sort((a, b) => Number(a.t.label === 'Terastallize') - Number(b.t.label === 'Terastallize') || getEffectiveSpeed(b.c, ctx) - getEffectiveSpeed(a.c, ctx));
  for (const { c, t } of chosen) {
    // One per trainer: a second Pokémon of the same trainer toggled this turn finds it used up
    if (transformationOption(c, session) !== t) continue;
    out.logs.push(applyTransformation(c, t));
    markTransformationUsed(session, c, t);
    out.hpUpdates[c.id] = c.current_hp;
    const res = runRules('on_enter_field', getAbilityTriggers(c), { attacker: c, activeCombatants: actives, session });
    applyRuleUpdates(res, out.hpUpdates, out.statusUpdates, out.statStageUpdates, out.logs, actives);
  }
  return out;
}

const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v ?? null));

/**
 * The faint replacements' switch-ins once the last one is picked, before the next turn's choices (PS sim/battle.ts
 * checkFainted + runSwitch after the residuals): hazards, Intimidate, weather / terrain setters, Primal Reversion. On
 * copies; returns the updates to save (the shape resolveTurn returns, plus the new turn_order from post-entry Speeds),
 * or null when nothing is waiting, when an entry needs a roll (left to the next turn's preview, which asks it), or when
 * a replacement faints on the way in (the next resolve handles it as before).
 */
export function resolveReplacementEntries(activeCombatants: any[], combatantsAll: any[], session: any, answers: Record<string, any> = {}) {
  const entered = copy(activeCombatants);
  if (!entered.some((c: any) => c.current_hp > 0 && c.turns_on_field === undefined)) return null;
  const s = copy(session);
  const { result, rolls } = recordRolls(answers, () => resolvePendingEntries(entered, s, copy(combatantsAll)));
  if (unansweredRolls(rolls, answers).length > 0 || entered.some((c: any) => c.current_hp <= 0)) return null;
  return {
    ...result,
    updatedCombatants: entered,
    sessionUpdates: { field_effects: s.field_effects || {}, turn_order: buildTurnOrder(entered, s) }
  };
}

/** resolveTurn on copies, so nothing on the page changes: use its `rolls` to ask the DM before executing. */
export function dryRunTurn(activeCombatants: any[], combatantsAll: any[], session: any, dmOverrides: Record<string, any>): Roll[] {
  return resolveTurn(copy(activeCombatants), copy(combatantsAll), copy(session), dmOverrides).rolls;
}

/** One previewed hit: what the dry run did, with the damage range over the damage roll. */
export interface PreviewTarget {
  targetId: string;
  targetName: string;
  multiplier: number;
  isStab: boolean;
  isCrit: boolean;
  /** HP the hit takes at the DM's damage roll, or at the top of the range (100) until it is answered: the formula
   *  damage capped at the HP the target has, so it matches the log (PS pokemon.damage clamps to current HP) */
  expectedDamage: number;
  /** The same at the bottom of the range (85), or the answered damage */
  minDamage: number;
  /** The formula damage at the top of the range, before the cap */
  rawDamage?: number;
  /** 'always': it knocks the target out at every roll; 'possible': only at the top of the range */
  ko?: 'always' | 'possible';
  resolutionText?: string;
}

/** One previewed action, in the order the dry run ran it. */
export interface PreviewAction extends Omit<PlannedAction, 'targetResolutions'> {
  moveType?: string;
  moveCategory?: string;
  resolutionText?: string;
  targetResolutions: PreviewTarget[];
}

/**
 * The DM's turn preview: the resolver itself, dry run on copies (so the preview and the turn can't disagree). Each
 * action as it ran (immobilised, Berries, per hit: target, damage, crit, miss, fizzle, delayed, weather failure, Follow
 * Me) and the rolls the turn needs. Unanswered damage rolls are assumed 100; a second dry run with them at 85 gives
 * the low end of each damage range.
 */
export function previewTurn(activeCombatants: any[], combatantsAll: any[], session: any, dmOverrides: Record<string, any>): { actions: PreviewAction[]; rolls: Roll[] } {
  const run = (answers: Record<string, any>) => resolveTurn(copy(activeCombatants), copy(combatantsAll), copy(session), answers);
  const high = run(dmOverrides);
  const lowAnswers = { ...dmOverrides };
  for (const r of unansweredRolls(high.rolls, dmOverrides)) {
    if (/^(damageRoll|confusionDamageRoll)_/.test(r.key)) lowAnswers[r.key] = DAMAGE_ROLL_MIN;
  }
  const low = run(lowAnswers);
  const ran = (actions: PlannedAction[]) => actions.filter(a => a.ran);
  const lowActions = ran(low.actions);
  const actions = ran(high.actions).map((a): PreviewAction => {
    const lowAction = lowActions.find(l => l.pokemonId === a.pokemonId);
    const { selfHit, ran: _ran, ...shown } = a;
    const lowHit = lowAction?.selfHit ?? selfHit;
    const resolutionText = selfHit !== undefined
      ? `💫 Hurt itself in confusion! (-${lowHit === selfHit ? selfHit : `${Math.min(lowHit, selfHit)}–${selfHit}`} HP)`
      : a.resolutionText;
    const targetResolutions = a.targetResolutions.flatMap((r, i): PreviewTarget[] => {
      if (!r.outcome) return [];
      const lowOutcome = lowAction?.targetResolutions[i]?.targetId === r.targetId ? lowAction.targetResolutions[i].outcome : undefined;
      const { damage, targetName, isStab, isCrit, text } = r.outcome;
      // the HP it actually takes (the log's number): the formula damage stops at the target's HP
      const high = r.outcome.hpLost ?? damage;
      const low = lowOutcome ? lowOutcome.hpLost ?? lowOutcome.damage : high;
      const ko = r.outcome.ko ? ((lowOutcome?.ko ?? true) ? 'always' : 'possible') : undefined;
      return [{ targetId: r.targetId, targetName, multiplier: r.multiplier, isStab, isCrit, expectedDamage: high,
        minDamage: Math.min(high, low), rawDamage: damage, ...(ko ? { ko } : {}), resolutionText: text }];
    });
    return { ...shown, resolutionText, targetResolutions };
  });
  return { actions, rolls: high.rolls };
}

/** One round in PS order: the start of the turn and its state (turn/turnState), each action (turn/turnActions), the
 * residuals (turn/residuals), then faints, switch-outs and the result (turn/turnEnd). */
function runTurn(
  previewActions: PlannedAction[],
  activeCombatants: any[],
  combatantsAll: any[],
  session: any,
  dmOverrides: Record<string, any>,
  entry: EntryResult
): Omit<TurnResolutionResult, 'rolls' | 'actions'> {
  const t = createTurnState(previewActions, activeCombatants, combatantsAll, session, dmOverrides, entry);
  runTurnStart(t);
  // PS eachEvent('Update') between actions: created after the start of the turn, which may change the weather
  const runUpdate = createRunUpdate(t);
  let transformed = false;
  for (let i = 0; i < previewActions.length; i++) {
    // Mega Evolution / Ultra Burst / Terastallization come after the switches and Bag items, before the first move
    // (PS sim/battle-queue.ts order: switch 103 < megaEvo 104 < terastallize 106 < move 200), so a Drizzle switch-in
    // is overwritten by Mega Charizard Y's Drought. The rest of the queue is re-sorted by the new form's Speed and
    // priority (gen 8+ sim/battle.ts runAction).
    if (!transformed && previewActions[i].type !== 'SWITCH' && previewActions[i].type !== 'ITEM') {
      transformed = true;
      resolveQueuedTransformations(t.activeStates, session, { logs: t.nextLogs, hpUpdates: t.hpUpdates, statusUpdates: t.statusUpdates, statStageUpdates: t.statStageUpdates });
      resortQueue(t, i);
    }
    runAction(t, previewActions[i], runUpdate);
    // PS sim/battle.ts runAction end: a pivot's switchFlag is answered before the next action
    runPivotSwitches(t);
    resortQueue(t, i + 1);
  }
  runUpdate();
  return finishTurn(t, runResiduals(t, runUpdate));
}
