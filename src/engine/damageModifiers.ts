// Passive stat, STAB and damage modifiers from rules (abilities, items, perks, statuses, the field), and type
// effectiveness with ignore-immunity effects.

import { MoveMechanics } from './data/MoveMechanics';
import { berryScaledParams, checkDynamicProperty, doesAttackerBypassAbilities, getHolderPassives, getMovePassiveParams, getPassiveActionParameters, heldItemRules, isAbilityBypassedFor, isAbilitySuppressed, isBreakableAbility, lettersOnly, perkRules, sideHolderParams } from './CombatantProperties';
import { effectiveWeather, getEffectiveStat, parseMultiplier } from './DamageCalculator';
import { evaluateAllConditions } from './rules/conditions';
import { evaluateFormula } from './rules/formula';
import { getAbilityTriggers, getItemTriggers, statusTriggers } from './rules/triggers';
import { getTypeMultiplier } from './TypeDictionary';
import { moveSlug, statusRules, weatherMatches, weatherRuleChain } from './rules/ruleHelpers';
import { toPsId } from './psMoves';

function isWonderRoomActive(state: any): boolean {
  if (!state) return false;
  const session = state.session || state;
  const room = toPsId(state?.battleEngine?.room || session?.field_effects?.room || session?.room);
  return room.includes('wonderroom');
}

/**
 * Extracts a dynamic stat multiplier (e.g., Huge Power) from 'multiply_stat' actions on passive triggers.
 */
export function getPassiveStatMultiplier(combatant: any, state: any, statName: string): number {
  return getPassiveStatModifiers(combatant, state, statName).reduce((a, b) => a * b, 1);
}

const normalizeStatName = (s: string) => {
  const val = String(s || '').toLowerCase().replace(/[^a-z]/g, '');
  if (val === 'specialattack' || val === 'spatk') return 'spatk';
  if (val === 'specialdefense' || val === 'spdef') return 'spdef';
  return val;
};

/**
 * PS sim/pokemon.ts getBestStat(false, true): the highest of Atk, Def, SpA, SpD, Spe with stat stages but without
 * Modify<Stat> effects; a tie keeps the first in that order. (PS fixes it when the boost starts; we read it live.)
 */
function bestStatOf(combatant: any, state: any): string {
  let best = 'attack';
  let bestValue = 0;
  for (const stat of ['attack', 'defense', 'special-attack', 'special-defense', 'speed']) {
    const value = getEffectiveStat(combatant, stat, state, false, false, false, false);
    if (value > bestValue) { best = stat; bestValue = value; }
  }
  return normalizeStatName(best);
}

/**
 * The Modify<Stat> multipliers on a combatant's stat (PS runEvent ModifyAtk/ModifyDef/...: chained, then one
 * modify): its own multiply_stat passives (ability unless suppressed or, on the defending side, bypassed by Mold
 * Breaker; item; statuses), other Pokémon's stat auras (Ruin abilities) and Flower Gift.
 */
