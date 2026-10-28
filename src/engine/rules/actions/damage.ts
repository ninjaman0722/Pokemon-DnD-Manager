// Rule actions: damage, healing, and HP (evaluateRuleBlock dispatches here by action id).

import { type ActionHandler, engineState, fillLog, isTrue, nameOf, norm } from '../ruleBasics';
import { DAMAGE_ROLL_MAX, DAMAGE_ROLL_MIN, rollFor, rollName } from '../../rolls';
import { abilityLabel, checkDynamicProperty, getPassiveActionParameters, resolveCustomAbilityLog } from '../../CombatantProperties';
import { blocksIndirectDamage, indirectDamageMultiplier, statusDamageModifier } from './shared';
import { calculateConfusionDamage, psModify } from '../../DamageCalculator';
import { evaluateFormula, hpAmount } from '../formula';
import { getTypeMultiplier } from '../../TypeDictionary';
import { hasStatus, statusMatches } from '../ruleHelpers';

/** PS data/items.ts bigroot.onTryHeal: chainModify([5324, 4096]) (a draining_boost without its own multiplier). */
const BIG_ROOT_MULTIPLIER = 5324 / 4096;

export const DAMAGE_ACTIONS: Record<string, ActionHandler> = {
  heal_percent: ({ params, targets, user, result }) => {
    let percent = parseFloat(params.percent ?? params.amount ?? '33');
    if (percent > 0 && percent <= 1.0) percent = percent * 100;
    for (const t of targets) {
      const amount = Math.floor((t.max_hp * percent) / 100);
      result.healingApplied.push({ targetId: t.id, amount });
      result.badges.push(fillLog(params.log_text || `💚 ${nameOf(t)} restored ${amount} HP!`, {
        '[name]': nameOf(t), '[amount]': String(amount), '[ability]': abilityLabel(user)
      }));
    }
  },

  deal_damage: ({ params, targets, user, userName, context, result }) => {
    const requiredStatus = norm(params.only_if_status);
    const kind = norm(params.damage_type || params.type);
    const isIndirect = !['physical', 'special', 'direct'].includes(kind);
    for (const t of targets) {
      // Comatose counts as asleep (PS baddreams.onResidual: `target.status === 'slp' || target.hasAbility('comatose')`)
      if (requiredStatus && !hasStatus(t, requiredStatus) &&
        !(statusMatches(requiredStatus, 'slp') && checkDynamicProperty(t, engineState(context), 'comatose_status_treatment'))) continue;
      // PS rockhead.onDamage: no recoil (effect.id 'recoil'; Struggle's recoil is its own effect)
      if (params.source === 'recoil' && checkDynamicProperty(t, engineState(context), 'recoil_immunity')) continue;
      let raw = hpAmount(params.damage_type, params.amount || '0', user, t, context);
      // PS sim/battle.ts spreadDamage: a fraction of max HP is at least 1 (`clampIntRange(damage, 1)`)
      if (raw === 0 && (t.max_hp || 0) > 0 && /^\d+\s*\/\s*[1-9]\d*$/.test(String(params.amount || '').trim())) raw = 1;
      // Scaled by a type's effectiveness on t (PS stealthrock: maxhp * 2 ** typeMod / 8, at least 1)
      if (params.type_effectiveness) {
        const typeMult = getTypeMultiplier(norm(params.type_effectiveness), t.types || [], context.session?.customTypes || context.session?.custom_types || {});
        const frac = String(params.amount || '').trim().match(/^(\d+)\s*\/\s*(\d+)$/);
        raw = frac ? Math.floor((t.max_hp || 0) * Number(frac[1]) * typeMult / Number(frac[2])) : Math.floor(raw * typeMult);
        if (typeMult === 0) continue;
        raw = Math.max(1, raw);
      }
      // 'direct' damage (PS directDamage: Curse, Belly Drum-style costs) skips the indirect-damage reducers (Magic Guard)
      const mult = isIndirect ? indirectDamageMultiplier(t, raw, user, context) : 1;
      if (mult === 0 || (isIndirect && checkDynamicProperty(t, context.session, 'magic_guard'))) {
        result.badges.push(resolveCustomAbilityLog(t, 'magic_guard_block', "[name]'s [ability] protected it from indirect damage!", {
          '[name]': nameOf(t), '[ability]': abilityLabel(t)
        }));
        continue;
      }
      const modified = statusDamageModifier(t, kind, raw, context);
      const amount = Math.floor(modified.amount * mult);
      result.damageDealt.push({ targetId: t.id, amount, isFlat: params.damage_type === 'Flat HP' || params.damage_type === 'Percent Max HP' });
      const abName = user.ability_id ? abilityLabel(user) : '';
      if (params.log_text) {
        // the modifier that changed it (Heatproof halves burn: PS heatproof.onDamage) is named after it
        const text = fillLog(params.log_text, { '[name]': nameOf(t), '[amount]': String(amount), '[ability]': abName || 'Ability' });
        result.badges.push(modified.source ? `${text} (${modified.source})` : text);
      } else if (modified.source) {
        result.badges.push(`💥 ${nameOf(t)} took ${amount} damage from its ${kind}! (${modified.source})`);
      } else if (context.effect_source) {
        // a residual from the weather, a status or an item names that, not the holder's ability
        result.badges.push(`💥 ${nameOf(t)} took ${amount} damage from ${context.effect_source}!`);
      } else if (userName && abName) {
        result.badges.push(`💥 ${nameOf(t)} took ${amount} damage from ${userName}'s ${abName}!`);
      } else {
        result.badges.push(`💥 ${nameOf(t)} took ${amount} damage from the effect!`);
      }
    }
  },

  // Bag: Revive / Max Revive / Revival Herb bring a fainted Pokémon back with hp_percent of its max HP (rounded down,
  // at least 1). A fainted Pokémon has no status left (the games clear it on fainting). PS has no bag items.
  revive: ({ params, targets, result }) => {
    const pct = Number(params.hp_percent ?? 50);
    for (const t of targets) {
      if (t.current_hp > 0 || !(t.max_hp > 0)) continue;
      const hp = Math.max(1, Math.floor((t.max_hp * (Number.isFinite(pct) ? pct : 50)) / 100));
      t.status_conditions = [];
      result.healingApplied.push({ targetId: t.id, amount: hp });
      result.badges.push(fillLog(params.log_text || '✨ [name] was revived with [amount] HP!', { '[name]': nameOf(t), '[amount]': String(Math.min(hp, t.max_hp)) }));
    }
  },

  restore_hp: ({ params, targets, user, context, result }) => {
    const formula = params.amount || '0';
    const isDmgPercent = params.heal_type === 'Percent of Damage Dealt' || params.heal_type === 'Percent Damage Dealt';
    for (const t of targets) {
      let heal: number;
      if (isDmgPercent) {
        // PS sim/battle.ts spreadDamage drain: round(damage * drain); `rounding: Floor` for heal(x) callers (Shell Bell)
        const dealt = context.damage_dealt ?? context.actionDetails?.damageDealt ?? context.actionDetails?.damageTaken ?? 0;
        const parsedPct = parseFloat(formula);
        const pct = !isNaN(parsedPct) ? parsedPct : evaluateFormula(formula, user, t, context);
        heal = (params.rounding === 'Floor' ? Math.floor : Math.round)((dealt * pct) / 100);
        // Big Root: PS bigroot onTryHeal chainModify([5324, 4096]), for drain heals (a move's per-hit drain), not Shell Bell
        const boosts = context.eventId === 'on_attack_hit' ? getPassiveActionParameters(t, null, 'draining_boost') : [];
        if (boosts.length > 0) {
          const m = parseFloat(boosts[0].parameters?.multiplier);
          heal = psModify(heal, isNaN(m) ? BIG_ROOT_MULTIPLIER : m);
        }
      } else {
        // PS sim/battle-actions.ts moveHit: a move's heal is Math.round(baseMaxhp * heal[0] / heal[1]) (gen 5+); other
        // heals go through battle.heal(), which truncates
        heal = params.rounding === 'Round' && params.heal_type === 'Percent Max HP'
          ? Math.round(((t.max_hp || 0) * evaluateFormula(formula, user, t, context, true)) / 100)
          : hpAmount(params.heal_type, formula, user, t, context);
        // drain_heal: a heal Big Root boosts (PS bigroot.onTryHeal: drain, leechseed, ingrain, aquaring, strengthsap)
        const boost = isTrue(params.drain_heal) ? getPassiveActionParameters(t, null, 'draining_boost')[0] : null;
        if (boost && heal > 0) heal = psModify(heal, parseFloat(boost.parameters?.multiplier) || BIG_ROOT_MULTIPLIER);
      }
      // PS liquidooze.onSourceTryHeal (drain, strengthsap; leechseed in leech_hp): a heal drawn from the holder by a
      // move hurts the drainer by that much instead
      const drained = context.eventId === 'on_attack_hit' && (isDmgPercent || isTrue(params.drain_heal)) ? (context.target || context.defender) : null;
      if (drained && drained.id !== t.id && checkDynamicProperty(drained, engineState(context), 'liquid_ooze')) {
        if (heal > 0 && !blocksIndirectDamage(t, engineState(context))) {
          result.damageDealt.push({ targetId: t.id, amount: heal, isFlat: true });
          result.badges.push(`🫧 ${nameOf(t)} sucked up the liquid ooze! (-${heal} HP)`);
        }
        continue;
      }
      result.healingApplied.push({ targetId: t.id, amount: heal });
      // the HP it actually gets back (not past its max)
      const gained = Math.max(0, Math.min(heal, (t.max_hp || 0) - (t.current_hp || 0)));
      result.badges.push(params.log_text ? fillLog(params.log_text, { '[name]': nameOf(t), '[amount]': String(gained), '[ability]': abilityLabel(user) }) : `💚 ${nameOf(t)} restored ${gained} HP!`);
    }
  },

  damage_on_ko: ({ user, userName, context, result }) => {
    // PS innardsout: this.damage(..., source, target) is ability damage, so the attacker's Magic Guard stops it
    if (context.attacker && !blocksIndirectDamage(context.attacker, engineState(context))) {
      const revenge = context.damage_taken || context.actionDetails?.damageTaken || user.max_hp || 0;
      result.damageDealt.push({ targetId: context.attacker.id, amount: revenge, isFlat: true });
      result.badges.push(`💥 ${userName}'s Innards Out dealt flat ${revenge} damage to ${nameOf(context.attacker)}!`);
    }
  },

  split_hp: ({ targets, user, userName, result }) => {
    for (const t of targets) {
      if (t.id === user.id) continue;
      const avg = Math.floor((t.current_hp + user.current_hp) / 2) || 1;
      for (const c of [t, user]) {
        const next = Math.min(c.max_hp, avg);
        if (next > c.current_hp) result.healingApplied.push({ targetId: c.id, amount: next - c.current_hp });
        else if (next < c.current_hp) result.damageDealt.push({ targetId: c.id, amount: c.current_hp - next, isFlat: true });
      }
      result.badges.push(`⚖️ ${userName} and ${nameOf(t)} shared their pain!`);
    }
  },

  leech_hp: ({ params, user, userName, context, result }) => {
    // PS leechseed.onResidual: the Pokémon in the seeder's place (its source, else whoever replaced it on that side)
    // takes what the seeded one loses (damage(baseMaxhp / 8) returns the HP actually lost); nobody there: nothing
    const entry = context.statusEntry || {};
    const field: any[] = context.battleEngine?.combatants || [];
    const recipient = field.find(c => c.id === entry.source_id && c.current_hp > 0) ||
      field.find(c => c.side === entry.source_side && c.id !== user.id && c.current_hp > 0);
    if (!recipient || blocksIndirectDamage(user, engineState(context))) return;
    const amount = Math.min(user.current_hp, Math.max(1, hpAmount(params.damage_type, params.amount || '1/8', user, user, context)));
    result.damageDealt.push({ targetId: user.id, amount, isFlat: true });
    // Big Root: PS bigroot.onTryHeal covers leechseed
    const boost = getPassiveActionParameters(recipient, null, 'draining_boost')[0];
    const heal = boost ? psModify(amount, parseFloat(boost.parameters?.multiplier) || BIG_ROOT_MULTIPLIER) : amount;
    // PS liquidooze.onSourceTryHeal (leechseed): the seeder loses what it would have healed
    if (checkDynamicProperty(user, engineState(context), 'liquid_ooze')) {
      if (!blocksIndirectDamage(recipient, engineState(context))) result.damageDealt.push({ targetId: recipient.id, amount: heal, isFlat: true });
      result.badges.push(`🌱 ${userName}'s health is sapped by Leech Seed! (-${amount} HP; ${nameOf(recipient)} sucked up the liquid ooze: -${heal} HP)`);
      return;
    }
    result.healingApplied.push({ targetId: recipient.id, amount: heal });
    result.badges.push(`🌱 ${userName}'s health is sapped by Leech Seed! (-${amount} HP; ${nameOf(recipient)} +${heal} HP)`);
  },

  confusion_self_damage: ({ targets, context, result }) => {
    // PS data/conditions.ts confusion onBeforeMove -> getConfusionDamage(pokemon, 40); the table rolls 85-100
    for (const t of targets) {
      const state = engineState(context);
      const damageAt = (roll: number) => calculateConfusionDamage(t, state, roll / 100);
      let selfDmg = damageAt(DAMAGE_ROLL_MAX);
      if (damageAt(DAMAGE_ROLL_MIN) !== selfDmg) {
        const roll: number = rollFor(`confusionDamageRoll_${t.id}`, `Damage roll for ${rollName(t)} hurting itself in confusion`,
          { min: DAMAGE_ROLL_MIN, max: DAMAGE_ROLL_MAX }, context.dmOverrides);
        selfDmg = damageAt(roll);
      }
      result.damageDealt.push({ targetId: t.id, amount: selfDmg, isFlat: true });
      result.badges.push(`💫 ${nameOf(t)} hurt itself in confusion! (-${selfDmg} HP)`);
    }
  },

  damage_shield: ({ params, targets, user, result }) => {
    for (const t of targets) {
      t[params.state_field || 'disguise_busted'] = true;
      const recoilPct = params.recoil_percent !== undefined ? parseFloat(params.recoil_percent) : 0;
      if (recoilPct > 0) {
        const recoil = Math.floor((t.max_hp * recoilPct) / 100);
        t.current_hp = Math.max(0, t.current_hp - recoil);
        result.damageDealt.push({ targetId: t.id, amount: recoil, isFlat: true });
      }
      result.badges.push(`🛡️ ${t.name}'s ${abilityLabel(user, 'Disguise')} acted as a shield and was busted!`);
    }
  }
};
