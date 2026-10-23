import { rollFor } from '../rolls';
import { abilityLabel, doesAttackerBypassAbilities, getMovePassiveParams, isBreakableAbility, checkDynamicProperty, getPassiveActionParameters, getModifiedMoveType } from '../CombatantProperties';
import { isCombatantSemiInvulnerable } from '../immunity';
import { getMultiHitRange, parentalBondModifier, rollHitTargets } from '../battleSetup';
import { moveHasFlag, getStatStageValue, setStatStageValue } from '../rules/ruleHelpers';
import { getPsMove } from '../psMoves';
import { getMoveAction } from './TurnShared';
import { createMoveRun, getMoveTypeMultiplier, noDamageOutcome, withoutAbility, type HitLoop } from './moveRun';
import { moveIsBlocked, runCallingMove, prepareMove } from './movePreparation';
import { runMoveSetup } from './moveSetup';
import { resolveHitTarget, tryHitSteps } from './hitSteps';
import { applyHitDamage } from './moveDamage';
import { runAfterHit, runDeferredHpMilestones } from './afterHit';
import { runAfterMove } from './afterMove';

/**
 * One use of a move by `actor` (PS sim/battle-actions.ts runMove / useMove), in Showdown's phases: the checks before
 * it (movePreparation), its setup (moveSetup), then per target the hit steps (hitSteps), the damage (moveDamage) and
 * the reactions (afterHit), then once per move afterMove, and Dancer copying it. Mutates the turn's tables in place.
 */
