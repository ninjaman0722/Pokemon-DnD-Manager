// Rule actions: held items and Berries (evaluateRuleBlock dispatches here by action id).

import {
  type ActionHandler,
  type BlockEvaluator,
  type EvaluationContext,
  type RuleExecutionResult,
  combatantsOf,
  engineState,
  eventTargetOf,
  fillLog,
  isTrue,
  nameOf,
  norm,
  slug
} from '../ruleBasics';
import { abilityLabel, checkDynamicProperty, formatAbilityName } from '../../CombatantProperties';
import { getItemTriggers } from '../triggers';
import { getPsItem, isBerryItem } from '../../psMoves';
import { itemLockedTo } from '../../transformations';
import { itemUsedUp } from './shared';
import { rollFor } from '../../rolls';

/**
 * `eater` eats `item` now (PS pokemon.eatItem(true) / Fling / Teatime): the Berry's own rules run for it without
 * their HP threshold, and without using up the eater's own item; PS ateBerry is set.
 */
export function eatBerry(evaluateRuleBlock: BlockEvaluator, item: string, eater: any, context: EvaluationContext, result: RuleExecutionResult) {
  eater.ate_berry = true;
  const rules = getItemTriggers({ held_item_id: item }).filter((r: any) => ['on_hp_drops_below', 'on_update'].includes(r.event?.id))
    .map((r: any) => ({ ...r, conditions: (r.conditions || []).filter((c: any) => c.id !== 'check_hp_percent'), actions: (r.actions || []).filter((a: any) => a.id !== 'consume_held_item') }));
  for (const r of rules) {
    const res = evaluateRuleBlock(r, eater, { ...context, attacker: eater, target: eater, defender: eater });
    result.healingApplied.push(...res.healingApplied);
    result.statusApplications.push(...res.statusApplications);
    result.statModifications.push(...res.statModifications);
    result.badges.push(...res.badges);
  }
}

