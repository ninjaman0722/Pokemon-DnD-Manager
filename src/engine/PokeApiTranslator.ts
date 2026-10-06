import type { Rule } from './rules/RuleEvaluator';

/**
 * Translates a PokéAPI move's target to the rule engine's target space.
 */
function translateTarget(pokeApiTarget: string): string {
  if (!pokeApiTarget) return 'target';
  switch (pokeApiTarget) {
    case 'user':
    case 'users-field':
    case 'user-and-allies':
      return 'self';
    case 'all-opponents':
    case 'opponents-field':
      return 'all_enemies';
    case 'all-other-pokemon':
    case 'all-pokemon':
      return 'all_enemies'; // Simplification for now
    default:
      return 'target';
  }
}

/**
 * Translates a PokéAPI ailment string to our status name format.
 */
export function translateAilment(ailment: string): string | null {
  switch (ailment) {
    case 'paralysis': return 'Paralyzed';
    case 'burn': return 'Burned';
    case 'freeze': return 'Frozen';
    case 'poison': return 'Poisoned';
    case 'sleep': return 'Asleep';
    case 'confusion': return 'Confused';
    default: return null;
  }
}

/**
 * Dynamically converts a PokéAPI move object (containing `meta` and `stat_changes`)
 * into our engine's Rule format.
 */
export function translateMoveToRules(pokeApiMove: any): Rule[] {
  if (!pokeApiMove || (!pokeApiMove.meta && !pokeApiMove.stat_changes?.length)) {
    return [];
  }

  const actions: any[] = [];
  const meta = pokeApiMove.meta || {};
  const statChanges = pokeApiMove.stat_changes || [];
  const targetStr = translateTarget(pokeApiMove.target?.name);
  const isSecondary = !!((pokeApiMove.power !== undefined && pokeApiMove.power !== null ? pokeApiMove.power : pokeApiMove.base_power) > 0);

  // 1. Ailment
  if (meta.ailment && meta.ailment.name !== 'none') {
    const statusName = translateAilment(meta.ailment.name);
    if (statusName) {
      // In PokéAPI, a chance of 0 usually implies 100% chance for status moves.
      const chance = meta.ailment_chance > 0 ? meta.ailment_chance : 100;
      actions.push({
        id: 'apply_status',
        parameters: { target: targetStr, status_name: statusName, chance, is_secondary: isSecondary }
      });
    }
  }

  // 2. Stat Changes
  for (const sc of statChanges) {
    const chance = meta.stat_chance > 0 ? meta.stat_chance : 100;
    // Map PokeAPI stat names ('attack', 'special-attack') to our formatted names ('Attack', 'Special Attack')
    const statNameParts = (sc.stat.name || '').split('-');
    const formattedStat = statNameParts.map((p: string) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
    
    if (formattedStat) {
      actions.push({
        id: 'modify_stat',
        parameters: { target: targetStr, stat: formattedStat, stages: sc.change, chance, is_secondary: isSecondary }
      });
    }
  }

  // 3. Flinch
  if (meta.flinch_chance > 0) {
    actions.push({
      id: 'apply_status',
      parameters: { target: targetStr, status_name: 'Flinched', chance: meta.flinch_chance, is_secondary: isSecondary }
    });
  }

  // 4. Healing
  if (meta.healing > 0) {
    actions.push({
      id: 'restore_hp',
      parameters: { target: 'self', heal_type: 'Percent Max HP', amount: meta.healing.toString() }
    });
  }

  // 5. Drain (Lifesteal / Recoil)
  if (meta.drain !== 0) {
    if (meta.drain > 0) {
      // Lifesteal
      actions.push({
        id: 'restore_hp',
        parameters: { target: 'self', heal_type: 'Percent Damage Dealt', amount: meta.drain.toString() }
      });
    } else {
      // Recoil
      actions.push({
        id: 'deal_damage',
        parameters: { target: 'self', damage_type: 'Percent Damage Dealt', amount: Math.abs(meta.drain).toString() }
      });
    }
  }

  if (actions.length === 0) {
    return [];
  }

  // Wrap all extracted actions inside an `on_attack_hit` trigger
  return [
    {
      event: { id: 'on_attack_hit', parameters: { move_type: 'Any' } },
      conditions: [],
      actions
    }
  ];
}
