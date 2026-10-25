// One turn (runTurn): the residual phase at the end of the turn.

import { SideConditionMechanics, TerrainMechanics, WeatherMechanics, sideConditionsOf } from '../data/fields';
import { TrainerSkillMechanics } from '../data/skills';
import { type TurnState } from './turnState';
import { abilityLabel, doesCombatantSuppressWeather, formatAbilityName, heldItemRules, isAbilitySuppressed, resolveCustomAbilityLog } from '../CombatantProperties';
import { applyRuleUpdates, maintainStrongWeather, runEatBerryRules, tickFieldEffect } from './TurnShared';
import { engineContextOf, logName as entityLabel, statusDuration, statusId, statusRules } from '../rules/ruleHelpers';
import { evaluateAllConditions } from '../rules/conditions';
import { executeMoveAction } from './TurnMoveExecutor';
import { getAbilityTriggers, getItemTriggers } from '../rules/triggers';
import { getEffectiveSpeed, isSpeedReversed } from '../turnOrder';
import { hasWhileStatus, runRules } from '../rules/RuleEvaluator';
import { residualOrderOf } from '../data/residualOrder';

/** Conditions that end without a message (PS flinch and Protect have no -end line). */
const isSilentEnd = (type: string) => ['flinch', 'stall', 'allyswitch', 'roost', 'yawn'].includes(statusId(type)) || /protect/i.test(type);

/** What the end of the turn needs from the residual phase. */
export interface ResidualResult {
  hpBefore: Map<string, number>;
  statusTouched: Set<any>;
  faintOrder: any[];
}

/**
 * The end of the turn (PS sim/battle.ts residualEvent): weather, then every residual effect sorted by PS order, speed
 * and sub-order (data/residualOrder.ts), delayed attacks, side-condition and field counters, then the Update event.
 */
