import { getPassiveStatModifiers, getDamageModifiers, checkDynamicProperty, getDynamicStabMultiplier, getModifiedMoveType, getMovePassiveParams } from './CombatantProperties';
import { NATURE_MODIFIERS } from '../utils/constants';
import { evaluateAllConditions, evaluateFormula, rolledPower } from './rules/RuleEvaluator';
import { WeatherMechanics, TerrainMechanics, RoomMechanics, sideConditionRules } from './data/fields';
import { MoveMechanics } from './data/MoveMechanics';
import { getTypeMultiplier } from './TypeDictionary';
import { evaluateMathExpression } from '../utils/formulaEvaluator';
import FormulaConstants from './data/FormulaConstants.json';
import { rollFor } from './rolls';
import { getPsMove } from './psMoves';
import { StatusMechanics } from './data/statuses';
import { weatherMatches, weatherRuleChain } from './rules/ruleHelpers';
import { getPassiveActionParameters } from './CombatantProperties';
import type { DamageStep } from './CombatantProperties';

/** Same-type attack bonus (PS getDamage: modify(baseDamage, 1.5) unless an ability changes it). */
const STAB = 1.5;

interface AttackingStatsData {
  level: number;
  types?: string[];
  base_stats: Record<string, number>;
  stat_stages?: Record<string, number>;
  nature?: string;
  [key: string]: any;
}

interface DefendingStatsData {
  level: number;
  types?: string[];
  base_stats: Record<string, number>;
  stat_stages?: Record<string, number>;
  nature?: string;
  [key: string]: any;
}

interface MoveDataForDamage {
  category: string;
  type: string;
  base_power?: number;
  power?: number;
  [key: string]: any;
}

/** A move's mechanics rules: a homebrew move's own (custom), then the MoveMechanics entry by name. */
const mechanicRules = (move: any): any[] => [
  ...(move?.custom ? move.triggers || [] : []),
  ...(MoveMechanics[String(move?.id || move?.name || '').toLowerCase().trim().replace(/[\s_]+/g, '-')] || [])
];

/** Moves whose damage ignores the damage formula (Seismic Toss, Psywave, OHKO moves): no damage roll or crit. */
export function isFixedDamageMove(move: { id?: string; name?: string; custom?: boolean; triggers?: any[] }): boolean {
  const rules = mechanicRules(move);
  return rules.some(r => r.actions.some(a => a.id === 'fixed_damage_move' || a.id === 'ohko_move'));
}

/**
 * Damage of one hit, following PS sim/battle-actions.ts getDamage + modifyDamage step by step:
 * base power (BasePower event: terrain, Technician, Charcoal, auras...) -> attack and defense (Modify* events:
 * Huge Power, Blaze, Thick Fat...) -> int(int(int(2L/5+2) * BP * A) / D) / 50) + 2 -> weather -> crit (x1.5)
 * -> damage roll -> STAB -> type effectiveness -> burn -> final modifiers (ModifyDamage: Life Orb, Filter...)
 * -> at least 1. Each step chains its modifiers (chainModify) and applies them once (modify), as PS runEvent does;
 * getDamageModifiers decides whose rules count for this hit. The preview, the resolver and the intercept modal
 * all use this one function.
 * The preview, the resolver and the intercept modal all use this one function.
 *
 * @param typeMultiplier - type effectiveness (0 = immune)
 * @param otherMultipliers - an extra final modifier from the caller (default 1)
 * @param weather - the field weather, when `state` doesn't carry it
 * @param isCritical - a critical hit: ignores the attacker's drops and the target's boosts, then x1.5
 * @param state - { session, battleEngine: { weather, terrain, combatants } }: field effects and auras
 * @param random - the damage roll as a fraction, 0.85-1 (the DM's roll / 100)
 */
