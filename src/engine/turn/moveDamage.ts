// executeMoveAction: one hit's damage and what it does to the target (PS getDamage, spreadMoveHit).
import { broadcastBattleEvent } from '../rules/RuleEvaluator';
import { itemUsedUp } from '../rules/actions/shared';
import { calculateBaseRawDamage, isFixedDamageMove } from '../DamageCalculator';
import { rollFor, rollName, rollLabel, moveRollKey, DAMAGE_ROLL_MIN, DAMAGE_ROLL_MAX } from '../rolls';
import { abilityLabel, getMovePassiveParams, formatAbilityName, checkDynamicProperty, resolveCustomAbilityLog, getPassiveActionParameters } from '../CombatantProperties';
import { getCritChance } from '../priorityCrit';
import { moveHasFlag, logName } from '../rules/ruleHelpers';
import { SideConditionMechanics } from '../data/fields';
import { getPsMove } from '../psMoves';
import { applyRuleUpdates } from './TurnShared';
import {
  recordFoeHit,
  withoutAbility,
  withoutItem,
  type MoveRun,
  type MovePlan,
  type HitLoop,
  type HitInfo,
  type HitDamage
} from './moveRun';

/**
 * One hit's damage (PS getDamage / spreadMoveHit): crit and damage rolls (or the DM's typed damage), damage shields,
 * False Swipe, Endure / Sturdy / Focus Sash, the Substitute, then Feint breaking protection, Illusion and the
 * target's on_damage_taken rules.
 */
