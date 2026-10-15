import { calculateBaseRawDamage, calculateConfusionDamage, weatherBlocksMove } from './DamageCalculator';
import { getEffectiveSpeed, getInitiativeScore, getFractionalPriority } from './turnOrder';
import { moveSecondaryStatuses } from './ShowdownMoveRules';
import { toPsId, withShowdownData } from './psMoves';
import { bumpFieldCounters, recordTurnMove } from './turn/TurnShared';
import { mergeMoveRules, showdownMoveRules, withInflictedTurns } from './ShowdownMoveRules';
import { MoveMechanics } from './data/MoveMechanics';
import { StatusMechanics } from './data/statuses';
import { moveHasFlag, statusMatches, isMajorStatus, engineContextOf } from './rules/ruleHelpers';
import { statusTurnsKey } from './rules/actions/shared';
import { checkDynamicProperty, statusCountdownStep, getMovePassiveParams, getAbilityStatusOverrideKey, getModifiedMoveType } from './CombatantProperties';
import { followMeDrawer } from './immunity';
import { getModifiedMovePriority, getCritChance } from './priorityCrit';
import { typeMultiplierIgnoringImmunity } from './damageModifiers';
import { moveRollKey, secondaryRollKey, DAMAGE_ROLL_MIN, DAMAGE_ROLL_MAX } from './rolls';
import { getMultiHitRange, getTargetOptions, hitAllocationKey, parentalBondModifier, partyStrikers, rollHitTargets, type HitAllocation } from './battleSetup';

