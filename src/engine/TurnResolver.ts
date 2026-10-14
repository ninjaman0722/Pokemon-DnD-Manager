import { calculateTurnPreview } from './TurnPreviewCalculator';
import { berryBlocked, buildTurnOrder, getEffectiveSpeed, isSpeedReversed, speedContext } from './turnOrder';
import {
  doesCombatantSuppressWeather,
  doesCombatantTrapOpponents,
  formatAbilityName,
  isImmuneToStatus,
  checkDynamicProperty,
  getMovePassiveParams,
  lockingStatus,
  resolveCustomAbilityLog
} from './CombatantProperties';

import { evaluateAllConditions, broadcastBattleEvent, runRules, hasWhileStatus, itemUsedUp } from './rules/RuleEvaluator';

import { getAbilityTriggers, getItemTriggers } from './rules/triggers';
import { weatherMatches, isMajorStatus, statusId, hasStatus } from './rules/ruleHelpers';
import { WeatherMechanics, TerrainMechanics, sideConditionsOf, SideConditionMechanics } from './data/fields';
import { StatusMechanics, StatusDurations, BATON_PASS_NO_COPY } from './data/statuses';
import { TrainerSkillMechanics } from './data/skills';
import { residualOrderOf } from './data/residualOrder';

// Shared and sub-module imports
import {
  applyRuleUpdates,
  applyActiveFormShifts,
  allyFaintEvent,
  applyMimicry,
  revertCombatantState,
  handleEntryFieldResolution,
  maintainStrongWeather,
  tickFieldEffect,
  triggerEjectPacks,
  replaceInSlot,
  triggerEmergencyExit
} from './turn/TurnShared';

import { checkImmobilization } from './turn/TurnImmobilization';
import { executeMoveAction, spendMovePP } from './turn/TurnMoveExecutor';
import { recordRolls, rollFor, type Roll } from './rolls';
import { isBerryItem, toPsId, withShowdownData } from './psMoves';
import { applyTransformation, markTransformationUsed, transformationOption, type Transformation } from './transformations';

interface TurnResolutionResult {
  logs: string[];
  hpUpdates: Record<string, number>;
  statusUpdates: Record<string, any[]>;
  statStageUpdates: Record<string, Record<string, number>>;
  sessionUpdates: any;
  updatedCombatants?: any[];
  /** Every roll this turn asked the table for. If any is unanswered (see unansweredRolls), don't save the result. */
  rolls: Roll[];
}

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

/** Conditions that end without a message (PS flinch and Protect have no -end line). */
const isSilentEnd = (type: string) => ['flinch', 'stall', 'allyswitch', 'roost', 'yawn'].includes(statusId(type)) || /protect/i.test(type);

type EntryResult = Pick<TurnResolutionResult, 'logs' | 'hpUpdates' | 'statusUpdates' | 'statStageUpdates'>;

/**
 * Switch-in effects for the active Pokémon that haven't entered the field yet (no turns_on_field: the leads at battle
 * start, a replacement sent in after a faint, a Pokémon the DM deployed): hazards, then their on_enter_field rules
 * (Intimidate, Download, weather and terrain setters, Trace, Imposter...). PS sim/battle.ts runAction 'start' switches
 * every lead in, and sim/battle-actions.ts runSwitch runs all their SwitchIn handlers in one speed-sorted pass
 * (fieldEvent('SwitchIn'); Trick Room reverses it), so the slower weather setter's weather stays.
 */
