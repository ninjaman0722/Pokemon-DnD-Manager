import { evaluateAllConditions, evaluateFormula, broadcastBattleEvent } from './rules/RuleEvaluator';
import { TrainerSkillMechanics } from './data/skills';
import { WeatherMechanics, TerrainMechanics, RoomMechanics, sideConditionRules } from './data/fields';
import { MoveMechanics } from './data/MoveMechanics';
import { StatusMechanics } from './data/statuses';
import { TypeEffectiveness, getTypeMultiplier } from './TypeDictionary';
import { weatherMatches, weatherRuleChain, moveHasFlag, moveSlug, statusMatches, isMajorStatus, statusId } from './rules/ruleHelpers';
import { getPsMove, toPsId } from './psMoves';
import psAbilities from './data/psAbilities.json';

const PS_BREAKABLE = new Set<string>(psAbilities.breakable);
import { getAbilityTriggers, getItemTriggers, abilityHas, ownItemSuppressed } from './rules/triggers';
import { getEffectiveStat, effectiveWeather } from './DamageCalculator';

interface TypeInterceptionResult {
  wasAbsorbed: boolean;
  healPercent?: number;
  activateFlag?: string;
  /** The absorber's stat boost (PS motordrive/sapsipper/stormdrain/lightningrod/windrider onTryHit this.boost). */
  boost?: { stat: string; stages: number };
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
          'Hail Damage',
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
        id: 'protects_allies',
        label: 'Also protects allies (Aroma Veil, Sweet Veil, Pastel Veil)',
        type: 'boolean',
        default: false,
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
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      { id: 'consume', label: 'A Held Item Is Used Up (Focus Sash yes, Focus Band no)', type: 'select', options: ['true', 'false'], default: 'true' }
    ]
  },
  {
    id: 'bounce_reflectable',
    label: 'Bounce Back Reflectable Moves (Magic Bounce)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'ohko_immunity',
    label: 'Immune to One-Hit KO Moves (Sturdy)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'bypass_abilities',
    label: 'Bypass Opponent Abilities (Mold Breaker; on a move: Moongeist Beam, Sunsteel Strike, Photon Geyser)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'prevents_contact',
    label: 'Moves Make No Contact (Long Reach, Protective Pads)',
    parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }]
  },
  {
    id: 'absorb_damage',
    label: 'Absorb Elemental Damage',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      { id: 'type', label: 'Element Type', type: 'type_selector' },
      { id: 'move_flag', label: 'Or: Moves With Flag (e.g. wind)', type: 'string', placeholder: 'e.g. wind' },
      { id: 'effect', label: 'Absorption Effect', type: 'select', options: ['Heal 25%', 'Power Up Offense', 'Nullify Only'] },
      { id: 'boost_stat', label: 'Then Raise Stat', type: 'select', options: ['None', 'Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'] },
      { id: 'boost_stages', label: 'By Stages', type: 'number', default: 1 },
      { id: 'redirect', label: 'Draws in single-target moves of this type (Lightning Rod)', type: 'boolean', default: false },
      { id: 'ally_side', label: 'Also raises when an ally uses such a move on its own side (Sap Sipper)', type: 'boolean', default: false }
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
    label: 'Multiply Damage Dealt/Taken (whose: the passive event\'s owner)',
    parameters: [
      { id: 'multiplier', label: 'Multiplier (number or fraction, e.g. 5324/4096)', type: 'string', default: '1' },
      { id: 'step', label: 'Applies To (PS step)', type: 'select', options: ['Damage', 'Base Power', 'Attack', 'Defense'], default: 'Damage' }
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
    id: 'pickup_active',
    label: 'Pickup Active',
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
  'hail_immune': 'hail_immune',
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
  'pickup_active': 'pickup_active',
  'healer_active': 'healer_active',
  'gale_wings_active': 'gale_wings_active',
  'guard_dog_active': 'guard_dog_active',
  'friend_guard_active': 'friend_guard_active',
  'dry_skin_active': 'dry_skin_active'
};

/**
 * getPassiveActionParameters plus the holder's statuses and its side's conditions (StatusMechanics /
 * SideConditionMechanics passives): Follow Me, Imprison, Minimize, the Water Pledge rainbow.
 */
export function getHolderPassives(combatant: any, state: any, actionId: string): any[] {
  if (!combatant) return [];
  const baseContext = state ? (state.battleEngine ? state : { battleEngine: state }) : { battleEngine: {} };
  const ctx = { attacker: combatant, target: baseContext.target || baseContext.defender, defender: baseContext.defender || baseContext.target, ...baseContext, isEvaluatingPassive: true };
  const extra = [
    ...(combatant.status_conditions || []).flatMap((s: any) => StatusMechanics[String(s?.type || '').toLowerCase()] || []),
    ...sideConditionRules(combatant, baseContext.session)
  ].filter((r: any) => r.event?.id === 'passive' && evaluateAllConditions(r.conditions, combatant, ctx))
    .flatMap((r: any) => (r.actions || []).filter((a: any) => a.id === actionId).map((a: any) => ({ parameters: a.parameters, source: 'status' })));
  return [...getPassiveActionParameters(combatant, state, actionId), ...extra];
}

export function getPassiveActionParameters(combatant: any, state: any, actionId: string): any[] {
  if (!combatant) return [];
  const results: any[] = [];
  
  // 1. Ability triggers
  const abTriggers = getAbilityTriggers(combatant);

  // 2. Held item triggers
  const itemsSuppressed = isMagicRoomActive(state);
  const includeItems = !combatant.held_item_consumed && !itemsSuppressed;
  const itemTriggers = getItemTriggers(combatant);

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


const lettersOnly = (s: any) => String(s ?? '').toLowerCase().replace(/[^a-z]/g, '');


// The editor's Immunity block stores { immunity_type, ... }; these are the properties each kind provides.
const IMMUNITY_TYPE_PROPERTY: Record<string, string> = {
  'critical hits': 'critical_immunity',
  'indirect/passive damage': 'magic_guard',
  'opponent status moves': 'status_move_immunity',
  'powder moves': 'powder_immunity',
  'ground moves': 'levitate_ground_immune',
  'sandstorm damage': 'sandstorm_immune',
  'hail damage': 'hail_immune',
  'explosions': 'damp_explosion_block',
  'bulletproof': 'bulletproof_immunity',
  'intimidate': 'block_intimidate'
};
const MOVE_ATTRIBUTE_PROPERTY: Record<string, string> = {
  'powder moves': 'powder_immunity',
  'explosions': 'damp_explosion_block',
  'bullet, ball, and bomb moves': 'bulletproof_immunity',
  'bullet/ball/bomb moves': 'bulletproof_immunity',
  'bulletproof': 'bulletproof_immunity',
  'bullet moves': 'bullet_move_immunity',
  'ball moves': 'ball_move_immunity',
  'bomb moves': 'bomb_move_immunity'
};

/**
 * The parameters with which `action` provides the property `actionId`, or null if it doesn't.
 * Besides a same-id action: immunity (by immunity_type), block_status (status_immunity_X),
 * ignore_stat_drops (stat_drop_immunity_X / _all) and intimidate_boost (intimidate_boost_X).
 * Official data and the homebrew editor both write these shapes, so they stay.
 */
function actionProvides(action: any, actionId: string): Record<string, any> | null {
  const p = action.parameters || {};
  if (action.id === actionId) return p;
  const without = (...keys: string[]) => { const c = { ...p }; keys.forEach(k => delete c[k]); return c; };
  const status = actionId.startsWith('status_immunity_') ? actionId.slice('status_immunity_'.length) : null;
  const stat = actionId === 'stat_drop_immunity_all' ? 'all' : actionId.startsWith('stat_drop_immunity_') ? actionId.slice('stat_drop_immunity_'.length).toLowerCase() : null;
  // a comma list matches any of its statuses (Safeguard: 'burn, paralysis, ..., confusion, yawn')
  const statusOk = (s: any) => status !== null && String(s || '').split(',').some(x => x.trim().toLowerCase() === 'all' || statusMatches(status, x.trim()));
  const statOk = (s: any) => {
    const v = String(s || '').toLowerCase();
    return stat !== null && (v === 'all' || (stat !== 'all' && v === stat));
  };

  // A homebrew passive named status_immunity_<any spelling> (status_immunity_asleep provides status_immunity_sleep)
  if (status !== null && String(action.id).startsWith('status_immunity_') && statusOk(String(action.id).slice('status_immunity_'.length))) {
    // status_immunity_all is PS onSetStatus (every major status) plus Yawn, not confusion (Purifying Salt, Shields Down)
    return action.id !== 'status_immunity_all' || isMajorStatus(status) || statusId(status) === 'yawn' ? p : null;
  }

  switch (action.id) {
    case 'immunity': {
      const type = String(p.immunity_type || '').toLowerCase();
      if (type === 'status conditions') return statusOk(p.status) ? without('status', 'immunity_type') : null;
      if (type === 'stat changes') return statOk(p.stat) ? without('stat', 'immunity_type') : null;
      if (type === 'move attribute') return MOVE_ATTRIBUTE_PROPERTY[String(p.attribute || '').toLowerCase()] === actionId ? p : null;
      if (type === 'move type') return String(p.element_type || '').toLowerCase() === 'ground' && actionId === 'levitate_ground_immune' ? p : null;
      if (type === 'ability effects') return String(p.ability_name || '').toLowerCase() === 'intimidate' && actionId === 'block_intimidate' ? p : null;
      return IMMUNITY_TYPE_PROPERTY[type] === actionId ? p : null;
    }
    case 'block_status':
      return statusOk(p.status) ? without('status') : null;
    case 'ignore_stat_drops':
      return statOk(p.stat) ? p : null;
    case 'intimidate_boost':
      return actionId.startsWith('intimidate_boost_') && lettersOnly(p.stat) === lettersOnly(actionId.slice('intimidate_boost_'.length)) ? p : null;
    default:
      return null;
  }
}

/**
 * PS data/items.ts abilityshield (protect_ability on the held item): the holder's ability can't be changed
 * (onSetAbility), suppressed by Gastro Acid / Neutralizing Gas (sim/pokemon.ts ignoringAbility) or ignored by Mold
 * Breaker (sim/battle.ts suppressingAbility). ignoreKlutz: Klutz doesn't stop it; Magic Room does.
 */
export function hasAbilityShield(c: any, state?: any): boolean {
  if (!c || c.held_item_consumed || isMagicRoomActive(state)) return false;
  return getItemTriggers(c).some((r: any) => r.event?.id === 'passive' && (r.actions || []).some((a: any) => a.id === 'protect_ability'));
}

/**
 * Whether a combatant's ability is switched off: by a status whose rules say suppress_ability (Gastro Acid), or by
 * another active Pokémon whose ability has suppress_field_abilities (Neutralizing Gas). Unsuppressable abilities
 * (Battle Bond) never are.
 */
export function isAbilitySuppressed(combatant: any, state: any): boolean {
  if (!combatant || abilityHas(combatant, 'unsuppressable') || hasAbilityShield(combatant, state)) return false;
  const others = state?.battleEngine?.combatants || state?.combatants || [];
  return (combatant.status_conditions || []).some((s: any) =>
    (StatusMechanics[(s.type || s || '').toLowerCase()] || []).some(r => r.actions?.some(a => a.id === 'suppress_ability'))
  ) || (!abilityHas(combatant, 'suppress_field_abilities') &&
    others.some((c: any) => c.current_hp > 0 && c.id !== combatant.id && abilityHas(c, 'suppress_field_abilities')));
}

export function checkDynamicProperty(
  combatant: any, 
  state: any, 
  actionId: string, 
  expectedParams?: Record<string, any>, 
  customContext?: Record<string, any>
): boolean {
  if (!combatant) return false;
  // Gastro Acid / Neutralizing Gas, and Mold Breaker for a breakable ability of anyone but the attacker (PS
  // sim/battle.ts suppressingAbility, sim/pokemon.ts ignoringAbility) switch the ability's properties off
  const abilityOff = isAbilitySuppressed(combatant, state) || isAbilityBypassedFor(combatant, state);
  const ability = abilityOff ? undefined : combatant.ability;
  const customAbility = abilityOff ? undefined : combatant.custom_ability;

  // Direct property check on ability / custom_ability / held_item / custom_held_item
  const propName = ACTION_TO_PROPERTY_MAP[actionId];
  if (propName) {
    if (ability?.[propName] !== undefined && ability[propName] !== false) return true;
    if (customAbility?.[propName] !== undefined && customAbility[propName] !== false) return true;
    if (!combatant.held_item_consumed && !isMagicRoomActive(state) && !ownItemSuppressed(combatant)) {
      if (combatant.held_item?.[propName] !== undefined && combatant.held_item[propName] !== false) return true;
      if (combatant.custom_held_item?.[propName] !== undefined && combatant.custom_held_item[propName] !== false) return true;
    }
  }

  // Direct array checks for status_immunities
  if (actionId.startsWith('status_immunity_')) {
    const targetStatus = actionId.replace('status_immunity_', '');
    const checkArray = (arr: any) => Array.isArray(arr) &&
      arr.some(x => String(x).toLowerCase() === 'all' || statusMatches(targetStatus, x));
    if (checkArray(ability?.status_immunities)) return true;
    if (checkArray(customAbility?.status_immunities)) return true;
    if (!combatant.held_item_consumed && !isMagicRoomActive(state) && !ownItemSuppressed(combatant)) {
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
    if (checkDropImmunity(ability?.stat_drop_immunity)) return true;
    if (checkDropImmunity(customAbility?.stat_drop_immunity)) return true;
    if (!combatant.held_item_consumed && !isMagicRoomActive(state) && !ownItemSuppressed(combatant)) {
      if (checkDropImmunity(combatant.held_item?.stat_drop_immunity)) return true;
      if (checkDropImmunity(combatant.custom_held_item?.stat_drop_immunity)) return true;
    }
  }

  // Direct check for block_intimidate
  if (actionId === 'block_intimidate') {
    if (ability?.block_intimidate === true) return true;
    if (customAbility?.block_intimidate === true) return true;
    if (!combatant.held_item_consumed && !isMagicRoomActive(state) && !ownItemSuppressed(combatant)) {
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
    if (checkBoost(ability?.intimidate_boost)) return true;
    if (checkBoost(customAbility?.intimidate_boost)) return true;
    if (!combatant.held_item_consumed && !isMagicRoomActive(state) && !ownItemSuppressed(combatant)) {
      if (checkBoost(combatant.held_item?.intimidate_boost)) return true;
      if (checkBoost(combatant.custom_held_item?.intimidate_boost)) return true;
    }
  }
  
  // 1. Ability triggers
  const abTriggers = abilityOff ? [] : getAbilityTriggers(combatant);

  // 2. Held item triggers
  const itemsSuppressed = isMagicRoomActive(state);
  const includeItems = !combatant.held_item_consumed && !itemsSuppressed;
  const itemTriggers = getItemTriggers(combatant);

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
    ...(roomTriggers || []),
    ...sideConditionRules(combatant, state?.session)
  ];
  if (allTriggers.length === 0) return false;

  for (const rule of allTriggers) {
    if (rule.event?.id !== 'passive') continue;
    const provided = (rule.actions || []).map((a: any) => actionProvides(a, actionId)).filter(Boolean) as Record<string, any>[];
    if (provided.length === 0) continue;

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
    if (!evaluateAllConditions(rule.conditions, combatant, context)) continue;
    if (!expectedParams) return true;
    // Compare ignoring case and punctuation ('Sp. Atk' vs 'special-attack')
    if (provided.some(params => Object.entries(expectedParams).every(([k, v]) => lettersOnly(params[k]) === lettersOnly(v)))) return true;
  }
  return false;
}

/**
 * Extracts a dynamic stat multiplier (e.g., Huge Power) from 'multiply_stat' actions on passive triggers.
 */
export function getPassiveStatMultiplier(combatant: any, state: any, statName: string): number {
  return getPassiveStatModifiers(combatant, state, statName).reduce((a, b) => a * b, 1);
}

const normalizeStatName = (s: string) => {
  const val = String(s || '').toLowerCase().replace(/[^a-z]/g, '');
  if (val === 'specialattack' || val === 'spatk') return 'spatk';
  if (val === 'specialdefense' || val === 'spdef') return 'spdef';
  return val;
};

/**
 * PS sim/pokemon.ts getBestStat(false, true): the highest of Atk, Def, SpA, SpD, Spe with stat stages but without
 * Modify<Stat> effects; a tie keeps the first in that order. (PS fixes it when the boost starts; we read it live.)
 */
function bestStatOf(combatant: any, state: any): string {
  let best = 'attack';
  let bestValue = 0;
  for (const stat of ['attack', 'defense', 'special-attack', 'special-defense', 'speed']) {
    const value = getEffectiveStat(combatant, stat, state, false, false, false, false);
    if (value > bestValue) { best = stat; bestValue = value; }
  }
  return normalizeStatName(best);
}

/**
 * The Modify<Stat> multipliers on a combatant's stat (PS runEvent ModifyAtk/ModifyDef/...: chained, then one
 * modify): its own multiply_stat passives (ability unless suppressed or, on the defending side, bypassed by Mold
 * Breaker; item; statuses), other Pokémon's stat auras (Ruin abilities) and Flower Gift.
 */
export function getPassiveStatModifiers(combatant: any, state: any, statName: string): number[] {
  if (!combatant) return [];
  const mods: number[] = [];

  // 1. Check ability triggers
  const abTriggers = isAbilitySuppressed(combatant, state) || isAbilityBypassedFor(combatant, state) ? [] : getAbilityTriggers(combatant);

  // 2. Check held item triggers
  const itemsSuppressed = isMagicRoomActive(state);
  const includeItems = !combatant.held_item_consumed && !itemsSuppressed;
  const itemTriggers = getItemTriggers(combatant);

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
              mods.push(multVal);
            }
          }
          // PS protosynthesis/quarkdrive condition.onModify<Stat>: only the best stat (getBestStat) is boosted;
          // Speed takes its own multiplier (chainModify(1.5))
          if (action.id === 'boost_best_stat' && normalizeStatName(statName) === bestStatOf(combatant, state)) {
            const p = action.parameters || {};
            const m = normalizeStatName(statName) === 'speed' ? (p.speed_multiplier ?? p.multiplier) : p.multiplier;
            if (m !== undefined) mods.push(evaluateFormula(String(m), combatant, undefined, context, true));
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
    const abTriggers = getAbilityTriggers(other);
    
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
              
              mods.push(multiplier);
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
    // PS flowergift: `['sunnyday', 'desolateland'].includes(pokemon.effectiveWeather())` of the boosted Pokémon (Cloud
    // Nine, Utility Umbrella)
    const weather = effectiveWeather(state, state?.battleEngine?.weather || state?.session?.field_effects?.weather || state?.weather || '', combatant);
    if (weatherMatches(weather, 'sun')) {
      const engine = state?.battleEngine || state;
      const combatants = engine?.combatants || [];
      const hasFlowerGiftActive = combatants.some((c: any) => 
        c.side === combatant.side && 
        c.current_hp > 0 && 
        checkDynamicProperty(c, state, 'flower_gift_active')
      );
      if (hasFlowerGiftActive) {
        mods.push(1.5);
      }
    }
  }

  return mods;
}

export function getDynamicStabMultiplier(combatant: any, _state: any, context: any, defaultStab: number): number {
  if (!combatant) return defaultStab;
  
  const abTriggers = getAbilityTriggers(combatant);
  
  const itemTriggers = getItemTriggers(combatant);
  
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

/** The PS damage-calc step a damage modifier applies at (sim/battle-actions.ts getDamage / modifyDamage). */
export type DamageStep = 'base_power' | 'attack' | 'defense' | 'damage' | 'accuracy';

/**
 * The step of a multiply_damage action: its `step` parameter ('Base Power' = PS onBasePower, 'Attack' = onModifyAtk /
 * onModifySpA, 'Defense' = onModifyDef / onModifySpD, 'Damage' = onModifyDamage, the default). multiply_base_power
 * is always the base-power step.
 */
export function damageStepOf(action: any): DamageStep {
  if (action?.id === 'multiply_base_power') return 'base_power';
  if (action?.id === 'modify_accuracy') return 'accuracy';
  const step = lettersOnly(action?.parameters?.step);
  if (step.startsWith('base')) return 'base_power';
  if (step.startsWith('att')) return 'attack';
  if (step.startsWith('def')) return 'defense';
  return 'damage';
}

/**
 * Whose damage-modifier rule this is, with PS owner semantics: 'attacker' (the holder's own attacks: onBasePower,
 * onModifyAtk, onModifyDamage), 'target' (hits on the holder: onSourceBasePower, onSourceModifyAtk,
 * onSourceModifyDamage, onModifyDef), 'attacker side' / 'target side' (the holder or its allies: onAllyBasePower,
 * onAllyModifySpD...) or 'any' (onAnyBasePower: auras). The event's `owner` parameter says it; rules without one
 * are the target's for on_damage_calculation (always the hit Pokémon's event) or when they test check_is_target /
 * check_attacker_is_enemy, the attacker side's with check_attacker_is_ally, the target side's with
 * check_target_is_ally, and otherwise the attacker's.
 */
export function damageRuleOwner(rule: any): string {
  const owner = String(rule?.event?.parameters?.owner || '').toLowerCase().trim();
  if (owner && !owner.startsWith('auto')) return owner;
  const ids = (rule?.conditions || []).map((c: any) => c.id);
  if (rule?.event?.id === 'on_damage_calculation') return 'target';
  if (ids.some((id: string) => ['check_is_target', 'check_is_defender', 'check_attacker_is_enemy'].includes(id))) return 'target';
  if (ids.includes('check_attacker_is_ally')) return 'attacker side';
  if (ids.includes('check_target_is_ally')) return 'target side';
  return 'attacker';
}

function holdsDamageRule(owner: string, holder: any, attacker: any, defender: any): boolean {
  switch (owner) {
    case 'target': return !!defender && holder.id === defender.id;
    case 'attacker side': return !!attacker && holder.side === attacker.side;
    case 'target side': return !!defender && holder.side === defender.side;
    case 'any': return true;
    default: return !!attacker && holder.id === attacker.id;
  }
}

/**
 * The multipliers every active Pokémon's ability and item give this hit at one damage step, each from the rules its
 * holder owns for this hit (damageRuleOwner): Charcoal and Blaze boost only their holder's attacks, Thick Fat and a
 * resist berry only cut hits on their holder, Battery helps allies. A defending-side ability is skipped when the
 * attacker bypasses abilities (Mold Breaker); suppressed abilities (Gastro Acid, Neutralizing Gas) and consumed or
 * Magic Room items give nothing. Field auras (Fairy Aura, Aura Break) are base-power modifiers (PS onAnyBasePower).
 */
export function getDamageModifiers(
  attacker: any,
  defender: any,
  move: any,
  state: any,
  step: DamageStep,
  typeMultiplier: number = 1.0,
  isCritical: boolean = false
): number[] {
  const mods: number[] = [];
  if (!attacker && !defender) return mods;
  const engine = state?.battleEngine || state || {};
  // The attacker and defender as passed are the current state; others come from the field
  const field: any[] = (engine.combatants || []).filter((c: any) => c && c.id !== attacker?.id && c.id !== defender?.id && c.current_hp > 0);
  const holders = [attacker, defender, ...field].filter((c, i, all) => c && all.findIndex(o => o?.id === c.id) === i);
  const attackerBypasses = !!attacker && doesAttackerBypassAbilities(attacker, state);
  const context = {
    session: state?.session,
    battleEngine: engine,
    attacker,
    target: defender,
    defender,
    move,
    typeMultiplier,
    isCritical,
    calculated_damage: 0,
    damageType: (move?.category || '').toLowerCase() === 'status' ? 'indirect' : 'direct'
  };

  for (const holder of holders) {
    const onDefendingSide = !!defender && holder.id !== attacker?.id && (holder.id === defender.id || holder.side === defender.side);
    const abilityBypassed = attackerBypasses && onDefendingSide && isBreakableAbility(holder);
    const abilityRules = abilityBypassed || isAbilitySuppressed(holder, state) ? [] : getAbilityTriggers(holder);
    const itemRules = holder.held_item_consumed || isMagicRoomActive(state) ? [] : getItemTriggers(holder);
    // A volatile's base-power boost (PS helpinghand.condition.onBasePower); status damage penalties (burn) are
    // applied separately (statusDamageModifiers)
    const statusRules = (holder.status_conditions || []).flatMap((s: any) => StatusMechanics[String(s?.type || s || '').toLowerCase()] || [])
      .filter((r: any) => r.event?.parameters?.owner || r.actions?.every((a: any) => a.id === 'multiply_base_power'));
    for (const rule of [...abilityRules, ...itemRules, ...statusRules]) {
      if (rule.event?.id !== 'passive' && rule.event?.id !== 'on_damage_calculation') continue;
      const actions = (rule.actions || []).filter((a: any) =>
        (a.id === 'multiply_damage' || a.id === 'multiply_base_power' || a.id === 'modify_accuracy') && damageStepOf(a) === step);
      if (actions.length === 0 || !holdsDamageRule(damageRuleOwner(rule), holder, attacker, defender)) continue;
      if (!evaluateAllConditions(rule.conditions, holder, context)) continue;
      for (const action of actions) {
        const m = evaluateFormula(String(action.parameters?.multiplier), holder, defender, context, true);
        if (!isNaN(m)) mods.push(m);
      }
    }
  }

  // The move's own onBasePower / onModifyDamage (PS data/moves.ts facade / brine / venoshock / collisioncourse: a
  // chainModify in the move's handler), from its passive rules: official MoveMechanics or the homebrew move's triggers
  if (move && attacker) {
    for (const rule of [...(MoveMechanics[moveSlug(move)] || []), ...(move.triggers || [])]) {
      if (rule.event?.id !== 'passive') continue;
      const actions = (rule.actions || []).filter((a: any) =>
        (a.id === 'multiply_damage' || a.id === 'multiply_base_power') && damageStepOf(a) === step);
      if (actions.length === 0 || !evaluateAllConditions(rule.conditions, attacker, context)) continue;
      for (const action of actions) {
        const m = evaluateFormula(String(action.parameters?.multiplier), attacker, defender, context, true);
        if (!isNaN(m)) mods.push(m);
      }
    }
  }

  if (step === 'base_power') mods.push(...auraModifiers(holders, move, state));
  if (step === 'attack' && attacker) {
    const powered = poweredUpModifier(attacker, move?.type, state);
    if (powered !== 1) mods.push(powered);
  }
  return mods;
}

/**
 * PS data/abilities.ts fairyaura / darkaura onAnyBasePower: chainModify([5448, 4096]) for every move of the type, or
 * [3072, 4096] with Aura Break (aurabreak onAnyTryPrimaryHit sets move.hasAuraBreak). Homebrew auras: apply_aura with
 * any multiplier; aura_break Invert / Negate / Scale.
 */
function auraModifiers(holders: any[], move: any, state: any): number[] {
  const alive = holders.filter(c => c.current_hp > 0);
  const breaks = alive.flatMap(c => getPassiveActionParameters(c, state, 'aura_break'));
  const mods: number[] = [];
  const moveType = String(move?.type || '').toLowerCase();
  // PS move.auraBooster: one holder of a given aura boosts the move; a second Dark Aura doesn't stack.
  const boosted = new Set<string>();
  for (const aura of alive.flatMap(c => getPassiveActionParameters(c, state, 'apply_aura'))) {
    const auraType = String(aura.parameters?.move_type || '').toLowerCase();
    if (auraType !== 'all' && auraType !== moveType) continue;
    const auraKey = `${aura.sourceId}|${auraType}`;
    if (boosted.has(auraKey)) continue;
    boosted.add(auraKey);
    const raw = parseFloat(aura.parameters?.multiplier) || 1.33;
    const isOfficial = Math.abs(raw - 1.33) < 0.01;
    let mult = isOfficial ? 5448 / 4096 : raw;
    for (const b of breaks) {
      const target = String(b.parameters?.target_aura_type || 'all').toLowerCase();
      if (target !== 'all' && target !== auraType) continue;
      const effect = b.parameters?.effect || 'Invert';
      if (effect === 'Negate') mult = 1;
      else if (effect === 'Scale') mult = 1 + (raw - 1) * (parseFloat(b.parameters?.scale_factor) || 1);
      else mult = isOfficial ? 3072 / 4096 : 1 / raw;
    }
    mods.push(mult);
  }
  return mods;
}

/**
 * Type effectiveness of an attacker's move, with PS move.ignoreImmunity (Scrappy, Mind's Eye: Normal and Fighting hit
 * Ghost): a type that would make the move miss counts as neutral, the others still apply. Homebrew:
 * ignore_type_immunity { move_types: 'normal,fighting' }.
 */
export function typeMultiplierIgnoringImmunity(attacker: any, moveType: string, defenderTypes: string[], state: any, customTypes: Record<string, any> = {}, defender?: any): number {
  const mult = moveTypeMultiplier(attacker, moveType, defenderTypes, state, customTypes, defender);
  if (!mult || !defender) return mult;
  // PS tarshot.condition.onEffectiveness: a Fire move gets typeMod + 1 (x2) on the holder's first type, so once, and
  // not when it is immune (runImmunity comes first). Homebrew: a status / ability / item passive extra_weakness.
  const extra = getHolderPassives(defender, state, 'extra_weakness')
    .filter((p: any) => String(p.parameters?.move_type || '').toLowerCase() === String(moveType).toLowerCase()).length;
  return mult * 2 ** extra;
}

function moveTypeMultiplier(attacker: any, moveType: string, defenderTypes: string[], state: any, customTypes: Record<string, any>, defender?: any): number {
  // PS deltastream.onEffectiveness: in Strong Winds a move super effective on the Flying type is neutral on that type
  // (a passive neutralize_weakness on the effective weather; off under Cloud Nine / Air Lock)
  const fieldState = state?.battleEngine ? state : { battleEngine: state || {}, session: state?.session };
  const weather = effectiveWeather(fieldState);
  const neutral = weather ? weatherRuleChain(weather).filter((r: any) => r.event?.id === 'passive').flatMap((r: any) => r.actions || [])
    .filter((a: any) => a.id === 'neutralize_weakness').map((a: any) => String(a.parameters?.type || '').toLowerCase()) : [];
  // The move's own effectiveness handler (pass `state.move`): PS freezedry.onEffectiveness (Water: 2x), flyingpress
  // (typeMod + Flying's effectiveness); immunity still comes from the move's type alone (runImmunity)
  const effMods = attacker && state?.move ? getMovePassiveParams(attacker, state.move, state, 'modify_type_effectiveness') : [];
  const perType = (t: string) => {
    let m = getTypeMultiplier(moveType, [t], customTypes);
    if (m > 1 && neutral.includes(String(t).toLowerCase())) m = 1;
    if (m === 0) return 0;
    for (const p of effMods) {
      if (p.also_type) m *= getTypeMultiplier(String(p.also_type).toLowerCase(), [t], customTypes) || 1;
      if (p.defender_type && String(p.defender_type).toLowerCase() === String(t).toLowerCase()) m = Number(p.multiplier ?? 2);
    }
    return m;
  };
  const mult = neutral.length > 0 || effMods.length > 0 ? defenderTypes.reduce((m, t) => m * perType(t), 1) : getTypeMultiplier(moveType, defenderTypes, customTypes);
  if (mult !== 0) return mult;
  // PS data/items.ts ringtarget onNegateImmunity false: the holder's types give no immunity (Normal hits a Ghost)
  if (defender && checkDynamicProperty(defender, state, 'negate_type_immunity')) return defenderTypes.reduce((m, t) => m * (perType(t) || 1), 1);
  if (!attacker) return mult;
  const ignores = getPassiveActionParameters(attacker, state, 'ignore_type_immunity').some((p: any) =>
    String(p.parameters?.move_types || '').toLowerCase().split(',').map(s => s.trim()).includes(String(moveType).toLowerCase()));
  if (!ignores) return mult;
  return defenderTypes.reduce((m, t) => m * (perType(t) || 1), 1);
}

export function doesCombatantSuppressWeather(combatant: any, state?: any, target?: any): boolean {
  if (!combatant || combatant.current_hp <= 0) return false;
  return checkDynamicProperty(combatant, state, 'suppress_weather', undefined, { target });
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

/**
 * PS sim/battle.ts checkMoveMakesContact: the move's contact flag, unless the attacker's ability or item says
 * prevents_contact (Long Reach: longreach onModifyMove deletes flags.contact; Protective Pads).
 */
export function makesContact(move: any, attacker: any, state?: any): boolean {
  // (with the move in context: Punching Glove's prevents_contact is for punch moves only)
  return moveHasFlag(move || {}, 'contact') && !checkDynamicProperty(attacker, state, 'prevents_contact', undefined, { move });
}

export function getContactRecoilPercent(combatant: any, _state?: any): number {
  if (!combatant) return 0;
  if (combatant.ability?.contact_recoil_percent !== undefined) return combatant.ability.contact_recoil_percent;
  if (combatant.custom_ability?.contact_recoil_percent !== undefined) return combatant.custom_ability.contact_recoil_percent;

  const triggers = getAbilityTriggers(combatant);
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

  let priority = move.priority ?? getPsMove(move)?.priority ?? 0;

  const engineContext = state?.battleEngine ? state : {
    session: state?.session || state,
    battleEngine: {
      weather: state?.session?.field_effects?.weather || 'Clear',
      combatants: state?.battleEngine?.combatants || []
    }
  };

  // Priority bonuses are passive rules. *_active flags gate on the move here; modify_priority rules
  // (on the user's ability/item, or on the move's own rules, e.g. Grassy Glide) gate with their conditions.
  const has = (prop: string) => checkDynamicProperty(pokemon, engineContext, prop);
  if ((move.type || '').toLowerCase() === 'flying') {
    if (pokemon && pokemon.current_hp === pokemon.max_hp && has('gale_wings_active')) priority += 1;
  }
  if ((move.category || '').toLowerCase() === 'status' && has('prankster_active')) priority += 1;
  const isHealingMove = moveHasFlag(move, 'heal') ||
    (move.triggers || []).some((r: any) => r.actions?.some((a: any) => a.id === 'restore_hp'));
  if (isHealingMove && has('triage_active')) priority += 3;

  for (const p of getMovePassiveParams(pokemon, move, engineContext, 'modify_priority')) {
    priority += Number(p.amount) || 0;
  }

  return priority;
}

/** PS sim/battle-actions.ts getDamage, Gen 7+: the 1-in-N crit chance per crit stage (stage 0 never crits). */
const CRIT_MULT = [0, 24, 8, 2, 1];

/**
 * A hit's critical-hit chance in %, per PS getDamage: willCrit moves always crit; otherwise the stage is the
 * move's critRatio (default 1; Stone Edge 2) plus ModifyCritRatio bonuses, clamped to 0-4, then 1/[0,24,8,2,1].
 * Bonuses: `boost_critical_stage` passives (+`stages`, default 1: Scope Lens, Razor Claw, Super Luck),
 * `focus_critical_rate` passives (+2: Leek/Stick, Lucky Punch), the Focus Energy status (+2) and Dragon Cheer
 * (+2 for Dragon types, else +1). An always_critical passive (Merciless) is a sure crit.
 */
export function getCritChance(attacker: any, target: any, move: any, state?: any): number {
  if (!move) return 100 / CRIT_MULT[1];
  if (move.willCrit ?? getPsMove(move)?.willCrit) return 100;
  const context = { ...(state?.battleEngine ? state : { battleEngine: state || {} }), attacker, target, defender: target, move };
  if (checkDynamicProperty(attacker, context, 'always_critical', undefined, context)) return 100;
  let stage = move.critRatio ?? getPsMove(move)?.critRatio ?? 1;
  for (const act of getPassiveActionParameters(attacker, context, 'boost_critical_stage')) stage += Number(act.parameters?.stages) || 1;
  stage += 2 * getPassiveActionParameters(attacker, context, 'focus_critical_rate').length;
  const statuses = (attacker?.status_conditions || []).map((s: any) => String(s.type || '').toLowerCase());
  if (statuses.includes('focus energy')) stage += 2;
  if (statuses.includes('dragon cheer')) stage += (attacker.types || []).some((t: string) => t.toLowerCase() === 'dragon') ? 2 : 1;
  stage = Math.max(0, Math.min(4, stage));
  return stage === 0 ? 0 : 100 / CRIT_MULT[stage];
}

/**
 * Parameters of a passive action that applies to this use of the move: from the move's own passive rules
 * (official MoveMechanics or the homebrew move's triggers) and the user's ability/item passives, when their
 * conditions pass with the move in context. E.g. Grassy Glide's modify_priority, Water Shuriken's move_override.
 */
/**
 * The status that locks `c` into a move (PS pokemon.getLockedMove: onLockMove): Locked Move (Outrage, Rollout) or a
 * status whose rules have a passive locks_move (Uproar); its `move` is the move.
 */
export function lockingStatus(c: any): any {
  return (c?.status_conditions || []).find((s: any) => s?.move && (statusId(s.type) === 'lockedmove' ||
    (StatusMechanics[String(s.type).toLowerCase()] || []).some((r: any) => r.event?.id === 'passive' && (r.actions || []).some((a: any) => a.id === 'locks_move'))));
}

export function getMovePassiveParams(user: any, move: any, state: any, actionId: string): any[] {
  if (!move) return [];
  const ctx = { ...(state?.battleEngine ? state : { battleEngine: state || {} }), attacker: user, move, isEvaluatingPassive: true };
  const out = getPassiveActionParameters(user, ctx, actionId).map(p => p.parameters || {});
  for (const rule of [...(MoveMechanics[moveSlug(move)] || []), ...(move.triggers || [])]) {
    if (rule.event?.id !== 'passive' || !evaluateAllConditions(rule.conditions, user, ctx)) continue;
    for (const a of rule.actions || []) if (a.id === actionId) out.push(a.parameters || {});
  }
  return out;
}

export function isTargetImmuneToPriority(attacker: any, target: any, move: any, state?: any): boolean {
  if (!attacker || !target || !move) return false;

  // 1. Self-targeting moves and the ignores_priority_block group (Pursuit, Metronome) are never blocked
  if (move.target_type === 'self' || move.tabletop_mechanics?.range_type === 'self' || moveHasFlag(move, 'ignores_priority_block')) {
    return false;
  }

  const engine = state?.battleEngine || state || {};

  // 2. PS data/abilities.ts dazzling/queenlymajesty/armortail onFoeTryMove: moves aimed at the foe's side
  // ('foeSide': hazards) and at the whole field ('all', except Perish Song, Flower Shield, Rototiller) are not
  // blocked; spread moves are. Homebrew moves use the PokéAPI-style target names.
  const psTarget = getPsMove(move)?.target;
  const fieldTarget = psTarget
    ? psTarget === 'self' || psTarget === 'foeSide' || (psTarget === 'all' && !['perishsong', 'flowershield', 'rototiller'].includes(toPsId(move.id || move.name)))
    : ['user', 'opponents-field', 'users-field', 'entire-field'].includes(String(move.target || ''));
  if (fieldTarget) {
    return false;
  }
  
  const combatants = engine.combatants || state.activeCombatants || [];
  const mockEngine = {
    ...engine,
    combatants
  };
  
  const beforeMoveResults = broadcastBattleEvent(mockEngine, 'on_before_move_execution', {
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

/**
 * PS data/moves.ts psychicterrain.condition.onTryHit: a move whose priority (after Prankster, Gale Wings...) is above
 * 0.1, aimed at a foe that is grounded and not semi-invulnerable, fails; self-targeting moves don't count. The terrain
 * says so with a passive priority_immunity for its (grounded) holders, so a homebrew terrain can do the same.
 */
export function terrainBlocksPriority(attacker: any, target: any, move: any, state?: any): boolean {
  if (!attacker || !target || attacker.side === target.side) return false;
  const psTarget = getPsMove(move)?.target;
  if (psTarget === 'self' || move.target_type === 'self' || move.target === 'user') return false;
  if (getModifiedMovePriority(attacker, move, state) <= 0.1) return false;
  if (isCombatantSemiInvulnerable(target, move, state).isInvulnerable) return false;
  return checkDynamicProperty(target, state, 'priority_immunity');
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

/** Whether an absorb_damage action takes this move: by its type, or by a move flag (Wind Rider: flags.wind). */
function absorbsMove(params: any, moveType: string, move?: any): boolean {
  if (params?.move_flag) return !!move && moveHasFlag(move, String(params.move_flag).toLowerCase());
  return String(params?.type || '').toLowerCase() === String(moveType || '').toLowerCase();
}

/**
 * The live Pokémon that draws this move to itself (PS lightningrod / stormdrain onAnyRedirectTarget): an absorb_damage
 * with redirect for the move's type, on anyone but the user, for single-target moves (PS target normal, any,
 * adjacentFoe, randomNormal; not pledge combos). Mold Breaker ignores it (breakable).
 */
/**
 * PS followme / ragepowder condition.onFoeRedirectTarget (sim/pokemon.ts getMoveTargets): the foe of `actor` whose
 * redirect_moves passive (Follow Me / Rage Powder status) draws this single-target move aimed at `targetId`, or null.
 * Not for a tracksTarget move (track_target: Snipe Shot, Stalwart, Propeller Tail), and Rage Powder not for a Grass /
 * powder-immune attacker. Shared by the executor and the turn preview.
 */
export function followMeDrawer(actor: any, move: any, targetIds: string[], targetId: string, combatants: any[], state: any): any | null {
  if (getMovePassiveParams(actor, move, state, 'track_target').length > 0) return null;
  const psTarget = getPsMove(move)?.target || ({ 'users-field': 'allySide', 'user-and-allies': 'allyTeam' } as Record<string, string>)[move?.target];
  const isStatus = String(move?.category || 'physical').toLowerCase() === 'status';
  const singleTarget = new Set(targetIds).size === 1 && targetId !== actor.id &&
    (psTarget ? ['normal', 'any', 'adjacentFoe', 'randomNormal'].includes(psTarget) : !isStatus || String(move?.target || 'selected-pokemon') === 'selected-pokemon');
  if (!singleTarget) return null;
  return combatants.find((o: any) => o.side !== actor.side && o.current_hp > 0 && o.id !== targetId &&
    getHolderPassives(o, state, 'redirect_moves').some((p: any) => !p.parameters?.powder ||
      !((actor.types || []).some((t: string) => t.toLowerCase() === 'grass') || checkDynamicProperty(actor, state, 'powder_immunity')))) || null;
}

export function findMoveRedirector(actor: any, move: any, moveType: string, combatants: any[], state?: any): any | null {
  const psTarget = getPsMove(move)?.target;
  if (psTarget ? !['normal', 'any', 'adjacentFoe', 'randomNormal'].includes(psTarget) : false) return null;
  if (moveHasFlag(move, 'pledgecombo') || doesAttackerBypassAbilities(actor, state)) return null;
  return combatants.find((c: any) => c && c.id !== actor.id && c.current_hp > 0 && !isAbilitySuppressed(c, state) &&
    getAbilityTriggers(c).some((r: any) => r.event?.id === 'passive' && (r.actions || []).some((a: any) =>
      a.id === 'absorb_damage' && String(a.parameters?.redirect).toLowerCase() === 'true' && absorbsMove(a.parameters, moveType, move)))) || null;
}

/**
 * PS flashfire condition onModifyAtk / onModifySpA: 1.5x for moves of the absorbed type while the absorber still has
 * a "Power Up Offense" absorb for it (the powered_up_by_<type> flag; cleared on switch-out).
 */
export function poweredUpModifier(attacker: any, moveType: string, state?: any): number {
  const type = String(moveType || '').toLowerCase();
  if (!attacker?.[`powered_up_by_${type}`] || isAbilitySuppressed(attacker, state)) return 1;
  const still = getAbilityTriggers(attacker).some((r: any) => (r.actions || []).some((a: any) =>
    a.id === 'absorb_damage' && a.parameters?.effect === 'Power Up Offense' && String(a.parameters?.type || '').toLowerCase() === type));
  return still ? 1.5 : 1;
}

function checkDynamicAbsorption(combatant: any, state: any, incomingType: string, move?: any): TypeInterceptionResult {
  if (!combatant) return { wasAbsorbed: false };
  
  // 1. Abilities
  const abTriggers = getAbilityTriggers(combatant);

  // 2. Held Items
  const itemsSuppressed = isMagicRoomActive(state);
  const includeItems = !combatant.held_item_consumed && !itemsSuppressed;
  const itemTriggers = getItemTriggers(combatant);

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
          if (action.id === 'absorb_damage' && absorbsMove(action.parameters, incomingType, move)) {
            const p = action.parameters || {};
            const effect = p.effect || 'Nullify Only';
            const stages = Number(p.boost_stages ?? 1) || 0;
            const boost = p.boost_stat && p.boost_stat !== 'None' && stages ? { stat: p.boost_stat, stages } : undefined;
            if (effect === 'Heal 25%') return { wasAbsorbed: true, healPercent: 0.25, boost };
            if (effect === 'Power Up Offense') return { wasAbsorbed: true, activateFlag: `powered_up_by_${incomingType.toLowerCase()}`, boost };
            return { wasAbsorbed: true, boost }; // Nullify Only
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
  state?: any,
  move?: any
): TypeInterceptionResult {
  if (!target) return { wasAbsorbed: false };
  const mt = moveType.toLowerCase();
  
  // Evaluate explicit 'absorb_damage' action from homebrew engine
  const absorbResult = checkDynamicAbsorption(target, state, mt, move);
  if (absorbResult.wasAbsorbed) return absorbResult;
  
  // Generic Wonder Guard / Immunity check via rules
  const triggers = getAbilityTriggers(target);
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

      // A status move deals no damage, so a 0x damage rule (Magic Guard, Wonder Guard) doesn't make the holder immune to it
      if (rule.event?.id === 'on_damage_calculation' && moveCategory.toLowerCase() !== 'status') {
        const context = {
          battleEngine: state?.battleEngine || state || {},
          attacker: state?.attacker || (state?.combatants?.find((c: any) => c.side !== target.side)),
          target: target,
          defender: target,
          move: { ...(move || {}), type: moveType, category: moveCategory },
          typeMultiplier,
          isCritical: false,
          damageType: 'direct'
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
  const abTriggers = getAbilityTriggers(target);
  const itemTriggers = getItemTriggers(target);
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
  // A move's own ignoreAbility (PS moongeistbeam / sunsteelstrike / photongeyser): set by the executor for its move
  if (attacker.move_ignores_abilities === true) return true;
  return checkDynamicProperty(attacker, state, 'bypass_abilities');
}

/** Whether `holder`'s ability is ignored because the attacker in `state` (someone else) bypasses abilities (Mold Breaker). */
/**
 * PS flags.breakable (data/psAbilities.json, built from data/abilities.ts): the abilities Mold Breaker, Teravolt and
 * Turboblaze ignore. A homebrew ability is breakable unless it says mold_breaker_immune.
 */
export function isBreakableAbility(c: any): boolean {
  if (!c || abilityHas(c, 'mold_breaker_immune')) return false;
  if (c.custom_ability) return true;
  return PS_BREAKABLE.has(toPsId(c.ability_id || ''));
}

/** Whether `state.attacker` ignores the holder's ability right now: it bypasses abilities and this one is breakable. */
export function isAbilityBypassedFor(holder: any, state?: any): boolean {
  const attacker = state?.attacker;
  if (!holder || !attacker || attacker.id === holder.id || hasAbilityShield(holder, state)) return false;
  return isBreakableAbility(holder) && doesAttackerBypassAbilities(attacker, state);
}

/** Whether a Pokémon's ability or item immunity to this status also protects its allies (protects_allies). */
function shieldsAllies(ally: any, state: any, status: string): boolean {
  const rules = [
    ...(isAbilitySuppressed(ally, state) || isAbilityBypassedFor(ally, state) ? [] : getAbilityTriggers(ally)),
    ...(ally.held_item_consumed || isMagicRoomActive(state) ? [] : getItemTriggers(ally))
  ];
  const context = { ...(state?.battleEngine ? state : { battleEngine: state || {} }), attacker: ally, isEvaluatingPassive: true };
  return rules.some((rule: any) =>
    ['passive', 'on_incoming_status'].includes(rule.event?.id) &&
    (rule.actions || []).some((a: any) => String(a.parameters?.protects_allies).toLowerCase() === 'true' &&
      ((actionProvides(a, 'status_immunity_all') && (isMajorStatus(status) || statusId(status) === 'yawn')) || actionProvides(a, `status_immunity_${status}`) ||
        (a.id === 'block_status' && a.parameters?.status_value && statusMatches(status, a.parameters.status_value)))) &&
    evaluateAllConditions(rule.conditions, ally, context));
}

export function isImmuneToStatus(combatantOrAbilityId: any, statusName: string, state?: any): boolean {
  if (!combatantOrAbilityId) return false;
  
  let combatant: any = null;
  if (typeof combatantOrAbilityId === 'string') {
    combatant = { ability_id: combatantOrAbilityId };
  } else {
    combatant = combatantOrAbilityId;
  }
  
  // Status names compare through statusMatches (ruleHelpers): any spelling, and a poison immunity covers bad poison
  const st = statusName.toLowerCase();

  // PS comatose.onSetStatus: only a major status (volatiles such as confusion or Nightmare still start)
  if (isMajorStatus(statusName) && checkDynamicProperty(combatant, state, 'comatose_status_treatment')) return true;

  // Evaluate dynamic status immunity rules
  if (typeof combatantOrAbilityId !== 'string') {
    const checkStatusRules = (c: any) => {
      const abTriggers = isAbilitySuppressed(c, state) || isAbilityBypassedFor(c, state) ? [] : getAbilityTriggers(c);
      const itemTriggers = getItemTriggers(c);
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
                if (statusParam === 'all' || statusMatches(statusName, statusParam)) {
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
  }

  // PS purifyingsalt / shieldsdown / mistyterrain: onSetStatus blocks the major statuses, onTryAddVolatile only Yawn
  if ((isMajorStatus(statusName) || statusId(statusName) === 'yawn') && checkDynamicProperty(combatant, state, 'status_immunity_all')) return true;
  if (checkDynamicProperty(combatant, state, `status_immunity_${st}`)) return true;

  // The weather's own immunities (PS sunnyday / desolateland onImmunity: `if (type === 'frz') return false`): a passive
  // block_status on the weather or one it counts_as (harsh sunshine), off while Cloud Nine / Air Lock is out
  const fieldState = state?.battleEngine ? state : { battleEngine: state || {}, session: state?.session };
  const weather = typeof combatantOrAbilityId === 'string' ? '' : effectiveWeather(fieldState);
  if (weather) {
    const context = { ...fieldState, target: combatant, isEvaluatingPassive: true };
    const blocks = weatherRuleChain(weather).some((rule: any) => rule.event?.id === 'passive' &&
      (rule.actions || []).some((a: any) => a.id === 'block_status' &&
        (String(a.parameters?.status ?? 'all').toLowerCase() === 'all' || statusMatches(statusName, String(a.parameters.status)))) &&
      evaluateAllConditions(rule.conditions, combatant, context));
    if (blocks) return true;
  }

  // An ally's immunity covers this Pokémon only when it says protects_allies (PS onAllySetStatus /
  // onAllyTryAddVolatile: Aroma Veil, Sweet Veil, Pastel Veil); Immunity, Insomnia, Purifying Salt... are the holder's own.
  if (typeof combatantOrAbilityId !== 'string' && combatant.side) {
    const engine = state?.battleEngine || state;
    const allies = (engine?.combatants || []).filter((c: any) => c.side === combatant.side && c.id !== combatant.id && c.current_hp > 0);
    if (allies.some((ally: any) => shieldsAllies(ally, state, st))) return true;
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
      if (statusMatches(statusName, act.parameters?.status || '')) {
        const bypassTypes = String(act.parameters?.bypass_type || '').toLowerCase().split(',').map(t => t.trim());
        const targetTypes = (combatant.types || []).map((t: string) => t.toLowerCase());
        if (targetTypes.some(t => bypassTypes.includes(t))) {
          bypassesTypeImmunity = true;
          break;
        }
      }
    }
  }

  const hasCorrosion = bypassesTypeImmunity || (attacker ? checkDynamicProperty(attacker, state, 'corrosion_active') : false);

  // Type immunities (Fire can't be burned...) come from the type's status_immunities; Corrosion bypasses the poison ones
  const typeImmunity = (combatant.types || []).flatMap((t: string) => TypeEffectiveness[t.toLowerCase()]?.status_immunities || [])
    .find((immune: string) => statusMatches(statusName, immune));
  if (typeImmunity && !(statusMatches(typeImmunity, 'poison') && hasCorrosion)) return true;
  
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

  // PS data/conditions.ts commanding.onInvulnerability: return false (no move reaches a commanding Tatsugiri)
  if (combatant.status_conditions?.some((s: any) => String(s.type).toLowerCase() === 'commanding')) return { isInvulnerable: true, bypasses: false };

  if (!isFlying && !isUnderground && !isUnderwater) {
    return { isInvulnerable: false, bypasses: false };
  }

  if (!move) return { isInvulnerable: true, bypasses: false };
  const moveNameLower = moveSlug(move.id || move.name || '');

  const rules: any[] = move.triggers?.length ? move.triggers : (MoveMechanics[moveNameLower] || []);
  const bypassAction = rules.find(r => r.actions?.some((a: any) => a.id === 'bypass_semi_invulnerability'))
    ?.actions.find((a: any) => a.id === 'bypass_semi_invulnerability');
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
  if (!combatant.held_item_consumed && !isMagicRoomActive(state) && !ownItemSuppressed(combatant)) {
    if (combatant.held_item?.convert_move_type) return combatant.held_item.convert_move_type;
    if (combatant.custom_held_item?.convert_move_type) return combatant.custom_held_item.convert_move_type;
  }
  return null;
}

let isEvaluatingModifiedMoveType = false;

/** The move's type after the attacker's convert_move_type rules (-ate abilities, Normalize; gated by their conditions,
 *  which see `move`: PS noModifyType exceptions). */
export function getModifiedMoveType(attacker: any, baseType: string, state?: any, move?: any): string {
  if (!attacker || !baseType) return baseType;
  if (isEvaluatingModifiedMoveType) return baseType;

  isEvaluatingModifiedMoveType = true;
  try {
    // The move's own onModifyType (PS data/moves.ts weatherball / terrainpulse / judgment / revelationdance /
    // aurawheel / ivycudgel / ragingbull): its passive convert_move_type rules whose conditions hold. These moves are
    // in PS's noModifyType list, so an -ate ability doesn't change them afterwards.
    if (move) {
      const ctx = { ...(state?.battleEngine ? state : { battleEngine: state || {} }), attacker, move, isEvaluatingPassive: true };
      for (const rule of [...(MoveMechanics[moveSlug(move)] || []), ...(move.triggers || [])]) {
        if (rule.event?.id !== 'passive') continue;
        const action = (rule.actions || []).find((a: any) => a.id === 'convert_move_type');
        if (!action || !evaluateAllConditions(rule.conditions, attacker, ctx)) continue;
        const from = String(action.parameters?.from_type || 'any').toLowerCase();
        if (from !== 'any' && from !== baseType.toLowerCase()) continue;
        const to = String(action.parameters?.to_type || baseType).toLowerCase();
        // PS terablast: the Tera type, only once Terastallized
        if (to === 'user_tera_type') {
          if (!attacker.terastallized) continue;
          return String(attacker.terastallized).toLowerCase();
        }
        // PS revelationdance: the user's first type ('???' falls through to the second)
        if (to === 'user_first_type') {
          const types = (attacker.types || []).map((t: string) => String(t).toLowerCase()).filter((t: string) => t && t !== '???');
          return types[0] || baseType;
        }
        return to;
      }
    }

    const directConvert = getDirectConvert(attacker, state);
    if (directConvert) {
      const fromType = (directConvert.from_type || 'normal').toLowerCase();
      const toType = (directConvert.to_type || 'normal').toLowerCase();
      if (baseType.toLowerCase() === fromType) {
        return toType;
      }
    }

    const typeConversionParams = getPassiveActionParameters(attacker, move ? { ...state, move } : state, 'convert_move_type');
    if (typeConversionParams && typeConversionParams.length > 0) {
      for (const entry of typeConversionParams) {
        const fromType = (entry.parameters?.from_type || 'normal').toLowerCase();
        const toType = (entry.parameters?.to_type || 'normal').toLowerCase();
        if (fromType === 'any' || baseType.toLowerCase() === fromType) {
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



