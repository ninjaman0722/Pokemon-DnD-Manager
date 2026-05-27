import { getEffectiveStat, calculateBaseRawDamage } from './DamageCalculator';
import { getTypeMultiplier } from './TypeDictionary';

export interface SimulatedAction {
  pokemonId: string;
  type: 'FIGHT' | 'SWITCH' | 'ITEM' | 'RUN';
  moveName?: string;
  targetIds?: string[];
  newPokemonId?: string;
  applyEffect?: boolean;
}

export interface ChanceEvent {
  key: string;
  label: string;
  chance: number;
  type: 'Status Check' | 'Accuracy Check' | 'Critical Check' | 'Ability Check';
  sourceId: string;
  targetId?: string;
  mutuallyExclusiveGroup?: string;
  dependsOn?: string;
}

export interface TargetResolution {
  targetId: string;
  targetName: string;
  expectedDamage: number;
  multiplier: number;
  isStab: boolean;
  chances: ChanceEvent[];
  resolutionText?: string;
}

export interface PreviewAction {
  pokemonId: string;
  pokemonName: string;
  type: 'FIGHT' | 'SWITCH' | 'ITEM' | 'RUN';
  priority: number;
  speed: number;
  actionDetails: SimulatedAction;
  targetResolutions: TargetResolution[];
  resolutionText?: string;
}

/**
 * Previews and simulates a Pokémon VTT combat round.
 * Computes move orders, damage calculations, STAB, type effectiveness, and
 * gathers a checklist of status and roll chance overrides for the DM.
 */
