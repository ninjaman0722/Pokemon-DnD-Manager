import { calculateTurnPreview } from './TurnPreviewCalculator';
import { getEffectiveSpeed, isSpeedReversed } from './turnOrder';

import { runRules } from './rules/RuleEvaluator';

import { getAbilityTriggers } from './rules/triggers';
import { engineContextOf } from './rules/ruleHelpers';

// Shared and sub-module imports
import { applyRuleUpdates, handleEntryFieldResolution, maintainStrongWeather } from './turn/TurnShared';

import { recordRolls, type Roll } from './rolls';
import { applyTransformation, markTransformationUsed, transformationOption, type Transformation } from './transformations';
import { createTurnState, runTurnStart, createRunUpdate, type EntryResult, type TurnResolutionResult } from './turn/turnState';
import { runAction, resortQueue } from './turn/turnActions';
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
  // Mega Evolution / Ultra Burst / a signature Terastallization chosen with this turn's moves happen before any move,
  // and the turn order uses the new form's Speed (PS sim/battle-queue.ts megaEvo order 104, terastallize 106; gen 8+
  // sim/battle.ts runAction re-sorts the queue by updated speeds)
  resolveQueuedTransformations(entered, session, entry.result);
  // The preview orders actions and picks targets; its only rolls are the order's (Quick Claw, Quick Draw).
  const order = recordRolls(dmOverrides, () => calculateTurnPreview(
    entered,
    session.queued_actions || {},
    isSpeedReversed(session, entered),
    dmOverrides,
    session,
    combatantsAll
  ));
  const { previewActions } = order.result;
  const { result, rolls } = recordRolls(dmOverrides, () => runTurn(previewActions, entered, combatantsAll, session, dmOverrides, entry.result));
  const all = [...entry.rolls, ...order.rolls, ...rolls];
  return { ...result, rolls: all.filter((r, i) => all.findIndex(o => o.key === r.key) === i) };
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
 * Charizard Y's Drought, Embody Aspect). Exported for the DM page's turn-order preview.
 */
export function resolveQueuedTransformations(actives: any[], session: any, out: EntryResult = { logs: [], hpUpdates: {}, statusUpdates: {}, statStageUpdates: {} }): EntryResult {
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

/** resolveTurn on copies, so nothing on the page changes: use its `rolls` to ask the DM before executing. */
export function dryRunTurn(activeCombatants: any[], combatantsAll: any[], session: any, dmOverrides: Record<string, any>): Roll[] {
  const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v ?? null));
  return resolveTurn(copy(activeCombatants), copy(combatantsAll), copy(session), dmOverrides).rolls;
}

/** One round in PS order: the start of the turn and its state (turn/turnState), each action (turn/turnActions), the
 * residuals (turn/residuals), then faints, switch-outs and the result (turn/turnEnd). */
function runTurn(
  previewActions: any[],
  activeCombatants: any[],
  combatantsAll: any[],
  session: any,
  dmOverrides: Record<string, any>,
  entry: EntryResult
): Omit<TurnResolutionResult, 'rolls'> {
  const t = createTurnState(previewActions, activeCombatants, combatantsAll, session, dmOverrides, entry);
  runTurnStart(t);
  // PS eachEvent('Update') between actions: created after the start of the turn, which may change the weather
  const runUpdate = createRunUpdate(t);
  for (let i = 0; i < previewActions.length; i++) {
    runAction(t, previewActions[i], runUpdate);
    resortQueue(t, i + 1);
  }
  runUpdate();
  return finishTurn(t, runResiduals(t, runUpdate));
}
