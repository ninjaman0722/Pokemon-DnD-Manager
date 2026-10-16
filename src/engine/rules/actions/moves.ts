// Rule actions: moves, PP and move locks (evaluateRuleBlock dispatches here by action id).

import {
  type ActionHandler,
  engineState,
  eventTargetOf,
  fillLog,
  isTrue,
  moveOf,
  nameOf,
  optionalNumber
} from '../ruleBasics';
import { abilityLabel } from '../../CombatantProperties';
import { isImmuneToStatus } from '../../immunity';
import { getPsMove, toPsId } from '../../psMoves';
import { hasStatus, moveHasFlag, statusId } from '../ruleHelpers';
import { statusTurns } from './shared';

export const MOVES_ACTIONS: Record<string, ActionHandler> = {
  block_move: ({ params, user, userName, context, result }) => {
    const attackerName = nameOf(context.attacker);
    result.badges.push(fillLog(params.log_text || "[attacker]'s [move] was blocked by [name]'s [ability]!", {
      '[attacker]': attackerName,
      '[move]': (context.move?.name || context.move?.id || 'Move').replace(/-/g, ' '),
      '[name]': userName,
      '[ability]': abilityLabel(user)
    }));
    result.blockMove = true;
  },

  skip_turn: ({ result }) => {
    result.skipTurn = true;
  },

  restore_pp: ({ params, targets, context, result }) => {
    // PS lunardance slot condition: `for (const moveSlot of target.moveSlots) moveSlot.pp = moveSlot.maxpp` (max PP:
    // the move's max_pp (PokéAPI's PP, set by fetchMoveData), else its PS base PP; PP Ups aren't tracked)
    // `amount` (PS leppaberry.onEat): to one move, the first at 0 PP, else the first below its max
    const amount = optionalNumber(params.amount);
    const maxPP = (name: string, m: any) => Number(m?.max_pp ?? getPsMove({ ...m, name })?.pp ?? NaN);
    // `all_moves` with an amount (Bag: Elixir +10 to every move)
    for (const t of amount && isTrue(params.all_moves) ? targets : []) {
      let restored = false;
      for (const [name, m] of Object.entries<any>(t.moves_details || {})) {
        const max = maxPP(name, m);
        if (m && max > 0 && (m.pp ?? max) < max) { m.pp = Math.min(max, Number(m.pp ?? 0) + amount!); restored = true; }
      }
      if (restored) result.badges.push(fillLog(params.log_text || `✨ ${nameOf(t)}'s PP was restored!`, { '[name]': nameOf(t) }));
    }
    for (const t of amount && !isTrue(params.all_moves) ? targets : []) {
      const slots = Object.entries<any>(t.moves_details || {}).filter(([n, m]) => m && maxPP(n, m) > 0);
      // `chosen_move` (Bag: Ether): the move the trainer picked (context.chosen_move, the queued action's itemMove)
      const chosen = isTrue(params.chosen_move) && context.chosen_move ? toPsId(context.chosen_move) : null;
      const slot = chosen ? slots.find(([n]) => toPsId(n) === chosen)
        : slots.find(([, m]) => Number(m.pp) === 0) || slots.find(([n, m]) => (m.pp ?? maxPP(n, m)) < maxPP(n, m));
      if (!slot || (slot[1].pp ?? maxPP(slot[0], slot[1])) >= maxPP(slot[0], slot[1])) continue;
      slot[1].pp = Math.min(maxPP(slot[0], slot[1]), Number(slot[1].pp ?? 0) + amount!);
      result.badges.push(fillLog(params.log_text || `✨ ${nameOf(t)} restored PP to ${slot[0].replace(/-/g, ' ')}!`, { '[name]': nameOf(t) }));
    }
    for (const t of amount ? [] : targets) {
      let restored = false;
      for (const [name, m] of Object.entries<any>(t.moves_details || {})) {
        const max = Number(m?.max_pp ?? getPsMove({ ...m, name })?.pp ?? NaN);
        if (m && max > 0 && (m.pp ?? max) < max) { m.pp = max; restored = true; }
      }
      if (restored) result.badges.push(fillLog(params.log_text || `✨ ${nameOf(t)}'s PP was restored!`, { '[name]': nameOf(t) }));
    }
  },

  lock_on: ({ params, user, userName, context, result }) => {
    const t = eventTargetOf(context);
    if (!t || t.id === user.id) return;
    user.status_conditions = [...(user.status_conditions || []).filter((s: any) => statusId(s.type) !== 'lockon'),
      { type: 'Lock-On', turns_left: 2, turns_active: 0, is_volatile: true, target_id: t.id } as any];
    result.badges.push(fillLog(params.log_text || '🎯 [name] took aim at [target]!', { '[name]': userName, '[target]': nameOf(t) }));
  },

  copy_last_move: ({ params, user, userName, context, result }) => {
    const from = eventTargetOf(context);
    const slotName = params.slot_move || moveOf(context)?.name;
    const slot = Object.keys(user.moves_details || {}).find(k => toPsId(k) === toPsId(slotName));
    const last = from?.id !== user.id ? from?.last_move_used : null;
    const known = !!last && Object.keys(user.moves_details || {}).some(k => toPsId(k) === toPsId(last));
    if (!slot || !last || user.transformed || known || (params.fail_flag && moveHasFlag({ name: last }, params.fail_flag))) {
      result.badges.push('❌ But it failed!');
      return;
    }
    const details = JSON.parse(JSON.stringify(from?.moves_details?.[last] || { name: last }));
    // PS mimic: the copy has the move's base PP (PokéAPI's max_pp, else PS's; the target's current pp last)
    const pp = Number(details.max_pp ?? getPsMove({ ...details, name: last })?.pp ?? details.pp ?? 5);
    const old = user.moves_details[slot];
    user.moves_details = Object.fromEntries(Object.entries(user.moves_details).map(([k, v]) => (k === slot ? [last, { ...details, name: last, pp, max_pp: pp }] : [k, v])));
    if (!isTrue(params.permanent)) user.mimicked = { move: last, slot, details: old };
    result.badges.push(`✏️ ${userName} learned ${last}!`);
  },

  deduct_pp: ({ params, targets, result }) => {
    const amount = Number(params.amount) || 0;
    for (const t of targets) {
      const name = t.last_move_used;
      const m = name ? t.moves_details?.[name] : null;
      const pp = m ? Number(m.pp ?? getPsMove({ ...m, name })?.pp ?? 0) : 0;
      const cut = Math.min(pp, amount);
      if (!m || cut <= 0 || t.current_hp <= 0) {
        if (isTrue(params.fail_without)) result.badges.push('❌ But it failed!');
        continue;
      }
      m.pp = pp - cut;
      result.badges.push(`👻 ${nameOf(t)}'s ${name} lost ${cut} PP!`);
    }
  },

  disable_move: ({ targets, user, context, result }) => {
    const moveName = context.actionDetails?.moveName || context.move?.name || context.session?.active_move?.name || '';
    if (!moveName) return;
    for (const t of targets) {
      t.status_conditions = t.status_conditions || [];
      // Disable is a volatile an immunity can stop (PS aromaveil onAllyTryAddVolatile 'disable', e.g. vs Cursed Body)
      if (hasStatus(t, 'disabled') || isImmuneToStatus(t, 'disable', { ...engineState(context), attacker: user })) continue;
      // PS disable.condition: duration 5, minus one when it's still to move or is the one moving (Cursed Body)
      const turns = (statusTurns(t, 'disable') ?? 5) - (t.pending_action || t.id === context.attacker?.id ? 1 : 0);
      t.status_conditions.push({ type: 'disabled', turns_active: 0, is_volatile: true, move: moveName, turns_left: turns } as any);
      result.badges.push(`🔒 ${nameOf(t)}'s ${moveName} was disabled!`);
    }
  }
};
