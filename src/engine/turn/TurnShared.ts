import { broadcastBattleEvent, evaluateAllConditions } from '../rules/RuleEvaluator';
import { RuleInterpreter } from '../RuleInterpreter';
import {
  formatAbilityName,
  checkDynamicProperty,
  resolveCustomAbilityLog
} from '../CombatantProperties';

import { MoveMechanics } from '../data/MoveMechanics';
import { AbilityMechanics } from '../data/abilities';
import { ItemMechanics } from '../data/items';
import { WeatherMechanics, TerrainMechanics, HazardMechanics, RoomMechanics } from '../data/fields';

export function getSpAtk(stages: any): number {
  return stages['special-attack'] ?? stages['special_attack'] ?? stages['sp-atk'] ?? stages['sp. atk'] ?? 0;
}

export function setSpAtk(stages: any, val: number) {
  if (stages['special-attack'] !== undefined) stages['special-attack'] = val;
  else if (stages['special_attack'] !== undefined) stages['special_attack'] = val;
  else if (stages['sp-atk'] !== undefined) stages['sp-atk'] = val;
  else if (stages['sp. atk'] !== undefined) stages['sp. atk'] = val;
  else stages['special-attack'] = val;
}

export function getSpDef(stages: any): number {
  return stages['special-defense'] ?? stages['special_defense'] ?? stages['sp-def'] ?? stages['sp. def'] ?? 0;
}

export function setSpDef(stages: any, val: number) {
  if (stages['special-defense'] !== undefined) stages['special-defense'] = val;
  else if (stages['special_defense'] !== undefined) stages['special_defense'] = val;
  else if (stages['sp-def'] !== undefined) stages['sp-def'] = val;
  else if (stages['sp. def'] !== undefined) stages['sp. def'] = val;
  else stages['special-defense'] = val;
}