export function runResiduals(t: TurnState, runUpdate: () => void): ResidualResult {
  const { activeAtStart, activeStates, combatantsAll, dmOverrides, engineContext, hpUpdates, nextActiveIds, nextLogs, pendingFaints, pendingPivots, session, statStageUpdates, statusUpdates, switchedOutClones } = t;
  // E. ROUND-END ENVIRONMENTAL & STATUS TICKS
  // Weather counts down first: on its last turn it ends before dealing damage (PS onFieldResidualOrder 1)
  tickFieldEffect(session, 'weather', nextLogs);
  const hasWeatherSuppression = activeStates.some((c: any) => doesCombatantSuppressWeather(c, engineContext));
  const effectiveWeather = hasWeatherSuppression ? 'clear' : (session.field_effects?.weather || 'clear').toLowerCase();

  // Speed ranks for the end of turn (reversed under Trick Room)
  const speedCtx = engineContextOf(session, activeStates);
  const endOfTurnOrder = [...activeStates].sort((a: any, b: any) => getEffectiveSpeed(b, speedCtx) - getEffectiveSpeed(a, speedCtx));
  if (isSpeedReversed(session, activeStates)) endOfTurnOrder.reverse();

  // PS sim/battle.ts fieldEvent('Residual'): every end-of-turn effect of every Pokémon is collected and run in one
  // global order (onResidualOrder, then speed, then onResidualSubOrder: comparePriority), not Pokémon by Pokémon.
  type Residual = { order: number; sub: number; rank: number; seq: number; holder?: any; run: () => void };
  const residuals: Residual[] = [];
  const addResidual = ([order, sub]: [number, number], holder: any, run: () => void) =>
    residuals.push({ order, sub, rank: holder ? endOfTurnOrder.indexOf(holder) : Number.MAX_SAFE_INTEGER, seq: residuals.length, holder, run });
  const hpBefore = new Map<string, number>(activeStates.map((c: any) => [c.id, c.current_hp]));
  const statusTouched = new Set<any>();
  const runFor = (c: any, rules: any[], extra: Record<string, any> = {}) => {
    const res = runRules('on_turn_end', rules, { attacker: c, activeCombatants: activeStates, session, dmOverrides, ...extra });
    applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
  };
  const turnEndRules = (rules: any[] | undefined) => (rules || []).filter((r: any) => r.event?.id === 'on_turn_end');

  for (const c of endOfTurnOrder) {
    if (c.current_hp === 0) continue;

    const logName = c.name || c.species_id;

    if (activeAtStart.has(c.id)) c.turns_on_field = (c.turns_on_field || 0) + 1;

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
            const abName = abilityLabel(c);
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

    // Item rules, one slot per rule (Leftovers 5.4, Black Sludge 5.4, Flame / Toxic Orb 28.3...)
    // under Magic Room the item does nothing (PS sim/pokemon.ts ignoringItem: pseudoWeather magicroom)
    for (const rule of turnEndRules(heldItemRules(c, { session }))) {
      addResidual(residualOrderOf('item', c.held_item_id, rule), c, () => runFor(c, [rule], { effect_source: `its ${entityLabel(String(c.held_item_id || 'item'))}` }));
    }

    // Trainer skills / perks
    for (const perkName of c.active_perks || []) {
      for (const rule of turnEndRules(TrainerSkillMechanics[perkName.toLowerCase()])) {
        addResidual(residualOrderOf('perk', perkName, rule), c, () => runFor(c, [rule]));
      }
    }

    // The weather's damage (PS onFieldResidualOrder 1: eachEvent('Weather'))
    for (const rule of turnEndRules(effectiveWeather !== 'clear' ? WeatherMechanics[effectiveWeather] : undefined)) {
      addResidual(residualOrderOf('weather', 'any', rule), c, () => runFor(c, [rule], { effect_source: `the ${session.field_effects?.weather || effectiveWeather}` }));
    }

    // The terrain's effect (Grassy Terrain heal: PS onResidualOrder 5, sub 2)
    const activeTerrain = (session.field_effects?.terrain || '').toLowerCase();
    for (const rule of turnEndRules(activeTerrain && activeTerrain !== 'none' ? TerrainMechanics[activeTerrain] : undefined)) {
      addResidual(residualOrderOf('terrain', `${activeTerrain}terrain`, rule), c, () => runFor(c, [rule]));
    }

    // Ability rules (Speed Boost 28.2, Rain Dish 1, Shed Skin 5.3, Harvest, Healer, Pickup...); none while the ability is
    // suppressed (PS Neutralizing Gas / Gastro Acid: no handlers)
    for (const rule of turnEndRules(isAbilitySuppressed(c, engineContext) ? [] : abTriggers)) {
      addResidual(residualOrderOf('ability', c.ability_id || c.custom_ability?.name, rule), c, () => runFor(c, [rule]));
    }

    // A Berry saved to eat again (eat_berry_later: PS cudchew.onResidual) is eaten at the end of the turn it was saved
    // for, in the slot the rule gave: the saved berry's rules run with no HP check, then the eater's on_eat_berry
    const saved = c.saved_berry;
    if (saved && session.round === saved.round) addResidual(residualOrderOf('ability', '', { event: { parameters: saved } }), c, () => {
      delete c.saved_berry;
      // The saved berry's official rules (the holder's current item may be something else by now)
      const rules = getItemTriggers({ held_item_id: saved.item });
      if (rules.length === 0) return;
      const res = runRules('on_hp_drops_below', rules.map((r: any) => ({ ...r, conditions: [] })), { attacker: c, activeCombatants: activeStates, session });
      applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
      runEatBerryRules(c, saved.item, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs, true);
      nextLogs.push(String(saved.eat_text || '🫐 [name] ate its saved [item]!').replace(/\[name\]/g, logName)
        .replace(/\[item\]/g, formatAbilityName(saved.item)).replace(/\[ability\]/g, abilityLabel(c)));
    });

    // Each status: its countdown and its own effect share its slot (PS: duration-- when its handler comes up)
    for (const cond of [...(c.status_conditions || [])]) {
      const type = cond.type.toLowerCase();
      const rules = statusRules(type);
      const slot = residualOrderOf('status', statusId(cond.type), turnEndRules(rules)[0]);
      addResidual(slot, c, () => {
        if (!c.status_conditions?.includes(cond)) return;
        statusTouched.add(c);
        // PS sim/battle.ts fieldEvent('Residual'): `duration--`, and at 0 the condition ends instead of acting
        const lengthSpec = statusDuration(cond.type);
        // PS nightmare: it ended (silently) when the Pokémon woke up
        if (lengthSpec?.while_status && !hasWhileStatus(c, lengthSpec.while_status, engineContext)) {
          c.status_conditions = c.status_conditions.filter((s: any) => s !== cond);
          return;
        }
        // PS partiallytrapped.onResidual: its source has left the field -> it ends silently
        if (lengthSpec?.ends_with_source && cond.source_id && !activeStates.some((o: any) => o.id === cond.source_id && o.current_hp > 0)) {
          c.status_conditions = c.status_conditions.filter((s: any) => s !== cond);
          return;
        }
        if (typeof cond.turns_left === 'number' && !lengthSpec?.before_move) {
          cond.turns_left -= 1;
          if (cond.turns_left <= 0) {
            c.status_conditions = c.status_conditions.filter((s: any) => s !== cond);
            if (cond.types_was) {
              c.types = cond.types_was;
              if (cond.set_original_types) delete c.original_types;
            }
            if (lengthSpec?.end_text) nextLogs.push(lengthSpec.end_text.replace(/\[name\]/g, logName));
            else if (!isSilentEnd(cond.type)) nextLogs.push(`💨 ${logName} is no longer affected by ${cond.type}.`);
            // PS yawn.onEnd trySetStatus('slp') / perishsong.onEnd faint()
            if (lengthSpec?.end_status) {
              runFor(c, [{ event: { id: 'on_turn_end' }, conditions: [], actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: lengthSpec.end_status } }] }]);
            }
            if (lengthSpec?.end_faint) c.current_hp = 0;
            return;
          }
          if (lengthSpec?.tick_text) nextLogs.push(lengthSpec.tick_text.replace(/\[name\]/g, logName).replace(/\[turns\]/g, String(cond.turns_left)));
        }
        // turns_active counts its end-of-turn ticks ([status.turns_active]: the toxic stage, PS tox.onResidual stage++)
        if (c.current_hp > 0) cond.turns_active = (cond.turns_active || 0) + 1;
        if (rules.length > 0 && c.current_hp > 0) {
          runFor(c, rules, { statusEntry: cond, actionDetails: { turnsActive: cond.turns_active || 0 }, effect_source: `its ${String(cond.type).toLowerCase()}` });
        }
      });
    }
  }

  // Delayed attacks (PS data/conditions.ts futuremove, onResidualOrder 3): on the end of turn N+2 the slot condition
  // ends and onEnd hits whoever is in the slot then (not if it fainted or is the user), with the move's damage worked
  // out now from the user's current stats, even if the user has left the field (PS gen 5+). A delay_attack move.
  const futures: any[] = session.field_effects?.future_attacks || [];
  const due = futures.filter((f: any) => (Number(session.round) || 1) >= Number(f.ends_round));
  if (due.length > 0) session.field_effects.future_attacks = futures.filter((f: any) => !due.includes(f));
  for (const f of due) {
    const occupant = activeStates.find((c: any) => c.id === nextActiveIds[f.slot]);
    addResidual(residualOrderOf('status', 'futuremove'), occupant, () => {
      if (!occupant || occupant.current_hp <= 0 || occupant.id === f.source_id) return;
      const active = activeStates.find((c: any) => c.id === f.source_id);
      const stored = combatantsAll.find((c: any) => c.id === f.source_id);
      const source = active || (stored && { ...JSON.parse(JSON.stringify(stored)), side: f.source_side });
      if (!source) return;
      const hit = { targetResolutions: [{ targetId: occupant.id, targetName: occupant.name || occupant.species_id, multiplier: 1, resolutionText: '' }] };
      const saved = active ? null : { hp: hpUpdates[source.id], status: statusUpdates[source.id], stages: statStageUpdates[source.id] };
      executeMoveAction(source, f.move, hit, activeStates, combatantsAll, session, dmOverrides, {}, nextActiveIds, switchedOutClones,
        pendingFaints, pendingPivots, hpUpdates, statusUpdates, statStageUpdates, nextLogs, false, { ...(f.move_data || {}) }, true);
      // a user that has left the field only lends its stats (PS: its Life Orb only works while it is active)
      if (saved) {
        for (const [map, v] of [[hpUpdates, saved.hp], [statusUpdates, saved.status], [statStageUpdates, saved.stages]] as [any, any][]) {
          if (v === undefined) delete map[source.id]; else map[source.id] = v;
        }
      }
    });
  }

  // Side (slot) conditions with an end-of-turn effect (Wish, PS onResidualOrder 4): on whoever holds the user's place
  // (`last_turn`: only on its final turn; `consume`: it ends once it has run)
  for (const side of ['player', 'opponent']) {
    for (const [name, left] of Object.entries(sideConditionsOf(session, side))) {
      for (const rule of turnEndRules(SideConditionMechanics[name.toLowerCase()])) {
        const p = rule.event?.parameters || {};
        if (p.last_turn && left !== 1) continue;
        const kept = session.field_effects[`${side}SideConditionValues`]?.[name] || {};
        const alive = activeStates.filter((c: any) => c.side === side && c.current_hp > 0);
        // `each`: every Pokémon on the side, in speed order (PS onResidual on a side condition: Fire Pledge)
        for (const holder of p.each ? alive : [alive.find((c: any) => c.id === kept.source_id) || alive[0]]) addResidual(residualOrderOf('side', name, rule), holder, () => {
          if (holder) runFor(holder, [rule], { conditionValue: kept.value });
          if (p.consume) {
            delete session.field_effects[`${side}SideConditions`][name];
            if (session.field_effects[`${side}SideConditionValues`]) delete session.field_effects[`${side}SideConditionValues`][name];
          }
        });
      }
    }
  }

  // Side conditions count down at PS onSideResidualOrder 26 (Reflect 1, Light Screen 2, Tailwind 5...)
  for (const side of ['player', 'opponent']) {
    for (const [name, left] of Object.entries(sideConditionsOf(session, side))) {
      if (typeof left !== 'number') continue;
      addResidual(residualOrderOf('side', name), null, () => {
        const all = session.field_effects[`${side}SideConditions`];
        if (!(name in all)) return;
        if (all[name] > 1) all[name] -= 1;
        else {
          delete all[name];
          nextLogs.push(`💨 The ${name} on the ${side}'s side ended.`);
        }
      });
    }
  }

  // Rooms, then terrain, count down at PS onFieldResidualOrder 27 (sub 1 Trick Room ... sub 7 terrains)
  addResidual(residualOrderOf('field', 'room'), null, () => {
    maintainStrongWeather(session, activeStates, nextLogs);
    tickFieldEffect(session, 'room', nextLogs);
  });
  addResidual(residualOrderOf('field', 'terrain'), null, () => tickFieldEffect(session, 'terrain', nextLogs));

  residuals.sort((a, b) => a.order - b.order || a.rank - b.rank || a.sub - b.sub || a.seq - b.seq);
  const faintOrder: any[] = [];
  for (const r of residuals) {
    // A Pokémon that has fainted has no more end-of-turn effects (PS damage()/heal() do nothing at 0 HP)
    if (r.holder && r.holder.current_hp === 0) continue;
    r.run();
    for (const c of activeStates) if (c.current_hp === 0 && hpBefore.get(c.id)! > 0 && !faintOrder.includes(c)) faintOrder.push(c);
  }
  runUpdate();
  return { hpBefore, statusTouched, faintOrder };
}