export function calculateBaseRawDamage(
  attacker: AttackingStatsData | null | undefined, 
  defender: DefendingStatsData | null | undefined, 
  move: MoveDataForDamage | null | undefined, 
  typeMultiplier: number = 1, 
  otherMultipliers: number = 1,
  weather?: string,
  isCritical: boolean = false,
  state?: any,
  random: number = 1
): number {
  // 1. Validate required data
  if (!attacker || !defender || !move) return 0;


  // Type immunities still apply to fixed-damage moves (e.g. Seismic Toss doesn't hit Ghost-types)
  if (typeMultiplier === 0) return 0;

  // Fixed damage overrides via MoveMechanics actions (a homebrew move's own rules first)
  const rules = mechanicRules(move);
  const ohkoAction = rules.find(r => r.actions.some(a => a.id === 'ohko_move'))
    ?.actions.find(a => a.id === 'ohko_move');

  const fixedDamageAction = rules.find(r => r.actions.some(a => a.id === 'fixed_damage_move'))
    ?.actions.find(a => a.id === 'fixed_damage_move');

  if (ohkoAction) {
    return defender.current_hp !== undefined ? defender.current_hp : (defender.max_hp || 100);
  }

  if (fixedDamageAction) {
    const p = fixedDamageAction.parameters;
    if (p.damage_type === 'flat') {
      return p.value ?? 40;
    }
    // PS counter / mirrorcoat damageCallback: 2x the last physical / special hit a foe dealt the user this turn
    // (fails without one); metalburst: 1.5x the last hit of either category
    if (p.damage_type === 'returned_hit') {
      const hit = (attacker as any).hit_this_turn;
      if (!hit || (p.category && p.category !== 'any' && hit.category !== p.category)) return 0;
      return Math.max(1, Math.floor(hit.damage * Number(p.multiplier ?? 2)));
    }
    if (p.damage_type === 'level_scaled') {
      return attacker.level || 50;
    }
    if (p.damage_type === 'half_target_hp') {
      const defenderHP = defender.current_hp !== undefined ? defender.current_hp : (defender.max_hp || 100);
      return Math.max(1, Math.floor(defenderHP / 2));
    }
    if (p.damage_type === 'match_hp') {
      const attackerHP = attacker.current_hp !== undefined ? attacker.current_hp : (attacker.max_hp || 100);
      const defenderHP = defender.current_hp !== undefined ? defender.current_hp : (defender.max_hp || 100);
      return Math.max(0, defenderHP - attackerHP);
    }
    if (p.damage_type === 'psywave') {
      const percent: number = rollFor(`psywave_${attacker.id}_on_${defender.id}`, `Psywave power for ${attacker.name || attacker.species_id || 'the user'}, as % of its level`, { min: 50, max: 150, assume: 100 });
      return Math.max(1, Math.floor(((attacker.level || 50) * percent) / 100));
    }
    if (p.damage_type === 'user_hp') {
      return attacker.current_hp !== undefined ? attacker.current_hp : (attacker.max_hp || 100);
    }
  }
  
  let isCrit = isCritical;
  const combatContext = { 
    session: state?.session,
    battleEngine: state?.battleEngine || state || {}, 
    attacker, 
    target: defender, 
    defender, 
    move 
  };

  if (checkDynamicProperty(attacker, state, 'always_critical', undefined, combatContext)) {
    isCrit = true;
  }
  if (isCrit && checkDynamicProperty(defender, state, 'critical_immunity')) {
    isCrit = false;
  }
  
  // Support both custom homebrew moves (base_power) and official database moves (power)
  let power = move.base_power !== undefined ? move.base_power : move.power;
  // PS basePowerCallback: a move_override whose conditions hold sets the power; it may be a formula on the move's own
  // power and the two Pokémon ([move.base_power] * 2: Stomping Tantrum, Assurance)
  const moveState = { ...(state?.battleEngine ? state : { battleEngine: state || {} }), target: defender, defender };
  // A power the table rolls (PS present.onModifyMove): 'heal' = 0, no damage
  const rolled = getMovePassiveParams(attacker, move, moveState, 'roll_power')[0];
  if (rolled) {
    const pick = rolledPower(rolled, attacker, defender, move);
    power = pick === 'heal' ? 0 : Number(pick) || power;
    move = { ...move, power, base_power: power };
  }
  const powerOverride = getMovePassiveParams(attacker, move, moveState, 'move_override').find(p => p.base_power !== undefined && p.base_power !== '')?.base_power;
  const overridden = powerOverride === undefined ? 0 : evaluateFormula(String(powerOverride), attacker as any, defender as any, { move: { ...move, base_power: power }, session: state?.session } as any);
  const dataPower = Number(power) || 0;
  // The override is the power the modifiers see too (PS basePowerCallback runs before onBasePower: Technician); an
  // explicit '0' means no damage at all (PS pollenpuff.onTryHit basePower = 0 on an ally: getDamage returns undefined)
  if (overridden > 0 || String(powerOverride ?? '').trim() === '0') { power = overridden; move = { ...move, power, base_power: power }; }
  // PS terablast / terastarstorm onModifyMove: physical when the user's Attack beats its Sp. Atk (getStat(stat, false,
  // true): stages in, no modifiers): a passive category_by_stat on the move whose conditions hold
  const byStat = getMovePassiveParams(attacker, move, moveState, 'category_by_stat');
  if (byStat.length > 0) {
    const raw = (c: any, stat: string) => getEffectiveStat(c, stat, combatContext, false, false, false, false);
    let physical = raw(attacker, 'attack') > raw(attacker, 'special-attack');
    // PS shellsidearm.onModifyMove (mode 'Damage'): the category whose damage formula on this target is higher; a tie is
    // randomChance(1, 2) -> the table rolls
    if (String(byStat[0].mode || '').toLowerCase() === 'damage' && defender) {
      const lv = tr(2 * (attacker.level || 50) / 5 + 2), bp = Number(power) || 0;
      const phys = tr(tr(tr(lv * bp * raw(attacker, 'attack')) / Math.max(1, raw(defender, 'defense'))) / 50);
      const spec = tr(tr(tr(lv * bp * raw(attacker, 'special-attack')) / Math.max(1, raw(defender, 'special-defense'))) / 50);
      physical = phys > spec || (phys === spec && rollFor(`physicalTie_${(attacker as any).id}_on_${(defender as any).id}`, `${(attacker as any).name || 'The user'}'s ${move.name || 'move'}: physical this time? (a tie)`, { chance: 50 }));
    }
    move = { ...move, category: physical ? 'physical' : 'special' };
  }
  if (!power || power === 0) return 0; // Status moves or missing power

  const attackerHasUnaware = checkDynamicProperty(attacker, state, 'ignore_stat_stages', { target: 'opponent' }, combatContext);
  const defenderHasUnaware = checkDynamicProperty(defender, state, 'ignore_stat_stages', { target: 'opponent' }, combatContext);

  const ignoreAttackerStages = defenderHasUnaware;
  const ignoreDefenderStages = attackerHasUnaware;
  
  // 2. Determine attacking and defending stats based on move category
  const overrideDefendingStatAction = rules.find(r => r.actions.some(a => a.id === 'override_defending_stat'))?.actions.find(a => a.id === 'override_defending_stat');
  const customDefenseStat = overrideDefendingStatAction?.parameters?.stat;

  // Modify(Sp)Atk / Modify(Sp)Def multipliers from damage rules (Blaze, Thick Fat, Fur Coat...), chained with the
  // stat's own passives (Huge Power, Choice Band) in getEffectiveStat
  const stepMods = (step: DamageStep) => getDamageModifiers(attacker, defender, move, state, step, typeMultiplier, isCrit);
  // PS bodypress overrideOffensiveStat 'def': the user's own Defense (with its stages) in place of Attack
  const customOffenseStat = rules.find(r => r.actions.some(a => a.id === 'scale_by_stat'))
    ?.actions.find(a => a.id === 'scale_by_stat')?.parameters?.stat;
  // PS foulplay overrideOffensivePokemon 'target': the target's level, nature and stages (calculateStat), then the
  // user's own ModifyAtk (its Choice Band / Huge Power and damage-step modifiers)
  const offenseFromTarget = rules.some(r => r.actions.some(a => a.id === 'use_target_offense'));
  const offense = (stat: string) => offenseFromTarget
    ? psModify(getEffectiveStat(defender, stat, combatContext, isCrit, false, ignoreAttackerStages, false),
      chainModifiers([...getPassiveStatModifiers(attacker, combatContext, stat), ...stepMods('attack')]))
    : getEffectiveStat(attacker, stat, combatContext, isCrit, false, ignoreAttackerStages, true, stepMods('attack'));
  // PS darkestlariat / sacredsword ignoreDefensive: the target's defense stages count as 0
  const ignoreDefenseStages = ignoreDefenderStages || rules.some(r => r.actions.some(a => a.id === 'ignore_defense_stages'));
  let attackStat: number, defenseStat: number;
  if (move.category === 'physical') {
    attackStat = offense(customOffenseStat || 'attack');
    defenseStat = getEffectiveStat(defender, customDefenseStat || 'defense', combatContext, isCrit, true, ignoreDefenseStages, true, stepMods('defense'));
  } else if (move.category === 'special') {
    attackStat = offense(customOffenseStat || 'special-attack');
    defenseStat = getEffectiveStat(defender, customDefenseStat || 'special-defense', combatContext, isCrit, true, ignoreDefenseStages, true, stepMods('defense'));
  } else {
    // Status moves do 0 direct damage
    return 0;
  }

  // Prevent division by zero
  if (defenseStat <= 0) defenseStat = 1;

  // 3. STAB (Same Type Attack Bonus). The typeless "???" type never gets STAB.
  const attackerTypes = attacker.types ? attacker.types.map(t => t.toLowerCase()) : [];
  const modifiedMoveType = getModifiedMoveType(attacker, move.type || 'Normal', state, move);
  const isTypeless = ['none', '???', 'typeless', ''].includes(String(modifiedMoveType || '').toLowerCase());
  // A Terastallized Pokémon (Ogerpon, Terapagos: the signature transformations) keeps STAB on its pre-Tera types
  // (PS getTypes(false, true)); its Tera type matching one of them is 2x; Stellar is 2x on those, else 4915/4096
  // (Terapagos-Stellar never uses the boost up) (PS sim/battle-actions.ts modifyDamage)
  const tera = String((attacker as any).terastallized || '').toLowerCase();
  const baseTypes: string[] = ((attacker as any).tera_base_types || []).map((t: string) => String(t).toLowerCase());
  const moveTypeId = String(modifiedMoveType || '').toLowerCase();
  // PS move.forceSTAB (a Pledge combination): a passive force_stab on the move
  const isStab = !isTypeless && (attackerTypes.includes(moveTypeId) || baseTypes.includes(moveTypeId) ||
    getMovePassiveParams(attacker, move, moveState, 'force_stab').length > 0);
  let stabMultiplier = isStab
    ? getDynamicStabMultiplier(attacker, state, combatContext, STAB)
    : 1.0;
  if (tera === 'stellar' && !isTypeless) stabMultiplier = isStab ? 2 : 4915 / 4096;
  else if (tera && tera === moveTypeId && baseTypes.includes(moveTypeId)) stabMultiplier = 2;

  // 4. The damage formula in PS order and rounding (sim/battle-actions.ts getDamage + modifyDamage).
  // BasePower event (after the crit is decided): terrain onBasePower in data/moves.ts *terrain conditions, then
  // abilities and items (Technician, Aerilate, Dry Skin's onSourceBasePower, Charcoal, Fairy Aura...)
  const activeTerrain = String(state?.battleEngine?.terrain || state?.session?.field_effects?.terrain || '').toLowerCase().replace(/ terrain$/, '');
  let basePower = Math.max(1, psModify(power, chainModifiers([
    ...fieldModifiers(TerrainMechanics[activeTerrain] || [], 'multiply_base_power', attacker, combatContext),
    ...stepMods('base_power')
  ])));
  // PS getDamage: a Terastallized user's move of its Tera type (Stellar: every type, Terapagos never uses the boost up)
  // under 60 BP is raised to 60, unless the move has priority, hits several times, or its power is a callback's
  // (basePower 0 / 150: Dragon Energy, Eruption)
  const psData = getPsMove(move);
  if (tera && (tera === 'stellar' || attackerTypes.includes(moveTypeId)) && basePower < 60 && (psData?.priority ?? move.priority ?? 0) <= 0 &&
      !psData?.multihit && !((dataPower === 0 || dataPower === 150) && overridden > 0)) basePower = 60;

  // int(int(int(2 * L / 5 + 2) * BP * A) / D) / 50) + 2
  const level = attacker.level || 50;
  let damage = tr(tr(tr(tr(2 * level / 5 + 2) * basePower * attackStat) / defenseStat) / 50) + 2;

  // Spread move (PS modifyDamage: `if (move.spreadHit) baseDamage = modify(baseDamage, 0.75)`), before weather
  if (move.spreadHit) damage = psModify(damage, 0.75);
  // Parental Bond's later hit (PS modifyDamage: `else if (move.multihitType === 'parentalbond' && move.hit > 1)
  // baseDamage = modify(baseDamage, 0.25)`)
  else if (move.bondModifier) damage = psModify(damage, Number(move.bondModifier));

  // Weather (runEvent WeatherModifyDamage; data/conditions.ts raindance/sunnyday/...). counts_as weathers share the rules.
  // The defender's weather (sunnyday.onWeatherModifyDamage: `defender.effectiveWeather()`, so its Utility Umbrella)
  const activeWeather = effectiveWeather(state, weather, defender);
  damage = psModify(damage, chainModifiers(fieldModifiers(weatherRuleChain(activeWeather), 'multiply_damage', attacker, combatContext)));

  // Critical hit: not a modifier, a plain truncation
  if (isCrit) damage = tr(damage * evaluateMathExpression(FormulaConstants.CRITICAL_HIT_MULTIPLIER.formula, {}));

  // Damage roll (sim/battle.ts randomizer): int(int(damage * (85..100)) / 100)
  damage = tr(tr(damage * Math.round(random * 100)) / 100);

  if (!isTypeless) damage = psModify(damage, stabMultiplier);

  // Type effectiveness: doubled per weakness, halved (truncated) per resistance
  if (typeMultiplier > 1 && Number.isInteger(Math.log2(typeMultiplier))) {
    for (let m = typeMultiplier; m > 1; m /= 2) damage *= 2;
  } else if (typeMultiplier < 1 && Number.isInteger(Math.log2(typeMultiplier))) {
    for (let m = typeMultiplier; m < 1; m *= 2) damage = tr(damage / 2);
  } else if (typeMultiplier !== 1) {
    damage = tr(damage * typeMultiplier); // a custom type chart's non-power-of-two multiplier
  }

  // Burn (and any status's damage penalty): modify(damage, 0.5) after type effectiveness
  damage = psModify(damage, chainModifiers(statusDamageModifiers(attacker, combatContext)));

  // Final modifiers (runEvent ModifyDamage: Life Orb, Expert Belt, Filter, resist berries... and the caller's multiplier),
  // plus the target side's conditions (PS reflect / lightscreen / auroraveil onAnyModifyDamage)
  const sideMods = fieldModifiers(sideConditionRules(defender, state?.session), 'multiply_damage', defender, { ...combatContext, isCritical: isCrit });
  damage = psModify(damage, chainModifiers([otherMultipliers, ...stepMods('damage'), ...sideMods]));

  // Gen 6+: at least 1 damage after the final modifiers, then 16-bit truncation
  if (!damage) return 1;
  return damage % 65536;
}

