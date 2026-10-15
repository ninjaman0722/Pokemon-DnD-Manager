// Rule formulas: `[user.attack] * 2`-style strings, HP amounts, and rolled power (PS Magnitude / Present).

import { type CombatantState, type EvaluationContext, engineState } from './ruleBasics';
import { STAT_STAGE_KEYS, normalizeStatKey, statusId } from './ruleHelpers';
import { getEffectiveStat } from '../DamageCalculator';
import { getPassiveActionParameters } from '../CombatantProperties';
import { getPsItem } from '../psMoves';
import { rollFor } from '../rolls';

/**
 * Parses and evaluates mathematical expressions and variables in homebrew rules.
 * Supports formulas like "[user.max_hp] * 1/16", "[user.level] * 2", "10", etc.
 * Dice notation (1d6) is not supported: the program never rolls, so a formula containing it counts as 0.
 */
/**
 * A move's power picked by the table (PS present.onModifyMove this.random(10): 40 / 80 / 120 or a heal): roll_power
 * `choices` 'value:percent, ...' ('heal' = no damage, the move heals instead). Roll rolledPower_<user>_on_<target>.
 */
export function rolledPower(spec: any, user: any, target: any, move: any, answers?: Record<string, any>): string {
  const choices = String(spec?.choices || '').split(',').map((s: string) => s.trim()).filter(Boolean).map((s: string) => {
    const [value, pct] = s.split(':').map(x => x.trim());
    return { value, label: value === 'heal' ? `Heals the target 1/4 HP (${pct}%)` : `${value} power (${pct}%)` };
  });
  if (choices.length === 0) return '';
  return String(rollFor(`rolledPower_${user?.id}_on_${target?.id}`, `${user?.name || 'The user'}'s ${move?.name || 'move'}: what does it do?`, { choices }, answers));
}

/**
 * A Pokémon's weight in kg as moves see it (PS sim/pokemon.ts getWeight: runEvent('ModifyWeight'), at least 0.1 kg):
 * passive modify_weight multipliers from its ability and item (Heavy Metal x2, Light Metal / Float Stone halve,
 * truncated to whole hectograms).
 */
function getWeight(c: any, state?: any): number {
  let hg = Math.round((Number(c?.weight) || 0.1) * 10);
  for (const p of getPassiveActionParameters(c, state, 'modify_weight')) {
    const [num, den] = String(p.parameters?.multiplier ?? 1).split('/');
    const mult = Number(num) / (den === undefined ? 1 : Number(den));
    if (mult > 0) hg = Math.floor(hg * mult);
  }
  return Math.max(1, hg) / 10;
}