export function getMoveAction(moveName: string, actionId: string) {
  const moveLower = moveName.toLowerCase().replace(/ /g, '-').replace(/'/g, '');
  const rules = MoveMechanics[moveLower] || [];
  for (const rule of rules) {
    for (const action of rule.actions) {
      if (action.id === actionId) {
        return action;
      }
    }
  }
  return null;
}

export function checkFieldProperty(session: any, propertyName: string, activeCombatants: any[]): boolean {
  if (!session) return false;
  const fieldEffects = session.field_effects || {};
  
  const activeEffects: { name: string; type: 'weather' | 'terrain' | 'room' }[] = [];
  if (fieldEffects.weather && fieldEffects.weather.toLowerCase() !== 'clear') {
    activeEffects.push({ name: fieldEffects.weather.toLowerCase(), type: 'weather' });
  }
  if (fieldEffects.terrain && fieldEffects.terrain.toLowerCase() !== 'none') {
    activeEffects.push({ name: fieldEffects.terrain.toLowerCase(), type: 'terrain' });
  }
  const room = (fieldEffects.room || session.room || '').toLowerCase();
  if (room && room !== 'none') {
    activeEffects.push({ name: room, type: 'room' });
  }

  const context = { session, activeCombatants, battleEngine: { weather: fieldEffects.weather || 'Clear', combatants: activeCombatants } };
  for (const effect of activeEffects) {
    const mechanics = effect.type === 'weather' ? WeatherMechanics : (effect.type === 'terrain' ? TerrainMechanics : RoomMechanics);
    const rules = mechanics[effect.name] || [];
    for (const rule of rules) {
      if (rule.event?.id === 'passive') {
        if (evaluateAllConditions(rule.conditions, {} as any, context)) {
          for (const action of rule.actions || []) {
            if (action.id === propertyName) {
              return true;
            }
          }
        }
      }
    }
  }
  return false;
}

export function applyInterpreterResult(
  result: any,
  hpUpdates: any,
  statusUpdates: any,
  statStageUpdates: any,
  nextLogs: string[],
  activeCombatants?: any[]
) {
  if (!result) return;

  // 1. Handle old RuleInterpreter format (logs, hpUpdates, statusUpdates, statStageUpdates)
  if (result.logs) {
    nextLogs.push(...result.logs);
  }
  if (result.hpUpdates) {
    for (const [id, hp] of Object.entries(result.hpUpdates)) {
      hpUpdates[id] = hp;
      if (activeCombatants) {
        const c = activeCombatants.find(x => x.id === id);
        if (c) {
          c.current_hp = hp;
        }
      }
    }
  }
  if (result.statusUpdates) {
    for (const [id, stats] of Object.entries(result.statusUpdates)) {
      statusUpdates[id] = stats;
      if (activeCombatants) {
        const c = activeCombatants.find(x => x.id === id);
        if (c) {
          c.status_conditions = stats;
        }
      }
    }
  }
  if (result.statStageUpdates) {
    for (const [id, stages] of Object.entries(result.statStageUpdates)) {
      statStageUpdates[id] = stages;
      if (activeCombatants) {
        const c = activeCombatants.find(x => x.id === id);
        if (c) {
          c.stat_stages = stages;
        }
      }
    }
  }

  // 2. Handle new RuleEvaluator format (badges, damageDealt, healingApplied, statModifications, statusApplications, formChanges)
  if (result.badges && result.badges.length > 0) {
    nextLogs.push(...result.badges);
  }

  if (activeCombatants) {
    if (result.damageDealt) {
      for (const dmg of result.damageDealt) {
        const c = activeCombatants.find(x => x.id === dmg.targetId);
        if (c) {
          hpUpdates[c.id] = c.current_hp;
        }
      }
    }
    if (result.healingApplied) {
      for (const heal of result.healingApplied) {
        const c = activeCombatants.find(x => x.id === heal.targetId);
        if (c) {
          hpUpdates[c.id] = c.current_hp;
          const targetLogName = c.name || c.species_id;
          nextLogs.push(`💚 ${targetLogName} restored ${heal.amount} HP!`);
        }
      }
    }
    if (result.statModifications) {
      for (const mod of result.statModifications) {
        const c = activeCombatants.find(x => x.id === mod.targetId);
        if (c) {
          statStageUpdates[c.id] = { ...(c.stat_stages || {}) };
        }
      }
    }
    if (result.statusApplications) {
      for (const app of result.statusApplications) {
        const c = activeCombatants.find(x => x.id === app.targetId);
        if (c) {
          statusUpdates[c.id] = c.status_conditions.map((s: any) => ({
            type: s.type,
            turns_active: s.turns_active !== undefined ? s.turns_active : 0
          }));
        }
      }
    }
    if (result.formChanges) {
      for (const fc of result.formChanges) {
        const c = activeCombatants.find(x => x.id === fc.targetId);
        if (c) {
          hpUpdates[c.id] = c.current_hp;
        }
      }
    }
  }
}

export function applyActiveFormShifts(c: any, weather: string, nextLogs: string[], hpUpdates?: any, activeStates?: any[], session?: any) {
  if (!c || c.current_hp <= 0) return;

  const mockEngine = {
    combatants: activeStates || [c]
  };
  const contextSession = session || { field_effects: { weather } };
  const engineContext = {
    session: contextSession,
    battleEngine: {
      weather: weather,
      combatants: activeStates || [c]
    }
  };

  // Restore Ice Face dynamically if in Snow/Hail and species is broken (-noice)
  if (checkDynamicProperty(c, engineContext, 'ice_face_active') && c.species_id.endsWith('-noice') && ['snow', 'hail'].includes(weather.toLowerCase())) {
    c.species_id = c.species_id.replace('-noice', '');
    if (c.original_stats !== undefined) {
      c.base_stats = { ...c.original_stats };
      delete c.original_stats;
    }
    if (c.stats && c.original_stats_calculated !== undefined) {
      c.stats = { ...c.original_stats_calculated };
      delete c.original_stats_calculated;
    }
    const cLogName = c.name || c.species_id;
    const abName = formatAbilityName(c.ability?.name || c.custom_ability?.name || c.ability_id || 'Ice Face');
    nextLogs.push(`❄️ ${cLogName}'s ${abName} restored its ice mask!`);
  }

  const abId = c.ability_id?.toLowerCase() || '';
  if (!abId) return;

  const list = activeStates || [c];
  const originalHPs: Record<string, number> = {};
  for (const combatant of list) {
    originalHPs[combatant.id] = combatant.current_hp;
  }

  const results = broadcastBattleEvent(mockEngine, 'on_form_shift', {
    attacker: c,
    target: c,
    defender: c,
    activeCombatants: activeStates || [c],
    session: contextSession
  });

  for (const res of results) {
    if (res.badges && res.badges.length > 0) {
      nextLogs.push(...res.badges);
    }
  }

  if (hpUpdates) {
    for (const combatant of list) {
      if (combatant.current_hp !== originalHPs[combatant.id]) {
        hpUpdates[combatant.id] = combatant.current_hp;
      }
    }
  }
}

export function checkAndTriggerHPMilestones(
  c: any,
  activeStates: any[],
  session: any,
  hpUpdates: any,
  statusUpdates: any,
  statStageUpdates: any,
  nextLogs: string[],
  previousHp?: number,
  isTargetOfMoveDamage?: boolean,
  pendingPivots?: any[],
  forceDeferred?: boolean,
  move?: any
) {
  if (!c || c.current_hp <= 0) return;
  const pct = (c.current_hp / c.max_hp) * 100;
  const prevPct = previousHp !== undefined ? (previousHp / c.max_hp) * 100 : undefined;

  const engineContext = {
    session,
    battleEngine: {
      weather: session.field_effects?.weather || 'Clear',
      combatants: activeStates
    }
  };

  // 1. Held Item HP Drops
  if (!forceDeferred && c.held_item_id && !c.held_item_consumed) {
    const originalItem = c.held_item_id;
    const isBerry = originalItem.toLowerCase().endsWith('-berry');
    let isBlocked = false;
    if (isBerry) {
      const hasUnnerve = activeStates.some((opp: any) =>
        opp.side !== c.side && opp.current_hp > 0 && checkDynamicProperty(opp, engineContext, 'block_berry_consumption')
      );
      if (hasUnnerve) {
        isBlocked = true;
      }
    }
    const customRules = c.held_item?.triggers || [];
    const rules = isBlocked ? [] : (customRules.length > 0 ? customRules : (ItemMechanics[originalItem.toLowerCase()] || []));

    if (rules.length > 0) {
      const rulesToRun = rules.filter((r: any) => {
        if (r.event?.id === 'on_hp_drops_below') {
          const threshold = r.event.parameters?.threshold || 50;
          let finalThreshold = threshold;
          if (threshold === 25 && checkDynamicProperty(c, engineContext, 'gluttony_active')) {
            finalThreshold = 50;
          }
          if (prevPct !== undefined) {
            return prevPct > finalThreshold && pct <= finalThreshold;
          }
          return pct <= finalThreshold;
        }
        return false;
      });

      if (rulesToRun.length > 0) {
        const res = RuleInterpreter.evaluate('on_hp_drops_below', rulesToRun, { attacker: c, activeCombatants: activeStates, session });
        applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);

        if (c.held_item_consumed && isBerry) {
          if (checkDynamicProperty(c, engineContext, 'cheek_pouch_active')) {
            const cheekHeal = Math.floor(c.max_hp * 0.33);
            c.current_hp = Math.min(c.max_hp, c.current_hp + cheekHeal);
            hpUpdates[c.id] = c.current_hp;
            const abName = formatAbilityName(c.ability?.name || c.custom_ability?.name || c.ability_id || 'Cheek Pouch');
            nextLogs.push(`🐹 ${abName} restored additional HP! (+${cheekHeal} HP)`);
          }
          if (checkDynamicProperty(c, engineContext, 'cud_chew_active')) {
            c.cud_chew_berry = originalItem;
            c.cud_chew_turn = (session.round || 1) + 1;
            const abName = formatAbilityName(c.ability?.name || c.custom_ability?.name || c.ability_id || 'Cud Chew');
            nextLogs.push(`🐮 ${c.name} saved the digested ${formatAbilityName(originalItem)} for later with ${abName}!`);
          }
        }
      }
    }
  }

  // 2. Emergency Exit / Wimp Out HP Drops
  if (!forceDeferred && checkDynamicProperty(c, engineContext, 'emergency_exit_active')) {
    if (pct <= 50 && (prevPct === undefined || prevPct > 50)) {
      if (pendingPivots && !pendingPivots.some((p: any) => p.pokemonId === c.id)) {
        pendingPivots.push({
          pokemonId: c.id,
          name: c.name,
          side: c.side,
          ownerId: c.owner_id,
          reason: 'emergency-exit',
          statStages: { ...c.stat_stages },
          substituteHp: c.substitute_hp
        });
        const abName = formatAbilityName(c.ability?.name || c.custom_ability?.name || c.ability_id || 'Emergency Exit');
        nextLogs.push(`🏃 ${c.name}'s ${abName} activated! It prepared to pivot out!`);
      }
    }
  }

  // 3. Ability HP Drops (e.g. Berserk, Anger Shell)
  if (isTargetOfMoveDamage) {
    const abId = c.ability_id?.toLowerCase() || '';
    if (abId) {
      if (abId === 'anger-shell' && c.anger_shell_triggered) {
        return;
      }
      const customAbilityRules = c.custom_ability?.triggers || c.ability?.triggers || [];
      const abRules = customAbilityRules.length > 0 ? customAbilityRules : (AbilityMechanics[abId] || []);

      if (abRules.length > 0) {
        const rulesToRun = abRules.filter((r: any) => {
          if (r.event?.id === 'on_hp_drops_below') {
            const isDeferred = r.event.parameters?.defer_until_move_ends === 'True';
            if (isDeferred !== !!forceDeferred) return false;

            const threshold = r.event.parameters?.threshold || 50;
            if (prevPct !== undefined) {
              return prevPct > threshold && pct <= threshold;
            }
            return pct <= threshold;
          }
          return false;
        });

        if (rulesToRun.length > 0) {
          if (abId === 'anger-shell') {
            c.anger_shell_triggered = true;
          }
          const res = RuleInterpreter.evaluate('on_hp_drops_below', rulesToRun, {
            attacker: c,
            activeCombatants: activeStates,
            session,
            move: move
          });
          applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
        }
      }
    }
  }
}

