import { addHazardLayer, broadcastBattleEvent, runRules, blocksIndirectDamage, evaluateFormula, itemUsedUp } from '../rules/RuleEvaluator';
import { calculateBaseRawDamage, effectiveWeather, getEffectiveStat, isFixedDamageMove, sideGuardBlocks, weatherBlocksMove } from '../DamageCalculator';
import { rollFor, moveRollKey, DAMAGE_ROLL_MIN, DAMAGE_ROLL_MAX } from '../rolls';
import {
  doesAttackerBypassAbilities,
  getMovePassiveParams,
  lockingStatus,
  isCombatantLevitating,
  isCombatantSemiInvulnerable,
  isRaidBoss,
  doesCombatantBlockExplosions,
  evaluateTypeInterception,
  findMoveRedirector,
  followMeDrawer,
  isBreakableAbility,
  makesContact,
  formatAbilityName,
  isImmuneToStatus,
  checkDynamicProperty,
  hasColorChange,
  getContactRecoilPercent,
  getCritChance,
  resolveCustomAbilityLog,
  getPassiveActionParameters,
  getHolderPassives,
  getModifiedMoveType,
  isTargetImmuneToPriority,
  terrainBlocksPriority,
  typeMultiplierIgnoringImmunity
} from '../CombatantProperties';
import { getHitAccuracy } from '../accuracy';
import { getMultiHitRange, parentalBondModifier, partyStrikers, rollHitTargets } from '../battleSetup';

import { getAbilityTriggers, abilityHas } from '../rules/triggers';
import moveGroups from '../data/moveGroups.json';
import { weatherMatches, moveHasFlag, getStatStageValue, setStatStageValue, isMajorStatus, statusId, hasStatus, statusMatches, moveSlug, isLockedOn } from '../rules/ruleHelpers';
import { MoveMechanics } from '../data/MoveMechanics';
import { StatusMechanics, StatusDurations } from '../data/statuses';
import { showdownMoveRules, mergeMoveRules } from '../ShowdownMoveRules';
import { withShowdownData, getPsMove, toPsId, allPsMoveNames, psMoveDetails } from '../psMoves';
import { getTypeMultiplier } from '../TypeDictionary';

import {
  getMoveAction,
  applyRuleUpdates,
  checkAndTriggerHPMilestones,
  checkAndTriggerStatDropMilestones,
  revertCombatantState,
  handleEntryFieldResolution,
  handleFaintAbilities,
  triggerEjectPacks,
  recordTurnMove,
  replaceInSlot,
  bumpFieldCounters,
  allyFaintEvent
} from './TurnShared';

/**
 * Type effectiveness of a move on a target, using the campaign's custom types. Ground follows PS sim/pokemon.ts
 * runImmunity / isGrounded: a Levitate (or otherwise levitating) target is immune, unless the attacker ignores its
 * breakable ability (pass `engineContext.attacker`); a grounded Flying type (Iron Ball, Gravity, ...) is hit.
 */
