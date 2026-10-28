// executeMoveAction: reactions to a hit that landed (PS spreadMoveHit after the damage, onDamagingHit, onAfterHit).
import { addHazardLayer } from '../rules/actions/field';
import { broadcastBattleEvent, runRules } from '../rules/RuleEvaluator';
import { blocksIndirectDamage } from '../rules/actions/shared';
import { evaluateFormula } from '../rules/formula';
import { getEffectiveStat } from '../DamageCalculator';
import { abilityLabel, makesContact, checkDynamicProperty, hasColorChange, getContactRecoilPercent, resolveCustomAbilityLog, getPassiveActionParameters, getModifiedMoveType } from '../CombatantProperties';
import { getAbilityTriggers } from '../rules/triggers';
import {
  moveHasFlag,
  getStatStageValue,
  setStatStageValue,
  statusId,
  statusRules,
  pivotPasses,
  logName
} from '../rules/ruleHelpers';
import {
  getMoveAction,
  applyRuleUpdates,
  checkAndTriggerHPMilestones,
  checkAndTriggerStatDropMilestones,
  handleFaintAbilities
} from './TurnShared';
import type { MoveRun, MovePlan, HitLoop, HitInfo, HitDamage } from './moveRun';

/**
 * What happens after one hit lands (PS spreadMoveHit / onDamagingHit / onAfterHit): Perish Body, HP-threshold abilities,
 * on_hit_taken (thawing, Disguise), Color Change, contact recoil, recharge, hazards, phazing, pivots, stat swaps, the
 * damage log, on_attack_hit, and a KO (Destiny Bond, Grudge, faint abilities).
 */