/** PS dex.trunc for the non-negative numbers the damage formula uses. */
const tr = (n: number) => Math.floor(n);

/** PS sim/battle.ts modify: apply a multiplier in 4096ths, rounding x.5 down. */
export function psModify(value: number, multiplier: number): number {
  const modifier = tr(multiplier * 4096);
  return tr((tr(value * modifier) + 2048 - 1) / 4096);
}

/** PS sim/battle.ts chainModify, folded over several modifiers: ((M * M') + 0x800) >> 12, from 1x. */
export function chainModifiers(multipliers: number[]): number {
  let mod = 4096;
  for (const m of multipliers) {
    if (m === 1) continue;
    mod = (mod * tr(m * 4096) + 2048) >> 12;
  }
  return mod / 4096;
}

/** A rule multiplier: a number, or a fraction such as '5325/4096' (PS's exact terrain boost). */
function parseMultiplier(value: unknown): number {
  const frac = String(value ?? '').trim().match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
  return frac ? Number(frac[1]) / Number(frac[2]) : parseFloat(String(value));
}

/** Whether `holder` doesn't feel `weather` (PS sim/pokemon.ts effectiveWeather: Utility Umbrella ignores sun and rain;
 *  homebrew: ignore_weather { weathers: 'Sun,Rain' }, weathers that count as one included). */