/** The status a move gives its user that draws the foes' moves (Follow Me / Rage Powder: a redirect_moves passive). */
function redirectStatusOf(move: any): string | undefined {
  const slug = String(move?.name || '').toLowerCase().trim().replace(/[\s_]+/g, '-').replace(/'/g, '');
  const rules = withInflictedTurns(move?.custom ? move.triggers || [] : mergeMoveRules(showdownMoveRules(move), MoveMechanics[slug] || []));
  for (const rule of rules) {
    for (const a of rule.actions || []) {
      const name = a.id === 'apply_status' && ['self', 'user'].includes(String(a.parameters?.target || '').toLowerCase()) ? String(a.parameters?.status_name || '') : '';
      const key = name && Object.keys(StatusMechanics).find(k => statusMatches(k, name));
      if (key && StatusMechanics[key].some(r => r.event?.id === 'passive' && r.actions?.some(x => x.id === 'redirect_moves'))) return name;
    }
  }
  return undefined;
}

interface SimulatedAction {
  pokemonId: string;
  type: 'FIGHT' | 'SWITCH' | 'ITEM' | 'RUN';
  moveName?: string;
  targetIds?: string[];
  /** Hits per target of a multi-hit move (Magic Missile rule); absent = all on targetIds[0] */
  hitAllocation?: HitAllocation;
  newPokemonId?: string;
  applyEffect?: boolean;
}

interface TargetResolution {
  targetId: string;
  targetName: string;
  /** Damage at the DM's damage roll, or at the top of the range (100) until it is answered */
  expectedDamage: number;
  /** Damage at the bottom of the range (85), or the answered damage */
  minDamage: number;
  multiplier: number;
  isStab: boolean;
  isCrit: boolean;
  resolutionText?: string;
}

interface PreviewAction {
  pokemonId: string;
  pokemonName: string;
  type: 'FIGHT' | 'SWITCH' | 'ITEM' | 'RUN';
  priority: number;
  /** Quick Claw / Quick Draw / Custap Berry moved it first in its bracket (PS fractional priority) */
  movesFirstBy?: string;
  consumesItem?: boolean;
  speed: number;
  actionDetails: SimulatedAction;
  targetResolutions: TargetResolution[];
  resolutionText?: string;
  /** A multi-hit move: its hit count, the split over targets, who it could hit, and the dmOverrides key to re-split */
  multiHit?: { hits: number; allocation: HitAllocation; candidates: { id: string; name: string }[]; key: string };
}

/** Statuses the DM has said a hit causes (secondary ailment, contact abilities), so the preview's later steps see them. */
function simulateHitStatuses(actor: any, target: any, move: any, moveName: string, dmOverrides: Record<string, any>) {
  const addStatus = (c: any, status: string) => {
    c.status_conditions = c.status_conditions || [];
    if (!c.status_conditions.some((s: any) => s.type.toLowerCase() === status.toLowerCase())) {
      c.status_conditions.push({ type: status, turns_active: 0 });
    }
  };
  for (const { status, index } of moveSecondaryStatuses(move)) {
    if (dmOverrides[secondaryRollKey(actor.id, move.name || moveName, target.id, index)] === true) addStatus(target, status);
  }

  const targetAbility = (target.ability_id || '').toLowerCase().replace(/[^a-z]/g, '');
  if (!moveHasFlag(move, 'contact') || !targetAbility) return;
  const contactStatuses: Record<string, string[]> = {
    static: ['Paralyzed'], flamebody: ['Burned'], poisonpoint: ['Poisoned'], cutecharm: ['Confused'],
    effectspore: ['Poisoned', 'Paralyzed', 'Asleep']
  };
  for (const status of contactStatuses[targetAbility] || []) {
    if (dmOverrides[getAbilityStatusOverrideKey(targetAbility, status, target.id, actor.id)] === true) addStatus(actor, status);
  }
}

/**
 * Previews a round for the DM: turn order, targets and damage estimates (a range over the damage roll).
 * It reads the DM's roll answers (same keys as the resolver) but never asks for rolls; resolveTurn does.
 */
export function calculateTurnPreview(
  combatants: any[],
  queuedActions: Record<string, SimulatedAction>,
  isTrickRoom: boolean = false,
  dmOverrides: Record<string, any> = {},
  sessionIn?: any,
  party?: any[]
): { previewActions: PreviewAction[]; turnOrder: any[] } {
  const previewActions: PreviewAction[] = [];
  // A copy of the session for the turn's own bookkeeping (the moves used so far, Echoed Voice's counter), so the
  // preview shows Fusion Bolt / Flare, Round and Echoed Voice boosts like the resolver (never the stored session)
  const session = { ...(sessionIn || {}), field_effects: { ...(sessionIn?.field_effects || {}), moves_this_turn: [],
    counters: JSON.parse(JSON.stringify(sessionIn?.field_effects?.counters || {})) } };

  // 1. Filter out combatants who actually have queued actions
  const actingCombatants = combatants.filter(c => queuedActions[c.id]);

  // 2. Sort the turn order based on action type priority and calculated speed
     const turnOrderData = actingCombatants.map(c => {
       let action = queuedActions[c.id];
       if (action && (action as any).actionDetails) {
         action = { ...action, ...(action as any).actionDetails };
       }
    
    let priority = 0;
    let fractional: ReturnType<typeof getFractionalPriority> = { value: 0 };
    const engineContext = engineContextOf(session, combatants);
    if (action.type === 'SWITCH' || action.type === 'ITEM' || action.type === 'RUN') {
      priority = 10;
    } else {
      const moveName = action.moveName || 'Tackle';
      const move = withShowdownData({ name: moveName, ...(c.moves_details?.[moveName] || {}) });
      fractional = getFractionalPriority(c, move, engineContext, dmOverrides);
      priority = getModifiedMovePriority(c, move, engineContext) + fractional.value;
    }

    return {
      combatant: c,
      action,
      priority,
      fractional,
      speed: getEffectiveSpeed(c, engineContext),
      initiative: getInitiativeScore(c, isTrickRoom, engineContext)
    };
  });

  // Sort by priority bracket descending, then initiative (speed, reversed under Trick Room, moves_last at the back)
  const sortedTurnOrder = turnOrderData.sort((a, b) => {
    if (a.priority !== b.priority) {
      return b.priority - a.priority;
    }
    return b.initiative - a.initiative;
  });

  // 3. Deep-clone combatants to simulate their status throughout the turn
    const simulatedCombatants = JSON.parse(JSON.stringify(party || combatants));

  // Helper to find a simulated combatant by ID
  const findSimulated = (id: string) => simulatedCombatants.find((c: any) => c.id === id);

  const redirectMap: Record<string, string> = {};

  // 4. Main Simulation Loop
  for (let idx = 0; idx < sortedTurnOrder.length; idx++) {
    const item = sortedTurnOrder[idx];
    const actor = findSimulated(item.combatant.id);
    if (!actor || actor.current_hp === 0) continue;

    const id = actor.id;
    const action = item.action;
    
    // Support dynamic priority/speed calculations from simulated stages
    const actorSpeed = getEffectiveSpeed(actor, engineContextOf(session, combatants));

    const actionPreview: PreviewAction = {
      pokemonId: id,
      pokemonName: actor.name || actor.species_id,
      type: action.type,
      priority: item.priority,
      movesFirstBy: item.fractional.by,
      consumesItem: item.fractional.consumesItem,
      speed: actorSpeed,
      actionDetails: action,
      targetResolutions: []
    };

        // A. GUARANTEED HELD BERRY INSTANT CURES
        if (actor.held_item_id && actor.status_conditions?.length > 0) {
          const heldItem = actor.held_item_id.toLowerCase();

                const opponent = combatants.find((c: any) => c.side !== actor.side && c.current_hp > 0);
                const hasWeatherSuppression = combatants.some(
                  (c: any) => c.current_hp > 0 && checkDynamicProperty(c, { session, battleEngine: { weather: session?.field_effects?.weather || 'clear', combatants } }, 'suppress_weather')
                );
                const effectiveWeather = hasWeatherSuppression ? 'clear' : (session?.field_effects?.weather || 'clear').toLowerCase();
                const isBerryBlocked = opponent && (
                  checkDynamicProperty(opponent, { session, battleEngine: { weather: effectiveWeather, combatants } }, 'block_berry_consumption') ||
                  checkDynamicProperty(opponent, { session, battleEngine: { weather: effectiveWeather, combatants } }, 'block_item_effect', { item_tag: 'berry' }) ||
                  checkDynamicProperty(opponent, { session, battleEngine: { weather: effectiveWeather, combatants } }, 'block_item_effect', { item: heldItem })
                );

          if (!isBerryBlocked) {
            let cured = false;
            const conditions = actor.status_conditions || [];

            // The status berries' cures (data/items.ts statusCuringBerry), any spelling (ruleHelpers statusMatches)
            const berryCures: Record<string, string> = { 'chesto-berry': 'sleep', 'cheri-berry': 'paralysis', 'pecha-berry': 'poison', 'rawst-berry': 'burn', 'aspear-berry': 'freeze' };
            const cure = berryCures[heldItem];
            if (cure && conditions.some((s: any) => statusMatches(s.type, cure))) {
              actor.status_conditions = conditions.filter((s: any) => !statusMatches(s.type, cure));
              cured = true;
            } else if (heldItem === 'lum-berry') {
              actor.status_conditions = conditions.filter((s: any) => !isMajorStatus(s.type) && !statusMatches(s.type, 'confusion'));
              cured = true;
            }

            if (cured) {
              actor.held_item_id = null; // Berry is consumed!
              actionPreview.resolutionText = `🍓 Ate held ${heldItem.replace(/-/g, ' ')}!`;
            }
          }
        }

    // B. PRE-MOVE STATUS CHECKS (Sleep, Paralysis, Confusion, Freeze, Infatuation), using the DM's answers
    // to the resolver's rolls (same keys); unanswered means the likely outcome (still asleep, acts normally)
    let isImmobilized = false;
    const conditions = actor.status_conditions || [];
    const clearStatus = (types: string[]) => {
      actor.status_conditions = actor.status_conditions.filter((s: any) => !types.includes(s.type.toLowerCase()));
    };

    for (const cond of conditions) {
      const condType = cond.type.toLowerCase();

      if (statusMatches(condType, 'flinch')) {
        isImmobilized = true;
        actionPreview.resolutionText = '😖 Flinched!';
        break;
      }

      if (['asleep', 'sleep'].includes(condType)) {
        // The resolver's counter (PS slp time; a hand-set sleep uses the DM's length roll), minus this move
        const rolled = dmOverrides[statusTurnsKey(cond.type, id)];
        const time = typeof cond.turns_left === 'number' ? cond.turns_left : (typeof rolled === 'number' ? rolled + 1 : 4);
        if (time - statusCountdownStep(actor, { session, battleEngine: { combatants } }, 'slp') <= 0) {
          clearStatus(['asleep', 'sleep']);
        } else if (!moveHasFlag({ name: action.moveName, ...(actor.moves_details?.[action.moveName || ''] || {}) }, 'sleepusable')) {
          isImmobilized = true;
          actionPreview.resolutionText = '💤 Fast asleep!';
        }
        break;
      }

      if (['paralyzed', 'paralysis'].includes(condType)) {
        if (dmOverrides[`isFullyParalyzed_${id}`] === true) {
          isImmobilized = true;
          actionPreview.resolutionText = '⚡ Fully paralyzed!';
        }
        break;
      }

      if (['frozen', 'freeze'].includes(condType)) {
        // PS frz.onBeforeMove: a defrost move (Flame Wheel, Scald...) thaws its user, no roll
        const defrosts = action.type === 'FIGHT' && !!action.moveName &&
          moveHasFlag(withShowdownData({ name: action.moveName, ...(actor.moves_details?.[action.moveName] || {}) }), 'defrost');
        if (defrosts || dmOverrides[`willThaw_${id}`] === true) {
          clearStatus(['frozen', 'freeze']);
        } else {
          isImmobilized = true;
          actionPreview.resolutionText = '❄️ Frozen solid!';
        }
        break;
      }

      if (['confused', 'confusion'].includes(condType)) {
        // The resolver's counter (PS confusion time; set by hand: the DM's roll), minus this move
        const rolled = dmOverrides[statusTurnsKey(cond.type, id)];
        const time = typeof cond.turns_left === 'number' ? cond.turns_left : (typeof rolled === 'number' ? rolled : 5);
        if (time - 1 <= 0) {
          clearStatus(['confused', 'confusion']);
        } else if (dmOverrides[`willHurtSelfInConfusion_${id}`] === true) {
          isImmobilized = true;
          // Same function and roll key as the resolver (PS getConfusionDamage); a range until the roll is answered
          const roll = dmOverrides[`confusionDamageRoll_${id}`];
          const fieldState = { session, battleEngine: { weather: session?.field_effects?.weather || 'Clear', terrain: session?.field_effects?.terrain || '', combatants } };
          const selfDmg = calculateConfusionDamage(actor, fieldState, (typeof roll === 'number' ? roll : DAMAGE_ROLL_MAX) / 100);
          const minDmg = typeof roll === 'number' ? selfDmg : calculateConfusionDamage(actor, fieldState, DAMAGE_ROLL_MIN / 100);
          actor.current_hp = Math.max(0, actor.current_hp - selfDmg);
          actionPreview.resolutionText = `💫 Hurt itself in confusion! (-${minDmg === selfDmg ? selfDmg : `${minDmg}–${selfDmg}`} HP)`;
        }
        break;
      }

      if (['infatuated', 'infatuation'].includes(condType)) {
        // PS attract.condition.onUpdate: it ends once its source has switched out (the resolver does the same)
        if (cond.source_id && redirectMap[cond.source_id]) {
          clearStatus([condType]);
          continue;
        }
        if (dmOverrides[`isImmobilizedByLove_${id}`] === true) {
          isImmobilized = true;
          actionPreview.resolutionText = '💖 Immobilized by love!';
        }
        break;
      }
    }

    if (isImmobilized) {
      previewActions.push(actionPreview);
      continue;
    }

    // C. SIMULATE FIGHT ACTIONS (Damage, Matchups, Contact Abilities, and Secondary Ailments)
    if (action.type === 'FIGHT' && action.moveName) {
      const moveName = action.moveName;
      const move = withShowdownData({ name: moveName, ...(actor.moves_details?.[moveName] || {
        power: 80,
        accuracy: 100,
        type: 'normal',
        category: 'physical'
      }) }) as any;
      (actionPreview as any).moveType = move.type || 'normal';
      (actionPreview as any).moveCategory = move.category || 'physical';
      const simState = { session, battleEngine: { combatants: simulatedCombatants } };
      const turnMove = recordTurnMove(session, actor, moveName);
      bumpFieldCounters(session, actor, move, moveName, simState);
      // PS round.onTry: the next Round moves up to go right after this one (kept there by the re-sort below)
      for (const p of getMovePassiveParams(actor, move, simState, 'call_forward')) {
        const wanted = String(p.move || moveName).split(',').map(m => toPsId(m.trim()));
        const k = sortedTurnOrder.findIndex((o, j) => j > idx && o.action?.type === 'FIGHT' && wanted.includes(toPsId(o.action.moveName)));
        if (k > idx) {
          const [called] = sortedTurnOrder.splice(k, 1);
          (called as any).calledForward = true;
          sortedTurnOrder.splice(idx + 1, 0, called);
        }
      }

      // A multi-hit move: the hit count the PS way, split over the attacker's targets (Magic Missile rule), one entry per hit
      // A move whose targets change (PS terastarstorm.onModifyMove: allAdjacentFoes as Terapagos-Stellar): a passive
      // modify_target whose conditions hold aims it at those targets instead of the queued ones
      const retarget = getMovePassiveParams(actor, move, { session, battleEngine: { combatants: simulatedCombatants } }, 'modify_target')[0];
      const aimed = retarget ? getTargetOptions(String(retarget.target || 'all-opponents'), actor, simulatedCombatants).initialSelected : action.targetIds || [];
      // (Beat Up counts the strikers on the user's side: [user.party_strikers])
      let targetIds = rollHitTargets({ ...actor, party_strikers: partyStrikers(actor, combatants, party) }, moveName, aimed, action.hitAllocation, dmOverrides);
      // Parental Bond: a single-target hit becomes two, the second at 0.25 (PS parentalbond.onPrepareHit)
      const bond = targetIds.length === 1 ? parentalBondModifier(actor, moveName, move, { session, battleEngine: { combatants: simulatedCombatants } }) : 0;
      if (bond) targetIds = [targetIds[0], targetIds[0]];
      const allocatable = getMultiHitRange(moveName, actor).isMultiHit || moveHasFlag(move, 'multihit');
      const isMultiHit = allocatable || !!bond;
      if (allocatable && targetIds.length > 0) {
        const allocation: HitAllocation = {};
        for (const t of targetIds) allocation[t] = (allocation[t] || 0) + 1;
        const candidates = getTargetOptions(move.target || 'selected-pokemon', actor, simulatedCombatants).potentialIds
          .map((c: string) => ({ id: c, name: findSimulated(c)?.name || findSimulated(c)?.species_id || c }));
        (actionPreview as PreviewAction).multiHit = { hits: targetIds.length, allocation, candidates, key: hitAllocationKey(id, moveName) };
      }
      const startHp = Object.fromEntries(targetIds.map((t: string) => [t, findSimulated(t)?.current_hp ?? 0]));
      const splitHits = new Set(targetIds).size > 1;
      const hitIndexMap: Record<string, number> = {};
      // PS spreadHit: more than one live target (see TurnMoveExecutor); a multi-hit move's split hits are not spread hits
      const isSpreadHit = new Set(targetIds.filter((t: string) => (findSimulated(t)?.current_hp ?? 0) > 0)).size > 1 && !isMultiHit;

      for (const originalTargetId of targetIds) {
        let resolvedTargetId = originalTargetId;
        while (redirectMap[resolvedTargetId]) {
          resolvedTargetId = redirectMap[resolvedTargetId];
        }

        // Follow Me / Rage Powder used earlier this turn draw the move (same rule as the executor)
        const drawer = followMeDrawer(actor, move, targetIds, resolvedTargetId, simulatedCombatants, simState);
        if (drawer) resolvedTargetId = drawer.id;

        let target = findSimulated(resolvedTargetId);
        // A multi-hit move's hit on a target that faints earlier in the move (or on a fainted target of a split) fizzles;
        // the executor decides on the real HP, so the hit stays in the list
        if (isMultiHit && target && target.current_hp === 0 && (startHp[originalTargetId] > 0 || splitHits)) {
          hitIndexMap[target.id] = (hitIndexMap[target.id] ?? -1) + 1;
          actionPreview.targetResolutions.push({ targetId: target.id, targetName: target.name || target.species_id, expectedDamage: 0, minDamage: 0,
            multiplier: 1, isStab: false, isCrit: false, resolutionText: '💨 Fizzles (fainted)' });
          continue;
        }
        if (target && target.current_hp === 0) {
          const activeAlly = simulatedCombatants.find(
            (c: any) => c.side === target.side && c.id !== target.id && c.current_hp > 0
          );
          if (activeAlly) {
            target = activeAlly;
            resolvedTargetId = activeAlly.id;
          }
        }

        if (!target || target.current_hp === 0) continue;

        const targetId = resolvedTargetId;

        const hitIndex = hitIndexMap[targetId] = (hitIndexMap[targetId] ?? -1) + 1;
        const willHit = dmOverrides[moveRollKey('willHit', id, moveName, targetId)] ?? true;
        // Same crit chance as the resolver: a sure crit (Frost Breath, stage 4) needs no answer
        const critAnswer = dmOverrides[moveRollKey('isCrit', id, moveName, targetId, hitIndex)];
        const isCrit = willHit && (critAnswer !== undefined ? critAnswer === true : getCritChance(actor, target, move, { session, battleEngine: { combatants: simulatedCombatants } }) >= 100);

        // Damage estimate: the range over the damage roll, or the DM's typed damage / answered roll.
        // Same function and field state as the resolver (TurnMoveExecutor).
        const typeState = { session, battleEngine: { combatants: simulatedCombatants } };
        const typeMultiplier = typeMultiplierIgnoringImmunity(actor, getModifiedMoveType(actor, move.type, typeState, move), target.types || [], { ...typeState, move }, {}, target);
        const calcMove = { id: move.id || moveName, name: move.name || moveName, category: move.category, type: move.type, power: move.power || move.base_power || 0, spreadHit: isSpreadHit, bondModifier: hitIndex > 0 ? bond : 0,
          ...(move.custom ? { custom: true, triggers: move.triggers } : {}) };
        const fieldState = {
          session,
          battleEngine: {
            weather: session?.field_effects?.weather || 'Clear',
            terrain: session?.field_effects?.terrain || '',
            combatants: simulatedCombatants.filter((c: any) => combatants.some(a => a.id === c.id))
          }
        };
        const weatherFailure = weatherBlocksMove(actor, calcMove, fieldState);
        // A delayed attack (Future Sight: delay_attack) does no damage this turn
        const delayed = getMovePassiveParams(actor, move, fieldState, 'delay_attack')[0];
        const damageAt = (roll: number) => {
          const typed = dmOverrides[`expectedDamage_${id}_${moveName.replace(/ /g, '_')}_${targetId}`];
          const dmg = typed ?? calculateBaseRawDamage(actor, target, calcMove, typeMultiplier, 1, undefined, isCrit, fieldState, roll / 100);
          return willHit && !weatherFailure && !delayed ? dmg : 0;
        };
        const answeredRoll = dmOverrides[moveRollKey('damageRoll', id, moveName, targetId, hitIndex)];
        const damage = damageAt(typeof answeredRoll === 'number' ? answeredRoll : DAMAGE_ROLL_MAX);
        const minDamage = typeof answeredRoll === 'number' ? damage : damageAt(DAMAGE_ROLL_MIN);

        const attackerTypes = actor.types ? actor.types.map((t: string) => t.toLowerCase()) : [];
        const isStab = move.type && attackerTypes.includes(move.type.toLowerCase());

        if (willHit && !weatherFailure) turnMove.success = true;
        let resolutionText: string | undefined = drawer ? `🎯 Drawn by ${drawer.name || drawer.species_id}` : undefined;
        if (weatherFailure) {
          resolutionText = weatherFailure;
        } else if (delayed) {
          resolutionText = `🔮 Hits this slot in ${Number(delayed.turns) || 2} turns`;
        } else if (!willHit) {
          resolutionText = '❌ Missed!';
        } else {
          target.current_hp = Math.max(0, target.current_hp - damage);
          if (target.current_hp === 0) {
            target.fainted = true;
            resolutionText = '💥 FAINTED!';
          } else if (isCrit) {
            resolutionText = '✨ Critical Hit!';
          }
          if (!target.fainted) simulateHitStatuses(actor, target, move, moveName, dmOverrides);
        }

        actionPreview.targetResolutions.push({
          targetId,
          targetName: target.name || target.species_id,
          expectedDamage: damage,
          multiplier: typeMultiplier,
          isStab,
          isCrit,
          minDamage,
          resolutionText
        });
      }

      // A move that gives its user a redirect_moves status (Follow Me, Rage Powder) draws the foes' later moves
      const redirect = redirectStatusOf(move);
      if (redirect && !(actor.status_conditions || []).some((s: any) => statusMatches(s.type, redirect))) {
        actor.status_conditions = [...(actor.status_conditions || []), { type: redirect, is_volatile: true }];
      }
      previewActions.push(actionPreview);
    } else {
      // SWITCH, ITEM, or RUN actions simply preview as-is
      if (action.type === 'SWITCH' && action.newPokemonId) {
        const newPokemon = findSimulated(action.newPokemonId);
        actionPreview.resolutionText = `🏃 Switching in ${newPokemon?.name || 'teammate'}`;
        redirectMap[id] = action.newPokemonId;
      } else if (action.type === 'ITEM') {
        actionPreview.resolutionText = '🎒 Using an item';
      } else if (action.type === 'RUN') {
        actionPreview.resolutionText = '🏃 Attempting to flee!';
      }
      previewActions.push(actionPreview);
    }

    // D. DYNAMIC RE-SORTING OF REMAINING ACTIONS IF SPEED CHANGES
    const remainingIndex = idx + 1;
    if (remainingIndex < sortedTurnOrder.length) {
      const remaining = sortedTurnOrder.slice(remainingIndex);
      const ctx = engineContextOf(session, combatants);
      const initiativeOf = (item: typeof remaining[number]) => {
        const simulated = findSimulated(item.combatant.id);
        return simulated ? getInitiativeScore(simulated, isTrickRoom, ctx) : item.initiative;
      };

      remaining.sort((a, b) => {
        const forced = Number(!!(b as any).calledForward) - Number(!!(a as any).calledForward);
        if (forced) return forced;
        if (a.priority !== b.priority) {
          return b.priority - a.priority;
        }
        return initiativeOf(b) - initiativeOf(a);
      });

      sortedTurnOrder.splice(remainingIndex, remaining.length, ...remaining);
    }
  }

  return {
    previewActions,
    turnOrder: sortedTurnOrder.map(item => ({
      id: item.combatant.id,
      name: item.combatant.name,
      priority: item.priority,
      speed: item.speed
    }))
  };
}