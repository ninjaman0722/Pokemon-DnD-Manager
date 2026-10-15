// Immunities from rules: statuses, absorbing and redirecting moves, stat drops, semi-invulnerability.

import { MoveMechanics } from './data/MoveMechanics';
import { TypeEffectiveness } from './TypeDictionary';
import { actionProvides, checkDynamicProperty, doesAttackerBypassAbilities, fieldRules, getHolderPassives, getMovePassiveParams, getPassiveActionParameters, heldItemRules, isAbilityBypassedFor, isAbilitySuppressed, perkRules, typeGuarded } from './CombatantProperties';
import { effectiveWeather } from './DamageCalculator';
import { evaluateAllConditions } from './rules/conditions';
import { evaluateFormula } from './rules/formula';
import { getAbilityTriggers, getItemTriggers, statusTriggers } from './rules/triggers';
import { getPsMove } from './psMoves';
import { isMajorStatus, moveHasFlag, moveSlug, statusId, statusMatches, weatherRuleChain } from './rules/ruleHelpers';

interface TypeInterceptionResult {
  wasAbsorbed: boolean;
  healPercent?: number;
  activateFlag?: string;
  /** The absorber's stat boost (PS motordrive/sapsipper/stormdrain/lightningrod/windrider onTryHit this.boost). */
  boost?: { stat: string; stages: number };
  blockedByWonderGuard?: boolean;
}

/** Whether an absorb_damage action takes this move: by its type, or by a move flag (Wind Rider: flags.wind). */
function absorbsMove(params: any, moveType: string, move?: any): boolean {
  if (params?.move_flag) return !!move && moveHasFlag(move, String(params.move_flag).toLowerCase());
  return String(params?.type || '').toLowerCase() === String(moveType || '').toLowerCase();
}

/**
 * The live Pokémon that draws this move to itself (PS lightningrod / stormdrain onAnyRedirectTarget): an absorb_damage
 * with redirect for the move's type, on anyone but the user, for single-target moves (PS target normal, any,
 * adjacentFoe, randomNormal; not pledge combos). Mold Breaker ignores it (breakable).
 */
/**
 * PS followme / ragepowder condition.onFoeRedirectTarget (sim/pokemon.ts getMoveTargets): the foe of `actor` whose
 * redirect_moves passive (Follow Me / Rage Powder status) draws this single-target move aimed at `targetId`, or null.
 * Not for a tracksTarget move (track_target: Snipe Shot, Stalwart, Propeller Tail), and Rage Powder not for a Grass /
 * powder-immune attacker. Shared by the executor and the turn preview.
 */
export function followMeDrawer(actor: any, move: any, targetIds: string[], targetId: string, combatants: any[], state: any): any | null {
  if (getMovePassiveParams(actor, move, state, 'track_target').length > 0) return null;
  const psTarget = getPsMove(move)?.target || ({ 'users-field': 'allySide', 'user-and-allies': 'allyTeam' } as Record<string, string>)[move?.target];
  const isStatus = String(move?.category || 'physical').toLowerCase() === 'status';
  const singleTarget = new Set(targetIds).size === 1 && targetId !== actor.id &&
    (psTarget ? ['normal', 'any', 'adjacentFoe', 'randomNormal'].includes(psTarget) : !isStatus || String(move?.target || 'selected-pokemon') === 'selected-pokemon');
  if (!singleTarget) return null;
  return combatants.find((o: any) => o.side !== actor.side && o.current_hp > 0 && o.id !== targetId &&
    getHolderPassives(o, state, 'redirect_moves').some((p: any) => !p.parameters?.powder ||
      !((actor.types || []).some((t: string) => t.toLowerCase() === 'grass') || checkDynamicProperty(actor, state, 'powder_immunity')))) || null;
}