let readingIgnoreWeather = false;
export function weatherIgnoredBy(holder: any, weather: string, state: any): boolean {
  // the holder's own passives may test the weather too (Sand Veil, Solar Power): don't recurse into them
  if (!holder || !weather || readingIgnoreWeather) return false;
  readingIgnoreWeather = true;
  try {
    return getPassiveActionParameters(holder, state, 'ignore_weather').some((p: any) =>
      String(p.parameters?.weathers || '').split(',').some(w => w.trim() !== '' && weatherMatches(weather, w.trim())));
  } finally {
    readingIgnoreWeather = false;
  }
}

/**
 * The weather on the field, or '' while a Pokémon suppresses it (Cloud Nine, Air Lock: PS field.suppressingWeather).
 * With a `holder`, the weather that Pokémon feels (PS pokemon.effectiveWeather: '' under its Utility Umbrella).
 */
export function effectiveWeather(state: any, weather?: string, holder?: any): string {
  const active = weather || state?.battleEngine?.weather || state?.session?.field_effects?.weather || '';
  const combatants = state?.battleEngine?.combatants || [];
  if (combatants.some((c: any) => c?.current_hp > 0 && checkDynamicProperty(c, state, 'suppress_weather'))) return '';
  const w = String(active).toLowerCase().trim();
  return holder && weatherIgnoredBy(holder, w, state) ? '' : w;
}

