// executeMoveAction, before the move hits (PS sim/battle-actions.ts runMove up to useMove).
import { runRules } from '../rules/RuleEvaluator';
import { weatherBlocksMove } from '../DamageCalculator';
import { rollFor, rollName, rollLabel } from '../rolls';
import { abilityLabel, holderRules, getMovePassiveParams, lockingStatus, doesCombatantBlockExplosions, formatAbilityName, checkDynamicProperty, resolveCustomAbilityLog, getPassiveActionParameters, getHolderPassives, getModifiedMoveType } from '../CombatantProperties';
import { partyStrikers } from '../battleSetup';
import { moveHasFlag, statusId, hasStatus, statusMatches, moveSlug, logName } from '../rules/ruleHelpers';
import { idList } from '../rules/ruleBasics';
import { MoveMechanics } from '../data/MoveMechanics';
import { showdownMoveRules, mergeMoveRules, withInflictedTurns } from '../ShowdownMoveRules';
import { withShowdownData, getPsMove, toPsId, allPsMoveNames, psMoveDetails } from '../psMoves';
import {
  getMoveAction,
  applyRuleUpdates,
  handleEntryFieldResolution,
  recordTurnMove,
  bumpFieldCounters
} from './TurnShared';
import { noDamageOutcome, type MoveRun, type MovePlan } from './moveRun';

/**
 * PS sim/battle-actions.ts runMove deductPP: the move loses 1 PP, plus 1 per foe with Pressure it aims at
 * (pressure.onDeductPP, not an ally's). Also used for a Pledge that waits for its partner (it already ran).
 */
export function spendMovePP(actor: any, moveName: string, targetIds: string[], activeStates: any[], state: any, nextLogs: string[]): boolean {
  const slot = actor.moves_details?.[moveName];
  if (!slot || slot.struggle_injected) return true;
  // PS deductPP: moveSlot.used = true (Last Resort), until it switches out
  if (!(actor.moves_used || []).includes(moveName)) actor.moves_used = [...(actor.moves_used || []), moveName];
  const currentPP = slot.pp !== undefined ? slot.pp : 20;
  if (currentPP <= 0) {
    nextLogs.push(`❌ ${actor.name || actor.species_id} has no PP left for ${logName(moveName)}!`);
    return false;
  }
  const pressure = targetIds.map(id => activeStates.find((c: any) => c.id === id))
    .filter((t: any) => t && t.side !== actor.side && checkDynamicProperty(t, state, 'pressure')).length;
  slot.pp = Math.max(0, currentPP - 1 - pressure);
  return true;
}

/** PS runMove: a move that can't be used now (Disable, Torment, Assault Vest, Imprison). True when it is stopped. */
export function moveIsBlocked(run: MoveRun): boolean {
  const { actor, moveName, activeStates, nextLogs, isDancerTriggered, bouncedMove, actorLogName, engineContext,
    sameMove } = run;
  // Disable (PS disable.condition onBeforeMove: the disabled move fails) and Torment (PS torment.onDisableMove: not
  // the same move twice in a row)
  const isDisabled = actor.status_conditions?.some((s: any) => statusId(s.type) === 'disable' && sameMove(s.move || s.disabled_move));
  if (isDisabled && !bouncedMove) {
    nextLogs.push(`❌ ${actorLogName}'s ${logName(moveName)} is disabled and cannot be used!`);
    return true;
  }
  if (!bouncedMove && actor.status_conditions?.some((s: any) => statusId(s.type) === 'torment') && sameMove(actor.last_move_used) && toPsId(moveName) !== 'struggle') {
    nextLogs.push(`❌ ${actorLogName} can't use ${logName(moveName)} twice in a row because of Torment!`);
    return true;
  }

  // PS data/items.ts assaultvest.onDisableMove: the holder can't use Status moves (Me First excepted); disable_status_moves
  const vest = bouncedMove || isDancerTriggered ? null : getPassiveActionParameters(actor, engineContext, 'disable_status_moves')[0];
  if (vest && String(actor.moves_details?.[moveName]?.category || getPsMove({ name: moveName })?.category || '').toLowerCase() === 'status' &&
      !idList(vest.parameters?.except).some((m: string) => m.trim() && sameMove(m.trim()))) {
    nextLogs.push(`❌ ${actorLogName} can't use the status move ${logName(moveName)} while holding its ${vest.sourceName}!`);
    return true;
  }
  // PS imprison.condition.onFoeBeforeMove: a foe holding Imprison that also knows this move stops it (not Struggle)
  const jailer = bouncedMove || toPsId(moveName) === 'struggle' ? null : activeStates.find((o: any) => o.side !== actor.side && o.current_hp > 0 &&
    Object.keys(o.moves_details || {}).some(sameMove) && getHolderPassives(o, engineContext, 'imprison_moves').length > 0);
  if (jailer) {
    nextLogs.push(`🔒 ${actorLogName} can't use the sealed ${logName(moveName)}! (${jailer.name || jailer.species_id}'s Imprison)`);
    return true;
  }
  return false;
}

