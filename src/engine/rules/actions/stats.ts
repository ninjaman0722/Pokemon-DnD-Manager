// Rule actions: stat stages, stats and weight (evaluateRuleBlock dispatches here by action id).

import { type ActionHandler, combatantsOf, eventTargetOf, fillLog, isTrue, nameOf } from '../ruleBasics';
import { STAT_STAGE_KEYS, getStatStageValue, normalizeStatKey, setStatStageValue } from '../ruleHelpers';
import { abilityLabel, formatAbilityName } from '../../CombatantProperties';
import { chanceApplies, copyCritVolatiles } from './shared';
import { evaluateFormula } from '../formula';
import { getEffectiveStat } from '../../DamageCalculator';
import { rollFor, rollName } from '../../rolls';

export const STATS_ACTIONS: Record<string, ActionHandler> = {
  modify_stat: ({ params, targets, user, context, result }) => {
    const stat = normalizeStatKey(params.stat || 'Attack');
    for (const t of targets) {
      const stages = evaluateFormula(String(params.stages || '0'), user, t, context);
      const chance = evaluateFormula(params.chance !== undefined ? String(params.chance) : '100', user, t, context, true);
      const what = `${stat.replace(/-/g, ' ')} ${stages >= 0 ? '+' : ''}${stages} on ${nameOf(t)}`;
      if (chanceApplies(params, chance, user, t, context, result, what)) {
        // Who caused it (PS boost source): the rule's owner, or the foe side for an entry hazard (PS stickyweb.onSwitchIn)
        result.statModifications.push({ targetId: t.id, stat, stages, source: params.source, sourceId: user.id, foeCaused: !!context.isHazard, logText: params.log_text });
      }
    }
  },

  restore_lowered_stats: ({ targets, result }) => {
    for (const t of targets) {
      const stages = t.stat_stages || {};
      let restoredAny = false;
      for (const k of STAT_STAGE_KEYS) {
        if (getStatStageValue(stages, k) < 0) {
          setStatStageValue(stages, k, 0);
          restoredAny = true;
        }
      }
      if (!restoredAny) continue;
      t.stat_stages = stages;
      const source = t.held_item_id && !t.held_item_consumed
        ? (t.held_item?.name || formatAbilityName(t.held_item_id))
        : t.ability_id ? (t.ability?.name || t.custom_ability?.name || formatAbilityName(t.ability_id)) : 'White Herb';
      result.badges.push(`✨ ${nameOf(t)}'s ${source} restored its lowered stat stages!`);
    }
  },

  modify_weight: ({ params, targets, result }) => {
    // PS autotomize.onHit: weighthg = max(1, weighthg - 1000) while it stays in (restored on switch-out); a passive
    // modify_weight multiplier (Heavy Metal) is read by getWeight instead
    const amount = Number(params.amount);
    if (!amount) return;
    for (const t of targets) {
      if (t.current_hp <= 0 || !(Number(t.weight) > 0.1)) continue;
      if (t.original_weight === undefined) t.original_weight = t.weight ?? null;
      t.weight = Math.max(0.1, Math.round((Number(t.weight) + amount) * 10) / 10);
      result.badges.push(`🪶 ${nameOf(t)} became ${amount < 0 ? 'nimble' : 'heavier'}!`);
    }
  },

  download_boost: ({ params, user, userName, context, result }) => {
    const opponents = combatantsOf(context).filter((c: any) => c.side !== user.side && c.current_hp > 0);
    if (opponents.length === 0) return;
    let totalDef = 0;
    let totalSpDef = 0;
    for (const opp of opponents) {
      totalDef += getEffectiveStat(opp, 'defense', context.session || context);
      totalSpDef += getEffectiveStat(opp, 'special-defense', context.session || context);
    }
    const stat = totalSpDef <= totalDef ? 'special-attack' : 'attack';
    result.statModifications.push({ targetId: user.id, stat, stages: 1, source: 'download' });
    const abName = abilityLabel(user, 'Download');
    const statLabel = stat === 'special-attack' ? 'Sp. Atk' : 'Attack';
    result.badges.push(params.log_text
      ? fillLog(params.log_text, { '[name]': userName, '[ability]': abName, '[stat]': statLabel })
      : `📈 ${userName}'s ${abName} raised its ${statLabel}!`);
  },

  copy_stat_stages: ({ params, user, userName, context, result }) => {
    const from = eventTargetOf(context);
    if (!from || from.id === user.id) return;
    user.stat_stages = JSON.parse(JSON.stringify(from.stat_stages || {}));
    copyCritVolatiles(user, from);
    result.badges.push(fillLog(params.log_text || '🪞 [name] copied [target]\'s stat changes!', { '[name]': userName, '[target]': nameOf(from) }));
  },

  average_stats: ({ params, targets, user, userName, context, result }) => {
    const stats = String(params.stats || '').split(',').map(s => normalizeStatKey(s.trim())).filter(Boolean);
    for (const t of targets) {
      if (t.id === user.id || t.current_hp <= 0) continue;
      for (const stat of stats) {
        const avg = Math.floor((getEffectiveStat(user, stat, context.session, false, false, true, false) + getEffectiveStat(t, stat, context.session, false, false, true, false)) / 2);
        for (const c of [user, t]) c.stored_stats = { ...(c.stored_stats || {}), [stat]: avg };
      }
      result.badges.push(fillLog(params.log_text || '⚖️ [name] shared its stats with [target]!', { '[name]': userName, '[target]': nameOf(t) }));
    }
  },

  invert_stat_stages: ({ targets, result }) => {
    for (const t of targets) {
      const stages = { ...(t.stat_stages || {}) };
      const keys = Object.keys(stages).filter(k => Number(stages[k]) !== 0 && k !== 'hp');
      if (keys.length === 0) { result.badges.push('❌ But it failed!'); continue; }
      for (const k of keys) stages[k] = -Number(stages[k]);
      t.stat_stages = stages;
      result.badges.push(`🔃 ${nameOf(t)}'s stat changes were inverted!`);
    }
  },

  copy_ally_stat_stages: ({ params, user, userName, context, result }) => {
    const ally = combatantsOf(context).find((c: any) => c.side === user.side && c.id !== user.id && c.current_hp > 0);
    if (!ally) return;
    user.stat_stages = JSON.parse(JSON.stringify(ally.stat_stages || {})); // overwrite, not add
    copyCritVolatiles(user, ally); // PS costar.onStart volatilesToCopy
    const abName = abilityLabel(user, 'Costar');
    result.badges.push(params.log_text
      ? fillLog(params.log_text, { '[name]': userName, '[ability]': abName, '[target]': nameOf(ally) })
      : `👥 ${userName}'s ${abName} copied ${nameOf(ally)}'s stat changes!`);
  },

  reset_stat_stages: ({ params, targets, user, result }) => {
    for (const t of targets) {
      t.stat_stages = { attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0, accuracy: 0, evasion: 0 };
      result.badges.push(fillLog(params.log_text || `💊 [name]'s stat changes were reset!`, {
        '[name]': nameOf(t), '[ability]': abilityLabel(user)
      }));
    }
  },

  boost_highest_stat: ({ params, targets, result }) => {
    for (const t of targets) {
      // PS beastboost: source.getBestStat(true, true), the highest actual stat without stages or modifiers (a tie
      // keeps the first of Atk, Def, SpA, SpD, Spe)
      const stat = ['attack', 'defense', 'special-attack', 'special-defense', 'speed'].reduce((best, k) =>
        getEffectiveStat(t as any, k, undefined, false, false, true, false) > getEffectiveStat(t as any, best, undefined, false, false, true, false) ? k : best);
      result.statModifications.push({ targetId: t.id, stat, stages: params.stages !== undefined ? parseInt(params.stages) : 1 });
      const statLabel = stat.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
      result.badges.push(`🌀 ${nameOf(t)}'s ${abilityLabel(t, 'Beast Boost')} raised its highest stat, ${statLabel}!`);
    }
  },

  boost_random_stat: ({ params, targets, user, context, result }) => {
    // PS starfberry.onEat: this.sample() over atk/def/spa/spd/spe below +6 -> the table picks; nothing if all are maxed.
    // include_accuracy_evasion: PS acupressure.onHit samples every boost (accuracy, evasion too) and fails if none is open
    for (const t of targets) {
      const all = isTrue(params.include_accuracy_evasion);
      const open = ['attack', 'defense', 'special-attack', 'special-defense', 'speed', ...(all ? ['accuracy', 'evasion'] : [])]
        .filter(s => getStatStageValue(t.stat_stages || {}, s) < 6);
      if (open.length === 0) { if (all) result.badges.push('❌ But it failed!'); continue; }
      const stat: string = rollFor(`randomStat_${t.id}`, `Which stat of ${rollName(t)} rises?`, {
        choices: open.map(s => ({ value: s, label: s.replace(/-/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase()) }))
      }, context.dmOverrides);
      result.statModifications.push({ targetId: t.id, stat, stages: evaluateFormula(String(params.stages ?? 2), user, t, context), sourceId: user.id });
    }
  },

  moody_trigger: ({ targets, context, result }) => {
    for (const t of targets) {
      const stats = ['attack', 'defense', 'special-attack', 'special-defense', 'speed'];
      const statChoice = (s: string) => ({ value: s, label: s.replace(/-/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase()) });
      const boostStat: string = rollFor(`moodyRaise_${t.id}`, `Moody: which stat of ${rollName(t)} rises by 2?`, { choices: stats.map(statChoice) }, context.dmOverrides);
      const lowerStats = stats.filter(s => s !== boostStat);
      const lowerStat: string = rollFor(`moodyLower_${t.id}`, `Moody: which stat of ${rollName(t)} falls by 1?`, { choices: lowerStats.map(statChoice) }, context.dmOverrides);
      const stages = { ...(t.stat_stages || {}) };
      stages[boostStat] = Math.min(6, (stages[boostStat] || 0) + 2);
      stages[lowerStat] = Math.max(-6, (stages[lowerStat] || 0) - 1);
      t.stat_stages = stages;
      result.badges.push(`🔮 Moody triggered on ${nameOf(t)}: rose +2 ${boostStat.replace('-', ' ')}, lowered -1 ${lowerStat.replace('-', ' ')}!`);
    }
  }
};
