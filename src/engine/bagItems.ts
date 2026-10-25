// Items a trainer uses from the Bag in battle (Potion, Antidote, Revive, X Attack, Ether...). What an item does is its
// own data: the `on_bag_use` rules of its ItemMechanics entry (official items in data/items.ts, campaign items synced in
// by useHomebrewSync), run with self = the Pokémon it is used on. Using an item takes the user's turn and happens in
// the switch / item bracket, before moves (planTurnActions). PS has no bag items; the games' rules are the reference.
import { ItemMechanics } from './data/items';
import { isTrue, type Rule } from './rules/ruleBasics';
import { getPsMove } from './psMoves';
import { runRules } from './rules/RuleEvaluator';
import { applyRuleUpdates } from './turn/TurnShared';
import type { TurnState } from './turn/turnState';
import { isMajorStatus, logName } from './rules/ruleHelpers';

/** One item used from a trainer's Bag this turn: the page takes one off that trainer's inventory. */
export interface BagItemUse { trainerId: string; itemKey: string }

const slug = (s: unknown) => String(s ?? '').trim().toLowerCase();

/** The item's on_bag_use rules, by its inventory key (a slug such as 'super-potion') or name. */
export function bagItemRules(itemKey: unknown): Rule[] {
  // The registry matches any spelling of the name (engine/data/registry.ts)
  const key = slug(itemKey);
  const rules = (Object.hasOwn(ItemMechanics, key) ? ItemMechanics[key] : undefined) || [];
  return rules.filter(r => r.event?.id === 'on_bag_use');
}

/** Whether an item does anything when used from the Bag (the pickers only offer these for battle use). */
export const isBagItem = (itemKey: unknown) => bagItemRules(itemKey).length > 0;

/**
 * Whether the trainer picks a move for the item (Ether, Max Ether, a homebrew item like them): one of its on_bag_use
 * rules restores PP to `chosen_move` rather than to every move.
 */
export const bagItemPicksMove = (itemKey: unknown) => bagItemRules(itemKey).some(r => (r.actions || []).some(a =>
  a.id === 'restore_pp' && isTrue(a.parameters?.chosen_move) && !isTrue(a.parameters?.all_moves)));

/** A Pokémon's moves with current / max PP, for the Bag's move picker (untracked PP counts as full). */
export function movePPList(p: { moves_details?: Record<string, any>; moveset?: (string | null)[] }): { name: string; pp: number | null; max: number | null }[] {
  const details = p.moves_details || {};
  const names = Object.keys(details).length ? Object.keys(details) : (p.moveset || []).filter((n): n is string => !!n);
  return names.map(name => {
    const m = details[name];
    const max = Number(m?.max_pp ?? getPsMove({ ...m, name })?.pp ?? NaN);
    return { name, max: max > 0 ? max : null, pp: m?.pp ?? (max > 0 ? max : null) };
  });
}

const revives = (r: Rule) => (r.actions || []).some(a => a.id === 'revive');

/**
 * A queued ITEM action: the item's rules on its target (the queued targetId, else the user; a benched party member
 * too). A fainted Pokémon only takes reviving rules, a healthy one only the others. A use that changes nothing
 * "won't have any effect" and the item is kept. The resolver's line for the turn preview is set on `preview`.
 */
