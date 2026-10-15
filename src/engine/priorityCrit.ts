// Move priority (modify_priority, priority blocks) and critical-hit chance.

import { broadcastBattleEvent } from './rules/RuleEvaluator';
import { checkDynamicProperty, getHolderPassives, getMovePassiveParams, getPassiveActionParameters } from './CombatantProperties';
import { getPsMove } from './psMoves';
import { isCombatantSemiInvulnerable } from './immunity';
import { moveHasFlag } from './rules/ruleHelpers';

export function getModifiedMovePriority(pokemon: any, move: any, state?: any): number {
  if (!move) return 0;
  
  // If it's a called move, we completely ignore the called move's own priority and use the calling move's priority!
  if (move.callingMovePriority !== undefined || move.calling_move_priority !== undefined) {
    return move.callingMovePriority !== undefined ? move.callingMovePriority : move.calling_move_priority;
  }

  let priority = move.priority ?? getPsMove(move)?.priority ?? 0;

  const engineContext = state?.battleEngine ? state : {
    session: state?.session || state,
    battleEngine: {
      weather: state?.session?.field_effects?.weather || 'Clear',
      combatants: state?.battleEngine?.combatants || []
    }
  };

  // Priority bonuses are modify_priority rules (the user's ability / item: Prankster, Gale Wings, Triage; the move's
  // own rules: Grassy Glide), gated by their conditions
  for (const p of getMovePassiveParams(pokemon, move, engineContext, 'modify_priority')) {
    priority += Number(p.amount) || 0;
  }

  return priority;
}

/** PS sim/battle-actions.ts getDamage, Gen 7+: the 1-in-N crit chance per crit stage (stage 0 never crits). */
const CRIT_MULT = [0, 24, 8, 2, 1];

/** PS getDamage: critRatio is clamped to the table (stage 4+ always crits). */
export const MAX_CRIT_STAGE = CRIT_MULT.length - 1;

/**
 * A hit's critical-hit chance in %, per PS getDamage: willCrit moves always crit; otherwise the stage is the
 * move's critRatio (default 1; Stone Edge 2) plus ModifyCritRatio bonuses, clamped to 0-4, then 1/[0,24,8,2,1].
 * Bonuses: `boost_critical_stage` passives (+`stages`, default 1: Scope Lens, Razor Claw, Super Luck),
 * `focus_critical_rate` passives (+2: Leek/Stick, Lucky Punch), the Focus Energy status (+2) and Dragon Cheer
 * (+2 for Dragon types, else +1). An always_critical passive (Merciless) is a sure crit.
 */
export function getCritChance(attacker: any, target: any, move: any, state?: any): number {
  if (!move) return 100 / CRIT_MULT[1];
  if (move.willCrit ?? getPsMove(move)?.willCrit) return 100;
  const context = { ...(state?.battleEngine ? state : { battleEngine: state || {} }), attacker, target, defender: target, move };
  if (checkDynamicProperty(attacker, context, 'always_critical', undefined, context)) return 100;
  let stage = move.critRatio ?? getPsMove(move)?.critRatio ?? 1;
  // the ability's, item's and statuses' (Focus Energy +2, Dragon Cheer) boost_critical_stage passives
  for (const act of getHolderPassives(attacker, context, 'boost_critical_stage')) stage += Number(act.parameters?.stages) || 1;
  stage += 2 * getPassiveActionParameters(attacker, context, 'focus_critical_rate').length;
  stage = Math.max(0, Math.min(MAX_CRIT_STAGE, stage));
  return stage === 0 ? 0 : 100 / CRIT_MULT[stage];
}

export function isTargetImmuneToPriority(attacker: any, target: any, move: any, state?: any): boolean {
  if (!attacker || !target || !move) return false;

  // 1. Self-targeting moves and the ignores_priority_block group (Pursuit, Metronome) are never blocked
  if (move.target_type === 'self' || move.tabletop_mechanics?.range_type === 'self' || moveHasFlag(move, 'ignores_priority_block')) {
    return false;
  }

  const engine = state?.battleEngine || state || {};

  // 2. PS data/abilities.ts dazzling/queenlymajesty/armortail onFoeTryMove: moves aimed at the foe's side
  // ('foeSide': hazards) and at the whole field ('all') are not blocked, except the priority_blockable_field_move
  // group (moveGroups.json: Perish Song, Flower Shield, Rototiller); spread moves are. Homebrew moves use the
  // PokéAPI-style target names.
  const psTarget = getPsMove(move)?.target;
  const fieldTarget = psTarget
    ? psTarget === 'self' || psTarget === 'foeSide' || (psTarget === 'all' && !moveHasFlag(move, 'priority_blockable_field_move'))
    : ['user', 'opponents-field', 'users-field'].includes(String(move.target || '')) ||
      (move.target === 'entire-field' && !moveHasFlag(move, 'priority_blockable_field_move'));
  if (fieldTarget) {
    return false;
  }
  
  const combatants = engine.combatants || state.activeCombatants || [];
  const mockEngine = {
    ...engine,
    combatants
  };
  
  const beforeMoveResults = broadcastBattleEvent(mockEngine, 'on_before_move_execution', {
    attacker: attacker,
    target: target,
    defender: target,
    move: move
  });
  
  for (const res of beforeMoveResults) {
    if ((res as any).blockMove) {
      return true;
    }
  }
  return false;
}

/**
 * PS data/moves.ts psychicterrain.condition.onTryHit: a move whose priority (after Prankster, Gale Wings...) is above
 * 0.1, aimed at a foe that is grounded and not semi-invulnerable, fails; self-targeting moves don't count. The terrain
 * says so with a passive priority_immunity for its (grounded) holders, so a homebrew terrain can do the same.
 */
export function terrainBlocksPriority(attacker: any, target: any, move: any, state?: any): boolean {
  if (!attacker || !target || attacker.side === target.side) return false;
  const psTarget = getPsMove(move)?.target;
  if (psTarget === 'self' || move.target_type === 'self' || move.target === 'user') return false;
  if (getModifiedMovePriority(attacker, move, state) <= 0.1) return false;
  if (isCombatantSemiInvulnerable(target, move, state).isInvulnerable) return false;
  return checkDynamicProperty(target, state, 'priority_immunity');
}