export function evaluateFormula(formula: string, user: CombatantState, target?: CombatantState, context?: EvaluationContext, asFloat = false): number {
  if (!formula) return 0;
  let parsed = String(formula).trim();
  const session = context?.session;

  const sides: Array<[string, any]> = [['user', user], ['target', target], ['move_target', context?.target || context?.defender]];
  for (const [prefix, ent] of sides) {
    if (!ent) continue;
    parsed = parsed.replace(new RegExp(`\\[${prefix}\\.level\\]`, 'g'), String(ent.level || 1));
    parsed = parsed.replace(new RegExp(`\\[${prefix}\\.max_hp\\]`, 'g'), String(ent.max_hp || 1));
    parsed = parsed.replace(new RegExp(`\\[${prefix}\\.current_hp\\]`, 'g'), String(ent.current_hp || 0));
    parsed = parsed.replace(new RegExp(`\\[${prefix}\\.fallen_allies\\]`, 'g'), String(ent.fallen_allies || 0));
    parsed = parsed.replace(new RegExp(`\\[${prefix}\\.move_streak\\]`, 'g'), String(ent.move_streak || 0));
    // Weight in kg (Low Kick, Heavy Slam), positive stat stages (Stored Power), hits taken (Rage Fist)
    if (parsed.includes(`[${prefix}.weight]`)) parsed = parsed.split(`[${prefix}.weight]`).join(String(getWeight(ent, context ? engineState(context) : undefined)));
    // PS side.totalFainted (Last Respects): set on the user by the move executor
    parsed = parsed.split(`[${prefix}.side_fainted]`).join(String(ent.side_fainted || 0));
    parsed = parsed.split(`[${prefix}.times_attacked]`).join(String(ent.times_attacked || 0));
    // PS beatup: the strikers (count) and this hit's striker's base Attack (move_hit, set per hit by the executor)
    parsed = parsed.split(`[${prefix}.party_strikers]`).join(String(ent.party_strikers?.length || 1));
    parsed = parsed.split(`[${prefix}.striker_attack]`).join(String(Number(ent.party_strikers?.[ent.move_hit || 0]) || 0));
    // Hits so far in a lock_move run (PS rollout / iceball effectState.hitCount)
    if (parsed.includes(`[${prefix}.lock_hits]`)) {
      const lock = (ent.status_conditions || []).find((s: any) => statusId(s.type) === 'lockedmove');
      parsed = parsed.split(`[${prefix}.lock_hits]`).join(String(Number(lock?.hits) || 0));
    }
    if (parsed.includes(`[${prefix}.positive_boosts]`)) {
      const up = STAT_STAGE_KEYS.reduce((sum, k) => sum + Math.max(0, Number(ent.stat_stages?.[k]) || 0), 0);
      parsed = parsed.split(`[${prefix}.positive_boosts]`).join(String(up));
    }
    for (const stat of ['attack', 'defense', 'special-attack', 'special-defense', 'speed']) {
      const token = `[${prefix}.${stat}]`;
      if (parsed.includes(token)) parsed = parsed.split(token).join(String(getEffectiveStat(ent, stat, session)));
    }
    // A number on one of its statuses, 0 without it: [user.status.stockpile.layers] (PS effectState.layers)
    parsed = parsed.replace(new RegExp(`\\[${prefix}\\.status\\.([a-z0-9_ ]+)\\.([a-z_]+)\\]`, 'g'), (_m, s, field) =>
      String(Number((ent.status_conditions || []).find((sc: any) => statusId(sc.type) === statusId(s))?.[field]) || 0));
    // A species base stat: [user.base.speed] (Fast Ball: base Speed 100 or more)
    parsed = parsed.replace(new RegExp(`\\[${prefix}\\.base\\.([a-z_-]+)\\]`, 'g'), (_m, stat) => String(Number(ent.base_stats?.[normalizeStatKey(stat)]) || 0));
    for (const stat of STAT_STAGE_KEYS) {
      parsed = parsed.split(`[${prefix}.stat_stage.${stat}]`).join(String(ent.stat_stages?.[stat] ?? 0));
    }
  }

  parsed = parsed.replace(/\[turns_on_field\]/g, String(user?.turns_on_field || 0));
  // The battle's round (session.round, 1 on the first turn: Quick Ball, Timer Ball)
  parsed = parsed.replace(/\[battle\.turn\]/g, String(Number(session?.round) || 1));
  // Fling's power from the user's held item (a homebrew item's fling_power, else PS item.fling.basePower; none: 0)
  if (parsed.includes('[user.fling_power]')) {
    const item = user?.held_item_consumed ? null : user?.held_item_id;
    parsed = parsed.split('[user.fling_power]').join(String(item ? Number(user?.held_item?.fling_power ?? getPsItem(item)?.fling?.basePower ?? 0) : 0));
  }

  // A field counter's value (PS echoedvoice pseudoWeather multiplier; field_counter action), 0 when it isn't up
  parsed = parsed.replace(/\[field\.([a-z_]+)\]/g, (_m, name) => String(Number(session?.field_effects?.counters?.[name]?.value) || 0));
  if (context?.move) {
    parsed = parsed.replace(/\[move\.base_power\]/g, String(context.move.base_power || 0));
    parsed = parsed.replace(/\[move\.accuracy\]/g, String(context.move.accuracy || 100));
  }

  if (context) {
    const dealt = context.damage_dealt ?? context.actionDetails?.damageDealt ?? context.actionDetails?.damage_dealt;
    const taken = context.damage_taken ?? context.actionDetails?.damageTaken ?? context.actionDetails?.damage_taken;
    if (dealt !== undefined) parsed = parsed.replace(/\[damage_dealt\]/g, String(dealt));
    if (taken !== undefined) parsed = parsed.replace(/\[damage_taken\]/g, String(taken));
    const turnsActive = context.actionDetails?.turnsActive ?? context.turnsActive ?? 1;
    parsed = parsed.replace(/\[status\.turns_active\]/g, String(turnsActive));
    // Any other number on the status running this rule (a binding move's divisor...)
    parsed = parsed.replace(/\[status\.([a-z_]+)\]/g, (_m, field) => String(Number(context.statusEntry?.[field]) || 0));
    // The number a side condition keeps (Wish's HP: set_side_condition `value`)
    parsed = parsed.replace(/\[condition\.value\]/g, String(Number(context.conditionValue) || 0));
  }

  if (/\d+\s*d\s*\d+/i.test(parsed)) {
    console.warn(`Formula "${formula}" uses dice notation, which is no longer supported; it counts as 0. Edit the rule to use a number or [variable].`);
    return 0;
  }

  for (const fn of ['min', 'max', 'abs', 'floor', 'ceil', 'round']) {
    parsed = parsed.replace(new RegExp(`\\b${fn}\\b`, 'gi'), `Math.${fn}`);
  }

  try {
    // Comparisons count as 1 / 0 so step tables stay data: 20 + 20 * ([target.weight] >= 10) + ... (Low Kick).
    // `>=` / `<=` survive; a bare `=` is stripped so a formula can never assign.
    const sanitized = parsed.replace(/>=/g, '\u0001').replace(/<=/g, '\u0002')
      .replace(/[^0-9+\-*/().\s,a-zA-Z<>\u0001\u0002]/g, '')
      .replace(/\u0001/g, '>=').replace(/\u0002/g, '<=');
    if (sanitized) {
      const words = sanitized.match(/[a-zA-Z]+/g) || [];
      const allowedWords = ['Math', 'min', 'max', 'abs', 'floor', 'ceil', 'round'];
      if (words.every(w => allowedWords.includes(w))) {
        const result = new Function(`return ${sanitized};`)();
        return isNaN(result) ? 0 : (asFloat ? result : Math.floor(result));
      }
      console.warn(`Formula contains disallowed words: ${words}`);
    }
  } catch (e) {
    console.error(`Failed to evaluate custom formula: ${formula}`, e);
  }

  const num = parseFloat(parsed);
  return isNaN(num) ? 0 : (asFloat ? num : Math.floor(num));
}

/**
 * HP for deal_damage / restore_hp / display_badge amounts. A bare fraction ('1/16') is that share of t's max HP;
 * with 'Percent Max HP' any other amount is a percent of it; otherwise the amount is plain HP.
 */
export function hpAmount(kind: unknown, amount: unknown, user: CombatantState, t: CombatantState, context: EvaluationContext): number {
  const str = String(amount ?? '0').trim();
  // Recoil: PS sim/battle-actions.ts applyRecoilDamage, clampIntRange(round(damageDealt * recoil), 1); none without damage
  if (kind === 'Percent Damage Dealt' || kind === 'Percent of Damage Dealt') {
    const dealt = context.damage_dealt ?? context.actionDetails?.damageDealt ?? 0;
    return dealt > 0 ? Math.max(1, Math.round((dealt * evaluateFormula(str, user, t, context, true)) / 100)) : 0;
  }
  const frac = str.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (frac) return Math.floor((t.max_hp || 0) * Number(frac[1]) / Number(frac[2]));
  if (kind === 'Percent Max HP') return Math.floor(((t.max_hp || 0) * evaluateFormula(str, user, t, context, true)) / 100);
  return evaluateFormula(str, user, t, context);
}
