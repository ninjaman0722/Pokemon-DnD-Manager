// executeMoveAction: the per-target hit steps, from redirection to the move's on_try_hit (PS trySpreadMoveHit).
import { broadcastBattleEvent, runRules } from '../rules/RuleEvaluator';
import { sideGuardBlocks } from '../DamageCalculator';
import { rollFor, rollName, rollLabel, moveRollKey } from '../rolls';
import { abilityLabel, cannotMiss, doesAttackerBypassAbilities, getMovePassiveParams, isRaidBoss, isBreakableAbility, formatAbilityName, checkDynamicProperty, resolveCustomAbilityLog, getModifiedMoveType } from '../CombatantProperties';
import { isCombatantSemiInvulnerable, evaluateTypeInterception, findMoveRedirector, followMeDrawer } from '../immunity';
import { isTargetImmuneToPriority, terrainBlocksPriority } from '../priorityCrit';
import { getHitAccuracy } from '../accuracy';
import { abilityHas } from '../rules/triggers';
import { moveHasFlag, statusRules, isLockedOn } from '../rules/ruleHelpers';
import { checksTypeImmunity, toPsId } from '../psMoves';
import { getMoveAction, applyRuleUpdates } from './TurnShared';
import {
  getMoveTypeMultiplier,
  noDamageOutcome,
  withoutAbility,
  type MoveRun,
  type MovePlan,
  type HitLoop,
  type HitInfo
} from './moveRun';

/**
 * Where one hit of the move goes (PS getMoveTargets / onRedirectTarget): the redirect map, Follow Me, Lightning Rod, and a
 * fainted target (a Magic Missile hit fizzles; otherwise an ally takes it). Null: no hit on anyone.
 */
export function resolveHitTarget(run: MoveRun, plan: MovePlan, loop: HitLoop, res: any): any {
  const { actor, moveName, preview, activeStates, session, redirectMap, nextLogs, actorLogName, engineContext,
    findActive } = run;
  const { moveLabel, targetInitialHp, isMultiHit, splitHits } = loop;
  const { moveData } = plan;
  let resolvedTargetId = res.targetId;
  while (redirectMap[resolvedTargetId]) {
    resolvedTargetId = redirectMap[resolvedTargetId];
  }
  res.targetId = resolvedTargetId;

  // PS followme / ragepowder onFoeRedirectTarget (priority 1, before Lightning Rod; sim/pokemon.ts getMoveTargets: not
  // a tracksTarget move: Snipe Shot, Stalwart, Propeller Tail = track_target): a foe's single-target move goes to the holder
  const tracksTarget = getMovePassiveParams(actor, moveData, engineContext, 'track_target').length > 0;
  const drawer = followMeDrawer(actor, moveData, preview.targetResolutions.map((r: any) => r.targetId), res.targetId, activeStates, engineContext);
  if (drawer) {
    nextLogs.push(`🎯 ${drawer.name || drawer.species_id} drew the attack!`);
    res.targetId = drawer.id;
    res.drawnBy = drawer.name || drawer.species_id;
  }
  // Lightning Rod / Storm Drain draw a single-target move of their type (PS onAnyRedirectTarget)
  if (preview.targetResolutions.length === 1 && res.targetId !== actor.id && !redirectMap[res.targetId] && !tracksTarget && !drawer) {
    const redirectType = getModifiedMoveType(actor, moveData.type || 'Normal', engineContext, moveData);
    const rod = findMoveRedirector(actor, moveData, redirectType, activeStates, engineContext);
    if (rod && rod.id !== res.targetId) {
      nextLogs.push(`🧲 ${rod.name || rod.species_id}'s ${abilityLabel(rod)} drew in the move!`);
      res.targetId = rod.id;
    }
  }

  let target = findActive(res.targetId);
  // Magic Missile rule: a hit on a target that fainted earlier in this move, or any hit of a split move on a
  // fainted target, fizzles (PS hitStepMoveHitLoop ends the hits when the target faints)
  if (isMultiHit && target && target.current_hp === 0 && ((targetInitialHp[target.id] ?? 0) > 0 || splitHits)) {
    nextLogs.push(`💨 ${moveLabel}'s hit on ${target.name || target.species_id} fizzled: it has already fainted.`);
    noDamageOutcome(res, target.name || target.species_id, '💨 Fizzles (fainted)');
    return null;
  }
  if (target && target.current_hp === 0) {
    // Try to redirect to active ally in double battles
    const activeAlly = activeStates.find((c: any) => c.side === target.side && c.id !== target.id && c.current_hp > 0);
    if (activeAlly) {
      const oldTargetName = target.name || target.species_id;
      const newTargetName = activeAlly.name || activeAlly.species_id;
      nextLogs.push(`🔄 Target ${oldTargetName} has fainted! Redirection triggered against ally ${newTargetName}.`);
      
      target = activeAlly;
      res.targetId = activeAlly.id;

      // Recalculate type multiplier and expected damage against the new ally target
      const moveData = actor.moves_details?.[moveName] || {};
      const moveType = getModifiedMoveType(actor, moveData.type || 'Normal', engineContext, moveData).toLowerCase();
      res.multiplier = getMoveTypeMultiplier(moveType, target, session, { ...engineContext, attacker: actor, move: moveData });
    } else {
      const targetLogName = target.name || target.species_id;
      nextLogs.push(`❌ ${targetLogName} was already fainted! ${actorLogName}'s move failed.`);
    }
  }
  if (!target || target.current_hp === 0) return null;
  return target;
}