function getMoveTypeMultiplier(moveType: string, target: any, session: any, engineContext: any): number {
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
function recordFoeHit(target: any, actor: any, move: any, damage: number) {
  if (damage <= 0 || !actor || actor.side === target.side) return;
  target.hit_this_turn = { category: String(move?.category || '').toLowerCase(), damage, source_id: actor.id };
}

/** The combatant as its item alone sees it (Mold Breaker ignores abilities, not items) and as its ability alone does. */
const withoutAbility = (c: any) => ({ ...c, ability_id: 'none', ability: null, custom_ability: null });
const withoutItem = (c: any) => ({ ...c, held_item_consumed: true });

/**
 * PS sim/battle-actions.ts runMove deductPP: the move loses 1 PP, plus 1 per foe with Pressure it aims at
 * (pressure.onDeductPP, not an ally's). Also used for a Pledge that waits for its partner (it already ran).
 */
export function spendMovePP(actor: any, moveName: string, targetIds: string[], activeStates: any[], state: any, nextLogs: string[]) {
  const slot = actor.moves_details?.[moveName];
  if (!slot) return;
  // PS deductPP: moveSlot.used = true (Last Resort), until it switches out
  if (!(actor.moves_used || []).includes(moveName)) actor.moves_used = [...(actor.moves_used || []), moveName];
  const currentPP = slot.pp !== undefined ? slot.pp : 20;
  if (currentPP <= 0) {
    nextLogs.push(`⚠️ ${actor.name || actor.species_id} is out of PP for ${moveName.replace(/-/g, ' ')}!`);
    return;
  }
  const pressure = targetIds.map(id => activeStates.find((c: any) => c.id === id))
    .filter((t: any) => t && t.side !== actor.side && checkDynamicProperty(t, state, 'pressure')).length;
  slot.pp = Math.max(0, currentPP - 1 - pressure);
}

export function executeMoveAction(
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
  isDancerTriggered: boolean = false,
  bouncedMove: any = null, // PS magicbounce: the reflected move (useMove: no PP, Disable or choice lock; can't bounce again)
  futureHit = false // PS futuremove.onEnd trySpreadMoveHit: a delayed attack landing (pass the move as bouncedMove)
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

  // Disable (PS disable.condition onBeforeMove: the disabled move fails) and Torment (PS torment.onDisableMove: not
  // the same move twice in a row)
  const sameMove = (a: unknown) => toPsId(a) === toPsId(moveName);
  const isDisabled = actor.status_conditions?.some((s: any) => statusId(s.type) === 'disable' && sameMove(s.move || s.disabled_move));
  if (isDisabled && !bouncedMove) {
    nextLogs.push(`❌ ${actorLogName}'s ${moveName.replace(/-/g, ' ')} is disabled and cannot be used!`);
    return;
  }
  if (!bouncedMove && actor.status_conditions?.some((s: any) => statusId(s.type) === 'torment') && sameMove(actor.last_move_used) && toPsId(moveName) !== 'struggle') {
    nextLogs.push(`❌ ${actorLogName} can't use ${moveName.replace(/-/g, ' ')} twice in a row because of Torment!`);
    return;
  }

  // PS data/items.ts assaultvest.onDisableMove: the holder can't use Status moves (Me First excepted); disable_status_moves
  const vest = bouncedMove || isDancerTriggered ? null : getPassiveActionParameters(actor, engineContext, 'disable_status_moves')[0];
  if (vest && String(actor.moves_details?.[moveName]?.category || getPsMove({ name: moveName })?.category || '').toLowerCase() === 'status' &&
      !String(vest.parameters?.except || '').split(',').some((m: string) => m.trim() && sameMove(m.trim()))) {
    nextLogs.push(`❌ ${actorLogName} can't use the status move ${moveName.replace(/-/g, ' ')} while holding its ${vest.sourceName}!`);
    return;
  }
  // PS imprison.condition.onFoeBeforeMove: a foe holding Imprison that also knows this move stops it (not Struggle)
  const jailer = bouncedMove || toPsId(moveName) === 'struggle' ? null : activeStates.find((o: any) => o.side !== actor.side && o.current_hp > 0 &&
    Object.keys(o.moves_details || {}).some(sameMove) && getHolderPassives(o, engineContext, 'imprison_moves').length > 0);
  if (jailer) {
    nextLogs.push(`🔒 ${actorLogName} can't use the sealed ${moveName.replace(/-/g, ' ')}! (${jailer.name || jailer.species_id}'s Imprison)`);
    return;
  }

  /** `user` uses `called` now against a foe the table rolls (or itself / its side). PS useMove. */
  const useCalledMove = (user: any, called: string, calledData: any, unknownMove: boolean, withPp = false) => {
    const userName = user.name || user.species_id;
    const toSelf = ['self', 'allySide', 'allyTeam', 'adjacentAllyOrSelf', 'all'].includes(getPsMove(calledData)?.target || '') ||
      ['user', 'users-field', 'entire-field', 'user-and-allies'].includes(calledData.target);
    const foes = activeStates.filter((c: any) => c.side !== user.side && c.current_hp > 0);
    // PS useMove with no target: a random foe (the table rolls when there is more than one)
    const targetId = toSelf || foes.length === 0 ? user.id : String(rollFor(`calledMoveTarget_${user.id}`, `Roll for the target of ${userName}'s ${called.replace(/-/g, ' ')}`,
      { choices: foes.map((f: any) => ({ value: f.id, label: f.name || f.species_id })) }, dmOverrides));
    const calledType = getModifiedMoveType(user, calledData.type || 'Normal', engineContext, calledData).toLowerCase();
    const target = activeStates.find((c: any) => c.id === targetId);
    const calledPreview = { targetResolutions: rollHitTargets(user, called, [targetId], undefined, dmOverrides).map(id => ({
      targetId: id, targetName: target?.name || target?.species_id || '', resolutionText: '',
      multiplier: id === user.id ? 1 : getMoveTypeMultiplier(calledType, target, session, { ...engineContext, attacker: user })
    })) };
    executeMoveAction(user, called, calledPreview, activeStates, combatantsAll, session, dmOverrides, redirectMap, nextActiveIds, _switchedOutClones,
      pendingFaints, pendingPivots, hpUpdates, statusUpdates, statStageUpdates, nextLogs, !withPp, unknownMove ? calledData : null);
  };

  // A move that uses another move (PS useMove: no PP, the called move picks its own target):
  // - Sleep Talk (from 'Own'): onTry `source.status === 'slp' || comatose`; one of the user's moves without
  //   flags.nosleeptalk / charge (this.sample -> the table picks);
  // - Metronome (from 'Any'): any move with flags.metronome (PS metronome.onHit: moves.all().filter(flags.metronome));
  // - Copycat (from 'Last Used'): the last move anyone used (PS this.lastMove), unless flags.failcopycat.
  const callAction = !bouncedMove && !isDancerTriggered ? getMoveAction(moveName, 'call_own_move', actor.moves_details?.[moveName]) : null;
  if (callAction) {
    const p = callAction.parameters || {};
    const ctx = { session, battleEngine: { combatants: activeStates } };
    const fail = () => { nextLogs.push(`⚔️ ${actorLogName} used ${moveName.replace(/-/g, ' ')}!`, '❌ But it failed!'); };
    if (p.requires_status && !hasStatus(actor, p.requires_status) && !(statusMatches(p.requires_status, 'slp') && checkDynamicProperty(actor, ctx, 'comatose_status_treatment'))) return fail();
    const excluded = String(p.exclude_flags || '').split(',').map((f: string) => f.trim().toLowerCase()).filter(Boolean);
    const from = String(p.from || 'Own').toLowerCase();
    const callsAnother = (m: string, data: any) => getMoveAction(m, 'call_own_move', data) !== null;
    let options: string[] = [];
    if (from === 'any') {
      const needed = String(p.require_flag || '').trim().toLowerCase();
      options = allPsMoveNames().filter(m => (!needed || moveHasFlag({ name: m }, needed)) && !excluded.some(f => moveHasFlag({ name: m }, f)));
    } else if (from === 'party') {
      // Assist (PS assist.onHit: the moves of every other Pokémon on the user's team, without flags.noassist)
      const seen = new Set<string>();
      for (const c of combatantsAll.filter((o: any) => o.side === actor.side && o.id !== actor.id)) {
        for (const m of Object.keys(c.moves_details || {})) {
          if (seen.has(toPsId(m)) || callsAnother(m, c.moves_details[m]) || excluded.some(f => moveHasFlag({ ...c.moves_details[m], name: m }, f))) continue;
          seen.add(toPsId(m));
          options.push(m);
        }
      }
    } else if (from === 'last used') {
      const last = session.field_effects?.last_move;
      if (last && !excluded.some(f => moveHasFlag({ name: last }, f)) && !callsAnother(last, null)) options = [last];
    } else {
      options = Object.keys(actor.moves_details || {}).filter(m => toPsId(m) !== toPsId(moveName) &&
        !callsAnother(m, actor.moves_details[m]) && !excluded.some(f => moveHasFlag({ ...actor.moves_details[m], name: m }, f)));
    }
    if (options.length === 0) return fail();
    const called = String(rollFor(`calledMove_${actor.id}`, `Roll for the move ${actorLogName}'s ${moveName.replace(/-/g, ' ')} uses`,
      { choices: options.map(m => ({ value: m, label: m.replace(/-/g, ' ') })) }, dmOverrides));
    // A move the user doesn't know comes from PS data (Metronome / Copycat)
    const known = actor.moves_details?.[called];
    const teammate = combatantsAll.find((o: any) => o.side === actor.side && o.moves_details?.[called])?.moves_details?.[called];
    const calledData = withShowdownData({ name: called, ...(known || teammate || psMoveDetails(called)) }) as any;
    nextLogs.push(`${from === 'own' ? '💤' : '🎲'} ${actorLogName} used ${moveName.replace(/-/g, ' ')}!`);
    useCalledMove(actor, called, calledData, !known);
    return;
  }

  // PS data/moves.ts instruct.onHit: the target uses its last move again at once (with PP), unless it has none, it has
  // flags.failinstruct / charge, or it calls another move
  const instruct = !bouncedMove && !isDancerTriggered ? getMoveAction(moveName, 'instruct_target', actor.moves_details?.[moveName]) : null;
  if (instruct) {
    nextLogs.push(`⚔️ ${actorLogName} used ${moveName.replace(/-/g, ' ')}!`);
    const target = activeStates.find((c: any) => c.id === preview.targetResolutions?.[0]?.targetId);
    const last = target?.last_move_used;
    const lastData = last ? target.moves_details?.[last] : null;
    if (!target || target.current_hp <= 0 || !lastData || (lastData.pp ?? 1) <= 0 || getMoveAction(last, 'call_own_move', lastData) ||
        ['failinstruct', 'charge'].some(f => moveHasFlag({ ...lastData, name: last }, f))) {
      nextLogs.push('❌ But it failed!');
      return;
    }
    nextLogs.push(`📣 ${target.name || target.species_id} followed ${actorLogName}'s instructions!`);
    useCalledMove(target, last, withShowdownData({ name: last, ...lastData }) as any, false, true);
    return;
  }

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

  const addPendingPivot = (id: string, name: string, side: string, ownerId: string, reason: string, statStages: any, substituteHp?: number) => {
    if (!pendingPivots.some(p => p.pokemonId === id)) {
      pendingPivots.push({
        pokemonId: id,
        name,
        side,
        ownerId: ownerId || '',
        reason,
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
      const abName = formatAbilityName(victim.ability?.name || victim.custom_ability?.name || victim.ability_id || 'Suction Cups');
      nextLogs.push(resolveCustomAbilityLog(victim, 'suction_cups_block', "But [name] is anchored by its [ability] and cannot be dragged out!", {
        '[name]': victimName,
        '[ability]': abName
      }));
      return false;
    }
    const benchedAllies = combatantsAll.filter(c => c.side === victim.side && c.id !== victim.id && c.current_hp > 0 && !nextActiveIds.includes(c.id));
    if (benchedAllies.length === 0) {
      nextLogs.push(`❌ But there was no teammate to drag out!`);
      return false;
    }
    const pick = rollFor(`forcedSwitch_${victim.id}`, `Which Pokémon is dragged in to replace ${victimName}?`, {
      choices: benchedAllies.map(c => ({ value: c.id, label: c.name || c.species_id }))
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

  const isChoiceLocked = checkDynamicProperty(actor, engineContext, 'choice_lock');

  if (isChoiceLocked && !bouncedMove) {
    const normMove = moveName.toLowerCase().replace(/[\s_-]+/g, '');
    const normFirst = (actor.first_move_used || '').toLowerCase().replace(/[\s_-]+/g, '');
    if (normFirst && normMove !== normFirst) {
      nextLogs.push(`⚠️ ${actorLogName} is locked into using ${actor.first_move_used.replace(/-/g, ' ')} and cannot use ${moveName.replace(/-/g, ' ')}!`);
      return;
    }
    if (!actor.first_move_used) {
      actor.first_move_used = moveName;
    }
  }

  const moveLower = moveName.toLowerCase().replace(/ /g, '-');
  const moveData = withShowdownData({ name: moveName, ...(bouncedMove || actor.moves_details?.[moveName] || {
    power: 80,
    accuracy: 100,
    type: 'normal',
    category: 'physical'
  }) } as any);
  // PS data/abilities.ts damp: explosion, selfdestruct, mistyexplosion (selfdestruct 'always') and mindblown, not the
  // 'ifHit' ones (Final Gambit, Memento, Healing Wish, Lunar Dance)
  const isExplosive = (getMoveAction(moveName, 'self_destruct_move', moveData) !== null && getMoveAction(moveName, 'self_destruct_move', moveData)?.parameters?.when !== 'ifHit') ||
    getMoveAction(moveName, 'recoil_half_hp_move', moveData) !== null;
  
  // Damp check
  let isDamped = false;
  if (isExplosive) {
    const dampUser = activeStates.find((c: any) => {
      // PS damp flags.breakable: a Mold Breaker user's explosion goes through (attacker = the user)
      const dampContext = {
        session,
        attacker: actor,
        battleEngine: {
          weather: session.field_effects?.weather || 'Clear',
          combatants: activeStates
        }
      };
      return doesCombatantBlockExplosions(c, dampContext);
    });
    if (dampUser) {
      isDamped = true;
      const dampName = dampUser.name || dampUser.species_id;
      const abName = formatAbilityName(dampUser.ability?.name || dampUser.custom_ability?.name || dampUser.ability_id || 'Damp');
      nextLogs.push(`🛡️ ${dampName}'s ${abName} prevented the explosion!`);
    }
  }

  if (isDamped) return;

  const isStatusCategory = (moveData.category || 'physical').toLowerCase() === 'status';

  // Homebrew moves run their own rules; official moves run their PS effects plus the MoveMechanics entry
  const customRules = moveData.triggers || [];
  const moveNameKey = moveSlug(moveName);
  const rules = customRules.length > 0 ? customRules : mergeMoveRules(showdownMoveRules(moveData), MoveMechanics[moveNameKey] || []);
  const moveWithTriggers = { ...moveData, triggers: rules };

  // PS runMove: a locked move (lockedmove / rollout / uproar onLockMove) uses no PP after the first turn
  const locking = !bouncedMove && !isDancerTriggered ? lockingStatus(actor) : null;
  const lockedInto = locking && sameMove(locking.move) ? locking : null;
  // A called move (Sleep Talk, Metronome, Dancer) uses no PP (PS useMove)
  // A failure checked before PP is spent (PS runMove beforeMoveCallback: Focus Punch's lost focus)
  const earlyFailure = getMovePassiveParams(actor, { ...moveData, name: moveData.name || moveName }, engineContext, 'move_fails')
    .find((p: any) => p.before_pp === true || String(p.before_pp) === 'true');
  if (earlyFailure) {
    nextLogs.push(String(earlyFailure.log_text || '❌ But it failed!').replace(/\[name\]/g, actorLogName));
    return;
  }
  if (!bouncedMove && !isDancerTriggered && !lockedInto) {
    spendMovePP(actor, moveName, (preview.targetResolutions || []).map((r: any) => r.targetId), activeStates, engineContext, nextLogs);
  }

  const firstTargetId = preview.targetResolutions?.[0]?.targetId;
  if (futureHit) nextLogs.push(`🔮 ${activeStates.find((c: any) => c.id === firstTargetId)?.name || 'The target'} took the ${moveName.replace(/-/g, ' ')} attack!`);
  else nextLogs.push(`⚔️ ${actorLogName} used ${moveName.replace(/-/g, ' ')}!`);
  // PS side.totalFainted (Last Respects) and side.faintedLastTurn (Retaliate), read by the move's formulas / conditions
  const fallen = new Set([...combatantsAll, ...activeStates].filter((c: any) => c.side === actor.side && c.current_hp <= 0).map((c: any) => c.id));
  actor.side_fainted = fallen.size;
  actor.ally_fainted_last_turn = (session.field_effects?.fainted_last_turn || []).includes(actor.side);
  // PS beatup.onModifyMove (move.allies): who strikes, read per hit by [user.striker_attack] (move_hit = the hit number)
  actor.party_strikers = partyStrikers(actor, activeStates, combatantsAll);
  actor.move_hit = 0;
  // PS move.ignoreAbility (Moongeist Beam, Sunsteel Strike, Photon Geyser): Mold Breaker for this move only (a passive
  // bypass_abilities on the move; cleared at the end of the turn)
  // Mycelium Might (PS myceliummight.onModifyMove: status moves get ignoreAbility) = the user's own passive
  // bypass_abilities gated on this move
  actor.move_ignores_abilities = rules.some((r: any) => r.event?.id === 'passive' &&
    (r.actions || []).some((a: any) => a.id === 'bypass_abilities')) ||
    checkDynamicProperty(actor, { ...engineContext, move: moveData }, 'bypass_abilities');
  // PS pokemon.lastMove (Encore, Disable, Torment); cleared on switch-out
  if (!isDancerTriggered && !bouncedMove) {
    // PS metronome item condition.onTryMove: the same move again after it worked last time adds one to the streak
    actor.move_streak = sameMove(actor.last_move_used) && !actor.last_move_failed ? (actor.move_streak || 0) + 1 : 0;
    // PS moveLastTurnResult === false (Stomping Tantrum, Temper Flare): how the previous move went
    actor.previous_move_failed = actor.last_move_failed === true;
    actor.last_move_failed = true; // until it connects (PS moveLastTurnResult)
    actor.last_move_used = moveName;
  }
  // The last move anyone used (PS battle.lastMove: Copycat)
  session.field_effects = session.field_effects || {};
  session.field_effects.last_move = moveName;
  // The moves used this turn, in order (PS battle.lastSuccessfulMoveThisTurn: Fusion Bolt / Flare; Round): the user's
  // check_turn_move conditions read the ones before turn_move_index. Cleared at the end of the turn.
  const turnMove = futureHit ? { success: false } : recordTurnMove(session, actor, moveName);

  // Extreme weather stops a move before it runs (PS data/conditions.ts desolateland / primordialsea onTryMove)
  const weatherFailure = futureHit ? null : weatherBlocksMove(actor, { ...moveData, name: moveData.name || moveName }, engineContext);
  if (weatherFailure) {
    nextLogs.push(weatherFailure);
    return;
  }
  // The move's own failure checks (PS onTry: Belch without a Berry eaten...): a passive move_fails whose conditions hold
  const firstTarget = findActive(preview.targetResolutions?.[0]?.targetId);
  const failure = futureHit ? null : getMovePassiveParams(actor, { ...moveData, name: moveData.name || moveName }, { ...engineContext, target: firstTarget, defender: firstTarget }, 'move_fails')[0];
  if (failure) {
    nextLogs.push(String(failure.log_text || '❌ But it failed!').replace(/\[name\]/g, actorLogName));
    return;
  }
  // PS data/moves.ts futuresight / doomdesire onTry: addSlotCondition(target, 'futuremove') (fails while one is pending
  // on that slot) with the move's data; the move does nothing more now (NOT_FAIL: no accuracy check, no Protect).
  // A passive delay_attack on the move stores it in session.field_effects.future_attacks; TurnResolver lands it.
  const delay = futureHit ? null : getMovePassiveParams(actor, moveData, engineContext, 'delay_attack')[0];
  if (delay) {
    const field = session.field_effects = session.field_effects || {};
    const slot = nextActiveIds.indexOf(firstTargetId);
    const pending = field.future_attacks = field.future_attacks || [];
    if (!firstTarget || slot < 0 || pending.some((f: any) => f.slot === slot)) {
      nextLogs.push('❌ But it failed!');
      return;
    }
    const { pp: _pp, ...kept } = actor.moves_details?.[moveName] || {};
    pending.push({ slot, move: moveName, move_data: kept, source_id: actor.id, source_side: actor.side,
      ends_round: (Number(session.round) || 1) + (Number(delay.turns) || 2) });
    actor.last_move_failed = false;
    turnMove.success = true;
    nextLogs.push(String(delay.log_text || '🔮 [name] foresaw an attack!').replace(/\[name\]/g, actorLogName));
    return;
  }
  // PS data/moves.ts revivalblessing: onTryHit fails unless a party member has fainted; its trainer picks which (PS
  // selfSwitch -> sim/side.ts chooseSwitch with the revivalblessing slot condition: a rollFor pick here), and sim/battle.ts
  // runAction 'revivalblessing' brings it back with no status at sethp(maxhp / 2) (trunc, at least 1). One that fainted in
  // an active slot goes straight back into it (instaswitch -> runSwitch: no replacement, its switch-in happens now).
  // A passive revive_party_member on the move (hp_percent).
  const revive = futureHit ? null : getMovePassiveParams(actor, moveData, engineContext, 'revive_party_member')[0];
  if (revive) {
    const fallen = combatantsAll.map((c: any) => findActive(c.id) || c).filter((c: any) => c.id !== actor.id && c.side === actor.side &&
      (Number(c.current_hp) || 0) <= 0 && (!actor.owner_id || !c.owner_id || c.owner_id === actor.owner_id));
    if (fallen.length === 0) {
      nextLogs.push('❌ But it failed!');
      return;
    }
    const pickedId = String(rollFor(`revive_${actor.id}`, `Which fainted Pokémon does ${actorLogName}'s trainer bring back with ${moveName.replace(/-/g, ' ')}?`,
      { choices: fallen.map((c: any) => ({ value: c.id, label: c.name || c.species_id })) }, dmOverrides));
    const back = fallen.find((c: any) => c.id === pickedId) || fallen[0];
    const percent = Number(revive.hp_percent ?? 50);
    back.current_hp = Math.min(back.max_hp, Math.max(1, Math.trunc((Number(back.max_hp) || 0) * percent / 100)));
    back.status_conditions = [];
    hpUpdates[back.id] = back.current_hp;
    statusUpdates[back.id] = [];
    const stored = combatantsAll.find((c: any) => c.id === back.id);
    if (stored && stored !== back) Object.assign(stored, { current_hp: back.current_hp, status_conditions: [] });
    if (findActive(back.id)) {
      for (let i = pendingFaints.length - 1; i >= 0; i--) if (pendingFaints[i].pokemonId === back.id) pendingFaints.splice(i, 1);
      if (Array.isArray(session.replacement_queue)) session.replacement_queue = session.replacement_queue.filter((r: any) => r.pokemonId !== back.id);
    }
    actor.last_move_failed = false;
    turnMove.success = true;
    nextLogs.push(String(revive.log_text || '✨ [name] was revived and is ready to fight again!').replace(/\[name\]/g, back.name || back.species_id));
    if (findActive(back.id)) handleEntryFieldResolution(back, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs, combatantsAll);
    return;
  }
  // PS echoedvoice.onTryMove addPseudoWeather (duration 2; onFieldRestart multiplier++ up to 5 once per turn): a field
  // counter ([field.<name>]) that starts at 1 and rises each turn the move is used again; it ends after a turn without it
  if (!futureHit) bumpFieldCounters(session, actor, moveData, moveName, engineContext);

  // Libero / Protean (PS protean.onPrepareHit): not for Future Sight / Doom Desire; the once-per-switch flag is only
  // used up by a real change (`source.getTypes().join() !== type`), and a suppressed ability does nothing
  const moveType = getModifiedMoveType(actor, moveData.type || 'normal', engineContext, moveData);
  if (checkDynamicProperty(actor, engineContext, 'type_change_on_move_use') && !actor.type_changed_this_switch && !futureHit &&
      !moveHasFlag(moveData, 'futuremove') && (actor.types || []).map((t: string) => t.toLowerCase()).join() !== String(moveType).toLowerCase()) {
    if (!actor.original_types) {
      actor.original_types = [...actor.types];
    }
    actor.types = [moveType];
    actor.type_changed_this_switch = true;
    const abName = formatAbilityName(actor.ability?.name || actor.custom_ability?.name || actor.ability_id || 'Protean');
    const msg = resolveCustomAbilityLog(actor, 'libero_type_change', "[name]'s [ability] changed its type to [type]!", {
      '[name]': actorLogName,
      '[ability]': abName,
      '[type]': formatAbilityName(moveType)
    });
    nextLogs.push(msg);
  }

  // Evaluate rules for active ability on on_using_move event
  const usingMoveRes = runRules('on_using_move', futureHit ? [] : getAbilityTriggers(actor), {
    attacker: actor,
    target: null,
    defender: null,
    activeCombatants: activeStates,
    move: moveData,
    session,
    actionDetails: { move: moveData }
  });
  applyRuleUpdates(usingMoveRes, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);

  // (After onModifyMove: Stance Change turns Aegislash even when King's Shield then fails.)
  // Protect, Detect, Endure... (PS stallingMove): onPrepareHit `!!this.queue.willAct() && runEvent('StallMove')`.
  // It fails when nobody is left to act this turn; used again while its stall counter is up (PS conditions.ts stall:
  // duration 2, counter 3 -> x3 per success, max 729) it works only on a 1-in-counter roll the DM makes.
  // Ally Switch has the same counter in its own volatile and no willAct check (PS allyswitch.onPrepareHit
  // addVolatile('allyswitch'), condition.onRestart randomChance(1, counter)): a passive stall_counter on the move.
  const stallSpec = isDancerTriggered || futureHit ? null : (moveData.stallingMove ?? getPsMove(moveData)?.stallingMove)
    ? { counter_status: 'stall', needs_others_to_act: true } : getMovePassiveParams(actor, moveData, engineContext, 'stall_counter')[0];
  if (stallSpec) {
    const counterStatus = String(stallSpec.counter_status || 'stall');
    const stall = actor.status_conditions?.find((s: any) => statusId(s.type) === statusId(counterStatus));
    const othersToAct = String(stallSpec.needs_others_to_act) !== 'true' ||
      activeStates.some((o: any) => o.id !== actor.id && o.pending_action && o.current_hp > 0);
    const counter = Number(stall?.counter) || 1;
    const works = othersToAct && (!stall || rollFor(`${statusId(counterStatus).replace(/[^a-z0-9]/g, '')}_${actor.id}`,
      `${actorLogName} uses ${moveName.replace(/-/g, ' ')} again in a row: does it work? (1 in ${counter})`, { chance: 100 / counter }));
    if (!works) {
      if (stall) actor.status_conditions = actor.status_conditions.filter((s: any) => s !== stall);
      statusUpdates[actor.id] = actor.status_conditions || [];
      nextLogs.push(`❌ But it failed!`);
      return;
    }
    if (stall) Object.assign(stall, { counter: Math.min(counter * 3, 729), turns_left: 2 });
    else actor.status_conditions = [...(actor.status_conditions || []), { type: counterStatus, turns_active: 0, is_volatile: true, counter: 3, turns_left: 2 }];
    statusUpdates[actor.id] = actor.status_conditions;
  }

  // 1. Two-Turn Charging Move Logic
  let skipResolutions = false;

  const chargeAction = getMoveAction(moveName, 'charge_move', moveData);
  const selfDestructAction = getMoveAction(moveName, 'self_destruct_move', moveData);
  const halfHpRecoilAction = getMoveAction(moveName, 'recoil_half_hp_move', moveData);
  const substituteAction = getMoveAction(moveName, 'substitute_move', moveData);
  const pivotAction = getMoveAction(moveName, 'pivot_move', moveData);

  if (chargeAction) {
    const chargeStatusType = `charging_${moveLower}`;
    const hasChargeStatus = actor.status_conditions?.some((s: any) => s.type === chargeStatusType);
    if (hasChargeStatus) {
      // Turn 2: Remove the charge and invul statuses
      actor.status_conditions = actor.status_conditions.filter((s: any) => 
        s.type !== chargeStatusType && !s.type.startsWith('semi_invulnerable_')
      );
      statusUpdates[actor.id] = actor.status_conditions;
    } else {
      // Turn 1. PS meteorbeam / electroshot / skullbash onTryMove: the charge boost comes before the Power Herb /
      // weather check, so it happens even when the move skips its charge turn
      const statBoost = chargeAction.parameters?.stat_boost;
      if (statBoost === 'special-attack' || statBoost === 'defense') {
        const stages = { ...(actor.stat_stages || {}) };
        setStatStageValue(stages, statBoost, Math.min(6, getStatStageValue(stages, statBoost) + 1));
        nextLogs.push(`📈 ${actorLogName}'s ${statBoost === 'defense' ? 'Defense' : 'Special Attack'} rose!`);
        actor.stat_stages = stages;
        statStageUpdates[actor.id] = stages;
      }

      // Check bypass conditions
      const hasPowerHerb = actor.held_item_id?.toLowerCase() === 'power-herb' && !actor.held_item_consumed;

      const bypassWeather = chargeAction.parameters?.bypass_weather;
      // PS electroshot onTryMove: attacker.effectiveWeather() (Cloud Nine / Air Lock suppress it); heavy rain counts as rain
      // (and the user's Utility Umbrella: PS solarbeam / electroshot read pokemon.effectiveWeather())
      let isBypassed = !!bypassWeather && weatherMatches(effectiveWeather(engineContext, undefined, actor) || 'Clear', bypassWeather);
      if (!isBypassed && hasPowerHerb) {
        isBypassed = true;
        const herb = actor.held_item_id;
        actor.held_item_id = null;
        actor.held_item_consumed = true;
        actor.item_lost = true;
        nextLogs.push(`✨ ${actorLogName} consumed its Power Herb to attack instantly!`);
        nextLogs.push(...itemUsedUp(actor, herb, activeStates, engineContext));
      }

      if (!isBypassed) {
        actor.status_conditions = actor.status_conditions || [];
        actor.status_conditions.push({ type: chargeStatusType, turns_active: 0, is_volatile: true });
        
        // Add invulnerability status
        const semiInvulnerable = chargeAction.parameters?.semi_invulnerable;
        if (semiInvulnerable) {
          actor.status_conditions.push({ type: `semi_invulnerable_${semiInvulnerable}`, turns_active: 0, is_volatile: true });
        }

        // Charging log
        const chargeMsg = chargeAction.parameters?.charge_message || 'is preparing an attack!';
        nextLogs.push(`💫 ${actorLogName} ${chargeMsg}`);
        statusUpdates[actor.id] = actor.status_conditions;
        skipResolutions = true;
      }
    }
  }

  // 2. Self-Destruct Move Logic: PS selfdestruct 'always' faints before the hit; 'ifHit' (Final Gambit, Memento,
  // Healing Wish) only once the move connects, after its damage (sim/battle-actions.ts spreadMoveHit)
  const faintsIfHit = selfDestructAction?.parameters?.when === 'ifHit';
  if (!skipResolutions && selfDestructAction && !faintsIfHit) {
    actor.current_hp = 0;
    hpUpdates[actor.id] = 0;
    nextLogs.push(`💀 ${actorLogName} fainted from self-destructing!`);
    addPendingFaint(actor.id, actorLogName, actor.side, actor.owner_id);
  }

  // 3. Recoil Moves (Mind Blown, Steel Beam)
  // PS mindblown / steelbeam: damage(Math.round(maxhp / 2)) from a condition, so Magic Guard stops it
  if (!skipResolutions && halfHpRecoilAction && !blocksIndirectDamage(actor, engineContext)) {
    const recoilDmg = Math.round(actor.max_hp / 2);
    actor.current_hp = Math.max(0, actor.current_hp - recoilDmg);
    hpUpdates[actor.id] = actor.current_hp;
    nextLogs.push(`💥 ${actorLogName} took recoil! (-${recoilDmg} HP)`);
    if (actor.current_hp === 0) {
      nextLogs.push(`💀 ${actorLogName} fainted!`);
      addPendingFaint(actor.id, actorLogName, actor.side, actor.owner_id);
    }
  }

  // 4. Substitute Setup Moves
  if (!skipResolutions && substituteAction) {
    // PS substitute: directDamage(maxhp / 4), the doll has floor(maxhp / 4); shedtail: costs ceil(maxhp / 2) (fails
    // at or below it), the doll still floor(maxhp / 4)
    const p = substituteAction.parameters || {};
    const hpCostPercent = p.hp_cost_percent ?? 25;
    const subCost = (p.cost_rounding === 'ceil' ? Math.ceil : Math.floor)(actor.max_hp * (hpCostPercent / 100));
    const subHp = p.sub_hp_percent !== undefined ? Math.floor(actor.max_hp * Number(p.sub_hp_percent) / 100) : subCost;
    if (actor.current_hp > subCost) {
      actor.current_hp -= subCost;
      hpUpdates[actor.id] = actor.current_hp;
      actor.substitute_hp = subHp;
      actor.status_conditions = actor.status_conditions || [];
      actor.status_conditions = actor.status_conditions.filter((s: any) => s.type.toLowerCase() !== 'substitute');
      actor.status_conditions.push({ type: 'Substitute', turns_active: 0, is_volatile: true });
      statusUpdates[actor.id] = actor.status_conditions;

      if (pivotAction && pivotAction.parameters?.pivot_type === 'shed-tail') {
        nextLogs.push(`🛡️ ${actorLogName} created a Substitute via Shed Tail! (-${subCost} HP)`);
        addPendingPivot(actor.id, actorLogName, actor.side, actor.owner_id, 'shed-tail', { ...actor.stat_stages }, subHp);
        skipResolutions = true; // Switch out happens immediately, skipping target hits.
      } else {
        nextLogs.push(`🛡️ ${actorLogName} set up a Substitute! (-${subCost} HP)`);
      }
    } else {
      nextLogs.push(`❌ But ${actorLogName} did not have enough HP to set up a Substitute!`);
      skipResolutions = true;
    }
  }

  const hitIndexMap: Record<string, number> = {};
  const hitsTarget: Record<string, boolean> = {};
  // PS multiaccuracy (Triple Kick, Triple Axel, Population Bomb): each hit after the first rolls accuracy again and a
  // miss ends the move on that target, unless Skill Link / Loaded Dice (multi_hit_max / multi_hit_min) drop it
  const multiAccuracy = getMoveAction(moveName, 'multi_accuracy', moveData);
  const rerollsHits = !!multiAccuracy && getMovePassiveParams(actor, moveData, null, 'multi_hit_max').length === 0 &&
    getMovePassiveParams(actor, moveData, null, 'multi_hit_min').length === 0;
  const stoppedTargets = new Set<string>();
  const moveLabel = `${actorLogName}'s ${moveName.replace(/-/g, ' ')}`;
  const actorPreviousHp = actor.current_hp;

  const targetInitialHp: Record<string, number> = {};
  for (const combatant of activeStates) {
    targetInitialHp[combatant.id] = combatant.current_hp;
  }

  // PS sim/battle-actions.ts trySpreadMoveHit: `spreadHit` when the move starts with more than one live target
  // (a multi-hit move hitting one target several times is not a spread move)
  const liveTargetIds = new Set(preview.targetResolutions.map((r: any) => r.targetId).filter((id: string) => (findActive(id)?.current_hp ?? 0) > 0));
  // A multi-hit move split over several targets (Magic Missile rule, DOCS/SHOWDOWN_REFERENCE.md) is not a spread move
  // Parental Bond: the preview gave a single-target move a second hit (PS parentalbond.onPrepareHit), at 0.25
  const bondModifier = new Set(preview.targetResolutions.map((r: any) => r.targetId)).size === 1 && preview.targetResolutions.length === 2
    ? parentalBondModifier(actor, moveName, moveData, engineContext) : 0;
  const isMultiHit = getMultiHitRange(moveName, actor).isMultiHit || moveHasFlag(moveData, 'multihit') || !!bondModifier;
  const splitHits = isMultiHit && new Set(preview.targetResolutions.map((r: any) => r.targetId)).size > 1;
  const isSpreadHit = liveTargetIds.size > 1 && !isMultiHit;
  let totalDamage = 0; // PS move.totalDamage, for recoil and Shell Bell
  let damageHits = 0; // the hit number across every target ([user.striker_attack])
  const damagedIds = new Set<string>(); // the Pokémon (not Substitutes) this move damaged
  let moveConnected = false;
  let hitForSelfDestruct = false;

  // PS data/abilities.ts magicbounce.onTryHit / onAllyTryHitSide: a reflectable move aimed at the holder (or, for a
  // side move such as Stealth Rock, at its side) is used again by the holder at the user (useMove: hasBounced, so it
  // can't bounce back). Not the user's own move, not while the holder is semi-invulnerable; Mold Breaker ignores
  // Magic Bounce (breakable). Protect (onTryHit priority 3) is checked first.
  const bounces = (holder: any): boolean => {
    if (bouncedMove || !holder || holder.id === actor.id || holder.current_hp <= 0) return false;
    if (!moveHasFlag({ ...moveData, name: moveName }, 'reflectable')) return false;
    if (isCombatantSemiInvulnerable(holder, moveData, engineContext).isInvulnerable) return false;
    const bypassed = doesAttackerBypassAbilities(actor, engineContext) && isBreakableAbility(holder);
    return checkDynamicProperty(bypassed ? withoutAbility(holder) : holder, engineContext, 'bounce_reflectable');
  };
  const bounceBack = (holder: any) => {
    const holderName = holder.name || holder.species_id;
    nextLogs.push(`🪞 ${holderName} bounced the ${moveName.replace(/-/g, ' ')} back!`);
    const moveType = getModifiedMoveType(holder, moveData.type || 'Normal', engineContext, moveData).toLowerCase();
    const backPreview = { targetResolutions: [{
      targetId: actor.id, targetName: actorLogName, resolutionText: '',
      multiplier: getMoveTypeMultiplier(moveType, actor, session, { ...engineContext, attacker: holder })
    }] };
    executeMoveAction(holder, moveName, backPreview, activeStates, combatantsAll, session, dmOverrides, {}, nextActiveIds,
      _switchedOutClones, pendingFaints, pendingPivots, hpUpdates, statusUpdates, statStageUpdates, nextLogs, false, moveData);
  };
  if (!skipResolutions && getPsMove(moveData)?.target === 'foeSide') {
    const sideHolder = activeStates.find((c: any) => c.side !== actor.side && bounces(c));
    if (sideHolder) {
      bounceBack(sideHolder);
      skipResolutions = true;
    }
  }

  // PS data/abilities.ts sapsipper.onAllyTryHitSide: an ally's move of the absorbed type aimed at its own side
  // (target allySide / allyTeam) raises the holder's stat too (absorb_damage ally_side); breakable
  const psTarget = getPsMove(moveData)?.target || ({ 'users-field': 'allySide', 'user-and-allies': 'allyTeam' } as Record<string, string>)[moveData.target];
  if (!skipResolutions && (psTarget === 'allySide' || psTarget === 'allyTeam')) {
    const usedType = getModifiedMoveType(actor, moveData.type || 'Normal', engineContext, moveData);
    for (const ally of activeStates.filter((c: any) => c.side === actor.side && c.id !== actor.id && c.current_hp > 0)) {
      if (doesAttackerBypassAbilities(actor, engineContext) && isBreakableAbility(ally)) continue;
      const p = getPassiveActionParameters(ally, engineContext, 'absorb_damage').map((a: any) => a.parameters || {}).find((a: any) => String(a.ally_side) === 'true' &&
        String(a.type || '').toLowerCase() === String(usedType).toLowerCase() && a.boost_stat && a.boost_stat !== 'None');
      if (!p) continue;
      const stat = ({ 'Sp. Atk': 'special-attack', 'Sp. Def': 'special-defense' } as Record<string, string>)[p.boost_stat] || String(p.boost_stat).toLowerCase();
      const stages = { ...(ally.stat_stages || {}) };
      setStatStageValue(stages, stat, Math.min(6, getStatStageValue(stages, stat) + (Number(p.boost_stages) || 1)));
      ally.stat_stages = stages;
      statStageUpdates[ally.id] = stages;
      nextLogs.push(`📈 ${ally.name || ally.species_id}'s ${p.boost_stat} rose!`);
    }
  }

  if (!skipResolutions) {
    for (const res of preview.targetResolutions) {
      let resolvedTargetId = res.targetId;
      while (redirectMap[resolvedTargetId]) {
        resolvedTargetId = redirectMap[resolvedTargetId];
      }
      res.targetId = resolvedTargetId;

      // PS followme / ragepowder onFoeRedirectTarget (priority 1, before Lightning Rod; sim/pokemon.ts getMoveTargets: not
      // a tracksTarget move: Snipe Shot, Stalwart, Propeller Tail = track_target): a foe's single-target move goes to the holder
      const tracksTarget = getMovePassiveParams(actor, moveData, engineContext, 'track_target').length > 0;
      const drawer = followMeDrawer(actor, moveData, preview.targetResolutions.map((r: any) => r.targetId), res.targetId, activeStates, engineContext);
      if (drawer) {
        nextLogs.push(`🎯 ${drawer.name || drawer.species_id} drew the attack!`);
        res.targetId = drawer.id;
      }
      // Lightning Rod / Storm Drain draw a single-target move of their type (PS onAnyRedirectTarget)
      if (preview.targetResolutions.length === 1 && res.targetId !== actor.id && !redirectMap[res.targetId] && !tracksTarget && !drawer) {
        const redirectType = getModifiedMoveType(actor, moveData.type || 'Normal', engineContext, moveData);
        const rod = findMoveRedirector(actor, moveData, redirectType, activeStates, engineContext);
        if (rod && rod.id !== res.targetId) {
          nextLogs.push(`🧲 ${rod.name || rod.species_id}'s ${formatAbilityName(rod.ability?.name || rod.custom_ability?.name || rod.ability_id)} drew in the move!`);
          res.targetId = rod.id;
        }
      }

      let target = findActive(res.targetId);
      // Magic Missile rule: a hit on a target that fainted earlier in this move, or any hit of a split move on a
      // fainted target, fizzles (PS hitStepMoveHitLoop ends the hits when the target faints)
      if (isMultiHit && target && target.current_hp === 0 && ((targetInitialHp[target.id] ?? 0) > 0 || splitHits)) {
        nextLogs.push(`💨 ${moveLabel}'s hit on ${target.name || target.species_id} fizzled: it has already fainted.`);
        continue;
      }
      if (target && target.current_hp === 0) {
        // Try to redirect to active ally in double battles
        const activeAlly = activeStates.find((c: any) => c.side === target.side && c.id !== target.id && c.current_hp > 0);
        if (activeAlly) {
          const oldTargetName = target.name || target.species_id;
          const newTargetName = activeAlly.name || activeAlly.species_id;
          nextLogs.push(`🔄 Target ${oldTargetName} has fainted! Redirection triggered against ally ${newTargetName}.`);
          
          target = activeAlly;
          res.targetId = activeAlly.id;

          // Recalculate type multiplier and expected damage against the new ally target
          const moveData = actor.moves_details?.[moveName] || {};
          const moveType = getModifiedMoveType(actor, moveData.type || 'Normal', engineContext, moveData).toLowerCase();
          res.multiplier = getMoveTypeMultiplier(moveType, target, session, { ...engineContext, attacker: actor, move: moveData });
        } else {
          const targetLogName = target.name || target.species_id;
          nextLogs.push(`❌ ${targetLogName} was already fainted! ${actorLogName}'s move failed.`);
        }
      }
      if (!target || target.current_hp === 0) continue;

      const targetLogName = target.name || target.species_id;

      // Broadcast on_before_move_execution event
      const mockEngine = { combatants: activeStates };
      const beforeMoveResults = broadcastBattleEvent(mockEngine, 'on_before_move_execution', {
        attacker: actor,
        target: target,
        defender: target,
        move: moveData
      });
      
      let isBlocked = false;
      for (const res of beforeMoveResults) {
        if ((res as any).blockMove) {
          isBlocked = true;
          nextLogs.push(...res.badges);
        }
      }
      
      if (isBlocked) {
        continue;
      }

      if (bounces(target)) {
        bounceBack(target);
        continue;
      }

      // Priority immunity block check
      if (isTargetImmuneToPriority(actor, target, moveData, engineContext)) {
        const abName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Queenly Majesty');
        const msg = resolveCustomAbilityLog(target, 'priority_block', "[name] is immune to priority moves via [ability]!", {
          '[name]': targetLogName,
          '[ability]': abName
        });
        nextLogs.push(msg);
        continue;
      }

      // Psychic Terrain (PS psychicterrain.condition.onTryHit)
      if (terrainBlocksPriority(actor, target, moveData, engineContext)) {
        nextLogs.push(`🧠 ${targetLogName} is protected by the ${session.field_effects?.terrain || 'Psychic'} Terrain!`);
        continue;
      }

      // Powder move block check
      const hasPowderFlag = moveHasFlag({ ...moveData, name: moveName }, 'powder');
      if (hasPowderFlag) {
        const isTargetGrass = target.types?.some((t: string) => t.toLowerCase() === 'grass');
        const hasPowderImmunity = isTargetGrass || 
                                  checkDynamicProperty(target, engineContext, 'powder_immunity');
        if (hasPowderImmunity) {
          const abName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Powder Immunity');
          const msg = resolveCustomAbilityLog(target, 'powder_block', "[name] is immune to powder moves via its [ability]!", {
            '[name]': targetLogName,
            '[ability]': abName
          });
          nextLogs.push(msg);
          continue;
        }
      }

      // Sound move block check
      const hasSoundFlag = moveHasFlag({ ...moveData, name: moveName }, 'sound');
      if (hasSoundFlag) {
        if (checkDynamicProperty(target, engineContext, 'soundproof_immunity')) {
          const abName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Soundproof');
          const msg = resolveCustomAbilityLog(target, 'sound_block', "[name] is immune to sound moves via its [ability]!", {
            '[name]': targetLogName,
            '[ability]': abName
          });
          nextLogs.push(msg);
          continue;
        }
      }

      // Bulletproof (bulletproof_immunity) blocks PS flags.bullet moves only. The homebrew ball/bomb immunities
      // also match a 'ball' / 'bomb' flag or name.
      const moveNameLower = moveName.toLowerCase().replace(/[\s_]+/g, '-');
      const isBullet = moveHasFlag({ ...moveData, name: moveName }, 'bullet');
      const isBall = moveHasFlag({ ...moveData, name: moveName }, 'ball') || moveNameLower.includes('ball');
      const isBomb = moveHasFlag({ ...moveData, name: moveName }, 'bomb') || moveNameLower.includes('bomb');

      let isBulletproofBlocked = false;
      let blockReason = '';

      // PS bulletproof flags.breakable: Mold Breaker ignores it (the attacker in the context gives the bypass)
      const bypassCtx = target.id !== actor.id ? { ...engineContext, attacker: actor } : engineContext;
      if (isBullet && (
        checkDynamicProperty(target, bypassCtx, 'bulletproof_immunity') ||
        checkDynamicProperty(target, bypassCtx, 'bullet_move_immunity')
      )) {
        isBulletproofBlocked = true;
        blockReason = 'bullet';
      } else if (isBall && checkDynamicProperty(target, engineContext, 'ball_move_immunity')) {
        isBulletproofBlocked = true;
        blockReason = 'ball';
      } else if (isBomb && checkDynamicProperty(target, engineContext, 'bomb_move_immunity')) {
        isBulletproofBlocked = true;
        blockReason = 'bomb';
      }

      if (isBulletproofBlocked) {
        const abName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Bulletproof');
        const msg = resolveCustomAbilityLog(target, 'bulletproof_block', `[name] is immune to ${blockReason} moves via its [ability]!`, {
          '[name]': targetLogName,
          '[ability]': abName
        });
        nextLogs.push(msg);
        continue;
      }

      const hasNoGuard = checkDynamicProperty(actor, engineContext, 'no_guard_active') || 
                         checkDynamicProperty(target, engineContext, 'no_guard_active');

      if (hitIndexMap[target.id] === undefined) {
        hitIndexMap[target.id] = 0;
      } else {
        hitIndexMap[target.id]++;
      }
      const index = hitIndexMap[target.id];
      const hitLabel = index > 0 ? ` (hit ${index + 1})` : '';

      if (stoppedTargets.has(target.id)) continue;
      // One accuracy roll per target (PS hitStepAccuracy); every hit of a multi-hit move shares it, except multiaccuracy
      // moves, which roll again for each later hit (PS hitStepMoveHitLoop: `if (... !randomChance(accuracy, 100)) break`)
      if (rerollsHits && index > 0 && hitsTarget[target.id]) {
        const accuracy = getHitAccuracy(actor, target, moveData, engineContext);
        if (accuracy !== true && accuracy !== 'immune' && !rollFor(
          moveRollKey('willHit', actor.id, moveName, target.id, index),
          `${moveLabel} hits ${targetLogName}${hitLabel}?`,
          { chance: Math.min(100, accuracy), assume: true },
          dmOverrides
        )) {
          stoppedTargets.add(target.id);
          nextLogs.push(`❌ ${moveLabel}${hitLabel} missed ${targetLogName}!`);
          continue;
        }
      }
      if (hitsTarget[target.id] === undefined) {
        const accuracy = getHitAccuracy(actor, target, moveData, engineContext);
        if (accuracy === 'immune') {
          nextLogs.push(`🛡️ ${targetLogName} is unaffected by the one-hit KO move!`);
          continue;
        }
        hitsTarget[target.id] = accuracy === true || rollFor(
          moveRollKey('willHit', actor.id, moveName, target.id),
          `${moveLabel} hits ${targetLogName}?`,
          { chance: Math.min(100, accuracy), assume: true },
          dmOverrides
        );
      }
      const isHit = hitsTarget[target.id];

      if (!isHit) {
        nextLogs.push(`❌ The attack missed ${targetLogName}!`);
        continue;
      }

      // Check for semi-invulnerability (Fly/Dig/Bounce/Dive charging)
      const invulInfo = isCombatantSemiInvulnerable(target, moveData, engineContext);
      if (invulInfo.isInvulnerable && !invulInfo.bypasses && !hasNoGuard && !isLockedOn(actor, target)) {
        nextLogs.push(`❌ ${targetLogName} is invulnerable!`);
        continue;
      }

      // Abilities that can't be overwritten (unsuppressable) or copied/swapped (cannot_be_copied), e.g. Battle Bond
      const mNameClean = moveName.toLowerCase().replace(/[\s_-]+/g, '-');
      if (moveGroups.ability_overwrite.includes(mNameClean) && abilityHas(target, 'unsuppressable')) {
        nextLogs.push(`❌ The move ${moveName} failed against ${targetLogName}'s ${formatAbilityName(target.ability_id)}!`);
        continue;
      }
      const lockedHolder = [target, actor].find(c => abilityHas(c, 'cannot_be_copied'));
      if (moveGroups.ability_swap.includes(mNameClean) && lockedHolder) {
        nextLogs.push(`❌ The move ${moveName} failed due to ${formatAbilityName(lockedHolder.ability_id)}!`);
        continue;
      }

      // Protect family (PS data/moves.ts <move>.condition.onTryHit + sim/battle.ts checkMoveBypassesProtect): only moves
      // with the protect flag are stopped; King's Shield, Obstruct, Silk Trap and Burning Bulwark let Status moves
      // through. A contact move is punished: Spiky Shield 1/8 max HP, Baneful Bunker poison, Burning Bulwark burn,
      // King's Shield Atk -1, Obstruct Def -2, Silk Trap Spe -1, all on the attacker.
      const protection = target.status_conditions?.find((s: any) => s.type.toLowerCase().includes('protected'));
      const protectKind = String(protection?.type || '').toLowerCase().replace(/[^a-z]/g, '');
      const letsStatusThrough = ['kingsshield', 'obstruct', 'silktrap', 'burningbulwark'].some(k => protectKind.includes(k));
      // PS unseenfist.onModifyMove: the holder's contact moves lose the protect flag
      const unseenFist = moveHasFlag(moveData, 'contact') && checkDynamicProperty(actor, engineContext, 'contact_ignores_protect');
      const blockedByProtect = !!protection && target.id !== actor.id && moveHasFlag(moveData, 'protect') && !unseenFist &&
        getMoveAction(moveName, 'bypass_protection', moveData) === null && !(letsStatusThrough && isStatusCategory);
      if (blockedByProtect) {
        nextLogs.push(`🛡️ ${targetLogName} protected itself!`);
        if (moveHasFlag(moveData, 'contact')) {
          const lowerStat = (stat: string, by: number, label: string) => {
            const stages = { ...(actor.stat_stages || {}) };
            setStatStageValue(stages, stat, Math.max(-6, getStatStageValue(stages, stat) - by));
            actor.stat_stages = stages;
            statStageUpdates[actor.id] = stages;
            nextLogs.push(`📉 ${actorLogName}'s ${label}`);
          };
          const inflict = (status: string, log: string) => {
            if (isImmuneToStatus(actor, status, engineContext)) return;
            actor.status_conditions = actor.status_conditions || [];
            if (actor.status_conditions.some((s: any) => isMajorStatus(s.type))) return;
            actor.status_conditions.push({ type: status, turns_active: 0 });
            statusUpdates[actor.id] = actor.status_conditions;
            nextLogs.push(log);
          };
          if (protectKind.includes('spikyshield')) {
            const spikeDmg = Math.max(1, Math.floor(actor.max_hp / 8));
            actor.current_hp = Math.max(0, actor.current_hp - spikeDmg);
            hpUpdates[actor.id] = actor.current_hp;
            nextLogs.push(`💥 ${actorLogName} was hurt by Spiky Shield! (-${spikeDmg} HP)`);
            if (actor.current_hp === 0) {
              nextLogs.push(`💀 ${actorLogName} fainted!`);
              addPendingFaint(actor.id, actorLogName, actor.side, actor.owner_id);
            }
          } else if (protectKind.includes('banefulbunker')) {
            inflict('Poisoned', `🤮 ${actorLogName} was poisoned by Baneful Bunker!`);
          } else if (protectKind.includes('burningbulwark')) {
            inflict('Burned', `🔥 ${actorLogName} was burned by Burning Bulwark!`);
          } else if (protectKind.includes('kingsshield')) {
            lowerStat('attack', 1, "Attack fell from King's Shield!");
          } else if (protectKind.includes('silktrap')) {
            lowerStat('speed', 1, 'Speed fell from Silk Trap!');
          } else if (protectKind.includes('obstruct')) {
            lowerStat('defense', 2, 'Defense fell harshly from Obstruct!');
          }
        }
        continue;
      }
      // Wide Guard / Quick Guard / Crafty Shield on the target's side (Feint and Unseen Fist get through, as with Protect)
      const guardLog = target.id !== actor.id && !unseenFist && getMoveAction(moveName, 'bypass_protection', moveData) === null
        ? sideGuardBlocks(actor, target, { ...moveData, name: moveName }, engineContext) : null;
      if (guardLog) {
        nextLogs.push(guardLog);
        continue;
      }

      // PS sim/battle-actions.ts hitStepTryImmunity: since Gen 7 Dark types are immune to a Prankster-boosted
      // (status) move from a foe
      if (isStatusCategory && target.side !== actor.side && checkDynamicProperty(actor, engineContext, 'prankster_active') &&
          (target.types || []).some((t: string) => t.toLowerCase() === 'dark')) {
        nextLogs.push(`❌ It doesn't affect ${targetLogName}... (Dark types are immune to Prankster moves)`);
        continue;
      }

      // Mold Breaker / Teravolt / Turboblaze: the target's ability is ignored if PS marks it breakable (Levitate,
      // Sturdy, Multiscale, Disguise...), not Color Change, Perish Body, Berserk, Electromorphosis (flags: {})
      const attackerBypasses = target.id !== actor.id && doesAttackerBypassAbilities(actor, engineContext) && isBreakableAbility(target);

      // Status move immunity (e.g. Good as Gold)
      const isStatusMove = (moveData.category || 'physical').toLowerCase() === 'status';
      if (isStatusMove && actor.id !== target.id && !attackerBypasses) {
        const hasStatusMoveImmunity = checkDynamicProperty(target, engineContext, 'status_move_immunity') ||
          checkDynamicProperty(target, engineContext, 'good_as_gold_active');
        if (hasStatusMoveImmunity) {
          const targetAbName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Good as Gold');
          nextLogs.push(`🛡️ ${targetLogName}'s ${targetAbName} blocked the status move!`);
          continue;
        }
      }

      // OHKO Boss block
      const isTargetBoss = isRaidBoss(target, engineContext);
      const isOHKOMove = getMoveAction(moveName, 'ohko_move', moveData) !== null;
      if (isOHKOMove && isTargetBoss) {
        nextLogs.push(`❌ The move failed against the Raid Boss!`);
        continue;
      }
      // PS sturdy.onTryHit: `if (move.ohko) return null` (breakable: Mold Breaker gets through)
      if (isOHKOMove && checkDynamicProperty(attackerBypasses ? withoutAbility(target) : target, engineContext, 'ohko_immunity')) {
        nextLogs.push(`🛡️ ${targetLogName} is unaffected by the one-hit KO move!`);
        continue;
      }

      const moveType = getModifiedMoveType(actor, moveData.type || 'Normal', engineContext, moveData).toLowerCase();
      // Effectiveness of the move's final type (PS runEffectiveness after onModifyType: -ate, Normalize), with Ground vs
      // Levitate / a grounded Flying type (PS runImmunity, isGrounded) and ignoreImmunity (Scrappy)
      if ((moveData.category || '').toLowerCase() !== 'status') {
        res.multiplier = getMoveTypeMultiplier(moveType, target, session, { ...engineContext, attacker: actor, move: moveData });
        // PS terashell.onEffectiveness: at full HP every move that can hit is not very effective (-1), for the whole
        // move (effectState.resisted until onAnyAfterMove); not Struggle; Mold Breaker ignores it
        const shellKey = `${actor.id}:${moveName}`;
        if (res.multiplier > 0 && toPsId(moveName) !== 'struggle' && !attackerBypasses &&
            (target.current_hp >= target.max_hp || target.tera_shell_move === shellKey) &&
            checkDynamicProperty(target, engineContext, 'resist_at_full_hp')) {
          if (target.tera_shell_move !== shellKey) nextLogs.push(`🐢 ${targetLogName} made its shell gleam! It's distorting type matchups!`);
          target.tera_shell_move = shellKey;
          res.multiplier = 0.5;
        }
      }

      let wasAbsorbed = false;
      // PS absorb onTryHit: `target !== source` (a Wind Rider using Tailwind isn't absorbing its own move)
      if (!attackerBypasses && target.id !== actor.id) {
        const typeMult = getMoveTypeMultiplier(moveType, target, session, { ...engineContext, attacker: actor, move: moveData });
        const interception = evaluateTypeInterception(target, moveType, moveData.category || 'physical', typeMult, engineContext, moveData);
        if (interception.wasAbsorbed) {
          wasAbsorbed = true;
          const targetAbName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Ability');
          if (interception.healPercent) {
            const heal = Math.floor(target.max_hp * interception.healPercent);
            target.current_hp = Math.min(target.max_hp, target.current_hp + heal);
            hpUpdates[target.id] = target.current_hp;
            nextLogs.push(`🛡️ ${targetLogName}'s ${targetAbName} absorbed the move!`);
            nextLogs.push(`💚 ${targetLogName} restored ${heal} HP!`);
          } else if (interception.activateFlag) {
            target[interception.activateFlag] = true;
            nextLogs.push(`🛡️ ${targetLogName}'s ${targetAbName} absorbed the move and powered up its ${moveType} moves!`);
          } else {
            nextLogs.push(`🛡️ ${targetLogName}'s ${targetAbName} blocked the attack!`);
          }
          if (interception.boost) {
            // PS this.boost: through the normal stat-change path (Contrary, Simple, the +6 cap)
            const boostRes = runRules('on_absorb', [{
              event: { id: 'on_absorb', parameters: {} }, conditions: [],
              actions: [{ id: 'modify_stat', parameters: { target: 'self', stat: interception.boost.stat, stages: interception.boost.stages } }]
            }] as any, { attacker: target, target: actor, activeCombatants: activeStates, move: moveData, session, dmOverrides });
            applyRuleUpdates(boostRes, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
          }
        }
      }

      if (wasAbsorbed) continue;

      // The move's on_try_hit rules, once it is sure to hit this target (PS onTryHit: Brick Break's screen break)
      if (index === 0) {
        const tryHit = runRules('on_try_hit', moveWithTriggers.triggers, { attacker: actor, target, defender: target, activeCombatants: activeStates, move: moveData, session, dmOverrides });
        applyRuleUpdates(tryHit, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
      }

      const previousHp = target.current_hp;
      // PS modifyDamage spreadModifier: 0.75 when the move has more than one target (spreadHit)
      // PS triplekick / tripleaxel basePowerCallback: base power x the hit number
      const basePower = moveData.power || moveData.base_power || 0;
      const escalates = [true, 'true'].includes(multiAccuracy?.parameters?.escalating_power);
      const hitPower = escalates ? basePower * (index + 1) : basePower;
      actor.move_hit = damageHits++;
      const calcMove = { id: moveData.id || moveName, name: moveData.name || moveName, category: moveData.category, type: moveData.type, power: hitPower, spreadHit: isSpreadHit, bondModifier: index > 0 ? bondModifier : 0, custom: moveData.custom, triggers: moveData.triggers };
      const rollsDamage = (moveData.category || 'physical').toLowerCase() !== 'status' && !isFixedDamageMove(calcMove);
      const isCrit = rollsDamage && (attackerBypasses || !checkDynamicProperty(target, engineContext, 'critical_immunity')) && rollFor(
        moveRollKey('isCrit', actor.id, moveName, target.id, index),
        `${moveLabel} lands a critical hit on ${targetLogName}${hitLabel}?`,
        { chance: getCritChance(actor, target, moveData, engineContext) },
        dmOverrides
      );
      // The DM can type the damage outright (final damage); otherwise it's the formula with the table's damage roll (85-100)
      const expectedDamageKey = `expectedDamage_${actor.id}_${moveName.replace(/ /g, '_')}_${target.id}`;
      let dmg: number = dmOverrides[expectedDamageKey];
      if (dmg === undefined) {
        const damageAt = (roll: number) => calculateBaseRawDamage(actor, target, calcMove, res.multiplier, 1, undefined, isCrit, engineContext, roll / 100);
        dmg = damageAt(DAMAGE_ROLL_MAX);
        if (rollsDamage && damageAt(DAMAGE_ROLL_MIN) !== dmg) {
          const roll: number = rollFor(
            moveRollKey('damageRoll', actor.id, moveName, target.id, index),
            `Damage roll for ${moveLabel} on ${targetLogName}${hitLabel}`,
            { min: DAMAGE_ROLL_MIN, max: DAMAGE_ROLL_MAX },
            dmOverrides
          );
          dmg = damageAt(roll);
        }
      }

      // Damage shields (Disguise, Ice Face): the first blocked hit does no damage. The form change, if any, is an on_hit_taken rule.
      let shieldBlocked = false;
      const shieldActions = getPassiveActionParameters(target, engineContext, 'damage_shield');
      if (shieldActions.length === 0 && checkDynamicProperty(target, engineContext, 'disguise_active')) {
        shieldActions.push({ parameters: { state_field: 'disguise_busted' } } as any);
      }
      for (const act of shieldActions) {
        const stateField = act.parameters?.state_field;
        if (attackerBypasses || (stateField && target[stateField])) continue;
        const blockedCats = (act.parameters?.blocked_categories || 'physical,special').toLowerCase().split(',').map((c: string) => c.trim());
        if (!blockedCats.includes((moveData.category || 'physical').toLowerCase())) continue;
        dmg = 0;
        if (stateField) target[stateField] = true;
        shieldBlocked = true;
        const targetAbName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Disguise');
        nextLogs.push((act.parameters?.log_text || "🎭 [name]'s [ability] took the hit and broke!")
          .replace(/\[name\]/g, targetLogName).replace(/\[ability\]/g, targetAbName));
        const recoilPercent = parseFloat(act.parameters?.recoil_percent ?? '12.5');
        if (recoilPercent > 0) {
          const shieldDmg = Math.max(1, Math.floor(target.max_hp * recoilPercent / 100));
          target.current_hp = Math.max(0, target.current_hp - shieldDmg);
          hpUpdates[target.id] = target.current_hp;
          nextLogs.push(`💥 ${targetLogName} lost ${shieldDmg} HP!`);
        }
        break;
      }

      // PS substitute.condition.onTryPrimaryHit: sound (bypasssub) moves and Infiltrator go around the Substitute
      const hitsSub = target.substitute_hp > 0 && target.id !== actor.id &&
        !moveHasFlag({ ...moveData, name: moveName }, 'bypasssub') && !checkDynamicProperty(actor, engineContext, 'infiltrates');
      // A lethal move hit on the Pokémon itself (not its Substitute): PS sturdy.onDamage (priority -30, full HP only, a
      // breakable ability) runs before focussash / focusband.onDamage (-40, items: Mold Breaker doesn't stop them).
      // Each returns hp - 1, so the item is kept when Sturdy already held.
      // PS falseswipe.onDamage (the move's own handler, before Endure / Sturdy / Focus Sash): `if (damage >= target.hp)
      // return target.hp - 1` (leave_one_hp passive on the move)
      if (dmg > 0 && dmg >= target.current_hp && !hitsSub && getMovePassiveParams(actor, moveData, engineContext, 'leave_one_hp').length > 0) {
        dmg = target.current_hp - 1;
      }
      const lethal = dmg > 0 && dmg >= target.current_hp && !hitsSub;
      // PS endure.condition.onDamage (priority -10) comes first: a status (Endure) holds whatever the ability or item
      const statusHolds = lethal && checkDynamicProperty(withoutItem(withoutAbility(target)), engineContext, 'survive_fatal_hit');
      if (statusHolds) {
        dmg = target.current_hp - 1;
        nextLogs.push(`🛡️ ${targetLogName} endured the hit!`);
      }
      const abilityHolds = lethal && !statusHolds && !attackerBypasses && checkDynamicProperty(withoutItem(target), engineContext, 'survive_fatal_hit');
      const survivedViaItem = lethal && !statusHolds && !abilityHolds && !!target.held_item_id && !target.held_item_consumed &&
        checkDynamicProperty(withoutAbility(target), engineContext, 'survive_fatal_hit');
      if (abilityHolds || survivedViaItem) {
        dmg = target.current_hp - 1;
        const targetItemName = String(target.held_item_id || '').replace(/-/g, ' ');

        // Focus Sash is used up (PS useItem); Focus Band is not (survive_fatal_hit consume: false)
        const consumes = getPassiveActionParameters(withoutAbility(target), engineContext, 'survive_fatal_hit')
          .every((a: any) => String(a.parameters?.consume) !== 'false');
        if (survivedViaItem) {
          const cleanItemName = target.held_item?.name || formatAbilityName(targetItemName);
          nextLogs.push(`🛡️ ${targetLogName} hung on using its ${cleanItemName}!`);
          if (consumes) {
            const sash = target.held_item_id;
            target.held_item_id = null;
            target.held_item_consumed = true;
            target.item_lost = true;
            nextLogs.push(...itemUsedUp(target, sash, activeStates, engineContext));
          }
        } else {
          const targetAbName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Sturdy');
          nextLogs.push(`🛡️ ${targetLogName} hung on with ${targetAbName}!`);
        }
      }

      // Substitute Redirection Check
      let hpLost = 0; // PS: damage dealt is what the target (or its Substitute) actually lost
      if (hitsSub) {
        const subDmg = Math.min(target.substitute_hp, dmg);
        hpLost = subDmg;
        target.substitute_hp = Math.max(0, target.substitute_hp - subDmg);
        nextLogs.push(`🛡️ The Substitute took the hit! (-${subDmg} HP)`);
        if (target.substitute_hp === 0) {
          target.status_conditions = target.status_conditions?.filter((s: any) => s.type.toLowerCase() !== 'substitute') || [];
          statusUpdates[target.id] = target.status_conditions;
          nextLogs.push(`💥 ${targetLogName}'s Substitute faded!`);
        }
        dmg = 0; // Target itself takes no damage
      } else {
        hpLost = Math.min(dmg, target.current_hp);
        target.current_hp = Math.max(0, target.current_hp - dmg);
        hpUpdates[target.id] = target.current_hp;
        recordFoeHit(target, actor, moveData, hpLost);
        // PS pokemon.attackedBy (Avalanche / Revenge): who damaged it this turn, an ally too
        if (hpLost > 0 && actor && actor.id !== target.id) target.damaged_by_this_turn = [...(target.damaged_by_this_turn || []), actor.id];
      }
      // PS battle-actions.ts spreadMoveHit: target.timesAttacked += hits (Rage Fist), a Substitute or ally hit too;
      // never reset on switching (only set in the Pokemon constructor)
      if (actor && actor.id !== target.id) target.times_attacked = (target.times_attacked || 0) + 1;
      totalDamage += hpLost;
      if (hpLost > 0 && !hitsSub) damagedIds.add(target.id);
      moveConnected = true;
      turnMove.success = true;
      if (!isDancerTriggered && !bouncedMove) actor.last_move_failed = false;
      // PS spreadMoveHit: a type-immune target counts as not hit (damage false), so 'ifHit' self-faint doesn't happen
      if (res.multiplier !== 0 || isStatusCategory) hitForSelfDestruct = true;

      // PS data/moves.ts feint/shadowforce... `breaksProtect` (sim/battle-actions.ts hitStepBreakProtect): lifts the target's protection
      if (getPsMove(moveData)?.breaksProtect && target.status_conditions?.some((s: any) => s.type.toLowerCase().includes('protected'))) {
        target.status_conditions = target.status_conditions.filter((s: any) => !s.type.toLowerCase().includes('protected'));
        statusUpdates[target.id] = target.status_conditions;
        nextLogs.push(`💥 ${targetLogName} fell for the feint! Its protection broke.`);
      }
      // ... and the side guards on its side (gen 6+: target.side.removeSideCondition craftyshield / matblock / quickguard /
      // wideguard), for the rest of the turn
      const guards = session?.field_effects?.[`${target.side}SideConditions`];
      const broken = getPsMove(moveData)?.breaksProtect && guards ? ['Crafty Shield', 'Mat Block', 'Quick Guard', 'Wide Guard'].filter(g => g in guards) : [];
      if (broken.length > 0) {
        for (const g of broken) delete guards[g];
        nextLogs.push(`💥 ${moveName} broke through ${broken.join(' and ')}!`);
      }

      // Illusion break on direct damage
      if (dmg > 0 && target.illusion_active) {
        target.illusion_active = false;
        if (target.original_sprite) {
          target.sprite_url = target.original_sprite;
          delete target.original_sprite;
        }
        const msg = resolveCustomAbilityLog(target, 'illusion_break', "[name]'s Illusion was broken! It was revealed to be [original]!", {
          '[name]': targetLogName,
          '[original]': target.name || target.species_id
        });
        nextLogs.push(msg);
      }

      if (dmg > 0) {
        const mockEngine = { combatants: activeStates };
        const resultsOnDamage = broadcastBattleEvent(mockEngine, 'on_damage_taken', {
          session, // field changes from a hit (PS sandspit / seedsower onDamagingHit setWeather / setTerrain)
          attacker: actor,
          target: target,
          defender: target,
          move: moveData,
          damage_taken: dmg,
          typeMultiplier: res.multiplier,
          isCritical: isCrit,
          dmOverrides,
          actionDetails: {
            moveCategory: moveData.category || 'Any',
            damageTaken: dmg,
            moveName: moveName,
            move: moveData,
            isCritical: isCrit
          }
        });
        for (const r of resultsOnDamage) {
          applyRuleUpdates(r, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
        }

        // Electromorphosis check
        if (checkDynamicProperty(target, engineContext, 'electromorphosis_active') && !attackerBypasses) {
          target.status_conditions = target.status_conditions || [];
          if (!target.status_conditions.some((s: any) => s.type.toLowerCase() === 'charged')) {
            target.status_conditions.push({ type: 'Charged', turns_active: 0, is_volatile: true });
            statusUpdates[target.id] = target.status_conditions;
            const targetAbName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Electromorphosis');
            nextLogs.push(`⚡ ${targetLogName}'s ${targetAbName} made it Charged!`);
          }
        }
      }

      // Perish Body check on contact (PS data/abilities.ts perishbody onDamagingHit: checkMoveMakesContact)
      if (dmg > 0 && !attackerBypasses) {
        const hasPerishBody = checkDynamicProperty(target, engineContext, 'perish_body_contact_trigger');
        if (makesContact(moveData, actor, engineContext) && hasPerishBody) {
          // PS perishbody.onDamagingHit: nothing if the attacker already has a count; otherwise each of the two without one gets it
          const hasPerish = (c: any) => c.status_conditions?.some((s: any) => s.type.toLowerCase().includes('perish'));
          if (!hasPerish(actor)) {
            for (const c of [target, actor]) {
              if (hasPerish(c)) continue;
              c.status_conditions = [...(c.status_conditions || []), { type: 'Perish Song', turns_left: 4, turns_active: 0, is_volatile: true }];
              statusUpdates[c.id] = c.status_conditions;
            }
            
            const targetAbName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Perish Body');
            const msg = resolveCustomAbilityLog(target, 'perish_body_trigger', "Both Pokemon were cursed by [name]'s [ability]! (Perish count: 3)", {
              '[name]': targetLogName,
              '[ability]': targetAbName
            });
            nextLogs.push(msg);
          }
        }
      }

      // Berserk & Anger Shell HP Drops (de-hardcoded)
      if (dmg > 0 && target.current_hp > 0 && !attackerBypasses) {
        checkAndTriggerHPMilestones(target, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs, previousHp, true, pendingPivots, false, moveWithTriggers, actor);
      }

      // The target's statuses react to the hit (PS frz.onDamagingHit / onAfterMoveSecondary: a Fire hit or a
      // thawsTarget move thaws it); Mold Breaker doesn't matter to a status
      if ((moveData.category || 'physical').toLowerCase() !== 'status' && target.current_hp > 0) {
        const statusRules = (target.status_conditions || []).flatMap((s: any) => StatusMechanics[String(s.type || '').toLowerCase()] || []);
        const thawRes = runRules('on_hit_taken', Array.from(new Set<any>(statusRules)), {
          attacker: target, target: actor, activeCombatants: activeStates, move: moveData, session, dmOverrides,
          hitResult: shieldBlocked ? 'Blocked' : dmg > 0 ? 'Damaged' : 'None',
          actionDetails: { moveCategory: moveData.category || 'Any', damageTaken: dmg, moveName, move: moveData }
        });
        applyRuleUpdates(thawRes, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
      }
      // The target's own after-hit rules (Disguise / Ice Face form breaks, Gulp Missile spit-back)
      if (!attackerBypasses && (moveData.category || 'physical').toLowerCase() !== 'status') {
        const actorWasUp = actor.current_hp > 0;
        const hitRes = runRules('on_hit_taken', getAbilityTriggers(target), {
          attacker: target,
          target: actor,
          activeCombatants: activeStates,
          move: moveData,
          session,
          dmOverrides,
          hitResult: shieldBlocked ? 'Blocked' : dmg > 0 ? 'Damaged' : 'None',
          actionDetails: { moveCategory: moveData.category || 'Any', damageTaken: dmg, moveName, move: moveData }
        });
        applyRuleUpdates(hitRes, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
        if (actorWasUp && actor.current_hp === 0) {
          nextLogs.push(`💀 ${actorLogName} fainted from ${targetLogName}'s ${formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'ability')}!`);
          addPendingFaint(actor.id, actorLogName, actor.side, actor.owner_id);
        }
      }

      // Color Change
      if (dmg > 0 && target.current_hp > 0 && hasColorChange(target, engineContext) && !attackerBypasses) {
        const moveType = getModifiedMoveType(actor, moveData.type || 'Normal', engineContext, moveData);
        // PS colorchange.onAfterMoveSecondary: not when it already has the type (`!target.hasType(type)`)
        const alreadyType = (target.types || []).some((t: string) => String(t).toLowerCase() === moveType.toLowerCase());
        if (!alreadyType) {
          target.types = [moveType];
          const targetAbName = formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Color Change');
          nextLogs.push(`🌈 ${targetLogName}'s ${targetAbName} changed its type to ${moveType}!`);
        }
      }

      // Contact Recoil (Rough Skin, Iron Barbs, Rocky Helmet): PS data/abilities.ts roughskin onDamagingHit,
      // `checkMoveMakesContact`; not breakable, so Mold Breaker doesn't stop it, and it fires when the hit KOs the holder
      // The attacker's Magic Guard stops it (magicguard onDamage), Long Reach / Protective Pads mean no contact
      // The ability's and the item's (PS rockyhelmet.onDamagingHit: baseMaxhp / 6) each hurt the attacker
      const contactRecoils: [number, string][] = [];
      const abilityRecoil = getContactRecoilPercent(target, engineContext);
      if (abilityRecoil > 0) contactRecoils.push([abilityRecoil, formatAbilityName(target.ability?.name || target.custom_ability?.name || target.ability_id || 'Rough Skin')]);
      for (const p of getPassiveActionParameters(target, engineContext, 'contact_recoil').filter((p: any) => p.source === 'item')) {
        const share = evaluateFormula(String(p.parameters?.percent ?? p.parameters?.amount ?? 0), target, actor, {} as any, true);
        if (share > 0) contactRecoils.push([share >= 1 ? share / 100 : share, p.sourceName]);
      }
      for (const [recoilPercent, sourceName] of dmg > 0 ? contactRecoils : []) {
        if (actor.current_hp > 0 && makesContact(moveData, actor, engineContext) && !blocksIndirectDamage(actor, engineContext)) {
          const recoil = Math.max(1, Math.floor(actor.max_hp * recoilPercent));
          actor.current_hp = Math.max(0, actor.current_hp - recoil);
          hpUpdates[actor.id] = actor.current_hp;
          nextLogs.push(`💥 ${actorLogName} took ${sourceName} recoil! (-${recoil} HP)`);
          if (actor.current_hp === 0) {
            nextLogs.push(`💀 ${actorLogName} fainted!`);
            addPendingFaint(actor.id, actorLogName, actor.side, actor.owner_id);
          }
        }
      }

      // Apply complex move hit effects (phazing, pivoting, hazards, stat swaps, recharge)
      const rechargeAction = getMoveAction(moveName, 'recharge_move', moveData);
      if (rechargeAction) {
        actor.status_conditions = actor.status_conditions || [];
        if (!actor.status_conditions.some((s: any) => s.type.toLowerCase() === 'must_recharge')) {
          actor.status_conditions.push({ type: 'must_recharge', turns_active: 0, is_volatile: true });
          statusUpdates[actor.id] = actor.status_conditions;
        }
      }

      // Entry hazards land on the user's foe side (PS target 'foeSide' / foeSidesWithConditions), a layer at a time up
      // to max_layers (PS spikes onSideRestart: layers >= 3 fails; toxicspikes 2; Stealth Rock / Sticky Web 1)
      const hazardAction = getMoveAction(moveName, 'scatter_hazard_move', moveData);
      if (hazardAction) {
        const hazard = hazardAction.parameters?.hazard || 'Spikes';
        const foeSide = actor.side === 'player' ? 'opponent' : 'player';
        const log = addHazardLayer(session, foeSide, hazard, Number(hazardAction.parameters?.max_layers) || 1);
        if (log) nextLogs.push(log);
        else if (isStatusCategory) nextLogs.push(`❌ But it failed! There's no room for more ${hazard}.`);
      }

      // Phazing (Forced Switch)
      const phazeAction = getMoveAction(moveName, 'phaze_move', moveData);
      if (phazeAction && dragOut(target)) skipResolutions = true; // phazing finishes the move resolutions loop immediately

      // Pivot Moves (U-turn, Volt Switch, Flip Turn, Parting Shot, Teleport)
      const pivotAction = getMoveAction(moveName, 'pivot_move', moveData);
      if (pivotAction) {
        const pType = pivotAction.parameters?.pivot_type || 'standard';
        addPendingPivot(actor.id, actorLogName, actor.side, actor.owner_id, pType, { ...actor.stat_stages }, actor.substitute_hp);
        if (pType === 'baton-pass') {
          nextLogs.push(`🏃 ${actorLogName} prepared to Baton Pass its stats!`);
        } else if (pType === 'shed-tail') {
          nextLogs.push(`🏃 ${actorLogName} prepared to switch out via Shed Tail!`);
        } else {
          nextLogs.push(`🏃 ${actorLogName} prepared to pivot out!`);
        }
      }

      // Stat & Modifier Swaps
      const swapAction = getMoveAction(moveName, 'swap_stats_move', moveData);
      if (swapAction) {
        const swapType = swapAction.parameters?.swap_type;
        // The stored (unboosted) stats, which last until the Pokémon switches out (stored_stats; PS storedStats)
        const stored = (c: any, stat: string) => getEffectiveStat(c, stat, engineContext, false, false, true, false);
        const swapStored = (x: any, sx: string, y: any, sy: string) => {
          const [vx, vy] = [stored(x, sx), stored(y, sy)];
          x.stored_stats = { ...(x.stored_stats || {}), [sx]: vy };
          y.stored_stats = { ...(y.stored_stats || {}), [sy]: vx };
        };
        if (swapType === 'attack_defense' || swapType === 'power_shift') {
          // PS powertrick / powershift: a volatile that swaps storedStats atk and def; using it again (onRestart) ends
          // it and swaps them back, and it ends on switch-out
          swapStored(actor, 'attack', actor, 'defense');
          nextLogs.push(`🔄 ${actorLogName} switched its Attack and Defense!`);
        } else if (swapType === 'speed') {
          // PS speedswap.onHit: the two swap storedStats.spe
          swapStored(actor, 'speed', target, 'speed');
          nextLogs.push(`🔄 ${actorLogName} switched Speed with ${targetLogName}!`);
        } else if (swapType === 'attack_special_attack_stages') {
          const userStages = { ...(actor.stat_stages || {}) };
          const targetStages = { ...(target.stat_stages || {}) };
          const tmpAtk = userStages.attack || 0;
          const tmpSpAtk = getStatStageValue(userStages, 'special-attack');
          
          userStages.attack = targetStages.attack || 0;
          setStatStageValue(userStages, 'special-attack', getStatStageValue(targetStages, 'special-attack'));
          targetStages.attack = tmpAtk;
          setStatStageValue(targetStages, 'special-attack', tmpSpAtk);
          
          actor.stat_stages = userStages;
          target.stat_stages = targetStages;
          statStageUpdates[actor.id] = userStages;
          statStageUpdates[target.id] = targetStages;
          nextLogs.push(`🔄 ${actorLogName} swapped Attack and Sp. Atk stages with ${targetLogName}!`);
        } else if (swapType === 'defense_special_defense_stages') {
          const userStages = { ...(actor.stat_stages || {}) };
          const targetStages = { ...(target.stat_stages || {}) };
          const tmpDef = userStages.defense || 0;
          const tmpSpDef = getStatStageValue(userStages, 'special-defense');
          
          userStages.defense = targetStages.defense || 0;
          setStatStageValue(userStages, 'special-defense', getStatStageValue(targetStages, 'special-defense'));
          targetStages.defense = tmpDef;
          setStatStageValue(targetStages, 'special-defense', tmpSpDef);
          
          actor.stat_stages = userStages;
          target.stat_stages = targetStages;
          statStageUpdates[actor.id] = userStages;
          statStageUpdates[target.id] = targetStages;
          nextLogs.push(`🔄 ${actorLogName} swapped Defense and Sp. Def stages with ${targetLogName}!`);
        } else if (swapType === 'all_stages') {
          const tmp = { ...(actor.stat_stages || {}) };
          actor.stat_stages = { ...(target.stat_stages || {}) };
          target.stat_stages = tmp;
          statStageUpdates[actor.id] = actor.stat_stages;
          statStageUpdates[target.id] = target.stat_stages;
          nextLogs.push(`🔄 ${actorLogName} swapped all stat stages with ${targetLogName}!`);
        }
      }

      let damageLog = `💥 ${targetLogName} took ${dmg} damage.`;
      if (isCrit) {
        damageLog = `✨ Critical Hit! ${damageLog}`;
      }
      if (res.multiplier > 1) {
        damageLog += ` It's super effective!`;
      } else if (res.multiplier < 1 && res.multiplier > 0) {
        damageLog += ` It's not very effective...`;
      } else if (res.multiplier === 0) {
        damageLog += ` It has no effect...`;
      }
      nextLogs.push(damageLog);

       const targetHpBeforeHitRules = target.current_hp;
      const results = broadcastBattleEvent(mockEngine, 'on_attack_hit', {
        attacker: actor,
        target: target,
        defender: target,
        move: moveWithTriggers,
        session,
        damage_dealt: hpLost,
        damage_taken: dmg,
        isCritical: isCrit,
        dmOverrides,
        party: combatantsAll,
        actionDetails: {
          moveCategory: moveData.category || 'Any',
          damageDealt: hpLost,
          moveName: moveName,
          move: moveWithTriggers,
          isCritical: isCrit,
          hitIndex: index
        }
      });
      for (const res of results) {
        applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
      }

      checkAndTriggerHPMilestones(target, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs, targetHpBeforeHitRules, true, pendingPivots, false, moveWithTriggers, actor);
      checkAndTriggerHPMilestones(actor, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs, actorPreviousHp, false, pendingPivots, false, moveWithTriggers);

      checkAndTriggerStatDropMilestones(target, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs);
      checkAndTriggerStatDropMilestones(actor, activeStates, session, hpUpdates, statusUpdates, statStageUpdates, nextLogs);


      if (target.current_hp === 0) {
        nextLogs.push(`💀 ${targetLogName} fainted!`);
        addPendingFaint(target.id, targetLogName, target.side, target.owner_id);

        // DESTINY BOND CHECK
        // PS destinybond.condition.onFaint: a foe's move that KOs the holder makes the attacker faint too
        if (target.status_conditions?.some((s: any) => statusId(s.type) === 'destinybond')) {
          if (actor.id !== target.id && actor.side !== target.side && actor.current_hp > 0) {
            actor.current_hp = 0;
            hpUpdates[actor.id] = 0;
            nextLogs.push(`👻 ${targetLogName} took ${actorLogName} down with it using Destiny Bond!`);
            addPendingFaint(actor.id, actorLogName, actor.side, actor.owner_id);
          }
        }

        // PS grudge.condition.onFaint: a move (not a future move) that KOs a Grudge holder loses all its PP
        if (target.status_conditions?.some((s: any) => statusId(s.type) === 'grudge') && actor.id !== target.id && actor.current_hp > 0 &&
          !moveHasFlag({ ...moveData, name: moveName }, 'futuremove') && actor.moves_details?.[moveName]) {
          actor.moves_details[moveName].pp = 0;
          nextLogs.push(`👻 ${actorLogName}'s ${moveName.replace(/-/g, ' ')} lost all its PP due to the grudge!`);
        }

        handleFaintAbilities(actor, target, activeStates, statStageUpdates, nextLogs, previousHp, hpUpdates, moveWithTriggers, combatantsAll);
      }

      if (skipResolutions) break;
    }

    // Deferred Ability HP Drop Milestones (Anger Shell / Berserk) for all active combatants
    for (const combatant of activeStates) {
      if (combatant.current_hp > 0) {
        const initialHp = targetInitialHp[combatant.id];
        if (initialHp !== undefined && combatant.current_hp < initialHp) {
          checkAndTriggerHPMilestones(
            combatant,
            activeStates,
            session,
            hpUpdates,
            statusUpdates,
            statStageUpdates,
            nextLogs,
            initialHp,
            true, // isTargetOfMoveDamage
            pendingPivots,
            true, // forceDeferred
            moveWithTriggers,
            actor
          );
        }
      }
    }
  }

  // Once per move, after every hit (PS sim/battle-actions.ts useMoveInner: selfBoost, then AfterMoveSecondarySelf;
  // hitStepMoveHitLoop: applyRecoilDamage(move.totalDamage)): the move's own self drops / selfBoost / recoil and
  // the user's Life Orb / Shell Bell
  // PS data/items.ts ejectbutton / redcard onAfterMoveSecondary: a foe's damaging move that hurt the holder sends the
  // holder out (Eject Button: its trainer picks the replacement) or drags the attacker out (Red Card), and the item is
  // used up; not while the attacker is itself switching out (PS: any active switchFlag, U-turn)
  for (const id of isStatusCategory ? [] : [...damagedIds]) {
    const holder = findActive(id);
    if (!holder || holder.current_hp <= 0 || holder.side === actor.side || actor.current_hp <= 0) continue;
    if (pendingPivots.some(p => p.pokemonId === actor.id) || !nextActiveIds.includes(actor.id)) break;
    const eject = getPassiveActionParameters(holder, engineContext, 'eject_on_hit').find((p: any) => p.source === 'item');
    if (!eject) continue;
    const bench = combatantsAll.filter(c => c.side === holder.side && c.id !== holder.id && c.current_hp > 0 && !nextActiveIds.includes(c.id));
    const holderName = holder.name || holder.species_id;
    if (String(eject.parameters?.who || '').toLowerCase() === 'attacker') {
      const actorBench = combatantsAll.filter(c => c.side === actor.side && c.id !== actor.id && c.current_hp > 0 && !nextActiveIds.includes(c.id));
      if (actorBench.length === 0) continue;
      nextLogs.push(`🟥 ${holderName} held up its ${eject.sourceName} against ${actorLogName}!`);
      Object.assign(holder, { held_item_consumed: true, item_lost: true });
      nextLogs.push(...itemUsedUp(holder, holder.held_item_id, activeStates, engineContext));
      dragOut(actor);
    } else {
      if (bench.length === 0) continue;
      nextLogs.push(`⏏️ ${holderName} is switched out with the ${eject.sourceName}!`);
      Object.assign(holder, { held_item_consumed: true, item_lost: true });
      nextLogs.push(...itemUsedUp(holder, holder.held_item_id, activeStates, engineContext));
      addPendingPivot(holder.id, holderName, holder.side, holder.owner_id, 'eject-button', { ...holder.stat_stages }, holder.substitute_hp);
    }
    break;
  }

  if (hitForSelfDestruct && faintsIfHit && actor.current_hp > 0) {
    actor.current_hp = 0;
    hpUpdates[actor.id] = 0;
    nextLogs.push(`💀 ${actorLogName} fainted!`);
    addPendingFaint(actor.id, actorLogName, actor.side, actor.owner_id);
  }
  if (moveConnected) {
    const actorHpBefore = actor.current_hp;
    const afterResults = broadcastBattleEvent({ combatants: activeStates }, 'on_after_move', {
      attacker: actor,
      target: findActive(preview.targetResolutions[0]?.targetId) || actor,
      move: moveWithTriggers,
      session,
      damage_dealt: totalDamage,
      dmOverrides,
      party: combatantsAll,
      actionDetails: { moveCategory: moveData.category || 'Any', damageDealt: totalDamage, moveName, move: moveWithTriggers }
    });
    for (const r of afterResults) applyRuleUpdates(r, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
    if (actorHpBefore > 0 && actor.current_hp === 0) {
      nextLogs.push(`💀 ${actorLogName} fainted!`);
      addPendingFaint(actor.id, actorLogName, actor.side, actor.owner_id);
    }
  }

  // PS onMoveFail (sim/battle-actions.ts useMoveInner: no target was hit): High Jump Kick, Jump Kick, Axe Kick,
  // Supercell Slam (hasCrashDamage: this.damage(baseMaxhp / 2)) and Steel Beam crash when they miss, are blocked or
  // don't affect the target. Magic Guard prevents it (the damage comes from a condition, not the move).
  const crash = getMoveAction(moveName, 'crash_damage', moveData) || (getPsMove(moveData)?.hasCrashDamage ? { parameters: {} } : null);
  if (crash && !hitForSelfDestruct && (preview.targetResolutions?.length || 0) > 0 && actor.current_hp > 0 &&
      !blocksIndirectDamage(actor, { session, battleEngine: { combatants: activeStates } })) {
    const share = evaluateFormula(String(crash.parameters?.fraction || '1/2'), actor, actor, {} as any, true);
    const loss = Math.max(1, Math.floor((actor.max_hp || 0) * share));
    actor.current_hp = Math.max(0, actor.current_hp - loss);
    hpUpdates[actor.id] = actor.current_hp;
    nextLogs.push(`💥 ${actorLogName} kept going and crashed! (-${loss} HP)`);
    if (actor.current_hp === 0) {
      nextLogs.push(`💀 ${actorLogName} fainted!`);
      addPendingFaint(actor.id, actorLogName, actor.side, actor.owner_id);
    }
  }

  // PS conditions.ts lockedmove (Outrage, Thrash, Petal Dance, Raging Fury: self volatileStatus) and moves.ts rollout /
  // iceball condition: a lock_move move keeps its user using it (onLockMove). It starts once it connects (PS
  // lockedmove.onStart trueDuration = random(2, 4): the DM rolls 2-3; Rollout 5 hits), ends early when the move misses
  // or fails, and a run that reaches its last turn confuses the user (PS lockedmove.onEnd, trueDuration <= 1)
  const lockSpec = !bouncedMove && !isDancerTriggered ? getMovePassiveParams(actor, moveData, engineContext, 'lock_move')[0] : null;
  let lock = lockSpec ? lockedInto : null;
  if (lockSpec && !lock && moveConnected && actor.current_hp > 0) {
    const min = Number(lockSpec.min_turns) || 2;
    const max = Math.max(min, Number(lockSpec.max_turns) || min);
    const total = Number(rollFor(`lockTurns_${actor.id}`, `How many turns in a row does ${actorLogName} use ${moveName.replace(/-/g, ' ')}?`, { min, max }, dmOverrides));
    lock = { type: 'Locked Move', is_volatile: true, move: moveName, uses_left: total, hits: 0, target_id: preview.targetResolutions?.[0]?.targetId };
    actor.status_conditions = [...(actor.status_conditions || []), lock];
  }
  if (lock) {
    lock.uses_left -= 1;
    if (moveConnected) lock.hits = (Number(lock.hits) || 0) + 1;
    if (!moveConnected || lock.uses_left <= 0 || actor.current_hp <= 0) {
      actor.status_conditions = actor.status_conditions.filter((s: any) => s !== lock);
      if (lock.uses_left <= 0 && [true, 'true'].includes(lockSpec.confuse_after) && actor.current_hp > 0) {
        nextLogs.push(`😵 ${actorLogName} became confused due to fatigue!`);
        const tired = runRules('on_after_move', [{ event: { id: 'on_after_move', parameters: {} }, conditions: [],
          actions: [{ id: 'apply_status', parameters: { target: 'self', status_name: 'Confused' } }] }] as any,
          { attacker: actor, target: actor, activeCombatants: activeStates, session, dmOverrides });
        applyRuleUpdates(tired, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
      }
    }
    statusUpdates[actor.id] = actor.status_conditions;
  }

  // Consume Charged status on Electric move use
  // (PS charge.condition.onAfterMove: `move.type === 'Electric' && move.id !== 'charge'`)
  if (actor.status_conditions && moveData.type?.toLowerCase() === 'electric' && toPsId(moveName) !== 'charge') {
    const originalLength = actor.status_conditions.length;
    actor.status_conditions = actor.status_conditions.filter((s: any) => s.type.toLowerCase() !== 'charged');
    if (actor.status_conditions.length < originalLength) {
      statusUpdates[actor.id] = actor.status_conditions;
      nextLogs.push(`⚡ ${actorLogName} used its charge!`);
    }
  }

  // Statuses used up by the holder's next move (StatusDurations ends_after_move: PS micleberry onSourceAccuracy, not OHKO)
  const usedUp = (actor.status_conditions || []).filter((s: any) => StatusDurations[statusId(s.type)]?.ends_after_move);
  if (usedUp.length && !getPsMove(moveData)?.ohko) {
    actor.status_conditions = actor.status_conditions.filter((s: any) => !usedUp.includes(s));
    statusUpdates[actor.id] = actor.status_conditions;
  }

  triggerEjectPacks(activeStates, combatantsAll, nextActiveIds, pendingPivots, nextLogs, engineContext, moveName);

  // Dancer check (Copy Move By Flag)
  const dancers = activeStates.filter((c: any) => {
    if (c.id === actor.id || c.current_hp <= 0) return false;
    if (checkDynamicProperty(c, engineContext, 'dancer_active') && moveHasFlag(moveData, 'dance')) return true;
    const copyActions = getPassiveActionParameters(c, engineContext, 'copy_move_by_flag');
    return copyActions.some(act => {
      const flag = (act.parameters?.move_flag || '').toLowerCase().trim();
      return !!flag && moveHasFlag(moveData, flag);
    });
  });
  if (dancers.length > 0 && !isDancerTriggered) {
    for (const dancer of dancers) {
      let dancerTargetId = dancer.id;
      const moveCategory = (moveData.category || 'status').toLowerCase();
      if (moveCategory !== 'status') {
        const opponent = activeStates.find((c: any) => c.side !== dancer.side && c.current_hp > 0);
        if (opponent) {
          dancerTargetId = opponent.id;
        }
      }
      
      const dancerTarget = activeStates.find((c: any) => c.id === dancerTargetId);
      let dancerMultiplier = 1.0;
      
      if (dancerTarget && moveCategory !== 'status') {
        const dancerMoveType = getModifiedMoveType(dancer, moveData.type || 'Normal', engineContext, moveData).toLowerCase();
        dancerMultiplier = getMoveTypeMultiplier(dancerMoveType, dancerTarget, session, engineContext);
      }
      
      const dancerPreview = {
        targetResolutions: [{
          targetId: dancerTargetId,
          targetName: dancerTarget ? (dancerTarget.name || dancerTarget.species_id) : '',
          multiplier: dancerMultiplier,
          resolutionText: ''
        }]
      };
      
      const dancerAbName = formatAbilityName(dancer.ability?.name || dancer.custom_ability?.name || dancer.ability_id || 'Dancer');
      nextLogs.push(`💃 ${dancer.name || dancer.species_id}'s ${dancerAbName} mirrored the dance move!`);
      
      executeMoveAction(
        dancer,
        moveName,
        dancerPreview,
        activeStates,
        combatantsAll,
        session,
        dmOverrides,
        redirectMap,
        nextActiveIds,
        _switchedOutClones,
        pendingFaints,
        pendingPivots,
        hpUpdates,
        statusUpdates,
        statStageUpdates,
        nextLogs,
        true // isDancerTriggered
      );
    }
  }
}
