// One use of a move (executeMoveAction, PS sim/battle-actions.ts runMove / useMove): the shared state and helpers its
// phases use. The phases: movePreparation, moveSetup, hitSteps, moveDamage, afterHit, afterMove.
import { benchCanReplace } from '../battleSetup';
import { rollFor, rollName } from '../rolls';
import { abilityLabel, isCombatantLevitating, checkDynamicProperty, resolveCustomAbilityLog } from '../CombatantProperties';
import { typeMultiplierIgnoringImmunity } from '../damageModifiers';
import { pivotPasses } from '../rules/ruleHelpers';
import { toPsId } from '../psMoves';
import { getTypeMultiplier } from '../TypeDictionary';
import { revertCombatantState, handleEntryFieldResolution, replaceInSlot, allyFaintEvent } from './TurnShared';

/**
 * Type effectiveness of a move on a target, using the campaign's custom types. Ground follows PS sim/pokemon.ts
 * runImmunity / isGrounded: a Levitate (or otherwise levitating) target is immune, unless the attacker ignores its
 * breakable ability (pass `engineContext.attacker`); a grounded Flying type (Iron Ball, Gravity, ...) is hit.
 */
export function getMoveTypeMultiplier(moveType: string, target: any, session: any, engineContext: any): number {
  const customTypes = session?.customTypes || session?.custom_types || {};
  const mult = typeMultiplierIgnoringImmunity(engineContext?.attacker, moveType, target.types || [], engineContext, customTypes, target);
  if (moveType !== 'ground') return mult;
  const levitating = isCombatantLevitating(target, engineContext);
  if (mult === 0 && !levitating) {
    const nonFlyingTypes = (target.types || []).filter((t: string) => t.toLowerCase() !== 'flying');
    return getTypeMultiplier(moveType, nonFlyingTypes.length > 0 ? nonFlyingTypes : ['normal'], customTypes);
  }
  return levitating ? 0 : mult;
}

/**
 * The last damaging hit a foe landed on `target` this turn (PS counter / mirrorcoat condition.onDamagingHit and
 * metalburst's lastDamagedBy): its category and the HP it took. Substitute hits don't count. Cleared at turn end.
 */
export function recordFoeHit(target: any, actor: any, move: any, damage: number) {
  if (damage <= 0 || !actor || actor.side === target.side) return;
  target.hit_this_turn = { category: String(move?.category || '').toLowerCase(), damage, source_id: actor.id };
}

/** A planned hit that did no damage, for the turn preview (previewTurn): why, if it says. */
export function noDamageOutcome(res: any, targetName: string, text?: string) {
  res.outcome = { targetName, damage: 0, isCrit: false, isStab: false, text };
}

/** The combatant as its item alone sees it (Mold Breaker ignores abilities, not items) and as its ability alone does. */
export const withoutAbility = (c: any) => ({ ...c, ability_id: 'none', ability: null, custom_ability: null });
export const withoutItem = (c: any) => ({ ...c, held_item_consumed: true });

/**
 * The state one use of a move shares across its phases: the turn's tables (the executeMoveAction arguments), the
 * user's log name, the engine context, and the helpers for HP loss, fainting, pivots and forced switches.
 */
