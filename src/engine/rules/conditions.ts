// Rule conditions: evaluateCondition (one `check_*` id; unknown ids fail closed) and evaluateAllConditions.

import {
  type CombatantState,
  type EvaluationContext,
  combatantsOf,
  engineState,
  eventTargetOf,
  moveOf,
  nameOf,
  norm,
  numberOps,
  optionalNumber,
  resolveTargets,
  slug
} from './ruleBasics';
import { MoveMechanics } from '../data/MoveMechanics';
import { NATURE_MODIFIERS } from '../../utils/constants';
import {
  STAT_STAGE_KEYS,
  getStatStageValue,
  hasStatus,
  isMajorStatus,
  isVolatileStatus,
  moveHasFlag,
  normalizeStatKey,
  statusId,
  statusMatches,
  weatherMatches
} from './ruleHelpers';
import {
  checkDynamicProperty,
  getModifiedMovePriority,
  getModifiedMoveType,
  getMovePassiveParams,
  getPassiveActionParameters,
  isCombatantLevitating,
  makesContact
} from '../CombatantProperties';
import { evaluateFormula, rolledPower } from './formula';
import { getPsMove, isBerryItem, toPsId, withShowdownData } from '../psMoves';
import { hasSpeciesTag, isNfe } from '../pokedex';
import { rollFor } from '../rolls';
import { weatherIgnoredBy } from '../DamageCalculator';

/** 'Not Equal To' negates; any other (or no) operator means "is". */
const is = (op: unknown, matches: boolean) => (op === 'Not Equal To' ? !matches : matches);

/** PS move.hasSheerForce: the move has `secondaries` (self drops don't count); homebrew: is_secondary actions. */
function moveHasSecondaries(move: any): boolean {
  if (!move) return false;
  return !!(getPsMove(move)?.hasSecondary ||
    [...(move.rules || []), ...(move.triggers || [])].some((r: any) => r.actions?.some((a: any) => a.parameters?.is_secondary === true)));
}

/**
 * PS sim/battle.ts suppressingSecondaries: the move's user has Sheer Force (suppress_secondary_effects) and the move
 * has secondaries. Then useMoveInner skips the AfterMoveSecondary event (Berserk, Anger Shell...).
 */
export function suppressingSecondaries(user: any, move: any, state: any): boolean {
  return !!user && moveHasSecondaries(move) && checkDynamicProperty(user, state, 'suppress_secondary_effects');
}

/** Numeric comparison by operator name; no operator means "equal to". */
function compare(op: unknown, actual: number, expected: number): boolean {
  switch (norm(op).replace(/\s+/g, ' ')) {
    case 'less than': case '<': return actual < expected;
    case 'greater than': case '>': return actual > expected;
    case 'less than or equal to': case '<=': return actual <= expected;
    case 'greater than or equal to': case '>=': return actual >= expected;
    case 'not equal to': case '!=': return actual !== expected;
    default: return actual === expected;
  }
}

/** Gluttony-style effects move a 25% berry threshold (to 50% unless the rule says otherwise). */
export function adjustedThreshold(c: any, threshold: number, context: EvaluationContext): number {
  if (threshold !== 25 || context.isEvaluatingPassive) return threshold;
  const acts = getPassiveActionParameters(c, engineState(context), 'berry_pinch_threshold');
  if (acts.length === 0) return threshold;
  const custom = parseFloat(acts[0].parameters?.threshold);
  return !isNaN(custom) ? custom : 50;
}

/**
 * `via_status`: instead of each Pokémon, the one that gave it that status (its source_id; PS volatile.source: the
 * Commander Tatsugiri behind a 'commanded' Dondozo, read by Order Up).
 */
function viaStatus(list: CombatantState[], status: unknown, context: EvaluationContext): CombatantState[] {
  if (!status) return list;
  const pool: any[] = [...combatantsOf(context), ...((context as any).party || [])];
  return list.flatMap(r => (r.status_conditions || []).filter((s: any) => statusMatches(s.type, String(status)) && s.source_id)
    .map((s: any) => pool.find(c => c.id === s.source_id)).filter(Boolean));
}

