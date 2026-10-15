// One turn (runTurn): faints, switch-outs and cleanup after the residuals, and the result.

import { BATON_PASS_NO_COPY } from '../data/statuses';
import { type ResidualResult } from './residuals';
import { type TurnResolutionResult, type TurnState } from './turnState';
import { allyFaintEvent, applyActiveFormShifts, triggerEjectPacks, triggerEmergencyExit } from './TurnShared';
import { buildTurnOrder } from '../turnOrder';
import { statusId } from '../rules/ruleHelpers';

/** After the residuals: faints, Emergency Exit, pivots and Eject Pack, end-of-turn cleanup, and the turn's result. */
export function finishTurn(t: TurnState, { hpBefore, statusTouched, faintOrder }: ResidualResult): Omit<TurnResolutionResult, 'rolls' | 'actions'> {
  const { activeAtStart, activeStates, benchStatusBefore, combatantsAll, hpUpdates, nextActiveIds, nextLogs, pendingFaints, pendingPivots, session, statStageUpdates, statusUpdates, switchedOutClones } = t;
  for (const c of activeStates) {
    if (!activeAtStart.has(c.id) && c.current_hp > 0) c.turns_on_field = (c.turns_on_field || 0) + 1;
    if (c.current_hp !== hpBefore.get(c.id)) hpUpdates[c.id] = c.current_hp;
    if (statusTouched.has(c)) statusUpdates[c.id] = c.status_conditions;
  }
  for (const c of faintOrder) {
    const logName = c.name || c.species_id;
    nextLogs.push(`💀 ${logName} fainted!`);
    if (!pendingFaints.some(f => f.pokemonId === c.id)) {
      pendingFaints.push({ pokemonId: c.id, name: logName, side: c.side, ownerId: c.owner_id || '' });
      allyFaintEvent(c, activeStates, nextLogs, session);
    }
  }
  // PS emergencyexit.onEmergencyExit after the residual damage (poison, weather, Leech Seed...)
  for (const c of activeStates) triggerEmergencyExit(c, hpBefore.get(c.id), pendingPivots, nextLogs, { session, battleEngine: { weather: session.field_effects?.weather, combatants: activeStates } });

  for (const c of activeStates) {
    applyActiveFormShifts(c, session.field_effects?.weather || 'Clear', nextLogs, hpUpdates);
  }

  // What Baton Pass / Shed Tail hand to the replacement (PS sim/pokemon.ts copyVolatileFrom: the boosts and every
  // volatile but the noCopy ones; Shed Tail only the substitute), read by resolveReplacement's passedState
  for (const p of pendingPivots) {
    const out = activeStates.find((c: any) => c.id === p.pokemonId);
    if (!out || out.current_hp <= 0 || (!p.pass_stat_stages && !p.pass_substitute)) continue;
    const baton = !!p.pass_stat_stages;
    p.passed = JSON.parse(JSON.stringify({
      stat_stages: baton ? out.stat_stages || {} : {},
      volatiles: baton ? (out.status_conditions || []).filter((s: any) => s.is_volatile && !BATON_PASS_NO_COPY.includes(statusId(s.type)) &&
        !String(s.type).startsWith('semi_invulnerable')) : [],
      substitute_hp: p.pass_substitute ? (baton ? out.substitute_hp : p.substitute_hp) || 0 : 0
    }));
  }

  // PS ejectpack.onResidual (order 29): a drop outside a move (Intimidate on a switch-in, residual drops)
  triggerEjectPacks(activeStates, combatantsAll, nextActiveIds, pendingPivots, nextLogs,
    { session, battleEngine: { weather: session.field_effects?.weather, combatants: activeStates } });

  for (const c of [...activeStates, ...switchedOutClones]) {
    delete c.eject_pack_pending;
    delete c.pending_action;
    delete c.pending_move;
    delete c.has_acted;
    delete c.hit_this_turn;
    delete c.tera_shell_move;
    delete c.stats_lowered_this_turn;
    delete c.stats_raised_this_turn;
    delete c.damaged_by_this_turn;
    delete c.used_item_this_turn;
  }

  for (const c of activeStates) {
    delete c.just_switched_in;
    const orig = combatantsAll.find(o => o.id === c.id);
    if (orig) {
      delete orig.just_switched_in;
    }
  }

  // PS side.faintedLastTurn (Retaliate): the sides that lost a Pokémon this turn
  session.field_effects = session.field_effects || {};
  session.field_effects.fainted_last_turn = [...new Set(pendingFaints.map((f: any) => f.side))];
  delete session.field_effects.moves_this_turn;
  for (const c of [...activeStates, ...switchedOutClones]) {
    delete c.turn_move_index;
    delete c.party_strikers;
    delete c.move_ignores_abilities;
    delete c.move_hit;
  }
  // Field counters (Echoed Voice) last one more turn: used this turn -> kept, else gone (PS pseudoWeather duration 2)
  for (const [name, counter] of Object.entries<any>(session.field_effects.counters || {})) {
    if (counter.fresh) counter.fresh = false;
    else delete session.field_effects.counters[name];
  }
  const sessionUpdates: any = {
    queued_actions: {},
    active_pokemon_ids: nextActiveIds,
    field_effects: session.field_effects,
    ...(session.transformations_used ? { transformations_used: session.transformations_used } : {})
  };

  const allReplacements = [...pendingFaints, ...pendingPivots];
  for (const c of combatantsAll) {
    if (activeStates.some((a: any) => a.id === c.id) || c.id in statusUpdates) continue;
    if (JSON.stringify(c.status_conditions ?? []) !== benchStatusBefore.get(c.id)) statusUpdates[c.id] = c.status_conditions;
  }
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
    updatedCombatants: [...activeStates, ...switchedOutClones, ...t.bagTargets],
    bagItemsUsed: t.bagItemsUsed
  };
}
