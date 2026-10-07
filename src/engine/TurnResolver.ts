import { calculateTurnPreview } from './TurnPreviewCalculator';
import { buildTurnOrder, getEffectiveSpeed, isSpeedReversed, speedContext } from './turnOrder';
import {
  doesCombatantSuppressWeather,
  doesCombatantTrapOpponents,
  formatAbilityName,
  isImmuneToStatus,
  checkDynamicProperty,
  resolveCustomAbilityLog
} from './CombatantProperties';

import { evaluateAllConditions, broadcastBattleEvent, runRules } from './rules/RuleEvaluator';

import { getAbilityTriggers, getItemTriggers } from './rules/triggers';
import { weatherMatches, isMajorStatus, statusId } from './rules/ruleHelpers';
import { WeatherMechanics, TerrainMechanics } from './data/fields';
import { StatusMechanics, StatusDurations } from './data/statuses';
import { TrainerSkillMechanics } from './data/skills';

// Shared and sub-module imports
import {
  applyRuleUpdates,
  applyActiveFormShifts,
  revertCombatantState,
  handleEntryFieldResolution,
  maintainStrongWeather,
  tickFieldEffect
} from './turn/TurnShared';

import { checkImmobilization } from './turn/TurnImmobilization';
import { executeMoveAction } from './turn/TurnMoveExecutor';
import { recordRolls, rollFor, type Roll } from './rolls';
import { withShowdownData } from './psMoves';

interface TurnResolutionResult {
  logs: string[];
  hpUpdates: Record<string, number>;
  statusUpdates: Record<string, any[]>;
  statStageUpdates: Record<string, Record<string, number>>;
  sessionUpdates: any;
  updatedCombatants?: any[];
  /** Every roll this turn asked the table for. If any is unanswered (see unansweredRolls), don't save the result. */
  rolls: Roll[];
}

/**
 * Resolves a round. Never rolls: each chance event is a rollFor answered from dmOverrides. Run it on copies
 * first (dryRunTurn) to list the rolls the turn needs, and only save a result whose rolls are all answered.
 */
export function resolveTurn(
  activeCombatants: any[],
  combatantsAll: any[],
  session: any,
  dmOverrides: Record<string, any>
): TurnResolutionResult {
  // Switch-ins first: leads at battle start and Pokémon sent in after a faint enter before this turn's moves
  const entered = JSON.parse(JSON.stringify(activeCombatants));
  const entry = recordRolls(dmOverrides, () => resolvePendingEntries(entered, session));
  // The preview only orders actions and picks targets; it must not ask for rolls itself.
  const { previewActions } = calculateTurnPreview(
    entered,
    session.queued_actions || {},
    isSpeedReversed(session, entered),
    dmOverrides,
    session,
    combatantsAll
  );
  const { result, rolls } = recordRolls(dmOverrides, () => runTurn(previewActions, entered, combatantsAll, session, dmOverrides, entry.result));
  return { ...result, rolls: [...entry.rolls, ...rolls.filter(r => !entry.rolls.some(e => e.key === r.key))] };
}

/** Conditions that end without a message (PS flinch and Protect have no -end line). */
const isSilentEnd = (type: string) => statusId(type) === 'flinch' || /protect/i.test(type);

type EntryResult = Pick<TurnResolutionResult, 'logs' | 'hpUpdates' | 'statusUpdates' | 'statStageUpdates'>;

/**
 * Switch-in effects for the active Pokémon that haven't entered the field yet (no turns_on_field: the leads at battle
 * start, a replacement sent in after a faint, a Pokémon the DM deployed): hazards, then their on_enter_field rules
 * (Intimidate, Download, weather and terrain setters, Trace, Imposter...). PS sim/battle.ts runAction 'start' switches
 * every lead in, and sim/battle-actions.ts runSwitch runs all their SwitchIn handlers in one speed-sorted pass
 * (fieldEvent('SwitchIn'); Trick Room reverses it), so the slower weather setter's weather stays.
 */
export function resolvePendingEntries(activeStates: any[], session: any): EntryResult {
  const out: EntryResult = { logs: [], hpUpdates: {}, statusUpdates: {}, statStageUpdates: {} };
  // A strong weather whose source fainted last turn ends before the replacements come in
  maintainStrongWeather(session, activeStates, out.logs);
  const pending = activeStates.filter(c => c.current_hp > 0 && c.turns_on_field === undefined);
  if (pending.length === 0) return out;
  const ctx = speedContext(session, activeStates);
  pending.sort((a, b) => getEffectiveSpeed(b, ctx) - getEffectiveSpeed(a, ctx));
  if (isSpeedReversed(session, activeStates)) pending.reverse();
  for (const c of pending) {
    handleEntryFieldResolution(c, activeStates, session, out.hpUpdates, out.statusUpdates, out.statStageUpdates, out.logs);
  }
  return out;
}

