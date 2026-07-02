import { AbilityMechanics } from '../src/engine/data/abilities';

const functionalActionIds = new Set([
  'deal_damage',
  'restore_hp',
  'modify_stat',
  'apply_status',
  'set_weather',
  'set_terrain',
  'consume_held_item',
  'cure_status',
  'suppress_weather',
  'critical_immunity',
  'ignore_stat_drops',
  'color_change_on_hit',
  'multiply_stat',
  'damp_explosion_block',
  'absorb_damage',
  'intimidate_boost',
  'wonder_guard_shield',
  'multiply_damage',
  'levitate_ground_immune',
  'shield_dust_effect',
  'shadow_tag_trap',
  'block_intimidate',
  'block_status',
  'contact_recoil'
]);

function analyze() {
  const allAbilities = Object.keys(AbilityMechanics);
  const nonFunctional: string[] = [];
  const functional: string[] = [];

  for (const ab of allAbilities) {
    const rules = AbilityMechanics[ab] || [];
    let hasFunction = false;

    for (const rule of rules) {
      for (const action of rule.actions || []) {
        if (functionalActionIds.has(action.id)) {
          hasFunction = true;
          break;
        }
      }
      if (hasFunction) break;
    }

    if (hasFunction) {
      functional.push(ab);
    } else {
      nonFunctional.push(ab);
    }
  }

  console.log(`TOTAL_ABILITIES: ${allAbilities.length}`);
  console.log(`FUNCTIONAL_COUNT: ${functional.length}`);
  console.log(`NON_FUNCTIONAL_COUNT: ${nonFunctional.length}`);
  console.log('--- NON FUNCTIONAL LIST ---');
  console.log(JSON.stringify(nonFunctional));
}

analyze();