export function getPassiveStatModifiers(combatant: any, state: any, statName: string): number[] {
  if (!combatant) return [];
  const mods: number[] = [];

  const allTriggers = [
    ...(isAbilitySuppressed(combatant, state) || isAbilityBypassedFor(combatant, state) ? [] : getAbilityTriggers(combatant)),
    ...heldItemRules(combatant, state),
    ...statusTriggers(combatant)
  ];

  for (const rule of allTriggers) {
    if (rule.event?.id === 'passive') {
      const context = state ? { battleEngine: state.battleEngine || state, ...state } : { battleEngine: {} };
      if (evaluateAllConditions(rule.conditions, combatant, context)) {
        for (const action of rule.actions || []) {
          // RuleDictionary stat names are 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'
          // Internal stat names are 'attack', 'defense', 'special-attack', 'special-defense', 'speed'
          if (action.id === 'multiply_stat') {
            const normalize = (s: string) => {
              const val = s.toLowerCase().trim();
              if (val === 'special-attack' || val === 'special_attack' || val === 'sp. atk' || val === 'sp-atk' || val === 'sp.atk' || val === 'special attack') {
                return 'spatk';
              }
              if (val === 'special-defense' || val === 'special_defense' || val === 'sp. def' || val === 'sp-def' || val === 'sp.def' || val === 'special defense') {
                return 'spdef';
              }
              return val.replace(/[^a-z]/g, '');
            };

            const t1 = normalize(action.parameters?.stat || '');
            const t2 = normalize(statName);

            if (t1 === t2 && action.parameters?.multiplier !== undefined) {
              const multVal = evaluateFormula(String(action.parameters.multiplier), combatant, undefined, context, true);
              mods.push(multVal);
            }
          }
          // PS protosynthesis/quarkdrive condition.onModify<Stat>: only the best stat (getBestStat) is boosted;
          // Speed takes its own multiplier (chainModify(1.5))
          if (action.id === 'boost_best_stat' && normalizeStatName(statName) === bestStatOf(combatant, state)) {
            const p = action.parameters || {};
            const m = normalizeStatName(statName) === 'speed' ? (p.speed_multiplier ?? p.multiplier) : p.multiplier;
            if (m !== undefined) mods.push(evaluateFormula(String(m), combatant, undefined, context, true));
          }
        }
      }
    }
  }

  // 4. Check passive stat auras from OTHER combatants
  const engine = state?.battleEngine || state;
  const combatants = (engine?.combatants || []) as any[];
  const otherActiveCombatants = combatants.filter(c => c.id !== combatant.id && c.current_hp > 0);
  const normalizedStatName = statName.toLowerCase().replace(/[\s_-]+/g, '');

  const appliedAbilitiesForStat = new Set<string>();

  for (const other of otherActiveCombatants) {
    const abId = (other.ability_id || '').toLowerCase().trim();
    const abTriggers = getAbilityTriggers(other);
    
    for (const trigger of abTriggers) {
      if ((trigger.event?.id || trigger.event) === 'passive') {
        const auraAct = trigger.actions?.find((a: any) => a.id === 'stat_aura');
        if (auraAct) {
          const params = auraAct.parameters || {};
          let targetStat = (params.stat || '').toLowerCase().replace(/[\s_-]+/g, '');
          const multiplier = params.multiplier !== undefined ? Number(params.multiplier) : 1.0;
          const targetSelector = params.target || 'all-other-combatants';
          const excludeSameAbility = params.exclude_same_ability !== false;
          const wonderRoomSwap = params.wonder_room_swap === true;

          // Target filter check
          let isAffected = false;
          if (targetSelector === 'all-other-combatants') {
            isAffected = true;
          } else if (targetSelector === 'all-foes') {
            isAffected = other.side !== combatant.side;
          } else if (targetSelector === 'all-allies') {
            isAffected = other.side === combatant.side;
          } else if (targetSelector === 'all') {
            isAffected = true;
          }

          if (isAffected) {
            // Wonder Room handling: swap Defense and Special Defense if active
            if (wonderRoomSwap && isWonderRoomActive(state)) {
              if (targetStat === 'specialdefense' || targetStat === 'spdef' || targetStat === 'special-defense' || targetStat === 'special_defense') {
                targetStat = 'defense';
              } else if (targetStat === 'defense') {
                targetStat = 'specialdefense';
              }
            }

            // Match stat name
            if (targetStat === normalizedStatName || 
                (targetStat === 'specialdefense' && ['specialdefense', 'spdef', 'special-defense', 'special_defense'].includes(normalizedStatName)) ||
                (targetStat === 'specialattack' && ['specialattack', 'spatk', 'special-attack', 'special_attack'].includes(normalizedStatName))) {
              
              // Exclude combatants with the same ability
              if (excludeSameAbility && combatant.ability_id && combatant.ability_id.toLowerCase().trim() === abId) {
                continue;
              }
              
              // Anti-stacking guard for identical abilities on the field
              if (appliedAbilitiesForStat.has(abId)) {
                continue;
              }
              appliedAbilitiesForStat.add(abId);
              
              mods.push(multiplier);
            }
          }
        }
      }
    }
  }

  // side_stat_multiplier on the Pokémon or a standing ally (PS flowergift.onAllyModifyAtk / onAllyModifySpD: 1.5x while
  // the BOOSTED Pokémon's effectiveWeather() is sun; Cloud Nine, Utility Umbrella). One per distinct rule.
  const weather = effectiveWeather(state, state?.battleEngine?.weather || state?.session?.field_effects?.weather || state?.weather || '', combatant);
  const sideMults = new Set<string>();
  for (const { params } of sideHolderParams(combatant, state, 'side_stat_multiplier')) {
    if (normalizeStatName(params.stat) !== normalizeStatName(statName)) continue;
    if (params.weather && !weatherMatches(weather, String(params.weather))) continue;
    const key = JSON.stringify(params);
    if (sideMults.has(key)) continue;
    sideMults.add(key);
    mods.push(Number(params.multiplier ?? 1.5) || 1);
  }

  return mods;
}