export function findMoveRedirector(actor: any, move: any, moveType: string, combatants: any[], state?: any): any | null {
  const psTarget = getPsMove(move)?.target;
  if (psTarget ? !['normal', 'any', 'adjacentFoe', 'randomNormal'].includes(psTarget) : false) return null;
  if (moveHasFlag(move, 'pledgecombo') || doesAttackerBypassAbilities(actor, state)) return null;
  return combatants.find((c: any) => c && c.id !== actor.id && c.current_hp > 0 && !isAbilitySuppressed(c, state) &&
    getAbilityTriggers(c).some((r: any) => r.event?.id === 'passive' && (r.actions || []).some((a: any) =>
      a.id === 'absorb_damage' && String(a.parameters?.redirect).toLowerCase() === 'true' && absorbsMove(a.parameters, moveType, move)))) || null;
}

function checkDynamicAbsorption(combatant: any, state: any, incomingType: string, move?: any): TypeInterceptionResult {
  if (!combatant) return { wasAbsorbed: false };
  
  const allTriggers = [
    ...getAbilityTriggers(combatant),
    ...heldItemRules(combatant, state),
    ...perkRules(combatant),
    ...statusTriggers(combatant),
    ...fieldRules(state)
  ];

  for (const rule of allTriggers) {
    if (rule.event?.id === 'passive') {
      const context = state ? { battleEngine: state.battleEngine || state, ...state } : { battleEngine: {} };
      if (evaluateAllConditions(rule.conditions, combatant, context)) {
        for (const action of rule.actions || []) {
          if (action.id === 'absorb_damage' && absorbsMove(action.parameters, incomingType, move)) {
            const p = action.parameters || {};
            const effect = p.effect || 'Nullify Only';
            const stages = Number(p.boost_stages ?? 1) || 0;
            const boost = p.boost_stat && p.boost_stat !== 'None' && stages ? { stat: p.boost_stat, stages } : undefined;
            if (effect === 'Heal 25%') return { wasAbsorbed: true, healPercent: 0.25, boost };
            if (effect === 'Power Up Offense') return { wasAbsorbed: true, activateFlag: `powered_up_by_${incomingType.toLowerCase()}`, boost };
            return { wasAbsorbed: true, boost }; // Nullify Only
          }
        }
      }
    }
  }
  return { wasAbsorbed: false };
}

/**
 * Evaluates type absorption immunities (e.g., Volt Absorb, Water Absorb, Flash Fire, Wonder Guard).
 */
export function evaluateTypeInterception(
  target: any,
  moveType: string,
  moveCategory: string,
  typeMultiplier: number,
  state?: any,
  move?: any
): TypeInterceptionResult {
  if (!target) return { wasAbsorbed: false };
  const mt = moveType.toLowerCase();
  
  // Evaluate explicit 'absorb_damage' action from homebrew engine
  const absorbResult = checkDynamicAbsorption(target, state, mt, move);
  if (absorbResult.wasAbsorbed) return absorbResult;
  
  // Generic Wonder Guard / Immunity check via rules
  const triggers = getAbilityTriggers(target);
  if (triggers) {
    for (const rule of triggers) {
      // Legacy wonder_guard_shield check
      for (const action of rule.actions || []) {
        if (action.id === 'wonder_guard_shield') {
          if (typeMultiplier <= 1.0 && moveCategory.toLowerCase() !== 'status') {
            return { wasAbsorbed: true, blockedByWonderGuard: true };
          }
        }
      }

      // A status move deals no damage, so a 0x damage rule (Magic Guard, Wonder Guard) doesn't make the holder immune to it
      if (rule.event?.id === 'on_damage_calculation' && moveCategory.toLowerCase() !== 'status') {
        const context = {
          battleEngine: state?.battleEngine || state || {},
          attacker: state?.attacker || (state?.combatants?.find((c: any) => c.side !== target.side)),
          target: target,
          defender: target,
          move: { ...(move || {}), type: moveType, category: moveCategory },
          typeMultiplier,
          isCritical: false,
          damageType: 'direct'
        };
        if (evaluateAllConditions(rule.conditions, target, context)) {
          for (const action of rule.actions || []) {
            if (action.id === 'multiply_damage') {
              const mult = evaluateFormula(String(action.parameters?.multiplier), target, target, context, true);
              if (mult === 0) {
                return { wasAbsorbed: true, blockedByWonderGuard: true };
              }
            }
          }
        }
      }
    }
  }
  
  return { wasAbsorbed: false };
}