/** A move that uses another one (Sleep Talk, Metronome, Copycat, Assist, Instruct: PS useMove). True when it ran. */
export function runCallingMove(run: MoveRun): boolean {
  const { actor, moveName, preview, activeStates, combatantsAll, session, dmOverrides, nextLogs, isDancerTriggered,
    bouncedMove, actorLogName, runCalledMove } = run;
  // A move that uses another move (PS useMove: no PP, the called move picks its own target):
  // - Sleep Talk (from 'Own'): onTry `source.status === 'slp' || comatose`; one of the user's moves without
  //   flags.nosleeptalk / charge (this.sample -> the table picks);
  // - Metronome (from 'Any'): any move with flags.metronome (PS metronome.onHit: moves.all().filter(flags.metronome));
  // - Copycat (from 'Last Used'): the last move anyone used (PS this.lastMove), unless flags.failcopycat.
  const callAction = !bouncedMove && !isDancerTriggered ? getMoveAction(moveName, 'call_own_move', actor.moves_details?.[moveName]) : null;
  if (callAction) {
    const p = callAction.parameters || {};
    const ctx = { session, battleEngine: { combatants: activeStates } };
    const fail = () => { nextLogs.push(`⚔️ ${actorLogName} used ${logName(moveName)}!`, '❌ But it failed!'); return true; };
    if (p.requires_status && !hasStatus(actor, p.requires_status) && !(statusMatches(p.requires_status, 'slp') && checkDynamicProperty(actor, ctx, 'comatose_status_treatment'))) return fail();
    const excluded = String(p.exclude_flags || '').split(',').map((f: string) => f.trim().toLowerCase()).filter(Boolean);
    const from = String(p.from || 'Own').toLowerCase();
    const callsAnother = (m: string, data: any) => getMoveAction(m, 'call_own_move', data) !== null;
    let options: string[] = [];
    if (from === 'any') {
      const needed = String(p.require_flag || '').trim().toLowerCase();
      options = allPsMoveNames().filter(m => (!needed || moveHasFlag({ name: m }, needed)) && !excluded.some(f => moveHasFlag({ name: m }, f)));
    } else if (from === 'party') {
      // Assist (PS assist.onHit: the moves of every other Pokémon on the user's team, without flags.noassist)
      const seen = new Set<string>();
      for (const c of combatantsAll.filter((o: any) => o.side === actor.side && o.id !== actor.id)) {
        for (const m of Object.keys(c.moves_details || {})) {
          if (seen.has(toPsId(m)) || callsAnother(m, c.moves_details[m]) || excluded.some(f => moveHasFlag({ ...c.moves_details[m], name: m }, f))) continue;
          seen.add(toPsId(m));
          options.push(m);
        }
      }
    } else if (from === 'last used') {
      const last = session.field_effects?.last_move;
      if (last && !excluded.some(f => moveHasFlag({ name: last }, f)) && !callsAnother(last, null)) options = [last];
    } else {
      options = Object.keys(actor.moves_details || {}).filter(m => toPsId(m) !== toPsId(moveName) &&
        !callsAnother(m, actor.moves_details[m]) && !excluded.some(f => moveHasFlag({ ...actor.moves_details[m], name: m }, f)));
    }
    if (options.length === 0) return fail();
    const called = String(rollFor(`calledMove_${actor.id}`, `Roll for the move ${rollName(actor)}'s ${rollLabel(moveName)} uses`,
      { choices: options.map(m => ({ value: m, label: rollLabel(m) })) }, dmOverrides));
    // A move the user doesn't know comes from PS data (Metronome / Copycat)
    const known = actor.moves_details?.[called];
    const teammate = combatantsAll.find((o: any) => o.side === actor.side && o.moves_details?.[called])?.moves_details?.[called];
    const calledData = withShowdownData({ name: called, ...(known || teammate || psMoveDetails(called)) }) as any;
    nextLogs.push(`${from === 'own' ? '💤' : '🎲'} ${actorLogName} used ${logName(moveName)}!`);
    runCalledMove(actor, called, calledData, !known);
    return true;
  }

  // PS data/moves.ts instruct.onHit: the target uses its last move again at once (with PP), unless it has none, it has
  // flags.failinstruct / charge, or it calls another move
  const instruct = !bouncedMove && !isDancerTriggered ? getMoveAction(moveName, 'instruct_target', actor.moves_details?.[moveName]) : null;
  if (instruct) {
    nextLogs.push(`⚔️ ${actorLogName} used ${logName(moveName)}!`);
    const target = activeStates.find((c: any) => c.id === preview.targetResolutions?.[0]?.targetId);
    const last = target?.last_move_used;
    const lastData = last ? target.moves_details?.[last] : null;
    if (!target || target.current_hp <= 0 || !lastData || (lastData.pp ?? 1) <= 0 || getMoveAction(last, 'call_own_move', lastData) ||
        ['failinstruct', 'charge'].some(f => moveHasFlag({ ...lastData, name: last }, f))) {
      nextLogs.push('❌ But it failed!');
      return true;
    }
    nextLogs.push(`📣 ${target.name || target.species_id} followed ${actorLogName}'s instructions!`);
    runCalledMove(target, last, withShowdownData({ name: last, ...lastData }) as any, false, true);
    return true;
  }
  return false;
}