export function runAfterHit(run: MoveRun, plan: MovePlan, loop: HitLoop, res: any, target: any, hit: HitInfo, damage: HitDamage): void {
  const { actor, moveName, activeStates, combatantsAll, session, dmOverrides, pendingPivots, hpUpdates,
    statusUpdates, statStageUpdates, nextLogs, actorLogName, engineContext, addPendingFaint, loseHp, faintNow,
    addPendingPivot, dragOut } = run;
  const { moveData, titleMove, isStatusCategory, moveWithTriggers } = plan;
  const { actorPreviousHp } = loop;
  const { index, targetLogName, attackerBypasses } = hit;
  const { previousHp, dmg, hpLost, isCrit, shieldBlocked } = damage;
  // The HP the target itself lost: PS pokemon.damage clamps to its current HP (`d += this.hp`) and spreadDamage logs and
  // passes on that (-damage, DamagingHit, drain, totalDamage). A Substitute hit leaves the target's HP alone (dmg 0).
  const hpTaken = dmg > 0 ? hpLost : 0;
  const mockEngine = { combatants: activeStates };
  // The damage line comes first, before every reaction to the hit (PS battle.spreadDamage logs -damage, then
  // battle-actions.ts runs DamagingHit, the after-hit effects and EmergencyExit). A status move logs no damage line
  // (PS getSpreadDamage: a move with no damage or base power deals none and spreadDamage adds no -damage).
  if (!isStatusCategory) {
    let damageLog = `💥 ${targetLogName} took ${hpTaken} damage.`;
    if (isCrit) {
      damageLog = `✨ Critical Hit! ${damageLog}`;
    }
    if (res.multiplier > 1) {
      damageLog += ` It's super effective!`;
    } else if (res.multiplier < 1 && res.multiplier > 0) {
      damageLog += ` It's not very effective...`;
    } else if (res.multiplier === 0) {
      damageLog += ` It has no effect...`;
    }
    nextLogs.push(damageLog);
  }

  // Perish Body check on contact (PS data/abilities.ts perishbody onDamagingHit: checkMoveMakesContact)
  if (dmg > 0 && !attackerBypasses) {
    const hasPerishBody = checkDynamicProperty(target, engineContext, 'perish_body_contact_trigger');
    if (makesContact(moveData, actor, engineContext) && hasPerishBody) {
      // PS perishbody.onDamagingHit: nothing if the attacker already has a count; otherwise each of the two without one gets it
      const hasPerish = (c: any) => c.status_conditions?.some((s: any) => s.type.toLowerCase().includes('perish'));
      if (!hasPerish(actor)) {
        for (const c of [target, actor]) {
          if (hasPerish(c)) continue;
          c.status_conditions = [...(c.status_conditions || []), { type: 'Perish Song', turns_left: 4, turns_active: 0, is_volatile: true }];
          statusUpdates[c.id] = c.status_conditions;
        }
        
        const targetAbName = abilityLabel(target, 'Perish Body');
        const msg = resolveCustomAbilityLog(target, 'perish_body_trigger', "Both Pokemon were cursed by [name]'s [ability]! (Perish count: 3)", {
          '[name]': targetLogName,
          '[ability]': targetAbName
        });
        nextLogs.push(msg);
      }
    }
  }

  // Berserk & Anger Shell HP Drops (de-hardcoded)
  if (dmg > 0 && target.current_hp > 0 && !attackerBypasses) {
    checkAndTriggerHPMilestones(target, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs, previousHp, true, pendingPivots, false, moveWithTriggers, actor);
  }

  // The target's statuses react to the hit (PS frz.onDamagingHit / onAfterMoveSecondary: a Fire hit or a
  // thawsTarget move thaws it); Mold Breaker doesn't matter to a status
  if ((moveData.category || 'physical').toLowerCase() !== 'status' && target.current_hp > 0) {
    const targetStatusRules = (target.status_conditions || []).flatMap((s: any) => statusRules(s.type));
    const thawRes = runRules('on_hit_taken', Array.from(new Set<any>(targetStatusRules)), {
      attacker: target, target: actor, activeCombatants: activeStates, move: moveData, session, dmOverrides,
      hitResult: shieldBlocked ? 'Blocked' : dmg > 0 ? 'Damaged' : 'None',
      actionDetails: { moveCategory: moveData.category || 'Any', damageTaken: hpTaken, moveName, move: moveData }
    });
    applyRuleUpdates(thawRes, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
  }
  // The target's own after-hit rules (Disguise / Ice Face form breaks, Gulp Missile spit-back)
  if (!attackerBypasses && (moveData.category || 'physical').toLowerCase() !== 'status') {
    const actorWasUp = actor.current_hp > 0;
    const hitRes = runRules('on_hit_taken', getAbilityTriggers(target), {
      attacker: target,
      target: actor,
      activeCombatants: activeStates,
      move: moveData,
      session,
      dmOverrides,
      hitResult: shieldBlocked ? 'Blocked' : dmg > 0 ? 'Damaged' : 'None',
      actionDetails: { moveCategory: moveData.category || 'Any', damageTaken: hpTaken, moveName, move: moveData }
    });
    applyRuleUpdates(hitRes, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
    if (actorWasUp && actor.current_hp === 0) {
      nextLogs.push(`💀 ${actorLogName} fainted from ${targetLogName}'s ${abilityLabel(target, 'ability')}!`);
      addPendingFaint(actor.id, actorLogName, actor.side, actor.owner_id);
    }
  }

  // Color Change
  if (dmg > 0 && target.current_hp > 0 && hasColorChange(target, engineContext) && !attackerBypasses) {
    const moveType = getModifiedMoveType(actor, moveData.type || 'Normal', engineContext, moveData);
    // PS colorchange.onAfterMoveSecondary: not when it already has the type (`!target.hasType(type)`)
    const alreadyType = (target.types || []).some((t: string) => String(t).toLowerCase() === moveType.toLowerCase());
    if (!alreadyType) {
      target.types = [moveType];
      const targetAbName = abilityLabel(target, 'Color Change');
      nextLogs.push(`🌈 ${targetLogName}'s ${targetAbName} changed its type to ${moveType}!`);
    }
  }

  // Contact Recoil (Rough Skin, Iron Barbs, Rocky Helmet): PS data/abilities.ts roughskin onDamagingHit,
  // `checkMoveMakesContact`; not breakable, so Mold Breaker doesn't stop it, and it fires when the hit KOs the holder
  // The attacker's Magic Guard stops it (magicguard onDamage), Long Reach / Protective Pads mean no contact
  // The ability's and the item's (PS rockyhelmet.onDamagingHit: baseMaxhp / 6) each hurt the attacker
  const contactRecoils: [number, string][] = [];
  const abilityRecoil = getContactRecoilPercent(target, engineContext);
  if (abilityRecoil > 0) contactRecoils.push([abilityRecoil, abilityLabel(target, 'Rough Skin')]);
  for (const p of getPassiveActionParameters(target, engineContext, 'contact_recoil').filter((p: any) => p.source === 'item')) {
    const share = evaluateFormula(String(p.parameters?.percent ?? p.parameters?.amount ?? 0), target, actor, {} as any, true);
    if (share > 0) contactRecoils.push([share >= 1 ? share / 100 : share, p.sourceName]);
  }
  for (const [recoilPercent, sourceName] of dmg > 0 ? contactRecoils : []) {
    if (actor.current_hp > 0 && makesContact(moveData, actor, engineContext) && !blocksIndirectDamage(actor, engineContext)) {
      const recoil = Math.max(1, Math.floor(actor.max_hp * recoilPercent));
      loseHp(actor, actorLogName, recoil, `💥 ${actorLogName} took ${sourceName} recoil! (-${recoil} HP)`);
    }
  }

  // Apply complex move hit effects (phazing, pivoting, hazards, stat swaps, recharge)
  const rechargeAction = getMoveAction(moveName, 'recharge_move', moveData);
  if (rechargeAction) {
    actor.status_conditions = actor.status_conditions || [];
    if (!actor.status_conditions.some((s: any) => s.type.toLowerCase() === 'must_recharge')) {
      actor.status_conditions.push({ type: 'must_recharge', turns_active: 0, is_volatile: true });
      statusUpdates[actor.id] = actor.status_conditions;
    }
  }

  // Entry hazards land on the user's foe side (PS target 'foeSide' / foeSidesWithConditions), a layer at a time up
  // to max_layers (PS spikes onSideRestart: layers >= 3 fails; toxicspikes 2; Stealth Rock / Sticky Web 1)
  const hazardAction = getMoveAction(moveName, 'scatter_hazard_move', moveData);
  if (hazardAction) {
    const hazard = hazardAction.parameters?.hazard || 'Spikes';
    const foeSide = actor.side === 'player' ? 'opponent' : 'player';
    const log = addHazardLayer(session, foeSide, hazard, Number(hazardAction.parameters?.max_layers) || 1);
    if (log) nextLogs.push(log);
    else if (isStatusCategory) nextLogs.push(`❌ But it failed! There's no room for more ${hazard}.`);
  }

  // Phazing (Forced Switch)
  const phazeAction = getMoveAction(moveName, 'phaze_move', moveData);
  if (phazeAction && dragOut(target)) loop.skipResolutions = true; // phazing finishes the move resolutions loop immediately

  // Pivot Moves (U-turn, Volt Switch, Flip Turn, Parting Shot, Teleport)
  const pivotAction = getMoveAction(moveName, 'pivot_move', moveData);
  if (pivotAction) {
    const passes = pivotPasses(pivotAction.parameters);
    addPendingPivot(actor.id, actorLogName, actor.side, actor.owner_id, pivotAction.parameters, { ...actor.stat_stages }, actor.substitute_hp);
    if (passes.stages) {
      nextLogs.push(`🏃 ${actorLogName} prepared to ${titleMove} its stats!`);
    } else if (passes.substitute) {
      nextLogs.push(`🏃 ${actorLogName} prepared to switch out via ${titleMove}!`);
    } else {
      nextLogs.push(`🏃 ${actorLogName} prepared to pivot out!`);
    }
  }

  // Stat & Modifier Swaps
  const swapAction = getMoveAction(moveName, 'swap_stats_move', moveData);
  if (swapAction) {
    const swapType = swapAction.parameters?.swap_type;
    // The stored (unboosted) stats, which last until the Pokémon switches out (stored_stats; PS storedStats)
    const stored = (c: any, stat: string) => getEffectiveStat(c, stat, engineContext, false, false, true, false);
    const swapStored = (x: any, sx: string, y: any, sy: string) => {
      const [vx, vy] = [stored(x, sx), stored(y, sy)];
      x.stored_stats = { ...(x.stored_stats || {}), [sx]: vy };
      y.stored_stats = { ...(y.stored_stats || {}), [sy]: vx };
    };
    if (swapType === 'attack_defense' || swapType === 'power_shift') { // power_shift: older saved homebrew
      // PS powertrick / powershift: a volatile that swaps storedStats atk and def; using it again (onRestart) ends
      // it and swaps them back, and it ends on switch-out
      swapStored(actor, 'attack', actor, 'defense');
      nextLogs.push(`🔄 ${actorLogName} switched its Attack and Defense!`);
    } else if (swapType === 'speed') {
      // PS speedswap.onHit: the two swap storedStats.spe
      swapStored(actor, 'speed', target, 'speed');
      nextLogs.push(`🔄 ${actorLogName} switched Speed with ${targetLogName}!`);
    } else if (swapType === 'attack_special_attack_stages') {
      const userStages = { ...(actor.stat_stages || {}) };
      const targetStages = { ...(target.stat_stages || {}) };
      const tmpAtk = userStages.attack || 0;
      const tmpSpAtk = getStatStageValue(userStages, 'special-attack');
      
      userStages.attack = targetStages.attack || 0;
      setStatStageValue(userStages, 'special-attack', getStatStageValue(targetStages, 'special-attack'));
      targetStages.attack = tmpAtk;
      setStatStageValue(targetStages, 'special-attack', tmpSpAtk);
      
      actor.stat_stages = userStages;
      target.stat_stages = targetStages;
      statStageUpdates[actor.id] = userStages;
      statStageUpdates[target.id] = targetStages;
      nextLogs.push(`🔄 ${actorLogName} swapped Attack and Sp. Atk stages with ${targetLogName}!`);
    } else if (swapType === 'defense_special_defense_stages') {
      const userStages = { ...(actor.stat_stages || {}) };
      const targetStages = { ...(target.stat_stages || {}) };
      const tmpDef = userStages.defense || 0;
      const tmpSpDef = getStatStageValue(userStages, 'special-defense');
      
      userStages.defense = targetStages.defense || 0;
      setStatStageValue(userStages, 'special-defense', getStatStageValue(targetStages, 'special-defense'));
      targetStages.defense = tmpDef;
      setStatStageValue(targetStages, 'special-defense', tmpSpDef);
      
      actor.stat_stages = userStages;
      target.stat_stages = targetStages;
      statStageUpdates[actor.id] = userStages;
      statStageUpdates[target.id] = targetStages;
      nextLogs.push(`🔄 ${actorLogName} swapped Defense and Sp. Def stages with ${targetLogName}!`);
    } else if (swapType === 'all_stages') {
      const tmp = { ...(actor.stat_stages || {}) };
      actor.stat_stages = { ...(target.stat_stages || {}) };
      target.stat_stages = tmp;
      statStageUpdates[actor.id] = actor.stat_stages;
      statStageUpdates[target.id] = target.stat_stages;
      nextLogs.push(`🔄 ${actorLogName} swapped all stat stages with ${targetLogName}!`);
    }
  }


   const targetHpBeforeHitRules = target.current_hp;
  const results = broadcastBattleEvent(mockEngine, 'on_attack_hit', {
    attacker: actor,
    target: target,
    defender: target,
    move: moveWithTriggers,
    session,
    damage_dealt: hpLost,
    damage_taken: hpTaken,
    isCritical: isCrit,
    dmOverrides,
    party: combatantsAll,
    actionDetails: {
      moveCategory: moveData.category || 'Any',
      damageDealt: hpLost,
      moveName: moveName,
      move: moveWithTriggers,
      isCritical: isCrit,
      hitIndex: index
    }
  });
  for (const res of results) {
    applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
  }

  checkAndTriggerHPMilestones(target, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs, targetHpBeforeHitRules, true, pendingPivots, false, moveWithTriggers, actor);
  checkAndTriggerHPMilestones(actor, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs, actorPreviousHp, false, pendingPivots, false, moveWithTriggers);

  checkAndTriggerStatDropMilestones(target, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
  checkAndTriggerStatDropMilestones(actor, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs);


  if (target.current_hp === 0) {
    nextLogs.push(`💀 ${targetLogName} fainted!`);
    addPendingFaint(target.id, targetLogName, target.side, target.owner_id);

    // DESTINY BOND CHECK
    // PS destinybond.condition.onFaint: a foe's move that KOs the holder makes the attacker faint too
    if (target.status_conditions?.some((s: any) => statusId(s.type) === 'destinybond')) {
      if (actor.id !== target.id && actor.side !== target.side && actor.current_hp > 0) {
        faintNow(actor, actorLogName, `👻 ${targetLogName} took ${actorLogName} down with it using Destiny Bond!`);
      }
    }

    // PS grudge.condition.onFaint: a move (not a future move) that KOs a Grudge holder loses all its PP
    if (target.status_conditions?.some((s: any) => statusId(s.type) === 'grudge') && actor.id !== target.id && actor.current_hp > 0 &&
      !moveHasFlag({ ...moveData, name: moveName }, 'futuremove') && actor.moves_details?.[moveName]) {
      actor.moves_details[moveName].pp = 0;
      nextLogs.push(`👻 ${actorLogName}'s ${logName(moveName)} lost all its PP due to the grudge!`);
    }

    handleFaintAbilities(actor, target, activeStates, statStageUpdates, nextLogs, previousHp, hpUpdates, moveWithTriggers, combatantsAll);
  }
}

/** After every hit: Anger Shell / Berserk for each Pokémon the move took below a threshold (deferred milestones). */
export function runDeferredHpMilestones(run: MoveRun, plan: MovePlan, loop: HitLoop): void {
  const { actor, activeStates, session, pendingPivots, hpUpdates, statusUpdates, statStageUpdates, nextLogs } = run;
  const { moveWithTriggers } = plan;
  const { targetInitialHp } = loop;
  // Deferred Ability HP Drop Milestones (Anger Shell / Berserk) for all active combatants
  for (const combatant of activeStates) {
    if (combatant.current_hp > 0) {
      const initialHp = targetInitialHp[combatant.id];
      if (initialHp !== undefined && combatant.current_hp < initialHp) {
        checkAndTriggerHPMilestones(
          combatant,
          activeStates,
          session,
          hpUpdates,
          statusUpdates,
          statStageUpdates,
          nextLogs,
          initialHp,
          true, // isTargetOfMoveDamage
          pendingPivots,
          true, // forceDeferred
          moveWithTriggers,
          actor
        );
      }
    }
  }
}