export function evaluateStatStageReduction(
  target: any,
  stat: string,
  isIntimidate: boolean,
  state?: any
): { isBlocked: boolean; modifyInstead?: number } {
  if (!target) return { isBlocked: false };
  const s = stat.toLowerCase();

  // Gather rules and evaluate on_stat_reduction event
  const abTriggers = getAbilityTriggers(target);
  const itemTriggers = getItemTriggers(target);
  const rules = [...(abTriggers || []), ...(itemTriggers || [])];

  if (rules && rules.length > 0) {
    const statReductionRules = rules.filter((r: any) => r.event?.id === 'on_stat_reduction');
    for (const rule of statReductionRules) {
      const context = {
        battleEngine: state?.battleEngine || state || {},
        attacker: state?.attacker || state?.session?.attacker || state?.battleEngine?.attacker,
        target: target,
        defender: target,
        stat: stat,
        isIntimidate
      };
      if (evaluateAllConditions(rule.conditions, target, context)) {
        for (const action of rule.actions || []) {
          if (action.id === 'block_stat_reduction') {
            const statParam = (action.parameters?.stat || 'all').toLowerCase();
            if (statParam === 'all' || statParam === s || statParam === stat.toLowerCase()) {
              return { isBlocked: true };
            }
          }
        }
      }
    }
  }

  // General stat drop immunity
  if (checkDynamicProperty(target, state, 'stat_drop_immunity_all') || checkDynamicProperty(target, state, `stat_drop_immunity_${s}`)) {
    return { isBlocked: true };
  }
  
  // Intimidate specific overrides
  if (isIntimidate) {
    if (checkDynamicProperty(target, state, `intimidate_boost_${s}`)) {
      return { isBlocked: false, modifyInstead: 1 };
    }
    
    // Block Intimidate
    if (checkDynamicProperty(target, state, 'block_intimidate')) {
      return { isBlocked: true };
    }
  }
  
  // type_guard stat_drops on the Pokémon or a standing ally (PS flowerveil.onAllyTryBoost: Grass types)
  if (typeGuarded(target, state, 'stat_drops')) return { isBlocked: true };

  return { isBlocked: false };
}

/** Whether a Pokémon's ability or item immunity to this status also protects its allies (protects_allies). */
function shieldsAllies(ally: any, state: any, status: string): boolean {
  const rules = [
    ...(isAbilitySuppressed(ally, state) || isAbilityBypassedFor(ally, state) ? [] : getAbilityTriggers(ally)),
    ...heldItemRules(ally, state)
  ];
  const context = { ...(state?.battleEngine ? state : { battleEngine: state || {} }), attacker: ally, isEvaluatingPassive: true };
  return rules.some((rule: any) =>
    ['passive', 'on_incoming_status'].includes(rule.event?.id) &&
    (rule.actions || []).some((a: any) => String(a.parameters?.protects_allies).toLowerCase() === 'true' &&
      ((actionProvides(a, 'status_immunity_all') && (isMajorStatus(status) || statusId(status) === 'yawn')) || actionProvides(a, `status_immunity_${status}`) ||
        (a.id === 'block_status' && a.parameters?.status_value && statusMatches(status, a.parameters.status_value)))) &&
    evaluateAllConditions(rule.conditions, ally, context));
}

