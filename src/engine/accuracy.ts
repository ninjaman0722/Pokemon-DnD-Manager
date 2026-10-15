// The hit chance of a move on one target, step by step as PS sim/battle-actions.ts hitStepAccuracy.
import { sideConditionRules } from './data/fields';
import { cannotMiss, checkDynamicProperty, getHolderPassives, isAbilityBypassedFor } from './CombatantProperties';
import { getDamageModifiers, getPassiveStatMultiplier } from './damageModifiers';
import { isCombatantSemiInvulnerable } from './immunity';
import { psModify, chainModifiers } from './DamageCalculator';
import { getMoveAction } from './turn/TurnShared';
import { getPsMove } from './psMoves';
import { evaluateAllConditions } from './rules/conditions';
import { MAX_STAGE } from './rules/ruleBasics';
import { isLockedOn } from './rules/ruleHelpers';
import { MoveMechanics } from './data/MoveMechanics';

/**
 * A move's own set_accuracy passives (PS onModifyMove `move.accuracy = ...`: Thunder / Hurricane never miss in rain
 * and are 50% in sun, Blizzard never misses in hail / snow). The last matching one wins; 'always' = can't miss.
 */
function setAccuracy(attacker: any, target: any, move: any, state: any): number | true | undefined {
  const rules = [...(move?.custom ? move.triggers || [] : []), ...(MoveMechanics[String(move?.name || '').toLowerCase().replace(/ /g, '-').replace(/'/g, '')] || [])];
  const context: any = { ...state, attacker, target, defender: target, move };
  let result: number | true | undefined;
  for (const rule of rules) {
    if (rule.event?.id !== 'passive') continue;
    const action = rule.actions?.find((a: any) => a.id === 'set_accuracy');
    if (!action || !evaluateAllConditions(rule.conditions, attacker, context)) continue;
    const value = action.parameters?.accuracy;
    result = String(value).toLowerCase() === 'always' ? true : Number(value);
  }
  return result;
}

const hasType = (c: any, type: string) => (c?.types || []).some((t: string) => String(t).toLowerCase() === type.toLowerCase());

/**
 * One-hit-KO accuracy (PS hitStepAccuracy `if (move.ohko)`): base 30, or 20 for an Ice OHKO (Sheer Cold) from a
 * user without that type; + (user level - target level); the target is immune when its level is higher or it has
 * the OHKO's type. Homebrew: the ohko_move action's base_accuracy, target_immunity_type and non_type_accuracy.
 */
function ohkoSpec(move: any): { base: number; type?: string; nonTypeAccuracy?: number } | null {
  const ps = getPsMove(move);
  const action = getMoveAction(move?.name || '', 'ohko_move', move);
  if (!ps?.ohko && !action) return null;
  const p = action?.parameters || {};
  const type = p.target_immunity_type || (typeof ps?.ohko === 'string' ? ps.ohko : undefined);
  const nonTypeAccuracy = p.non_type_accuracy ?? p.non_ice_accuracy ?? (typeof ps?.ohko === 'string' ? 20 : undefined);
  return { base: Number(p.base_accuracy) || 30, type: type || undefined, nonTypeAccuracy: nonTypeAccuracy ?? undefined };
}

/** The stage multiplier PS applies once: trunc(acc * (3 + s) / 3) or trunc(acc * 3 / (3 - s)). */
function applyStage(accuracy: number, stage: number): number {
  if (stage > 0) return Math.trunc(accuracy * (3 + stage) / 3);
  if (stage < 0) return Math.trunc(accuracy * 3 / (3 - stage));
  return accuracy;
}

/**
 * `true` = can't miss (no roll), 'immune' = the OHKO move fails, else the % chance to hit:
 * 1. OHKO moves skip every modifier (level formula above).
 * 2. Otherwise (after the move's own set_accuracy) a never-miss move (PokéAPI accuracy null, PS `accuracy: true`) stays true; a numbered one gets the
 *    ModifyAccuracy chain (modify_accuracy rules with damage-rule owners: Compound Eyes, Hustle, Victory Star, Wide /
 *    Zoom Lens are the attacker's (side's); Bright Powder, Lax Incense, Sand Veil, Snow Cloak, Tangled Feet the
 *    target's, skipped under Mold Breaker when breakable; homebrew multiply_stat accuracy / evasion passives too),
 *    then ONE stage = clamp(accuracy stage - evasion stage, -6, 6). Unaware zeroes the other side's stage; Keen Eye,
 *    Mind's Eye, Illuminate (ignore_evasion) and PS ignoreEvasion moves skip the evasion stage.
 * 3. Self-targeting status moves always hit; so do cannot_miss moves: No Guard on either side (PS noguard
 *    onAnyAccuracy), and a move's own cannot_miss rule (Toxic from a Poison type).
 */
export function getHitAccuracy(attacker: any, target: any, move: any, state: any): number | true | 'immune' {
  // PS lockon.condition.onSourceAccuracy: the user's moves on its Lock-On target can't miss
  if (isLockedOn(attacker, target)) return true;
  const ps = getPsMove(move);
  const raw = move?.accuracy;
  let accuracy: number | true = ps?.accuracy === true || raw === true || raw == null || Number(raw) <= 0 ? true : Number(raw);
  accuracy = setAccuracy(attacker, target, move, state) ?? accuracy;
  const ohko = ohkoSpec(move);
  const semiInvulnerable = target && target.id !== attacker?.id && isCombatantSemiInvulnerable(target, move, state).isInvulnerable;
  if (ohko) {
    if (!semiInvulnerable) {
      accuracy = ohko.type && ohko.nonTypeAccuracy !== undefined && !hasType(attacker, ohko.type) ? ohko.nonTypeAccuracy : ohko.base;
      const level = (c: any) => Number(c?.level) || 50;
      if (level(attacker) < level(target) || (ohko.type && hasType(target, ohko.type))) return 'immune';
      accuracy += level(attacker) - level(target);
    }
  } else if (accuracy !== true) {
    const withMove = { ...state, attacker, move };
    // The target's own onModifyAccuracy that replaces the number (PS wonderskin: status moves are 50%; breakable)
    if (target && target.id !== attacker?.id) {
      const set = getHolderPassives(target, { ...withMove, target, defender: target }, 'set_accuracy')
        .filter((p: any) => p.source !== 'ability' || !isAbilityBypassedFor(target, withMove));
      if (set.length) accuracy = Number(set[set.length - 1].parameters?.accuracy) || accuracy;
    }
    const mods = [
      ...getDamageModifiers(attacker, target, move, withMove, 'accuracy'),
      getPassiveStatMultiplier(attacker, withMove, 'accuracy'),
      // field / side conditions on the user's side (Gravity: PS gravity.condition.onModifyAccuracy chainModify([6840, 4096]))
      ...sideConditionRules(attacker, state?.session).filter(r => r.event?.id === 'passive').flatMap(r => r.actions || [])
        .filter((a: any) => a.id === 'multiply_stat' && String(a.parameters?.stat).toLowerCase() === 'accuracy').map((a: any) => Number(a.parameters.multiplier) || 1),
      1 / getPassiveStatMultiplier(target, withMove, 'evasion')
    ];
    accuracy = psModify(accuracy, chainModifiers(mods));
    const bypassState = { ...state, attacker, target };
    const unaware = (c: any) => checkDynamicProperty(c, bypassState, 'ignore_stat_stages', { target: 'opponent' });
    let stage = unaware(target) ? 0 : Math.max(-MAX_STAGE, Math.min(MAX_STAGE, Number(attacker?.stat_stages?.accuracy) || 0));
    const ignoresEvasion = !!ps?.ignoreEvasion || checkDynamicProperty(attacker, bypassState, 'ignore_evasion') || unaware(attacker);
    if (!ignoresEvasion) stage = Math.max(-MAX_STAGE, Math.min(MAX_STAGE, stage - (Number(target?.stat_stages?.evasion) || 0)));
    accuracy = applyStage(accuracy, stage);
  }
  const selfStatus = String(move?.category || '').toLowerCase() === 'status' && (ps?.target === 'self' || target?.id === attacker?.id);
  if (selfStatus) return true;
  const noGuard = cannotMiss(attacker, target, state, move);
  // The target's onAccuracy `return true` (PS minimize.condition for flags.minimize moves, glaiverush.condition): an
  // always_hit passive on the target whose conditions hold with the move
  const exposed = !!target && target.id !== attacker?.id &&
    getHolderPassives(target, { ...state, attacker, target, defender: target, move }, 'always_hit').length > 0;
  return noGuard || exposed ? true : accuracy;
}
