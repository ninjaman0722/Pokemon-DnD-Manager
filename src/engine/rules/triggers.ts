import { AbilityMechanics } from '../data/abilities';
import { ItemMechanics } from '../data/items';
import type { Rule } from './RuleEvaluator';

/** A combatant's ability rules: its campaign ability's rules when it has some, otherwise the official ones. */
export function getAbilityTriggers(c: any): Rule[] {
  const custom = c?.custom_ability?.triggers || c?.ability?.triggers;
  if (custom?.length) return custom;
  const id = (c?.ability_id || '').toLowerCase();
  return (id && AbilityMechanics[id]) || [];
}

/** A combatant's held-item rules (campaign item first, then official). None once the item is consumed. */
export function getItemTriggers(c: any): Rule[] {
  if (!c || c.held_item_consumed) return [];
  const custom = c.custom_held_item?.triggers || c.held_item?.triggers;
  if (custom?.length) return custom;
  const id = (c.held_item_id || '').toLowerCase();
  return (id && ItemMechanics[id]) || [];
}