export function createMoveRun(
  actor: any,
  moveName: string,
  preview: any,
  activeStates: any[],
  combatantsAll: any[],
  session: any,
  dmOverrides: Record<string, any>,
  redirectMap: Record<string, string>,
  nextActiveIds: string[],
  _switchedOutClones: any[],
  pendingFaints: any[],
  pendingPivots: any[],
  hpUpdates: Record<string, number>,
  statusUpdates: Record<string, any[]>,
  statStageUpdates: Record<string, Record<string, number>>,
  nextLogs: string[],
  isDancerTriggered: boolean,
  bouncedMove: any,
  futureHit: boolean
) {
  const actorLogName = actor.name || actor.species_id;
  const engineContext = {
    session,
    battleEngine: {
      weather: session.field_effects?.weather || 'Clear',
      terrain: session.field_effects?.terrain || '',
      combatants: activeStates
    }
  };

  // The move this action uses, by PS id (Disable, Torment, Imprison, choice and lock checks)
  const sameMove = (a: unknown) => toPsId(a) === toPsId(moveName);

  const addPendingFaint = (id: string, name: string, side: string, ownerId: string) => {
    if (!pendingFaints.some(f => f.pokemonId === id)) {
      pendingFaints.push({
        pokemonId: id,
        name,
        side,
        ownerId: ownerId || ''
      });
      allyFaintEvent(activeStates.find(c => c.id === id), activeStates, nextLogs, session);
    }
  };

  // HP lost outside the damage step (recoil, crash, Spiky Shield): clamp, record, log, and queue the faint
  const loseHp = (c: any, name: string, amount: number, log: string) => {
    c.current_hp = Math.max(0, c.current_hp - amount);
    hpUpdates[c.id] = c.current_hp;
    nextLogs.push(log);
    if (c.current_hp === 0) {
      nextLogs.push(`💀 ${name} fainted!`);
      addPendingFaint(c.id, name, c.side, c.owner_id);
    }
  };
  const faintNow = (c: any, name: string, log: string) => {
    c.current_hp = 0;
    hpUpdates[c.id] = 0;
    nextLogs.push(log);
    addPendingFaint(c.id, name, c.side, c.owner_id);
  };
  // A pivot move's switch-out; pass_stat_stages (Baton Pass: stages and volatiles) and pass_substitute (Shed Tail)
  // say what the replacement receives (TurnResolver passedState)
  // (a string is a non-move reason: 'eject-button')
  const addPendingPivot = (id: string, name: string, side: string, ownerId: string, pivotParams: Record<string, any> | string, statStages: any, substituteHp?: number) => {
    if (!pendingPivots.some(p => p.pokemonId === id)) {
      const passes = pivotPasses(typeof pivotParams === 'string' ? {} : pivotParams);
      pendingPivots.push({
        pokemonId: id,
        name,
        side,
        ownerId: ownerId || '',
        reason: typeof pivotParams === 'string' ? pivotParams : passes.stages ? 'baton-pass' : passes.substitute ? 'shed-tail' : 'standard',
        pass_stat_stages: passes.stages,
        pass_substitute: passes.substitute,
        stat_stages: statStages,
        substitute_hp: substituteHp
      });
    }
  };

  const findActive = (id: string) => activeStates.find((c: any) => c.id === id);

  /** Drags `victim` out for a teammate the table picks (Roar, Whirlwind, Dragon Tail; Red Card on the attacker). */
  const dragOut = (victim: any): boolean => {
    const victimName = victim.name || victim.species_id;
    if (checkDynamicProperty(victim, engineContext, 'suction_cups_anchored') || checkDynamicProperty(victim, engineContext, 'block_forced_switch')) {
      const abName = abilityLabel(victim, 'Suction Cups');
      nextLogs.push(resolveCustomAbilityLog(victim, 'suction_cups_block', "But [name] is anchored by its [ability] and cannot be dragged out!", {
        '[name]': victimName,
        '[ability]': abName
      }));
      return false;
    }
    const benchedAllies = combatantsAll.filter(c => c.side === victim.side && c.id !== victim.id && c.current_hp > 0 && !nextActiveIds.includes(c.id) && benchCanReplace(victim, c));
    if (benchedAllies.length === 0) {
      nextLogs.push(`❌ But there was no teammate to drag out!`);
      return false;
    }
    const pick = rollFor(`forcedSwitch_${victim.id}`, `Which Pokémon is dragged in to replace ${rollName(victim)}?`, {
      choices: benchedAllies.map(c => ({ value: c.id, label: rollName(c) }))
    }, dmOverrides);
    const randomAlly = benchedAllies.find(c => c.id === pick) || benchedAllies[0];
    replaceInSlot(nextActiveIds, victim.id, randomAlly.id);
    const victimIdx = activeStates.findIndex((c: any) => c.id === victim.id);
    if (victimIdx > -1) activeStates.splice(victimIdx, 1);
    const newCloned = JSON.parse(JSON.stringify(randomAlly));
    newCloned.side = victim.side;
    activeStates.push(newCloned);
    revertCombatantState(victim);
    victim.stat_stages = { hp: 0, attack: 0, defense: 0, "special-attack": 0, "special-defense": 0, speed: 0, accuracy: 0, evasion: 0 };
    victim.status_conditions = (victim.status_conditions || []).filter((st: any) => !st.is_volatile);
    handleEntryFieldResolution(newCloned, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs, combatantsAll);
    nextLogs.push(`🌪️ ${victimName} was dragged out! ${randomAlly.name || randomAlly.species_id} was forced onto the field!`);
    return true;
  };

  return {
    actor, moveName, preview, activeStates, combatantsAll, session, dmOverrides, redirectMap, nextActiveIds,
    _switchedOutClones, pendingFaints, pendingPivots, hpUpdates, statusUpdates, statStageUpdates, nextLogs,
    isDancerTriggered, bouncedMove, futureHit, actorLogName, engineContext, sameMove, addPendingFaint, loseHp,
    faintNow, addPendingPivot, findActive, dragOut,
    /** Set by executeMoveAction: `user` uses `called` now (PS useMove: Sleep Talk, Metronome, Instruct). */
    runCalledMove: (() => {}) as (user: any, called: string, calledData: any, unknownMove: boolean, withPp?: boolean) => void
  };
}

