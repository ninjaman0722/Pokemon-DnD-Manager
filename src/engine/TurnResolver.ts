import { calculateTurnPreview } from './TurnPreviewCalculator';
import { getInitiativeScore } from './DamageCalculator';
import { RuleInterpreter, type InterpreterContext } from './RuleInterpreter';
import {
  doesCombatantSuppressWeather,
  doesCombatantTrapOpponents,
  formatAbilityName,
  isImmuneToStatus,
  checkDynamicProperty,
  resolveCustomAbilityLog
} from './CombatantProperties';

import { evaluateAllConditions, broadcastBattleEvent } from './rules/RuleEvaluator';

import { AbilityMechanics } from './data/abilities';
import { ItemMechanics } from './data/items';
import { WeatherMechanics, TerrainMechanics } from './data/fields';
import { StatusMechanics } from './data/statuses';
import { TrainerSkillMechanics } from './data/skills';

// Shared and sub-module imports
import {
  checkFieldProperty,
  applyInterpreterResult,
  applyActiveFormShifts,
  revertCombatantState,
  handleEntryFieldResolution
} from './turn/TurnShared';

import { checkImmobilization } from './turn/TurnImmobilization';
import { executeMoveAction } from './turn/TurnMoveExecutor';

export { checkFieldProperty } from './turn/TurnShared';
export { resolveCleanupStep } from './turn/TurnCleanup';

export interface TurnResolutionResult {
  logs: string[];
  hpUpdates: Record<string, number>;
  statusUpdates: Record<string, any[]>;
  statStageUpdates: Record<string, Record<string, number>>;
  sessionUpdates: any;
  updatedCombatants?: any[];
}

export interface StepResolutionResult {
  logs: string[];
  hpUpdates: Record<string, number>;
  statusUpdates: Record<string, any[]>;
  statStageUpdates: Record<string, Record<string, number>>;
  sessionUpdates: any;
  updatedCombatants: any[];
}