export function runBagItem(t: TurnState, actor: any, preview: any): void {
  const { activeStates, combatantsAll, dmOverrides, hpUpdates, nextLogs, session, statStageUpdates, statusUpdates } = t;
  const itemKey = preview.actionDetails?.itemKey;
  const itemName = logName(slug(itemKey)) || 'an item';
  const itemMove = preview.actionDetails?.itemMove ? logName(preview.actionDetails.itemMove) : '';
  const actorName = actor.name || actor.species_id;
  const targetId = preview.actionDetails?.targetId || actor.id;
  let target = activeStates.find((c: any) => c.id === targetId);
  const benched = !target;
  if (!target) {
    const stored = combatantsAll.find((c: any) => c.id === targetId);
    // a copy: combatantsAll are the page's objects; the copy's changes are saved through updatedCombatants
    target = stored ? JSON.parse(JSON.stringify(stored)) : undefined;
  }
  if (!itemKey || !target) {
    preview.resolutionText = `🎒 ${actorName} couldn't use ${itemName}.`;
    nextLogs.push(preview.resolutionText);
    return;
  }
  const targetName = target.name || target.species_id;
  const fainted = !(target.current_hp > 0);
  const rules = bagItemRules(itemKey).filter(r => revives(r) === fainted);
  const snapshot = () => JSON.stringify([target.current_hp, target.status_conditions ?? [], benched ? null : target.stat_stages ?? {},
    target.moves_details ?? {}, session.field_effects ?? {}]);
  const before = snapshot();
  const stagesBefore = target.stat_stages;
  const res = runRules('on_bag_use', rules, { attacker: target, target, user: actor, activeCombatants: activeStates, session, dmOverrides, item: itemKey,
    chosen_move: preview.actionDetails?.itemMove });
  // X items only work on a Pokémon in battle (stat stages reset on switching in)
  if (benched) { target.stat_stages = stagesBefore; delete res.statStageUpdates[target.id]; }
  const logsFrom = nextLogs.length;
  nextLogs.push(`🎒 ${actor.original_trainer || actorName} used ${itemName} on ${targetName}!`);
  if (snapshot() === before) {
    nextLogs.push(`🚫 It won't have any effect.`);
    preview.resolutionText = `🎒 ${itemName} on ${targetName}${itemMove ? `'s ${itemMove}` : ''}: it won't have any effect`;
    return;
  }
  applyRuleUpdates(res, hpUpdates, statusUpdates, statStageUpdates, nextLogs, activeStates);
  if (benched) t.bagTargets.push(target);
  if (actor.owner_id && actor.owner_id !== 'wild') t.bagItemsUsed.push({ trainerId: actor.owner_id, itemKey: String(itemKey) });
  const said = nextLogs.slice(logsFrom + 1);
  preview.resolutionText = `🎒 ${itemName} on ${targetName}${said.length ? `: ${said.join(' ')}` : ''}`;
}

/** What a bag item changed on a Pokémon outside battle: the fields saved on its record. */
export interface OutOfBattleItemResult {
  updates: { current_hp?: number; status_conditions?: any[]; moves_details?: Record<string, any> };
  logs: string[];
}

/**
 * A bag item used between battles (the trainer's bag, the summary's HP and status pickers): the SAME on_bag_use rules
 * as in battle (OUTSIDE.md 6.1), run on a copy of the Pokémon. Only what lasts outside battle counts: HP, major
 * statuses and PP (stat stages, volatiles like confusion or Focus Energy, and side conditions only exist in battle, so
 * X items, Dire Hit and Guard Spec. do nothing here). A fainted Pokémon only takes reviving rules, a conscious one only
 * the others. Returns null when the item has no rules or would change nothing ("It won't have any effect"; not used up).
 */
export function applyBagItemOutOfBattle(pokemon: Record<string, any>, itemKey: unknown, chosenMove?: string): OutOfBattleItemResult | null {
  const fainted = !(Number(pokemon.current_hp) > 0);
  const rules = bagItemRules(itemKey).filter(r => revives(r) === fainted);
  if (!rules.length) return null;
  const majors = (c: any) => (c.status_conditions || []).filter((s: any) => isMajorStatus(s?.type ?? s));
  const target = JSON.parse(JSON.stringify({ ...pokemon, stat_stages: {}, status_conditions: majors(pokemon) }));
  const session = { field_effects: {} };
  const res = runRules('on_bag_use', rules, { attacker: target, target, user: target, activeCombatants: [target], session, dmOverrides: {},
    item: slug(itemKey), chosen_move: chosenMove });
  const updates: OutOfBattleItemResult['updates'] = {};
  const hp = Math.max(0, Math.min(Number(target.max_hp) || 0, Number(res.hpUpdates[target.id] ?? target.current_hp)));
  if (hp !== Number(pokemon.current_hp)) updates.current_hp = hp;
  const statuses = majors({ status_conditions: res.statusUpdates[target.id] ?? target.status_conditions });
  if (JSON.stringify(statuses) !== JSON.stringify(majors(pokemon))) updates.status_conditions = statuses;
  if (JSON.stringify(target.moves_details ?? {}) !== JSON.stringify(pokemon.moves_details ?? {})) updates.moves_details = target.moves_details;
  return Object.keys(updates).length ? { updates, logs: res.logs } : null;
}