export function getDynamicStabMultiplier(combatant: any, _state: any, context: any, defaultStab: number): number {
  if (!combatant) return defaultStab;
  
  // Magic Room does not switch off an item's STAB change here
  const allTriggers = [
    ...getAbilityTriggers(combatant),
    ...getItemTriggers(combatant),
    ...perkRules(combatant),
    ...statusTriggers(combatant)
  ];

  for (const rule of allTriggers) {
    if (rule.event?.id === 'passive') {
      if (evaluateAllConditions(rule.conditions, combatant, context)) {
        for (const action of rule.actions) {
          if (action.id === 'modify_stab_multiplier') {
            const mult = parseFloat(action.parameters?.multiplier);
            return !isNaN(mult) ? mult : 2.0; // default is 2.0
          }
        }
      }
    }
  }
  return defaultStab;
}

/** The PS damage-calc step a damage modifier applies at (sim/battle-actions.ts getDamage / modifyDamage). */
export type DamageStep = 'base_power' | 'attack' | 'defense' | 'damage' | 'accuracy';

/**
 * The step of a multiply_damage action: its `step` parameter ('Base Power' = PS onBasePower, 'Attack' = onModifyAtk /
 * onModifySpA, 'Defense' = onModifyDef / onModifySpD, 'Damage' = onModifyDamage, the default). multiply_base_power
 * is always the base-power step.
 */
function damageStepOf(action: any): DamageStep {
  if (action?.id === 'multiply_base_power') return 'base_power';
  if (action?.id === 'modify_accuracy') return 'accuracy';
  const step = lettersOnly(action?.parameters?.step);
  if (step.startsWith('base')) return 'base_power';
  if (step.startsWith('att')) return 'attack';
  if (step.startsWith('def')) return 'defense';
  return 'damage';
}

/**
 * Whose damage-modifier rule this is, with PS owner semantics: 'attacker' (the holder's own attacks: onBasePower,
 * onModifyAtk, onModifyDamage), 'target' (hits on the holder: onSourceBasePower, onSourceModifyAtk,
 * onSourceModifyDamage, onModifyDef), 'attacker side' / 'target side' (the holder or its allies: onAllyBasePower,
 * onAllyModifySpD...) or 'any' (onAnyBasePower: auras). The event's `owner` parameter says it; rules without one
 * are the target's for on_damage_calculation (always the hit Pokémon's event) or when they test check_is_target /
 * check_attacker_is_enemy, the attacker side's with check_attacker_is_ally, the target side's with
 * check_target_is_ally, and otherwise the attacker's.
 */