export function checkAndTriggerStatDropMilestones(
  c: any,
  activeStates: any[],
  session: any,
  hpUpdates: any,
  statusUpdates: any,
  statStageUpdates: any,
  nextLogs: string[]
) {
  if (!c || c.current_hp <= 0) return;

  // 1. Defiant & Competitive (only on opponent-caused drops)
  if (c.stat_dropped_by_opponent) {
    delete c.stat_dropped_by_opponent;

    const engineContext = { session, battleEngine: { weather: session.field_effects?.weather || 'Clear', combatants: activeStates } };
    const hasDefiant = checkDynamicProperty(c, engineContext, 'defiant_trigger');
    const hasCompetitive = checkDynamicProperty(c, engineContext, 'competitive_trigger');

    if (hasDefiant) {
      const res = RuleInterpreter.evaluate('on_stat_drop', [
        {
          event: { id: 'on_stat_drop', parameters: {} },
          conditions: [],
          actions: [
            {
              id: 'modify_stat',
              parameters: {
                target: 'self',
                stat: 'Attack',
                stages: 2,
                source: 'defiant'
              }
            }
          ]
        }
      ], {
        attacker: c,
        target: c,
        activeCombatants: activeStates,
        session
      });
      applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
    }

    if (hasCompetitive) {
      const res = RuleInterpreter.evaluate('on_stat_drop', [
        {
          event: { id: 'on_stat_drop', parameters: {} },
          conditions: [],
          actions: [
            {
              id: 'modify_stat',
              parameters: {
                target: 'self',
                stat: 'special-attack',
                stages: 2,
                source: 'competitive'
              }
            }
          ]
        }
      ], {
        attacker: c,
        target: c,
        activeCombatants: activeStates,
        session
      });
      applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
    }

    // Evaluate custom on_stat_drop triggers from the combatant's ability
    const abId = c.ability_id?.toLowerCase() || '';
    const fallbackTriggers = abId ? (AbilityMechanics[abId] || []) : [];
    const abTriggers = c.custom_ability?.triggers || c.ability?.triggers || fallbackTriggers;
    const customOnStatDropRules = abTriggers.filter((r: any) => r.event?.id === 'on_stat_drop');
    if (customOnStatDropRules.length > 0) {
      const res = RuleInterpreter.evaluate('on_stat_drop', customOnStatDropRules, {
        attacker: c,
        target: c,
        activeCombatants: activeStates,
        session
      });
      applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
    }
  }

  // 2. White Herb (only on active stat drops)
  if (c.stat_was_lowered) {
    delete c.stat_was_lowered;

    if (c.held_item_id && !c.held_item_consumed) {
      const originalItem = c.held_item_id.toLowerCase();
      const customRules = c.held_item?.triggers || [];
      const rules = customRules.length > 0 ? customRules : (ItemMechanics[originalItem] || []);

      if (rules.length > 0) {
        const rulesToRun = rules.filter((r: any) => r.event?.id === 'on_stat_drop');
        if (rulesToRun.length > 0) {
          const res = RuleInterpreter.evaluate('on_stat_drop', rulesToRun, {
            attacker: c,
            target: c,
            activeCombatants: activeStates,
            session
          });
          applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
        }
      }
    }
  }
}

