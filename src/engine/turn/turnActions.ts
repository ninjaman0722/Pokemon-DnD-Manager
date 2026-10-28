// One turn (runTurn): running one queued action.

import { SideConditionMechanics, sideConditionsOf } from '../data/fields';
import { type TurnState } from './turnState';
import { abilityLabel, checkDynamicProperty, doesCombatantTrapOpponents, getMovePassiveParams, lockingStatus } from '../CombatantProperties';
import {
  applyRuleUpdates,
  handleEntryFieldResolution,
  maintainStrongWeather,
  replaceInSlot,
  revertCombatantState,
  triggerEjectPacks
} from './TurnShared';
import { broadcastBattleEvent, runRules } from '../rules/RuleEvaluator';
import { checkImmobilization } from './TurnImmobilization';
import { executeMoveAction } from './TurnMoveExecutor';
import { getAbilityTriggers } from '../rules/triggers';
import { spendMovePP } from './movePreparation';
import { statusDuration, statusId, statusRules, logName } from '../rules/ruleHelpers';
import { toPsId, withShowdownData } from '../psMoves';
import { getEffectiveSpeed, getInitiativeScore, isSpeedReversed } from '../turnOrder';
import { getModifiedMovePriority } from '../priorityCrit';
import { engineContextOf } from '../rules/ruleHelpers';
import { idList } from '../rules/ruleBasics';
import { runBagItem } from '../bagItems';
import { benchCanReplace, STRUGGLE_MOVE } from '../battleSetup';
import { speedTie } from './turnPlan';
import { rollFor, rollName } from '../rolls';
import { BATON_PASS_NO_COPY } from '../data/statuses';

/**
 * Gen 8+ dynamic speed (PS sim/battle.ts runAction, end): when the next queued action is a move, every queued action's
 * priority and speed are read again (sim/battle.ts getActionSpeed: the move's priority through ModifyPriority plus
 * its fractional priority; pokemon.getActionSpeed with Trick Room read live) and the rest of the queue is sorted by
 * order (3 = prioritized: Round, After You, Pledges; 201 = Quash; default 200), priority, then speed. Ties keep
 * their place (PS breaks them at random).
 */
export function resortQueue(t: TurnState, from: number) {
  const { previewActions, findActive, session, activeStates } = t;
  if (previewActions[from]?.type !== 'FIGHT') return;
  const ctx = engineContextOf(session, activeStates);
  const reversed = isSpeedReversed(session, activeStates);
  const remaining = previewActions.slice(from).map((a: any) => {
    const c = findActive(a.pokemonId);
    if (c && a.type === 'FIGHT') {
      const moveName = a.actionDetails?.moveName;
      const move = withShowdownData({ name: moveName, ...(c.moves_details?.[moveName] || {}) });
      a.priority = getModifiedMovePriority(c, move, ctx) + (a.fractionalPriority || 0);
    }
    return { a, initiative: c ? getInitiativeScore(c, reversed, ctx) : (a.initiative ?? 0) };
  });
  const fieldOrder = session.active_pokemon_ids || [];
  remaining.sort((x, y) => (x.a.order ?? 200) - (y.a.order ?? 200) || y.a.priority - x.a.priority || y.initiative - x.initiative ||
    speedTie(x.a, y.a, fieldOrder, t.dmOverrides));
  previewActions.splice(from, remaining.length, ...remaining.map(r => r.a));
}

/** The turn preview's line for a Pokémon that lost its turn to a status (by PS id) */
const IMMOBILE_TEXT: Record<string, string> = {
  slp: '💤 Fast asleep!', par: '⚡ Fully paralyzed!', frz: '❄️ Frozen solid!', attract: '💖 Immobilized by love!', flinch: '😖 Flinched!'
};

/** Switches `actor` out for the benched `newId` now (a chosen switch, or a pivot's): on_switch_out, the slot, stage and
 * volatile reset, then the newcomer's entry (hazards, abilities) and Eject Pack. `passed`: Baton Pass / Shed Tail state.
 * Returns the newcomer's name. */
