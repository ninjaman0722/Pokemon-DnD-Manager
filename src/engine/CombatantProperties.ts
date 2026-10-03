import { evaluateAllConditions, evaluateFormula, RuleEvaluatorRegistry } from './rules/RuleEvaluator';
import { AbilityMechanics } from './data/abilities';
import { ItemMechanics } from './data/items';
import { TrainerSkillMechanics } from './data/skills';
import { WeatherMechanics, TerrainMechanics, RoomMechanics } from './data/fields';
import { MoveMechanics } from './data/MoveMechanics';
import { StatusMechanics } from './data/statuses';
import { TypeEffectiveness } from './TypeDictionary';

export interface TypeInterceptionResult {
  wasAbsorbed: boolean;
  healPercent?: number;
  activateFlag?: string;
  blockedByWonderGuard?: boolean;
}

/**
 * Define all explicit engine property actions here so they can be imported
 * into the RuleDictionary dynamically. This prevents having to update the
 * homebrew engine whenever a new ability property is coded.
 */
export const ENGINE_PROPERTY_ACTIONS: any[] = [
  {
    id: 'immunity',
    label: 'Immunity',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      {
        id: 'immunity_type',
        label: 'Immunity Type',
        type: 'select',
        options: [
          'Critical Hits',
          'Status Conditions',
          'Stat Changes',
          'Indirect/Passive Damage',
          'Opponent Status Moves',
          'Sandstorm Damage',
          'Move Type',
          'Move Attribute',
          'Ability Effects'
        ]
      },
      {
        id: 'status',
        label: 'Status Name',
        type: 'string',
        placeholder: 'e.g. Burn, Sleep, all',
        depends_on: { field: 'immunity_type', value: 'Status Conditions' }
      },
      {
        id: 'stat',
        label: 'Stat Name',
        type: 'select',
        options: ['all', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed', 'Accuracy', 'Evasion'],
        depends_on: { field: 'immunity_type', value: 'Stat Changes' }
      },
      {
        id: 'element_type',
        label: 'Element Type',
        type: 'type_selector',
        depends_on: { field: 'immunity_type', value: 'Move Type' }
      },
      {
        id: 'attribute',
        label: 'Move Attribute',
        type: 'select',
        options: ['Explosions', 'Powder Moves', 'Sound Moves', 'Contact Moves', 'Bullet, Ball, and Bomb Moves', 'Bullet Moves', 'Ball Moves', 'Bomb Moves'],
        depends_on: { field: 'immunity_type', value: 'Move Attribute' }
      },
      {
        id: 'ability_name',
        label: 'Ability Name',
        type: 'string',
        placeholder: 'e.g. Intimidate',
        depends_on: { field: 'immunity_type', value: 'Ability Effects' }
      }
    ]
  },
  {
    id: 'survive_fatal_hit',
    label: 'Survive Fatal Hit (Sturdy)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'bypass_abilities',
    label: 'Bypass Opponent Abilities (Mold Breaker)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'absorb_damage',
    label: 'Absorb Elemental Damage',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      { id: 'type', label: 'Element Type', type: 'type_selector' },
      { id: 'effect', label: 'Absorption Effect', type: 'select', options: ['Heal 25%', 'Power Up Offense', 'Nullify Only'] }
    ]
  },
  {
    id: 'suppress_weather',
    label: 'Suppress Field Weather (Cloud Nine)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'wonder_guard_shield',
    label: 'Wonder Guard Shield',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'shield_dust_effect',
    label: 'Block Secondary Effects (Shield Dust)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'shadow_tag_trap',
    label: 'Trap Opponents (Shadow Tag)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'intimidate_boost',
    label: 'Power Up on Intimidate',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      { id: 'stat', label: 'Stat to Boost', type: 'select', options: ['Attack', 'Speed', 'Sp. Atk'] }
    ]
  },
  {
    id: 'multiply_damage',
    label: 'Multiply Damage Dealt/Taken',
    parameters: [
      { id: 'multiplier', label: 'Multiplier', type: 'number', min: 0.1, max: 10.0, default: 1.0 }
    ]
  },
  {
    id: 'type_change_on_move_use',
    label: 'Type Change on Move Use (Libero/Protean)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'skip_every_other_turn',
    label: 'Loaf Around Every Other Turn (Truant)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'comatose_status_treatment',
    label: 'Comatose Status Treatment',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'multi_hit_parental_bond',
    label: 'Parental Bond (Hit twice)',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      { id: 'second_hit_multiplier', label: 'Second Hit Multiplier', type: 'number', min: 0, max: 10, default: 0.25 }
    ]
  },
  {
    id: 'perish_body_contact_trigger',
    label: 'Perish Body (Contact triggers Perish Song)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'illusion_on_entry',
    label: 'Illusion Disguise on Entry',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'type_changes_with_terrain',
    label: 'Type Changes with Terrain (Mimicry)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'multiply_stat_stages',
    label: 'Multiply Stat Stages (Contrary/Simple)',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      { id: 'multiplier', label: 'Multiplier', type: 'number', min: -10, max: 10, default: 1.0 }
    ]
  },
  {
    id: 'modify_status_damage',
    label: 'Modify Status Damage (Heatproof)',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      { id: 'status_name', label: 'Status Name', type: 'string', placeholder: 'e.g. burn' },
      { id: 'multiplier', label: 'Multiplier', type: 'number', min: 0, max: 10, default: 0.5 }
    ]
  },
  {
    id: 'ignore_status_effect',
    label: 'Ignore Status Effect Penalty (Guts)',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      { id: 'status', label: 'Status Name', type: 'string', placeholder: 'e.g. burn' },
      { id: 'effect', label: 'Effect to Ignore', type: 'string', placeholder: 'e.g. attack_penalty' }
    ]
  },
  {
    id: 'poison_heal',
    label: 'Heal from Poison (Poison Heal)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'regenerator_heal',
    label: 'Heal on Switch Out (Regenerator)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'shed_skin_cure',
    label: 'Chance to Cure Status (Shed Skin)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'soundproof_immunity',
    label: 'Immunity to Sound Moves (Soundproof)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'ignore_target_stat_stages',
    label: 'Ignore Target Stat Stages (Unaware)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'color_change_on_hit',
    label: 'Color Change on Hit',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'suction_cups_anchored',
    label: 'Suction Cups Anchored (Immune to Phasing)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'block_forced_switch',
    label: 'Block Forced Switch-Out (Guard Dog/Suction Cups)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'choice_lock',
    label: 'Lock into first selected move (Choice Item/Gorilla Tactics)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'modify_stab_multiplier',
    label: 'Modify STAB Multiplier (Adaptability)',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      { id: 'multiplier', label: 'STAB Multiplier', type: 'number', min: 1.0, max: 10.0, default: 2.0 }
    ]
  },
  {
    id: 'block_berry_consumption',
    label: 'Block Berry Consumption (Unnerve / As One)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'bulletproof_immunity',
    label: 'Immunity to Bullet/Ball/Bomb Moves (Bulletproof)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'convert_move_type',
    label: 'Convert Move Type ("Ate" Abilities)',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      { id: 'from_type', label: 'From Type', type: 'type_selector' },
      { id: 'to_type', label: 'To Type', type: 'type_selector' }
    ]
  },
  {
    id: 'apply_aura',
    label: 'Apply Damage Aura',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      { id: 'move_type', label: 'Move Type', type: 'type_selector' },
      { id: 'multiplier', label: 'Damage Multiplier', type: 'number', min: 0.1, max: 10.0, default: 1.33 }
    ]
  },
  {
    id: 'aura_break',
    label: 'Aura Break (Invert/Negate/Scale Field Auras)',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      { id: 'target_aura_type', label: 'Target Aura Type', type: 'type_selector', default: 'all' },
      { id: 'effect', label: 'Aura Break Effect', type: 'select', options: ['Invert', 'Negate', 'Scale'], default: 'Invert' },
      { id: 'scale_factor', label: 'Scale Factor (for Scale effect)', type: 'number', min: -10.0, max: 10.0, default: 1.0 }
    ]
  },
  {
    id: 'no_guard_active',
    label: 'No Guard Active',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'stat_aura',
    label: 'Stat Aura (Ruin / Boost)',
    parameters: [
      { id: 'target', label: 'Who is affected', type: 'select', options: ['all-other-combatants', 'all-foes', 'all-allies', 'all'], default: 'all-other-combatants' },
      { id: 'stat', label: 'Stat Name', type: 'select', options: ['Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'] },
      { id: 'multiplier', label: 'Multiplier', type: 'number', min: 0.1, max: 10.0, default: 0.75, step: 0.05 },
      { id: 'exclude_same_ability', label: 'Exempt Same Ability', type: 'boolean', default: true },
      { id: 'wonder_room_swap', label: 'Wonder Room Swap (Def/Sp.Def)', type: 'boolean', default: true }
    ]
  },
  {
    id: 'cud_chew_active',
    label: 'Cud Chew Active',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'dry_skin_active',
    label: 'Dry Skin Active',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'electromorphosis_active',
    label: 'Electromorphosis Active',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'emergency_exit_active',
    label: 'Emergency Exit Active',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'flower_gift_active',
    label: 'Flower Gift Active',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'flower_veil_active',
    label: 'Flower Veil Active',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'friend_guard_active',
    label: 'Friend Guard Active',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'gale_wings_active',
    label: 'Gale Wings Active',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'good_as_gold_active',
    label: 'Good As Gold Active',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'harvest_active',
    label: 'Harvest Active',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'healer_active',
    label: 'Healer Active',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  }
];

function isMagicRoomActive(state: any): boolean {
  if (!state) return false;
  const session = state.session || state;
  const room = (state?.battleEngine?.room || session?.field_effects?.room || session?.room || '').toLowerCase();
  if (room) {
    const rules = RoomMechanics[room] || [];
    for (const rule of rules) {
      if (rule.event?.id === 'passive') {
        const context = { session, battleEngine: state.battleEngine || state, ...state };
        if (evaluateAllConditions(rule.conditions, {} as any, context)) {
          for (const action of rule.actions) {
            if (action.id === 'suppress_held_items') {
              return true;
            }
          }
        }
      }
    }
  }
  return false;
}