function damageRuleOwner(rule: any): string {
  const owner = String(rule?.event?.parameters?.owner || '').toLowerCase().trim();
  if (owner && !owner.startsWith('auto')) return owner;
  const ids = (rule?.conditions || []).map((c: any) => c.id);
  if (rule?.event?.id === 'on_damage_calculation') return 'target';
  if (ids.some((id: string) => ['check_is_target', 'check_is_defender', 'check_attacker_is_enemy'].includes(id))) return 'target';
  if (ids.includes('check_attacker_is_ally')) return 'attacker side';
  if (ids.includes('check_target_is_ally')) return 'target side';
  return 'attacker';
}

function holdsDamageRule(owner: string, holder: any, attacker: any, defender: any): boolean {
  switch (owner) {
    case 'target': return !!defender && holder.id === defender.id;
    case 'attacker side': return !!attacker && holder.side === attacker.side;
    case 'target side': return !!defender && holder.side === defender.side;
    case 'any': return true;
    default: return !!attacker && holder.id === attacker.id;
  }
}

/**
 * The multipliers every active Pokémon's ability and item give this hit at one damage step, each from the rules its
 * holder owns for this hit (damageRuleOwner): Charcoal and Blaze boost only their holder's attacks, Thick Fat and a
 * resist berry only cut hits on their holder, Battery helps allies. A defending-side ability is skipped when the
 * attacker bypasses abilities (Mold Breaker); suppressed abilities (Gastro Acid, Neutralizing Gas) and consumed or
 * Magic Room items give nothing. Field auras (Fairy Aura, Aura Break) are base-power modifiers (PS onAnyBasePower).
 */
export function getDamageModifiers(
  attacker: any,
  defender: any,
  move: any,
  state: any,
  step: DamageStep,
  typeMultiplier: number = 1.0,
  isCritical: boolean = false
): number[] {
  const mods: number[] = [];
  if (!attacker && !defender) return mods;
  const engine = state?.battleEngine || state || {};
  // The attacker and defender as passed are the current state; others come from the field
  const field: any[] = (engine.combatants || []).filter((c: any) => c && c.id !== attacker?.id && c.id !== defender?.id && c.current_hp > 0);
  const holders = [attacker, defender, ...field].filter((c, i, all) => c && all.findIndex(o => o?.id === c.id) === i);
  const attackerBypasses = !!attacker && doesAttackerBypassAbilities(attacker, state);
  const context = {
    session: state?.session,
    battleEngine: engine,
    attacker,
    target: defender,
    defender,
    move,
    typeMultiplier,
    isCritical,
    calculated_damage: 0,
    damageType: (move?.category || '').toLowerCase() === 'status' ? 'indirect' : 'direct'
  };

  for (const holder of holders) {
    const onDefendingSide = !!defender && holder.id !== attacker?.id && (holder.id === defender.id || holder.side === defender.side);
    const abilityBypassed = attackerBypasses && onDefendingSide && isBreakableAbility(holder);
    const abilityRules = abilityBypassed || isAbilitySuppressed(holder, state) ? [] : getAbilityTriggers(holder);
    const itemRules = heldItemRules(holder, state);
    // A volatile's base-power boost (PS helpinghand.condition.onBasePower); status damage penalties (burn) are
    // applied separately (statusDamageModifiers)
    const holderStatusRules = (holder.status_conditions || []).flatMap((s: any) => statusRules(s?.type || s))
      .filter((r: any) => r.event?.parameters?.owner || r.actions?.every((a: any) => a.id === 'multiply_base_power'));
    for (const rule of [...abilityRules, ...itemRules, ...holderStatusRules]) {
      if (rule.event?.id !== 'passive' && rule.event?.id !== 'on_damage_calculation') continue;
      const actions = (rule.actions || []).filter((a: any) =>
        (a.id === 'multiply_damage' || a.id === 'multiply_base_power' || a.id === 'modify_accuracy') && damageStepOf(a) === step);
      if (actions.length === 0 || !holdsDamageRule(damageRuleOwner(rule), holder, attacker, defender)) continue;
      if (!evaluateAllConditions(rule.conditions, holder, context)) continue;
      for (const action of actions) {
        const m = evaluateFormula(String(berryScaledParams(action.parameters, holder, state)?.multiplier), holder, defender, context, true);
        if (!isNaN(m)) mods.push(m);
      }
    }
  }

  // The move's own onBasePower / onModifyDamage (PS data/moves.ts facade / brine / venoshock / collisioncourse: a
  // chainModify in the move's handler), from its passive rules: official MoveMechanics or the homebrew move's triggers
  if (move && attacker) {
    for (const rule of [...(MoveMechanics[moveSlug(move)] || []), ...(move.triggers || [])]) {
      if (rule.event?.id !== 'passive') continue;
      const actions = (rule.actions || []).filter((a: any) =>
        (a.id === 'multiply_damage' || a.id === 'multiply_base_power') && damageStepOf(a) === step);
      if (actions.length === 0 || !evaluateAllConditions(rule.conditions, attacker, context)) continue;
      for (const action of actions) {
        const m = evaluateFormula(String(action.parameters?.multiplier), attacker, defender, context, true);
        if (!isNaN(m)) mods.push(m);
      }
    }
  }

  if (step === 'base_power') mods.push(...auraModifiers(holders, move, state));
  if (step === 'attack' && attacker) {
    const powered = poweredUpModifier(attacker, move?.type, state);
    if (powered !== 1) mods.push(powered);
  }
  return mods;
}

