// Rule actions: abilities, forms, types and Transform (evaluateRuleBlock dispatches here by action id).

import {
  type ActionHandler,
  combatantsOf,
  engineState,
  eventTargetOf,
  fillLog,
  isTrue,
  nameOf,
  norm,
  idList,
  resolveTargets,
  slug
} from '../ruleBasics';
import { TypeEffectiveness, getTypeMultiplier } from '../../TypeDictionary';
import { abilityLabel, checkDynamicProperty, formatAbilityName, hasAbilityShield } from '../../CombatantProperties';
import { evaluateFormula, hpAmount } from '../formula';
import { hasStatus, moveHasFlag } from '../ruleHelpers';
import { rollFor } from '../../rolls';
import { statusDamageModifier, transformInto } from './shared';

/** PS forewarn.onStart: the power it ranks OHKO moves, the counter group (Counter, Metal Burst, Mirror Coat) and
 * variable-power attacks at. */
const FOREWARN_OHKO_POWER = 150, FOREWARN_COUNTER_POWER = 120, FOREWARN_VARIABLE_POWER = 80;

/** A Pokémon's ability fields, to hand to another (Mummy, Skill Swap...). */
const abilityOf = (c: any) => ({ ability_id: c.ability_id, ability: c.ability ?? null, custom_ability: c.custom_ability ?? null });

/** Gives `c` an ability until it switches out (revertCombatantState restores original_ability_id / _objects). */
function giveAbility(c: any, a: { ability_id: string; ability: any; custom_ability: any }) {
  if (c.original_ability_id === undefined) {
    c.original_ability_id = c.ability_id || 'none';
    c.original_ability_objects = { ability: c.ability ?? null, custom_ability: c.custom_ability ?? null };
  }
  Object.assign(c, a);
}