/** The status penalties on the attacker's damage (burn): `multiply_damage` on its statuses' passive rules. */
function statusDamageModifiers(attacker: any, context: any): number[] {
  const rules = (attacker.status_conditions || []).flatMap((s: any) => StatusMechanics[String(s.type || s || '').toLowerCase()] || []);
  return fieldModifiers(rules, 'multiply_damage', attacker, context);
}

/**
 * Why a weather makes a move fail before it runs (PS desolateland / primordialsea onTryMove), or null.
 * Data: a passive `block_move` action on the weather's rules (or a weather it counts as), gated by conditions.
 */
export function weatherBlocksMove(attacker: any, move: any, state: any): string | null {
  const context = { session: state?.session, battleEngine: state?.battleEngine || {}, attacker, move };
  // the weather's rules, then field / side conditions on the user's side (Gravity: PS gravity.condition.onBeforeMove)
  for (const rule of [...weatherRuleChain(effectiveWeather(state)), ...sideConditionRules(attacker, state?.session)]) {
    if (rule.event?.id !== 'passive' || !evaluateAllConditions(rule.conditions, attacker, context)) continue;
    const block = rule.actions.find((a: any) => a.id === 'block_move');
    if (block) {
      return String(block.parameters?.log_text || "❌ [attacker]'s [move] failed because of the weather!")
        .replace(/\[attacker\]/g, attacker?.name || attacker?.species_id || '')
        .replace(/\[move\]/g, String(move?.name || move?.id || 'move').replace(/-/g, ' '));
    }
  }
  return null;
}