export function executeMoveAction(
  actor: any,
  moveName: string,
  preview: any,
  activeStates: any[],
  combatantsAll: any[],
  session: any,
  dmOverrides: Record<string, any>,
  redirectMap: Record<string, string>,
  nextActiveIds: string[],
  _switchedOutClones: any[],
  pendingFaints: any[],
  pendingPivots: any[],
  hpUpdates: Record<string, number>,
  statusUpdates: Record<string, any[]>,
  statStageUpdates: Record<string, Record<string, number>>,
  nextLogs: string[],
  isDancerTriggered: boolean = false,
  bouncedMove: any = null, // PS magicbounce: the reflected move (useMove: no PP, Disable or choice lock; can't bounce again)
  futureHit = false // PS futuremove.onEnd trySpreadMoveHit: a delayed attack landing (pass the move as bouncedMove)
) {
  const run = createMoveRun(actor, moveName, preview, activeStates, combatantsAll, session, dmOverrides, redirectMap, nextActiveIds,
    _switchedOutClones, pendingFaints, pendingPivots, hpUpdates, statusUpdates, statStageUpdates, nextLogs, isDancerTriggered, bouncedMove,
    futureHit);
  const { actorLogName, engineContext, findActive } = run;
  if (moveIsBlocked(run)) return;

  /** `user` uses `called` now against a foe the table rolls (or itself / its side). PS useMove. */
  run.runCalledMove = (user: any, called: string, calledData: any, unknownMove: boolean, withPp = false) => {
    const userName = user.name || user.species_id;
    const toSelf = ['self', 'allySide', 'allyTeam', 'adjacentAllyOrSelf', 'all'].includes(getPsMove(calledData)?.target || '') ||
      ['user', 'users-field', 'entire-field', 'user-and-allies'].includes(calledData.target);
    const foes = activeStates.filter((c: any) => c.side !== user.side && c.current_hp > 0);
    // PS useMove with no target: a random foe (the table rolls when there is more than one)
    const targetId = toSelf || foes.length === 0 ? user.id : String(rollFor(`calledMoveTarget_${user.id}`, `Roll for the target of ${userName}'s ${called.replace(/-/g, ' ')}`,
      { choices: foes.map((f: any) => ({ value: f.id, label: f.name || f.species_id })) }, dmOverrides));
    const calledType = getModifiedMoveType(user, calledData.type || 'Normal', engineContext, calledData).toLowerCase();
    const target = activeStates.find((c: any) => c.id === targetId);
    const calledPreview = { targetResolutions: rollHitTargets(user, called, [targetId], undefined, dmOverrides).map(id => ({
      targetId: id, targetName: target?.name || target?.species_id || '', resolutionText: '',
      multiplier: id === user.id ? 1 : getMoveTypeMultiplier(calledType, target, session, { ...engineContext, attacker: user })
    })) };
    executeMoveAction(user, called, calledPreview, activeStates, combatantsAll, session, dmOverrides, redirectMap, nextActiveIds, _switchedOutClones,
      pendingFaints, pendingPivots, hpUpdates, statusUpdates, statStageUpdates, nextLogs, !withPp, unknownMove ? calledData : null);
  };
  if (runCallingMove(run)) return;

  const plan = prepareMove(run);
  if (!plan) return;
  const { moveData } = plan;
  const { skipResolutions, faintsIfHit } = runMoveSetup(run, plan);

  const hitIndexMap: Record<string, number> = {};
  const hitsTarget: Record<string, boolean> = {};
  // PS multiaccuracy (Triple Kick, Triple Axel, Population Bomb): each hit after the first rolls accuracy again and a
  // miss ends the move on that target, unless Skill Link / Loaded Dice (multi_hit_max / multi_hit_min) drop it
  const multiAccuracy = getMoveAction(moveName, 'multi_accuracy', moveData);
  const rerollsHits = !!multiAccuracy && getMovePassiveParams(actor, moveData, null, 'multi_hit_max').length === 0 &&
    getMovePassiveParams(actor, moveData, null, 'multi_hit_min').length === 0;
  const stoppedTargets = new Set<string>();
  const moveLabel = `${actorLogName}'s ${moveName.replace(/-/g, ' ')}`;
  const actorPreviousHp = actor.current_hp;

  const targetInitialHp: Record<string, number> = {};
  for (const combatant of activeStates) {
    targetInitialHp[combatant.id] = combatant.current_hp;
  }

  // PS sim/battle-actions.ts trySpreadMoveHit: `spreadHit` when the move starts with more than one live target
  // (a multi-hit move hitting one target several times is not a spread move)
  const liveTargetIds = new Set(preview.targetResolutions.map((r: any) => r.targetId).filter((id: string) => (findActive(id)?.current_hp ?? 0) > 0));
  // A multi-hit move split over several targets (Magic Missile rule, DOCS/SHOWDOWN_REFERENCE.md) is not a spread move
  // Parental Bond: the preview gave a single-target move a second hit (PS parentalbond.onPrepareHit), at 0.25
  const bondModifier = new Set(preview.targetResolutions.map((r: any) => r.targetId)).size === 1 && preview.targetResolutions.length === 2
    ? parentalBondModifier(actor, moveName, moveData, engineContext) : 0;
  const isMultiHit = getMultiHitRange(moveName, actor).isMultiHit || moveHasFlag(moveData, 'multihit') || !!bondModifier;
  const splitHits = isMultiHit && new Set(preview.targetResolutions.map((r: any) => r.targetId)).size > 1;
  const isSpreadHit = liveTargetIds.size > 1 && !isMultiHit;
  const damagedIds = new Set<string>(); // the Pokémon (not Substitutes) this move damaged


  // PS data/abilities.ts magicbounce.onTryHit / onAllyTryHitSide: a reflectable move aimed at the holder (or, for a
  // side move such as Stealth Rock, at its side) is used again by the holder at the user (useMove: hasBounced, so it
  // can't bounce back). Not the user's own move, not while the holder is semi-invulnerable; Mold Breaker ignores
  // Magic Bounce (breakable). Protect (onTryHit priority 3) is checked first.
  const bounces = (holder: any): boolean => {
    if (bouncedMove || !holder || holder.id === actor.id || holder.current_hp <= 0) return false;
    if (!moveHasFlag({ ...moveData, name: moveName }, 'reflectable')) return false;
    if (isCombatantSemiInvulnerable(holder, moveData, engineContext).isInvulnerable) return false;
    const bypassed = doesAttackerBypassAbilities(actor, engineContext) && isBreakableAbility(holder);
    return checkDynamicProperty(bypassed ? withoutAbility(holder) : holder, engineContext, 'bounce_reflectable');
  };
  const bounceBack = (holder: any) => {
    const holderName = holder.name || holder.species_id;
    nextLogs.push(`🪞 ${holderName} bounced the ${moveName.replace(/-/g, ' ')} back!`);
    const moveType = getModifiedMoveType(holder, moveData.type || 'Normal', engineContext, moveData).toLowerCase();
    const backPreview = { targetResolutions: [{
      targetId: actor.id, targetName: actorLogName, resolutionText: '',
      multiplier: getMoveTypeMultiplier(moveType, actor, session, { ...engineContext, attacker: holder })
    }] };
    executeMoveAction(holder, moveName, backPreview, activeStates, combatantsAll, session, dmOverrides, {}, nextActiveIds,
      _switchedOutClones, pendingFaints, pendingPivots, hpUpdates, statusUpdates, statStageUpdates, nextLogs, false, moveData);
  };
  const loop: HitLoop = {
    hitIndexMap, hitsTarget, multiAccuracy, rerollsHits, stoppedTargets, moveLabel, actorPreviousHp, targetInitialHp, bondModifier,
    isMultiHit, splitHits, isSpreadHit, totalDamage: 0, damageHits: 0, damagedIds, moveConnected: false, hitForSelfDestruct: false,
    skipResolutions, bounces, bounceBack
  };
  if (!loop.skipResolutions && getPsMove(moveData)?.target === 'foeSide') {
    const sideHolder = activeStates.find((c: any) => c.side !== actor.side && bounces(c));
    if (sideHolder) {
      bounceBack(sideHolder);
      loop.skipResolutions = true;
    }
  }

  // PS data/abilities.ts sapsipper.onAllyTryHitSide: an ally's move of the absorbed type aimed at its own side
  // (target allySide / allyTeam) raises the holder's stat too (absorb_damage ally_side); breakable
  const psTarget = getPsMove(moveData)?.target || ({ 'users-field': 'allySide', 'user-and-allies': 'allyTeam' } as Record<string, string>)[moveData.target];
  if (!loop.skipResolutions && (psTarget === 'allySide' || psTarget === 'allyTeam')) {
    const usedType = getModifiedMoveType(actor, moveData.type || 'Normal', engineContext, moveData);
    for (const ally of activeStates.filter((c: any) => c.side === actor.side && c.id !== actor.id && c.current_hp > 0)) {
      if (doesAttackerBypassAbilities(actor, engineContext) && isBreakableAbility(ally)) continue;
      const p = getPassiveActionParameters(ally, engineContext, 'absorb_damage').map((a: any) => a.parameters || {}).find((a: any) => String(a.ally_side) === 'true' &&
        String(a.type || '').toLowerCase() === String(usedType).toLowerCase() && a.boost_stat && a.boost_stat !== 'None');
      if (!p) continue;
      const stat = ({ 'Sp. Atk': 'special-attack', 'Sp. Def': 'special-defense' } as Record<string, string>)[p.boost_stat] || String(p.boost_stat).toLowerCase();
      const stages = { ...(ally.stat_stages || {}) };
      setStatStageValue(stages, stat, Math.min(6, getStatStageValue(stages, stat) + (Number(p.boost_stages) || 1)));
      ally.stat_stages = stages;
      statStageUpdates[ally.id] = stages;
      nextLogs.push(`📈 ${ally.name || ally.species_id}'s ${p.boost_stat} rose!`);
    }
  }

  if (!loop.skipResolutions) {
    // What each hit did, for the turn preview (previewTurn reads res.outcome)
    const isStab = !!moveData.type && (actor.types || []).some((t: string) => t.toLowerCase() === String(moveData.type).toLowerCase());
    for (const res of preview.targetResolutions) {
      const target = resolveHitTarget(run, plan, loop, res);
      if (!target) continue;
      const logsBefore = nextLogs.length;
      const hit = tryHitSteps(run, plan, loop, res, target);
      if (!hit) {
        const missed = hitsTarget[target.id] === false || stoppedTargets.has(target.id);
        noDamageOutcome(res, target.name || target.species_id, missed ? '❌ Missed!' : nextLogs.slice(logsBefore).pop());
        continue;
      }
      const damage = applyHitDamage(run, plan, loop, res, target, hit);
      res.outcome = { targetName: hit.targetLogName, damage: damage.rawDamage, hpLost: damage.hpLost, ko: target.current_hp === 0, isCrit: damage.isCrit, isStab,
        text: target.current_hp === 0 ? '💥 FAINTED!' : damage.isCrit ? '✨ Critical Hit!' : res.drawnBy ? `🎯 Drawn by ${res.drawnBy}` : undefined };
      runAfterHit(run, plan, loop, res, target, hit, damage);
      if (loop.skipResolutions) break;
    }
    runDeferredHpMilestones(run, plan, loop);
  }

  runAfterMove(run, plan, loop, faintsIfHit);

  // Dancer: copy_move_by_flag (PS sim/battle-actions.ts runMove: dance moves)
  const dancers = activeStates.filter((c: any) => {
    if (c.id === actor.id || c.current_hp <= 0) return false;
    const copyActions = getPassiveActionParameters(c, engineContext, 'copy_move_by_flag');
    return copyActions.some(act => {
      const flag = (act.parameters?.move_flag || '').toLowerCase().trim();
      return !!flag && moveHasFlag(moveData, flag);
    });
  });
  if (dancers.length > 0 && !isDancerTriggered) {
    for (const dancer of dancers) {
      let dancerTargetId = dancer.id;
      const moveCategory = (moveData.category || 'status').toLowerCase();
      if (moveCategory !== 'status') {
        const opponent = activeStates.find((c: any) => c.side !== dancer.side && c.current_hp > 0);
        if (opponent) {
          dancerTargetId = opponent.id;
        }
      }
      
      const dancerTarget = activeStates.find((c: any) => c.id === dancerTargetId);
      let dancerMultiplier = 1.0;
      
      if (dancerTarget && moveCategory !== 'status') {
        const dancerMoveType = getModifiedMoveType(dancer, moveData.type || 'Normal', engineContext, moveData).toLowerCase();
        dancerMultiplier = getMoveTypeMultiplier(dancerMoveType, dancerTarget, session, engineContext);
      }
      
      const dancerPreview = {
        targetResolutions: [{
          targetId: dancerTargetId,
          targetName: dancerTarget ? (dancerTarget.name || dancerTarget.species_id) : '',
          multiplier: dancerMultiplier,
          resolutionText: ''
        }]
      };
      
      const dancerAbName = abilityLabel(dancer, 'Dancer');
      nextLogs.push(`💃 ${dancer.name || dancer.species_id}'s ${dancerAbName} mirrored the dance move!`);
      
      executeMoveAction(
        dancer,
        moveName,
        dancerPreview,
        activeStates,
        combatantsAll,
        session,
        dmOverrides,
        redirectMap,
        nextActiveIds,
        _switchedOutClones,
        pendingFaints,
        pendingPivots,
        hpUpdates,
        statusUpdates,
        statStageUpdates,
        nextLogs,
        true // isDancerTriggered
      );
    }
  }
}