export const ABILITIES_ACTIONS: Record<string, ActionHandler> = {
  change_form: ({ params, user, context, result }) => {
    let stats: Record<string, number> | undefined;
    if (params.stats) {
      try {
        stats = typeof params.stats === 'string' ? JSON.parse(params.stats) : params.stats;
      } catch (e) {
        console.error("Failed to parse base stats override:", e);
      }
    }
    const types = params.types
      ? (typeof params.types === 'string' ? params.types.split(',').map((t: string) => t.trim()) : params.types)
      : undefined;
    for (const t of resolveTargets(params.target || 'self', user, context)) {
      if (t.current_hp <= 0) continue;
      result.formChanges = result.formChanges || [];
      result.formChanges.push({
        targetId: t.id,
        speciesId: params.species_id || undefined,
        suffix: params.form_suffix || undefined,
        revert: params.revert === true || norm(params.revert) === 'true',
        hpChange: evaluateFormula(String(params.hp_change || '0'), user, t, context),
        hpCostPercent: Number(params.hp_cost_percent) || 0,
        stats,
        types,
        spriteUrl: params.sprite_url,
        // PS formeChange isPermanent (Tera Shift): the form's ability replaces the current one
        ability: params.ability_id || undefined,
        revertOn: params.revert_on && params.revert_on !== 'Never' ? params.revert_on : undefined,
        toggle: params.toggle === true || norm(params.toggle) === 'true',
        logText: params.log_text
      });
    }
  },

  set_ability: ({ params, targets, user, context, result }) => {
    // PS worryseed / simplebeam (a fixed ability), entrainment (the user's), roleplay (the target's, onto the user),
    // skillswap (trade): sim/pokemon.ts setAbility fails on the same ability or a cantsuppress one (unsuppressable).
    // Undone on switch-out (original_ability_id).
    const from = norm(params.from || 'ability');
    const src = from === 'user' ? user : from === 'target' ? eventTargetOf(context) : null;
    const newAbility = src ? abilityOf(src) : { ability_id: slug(params.ability), ability: null, custom_ability: null };
    for (const t of targets) {
      if (!newAbility.ability_id || newAbility.ability_id === 'none' || t.current_hp <= 0 || slug(t.ability_id) === slug(newAbility.ability_id) ||
          checkDynamicProperty(t, engineState(context), 'unsuppressable')) {
        result.badges.push('❌ But it failed!');
        continue;
      }
      // PS abilityshield.onSetAbility: return null (a swap needs both sides' abilities to change)
      const shielded = [t, ...(isTrue(params.swap) && src ? [src] : [])].find(c => hasAbilityShield(c, engineState(context)));
      if (shielded) {
        result.badges.push(`🛡️ ${nameOf(shielded)}'s Ability Shield blocked the ability change!`);
        continue;
      }
      const old = abilityOf(t);
      giveAbility(t, newAbility);
      if (isTrue(params.swap) && src && src.id !== t.id) giveAbility(src, old);
      result.badges.push(isTrue(params.swap) && src
        ? `🔄 ${nameOf(t)} swapped abilities with ${nameOf(src)}!`
        : `🧬 ${nameOf(t)}'s ability became ${formatAbilityName(newAbility.ability_id)}!`);
    }
  },

  spread_ability: ({ params, user, userName, context, result }) => {
    // PS mummy / lingeringaroma / wanderingspirit onDamagingHit: a contact attacker gets the holder's ability
    // (swap: the two trade); not an unsuppressable ability (cantsuppress) or one it already has, and a swap not
    // a cannot_be_copied one (failskillswap). Undone on switch-out (original_ability_id).
    const attacker = context.attacker;
    if (!attacker || attacker.id === user.id || !attacker.ability_id) return;
    const state = engineState(context);
    const swap = params.mode === 'swap';
    if (attacker.ability_id === user.ability_id || checkDynamicProperty(attacker, state, 'unsuppressable')) return;
    // PS abilityshield.onSetAbility (either side's ability would change)
    if (hasAbilityShield(attacker, state) || (swap && hasAbilityShield(user, state))) return;
    if (swap && checkDynamicProperty(attacker, state, 'cannot_be_copied')) return;
    const mine = abilityOf(user);
    const theirs = abilityOf(attacker);
    giveAbility(attacker, mine);
    if (swap) giveAbility(user, theirs);
    result.badges.push(swap
      ? `🔄 ${userName} swapped abilities with ${nameOf(attacker)}! (${formatAbilityName(theirs.ability_id)})`
      : `🧟 ${nameOf(attacker)}'s ability became ${formatAbilityName(mine.ability_id)}!`);
  },

  copy_ability: ({ params, user, userName, context, result }) => {
    const combatants = combatantsOf(context);
    const selector = params.target_selector || params.target || 'opponent';
    const copyable = (c: any) => c.ability_id && c.ability_id !== 'none' && !checkDynamicProperty(c, engineState(context), 'cannot_be_copied');
    // PS abilityshield.onSetAbility: the holder's own Trace / Receiver can't change its ability either
    if (hasAbilityShield(user, engineState(context))) return;
    let candidates: any[] = [];
    if (selector === 'opponent') {
      candidates = combatants.filter((c: any) => c.side !== user.side && c.current_hp > 0 && copyable(c));
    } else if (selector === 'ally') {
      candidates = combatants.filter((c: any) => c.side === user.side && c.id !== user.id && c.current_hp > 0 && copyable(c));
    } else if (selector === 'fainted_ally') {
      candidates = context.target && context.target.side === user.side && context.target.id !== user.id
        ? [context.target]
        : combatants.filter((c: any) => c.side === user.side && c.id !== user.id && c.current_hp <= 0 && copyable(c));
    } else {
      const resolved = resolveTargets(selector, user, context)[0];
      if (resolved && copyable(resolved)) candidates = [resolved];
    }
    if (candidates.length === 0) return;
    const pick = rollFor(`copyAbility_${user.id}`, `Which ability does ${userName} copy?`, {
      choices: candidates.map((c: any) => ({ value: c.id, label: `${nameOf(c)} (${formatAbilityName(c.ability_id)})` }))
    }, context.dmOverrides);
    const source = candidates.find((c: any) => c.id === pick) || candidates[0];
    user.original_ability_id = user.ability_id || 'none';
    user.ability_id = source.ability_id;
    user.ability = source.ability;
    user.custom_ability = source.custom_ability;
    const verb = selector === 'fainted_ally' ? 'copied fainted' : 'traced';
    result.badges.push(`🧬 ${userName} ${verb} ${nameOf(source)}'s ${formatAbilityName(source.ability_id)} ability!`);
  },

  display_badge: ({ params, targets, user, userName, context, result }) => {
    for (const t of params.target ? targets : [user]) {
      const badgeText = params.text || '[EFFECT ACTIVATED]';
      let text = fillLog(badgeText, { '[user.name]': userName || 'Pokemon', '[name]': nameOf(t) });
      if (context.target) text = fillLog(text, { '[target.name]': nameOf(context.target), '[target]': nameOf(context.target) });
      if (context.attacker) text = fillLog(text, { '[attacker.name]': nameOf(context.attacker), '[attacker]': nameOf(context.attacker) });
      if (params.amount !== undefined) {
        const raw = hpAmount('', params.amount, user, t, context);
        const modified = statusDamageModifier(t, '', raw, context, s => norm(badgeText).includes(s));
        text = text.replace(/\[amount\]/g, String(modified.amount));
        if (modified.source) text += ` (${modified.source})`;
      }
      result.badges.push(text);
    }
  },

  set_type: ({ params, targets, context, result }) => {
    // PS soak / magicpowder onHit: target.setType(type), failing if it already is just that type; reflecttype: the
    // user takes the target's types (none: fails); forestscurse / trickortreat: target.addType (one added type at a
    // time). Undone on switch-out (original_types).
    const mode = norm(params.mode || 'replace');
    const source = eventTargetOf(context);
    for (const t of targets) {
      if (t.current_hp <= 0) continue;
      const own = (t.types || []).filter((x: string) => norm(x) !== norm(t.added_type));
      let types: string[];
      if (mode === 'copy target') types = (source?.types || []).filter((x: string) => x && x !== '???' && norm(x) !== norm(source?.added_type));
      else if (mode === 'first move') {
        // PS conversion.onHit: the type of its first move; fails if it already has that type (hasType)
        const first: any = Object.values(t.moves_details || {})[0];
        types = first?.type && !(t.types || []).some((x: string) => norm(x) === norm(first.type)) ? [norm(first.type)] : [];
      } else if (mode === 'resist target last move') {
        // PS conversion2.onHit: a type (not one it has) that resists or is immune to the type of the target's last
        // move (damageTaken 2 / 3); this.sample -> the table picks
        const lastType = norm(source?.moves_details?.[source?.last_move_used]?.type);
        const options = lastType ? Object.keys(TypeEffectiveness).filter(x => !(t.types || []).some((y: string) => norm(y) === x) && getTypeMultiplier(lastType, [x]) < 1) : [];
        const pick = options.length ? rollFor(`conversion2_${t.id}`, `${nameOf(t)}'s Conversion 2: which type?`, { choices: options.map(x => ({ value: x, label: x })) }, context.dmOverrides) : null;
        types = pick ? [String(pick)] : [];
      }
      else types = String(params.types || params.type || '').split(',').map((x: string) => x.trim().toLowerCase()).filter(Boolean);
      if (mode === 'add') types = (t.types || []).some((x: string) => norm(x) === norm(types[0])) ? [] : [...own, ...types.slice(0, 1)];
      const same = types.length === (t.types || []).length && types.every(x => (t.types || []).some((y: string) => norm(y) === norm(x)));
      if (types.length === 0 || same) {
        result.badges.push('❌ But it failed!');
        continue;
      }
      if (t.original_types === undefined) t.original_types = [...(t.types || [])];
      if (mode === 'add') t.added_type = types[types.length - 1];
      else delete t.added_type;
      t.types = types;
      result.badges.push(fillLog(params.log_text || `🎨 ${nameOf(t)} became the ${types.join('/')} type!`, { '[name]': nameOf(t), '[types]': types.join('/') }));
    }
  },

  imposter_transform: ({ user, userName, context, result }) => {
    // PS imposter.onSwitchIn: the foe opposite (side.foe.active[length - 1 - position]); sim/pokemon.ts transformInto
    // copies stat stages, the crit volatiles and the moves at 5 PP, and fails on a fainted target
    const own = combatantsOf(context).filter((c: any) => c.side === user.side);
    const foes = combatantsOf(context).filter((c: any) => c.side !== user.side);
    const opponent = foes[foes.length - 1 - Math.max(0, own.findIndex((c: any) => c.id === user.id))] || foes[0];
    if (transformInto(user, opponent)) result.badges.push(`🧬 ${userName} transformed into ${nameOf(opponent)} via Imposter!`);
  },

  transform: ({ params, user, userName, context, result }) => {
    // PS data/moves.ts transform.onHit: `if (!pokemon.transformInto(target)) return false`
    const into = resolveTargets(params.target || 'target', user, context)[0];
    if (into && into.id !== user.id && transformInto(user, into)) result.badges.push(`🧬 ${userName} transformed into ${nameOf(into)}!`);
    else result.badges.push('❌ But it failed!');
  },

  anticipation_shudder: ({ params, user, context, result }) => {
    const checkSE = params.check_super_effective !== 'False';
    const checkOHKO = params.check_ohko !== 'False';
    const checkSelfDestruct = params.check_self_destruct === 'True';
    // move and type ids (multi-ref params); a loaded move is keyed by its moveset id
    const customNames = idList(params.custom_move_names);
    const customTypes = idList(params.custom_move_types);
    const shudders = combatantsOf(context)
      .filter((c: any) => c.side !== user.side && c.current_hp > 0)
      .some((opp: any) => Object.entries(opp.moves_details || {}).some(([key, move]: [string, any]) => {
        if (!move?.type) return false;
        const listed = customNames.includes(move.id ?? key);
        // PS anticipation.onStart: status moves never count (`if (move.category === 'Status') continue`)
        if (norm(move.category) === 'status' && !listed) return false;
        return (checkSE && getTypeMultiplier(move.type, user.types) > 1) ||
          (checkOHKO && moveHasFlag(move, 'ohko')) ||
          (checkSelfDestruct && moveHasFlag(move, 'self_destruct')) ||
          listed ||
          customTypes.includes(norm(move.type));
      }));
    if (shudders) result.badges.push((params.log_text || '😰 [name] shuddered with Anticipation!').replace(/\[name\]/g, user.name || ''));
  },

  forewarn_reveal: ({ params, user, context, result }) => {
    const warn: { label: string; bp: number }[] = [];
    for (const opp of combatantsOf(context).filter((c: any) => c.side !== user.side && c.current_hp > 0)) {
      for (const move of Object.values(opp.moves_details || {}) as any[]) {
        if (!move?.name) continue;
        let bp = Number(move.power) || 0;
        if (moveHasFlag(move, 'ohko')) bp = FOREWARN_OHKO_POWER;
        if (moveHasFlag(move, 'counter')) bp = FOREWARN_COUNTER_POWER;
        if (bp === 1) bp = FOREWARN_VARIABLE_POWER;
        if (!bp && norm(move.category) !== 'status') bp = FOREWARN_VARIABLE_POWER;
        warn.push({ label: `${move.name} (${nameOf(opp)})`, bp });
      }
    }
    const best = Math.max(1, ...warn.map(w => w.bp));
    const choices = warn.filter(w => w.bp === best && w.bp > 1).map(w => ({ value: w.label, label: w.label }));
    if (!choices.length) return;
    const pick = String(rollFor(`forewarn_${user.id}`, `${nameOf(user)}'s Forewarn: which move does it reveal?`, { choices }, context.dmOverrides));
    result.badges.push(fillLog(params.log_text || '🔮 [name] was alerted to [move]!', { '[name]': nameOf(user), '[move]': pick }));
  },

  count_fallen_allies: ({ params, targets, context, result }) => {
    for (const t of targets) {
      const latest = new Map<string, any>();
      for (const c of [...(context.roster || []), ...combatantsOf(context)]) if (c?.id) latest.set(c.id, c);
      const fallen = [...latest.values()].filter(c => c.id !== t.id && c.side === t.side && c.current_hp <= 0).length;
      t.fallen_allies = Math.min(fallen, params.max !== undefined ? Number(params.max) : 5);
      if (t.fallen_allies > 0) result.badges.push(`👑 ${nameOf(t)}'s ${abilityLabel(t, 'Supreme Overlord')}: ${t.fallen_allies} fallen ${t.fallen_allies === 1 ? 'ally' : 'allies'}!`);
    }
  },

  truant_alternate: ({ targets }) => {
    for (const t of targets) {
      if (t.truant_turn) {
        t.truant_turn = false;
        t.status_conditions = t.status_conditions || [];
        if (!hasStatus(t, 'loafing')) t.status_conditions.push({ type: 'loafing', turns_active: 0, is_volatile: true });
      } else {
        t.truant_turn = true;
      }
    }
  }
};