export function getActiveHazardsForSide(side: 'player' | 'opponent', session: any): string[] {
  const hazardsObj = side === 'player' ? session?.field_effects?.playerHazards : session?.field_effects?.opponentHazards;
  if (!hazardsObj) return [];
  return Object.entries(hazardsObj)
    .filter(([_, active]) => active === true)
    .map(([hazardName]) => hazardName);
}

export function revertCombatantState(combatant: any) {
  if (!combatant) return;

  // Zero to Hero form change when switching out
  if (combatant.species_id === 'palafin-zero' &&
      checkDynamicProperty(combatant, null, 'form_change_on_switch_out')) {
    const targetForm = 'palafin-hero';
    const formStats = combatant.form_stats?.[targetForm];
    if (formStats) {
      if (combatant.original_stats === undefined) {
        combatant.original_stats = { ...combatant.base_stats };
      }
      if (combatant.original_sprite === undefined) {
        combatant.original_sprite = combatant.sprite_url;
      }
      if (combatant.original_types === undefined) {
        combatant.original_types = [...(combatant.types || [])];
      }
      combatant.species_id = targetForm;
      combatant.base_stats = { ...formStats.base_stats };
      combatant.types = [...formStats.types];
      combatant.sprite_url = formStats.sprite_url;
      if (combatant.stats) {
        combatant.stats = { ...combatant.base_stats };
      }
    }
  }
  
  if (combatant.original_ability_id !== undefined) {
    combatant.ability_id = combatant.original_ability_id;
    delete combatant.original_ability_id;
  }
  if (combatant.original_moves_details !== undefined) {
    combatant.moves_details = combatant.original_moves_details;
    delete combatant.original_moves_details;
  }
  if (combatant.original_stats !== undefined) {
    combatant.base_stats = combatant.original_stats;
    delete combatant.original_stats;
  }
  if (combatant.original_types !== undefined) {
    combatant.types = combatant.original_types;
    delete combatant.original_types;
  }
  if ('original_sprite' in combatant) {
    if (combatant.original_sprite === undefined || combatant.original_sprite === null) {
      delete combatant.sprite_url;
    } else {
      combatant.sprite_url = combatant.original_sprite;
    }
    delete combatant.original_sprite;
  }
  
  if (combatant.illusion_active) {
    combatant.illusion_active = false;
  }
  
  // Clear temporary properties
  delete combatant.type_changed_this_switch;
  delete combatant.turns_on_field;
  delete combatant.slow_start_ended_log;
  delete combatant.truant_turn;
  delete combatant.illusion_target_id;
  delete combatant.illusion_target_name;
  delete combatant.first_move_used;
  
  delete combatant.just_switched_in;
}