/**
 * The log line when a side condition on the target's side stops this hit (PS wideguard / quickguard / craftyshield
 * condition.onTryHit), or null. Data: a passive `protect_side` action on SideConditionMechanics, gated by conditions.
 */
export function sideGuardBlocks(attacker: any, target: any, move: any, state: any): string | null {
  const context = { session: state?.session, battleEngine: state?.battleEngine || {}, attacker, target, defender: target, move };
  for (const rule of sideConditionRules(target, state?.session)) {
    if (rule.event?.id !== 'passive' || !evaluateAllConditions(rule.conditions, target, context)) continue;
    const guard = rule.actions.find((a: any) => a.id === 'protect_side');
    if (guard) return String(guard.parameters?.log_text || '🛡️ [name] was protected!').replace(/\[name\]/g, target?.name || target?.species_id || '');
  }
  return null;
}

/**
 * Confusion self-hit damage, as PS sim/battle-actions.ts getConfusionDamage(pokemon, 40): a 40 BP typeless physical
 * hit with the user's own Attack and Defense (stages only, no other modifiers), no crit, STAB or type, then the
 * damage roll (sim/battle.ts randomizer) and at least 1. `random` is the DM's roll / 100.
 */
export function calculateConfusionDamage(pokemon: any, state?: any, random: number = 1): number {
  const attack = getEffectiveStat(pokemon, 'attack', state, false, false, false, false);
  const defense = Math.max(1, getEffectiveStat(pokemon, 'defense', state, false, true, false, false));
  const level = pokemon.level || 50;
  const baseDamage = tr(tr(tr(tr(2 * level / 5 + 2) * 40 * attack) / defense) / 50) + 2;
  const damage = tr(tr((baseDamage % 65536) * Math.round(random * 100)) / 100);
  return Math.max(1, damage);
}

function checkWonderRoomSwap(state: any): boolean {
  if (!state) return false;
  const session = state.session || state;
  const room = (state?.battleEngine?.room || session?.field_effects?.room || session?.room || '').toLowerCase();
  if (room) {
    const rules = RoomMechanics[room] || [];
    for (const rule of rules) {
      if (rule.event?.id === 'passive') {
        const context = { session, battleEngine: state.battleEngine || state, ...state };
        if (evaluateAllConditions(rule.conditions, {} as any, context)) {
          for (const action of rule.actions) {
            if (action.id === 'swap_defenses') {
              return true;
            }
          }
        }
      }
    }
  }
  return false;
}