export function switchPokemon(t: TurnState, actor: any, newId: string, passed?: PassedState | null, outLog?: string): string {
  const { activeStates, combatantsAll, engineContext, hpUpdates, nextActiveIds, nextLogs, pendingPivots, redirectMap, session, statStageUpdates, statusUpdates, switchedOutClones } = t;
  const actorLogName = actor.name || actor.species_id;
  const newPokemon = combatantsAll.find(c => c.id === newId);
  const newName = newPokemon?.name || 'teammate';
  nextLogs.push(outLog ? outLog.replace(/\[new\]/g, newName) : `🏃 ${actorLogName} switched out for ${newName}!`);
  redirectMap[actor.id] = newId;
  
  // the newcomer takes the same slot (PS sim/side.ts slots: future attacks and Wish aim at the slot)
  replaceInSlot(nextActiveIds, actor.id, newId);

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
    // Baton Pass / Shed Tail: what the replacement receives, before its entry (PS switchIn copyVolatileFrom, then runSwitch)
    if (passed) {
      enteringCloned.stat_stages = { ...(enteringCloned.stat_stages || {}), ...passed.stat_stages };
      statStageUpdates[enteringCloned.id] = enteringCloned.stat_stages;
      enteringCloned.status_conditions = [...(enteringCloned.status_conditions || []).filter((s: any) => !s.is_volatile), ...passed.volatiles];
      statusUpdates[enteringCloned.id] = enteringCloned.status_conditions;
      if (passed.substitute_hp > 0) enteringCloned.substitute_hp = passed.substitute_hp;
    }
    handleEntryFieldResolution(enteringCloned, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs, combatantsAll);
    // PS ejectpack.onAnySwitchIn (priority -4): a drop on this switch-in (Intimidate) sends the holder out now
    triggerEjectPacks(activeStates, combatantsAll, nextActiveIds, pendingPivots, nextLogs, engineContext);
  }
  return newName;
}

/** What a Baton Pass / Shed Tail user hands its replacement (PS sim/pokemon.ts copyVolatileFrom). */
export interface PassedState { stat_stages: Record<string, number>; volatiles: any[]; substitute_hp: number }

/** The boosts and volatiles (not the noCopy ones) a Baton Pass passes; Shed Tail only its new substitute. */
export function passedFrom(out: any, p: any): PassedState | null {
  if (!out || (!p.pass_stat_stages && !p.pass_substitute)) return null;
  const baton = !!p.pass_stat_stages;
  return JSON.parse(JSON.stringify({
    stat_stages: baton ? out.stat_stages || {} : {},
    volatiles: baton ? (out.status_conditions || []).filter((s: any) => s.is_volatile && !BATON_PASS_NO_COPY.includes(statusId(s.type)) &&
      !String(s.type).startsWith('semi_invulnerable')) : [],
    substitute_hp: p.pass_substitute ? (baton ? out.substitute_hp : p.substitute_hp) || 0 : 0
  }));
}

/**
 * Pivots switch out right after the action that set them (PS sim/battle.ts runAction end: a switchFlag makes a
 * 'switch' request mid-turn, and the replacement is in before the next action): U-turn, Volt Switch, Flip Turn,
 * Parting Shot, Baton Pass, Shed Tail, Eject Button, Eject Pack, Emergency Exit. The trainer's pick is a choice the DM
 * enters (`pivotSwitch_<id>`, like forcedSwitch_), from the pivot's own trainer's bench (benchCanReplace: in a multi battle
 * each player switches in from their own team); with nobody healthy there nothing happens (PS canSwitch).
 * Later moves at the slot hit the newcomer (redirectMap), and the newcomer gets this turn's residuals.
 */