/** resolveTurn on copies, so nothing on the page changes: use its `rolls` to ask the DM before executing. */
export function dryRunTurn(activeCombatants: any[], combatantsAll: any[], session: any, dmOverrides: Record<string, any>): Roll[] {
  const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v ?? null));
  return resolveTurn(copy(activeCombatants), copy(combatantsAll), copy(session), dmOverrides).rolls;
}

function runTurn(
  previewActions: any[],
  activeCombatants: any[],
  combatantsAll: any[],
  session: any,
  dmOverrides: Record<string, any>,
  entry: EntryResult
): Omit<TurnResolutionResult, 'rolls'> {
  const engineContext = { session, battleEngine: { weather: session.field_effects?.weather || 'Clear', combatants: activeCombatants } };

  const nextLogs: string[] = [...entry.logs];
  const hpUpdates: Record<string, number> = { ...entry.hpUpdates };
  const statusUpdates: Record<string, any[]> = { ...entry.statusUpdates };
  const statStageUpdates: Record<string, Record<string, number>> = { ...entry.statStageUpdates };
  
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
    for (const rules of [getAbilityTriggers(c), getItemTriggers(c)]) {
      const res = runRules('on_turn_start', rules, { attacker: c, activeCombatants: activeStates, session });
      applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
    }
    // Run trainer skills / perks triggers
    const trainerPerks = c.active_perks || [];
    for (const perkName of trainerPerks) {
      const rules = TrainerSkillMechanics[perkName.toLowerCase()];
      if (rules && rules.length > 0) {
        const res = runRules('on_turn_start', rules, { attacker: c, activeCombatants: activeStates, session });
        applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
      }
    }
  }

  // Who still has an action this turn (PS queue.willMove: Taunt/Encore last a turn longer on a Pokémon that has
  // already acted, Disable a turn shorter on one still to move). Cleared before the turn ends.
  for (const preview of previewActions) {
    const c = findActive(preview.pokemonId);
    if (c) c.pending_action = true;
  }

  for (const preview of previewActions) {
    const actor = findActive(preview.pokemonId);
    if (actor) delete actor.pending_action;
    if (!actor || actor.current_hp === 0) continue;
    actor.has_acted = true;

    const actorLogName = actor.name || actor.species_id;

    // Encore (PS encore.condition onOverrideAction): the Pokémon uses the encored move instead
    const encore = actor.status_conditions?.find((s: any) => statusId(s.type) === 'encore' && s.move);
    if (preview.type === 'FIGHT' && encore && preview.actionDetails?.moveName !== encore.move && actor.moves_details?.[encore.move]) {
      nextLogs.push(`🎶 ${actorLogName} must use ${encore.move.replace(/-/g, ' ')} because of Encore!`);
      preview.actionDetails = { ...preview.actionDetails, moveName: encore.move };
    }

    // 1. Resolve Pre-Move Volatile Checks from overrides
    let isImmobilized = false;

    // Only run volatile/immobilization checks if executing a FIGHT action
    if (preview.type === 'FIGHT') {
      // Clear Destiny Bond if taking a new action
      if (actor.status_conditions) {
        actor.status_conditions = actor.status_conditions.filter((s: any) => s.type !== 'destiny_bond');
        statusUpdates[actor.id] = actor.status_conditions;
      }

      const moveName = preview.actionDetails?.moveName;
      const move = moveName ? withShowdownData({ name: moveName, ...(actor.moves_details?.[moveName] || {}) }) : undefined;
      isImmobilized = checkImmobilization(actor, activeStates, session, dmOverrides, hpUpdates, statusUpdates, statStageUpdates, nextLogs, move);
    }

    if (isImmobilized) continue;

    if (preview.type === 'SWITCH' && preview.actionDetails.newPokemonId) {
      const isGhost = actor.types?.some((t: string) => t.toLowerCase() === 'ghost');
      const opponent = activeStates.find((c: any) => c.side !== actor.side);
      const hasShadowTagSelf = doesCombatantTrapOpponents(actor, engineContext, opponent);
      let isTrapped = false;
      // A binding move holds it while its user is on the field (PS partiallytrapped.onTrapPokemon: source.isActive);
      // a status says so with a prevents_switch passive
      const binding = (actor.status_conditions || []).find((s: any) =>
        (StatusMechanics[String(s.type).toLowerCase()] || []).some(r => r.event?.id === 'passive' && r.actions?.some(a => a.id === 'prevents_switch')) &&
        (!s.source_id || activeStates.some((o: any) => o.id === s.source_id && o.current_hp > 0)));
      if (binding && !isGhost && !checkDynamicProperty(actor, engineContext, 'can_bypass_trapping')) {
        isTrapped = true;
        nextLogs.push(`❌ ${actorLogName} is ${binding.type.toLowerCase()} and cannot switch!`);
      }
      if (!isTrapped && !isGhost && !hasShadowTagSelf && !checkDynamicProperty(actor, engineContext, 'can_bypass_trapping')) {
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
        nextLogs
      );
    }
    maintainStrongWeather(session, activeStates, nextLogs);
  }

  // E. ROUND-END ENVIRONMENTAL & STATUS TICKS
  // Weather counts down first: on its last turn it ends before dealing damage (PS onFieldResidualOrder 1)
  tickFieldEffect(session, 'weather', nextLogs);
  const hasWeatherSuppression = activeStates.some((c: any) => doesCombatantSuppressWeather(c, engineContext));
  const effectiveWeather = hasWeatherSuppression ? 'clear' : (session.field_effects?.weather || 'clear').toLowerCase();

  // End-of-turn effects resolve in speed order (reversed under Trick Room)
  const speedCtx = speedContext(session, activeStates);
  const endOfTurnOrder = [...activeStates].sort((a: any, b: any) => getEffectiveSpeed(b, speedCtx) - getEffectiveSpeed(a, speedCtx));
  if (isSpeedReversed(session, activeStates)) endOfTurnOrder.reverse();

  for (const c of endOfTurnOrder) {
    if (c.current_hp === 0) continue;

    const logName = c.name || c.species_id;
    let hpChanged = false;
    let statusChanged = false;

    c.turns_on_field = (c.turns_on_field || 0) + 1;

    // Generic expiration/transition check for passive rules containing a check_turns_on_field condition
    const prevC = { ...c, turns_on_field: c.turns_on_field - 1 };
    const abTriggers = getAbilityTriggers(c);
    const allTriggers = [...abTriggers, ...getItemTriggers(c)];
    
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
    const itemRes = runRules('on_turn_end', getItemTriggers(c), { attacker: c, activeCombatants: activeStates, session, dmOverrides });
    applyRuleUpdates(itemRes, hpUpdates, statusUpdates, statStageUpdates, nextLogs);

    // Run trainer skills / perks triggers
    const trainerPerks = c.active_perks || [];
    for (const perkName of trainerPerks) {
      const rules = TrainerSkillMechanics[perkName.toLowerCase()];
      if (rules && rules.length > 0) {
        const ctx = { attacker: c, activeCombatants: activeStates, session, dmOverrides };
        const res = runRules('on_turn_end', rules, ctx);
        applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
      }
    }

    // Run weather rules dynamically
    if (effectiveWeather && effectiveWeather !== 'clear') {
      const rules = WeatherMechanics[effectiveWeather.toLowerCase()];
      if (rules && rules.length > 0) {
        const ctx = { attacker: c, activeCombatants: activeStates, session, dmOverrides };
        const res = runRules('on_turn_end', rules, ctx);
        applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
      }
    }

    // Run terrain rules dynamically
    const activeTerrain = (session.field_effects?.terrain || '').toLowerCase();
    if (activeTerrain && activeTerrain !== 'none') {
      const rules = TerrainMechanics[activeTerrain];
      if (rules && rules.length > 0) {
        const ctx = { attacker: c, activeCombatants: activeStates, session, dmOverrides };
        const res = runRules('on_turn_end', rules, ctx);
        applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
      }
    }

    // Generic ability/held item/skills end-of-turn triggers
    if (c.current_hp > 0) {
      const res = runRules('on_turn_end', abTriggers, {
        attacker: c,
        activeCombatants: activeStates,
        session,
        dmOverrides
      });
      applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
    }

    // Cud Chew berry re-consumption
    if (c.cud_chew_berry && session.round === c.cud_chew_turn && c.current_hp > 0) {
      const originalBerry = c.cud_chew_berry;
      delete c.cud_chew_berry;
      delete c.cud_chew_turn;
      
      // The saved berry's official rules (the holder's current item may be something else by now)
      const rules = getItemTriggers({ held_item_id: originalBerry });
      if (rules.length > 0) {
        const rulesToRun = rules.map((r: any) => ({ ...r, conditions: [] }));
        const res = runRules('on_hp_drops_below', rulesToRun, { attacker: c, activeCombatants: activeStates, session });
        applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
        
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
      const isSun = weatherMatches(effectiveWeather, 'sun');
      if (rollFor(`harvest_${c.id}`, `${logName}'s Harvest restores its berry?`, { chance: isSun ? 100 : 50 })) {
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
      if (alliesWithStatus.length > 0 && rollFor(`healer_${c.id}`, `${logName}'s Healer cures an ally?`, { chance: 30 })) {
        const pick = rollFor(`healerTarget_${c.id}`, `Which ally does ${logName}'s Healer cure?`, {
          choices: alliesWithStatus.map((a: any) => ({ value: a.id, label: `${a.name || a.species_id} (${a.status_conditions.map((s: any) => s.type).join(', ')})` }))
        });
        const targetAlly = alliesWithStatus.find((a: any) => a.id === pick) || alliesWithStatus[0];
        // PS healer onResidual: cureStatus() = the major status
        const condIndex = targetAlly.status_conditions.findIndex((cond: any) => isMajorStatus(cond.type));
        if (condIndex !== -1) {
          const removed = targetAlly.status_conditions.splice(condIndex, 1)[0];
          statusUpdates[targetAlly.id] = targetAlly.status_conditions;
          const abName = formatAbilityName(c.ability?.name || c.custom_ability?.name || c.ability_id || 'Healer');
          nextLogs.push(`💖 ${logName}'s ${abName} cured ${targetAlly.name}'s ${removed.type}!`);
        }
      }
    }

    const conditions = c.status_conditions || [];
    for (const cond of [...conditions]) {
      const type = cond.type.toLowerCase();
      // PS sim/battle.ts fieldEvent('Residual'): `duration--`, and at 0 the condition ends instead of acting
      const lengthSpec = StatusDurations[statusId(cond.type)];
      // PS partiallytrapped.onResidual: its source has left the field -> it ends silently
      if (lengthSpec?.ends_with_source && cond.source_id && !activeStates.some((o: any) => o.id === cond.source_id && o.current_hp > 0)) {
        c.status_conditions = c.status_conditions.filter((s: any) => s !== cond);
        statusChanged = true;
        continue;
      }
      if (typeof cond.turns_left === 'number' && !lengthSpec?.before_move) {
        cond.turns_left -= 1;
        statusChanged = true;
        if (cond.turns_left <= 0) {
          c.status_conditions = c.status_conditions.filter((s: any) => s !== cond);
          if (lengthSpec?.end_text) nextLogs.push(lengthSpec.end_text.replace(/\[name\]/g, logName));
          else if (!isSilentEnd(cond.type)) nextLogs.push(`💨 ${logName} is no longer affected by ${cond.type}.`);
          continue;
        }
      }
      // turns_active counts its end-of-turn ticks ([status.turns_active]: the toxic stage, PS tox.onResidual stage++)
      if (c.current_hp > 0) {
        cond.turns_active = (cond.turns_active || 0) + 1;
        statusChanged = true;
      }
      
      const rules = StatusMechanics[type];
      if (rules && rules.length > 0 && c.current_hp > 0) {
        const res = runRules('on_turn_end', rules, {
          attacker: c,
          activeCombatants: activeStates,
          session,
          dmOverrides,
          statusEntry: cond,
          actionDetails: { turnsActive: cond.turns_active || 0 }
        });
        if (res.hpUpdates[c.id] !== undefined) {
          c.current_hp = res.hpUpdates[c.id];
          hpChanged = true;
        }
        applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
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

  // Rooms, then terrain, count down after every Pokémon's end-of-turn effects (PS onFieldResidualOrder 27)
  maintainStrongWeather(session, activeStates, nextLogs);
  tickFieldEffect(session, 'room', nextLogs);
  tickFieldEffect(session, 'terrain', nextLogs);

  for (const c of activeStates) {
    applyActiveFormShifts(c, session.field_effects?.weather || 'Clear', nextLogs, hpUpdates);
  }

  for (const c of [...activeStates, ...switchedOutClones]) {
    delete c.pending_action;
    delete c.has_acted;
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
    
    sessionUpdates.turn_order = buildTurnOrder(activeStates, session);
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
