import { getEffectiveStat } from './DamageCalculator';
import { checkDynamicProperty } from './CombatantProperties';
import { checkFieldProperty } from './turn/TurnShared';

const isParalyzed = (c: any) =>
  c.status_conditions?.some((s: any) => ['paralyzed', 'paralysis'].includes((s.type || s || '').toLowerCase()));

/** Battle context the speed helpers read weather, rooms and abilities from. */
export function speedContext(session: any, combatants: any[]) {
  return { session, battleEngine: { weather: session?.field_effects?.weather || 'Clear', combatants } };
}

/** Speed after stages, abilities and field effects; paralysis halves it. */
export function getEffectiveSpeed(c: any, state?: any): number {
  const speed = getEffectiveStat(c, 'speed', state);
  return isParalyzed(c) ? Math.floor(speed * 0.5) : speed;
}

/** Trick Room: the room dropdown's trickRoom flag, or any field effect with reverse_speed_order. */
export function isSpeedReversed(session: any, combatants: any[]): boolean {
  return session?.field_effects?.trickRoom === true || checkFieldProperty(session, 'reverse_speed_order', combatants);
}

/** Higher acts first. moves_last holders (Stall, Lagging Tail) act last even under Trick Room. */
export function getInitiativeScore(c: any, isTrickRoom: boolean = false, state?: any): number {
  if (!c) return 0;
  const speed = getEffectiveSpeed(c, state);
  let score = isTrickRoom ? Math.max(1, 10000 - speed) : speed;
  if (checkDynamicProperty(c, state, 'moves_last') ||
      ['stall'].includes(c.ability_id?.toLowerCase() || '') ||
      ['lagging-tail', 'full-incense'].includes(c.held_item_id?.toLowerCase() || '')) {
    score -= 20000;
  }
  return score;
}

/** Session turn_order for the given combatants, fastest first. */
export function buildTurnOrder(combatants: any[], session: any): { id: string; initiative: number }[] {
  const reversed = isSpeedReversed(session, combatants);
  const ctx = speedContext(session, combatants);
  return combatants
    .map(c => ({ id: c.id, initiative: getInitiativeScore(c, reversed, ctx) }))
    .sort((a, b) => b.initiative - a.initiative);
}