/**
 * PS data/abilities.ts fairyaura / darkaura onAnyBasePower: chainModify([5448, 4096]) for every move of the type, or
 * [3072, 4096] with Aura Break (aurabreak onAnyTryPrimaryHit sets move.hasAuraBreak). Homebrew auras: apply_aura with
 * any multiplier; aura_break Invert / Negate / Scale.
 */
const AURA_MULTIPLIER = 5448 / 4096;

function auraModifiers(holders: any[], move: any, state: any): number[] {
  const alive = holders.filter(c => c.current_hp > 0);
  const breaks = alive.flatMap(c => getPassiveActionParameters(c, state, 'aura_break'));
  const mods: number[] = [];
  const moveType = String(move?.type || '').toLowerCase();
  // PS move.auraBooster: one holder of a given aura boosts the move; a second Dark Aura doesn't stack.
  const boosted = new Set<string>();
  for (const aura of alive.flatMap(c => getPassiveActionParameters(c, state, 'apply_aura'))) {
    const auraType = String(aura.parameters?.move_type || '').toLowerCase();
    if (auraType !== 'all' && auraType !== moveType) continue;
    const auraKey = `${aura.sourceId}|${auraType}`;
    if (boosted.has(auraKey)) continue;
    boosted.add(auraKey);
    // PS fairyaura / darkaura onAnyBasePower: chainModify([5448, 4096]); Aura Break's own multiplier ([3072, 4096]), else 1/x
    const raw = parseMultiplier(aura.parameters?.multiplier) || AURA_MULTIPLIER;
    let mult = raw;
    for (const b of breaks) {
      const target = String(b.parameters?.target_aura_type || 'all').toLowerCase();
      if (target !== 'all' && target !== auraType) continue;
      const effect = b.parameters?.effect || 'Invert';
      if (effect === 'Negate') mult = 1;
      else if (effect === 'Scale') mult = 1 + (raw - 1) * (parseFloat(b.parameters?.scale_factor) || 1);
      else mult = parseMultiplier(b.parameters?.multiplier) || 1 / raw;
    }
    mods.push(mult);
  }
  return mods;
}

/**
 * Type effectiveness of an attacker's move, with PS move.ignoreImmunity (Scrappy, Mind's Eye: Normal and Fighting hit
 * Ghost): a type that would make the move miss counts as neutral, the others still apply. Homebrew:
 * ignore_type_immunity { move_types: 'normal,fighting' }.
 */
