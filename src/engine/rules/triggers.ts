import { AbilityMechanics } from '../data/abilities';
import { ItemMechanics } from '../data/items';
import { statusRules } from './ruleHelpers';
import type { Rule } from './RuleEvaluator';

/** A combatant's ability rules: its campaign ability's rules when it has some, otherwise the official ones. */
export function getAbilityTriggers(c: any): Rule[] {
  const custom = c?.custom_ability?.triggers || c?.ability?.triggers;
  if (custom?.length) return custom;
  const id = (c?.ability_id || '').toLowerCase();
  return (id && AbilityMechanics[id]) || [];
}

/** The rules of every status condition the combatant has. */
export const statusTriggers = (c: any): Rule[] => (c?.status_conditions || []).flatMap((s: any) => statusRules(s?.type || s));
const hasPassive = (rules: Rule[], actionId: string) => rules.some(r => r.event?.id === 'passive' && r.actions?.some(a => a.id === actionId));

function itemRules(c: any): Rule[] {
  const custom = c.custom_held_item?.triggers || c.held_item?.triggers;
  if (custom?.length) return custom;
  const id = (c.held_item_id || '').toLowerCase();
  return (id && ItemMechanics[id]) || [];
}

/**
 * Whether the holder's own item does nothing (PS sim/pokemon.ts ignoringItem): an Embargo-style status
 * (suppress_own_item), or a Klutz-style ability unless the item says ignores_klutz (PS ignoreKlutz: Macho Brace, the
 * Power items) or the ability is switched off by a status (Gastro Acid). Magic Room is checked with the field state.
 */
export function ownItemSuppressed(c: any): boolean {
  if (!c) return false;
  const statuses = statusTriggers(c);
  if (hasPassive(statuses, 'suppress_own_item')) return true;
  if (hasPassive(statuses, 'suppress_ability')) return false;
  return hasPassive(getAbilityTriggers(c), 'suppress_own_item') && !hasPassive(itemRules(c), 'ignores_klutz');
}

/** A combatant's held-item rules (campaign item first, then official). None once the item is consumed or ignored. */
export function getItemTriggers(c: any): Rule[] {
  if (!c || c.held_item_consumed || ownItemSuppressed(c)) return [];
  return itemRules(c);
}

/** Whether the combatant's ability has a passive action, read straight from its rules (no conditions, no suppression). */
export const abilityHas = (c: any, actionId: string) =>
  getAbilityTriggers(c).some(r => r.event?.id === 'passive' && r.actions?.some(a => a.id === actionId));