export const ITEMS_ACTIONS: Record<string, ActionHandler> = {
  consume_held_item: ({ targets, context, result }) => {
    for (const t of targets) {
      const prevItem = t.held_item_id;
      t.held_item_id = null;
      t.held_item_consumed = true;
      t.item_lost = true; // Unburden (PS unburden.onAfterUseItem)
      if (/berry$/i.test(String(prevItem || ''))) t.ate_berry = true; // PS pokemon.ateBerry (Belch), for the battle
      result.badges.push(`🍓 ${nameOf(t)} consumed their held ${prevItem ? prevItem.replace(/-/g, ' ') : 'item'}!`);
      result.badges.push(...itemUsedUp(t, prevItem, combatantsOf(context), engineState(context)));
    }
  },

  frisk_opponents: ({ params, user, userName, context, result }) => {
    const abName = abilityLabel(user, 'Frisk');
    for (const opp of combatantsOf(context).filter((c: any) => c.side !== user.side && c.current_hp > 0)) {
      const oppName = nameOf(opp);
      if (opp.held_item_id && !opp.held_item_consumed) {
        const itemName = opp.held_item?.name || formatAbilityName(opp.held_item_id);
        result.badges.push(params.log_text
          ? fillLog(params.log_text, { '[name]': userName, '[ability]': abName, '[target]': oppName, '[item]': itemName })
          : `🔍 ${userName}'s ${abName} frisked ${oppName} and found its ${itemName}!`);
      } else if (params.log_text_empty) {
        result.badges.push(fillLog(params.log_text_empty, { '[name]': userName, '[ability]': abName, '[target]': oppName }));
      }
    }
  },

  pickpocket_steal: ({ params, user, userName, context, result, evaluateRuleBlock }) => {
    // The other side of the hit: the event's attacker, or its target when the thief is the attacker.
    // discard: the victim just loses it (PS knockoff.onAfterHit takeItem); swap: the two trade (PS trick / switcheroo)
    const victim = context.attacker && context.attacker.id !== user.id ? context.attacker : eventTargetOf(context);
    const has = (c: any) => !!c?.held_item_id && !c.held_item_consumed;
    const discard = String(params.discard) === 'true', swap = String(params.swap) === 'true';
    if (!victim || victim.id === user.id || user.current_hp <= 0) return;
    if (swap ? !has(victim) && !has(user) : !has(victim) || (!discard && user.held_item_id)) return;
    // PS incinerate.onHit (item.isBerry || item.isGem), bugbite / pluck.onHit (item.isBerry): only that kind goes
    const kind = norm(params.item_kind || 'any');
    if (kind !== 'any' && !(isBerryItem(victim.held_item_id) || (kind.includes('gem') && /-gem$/i.test(String(victim.held_item_id))))) return;
    // PS stickyhold.onTakeItem: another Pokémon can't take the holder's item
    if (has(victim) && checkDynamicProperty(victim, engineState(context), 'sticky_hold')) {
      result.badges.push(`🍯 ${nameOf(victim)}'s item is stuck fast!`);
      return;
    }
    // PS onTakeItem: a Mega Stone / Primal Orb / mask can't be taken from (or Tricked onto) its own species, and
    // Ultranecrozium Z never (megastone `!item.megaStone?.[source.baseSpecies.baseSpecies]`; trick checks both)
    if ((has(victim) && itemLockedTo(victim, victim.held_item_id)) ||
        (swap && has(user) && (itemLockedTo(user, user.held_item_id) || itemLockedTo(victim, user.held_item_id))) ||
        (swap && has(victim) && itemLockedTo(user, victim.held_item_id))) {
      result.badges.push(`🔒 ${nameOf(victim)}'s item can't be removed!`);
      return;
    }
    if (discard || swap) {
      const mine = has(user) ? { id: user.held_item_id, item: user.held_item, custom: user.custom_held_item } : null;
      const lostName = victim.held_item?.name || formatAbilityName(String(victim.held_item_id || ''));
      const theirs = has(victim) ? { id: victim.held_item_id, item: victim.held_item, custom: victim.custom_held_item } : null;
      const give = (c: any, it: any) => {
        c.held_item_id = it?.id ?? null; c.held_item = it?.item ?? null; c.custom_held_item = it?.custom ?? null; c.held_item_consumed = false;
        if (!it) c.item_lost = true; // Unburden (PS unburden.onTakeItem)
      };
      give(victim, swap ? mine : null);
      if (swap) give(user, theirs);
      // PS bugbite / pluck.onHit: the user eats the stolen Berry (its Eat effect runs for the user; source.ateBerry)
      if (isTrue(params.eat) && theirs) {
        result.badges.push(`🐛 ${userName} stole and ate ${nameOf(victim)}'s ${lostName}!`);
        eatBerry(evaluateRuleBlock, String(theirs.id), user, context, result);
        return;
      }
      result.badges.push(swap ? `🔁 ${userName} switched items with ${nameOf(victim)}!` : kind !== 'any' ? `🔥 ${nameOf(victim)}'s ${lostName} was destroyed!` : `👋 ${userName} knocked off ${nameOf(victim)}'s ${lostName}!`);
      return;
    }
    const stolenItemId = victim.held_item_id;
    user.held_item_id = stolenItemId;
    user.held_item = victim.held_item;
    user.custom_held_item = victim.custom_held_item;
    user.held_item_consumed = false;
    victim.held_item_id = null;
    victim.held_item = null;
    victim.custom_held_item = null;
    victim.item_lost = true; // Unburden (PS unburden.onTakeItem)
    const abName = abilityLabel(user, 'Pickpocket');
    const itemName = user.held_item?.name || formatAbilityName(String(stolenItemId));
    result.badges.push(params.log_text
      ? fillLog(params.log_text, { '[name]': userName, '[ability]': abName, '[item]': itemName, '[target]': nameOf(victim) })
      : `🎒 ${userName}'s ${abName} stole the ${itemName} from ${nameOf(victim)}!`);
  },

  eat_berry: ({ targets, context, result, evaluateRuleBlock }) => {
    // PS data/moves.ts teatime.onHitField: every target holding a Berry eats it now (eatItem(true): no HP check)
    let ate = false;
    for (const t of targets) {
      const item = t.held_item_consumed ? null : t.held_item_id;
      if (!item || t.current_hp <= 0 || !isBerryItem(item)) continue;
      result.badges.push(`🍵 ${nameOf(t)} ate its ${String(item).replace(/-/g, ' ')}!`);
      eatBerry(evaluateRuleBlock, item, t, context, result);
      t.held_item_id = null;
      t.held_item_consumed = true;
      t.item_lost = true;
      result.badges.push(...itemUsedUp(t, item, combatantsOf(context), engineState(context)));
      ate = true;
    }
    if (!ate) result.badges.push('❌ But it failed!');
  },

  restore_item: ({ params, targets, result }) => {
    // PS recycle.onHit: `if (pokemon.item || !pokemon.lastItem) return false`; setItem(lastItem) (lastItem = the item
    // it last used up: pokemon.useItem / eatItem, Fling; not one knocked off or stolen)
    for (const t of targets) {
      const last = t.last_item || (t.held_item_consumed ? t.held_item_id : null);
      if ((t.held_item_id && !t.held_item_consumed) || !last) { result.badges.push('❌ But it failed!'); continue; }
      if (t.held_item && slug(t.held_item.id || t.held_item.name) !== slug(last)) t.held_item = null;
      Object.assign(t, { held_item_id: last, held_item_consumed: false, item_lost: false });
      delete t.last_item;
      result.badges.push(fillLog(params.log_text || '♻️ [name] found one [item]!', {
        '[name]': nameOf(t), '[item]': String(last).replace(/-/g, ' '), '[Item]': formatAbilityName(String(last)), '[ability]': abilityLabel(t)
      }));
    }
  },

  take_used_item: ({ params, user, userName, context, result }) => {
    if (user.current_hp <= 0 || (user.held_item_id && !user.held_item_consumed)) return;
    const pool = combatantsOf(context).filter((o: any) => o.id !== user.id && o.current_hp > 0 && o.used_item_this_turn && o.last_item);
    if (pool.length === 0) return;
    const pick = rollFor(`pickup_${user.id}`, `Whose used item does ${userName}'s ${abilityLabel(user)} find?`,
      { choices: pool.map((o: any) => ({ value: o.id, label: `${nameOf(o)} (${formatAbilityName(o.last_item)})` })) }, context.dmOverrides);
    const from = pool.find((o: any) => o.id === pick) || pool[0];
    Object.assign(user, { held_item_id: from.last_item, held_item: null, held_item_consumed: false, item_lost: false });
    delete from.last_item;
    result.badges.push(fillLog(params.log_text || '🎒 [name] found [item]!', { '[name]': userName, '[ability]': abilityLabel(user), '[item]': formatAbilityName(String(user.held_item_id)) }));
  },

  eat_berry_later: ({ params, user, userName, context, result }) => {
    const berry = context.actionDetails?.berry;
    if (!berry || context.actionDetails?.saved_berry) return;
    user.saved_berry = {
      item: berry, round: (Number(context.session?.round) || 1) + 1, eat_text: params.eat_text,
      residual_order: params.residual_order, residual_sub: params.residual_sub
    };
    result.badges.push(fillLog(params.log_text || '🫐 [name] saved its [item] for later!', { '[name]': userName, '[ability]': abilityLabel(user), '[item]': formatAbilityName(String(berry)) }));
  },

  fling_item: ({ targets, user, userName, context, result, evaluateRuleBlock }) => {
    // PS data/moves.ts fling: the user throws its item (lost); the target gets its fling status / volatileStatus,
    // or eats it if it is a Berry (its effect runs for the target; foe.ateBerry)
    const item = user.held_item_consumed ? null : user.held_item_id;
    if (!item) return;
    const ps = getPsItem(item);
    for (const t of targets) {
      if (t.id === user.id || t.current_hp <= 0) continue;
      const fling = ps?.fling;
      const status = fling?.status || (fling?.volatileStatus === 'flinch' ? 'Flinched' : null);
      if (status) result.statusApplications.push({ targetId: t.id, status, sourceId: user.id, params: {} });
      if (ps?.isBerry || /berry$/i.test(String(item))) eatBerry(evaluateRuleBlock, item, t, context, result);
    }
    result.badges.push(`🤾 ${userName} flung its ${String(item).replace(/-/g, ' ')}!`);
    user.held_item_id = null;
    user.held_item_consumed = true;
    user.item_lost = true;
    // PS fling.condition.onUpdate: lastItem = item.id, usedItemThisTurn, runEvent('AfterUseItem')
    result.badges.push(...itemUsedUp(user, item, combatantsOf(context), engineState(context)));
  }
};
