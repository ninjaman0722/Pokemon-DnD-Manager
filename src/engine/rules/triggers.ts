import { AbilityMechanics } from '../data/abilities';
import { ItemMechanics } from '../data/items';
import { statusRules } from './ruleHelpers';
import type { Rule } from './RuleEvaluator';

/**
 * Ability flags older homebrew abilities were saved with whose behaviour is now the official ability's rules
 * (CLEANUP_PLAN 3.4): a passive rule holding only such a flag reads as those rules.
 */
const LEGACY_FLAG_ABILITIES: Record<string, string> = {
  harvest_active: 'harvest', healer_active: 'healer', pickup_active: 'pickup', cheek_pouch_active: 'cheek-pouch',
  cheek_pouch: 'cheek-pouch', cud_chew_active: 'cud-chew', cud_chew: 'cud-chew', gluttony_active: 'gluttony',
  prankster_active: 'prankster', gale_wings_active: 'gale-wings', triage_active: 'triage',
  good_as_gold_active: 'good-as-gold', electromorphosis_active: 'electromorphosis'
};
/**
 * Removed flags (CLEANUP_PLAN 3.7) whose replacement is the official ability's passive actions: the flag action is
 * swapped for them, keeping the saved rule's own conditions (a homebrew Flower Gift gated on another species).
 */
const LEGACY_FLAG_ACTIONS: Record<string, string> = {
  corrosion: 'corrosion', corrosion_active: 'corrosion', dancer: 'dancer', dancer_active: 'dancer', disguise: 'disguise',
  disguise_active: 'disguise', early_bird_active: 'early-bird', emergency_exit_active: 'emergency-exit',
  no_guard_active: 'no-guard', flower_veil_active: 'flower-veil', flower_gift_active: 'flower-gift', ripen_active: 'ripen'
};
const passiveActions = (abilityId: string) => (AbilityMechanics[abilityId] || []).filter(r => r.event?.id === 'passive').flatMap(r => r.actions || []);
const isLegacy = (a: any) => LEGACY_FLAG_ABILITIES[a.id] || LEGACY_FLAG_ACTIONS[a.id];
const legacyRules = (rules: Rule[]): Rule[] => !rules.some(r => r.event?.id === 'passive' && r.actions?.some(isLegacy))
  ? rules
  : rules.flatMap(r => {
    if (r.event?.id !== 'passive') return [r];
    const legacy = r.actions?.length === 1 ? LEGACY_FLAG_ABILITIES[r.actions[0].id] : undefined;
    if (legacy) return AbilityMechanics[legacy];
    return [{ ...r, actions: (r.actions || []).flatMap(a => LEGACY_FLAG_ACTIONS[a.id] ? passiveActions(LEGACY_FLAG_ACTIONS[a.id]) : [a]) }];
  });

/** A combatant's ability rules: its campaign ability's rules when it has some, otherwise the official ones. */
export function getAbilityTriggers(c: any): Rule[] {
  const custom = c?.custom_ability?.triggers || c?.ability?.triggers;
  if (custom?.length) return legacyRules(custom);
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