/**
 * The hit steps for one target (PS sim/battle-actions.ts trySpreadMoveHit: onTryMove / Magic Bounce, priority and
 * terrain blocks, powder / sound / bullet immunities, accuracy, semi-invulnerability, Protect and guards, the Prankster
 * immunity, status-move and OHKO immunities, type effectiveness, absorbing abilities, then the move's on_try_hit).
 * Null: the move doesn't reach this target.
 */
export function tryHitSteps(run: MoveRun, plan: MovePlan, loop: HitLoop, res: any, target: any): HitInfo | null {
  const { actor, moveName, activeStates, session, dmOverrides, hpUpdates, statusUpdates, statStageUpdates, nextLogs,
    actorLogName, engineContext, addPendingFaint } = run;
  const { moveData, isStatusCategory, moveWithTriggers } = plan;
  const { hitIndexMap, hitsTarget, rerollsHits, stoppedTargets, moveLabel, bounces, bounceBack } = loop;
  const targetLogName = target.name || target.species_id;

  // Broadcast on_before_move_execution event
  const mockEngine = { combatants: activeStates };
  const beforeMoveResults = broadcastBattleEvent(mockEngine, 'on_before_move_execution', {
    attacker: actor,
    target: target,
    defender: target,
    move: moveData
  });
  
  let isBlocked = false;
  for (const res of beforeMoveResults) {
    if ((res as any).blockMove) {
      isBlocked = true;
      nextLogs.push(...res.badges);
    }
  }
  
  if (isBlocked) {
    return null;
  }

  if (bounces(target)) {
    bounceBack(target);
    return null;
  }

  // Priority immunity block check
  if (isTargetImmuneToPriority(actor, target, moveData, engineContext)) {
    const abName = abilityLabel(target, 'Queenly Majesty');
    const msg = resolveCustomAbilityLog(target, 'priority_block', "[name] is immune to priority moves via [ability]!", {
      '[name]': targetLogName,
      '[ability]': abName
    });
    nextLogs.push(msg);
    return null;
  }

  // Psychic Terrain (PS psychicterrain.condition.onTryHit)
  if (terrainBlocksPriority(actor, target, moveData, engineContext)) {
    nextLogs.push(`🧠 ${targetLogName} is protected by the ${session.field_effects?.terrain || 'Psychic'} Terrain!`);
    return null;
  }

  // Powder move block check
  const hasPowderFlag = moveHasFlag({ ...moveData, name: moveName }, 'powder');
  if (hasPowderFlag) {
    const isTargetGrass = target.types?.some((t: string) => t.toLowerCase() === 'grass');
    const hasPowderImmunity = isTargetGrass || 
                              checkDynamicProperty(target, engineContext, 'powder_immunity');
    if (hasPowderImmunity) {
      const abName = abilityLabel(target, 'Powder Immunity');
      const msg = resolveCustomAbilityLog(target, 'powder_block', "[name] is immune to powder moves via its [ability]!", {
        '[name]': targetLogName,
        '[ability]': abName
      });
      nextLogs.push(msg);
      return null;
    }
  }

  // Sound move block check
  const hasSoundFlag = moveHasFlag({ ...moveData, name: moveName }, 'sound');
  if (hasSoundFlag) {
    if (checkDynamicProperty(target, engineContext, 'soundproof_immunity')) {
      const abName = abilityLabel(target, 'Soundproof');
      const msg = resolveCustomAbilityLog(target, 'sound_block', "[name] is immune to sound moves via its [ability]!", {
        '[name]': targetLogName,
        '[ability]': abName
      });
      nextLogs.push(msg);
      return null;
    }
  }

  // Bulletproof (bulletproof_immunity) blocks PS flags.bullet moves only. The homebrew ball/bomb immunities
  // also match a 'ball' / 'bomb' flag or name.
  const moveNameLower = moveName.toLowerCase().replace(/[\s_]+/g, '-');
  const isBullet = moveHasFlag({ ...moveData, name: moveName }, 'bullet');
  const isBall = moveHasFlag({ ...moveData, name: moveName }, 'ball') || moveNameLower.includes('ball');
  const isBomb = moveHasFlag({ ...moveData, name: moveName }, 'bomb') || moveNameLower.includes('bomb');

  let isBulletproofBlocked = false;
  let blockReason = '';

  // PS bulletproof flags.breakable: Mold Breaker ignores it (the attacker in the context gives the bypass)
  const bypassCtx = target.id !== actor.id ? { ...engineContext, attacker: actor } : engineContext;
  if (isBullet && (
    checkDynamicProperty(target, bypassCtx, 'bulletproof_immunity') ||
    checkDynamicProperty(target, bypassCtx, 'bullet_move_immunity')
  )) {
    isBulletproofBlocked = true;
    blockReason = 'bullet';
  } else if (isBall && checkDynamicProperty(target, engineContext, 'ball_move_immunity')) {
    isBulletproofBlocked = true;
    blockReason = 'ball';
  } else if (isBomb && checkDynamicProperty(target, engineContext, 'bomb_move_immunity')) {
    isBulletproofBlocked = true;
    blockReason = 'bomb';
  }

  if (isBulletproofBlocked) {
    const abName = abilityLabel(target, 'Bulletproof');
    const msg = resolveCustomAbilityLog(target, 'bulletproof_block', `[name] is immune to ${blockReason} moves via its [ability]!`, {
      '[name]': targetLogName,
      '[ability]': abName
    });
    nextLogs.push(msg);
    return null;
  }

  // PS hitStepTypeImmunity (sim/battle-actions.ts): status moves ignore type immunity (dex-moves.ts) unless the move
  // sets ignoreImmunity: false (thunderwave: a Ground type is immune). It runs before accuracy, so no hit roll.
  if (isStatusCategory && target.id !== actor.id && checksTypeImmunity(moveData, moveName)) {
    const statusMoveType = getModifiedMoveType(actor, moveData.type || 'Normal', engineContext, moveData).toLowerCase();
    if (getMoveTypeMultiplier(statusMoveType, target, session, { ...engineContext, attacker: actor, move: moveData }) === 0) {
      nextLogs.push(`❌ It doesn't affect ${targetLogName}...`);
      return null;
    }
  }

  const hasNoGuard = cannotMiss(actor, target, engineContext, { ...moveData, name: moveName });

  if (hitIndexMap[target.id] === undefined) {
    hitIndexMap[target.id] = 0;
  } else {
    hitIndexMap[target.id]++;
  }
  const index = hitIndexMap[target.id];
  const hitLabel = index > 0 ? ` (hit ${index + 1})` : '';

  if (stoppedTargets.has(target.id)) return null;
  // One accuracy roll per target (PS hitStepAccuracy); every hit of a multi-hit move shares it, except multiaccuracy
  // moves, which roll again for each later hit (PS hitStepMoveHitLoop: `if (... !randomChance(accuracy, 100)) break`)
  if (rerollsHits && index > 0 && hitsTarget[target.id]) {
    const accuracy = getHitAccuracy(actor, target, moveData, engineContext);
    if (accuracy !== true && accuracy !== 'immune' && !rollFor(
      moveRollKey('willHit', actor.id, moveName, target.id, index),
      `${rollName(actor)}'s ${rollLabel(moveName)} hits ${rollName(target)}${hitLabel}?`,
      { chance: Math.min(100, accuracy), assume: true },
      dmOverrides
    )) {
      stoppedTargets.add(target.id);
      nextLogs.push(`❌ ${moveLabel}${hitLabel} missed ${targetLogName}!`);
      return null;
    }
  }
  if (hitsTarget[target.id] === undefined) {
    const accuracy = getHitAccuracy(actor, target, moveData, engineContext);
    if (accuracy === 'immune') {
      nextLogs.push(`🛡️ ${targetLogName} is unaffected by the one-hit KO move!`);
      return null;
    }
    hitsTarget[target.id] = accuracy === true || rollFor(
      moveRollKey('willHit', actor.id, moveName, target.id),
      `${rollName(actor)}'s ${rollLabel(moveName)} hits ${rollName(target)}?`,
      { chance: Math.min(100, accuracy), assume: true },
      dmOverrides
    );
  }
  const isHit = hitsTarget[target.id];

  if (!isHit) {
    nextLogs.push(`❌ The attack missed ${targetLogName}!`);
    return null;
  }

  // Check for semi-invulnerability (Fly/Dig/Bounce/Dive charging)
  const invulInfo = isCombatantSemiInvulnerable(target, moveData, engineContext);
  if (invulInfo.isInvulnerable && !invulInfo.bypasses && !hasNoGuard && !isLockedOn(actor, target)) {
    nextLogs.push(`❌ ${targetLogName} is invulnerable!`);
    return null;
  }

  // Abilities that can't be overwritten (unsuppressable) or copied/swapped (cannot_be_copied), e.g. Battle Bond
  if (moveHasFlag({ ...moveData, name: moveName }, 'ability_overwrite') && abilityHas(target, 'unsuppressable')) {
    nextLogs.push(`❌ The move ${moveName} failed against ${targetLogName}'s ${formatAbilityName(target.ability_id)}!`);
    return null;
  }
  const lockedHolder = [target, actor].find(c => abilityHas(c, 'cannot_be_copied'));
  if (moveHasFlag({ ...moveData, name: moveName }, 'ability_swap') && lockedHolder) {
    nextLogs.push(`❌ The move ${moveName} failed due to ${formatAbilityName(lockedHolder.ability_id)}!`);
    return null;
  }

  // Protect family (PS data/moves.ts <move>.condition.onTryHit + sim/battle.ts checkMoveBypassesProtect): only moves
  // with the protect flag are stopped. The variant's status data (StatusMechanics '<move> protected') says whether
  // Status moves get through (lets_status_moves_through) and how a stopped attacker is punished (on_protect_hit).
  const protection = target.status_conditions?.find((s: any) => s.type.toLowerCase().includes('protected'));
  const protectRules = protection ? statusRules(protection.type) : [];
  const letsStatusThrough = protectRules.some((r: any) => r.event?.id === 'passive' && r.actions?.some((a: any) => a.id === 'lets_status_moves_through'));
  // PS unseenfist.onModifyMove: the holder's contact moves lose the protect flag
  const unseenFist = moveHasFlag(moveData, 'contact') && checkDynamicProperty(actor, engineContext, 'contact_ignores_protect');
  const blockedByProtect = !!protection && target.id !== actor.id && moveHasFlag(moveData, 'protect') && !unseenFist &&
    getMoveAction(moveName, 'bypass_protection', moveData) === null && !(letsStatusThrough && isStatusCategory);
  if (blockedByProtect) {
    nextLogs.push(`🛡️ ${targetLogName} protected itself!`);
    // The protector's on_protect_hit rules, with the attacker as their target
    const actorWasUp = actor.current_hp > 0;
    const punish = runRules('on_protect_hit', protectRules, {
      attacker: target, target: actor, activeCombatants: activeStates, move: moveData, session, dmOverrides,
      actionDetails: { moveCategory: moveData.category || 'Any', moveName, move: moveData }
    });
    applyRuleUpdates(punish, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
    if (actorWasUp && actor.current_hp === 0) {
      nextLogs.push(`💀 ${actorLogName} fainted!`);
      addPendingFaint(actor.id, actorLogName, actor.side, actor.owner_id);
    }
    return null;
  }
  // Wide Guard / Quick Guard / Crafty Shield on the target's side (Feint and Unseen Fist get through, as with Protect)
  const guardLog = target.id !== actor.id && !unseenFist && getMoveAction(moveName, 'bypass_protection', moveData) === null
    ? sideGuardBlocks(actor, target, { ...moveData, name: moveName }, engineContext) : null;
  if (guardLog) {
    nextLogs.push(guardLog);
    return null;
  }

  // PS sim/battle-actions.ts hitStepTryImmunity: since Gen 7 Dark types are immune to a Prankster-boosted
  // (status) move from a foe (move.pranksterBoosted: a modify_priority boost with immune_type)
  const boostImmune = isStatusCategory && target.side !== actor.side
    ? getMovePassiveParams(actor, moveData, engineContext, 'modify_priority').map(p => String(p.immune_type || '').toLowerCase()).filter(Boolean)
      .find(type => (target.types || []).some((t: string) => t.toLowerCase() === type))
    : undefined;
  if (boostImmune) {
    nextLogs.push(`❌ It doesn't affect ${targetLogName}... (${boostImmune[0].toUpperCase()}${boostImmune.slice(1)} types are immune to ${abilityLabel(actor, 'boosted')} moves)`);
    return null;
  }

  // Mold Breaker / Teravolt / Turboblaze: the target's ability is ignored if PS marks it breakable (Levitate,
  // Sturdy, Multiscale, Disguise...), not Color Change, Perish Body, Berserk, Electromorphosis (flags: {})
  const attackerBypasses = target.id !== actor.id && doesAttackerBypassAbilities(actor, engineContext) && isBreakableAbility(target);

  // Status move immunity from others (Good as Gold: Immunity 'Opponent Status Moves')
  const isStatusMove = (moveData.category || 'physical').toLowerCase() === 'status';
  if (isStatusMove && actor.id !== target.id && !attackerBypasses) {
    if (checkDynamicProperty(target, engineContext, 'status_move_immunity')) {
      const targetAbName = abilityLabel(target, 'Good as Gold');
      nextLogs.push(`🛡️ ${targetLogName}'s ${targetAbName} blocked the status move!`);
      return null;
    }
  }

  // OHKO Boss block
  const isTargetBoss = isRaidBoss(target, engineContext);
  const isOHKOMove = getMoveAction(moveName, 'ohko_move', moveData) !== null;
  if (isOHKOMove && isTargetBoss) {
    nextLogs.push(`❌ The move failed against the Raid Boss!`);
    return null;
  }
  // PS sturdy.onTryHit: `if (move.ohko) return null` (breakable: Mold Breaker gets through)
  if (isOHKOMove && checkDynamicProperty(attackerBypasses ? withoutAbility(target) : target, engineContext, 'ohko_immunity')) {
    nextLogs.push(`🛡️ ${targetLogName} is unaffected by the one-hit KO move!`);
    return null;
  }

  const moveType = getModifiedMoveType(actor, moveData.type || 'Normal', engineContext, moveData).toLowerCase();
  // Effectiveness of the move's final type (PS runEffectiveness after onModifyType: -ate, Normalize), with Ground vs
  // Levitate / a grounded Flying type (PS runImmunity, isGrounded) and ignoreImmunity (Scrappy)
  if ((moveData.category || '').toLowerCase() !== 'status') {
    res.multiplier = getMoveTypeMultiplier(moveType, target, session, { ...engineContext, attacker: actor, move: moveData });
    // PS terashell.onEffectiveness: at full HP every move that can hit is not very effective (-1), for the whole
    // move (effectState.resisted until onAnyAfterMove); not Struggle; Mold Breaker ignores it
    const shellKey = `${actor.id}:${moveName}`;
    if (res.multiplier > 0 && toPsId(moveName) !== 'struggle' && !attackerBypasses &&
        (target.current_hp >= target.max_hp || target.tera_shell_move === shellKey) &&
        checkDynamicProperty(target, engineContext, 'resist_at_full_hp')) {
      if (target.tera_shell_move !== shellKey) nextLogs.push(`🐢 ${targetLogName} made its shell gleam! It's distorting type matchups!`);
      target.tera_shell_move = shellKey;
      res.multiplier = 0.5;
    }
  }

  let wasAbsorbed = false;
  // PS absorb onTryHit: `target !== source` (a Wind Rider using Tailwind isn't absorbing its own move)
  if (!attackerBypasses && target.id !== actor.id) {
    const typeMult = getMoveTypeMultiplier(moveType, target, session, { ...engineContext, attacker: actor, move: moveData });
    const interception = evaluateTypeInterception(target, moveType, moveData.category || 'physical', typeMult, engineContext, moveData);
    if (interception.wasAbsorbed) {
      wasAbsorbed = true;
      const targetAbName = abilityLabel(target, 'Ability');
      if (interception.healPercent) {
        const heal = Math.floor(target.max_hp * interception.healPercent);
        target.current_hp = Math.min(target.max_hp, target.current_hp + heal);
        hpUpdates[target.id] = target.current_hp;
        nextLogs.push(`🛡️ ${targetLogName}'s ${targetAbName} absorbed the move!`);
        nextLogs.push(`💚 ${targetLogName} restored ${heal} HP!`);
      } else if (interception.activateFlag) {
        target[interception.activateFlag] = true;
        nextLogs.push(`🛡️ ${targetLogName}'s ${targetAbName} absorbed the move and powered up its ${moveType} moves!`);
      } else {
        nextLogs.push(`🛡️ ${targetLogName}'s ${targetAbName} blocked the attack!`);
      }
      if (interception.boost) {
        // PS this.boost: through the normal stat-change path (Contrary, Simple, the +6 cap)
        const boostRes = runRules('on_absorb', [{
          event: { id: 'on_absorb', parameters: {} }, conditions: [],
          actions: [{ id: 'modify_stat', parameters: { target: 'self', stat: interception.boost.stat, stages: interception.boost.stages } }]
        }] as any, { attacker: target, target: actor, activeCombatants: activeStates, move: moveData, session, dmOverrides });
        applyRuleUpdates(boostRes, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
      }
    }
  }

  if (wasAbsorbed) return null;

  // The move's on_try_hit rules, once it is sure to hit this target (PS onTryHit: Brick Break's screen break)
  if (index === 0) {
    const tryHit = runRules('on_try_hit', moveWithTriggers.triggers, { attacker: actor, target, defender: target, activeCombatants: activeStates, move: moveData, session, dmOverrides });
    applyRuleUpdates(tryHit, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
  }
  return { index, hitLabel, targetLogName, attackerBypasses };
}