function isWonderRoomActive(state: any): boolean {
  if (!state) return false;
  const session = state.session || state;
  const room = (state?.battleEngine?.room || session?.field_effects?.room || session?.room || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return room.includes('wonderroom');
}

/**
 * Helper to dynamically check if a combatant's ability or held item grants a specific engine property
 * via a 'passive' event trigger that passes its conditions.
 */
const ACTION_TO_PROPERTY_MAP: Record<string, string> = {
  'suppress_weather': 'suppresses_weather',
  'suppresses_weather': 'suppresses_weather',
  'critical_immunity': 'critical_immunity',
  'survive_fatal_hit': 'sturdy_survival',
  'sturdy_survival': 'sturdy_survival',
  'sandstorm_immune': 'sandstorm_immune',
  'shield_dust_effect': 'shield_dust_effect',
  'shadow_tag_trap': 'shadow_tag_trap',
  'trap_opponents': 'shadow_tag_trap',
  'suction_cups_anchored': 'suction_cups_anchored',
  'choice_lock': 'choice_lock_active',
  'block_forced_switch': 'block_forced_switch',
  'damp_explosion_block': 'damp_explosion_block',
  'levitate_ground_immune': 'levitate_ground_immune',
  'bypass_abilities': 'bypass_abilities',
  'magic_guard': 'magic_guard',
  'status_move_immunity': 'status_move_immunity',
  'powder_immunity': 'powder_immunity',
  'type_change_on_move_use': 'type_change_on_move_use',
  'skip_every_other_turn': 'skip_every_other_turn',
  'comatose_status_treatment': 'comatose_status_treatment',
  'multi_hit_parental_bond': 'multi_hit_parental_bond',
  'perish_body_contact_trigger': 'perish_body_contact_trigger',
  'illusion_on_entry': 'illusion_on_entry',
  'type_changes_with_terrain': 'type_changes_with_terrain',
  'copy_ally_stat_stages': 'copy_ally_stat_stages',
  'copy_ability_on_ally_faint': 'copy_ability_on_ally_faint',
  'ignore_status_effect': 'ignore_status_effect',
  'poison_heal': 'poison_heal',
  'regenerator_heal': 'regenerator_heal',
  'shed_skin_cure': 'shed_skin_cure',
  'soundproof_immunity': 'soundproof_immunity',
  'ignore_target_stat_stages': 'ignore_target_stat_stages',
  'multiply_stat_stages': 'multiply_stat_stages',
  'modify_status_damage': 'modify_status_damage',
  'modify_stab_multiplier': 'modify_stab_multiplier',
  'block_berry_consumption': 'block_berry_consumption',
  'bulletproof_immunity': 'bulletproof_immunity',
  'bullet_move_immunity': 'bullet_move_immunity',
  'ball_move_immunity': 'ball_move_immunity',
  'bomb_move_immunity': 'bomb_move_immunity',
  'convert_move_type': 'convert_move_type',
  'apply_aura': 'apply_aura',
  'aura_break': 'aura_break',
  'no_guard_active': 'no_guard_active',
  'early_bird_active': 'early_bird_active',
  'electromorphosis_active': 'electromorphosis_active',
  'emergency_exit_active': 'emergency_exit_active',
  'flower_gift_active': 'flower_gift_active',
  'flower_veil_active': 'flower_veil_active',
  'good_as_gold_active': 'good_as_gold_active',
  'harvest_active': 'harvest_active',
  'healer_active': 'healer_active',
  'gale_wings_active': 'gale_wings_active',
  'guard_dog_active': 'guard_dog_active',
  'friend_guard_active': 'friend_guard_active',
  'dry_skin_active': 'dry_skin_active'
};

export function getPassiveActionParameters(combatant: any, state: any, actionId: string): any[] {
  if (!combatant) return [];
  const results: any[] = [];
  
  // 1. Ability triggers
  const abId = combatant.ability_id?.toLowerCase() || '';
  const fallbackAbTriggers = abId ? (AbilityMechanics[abId] || []) : [];
  const abTriggers = combatant.custom_ability?.triggers || combatant.ability?.triggers || fallbackAbTriggers;

  // 2. Held item triggers
  const itemsSuppressed = isMagicRoomActive(state);
  const includeItems = !combatant.held_item_consumed && !itemsSuppressed;
  const itemId = combatant.held_item_id?.toLowerCase() || '';
  const fallbackItemTriggers = itemId ? (ItemMechanics[itemId] || []) : [];
  const itemTriggers = combatant.custom_held_item?.triggers || combatant.held_item?.triggers || fallbackItemTriggers;

  const allTriggers = [
    ...(abTriggers || []),
    ...(includeItems ? (itemTriggers || []) : [])
  ];

  for (const rule of allTriggers) {
    if (rule.event?.id === 'passive') {
      const baseContext = state ? (state.battleEngine ? state : { battleEngine: state }) : { battleEngine: {} };
      const evalContext = {
        attacker: combatant,
        target: baseContext.target || baseContext.defender,
        defender: baseContext.defender || baseContext.target,
        ...baseContext,
        isEvaluatingPassive: true
      };
      if (evaluateAllConditions(rule.conditions, combatant, evalContext)) {
        for (const action of rule.actions || []) {
          if (action.id === actionId) {
            results.push({
              parameters: action.parameters,
              source: combatant.held_item_id && includeItems && itemTriggers.includes(rule) ? 'item' : 'ability',
              sourceId: combatant.held_item_id && includeItems && itemTriggers.includes(rule) ? combatant.held_item_id : combatant.ability_id,
              sourceName: combatant.held_item_id && includeItems && itemTriggers.includes(rule) ? (combatant.held_item?.name || formatAbilityName(combatant.held_item_id)) : (combatant.ability?.name || combatant.custom_ability?.name || formatAbilityName(combatant.ability_id))
            });
          }
        }
      }
    }
  }
  return results;
}


export function checkDynamicProperty(
  combatant: any, 
  state: any, 
  actionId: string, 
  expectedParams?: Record<string, any>, 
  customContext?: Record<string, any>
): boolean {
  if (!combatant) return false;

  // Direct property check on ability / custom_ability / held_item / custom_held_item
  const propName = ACTION_TO_PROPERTY_MAP[actionId];
  if (propName) {
    if (combatant.ability?.[propName] !== undefined && combatant.ability[propName] !== false) return true;
    if (combatant.custom_ability?.[propName] !== undefined && combatant.custom_ability[propName] !== false) return true;
    if (!combatant.held_item_consumed && !isMagicRoomActive(state)) {
      if (combatant.held_item?.[propName] !== undefined && combatant.held_item[propName] !== false) return true;
      if (combatant.custom_held_item?.[propName] !== undefined && combatant.custom_held_item[propName] !== false) return true;
    }
  }

  // Direct array checks for status_immunities
  if (actionId.startsWith('status_immunity_')) {
    const targetStatus = actionId.replace('status_immunity_', '').toLowerCase();
    const normalizeStatus = (s: string) => {
      const map: Record<string, string> = {
        'asleep': 'sleep',
        'paralyzed': 'paralysis',
        'poisoned': 'poison',
        'confused': 'confusion',
        'infatuated': 'infatuation',
        'taunted': 'taunt'
      };
      const val = s.trim().toLowerCase();
      return map[val] || val;
    };
    const checkArray = (arr: any) => {
      if (!Array.isArray(arr)) return false;
      return arr.some(x => {
        const valStr = String(x).toLowerCase();
        return valStr === 'all' || normalizeStatus(valStr) === normalizeStatus(targetStatus);
      });
    };
    if (checkArray(combatant.ability?.status_immunities)) return true;
    if (checkArray(combatant.custom_ability?.status_immunities)) return true;
    if (!combatant.held_item_consumed && !isMagicRoomActive(state)) {
      if (checkArray(combatant.held_item?.status_immunities)) return true;
      if (checkArray(combatant.custom_held_item?.status_immunities)) return true;
    }
  }

  // Direct checks for stat_drop_immunity (boolean or array of strings)
  if (actionId.startsWith('stat_drop_immunity_') || actionId === 'stat_drop_immunity_all') {
    const targetStat = actionId === 'stat_drop_immunity_all' ? 'all' : actionId.replace('stat_drop_immunity_', '').toLowerCase().replace(/[^a-z]/g, '');
    const checkDropImmunity = (val: any) => {
      if (val === true) return true;
      if (Array.isArray(val)) {
        return val.some(x => {
          const s = String(x).toLowerCase().replace(/[^a-z]/g, '');
          return s === 'all' || s === targetStat;
        });
      }
      return false;
    };
    if (checkDropImmunity(combatant.ability?.stat_drop_immunity)) return true;
    if (checkDropImmunity(combatant.custom_ability?.stat_drop_immunity)) return true;
    if (!combatant.held_item_consumed && !isMagicRoomActive(state)) {
      if (checkDropImmunity(combatant.held_item?.stat_drop_immunity)) return true;
      if (checkDropImmunity(combatant.custom_held_item?.stat_drop_immunity)) return true;
    }
  }

  // Direct check for block_intimidate
  if (actionId === 'block_intimidate') {
    if (combatant.ability?.block_intimidate === true) return true;
    if (combatant.custom_ability?.block_intimidate === true) return true;
    if (!combatant.held_item_consumed && !isMagicRoomActive(state)) {
      if (combatant.held_item?.block_intimidate === true) return true;
      if (combatant.custom_held_item?.block_intimidate === true) return true;
    }
  }

  // Direct check for intimidate_boost
  if (actionId.startsWith('intimidate_boost_')) {
    const targetStat = actionId.replace('intimidate_boost_', '').toLowerCase().replace(/[^a-z]/g, '');
    const checkBoost = (val: any) => {
      if (typeof val === 'string') {
        return val.toLowerCase().replace(/[^a-z]/g, '') === targetStat;
      }
      return false;
    };
    if (checkBoost(combatant.ability?.intimidate_boost)) return true;
    if (checkBoost(combatant.custom_ability?.intimidate_boost)) return true;
    if (!combatant.held_item_consumed && !isMagicRoomActive(state)) {
      if (checkBoost(combatant.held_item?.intimidate_boost)) return true;
      if (checkBoost(combatant.custom_held_item?.intimidate_boost)) return true;
    }
  }
  
  // 1. Ability triggers
  const abId = combatant.ability_id?.toLowerCase() || '';
  const abilityStatusConditions = combatant.status_conditions || [];

  // Check if Neutralizing Gas is active on the field (excluding this combatant)
  const isNeutralizingGasActive = state?.battleEngine?.combatants?.some((c: any) => 
    c.current_hp > 0 && 
    c.id !== combatant.id && 
    (c.ability_id?.toLowerCase() === 'neutralizing-gas' || c.custom_ability?.name?.toLowerCase() === 'neutralizing-gas')
  ) || state?.combatants?.some((c: any) => 
    c.current_hp > 0 && 
    c.id !== combatant.id && 
    (c.ability_id?.toLowerCase() === 'neutralizing-gas' || c.custom_ability?.name?.toLowerCase() === 'neutralizing-gas')
  );

  const isAbilitySuppressed = (
    abilityStatusConditions.some((s: any) => 
      ['gastro-acid', 'ability-suppressed', 'core-enforcer'].includes((s.type || s || '').toLowerCase())
    ) || 
    (isNeutralizingGasActive && abId !== 'neutralizing-gas')
  ) && abId !== 'battle-bond';

  const fallbackAbTriggers = abId ? (AbilityMechanics[abId] || []) : [];
  const abTriggers = isAbilitySuppressed ? [] : (combatant.custom_ability?.triggers || combatant.ability?.triggers || fallbackAbTriggers);

  // 2. Held item triggers
  const itemsSuppressed = isMagicRoomActive(state);
  const includeItems = !combatant.held_item_consumed && !itemsSuppressed;
  const itemId = combatant.held_item_id?.toLowerCase() || '';
  const fallbackItemTriggers = itemId ? (ItemMechanics[itemId] || []) : [];
  const itemTriggers = combatant.custom_held_item?.triggers || combatant.held_item?.triggers || fallbackItemTriggers;

  // 3. Trainer Skill/Perk triggers
  const trainerPerks = combatant.active_perks || [];
  const skillTriggers = trainerPerks.flatMap((perkName: string) => {
    const key = perkName.toLowerCase();
    return TrainerSkillMechanics[key] || [];
  });

  // 4. Status condition triggers
  const statusConditions = combatant.status_conditions || [];
  const statusTriggers = statusConditions.flatMap((cond: any) => {
    const type = (cond.type || cond || '').toLowerCase();
    return StatusMechanics[type] || [];
  });

  // 5. Boss status triggers
  const isBossTarget = isRaidBoss(combatant, state);
  const bossTriggers = isBossTarget ? (StatusMechanics["boss"] || []) : [];

  // 6. Weather & Terrain & Room passive triggers
  const weather = (state?.battleEngine?.weather || state?.session?.field_effects?.weather || state?.weather || '').toLowerCase();
  const weatherTriggers = weather ? (WeatherMechanics[weather] || []) : [];

  const terrain = (state?.battleEngine?.terrain || state?.session?.field_effects?.terrain || state?.terrain || '').toLowerCase();
  const terrainTriggers = terrain ? (TerrainMechanics[terrain] || []) : [];

  const roomName = (state?.battleEngine?.room || state?.session?.field_effects?.room || state?.room || '').toLowerCase();
  const roomTriggers = roomName ? (RoomMechanics[roomName] || []) : [];

  const allTriggers = [
    ...(abTriggers || []),
    ...(includeItems ? (itemTriggers || []) : []),
    ...(skillTriggers || []),
    ...(statusTriggers || []),
    ...(bossTriggers || []),
    ...(weatherTriggers || []),
    ...(terrainTriggers || []),
    ...(roomTriggers || [])
  ];
  if (allTriggers.length === 0) return false;

  for (const rule of allTriggers) {
    if (rule.event?.id === 'passive') {
      // Pre-screen if this rule contains any action that could match actionId
      let hasMatchingAction = false;
      for (const action of rule.actions || []) {
        if (action.id === actionId) {
          hasMatchingAction = true;
          break;
        }
        if (action.id === 'block_status' && actionId.startsWith('status_immunity_')) {
          const statusParam = (action.parameters?.status || '').toLowerCase();
          if (statusParam === 'all') {
            hasMatchingAction = true;
            break;
          }
          const cleanActionId = actionId.replace('status_immunity_', '').toLowerCase();
          const normalizeStatus = (s: string) => {
            const map: Record<string, string> = {
              'asleep': 'sleep',
              'paralyzed': 'paralysis',
              'poisoned': 'poison',
              'confused': 'confusion',
              'infatuated': 'infatuation',
              'taunted': 'taunt'
            };
            const val = s.trim().toLowerCase();
            return map[val] || val;
          };
          if (normalizeStatus(statusParam) === normalizeStatus(cleanActionId)) {
            hasMatchingAction = true;
            break;
          }
        }
        if (action.id === 'ignore_stat_drops') {
          const statParam = (action.parameters?.stat || '').toLowerCase();
          if (actionId === 'stat_drop_immunity_all') {
            if (statParam === 'all') {
              hasMatchingAction = true;
              break;
            }
          } else if (actionId.startsWith('stat_drop_immunity_')) {
            const targetStat = actionId.replace('stat_drop_immunity_', '').toLowerCase();
            if (statParam === 'all' || statParam === targetStat) {
              hasMatchingAction = true;
              break;
            }
          }
        }
        if (action.id === 'immunity') {
          const type = (action.parameters?.immunity_type || '').toLowerCase();
          if (type === 'critical hits' && actionId === 'critical_immunity') {
            hasMatchingAction = true;
            break;
          }
          if (type === 'status conditions' && actionId.startsWith('status_immunity_')) {
            const statusParam = (action.parameters?.status || '').toLowerCase();
            if (statusParam === 'all') {
              hasMatchingAction = true;
              break;
            }
            const cleanActionId = actionId.replace('status_immunity_', '').toLowerCase();
            const normalizeStatus = (s: string) => {
              const map: Record<string, string> = {
                'asleep': 'sleep',
                'paralyzed': 'paralysis',
                'poisoned': 'poison',
                'confused': 'confusion',
                'infatuated': 'infatuation',
                'taunted': 'taunt'
              };
              const val = s.trim().toLowerCase();
              return map[val] || val;
            };
            if (normalizeStatus(statusParam) === normalizeStatus(cleanActionId)) {
              hasMatchingAction = true;
              break;
            }
          }
          if (type === 'stat changes') {
            const statParam = (action.parameters?.stat || '').toLowerCase();
            if (actionId === 'stat_drop_immunity_all') {
              if (statParam === 'all') {
                hasMatchingAction = true;
                break;
              }
            } else if (actionId.startsWith('stat_drop_immunity_')) {
              const targetStat = actionId.replace('stat_drop_immunity_', '').toLowerCase();
              if (statParam === 'all' || statParam === targetStat) {
                hasMatchingAction = true;
                break;
              }
            }
          }
          if (type === 'indirect/passive damage' && actionId === 'magic_guard') {
            hasMatchingAction = true;
            break;
          }
          if (type === 'opponent status moves' && actionId === 'status_move_immunity') {
            hasMatchingAction = true;
            break;
          }
          if ((type === 'powder moves' || (type === 'move attribute' && (action.parameters?.attribute || '').toLowerCase() === 'powder moves')) && actionId === 'powder_immunity') {
            hasMatchingAction = true;
            break;
          }
          if ((type === 'ground moves' || (type === 'move type' && (action.parameters?.element_type || '').toLowerCase() === 'ground')) && actionId === 'levitate_ground_immune') {
            hasMatchingAction = true;
            break;
          }
          if (type === 'sandstorm damage' && actionId === 'sandstorm_immune') {
            hasMatchingAction = true;
            break;
          }
          if ((type === 'explosions' || (type === 'move attribute' && (action.parameters?.attribute || '').toLowerCase() === 'explosions')) && actionId === 'damp_explosion_block') {
            hasMatchingAction = true;
            break;
          }
          if ((type === 'bulletproof' || (type === 'move attribute' && ['bullet, ball, and bomb moves', 'bullet/ball/bomb moves', 'bulletproof'].includes((action.parameters?.attribute || '').toLowerCase()))) && actionId === 'bulletproof_immunity') {
            hasMatchingAction = true;
            break;
          }
          if (type === 'move attribute') {
            const attr = (action.parameters?.attribute || '').toLowerCase();
            if (attr === 'bullet moves' && actionId === 'bullet_move_immunity') {
              hasMatchingAction = true;
              break;
            }
            if (attr === 'ball moves' && actionId === 'ball_move_immunity') {
              hasMatchingAction = true;
              break;
            }
            if (attr === 'bomb moves' && actionId === 'bomb_move_immunity') {
              hasMatchingAction = true;
              break;
            }
          }
          if ((type === 'intimidate' || (type === 'ability effects' && (action.parameters?.ability_name || '').toLowerCase() === 'intimidate')) && actionId === 'block_intimidate') {
            hasMatchingAction = true;
            break;
          }
        }
        if (action.id === 'intimidate_boost' && actionId.startsWith('intimidate_boost_')) {
          const statParam = (action.parameters?.stat || '').toLowerCase().replace(/[^a-z]/g, '');
          const targetStat = actionId.replace('intimidate_boost_', '').toLowerCase().replace(/[^a-z]/g, '');
          if (statParam === targetStat) {
            hasMatchingAction = true;
            break;
          }
        }
      }

      if (!hasMatchingAction) {
        continue;
      }

      const baseContext = state ? (state.battleEngine ? state : { battleEngine: state }) : { battleEngine: {} };
      const context = {
        attacker: combatant,
        target: baseContext.target || baseContext.defender,
        defender: baseContext.defender || baseContext.target,
        move: baseContext.move,
        ...baseContext,
        ...customContext,
        isEvaluatingPassive: true
      };
      if (evaluateAllConditions(rule.conditions, combatant, context)) {
        for (const action of rule.actions || []) {
          let matched = false;
          let paramsToCheck = action.parameters;

          // 1. Direct ID match
          if (action.id === actionId) {
            matched = true;
          }
          else if (action.id === 'immunity') {
            const type = (action.parameters?.immunity_type || '').toLowerCase();
            if (type === 'critical hits' && actionId === 'critical_immunity') {
              matched = true;
            } else if (type === 'status conditions' && actionId.startsWith('status_immunity_')) {
              const statusParam = (action.parameters?.status || '').toLowerCase();
              if (statusParam === 'all') {
                matched = true;
                paramsToCheck = { ...action.parameters };
                delete paramsToCheck.status;
                delete paramsToCheck.immunity_type;
              } else {
                const cleanActionId = actionId.replace('status_immunity_', '').toLowerCase();
                const normalizeStatus = (s: string) => {
                  const map: Record<string, string> = {
                    'asleep': 'sleep',
                    'paralyzed': 'paralysis',
                    'poisoned': 'poison',
                    'confused': 'confusion',
                    'infatuated': 'infatuation',
                    'taunted': 'taunt'
                  };
                  const val = s.trim().toLowerCase();
                  return map[val] || val;
                };
                if (normalizeStatus(statusParam) === normalizeStatus(cleanActionId)) {
                  matched = true;
                  paramsToCheck = { ...action.parameters };
                  delete paramsToCheck.status;
                  delete paramsToCheck.immunity_type;
                }
              }
            } else if (type === 'stat changes') {
              const statParam = (action.parameters?.stat || '').toLowerCase();
              if (actionId === 'stat_drop_immunity_all') {
                if (statParam === 'all') {
                  matched = true;
                }
              } else if (actionId.startsWith('stat_drop_immunity_')) {
                const targetStat = actionId.replace('stat_drop_immunity_', '').toLowerCase();
                if (statParam === 'all' || statParam === targetStat) {
                  matched = true;
                  paramsToCheck = { ...action.parameters };
                  delete paramsToCheck.stat;
                  delete paramsToCheck.immunity_type;
                }
              }
            } else if (type === 'indirect/passive damage' && actionId === 'magic_guard') {
              matched = true;
            } else if (type === 'opponent status moves' && actionId === 'status_move_immunity') {
              matched = true;
            } else if ((type === 'powder moves' || (type === 'move attribute' && (action.parameters?.attribute || '').toLowerCase() === 'powder moves')) && actionId === 'powder_immunity') {
              matched = true;
            } else if ((type === 'ground moves' || (type === 'move type' && (action.parameters?.element_type || '').toLowerCase() === 'ground')) && actionId === 'levitate_ground_immune') {
              matched = true;
            } else if (type === 'sandstorm damage' && actionId === 'sandstorm_immune') {
              matched = true;
            } else if ((type === 'explosions' || (type === 'move attribute' && (action.parameters?.attribute || '').toLowerCase() === 'explosions')) && actionId === 'damp_explosion_block') {
              matched = true;
            } else if ((type === 'bulletproof' || (type === 'move attribute' && ['bullet, ball, and bomb moves', 'bullet/ball/bomb moves', 'bulletproof'].includes((action.parameters?.attribute || '').toLowerCase()))) && actionId === 'bulletproof_immunity') {
              matched = true;
            } else if (type === 'move attribute' && (action.parameters?.attribute || '').toLowerCase() === 'bullet moves' && actionId === 'bullet_move_immunity') {
              matched = true;
            } else if (type === 'move attribute' && (action.parameters?.attribute || '').toLowerCase() === 'ball moves' && actionId === 'ball_move_immunity') {
              matched = true;
            } else if (type === 'move attribute' && (action.parameters?.attribute || '').toLowerCase() === 'bomb moves' && actionId === 'bomb_move_immunity') {
              matched = true;
            } else if ((type === 'intimidate' || (type === 'ability effects' && (action.parameters?.ability_name || '').toLowerCase() === 'intimidate')) && actionId === 'block_intimidate') {
              matched = true;
            }
          }
          // 2. block_status mapping (action.id is 'block_status', actionId is 'status_immunity_XXX')
          else if (action.id === 'block_status' && actionId.startsWith('status_immunity_')) {
            const statusParam = (action.parameters?.status || '').toLowerCase();
            if (statusParam === 'all') {
              matched = true;
              paramsToCheck = { ...action.parameters };
              delete paramsToCheck.status;
            } else {
              const cleanActionId = actionId.replace('status_immunity_', '').toLowerCase();
              const normalizeStatus = (s: string) => {
                const map: Record<string, string> = {
                  'asleep': 'sleep',
                  'paralyzed': 'paralysis',
                  'poisoned': 'poison',
                  'confused': 'confusion',
                  'infatuated': 'infatuation',
                  'taunted': 'taunt'
                };
                const val = s.trim().toLowerCase();
                return map[val] || val;
              };
              if (normalizeStatus(statusParam) === normalizeStatus(cleanActionId)) {
                matched = true;
                paramsToCheck = { ...action.parameters };
                delete paramsToCheck.status;
              }
            }
          }
          // 4. ignore_stat_drops mapping (action.id is 'ignore_stat_drops', actionId is 'stat_drop_immunity_all' or 'stat_drop_immunity_XXX')
          else if (action.id === 'ignore_stat_drops') {
            const statParam = (action.parameters?.stat || '').toLowerCase();
            if (actionId === 'stat_drop_immunity_all') {
              if (statParam === 'all') {
                matched = true;
              }
            } else if (actionId.startsWith('stat_drop_immunity_')) {
              const targetStat = actionId.replace('stat_drop_immunity_', '').toLowerCase();
              if (statParam === 'all' || statParam === targetStat) {
                matched = true;
              }
            }
          }
          // 5. intimidate_boost mapping (action.id is 'intimidate_boost', actionId is 'intimidate_boost_XXX')
          else if (action.id === 'intimidate_boost' && actionId.startsWith('intimidate_boost_')) {
            const statParam = (action.parameters?.stat || '').toLowerCase().replace(/[^a-z]/g, '');
            const targetStat = actionId.replace('intimidate_boost_', '').toLowerCase().replace(/[^a-z]/g, '');
            if (statParam === targetStat) {
              matched = true;
            }
          }

          if (matched) {
            // Check parameters if specified
            if (expectedParams) {
              let match = true;
              for (const [k, v] of Object.entries(expectedParams)) {
                // Ignore case and special characters for things like 'Sp. Atk' vs 'special-attack'
                const normalize = (str: string) => String(str || '').toLowerCase().replace(/[^a-z]/g, '');
                if (normalize(paramsToCheck?.[k]) !== normalize(v)) {
                  match = false;
                  break;
                }
              }
              if (match) return true;
            } else {
              return true;
            }
          }
        }
      }
    }
  }
  return false;
}

/**
 * Extracts a dynamic stat multiplier (e.g., Huge Power) from 'multiply_stat' actions on passive triggers.
 */
export function getPassiveStatMultiplier(combatant: any, state: any, statName: string): number {
  if (!combatant) return 1;
  
  let finalMultiplier = 1;

  // 1. Check ability triggers
  const abId = combatant.ability_id?.toLowerCase() || '';
  const fallbackAbTriggers = abId ? (AbilityMechanics[abId] || []) : [];
  const abTriggers = combatant.custom_ability?.triggers || combatant.ability?.triggers || fallbackAbTriggers;

  // 2. Check held item triggers
  const itemsSuppressed = isMagicRoomActive(state);
  const includeItems = !combatant.held_item_consumed && !itemsSuppressed;
  const itemId = combatant.held_item_id?.toLowerCase() || '';
  const fallbackItemTriggers = itemId ? (ItemMechanics[itemId] || []) : [];
  const itemTriggers = combatant.custom_held_item?.triggers || combatant.held_item?.triggers || fallbackItemTriggers;

  // 3. Status condition triggers
  const statusConditions = combatant.status_conditions || [];
  const statusTriggers = statusConditions.flatMap((cond: any) => {
    const type = (cond.type || cond || '').toLowerCase();
    return StatusMechanics[type] || [];
  });

  const allTriggers = [
    ...(abTriggers || []), 
    ...(includeItems ? (itemTriggers || []) : []),
    ...(statusTriggers || [])
  ];

  for (const rule of allTriggers) {
    if (rule.event?.id === 'passive') {
      const context = state ? { battleEngine: state.battleEngine || state, ...state } : { battleEngine: {} };
      if (evaluateAllConditions(rule.conditions, combatant, context)) {
        for (const action of rule.actions || []) {
          // RuleDictionary stat names are 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'
          // Internal stat names are 'attack', 'defense', 'special-attack', 'special-defense', 'speed'
          if (action.id === 'multiply_stat') {
            const normalize = (s: string) => {
              const val = s.toLowerCase().trim();
              if (val === 'special-attack' || val === 'special_attack' || val === 'sp. atk' || val === 'sp-atk' || val === 'sp.atk' || val === 'special attack') {
                return 'spatk';
              }
              if (val === 'special-defense' || val === 'special_defense' || val === 'sp. def' || val === 'sp-def' || val === 'sp.def' || val === 'special defense') {
                return 'spdef';
              }
              return val.replace(/[^a-z]/g, '');
            };

            const t1 = normalize(action.parameters?.stat || '');
            const t2 = normalize(statName);

            if (t1 === t2 && action.parameters?.multiplier !== undefined) {
              const multVal = evaluateFormula(String(action.parameters.multiplier), combatant, undefined, context, true);
              finalMultiplier *= multVal;
            }
          }
        }
      }
    }
  }

  // 4. Check passive stat auras from OTHER combatants
  const engine = state?.battleEngine || state;
  const combatants = (engine?.combatants || []) as any[];
  const otherActiveCombatants = combatants.filter(c => c.id !== combatant.id && c.current_hp > 0);
  const normalizedStatName = statName.toLowerCase().replace(/[\s_-]+/g, '');

  const appliedAbilitiesForStat = new Set<string>();

  for (const other of otherActiveCombatants) {
    const abId = (other.ability_id || '').toLowerCase().trim();
    const abTriggers = other.custom_ability?.triggers || other.ability?.triggers || AbilityMechanics[abId] || [];
    
    for (const trigger of abTriggers) {
      if ((trigger.event?.id || trigger.event) === 'passive') {
        const auraAct = trigger.actions?.find((a: any) => a.id === 'stat_aura');
        if (auraAct) {
          const params = auraAct.parameters || {};
          let targetStat = (params.stat || '').toLowerCase().replace(/[\s_-]+/g, '');
          const multiplier = params.multiplier !== undefined ? Number(params.multiplier) : 1.0;
          const targetSelector = params.target || 'all-other-combatants';
          const excludeSameAbility = params.exclude_same_ability !== false;
          const wonderRoomSwap = params.wonder_room_swap === true;

          // Target filter check
          let isAffected = false;
          if (targetSelector === 'all-other-combatants') {
            isAffected = true;
          } else if (targetSelector === 'all-foes') {
            isAffected = other.side !== combatant.side;
          } else if (targetSelector === 'all-allies') {
            isAffected = other.side === combatant.side;
          } else if (targetSelector === 'all') {
            isAffected = true;
          }

          if (isAffected) {
            // Wonder Room handling: swap Defense and Special Defense if active
            if (wonderRoomSwap && isWonderRoomActive(state)) {
              if (targetStat === 'specialdefense' || targetStat === 'spdef' || targetStat === 'special-defense' || targetStat === 'special_defense') {
                targetStat = 'defense';
              } else if (targetStat === 'defense') {
                targetStat = 'specialdefense';
              }
            }

            // Match stat name
            if (targetStat === normalizedStatName || 
                (targetStat === 'specialdefense' && ['specialdefense', 'spdef', 'special-defense', 'special_defense'].includes(normalizedStatName)) ||
                (targetStat === 'specialattack' && ['specialattack', 'spatk', 'special-attack', 'special_attack'].includes(normalizedStatName))) {
              
              // Exclude combatants with the same ability
              if (excludeSameAbility && combatant.ability_id && combatant.ability_id.toLowerCase().trim() === abId) {
                continue;
              }
              
              // Anti-stacking guard for identical abilities on the field
              if (appliedAbilitiesForStat.has(abId)) {
                continue;
              }
              appliedAbilitiesForStat.add(abId);
              
              finalMultiplier *= multiplier;
            }
          }
        }
      }
    }
  }

  // Flower Gift check (Sunlight: Attack & Sp. Def boosted by 1.5x for self and allies)
  const isAttackOrSpDef = ['attack', 'special-defense', 'special_defense', 'spdef'].some(s => {
    const normalize = (val: string) => val.toLowerCase().replace(/[^a-z]/g, '');
    return normalize(s) === statName.toLowerCase().replace(/[^a-z]/g, '');
  });
  if (isAttackOrSpDef) {
    const weather = (state?.battleEngine?.weather || state?.session?.field_effects?.weather || state?.weather || '').toLowerCase();
    const isSun = weather.includes('sun') || weather.includes('drought');
    if (isSun) {
      const engine = state?.battleEngine || state;
      const combatants = engine?.combatants || [];
      const hasFlowerGiftActive = combatants.some((c: any) => 
        c.side === combatant.side && 
        c.current_hp > 0 && 
        checkDynamicProperty(c, state, 'flower_gift_active')
      );
      if (hasFlowerGiftActive) {
        finalMultiplier *= 1.5;
      }
    }
  }

  return finalMultiplier;
}

export function getDynamicStabMultiplier(combatant: any, _state: any, context: any, defaultStab: number): number {
  if (!combatant) return defaultStab;
  
  const abId = combatant.ability_id?.toLowerCase() || '';
  const fallbackAbTriggers = abId ? (AbilityMechanics[abId] || []) : [];
  const abTriggers = combatant.custom_ability?.triggers || combatant.ability?.triggers || fallbackAbTriggers;
  
  const itemId = combatant.held_item_id?.toLowerCase() || '';
  const fallbackItemTriggers = itemId ? (ItemMechanics[itemId] || []) : [];
  const itemTriggers = combatant.custom_held_item?.triggers || combatant.held_item?.triggers || fallbackItemTriggers;
  
  const trainerPerks = combatant.active_perks || [];
  const skillTriggers = trainerPerks.flatMap((perkName: string) => {
    const key = perkName.toLowerCase();
    return TrainerSkillMechanics[key] || [];
  });
  
  const statusConditions = combatant.status_conditions || [];
  const statusTriggers = statusConditions.flatMap((cond: any) => {
    const type = (cond.type || cond || '').toLowerCase();
    return StatusMechanics[type] || [];
  });

  const allTriggers = [
    ...(abTriggers || []),
    ...(itemTriggers || []),
    ...(skillTriggers || []),
    ...(statusTriggers || [])
  ];

  for (const rule of allTriggers) {
    if (rule.event?.id === 'passive') {
      if (evaluateAllConditions(rule.conditions, combatant, context)) {
        for (const action of rule.actions) {
          if (action.id === 'modify_stab_multiplier') {
            const mult = parseFloat(action.parameters?.multiplier);
            return !isNaN(mult) ? mult : 2.0; // default is 2.0
          }
        }
      }
    }
  }
  return defaultStab;
}

export function getPassiveDamageMultiplier(
  attacker: any, 
  defender: any, 
  move: any, 
  state: any,
  typeMultiplier: number = 1.0,
  isCritical: boolean = false
): number {
  let multiplier = 1.0;
  if (!attacker && !defender) return multiplier;

  const processEntity = (entity: any) => {
    const isDefender = defender && entity.id === defender.id;
    // Mold Breaker does NOT bypass aura abilities (fairy-aura, dark-aura, aura-break)
    const isBypassableAbility = isDefender && 
                                entity.ability_id !== 'fairy-aura' && 
                                entity.ability_id !== 'dark-aura' && 
                                entity.ability_id !== 'aura-break';
    const attackerBypasses = attacker && doesAttackerBypassAbilities(attacker, state);

    // 1. Process Ability Triggers
    const abId = entity.ability_id?.toLowerCase() || '';
    const fallbackTriggers = abId ? (AbilityMechanics[abId] || []) : [];
    const triggers = entity.custom_ability?.triggers || entity.ability?.triggers || fallbackTriggers;
    if (triggers && !(attackerBypasses && isBypassableAbility)) {
      for (const rule of triggers) {
        if (rule.event?.id === 'passive' || rule.event?.id === 'on_damage_calculation') {
          const context = { 
            battleEngine: state?.battleEngine || state || {}, 
            attacker, 
            target: defender, 
            defender, 
            move,
            typeMultiplier,
            isCritical,
            calculated_damage: 0,
            damageType: (move?.category || '').toLowerCase() === 'status' ? 'indirect' : 'direct'
          };
          const condPassed = evaluateAllConditions(rule.conditions, entity, context);
          if (condPassed) {
            for (const action of rule.actions || []) {
              if (action.id === 'multiply_damage') {
                const multVal = evaluateFormula(String(action.parameters?.multiplier), entity, defender, context, true);
                if (!isNaN(multVal)) {
                  multiplier *= multVal;
                }
              }
            }
          }
        }
      }
    }

    // 2. Process Held Item Triggers
    const itemsSuppressed = isMagicRoomActive(state);
    const includeItems = !entity.held_item_consumed && !itemsSuppressed;
    const itemId = entity.held_item_id?.toLowerCase() || '';
    const fallbackItemTriggers = itemId ? (ItemMechanics[itemId] || []) : [];
    const itemTriggers = entity.custom_held_item?.triggers || entity.held_item?.triggers || fallbackItemTriggers;
    if (includeItems && itemTriggers) {
      for (const rule of itemTriggers) {
        if (rule.event?.id === 'passive' || rule.event?.id === 'on_damage_calculation') {
          const context = { 
            battleEngine: state?.battleEngine || state || {}, 
            attacker, 
            target: defender, 
            defender, 
            move,
            typeMultiplier,
            isCritical,
            calculated_damage: 0,
            damageType: (move?.category || '').toLowerCase() === 'status' ? 'indirect' : 'direct'
          };
          const condPassed = evaluateAllConditions(rule.conditions, entity, context);
          if (condPassed) {
            for (const action of rule.actions || []) {
              if (action.id === 'multiply_damage') {
                const multVal = evaluateFormula(String(action.parameters?.multiplier), entity, defender, context, true);
                if (!isNaN(multVal)) {
                  multiplier *= multVal;
                }
              }
            }
          }
        }
      }
    }
  };

  // Process rules for ALL active combatants on the field
  const engine = state?.battleEngine || state;
  const combatants = (engine?.combatants || [attacker, defender].filter(Boolean)) as any[];
  for (const combatant of combatants) {
    if (combatant.current_hp > 0) {
      processEntity(combatant);
    }
  }

  // 3. Process Generic Auras and Aura Break
  const activeAuraBreaks: any[] = [];
  for (const c of combatants) {
    if (c.current_hp > 0) {
      const breaks = getPassiveActionParameters(c, state, 'aura_break');
      activeAuraBreaks.push(...breaks);
    }
  }

  const activeAuras: any[] = [];
  for (const c of combatants) {
    if (c.current_hp > 0) {
      const auras = getPassiveActionParameters(c, state, 'apply_aura');
      activeAuras.push(...auras);
    }
  }

  for (const aura of activeAuras) {
    const auraType = (aura.parameters?.move_type || '').toLowerCase();
    const moveType = (move?.type || '').toLowerCase();
    if (auraType === 'all' || auraType === moveType) {
      const baseMult = parseFloat(aura.parameters?.multiplier) || 1.33;
      
      const matchingBreaks = activeAuraBreaks.filter(b => {
        const targetType = (b.parameters?.target_aura_type || 'all').toLowerCase();
        return targetType === 'all' || targetType === auraType;
      });

      if (matchingBreaks.length > 0) {
        let auraMult = baseMult;
        for (const b of matchingBreaks) {
          const effect = b.parameters?.effect || 'Invert';
          if (effect === 'Negate') {
            auraMult = 1.0;
          } else if (effect === 'Scale') {
            const scale = parseFloat(b.parameters?.scale_factor) || 1.0;
            const boost = baseMult - 1.0;
            auraMult = 1.0 + (boost * scale);
          } else {
            // 'Invert'
            auraMult = Math.abs(baseMult - 1.33) < 0.01 ? 0.75 : (1 / baseMult);
          }
        }
        multiplier *= auraMult;
      } else {
        multiplier *= baseMult;
      }
    }
  }

  return multiplier;
}

export function doesCombatantSuppressWeather(combatant: any, state?: any, target?: any): boolean {
  if (!combatant || combatant.current_hp <= 0) return false;
  return checkDynamicProperty(combatant, state, 'suppress_weather', undefined, { target });
}

export function getCombatantAccuracyMultiplier(combatant: any, state?: any): number {
  if (!combatant) return 1.0;
  let mult = getPassiveStatMultiplier(combatant, state, 'accuracy');
  if (combatant.ability?.accuracy_multiplier !== undefined) mult *= combatant.ability.accuracy_multiplier;
  if (combatant.custom_ability?.accuracy_multiplier !== undefined) mult *= combatant.custom_ability.accuracy_multiplier;

  const stage = combatant.stat_stages?.accuracy || 0;
  let stageMult = 1.0;
  if (stage > 0) {
    stageMult = (stage + 3) / 3;
  } else if (stage < 0) {
    stageMult = 3 / (Math.abs(stage) + 3);
  }
  return mult * stageMult;
}

export function getCombatantWeatherEvasion(combatant: any, weather: string, state?: any): number {
  if (!combatant) return 1.0;
  const w = weather ? weather.toLowerCase() : '';
  const evasionRecord = combatant.ability?.weather_evasion || combatant.custom_ability?.weather_evasion;
  if (evasionRecord && w && evasionRecord[w] !== undefined) {
    return evasionRecord[w];
  }

  const mult = getPassiveStatMultiplier(combatant, state, 'evasion');
  const stage = combatant.stat_stages?.evasion || 0;
  let stageMult = 1.0;
  if (stage > 0) {
    stageMult = (stage + 3) / 3;
  } else if (stage < 0) {
    stageMult = 3 / (Math.abs(stage) + 3);
  }
  return (1 / mult) * (1 / stageMult);
}

export function isCombatantImmuneToCrits(combatant: any, state?: any): boolean {
  if (!combatant) return false;
  return checkDynamicProperty(combatant, state, 'critical_immunity');
}

export function hasSturdySurvival(combatant: any, state?: any): boolean {
  if (!combatant) return false;
  return checkDynamicProperty(combatant, state, 'survive_fatal_hit');
}

/**
 * Checks if a combatant has Color Change-like type shifts upon damage (e.g., Color Change).
 */
export function hasColorChange(combatant: any, state?: any): boolean {
  if (!combatant) return false;
  if (checkDynamicProperty(combatant, state, 'color_change_on_hit')) return true;
  if (combatant.ability?.color_change_on_hit === true || combatant.custom_ability?.color_change_on_hit === true) return true;
  return false;
}

export function getContactRecoilPercent(combatant: any, _state?: any): number {
  if (!combatant) return 0;
  if (combatant.ability?.contact_recoil_percent !== undefined) return combatant.ability.contact_recoil_percent;
  if (combatant.custom_ability?.contact_recoil_percent !== undefined) return combatant.custom_ability.contact_recoil_percent;

  const abId = combatant.ability_id?.toLowerCase() || '';
  const fallbackTriggers = abId ? (AbilityMechanics[abId] || []) : [];
  const triggers = combatant.custom_ability?.triggers || combatant.ability?.triggers || fallbackTriggers;
  if (triggers && triggers.length > 0) {
    for (const rule of triggers) {
      if (rule.event?.id === 'passive') {
        for (const action of rule.actions || []) {
          if (action.id === 'contact_recoil') {
            const val = parseFloat(action.parameters?.percent || action.parameters?.amount);
            if (!isNaN(val)) return val >= 1 ? val / 100 : val;
          }
        }
      }
    }
  }
  return 0;
}

export function hasShieldDustEffect(combatant: any, state?: any): boolean {
  if (!combatant) return false;
  return checkDynamicProperty(combatant, state, 'shield_dust_effect');
}

export function doesCombatantTrapOpponents(combatant: any, state?: any, target?: any): boolean {
  if (!combatant || combatant.current_hp <= 0) return false;
  return checkDynamicProperty(combatant, state, 'shadow_tag_trap', undefined, { target }) ||
         checkDynamicProperty(combatant, state, 'trap_opponents', undefined, { target });
}

export function doesCombatantBlockExplosions(combatant: any, state?: any): boolean {
  if (!combatant || combatant.current_hp <= 0) return false;
  return checkDynamicProperty(combatant, state, 'damp_explosion_block');
}

export function getModifiedMovePriority(pokemon: any, move: any, state?: any): number {
  if (!move) return 0;
  
  // If it's a called move, we completely ignore the called move's own priority and use the calling move's priority!
  if (move.callingMovePriority !== undefined || move.calling_move_priority !== undefined) {
    return move.callingMovePriority !== undefined ? move.callingMovePriority : move.calling_move_priority;
  }

  let priority = move.priority !== undefined ? move.priority : 0;

  const engineContext = state?.battleEngine ? state : {
    session: state?.session || state,
    battleEngine: {
      weather: state?.session?.field_effects?.weather || 'Clear',
      combatants: state?.battleEngine?.combatants || []
    }
  };

  // Gale Wings (+1 to Flying-type moves at full HP)
  if ((move.type || '').toLowerCase() === 'flying' && pokemon && pokemon.current_hp !== undefined && pokemon.current_hp === pokemon.max_hp) {
    if (checkDynamicProperty(pokemon, null, 'gale_wings_active') || checkDynamicProperty(pokemon, engineContext, 'gale_wings_active') || pokemon.ability_id?.toLowerCase() === 'gale-wings') {
      priority += 1;
    }
  }

  // Prankster (+1 to status moves)
  if ((move.category || '').toLowerCase() === 'status') {
    if (checkDynamicProperty(pokemon, null, 'prankster_active') || checkDynamicProperty(pokemon, engineContext, 'prankster_active') || pokemon.ability_id?.toLowerCase() === 'prankster') {
      priority += 1;
    }
  }

  // Triage (+3 to healing moves)
  const isHealingMove = (
    (move.flags || []).includes('heal') ||
    ['recover', 'roost', 'soft-boiled', 'milk-drink', 'slack-off', 'heal-pulse', 'synthesis', 'moonlight', 'morning-sun', 'giga-drain', 'drain-punch', 'horn-leech', 'mega-drain', 'absorb', 'oblivion-wing', 'draining-kiss', 'floral-healing', 'strength-sap', 'wish', 'rest'].includes((move.id || move.name || '').toLowerCase().replace(/[\s_]+/g, '-')) ||
    (move.triggers || []).some((r: any) => r.actions?.some((a: any) => a.id === 'restore_hp'))
  );
  if (isHealingMove) {
    if (checkDynamicProperty(pokemon, null, 'triage_active') || checkDynamicProperty(pokemon, engineContext, 'triage_active') || pokemon.ability_id?.toLowerCase() === 'triage') {
      priority += 3;
    }
  }

  // Grassy Glide (+1 priority in Grassy Terrain for grounded Pokémon)
  const isGrassyGlide = (move.id || move.name || '').toLowerCase().replace(/[\s_]+/g, '-') === 'grassy-glide';
  if (isGrassyGlide) {
    const terrain = (engineContext.session?.field_effects?.terrain || '').toLowerCase();
    const isGrounded = pokemon && !isCombatantLevitating(pokemon, engineContext);
    if (terrain === 'grassy' && isGrounded) {
      priority += 1;
    }
  }

  return priority;
}

export function isTargetImmuneToPriority(attacker: any, target: any, move: any, state?: any): boolean {
  if (!attacker || !target || !move) return false;

  // 1. If it targets self, it is never blocked
  if (move.target_type === 'self' || move.tabletop_mechanics?.range_type === 'self' || (move.name || '').toLowerCase() === 'metronome') {
    return false;
  }

  const moveNameLower = (move.name || move.id || '').toLowerCase().replace(/[\s_-]+/g, '');

  // 2. Pursuit is never blocked
  if (moveNameLower === 'pursuit') {
    return false;
  }

  const engine = state?.battleEngine || state || {};

  // 3. Spread/AoE Moves (like Surf, Earthquake, Explosion) target field geometry rather than a slot
  const isSpreadMove = move.is_aoe === true || 
                       move.tabletop_mechanics?.is_aoe === true ||
                       (move.tabletop_mechanics?.aoe_shape && move.tabletop_mechanics.aoe_shape !== 'none') ||
                       ['surf', 'earthquake', 'explosion', 'selfdestruct', 'discharge', 'lavaplume', 'boomburst', 'sludgewave', 'bulldoze', 'heatwave', 'rockslide', 'blizzard', 'growl', 'leer', 'tailwhip', 'stringshot', 'sweetscent', 'icywind', 'electroweb'].includes(moveNameLower);
  if (isSpreadMove) {
    return false;
  }

  // 4. Field-targeting Hazard/Side Moves (like Spikes, Sticky Web) target the field side rather than a combatant
  const isFieldMove = ['spikes', 'stealthrock', 'stickyweb', 'toxicspikes', 'tailwind', 'lightscreen', 'reflect', 'auroraveil', 'haze', 'mist', 'safeguard', 'mudsport', 'watersport', 'grassyterrain', 'electricterrain', 'psychicterrain', 'mistyterrain', 'sunnyday', 'raindance', 'sandstorm', 'hail', 'snowscape'].includes(moveNameLower);
  if (isFieldMove) {
    return false;
  }
  
  const combatants = engine.combatants || state.activeCombatants || [];
  const mockEngine = {
    ...engine,
    combatants
  };
  
  const broadcast = RuleEvaluatorRegistry.broadcastBattleEvent;
  if (!broadcast) return false;

  const beforeMoveResults = broadcast(mockEngine, 'on_before_move_execution', {
    attacker: attacker,
    target: target,
    defender: target,
    move: move
  });
  
  for (const res of beforeMoveResults) {
    if ((res as any).blockMove) {
      return true;
    }
  }
  return false;
}

export function isCombatantLevitating(combatant: any, state?: any): boolean {
  if (!combatant) return false;
  if (checkDynamicProperty(combatant, state, 'is_grounded')) return false;
  if (checkDynamicProperty(combatant, state, 'levitate_ground_immune')) return true;
  
  const hasGroundImmuneType = combatant.types?.some((t: string) => {
    const rel = TypeEffectiveness[t.toLowerCase()];
    return rel && (rel.immune_to || []).map(x => x.toLowerCase()).includes('ground');
  });
  return hasGroundImmuneType || false;
}

export function isCombatantSandstormImmune(combatant: any, state?: any): boolean {
  if (!combatant) return false;
  return checkDynamicProperty(combatant, state, 'sandstorm_immune');
}

function checkDynamicAbsorption(combatant: any, state: any, incomingType: string): TypeInterceptionResult {
  if (!combatant) return { wasAbsorbed: false };
  
  // 1. Abilities
  const abId = combatant.ability_id?.toLowerCase() || '';
  const fallbackAbTriggers = abId ? (AbilityMechanics[abId] || []) : [];
  const abTriggers = combatant.custom_ability?.triggers || combatant.ability?.triggers || fallbackAbTriggers;

  // 2. Held Items
  const itemsSuppressed = isMagicRoomActive(state);
  const includeItems = !combatant.held_item_consumed && !itemsSuppressed;
  const itemId = combatant.held_item_id?.toLowerCase() || '';
  const fallbackItemTriggers = itemId ? (ItemMechanics[itemId] || []) : [];
  const itemTriggers = combatant.custom_held_item?.triggers || combatant.held_item?.triggers || fallbackItemTriggers;

  // 3. Trainer Skills
  const trainerPerks = combatant.active_perks || [];
  const skillTriggers = trainerPerks.flatMap((perkName: string) => {
    const key = perkName.toLowerCase();
    return TrainerSkillMechanics[key] || [];
  });

  // 4. Status conditions
  const statusConditions = combatant.status_conditions || [];
  const statusTriggers = statusConditions.flatMap((cond: any) => {
    const type = (cond.type || cond || '').toLowerCase();
    return StatusMechanics[type] || [];
  });

  // 5. Weather, Terrain, Room
  const weather = (state?.battleEngine?.weather || state?.session?.field_effects?.weather || state?.weather || '').toLowerCase();
  const weatherTriggers = weather ? (WeatherMechanics[weather] || []) : [];

  const terrain = (state?.battleEngine?.terrain || state?.session?.field_effects?.terrain || state?.terrain || '').toLowerCase();
  const terrainTriggers = terrain ? (TerrainMechanics[terrain] || []) : [];

  const roomName = (state?.battleEngine?.room || state?.session?.field_effects?.room || state?.room || '').toLowerCase();
  const roomTriggers = roomName ? (RoomMechanics[roomName] || []) : [];

  const allTriggers = [
    ...(abTriggers || []),
    ...(includeItems ? (itemTriggers || []) : []),
    ...(skillTriggers || []),
    ...(statusTriggers || []),
    ...(weatherTriggers || []),
    ...(terrainTriggers || []),
    ...(roomTriggers || [])
  ];

  for (const rule of allTriggers) {
    if (rule.event?.id === 'passive') {
      const context = state ? { battleEngine: state.battleEngine || state, ...state } : { battleEngine: {} };
      if (evaluateAllConditions(rule.conditions, combatant, context)) {
        for (const action of rule.actions || []) {
          if (action.id === 'absorb_damage') {
            const targetType = (action.parameters?.type || '').toLowerCase();
            if (targetType === incomingType.toLowerCase()) {
              const effect = action.parameters?.effect || 'Nullify Only';
              if (effect === 'Heal 25%') {
                return { wasAbsorbed: true, healPercent: 0.25 };
              } else if (effect === 'Power Up Offense') {
                return { wasAbsorbed: true, activateFlag: `powered_up_by_${incomingType}` };
              } else {
                return { wasAbsorbed: true }; // Nullify Only
              }
            }
          }
        }
      }
    }
  }
  return { wasAbsorbed: false };
}

/**
 * Evaluates type absorption immunities (e.g., Volt Absorb, Water Absorb, Flash Fire, Wonder Guard).
 */
export function evaluateTypeInterception(
  target: any,
  moveType: string,
  moveCategory: string,
  typeMultiplier: number,
  state?: any
): TypeInterceptionResult {
  if (!target) return { wasAbsorbed: false };
  const mt = moveType.toLowerCase();
  
  // Evaluate explicit 'absorb_damage' action from homebrew engine
  const absorbResult = checkDynamicAbsorption(target, state, mt);
  if (absorbResult.wasAbsorbed) return absorbResult;
  
  // Generic Wonder Guard / Immunity check via rules
  const triggers = target.custom_ability?.triggers || target.ability?.triggers || (target.ability_id ? AbilityMechanics[target.ability_id.toLowerCase()] : []);
  if (triggers) {
    for (const rule of triggers) {
      // Legacy wonder_guard_shield check
      for (const action of rule.actions || []) {
        if (action.id === 'wonder_guard_shield') {
          if (typeMultiplier <= 1.0 && moveCategory.toLowerCase() !== 'status') {
            return { wasAbsorbed: true, blockedByWonderGuard: true };
          }
        }
      }

      if (rule.event?.id === 'on_damage_calculation') {
        const context = {
          battleEngine: state?.battleEngine || state || {},
          attacker: state?.attacker || (state?.combatants?.find((c: any) => c.side !== target.side)),
          target: target,
          defender: target,
          move: { type: moveType, category: moveCategory },
          typeMultiplier,
          isCritical: false,
          damageType: moveCategory.toLowerCase() === 'status' ? 'indirect' : 'direct'
        };
        if (evaluateAllConditions(rule.conditions, target, context)) {
          for (const action of rule.actions || []) {
            if (action.id === 'multiply_damage') {
              const mult = evaluateFormula(String(action.parameters?.multiplier), target, target, context, true);
              if (mult === 0) {
                return { wasAbsorbed: true, blockedByWonderGuard: true };
              }
            }
          }
        }
      }
    }
  }
  
  return { wasAbsorbed: false };
}

export function evaluateStatStageReduction(
  target: any,
  stat: string,
  isIntimidate: boolean,
  state?: any
): { isBlocked: boolean; modifyInstead?: number } {
  if (!target) return { isBlocked: false };
  const s = stat.toLowerCase();

  // Gather rules and evaluate on_stat_reduction event
  const abId = target.ability_id?.toLowerCase() || '';
  const fallbackTriggers = abId ? (AbilityMechanics[abId] || []) : [];
  const abTriggers = target.custom_ability?.triggers || target.ability?.triggers || fallbackTriggers;
  const itemTriggers = (!target.held_item_consumed) ? (target.custom_held_item?.triggers || target.held_item?.triggers || ItemMechanics[target.held_item_id?.toLowerCase()]) : [];
  const rules = [...(abTriggers || []), ...(itemTriggers || [])];

  if (rules && rules.length > 0) {
    const statReductionRules = rules.filter((r: any) => r.event?.id === 'on_stat_reduction');
    for (const rule of statReductionRules) {
      const context = {
        battleEngine: state?.battleEngine || state || {},
        attacker: state?.attacker || state?.session?.attacker || state?.battleEngine?.attacker,
        target: target,
        defender: target,
        stat: stat,
        isIntimidate
      };
      if (evaluateAllConditions(rule.conditions, target, context)) {
        for (const action of rule.actions || []) {
          if (action.id === 'block_stat_reduction') {
            const statParam = (action.parameters?.stat || 'all').toLowerCase();
            if (statParam === 'all' || statParam === s || statParam === stat.toLowerCase()) {
              return { isBlocked: true };
            }
          }
        }
      }
    }
  }

  // General stat drop immunity
  if (checkDynamicProperty(target, state, 'stat_drop_immunity_all') || checkDynamicProperty(target, state, `stat_drop_immunity_${s}`)) {
    return { isBlocked: true };
  }
  
  // Intimidate specific overrides
  if (isIntimidate) {
    if (checkDynamicProperty(target, state, `intimidate_boost_${s}`)) {
      return { isBlocked: false, modifyInstead: 1 };
    }
    
    // Block Intimidate
    if (checkDynamicProperty(target, state, 'block_intimidate')) {
      return { isBlocked: true };
    }
  }
  
  // Flower Veil check (Grass-types are immune to stat drops if self or ally has Flower Veil active)
  const isGrass = (target.types || []).some((t: string) => t.toLowerCase() === 'grass');
  if (isGrass) {
    const engine = state?.battleEngine || state;
    const combatants = engine?.combatants || [];
    const hasFlowerVeil = combatants.some((c: any) => 
      c.side === target.side && 
      c.current_hp > 0 && 
      checkDynamicProperty(c, state, 'flower_veil_active')
    );
    if (hasFlowerVeil) {
      return { isBlocked: true };
    }
  }

  return { isBlocked: false };
}

export function formatAbilityName(nameOrId: string | undefined): string {
  if (!nameOrId) return 'Ability';
  return nameOrId
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function doesAttackerBypassAbilities(attacker: any, state?: any): boolean {
  if (!attacker) return false;
  return checkDynamicProperty(attacker, state, 'bypass_abilities');
}

export function isImmuneToStatus(combatantOrAbilityId: any, statusName: string, state?: any): boolean {
  if (!combatantOrAbilityId) return false;
  
  let combatant: any = null;
  if (typeof combatantOrAbilityId === 'string') {
    combatant = { ability_id: combatantOrAbilityId };
  } else {
    combatant = combatantOrAbilityId;
  }
  
  const rawSt = statusName.toLowerCase();
  const st = rawSt.replace(/[\s_-]/g, '');
  
  const aliasMap: Record<string, string> = {
    'paralysis': 'paralyzed', 'paralyzed': 'paralysis',
    'sleep': 'asleep', 'asleep': 'sleep',
    'poison': 'poisoned', 'poisoned': 'poison',
    'confusion': 'confused', 'confused': 'confusion',
    'badlypoisoned': 'poison'
  };

  const isComatose = checkDynamicProperty(combatant, state, 'comatose_status_treatment') ||
                     ['comatose'].includes((combatant.ability_id || '').toLowerCase());
  if (isComatose) return true;

  // Evaluate dynamic status immunity rules
  if (typeof combatantOrAbilityId !== 'string') {
    const checkStatusRules = (c: any) => {
      const abId = c.ability_id?.toLowerCase() || '';
      const fallbackTriggers = abId ? (AbilityMechanics[abId] || []) : [];
      const abTriggers = c.custom_ability?.triggers || c.ability?.triggers || fallbackTriggers;
      const itemTriggers = (!c.held_item_consumed) ? (c.custom_held_item?.triggers || c.held_item?.triggers || ItemMechanics[c.held_item_id?.toLowerCase()]) : [];
      const rules = [...(abTriggers || []), ...(itemTriggers || [])];

      if (rules && rules.length > 0) {
        const incomingStatusRules = rules.filter((r: any) => r.event?.id === 'on_incoming_status');
        for (const rule of incomingStatusRules) {
          const context = {
            battleEngine: state?.battleEngine || state || {},
            attacker: state?.attacker || state?.session?.attacker || state?.battleEngine?.attacker,
            target: combatant,
            defender: combatant,
            status: statusName,
            statusName: statusName
          };
          if (evaluateAllConditions(rule.conditions, c, context)) {
            for (const action of rule.actions || []) {
              if (action.id === 'block_status') {
                const statusParam = (action.parameters?.status_value || action.parameters?.status || 'all').toLowerCase();
                if (statusParam === 'all' || statusParam === st || statusParam === rawSt || (aliasMap[st] && statusParam === aliasMap[st])) {
                  return true;
                }
              }
            }
          }
        }
      }
      return false;
    };

    if (checkStatusRules(combatant)) return true;

    // Check active allies' status immunity rules
    if (combatant.side) {
      const engine = state?.battleEngine || state;
      const combatants = engine?.combatants || [];
      const allies = combatants.filter((c: any) => c.side === combatant.side && c.id !== combatant.id && c.current_hp > 0);
      for (const ally of allies) {
        if (checkStatusRules(ally)) return true;
      }
    }
  }
  
  if (checkDynamicProperty(combatant, state, 'status_immunity_all')) return true;
  if (checkDynamicProperty(combatant, state, `status_immunity_${st}`)) return true;
  if (st !== rawSt && checkDynamicProperty(combatant, state, `status_immunity_${rawSt}`)) return true;
  
  if (aliasMap[st]) {
     if (checkDynamicProperty(combatant, state, `status_immunity_${aliasMap[st]}`)) return true;
  }
  
  // Check active allies' status immunities
  if (typeof combatantOrAbilityId !== 'string' && combatant.side) {
    const engine = state?.battleEngine || state;
    const combatants = engine?.combatants || [];
    const allies = combatants.filter((c: any) => c.side === combatant.side && c.id !== combatant.id && c.current_hp > 0);
    for (const ally of allies) {
      if (checkDynamicProperty(ally, state, 'status_immunity_all')) return true;
      if (checkDynamicProperty(ally, state, `status_immunity_${st}`)) return true;
      if (st !== rawSt && checkDynamicProperty(ally, state, `status_immunity_${rawSt}`)) return true;
      if (aliasMap[st]) {
        if (checkDynamicProperty(ally, state, `status_immunity_${aliasMap[st]}`)) return true;
      }
    }
  }

  // Flower Veil check (Grass-types are immune to status conditions if self or ally has Flower Veil active)
  if (typeof combatantOrAbilityId !== 'string') {
    const isGrass = (combatant.types || []).some((t: string) => t.toLowerCase() === 'grass');
    if (isGrass) {
      const engine = state?.battleEngine || state;
      const combatants = engine?.combatants || [];
      const hasFlowerVeil = combatants.some((c: any) => 
        c.side === combatant.side && 
        c.current_hp > 0 && 
        checkDynamicProperty(c, state, 'flower_veil_active')
      );
      if (hasFlowerVeil) {
        return true;
      }
    }
  }

  // Type-based immunities (Fire immune to Burn, Poison/Steel to Poison, Electric to Paralysis, Ice to Freeze)
  // Bypassed if attacker has Corrosion
  const attacker = state?.attacker || state?.session?.attacker || state?.battleEngine?.attacker;
  let bypassesTypeImmunity = false;
  if (attacker) {
    const bypassActions = getPassiveActionParameters(attacker, state, 'bypass_status_immunity');
    for (const act of bypassActions) {
      const actStatus = (act.parameters?.status || '').toLowerCase();
      const normalizeStatus = (s: string) => {
        const map: Record<string, string> = { 'asleep': 'sleep', 'paralyzed': 'paralysis', 'poisoned': 'poison', 'confused': 'confusion' };
        return map[s] || s;
      };
      if (normalizeStatus(actStatus) === normalizeStatus(st)) {
        const bypassTypes = String(act.parameters?.bypass_type || '').toLowerCase().split(',').map(t => t.trim());
        const targetTypes = (combatant.types || []).map((t: string) => t.toLowerCase());
        if (targetTypes.some(t => bypassTypes.includes(t))) {
          bypassesTypeImmunity = true;
          break;
        }
      }
    }
  }

  const hasCorrosion = bypassesTypeImmunity || (attacker ? (
    checkDynamicProperty(attacker, state, 'corrosion_active') ||
    ['corrosion'].includes((attacker.ability_id || attacker.ability?.name || '').toLowerCase().replace(/[^a-z0-9]/g, ''))
  ) : false);

  if (['poison', 'poisoned', 'badlypoisoned'].includes(st)) {
    const hasPoisonOrSteelType = (combatant.types || []).some((t: string) => ['poison', 'steel'].includes(t.toLowerCase()));
    if (hasPoisonOrSteelType && !hasCorrosion) {
      return true;
    }
  }
  if (['burn', 'burned'].includes(st)) {
    if ((combatant.types || []).some((t: string) => t.toLowerCase() === 'fire')) {
      return true;
    }
  }
  if (['paralysis', 'paralyzed'].includes(st)) {
    if ((combatant.types || []).some((t: string) => t.toLowerCase() === 'electric')) {
      return true;
    }
  }
  if (['frozen', 'freeze'].includes(st)) {
    if ((combatant.types || []).some((t: string) => t.toLowerCase() === 'ice')) {
      return true;
    }
  }
  
  return false;
}

/**
 * Checks if a combatant is currently in a semi-invulnerable charging turn
 * and whether the incoming move can bypass it.
 */
export function isCombatantSemiInvulnerable(
  combatant: any,
  move: any,
  state?: any
): { isInvulnerable: boolean; bypasses: boolean } {
  if (!combatant) return { isInvulnerable: false, bypasses: false };

  const isFlying = checkDynamicProperty(combatant, state, 'semi_invulnerable_flying') || 
                   combatant.status_conditions?.some((s: any) => s.type.toLowerCase() === 'flying' || s.type.toLowerCase() === 'semi_invulnerable_flying');
  const isUnderground = checkDynamicProperty(combatant, state, 'semi_invulnerable_underground') || 
                        combatant.status_conditions?.some((s: any) => s.type.toLowerCase() === 'underground' || s.type.toLowerCase() === 'semi_invulnerable_underground');
  const isUnderwater = checkDynamicProperty(combatant, state, 'semi_invulnerable_underwater') || 
                       combatant.status_conditions?.some((s: any) => s.type.toLowerCase() === 'underwater' || s.type.toLowerCase() === 'semi_invulnerable_underwater');

  if (!isFlying && !isUnderground && !isUnderwater) {
    return { isInvulnerable: false, bypasses: false };
  }

  if (!move) return { isInvulnerable: true, bypasses: false };
  const moveNameLower = (move.id || move.name || '').toLowerCase().trim().replace(/[\s_]+/g, '-');

  const rules = MoveMechanics[moveNameLower] || [];
  const bypassAction = rules.find(r => r.actions.some(a => a.id === 'bypass_semi_invulnerability'))
    ?.actions.find(a => a.id === 'bypass_semi_invulnerability');
  const bypassTarget = bypassAction?.parameters?.bypasses;

  if (isFlying && bypassTarget === 'flying') {
    return { isInvulnerable: true, bypasses: true };
  }

  if (isUnderground && bypassTarget === 'underground') {
    return { isInvulnerable: true, bypasses: true };
  }

  if (isUnderwater && bypassTarget === 'underwater') {
    return { isInvulnerable: true, bypasses: true };
  }

  return { isInvulnerable: true, bypasses: false };
}

/**
 * Checks if a combatant acts as a Raid Boss in the current battle session.
 */
export function isRaidBoss(combatant: any, state?: any): boolean {
  if (!combatant) return false;
  if (combatant.is_boss === true || combatant.isBoss === true) return true;
  const session = state?.session || state?.battleEngine?.session || state;
  if (session && (session.battle_type === 'BOSS' || session.battleType === 'BOSS')) {
    return combatant.side === 'opponent';
  }
  return false;
}

export function resolveCustomAbilityLog(
  combatant: any,
  key: string,
  defaultTemplate: string,
  variables: Record<string, string> = {}
): string {
  const customTemplate = combatant?.custom_ability?.custom_logs?.[key] || 
                         combatant?.ability?.custom_logs?.[key];
  let template = customTemplate || defaultTemplate;
  for (const [vKey, vVal] of Object.entries(variables)) {
    template = template.replace(new RegExp(escapeRegExp(vKey), 'g'), vVal);
  }
  return template;
}

function escapeRegExp(str: string) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getDirectConvert(combatant: any, state?: any): any {
  if (!combatant) return null;
  if (combatant.ability?.convert_move_type) return combatant.ability.convert_move_type;
  if (combatant.custom_ability?.convert_move_type) return combatant.custom_ability.convert_move_type;
  if (!combatant.held_item_consumed && !isMagicRoomActive(state)) {
    if (combatant.held_item?.convert_move_type) return combatant.held_item.convert_move_type;
    if (combatant.custom_held_item?.convert_move_type) return combatant.custom_held_item.convert_move_type;
  }
  return null;
}

let isEvaluatingModifiedMoveType = false;

export function getModifiedMoveType(attacker: any, baseType: string, state?: any): string {
  if (!attacker || !baseType) return baseType;
  if (isEvaluatingModifiedMoveType) return baseType;

  isEvaluatingModifiedMoveType = true;
  try {
    const directConvert = getDirectConvert(attacker, state);
    if (directConvert) {
      const fromType = (directConvert.from_type || 'normal').toLowerCase();
      const toType = (directConvert.to_type || 'normal').toLowerCase();
      if (baseType.toLowerCase() === fromType) {
        return toType;
      }
    }

    const typeConversionParams = getPassiveActionParameters(attacker, state, 'convert_move_type');
    if (typeConversionParams && typeConversionParams.length > 0) {
      for (const entry of typeConversionParams) {
        const fromType = (entry.parameters?.from_type || 'normal').toLowerCase();
        const toType = (entry.parameters?.to_type || 'normal').toLowerCase();
        if (baseType.toLowerCase() === fromType) {
          return toType;
        }
      }
    }
    return baseType;
  } finally {
    isEvaluatingModifiedMoveType = false;
  }
}

export function getAbilityStatusOverrideKey(
  abilityId: string,
  statusName: string,
  targetId: string,
  attackerId: string
): string {
  const cleanAb = abilityId.toLowerCase().replace(/[^a-z0-9]/g, '');
  const cleanStatus = statusName.toLowerCase().replace(/[^a-z0-9]/g, '');

  // Legacy compatibility keys (so we don't break existing UI mappings)
  if (cleanAb === 'static') return `willTriggerStatic_${targetId}_on_${attackerId}`;
  if (cleanAb === 'flamebody') return `willTriggerFlameBody_${targetId}_on_${attackerId}`;
  if (cleanAb === 'poisonpoint') return `willTriggerPoisonPoint_${targetId}_on_${attackerId}`;
  if (cleanAb === 'cutecharm') return `willTriggerCuteCharm_${targetId}_on_${attackerId}`;
  if (cleanAb === 'effectspore') {
    if (cleanStatus.includes('poison')) return `willTriggerEffectSpore_poison_${targetId}_on_${attackerId}`;
    if (cleanStatus.includes('paraly')) return `willTriggerEffectSpore_paralysis_${targetId}_on_${attackerId}`;
    if (cleanStatus.includes('sleep') || cleanStatus.includes('asleep')) return `willTriggerEffectSpore_sleep_${targetId}_on_${attackerId}`;
  }

  // Generic key format for all custom and other abilities
  return `willTriggerAbilityStatus_${cleanAb}_${cleanStatus}_${targetId}_on_${attackerId}`;
}

const registry = RuleEvaluatorRegistry || (globalThis as any).RuleEvaluatorRegistry || {};
registry.evaluateStatStageReduction = evaluateStatStageReduction;
registry.isImmuneToStatus = isImmuneToStatus;
registry.doesAttackerBypassAbilities = doesAttackerBypassAbilities;
registry.hasShieldDustEffect = hasShieldDustEffect;
registry.isCombatantLevitating = isCombatantLevitating;
registry.checkDynamicProperty = checkDynamicProperty;
registry.formatAbilityName = formatAbilityName;
registry.getPassiveActionParameters = getPassiveActionParameters;
registry.getAbilityStatusOverrideKey = getAbilityStatusOverrideKey;
registry.getModifiedMoveType = getModifiedMoveType;
registry.getModifiedMovePriority = getModifiedMovePriority;


