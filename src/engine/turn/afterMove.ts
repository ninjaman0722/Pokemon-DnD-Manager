// executeMoveAction: what happens once per move after its hits (PS sim/battle-actions.ts useMoveInner).
import { benchCanReplace } from '../battleSetup';
import { broadcastBattleEvent, runRules } from '../rules/RuleEvaluator';
import { blocksIndirectDamage, itemUsedUp } from '../rules/actions/shared';
import { evaluateFormula } from '../rules/formula';
import { rollFor, rollName, rollLabel } from '../rolls';
import { getMovePassiveParams, getPassiveActionParameters } from '../CombatantProperties';
import { statusDuration } from '../rules/ruleHelpers';
import { getPsMove, toPsId } from '../psMoves';
import { getMoveAction, applyRuleUpdates, checkAndTriggerStatDropMilestones, triggerEjectPacks } from './TurnShared';
import type { MoveRun, MovePlan, HitLoop } from './moveRun';

/**
 * Once per move, after every hit (PS useMoveInner after the hits): Eject Button / Red Card, an 'ifHit' self-faint,
 * on_after_move (self drops, recoil, Life Orb, Shell Bell), crash damage, the lock-in, Charge, statuses used up by the
 * move, and Eject Pack.
 */
export function runAfterMove(run: MoveRun, plan: MovePlan, loop: HitLoop, faintsIfHit: boolean): void {
  const { actor, moveName, preview, activeStates, combatantsAll, session, dmOverrides, nextActiveIds, pendingPivots,
    hpUpdates, statusUpdates, statStageUpdates, nextLogs, isDancerTriggered, bouncedMove, actorLogName,
    engineContext, addPendingFaint, loseHp, faintNow, addPendingPivot, findActive, dragOut } = run;
  const { moveData, isStatusCategory, moveWithTriggers, lockedInto } = plan;
  const { damagedIds } = loop;
  // Once per move, after every hit (PS sim/battle-actions.ts useMoveInner: selfBoost, then AfterMoveSecondarySelf;
  // hitStepMoveHitLoop: applyRecoilDamage(move.totalDamage)): the move's own self drops / selfBoost / recoil and
  // the user's Life Orb / Shell Bell
  // PS data/items.ts ejectbutton / redcard onAfterMoveSecondary: a foe's damaging move that hurt the holder sends the
  // holder out (Eject Button: its trainer picks the replacement) or drags the attacker out (Red Card), and the item is
  // used up; not while the attacker is itself switching out (PS: any active switchFlag, U-turn)
  for (const id of isStatusCategory ? [] : [...damagedIds]) {
    const holder = findActive(id);
    if (!holder || holder.current_hp <= 0 || holder.side === actor.side || actor.current_hp <= 0) continue;
    if (pendingPivots.some(p => p.pokemonId === actor.id) || !nextActiveIds.includes(actor.id)) break;
    const eject = getPassiveActionParameters(holder, engineContext, 'eject_on_hit').find((p: any) => p.source === 'item');
    if (!eject) continue;
    const bench = combatantsAll.filter(c => c.side === holder.side && c.id !== holder.id && c.current_hp > 0 && !nextActiveIds.includes(c.id) && benchCanReplace(holder, c));
    const holderName = holder.name || holder.species_id;
    if (String(eject.parameters?.who || '').toLowerCase() === 'attacker') {
      const actorBench = combatantsAll.filter(c => c.side === actor.side && c.id !== actor.id && c.current_hp > 0 && !nextActiveIds.includes(c.id) && benchCanReplace(actor, c));
      if (actorBench.length === 0) continue;
      nextLogs.push(`🟥 ${holderName} held up its ${eject.sourceName} against ${actorLogName}!`);
      Object.assign(holder, { held_item_consumed: true, item_lost: true });
      nextLogs.push(...itemUsedUp(holder, holder.held_item_id, activeStates, engineContext));
      dragOut(actor);
    } else {
      if (bench.length === 0) continue;
      nextLogs.push(`⏏️ ${holderName} is switched out with the ${eject.sourceName}!`);
      Object.assign(holder, { held_item_consumed: true, item_lost: true });
      nextLogs.push(...itemUsedUp(holder, holder.held_item_id, activeStates, engineContext));
      addPendingPivot(holder.id, holderName, holder.side, holder.owner_id, 'eject-button', { ...holder.stat_stages }, holder.substitute_hp);
    }
    break;
  }

  if (loop.hitForSelfDestruct && faintsIfHit && actor.current_hp > 0) {
    faintNow(actor, actorLogName, `💀 ${actorLogName} fainted!`);
  }
  if (loop.moveConnected) {
    const actorHpBefore = actor.current_hp;
    const afterResults = broadcastBattleEvent({ combatants: activeStates }, 'on_after_move', {
      attacker: actor,
      target: findActive(preview.targetResolutions[0]?.targetId) || actor,
      move: moveWithTriggers,
      session,
      damage_dealt: loop.totalDamage,
      dmOverrides,
      party: combatantsAll,
      actionDetails: { moveCategory: moveData.category || 'Any', damageDealt: loop.totalDamage, moveName, move: moveWithTriggers }
    });
    for (const r of afterResults) applyRuleUpdates(r, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
    if (actorHpBefore > 0 && actor.current_hp === 0) {
      nextLogs.push(`💀 ${actorLogName} fainted!`);
      addPendingFaint(actor.id, actorLogName, actor.side, actor.owner_id);
    }
  }
  // PS data/items.ts whiteherb.onAnyAfterMove: the user's own drops (Close Combat, Draco Meteor, Shell Smash) are
  // undone once its move is over
  checkAndTriggerStatDropMilestones(actor, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs);

  // PS onMoveFail (sim/battle-actions.ts useMoveInner: no target was hit): High Jump Kick, Jump Kick, Axe Kick,
  // Supercell Slam (hasCrashDamage: this.damage(baseMaxhp / 2)) and Steel Beam crash when they miss, are blocked or
  // don't affect the target. Magic Guard prevents it (the damage comes from a condition, not the move).
  const crash = getMoveAction(moveName, 'crash_damage', moveData) || (getPsMove(moveData)?.hasCrashDamage ? { parameters: {} } : null);
  if (crash && !loop.hitForSelfDestruct && (preview.targetResolutions?.length || 0) > 0 && actor.current_hp > 0 &&
      !blocksIndirectDamage(actor, { session, battleEngine: { combatants: activeStates } })) {
    const share = evaluateFormula(String(crash.parameters?.fraction || '1/2'), actor, actor, {} as any, true);
    const loss = Math.max(1, Math.floor((actor.max_hp || 0) * share));
    loseHp(actor, actorLogName, loss, `💥 ${actorLogName} kept going and crashed! (-${loss} HP)`);
  }

  // PS conditions.ts lockedmove (Outrage, Thrash, Petal Dance, Raging Fury: self volatileStatus) and moves.ts rollout /
  // iceball condition: a lock_move move keeps its user using it (onLockMove). It starts once it connects (PS
  // lockedmove.onStart trueDuration = random(2, 4): the DM rolls 2-3; Rollout 5 hits), ends early when the move misses
  // or fails, and a run that reaches its last turn confuses the user (PS lockedmove.onEnd, trueDuration <= 1)
  const lockSpec = !bouncedMove && !isDancerTriggered ? getMovePassiveParams(actor, moveData, engineContext, 'lock_move')[0] : null;
  let lock = lockSpec ? lockedInto : null;
  if (lockSpec && !lock && loop.moveConnected && actor.current_hp > 0) {
    const min = Number(lockSpec.min_turns) || 2;
    const max = Math.max(min, Number(lockSpec.max_turns) || min);
    const total = Number(rollFor(`lockTurns_${actor.id}`, `How many turns in a row does ${rollName(actor)} use ${rollLabel(moveName)}?`, { min, max }, dmOverrides));
    lock = { type: 'Locked Move', is_volatile: true, move: moveName, uses_left: total, hits: 0, target_id: preview.targetResolutions?.[0]?.targetId };
    actor.status_conditions = [...(actor.status_conditions || []), lock];
  }
  if (lock) {
    lock.uses_left -= 1;
    if (loop.moveConnected) lock.hits = (Number(lock.hits) || 0) + 1;
    if (!loop.moveConnected || lock.uses_left <= 0 || actor.current_hp <= 0) {
      actor.status_conditions = actor.status_conditions.filter((s: any) => s !== lock);
      if (lock.uses_left <= 0 && [true, 'true'].includes(lockSpec.confuse_after) && actor.current_hp > 0) {
        nextLogs.push(`😵 ${actorLogName} became confused due to fatigue!`);
        const tired = runRules('on_after_move', [{ event: { id: 'on_after_move', parameters: {} }, conditions: [],
          actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Confused' } }] }] as any,
          { attacker: actor, target: actor, activeCombatants: activeStates, session, dmOverrides });
        applyRuleUpdates(tired, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
      }
    }
    statusUpdates[actor.id] = actor.status_conditions;
  }

  // Consume Charged status on Electric move use
  // (PS charge.condition.onAfterMove: `move.type === 'Electric' && move.id !== 'charge'`)
  if (actor.status_conditions && moveData.type?.toLowerCase() === 'electric' && toPsId(moveName) !== 'charge') {
    const originalLength = actor.status_conditions.length;
    actor.status_conditions = actor.status_conditions.filter((s: any) => s.type.toLowerCase() !== 'charged');
    if (actor.status_conditions.length < originalLength) {
      statusUpdates[actor.id] = actor.status_conditions;
      nextLogs.push(`⚡ ${actorLogName} used its charge!`);
    }
  }

  // Statuses used up by the holder's next move (StatusDurations ends_after_move: PS micleberry onSourceAccuracy, not OHKO)
  const usedUp = (actor.status_conditions || []).filter((s: any) => statusDuration(s.type)?.ends_after_move);
  if (usedUp.length && !getPsMove(moveData)?.ohko) {
    actor.status_conditions = actor.status_conditions.filter((s: any) => !usedUp.includes(s));
    statusUpdates[actor.id] = actor.status_conditions;
  }

  triggerEjectPacks(activeStates, combatantsAll, nextActiveIds, pendingPivots, nextLogs, engineContext, moveName);
}