export function typeMultiplierIgnoringImmunity(attacker: any, moveType: string, defenderTypes: string[], state: any, customTypes: Record<string, any> = {}, defender?: any): number {
  const mult = moveTypeMultiplier(attacker, moveType, defenderTypes, state, customTypes, defender);
  if (!mult || !defender) return mult;
  // PS tarshot.condition.onEffectiveness: a Fire move gets typeMod + 1 (x2) on the holder's first type, so once, and
  // not when it is immune (runImmunity comes first). Homebrew: a status / ability / item passive extra_weakness.
  const extra = getHolderPassives(defender, state, 'extra_weakness')
    .filter((p: any) => String(p.parameters?.move_type || '').toLowerCase() === String(moveType).toLowerCase()).length;
  return mult * 2 ** extra;
}

function moveTypeMultiplier(attacker: any, moveType: string, defenderTypes: string[], state: any, customTypes: Record<string, any>, defender?: any): number {
  // PS deltastream.onEffectiveness: in Strong Winds a move super effective on the Flying type is neutral on that type
  // (a passive neutralize_weakness on the effective weather; off under Cloud Nine / Air Lock)
  const fieldState = state?.battleEngine ? state : { battleEngine: state || {}, session: state?.session };
  const weather = effectiveWeather(fieldState);
  const neutral = weather ? weatherRuleChain(weather).filter((r: any) => r.event?.id === 'passive').flatMap((r: any) => r.actions || [])
    .filter((a: any) => a.id === 'neutralize_weakness').map((a: any) => String(a.parameters?.type || '').toLowerCase()) : [];
  // The move's own effectiveness handler (pass `state.move`): PS freezedry.onEffectiveness (Water: 2x), flyingpress
  // (typeMod + Flying's effectiveness); immunity still comes from the move's type alone (runImmunity)
  const effMods = attacker && state?.move ? getMovePassiveParams(attacker, state.move, state, 'modify_type_effectiveness') : [];
  const perType = (t: string) => {
    let m = getTypeMultiplier(moveType, [t], customTypes);
    if (m > 1 && neutral.includes(String(t).toLowerCase())) m = 1;
    if (m === 0) return 0;
    for (const p of effMods) {
      if (p.also_type) m *= getTypeMultiplier(String(p.also_type).toLowerCase(), [t], customTypes) || 1;
      if (p.defender_type && String(p.defender_type).toLowerCase() === String(t).toLowerCase()) m = Number(p.multiplier ?? 2);
    }
    return m;
  };
  const mult = neutral.length > 0 || effMods.length > 0 ? defenderTypes.reduce((m, t) => m * perType(t), 1) : getTypeMultiplier(moveType, defenderTypes, customTypes);
  if (mult !== 0) return mult;
  // PS data/items.ts ringtarget onNegateImmunity false: the holder's types give no immunity (Normal hits a Ghost)
  if (defender && checkDynamicProperty(defender, state, 'negate_type_immunity')) return defenderTypes.reduce((m, t) => m * (perType(t) || 1), 1);
  if (!attacker) return mult;
  const ignores = getPassiveActionParameters(attacker, state, 'ignore_type_immunity').some((p: any) =>
    String(p.parameters?.move_types || '').toLowerCase().split(',').map(s => s.trim()).includes(String(moveType).toLowerCase()));
  if (!ignores) return mult;
  return defenderTypes.reduce((m, t) => m * (perType(t) || 1), 1);
}

/**
 * PS flashfire condition onModifyAtk / onModifySpA: 1.5x for moves of the absorbed type while the absorber still has
 * a "Power Up Offense" absorb for it (the powered_up_by_<type> flag; cleared on switch-out).
 */
function poweredUpModifier(attacker: any, moveType: string, state?: any): number {
  const type = String(moveType || '').toLowerCase();
  if (!attacker?.[`powered_up_by_${type}`] || isAbilitySuppressed(attacker, state)) return 1;
  const still = getAbilityTriggers(attacker).some((r: any) => (r.actions || []).some((a: any) =>
    a.id === 'absorb_damage' && a.parameters?.effect === 'Power Up Offense' && String(a.parameters?.type || '').toLowerCase() === type));
  return still ? 1.5 : 1;
}