export function resolvePendingEntries(activeStates: any[], session: any, roster: any[] = []): EntryResult {
  const out: EntryResult = { logs: [], hpUpdates: {}, statusUpdates: {}, statStageUpdates: {} };
  // A strong weather whose source fainted last turn ends before the replacements come in
  maintainStrongWeather(session, activeStates, out.logs);
  const pending = activeStates.filter(c => c.current_hp > 0 && c.turns_on_field === undefined);
  if (pending.length === 0) return out;
  const ctx = speedContext(session, activeStates);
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
  const ctx = speedContext(session, actives);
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

function runTurn(
  previewActions: any[],
  activeCombatants: any[],
  combatantsAll: any[],
  session: any,
  dmOverrides: Record<string, any>,
  entry: EntryResult
): Omit<TurnResolutionResult, 'rolls'> {
  const engineContext = { session, battleEngine: { weather: session.field_effects?.weather || 'Clear', combatants: activeCombatants } };

  const nextLogs: string[] = [...entry.logs];
  const hpUpdates: Record<string, number> = { ...entry.hpUpdates };
  const statusUpdates: Record<string, any[]> = { ...entry.statusUpdates };
  const statStageUpdates: Record<string, Record<string, number>> = { ...entry.statStageUpdates };
  // Benched Pokémon a move reaches (Heal Bell's ally_party): their status changes are saved too
  const benchStatusBefore = new Map(combatantsAll.map(c => [c.id, JSON.stringify(c.status_conditions ?? [])]));
  const pendingFaints: any[] = [];
  const pendingPivots: any[] = [];
  const redirectMap: Record<string, string> = {};

  const activeStates = JSON.parse(JSON.stringify(activeCombatants));
  const findActive = (id: string) => activeStates.find((c: any) => c.id === id);
  // PS pokemon.activeTurns counts turns started on the field: one that comes in mid-turn has 0 at this turn's residual
  const activeAtStart = new Set<string>(activeStates.map((c: any) => c.id));
  for (const c of activeStates) {
    applyActiveFormShifts(c, session.field_effects?.weather || 'Clear', nextLogs, hpUpdates);
  }
  const nextActiveIds = [...(session.active_pokemon_ids || [])];
  const switchedOutClones: any[] = [];

  // A-1. CURE STATUSES IF IMMUNE
  for (const c of activeStates) {
    if (c.current_hp === 0) continue;
    if (c.ability_id && c.status_conditions) {
      const logName = c.name || c.species_id;
      const originalLength = c.status_conditions.length;
      c.status_conditions = c.status_conditions.filter((s: any) => !isImmuneToStatus(c, s.type, engineContext));
      if (c.status_conditions.length < originalLength) {
        statusUpdates[c.id] = c.status_conditions;
        const abName = formatAbilityName(c.ability?.name || c.custom_ability?.name || c.ability_id);
        nextLogs.push(`🛡️ ${logName}'s ${abName} cured its status!`);
      }
    }
  }

  // A0. ON TURN START INTERCEPTIONS
  for (const c of activeStates) {
    if (c.current_hp === 0) continue;
    for (const rules of [getAbilityTriggers(c), getItemTriggers(c)]) {
      const res = runRules('on_turn_start', rules, { attacker: c, activeCombatants: activeStates, session });
      applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
    }
    // Run trainer skills / perks triggers
    const trainerPerks = c.active_perks || [];
    for (const perkName of trainerPerks) {
      const rules = TrainerSkillMechanics[perkName.toLowerCase()];
      if (rules && rules.length > 0) {
        const res = runRules('on_turn_start', rules, { attacker: c, activeCombatants: activeStates, session });
        applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
      }
    }
  }

  // Who still has an action this turn (PS queue.willMove: Taunt/Encore last a turn longer on a Pokémon that has
  // already acted, Disable a turn shorter on one still to move). Cleared before the turn ends.
  for (const preview of previewActions) {
    const c = findActive(preview.pokemonId);
    if (c) c.pending_action = true;
    // the move it will use (PS queue.willMove(...).move: Sucker Punch, Upper Hand read it via check_pending_move)
    if (c && preview.type === 'FIGHT') c.pending_move = preview.actionDetails?.moveName;
    // PS beakblast.priorityChargeCallback: before any move the user gets the move's charge status (a passive
    // charge_status on the move)
    if (c && preview.type === 'FIGHT') {
      const moveName = preview.actionDetails?.moveName;
      const move = withShowdownData({ name: moveName, ...(c.moves_details?.[moveName] || {}) });
      for (const p of getMovePassiveParams(c, move, engineContext, 'charge_status')) {
        if (!p.status_name || hasStatus(c, p.status_name)) continue;
        c.status_conditions = [...(c.status_conditions || []), { type: p.status_name, turns_left: 1, turns_active: 0, is_volatile: true }];
        statusUpdates[c.id] = c.status_conditions;
        if (p.log_text) nextLogs.push(String(p.log_text).replace(/\[name\]/g, c.name || c.species_id));
      }
    }
    // PS fractional priority: Quick Claw / Quick Draw / Custap Berry activate as the order is set (Custap is eaten)
    if (!c || !preview.movesFirstBy) continue;
    nextLogs.push(`⚡ ${c.name || c.species_id}'s ${preview.movesFirstBy} let it move first!`);
    if (preview.consumesItem) {
      c.held_item_consumed = true; c.item_lost = true; if (/berry$/i.test(String(c.held_item_id || ''))) c.ate_berry = true;
      nextLogs.push(...itemUsedUp(c, c.held_item_id, activeStates, engineContext));
    }
  }

  // PS eachEvent('Update') after every action (sim/battle.ts runAction): status berries are eaten as soon as the status
  // lands (cheriberry.onUpdate, lumberry.onAfterSetStatus), not at the next turn start; never under a foe's Unnerve.
  // PS onWeatherChange (Ice Face): abilities react when the weather is set or ends, checked at the same points;
  // PS mimicry.onTerrainChange likewise for the terrain
  let lastWeather = String(session.field_effects?.weather || 'clear').toLowerCase();
  let lastTerrain = String(session.terrain || session.field_effects?.terrain || 'none').toLowerCase();
  const runUpdate = () => {
    const terrainNow = String(session.terrain || session.field_effects?.terrain || 'none').toLowerCase();
    if (terrainNow !== lastTerrain) {
      lastTerrain = terrainNow;
      for (const c of activeStates) applyMimicry(c, session, nextLogs, { session, battleEngine: { combatants: activeStates } });
    }
    const weatherNow = String(session.field_effects?.weather || 'clear').toLowerCase();
    if (weatherNow !== lastWeather) {
      lastWeather = weatherNow;
      for (const c of activeStates) {
        const rules = getAbilityTriggers(c).filter((r: any) => r.event?.id === 'on_weather_change');
        if (c.current_hp <= 0 || rules.length === 0) continue;
        const res = runRules('on_weather_change', rules, { attacker: c, activeCombatants: activeStates, session, dmOverrides });
        applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
      }
    }
    for (const c of activeStates) {
      if (c.current_hp <= 0) continue;
      const ofUpdate = (rules: any[]) => rules.filter((r: any) => r.event?.id === 'on_update');
      const isBerry = String(c.held_item_id || '').toLowerCase().endsWith('-berry');
      const itemRules = isBerry && berryBlocked(c, { battleEngine: { combatants: activeStates } }) ? [] : ofUpdate(getItemTriggers(c));
      const rules = [...ofUpdate(getAbilityTriggers(c)), ...itemRules];
      if (rules.length === 0) continue;
      const res = runRules('on_update', rules, { attacker: c, activeCombatants: activeStates, session, dmOverrides });
      applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
    }
  };

  for (const preview of previewActions) {
    runUpdate();
    const actor = findActive(preview.pokemonId);
    if (actor) { delete actor.pending_action; delete actor.pending_move; }
    if (!actor || actor.current_hp === 0) continue;
    // Sent out earlier this turn (Eject Button / Eject Pack: PS switches it out at once, so its action never runs)
    if (pendingPivots.some((p: any) => p.pokemonId === actor.id)) continue;
    actor.has_acted = true;

    const actorLogName = actor.name || actor.species_id;

    // Encore (PS encore.condition onOverrideAction): the Pokémon uses the encored move instead
    const encore = actor.status_conditions?.find((s: any) => statusId(s.type) === 'encore' && s.move);
    if (preview.type === 'FIGHT' && encore && preview.actionDetails?.moveName !== encore.move && actor.moves_details?.[encore.move]) {
      nextLogs.push(`🎶 ${actorLogName} must use ${encore.move.replace(/-/g, ' ')} because of Encore!`);
      preview.actionDetails = { ...preview.actionDetails, moveName: encore.move };
    }

    // PS lockedmove / rollout onLockMove: a locked Pokémon uses that move again, at the same foe while it can (PS
    // lastMoveTargetLoc), else the first foe standing
    // (PS uproar.condition.onLockMove too: a locks_move status)
    const lock = preview.type === 'FIGHT' ? lockingStatus(actor) : null;
    if (lock) {
      if (preview.actionDetails?.moveName !== lock.move) nextLogs.push(`😤 ${actorLogName} is locked into ${String(lock.move).replace(/-/g, ' ')}!`);
      const foe = (findActive(lock.target_id)?.current_hp ?? 0) > 0 ? findActive(lock.target_id) : activeStates.find((c: any) => c.side !== actor.side && c.current_hp > 0);
      preview.actionDetails = { ...preview.actionDetails, moveName: lock.move };
      if (foe) preview.targetResolutions = [{ targetId: foe.id, targetName: foe.name || foe.species_id, multiplier: 1, resolutionText: '' }];
    }

    // 1. Resolve Pre-Move Volatile Checks from overrides
    let isImmobilized = false;

    // Only run volatile/immobilization checks if executing a FIGHT action
    if (preview.type === 'FIGHT') {
      // PS runMove: pokemon.activeMoveActions++ (Fake Out, First Impression, Mat Block: only the first since entering)
      actor.move_actions = (actor.move_actions || 0) + 1;
      // Clear Destiny Bond / Grudge if taking a new action (PS grudge.condition.onBeforeMove: removeVolatile('grudge'))
      // and Glaive Rush's drawback (PS glaiverush.condition.onBeforeMove). PS destinybond.onPrepareHit: Destiny Bond used
      // while its volatile is still up fails (destiny_bond_was_up, read by its move_fails rule)
      if (actor.status_conditions) {
        if (actor.status_conditions.some((s: any) => statusId(s.type) === 'destinybond')) actor.destiny_bond_was_up = true;
        actor.status_conditions = actor.status_conditions.filter((s: any) => !['destinybond', 'grudge', 'glaiverush'].includes(statusId(s.type)));
        statusUpdates[actor.id] = actor.status_conditions;
      }

      const moveName = preview.actionDetails?.moveName;
      const move = moveName ? withShowdownData({ name: moveName, ...(actor.moves_details?.[moveName] || {}) }) : undefined;
      isImmobilized = checkImmobilization(actor, activeStates, session, dmOverrides, hpUpdates, statusUpdates, statStageUpdates, nextLogs, move);
    }

    if (isImmobilized) {
      // PS conditions.ts lockedmove: a lost turn (paralysis, flinch, confusion, sleep) doesn't restart the lock, so it
      // runs out at this turn's end; it confuses only if this was its last turn (onEnd: trueDuration <= 1), and never
      // a sleeping Pokémon (onResidual deletes it). Rollout / Ice Ball just end. Uproar's volatile keeps its duration.
      if (lock && statusId(lock.type) === 'lockedmove') {
        lock.uses_left = (Number(lock.uses_left) || 1) - 1;
        actor.status_conditions = actor.status_conditions.filter((s: any) => s !== lock);
        statusUpdates[actor.id] = actor.status_conditions;
        const move = withShowdownData({ name: lock.move, ...(actor.moves_details?.[lock.move] || {}) });
        const spec = getMovePassiveParams(actor, move, engineContext, 'lock_move')[0];
        const asleep = (actor.status_conditions || []).some((s: any) => statusId(s.type) === 'slp');
        if (lock.uses_left <= 0 && !asleep && [true, 'true'].includes(spec?.confuse_after) && actor.current_hp > 0) {
          nextLogs.push(`😵 ${actorLogName} became confused due to fatigue!`);
          const tired = runRules('on_after_move', [{ event: { id: 'on_after_move', parameters: {} }, conditions: [],
            actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Confused' } }] }] as any,
            { attacker: actor, target: actor, activeCombatants: activeStates, session, dmOverrides });
          applyRuleUpdates(tired, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
        }
      }
      continue;
    }

    if (preview.type === 'SWITCH' && preview.actionDetails.newPokemonId) {
      const isGhost = actor.types?.some((t: string) => t.toLowerCase() === 'ghost');
      let isTrapped = false;
      // A binding move holds it while its user is on the field (PS partiallytrapped.onTrapPokemon: source.isActive);
      // a status says so with a prevents_switch passive
      const preventsSwitch = (rules: any[]) => rules.some(r => r.event?.id === 'passive' && r.actions?.some((a: any) => a.id === 'prevents_switch'));
      const binding = (actor.status_conditions || []).find((s: any) =>
        preventsSwitch(StatusMechanics[String(s.type).toLowerCase()] || []) &&
        (!s.source_id || activeStates.some((o: any) => o.id === s.source_id && o.current_hp > 0))) ||
        // a side / field condition (Fairy Lock: PS fairylock.condition.onTrapPokemon)
        Object.keys(sideConditionsOf(session, actor.side)).map(type => ({ type: `held by ${type}` })).find(c => preventsSwitch(SideConditionMechanics[c.type.slice(8).toLowerCase()] || []));
      if (binding && !isGhost && !checkDynamicProperty(actor, engineContext, 'can_bypass_trapping')) {
        isTrapped = true;
        nextLogs.push(`❌ ${actorLogName} is ${binding.type.toLowerCase()} and cannot switch!`);
      }
      if (!isTrapped && !isGhost && !checkDynamicProperty(actor, engineContext, 'can_bypass_trapping')) {
        const shadowTagOpponent = activeStates.find((c: any) => doesCombatantTrapOpponents(c, engineContext, actor) && c.side !== actor.side);
        if (shadowTagOpponent) {
          isTrapped = true;
          const oppName = shadowTagOpponent.name || shadowTagOpponent.species_id;
          const abName = formatAbilityName(shadowTagOpponent.ability?.name || shadowTagOpponent.custom_ability?.name || shadowTagOpponent.ability_id || 'Shadow Tag');
          nextLogs.push(`❌ ${actorLogName} is trapped by ${oppName}'s ${abName} and cannot switch!`);
        }
      }

      if (isTrapped) {
        continue;
      }

      const newPokemon = combatantsAll.find(c => c.id === preview.actionDetails.newPokemonId);
      const newName = newPokemon?.name || 'teammate';
      nextLogs.push(`🏃 ${actorLogName} switched out for ${newName}!`);
      redirectMap[actor.id] = preview.actionDetails.newPokemonId;
      
      // the newcomer takes the same slot (PS sim/side.ts slots: future attacks and Wish aim at the slot)
      replaceInSlot(nextActiveIds, actor.id, preview.actionDetails.newPokemonId);

      // Broadcast on_switch_out dynamically
      const mockEngine = { combatants: activeStates };
      const resultsSwitchOut = broadcastBattleEvent(mockEngine, 'on_switch_out', {
        attacker: actor,
        target: actor,
        defender: actor
      });
      for (const res of resultsSwitchOut) {
        nextLogs.push(...res.badges);
        if (res.healingApplied) {
          for (const heal of res.healingApplied) {
            const target = activeStates.find((c: any) => c.id === heal.targetId) || combatantsAll.find((c: any) => c.id === heal.targetId);
            if (target) {
              hpUpdates[target.id] = target.current_hp;
            }
          }
        }
      }
      statusUpdates[actor.id] = actor.status_conditions;

      // Revert transient state overrides
      revertCombatantState(actor);
      const origActor = combatantsAll.find(c => c.id === actor.id);
      if (origActor) {
        revertCombatantState(origActor);
      }
      switchedOutClones.push(actor);

      // Clear stat stages for switched-out pokemon
      statStageUpdates[actor.id] = { hp: 0, attack: 0, defense: 0, "special-attack": 0, "special-defense": 0, speed: 0, accuracy: 0, evasion: 0 };
      actor.stat_stages = statStageUpdates[actor.id];

      // Clear volatile statuses
      if (actor.status_conditions) {
        actor.status_conditions = actor.status_conditions.filter((s: any) => !s.is_volatile);
        statusUpdates[actor.id] = actor.status_conditions;
      }

      // Apply entry hazards and abilities to entering pokemon
      if (newPokemon) {
        const enteringCloned = JSON.parse(JSON.stringify(newPokemon));
        enteringCloned.side = actor.side;
        
        // Sync activeStates
        const actorIdx = activeStates.findIndex((c: any) => c.id === actor.id);
        if (actorIdx > -1) {
          activeStates.splice(actorIdx, 1);
        }
        activeStates.push(enteringCloned);
        
        handleEntryFieldResolution(enteringCloned, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs, combatantsAll);
        // PS ejectpack.onAnySwitchIn (priority -4): a drop on this switch-in (Intimidate) sends the holder out now
        triggerEjectPacks(activeStates, combatantsAll, nextActiveIds, pendingPivots, nextLogs, engineContext);
      }
      continue;
    }

    if (preview.type === 'FIGHT' && preview.actionDetails.moveName) {
      const moveName = preview.actionDetails.moveName;
      const usedMove = withShowdownData({ name: moveName, ...(actor.moves_details?.[moveName] || {}) });
      const here = previewActions.indexOf(preview);
      const laterUse = (names: unknown, allyOnly: boolean) => {
        const wanted = String(names || moveName).split(',').map(m => toPsId(m.trim()));
        return previewActions.findIndex((o: any, k: number) => k > here && o.type === 'FIGHT' && wanted.includes(toPsId(o.actionDetails?.moveName)) &&
          (findActive(o.pokemonId)?.current_hp ?? 0) > 0 && (!allyOnly || (findActive(o.pokemonId)?.side === actor.side && o.pokemonId !== actor.id)));
      };
      const moveUp = (k: number) => { if (k > here + 1) previewActions.splice(here + 1, 0, previewActions.splice(k, 1)[0]); };
      // PS data/moves.ts firepledge / grasspledge / waterpledge onPrepareHit: an ally still to use a partner Pledge
      // makes this one wait, and moves right after it (queue.prioritizeAction) as the combination (sourceEffect)
      const combo = getMovePassiveParams(actor, usedMove, engineContext, 'combo_move')[0];
      const partner = combo ? laterUse(combo.partners, true) : -1;
      if (partner > here) {
        const ally = findActive(previewActions[partner].pokemonId);
        // the waiting Pledge has already run (PS runMove deducts PP before onPrepareHit)
        spendMovePP(actor, moveName, (preview.targetResolutions || []).map((r: any) => r.targetId), activeStates, engineContext, nextLogs);
        nextLogs.push(`⏳ ${actorLogName} is waiting for ${ally.name || ally.species_id}'s move...`);
        ally.combo_source = toPsId(moveName); // check_combatant_field combo_source (PS move.sourceEffect)
        moveUp(partner);
        continue;
      }
      // PS data/moves.ts round.onTry: the next Round in the queue moves up to go right after this one
      for (const p of getMovePassiveParams(actor, usedMove, engineContext, 'call_forward')) moveUp(laterUse(p.move, false));
      const sideBefore = JSON.stringify([sideConditionsOf(session, 'player'), sideConditionsOf(session, 'opponent')]);
      executeMoveAction(
        actor,
        preview.actionDetails.moveName,
        preview,
        activeStates,
        combatantsAll,
        session,
        dmOverrides,
        redirectMap,
        nextActiveIds,
        switchedOutClones,
        pendingFaints,
        pendingPivots,
        hpUpdates,
        statusUpdates,
        statStageUpdates,
        nextLogs
      );
      delete actor.combo_source;
      delete actor.destiny_bond_was_up;
      // PS allyswitch.onHit / battle.swapPosition: the user trades slots with the ally at the far end of its side (fails
      // without one, or from the middle of three); the actions still to come that aim at either slot follow the slot
      // (PS targets by location), so a foe's move at the user now hits the ally. A passive swap_with_ally on the move.
      if (!actor.last_move_failed && getMovePassiveParams(actor, usedMove, engineContext, 'swap_with_ally').length > 0) {
        const sideIds = nextActiveIds.filter(id => findActive(id)?.side === actor.side);
        const pos = sideIds.indexOf(actor.id);
        const ally = findActive(sideIds[pos === 0 ? sideIds.length - 1 : 0]);
        if (sideIds.length < 2 || (sideIds.length === 3 && pos === 1) || !ally || ally.id === actor.id || ally.current_hp <= 0) {
          actor.last_move_failed = true;
          nextLogs.push('❌ But it failed!');
        } else {
          const i = nextActiveIds.indexOf(actor.id), j = nextActiveIds.indexOf(ally.id);
          [nextActiveIds[i], nextActiveIds[j]] = [ally.id, actor.id];
          const swap: Record<string, string> = { [actor.id]: ally.id, [ally.id]: actor.id };
          for (const later of previewActions.slice(previewActions.indexOf(preview) + 1)) {
            if (later.pokemonId === actor.id || later.pokemonId === ally.id) continue;
            for (const r of later.targetResolutions || []) if (swap[r.targetId]) r.targetId = swap[r.targetId];
          }
          nextLogs.push(`🔀 ${actorLogName} and ${ally.name || ally.species_id} switched places!`);
        }
      }
      // PS afteryou.onHit queue.prioritizeAction / quash.onHit action.order = 201: the target's queued action moves to
      // right after this one / to the end of the turn (a passive reorder_target on the move; only if it worked)
      for (const p of actor.last_move_failed ? [] : getMovePassiveParams(actor, usedMove, engineContext, 'reorder_target')) {
        const targetId = preview.targetResolutions?.[0]?.targetId;
        const at = previewActions.indexOf(preview);
        const k = previewActions.findIndex((o: any, j: number) => j > at && o.pokemonId === targetId);
        if (k < 0) continue;
        if (String(p.position || '').toLowerCase() === 'last') previewActions.push(previewActions.splice(k, 1)[0]);
        else if (k > at + 1) previewActions.splice(at + 1, 0, previewActions.splice(k, 1)[0]);
      }
      // PS onSideConditionStart (Wind Rider: +1 Atk when Tailwind starts on its side)
      if (JSON.stringify([sideConditionsOf(session, 'player'), sideConditionsOf(session, 'opponent')]) !== sideBefore) {
        const before = JSON.parse(sideBefore);
        for (const [n, side] of (['player', 'opponent'] as const).entries()) {
          for (const name of Object.keys(sideConditionsOf(session, side)).filter(k => !(k in before[n]))) {
            for (const holder of activeStates.filter((o: any) => o.side === side && o.current_hp > 0)) {
              const rules = getAbilityTriggers(holder).filter((r: any) => r.event?.id === 'on_side_condition_start' &&
                (!r.event.parameters?.condition || String(r.event.parameters.condition).toLowerCase() === name.toLowerCase()));
              if (rules.length === 0) continue;
              const res = runRules('on_side_condition_start', rules, { attacker: holder, activeCombatants: activeStates, session, dmOverrides });
              applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
            }
          }
        }
      }
    }
    maintainStrongWeather(session, activeStates, nextLogs);
  }
  runUpdate();

  // E. ROUND-END ENVIRONMENTAL & STATUS TICKS
  // Weather counts down first: on its last turn it ends before dealing damage (PS onFieldResidualOrder 1)
  tickFieldEffect(session, 'weather', nextLogs);
  const hasWeatherSuppression = activeStates.some((c: any) => doesCombatantSuppressWeather(c, engineContext));
  const effectiveWeather = hasWeatherSuppression ? 'clear' : (session.field_effects?.weather || 'clear').toLowerCase();

  // Speed ranks for the end of turn (reversed under Trick Room)
  const speedCtx = speedContext(session, activeStates);
  const endOfTurnOrder = [...activeStates].sort((a: any, b: any) => getEffectiveSpeed(b, speedCtx) - getEffectiveSpeed(a, speedCtx));
  if (isSpeedReversed(session, activeStates)) endOfTurnOrder.reverse();

  // PS sim/battle.ts fieldEvent('Residual'): every end-of-turn effect of every Pokémon is collected and run in one
  // global order (onResidualOrder, then speed, then onResidualSubOrder: comparePriority), not Pokémon by Pokémon.
  type Residual = { order: number; sub: number; rank: number; seq: number; holder?: any; run: () => void };
  const residuals: Residual[] = [];
  const addResidual = ([order, sub]: [number, number], holder: any, run: () => void) =>
    residuals.push({ order, sub, rank: holder ? endOfTurnOrder.indexOf(holder) : Number.MAX_SAFE_INTEGER, seq: residuals.length, holder, run });
  const hpBefore = new Map<string, number>(activeStates.map((c: any) => [c.id, c.current_hp]));
  const statusTouched = new Set<any>();
  const runFor = (c: any, rules: any[], extra: Record<string, any> = {}) => {
    const res = runRules('on_turn_end', rules, { attacker: c, activeCombatants: activeStates, session, dmOverrides, ...extra });
    applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
  };
  const turnEndRules = (rules: any[] | undefined) => (rules || []).filter((r: any) => r.event?.id === 'on_turn_end');

  for (const c of endOfTurnOrder) {
    if (c.current_hp === 0) continue;

    const logName = c.name || c.species_id;

    if (activeAtStart.has(c.id)) c.turns_on_field = (c.turns_on_field || 0) + 1;

    // Generic expiration/transition check for passive rules containing a check_turns_on_field condition
    const prevC = { ...c, turns_on_field: c.turns_on_field - 1 };
    const abTriggers = getAbilityTriggers(c);
    const allTriggers = [...abTriggers, ...getItemTriggers(c)];
    
    for (const rule of allTriggers) {
      if (rule.event?.id === 'passive') {
        const hasTurnCondition = rule.conditions?.some((cond: any) => cond.id === 'check_turns_on_field');
        if (hasTurnCondition) {
          const evalContextPrev = {
            session,
            battleEngine: {
              weather: session?.field_effects?.weather || 'Clear',
              terrain: session?.field_effects?.terrain || 'none',
              combatants: activeStates
            },
            attacker: prevC,
            target: prevC,
            defender: prevC
          };
          const evalContextCurr = {
            session,
            battleEngine: {
              weather: session?.field_effects?.weather || 'Clear',
              terrain: session?.field_effects?.terrain || 'none',
              combatants: activeStates
            },
            attacker: c,
            target: c,
            defender: c
          };
          const wasActive = evaluateAllConditions(rule.conditions, prevC, evalContextPrev);
          const isActive = evaluateAllConditions(rule.conditions, c, evalContextCurr);
          
          if (wasActive && !isActive && !c.slow_start_ended_log) {
            const abName = formatAbilityName(c.ability?.name || c.custom_ability?.name || c.ability_id);
            const defaultMsg = `✨ ${logName}'s ${abName} expired!`;
            let msg = resolveCustomAbilityLog(c, 'slow_start_end', defaultMsg, {
              '[name]': logName,
              '[ability]': abName
            });
            if (msg === defaultMsg) {
              msg = resolveCustomAbilityLog(c, 'duration_end', defaultMsg, {
                '[name]': logName,
                '[ability]': abName
              });
            }
            nextLogs.push(msg);
            c.slow_start_ended_log = true;
          }
        }
      }
    }

    // Item rules, one slot per rule (Leftovers 5.4, Black Sludge 5.4, Flame / Toxic Orb 28.3...)
    for (const rule of turnEndRules(getItemTriggers(c))) {
      addResidual(residualOrderOf('item', c.held_item_id, rule), c, () => runFor(c, [rule]));
    }

    // Trainer skills / perks
    for (const perkName of c.active_perks || []) {
      for (const rule of turnEndRules(TrainerSkillMechanics[perkName.toLowerCase()])) {
        addResidual(residualOrderOf('perk', perkName, rule), c, () => runFor(c, [rule]));
      }
    }

    // The weather's damage (PS onFieldResidualOrder 1: eachEvent('Weather'))
    for (const rule of turnEndRules(effectiveWeather !== 'clear' ? WeatherMechanics[effectiveWeather] : undefined)) {
      addResidual(residualOrderOf('weather', 'any', rule), c, () => runFor(c, [rule]));
    }

    // The terrain's effect (Grassy Terrain heal: PS onResidualOrder 5, sub 2)
    const activeTerrain = (session.field_effects?.terrain || '').toLowerCase();
    for (const rule of turnEndRules(activeTerrain && activeTerrain !== 'none' ? TerrainMechanics[activeTerrain] : undefined)) {
      addResidual(residualOrderOf('terrain', `${activeTerrain}terrain`, rule), c, () => runFor(c, [rule]));
    }

    // Ability rules (Speed Boost 28.2, Rain Dish 1, Shed Skin 5.3...)
    for (const rule of turnEndRules(abTriggers)) {
      addResidual(residualOrderOf('ability', c.ability_id || c.custom_ability?.name, rule), c, () => runFor(c, [rule]));
    }

    // Cud Chew berry re-consumption (PS cudchew onResidualOrder 28, sub 2)
    if (c.cud_chew_berry && session.round === c.cud_chew_turn) addResidual(residualOrderOf('ability', 'cudchew'), c, () => {
      const originalBerry = c.cud_chew_berry;
      delete c.cud_chew_berry;
      delete c.cud_chew_turn;
      
      // The saved berry's official rules (the holder's current item may be something else by now)
      const rules = getItemTriggers({ held_item_id: originalBerry });
      if (rules.length > 0) {
        const rulesToRun = rules.map((r: any) => ({ ...r, conditions: [] }));
        const res = runRules('on_hp_drops_below', rulesToRun, { attacker: c, activeCombatants: activeStates, session });
        applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
        
        if (checkDynamicProperty(c, engineContext, 'cheek_pouch_active')) {
          const cheekHeal = Math.floor(c.max_hp / 3) // PS cheekpouch.onEatItem: heal(baseMaxhp / 3);
          c.current_hp = Math.min(c.max_hp, c.current_hp + cheekHeal);
          hpUpdates[c.id] = c.current_hp;
          const abName = formatAbilityName(c.ability?.name || c.custom_ability?.name || c.ability_id || 'Cheek Pouch');
          nextLogs.push(`🐹 ${abName} restored additional HP! (+${cheekHeal} HP)`);
        }
        const abChewName = formatAbilityName(c.ability?.name || c.custom_ability?.name || c.ability_id || 'Cud Chew');
        nextLogs.push(`🐮 ${logName} ate its saved ${formatAbilityName(originalBerry)} via ${abChewName}!`);
      }
    });

    // Harvest berry restoration (PS harvest onResidualOrder 28, sub 2)
    if (checkDynamicProperty(c, engineContext, 'harvest_active')) addResidual(residualOrderOf('ability', 'harvest'), c, () => {
      // PS harvest.onResidual: `!pokemon.item && items.get(pokemon.lastItem).isBerry` (an eaten item is last_item)
      const last = c.last_item || (c.held_item_consumed ? c.held_item_id : null);
      if ((c.held_item_id && !c.held_item_consumed) || !isBerryItem(last)) return;
      const isSun = weatherMatches(effectiveWeather, 'sun');
      if (rollFor(`harvest_${c.id}`, `${logName}'s Harvest restores its berry?`, { chance: isSun ? 100 : 50 })) {
        // the same as Recycle's restore_item (PS pokemon.setItem(lastItem))
        if (c.held_item && String(c.held_item.id || c.held_item.name || '').toLowerCase().replace(/[^a-z0-9]/g, '') !== String(last).toLowerCase().replace(/[^a-z0-9]/g, '')) c.held_item = null;
        Object.assign(c, { held_item_id: last, held_item_consumed: false, item_lost: false });
        delete c.last_item;
        const abName = formatAbilityName(c.ability?.name || c.custom_ability?.name || c.ability_id || 'Harvest');
        const itemName = formatAbilityName(c.held_item_id || 'Berry');
        nextLogs.push(`🍎 ${logName}'s ${abName} harvested a ${itemName}!`);
      }
    });

    // PS pickup.onResidual (order 28, sub 2): with no item, take one another active Pokémon used up this turn (its
    // lastItem; this.sample of several -> the table picks)
    if (checkDynamicProperty(c, engineContext, 'pickup_active')) addResidual(residualOrderOf('ability', 'pickup'), c, () => {
      if (c.current_hp <= 0 || (c.held_item_id && !c.held_item_consumed)) return;
      const pool = activeStates.filter((o: any) => o.id !== c.id && o.current_hp > 0 && o.used_item_this_turn && o.last_item);
      if (pool.length === 0) return;
      const pick = rollFor(`pickup_${c.id}`, `Whose used item does ${logName}'s Pickup find?`,
        { choices: pool.map((o: any) => ({ value: o.id, label: `${o.name || o.species_id} (${formatAbilityName(o.last_item)})` })) });
      const from = pool.find((o: any) => o.id === pick) || pool[0];
      Object.assign(c, { held_item_id: from.last_item, held_item: null, held_item_consumed: false, item_lost: false });
      delete from.last_item;
      nextLogs.push(`🎒 ${logName}'s ${formatAbilityName(c.ability?.name || c.custom_ability?.name || c.ability_id || 'Pickup')} found ${formatAbilityName(c.held_item_id)}!`);
    });

    // Healer status curing (PS healer onResidualOrder 5, sub 3)
    if (checkDynamicProperty(c, engineContext, 'healer_active')) addResidual(residualOrderOf('ability', 'healer'), c, () => {
      const activeAllies = activeStates.filter((other: any) => other.side === c.side && other.id !== c.id && other.current_hp > 0);
      const alliesWithStatus = activeAllies.filter((other: any) => other.status_conditions && other.status_conditions.length > 0);
      if (alliesWithStatus.length > 0 && rollFor(`healer_${c.id}`, `${logName}'s Healer cures an ally?`, { chance: 30 })) {
        const pick = rollFor(`healerTarget_${c.id}`, `Which ally does ${logName}'s Healer cure?`, {
          choices: alliesWithStatus.map((a: any) => ({ value: a.id, label: `${a.name || a.species_id} (${a.status_conditions.map((s: any) => s.type).join(', ')})` }))
        });
        const targetAlly = alliesWithStatus.find((a: any) => a.id === pick) || alliesWithStatus[0];
        // PS healer onResidual: cureStatus() = the major status
        const condIndex = targetAlly.status_conditions.findIndex((cond: any) => isMajorStatus(cond.type));
        if (condIndex !== -1) {
          const removed = targetAlly.status_conditions.splice(condIndex, 1)[0];
          statusUpdates[targetAlly.id] = targetAlly.status_conditions;
          const abName = formatAbilityName(c.ability?.name || c.custom_ability?.name || c.ability_id || 'Healer');
          nextLogs.push(`💖 ${logName}'s ${abName} cured ${targetAlly.name}'s ${removed.type}!`);
        }
      }
    });

    // Each status: its countdown and its own effect share its slot (PS: duration-- when its handler comes up)
    for (const cond of [...(c.status_conditions || [])]) {
      const type = cond.type.toLowerCase();
      const rules = StatusMechanics[type] || [];
      const slot = residualOrderOf('status', statusId(cond.type), turnEndRules(rules)[0]);
      addResidual(slot, c, () => {
        if (!c.status_conditions?.includes(cond)) return;
        statusTouched.add(c);
        // PS sim/battle.ts fieldEvent('Residual'): `duration--`, and at 0 the condition ends instead of acting
        const lengthSpec = StatusDurations[statusId(cond.type)];
        // PS nightmare: it ended (silently) when the Pokémon woke up
        if (lengthSpec?.while_status && !hasWhileStatus(c, lengthSpec.while_status, engineContext)) {
          c.status_conditions = c.status_conditions.filter((s: any) => s !== cond);
          return;
        }
        // PS partiallytrapped.onResidual: its source has left the field -> it ends silently
        if (lengthSpec?.ends_with_source && cond.source_id && !activeStates.some((o: any) => o.id === cond.source_id && o.current_hp > 0)) {
          c.status_conditions = c.status_conditions.filter((s: any) => s !== cond);
          return;
        }
        if (typeof cond.turns_left === 'number' && !lengthSpec?.before_move) {
          cond.turns_left -= 1;
          if (cond.turns_left <= 0) {
            c.status_conditions = c.status_conditions.filter((s: any) => s !== cond);
            if (cond.types_was) {
              c.types = cond.types_was;
              if (cond.set_original_types) delete c.original_types;
            }
            if (lengthSpec?.end_text) nextLogs.push(lengthSpec.end_text.replace(/\[name\]/g, logName));
            else if (!isSilentEnd(cond.type)) nextLogs.push(`💨 ${logName} is no longer affected by ${cond.type}.`);
            // PS yawn.onEnd trySetStatus('slp') / perishsong.onEnd faint()
            if (lengthSpec?.end_status) {
              runFor(c, [{ event: { id: 'on_turn_end' }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: lengthSpec.end_status } }] }]);
            }
            if (lengthSpec?.end_faint) c.current_hp = 0;
            return;
          }
          if (lengthSpec?.tick_text) nextLogs.push(lengthSpec.tick_text.replace(/\[name\]/g, logName).replace(/\[turns\]/g, String(cond.turns_left)));
        }
        // turns_active counts its end-of-turn ticks ([status.turns_active]: the toxic stage, PS tox.onResidual stage++)
        if (c.current_hp > 0) cond.turns_active = (cond.turns_active || 0) + 1;
        if (rules.length > 0 && c.current_hp > 0) {
          runFor(c, rules, { statusEntry: cond, actionDetails: { turnsActive: cond.turns_active || 0 } });
        }
      });
    }
  }

  // Delayed attacks (PS data/conditions.ts futuremove, onResidualOrder 3): on the end of turn N+2 the slot condition
  // ends and onEnd hits whoever is in the slot then (not if it fainted or is the user), with the move's damage worked
  // out now from the user's current stats, even if the user has left the field (PS gen 5+). A delay_attack move.
  const futures: any[] = session.field_effects?.future_attacks || [];
  const due = futures.filter((f: any) => (Number(session.round) || 1) >= Number(f.ends_round));
  if (due.length > 0) session.field_effects.future_attacks = futures.filter((f: any) => !due.includes(f));
  for (const f of due) {
    const occupant = activeStates.find((c: any) => c.id === nextActiveIds[f.slot]);
    addResidual(residualOrderOf('status', 'futuremove'), occupant, () => {
      if (!occupant || occupant.current_hp <= 0 || occupant.id === f.source_id) return;
      const active = activeStates.find((c: any) => c.id === f.source_id);
      const stored = combatantsAll.find((c: any) => c.id === f.source_id);
      const source = active || (stored && { ...JSON.parse(JSON.stringify(stored)), side: f.source_side });
      if (!source) return;
      const hit = { targetResolutions: [{ targetId: occupant.id, targetName: occupant.name || occupant.species_id, multiplier: 1, resolutionText: '' }] };
      const saved = active ? null : { hp: hpUpdates[source.id], status: statusUpdates[source.id], stages: statStageUpdates[source.id] };
      executeMoveAction(source, f.move, hit, activeStates, combatantsAll, session, dmOverrides, {}, nextActiveIds, switchedOutClones,
        pendingFaints, pendingPivots, hpUpdates, statusUpdates, statStageUpdates, nextLogs, false, { ...(f.move_data || {}) }, true);
      // a user that has left the field only lends its stats (PS: its Life Orb only works while it is active)
      if (saved) {
        for (const [map, v] of [[hpUpdates, saved.hp], [statusUpdates, saved.status], [statStageUpdates, saved.stages]] as [any, any][]) {
          if (v === undefined) delete map[source.id]; else map[source.id] = v;
        }
      }
    });
  }

  // Side (slot) conditions with an end-of-turn effect (Wish, PS onResidualOrder 4): on whoever holds the user's place
  // (`last_turn`: only on its final turn; `consume`: it ends once it has run)
  for (const side of ['player', 'opponent']) {
    for (const [name, left] of Object.entries(sideConditionsOf(session, side))) {
      for (const rule of turnEndRules(SideConditionMechanics[name.toLowerCase()])) {
        const p = rule.event?.parameters || {};
        if (p.last_turn && left !== 1) continue;
        const kept = session.field_effects[`${side}SideConditionValues`]?.[name] || {};
        const alive = activeStates.filter((c: any) => c.side === side && c.current_hp > 0);
        // `each`: every Pokémon on the side, in speed order (PS onResidual on a side condition: Fire Pledge)
        for (const holder of p.each ? alive : [alive.find((c: any) => c.id === kept.source_id) || alive[0]]) addResidual(residualOrderOf('side', name, rule), holder, () => {
          if (holder) runFor(holder, [rule], { conditionValue: kept.value });
          if (p.consume) {
            delete session.field_effects[`${side}SideConditions`][name];
            if (session.field_effects[`${side}SideConditionValues`]) delete session.field_effects[`${side}SideConditionValues`][name];
          }
        });
      }
    }
  }

  // Side conditions count down at PS onSideResidualOrder 26 (Reflect 1, Light Screen 2, Tailwind 5...)
  for (const side of ['player', 'opponent']) {
    for (const [name, left] of Object.entries(sideConditionsOf(session, side))) {
      if (typeof left !== 'number') continue;
      addResidual(residualOrderOf('side', name), null, () => {
        const all = session.field_effects[`${side}SideConditions`];
        if (!(name in all)) return;
        if (all[name] > 1) all[name] -= 1;
        else {
          delete all[name];
          nextLogs.push(`💨 The ${name} on the ${side}'s side ended.`);
        }
      });
    }
  }

  // Rooms, then terrain, count down at PS onFieldResidualOrder 27 (sub 1 Trick Room ... sub 7 terrains)
  addResidual(residualOrderOf('field', 'room'), null, () => {
    maintainStrongWeather(session, activeStates, nextLogs);
    tickFieldEffect(session, 'room', nextLogs);
  });
  addResidual(residualOrderOf('field', 'terrain'), null, () => tickFieldEffect(session, 'terrain', nextLogs));

  residuals.sort((a, b) => a.order - b.order || a.rank - b.rank || a.sub - b.sub || a.seq - b.seq);
  const faintOrder: any[] = [];
  for (const r of residuals) {
    // A Pokémon that has fainted has no more end-of-turn effects (PS damage()/heal() do nothing at 0 HP)
    if (r.holder && r.holder.current_hp === 0) continue;
    r.run();
    for (const c of activeStates) if (c.current_hp === 0 && hpBefore.get(c.id)! > 0 && !faintOrder.includes(c)) faintOrder.push(c);
  }
  runUpdate();

  for (const c of activeStates) {
    if (!activeAtStart.has(c.id) && c.current_hp > 0) c.turns_on_field = (c.turns_on_field || 0) + 1;
    if (c.current_hp !== hpBefore.get(c.id)) hpUpdates[c.id] = c.current_hp;
    if (statusTouched.has(c)) statusUpdates[c.id] = c.status_conditions;
  }
  for (const c of faintOrder) {
    const logName = c.name || c.species_id;
    nextLogs.push(`💀 ${logName} fainted!`);
    if (!pendingFaints.some(f => f.pokemonId === c.id)) {
      pendingFaints.push({ pokemonId: c.id, name: logName, side: c.side, ownerId: c.owner_id || '' });
      allyFaintEvent(c, activeStates, nextLogs, session);
    }
  }
  // PS emergencyexit.onEmergencyExit after the residual damage (poison, weather, Leech Seed...)
  for (const c of activeStates) triggerEmergencyExit(c, hpBefore.get(c.id), pendingPivots, nextLogs, { session, battleEngine: { weather: session.field_effects?.weather, combatants: activeStates } });

  for (const c of activeStates) {
    applyActiveFormShifts(c, session.field_effects?.weather || 'Clear', nextLogs, hpUpdates);
  }

  // What Baton Pass / Shed Tail hand to the replacement (PS sim/pokemon.ts copyVolatileFrom: the boosts and every
  // volatile but the noCopy ones; Shed Tail only the substitute), read by resolveReplacement's passedState
  for (const p of pendingPivots) {
    const out = activeStates.find((c: any) => c.id === p.pokemonId);
    if (!out || out.current_hp <= 0 || (p.reason !== 'baton-pass' && p.reason !== 'shed-tail')) continue;
    const baton = p.reason === 'baton-pass';
    p.passed = JSON.parse(JSON.stringify({
      stat_stages: baton ? out.stat_stages || {} : {},
      volatiles: baton ? (out.status_conditions || []).filter((s: any) => s.is_volatile && !BATON_PASS_NO_COPY.includes(statusId(s.type)) &&
        !String(s.type).startsWith('semi_invulnerable')) : [],
      substitute_hp: (baton ? out.substitute_hp : p.substitute_hp) || 0
    }));
  }

  // PS ejectpack.onResidual (order 29): a drop outside a move (Intimidate on a switch-in, residual drops)
  triggerEjectPacks(activeStates, combatantsAll, nextActiveIds, pendingPivots, nextLogs,
    { session, battleEngine: { weather: session.field_effects?.weather, combatants: activeStates } });

  for (const c of [...activeStates, ...switchedOutClones]) {
    delete c.eject_pack_pending;
    delete c.pending_action;
    delete c.pending_move;
    delete c.has_acted;
    delete c.hit_this_turn;
    delete c.tera_shell_move;
    delete c.stats_lowered_this_turn;
    delete c.stats_raised_this_turn;
    delete c.damaged_by_this_turn;
    delete c.used_item_this_turn;
  }

  for (const c of activeStates) {
    delete c.just_switched_in;
    const orig = combatantsAll.find(o => o.id === c.id);
    if (orig) {
      delete orig.just_switched_in;
    }
  }

  // PS side.faintedLastTurn (Retaliate): the sides that lost a Pokémon this turn
  session.field_effects = session.field_effects || {};
  session.field_effects.fainted_last_turn = [...new Set(pendingFaints.map((f: any) => f.side))];
  delete session.field_effects.moves_this_turn;
  for (const c of [...activeStates, ...switchedOutClones]) {
    delete c.turn_move_index;
    delete c.party_strikers;
    delete c.move_ignores_abilities;
    delete c.move_hit;
  }
  // Field counters (Echoed Voice) last one more turn: used this turn -> kept, else gone (PS pseudoWeather duration 2)
  for (const [name, counter] of Object.entries<any>(session.field_effects.counters || {})) {
    if (counter.fresh) counter.fresh = false;
    else delete session.field_effects.counters[name];
  }
  const sessionUpdates: any = {
    queued_actions: {},
    active_pokemon_ids: nextActiveIds,
    field_effects: session.field_effects,
    ...(session.transformations_used ? { transformations_used: session.transformations_used } : {})
  };

  const allReplacements = [...pendingFaints, ...pendingPivots];
  for (const c of combatantsAll) {
    if (activeStates.some((a: any) => a.id === c.id) || c.id in statusUpdates) continue;
    if (JSON.stringify(c.status_conditions ?? []) !== benchStatusBefore.get(c.id)) statusUpdates[c.id] = c.status_conditions;
  }
  if (allReplacements.length > 0) {
    sessionUpdates.phase = 'REPLACEMENT';
    sessionUpdates.replacement_queue = [...(session.replacement_queue || []), ...allReplacements];
    sessionUpdates.replacement_info = sessionUpdates.replacement_queue[0];
  } else {
    sessionUpdates.phase = 'ACTION_SELECTION';
    sessionUpdates.round = (session.round || 1) + 1;
    
    sessionUpdates.turn_order = buildTurnOrder(activeStates, session);
    sessionUpdates.current_turn_index = 0;
  }

  return {
    logs: nextLogs,
    hpUpdates,
    statusUpdates,
    statStageUpdates,
    sessionUpdates,
    updatedCombatants: [...activeStates, ...switchedOutClones]
  };
}
