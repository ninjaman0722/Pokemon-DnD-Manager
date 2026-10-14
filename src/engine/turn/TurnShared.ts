import { broadcastBattleEvent, evaluateAllConditions, itemUsedUp, runRules, suppressingSecondaries } from '../rules/RuleEvaluator';
import {
  formatAbilityName,
  checkDynamicProperty,
  getPassiveActionParameters,
  getMovePassiveParams,
  resolveCustomAbilityLog
} from '../CombatantProperties';

import { MoveMechanics } from '../data/MoveMechanics';
import { getAbilityTriggers, getItemTriggers } from '../rules/triggers';
import { formRevertsOn, revertForm } from '../formChange';
import { applyTransformation, transformationsOf } from '../transformations';
import { WeatherMechanics, TerrainMechanics, HazardMechanics, RoomMechanics, SideConditionMechanics, sideConditionsOf } from '../data/fields';
import { moveHasFlag, statusId, unmimic } from '../rules/ruleHelpers';

const isTrue = (v: unknown) => v === true || String(v).toLowerCase() === 'true';

/**
 * A strong weather (set_weather `strong`) lasts while its source is on the field: when the source has left or fainted,
 * another active Pokémon whose ability sets the same strong weather takes over, otherwise the weather ends
 * (PS data/abilities.ts desolateland / primordialsea / deltastream onEnd).
 */
export function maintainStrongWeather(session: any, activeStates: any[], nextLogs: string[]) {
  const field = session?.field_effects;
  if (!field?.weather_strong) return;
  const alive = activeStates.filter((c: any) => c.current_hp > 0);
  if (alive.some((c: any) => c.id === field.weather_source)) return;
  const same = (v: unknown) => String(v || '').toLowerCase().trim() === String(field.weather || '').toLowerCase().trim();
  const heir = alive.find((c: any) => getAbilityTriggers(c).some((r: any) =>
    r.actions?.some((a: any) => a.id === 'set_weather' && isTrue(a.parameters?.strong) && same(a.parameters?.weather_name))));
  if (heir) {
    field.weather_source = heir.id;
    return;
  }
  nextLogs.push(`🌤️ The ${field.weather} faded away!`);
  Object.assign(field, { weather: 'Clear', weather_strong: null, weather_source: null, weather_turns: null });
}

/**
 * End-of-turn countdown of a field effect (PS sim/battle.ts fieldEvent('Residual'): `duration--`, and at 0 the effect
 * ends before its residual runs). Weather ticks first (onFieldResidualOrder 1); rooms (27, sub 1) and terrain
 * (27, sub 7) after every Pokémon's residuals. Effects without a counter (set by the DM, strong weather) stay.
 */
export function tickFieldEffect(session: any, kind: 'weather' | 'terrain' | 'room', nextLogs: string[]) {
  const field = session?.field_effects;
  const key = `${kind}_turns`;
  const turns = field?.[key];
  if (typeof turns !== 'number') return;
  if (turns > 1) {
    field[key] = turns - 1;
    return;
  }
  const name = field[kind];
  nextLogs.push(kind === 'weather' ? `🌤️ The ${name} stopped.` : kind === 'terrain' ? `🌿 The ${name} Terrain faded.` : `🌀 ${name} wore off.`);
  field[kind] = kind === 'weather' ? 'Clear' : 'None';
  field[key] = null;
  if (kind === 'room') field.trickRoom = false;
}

/** A move-mechanics action (self_destruct_move, charge_move...) from a homebrew move's own rules, else MoveMechanics. */
export function getMoveAction(moveName: string, actionId: string, move?: any) {
  const moveLower = moveName.toLowerCase().replace(/ /g, '-').replace(/'/g, '');
  const rules = [...(move?.custom ? move.triggers || [] : []), ...(MoveMechanics[moveLower] || [])];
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

/** Merges a rule result (runRules shape, or broadcastBattleEvent's) into the turn's logs and update maps. */
export function applyRuleUpdates(
  result: any,
  hpUpdates: any,
  statusUpdates: any,
  statStageUpdates: any,
  nextLogs: string[],
  activeCombatants?: any[]
) {
  if (!result) return;

  // 1. runRules results (logs, hpUpdates, statusUpdates, statStageUpdates)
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

  // 2. broadcastBattleEvent results (badges plus intents it has already applied to the combatants)
  if (result.badges && result.badges.length > 0) {
    nextLogs.push(...result.badges);
  }

  if (activeCombatants) {
    for (const change of [...(result.damageDealt || []), ...(result.healingApplied || []), ...(result.formChanges || [])]) {
      const c = activeCombatants.find(x => x.id === change.targetId);
      if (c) hpUpdates[c.id] = c.current_hp;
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
          hpUpdates[c.id] = c.current_hp; // Rest heals as its sleep sticks (apply_status heal_percent)
          // The whole entries: counters (turns_left) and sources ride along
          statusUpdates[c.id] = c.status_conditions.map((s: any) => ({ ...s, turns_active: s.turns_active ?? 0 }));
        }
      }
    }
  }
}