export function applyHitDamage(run: MoveRun, plan: MovePlan, loop: HitLoop, res: any, target: any, hit: HitInfo): HitDamage {
  const { actor, moveName, activeStates, session, dmOverrides, hpUpdates, statusUpdates, statStageUpdates, nextLogs,
    isDancerTriggered, bouncedMove, engineContext } = run;
  const { moveData, isStatusCategory, turnMove } = plan;
  const { multiAccuracy, bondModifier, isSpreadHit, damagedIds } = loop;
  const { index, hitLabel, targetLogName, attackerBypasses } = hit;
  const previousHp = target.current_hp;
  // PS modifyDamage spreadModifier: 0.75 when the move has more than one target (spreadHit)
  // PS triplekick / tripleaxel basePowerCallback: base power x the hit number
  const basePower = moveData.power || moveData.base_power || 0;
  const escalates = [true, 'true'].includes(multiAccuracy?.parameters?.escalating_power);
  const hitPower = escalates ? basePower * (index + 1) : basePower;
  actor.move_hit = loop.damageHits++;
  const calcMove = { id: moveData.id || moveName, name: moveData.name || moveName, category: moveData.category, type: moveData.type, power: hitPower, spreadHit: isSpreadHit, bondModifier: index > 0 ? bondModifier : 0, custom: moveData.custom, triggers: moveData.triggers };
  const rollsDamage = (moveData.category || 'physical').toLowerCase() !== 'status' && !isFixedDamageMove(calcMove);
  const isCrit = rollsDamage && (attackerBypasses || !checkDynamicProperty(target, engineContext, 'critical_immunity')) && rollFor(
    moveRollKey('isCrit', actor.id, moveName, target.id, index),
    `${rollName(actor)}'s ${rollLabel(moveName)} lands a critical hit on ${rollName(target)}${hitLabel}?`,
    { chance: getCritChance(actor, target, moveData, engineContext) },
    dmOverrides
  );
  // The DM can type the damage outright (final damage); otherwise it's the formula with the table's damage roll (85-100)
  const expectedDamageKey = `expectedDamage_${actor.id}_${moveName.replace(/ /g, '_')}_${target.id}`;
  let dmg: number = dmOverrides[expectedDamageKey];
  if (dmg === undefined) {
    const damageAt = (roll: number) => calculateBaseRawDamage(actor, target, calcMove, res.multiplier, 1, undefined, isCrit, engineContext, roll / 100);
    dmg = damageAt(DAMAGE_ROLL_MAX);
    if (rollsDamage && damageAt(DAMAGE_ROLL_MIN) !== dmg) {
      const roll: number = rollFor(
        moveRollKey('damageRoll', actor.id, moveName, target.id, index),
        `Damage roll for ${rollName(actor)}'s ${rollLabel(moveName)} on ${rollName(target)}${hitLabel}`,
        { min: DAMAGE_ROLL_MIN, max: DAMAGE_ROLL_MAX },
        dmOverrides
      );
      dmg = damageAt(roll);
    }
  }
  const rawDamage = dmg;

  // Damage shields (Disguise, Ice Face): the first blocked hit does no damage. The form change, if any, is an on_hit_taken rule.
  let shieldBlocked = false;
  const shieldActions = getPassiveActionParameters(target, engineContext, 'damage_shield');
  for (const act of shieldActions) {
    const stateField = act.parameters?.state_field;
    if (attackerBypasses || (stateField && target[stateField])) continue;
    const blockedCats = (act.parameters?.blocked_categories || 'physical,special').toLowerCase().split(',').map((c: string) => c.trim());
    if (!blockedCats.includes((moveData.category || 'physical').toLowerCase())) continue;
    dmg = 0;
    if (stateField) target[stateField] = true;
    shieldBlocked = true;
    const targetAbName = abilityLabel(target, 'Disguise');
    nextLogs.push((act.parameters?.log_text || "🎭 [name]'s [ability] took the hit and broke!")
      .replace(/\[name\]/g, targetLogName).replace(/\[ability\]/g, targetAbName));
    const recoilPercent = parseFloat(act.parameters?.recoil_percent ?? '12.5');
    if (recoilPercent > 0) {
      const shieldDmg = Math.max(1, Math.floor(target.max_hp * recoilPercent / 100));
      target.current_hp = Math.max(0, target.current_hp - shieldDmg);
      hpUpdates[target.id] = target.current_hp;
      nextLogs.push(`💥 ${targetLogName} lost ${shieldDmg} HP!`);
    }
    break;
  }

  // PS substitute.condition.onTryPrimaryHit: sound (bypasssub) moves and Infiltrator go around the Substitute
  const hitsSub = target.substitute_hp > 0 && target.id !== actor.id &&
    !moveHasFlag({ ...moveData, name: moveName }, 'bypasssub') && !checkDynamicProperty(actor, engineContext, 'infiltrates');
  // A lethal move hit on the Pokémon itself (not its Substitute): PS sturdy.onDamage (priority -30, full HP only, a
  // breakable ability) runs before focussash / focusband.onDamage (-40, items: Mold Breaker doesn't stop them).
  // Each returns hp - 1, so the item is kept when Sturdy already held.
  // PS falseswipe.onDamage (the move's own handler, before Endure / Sturdy / Focus Sash): `if (damage >= target.hp)
  // return target.hp - 1` (leave_one_hp passive on the move)
  if (dmg > 0 && dmg >= target.current_hp && !hitsSub && getMovePassiveParams(actor, moveData, engineContext, 'leave_one_hp').length > 0) {
    dmg = target.current_hp - 1;
  }
  const lethal = dmg > 0 && dmg >= target.current_hp && !hitsSub;
  // PS endure.condition.onDamage (priority -10) comes first: a status (Endure) holds whatever the ability or item
  const statusHolds = lethal && checkDynamicProperty(withoutItem(withoutAbility(target)), engineContext, 'survive_fatal_hit');
  if (statusHolds) {
    dmg = target.current_hp - 1;
    nextLogs.push(`🛡️ ${targetLogName} endured the hit!`);
  }
  const abilityHolds = lethal && !statusHolds && !attackerBypasses && checkDynamicProperty(withoutItem(target), engineContext, 'survive_fatal_hit');
  const survivedViaItem = lethal && !statusHolds && !abilityHolds && !!target.held_item_id && !target.held_item_consumed &&
    checkDynamicProperty(withoutAbility(target), engineContext, 'survive_fatal_hit');
  if (abilityHolds || survivedViaItem) {
    dmg = target.current_hp - 1;
    const targetItemName = logName(target.held_item_id || '');

    // Focus Sash is used up (PS useItem); Focus Band is not (survive_fatal_hit consume: false)
    const consumes = getPassiveActionParameters(withoutAbility(target), engineContext, 'survive_fatal_hit')
      .every((a: any) => String(a.parameters?.consume) !== 'false');
    if (survivedViaItem) {
      const cleanItemName = target.held_item?.name || formatAbilityName(targetItemName);
      nextLogs.push(`🛡️ ${targetLogName} hung on using its ${cleanItemName}!`);
      if (consumes) {
        const sash = target.held_item_id;
        target.held_item_id = null;
        target.held_item_consumed = true;
        target.item_lost = true;
        nextLogs.push(...itemUsedUp(target, sash, activeStates, engineContext));
      }
    } else {
      const targetAbName = abilityLabel(target, 'Sturdy');
      nextLogs.push(`🛡️ ${targetLogName} hung on with ${targetAbName}!`);
    }
  }

  // Substitute Redirection Check
  let hpLost = 0; // PS: damage dealt is what the target (or its Substitute) actually lost
  if (hitsSub) {
    const subDmg = Math.min(target.substitute_hp, dmg);
    hpLost = subDmg;
    target.substitute_hp = Math.max(0, target.substitute_hp - subDmg);
    nextLogs.push(`🛡️ The Substitute took the hit! (-${subDmg} HP)`);
    if (target.substitute_hp === 0) {
      target.status_conditions = target.status_conditions?.filter((s: any) => s.type.toLowerCase() !== 'substitute') || [];
      statusUpdates[target.id] = target.status_conditions;
      nextLogs.push(`💥 ${targetLogName}'s Substitute faded!`);
    }
    dmg = 0; // Target itself takes no damage
  } else {
    hpLost = Math.min(dmg, target.current_hp);
    target.current_hp = Math.max(0, target.current_hp - dmg);
    hpUpdates[target.id] = target.current_hp;
    recordFoeHit(target, actor, moveData, hpLost);
    // PS pokemon.attackedBy (Avalanche / Revenge): who damaged it this turn, an ally too
    if (hpLost > 0 && actor && actor.id !== target.id) target.damaged_by_this_turn = [...(target.damaged_by_this_turn || []), actor.id];
  }
  // PS battle-actions.ts spreadMoveHit: target.timesAttacked += hits (Rage Fist), a Substitute or ally hit too;
  // never reset on switching (only set in the Pokemon constructor)
  if (actor && actor.id !== target.id) target.times_attacked = (target.times_attacked || 0) + 1;
  loop.totalDamage += hpLost;
  if (hpLost > 0 && !hitsSub) damagedIds.add(target.id);
  loop.moveConnected = true;
  turnMove.success = true;
  if (!isDancerTriggered && !bouncedMove) actor.last_move_failed = false;
  // PS spreadMoveHit: a type-immune target counts as not hit (damage false), so 'ifHit' self-faint doesn't happen
  if (res.multiplier !== 0 || isStatusCategory) loop.hitForSelfDestruct = true;

  // PS data/moves.ts feint/shadowforce... `breaksProtect` (sim/battle-actions.ts hitStepBreakProtect): lifts the target's protection
  const breaksProtect = !!(moveData.breaksProtect ?? getPsMove(moveData)?.breaksProtect);
  if (breaksProtect && target.status_conditions?.some((s: any) => s.type.toLowerCase().includes('protected'))) {
    target.status_conditions = target.status_conditions.filter((s: any) => !s.type.toLowerCase().includes('protected'));
    statusUpdates[target.id] = target.status_conditions;
    nextLogs.push(`💥 ${targetLogName} fell for the feint! Its protection broke.`);
  }
  // ... and the side guards on its side (gen 6+: target.side.removeSideCondition craftyshield / matblock / quickguard /
  // wideguard), for the rest of the turn
  const guards = session?.field_effects?.[`${target.side}SideConditions`];
  const broken = breaksProtect && guards
    ? Object.keys(guards).filter(g => (SideConditionMechanics[g.toLowerCase()] || []).some(r => r.event?.id === 'passive' && r.actions?.some((a: any) => a.id === 'broken_by_feint'))).sort()
    : [];
  if (broken.length > 0) {
    for (const g of broken) delete guards[g];
    nextLogs.push(`💥 ${moveName} broke through ${broken.join(' and ')}!`);
  }

  // Illusion break on direct damage
  if (dmg > 0 && target.illusion_active) {
    target.illusion_active = false;
    if (target.original_sprite) {
      target.sprite_url = target.original_sprite;
      delete target.original_sprite;
    }
    const msg = resolveCustomAbilityLog(target, 'illusion_break', "[name]'s Illusion was broken! It was revealed to be [original]!", {
      '[name]': targetLogName,
      '[original]': target.name || target.species_id
    });
    nextLogs.push(msg);
  }

  if (dmg > 0) {
    const mockEngine = { combatants: activeStates };
    const resultsOnDamage = broadcastBattleEvent(mockEngine, 'on_damage_taken', {
      session, // field changes from a hit (PS sandspit / seedsower onDamagingHit setWeather / setTerrain)
      attacker: actor,
      target: target,
      defender: target,
      move: moveData,
      damage_taken: hpLost, // PS spreadDamage: DamagingHit gets the HP lost (pokemon.damage clamps to current HP)
      typeMultiplier: res.multiplier,
      isCritical: isCrit,
      dmOverrides,
      actionDetails: {
        moveCategory: moveData.category || 'Any',
        damageTaken: hpLost,
        moveName: moveName,
        move: moveData,
        isCritical: isCrit
      }
    });
    for (const r of resultsOnDamage) {
      applyRuleUpdates(r, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
    }

  }
  return { previousHp, rawDamage, dmg, hpLost, isCrit, shieldBlocked };
}