/**
 * PS runMove up to useMove: choice lock, the move's data and rules, Damp, PP, the move's own failure checks (weather,
 * move_fails, Future Sight, Revival Blessing), Protean, on_using_move and the stall counter. Null when the move ends here.
 */
export function prepareMove(run: MoveRun): MovePlan | null {
  const { actor, moveName, preview, activeStates, combatantsAll, session, dmOverrides, nextActiveIds, pendingFaints,
    hpUpdates, statusUpdates, statStageUpdates, nextLogs, isDancerTriggered, bouncedMove, futureHit, actorLogName,
    engineContext, sameMove, findActive } = run;
  const titleMove = logName(moveName).replace(/\b\w/g, ch => ch.toUpperCase());
  const isChoiceLocked = checkDynamicProperty(actor, engineContext, 'choice_lock');

  if (isChoiceLocked && !bouncedMove) {
    const normMove = moveName.toLowerCase().replace(/[\s_-]+/g, '');
    const normFirst = (actor.first_move_used || '').toLowerCase().replace(/[\s_-]+/g, '');
    if (normFirst && normMove !== normFirst) {
      nextLogs.push(`⚠️ ${actorLogName} is locked into using ${logName(actor.first_move_used)} and cannot use ${logName(moveName)}!`);
      return null;
    }
    if (!actor.first_move_used) {
      actor.first_move_used = moveName;
    }
  }

  const moveLower = moveName.toLowerCase().replace(/ /g, '-');
  const moveData = withShowdownData({ name: moveName, ...(bouncedMove || actor.moves_details?.[moveName] || {
    power: 80,
    accuracy: 100,
    type: 'normal',
    category: 'physical'
  }) } as any);
  // PS data/abilities.ts damp: explosion, selfdestruct, mistyexplosion (selfdestruct 'always') and mindblown, not the
  // 'ifHit' ones (Final Gambit, Memento, Healing Wish, Lunar Dance)
  const isExplosive = (getMoveAction(moveName, 'self_destruct_move', moveData) !== null && getMoveAction(moveName, 'self_destruct_move', moveData)?.parameters?.when !== 'ifHit') ||
    getMoveAction(moveName, 'recoil_half_hp_move', moveData) !== null;
  
  // Damp check
  let isDamped = false;
  if (isExplosive) {
    const dampUser = activeStates.find((c: any) => {
      // PS damp flags.breakable: a Mold Breaker user's explosion goes through (attacker = the user)
      const dampContext = {
        session,
        attacker: actor,
        battleEngine: {
          weather: session.field_effects?.weather || 'Clear',
          combatants: activeStates
        }
      };
      return doesCombatantBlockExplosions(c, dampContext);
    });
    if (dampUser) {
      isDamped = true;
      const dampName = dampUser.name || dampUser.species_id;
      const abName = abilityLabel(dampUser, 'Damp');
      nextLogs.push(`🛡️ ${dampName}'s ${abName} prevented the explosion!`);
    }
  }

  if (isDamped) return null;

  const isStatusCategory = (moveData.category || 'physical').toLowerCase() === 'status';

  // Homebrew moves run their own rules; official moves run their PS effects plus the MoveMechanics entry
  const customRules = moveData.triggers || [];
  const moveNameKey = moveSlug(moveName);
  const rules = withInflictedTurns(customRules.length > 0 ? customRules : mergeMoveRules(showdownMoveRules(moveData), MoveMechanics[moveNameKey] || []));
  const moveWithTriggers = { ...moveData, triggers: rules };

  // PS runMove: a locked move (lockedmove / rollout / uproar onLockMove) uses no PP after the first turn
  const locking = !bouncedMove && !isDancerTriggered ? lockingStatus(actor) : null;
  const lockedInto = locking && sameMove(locking.move) ? locking : null;
  // A called move (Sleep Talk, Metronome, Dancer) uses no PP (PS useMove)
  // A failure checked before PP is spent (PS runMove beforeMoveCallback: Focus Punch's lost focus)
  const earlyFailure = getMovePassiveParams(actor, { ...moveData, name: moveData.name || moveName }, engineContext, 'move_fails')
    .find((p: any) => p.before_pp === true || String(p.before_pp) === 'true');
  if (earlyFailure) {
    nextLogs.push(String(earlyFailure.log_text || '❌ But it failed!').replace(/\[name\]/g, actorLogName));
    return null;
  }
  // PS runMove: `if (!pokemon.deductPP(...)) { add('cant', pokemon, 'nopp', move); return false; }`, except Struggle
  if (!bouncedMove && !isDancerTriggered && !lockedInto && !futureHit &&
      !spendMovePP(actor, moveName, (preview.targetResolutions || []).map((r: any) => r.targetId), activeStates, engineContext, nextLogs)) {
    actor.last_move_failed = true;
    return null;
  }

  const firstTargetId = preview.targetResolutions?.[0]?.targetId;
  if (futureHit) nextLogs.push(`🔮 ${activeStates.find((c: any) => c.id === firstTargetId)?.name || 'The target'} took the ${logName(moveName)} attack!`);
  else nextLogs.push(`⚔️ ${actorLogName} used ${logName(moveName)}!`);
  // PS side.totalFainted (Last Respects) and side.faintedLastTurn (Retaliate), read by the move's formulas / conditions
  const fallen = new Set([...combatantsAll, ...activeStates].filter((c: any) => c.side === actor.side && c.current_hp <= 0).map((c: any) => c.id));
  actor.side_fainted = fallen.size;
  actor.ally_fainted_last_turn = (session.field_effects?.fainted_last_turn || []).includes(actor.side);
  // PS beatup.onModifyMove (move.allies): who strikes, read per hit by [user.striker_attack] (move_hit = the hit number)
  actor.party_strikers = partyStrikers(actor, activeStates, combatantsAll);
  actor.move_hit = 0;
  // PS move.ignoreAbility (Moongeist Beam, Sunsteel Strike, Photon Geyser): Mold Breaker for this move only (a passive
  // bypass_abilities on the move; cleared at the end of the turn)
  // Mycelium Might (PS myceliummight.onModifyMove: status moves get ignoreAbility) = the user's own passive
  // bypass_abilities gated on this move
  actor.move_ignores_abilities = rules.some((r: any) => r.event?.id === 'passive' &&
    (r.actions || []).some((a: any) => a.id === 'bypass_abilities')) ||
    checkDynamicProperty(actor, { ...engineContext, move: moveData }, 'bypass_abilities');
  // PS pokemon.lastMove (Encore, Disable, Torment); cleared on switch-out
  if (!isDancerTriggered && !bouncedMove) {
    // PS metronome item condition.onTryMove: the same move again after it worked last time adds one to the streak
    actor.move_streak = sameMove(actor.last_move_used) && !actor.last_move_failed ? (actor.move_streak || 0) + 1 : 0;
    // PS moveLastTurnResult === false (Stomping Tantrum, Temper Flare): how the previous move went
    actor.previous_move_failed = actor.last_move_failed === true;
    actor.last_move_failed = true; // until it connects (PS moveLastTurnResult)
    actor.last_move_used = moveName;
  }
  // The last move anyone used (PS battle.lastMove: Copycat)
  session.field_effects = session.field_effects || {};
  session.field_effects.last_move = moveName;
  // The moves used this turn, in order (PS battle.lastSuccessfulMoveThisTurn: Fusion Bolt / Flare; Round): the user's
  // check_turn_move conditions read the ones before turn_move_index. Cleared at the end of the turn.
  const turnMove = futureHit ? { success: false } : recordTurnMove(session, actor, moveName);

  // Extreme weather stops a move before it runs (PS data/conditions.ts desolateland / primordialsea onTryMove)
  const weatherFailure = futureHit ? null : weatherBlocksMove(actor, { ...moveData, name: moveData.name || moveName }, engineContext);
  if (weatherFailure) {
    nextLogs.push(weatherFailure);
    for (const r of preview.targetResolutions || []) noDamageOutcome(r, findActive(r.targetId)?.name || r.targetName, weatherFailure);
    return null;
  }
  // The move's own failure checks (PS onTry: Belch without a Berry eaten...): a passive move_fails whose conditions hold
  const firstTarget = findActive(preview.targetResolutions?.[0]?.targetId);
  const failure = futureHit ? null : getMovePassiveParams(actor, { ...moveData, name: moveData.name || moveName }, { ...engineContext, target: firstTarget, defender: firstTarget }, 'move_fails')[0];
  if (failure) {
    nextLogs.push(String(failure.log_text || '❌ But it failed!').replace(/\[name\]/g, actorLogName));
    return null;
  }
  // PS sim/battle-actions.ts moveHit: a heal move on a target at full HP fails (`target.hp >= target.maxhp` -> -fail),
  // before its other effects (Roost's volatile; test/sim/moves/roost.js), so Stomping Tantrum / Lash Out see a failure
  const psHeal = futureHit || moveData.custom ? undefined : getPsMove({ ...moveData, name: moveData.name || moveName });
  if (psHeal?.heal && psHeal.target !== 'allies') {
    const healed = ['self', 'adjacentAllyOrSelf'].includes(psHeal.target) ? actor : firstTarget;
    if (healed && healed.current_hp >= healed.max_hp) {
      nextLogs.push('❌ But it failed!');
      actor.last_move_failed = true;
      return null;
    }
  }
  // PS data/moves.ts futuresight / doomdesire onTry: addSlotCondition(target, 'futuremove') (fails while one is pending
  // on that slot) with the move's data; the move does nothing more now (NOT_FAIL: no accuracy check, no Protect).
  // A passive delay_attack on the move stores it in session.field_effects.future_attacks; TurnResolver lands it.
  const delay = futureHit ? null : getMovePassiveParams(actor, moveData, engineContext, 'delay_attack')[0];
  if (delay) {
    const field = session.field_effects = session.field_effects || {};
    const slot = nextActiveIds.indexOf(firstTargetId);
    const pending = field.future_attacks = field.future_attacks || [];
    if (!firstTarget || slot < 0 || pending.some((f: any) => f.slot === slot)) {
      nextLogs.push('❌ But it failed!');
      return null;
    }
    const { pp: _pp, ...kept } = actor.moves_details?.[moveName] || {};
    pending.push({ slot, move: moveName, move_data: kept, source_id: actor.id, source_side: actor.side,
      ends_round: (Number(session.round) || 1) + (Number(delay.turns) || 2) });
    actor.last_move_failed = false;
    turnMove.success = true;
    nextLogs.push(String(delay.log_text || '🔮 [name] foresaw an attack!').replace(/\[name\]/g, actorLogName));
    for (const r of preview.targetResolutions || []) noDamageOutcome(r, findActive(r.targetId)?.name || r.targetName, `🔮 Hits this slot in ${Number(delay.turns) || 2} turns`);
    return null;
  }
  // PS data/moves.ts revivalblessing: onTryHit fails unless a party member has fainted; its trainer picks which (PS
  // selfSwitch -> sim/side.ts chooseSwitch with the revivalblessing slot condition: a rollFor pick here), and sim/battle.ts
  // runAction 'revivalblessing' brings it back with no status at sethp(maxhp / 2) (trunc, at least 1). One that fainted in
  // an active slot goes straight back into it (instaswitch -> runSwitch: no replacement, its switch-in happens now).
  // A passive revive_party_member on the move (hp_percent).
  const revive = futureHit ? null : getMovePassiveParams(actor, moveData, engineContext, 'revive_party_member')[0];
  if (revive) {
    const fallen = combatantsAll.map((c: any) => findActive(c.id) || c).filter((c: any) => c.id !== actor.id && c.side === actor.side &&
      (Number(c.current_hp) || 0) <= 0 && (!actor.owner_id || !c.owner_id || c.owner_id === actor.owner_id));
    if (fallen.length === 0) {
      nextLogs.push('❌ But it failed!');
      return null;
    }
    const pickedId = String(rollFor(`revive_${actor.id}`, `Which fainted Pokémon does ${rollName(actor)}'s trainer bring back with ${rollLabel(moveName)}?`,
      { choices: fallen.map((c: any) => ({ value: c.id, label: rollName(c) })) }, dmOverrides));
    const back = fallen.find((c: any) => c.id === pickedId) || fallen[0];
    const percent = Number(revive.hp_percent ?? 50);
    back.current_hp = Math.min(back.max_hp, Math.max(1, Math.trunc((Number(back.max_hp) || 0) * percent / 100)));
    back.status_conditions = [];
    hpUpdates[back.id] = back.current_hp;
    statusUpdates[back.id] = [];
    const stored = combatantsAll.find((c: any) => c.id === back.id);
    if (stored && stored !== back) Object.assign(stored, { current_hp: back.current_hp, status_conditions: [] });
    if (findActive(back.id)) {
      for (let i = pendingFaints.length - 1; i >= 0; i--) if (pendingFaints[i].pokemonId === back.id) pendingFaints.splice(i, 1);
      if (Array.isArray(session.replacement_queue)) session.replacement_queue = session.replacement_queue.filter((r: any) => r.pokemonId !== back.id);
    }
    actor.last_move_failed = false;
    turnMove.success = true;
    nextLogs.push(String(revive.log_text || '✨ [name] was revived and is ready to fight again!').replace(/\[name\]/g, back.name || back.species_id));
    if (findActive(back.id)) handleEntryFieldResolution(back, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs, combatantsAll);
    return null;
  }
  // PS echoedvoice.onTryMove addPseudoWeather (duration 2; onFieldRestart multiplier++ up to 5 once per turn): a field
  // counter ([field.<name>]) that starts at 1 and rises each turn the move is used again; it ends after a turn without it
  if (!futureHit) bumpFieldCounters(session, actor, moveData, moveName, engineContext);

  // Libero / Protean (PS protean.onPrepareHit): not for Future Sight / Doom Desire; the once-per-switch flag is only
  // used up by a real change (`source.getTypes().join() !== type`), and a suppressed ability does nothing
  const moveType = getModifiedMoveType(actor, moveData.type || 'normal', engineContext, moveData);
  if (checkDynamicProperty(actor, engineContext, 'type_change_on_move_use') && !actor.type_changed_this_switch && !futureHit &&
      !moveHasFlag(moveData, 'futuremove') && (actor.types || []).map((t: string) => t.toLowerCase()).join() !== String(moveType).toLowerCase()) {
    if (!actor.original_types) {
      actor.original_types = [...actor.types];
    }
    actor.types = [moveType];
    actor.type_changed_this_switch = true;
    const abName = abilityLabel(actor, 'Protean');
    const msg = resolveCustomAbilityLog(actor, 'libero_type_change', "[name]'s [ability] changed its type to [type]!", {
      '[name]': actorLogName,
      '[ability]': abName,
      '[type]': formatAbilityName(moveType)
    });
    nextLogs.push(msg);
  }

  // The user's on_using_move rules: ability, held item and trainer perks
  const usingMoveRes = runRules('on_using_move', futureHit ? [] : holderRules(actor), {
    attacker: actor,
    target: null,
    defender: null,
    activeCombatants: activeStates,
    move: moveData,
    session,
    actionDetails: { move: moveData }
  });
  applyRuleUpdates(usingMoveRes, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);

  // (After onModifyMove: Stance Change turns Aegislash even when King's Shield then fails.)
  // Protect, Detect, Endure... (PS stallingMove): onPrepareHit `!!this.queue.willAct() && runEvent('StallMove')`.
  // It fails when nobody is left to act this turn; used again while its stall counter is up (PS conditions.ts stall:
  // duration 2, counter 3 -> x3 per success, max 729) it works only on a 1-in-counter roll the DM makes.
  // Ally Switch has the same counter in its own volatile and no willAct check (PS allyswitch.onPrepareHit
  // addVolatile('allyswitch'), condition.onRestart randomChance(1, counter)): a passive stall_counter on the move.
  const stallSpec = isDancerTriggered || futureHit ? null : (moveData.stallingMove ?? getPsMove(moveData)?.stallingMove)
    ? { counter_status: 'stall', needs_others_to_act: true } : getMovePassiveParams(actor, moveData, engineContext, 'stall_counter')[0];
  if (stallSpec) {
    const counterStatus = String(stallSpec.counter_status || 'stall');
    const stall = actor.status_conditions?.find((s: any) => statusId(s.type) === statusId(counterStatus));
    const othersToAct = String(stallSpec.needs_others_to_act) !== 'true' ||
      activeStates.some((o: any) => o.id !== actor.id && o.pending_action && o.current_hp > 0);
    const counter = Number(stall?.counter) || 1;
    const works = othersToAct && (!stall || rollFor(`${statusId(counterStatus).replace(/[^a-z0-9]/g, '')}_${actor.id}`,
      `${rollName(actor)} uses ${rollLabel(moveName)} again in a row: does it work? (1 in ${counter})`, { chance: 100 / counter }));
    if (!works) {
      if (stall) actor.status_conditions = actor.status_conditions.filter((s: any) => s !== stall);
      statusUpdates[actor.id] = actor.status_conditions || [];
      nextLogs.push(`❌ But it failed!`);
      return null;
    }
    if (stall) Object.assign(stall, { counter: Math.min(counter * 3, 729), turns_left: 2 });
    else actor.status_conditions = [...(actor.status_conditions || []), { type: counterStatus, turns_active: 0, is_volatile: true, counter: 3, turns_left: 2 }];
    statusUpdates[actor.id] = actor.status_conditions;
  }
  return { moveLower, moveData, titleMove, isStatusCategory, moveWithTriggers, lockedInto, turnMove };
}
