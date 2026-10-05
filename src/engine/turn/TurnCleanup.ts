import { doesCombatantSuppressWeather, resolveCustomAbilityLog, checkDynamicProperty, formatAbilityName } from '../CombatantProperties';
import { getEffectiveStat } from '../DamageCalculator';
import { getInitiativeScore } from '../turnOrder';
import { ItemMechanics } from '../data/items';
import { AbilityMechanics } from '../data/abilities';
import { WeatherMechanics, TerrainMechanics } from '../data/fields';
import { StatusMechanics } from '../data/statuses';
import { RuleInterpreter, type InterpreterContext } from '../RuleInterpreter';
import { applyInterpreterResult, checkFieldProperty } from './TurnShared';
import { evaluateAllConditions } from '../rules/RuleEvaluator';
import type { TurnResolutionResult } from '../TurnResolver';

export function resolveCleanupStep(
  activeCombatants: any[],
  session: any,
  dmOverrides: Record<string, any> = {}
): TurnResolutionResult {
  const engineContext = { session, battleEngine: { weather: session.field_effects?.weather || 'Clear', combatants: activeCombatants } };
  const hasWeatherSuppression = activeCombatants.some((c: any) => doesCombatantSuppressWeather(c, engineContext));
  const effectiveWeather = hasWeatherSuppression ? 'clear' : (session.field_effects?.weather || 'clear').toLowerCase();

  const nextLogs: string[] = [];
  const hpUpdates: Record<string, number> = {};
  const statusUpdates: Record<string, any[]> = {};
  const statStageUpdates: Record<string, Record<string, number>> = {};

  const pendingFaints: any[] = [];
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

  const activeStates = JSON.parse(JSON.stringify(activeCombatants));

  const getSpeed = (p: any) => {
    let speed = getEffectiveStat(p, 'speed');
    const isParalyzed = p.status_conditions?.some((cond: any) => 
      ['paralyzed', 'paralysis'].includes(cond.type.toLowerCase())
    );
    if (isParalyzed) {
      speed = Math.floor(speed * 0.5);
    }
    return speed;
  };

  const sortedStates = [...activeStates].sort((a, b) => getSpeed(b) - getSpeed(a));

  for (const c of sortedStates) {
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

    // Item turn-end triggers
    if (c.held_item_id) {
      const customRules = c.held_item?.triggers || [];
      const rules = customRules.length > 0 ? customRules : (ItemMechanics[c.held_item_id.toLowerCase()] || []);
      if (rules.length > 0) {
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
        if (res.hpUpdates && res.hpUpdates[c.id] !== undefined) {
          c.current_hp = res.hpUpdates[c.id];
          hpChanged = true;
        }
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
        if (res.hpUpdates && res.hpUpdates[c.id] !== undefined) {
          c.current_hp = res.hpUpdates[c.id];
          hpChanged = true;
        }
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

    // Status damage ticks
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
        applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
      }
    }

    if (hpChanged) hpUpdates[c.id] = c.current_hp;
    if (statusChanged) statusUpdates[c.id] = c.status_conditions;

    if (c.current_hp === 0) {
      nextLogs.push(`💀 ${logName} fainted!`);
      addPendingFaint(c.id, logName, c.side, c.owner_id);
    }
  }

  for (const c of activeStates) {
    delete c.just_switched_in;
  }

  const sessionUpdates: any = {
    queued_actions: {}
  };

  if (pendingFaints.length > 0) {
    sessionUpdates.phase = 'REPLACEMENT';
    sessionUpdates.replacement_queue = [...(session.replacement_queue || []), ...pendingFaints];
    sessionUpdates.replacement_info = sessionUpdates.replacement_queue[0];
    sessionUpdates.execution_phase = 'playback'; // Keep in playback so we finish cleanup after replacement resolves
  } else {
    sessionUpdates.execution_phase = 'planning';
    sessionUpdates.phase = 'ACTION_SELECTION';
    sessionUpdates.round = (session.round || 1) + 1;
    sessionUpdates.current_turn_index = 0;

    // Recalculate Turn Order
    const isTrickRoom = session?.field_effects?.trickRoom === true || checkFieldProperty(session, 'reverse_speed_order', activeStates);
    const nextTurnOrder = activeStates.map((c: any) => {
      const score = getInitiativeScore(c, isTrickRoom, { session });
      return { id: c.id, initiative: score };
    }).sort((a: any, b: any) => b.initiative - a.initiative);

    sessionUpdates.turn_order = nextTurnOrder;
  }

  return {
    logs: nextLogs,
    hpUpdates,
    statusUpdates,
    statStageUpdates,
    sessionUpdates,
    updatedCombatants: activeStates
  };
}