/**
 * Calculates the effective stat by applying level scaling, nature modifiers, stat stages (-6 to +6), status multipliers, and passive multipliers
 * @param pokemon - The Pokemon object
 * @param statName - The name of the stat (e.g., 'attack', 'defense')
 * @param state - The optional battle state for context-dependent passive multipliers
 * @param isCritical - Whether the calculation is for a critical hit
 * @param isDefense - Whether this is a defending stat
 * @param ignoreStatStages - If true, ignores the pokemon's stat stages (for Unaware)
 * @param withModifiers - false: only level, nature and stages (PS pokemon.calculateStat, no Modify* events)
 * @param extraModifiers - more Modify<Stat> multipliers for this hit (getDamageModifiers' attack/defense step)
 * @returns The staged stat, then its multipliers chained and applied once (PS getStat / runEvent Modify<Stat>)
 */
export function getEffectiveStat(
  pokemon: { 
    base_stats: Record<string, number>; 
    stat_stages?: Record<string, number>; 
    level?: number; 
    nature?: string; 
    types?: string[]; 
    [key: string]: any 
  }, 
  statName: string, 
  state?: any,
  isCritical: boolean = false,
  isDefense: boolean = false,
  ignoreStatStages: boolean = false,
  withModifiers: boolean = true,
  extraModifiers: number[] = []
): number {
  let targetStatName = statName;
  const isSwapDefenses = checkWonderRoomSwap(state);
  if (isSwapDefenses) {
    if (statName.toLowerCase() === 'defense') {
      targetStatName = 'special-defense';
    } else if (['special-defense', 'special_defense', 'sp. def', 'sp-def', 'sp.def', 'special defense'].includes(statName.toLowerCase())) {
      targetStatName = 'defense';
    }
  }

  const baseValue = pokemon.base_stats[targetStatName] || 1;
  const level = pokemon.level;
  
  let scaledBase = baseValue;
  if (level !== undefined && level !== null) {
    if (targetStatName.toLowerCase() === 'hp') {
      scaledBase = evaluateMathExpression(FormulaConstants.STAT_HP_FORMULA.formula, {
        base: baseValue,
        level: level
      });
    } else {
      const nature = pokemon.nature || 'Hardy';
      const natureInfo = NATURE_MODIFIERS[nature] || NATURE_MODIFIERS['Hardy'] || { up: 'none', down: 'none' };
      
      const normalize = (s: string) => s.toLowerCase().trim();
      const up = normalize(natureInfo.up);
      const down = normalize(natureInfo.down);
      const target = normalize(targetStatName);
      
      let natureMult = 1.0;
      if (up === target) natureMult = 1.1;
      else if (down === target) natureMult = 0.9;
      
      scaledBase = evaluateMathExpression(FormulaConstants.STAT_OTHER_FORMULA.formula, {
        base: baseValue,
        level: level,
        nature: natureMult
      });
    }
  }
  // PS guardsplit / powersplit: the stored stat set by average_stats (until it switches out)
  if (pokemon.stored_stats?.[targetStatName] !== undefined) scaledBase = Number(pokemon.stored_stats[targetStatName]);

  const getStage = (stages: Record<string, number> | undefined, key: string) => {
    if (!stages) return 0;
    const lowerKey = key.toLowerCase();
    
    for (const [k, v] of Object.entries(stages)) {
      const kl = k.toLowerCase().trim();
      if (kl === lowerKey) return v;
      if (lowerKey === 'attack' && (kl === 'atk' || kl === 'attack')) return v;
      if (lowerKey === 'defense' && (kl === 'def' || kl === 'defense')) return v;
      if (lowerKey === 'special-attack' && (kl === 'sp-atk' || kl === 'sp. atk' || kl === 'sp.atk' || kl === 'special-attack' || kl === 'special attack')) return v;
      if (lowerKey === 'special-defense' && (kl === 'sp-def' || kl === 'sp. def' || kl === 'sp.def' || kl === 'special-defense' || kl === 'special defense')) return v;
      if (lowerKey === 'speed' && (kl === 'spe' || kl === 'speed')) return v;
    }
    return 0;
  };

  let stage = ignoreStatStages ? 0 : getStage(pokemon.stat_stages, targetStatName);
  
  if (isCritical) {
    if (!isDefense && stage < 0) {
      stage = 0;
    } else if (isDefense && stage > 0) {
      stage = 0;
    }
  }

  let stageMultiplier = 1;
  const isAccEva = ['accuracy', 'evasion'].includes(targetStatName.toLowerCase());
  
  if (isAccEva) {
    if (stage > 0) {
      stageMultiplier = evaluateMathExpression(FormulaConstants.STAGE_ACC_EVA_POS.formula, { stage });
    } else if (stage < 0) {
      stageMultiplier = evaluateMathExpression(FormulaConstants.STAGE_ACC_EVA_NEG.formula, { stage });
    }
  } else {
    if (stage > 0) {
      stageMultiplier = evaluateMathExpression(FormulaConstants.STAGE_COMBAT_POS.formula, { stage });
    } else if (stage < 0) {
      stageMultiplier = evaluateMathExpression(FormulaConstants.STAGE_COMBAT_NEG.formula, { stage });
    }
  }
  const staged = Math.floor(scaledBase * stageMultiplier);
  if (!withModifiers) return staged;

  const passiveModifiers = getPassiveStatModifiers(pokemon, state, targetStatName);

  const fieldContext = { session: state?.session || state, battleEngine: state?.battleEngine || state };
  const isTargetStat = (p: any) => normalizeStatName(p?.stat || '') === normalizeStatName(targetStatName);
  const activeWeather = state?.battleEngine?.weather || state?.session?.field_effects?.weather || state?.weather || '';
  const activeTerrain = state?.battleEngine?.terrain || state?.session?.field_effects?.terrain || state?.terrain || '';
  const fieldStatModifiers = [
    ...fieldModifiers(WeatherMechanics[String(activeWeather).toLowerCase()] || [], 'multiply_stat', pokemon, fieldContext, isTargetStat),
    ...fieldModifiers(TerrainMechanics[String(activeTerrain).toLowerCase()] || [], 'multiply_stat', pokemon, fieldContext, isTargetStat),
    // Side conditions on its side (Tailwind: PS tailwind.condition.onModifySpe chainModify(2))
    ...fieldModifiers(sideConditionRules(pokemon, fieldContext.session), 'multiply_stat', pokemon, fieldContext, isTargetStat)
  ];
  return psModify(staged, chainModifiers([...passiveModifiers, ...fieldStatModifiers, ...extraModifiers]));
}

