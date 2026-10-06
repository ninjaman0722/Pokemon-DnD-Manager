import { calculateBaseRawDamage, calculateConfusionDamage, weatherBlocksMove } from './DamageCalculator';
import { getEffectiveSpeed, getInitiativeScore, speedContext } from './turnOrder';
import { getTypeMultiplier } from './TypeDictionary';
import { moveSecondaryStatus } from './ShowdownMoveRules';
import { withShowdownData } from './psMoves';
import { moveHasFlag } from './rules/ruleHelpers';
import { checkDynamicProperty, getModifiedMovePriority, getAbilityStatusOverrideKey, getCritChance } from './CombatantProperties';
import { moveRollKey, DAMAGE_ROLL_MIN, DAMAGE_ROLL_MAX } from './rolls';

interface SimulatedAction {
  pokemonId: string;
  type: 'FIGHT' | 'SWITCH' | 'ITEM' | 'RUN';
  moveName?: string;
  targetIds?: string[];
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
  speed: number;
  actionDetails: SimulatedAction;
  targetResolutions: TargetResolution[];
  resolutionText?: string;
}

/** Statuses the DM has said a hit causes (secondary ailment, contact abilities), so the preview's later steps see them. */
function simulateHitStatuses(actor: any, target: any, move: any, moveName: string, dmOverrides: Record<string, any>) {
  const addStatus = (c: any, status: string) => {
    c.status_conditions = c.status_conditions || [];
    if (!c.status_conditions.some((s: any) => s.type.toLowerCase() === status.toLowerCase())) {
      c.status_conditions.push({ type: status, turns_active: 0 });
    }
  };
  const effectKey = `willApplyEffect_${actor.id}_${(move.name || moveName).replace(/ /g, '_')}_on_${target.id}`;
  const statusType = moveSecondaryStatus(move);
  if (statusType && dmOverrides[effectKey] === true) addStatus(target, statusType);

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
  session?: any,
  party?: any[]
): { previewActions: PreviewAction[]; turnOrder: any[] } {
  const previewActions: PreviewAction[] = [];

  // 1. Filter out combatants who actually have queued actions
  const actingCombatants = combatants.filter(c => queuedActions[c.id]);

  // 2. Sort the turn order based on action type priority and calculated speed
     const turnOrderData = actingCombatants.map(c => {
       let action = queuedActions[c.id];
       if (action && (action as any).actionDetails) {
         action = { ...action, ...(action as any).actionDetails };
       }
    
    let priority = 0;
    const engineContext = speedContext(session, combatants);
    if (action.type === 'SWITCH' || action.type === 'ITEM' || action.type === 'RUN') {
      priority = 10;
    } else {
      const moveName = action.moveName || 'Tackle';
      const move = withShowdownData({ name: moveName, ...(c.moves_details?.[moveName] || {}) });
      priority = getModifiedMovePriority(c, move, engineContext);
    }

    return {
      combatant: c,
      action,
      priority,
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
    const actorSpeed = getEffectiveSpeed(actor, speedContext(session, combatants));

    const actionPreview: PreviewAction = {
      pokemonId: id,
      pokemonName: actor.name || actor.species_id,
      type: action.type,
      priority: item.priority,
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

            if (heldItem === 'chesto-berry' && conditions.some((s: any) => ['asleep', 'sleep'].includes(s.type.toLowerCase()))) {
              actor.status_conditions = conditions.filter((s: any) => !['asleep', 'sleep'].includes(s.type.toLowerCase()));
              cured = true;
            } else if (heldItem === 'cheri-berry' && conditions.some((s: any) => ['paralyzed', 'paralysis'].includes(s.type.toLowerCase()))) {
              actor.status_conditions = conditions.filter((s: any) => !['paralyzed', 'paralysis'].includes(s.type.toLowerCase()));
              cured = true;
            } else if (heldItem === 'pecha-berry' && conditions.some((s: any) => ['poisoned', 'poison', 'badly poisoned', 'bad_poison'].includes(s.type.toLowerCase()))) {
              actor.status_conditions = conditions.filter((s: any) => !['poisoned', 'poison', 'badly poisoned', 'bad_poison'].includes(s.type.toLowerCase()));
              cured = true;
            } else if (heldItem === 'rawst-berry' && conditions.some((s: any) => ['burned', 'burn'].includes(s.type.toLowerCase()))) {
              actor.status_conditions = conditions.filter((s: any) => !['burned', 'burn'].includes(s.type.toLowerCase()));
              cured = true;
            } else if (heldItem === 'aspear-berry' && conditions.some((s: any) => ['frozen', 'freeze'].includes(s.type.toLowerCase()))) {
              actor.status_conditions = conditions.filter((s: any) => !['frozen', 'freeze'].includes(s.type.toLowerCase()));
              cured = true;
            } else if (heldItem === 'lum-berry') {
              actor.status_conditions = [];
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

      if (['asleep', 'sleep'].includes(condType)) {
        if (dmOverrides[`willWakeUp_${id}`] === true) {
          clearStatus(['asleep', 'sleep']);
        } else {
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
        if (dmOverrides[`willThaw_${id}`] === true) {
          clearStatus(['frozen', 'freeze']);
        } else {
          isImmobilized = true;
          actionPreview.resolutionText = '❄️ Frozen solid!';
        }
        break;
      }

      if (['confused', 'confusion'].includes(condType)) {
        if (dmOverrides[`willSnapOutOfConfusion_${id}`] === true) {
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

      const targetIds = action.targetIds || [];
      const hitIndexMap: Record<string, number> = {};
      // PS spreadHit: more than one live target (see TurnMoveExecutor)
      const isSpreadHit = new Set(targetIds.filter((t: string) => (findSimulated(t)?.current_hp ?? 0) > 0)).size > 1 && !moveHasFlag(move, 'multihit');

      for (const originalTargetId of targetIds) {
        let resolvedTargetId = originalTargetId;
        while (redirectMap[resolvedTargetId]) {
          resolvedTargetId = redirectMap[resolvedTargetId];
        }

        let target = findSimulated(resolvedTargetId);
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
        const typeMultiplier = getTypeMultiplier(move.type, target.types || []);
        const calcMove = { id: move.id || moveName, name: move.name || moveName, category: move.category, type: move.type, power: move.power || move.base_power || 0, spreadHit: isSpreadHit };
        const fieldState = {
          session,
          battleEngine: {
            weather: session?.field_effects?.weather || 'Clear',
            terrain: session?.field_effects?.terrain || '',
            combatants: simulatedCombatants.filter((c: any) => combatants.some(a => a.id === c.id))
          }
        };
        const weatherFailure = weatherBlocksMove(actor, calcMove, fieldState);
        const damageAt = (roll: number) => {
          const typed = dmOverrides[`expectedDamage_${id}_${moveName.replace(/ /g, '_')}_${targetId}`];
          const dmg = typed ?? calculateBaseRawDamage(actor, target, calcMove, typeMultiplier, 1, undefined, isCrit, fieldState, roll / 100);
          return willHit && !weatherFailure ? dmg : 0;
        };
        const answeredRoll = dmOverrides[moveRollKey('damageRoll', id, moveName, targetId, hitIndex)];
        const damage = damageAt(typeof answeredRoll === 'number' ? answeredRoll : DAMAGE_ROLL_MAX);
        const minDamage = typeof answeredRoll === 'number' ? damage : damageAt(DAMAGE_ROLL_MIN);

        const attackerTypes = actor.types ? actor.types.map((t: string) => t.toLowerCase()) : [];
        const isStab = move.type && attackerTypes.includes(move.type.toLowerCase());

        let resolutionText: string | undefined = undefined;
        if (weatherFailure) {
          resolutionText = weatherFailure;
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
      const ctx = speedContext(session, combatants);
      const initiativeOf = (item: typeof remaining[number]) => {
        const simulated = findSimulated(item.combatant.id);
        return simulated ? getInitiativeScore(simulated, isTrickRoom, ctx) : item.initiative;
      };

      remaining.sort((a, b) => {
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