export function runPivotSwitches(t: TurnState) {
  const { activeStates, combatantsAll, dmOverrides, findActive, nextActiveIds, pendingPivots } = t;
  for (let guard = 0; guard < 12; guard++) {
    const p = pendingPivots.find((x: any) => { const c = findActive(x.pokemonId); return c && c.current_hp > 0 && nextActiveIds.includes(c.id); });
    if (!p) return;
    pendingPivots.splice(pendingPivots.indexOf(p), 1);
    const out = findActive(p.pokemonId);
    const outName = out.name || out.species_id;
    const bench = combatantsAll.filter(c => c.side === out.side && c.id !== out.id && c.current_hp > 0 && !nextActiveIds.includes(c.id) && benchCanReplace(out, c) &&
      !activeStates.some((a: any) => a.id === c.id));
    if (bench.length === 0) continue;
    const pick = rollFor(`pivotSwitch_${out.id}`, `Which Pokémon comes in for ${rollName(out)}?`, {
      choices: bench.map(c => ({ value: c.id, label: rollName(c) }))
    }, dmOverrides);
    const incoming = bench.find(c => c.id === pick) || bench[0];
    const passed = passedFrom(out, p);
    switchPokemon(t, out, incoming.id, passed, `🔁 ${outName} went back! [new] came in!`);
  }
}

/** One queued action (PS sim/battle.ts runAction): the Update event first, then a switch, an item, a transformation or a
 * move (immobilization, trapping, executeMoveAction). Was the body of runTurn's action loop; `return` = next action. */
