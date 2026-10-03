import { broadcastBattleEvent } from '../rules/RuleEvaluator';
import { RuleInterpreter } from '../RuleInterpreter';
import { calculateBaseRawDamage } from '../DamageCalculator';
import {
  doesAttackerBypassAbilities,
  isCombatantLevitating,
  isCombatantSemiInvulnerable,
  isRaidBoss,
  doesCombatantBlockExplosions,
  evaluateTypeInterception,
  formatAbilityName,
  isImmuneToStatus,
  checkDynamicProperty,
  hasColorChange,
  getContactRecoilPercent,
  hasSturdySurvival,
  resolveCustomAbilityLog,
  getPassiveActionParameters,
  getModifiedMoveType,
  isTargetImmuneToPriority,
  isCombatantImmuneToCrits
} from '../CombatantProperties';

import { AbilityMechanics } from '../data/abilities';
import { MoveMechanics } from '../data/MoveMechanics';
import { translateMoveToRules } from '../PokeApiTranslator';
import { getTypeMultiplier } from '../TypeDictionary';

import {
  getSpAtk,
  setSpAtk,
  getSpDef,
  setSpDef,
  getMoveAction,
  applyInterpreterResult,
  checkAndTriggerHPMilestones,
  checkAndTriggerStatDropMilestones,
  revertCombatantState,
  handleEntryFieldResolution,
  handleFaintAbilities
} from './TurnShared';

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
  isSingleStep: boolean,
  isDancerTriggered: boolean = false
) {
  const actorLogName = actor.name || actor.species_id;
  const engineContext = {
    session,
    battleEngine: {
      weather: session.field_effects?.weather || 'Clear',
      combatants: activeStates
    }
  };

  // Disabled move check
  const isDisabled = actor.status_conditions?.some((s: any) => 
    s.type.toLowerCase() === 'disabled' && 
    (s.disabled_move || '').toLowerCase().replace(/[\s_-]+/g, '') === moveName.toLowerCase().replace(/[\s_-]+/g, '')
  );
  if (isDisabled) {
    nextLogs.push(`❌ ${actorLogName}'s ${moveName.replace(/-/g, ' ')} is disabled and cannot be used!`);
    return;
  }

  const addPendingFaint = (id: string, name: string, side: string, ownerId: string) => {
    if (!pendingFaints.some(f => f.pokemonId === id)) {
      pendingFaints.push({
        pokemonId: id,
        name,
        side,
        ownerId: ownerId || ''
      });
    }
  };

  const addPendingPivot = (id: string, name: string, side: string, ownerId: string, reason: string, statStages: any, substituteHp?: number) => {
    if (!pendingPivots.some(p => p.pokemonId === id)) {
      pendingPivots.push({
        pokemonId: id,
        name,
        side,
        ownerId: ownerId || '',
        reason,
        stat_stages: statStages,
        substitute_hp: substituteHp
      });
    }
  };

  const findActive = (id: string) => activeStates.find((c: any) => c.id === id);

  const isChoiceLocked = checkDynamicProperty(actor, engineContext, 'choice_lock_active') ||
    ['gorilla-tactics'].includes((actor.ability_id || '').toLowerCase()) ||
    actor.held_item_id?.toLowerCase().startsWith('choice-') ||
    actor.custom_ability?.triggers?.some((t: any) => t.actions?.some((a: any) => a.id === 'choice_lock')) ||
    actor.custom_held_item?.triggers?.some((t: any) => t.actions?.some((a: any) => a.id === 'choice_lock'));

  if (isChoiceLocked) {
    const normMove = moveName.toLowerCase().replace(/[\s_-]+/g, '');
    const normFirst = (actor.first_move_used || '').toLowerCase().replace(/[\s_-]+/g, '');
    if (normFirst && normMove !== normFirst) {
      nextLogs.push(`⚠️ ${actorLogName} is locked into using ${actor.first_move_used.replace(/-/g, ' ')} and cannot use ${moveName.replace(/-/g, ' ')}!`);
      return;
    }
    if (!actor.first_move_used) {
      actor.first_move_used = moveName;
    }
  }

  const moveLower = moveName.toLowerCase().replace(/ /g, '-');
  const isExplosive = getMoveAction(moveName, 'self_destruct_move') !== null || getMoveAction(moveName, 'recoil_half_hp_move') !== null;
  
  // Damp check
  let isDamped = false;
  if (isExplosive) {
    const dampUser = activeStates.find((c: any) => {
      const dampContext = {
        session,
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
      const abName = formatAbilityName(dampUser.ability?.name || dampUser.custom_ability?.name || dampUser.ability_id || 'Damp');
      nextLogs.push(`🛡️ ${dampName}'s ${abName} prevented the explosion!`);
    }
  }

  if (isDamped) return;

  const moveData = actor.moves_details?.[moveName] || {
    name: moveName,
    power: 80,
    accuracy: 100,
    type: 'normal',
    category: 'physical'
  } as any;

  const customRules = moveData.triggers || [];
  let rules = customRules.length > 0 ? customRules : translateMoveToRules(moveData);
  const moveNameKey = moveName.toLowerCase().trim().replace(/[\s_]+/g, '-');
  if (rules.length === 0) rules = MoveMechanics[moveNameKey] || [];
  const moveWithTriggers = { ...moveData, triggers: rules };

  if (actor.moves_details?.[moveName]) {
    const currentPP = actor.moves_details[moveName].pp !== undefined ? actor.moves_details[moveName].pp : 20;
    if (currentPP <= 0) {
      nextLogs.push(`⚠️ ${actorLogName} is out of PP for ${moveName.replace(/-/g, ' ')}!`);
    } else {
      actor.moves_details[moveName].pp = Math.max(0, currentPP - 1);
    }
  }

  nextLogs.push(`⚔️ ${actorLogName} used ${moveName.replace(/-/g, ' ')}!`);

  // Libero / Protean type-change
  const isLiberoProtean = checkDynamicProperty(actor, engineContext, 'type_change_on_move_use') ||
                          ['libero', 'protean'].includes(actor.ability_id?.toLowerCase());
  if (isLiberoProtean && !actor.type_changed_this_switch) {
    const moveType = getModifiedMoveType(actor, moveData.type || 'normal', engineContext);
    if (!actor.original_types) {
      actor.original_types = [...actor.types];
    }
    actor.types = [moveType];
    actor.type_changed_this_switch = true;
    const abName = formatAbilityName(actor.ability?.name || actor.custom_ability?.name || actor.ability_id || 'Protean');
    const msg = resolveCustomAbilityLog(actor, 'libero_type_change', "[name]'s [ability] changed its type to [type]!", {
      '[name]': actorLogName,
      '[ability]': abName,
      '[type]': formatAbilityName(moveType)
    });
    nextLogs.push(msg);
  }

  // Evaluate rules for active ability on on_using_move event
  const abId = actor.ability_id?.toLowerCase() || '';
  const fallbackAbTriggers = abId ? (AbilityMechanics[abId] || []) : [];
  const abTriggers = actor.custom_ability?.triggers || actor.ability?.triggers || fallbackAbTriggers;
  if (abTriggers && abTriggers.length > 0) {
    const res = RuleInterpreter.evaluate('on_using_move', abTriggers, {
      attacker: actor,
      target: null,
      defender: null,
      activeCombatants: activeStates,
      move: moveData,
      session,
      actionDetails: { move: moveData }
    });
    applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
  }

  // Gulp Missile entry (de-hardcoded)
  if (checkDynamicProperty(actor, engineContext, 'gulp_missile_active') && ['surf', 'dive'].includes(moveName.toLowerCase().replace(/ /g, '-'))) {
    const hpPercent = (actor.current_hp / actor.max_hp) * 100;
    const actorBaseSpecies = actor.species_id.replace(/-gulping|-gorging/, '');
    const displayName = formatAbilityName(actorBaseSpecies);
    if (hpPercent > 50) {
      actor.species_id = `${actorBaseSpecies}-gulping`;
      nextLogs.push(`🐟 ${displayName} swallowed a prey! (Gulping Forme)`);
    } else {
      actor.species_id = `${actorBaseSpecies}-gorging`;
      nextLogs.push(`🐟 ${displayName} swallowed a prey! (Gorging Forme)`);
    }
  }

  // 1. Two-Turn Charging Move Logic
  let skipResolutions = false;

  const chargeAction = getMoveAction(moveName, 'charge_move');
  const selfDestructAction = getMoveAction(moveName, 'self_destruct_move');
  const halfHpRecoilAction = getMoveAction(moveName, 'recoil_half_hp_move');
  const substituteAction = getMoveAction(moveName, 'substitute_move');
  const pivotAction = getMoveAction(moveName, 'pivot_move');

  if (chargeAction) {
    const chargeStatusType = `charging_${moveLower}`;
    const hasChargeStatus = actor.status_conditions?.some((s: any) => s.type === chargeStatusType);
    if (hasChargeStatus) {
      // Turn 2: Remove the charge and invul statuses
      actor.status_conditions = actor.status_conditions.filter((s: any) => 
        s.type !== chargeStatusType && !s.type.startsWith('semi_invulnerable_')
      );
      statusUpdates[actor.id] = actor.status_conditions;
    } else {
      // Turn 1: Check bypass conditions
      const weather = (session.field_effects?.weather || 'Clear').toLowerCase();
      const isSunny = weather === 'sun' || weather === 'sunny';
      const isRainy = weather === 'rain' || weather === 'rainy';
      const hasPowerHerb = actor.held_item_id?.toLowerCase() === 'power-herb' && !actor.held_item_consumed;

      const bypassWeather = chargeAction.parameters?.bypass_weather;
      let isBypassed = false;
      if (bypassWeather) {
        if (bypassWeather === 'sun' && isSunny) isBypassed = true;
        else if (bypassWeather === 'rain' && isRainy) isBypassed = true;
      }
      if (!isBypassed && hasPowerHerb) {
        isBypassed = true;
        actor.held_item_id = null;
        actor.held_item_consumed = true;
        nextLogs.push(`✨ ${actorLogName} consumed its Power Herb to attack instantly!`);
      }

      if (!isBypassed) {
        actor.status_conditions = actor.status_conditions || [];
        actor.status_conditions.push({ type: chargeStatusType, turns_active: 0, is_volatile: true });
        
        // Add invulnerability status
        const semiInvulnerable = chargeAction.parameters?.semi_invulnerable;
        if (semiInvulnerable) {
          actor.status_conditions.push({ type: `semi_invulnerable_${semiInvulnerable}`, turns_active: 0, is_volatile: true });
        }

        // Stat boosts
        const statBoost = chargeAction.parameters?.stat_boost;
        if (statBoost) {
          const stages = { ...(actor.stat_stages || {}) };
          if (statBoost === 'special-attack') {
            setSpAtk(stages, Math.min(6, getSpAtk(stages) + 1));
            nextLogs.push(`📈 ${actorLogName}'s Special Attack rose!`);
          } else if (statBoost === 'defense') {
            stages.defense = Math.min(6, (stages.defense || 0) + 1);
            nextLogs.push(`📈 ${actorLogName}'s Defense rose!`);
          } else if (statBoost === 'geomancy_special') {
            setSpAtk(stages, Math.min(6, getSpAtk(stages) + 2));
            setSpDef(stages, Math.min(6, getSpDef(stages) + 2));
            stages.speed = Math.min(6, (stages.speed || 0) + 2);
            nextLogs.push(`📈 ${actorLogName}'s Special Attack, Special Defense, and Speed rose sharply!`);
          }
          actor.stat_stages = stages;
          statStageUpdates[actor.id] = stages;
        }

        // Charging log
        const chargeMsg = chargeAction.parameters?.charge_message || 'is preparing an attack!';
        nextLogs.push(`💫 ${actorLogName} ${chargeMsg}`);
        statusUpdates[actor.id] = actor.status_conditions;
        skipResolutions = true;
      }
    }
  }

  // 2. Self-Destruct Move Logic
  if (!skipResolutions && selfDestructAction) {
    actor.current_hp = 0;
    hpUpdates[actor.id] = 0;
    nextLogs.push(`💀 ${actorLogName} fainted from self-destructing!`);
    addPendingFaint(actor.id, actorLogName, actor.side, actor.owner_id);
  }

  // 3. Recoil Moves (Mind Blown, Steel Beam)
  if (!skipResolutions && halfHpRecoilAction) {
    const recoilDmg = Math.floor(actor.max_hp / 2);
    actor.current_hp = Math.max(0, actor.current_hp - recoilDmg);
    hpUpdates[actor.id] = actor.current_hp;
    nextLogs.push(`💥 ${actorLogName} took recoil! (-${recoilDmg} HP)`);
    if (actor.current_hp === 0) {
      nextLogs.push(`💀 ${actorLogName} fainted!`);
      addPendingFaint(actor.id, actorLogName, actor.side, actor.owner_id);
    }
  }

  // 4. Substitute Setup Moves
  if (!skipResolutions && substituteAction) {
    const hpCostPercent = substituteAction.parameters?.hp_cost_percent ?? 25;
    const subCost = Math.floor(actor.max_hp * (hpCostPercent / 100));
    if (actor.current_hp > subCost) {
      actor.current_hp -= subCost;
      hpUpdates[actor.id] = actor.current_hp;
      actor.substitute_hp = subCost;
      actor.status_conditions = actor.status_conditions || [];
      actor.status_conditions = actor.status_conditions.filter((s: any) => s.type.toLowerCase() !== 'substitute');
      actor.status_conditions.push({ type: 'Substitute', turns_active: 0, is_volatile: true });
      statusUpdates[actor.id] = actor.status_conditions;

      if (pivotAction && pivotAction.parameters?.pivot_type === 'shed-tail') {
        nextLogs.push(`🛡️ ${actorLogName} created a Substitute via Shed Tail! (-${subCost} HP)`);
        addPendingPivot(actor.id, actorLogName, actor.side, actor.owner_id, 'shed-tail', { ...actor.stat_stages }, subCost);
        skipResolutions = true; // Switch out happens immediately, skipping target hits.
      } else {
        nextLogs.push(`🛡️ ${actorLogName} set up a Substitute! (-${subCost} HP)`);
      }
    } else {
      nextLogs.push(`❌ But ${actorLogName} did not have enough HP to set up a Substitute!`);
      skipResolutions = true;
    }
  }

  const hitIndexMap: Record<string, number> = {};
  const actorPreviousHp = actor.current_hp;

  const targetInitialHp: Record<string, number> = {};
  for (const combatant of activeStates) {
    targetInitialHp[combatant.id] = combatant.current_hp;
  }

  if (!skipResolutions) {
    for (const res of preview.targetResolutions) {
      let resolvedTargetId = res.targetId;
      while (redirectMap[resolvedTargetId]) {
        resolvedTargetId = redirectMap[resolvedTargetId];
      }
      res.targetId = resolvedTargetId;

      let target = findActive(res.targetId);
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
          const moveType = getModifiedMoveType(actor, moveData.type || 'Normal', engineContext).toLowerCase();
          
          const customTypes = session?.customTypes || session?.custom_types || {};
          let typeMult = getTypeMultiplier(moveType, target.types || [], customTypes);
          if (moveType === 'ground' && typeMult === 0) {
            const isFloating = isCombatantLevitating(target, engineContext);
            if (!isFloating) {
              const nonFlyingTypes = (target.types || []).filter((t: string) => t.toLowerCase() !== 'flying');
              typeMult = getTypeMultiplier(moveType, nonFlyingTypes.length > 0 ? nonFlyingTypes : ['normal'], customTypes);
            }
          }
          res.multiplier = typeMult;
          res.expectedDamage = calculateBaseRawDamage(actor, target, moveData, res.multiplier, 1, session.field_effects?.weather || 'Clear', false, engineContext);
        } else {
          const targetLogName = target.name || target.species_id;
          nextLogs.push(`❌ ${targetLogName} was already fainted! ${actorLogName}'s move failed.`);
        }
      }
      if (!target || target.current_hp === 0) continue;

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
        continue;
      }

      // Priority immunity block check
      if (isTargetImmuneToPriority(actor, target, moveData, engineContext)) {
        const abName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Queenly Majesty');
        const msg = resolveCustomAbilityLog(target, 'priority_block', "[name] is immune to priority moves via [ability]!", {
          '[name]': targetLogName,
          '[ability]': abName
        });
        nextLogs.push(msg);
        continue;
      }

      // Powder move block check
      const hasPowderFlag = moveData.flags?.includes('powder') || 
                            ['sleep-powder', 'poison-powder', 'stun-spore', 'spore', 'rage-powder', 'cotton-spore', 'powder'].includes(moveName.toLowerCase().replace(/[\s_]+/g, '-'));
      if (hasPowderFlag) {
        const isTargetGrass = target.types?.some((t: string) => t.toLowerCase() === 'grass');
        const hasPowderImmunity = isTargetGrass || 
                                  checkDynamicProperty(target, engineContext, 'powder_immunity');
        if (hasPowderImmunity) {
          const abName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Powder Immunity');
          const msg = resolveCustomAbilityLog(target, 'powder_block', "[name] is immune to powder moves via its [ability]!", {
            '[name]': targetLogName,
            '[ability]': abName
          });
          nextLogs.push(msg);
          continue;
        }
      }

      // Sound move block check
      const hasSoundFlag = moveData.flags?.includes('sound') ||
                           ['boomburst', 'bug-buzz', 'clanging-scales', 'clangorous-soul', 'disarming-voice', 'echoed-voice', 'growl', 'hyper-voice', 'metal-sound', 'noble-roar', 'overdrive', 'parting-shot', 'perish-song', 'relic-song', 'roar', 'round', 'screech', 'sing', 'snarl', 'snore', 'sparkling-aria', 'uproar'].includes(moveName.toLowerCase().replace(/[\s_]+/g, '-'));
      if (hasSoundFlag) {
        if (checkDynamicProperty(target, engineContext, 'soundproof_immunity')) {
          const abName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Soundproof');
          const msg = resolveCustomAbilityLog(target, 'sound_block', "[name] is immune to sound moves via its [ability]!", {
            '[name]': targetLogName,
            '[ability]': abName
          });
          nextLogs.push(msg);
          continue;
        }
      }

      // Bullet/Ball/Bomb move block check
      const moveNameLower = moveName.toLowerCase().replace(/[\s_]+/g, '-');
      const moveFlags = moveData.flags || [];
      
      const isBullet = moveFlags.includes('bullet') || moveNameLower.startsWith('bullet-') || 
                       ['bullet-seed', 'octazooka', 'rock-wrecker', 'searing-shot', 'zap-cannon', 'barrage', 'beak-blast', 'pollen-puff'].includes(moveNameLower);
      const isBall = moveNameLower.includes('ball') || moveNameLower.includes('sphere') || 
                     ['aura-sphere', 'focus-blast'].includes(moveNameLower);
      const isBomb = moveNameLower.includes('bomb');

      let isBulletproofBlocked = false;
      let blockReason = '';

      if (isBullet && (
        checkDynamicProperty(target, engineContext, 'bulletproof_immunity') || 
        checkDynamicProperty(target, engineContext, 'bullet_move_immunity')
      )) {
        isBulletproofBlocked = true;
        blockReason = 'bullet';
      } else if (isBall && (
        checkDynamicProperty(target, engineContext, 'bulletproof_immunity') || 
        checkDynamicProperty(target, engineContext, 'ball_move_immunity')
      )) {
        isBulletproofBlocked = true;
        blockReason = 'ball';
      } else if (isBomb && (
        checkDynamicProperty(target, engineContext, 'bulletproof_immunity') || 
        checkDynamicProperty(target, engineContext, 'bomb_move_immunity')
      )) {
        isBulletproofBlocked = true;
        blockReason = 'bomb';
      }

      if (isBulletproofBlocked) {
        const abName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Bulletproof');
        const msg = resolveCustomAbilityLog(target, 'bulletproof_block', `[name] is immune to ${blockReason} moves via its [ability]!`, {
          '[name]': targetLogName,
          '[ability]': abName
        });
        nextLogs.push(msg);
        continue;
      }

      let isCrit = !!(res.resolutionText && res.resolutionText.includes('Critical'));
      if (isCrit && isCombatantImmuneToCrits(target, engineContext)) {
        isCrit = false;
        if (res.resolutionText) {
          res.resolutionText = res.resolutionText.replace('✨ Critical Hit!', '').replace('Critical', '').trim();
        }
      }

      const hasNoGuard = checkDynamicProperty(actor, engineContext, 'no_guard_active') || 
                         checkDynamicProperty(target, engineContext, 'no_guard_active');

      if (hitIndexMap[target.id] === undefined) {
        hitIndexMap[target.id] = 0;
      } else {
        hitIndexMap[target.id]++;
      }
      const index = hitIndexMap[target.id];

      const hitKey = `willHit_${actor.id}_with_${moveName.replace(/ /g, '_')}_on_${target.id}_hit_${index}`;
      const isHit = hasNoGuard ? true : (dmOverrides[hitKey] ?? (isSingleStep ? true : (dmOverrides[`willHit_${actor.id}_with_${moveName.replace(/ /g, '_')}_on_${target.id}`] ?? true)));

      if (!isHit) {
        nextLogs.push(`❌ The attack missed ${targetLogName}!`);
        continue;
      }

      // Check for semi-invulnerability (Fly/Dig/Bounce/Dive charging)
      const invulInfo = isCombatantSemiInvulnerable(target, moveData, engineContext);
      if (invulInfo.isInvulnerable && !invulInfo.bypasses && !hasNoGuard) {
        nextLogs.push(`❌ ${targetLogName} is invulnerable!`);
        continue;
      }

      // Move-Ability Failure Safeguards for Battle Bond
      const actorAb = (actor.ability_id || '').toLowerCase().trim();
      const targetAb = (target.ability_id || '').toLowerCase().trim();
      const mNameClean = moveName.toLowerCase().replace(/[\s_-]+/g, '-');
      const isTargetBattleBond = targetAb === 'battle-bond';
      const isActorBattleBond = actorAb === 'battle-bond';

      if (isTargetBattleBond && ['gastro-acid', 'worry-seed', 'simple-beam'].includes(mNameClean)) {
        nextLogs.push(`❌ The move ${moveName} failed against ${targetLogName}'s Battle Bond!`);
        continue;
      }

      if ((isTargetBattleBond || isActorBattleBond) && ['role-play', 'skill-swap', 'entrainment', 'doodle'].includes(mNameClean)) {
        nextLogs.push(`❌ The move ${moveName} failed due to Battle Bond!`);
        continue;
      }

      // Check for target protective conditions
      const isProtected = target.status_conditions?.some((s: any) => s.type.toLowerCase().includes('protected'));
      const moveBypassesProtect = getMoveAction(moveName, 'bypass_protection') !== null;
      if (isProtected && !moveBypassesProtect) {
        nextLogs.push(`🛡️ ${targetLogName} protected itself!`);
        // Apply protective contact punishment to actor
        const userProtect = target.status_conditions?.find((s: any) => s.type.toLowerCase().includes('protected'));
        if (userProtect && (moveData.category || 'physical').toLowerCase() === 'physical') {
          const type = userProtect.type.toLowerCase();
          if (type.includes('spiky-shield') || type.includes('spiky shield')) {
            const spikeDmg = Math.max(1, Math.floor(actor.max_hp / 8));
            actor.current_hp = Math.max(0, actor.current_hp - spikeDmg);
            hpUpdates[actor.id] = actor.current_hp;
            nextLogs.push(`💥 ${actorLogName} was hurt by Spiky Shield! (-${spikeDmg} HP)`);
            if (actor.current_hp === 0) {
              nextLogs.push(`💀 ${actorLogName} fainted!`);
              addPendingFaint(actor.id, actorLogName, actor.side, actor.owner_id);
            }
          } else if (type.includes('baneful-bunker') || type.includes('baneful bunker')) {
            const isImmune = isImmuneToStatus(actor, 'Poisoned', engineContext);
            if (!isImmune) {
              actor.status_conditions = actor.status_conditions || [];
              if (!actor.status_conditions.some((s: any) => s.type.toLowerCase() === 'poisoned')) {
                actor.status_conditions.push({ type: 'Poisoned', turns_active: 0 });
                statusUpdates[actor.id] = actor.status_conditions;
                nextLogs.push(`🤮 ${actorLogName} was poisoned by Baneful Bunker!`);
              }
            }
          } else if (type.includes('kings-shield') || type.includes('king\'s shield') || type.includes('king-s-shield')) {
            const stages = { ...(actor.stat_stages || {}) };
            stages.attack = Math.max(-6, (stages.attack || 0) - 1);
            actor.stat_stages = stages;
            statStageUpdates[actor.id] = stages;
            nextLogs.push(`📉 ${actorLogName}'s Attack fell from King's Shield!`);
          } else if (type.includes('silk-trap') || type.includes('silk trap')) {
            const stages = { ...(actor.stat_stages || {}) };
            stages.speed = Math.max(-6, (stages.speed || 0) - 1);
            actor.stat_stages = stages;
            statStageUpdates[actor.id] = stages;
            nextLogs.push(`📉 ${actorLogName}'s Speed fell from Silk Trap!`);
          } else if (type.includes('obstruct')) {
            const stages = { ...(actor.stat_stages || {}) };
            stages.defense = Math.max(-6, (stages.defense || 0) - 2);
            actor.stat_stages = stages;
            statStageUpdates[actor.id] = stages;
            nextLogs.push(`📉 ${actorLogName}'s Defense fell harshly from Obstruct!`);
          }
        }
        continue;
      }

      const attackerBypasses = doesAttackerBypassAbilities(actor, engineContext);

      // Status move immunity (e.g. Good as Gold)
      const isStatusMove = (moveData.category || 'physical').toLowerCase() === 'status';
      if (isStatusMove && actor.id !== target.id && !attackerBypasses) {
        const hasStatusMoveImmunity = checkDynamicProperty(target, engineContext, 'status_move_immunity') ||
          checkDynamicProperty(target, engineContext, 'good_as_gold_active');
        if (hasStatusMoveImmunity) {
          const targetAbName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Good as Gold');
          nextLogs.push(`🛡️ ${targetLogName}'s ${targetAbName} blocked the status move!`);
          continue;
        }
      }

      // OHKO Boss block
      const isTargetBoss = isRaidBoss(target, engineContext);
      const isOHKOMove = getMoveAction(moveName, 'ohko_move') !== null;
      if (isOHKOMove && isTargetBoss) {
        nextLogs.push(`❌ The move failed against the Raid Boss!`);
        continue;
      }

      const moveType = getModifiedMoveType(actor, moveData.type || 'Normal', engineContext).toLowerCase();

      let wasAbsorbed = false;
      if (!attackerBypasses) {
        const customTypes = session?.customTypes || session?.custom_types || {};
        let typeMult = getTypeMultiplier(moveType, target.types || [], customTypes);
        if (moveType === 'ground' && typeMult === 0) {
          const isFloating = isCombatantLevitating(target, engineContext);
          if (!isFloating) {
            const nonFlyingTypes = (target.types || []).filter((t: string) => t.toLowerCase() !== 'flying');
            typeMult = getTypeMultiplier(moveType, nonFlyingTypes.length > 0 ? nonFlyingTypes : ['normal'], customTypes);
          }
        }
        const interception = evaluateTypeInterception(target, moveType, moveData.category || 'physical', typeMult, engineContext);
        if (interception.wasAbsorbed) {
          wasAbsorbed = true;
          const targetAbName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Ability');
          if (interception.healPercent) {
            const heal = Math.floor(target.max_hp * interception.healPercent);
            target.current_hp = Math.min(target.max_hp, target.current_hp + heal);
            hpUpdates[target.id] = target.current_hp;
            nextLogs.push(`🛡️ ${targetLogName}'s ${targetAbName} absorbed the move!`);
            nextLogs.push(`💚 ${targetLogName} restored ${heal} HP!`);
          } else if (interception.activateFlag) {
            target[interception.activateFlag] = true;
            nextLogs.push(`🛡️ ${targetLogName}'s ${targetAbName} absorbed the move and powered up its Fire moves!`);
          } else {
            nextLogs.push(`🛡️ ${targetLogName}'s ${targetAbName} blocked the attack!`);
          }
        }
      }

      if (wasAbsorbed) continue;

      const previousHp = target.current_hp;
      const expectedDamageKey = `expectedDamage_${actor.id}_${moveName.replace(/ /g, '_')}_${target.id}`;
      let dmg = dmOverrides[expectedDamageKey] ?? res.expectedDamage;
      const hasSturdy = hasSturdySurvival(target, engineContext) && !attackerBypasses;

      // Eiscue Ice Face (de-hardcoded)
      if (checkDynamicProperty(target, engineContext, 'ice_face_active') && !target.species_id.endsWith('-noice') && (moveData.category || 'physical').toLowerCase() === 'physical' && !attackerBypasses) {
        dmg = 0;
        target.species_id = `${target.species_id}-noice`;
        if (target.original_stats === undefined) {
          target.original_stats = { ...target.base_stats };
        }
        if (target.stats && target.original_stats_calculated === undefined) {
          target.original_stats_calculated = { ...target.stats };
        }
        target.base_stats = {
          ...target.base_stats,
          speed: 130,
          defense: 70,
          'special-defense': 50,
          'special_defense': 50
        };
        if (target.stats) {
          target.stats = {
            ...target.stats,
            speed: 130,
            defense: 70,
            'special-defense': 50,
            'special_defense': 50
          };
        }
        const targetAbName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Ice Face');
        nextLogs.push(`❄️ ${targetLogName}'s ${targetAbName} took the hit and broke! (Noice Forme)`);
      }

      // Generic Damage Shield (e.g. Disguise)
      let shieldBlocked = false;
      const shieldActions = getPassiveActionParameters(target, engineContext, 'damage_shield');
      for (const act of shieldActions) {
        const stateField = act.parameters?.state_field || 'disguise_busted';
        const isBusted = !!target[stateField];
        if (!isBusted && !attackerBypasses) {
          const blockedCats = (act.parameters?.blocked_categories || 'physical,special').toLowerCase().split(',').map(c => c.trim());
          const moveCat = (moveData.category || 'physical').toLowerCase();
          if (blockedCats.includes(moveCat)) {
            dmg = 0;
            target[stateField] = true;
            shieldBlocked = true;

            const recoilPercent = parseFloat(act.parameters?.recoil_percent || '12.5');
            const shieldDmg = Math.max(1, Math.floor(target.max_hp * recoilPercent / 100));
            target.current_hp = Math.max(0, target.current_hp - shieldDmg);
            hpUpdates[target.id] = target.current_hp;

            const targetAbName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Disguise');
            nextLogs.push(`🎭 ${targetLogName}'s ${targetAbName} took the hit and broke!`);
            nextLogs.push(`💥 ${targetLogName} lost ${shieldDmg} HP!`);

            // Mimikyu-specific form shifting
            if (target.species_id.toLowerCase() === 'mimikyu') {
              target.species_id = 'mimikyu-busted';
            } else if (target.species_id.toLowerCase() === 'mimikyu-totem') {
              target.species_id = 'mimikyu-totem-busted';
            }
            break;
          }
        }
      }

      if (!shieldBlocked && checkDynamicProperty(target, engineContext, 'disguise_active') && !target.disguise_busted && !attackerBypasses) {
        dmg = 0;
        target.disguise_busted = true;
        
        // Take 1/8 max HP damage
        const disguiseSelfDamage = Math.max(1, Math.floor((target.max_hp || 100) / 8));
        target.current_hp = Math.max(0, target.current_hp - disguiseSelfDamage);
        hpUpdates[target.id] = target.current_hp;
        
        const targetAbName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Disguise');
        nextLogs.push(`🎭 ${targetLogName}'s ${targetAbName} took the hit and broke!`);
        nextLogs.push(`💥 ${targetLogName} lost ${disguiseSelfDamage} HP!`);
        
        if (target.species_id.toLowerCase() === 'mimikyu') {
          target.species_id = 'mimikyu-busted';
        } else if (target.species_id.toLowerCase() === 'mimikyu-totem') {
          target.species_id = 'mimikyu-totem-busted';
        }
      }

      if (res.resolutionText === '🛡️ Sturdy!' || (hasSturdy && dmg >= target.current_hp)) {
        if (res.resolutionText !== '🛡️ Sturdy!') {
          dmg = target.current_hp - 1;
        }
        
        let survivedViaItem = false;
        let targetItemName = '';
        if (target.held_item_id && !target.held_item_consumed) {
          const mockCombatantWithOnlyItem = {
            ...target,
            ability_id: 'none',
            ability: null,
            custom_ability: null
          };
          if (hasSturdySurvival(mockCombatantWithOnlyItem, engineContext)) {
            survivedViaItem = true;
            targetItemName = target.held_item_id.replace(/-/g, ' ');
          }
        }

        if (survivedViaItem) {
          target.held_item_id = null;
          target.held_item_consumed = true;
          const cleanItemName = target.held_item?.name || formatAbilityName(targetItemName);
          nextLogs.push(`🛡️ ${targetLogName} hung on using its ${cleanItemName}!`);
        } else {
          const targetAbName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Sturdy');
          nextLogs.push(`🛡️ ${targetLogName} hung on with ${targetAbName}!`);
        }
      }

      // Substitute Redirection Check
      if (target.substitute_hp !== undefined && target.substitute_hp > 0) {
        const subDmg = Math.min(target.substitute_hp, dmg);
        target.substitute_hp = Math.max(0, target.substitute_hp - subDmg);
        nextLogs.push(`🛡️ The Substitute took the hit! (-${subDmg} HP)`);
        if (target.substitute_hp === 0) {
          target.status_conditions = target.status_conditions?.filter((s: any) => s.type.toLowerCase() !== 'substitute') || [];
          statusUpdates[target.id] = target.status_conditions;
          nextLogs.push(`💥 ${targetLogName}'s Substitute faded!`);
        }
        dmg = 0; // Target itself takes no damage
      } else {
        target.current_hp = Math.max(0, target.current_hp - dmg);
        hpUpdates[target.id] = target.current_hp;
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
          attacker: target,
          target: actor,
          defender: target,
          move: moveData,
          damage_taken: dmg,
          typeMultiplier: res.multiplier,
          isCritical: isCrit,
          dmOverrides,
          actionDetails: {
            moveCategory: moveData.category || 'Any',
            damageTaken: dmg,
            moveName: moveName,
            move: moveData,
            isCritical: isCrit
          }
        });
        for (const r of resultsOnDamage) {
          applyInterpreterResult(r, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
        }

        // Electromorphosis check
        if (checkDynamicProperty(target, engineContext, 'electromorphosis_active') && !attackerBypasses) {
          target.status_conditions = target.status_conditions || [];
          if (!target.status_conditions.some((s: any) => s.type.toLowerCase() === 'charged')) {
            target.status_conditions.push({ type: 'Charged', turns_active: 0, is_volatile: true });
            statusUpdates[target.id] = target.status_conditions;
            const targetAbName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Electromorphosis');
            nextLogs.push(`⚡ ${targetLogName}'s ${targetAbName} made it Charged!`);
          }
        }
      }

      // Perish Body check on contact
      if (dmg > 0 && !attackerBypasses) {
        const isPhysical = (moveData.category || 'physical').toLowerCase() === 'physical';
        const hasPerishBody = checkDynamicProperty(target, engineContext, 'perish_body_contact_trigger');
        if (isPhysical && hasPerishBody) {
          const targetPerish = target.status_conditions?.some((s: any) => s.type.toLowerCase().includes('perish'));
          const actorPerish = actor.status_conditions?.some((s: any) => s.type.toLowerCase().includes('perish'));
          if (!targetPerish && !actorPerish) {
            target.status_conditions = target.status_conditions || [];
            target.status_conditions.push({ type: 'Perish Song', perish_count: 3, is_volatile: true });
            statusUpdates[target.id] = target.status_conditions;
            
            actor.status_conditions = actor.status_conditions || [];
            actor.status_conditions.push({ type: 'Perish Song', perish_count: 3, is_volatile: true });
            statusUpdates[actor.id] = actor.status_conditions;
            
            const targetAbName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Perish Body');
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
        checkAndTriggerHPMilestones(target, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs, previousHp, true, pendingPivots, false, moveWithTriggers);
      }

      // Cramorant Gulp Missile spit back (de-hardcoded)
      if (dmg > 0 && checkDynamicProperty(target, engineContext, 'gulp_missile_active') && (target.species_id.endsWith('-gulping') || target.species_id.endsWith('-gorging')) && !attackerBypasses) {
        const spitDmg = Math.max(1, Math.floor(actor.max_hp * 0.25));
        actor.current_hp = Math.max(0, actor.current_hp - spitDmg);
        hpUpdates[actor.id] = actor.current_hp;
        
        const targetBaseSpecies = target.species_id.replace(/-gulping|-gorging/, '');
        const displayName = formatAbilityName(targetBaseSpecies);
        if (target.species_id.endsWith('-gulping')) {
          nextLogs.push(`💥 ${displayName} spit its Gulp Missile! Deals flat ${spitDmg} recoil damage.`);
          const statRes = RuleInterpreter.evaluate('on_stat_drop', [
            {
              event: { id: 'on_stat_drop', parameters: {} },
              conditions: [],
              actions: [
                {
                  id: 'modify_stat',
                  parameters: {
                    target: 'target',
                    stat: 'Defense',
                    stages: -1,
                    source: 'gulp-missile'
                  }
                }
              ]
            }
          ], {
            attacker: target,
            target: actor,
            activeCombatants: activeStates,
            session
          });
          applyInterpreterResult(statRes, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
        } else {
          nextLogs.push(`💥 ${displayName} spit its Gorging Missile! Deals flat ${spitDmg} recoil damage.`);
          const statusRes = RuleInterpreter.evaluate('on_stat_drop', [
            {
              event: { id: 'on_stat_drop', parameters: {} },
              conditions: [],
              actions: [
                {
                  id: 'apply_status',
                  parameters: {
                    target: 'target',
                    status_name: 'Paralyzed',
                    chance: 100
                  }
                }
              ]
            }
          ], {
            attacker: target,
            target: actor,
            activeCombatants: activeStates,
            session
          });
          applyInterpreterResult(statusRes, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
        }
        
        if (actor.current_hp === 0) {
          nextLogs.push(`💀 ${actorLogName} fainted from Gulp Missile spit-back!`);
          addPendingFaint(actor.id, actorLogName, actor.side, actor.owner_id);
        }

        target.species_id = target.species_id.replace(/-gulping|-gorging/, '');
      }

      // Color Change
      if (dmg > 0 && target.current_hp > 0 && hasColorChange(target, engineContext) && !attackerBypasses) {
        const moveType = getModifiedMoveType(actor, moveData.type || 'Normal', engineContext);
        const alreadyType = target.types?.length === 1 && target.types[0].toLowerCase() === moveType.toLowerCase();
        if (!alreadyType) {
          target.types = [moveType];
          const targetAbName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Color Change');
          nextLogs.push(`🌈 ${targetLogName}'s ${targetAbName} changed its type to ${moveType}!`);
        }
      }

      // Contact Recoil (Rough Skin)
      if (dmg > 0 && target.current_hp > 0 && !attackerBypasses) {
        const isPhysical = (moveData.category || 'physical').toLowerCase() === 'physical';
        const recoilPercent = getContactRecoilPercent(target, engineContext);
        if (isPhysical && recoilPercent > 0) {
          const recoil = Math.max(1, Math.floor(actor.max_hp * recoilPercent));
          actor.current_hp = Math.max(0, actor.current_hp - recoil);
          hpUpdates[actor.id] = actor.current_hp;
          const targetAbName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Rough Skin');
          nextLogs.push(`💥 ${actorLogName} took ${targetAbName} recoil! (-${recoil} HP)`);
          if (actor.current_hp === 0) {
            nextLogs.push(`💀 ${actorLogName} fainted!`);
            addPendingFaint(actor.id, actorLogName, actor.side, actor.owner_id);
          }
        }
      }

      // Apply complex move hit effects (phazing, pivoting, hazards, stat swaps, recharge)
      const rechargeAction = getMoveAction(moveName, 'recharge_move');
      if (rechargeAction) {
        actor.status_conditions = actor.status_conditions || [];
        if (!actor.status_conditions.some((s: any) => s.type.toLowerCase() === 'must_recharge')) {
          actor.status_conditions.push({ type: 'must_recharge', turns_active: 0, is_volatile: true });
          statusUpdates[actor.id] = actor.status_conditions;
        }
      }

      // Scatter entry hazards
      const hazardAction = getMoveAction(moveName, 'scatter_hazard_move');
      if (hazardAction) {
        const hazard = hazardAction.parameters?.hazard || 'Spikes';
        const hazardsKey = target.side === 'player' ? 'playerHazards' : 'opponentHazards';
        session.field_effects = session.field_effects || {};
        session.field_effects[hazardsKey] = session.field_effects[hazardsKey] || {};
        session.field_effects[hazardsKey][hazard] = true;
        nextLogs.push(`💥 ${hazard} were scattered on the ${target.side}'s side!`);
      }

      // Phazing (Forced Switch)
      const phazeAction = getMoveAction(moveName, 'phaze_move');
      if (phazeAction) {
        const isAnchored = checkDynamicProperty(target, engineContext, 'suction_cups_anchored') ||
                           checkDynamicProperty(target, engineContext, 'block_forced_switch') ||
                           ['guard-dog', 'suction-cups'].includes((target.ability_id || '').toLowerCase());
        if (isAnchored) {
          const abName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Suction Cups');
          const msg = resolveCustomAbilityLog(target, 'suction_cups_block', "But [name] is anchored by its [ability] and cannot be dragged out!", {
            '[name]': targetLogName,
            '[ability]': abName
          });
          nextLogs.push(msg);
        } else {
          const benchedAllies = combatantsAll.filter(c => 
            c.side === target.side && c.id !== target.id && c.current_hp > 0 && !nextActiveIds.includes(c.id)
          );
          if (benchedAllies.length > 0) {
            const randomAlly = benchedAllies[Math.floor(Math.random() * benchedAllies.length)];
            
            const targetIdIndex = nextActiveIds.indexOf(target.id);
            if (targetIdIndex > -1) {
              nextActiveIds.splice(targetIdIndex, 1);
            }
            if (!nextActiveIds.includes(randomAlly.id)) {
              nextActiveIds.push(randomAlly.id);
            }
            
            const targetIdx = activeStates.findIndex((c: any) => c.id === target.id);
            if (targetIdx > -1) {
              activeStates.splice(targetIdx, 1);
            }
            
            const newCloned = JSON.parse(JSON.stringify(randomAlly));
            newCloned.side = target.side;
            activeStates.push(newCloned);
            
            revertCombatantState(target);
            target.stat_stages = { hp: 0, attack: 0, defense: 0, "special-attack": 0, "special-defense": 0, speed: 0, accuracy: 0, evasion: 0 };
            target.status_conditions = (target.status_conditions || []).filter((s: any) => !s.is_volatile);
            
            handleEntryFieldResolution(newCloned, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
            nextLogs.push(`🌪️ ${targetLogName} was dragged out! ${randomAlly.name || randomAlly.species_id} was forced onto the field!`);
            skipResolutions = true; // phazing finishes the move resolutions loop immediately
          } else {
            nextLogs.push(`❌ But there was no teammate to drag out!`);
          }
        }
      }

      // Pivot Moves (U-turn, Volt Switch, Flip Turn, Parting Shot, Teleport)
      const pivotAction = getMoveAction(moveName, 'pivot_move');
      if (pivotAction) {
        const pType = pivotAction.parameters?.pivot_type || 'standard';
        addPendingPivot(actor.id, actorLogName, actor.side, actor.owner_id, pType, { ...actor.stat_stages }, actor.substitute_hp);
        if (pType === 'baton-pass') {
          nextLogs.push(`🏃 ${actorLogName} prepared to Baton Pass its stats!`);
        } else if (pType === 'shed-tail') {
          nextLogs.push(`🏃 ${actorLogName} prepared to switch out via Shed Tail!`);
        } else {
          nextLogs.push(`🏃 ${actorLogName} prepared to pivot out!`);
        }
      }

      // Stat & Modifier Swaps
      const swapAction = getMoveAction(moveName, 'swap_stats_move');
      if (swapAction) {
        const swapType = swapAction.parameters?.swap_type;
        if (swapType === 'attack_defense') {
          if (actor.stats) {
            const tmp = actor.stats.attack;
            actor.stats.attack = actor.stats.defense;
            actor.stats.defense = tmp;
            nextLogs.push(`🔄 ${actorLogName} swapped its own Attack and Defense!`);
          }
        } else if (swapType === 'power_shift') {
          if (actor.stats) {
            const tmpAtk = actor.stats.attack;
            actor.stats.attack = actor.stats.defense;
            actor.stats.defense = tmpAtk;
            const tmpSpAtk = actor.stats.special_attack;
            actor.stats.special_attack = actor.stats.special_defense;
            actor.stats.special_defense = tmpSpAtk;
            nextLogs.push(`🔄 ${actorLogName} shifted its own stats!`);
          }
        } else if (swapType === 'speed') {
          if (actor.stats && target.stats) {
            const tmp = actor.stats.speed;
            actor.stats.speed = target.stats.speed;
            target.stats.speed = tmp;
            nextLogs.push(`🔄 ${actorLogName} swapped raw Speed stats with ${targetLogName}!`);
          }
        } else if (swapType === 'attack_special_attack_stages') {
          const userStages = { ...(actor.stat_stages || {}) };
          const targetStages = { ...(target.stat_stages || {}) };
          const tmpAtk = userStages.attack || 0;
          const tmpSpAtk = getSpAtk(userStages);
          
          userStages.attack = targetStages.attack || 0;
          setSpAtk(userStages, getSpAtk(targetStages));
          targetStages.attack = tmpAtk;
          setSpAtk(targetStages, tmpSpAtk);
          
          actor.stat_stages = userStages;
          target.stat_stages = targetStages;
          statStageUpdates[actor.id] = userStages;
          statStageUpdates[target.id] = targetStages;
          nextLogs.push(`🔄 ${actorLogName} swapped Attack and Sp. Atk stages with ${targetLogName}!`);
        } else if (swapType === 'defense_special_defense_stages') {
          const userStages = { ...(actor.stat_stages || {}) };
          const targetStages = { ...(target.stat_stages || {}) };
          const tmpDef = userStages.defense || 0;
          const tmpSpDef = getSpDef(userStages);
          
          userStages.defense = targetStages.defense || 0;
          setSpDef(userStages, getSpDef(targetStages));
          targetStages.defense = tmpDef;
          setSpDef(targetStages, tmpSpDef);
          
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

      let damageLog = `💥 ${targetLogName} took ${dmg} damage.`;
      if (res.resolutionText && res.resolutionText.includes('Critical')) {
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

       const targetHpBeforeHitRules = target.current_hp;
      const results = broadcastBattleEvent(mockEngine, 'on_attack_hit', {
        attacker: actor,
        target: target,
        defender: target,
        move: moveWithTriggers,
        damage_dealt: dmg,
        damage_taken: dmg,
        isCritical: isCrit,
        dmOverrides,
        actionDetails: {
          moveCategory: moveData.category || 'Any',
          damageDealt: dmg,
          moveName: moveName,
          move: moveWithTriggers,
          isCritical: isCrit
        }
      });
      for (const res of results) {
        applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
      }

      checkAndTriggerHPMilestones(target, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs, targetHpBeforeHitRules, true, pendingPivots, false, moveWithTriggers);
      checkAndTriggerHPMilestones(actor, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs, actorPreviousHp, false, pendingPivots, false, moveWithTriggers);

      checkAndTriggerStatDropMilestones(target, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
      checkAndTriggerStatDropMilestones(actor, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs);

      // Parental Bond secondary hit
      const parentalBondActs = getPassiveActionParameters(actor, engineContext, 'multi_hit_parental_bond');
      const isParentalBond = parentalBondActs.length > 0;
      const isDamaging = (moveData.category || 'physical').toLowerCase() !== 'status';
      const isMultiHitMove = moveData.rules?.some((r: any) => r.actions?.some((a: any) => a.id === 'multi_hit_move')) ||
                             ['double-slap', 'comet-punch', 'rock-blast', 'icicle-spear', 'spike-cannon', 'bullet-seed', 'pin-missile', 'water-shuriken', 'fury-swipes', 'fury-attack', 'bonemerang', 'double-kick', 'gear-grind', 'dual-wingbeat', 'surging-strikes'].includes(moveName.toLowerCase().replace(/[\s_]+/g, '-'));
      const isTwoTurn = moveData.rules?.some((r: any) => r.actions?.some((a: any) => a.id === 'two_turn_move'));

      if (isParentalBond && isDamaging && !isMultiHitMove && !isTwoTurn && !actor.parental_bond_hitting && target.current_hp > 0) {
        actor.parental_bond_hitting = true;
        let secondHitMult = 0.25;
        const customMult = parseFloat(parentalBondActs[0].parameters?.second_hit_multiplier);
        if (!isNaN(customMult)) {
          secondHitMult = customMult;
        }
        const secondDmg = Math.floor(dmg * secondHitMult);
        if (secondDmg > 0) {
           const msg = resolveCustomAbilityLog(actor, 'parental_bond_hit', "Parental Bond secondary hit!", {
             '[name]': actorLogName
           });
           nextLogs.push(msg);
          const targetHpBeforeSecond = target.current_hp;
          if (target.substitute_hp !== undefined && target.substitute_hp > 0) {
            const subDmg = Math.min(target.substitute_hp, secondDmg);
            target.substitute_hp = Math.max(0, target.substitute_hp - subDmg);
            nextLogs.push(`🛡️ The Substitute took the hit! (-${subDmg} HP)`);
            if (target.substitute_hp === 0) {
              target.status_conditions = target.status_conditions?.filter((s: any) => s.type.toLowerCase() !== 'substitute') || [];
              statusUpdates[target.id] = target.status_conditions;
              nextLogs.push(`💥 ${targetLogName}'s Substitute faded!`);
            }
          } else {
            target.current_hp = Math.max(0, target.current_hp - secondDmg);
            hpUpdates[target.id] = target.current_hp;
          }

          const resultsOnDamageSecond = broadcastBattleEvent(mockEngine, 'on_damage_taken', {
            attacker: target,
            target: actor,
            defender: target,
            move: moveData,
            damage_taken: secondDmg,
            typeMultiplier: res.multiplier,
            isCritical: isCrit,
            dmOverrides,
            actionDetails: {
              moveCategory: moveData.category || 'Any',
              damageTaken: secondDmg,
              moveName: moveName,
              move: moveData,
              isCritical: isCrit
            }
          });
          for (const r of resultsOnDamageSecond) {
            applyInterpreterResult(r, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
          }

          checkAndTriggerHPMilestones(target, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs, targetHpBeforeSecond, true, pendingPivots, false, moveData);
        }
        delete actor.parental_bond_hitting;
      }

      if (target.current_hp === 0) {
        nextLogs.push(`💀 ${targetLogName} fainted!`);
        addPendingFaint(target.id, targetLogName, target.side, target.owner_id);

        // DESTINY BOND CHECK
        if (target.status_conditions?.some((s: any) => s.type === 'destiny_bond')) {
          if (actor.id !== target.id && actor.current_hp > 0) {
            actor.current_hp = 0;
            hpUpdates[actor.id] = 0;
            nextLogs.push(`👻 ${targetLogName} took ${actorLogName} down with it using Destiny Bond!`);
            addPendingFaint(actor.id, actorLogName, actor.side, actor.owner_id);
          }
        }

        handleFaintAbilities(actor, target, activeStates, statStageUpdates, nextLogs, previousHp, hpUpdates, moveWithTriggers, combatantsAll);
      }

      if (skipResolutions) break;
    }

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
            moveWithTriggers
          );
        }
      }
    }
  }

  // Consume Charged status on Electric move use
  if (actor.status_conditions && moveData.type?.toLowerCase() === 'electric') {
    const originalLength = actor.status_conditions.length;
    actor.status_conditions = actor.status_conditions.filter((s: any) => s.type.toLowerCase() !== 'charged');
    if (actor.status_conditions.length < originalLength) {
      statusUpdates[actor.id] = actor.status_conditions;
      nextLogs.push(`⚡ ${actorLogName} used its charge!`);
    }
  }

  // Dancer check (Copy Move By Flag)
  const dancers = activeStates.filter((c: any) => {
    if (c.id === actor.id || c.current_hp <= 0) return false;
    if (checkDynamicProperty(c, engineContext, 'dancer_active')) {
      const isDanceMove = moveName.toLowerCase().includes('dance') || (moveData.name || '').toLowerCase().includes('dance') || (moveData.flags && moveData.flags.includes('dance'));
      if (isDanceMove) return true;
    }
    const copyActions = getPassiveActionParameters(c, engineContext, 'copy_move_by_flag');
    return copyActions.some(act => {
      const flag = (act.parameters?.move_flag || '').toLowerCase().trim();
      return moveName.toLowerCase().includes(flag) || (moveData.name || '').toLowerCase().includes(flag) || (moveData.flags && moveData.flags.includes(flag));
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
      let dancerExpectedDamage = 0;
      
      if (dancerTarget && moveCategory !== 'status') {
        const customTypes = session?.customTypes || session?.custom_types || {};
        const dancerMoveType = getModifiedMoveType(dancer, moveData.type || 'Normal', engineContext).toLowerCase();
        dancerMultiplier = getTypeMultiplier(dancerMoveType, dancerTarget.types || [], customTypes);
        dancerExpectedDamage = calculateBaseRawDamage(dancer, dancerTarget, moveData, dancerMultiplier, 1, session.field_effects?.weather || 'Clear', false, engineContext);
      }
      
      const dancerPreview = {
        targetResolutions: [{
          targetId: dancerTargetId,
          targetName: dancerTarget ? (dancerTarget.name || dancerTarget.species_id) : '',
          expectedDamage: dancerExpectedDamage,
          multiplier: dancerMultiplier,
          resolutionText: ''
        }]
      };
      
      const dancerAbName = formatAbilityName(dancer.ability?.name || dancer.custom_ability?.name || dancer.ability_id || 'Dancer');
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
        isSingleStep,
        true // isDancerTriggered
      );
    }
  }
}
