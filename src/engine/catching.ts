// Poké Ball catch data as rules (CLEANUP_PLAN 3.10). Catching stays the tabletop d20 DC system (utils/catchFormula.ts,
// a deliberate difference from PS, which has no catching); a ball only supplies its multiplier, a catch-rate modifier
// (Heavy Ball) or an auto-catch.
import { ItemMechanics, POKE_BALLS } from './data/items';
import { evaluateAllConditions } from './rules/conditions';
import { evaluateFormula } from './rules/formula';
import type { Rule } from './rules/ruleBasics';
import { displayName, isHomebrewId } from '../utils/slug';

interface BallCatch {
  multiplier: number;
  autoCatch: boolean;
  /** Added to the species' catch rate before the multipliers (Heavy Ball), summed over the matching rules. */
  rateModifier: number;
}

/** What the table knows about the throw: the thrower's Pokémon in battle, the round, and the DM's situation boxes. */
interface CatchSituation {
  thrower?: any;
  round?: number;
  /** The situations the DM ticked ('In or On Water', 'Night or Cave'...), read by check_catch_situation. */
  situations?: string[];
}

const catchRules = (ballId: string): Rule[] =>
  ((Object.hasOwn(ItemMechanics, String(ballId)) ? ItemMechanics[String(ballId)] : undefined) || []).filter((r: Rule) => r.event?.id === 'on_catch_attempt');

/** Whether an item (official id, or a campaign item by any spelling of its name) has catch rules. */
const isCatchBall = (ballId: string): boolean => catchRules(ballId).length > 0;

/** Every ball with catch data: the official ones first, then the campaign's (useHomebrewSync registers them). */
export const catchBalls = (): string[] => [...new Set([...POKE_BALLS, ...Object.keys(ItemMechanics)])].filter(isCatchBall);

/** Every ball a caught Pokémon can sit in: the official list plus campaign balls. */
export const allPokeBalls = (): string[] => [...new Set([...POKE_BALLS, ...catchBalls()])];

/** The DM checkboxes a ball asks about: the `situation` of every check_catch_situation in its rules, in order. */
export const ballSituations = (ballId: string): string[] => [...new Set(catchRules(ballId)
  .flatMap(r => (r.conditions || []).filter((c: any) => c.id === 'check_catch_situation').map((c: any) => String(c.parameters?.situation || '').trim()))
  .filter(Boolean))];

/**
 * A ball thrown at `target`: its on_catch_attempt rules in order, with `self` = the Pokémon being caught and `target` =
 * the thrower's Pokémon in battle (Level Ball, Love Ball; the wild one itself when there is none). The last
 * catch_multiplier whose conditions hold wins (Beast Ball: 0.1, then 5 on an Ultra Beast); a multiplier may be a formula
 * ([user.level] = the wild one, [target.level], [battle.turn]...). catch_rate_modifier amounts add up; auto_catch makes
 * it a sure catch (Master Ball). No rules: x1.
 */
export function ballCatch(ballId: string, target: any, combatants: any[] = [], situation: CatchSituation = {}): BallCatch {
  const thrower = situation.thrower || target;
  const context: any = {
    attacker: thrower, target: thrower, defender: thrower,
    session: { round: situation.round || 1 },
    battleEngine: { combatants: combatants.length ? combatants : [target] },
    catchSituations: situation.situations || []
  };
  const amount = (value: unknown) => (value === undefined || value === null || String(value).trim() === ''
    ? NaN : evaluateFormula(String(value), target, thrower, context, true));
  let multiplier = 1;
  let autoCatch = false;
  let rateModifier = 0;
  for (const rule of catchRules(ballId)) {
    if (!evaluateAllConditions(rule.conditions, target, context)) continue;
    for (const action of rule.actions || []) {
      if (action.id === 'catch_multiplier') {
        const m = amount(action.parameters?.multiplier);
        if (Number.isFinite(m) && m >= 0) multiplier = m;
      }
      if (action.id === 'catch_rate_modifier') {
        const n = amount(action.parameters?.amount);
        if (Number.isFinite(n)) rateModifier += n;
      }
      if (action.id === 'auto_catch') autoCatch = true;
    }
  }
  return { multiplier, autoCatch, rateModifier };
}

/** A ball's display name: 'poke-ball' -> 'Poké Ball', 'dream catcher' -> 'Dream Catcher'. */
export const ballLabel = (id: string): string => (id === 'poke-ball' ? 'Poké Ball' : isHomebrewId(id) ? displayName(id)
  : String(id).split(/[-\s]+/).filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' '));