export function runAction(t: TurnState, preview: any, runUpdate: () => void) {
  const { activeStates, combatantsAll, dmOverrides, engineContext, findActive, hpUpdates, nextActiveIds, nextLogs, pendingFaints, pendingPivots, previewActions, redirectMap, session, statStageUpdates, statusUpdates, switchedOutClones } = t;
  runUpdate();
  const actor = findActive(preview.pokemonId);
  if (actor) { delete actor.pending_action; delete actor.pending_move; }
  if (!actor || actor.current_hp === 0) return;
  // Sent out earlier this turn (Eject Button / Eject Pack: PS switches it out at once, so its action never runs)
  if (pendingPivots.some((p: any) => p.pokemonId === actor.id)) return;
  actor.has_acted = true;

  const actorLogName = actor.name || actor.species_id;
  // What the turn preview shows for this action (previewTurn): that it ran, the Speed it acted at, a Berry eaten since
  // the turn started (PS eachEvent('Update'): a status Berry as soon as its status is there)
  preview.ran = true;
  preview.speed = getEffectiveSpeed(actor, engineContextOf(session, activeStates));
  const startItem = t.itemsAtStart[actor.id] || '';
  if (/-berry$/i.test(startItem) && actor.ate_berry && (actor.held_item_id !== startItem || actor.held_item_consumed)) {
    preview.resolutionText = `🍓 Ate held ${logName(startItem.toLowerCase())}!`;
  }
  // A Bag item (engine/bagItems.ts): its own on_bag_use rules on its target; it takes the turn
  if (preview.type === 'ITEM') { runBagItem(t, actor, preview); return; }
  if (preview.type === 'RUN') preview.resolutionText = '🏃 Attempting to flee!';

  // Encore (PS encore.condition onOverrideAction): the Pokémon uses the encored move instead
  const encore = actor.status_conditions?.find((s: any) => statusId(s.type) === 'encore' && s.move);
  if (preview.type === 'FIGHT' && encore && preview.actionDetails?.moveName !== encore.move && actor.moves_details?.[encore.move]) {
    nextLogs.push(`🎶 ${actorLogName} must use ${logName(encore.move)} because of Encore!`);
    preview.actionDetails = { ...preview.actionDetails, moveName: encore.move };
  }

  // PS lockedmove / rollout onLockMove: a locked Pokémon uses that move again, at the same foe while it can (PS
  // lastMoveTargetLoc), else the first foe standing
  // (PS uproar.condition.onLockMove too: a locks_move status)
  // Struggle (PS data/moves.ts struggle): typeless, joins the user's moves for this turn only (finishTurn removes it)
  if (preview.type === 'FIGHT' && toPsId(preview.actionDetails?.moveName) === 'struggle') {
    actor.moves_details = { ...(actor.moves_details || {}), [preview.actionDetails.moveName]: { ...STRUGGLE_MOVE } };
  }
  const lock = preview.type === 'FIGHT' ? lockingStatus(actor) : null;
  if (lock) {
    // `chosen`: what was queued before planTurnActions forced the locked move
    const chosen = 'chosen' in (preview.actionDetails || {}) ? preview.actionDetails.chosen : preview.actionDetails?.moveName;
    if (chosen !== lock.move) nextLogs.push(`😤 ${actorLogName} is locked into ${logName(lock.move)}!`);
    const foe = (findActive(lock.target_id)?.current_hp ?? 0) > 0 ? findActive(lock.target_id) : activeStates.find((c: any) => c.side !== actor.side && c.current_hp > 0);
    preview.actionDetails = { ...preview.actionDetails, moveName: lock.move };
    if (foe) preview.targetResolutions = [{ targetId: foe.id, targetName: foe.name || foe.species_id, multiplier: 1, resolutionText: '' }];
  }

  // 1. Resolve Pre-Move Volatile Checks from overrides
  let isImmobilized = false;
  const immobile: { reason?: string } = {};
  const logsBefore = nextLogs.length;
  const hpBefore = actor.current_hp;

  // Only run volatile/immobilization checks if executing a FIGHT action
  if (preview.type === 'FIGHT') {
    // PS runMove: pokemon.activeMoveActions++ (Fake Out, First Impression, Mat Block: only the first since entering)
    actor.move_actions = (actor.move_actions || 0) + 1;
    // Statuses that end when the holder moves again (StatusDurations ends_on_own_move: Destiny Bond, Grudge, Glaive
    // Rush; PS condition.onBeforeMove removeVolatile). PS destinybond.onPrepareHit: Destiny Bond used while its
    // volatile is still up fails (destiny_bond_was_up, read by its move_fails rule)
    if (actor.status_conditions) {
      if (actor.status_conditions.some((s: any) => statusId(s.type) === 'destinybond')) actor.destiny_bond_was_up = true;
      actor.status_conditions = actor.status_conditions.filter((s: any) => !statusDuration(s.type)?.ends_on_own_move);
      statusUpdates[actor.id] = actor.status_conditions;
    }

    const moveName = preview.actionDetails?.moveName;
    const move = moveName ? withShowdownData({ name: moveName, ...(actor.moves_details?.[moveName] || {}) }) : undefined;
    isImmobilized = checkImmobilization(actor, activeStates, session, dmOverrides, hpUpdates, statusUpdates, statStageUpdates, nextLogs, move, immobile);
  }

  if (isImmobilized) {
    // The preview's line: the status that stopped it, or the resolver's own log line (recharge, Truant, a homebrew rule)
    if (immobile.reason === 'confusion') preview.selfHit = hpBefore - actor.current_hp;
    else preview.resolutionText = IMMOBILE_TEXT[immobile.reason || ''] ?? nextLogs.slice(logsBefore).pop() ?? preview.resolutionText;
    // PS conditions.ts lockedmove: a lost turn (paralysis, flinch, confusion, sleep) doesn't restart the lock, so it
    // runs out at this turn's end; it confuses only if this was its last turn (onEnd: trueDuration <= 1), and never
    // a sleeping Pokémon (onResidual deletes it). Rollout / Ice Ball just end. Uproar's volatile keeps its duration.
    // PS twoturnmove.onMoveAborted: a charged move that can't be used this turn loses its charge (and Fly's / Dig's
    // semi-invulnerable state)
    if (lock && String(lock.type).startsWith('charging_')) {
      actor.status_conditions = actor.status_conditions.filter((s: any) => s !== lock && !String(s.type).startsWith('semi_invulnerable_'));
      statusUpdates[actor.id] = actor.status_conditions;
    }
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
    return;
  }

  if (preview.type === 'SWITCH' && preview.actionDetails.newPokemonId) {
    const isGhost = actor.types?.some((t: string) => t.toLowerCase() === 'ghost');
    let isTrapped = false;
    // A binding move holds it while its user is on the field (PS partiallytrapped.onTrapPokemon: source.isActive);
    // a status says so with a prevents_switch passive
    const preventsSwitch = (rules: any[]) => rules.some(r => r.event?.id === 'passive' && r.actions?.some((a: any) => a.id === 'prevents_switch'));
    const binding = (actor.status_conditions || []).find((s: any) =>
      preventsSwitch(statusRules(s.type)) &&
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
        const abName = abilityLabel(shadowTagOpponent, 'Shadow Tag');
        nextLogs.push(`❌ ${actorLogName} is trapped by ${oppName}'s ${abName} and cannot switch!`);
      }
    }

    if (isTrapped) {
      preview.resolutionText = nextLogs[nextLogs.length - 1];
      return;
    }

    const newName = switchPokemon(t, actor, preview.actionDetails.newPokemonId);
    preview.resolutionText = `🏃 Switching in ${newName}`;
    return;
  }

  if (preview.type === 'FIGHT' && preview.actionDetails.moveName) {
    const moveName = preview.actionDetails.moveName;
    const usedMove = withShowdownData({ name: moveName, ...(actor.moves_details?.[moveName] || {}) });
    const here = previewActions.indexOf(preview);
    const laterUse = (names: unknown, allyOnly: boolean) => {
      // the listed moves (none picked = this move itself)
      const wanted = (idList(names).length ? idList(names) : [moveName]).map(m => toPsId(m.trim()));
      return previewActions.findIndex((o: any, k: number) => k > here && o.type === 'FIGHT' && wanted.includes(toPsId(o.actionDetails?.moveName)) &&
        (findActive(o.pokemonId)?.current_hp ?? 0) > 0 && (!allyOnly || (findActive(o.pokemonId)?.side === actor.side && o.pokemonId !== actor.id)));
    };
    // PS queue.prioritizeAction: the action goes next, with order 3 so the speed re-sort keeps it there
    const moveUp = (k: number) => {
      if (k < 0) return;
      previewActions[k].order = 3;
      if (k > here + 1) previewActions.splice(here + 1, 0, previewActions.splice(k, 1)[0]);
    };
    // PS data/moves.ts firepledge / grasspledge / waterpledge onPrepareHit: an ally still to use a partner Pledge
    // makes this one wait, and moves right after it (queue.prioritizeAction) as the combination (sourceEffect)
    const combo = getMovePassiveParams(actor, usedMove, engineContext, 'combo_move')[0];
    const partner = combo ? laterUse(combo.partners, true) : -1;
    if (partner > here) {
      const ally = findActive(previewActions[partner].pokemonId);
      // the waiting Pledge has already run (PS runMove deducts PP before onPrepareHit)
      spendMovePP(actor, moveName, (preview.targetResolutions || []).map((r: any) => r.targetId), activeStates, engineContext, nextLogs);
      nextLogs.push(preview.resolutionText = `⏳ ${actorLogName} is waiting for ${ally.name || ally.species_id}'s move...`);
      ally.combo_source = toPsId(moveName); // check_combatant_field combo_source (PS move.sourceEffect)
      moveUp(partner);
      return;
    }
    // PS data/moves.ts round.onTry: the next Round in the queue moves up to go right after this one
    for (const p of getMovePassiveParams(actor, usedMove, engineContext, 'call_forward')) moveUp(laterUse(p.move, false));
    const sideBefore = JSON.stringify([sideConditionsOf(session, 'player'), sideConditionsOf(session, 'opponent')]);
    preview.moveType = usedMove.type || 'normal';
    preview.moveCategory = usedMove.category || 'physical';
    const moveLogs = nextLogs.length;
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
    // A move that reached no target (it failed, was blocked before its hits): the preview shows why
    if (!preview.resolutionText && !preview.targetResolutions.some((r: any) => r.outcome)) {
      preview.resolutionText = nextLogs.slice(moveLogs).filter(l => !l.startsWith('⚔️')).pop();
    }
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
      // (order 201 / 3: the speed re-sort keeps them there)
      previewActions[k].order = String(p.position || '').toLowerCase() === 'last' ? 201 : 3;
      if (previewActions[k].order === 201) previewActions.push(previewActions.splice(k, 1)[0]);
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
