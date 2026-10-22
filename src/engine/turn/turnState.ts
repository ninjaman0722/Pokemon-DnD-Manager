// One turn (runTurn, PS sim/battle.ts): the state its phases share, the start of the turn, and the Update event.

import { type Roll } from '../rolls';
import { type PlannedAction } from './turnPlan';
import type { BagItemUse } from '../bagItems';
import { TrainerSkillMechanics } from '../data/skills';
import { abilityLabel, getMovePassiveParams, holderRules } from '../CombatantProperties';
import { isImmuneToStatus } from '../immunity';
import { applyActiveFormShifts, applyMimicry, applyRuleUpdates } from './TurnShared';
import { berryBlocked } from '../turnOrder';
import { engineContextOf, hasStatus } from '../rules/ruleHelpers';
import { getAbilityTriggers, getItemTriggers } from '../rules/triggers';
import { itemUsedUp } from '../rules/actions/shared';
import { runRules } from '../rules/RuleEvaluator';
import { withShowdownData } from '../psMoves';

/** The state one turn shares across its phases (runTurn): the tables it fills, the active Pokémon (copies), the
 * replacements and pivots it queues. Weather-driven form shifts apply here, as the turn starts. */
export function createTurnState(previewActions: PlannedAction[], activeCombatants: any[], combatantsAll: any[], session: any, dmOverrides: Record<string, any>, entry: EntryResult) {
  const engineContext = engineContextOf(session, activeCombatants);

  const nextLogs: string[] = [...entry.logs];
  const hpUpdates: Record<string, number> = { ...entry.hpUpdates };
  const statusUpdates: Record<string, any[]> = { ...entry.statusUpdates };
  const statStageUpdates: Record<string, Record<string, number>> = { ...entry.statStageUpdates };
  // Benched Pokémon a move reaches (Heal Bell's ally_party): their status changes are saved too
  const benchStatusBefore = new Map(combatantsAll.map(c => [c.id, JSON.stringify(c.status_conditions ?? [])]));
  const pendingFaints: any[] = [];
  const pendingPivots: any[] = [];
  const redirectMap: Record<string, string> = {};

  const activeStates = JSON.parse(JSON.stringify(activeCombatants));
  const findActive = (id: string) => activeStates.find((c: any) => c.id === id);
  // PS pokemon.activeTurns counts turns started on the field: one that comes in mid-turn has 0 at this turn's residual
  const activeAtStart = new Set<string>(activeStates.map((c: any) => c.id));
  // The items held as the turn starts (the preview shows a Berry eaten before its holder moves)
  const itemsAtStart: Record<string, string> = Object.fromEntries(activeStates.map((c: any) => [c.id, String(c.held_item_id || '')]));
  for (const c of activeStates) {
    applyActiveFormShifts(c, session.field_effects?.weather || 'Clear', nextLogs, hpUpdates);
  }
  const nextActiveIds = [...(session.active_pokemon_ids || [])];
  const switchedOutClones: any[] = [];
  // Bag items used this turn (engine/bagItems.ts) and the benched Pokémon they were used on (copies, saved at the end)
  const bagItemsUsed: BagItemUse[] = [];
  const bagTargets: any[] = [];
  return {
    previewActions, combatantsAll, session, dmOverrides, engineContext, nextLogs, hpUpdates, statusUpdates, statStageUpdates,
    benchStatusBefore, pendingFaints, pendingPivots, redirectMap, activeStates, findActive, activeAtStart, nextActiveIds,
    switchedOutClones, itemsAtStart, bagItemsUsed, bagTargets
  };
}

export type TurnState = ReturnType<typeof createTurnState>;

export interface TurnResolutionResult {
  logs: string[];
  hpUpdates: Record<string, number>;
  statusUpdates: Record<string, any[]>;
  statStageUpdates: Record<string, Record<string, number>>;
  sessionUpdates: any;
  updatedCombatants?: any[];
  /** Every roll this turn asked the table for. If any is unanswered (see unansweredRolls), don't save the result. */
  rolls: Roll[];
  /** The turn's actions in the order they ran, each with what happened (`ran`, outcomes): read by previewTurn */
  actions: PlannedAction[];
  /** Items used from a trainer's Bag: the page takes each off the trainer's inventory */
  bagItemsUsed?: BagItemUse[];
}

export type EntryResult = Pick<TurnResolutionResult, 'logs' | 'hpUpdates' | 'statusUpdates' | 'statStageUpdates'>;

/** Start of the turn: statuses the holder is now immune to, on_turn_start rules, and each queued action's
 * pre-move setup (pending action / move, charge statuses, Quick Claw-style moving first). */
