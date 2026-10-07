import { getEffectiveStat } from './DamageCalculator';
import { checkDynamicProperty, getPassiveActionParameters } from './CombatantProperties';
import { rollFor } from './rolls';
import { checkFieldProperty } from './turn/TurnShared';
import { statusMatches } from './rules/ruleHelpers';

const isParalyzed = (c: any) => c.status_conditions?.some((s: any) => statusMatches(s?.type ?? s, 'par'));

/** Battle context the speed helpers read weather, rooms and abilities from. */
export function speedContext(session: any, combatants: any[]) {
  return { session, battleEngine: { weather: session?.field_effects?.weather || 'Clear', combatants } };
}

/** Speed after stages, abilities and field effects; paralysis halves it last (PS conditions.ts par.onModifySpe,
 *  skipped for Quick Feet: an ignore_status_effect paralysis / speed_penalty property). */
export function getEffectiveSpeed(c: any, state?: any): number {
  const speed = getEffectiveStat(c, 'speed', state);
  const halved = isParalyzed(c) && !checkDynamicProperty(c, state, 'ignore_status_effect', { status: 'paralysis', effect: 'speed_penalty' });
  return halved ? Math.floor(speed * 50 / 100) : speed;
}

/** Trick Room: the room dropdown's trickRoom flag, or any field effect with reverse_speed_order. */
export function isSpeedReversed(session: any, combatants: any[]): boolean {
  return session?.field_effects?.trickRoom === true || checkFieldProperty(session, 'reverse_speed_order', combatants);
}

/** Higher acts first within a priority bracket: Speed, reversed under Trick Room. */
export function getInitiativeScore(c: any, isTrickRoom: boolean = false, state?: any): number {
  if (!c) return 0;
  const speed = getEffectiveSpeed(c, state);
  return isTrickRoom ? Math.max(1, 10000 - speed) : speed;
}

/** Session turn_order for the given combatants, fastest first; moves_last holders (Stall, Lagging Tail) at the back. */
export function buildTurnOrder(combatants: any[], session: any): { id: string; initiative: number }[] {
  const reversed = isSpeedReversed(session, combatants);
  const ctx = speedContext(session, combatants);
  return combatants
    .map(c => ({ id: c.id, initiative: getInitiativeScore(c, reversed, ctx) - (checkDynamicProperty(c, ctx, 'moves_last') ? 20000 : 0) }))
    .sort((a, b) => b.initiative - a.initiative);
}

/** A berry can't be eaten while a foe has Unnerve / As One (PS unnerve onFoeTryEatItem). */
export const berryBlocked = (c: any, state: any) => (state?.battleEngine?.combatants || []).some((o: any) =>
  o.side !== c.side && o.current_hp > 0 && (checkDynamicProperty(o, state, 'block_berry_consumption') ||
    checkDynamicProperty(o, state, 'block_item_effect', { item_tag: 'berry' })));

/**
 * PS fractional priority (sim/battle-queue.ts resolveAction: runEvent('FractionalPriority', pokemon, null, move, 0),
 * added to the move's priority): -0.1 for moves_last (Stall, Lagging Tail, Full Incense; Mycelium Might on status
 * moves), then each moves_first_in_bracket, ability before item (Quick Draw, then Quick Claw / Custap Berry), sets
 * +0.1 while the value so far is <= 0. Its `chance` is a DM roll (PS randomChance); `consume` eats the item (Custap,
 * not under Unnerve). `by` names what fired, for the log.
 */
export function getFractionalPriority(c: any, move: any, state: any, answers?: Record<string, any>): { value: number; by?: string; consumesItem?: boolean } {
  const ctx = { ...state, move };
  let result: { value: number; by?: string; consumesItem?: boolean } = { value: checkDynamicProperty(c, ctx, 'moves_last') ? -0.1 : 0 };
  getPassiveActionParameters(c, ctx, 'moves_first_in_bracket').forEach((p: any, i: number) => {
    if (result.value > 0) return;
    const consume = p.parameters?.consume === true;
    if (consume && berryBlocked(c, state)) return;
    const chance = Number(p.parameters?.chance) || 100;
    const label = `${p.sourceName}: ${c.name || c.species_id} moves first in its priority bracket?`;
    if (!rollFor(`movesFirst_${c.id}${i > 0 ? `_${i + 1}` : ''}`, label, { chance, assume: false }, answers)) return;
    result = { value: 0.1, by: p.sourceName, consumesItem: consume && p.source === 'item' };
  });
  return result;
}
