import { getEffectiveStat } from './DamageCalculator';
import { checkDynamicProperty } from './CombatantProperties';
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

/** Higher acts first. moves_last holders (Stall, Lagging Tail) act last even under Trick Room. */
export function getInitiativeScore(c: any, isTrickRoom: boolean = false, state?: any): number {
  if (!c) return 0;
  const speed = getEffectiveSpeed(c, state);
  let score = isTrickRoom ? Math.max(1, 10000 - speed) : speed;
  if (checkDynamicProperty(c, state, 'moves_last')) {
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