export function handleEntryFieldResolution(
  inCombatant: any,
  activeStates: any[],
  session: any,
  hpUpdates: any,
  statusUpdates: any,
  statStageUpdates: any,
  nextLogs: string[]
) {
  if (!inCombatant) return;

  // Set transient CAP Mountaineer just_switched_in flag
  inCombatant.just_switched_in = true;

  // Initialize active turns on field
  inCombatant.turns_on_field = 0;
  inCombatant.slow_start_ended_log = false;

  const side = inCombatant.side || 'player';
  const engineContext = {
    session,
    battleEngine: {
      weather: session?.field_effects?.weather || 'Clear',
      terrain: session?.field_effects?.terrain || 'none',
      combatants: activeStates
    }
  };

  // Illusion active entry disguise
  const hasIllusion = checkDynamicProperty(inCombatant, engineContext, 'illusion_on_entry');
  if (hasIllusion) {
    const allies = activeStates.concat(session.combatants || []).filter(c => c.side === inCombatant.side && c.id !== inCombatant.id && c.current_hp > 0);
    if (allies.length > 0) {
      const lastAlly = allies[allies.length - 1];
      inCombatant.illusion_active = true;
      inCombatant.illusion_target_id = lastAlly.id;
      inCombatant.illusion_target_name = lastAlly.name || lastAlly.species_id;
      inCombatant.original_sprite = inCombatant.sprite_url;
      inCombatant.sprite_url = lastAlly.sprite_url;
      const msg = resolveCustomAbilityLog(inCombatant, 'illusion_disguise', '[name] disguised itself as [target]!', {
        '[name]': inCombatant.name,
        '[target]': lastAlly.name || lastAlly.species_id
      });
      nextLogs.push(msg);
    }
  }

  // Mimicry entry terrain check
  const isMimicry = checkDynamicProperty(inCombatant, engineContext, 'type_changes_with_terrain');
  if (isMimicry) {
    const activeTerrain = (session?.terrain || session?.field_effects?.terrain || 'none').toLowerCase();
    if (!inCombatant.original_types) {
      inCombatant.original_types = [...inCombatant.types];
    }
    const terrainTypeMap: Record<string, string> = {
      'electric': 'Electric',
      'grassy': 'Grass',
      'misty': 'Fairy',
      'psychic': 'Psychic'
    };
    if (terrainTypeMap[activeTerrain]) {
      inCombatant.types = [terrainTypeMap[activeTerrain]];
      const msg = resolveCustomAbilityLog(inCombatant, 'mimicry_type_change', "[name]'s Mimicry changed its type to [type] matching the Terrain!", {
        '[name]': inCombatant.name,
        '[type]': terrainTypeMap[activeTerrain]
      });
      nextLogs.push(msg);
    } else if (inCombatant.original_types) {
      inCombatant.types = [...inCombatant.original_types];
    }
  }

  const activeHazards = getActiveHazardsForSide(side, session);

  for (const hazard of activeHazards) {
    const bypassHazard = checkDynamicProperty(inCombatant, engineContext, 'bypass_hazard', { hazard: hazard.toLowerCase() });
    if (bypassHazard) {
      const abName = formatAbilityName(inCombatant.ability?.name || inCombatant.custom_ability?.name || inCombatant.ability_id);
      nextLogs.push(`🛡️ ${inCombatant.name}'s ${abName} avoids ${hazard.replace(/_/g, ' ')}!`);
      continue;
    }
    const rules = HazardMechanics[hazard.toLowerCase()];
    if (rules && rules.length > 0) {
      const res = RuleInterpreter.evaluate('on_enter_field', rules, { attacker: inCombatant, activeCombatants: activeStates, session, isHazard: true });
      applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
    }
  }

  // 2. Broadcast on_enter_field dynamic rules for inCombatant's ability
  if (inCombatant.current_hp > 0 && inCombatant.ability_id) {
    const mockEngine = {
      combatants: activeStates
    };
    const results = broadcastBattleEvent(mockEngine, 'on_enter_field', {
      attacker: inCombatant,
      target: inCombatant,
      defender: inCombatant,
      activeCombatants: activeStates,
      session
    });
    for (const res of results) {
      applyInterpreterResult(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
    }
  }

  checkAndTriggerStatDropMilestones(inCombatant, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
}

export function handleFaintAbilities(
  actor: any,
  faintedPokemon: any,
  activeCombatants: any[],
  statStageUpdates: Record<string, Record<string, number>>,
  nextLogs: string[],
  previousHp: number = 0,
  hpUpdates?: Record<string, number>,
  moveObj?: any,
  combatantsAll?: any[]
) {
  if (!faintedPokemon) return;

  // 1. Revert Ash-Greninja immediately upon fainting
  if (faintedPokemon.species_id?.toLowerCase() === 'greninja-ash') {
    faintedPokemon.species_id = 'greninja';
    faintedPokemon.cannot_battle_bond = true;
    if (faintedPokemon.original_stats) {
      faintedPokemon.base_stats = { ...faintedPokemon.original_stats };
      if (faintedPokemon.stats) {
        faintedPokemon.stats = { ...faintedPokemon.base_stats };
      }
      delete faintedPokemon.original_stats;
    }
    if (faintedPokemon.original_sprite) {
      faintedPokemon.sprite_url = faintedPokemon.original_sprite;
      delete faintedPokemon.original_sprite;
    }
    if (faintedPokemon.original_types) {
      faintedPokemon.types = [...faintedPokemon.original_types];
      delete faintedPokemon.original_types;
    }
    nextLogs.push(`💀 Ash-Greninja reverted to its original form and cannot transform again!`);
  }

  // 2. Battle Bond transformation on KO
  if (actor && actor.current_hp > 0 && faintedPokemon) {
    const abId = (actor.ability_id || '').toLowerCase().trim();
    const isBattleBond = abId === 'battle-bond';
    const isGreninja = (actor.species_id || '').toLowerCase().trim() === 'greninja';
    const isDamagingMove = moveObj && (moveObj.category || 'physical').toLowerCase() !== 'status';
    const canTransform = !actor.cannot_battle_bond;
    
    // Check if there are other conscious teammates on the fainted side (active or benched)
    const faintedSide = faintedPokemon.side;
    const activeAllies = activeCombatants.filter(c => c.side === faintedSide && c.id !== faintedPokemon.id && c.current_hp > 0);
    const benchedAllies = combatantsAll ? combatantsAll.filter(c => c.side === faintedSide && c.current_hp > 0 && !activeCombatants.some(ac => ac.id === c.id)) : [];
    const battleEnds = activeAllies.length === 0 && benchedAllies.length === 0;

    if (isBattleBond && isGreninja && isDamagingMove && canTransform && !battleEnds) {
      const targetForm = 'greninja-ash';
      const formStats = actor.form_stats?.[targetForm];
      
      if (formStats) {
        if (actor.original_stats === undefined) {
          actor.original_stats = { ...actor.base_stats };
        }
        if (actor.original_sprite === undefined) {
          actor.original_sprite = actor.sprite_url;
        }
        if (actor.original_types === undefined) {
          actor.original_types = [...(actor.types || [])];
        }
        
        actor.species_id = targetForm;
        actor.base_stats = { ...formStats.base_stats };
        actor.types = [...formStats.types];
        actor.sprite_url = formStats.sprite_url;
        if (actor.stats) {
          actor.stats = { ...actor.base_stats };
        }
        
        nextLogs.push(`✨ ${actor.name || actor.species_id} transformed into Ash-Greninja via Battle Bond!`);
      }
    }
  }

  const mockEngine = {
    combatants: activeCombatants
  };

  const results = broadcastBattleEvent(mockEngine, 'on_fainting', {
    attacker: actor || faintedPokemon,
    target: faintedPokemon,
    defender: faintedPokemon,
    damage_taken: previousHp,
    move: moveObj,
    actionDetails: {
      damageTaken: previousHp,
      move: moveObj
    }
  });

  for (const res of results) {
    applyInterpreterResult(res, hpUpdates || {}, {}, statStageUpdates, nextLogs, activeCombatants);
  }
}