export function isImmuneToStatus(combatantOrAbilityId: any, statusName: string, state?: any): boolean {
  if (!combatantOrAbilityId) return false;
  
  let combatant: any = null;
  if (typeof combatantOrAbilityId === 'string') {
    combatant = { ability_id: combatantOrAbilityId };
  } else {
    combatant = combatantOrAbilityId;
  }
  
  // Status names compare through statusMatches (ruleHelpers): any spelling, and a poison immunity covers bad poison
  const st = statusName.toLowerCase();

  // PS comatose.onSetStatus: only a major status (volatiles such as confusion or Nightmare still start)
  if (isMajorStatus(statusName) && checkDynamicProperty(combatant, state, 'comatose_status_treatment')) return true;

  // Evaluate dynamic status immunity rules
  if (typeof combatantOrAbilityId !== 'string') {
    const checkStatusRules = (c: any) => {
      const abTriggers = isAbilitySuppressed(c, state) || isAbilityBypassedFor(c, state) ? [] : getAbilityTriggers(c);
      const itemTriggers = getItemTriggers(c);
      const rules = [...(abTriggers || []), ...(itemTriggers || [])];

      if (rules && rules.length > 0) {
        const incomingStatusRules = rules.filter((r: any) => r.event?.id === 'on_incoming_status');
        for (const rule of incomingStatusRules) {
          const context = {
            battleEngine: state?.battleEngine || state || {},
            attacker: state?.attacker || state?.session?.attacker || state?.battleEngine?.attacker,
            target: combatant,
            defender: combatant,
            status: statusName,
            statusName: statusName
          };
          if (evaluateAllConditions(rule.conditions, c, context)) {
            for (const action of rule.actions || []) {
              if (action.id === 'block_status') {
                const statusParam = (action.parameters?.status_value || action.parameters?.status || 'all').toLowerCase();
                if (statusParam === 'all' || statusMatches(statusName, statusParam)) {
                  return true;
                }
              }
            }
          }
        }
      }
      return false;
    };

    if (checkStatusRules(combatant)) return true;
  }

  // PS purifyingsalt / shieldsdown / mistyterrain: onSetStatus blocks the major statuses, onTryAddVolatile only Yawn
  if ((isMajorStatus(statusName) || statusId(statusName) === 'yawn') && checkDynamicProperty(combatant, state, 'status_immunity_all')) return true;
  if (checkDynamicProperty(combatant, state, `status_immunity_${st}`)) return true;

  // The weather's own immunities (PS sunnyday / desolateland onImmunity: `if (type === 'frz') return false`): a passive
  // block_status on the weather or one it counts_as (harsh sunshine), off while Cloud Nine / Air Lock is out
  const fieldState = state?.battleEngine ? state : { battleEngine: state || {}, session: state?.session };
  const weather = typeof combatantOrAbilityId === 'string' ? '' : effectiveWeather(fieldState);
  if (weather) {
    const context = { ...fieldState, target: combatant, isEvaluatingPassive: true };
    const blocks = weatherRuleChain(weather).some((rule: any) => rule.event?.id === 'passive' &&
      (rule.actions || []).some((a: any) => a.id === 'block_status' &&
        (String(a.parameters?.status ?? 'all').toLowerCase() === 'all' || statusMatches(statusName, String(a.parameters.status)))) &&
      evaluateAllConditions(rule.conditions, combatant, context));
    if (blocks) return true;
  }

  // An ally's immunity covers this Pokémon only when it says protects_allies (PS onAllySetStatus /
  // onAllyTryAddVolatile: Aroma Veil, Sweet Veil, Pastel Veil); Immunity, Insomnia, Purifying Salt... are the holder's own.
  if (typeof combatantOrAbilityId !== 'string' && combatant.side) {
    const engine = state?.battleEngine || state;
    const allies = (engine?.combatants || []).filter((c: any) => c.side === combatant.side && c.id !== combatant.id && c.current_hp > 0);
    if (allies.some((ally: any) => shieldsAllies(ally, state, st))) return true;
  }

  // type_guard statuses on the Pokémon or a standing ally (PS flowerveil.onAllySetStatus: major statuses;
  // onAllyTryAddVolatile: Yawn)
  if (typeof combatantOrAbilityId !== 'string' && (isMajorStatus(statusName) || statusId(statusName) === 'yawn') &&
    typeGuarded(combatant, state, 'statuses')) return true;

  // Type-based immunities (Fire immune to Burn, Poison/Steel to Poison, Electric to Paralysis, Ice to Freeze)
  // Bypassed if attacker has Corrosion
  const attacker = state?.attacker || state?.session?.attacker || state?.battleEngine?.attacker;
  let bypassesTypeImmunity = false;
  if (attacker) {
    const bypassActions = getPassiveActionParameters(attacker, state, 'bypass_status_immunity');
    for (const act of bypassActions) {
      if (statusMatches(statusName, act.parameters?.status || '')) {
        const bypassTypes = String(act.parameters?.bypass_type || '').toLowerCase().split(',').map(t => t.trim());
        const targetTypes = (combatant.types || []).map((t: string) => t.toLowerCase());
        if (targetTypes.some(t => bypassTypes.includes(t))) {
          bypassesTypeImmunity = true;
          break;
        }
      }
    }
  }

  // Type immunities (Fire can't be burned...) come from the type's status_immunities; the attacker's
  // bypass_status_immunity for this status and one of the target's types skips them (Corrosion: poison vs Steel/Poison)
  const typeImmunity = (combatant.types || []).flatMap((t: string) => TypeEffectiveness[t.toLowerCase()]?.status_immunities || [])
    .find((immune: string) => statusMatches(statusName, immune));
  if (typeImmunity && !bypassesTypeImmunity) return true;
  
  return false;
}