export function resolveSingleStep(
  activeCombatants: any[],
  combatantsAll: any[],
  session: any,
  dmOverrides: Record<string, any>,
  stepIndex: number
): StepResolutionResult {
  const engineContext = { session, battleEngine: { weather: session.field_effects?.weather || 'Clear', combatants: activeCombatants } };
  const isTrickRoom = session?.field_effects?.trickRoom === true || checkFieldProperty(session, 'reverse_speed_order', activeCombatants);
  
  // 1. Get the current sorted preview actions for the queued actions in this session
  const { previewActions } = calculateTurnPreview(
    activeCombatants,
    session.queued_actions || {},
    isTrickRoom,
    dmOverrides,
    session,
    combatantsAll
  );

  const nextLogs: string[] = [];
  const hpUpdates: Record<string, number> = {};
  const statusUpdates: Record<string, any[]> = {};
  const statStageUpdates: Record<string, Record<string, number>> = {};
  
  const pendingFaints: any[] = [];
  const pendingPivots: any[] = [];
  const redirectMap: Record<string, string> = {};

  const activeStates = JSON.parse(JSON.stringify(activeCombatants));
  const findActive = (id: string) => activeStates.find((c: any) => c.id === id);
  for (const c of activeStates) {
    applyActiveFormShifts(c, session.field_effects?.weather || 'Clear', nextLogs, hpUpdates);
  }
  let nextActiveIds = [...(session.active_pokemon_ids || [])];
  const switchedOutClones: any[] = [];

  // If index is out of bounds of active preview actions, return immediately
  if (stepIndex < 0 || stepIndex >= previewActions.length) {
    return {
      logs: [],
      hpUpdates: {},
      statusUpdates: {},
      statStageUpdates: {},
      sessionUpdates: {},
      updatedCombatants: activeStates
    };
  }

  const preview = previewActions[stepIndex];
  const actor = findActive(preview.pokemonId);

  if (actor && actor.current_hp > 0) {
    const actorLogName = actor.name || actor.species_id;

    // A-1. CURE STATUSES IF IMMUNE
    if (actor.ability_id && actor.status_conditions) {
      const logName = actor.name || actor.species_id;
      const originalLength = actor.status_conditions.length;
      actor.status_conditions = actor.status_conditions.filter((s: any) => !isImmuneToStatus(actor, s.type, engineContext));
      if (actor.status_conditions.length < originalLength) {
        statusUpdates[actor.id] = actor.status_conditions;
        const abName = formatAbilityName(actor.ability?.name || actor.custom_ability?.name || actor.ability_id);
        nextLogs.push(`🛡️ ${logName}'s ${abName} cured its status!`);
      }
    }

    // A0. ON TURN START INTERCEPTIONS
    if (actor.ability_id) {
      const customRules = actor.custom_ability?.triggers || actor.ability?.triggers || [];
      const rules = customRules.length > 0 ? customRules : (AbilityMechanics[actor.ability_id.toLowerCase()] || []);
      if (rules.length > 0) {
        const res = RuleInterpreter.evaluate('on_turn_start', rules, { attacker: actor, activeCombatants: activeStates, session });
        applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
      }
    }
    if (actor.held_item_id) {
      const customRules = actor.held_item?.triggers || [];
      const rules = customRules.length > 0 ? customRules : (ItemMechanics[actor.held_item_id.toLowerCase()] || []);
      if (rules.length > 0) {
        const res = RuleInterpreter.evaluate('on_turn_start', rules, { attacker: actor, activeCombatants: activeStates, session });
        applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
      }
    }

    // Volatile / Immobilized Check
    let isImmobilized = false;

    // Only run volatile/immobilization checks if executing a FIGHT action
    if (preview.type === 'FIGHT') {
      // Clear Destiny Bond if taking a new action
      if (actor.status_conditions) {
        actor.status_conditions = actor.status_conditions.filter((s: any) => s.type !== 'destiny_bond');
        statusUpdates[actor.id] = actor.status_conditions;
      }

      isImmobilized = checkImmobilization(actor, activeStates, session, dmOverrides, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
    }

    if (!isImmobilized) {
      if (preview.type === 'SWITCH' && preview.actionDetails.newPokemonId) {
        const isGhost = actor.types?.some((t: string) => t.toLowerCase() === 'ghost');
        const opponent = activeStates.find((c: any) => c.side !== actor.side);
        const hasShadowTagSelf = doesCombatantTrapOpponents(actor, engineContext, opponent);
        let isTrapped = false;
        if (!isGhost && !hasShadowTagSelf && !checkDynamicProperty(actor, engineContext, 'can_bypass_trapping')) {
          const shadowTagOpponent = activeStates.find((c: any) => doesCombatantTrapOpponents(c, engineContext, actor) && c.side !== actor.side);
          if (shadowTagOpponent) {
            isTrapped = true;
            const oppName = shadowTagOpponent.name || shadowTagOpponent.species_id;
            const abName = formatAbilityName(shadowTagOpponent.ability?.name || shadowTagOpponent.custom_ability?.name || shadowTagOpponent.ability_id || 'Shadow Tag');
            nextLogs.push(`❌ ${actorLogName} is trapped by ${oppName}'s ${abName} and cannot switch!`);
          }
        }

        if (!isTrapped) {
          const newPokemon = combatantsAll.find(c => c.id === preview.actionDetails.newPokemonId);
          const newName = newPokemon?.name || 'teammate';
          nextLogs.push(`🏃 ${actorLogName} switched out for ${newName}!`);
          redirectMap[actor.id] = preview.actionDetails.newPokemonId;
          
          nextActiveIds = nextActiveIds.filter((id: string) => id !== actor.id);
          if (!nextActiveIds.includes(preview.actionDetails.newPokemonId)) {
            nextActiveIds.push(preview.actionDetails.newPokemonId);
          }

          // Broadcast on_switch_out dynamically
          const mockEngine = { combatants: activeStates };
          const resultsSwitchOut = broadcastBattleEvent(mockEngine, 'on_switch_out', {
            attacker: actor,
            target: actor,
            defender: actor
          });
          for (const res of resultsSwitchOut) {
            nextLogs.push(...res.badges);
            if (res.healingApplied) {
              for (const heal of res.healingApplied) {
                const target = activeStates.find((c: any) => c.id === heal.targetId) || combatantsAll.find((c: any) => c.id === heal.targetId);
                if (target) {
                  hpUpdates[target.id] = target.current_hp;
                }
              }
            }
          }
          statusUpdates[actor.id] = actor.status_conditions;

          // Revert transient state overrides
          revertCombatantState(actor);
          const origActor = combatantsAll.find(c => c.id === actor.id);
          if (origActor) {
            revertCombatantState(origActor);
          }
          switchedOutClones.push(actor);

          // Clear stat stages for switched-out pokemon
          statStageUpdates[actor.id] = { hp: 0, attack: 0, defense: 0, "special-attack": 0, "special-defense": 0, speed: 0, accuracy: 0, evasion: 0 };
          actor.stat_stages = statStageUpdates[actor.id];

          // Clear volatile statuses
          if (actor.status_conditions) {
            actor.status_conditions = actor.status_conditions.filter((s: any) => !s.is_volatile);
            statusUpdates[actor.id] = actor.status_conditions;
          }

          // Apply entry hazards and abilities to entering pokemon
          if (newPokemon) {
            const enteringCloned = JSON.parse(JSON.stringify(newPokemon));
            enteringCloned.side = actor.side;
            
            // Sync activeStates
            const actorIdx = activeStates.findIndex((c: any) => c.id === actor.id);
            if (actorIdx > -1) {
              activeStates.splice(actorIdx, 1);
            }
            activeStates.push(enteringCloned);
            
            handleEntryFieldResolution(enteringCloned, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
          }
        }
      } else if (preview.type === 'FIGHT' && preview.actionDetails.moveName) {
        executeMoveAction(
          actor,
          preview.actionDetails.moveName,
          preview,
          activeStates,
          combatantsAll,
          session,
          dmOverrides,
          redirectMap,
          nextActiveIds,
          switchedOutClones,
          pendingFaints,
          pendingPivots,
          hpUpdates,
          statusUpdates,
          statStageUpdates,
          nextLogs,
          true // isSingleStep
        );
      }
    }
  }

  for (const c of activeStates) {
    applyActiveFormShifts(c, session.field_effects?.weather || 'Clear', nextLogs, hpUpdates);
  }

  // Compile updates
  const nextStepIndex = stepIndex + 1;
  const isEndOfRound = nextStepIndex >= previewActions.length;

  const sessionUpdates: any = {
    active_pokemon_ids: nextActiveIds,
    current_turn_index: nextStepIndex
  };

  const allReplacements = [...pendingFaints, ...pendingPivots];
  if (allReplacements.length > 0) {
    sessionUpdates.phase = 'REPLACEMENT';
    sessionUpdates.replacement_queue = [...(session.replacement_queue || []), ...allReplacements];
    sessionUpdates.replacement_info = sessionUpdates.replacement_queue[0];
  } else if (isEndOfRound) {
    sessionUpdates.execution_phase = 'cleanup';
  }

  return {
    logs: nextLogs,
    hpUpdates,
    statusUpdates,
    statStageUpdates,
    sessionUpdates,
    updatedCombatants: [...activeStates, ...switchedOutClones]
  };
}

export function resolveTurn(
  activeCombatants: any[],
  combatantsAll: any[],
  session: any,
  dmOverrides: Record<string, any>
): TurnResolutionResult {
  const engineContext = { session, battleEngine: { weather: session.field_effects?.weather || 'Clear', combatants: activeCombatants } };
  const isTrickRoom = session?.field_effects?.trickRoom === true || checkFieldProperty(session, 'reverse_speed_order', activeCombatants);
  const { previewActions } = calculateTurnPreview(
    activeCombatants,
    session.queued_actions || {},
    isTrickRoom,
    dmOverrides,
    session,
    combatantsAll
  );

  const nextLogs: string[] = [];
  const hpUpdates: Record<string, number> = {};
  const statusUpdates: Record<string, any[]> = {};
  const statStageUpdates: Record<string, Record<string, number>> = {};
  
  const pendingFaints: any[] = [];
  const pendingPivots: any[] = [];
  const redirectMap: Record<string, string> = {};

  const activeStates = JSON.parse(JSON.stringify(activeCombatants));
  const findActive = (id: string) => activeStates.find((c: any) => c.id === id);
  for (const c of activeStates) {
    applyActiveFormShifts(c, session.field_effects?.weather || 'Clear', nextLogs, hpUpdates);
  }
  let nextActiveIds = [...(session.active_pokemon_ids || [])];
  const switchedOutClones: any[] = [];

  // A-1. CURE STATUSES IF IMMUNE
  for (const c of activeStates) {
    if (c.current_hp === 0) continue;
    if (c.ability_id && c.status_conditions) {
      const logName = c.name || c.species_id;
      const originalLength = c.status_conditions.length;
      c.status_conditions = c.status_conditions.filter((s: any) => !isImmuneToStatus(c, s.type, engineContext));
      if (c.status_conditions.length < originalLength) {
        statusUpdates[c.id] = c.status_conditions;
        const abName = formatAbilityName(c.ability?.name || c.custom_ability?.name || c.ability_id);
        nextLogs.push(`🛡️ ${logName}'s ${abName} cured its status!`);
      }
    }
  }

  // A0. ON TURN START INTERCEPTIONS
  for (const c of activeStates) {
    if (c.current_hp === 0) continue;
    if (c.ability_id) {
      const customRules = c.custom_ability?.triggers || c.ability?.triggers || [];
      const rules = customRules.length > 0 ? customRules : (AbilityMechanics[c.ability_id.toLowerCase()] || []);
      if (rules.length > 0) {
        const res = RuleInterpreter.evaluate('on_turn_start', rules, { attacker: c, activeCombatants: activeStates, session });
        applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
      }
    }
    if (c.held_item_id) {
      const customRules = c.held_item?.triggers || [];
      const rules = customRules.length > 0 ? customRules : (ItemMechanics[c.held_item_id.toLowerCase()] || []);
      if (rules.length > 0) {
        const res = RuleInterpreter.evaluate('on_turn_start', rules, { attacker: c, activeCombatants: activeStates, session });
        applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
      }
    }
    // Run trainer skills / perks triggers
    const trainerPerks = c.active_perks || [];
    for (const perkName of trainerPerks) {
      const rules = TrainerSkillMechanics[perkName.toLowerCase()];
      if (rules && rules.length > 0) {
        const res = RuleInterpreter.evaluate('on_turn_start', rules, { attacker: c, activeCombatants: activeStates, session });
        applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
      }
    }
  }

  for (const preview of previewActions) {
    const actor = findActive(preview.pokemonId);
    if (!actor || actor.current_hp === 0) continue;

    const actorLogName = actor.name || actor.species_id;

    // 1. Resolve Pre-Move Volatile Checks from overrides
    let isImmobilized = false;

    // Only run volatile/immobilization checks if executing a FIGHT action
    if (preview.type === 'FIGHT') {
      // Clear Destiny Bond if taking a new action
      if (actor.status_conditions) {
        actor.status_conditions = actor.status_conditions.filter((s: any) => s.type !== 'destiny_bond');
        statusUpdates[actor.id] = actor.status_conditions;
      }

      isImmobilized = checkImmobilization(actor, activeStates, session, dmOverrides, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
    }

    if (isImmobilized) continue;

    if (preview.type === 'SWITCH' && preview.actionDetails.newPokemonId) {
      const isGhost = actor.types?.some((t: string) => t.toLowerCase() === 'ghost');
      const opponent = activeStates.find((c: any) => c.side !== actor.side);
      const hasShadowTagSelf = doesCombatantTrapOpponents(actor, engineContext, opponent);
      let isTrapped = false;
      if (!isGhost && !hasShadowTagSelf && !checkDynamicProperty(actor, engineContext, 'can_bypass_trapping')) {
        const shadowTagOpponent = activeStates.find((c: any) => doesCombatantTrapOpponents(c, engineContext, actor) && c.side !== actor.side);
        if (shadowTagOpponent) {
          isTrapped = true;
          const oppName = shadowTagOpponent.name || shadowTagOpponent.species_id;
          const abName = formatAbilityName(shadowTagOpponent.ability?.name || shadowTagOpponent.custom_ability?.name || shadowTagOpponent.ability_id || 'Shadow Tag');
          nextLogs.push(`❌ ${actorLogName} is trapped by ${oppName}'s ${abName} and cannot switch!`);
        }
      }

      if (isTrapped) {
        continue;
      }

      const newPokemon = combatantsAll.find(c => c.id === preview.actionDetails.newPokemonId);
      const newName = newPokemon?.name || 'teammate';
      nextLogs.push(`🏃 ${actorLogName} switched out for ${newName}!`);
      redirectMap[actor.id] = preview.actionDetails.newPokemonId;
      
      nextActiveIds = nextActiveIds.filter((id: string) => id !== actor.id);
      if (!nextActiveIds.includes(preview.actionDetails.newPokemonId)) {
        nextActiveIds.push(preview.actionDetails.newPokemonId);
      }

      // Broadcast on_switch_out dynamically
      const mockEngine = { combatants: activeStates };
      const resultsSwitchOut = broadcastBattleEvent(mockEngine, 'on_switch_out', {
        attacker: actor,
        target: actor,
        defender: actor
      });
      for (const res of resultsSwitchOut) {
        nextLogs.push(...res.badges);
        if (res.healingApplied) {
          for (const heal of res.healingApplied) {
            const target = activeStates.find((c: any) => c.id === heal.targetId) || combatantsAll.find((c: any) => c.id === heal.targetId);
            if (target) {
              hpUpdates[target.id] = target.current_hp;
            }
          }
        }
      }
      statusUpdates[actor.id] = actor.status_conditions;

      // Revert transient state overrides
      revertCombatantState(actor);
      const origActor = combatantsAll.find(c => c.id === actor.id);
      if (origActor) {
        revertCombatantState(origActor);
      }
      switchedOutClones.push(actor);

      // Clear stat stages for switched-out pokemon
      statStageUpdates[actor.id] = { hp: 0, attack: 0, defense: 0, "special-attack": 0, "special-defense": 0, speed: 0, accuracy: 0, evasion: 0 };
      actor.stat_stages = statStageUpdates[actor.id];

      // Clear volatile statuses
      if (actor.status_conditions) {
        actor.status_conditions = actor.status_conditions.filter((s: any) => !s.is_volatile);
        statusUpdates[actor.id] = actor.status_conditions;
      }

      // Apply entry hazards and abilities to entering pokemon
      if (newPokemon) {
        const enteringCloned = JSON.parse(JSON.stringify(newPokemon));
        enteringCloned.side = actor.side;
        
        // Sync activeStates
        const actorIdx = activeStates.findIndex((c: any) => c.id === actor.id);
        if (actorIdx > -1) {
          activeStates.splice(actorIdx, 1);
        }
        activeStates.push(enteringCloned);
        
        handleEntryFieldResolution(enteringCloned, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
      }
      continue;
    }

    if (preview.type === 'FIGHT' && preview.actionDetails.moveName) {
      executeMoveAction(
        actor,
        preview.actionDetails.moveName,
        preview,
        activeStates,
        combatantsAll,
        session,
        dmOverrides,
        redirectMap,
        nextActiveIds,
        switchedOutClones,
        pendingFaints,
        pendingPivots,
        hpUpdates,
        statusUpdates,
        statStageUpdates,
        nextLogs,
        false // isSingleStep
      );
    }
  }

  // E. ROUND-END ENVIRONMENTAL & STATUS TICKS
  const hasWeatherSuppression = activeStates.some((c: any) => doesCombatantSuppressWeather(c, engineContext));
  const effectiveWeather = hasWeatherSuppression ? 'clear' : (session.field_effects?.weather || 'clear').toLowerCase();

  for (const c of activeStates) {
    if (c.current_hp === 0) continue;

    const logName = c.name || c.species_id;
    let hpChanged = false;
    let statusChanged = false;

    c.turns_on_field = (c.turns_on_field || 0) + 1;

    // Generic expiration/transition check for passive rules containing a check_turns_on_field condition
    const prevC = { ...c, turns_on_field: c.turns_on_field - 1 };
    const abId = c.ability_id?.toLowerCase() || '';
    const fallbackAbTriggers = abId ? (AbilityMechanics[abId] || []) : [];
    const abTriggers = c.custom_ability?.triggers || c.ability?.triggers || fallbackAbTriggers;
    
    const itemTriggers = (!c.held_item_consumed) ? (c.custom_held_item?.triggers || c.held_item?.triggers || ItemMechanics[c.held_item_id?.toLowerCase()]) : [];

    const allTriggers = [...(abTriggers || []), ...(itemTriggers || [])];
    
    for (const rule of allTriggers) {
      if (rule.event?.id === 'passive') {
        const hasTurnCondition = rule.conditions?.some((cond: any) => cond.id === 'check_turns_on_field');
        if (hasTurnCondition) {
          const evalContextPrev = {
            session,
            battleEngine: {
              weather: session?.field_effects?.weather || 'Clear',
              terrain: session?.field_effects?.terrain || 'none',
              combatants: activeStates
            },
            attacker: prevC,
            target: prevC,
            defender: prevC
          };
          const evalContextCurr = {
            session,
            battleEngine: {
              weather: session?.field_effects?.weather || 'Clear',
              terrain: session?.field_effects?.terrain || 'none',
              combatants: activeStates
            },
            attacker: c,
            target: c,
            defender: c
          };
          const wasActive = evaluateAllConditions(rule.conditions, prevC, evalContextPrev);
          const isActive = evaluateAllConditions(rule.conditions, c, evalContextCurr);
          
          if (wasActive && !isActive && !c.slow_start_ended_log) {
            const abName = formatAbilityName(c.ability?.name || c.custom_ability?.name || c.ability_id);
            const defaultMsg = `✨ ${logName}'s ${abName} expired!`;
            let msg = resolveCustomAbilityLog(c, 'slow_start_end', defaultMsg, {
              '[name]': logName,
              '[ability]': abName
            });
            if (msg === defaultMsg) {
              msg = resolveCustomAbilityLog(c, 'duration_end', defaultMsg, {
                '[name]': logName,
                '[ability]': abName
              });
            }
            nextLogs.push(msg);
            c.slow_start_ended_log = true;
          }
        }
      }
    }

    // Perish Song tick
    if (c.status_conditions) {
      const perishSong = c.status_conditions.find((s: any) => s.type.toLowerCase().includes('perish'));
      if (perishSong) {
        if (perishSong.perish_count === undefined) {
          perishSong.perish_count = 3;
        }
        perishSong.perish_count -= 1;
        nextLogs.push(`⏳ ${logName}'s perish count fell to ${perishSong.perish_count}.`);
        statusChanged = true;
        if (perishSong.perish_count <= 0) {
          c.current_hp = 0;
          hpChanged = true;
        }
      }
    }

    // Run item rules
    if (c.held_item_id) {
      const customRules = c.held_item?.triggers || [];
      const rules = customRules.length > 0 ? customRules : (ItemMechanics[c.held_item_id.toLowerCase()] || []);
      if (rules.length > 0) {
        const ctx: InterpreterContext = { attacker: c, activeCombatants: activeStates, session, dmOverrides };
        const res = RuleInterpreter.evaluate('on_turn_end', rules, ctx);
        applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
      }
    }

    // Run trainer skills / perks triggers
    const trainerPerks = c.active_perks || [];
    for (const perkName of trainerPerks) {
      const rules = TrainerSkillMechanics[perkName.toLowerCase()];
      if (rules && rules.length > 0) {
        const ctx: InterpreterContext = { attacker: c, activeCombatants: activeStates, session, dmOverrides };
        const res = RuleInterpreter.evaluate('on_turn_end', rules, ctx);
        applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
      }
    }

    // Run weather rules dynamically
    if (effectiveWeather && effectiveWeather !== 'clear') {
      const rules = WeatherMechanics[effectiveWeather.toLowerCase()];
      if (rules && rules.length > 0) {
        const ctx: InterpreterContext = { attacker: c, activeCombatants: activeStates, session, dmOverrides };
        const res = RuleInterpreter.evaluate('on_turn_end', rules, ctx);
        applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
      }
    }

    // Run terrain rules dynamically
    const activeTerrain = (session.field_effects?.terrain || '').toLowerCase();
    if (activeTerrain && activeTerrain !== 'none') {
      const rules = TerrainMechanics[activeTerrain];
      if (rules && rules.length > 0) {
        const ctx: InterpreterContext = { attacker: c, activeCombatants: activeStates, session, dmOverrides };
        const res = RuleInterpreter.evaluate('on_turn_end', rules, ctx);
        applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
      }
    }

    // Generic ability/held item/skills end-of-turn triggers
    if (abTriggers && abTriggers.length > 0 && c.current_hp > 0) {
      const res = RuleInterpreter.evaluate('on_turn_end', abTriggers, {
        attacker: c,
        activeCombatants: activeStates,
        session,
        dmOverrides
      });
      applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
    }

    // Cud Chew berry re-consumption
    if (c.cud_chew_berry && session.round === c.cud_chew_turn && c.current_hp > 0) {
      const originalBerry = c.cud_chew_berry;
      delete c.cud_chew_berry;
      delete c.cud_chew_turn;
      
      const customRules = c.held_item?.triggers || [];
      const rules = customRules.length > 0 ? customRules : (ItemMechanics[originalBerry.toLowerCase()] || []);
      
      if (rules.length > 0) {
        const rulesToRun = rules.map((r: any) => ({ ...r, conditions: [] }));
        const res = RuleInterpreter.evaluate('on_hp_drops_below', rulesToRun, { attacker: c, activeCombatants: activeStates, session });
        applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
        
        if (checkDynamicProperty(c, engineContext, 'cheek_pouch_active')) {
          const cheekHeal = Math.floor(c.max_hp * 0.33);
          c.current_hp = Math.min(c.max_hp, c.current_hp + cheekHeal);
          hpUpdates[c.id] = c.current_hp;
          const abName = formatAbilityName(c.ability?.name || c.custom_ability?.name || c.ability_id || 'Cheek Pouch');
          nextLogs.push(`🐹 ${abName} restored additional HP! (+${cheekHeal} HP)`);
        }
        const abChewName = formatAbilityName(c.ability?.name || c.custom_ability?.name || c.ability_id || 'Cud Chew');
        nextLogs.push(`🐮 ${logName} ate its saved ${formatAbilityName(originalBerry)} via ${abChewName}!`);
        hpChanged = true;
      }
    }

    // Harvest berry restoration
    if (checkDynamicProperty(c, engineContext, 'harvest_active') && c.held_item_consumed && c.current_hp > 0) {
      const isSun = ['sun', 'harsh sunlight', 'sunny'].includes((effectiveWeather || '').toLowerCase());
      const chance = isSun ? 1.0 : 0.5;
      if (Math.random() < chance) {
        c.held_item_consumed = false;
        const abName = formatAbilityName(c.ability?.name || c.custom_ability?.name || c.ability_id || 'Harvest');
        const itemName = formatAbilityName(c.held_item_id || 'Berry');
        nextLogs.push(`🍎 ${logName}'s ${abName} harvested a ${itemName}!`);
      }
    }

    // Healer status curing
    if (checkDynamicProperty(c, engineContext, 'healer_active') && c.current_hp > 0) {
      const activeAllies = activeStates.filter((other: any) => other.side === c.side && other.id !== c.id && other.current_hp > 0);
      const alliesWithStatus = activeAllies.filter((other: any) => other.status_conditions && other.status_conditions.length > 0);
      if (alliesWithStatus.length > 0 && Math.random() < 0.3) {
        const targetAlly = alliesWithStatus[Math.floor(Math.random() * alliesWithStatus.length)];
        const curableTypes = ['burn', 'paralysis', 'sleep', 'poison', 'badly poisoned', 'freeze'];
        const condIndex = targetAlly.status_conditions.findIndex((cond: any) => curableTypes.includes(cond.type.toLowerCase()));
        if (condIndex !== -1) {
          const removed = targetAlly.status_conditions.splice(condIndex, 1)[0];
          statusUpdates[targetAlly.id] = targetAlly.status_conditions;
          const abName = formatAbilityName(c.ability?.name || c.custom_ability?.name || c.ability_id || 'Healer');
          nextLogs.push(`💖 ${logName}'s ${abName} cured ${targetAlly.name}'s ${removed.type}!`);
        }
      }
    }

    const conditions = c.status_conditions || [];
    for (const cond of conditions) {
      const type = cond.type.toLowerCase();
      if (['badly poisoned', 'bad_poison'].includes(type) && c.current_hp > 0) {
        cond.turns_active = (cond.turns_active || 0) + 1;
        statusChanged = true;
      }
      
      const rules = StatusMechanics[type];
      if (rules && rules.length > 0 && c.current_hp > 0) {
        const res = RuleInterpreter.evaluate('on_turn_end', rules, {
          attacker: c,
          activeCombatants: activeStates,
          session,
          dmOverrides,
          actionDetails: { turnsActive: cond.turns_active || 0 }
        });
        if (res.hpUpdates[c.id] !== undefined) {
          c.current_hp = res.hpUpdates[c.id];
          hpChanged = true;
        }
        applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
      }
    }

    if (hpChanged) {
      hpUpdates[c.id] = c.current_hp;
    }
    if (statusChanged) {
      statusUpdates[c.id] = c.status_conditions;
    }

    if (c.current_hp === 0) {
      nextLogs.push(`💀 ${logName} fainted!`);
      if (!pendingFaints.some(f => f.pokemonId === c.id)) {
        pendingFaints.push({
          pokemonId: c.id,
          name: logName,
          side: c.side,
          ownerId: c.owner_id || ''
        });
      }
    }
  }

  for (const c of activeStates) {
    applyActiveFormShifts(c, session.field_effects?.weather || 'Clear', nextLogs, hpUpdates);
  }

  for (const c of activeStates) {
    delete c.just_switched_in;
    const orig = combatantsAll.find(o => o.id === c.id);
    if (orig) {
      delete orig.just_switched_in;
    }
  }

  const sessionUpdates: any = {
    queued_actions: {},
    active_pokemon_ids: nextActiveIds,
    field_effects: session.field_effects
  };

  const allReplacements = [...pendingFaints, ...pendingPivots];
  if (allReplacements.length > 0) {
    sessionUpdates.phase = 'REPLACEMENT';
    sessionUpdates.replacement_queue = [...(session.replacement_queue || []), ...allReplacements];
    sessionUpdates.replacement_info = sessionUpdates.replacement_queue[0];
  } else {
    sessionUpdates.phase = 'ACTION_SELECTION';
    sessionUpdates.round = (session.round || 1) + 1;
    
    // Update turn order
    const nextTurnOrder = activeStates.map((c: any) => {
      const score = getInitiativeScore(c, isTrickRoom, { session });
      return { id: c.id, initiative: score };
    }).sort((a: any, b: any) => b.initiative - a.initiative);

    sessionUpdates.turn_order = nextTurnOrder;
    sessionUpdates.current_turn_index = 0;
  }

  return {
    logs: nextLogs,
    hpUpdates,
    statusUpdates,
    statStageUpdates,
    sessionUpdates,
    updatedCombatants: [...activeStates, ...switchedOutClones]
  };
}