/**
 * Checks if a condition is satisfied. `user` owns the rule.
 */
export function evaluateCondition(cond: { id: string; parameters?: Record<string, any> }, user: CombatantState, context: EvaluationContext): boolean {
  const params = cond.parameters || {};
  const op = params.operator;
  const subject = () => resolveTargets(params.target || 'self', user, context)[0];
  const eventTarget = context.target || context.defender;

  switch (cond.id) {
    case 'check_type': {
      const resolved = subject();
      if (!resolved) return false;
      return is(op, (resolved.types || []).some(t => norm(t) === norm(params.type_value)));
    }

    case 'check_species': {
      const list = viaStatus(resolveTargets(params.target || 'self', user, context), params.via_status, context);
      if (list.length === 0) return false;
      // include_forms: the species or any of its forms (PS baseSpecies: 'marowak-alola', 'dialga-origin')
      const want = norm(params.species_id);
      const forms = params.include_forms === true || norm(params.include_forms) === 'true';
      // another Pokémon counts only while it hasn't fainted (PS ally.fainted: Commander)
      // PokéAPI instances store the National Dex number as species_id ('746'); their species name is `name`
      const speciesOf = (r: any) => norm(/^\d+$/.test(String(r.species_id ?? '').trim()) ? r.name : r.species_id);
      return is(op, list.some(r => (r.id === user.id || r.current_hp > 0) && (speciesOf(r) === want || (forms && speciesOf(r).startsWith(want + '-')))));
    }

    case 'check_nature_lowers': {
      // PS figyberry.onEat: `if (pokemon.getNature().minus === 'atk')`
      const resolved = subject();
      if (!resolved) return false;
      const key = Object.keys(NATURE_MODIFIERS).find(k => norm(k) === norm(resolved.nature || 'hardy'));
      return is(op, !!key && norm(NATURE_MODIFIERS[key].down) === norm(params.stat));
    }

    case 'check_form': {
      const list = viaStatus(resolveTargets(params.target || 'self', user, context), params.via_status, context);
      if (list.length === 0 || !params.form_suffix) return false;
      // PokéAPI instances keep the Dex number as species_id; the form is in the species name ('tatsugiri-droopy')
      const speciesOf = (r: any) => norm(/^\d+$/.test(String(r.species_id ?? '').trim()) ? r.name : r.species_id);
      return is(op, list.some(r => speciesOf(r).endsWith(norm(params.form_suffix))));
    }

    case 'check_move_name': {
      const move = moveOf(context) || {};
      return is(op, String(params.value ?? '').split(',').some(v => toPsId(v) === toPsId(move.name || move.id)));
    }

    case 'check_weather': {
      const raw = context.battleEngine?.weather || context.battleEngine?.field_effects?.weather ||
        context.session?.field_effects?.weather || context.field_effects?.weather || context.weather || 'clear';
      // PS pokemon.effectiveWeather / field.isWeather: no weather while Cloud Nine / Air Lock is out (suppressingWeather)
      const suppressed = combatantsOf(context).some((c: any) => c?.current_hp > 0 && checkDynamicProperty(c, engineState(context), 'suppress_weather'));
      // ... and the weather the Pokémon in question feels (PS pokemon.effectiveWeather: its Utility Umbrella hides sun
      // and rain): the rule's holder, or the move's target with target: 'target' (Thunder / Hurricane accuracy);
      // target: 'field' = the field's weather (PS field.isWeather: Protosynthesis)
      const feeler = params.target === 'field' ? undefined : resolveTargets(params.target || 'self', user, context)[0];
      const active = suppressed || (feeler && weatherIgnoredBy(feeler, String(raw), engineState(context))) ? 'clear' : raw;
      const expected = params.value || params.weather_value || 'clear';
      // 'Exactly' skips counts_as (PS field.isWeather('sunnyday') is false in Desolate Land: Protosynthesis)
      if (op === 'Exactly' || op === 'Not Exactly') return (norm(active) === norm(expected)) === (op === 'Exactly');
      return is(op, weatherMatches(active, expected));
    }

    case 'check_terrain': {
      // The live session stores the terrain in session.field_effects.terrain; mock engines in tests carry it on battleEngine.
      // Older rules saved 'Grassy Terrain'; the engine name is 'Grassy'.
      const active = context.session?.field_effects?.terrain || context.battleEngine?.terrain || context.terrain || 'none';
      const bare = (s: string) => norm(s).replace(/ terrain$/, '');
      return is(op, bare(active) === bare(params.value || params.terrain_value || 'none'));
    }

    case 'check_attacker_is_ally':
      if (!context.attacker) return false;
      return is(op, context.attacker.side === user.side && context.attacker.id !== user.id);

    case 'check_target_is_ally':
      if (!eventTarget) return false;
      return is(op, eventTarget.side === user.side && eventTarget.id !== user.id);

    case 'check_target_is_self':
      if (!eventTarget) return false;
      return is(op, eventTarget.id === user.id);

    case 'check_damaged_by_target':
      // PS avalanche.basePowerCallback: pokemon.attackedBy.some(p => p.source === target && p.damage > 0 && p.thisTurn)
      if (!eventTarget) return false;
      return is(op, (user.damaged_by_this_turn || []).includes(eventTarget.id));

    case 'check_target_relationship': {
      if (!eventTarget) return false;
      const rel = params.value;
      const sameSide = eventTarget.side === user.side;
      const self = eventTarget.id === user.id;
      const matches = rel === 'Self' ? self : rel === 'Ally' ? sameSide && !self : rel === 'Self or Ally' ? sameSide : false;
      return is(op, matches);
    }

    case 'check_attacker_is_enemy':
      if (!context.attacker) return false;
      return is(op, context.attacker.side !== user.side);

    case 'check_move_priority': {
      const priority = getModifiedMovePriority(context.attacker, moveOf(context) || {}, context.battleEngine);
      return compare(op, priority, params.value ?? 0);
    }

    case 'check_damage_category': {
      const isIndirect = context.isHazard === true ||
        norm(context.move?.category) === 'status' ||
        norm(context.actionDetails?.damageType) === 'indirect' ||
        norm(context.damageType) === 'indirect' ||
        (!context.move && !context.actionDetails?.move);
      const expected = norm(params.value || params.category || 'attack move').replace(/[\s_()&-]+/g, '');
      let matches = false;
      if (['direct', 'attack', 'attackmove'].includes(expected)) matches = !isIndirect;
      else if (['indirect', 'nonattack', 'nonattackindirect', 'passive'].includes(expected)) matches = isIndirect;
      return is(op, matches);
    }

    case 'check_damage_will_ko': {
      const damage = context.calculated_damage ?? context.damage ?? context.damage_taken ?? context.damage_dealt ??
        context.actionDetails?.damage ?? context.actionDetails?.damageTaken ?? 0;
      const victim = eventTarget || user;
      return damage >= (victim.current_hp ?? victim.hp);
    }

    case 'check_move_effectiveness': {
      const mult = context.typeMultiplier ?? context.actionDetails?.typeMultiplier ?? 1.0;
      return compare(op, mult, params.value ?? 1.0);
    }

    case 'check_status': {
      const resolved = subject();
      if (!resolved) return false;
      const conditions = resolved.status_conditions || [];
      // A major status (PS pokemon.status); a homebrew status counts unless flagged or known volatile
      const hasMajor = conditions.some(c => isMajorStatus(c.type) || (!c.is_volatile && !isVolatileStatus(c.type)));
      const expected = norm(params.status_value);
      if (op === 'Any Status') return hasMajor;
      if (op === 'No Status') return !hasMajor;
      // Comatose counts as asleep (PS snore / dreameater / hex: `status === 'slp' || hasAbility('comatose')`)
      const comatose = statusMatches(expected, 'sleep') &&
        checkDynamicProperty(resolved, engineState(context), 'comatose_status_treatment');
      if (op === 'Specific Status') return comatose || hasStatus(resolved, expected);
      if (op === 'Not Equal To') {
        if (expected === 'no status' || expected === 'no_status') return hasMajor;
        return !comatose && !hasStatus(resolved, expected);
      }
      return false;
    }

    case 'check_hp_percent': {
      const resolved = subject();
      if (!resolved || !resolved.max_hp) return false;
      const pct = (resolved.current_hp / resolved.max_hp) * 100;
      const threshold = adjustedThreshold(resolved, params.threshold ?? params.value ?? 100, context);
      return compare(op, pct, threshold);
    }

    case 'check_stat_stage': {
      const resolved = subject();
      if (!resolved) return false;
      const stage = params.stage || 0;
      if (norm(params.stat) === 'any') {
        return STAT_STAGE_KEYS.some(k => compare(op, getStatStageValue(resolved.stat_stages, k), stage));
      }
      return compare(op, getStatStageValue(resolved.stat_stages, params.stat || 'Attack'), stage);
    }

    case 'check_held_item': {
      const resolved = subject();
      if (!resolved) return false;
      // a used-up item is gone (PS pokemon.item === '')
      const held = resolved.held_item_consumed ? null : resolved.held_item_id;
      if (op === 'Any Item') return !!held;
      if (op === 'No Item') return !held;
      if (op === 'Specific Item') return norm(held) === norm(params.item_name);
      // PS item.isBerry (Stuff Cheeks' onTry)
      const berry = !!held && isBerryItem(held);
      if (op === 'A Berry') return berry;
      if (op === 'No Berry') return !berry;
      // Used or lost its item since it came in and holds none now (PS unburden volatile + onModifySpe `!pokemon.item`)
      if (op === 'Lost Its Item') return !!resolved.item_lost && (!held || !!resolved.held_item_consumed);
      // Holds nothing and the item it last used up is a Berry (PS harvest: `!pokemon.item && lastItem.isBerry`)
      if (op === 'Used Up a Berry') return !held && isBerryItem(resolved.last_item || (resolved.held_item_consumed ? resolved.held_item_id : null));
      return false;
    }

    case 'check_move_type': {
      const move = moveOf(context);
      if (!move) return false;
      // value may list several types: 'Bug,Ghost,Dark' matches any of them
      const expected = String(params.value || '').split(',').map(norm);
      if (params.move_property === 'Category') return is(op, expected.includes(norm(move.category)));
      return is(op, expected.includes(norm(getModifiedMoveType(context.attacker, move.type || 'Normal', context, move))));
    }

    case 'check_original_move_type': {
      const move = moveOf(context);
      if (!move) return false;
      return is(op, norm(move.originalType || move.type || 'Normal') === norm(params.value));
    }

    case 'check_move_is_direct_damage': {
      const move = moveOf(context) || {};
      const id = slug(move.id || move.name);
      const isDirect = moveHasFlag(move, 'direct_damage') ||
        [...(MoveMechanics[id] || []), ...(move.custom ? move.triggers || [] : [])].some((r: any) => r.actions?.some((a: any) => a.id === 'fixed_damage_move'));
      return is(op, isDirect);
    }

    case 'check_ability': {
      const targets = resolveTargets(params.target || 'self', user, context);
      if (targets.length === 0) return false;
      // value may list several abilities: 'plus,minus' matches either (PS hasAbility(['minus', 'plus']))
      const expected = String(params.value ?? '').split(',').map(slug);
      const has = targets.some(t => t && t.current_hp > 0 && !t.ability_suppressed &&
        (expected.includes(slug(t.ability_id)) || expected.includes(slug(t.custom_ability?.id))));
      return op === 'Equal To' ? has : !has;
    }

    case 'check_move_category': {
      const move = moveOf(context);
      if (!move) return false;
      const expected = norm(params.value || params.category_value);
      if (expected === 'any') return op !== 'Not Equal To';
      return is(op, norm(move.category) === expected);
    }

    case 'check_move_action': {
      const move = moveOf(context);
      if (!move) return false;
      const rules = MoveMechanics[slug(move.name || move.id).replace(/'/g, '')] || [];
      return is(op, rules.some((r: any) => r.actions.some((a: any) => a.id === params.action_id)));
    }

    case 'check_side_condition': {
      // A side condition (Tailwind) is on the entity's side (Wind Rider: PS side.sideConditions['tailwind'])
      const resolved = subject();
      if (!resolved) return false;
      const all = context.session?.field_effects?.[`${resolved.side}SideConditions`] || {};
      const has = Object.entries(all).some(([k, v]) => norm(k) === norm(params.condition) && (v === true || Number(v) > 0));
      return op === 'Not Equal To' ? !has : has;
    }

    case 'check_hazard': {
      // The hazard on the entity's side of the field, and (with `layers`) how many layers it has (PS effectState.layers)
      const resolved = subject();
      if (!resolved) return false;
      const layers = hazardLayers(context.session, resolved.side || '', params.hazard_type);
      if (params.layers === undefined || params.layers === '') return layers > 0 || !!resolved.active_hazards?.includes(norm(params.hazard_type).replace(/ /g, '_'));
      return layers > 0 && compare(op, layers, Number(params.layers));
    }

    case 'check_stat_comparison': {
      const a = resolveTargets(params.target_a || 'self', user, context)[0];
      const b = resolveTargets(params.target_b || 'target', user, context)[0];
      if (!a || !b) return false;
      const key = normalizeStatKey(params.stat_a || 'Speed');
      const valA = a.base_stats?.[key] || 0;
      const valB = b.base_stats?.[key] || 0;
      if (op === 'Greater Than') return valA > valB;
      if (op === 'Less Than') return valA < valB;
      return valA === valB;
    }

    case 'check_grounded': {
      const resolved = subject();
      if (!resolved) return false;
      return !isCombatantLevitating(resolved, engineState(context));
    }

    case 'check_turns_on_field': {
      const resolved = subject();
      if (!resolved) return false;
      return compare(op, resolved.turns_on_field || 0, params.turns ?? 0);
    }

    case 'check_dynamic_property': {
      const targets = resolveTargets(params.target || 'self', user, context);
      if (targets.length === 0) return false;
      const has = targets.some(t => checkDynamicProperty(t, engineState(context), params.property_name, params.expected_params));
      return op === 'Equal To' ? has : !has;
    }

    case 'check_same_species': {
      // Love Ball (gen 7+): the thrower's Pokémon is the same species. PokéAPI instances store the Dex number as
      // species_id; their species name is `name`.
      const other = resolveTargets(params.target || 'target', user, context)[0];
      const speciesOf = (r: any) => norm(/^\d+$/.test(String(r?.species_id ?? '').trim()) ? r?.name : r?.species_id);
      if (!other || other.id === user.id) return false;
      return is(op, speciesOf(user) !== '' && speciesOf(user) === speciesOf(other));
    }

    case 'check_catch_situation': {
      // A Poké Ball's situation the app doesn't track (underwater, fishing, night, caught before): the DM ticks it in
      // the catch assistant (context.catchSituations)
      const ticked: string[] = (context as any).catchSituations || [];
      return is(op, ticked.some(s => norm(s) === norm(params.situation)));
    }

    case 'check_same_gender': {
      // PS rivalry.onBasePower: `if (attacker.gender && defender.gender)`: same, or opposite; never with a genderless one
      const other = eventTargetOf(context);
      const g = (c: any) => { const x = String(c?.gender || '').charAt(0).toUpperCase(); return x === 'M' || x === 'F' ? x : ''; };
      if (!other || other.id === user.id || !g(user) || !g(other)) return false;
      return is(op, g(user) === g(other));
    }

    case 'check_status_value': {
      // PS stockpile.onTry: `source.volatiles['stockpile'].layers >= 3`
      const resolved = subject();
      if (!resolved) return false;
      const entry = (resolved.status_conditions || []).find((sc: any) => statusId(sc.type) === statusId(params.status_value));
      return compare(op, Number(entry?.[params.field || 'layers']) || 0, Number(params.value) || 0);
    }

    case 'check_combatant_field': {
      const resolved = subject();
      if (!resolved) return false;
      const val = resolved[params.field];
      if (op === 'True') return val === true;
      if (op === 'False') return val === false || val == null;
      if (op === 'Null') return val == null;
      if (op === 'Not Null') return val != null;
      // Numbers compare as numbers (Schooling: level >= 20)
      if (numberOps.includes(op) && op !== 'Equal To') return compare(op, Number(val), Number(params.value));
      return is(op, norm(val || '') === norm(params.value || ''));
    }

    // PS data/items.ts occaberry.onSourceModifyDamage `hitSub`: the defender has a Substitute up and the move doesn't go
    // around it (bypasssub flag; the attacker's Infiltrator)
    // PS leppaberry.onUpdate: `pokemon.moveSlots.some(move => move.pp === 0)`
    case 'check_move_out_of_pp': {
      const resolved = subject();
      const empty = Object.values<any>(resolved?.moves_details || {}).some(m => m && Number(m.pp) === 0);
      return op === 'False' ? !empty : empty;
    }

    case 'check_hits_substitute': {
      const def = context.defender || context.target || user;
      const att = context.attacker && context.attacker.id !== def?.id ? context.attacker : null;
      const hits = !!att && Number(def?.substitute_hp) > 0 && !moveHasFlag(moveOf(context) || {}, 'bypasssub') &&
        !checkDynamicProperty(att, engineState(context), 'infiltrates');
      return op === 'False' ? !hits : hits;
    }

    case 'check_move_flag': {
      // PS flags only, no category fallback. On a hit, contact is sim/battle.ts checkMoveMakesContact: the mover's
      // Long Reach / Protective Pads (prevents_contact) mean no contact for Static, Flame Body, Rough Skin...
      const flag = norm(params.flag_value);
      // the mover: the rule owner on its own hit, the event's target when the owner's protection stopped it
      const mover = context.eventId === 'on_attack_hit' ? context.attacker : context.eventId === 'on_protect_hit' ? context.target : null;
      if (flag === 'contact' && mover) {
        return is(op, makesContact(moveOf(context), mover, engineState(context)));
      }
      return is(op, moveHasFlag(moveOf(context) || {}, flag));
    }

    case 'check_move_bp': {
      // PS technician.onBasePower compares the base power the move is used with. A variable-power move whose power
      // isn't fixed (Low Kick, Gyro Ball, Flail: PokeAPI power null) has no number to compare, so it never passes.
      const move = moveOf(context) || {};
      const bp = Number(move.base_power ?? move.power ?? 0);
      if (!bp) return false;
      return compare(op, bp, params.value || 0);
    }

    case 'check_move_secondary': {
      // PS data/abilities.ts sheerforce: a move with `secondaries` (self drops don't count); homebrew: is_secondary actions
      return is(op, moveHasSecondaries(moveOf(context)));
    }

    case 'check_rolled_power': {
      // The power the table rolled for this move (roll_power): Present's 'heal'
      const move = moveOf(context);
      const spec = move ? getMovePassiveParams(user, move, engineState(context), 'roll_power')[0] : null;
      return !!spec && is(op, norm(rolledPower(spec, user, eventTarget, move, context.dmOverrides)) === norm(params.value));
    }

    case 'check_moves_used': {
      // PS lastresort.onTry: it knows at least one other move and has used (moveSlot.used) every other one since entry
      const list = resolveTargets(params.target || 'self', user, context);
      const current = toPsId(moveOf(context)?.name);
      return is(op, list.some((c: any) => {
        const others = Object.keys(c?.moves_details || {}).filter(k => toPsId(k) !== current);
        return others.length > 0 && others.every(k => (c.moves_used || []).includes(k));
      }));
    }

    case 'check_will_move': {
      // PS queue.willMove: the Pokémon still has an action queued this turn (resolveTurn's pending_action)
      const list = resolveTargets(params.target || 'target', user, context);
      return is(op, list.some((c: any) => !!c?.pending_action && c.current_hp > 0));
    }

    case 'check_pending_move': {
      // PS queue.willMove(target) + action.move: the Pokémon still has a move queued this turn (resolveTurn's
      // pending_move); category Attacking = not a status move (Me First counts: Sucker Punch, Thunderclap);
      // min_priority = its priority must be above this (Upper Hand: 0.1)
      const list = resolveTargets(params.target || 'target', user, context);
      return is(op, list.some((c: any) => {
        if (!c?.pending_action || !c.pending_move || c.current_hp <= 0) return false;
        const mv = withShowdownData({ name: c.pending_move, ...(c.moves_details?.[c.pending_move] || {}) });
        if (params.category === 'Attacking' && String(mv.category || '').toLowerCase() === 'status' && toPsId(mv.name) !== 'mefirst') return false;
        const min = optionalNumber(params.min_priority);
        return min === undefined || getModifiedMovePriority(c, mv, engineState(context)) > min;
      }));
    }

    case 'check_nfe': {
      const list = resolveTargets(params.target || 'self', user, context);
      return list.length > 0 && is(op, list.some(isNfe));
    }

    case 'check_species_tag': {
      const list = resolveTargets(params.target || 'self', user, context);
      return list.length > 0 && is(op, list.some(c => hasSpeciesTag(c, String(params.tag || ''))));
    }

    case 'check_room': {
      // session.field_effects.room (PS pseudoWeather trickroom / magicroom / wonderroom); Room Service
      return is(op, norm(context.session?.field_effects?.room || context.battleEngine?.room) === norm(params.value));
    }

    case 'check_turn_move': {
      // The moves used before this one this turn (session.field_effects.moves_this_turn, up to the user's
      // turn_move_index): PS battle.lastSuccessfulMoveThisTurn (fusionbolt / fusionflare onBasePower) or any earlier use
      // (round: sourceEffect 'round' once an earlier Round called it forward)
      const list: any[] = context.session?.field_effects?.moves_this_turn || [];
      const before = list.slice(0, context.attacker?.turn_move_index ?? list.length);
      const wanted = String(params.move || '').split(',').map(m => toPsId(m.trim())).filter(Boolean);
      const found = norm(params.which) === 'any earlier'
        ? before.some(e => wanted.includes(e.move))
        : wanted.includes([...before].reverse().find(e => e.success)?.move);
      return is(op, found);
    }

    case 'check_is_last': {
      // No other active Pokémon still has to move this turn (PS analytic: queue.willMove for every other active)
      const others = resolveTargets('all_others', user, context);
      return is(op, !others.some((c: any) => !!c?.pending_action && c.current_hp > 0));
    }

    case 'check_type_effectiveness': {
      const mult = context.typeMultiplier ?? context.actionDetails?.typeMultiplier ?? 1.0;
      if (op === 'Super Effective') return mult > 1.0;
      if (op === 'Not Very Effective') return mult < 1.0 && mult > 0;
      if (op === 'Immune') return mult === 0;
      return mult === 1.0;
    }

    case 'check_is_attacker':
      return is(op, context.attacker ? user.id === context.attacker.id : false);

    case 'check_is_target':
    case 'check_is_defender':
      return is(op, eventTarget ? user.id === eventTarget.id : false);

    case 'check_critical':
      return is(op, context.actionDetails?.isCritical === true || context.isCritical === true);

    case 'check_move_target': {
      // The move's range (its target field, PokéAPI names, else PS move.target): Spread = every foe / everyone around
      // (PS allAdjacent, allAdjacentFoes: Wide Guard), Self, Field (a side or the whole field), Single = anything else
      const move = moveOf(context) || {};
      const t = String(move.target || getPsMove(move)?.target || '');
      const kind = ['all-opponents', 'all-other-pokemon', 'allAdjacent', 'allAdjacentFoes'].includes(t) ? 'spread'
        : ['user', 'self'].includes(t) ? 'self'
        : ['users-field', 'opponents-field', 'entire-field', 'all', 'allySide', 'foeSide'].includes(t) ? 'field' : 'single';
      return is(op, String(params.value || 'single').split(',').some(v => norm(v) === kind));
    }

    case 'check_active_count': {
      // PS this.activePerHalf (Reflect / Light Screen / Aurora Veil: 2732/4096 in doubles): the Pokémon in battle on
      // that side, fainted ones included
      const resolved = subject();
      if (!resolved) return false;
      return compare(op, combatantsOf(context).filter((c: any) => c.side === resolved.side).length, Number(params.value ?? 2));
    }

    case 'check_chance': {
      const chance = params.chance !== undefined ? evaluateFormula(String(params.chance), user, eventTarget, context, true) : 100;
      const overrideKey = params.override_key;

      let resultVal = false;
      const cacheKey = overrideKey ? `chance_result_${overrideKey}` : null;
      if (cacheKey && context.actionDetails && context.actionDetails[cacheKey] !== undefined) {
        resultVal = context.actionDetails[cacheKey];
      } else {
        const key = overrideKey
          ? `${overrideKey}_${user.id}`
          : `chance_${context.eventId || 'event'}_${slug(params.label || 'effect')}_${user.id}`;
        const what = params.label || (overrideKey ? CHANCE_LABELS[overrideKey] : '') || `chance effect (${(context.eventId || 'event').replace(/_/g, ' ')})`;
        resultVal = rollFor(key, `${nameOf(user)}: ${what}?`, { chance }, context.dmOverrides);
        if (cacheKey && context.actionDetails) {
          context.actionDetails[cacheKey] = resultVal;
        }
      }
      return op === 'Invert' ? !resultVal : resultVal;
    }

    default:
      // Unknown ids are a data error; failing closed keeps a typo from making an effect always apply
      return false;
  }
}

/** Conditions in the same `group` are ANDed; groups are ORed. No conditions passes. */
export function evaluateAllConditions(conditions: any[] | undefined, user: CombatantState, context: EvaluationContext): boolean {
  if (!conditions || conditions.length === 0) return true;
  const groups: Record<number, any[]> = {};
  for (const cond of conditions) (groups[cond.group || 0] ||= []).push(cond);
  return Object.values(groups).some(group => group.every(cond => evaluateCondition(cond, user, context)));
}

/** Names for the built-in status rolls (StatusMechanics override keys). */
const CHANCE_LABELS: Record<string, string> = {
  harvest: 'its Harvest restores its berry',
  healer: 'its Healer cures an ally',
  willThaw: 'thaws out',
  shedSkin: 'Shed Skin cures its status',
  isImmobilizedByLove: 'is immobilized by love',
  isFullyParalyzed: 'is fully paralyzed',
  willHurtSelfInConfusion: 'hurts itself in confusion'
};

/** Layers of a hazard on a side (session.field_effects.<side>Hazards; `true` from the setup screen = 1 layer). */
export function hazardLayers(session: any, side: string, hazard: unknown): number {
  const hazards = session?.field_effects?.[`${side}Hazards`] || {};
  const key = Object.keys(hazards).find(k => norm(k) === norm(hazard));
  const v = key ? hazards[key] : undefined;
  return v === true ? 1 : Number(v) || 0;
}