export type MoveRun = ReturnType<typeof createMoveRun>;

/** What prepareMove settled: the move's data with its rules, and the bookkeeping later phases update. */
export interface MovePlan {
  moveLower: string;
  moveData: any;
  titleMove: string;
  isStatusCategory: boolean;
  moveWithTriggers: any;
  /** The Locked Move volatile this use continues (no PP; lock_move) */
  lockedInto: any;
  /** This turn's entry in field_effects.moves_this_turn (success once it connects) */
  turnMove: any;
}

/** The hit loop over the move's targets (PS trySpreadMoveHit / hitStepMoveHitLoop) and what it adds up. */
export interface HitLoop {
  hitIndexMap: Record<string, number>;
  hitsTarget: Record<string, boolean>;
  multiAccuracy: any;
  rerollsHits: boolean;
  stoppedTargets: Set<string>;
  moveLabel: string;
  actorPreviousHp: number;
  targetInitialHp: Record<string, number>;
  bondModifier: number;
  isMultiHit: boolean;
  splitHits: boolean;
  isSpreadHit: boolean;
  /** PS move.totalDamage, for recoil and Shell Bell */
  totalDamage: number;
  /** The hit number across every target ([user.striker_attack]) */
  damageHits: number;
  /** The Pokémon (not Substitutes) this move damaged */
  damagedIds: Set<string>;
  moveConnected: boolean;
  hitForSelfDestruct: boolean;
  /** The loop stops (charging, a pivot, a bounce, a phaze) */
  skipResolutions: boolean;
  bounces: (holder: any) => boolean;
  bounceBack: (holder: any) => void;
}

/**
 * A hit that reached its target: the hit number on it, its log label, the target's log name (taken before the hit, so a
 * form change during it doesn't rename the target in this hit's logs), and whether the user ignores its ability.
 */
export interface HitInfo {
  index: number;
  hitLabel: string;
  targetLogName: string;
  attackerBypasses: boolean;
}

/** What one hit did: the target's HP before it, the damage, the HP it (or its Substitute) lost, a crit, a damage shield. */
export interface HitDamage {
  previousHp: number;
  /** The hit's damage from the formula (or the DM's typed damage), before shields, Sturdy or a Substitute */
  rawDamage: number;
  dmg: number;
  hpLost: number;
  isCrit: boolean;
  shieldBlocked: boolean;
}