export function calculateTurnPreview(
  combatants: any[],
  queuedActions: Record<string, SimulatedAction>,
  isTrickRoom: boolean = false,
  dmOverrides: Record<string, any> = {}
): { previewActions: PreviewAction[]; chanceEvents: ChanceEvent[]; turnOrder: any[] } {
  const chanceEvents: ChanceEvent[] = [];
  const previewActions: PreviewAction[] = [];

  // 1. Filter out combatants who actually have queued actions
  const actingCombatants = combatants.filter(c => queuedActions[c.id]);

  // 2. Sort the turn order based on action type priority and calculated speed
  const turnOrderData = actingCombatants.map(c => {
    const action = queuedActions[c.id];
    
    // Switch, Item, and Run are extremely high priority (+10)
    let priority = 0;
    if (action.type === 'SWITCH' || action.type === 'ITEM' || action.type === 'RUN') {
      priority = 10;
    } else {
      // FIGHT move priority - look up custom actions if set, default to 0
      priority = (action as any).priority ?? 0;
    }

    const baseSpeed = getEffectiveStat(c, 'speed');
    const isParalyzed = c.status_conditions?.some(
      (s: any) => ['paralyzed', 'paralysis'].includes(s.type.toLowerCase())
    );
    const speed = isParalyzed ? Math.floor(baseSpeed * 0.5) : baseSpeed;

    return {
      combatant: c,
      action,
      priority,
      speed
    };
  });

  // Sort by priority bracket descending, then speed (slower goes first if Trick Room)
  const sortedTurnOrder = turnOrderData.sort((a, b) => {
    if (a.priority !== b.priority) {
      return b.priority - a.priority;
    }
    if (isTrickRoom) {
      return a.speed - b.speed;
    }
    return b.speed - a.speed;
  });

  // 3. Deep-clone combatants to simulate their status throughout the turn
  const simulatedCombatants = JSON.parse(JSON.stringify(combatants));

  // Helper to find a simulated combatant by ID
  const findSimulated = (id: string) => simulatedCombatants.find((c: any) => c.id === id);

  // 4. Main Simulation Loop
  for (let idx = 0; idx < sortedTurnOrder.length; idx++) {
    const item = sortedTurnOrder[idx];
    const actor = findSimulated(item.combatant.id);
    if (!actor || actor.current_hp === 0) continue;

    const id = actor.id;
    const action = item.action;
    
    // Support dynamic priority/speed calculations from simulated stages
    const dynamicBaseSpeed = getEffectiveStat(actor, 'speed');
    const dynamicIsPara = actor.status_conditions?.some(
      (s: any) => ['paralyzed', 'paralysis'].includes(s.type.toLowerCase())
    );
    const actorSpeed = dynamicIsPara ? Math.floor(dynamicBaseSpeed * 0.5) : dynamicBaseSpeed;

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

    // B. PRE-MOVE STATUS CHECKS (Sleep, Paralysis, Confusion, Freeze, Infatuation)
    let isImmobilized = false;
    const conditions = actor.status_conditions || [];

    for (const cond of conditions) {
      const condType = cond.type.toLowerCase();

      if (['asleep', 'sleep'].includes(condType)) {
        const sleepKey = `willWakeUp_${id}`;
        const wakeUpOverride = dmOverrides[sleepKey];
        
        chanceEvents.push({
          key: sleepKey,
          label: `Will ${actor.name} wake up? (33.3% [Roll 14+ on d20])`,
          chance: 33.3,
          type: 'Status Check',
          sourceId: id
        });

        if (wakeUpOverride === false || wakeUpOverride === undefined) {
          isImmobilized = true;
          actionPreview.resolutionText = '💤 Fast asleep!';
        } else {
          actor.status_conditions = actor.status_conditions.filter(
            (s: any) => !['asleep', 'sleep'].includes(s.type.toLowerCase())
          );
        }
        break;
      }

      if (['paralyzed', 'paralysis'].includes(condType)) {
        const paraKey = `isFullyParalyzed_${id}`;
        const paraOverride = dmOverrides[paraKey];

        chanceEvents.push({
          key: paraKey,
          label: `Is ${actor.name} fully paralyzed? (25% [Roll 1-5 to skip on d20])`,
          chance: 25,
          type: 'Status Check',
          sourceId: id
        });

        if (paraOverride === true) {
          isImmobilized = true;
          actionPreview.resolutionText = '⚡ Fully paralyzed!';
        }
        break;
      }

      if (['frozen', 'freeze'].includes(condType)) {
        const freezeKey = `willThaw_${id}`;
        const thawOverride = dmOverrides[freezeKey];

        chanceEvents.push({
          key: freezeKey,
          label: `Will ${actor.name} thaw out? (20% [Roll 17+ on d20])`,
          chance: 20,
          type: 'Status Check',
          sourceId: id
        });

        if (thawOverride === false || thawOverride === undefined) {
          isImmobilized = true;
          actionPreview.resolutionText = '❄️ Frozen solid!';
        } else {
          actor.status_conditions = actor.status_conditions.filter(
            (s: any) => !['frozen', 'freeze'].includes(s.type.toLowerCase())
          );
        }
        break;
      }

      if (['confused', 'confusion'].includes(condType)) {
        const confusionHurtKey = `willHurtSelfInConfusion_${id}`;
        const confusionClearKey = `willSnapOutOfConfusion_${id}`;
        const hurtOverride = dmOverrides[confusionHurtKey];
        const snapOverride = dmOverrides[confusionClearKey];

        const group = `confusion_${id}`;

        chanceEvents.push({
          key: confusionClearKey,
          label: `Will ${actor.name} snap out of confusion? (33.3% [Roll 14+ on d20])`,
          chance: 33.3,
          type: 'Status Check',
          sourceId: id,
          mutuallyExclusiveGroup: group
        });

        chanceEvents.push({
          key: confusionHurtKey,
          label: `Will ${actor.name} hurt itself in confusion? (33.3% [Roll 1-7 on d20])`,
          chance: 33.3,
          type: 'Status Check',
          sourceId: id,
          mutuallyExclusiveGroup: group
        });

        if (snapOverride === true) {
          actor.status_conditions = actor.status_conditions.filter(
            (s: any) => !['confused', 'confusion'].includes(s.type.toLowerCase())
          );
        } else if (hurtOverride === true) {
          isImmobilized = true;
          const selfDmg = Math.max(1, Math.floor(actor.max_hp * 0.1));
          actor.current_hp = Math.max(0, actor.current_hp - selfDmg);
          actionPreview.resolutionText = `💫 Hurt itself in confusion! (-${selfDmg} HP)`;
        }
        break;
      }

      if (['infatuated', 'infatuation'].includes(condType)) {
        const loveKey = `isImmobilizedByLove_${id}`;
        const loveOverride = dmOverrides[loveKey];

        chanceEvents.push({
          key: loveKey,
          label: `Will ${actor.name} be immobilized by love? (50% [Roll 11+ on d20])`,
          chance: 50,
          type: 'Status Check',
          sourceId: id
        });

        if (loveOverride === true) {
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
      const move = (actor.moves_details?.[moveName] || {
        name: moveName,
        power: 80,
        accuracy: 100,
        type: 'normal',
        category: 'physical'
      }) as any;
      (actionPreview as any).moveType = move.type || 'normal';
      (actionPreview as any).moveCategory = move.category || 'physical';

      const targetIds = action.targetIds || [];

      for (const targetId of targetIds) {
        const target = findSimulated(targetId);
        if (!target || target.current_hp === 0) continue;

        const hitKey = `willHit_${id}_with_${moveName.replace(/ /g, '_')}_on_${targetId}`;
        const critKey = `isCrit_${id}_with_${moveName.replace(/ /g, '_')}_on_${targetId}`;

        const baseAccuracy = move.accuracy ?? 100;
        const targetAccuracyDc = Math.max(1, 21 - Math.round(baseAccuracy / 5));

        const hitChances: ChanceEvent[] = [];

        // Accuracy Check
        if (baseAccuracy < 100 && baseAccuracy > 0) {
          const hitEvent: ChanceEvent = {
            key: hitKey,
            label: `Hit target? (${baseAccuracy}% [Roll ${targetAccuracyDc}+ on d20])`,
            chance: baseAccuracy,
            type: 'Accuracy Check',
            sourceId: id,
            targetId
          };
          chanceEvents.push(hitEvent);
          hitChances.push(hitEvent);
        }

        const willHit = dmOverrides[hitKey] ?? true;

        if (willHit) {
          // Critical Check
          const baseCritPercent = 6.25;
          const critEvent: ChanceEvent = {
            key: critKey,
            label: `Critical Hit? (${baseCritPercent}% [Roll 20 on d20])`,
            chance: baseCritPercent,
            type: 'Critical Check',
            sourceId: id,
            targetId,
            dependsOn: hitKey
          };
          chanceEvents.push(critEvent);
          hitChances.push(critEvent);
        }

        const isCrit = dmOverrides[critKey] ?? false;

        // Damage calculation
        const typeMultiplier = getTypeMultiplier(move.type, target.types || []);
        
        let damage = calculateBaseRawDamage(
          actor,
          target,
          {
            category: move.category,
            type: move.type,
            power: move.power || move.base_power || 0
          },
          typeMultiplier
        );

        if (isCrit) {
          damage = Math.floor(damage * 1.5);
        }

        const attackerTypes = actor.types ? actor.types.map((t: string) => t.toLowerCase()) : [];
        const isStab = move.type && attackerTypes.includes(move.type.toLowerCase());

        let resolutionText: string | undefined = undefined;
        if (!willHit) {
          damage = 0;
          resolutionText = '❌ Missed!';
        } else {
          // Apply simulated damage
          target.current_hp = Math.max(0, target.current_hp - damage);
          if (target.current_hp === 0) {
            target.fainted = true;
            resolutionText = '💥 FAINTED!';
          } else if (isCrit) {
            resolutionText = '✨ Critical Hit!';
          }

          // Gather Move Secondary Ailments (Accuracy dependsOn)
          const ailment = move.meta?.ailment?.name || move.ailment?.name;
          const ailmentChance = move.meta?.ailment_chance || move.effect_chance || 0;

          if (ailment && ailment !== 'none' && ailmentChance > 0 && !target.fainted) {
            const effectKey = `willApplyEffect_${move.id || move.name}_on_${targetId}`;
            const ailmentDc = Math.max(1, 21 - Math.round(ailmentChance / 5));
            const effectEvent: ChanceEvent = {
              key: effectKey,
              label: `Apply ${ailment} secondary effect? (${ailmentChance}% [Roll ${ailmentDc}+ on d20])`,
              chance: ailmentChance,
              type: 'Ability Check',
              sourceId: id,
              targetId,
              dependsOn: hitKey
            };
            chanceEvents.push(effectEvent);
            hitChances.push(effectEvent);

            // Apply simulated secondary status to target
            if (dmOverrides[effectKey] === true) {
              let statusType: string | null = null;
              if (ailment === 'paralysis') statusType = 'Paralyzed';
              else if (ailment === 'burn') statusType = 'Burned';
              else if (ailment === 'poison') statusType = 'Poisoned';
              else if (ailment === 'sleep') statusType = 'Asleep';
              else if (ailment === 'freeze') statusType = 'Frozen';
              else if (ailment === 'confusion') statusType = 'Confused';

              if (statusType) {
                target.status_conditions = target.status_conditions || [];
                if (!target.status_conditions.some((s: any) => s.type.toLowerCase() === statusType!.toLowerCase())) {
                  target.status_conditions.push({ type: statusType, turns_active: 0 });
                }
              }
            }
          }

          // Gather Target's Contact Abilities (if physical move category used)
          const targetAbility = target.ability_id?.toLowerCase();
          if (move.category === 'physical' && targetAbility && !target.fainted) {
            const contactAbilities: Record<string, { chance: number; label: string; key: string; status: string }> = {
              'static': { chance: 30, label: `Trigger static? (30% [Roll 15+ on d20])`, key: `willTriggerStatic_${targetId}_on_${id}`, status: 'Paralyzed' },
              'flame-body': { chance: 30, label: `Trigger Flame Body? (30% [Roll 15+ on d20])`, key: `willTriggerFlameBody_${targetId}_on_${id}`, status: 'Burned' },
              'flamebody': { chance: 30, label: `Trigger Flame Body? (30% [Roll 15+ on d20])`, key: `willTriggerFlameBody_${targetId}_on_${id}`, status: 'Burned' },
              'poison-point': { chance: 30, label: `Trigger Poison Point? (30% [Roll 15+ on d20])`, key: `willTriggerPoisonPoint_${targetId}_on_${id}`, status: 'Poisoned' },
              'poisonpoint': { chance: 30, label: `Trigger Poison Point? (30% [Roll 15+ on d20])`, key: `willTriggerPoisonPoint_${targetId}_on_${id}`, status: 'Poisoned' },
              'cute-charm': { chance: 30, label: `Trigger Cute Charm? (30% [Roll 15+ on d20])`, key: `willTriggerCuteCharm_${targetId}_on_${id}`, status: 'Confused' },
              'cutecharm': { chance: 30, label: `Trigger Cute Charm? (30% [Roll 15+ on d20])`, key: `willTriggerCuteCharm_${targetId}_on_${id}`, status: 'Confused' },
              'effect-spore': { chance: 30, label: `Trigger Effect Spore? (30% [Roll 15+ on d20])`, key: `willTriggerEffectSpore_${targetId}_on_${id}`, status: 'Poisoned' },
              'effectspore': { chance: 30, label: `Trigger Effect Spore? (30% [Roll 15+ on d20])`, key: `willTriggerEffectSpore_${targetId}_on_${id}`, status: 'Poisoned' }
            };

            const config = contactAbilities[targetAbility];
            if (config) {
              const contactDc = Math.max(1, 21 - Math.round(config.chance / 5));
              const contactEvent: ChanceEvent = {
                key: config.key,
                label: `Trigger ${target.name}'s ${targetAbility.replace(/-/g, ' ')}? (${config.chance}% [Roll ${contactDc}+ on d20])`,
                chance: config.chance,
                type: 'Ability Check',
                sourceId: targetId,
                targetId: id,
                dependsOn: hitKey
              };
              chanceEvents.push(contactEvent);
              hitChances.push(contactEvent);

              // Apply simulated contact status condition to actor
              if (dmOverrides[config.key] === true) {
                actor.status_conditions = actor.status_conditions || [];
                if (!actor.status_conditions.some((s: any) => s.type.toLowerCase() === config.status.toLowerCase())) {
                  actor.status_conditions.push({ type: config.status, turns_active: 0 });
                }
              }
            }
          }
        }

        actionPreview.targetResolutions.push({
          targetId,
          targetName: target.name || target.species_id,
          expectedDamage: damage,
          multiplier: typeMultiplier,
          isStab,
          chances: hitChances,
          resolutionText
        });
      }

      previewActions.push(actionPreview);
    } else {
      // SWITCH, ITEM, or RUN actions simply preview as-is
      if (action.type === 'SWITCH' && action.newPokemonId) {
        const newPokemon = findSimulated(action.newPokemonId);
        actionPreview.resolutionText = `🏃 Switching in ${newPokemon?.name || 'teammate'}`;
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
      
      remaining.sort((a, b) => {
        if (a.priority !== b.priority) {
          return b.priority - a.priority;
        }
        
        const actorA = findSimulated(a.combatant.id);
        const actorB = findSimulated(b.combatant.id);
        
        const speedA = actorA ? (actorA.status_conditions?.some((s: any) => ['paralyzed', 'paralysis'].includes(s.type.toLowerCase())) ? Math.floor(getEffectiveStat(actorA, 'speed') * 0.5) : getEffectiveStat(actorA, 'speed')) : a.speed;
        const speedB = actorB ? (actorB.status_conditions?.some((s: any) => ['paralyzed', 'paralysis'].includes(s.type.toLowerCase())) ? Math.floor(getEffectiveStat(actorB, 'speed') * 0.5) : getEffectiveStat(actorB, 'speed')) : b.speed;
        
        if (isTrickRoom) {
          return speedA - speedB;
        }
        return speedB - speedA;
      });

      sortedTurnOrder.splice(remainingIndex, remaining.length, ...remaining);
    }
  }

  return {
    previewActions,
    chanceEvents,
    turnOrder: sortedTurnOrder.map(item => ({
      id: item.combatant.id,
      name: item.combatant.name,
      priority: item.priority,
      speed: item.speed
    }))
  };
}
