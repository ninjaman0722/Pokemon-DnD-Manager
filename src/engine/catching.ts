// Poké Ball catch data as rules (CLEANUP_PLAN 3.10). Catching stays the tabletop d20 DC system (utils/catchFormula.ts,
// a deliberate difference from PS, which has no catching); a ball only supplies its multiplier or an auto-catch.
import { ItemMechanics, POKE_BALLS } from './data/items';
import { evaluateAllConditions, type Rule } from './rules/RuleEvaluator';

export interface BallCatch {
  multiplier: number;
  autoCatch: boolean;
}

const catchRules = (ballId: string): Rule[] =>
  (ItemMechanics[ballId] || ItemMechanics[String(ballId).toLowerCase()] || []).filter((r: Rule) => r.event?.id === 'on_catch_attempt');

/** Whether an item (official id, or a campaign item's lowercased name) has catch rules. */
export const isCatchBall = (ballId: string): boolean => catchRules(ballId).length > 0;

/** Every ball with catch data: the official ones first, then the campaign's (useHomebrewSync registers them). */
export const catchBalls = (): string[] => [...new Set([...POKE_BALLS, ...Object.keys(ItemMechanics)])].filter(isCatchBall);

/** Every ball a caught Pokémon can sit in: the official list plus campaign balls. */
export const allPokeBalls = (): string[] => [...new Set([...POKE_BALLS, ...catchBalls()])];

/**
 * A ball thrown at `target`: its on_catch_attempt rules in order, with `self` = the Pokémon being caught. The last
 * catch_multiplier whose conditions hold wins (Beast Ball: 0.1, then 5 on an Ultra Beast); auto_catch makes it a sure
 * catch (Master Ball). No rules: x1.
 */
export function ballCatch(ballId: string, target: any, combatants: any[] = []): BallCatch {
  const context: any = { attacker: target, target, defender: target, battleEngine: { combatants: combatants.length ? combatants : [target] } };
  let multiplier = 1;
  let autoCatch = false;
  for (const rule of catchRules(ballId)) {
    if (!evaluateAllConditions(rule.conditions, target, context)) continue;
    for (const action of rule.actions || []) {
      const m = Number(action.parameters?.multiplier);
      if (action.id === 'catch_multiplier' && Number.isFinite(m) && m >= 0) multiplier = m;
      if (action.id === 'auto_catch') autoCatch = true;
    }
  }
  return { multiplier, autoCatch };
}

/** A ball's display name: 'poke-ball' -> 'Poké Ball', 'dream catcher' -> 'Dream Catcher'. */
export const ballLabel = (id: string): string => (id === 'poke-ball' ? 'Poké Ball'
  : String(id).split(/[-\s]+/).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' '));