export function runTurnStart(t: TurnState) {
  const { activeStates, engineContext, findActive, hpUpdates, nextLogs, previewActions, session, statStageUpdates, statusUpdates } = t;
  // A-1. CURE STATUSES IF IMMUNE
  for (const c of activeStates) {
    if (c.current_hp === 0) continue;
    if (c.ability_id && c.status_conditions) {
      const logName = c.name || c.species_id;
      const originalLength = c.status_conditions.length;
      c.status_conditions = c.status_conditions.filter((s: any) => !isImmuneToStatus(c, s.type, engineContext));
      if (c.status_conditions.length < originalLength) {
        statusUpdates[c.id] = c.status_conditions;
        const abName = abilityLabel(c);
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
    // the move it will use (PS queue.willMove(...).move: Sucker Punch, Upper Hand read it via check_pending_move)
    if (c && preview.type === 'FIGHT') c.pending_move = preview.actionDetails?.moveName;
    // PS beakblast.priorityChargeCallback: before any move the user gets the move's charge status (a passive
    // charge_status on the move)
    if (c && preview.type === 'FIGHT') {
      const moveName = preview.actionDetails?.moveName || '';
      const move = withShowdownData({ name: moveName, ...(c.moves_details?.[moveName] || {}) });
      for (const p of getMovePassiveParams(c, move, engineContext, 'charge_status')) {
        if (!p.status_name || hasStatus(c, p.status_name)) continue;
        c.status_conditions = [...(c.status_conditions || []), { type: p.status_name, turns_left: 1, turns_active: 0, is_volatile: true }];
        statusUpdates[c.id] = c.status_conditions;
        if (p.log_text) nextLogs.push(String(p.log_text).replace(/\[name\]/g, c.name || c.species_id));
      }
    }
    // PS fractional priority: Quick Claw / Quick Draw / Custap Berry activate as the order is set (Custap is eaten)
    if (!c || !preview.movesFirstBy) continue;
    nextLogs.push(`⚡ ${c.name || c.species_id}'s ${preview.movesFirstBy} let it move first!`);
    if (preview.consumesItem) {
      c.held_item_consumed = true; c.item_lost = true; if (/berry$/i.test(String(c.held_item_id || ''))) c.ate_berry = true;
      nextLogs.push(...itemUsedUp(c, c.held_item_id, activeStates, engineContext));
    }
  }
}

// PS eachEvent('Update') after every action (sim/battle.ts runAction): status berries are eaten as soon as the status
// lands (cheriberry.onUpdate, lumberry.onAfterSetStatus), not at the next turn start; never under a foe's Unnerve.
// PS onWeatherChange (Ice Face): abilities react when the weather is set or ends, checked at the same points;
// PS mimicry.onTerrainChange likewise for the terrain
export function createRunUpdate(t: TurnState): () => void {
  const { activeStates, dmOverrides, hpUpdates, nextLogs, session, statStageUpdates, statusUpdates } = t;
  let lastWeather = String(session.field_effects?.weather || 'clear').toLowerCase();
  let lastTerrain = String(session.terrain || session.field_effects?.terrain || 'none').toLowerCase();
  const runUpdate = () => {
    const terrainNow = String(session.terrain || session.field_effects?.terrain || 'none').toLowerCase();
    if (terrainNow !== lastTerrain) {
      lastTerrain = terrainNow;
      for (const c of activeStates) applyMimicry(c, session, nextLogs, { session, battleEngine: { combatants: activeStates } });
    }
    const weatherNow = String(session.field_effects?.weather || 'clear').toLowerCase();
    if (weatherNow !== lastWeather) {
      lastWeather = weatherNow;
      for (const c of activeStates) {
        const rules = holderRules(c).filter((r: any) => r.event?.id === 'on_weather_change');
        if (c.current_hp <= 0 || rules.length === 0) continue;
        const res = runRules('on_weather_change', rules, { attacker: c, activeCombatants: activeStates, session, dmOverrides });
        applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
      }
    }
    for (const c of activeStates) {
      if (c.current_hp <= 0) continue;
      const ofUpdate = (rules: any[]) => rules.filter((r: any) => r.event?.id === 'on_update');
      const isBerry = String(c.held_item_id || '').toLowerCase().endsWith('-berry');
      const itemRules = isBerry && berryBlocked(c, { battleEngine: { combatants: activeStates } }) ? [] : ofUpdate(getItemTriggers(c));
      const rules = [...ofUpdate(getAbilityTriggers(c)), ...itemRules];
      if (rules.length === 0) continue;
      const res = runRules('on_update', rules, { attacker: c, activeCombatants: activeStates, session, dmOverrides });
      applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
    }
  };
  return runUpdate;
}