/**
 * Checks if a combatant is currently in a semi-invulnerable charging turn
 * and whether the incoming move can bypass it.
 */
export function isCombatantSemiInvulnerable(
  combatant: any,
  move: any,
  state?: any
): { isInvulnerable: boolean; bypasses: boolean } {
  if (!combatant) return { isInvulnerable: false, bypasses: false };

  const isFlying = checkDynamicProperty(combatant, state, 'semi_invulnerable_flying') || 
                   combatant.status_conditions?.some((s: any) => s.type.toLowerCase() === 'flying' || s.type.toLowerCase() === 'semi_invulnerable_flying');
  const isUnderground = checkDynamicProperty(combatant, state, 'semi_invulnerable_underground') || 
                        combatant.status_conditions?.some((s: any) => s.type.toLowerCase() === 'underground' || s.type.toLowerCase() === 'semi_invulnerable_underground');
  const isUnderwater = checkDynamicProperty(combatant, state, 'semi_invulnerable_underwater') || 
                       combatant.status_conditions?.some((s: any) => s.type.toLowerCase() === 'underwater' || s.type.toLowerCase() === 'semi_invulnerable_underwater');

  // PS data/conditions.ts commanding.onInvulnerability: return false (no move reaches a commanding Tatsugiri)
  if (combatant.status_conditions?.some((s: any) => String(s.type).toLowerCase() === 'commanding')) return { isInvulnerable: true, bypasses: false };

  if (!isFlying && !isUnderground && !isUnderwater) {
    return { isInvulnerable: false, bypasses: false };
  }

  if (!move) return { isInvulnerable: true, bypasses: false };
  const moveNameLower = moveSlug(move.id || move.name || '');

  const rules: any[] = move.triggers?.length ? move.triggers : (MoveMechanics[moveNameLower] || []);
  const bypassAction = rules.find(r => r.actions?.some((a: any) => a.id === 'bypass_semi_invulnerability'))
    ?.actions.find((a: any) => a.id === 'bypass_semi_invulnerability');
  const bypassTarget = bypassAction?.parameters?.bypasses;

  if (isFlying && bypassTarget === 'flying') {
    return { isInvulnerable: true, bypasses: true };
  }

  if (isUnderground && bypassTarget === 'underground') {
    return { isInvulnerable: true, bypasses: true };
  }

  if (isUnderwater && bypassTarget === 'underwater') {
    return { isInvulnerable: true, bypasses: true };
  }

  return { isInvulnerable: true, bypasses: false };
}