export function applyActiveFormShifts(c: any, weather: string, nextLogs: string[], hpUpdates?: any, activeStates?: any[], session?: any) {
  if (!c || c.current_hp <= 0) return;

  const mockEngine = {
    weather,
    combatants: activeStates || [c]
  };
  const contextSession = session || { field_effects: { weather } };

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

/**
 * PS emergencyexit / wimpout.onEmergencyExit: the holder switches out when damage takes it from above half its max HP
 * to half or less (`target.hp > target.maxhp / 2 || originalHp <= target.maxhp / 2` returns). Runs after moves and
 * after the residual damage (sim/battle.ts runs EmergencyExit after both).
 */
export function triggerEmergencyExit(c: any, previousHp: number | undefined, pendingPivots: any[] | undefined, nextLogs: string[], engineContext: any) {
  if (!c || c.current_hp <= 0 || !pendingPivots || c.current_hp > c.max_hp / 2) return;
  if (previousHp !== undefined && previousHp <= c.max_hp / 2) return;
  if (pendingPivots.some((p: any) => p.pokemonId === c.id) || !checkDynamicProperty(c, engineContext, 'emergency_exit_active')) return;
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
  move?: any,
  moveUser?: any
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

  // PS angershell / berserk: their check runs at AfterMoveSecondary, which useMoveInner skips when the move's user
  // suppresses its secondaries (Sheer Force). Until then (onDamage of a single-hit move: checked = false) the holder
  // may not eat a healing berry (onTryEatItem); after the check it eats it (onUpdate). Homebrew: any ability rule
  // on_hp_drops_below with defer_until_move_ends; a healing item = an on_hp_drops_below rule that restores HP.
  const afterMoveRules = isTargetOfMoveDamage && !suppressingSecondaries(moveUser, move, engineContext)
    ? getAbilityTriggers(c).filter((r: any) => r.event?.id === 'on_hp_drops_below' && r.event.parameters?.defer_until_move_ends === 'True')
    : [];
  const deferBerries = afterMoveRules.length > 0 && !(move && moveHasFlag(move, 'multihit'));
  const heals = (r: any) => (r.actions || []).some((a: any) => a.id === 'restore_hp');

  // 3. Ability HP drops checked after the move (Berserk, Anger Shell), before the berries they held back
  if (forceDeferred) {
    const rulesToRun = afterMoveRules.filter((r: any) => {
      const threshold = r.event.parameters?.threshold || 50;
      return prevPct !== undefined ? prevPct > threshold && pct <= threshold : pct <= threshold;
    });
    if (rulesToRun.length > 0) {
      const res = runRules('on_hp_drops_below', rulesToRun, {
        attacker: c,
        activeCombatants: activeStates,
        session,
        move: move
      });
      applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
    }
  }

  // 1. Held Item HP Drops
  if ((!forceDeferred || deferBerries) && c.held_item_id && !c.held_item_consumed) {
    const originalItem = c.held_item_id;
    const isBerry = originalItem.toLowerCase().endsWith('-berry');
    let isBlocked = false;
    if (isBerry) {
      const hasUnnerve = activeStates.some((opp: any) =>
        opp.side !== c.side && opp.current_hp > 0 && (checkDynamicProperty(opp, engineContext, 'block_berry_consumption') ||
          // PS unnerve / asone onFoeTryEatItem: the official entries give block_item_effect { item_tag: berry }
          checkDynamicProperty(opp, engineContext, 'block_item_effect', { item_tag: 'berry' }))
      );
      if (hasUnnerve) {
        isBlocked = true;
      }
    }
    const rules = isBlocked ? [] : getItemTriggers(c);

    if (rules.length > 0) {
      const rulesToRun = rules.filter((r: any) => {
        if (r.event?.id === 'on_hp_drops_below') {
          if (deferBerries && heals(r) === !forceDeferred) return false;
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
        const res = runRules('on_hp_drops_below', rulesToRun, { attacker: c, activeCombatants: activeStates, session });
        applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);

        if (c.held_item_consumed && isBerry) {
          // PS cheekpouch.onEatItem: this.heal(), which Heal Block stops (healblock.onTryHeal)
          if (checkDynamicProperty(c, engineContext, 'cheek_pouch_active') && !checkDynamicProperty(c, engineContext, 'block_healing')) {
            const cheekHeal = Math.floor(c.max_hp / 3) // PS cheekpouch.onEatItem: heal(baseMaxhp / 3);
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
  if (!forceDeferred) triggerEmergencyExit(c, previousHp, pendingPivots, nextLogs, engineContext);

  // 3. Ability HP Drops (e.g. Berserk, Anger Shell)
  if (isTargetOfMoveDamage) {
    const rulesToRun = getAbilityTriggers(c).filter((r: any) => {
      if (r.event?.id !== 'on_hp_drops_below') return false;
      // the deferred ones ran above, after the move
      if (forceDeferred || r.event.parameters?.defer_until_move_ends === 'True') return false;
      const threshold = r.event.parameters?.threshold || 50;
      return prevPct !== undefined ? prevPct > threshold && pct <= threshold : pct <= threshold;
    });

    if (rulesToRun.length > 0) {
      const res = runRules('on_hp_drops_below', rulesToRun, {
        attacker: c,
        activeCombatants: activeStates,
        session,
        move: move
      });
      applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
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
      const res = runRules('on_stat_drop', [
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
      applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
    }

    if (hasCompetitive) {
      const res = runRules('on_stat_drop', [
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
      applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
    }

    // Evaluate custom on_stat_drop triggers from the combatant's ability
    const res = runRules('on_stat_drop', getAbilityTriggers(c), {
      attacker: c,
      target: c,
      activeCombatants: activeStates,
      session
    });
    applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
  }

  // 2. White Herb (only on active stat drops)
  if (c.stat_was_lowered) {
    delete c.stat_was_lowered;
    const res = runRules('on_stat_drop', getItemTriggers(c), {
      attacker: c,
      target: c,
      activeCombatants: activeStates,
      session
    });
    applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
  }
}

function getActiveHazardsForSide(side: 'player' | 'opponent', session: any): string[] {
  const hazardsObj = side === 'player' ? session?.field_effects?.playerHazards : session?.field_effects?.opponentHazards;
  if (!hazardsObj) return [];
  // `true` (set on the setup screen) or a layer count (set by a move)
  return Object.entries(hazardsObj)
    .filter(([_, active]) => active === true || Number(active) > 0)
    .map(([hazardName]) => hazardName);
}

export function revertCombatantState(combatant: any) {
  if (!combatant) return;

  if (formRevertsOn(combatant, 'Switch Out')) revertForm(combatant);

  if (combatant.original_ability_id !== undefined) {
    combatant.ability_id = combatant.original_ability_id;
    delete combatant.original_ability_id;
  }
  if (combatant.original_ability_objects) {
    combatant.ability = combatant.original_ability_objects.ability;
    combatant.custom_ability = combatant.original_ability_objects.custom_ability;
    delete combatant.original_ability_objects;
  }
  if (combatant.mimicked) {
    combatant.moves_details = unmimic(combatant.moves_details, combatant.mimicked);
    delete combatant.mimicked;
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
  if (combatant.original_weight !== undefined) {
    if (combatant.original_weight === null) delete combatant.weight;
    else combatant.weight = combatant.original_weight;
    delete combatant.original_weight;
  }
  delete combatant.added_type; // Forest's Curse / Trick-or-Treat (set_type add)
  delete combatant.transformed; // Transform / Imposter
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
  delete combatant.last_move_used;
  delete combatant.move_streak; // Metronome (item) starts over
  delete combatant.last_move_failed;
  delete combatant.previous_move_failed;
  delete combatant.move_actions; // PS activeMoveActions
  delete combatant.fallen_allies; // Supreme Overlord counts again on its next entry
  delete combatant.item_lost; // Unburden's volatile ends on switch-out
  delete combatant.stored_stats; // Guard Split / Power Split (PS storedStats are recalculated on switch-in)
  delete combatant.moves_used; // Last Resort (PS moveSlot.used: the slots are rebuilt on switch-in)
  // Flash Fire's boost ends on switch-out (PS flashfire onEnd removeVolatile)
  for (const key of Object.keys(combatant)) if (key.startsWith('powered_up_by_')) delete combatant[key];
  
  delete combatant.just_switched_in;
}

/**
 * PS mimicry.onStart / onTerrainChange: the holder takes the terrain's type (Electric, Grass, Fairy, Psychic) and its
 * own types back when the terrain ends. Run on entry and whenever the terrain changes.
 */
export function applyMimicry(c: any, session: any, nextLogs: string[], engineContext?: any) {
  if (!c || c.current_hp <= 0) return;
  const ctx = engineContext || { session, battleEngine: { combatants: [c] } };
  if (!checkDynamicProperty(c, ctx, 'type_changes_with_terrain')) return;
  const activeTerrain = String(session?.terrain || session?.field_effects?.terrain || 'none').toLowerCase().replace(/\s*terrain$/, '');
  if (!c.original_types) c.original_types = [...(c.types || [])];
  const terrainTypeMap: Record<string, string> = { electric: 'Electric', grassy: 'Grass', misty: 'Fairy', psychic: 'Psychic' };
  const types = terrainTypeMap[activeTerrain] ? [terrainTypeMap[activeTerrain]] : [...c.original_types];
  if ((c.types || []).join() === types.join()) return;
  c.types = types;
  if (terrainTypeMap[activeTerrain]) {
    nextLogs.push(resolveCustomAbilityLog(c, 'mimicry_type_change', "[name]'s Mimicry changed its type to [type] matching the Terrain!", {
      '[name]': c.name,
      '[type]': terrainTypeMap[activeTerrain]
    }));
  }
}

export function handleEntryFieldResolution(
  inCombatant: any,
  activeStates: any[],
  session: any,
  hpUpdates: any,
  statusUpdates: any,
  statStageUpdates: any,
  nextLogs: string[],
  roster: any[] = []
) {
  if (!inCombatant) return;

  // Set transient CAP Mountaineer just_switched_in flag
  inCombatant.just_switched_in = true;

  // Initialize active turns on field
  inCombatant.turns_on_field = 0;
  delete inCombatant.slow_start_ended_log;

  // PS data/conditions.ts tox.onSwitchIn: `this.effectState.stage = 0` (bad poison starts over at 1/16)
  for (const s of inCombatant.status_conditions || []) {
    if (statusId(s.type) === 'tox' && s.turns_active) {
      s.turns_active = 0;
      statusUpdates[inCombatant.id] = inCombatant.status_conditions;
    }
  }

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
    // PS illusion.onBeforeSwitchIn: the last party member (the active ones are moved to the front) that hasn't fainted
    const party = roster.length ? roster : activeStates.concat(session.combatants || []);
    const live = (c: any) => (activeStates.find(a => a.id === c.id) || c).current_hp > 0;
    const allies = party.filter(c => c.side === inCombatant.side && c.id !== inCombatant.id && live(c));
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

  applyMimicry(inCombatant, session, nextLogs, engineContext);

  const activeHazards = getActiveHazardsForSide(side, session);

  for (const hazard of activeHazards) {
    // A hazard (bypass_hazard <name>) or all of them (Heavy-Duty Boots: PS hasItem('heavydutyboots') in each onSwitchIn);
    // a rule marked `always` still runs (PS toxicspikes: a Poison type absorbs them before the Boots check)
    const bypass = checkDynamicProperty(inCombatant, engineContext, 'bypass_hazard', { hazard: hazard.toLowerCase() }) ||
      checkDynamicProperty(inCombatant, engineContext, 'bypass_hazard', { hazard: 'all' });
    let rules = HazardMechanics[hazard.toLowerCase()] || [];
    if (bypass) {
      const source = getPassiveActionParameters(inCombatant, engineContext, 'bypass_hazard')[0]?.sourceName || 'ability';
      nextLogs.push(`🛡️ ${inCombatant.name}'s ${source} avoids ${hazard.replace(/_/g, ' ')}!`);
      rules = rules.filter(r => r.event?.parameters?.always === true);
    }
    if (rules && rules.length > 0) {
      const res = runRules('on_enter_field', rules, { attacker: inCombatant, activeCombatants: activeStates, session, isHazard: true });
      applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
    }
  }

  // Side conditions that act on whoever enters (PS slotCondition onSwitchIn / onSwap: Healing Wish, Lunar Dance); one
  // whose event says `consume` ends once it has changed something (PS: only if the entrant needs healing)
  for (const name of Object.keys(sideConditionsOf(session, side))) {
    const rules = (SideConditionMechanics[name.toLowerCase()] || []).filter(r => r.event?.id === 'on_enter_field');
    if (rules.length === 0 || inCombatant.current_hp <= 0) continue;
    const snap = () => JSON.stringify([inCombatant.current_hp, inCombatant.status_conditions, Object.values(inCombatant.moves_details || {}).map((m: any) => m?.pp)]);
    const before = snap();
    const res = runRules('on_enter_field', rules, { attacker: inCombatant, activeCombatants: activeStates, session });
    applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
    hpUpdates[inCombatant.id] = inCombatant.current_hp;
    statusUpdates[inCombatant.id] = inCombatant.status_conditions;
    if (rules.some(r => r.event?.parameters?.consume) && snap() !== before) {
      delete session.field_effects[`${side}SideConditions`][name];
    }
  }

  // PS: Zacian / Zamazenta holding the Rusted Sword / Shield are the Crowned form from team creation (pokedex.ts
  // requiredItem), so the form is in place before the ability starts (Intrepid Sword / Dauntless Shield)
  const itemForm = inCombatant.current_hp > 0 && !inCombatant.transformed && !inCombatant.special_form
    ? transformationsOf(inCombatant).find(t => t.kind === 'item') : undefined;
  if (itemForm) {
    nextLogs.push(applyTransformation(inCombatant, itemForm));
    hpUpdates[inCombatant.id] = inCombatant.current_hp;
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
      session,
      roster
    });
    for (const res of results) {
      applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
    }
  }

  // Primal Reversion (PS data/items.ts blueorb / redorb onSwitchIn, onSwitchInPriority -1: after the switch-in
  // abilities), then the new ability starts (Primordial Sea / Desolate Land)
  const primal = inCombatant.current_hp > 0 && !inCombatant.transformed && !inCombatant.special_form
    ? transformationsOf(inCombatant).find(t => t.kind === 'primal') : undefined;
  if (primal) {
    nextLogs.push(applyTransformation(inCombatant, primal));
    hpUpdates[inCombatant.id] = inCombatant.current_hp;
    const res = runRules('on_enter_field', getAbilityTriggers(inCombatant), { attacker: inCombatant, activeCombatants: activeStates, session });
    applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
  }

  checkAndTriggerStatDropMilestones(inCombatant, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
}

/** `incoming` takes `outgoing`'s slot in the active list (PS: a switch keeps the position; slot conditions aim at it). */
export function replaceInSlot(activeIds: string[], outgoing: string, incoming: string) {
  const at = activeIds.indexOf(outgoing);
  if (activeIds.includes(incoming)) { if (at > -1) activeIds.splice(at, 1); }
  else if (at > -1) activeIds[at] = incoming;
  else activeIds.push(incoming);
}

/**
 * Records `actor`'s move in the turn's move list (session.field_effects.moves_this_turn, PS
 * battle.lastSuccessfulMoveThisTurn: Fusion Bolt / Flare, Round; check_turn_move reads the ones before the user's
 * turn_move_index). Returns the entry; the caller sets `success`. Cleared at the end of the turn (TurnResolver).
 */
export function recordTurnMove(session: any, actor: any, moveName: string) {
  session.field_effects = session.field_effects || {};
  const turnMoves = session.field_effects.moves_this_turn = session.field_effects.moves_this_turn || [];
  actor.turn_move_index = turnMoves.length;
  const turnMove = { move: String(moveName).toLowerCase().replace(/[^a-z0-9]/g, ''), side: actor.side, success: false };
  turnMoves.push(turnMove);
  return turnMove;
}

/**
 * PS echoedvoice.onTryMove addPseudoWeather (duration 2; onFieldRestart multiplier++ up to 5 once per turn): a
 * field_counter move's counter ([field.<name>]) starts at 1 and rises each turn the move is used again.
 */
export function bumpFieldCounters(session: any, actor: any, moveData: any, moveName: string, state: any) {
  for (const p of getMovePassiveParams(actor, moveData, state, 'field_counter')) {
    session.field_effects = session.field_effects || {};
    const counters = session.field_effects.counters = session.field_effects.counters || {};
    const name = String(p.name || String(moveName).toLowerCase().replace(/[^a-z0-9]/g, ''));
    const counter = counters[name];
    if (!counter) counters[name] = { value: 1, fresh: true };
    else if (!counter.fresh) Object.assign(counter, { value: Math.min(Number(p.max) || 5, counter.value + 1), fresh: true });
  }
}

/**
 * PS data/items.ts ejectpack: a holder whose stat was lowered (eject_pack_pending, set where stat stages change)
 * switches out after the move (onAnyAfterMove) or at the end of the turn (onResidual), using up the item. Not after
 * a move the item lists in `except_moves` (Parting Shot), not without a healthy benched teammate (canSwitch), and not
 * while another Pokémon is already switching out (onUseItem: any active switchFlag).
 */
export function triggerEjectPacks(activeStates: any[], combatantsAll: any[], nextActiveIds: string[], pendingPivots: any[],
  nextLogs: string[], state: any, moveName?: string) {
  for (const holder of activeStates) {
    if (!holder.eject_pack_pending) continue;
    delete holder.eject_pack_pending;
    const pack = getPassiveActionParameters(holder, state, 'eject_on_drop').find((p: any) => p.source === 'item');
    if (!pack || holder.current_hp <= 0 || !nextActiveIds.includes(holder.id)) continue;
    // PS ejectpack.onUseItem: not while commanding / commanded
    if ((holder.status_conditions || []).some((st: any) => ['commanding', 'commanded'].includes(statusId(st.type)))) continue;
    const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (moveName && String(pack.parameters?.except_moves || '').split(',').some(m => norm(m) && norm(m) === norm(moveName))) continue;
    if (pendingPivots.some(p => nextActiveIds.includes(p.pokemonId))) continue;
    const bench = combatantsAll.some(c => c.side === holder.side && c.id !== holder.id && c.current_hp > 0 && !nextActiveIds.includes(c.id));
    if (!bench) continue;
    const name = holder.name || holder.species_id;
    nextLogs.push(`⏏️ ${name} is switched out by the ${pack.sourceName}!`);
    Object.assign(holder, { held_item_consumed: true, item_lost: true });
    nextLogs.push(...itemUsedUp(holder, holder.held_item_id, activeStates, state));
    pendingPivots.push({ pokemonId: holder.id, name, side: holder.side, ownerId: holder.owner_id || '', reason: 'eject-pack',
      stat_stages: { ...holder.stat_stages }, substitute_hp: holder.substitute_hp });
  }
}

/** PS onAllyFaint (Receiver, Power of Alchemy): the fainted Pokémon's teammates still standing react to it. */
export function allyFaintEvent(fainted: any, activeStates: any[], nextLogs: string[], session?: any) {
  if (!fainted) return;
  const results = broadcastBattleEvent({ combatants: activeStates }, 'on_ally_faint', {
    attacker: fainted, target: fainted, defender: fainted, activeCombatants: activeStates, session
  });
  for (const res of results) applyRuleUpdates(res, {}, {}, {}, nextLogs, activeStates);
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

  // 1. A form that reverts on fainting (Ash-Greninja) goes back to its base form
  if (formRevertsOn(faintedPokemon, 'Faint') && revertForm(faintedPokemon)) {
    nextLogs.push(`💀 ${faintedPokemon.name || faintedPokemon.species_id} reverted to its original form!`);
  }

  // 2. The KOer's on_foe_ko rules (Battle Bond), for damaging moves while the fainted side still has Pokémon left
  const isDamagingMove = moveObj && (moveObj.category || 'physical').toLowerCase() !== 'status';
  if (actor && actor.current_hp > 0 && actor.id !== faintedPokemon.id && isDamagingMove) {
    const faintedSide = faintedPokemon.side;
    const sideLeft = [...activeCombatants, ...(combatantsAll || [])]
      .some(c => c.side === faintedSide && c.id !== faintedPokemon.id && c.current_hp > 0);
    if (sideLeft) {
      const koRes = runRules('on_foe_ko', getAbilityTriggers(actor), {
        attacker: actor,
        target: faintedPokemon,
        activeCombatants,
        move: moveObj,
        actionDetails: { move: moveObj }
      });
      nextLogs.push(...koRes.logs);
      if (hpUpdates) Object.assign(hpUpdates, koRes.hpUpdates);
      for (const [id, stages] of Object.entries(koRes.statStageUpdates)) statStageUpdates[id] = stages;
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
    applyRuleUpdates(res, hpUpdates || {}, {}, statStageUpdates, nextLogs, activeCombatants);
  }
}