const normalizeStatName = (s: string) => {
  const val = s.toLowerCase().trim();
  if (val === 'special-attack' || val === 'special_attack' || val === 'sp. atk' || val === 'sp-atk' || val === 'sp.atk' || val === 'special attack') return 'spatk';
  if (val === 'special-defense' || val === 'special_defense' || val === 'sp. def' || val === 'sp-def' || val === 'sp.def' || val === 'special defense') return 'spdef';
  return val.replace(/[^a-z]/g, '');
};

/**
 * The `multiplier`s on these rules' passive actions with this id, for rules whose conditions hold for the
 * Pokémon (and whose parameters pass `matches`), in data order.
 */
function fieldModifiers(
  rules: any[],
  actionId: string,
  pokemon: any,
  context: any,
  matches: (params: any) => boolean = () => true
): number[] {
  const mods: number[] = [];
  for (const rule of rules) {
    if (rule.event?.id !== 'passive' || !evaluateAllConditions(rule.conditions, pokemon, context)) continue;
    for (const action of rule.actions) {
      if (action.id === actionId && action.parameters?.multiplier !== undefined && matches(action.parameters)) {
        const m = parseMultiplier(action.parameters.multiplier);
        if (!isNaN(m)) mods.push(m);
      }
    }
  }
  return mods;
}

/**
 * Damage one attack deals to one target, as the DM resolves it by hand (intercept flow):
 * applies type changes (e.g. Aerilate), type effectiveness and the critical-hit multiplier.
 */
export function calculateAttackDamage(
  attacker: AttackingStatsData,
  target: DefendingStatsData,
  move: { category: string; type: string; power: number },
  isCrit: boolean,
  state?: any,
  random: number = 1
): { damage: number; multiplier: number } {
  const moveType = getModifiedMoveType(attacker, move.type, state, move);
  const multiplier = getTypeMultiplier(moveType, target.types || []);
  const damage = calculateBaseRawDamage(
    attacker,
    target,
    { category: move.category, type: moveType, originalType: move.type, power: move.power },
    multiplier,
    1,
    undefined,
    isCrit,
    state,
    random
  );
  return { damage, multiplier };
}
