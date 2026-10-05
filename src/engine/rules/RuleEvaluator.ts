export interface PassiveActionParam {
  parameters?: Record<string, any>;
  source?: 'item' | 'ability';
  sourceId?: string;
  sourceName?: string;
}

interface RuleEvaluatorRegistryType {
  evaluateStatStageReduction: ((target: unknown, stat: string, isIntimidate: boolean, state?: unknown) => { isBlocked: boolean; modifyInstead?: number }) | null;
  isImmuneToStatus: ((combatantOrAbilityId: unknown, statusName: string, state?: unknown) => boolean) | null;
  doesAttackerBypassAbilities: ((attacker: unknown, state?: unknown) => boolean) | null;
  hasShieldDustEffect: ((combatant: unknown, state?: unknown) => boolean) | null;
  isCombatantLevitating: ((combatant: unknown, state?: unknown) => boolean) | null;
  checkDynamicProperty: ((
    combatant: unknown,
    state: unknown,
    actionId: string,
    expectedParams?: Record<string, unknown>,
    customContext?: Record<string, unknown>
  ) => boolean) | null;
  formatAbilityName: ((nameOrId: string | undefined) => string) | null;
  getPassiveActionParameters: ((combatant: unknown, state: unknown, actionId: string) => PassiveActionParam[]) | null;
  getAbilityStatusOverrideKey: ((abilityId: string, statusName: string, targetId: string, attackerId: string) => string | null) | null;
  getModifiedMoveType: ((attacker: unknown, baseType: string, state?: unknown) => string) | null;
  getModifiedMovePriority: ((pokemon: unknown, move: unknown, state?: unknown) => number) | null;
  broadcastBattleEvent?: ((engine: unknown, eventName: string, eventContext: Omit<EvaluationContext, 'battleEngine'>) => RuleExecutionResult[]) | null;
}

const globalRegistry = globalThis as unknown as { RuleEvaluatorRegistry: RuleEvaluatorRegistryType };

if (!globalRegistry.RuleEvaluatorRegistry) {
  globalRegistry.RuleEvaluatorRegistry = {
    evaluateStatStageReduction: null,
    isImmuneToStatus: null,
    doesAttackerBypassAbilities: null,
    hasShieldDustEffect: null,
    isCombatantLevitating: null,
    checkDynamicProperty: null,
    formatAbilityName: null,
    getPassiveActionParameters: null,
    getAbilityStatusOverrideKey: null,
    getModifiedMoveType: null,
    getModifiedMovePriority: null
  };
}
export const RuleEvaluatorRegistry = globalRegistry.RuleEvaluatorRegistry;

function evaluateStatStageReduction(target: unknown, stat: string, isIntimidate: boolean, state?: unknown) {
  return RuleEvaluatorRegistry.evaluateStatStageReduction
    ? RuleEvaluatorRegistry.evaluateStatStageReduction(target, stat, isIntimidate, state)
    : { isBlocked: false };
}
function isImmuneToStatus(combatantOrAbilityId: unknown, statusName: string, state?: unknown) {
  return RuleEvaluatorRegistry.isImmuneToStatus
    ? RuleEvaluatorRegistry.isImmuneToStatus(combatantOrAbilityId, statusName, state)
    : false;
}
function doesAttackerBypassAbilities(attacker: unknown, state?: unknown) {
  return RuleEvaluatorRegistry.doesAttackerBypassAbilities
    ? RuleEvaluatorRegistry.doesAttackerBypassAbilities(attacker, state)
    : false;
}
function hasShieldDustEffect(combatant: unknown, state?: unknown) {
  return RuleEvaluatorRegistry.hasShieldDustEffect
    ? RuleEvaluatorRegistry.hasShieldDustEffect(combatant, state)
    : false;
}
function isCombatantLevitating(combatant: unknown, state?: unknown) {
  return RuleEvaluatorRegistry.isCombatantLevitating
    ? RuleEvaluatorRegistry.isCombatantLevitating(combatant, state)
    : false;
}
function checkDynamicProperty(
  combatant: unknown,
  state: unknown,
  actionId: string,
  expectedParams?: Record<string, unknown>,
  customContext?: Record<string, unknown>
) {
  return RuleEvaluatorRegistry.checkDynamicProperty
    ? RuleEvaluatorRegistry.checkDynamicProperty(combatant, state, actionId, expectedParams, customContext)
    : false;
}
function formatAbilityName(nameOrId: string | undefined) {
  return RuleEvaluatorRegistry.formatAbilityName
    ? RuleEvaluatorRegistry.formatAbilityName(nameOrId)
    : (nameOrId || '');
}
function getPassiveActionParameters(combatant: unknown, state: unknown, actionId: string) {
  return RuleEvaluatorRegistry.getPassiveActionParameters
    ? RuleEvaluatorRegistry.getPassiveActionParameters(combatant, state, actionId)
    : [];
}
function getAbilityStatusOverrideKey(abilityId: string, statusName: string, targetId: string, attackerId: string) {
  return RuleEvaluatorRegistry.getAbilityStatusOverrideKey
    ? RuleEvaluatorRegistry.getAbilityStatusOverrideKey(abilityId, statusName, targetId, attackerId)
    : null;
}
function getModifiedMoveType(attacker: unknown, baseType: string, state?: unknown) {
  return RuleEvaluatorRegistry.getModifiedMoveType
    ? RuleEvaluatorRegistry.getModifiedMoveType(attacker, baseType, state)
    : baseType;
}
function getModifiedMovePriority(pokemon: unknown, move: unknown, state?: unknown) {
  if (RuleEvaluatorRegistry.getModifiedMovePriority) {
    return RuleEvaluatorRegistry.getModifiedMovePriority(pokemon, move, state);
  }
  return move && typeof move === 'object' && 'priority' in move && typeof (move as { priority: unknown }).priority === 'number'
    ? (move as { priority: number }).priority
    : 0;
}
import { ItemMechanics } from '../data/items';
import { AbilityMechanics } from '../data/abilities';
import { TrainerSkillMechanics } from '../data/skills';
import { MoveMechanics } from '../data/MoveMechanics';
import { getEffectiveStat } from '../DamageCalculator';
import { getTypeMultiplier } from '../TypeDictionary';
const MAX_DICE = 100;


export interface CombatantState {
  id: string;
  name: string;
  level: number;
  types: string[];
  current_hp: number;
  max_hp: number;
  base_stats: {
    hp: number;
    attack: number;
    defense: number;
    "special-attack": number;
    "special-defense": number;
    speed: number;
    [key: string]: number;
  };
  status_conditions: Array<{ type: string; turns_active?: number; is_volatile?: boolean }>;
  stat_stages: Record<string, number>;
  side?: 'player' | 'opponent';
  ability_id?: string;
  held_item_id?: string | null;
  [key: string]: any;
}

export interface RuleBlock {
  event: {
    id: string;
    parameters?: Record<string, any>;
  };
  conditions: Array<{
    id: string;
    parameters?: Record<string, any>;
    group?: number;
  }>;
  actions: Array<{
    id: string;
    parameters?: Record<string, any>;
  }>;
}

export const ENGINE_EVENTS = [
  { id: 'passive', label: 'Continuous / Passive' },
  { id: 'on_turn_start', label: 'On Turn Start' },
  { id: 'on_turn_end', label: 'On Turn End' },
  { id: 'on_enter_field', label: 'On Enter Field' },
  { id: 'on_attack_hit', label: 'On Attack Hit', parameters: [{ id: 'move_type', label: 'Move Category', type: 'dynamic_list', list_source: 'move_category' }] },
  { id: 'on_damage_taken', label: 'On Taking Damage', parameters: [{ id: 'damage_type', label: 'From Source', type: 'select', options: ['Any', 'Physical Attack', 'Special Attack', 'Weather/Hazard'] }] },
  {
    id: 'on_hp_drops_below',
    label: 'On HP Dropping Below %',
    parameters: [
      { id: 'threshold', label: 'Threshold (%)', type: 'number', min: 1, max: 99 },
      { id: 'defer_until_move_ends', label: 'Defer Until Move Ends', type: 'select', options: ['True', 'False'] }
    ]
  },
  // Newly Added Events
  { id: 'on_fainting', label: 'On Fainting' },
  { id: 'on_stat_drop', label: 'On Stat Drop' },
  { id: 'on_using_move', label: 'On Using a Move', parameters: [{ id: 'move_type', label: 'Move Category', type: 'dynamic_list', list_source: 'move_category' }] },
  { id: 'on_weather_change', label: 'On Weather Change' },
  { id: 'on_healing', label: 'On Healing' },
  { id: 'on_damage_calculation', label: 'On Damage Calculation' },
  { id: 'on_switch_out', label: 'On Switch Out' },
  { id: 'on_before_move_execution', label: 'On Before Move Execution' }
];

export const ENGINE_CONDITIONS = [
  { id: 'check_type', label: 'Entity Type Is', parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }, { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] }, { id: 'type_value', label: 'Type', type: 'dynamic_list', list_source: 'type' }] },
  { id: 'check_weather', label: 'Current Weather Is', parameters: [{ id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] }, { id: 'weather_value', label: 'Weather', type: 'dynamic_list', list_source: 'weather' }] },
  { id: 'check_status', label: 'Entity Has Status', parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }, { id: 'operator', label: 'Has', type: 'select', options: ['Any Status', 'No Status', 'Specific Status', 'Not Equal To'] }, { id: 'status_value', label: 'Status', type: 'dynamic_list', list_source: 'status', depends_on: { field: 'operator', value: 'Specific Status' } }] },
  { id: 'check_hp_percent', label: 'Entity HP % Is', parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }, { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Less Than', 'Greater Than', 'Less Than or Equal To', 'Greater Than or Equal To'] }, { id: 'threshold', label: 'Percent', type: 'number', min: 0, max: 100, default: 100 }] },
  { id: 'check_stat_stage', label: 'Entity Stat Stage Is', parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }, { id: 'stat', label: 'Stat', type: 'select', options: ['Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed', 'Accuracy', 'Evasion'] }, { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Less Than', 'Greater Than'] }, { id: 'stage', label: 'Stage', type: 'number', min: -6, max: 6, default: 0 }] },
  { id: 'check_terrain', label: 'Current Terrain Is', parameters: [{ id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] }, { id: 'value', label: 'Terrain', type: 'dynamic_list', list_source: 'terrain' }] },
  { id: 'check_attacker_is_ally', label: 'Attacker is Ally of User', parameters: [{ id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] }] },
  // Newly Added Conditions
  { id: 'check_held_item', label: 'Entity Holds Item', parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }, { id: 'operator', label: 'Is', type: 'select', options: ['Any Item', 'No Item', 'Specific Item'] }, { id: 'item_name', label: 'Item Name', type: 'dynamic_list', list_source: 'item', depends_on: { field: 'operator', value: 'Specific Item' } }] },
  { id: 'check_move_category', label: 'Move Category Is', parameters: [{ id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] }, { id: 'value', label: 'Category', type: 'dynamic_list', list_source: 'move_category' }] },
  { id: 'check_move_type', label: 'Move Type Is', parameters: [{ id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] }, { id: 'value', label: 'Type', type: 'dynamic_list', list_source: 'type' }] },
  { id: 'check_hazard', label: 'Entity Affected By Hazard', parameters: [{ id: 'target', label: 'Entity', type: 'target_selector' }, { id: 'hazard_type', label: 'Hazard', type: 'dynamic_list', list_source: 'hazard' }] },
  { id: 'check_stat_comparison', label: 'Compare Stats', parameters: [{ id: 'target_a', label: 'Entity A', type: 'target_selector' }, { id: 'stat_a', label: 'Stat', type: 'select', options: ['Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'] }, { id: 'operator', label: 'Is', type: 'select', options: ['Greater Than', 'Less Than', 'Equal To'] }, { id: 'target_b', label: 'Entity B', type: 'target_selector' }] },
  {
    id: 'check_move_flag',
    label: 'Move Has Flag',
    parameters: [
      { id: 'operator', label: 'Has Flag', type: 'select', options: ['Equal To', 'Not Equal To'] },
      { id: 'flag_value', label: 'Flag', type: 'select', options: ['contact', 'slice', 'punch', 'bite', 'sound', 'ballistics', 'pulse', 'wind', 'charge', 'recharge', 'protect', 'reflectable', 'snatch', 'mirror', 'gravity', 'defrost', 'distance', 'heal', 'authentic', 'powder', 'mental'] }
    ]
  },
  {
    id: 'check_move_bp',
    label: 'Move Base Power Is',
    parameters: [
      { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Less Than', 'Greater Than', 'Less Than or Equal To', 'Greater Than or Equal To'] },
      { id: 'value', label: 'Base Power', type: 'number', default: 60 }
    ]
  },
  {
    id: 'check_is_attacker',
    label: 'User is Attacker',
    parameters: []
  },
  {
    id: 'check_is_target',
    label: 'User is Target / Defender',
    parameters: []
  },
  {
    id: 'check_turns_on_field',
    label: 'User Turns on Field Is',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Less Than', 'Greater Than', 'Less Than or Equal To', 'Greater Than or Equal To'] },
      { id: 'turns', label: 'Turns', type: 'number', default: 0 }
    ]
  },
  {
    id: 'check_species',
    label: 'Entity Species Is',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] },
      { id: 'species_id', label: 'Species ID', type: 'string', placeholder: 'e.g. pikachu' }
    ]
  },
  {
    id: 'check_move_action',
    label: 'Move Executes Action',
    parameters: [
      { id: 'operator', label: 'Has Action', type: 'select', options: ['Equal To', 'Not Equal To'] },
      { id: 'action_id', label: 'Action ID', type: 'string', placeholder: 'e.g. deal_damage' }
    ]
  },
  {
    id: 'check_grounded',
    label: 'Entity is Grounded',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' }
    ]
  },
  {
    id: 'check_dynamic_property',
    label: 'Entity Has Dynamic Property',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      { id: 'operator', label: 'Has Property', type: 'select', options: ['Equal To', 'Not Equal To'] },
      { id: 'property_name', label: 'Property Name', type: 'string', placeholder: 'e.g. comatose_status_treatment' }
    ]
  },
  {
    id: 'check_move_secondary',
    label: 'Move has Secondary Effect',
    parameters: [
      { id: 'operator', label: 'Is Secondary', type: 'select', options: ['Equal To', 'Not Equal To'] }
    ]
  },
  {
    id: 'check_is_last',
    label: 'User acts Last',
    parameters: [
      { id: 'operator', label: 'Is Last', type: 'select', options: ['Equal To', 'Not Equal To'] }
    ]
  },
  {
    id: 'check_type_effectiveness',
    label: 'Move Type Effectiveness Is',
    parameters: [
      { id: 'operator', label: 'Effectiveness', type: 'select', options: ['Super Effective', 'Not Very Effective', 'Immune', 'Normal Effectiveness'] }
    ]
  },
  {
    id: 'check_critical',
    label: 'Hit is Critical',
    parameters: []
  },
  {
    id: 'check_chance',
    label: 'Random Chance Check',
    parameters: [
      { id: 'chance', label: 'Chance (%)', type: 'dynamic_string', default: '100', placeholder: 'Chance or [formula]' },
      { id: 'operator', label: 'Behavior', type: 'select', options: ['Normal', 'Invert'] },
      { id: 'override_key', label: 'DM Override Key', type: 'string', placeholder: 'e.g. effect_chance' }
    ]
  },
  {
    id: 'check_move_name',
    label: 'Move Name Is',
    parameters: [
      { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] },
      { id: 'value', label: 'Move Name', type: 'string', placeholder: 'e.g. King\'s Shield' }
    ]
  },
  {
    id: 'check_target_is_ally',
    label: 'Target is Ally of User',
    parameters: [
      { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] }
    ]
  },
  {
    id: 'check_target_is_self',
    label: 'Target is Self',
    parameters: [
      { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] }
    ]
  },
  {
    id: 'check_attacker_is_enemy',
    label: 'Attacker is Enemy of User',
    parameters: [
      { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] }
    ]
  },
  {
    id: 'check_move_priority',
    label: 'Move Priority Is',
    parameters: [
      { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Less Than', 'Greater Than', 'Less Than or Equal To', 'Greater Than or Equal To'] },
      { id: 'value', label: 'Priority', type: 'number', default: 0 }
    ]
  },
  {
    id: 'check_damage_category',
    label: 'Damage Category Is',
    parameters: [
      { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] },
      { id: 'value', label: 'Category', type: 'select', options: ['Attack Move', 'Non-Attack (Indirect)'] }
    ]
  },
  {
    id: 'check_damage_will_ko',
    label: 'Damage Will KO Target',
    parameters: []
  },
  {
    id: 'check_move_effectiveness',
    label: 'Move Effectiveness Is',
    parameters: [
      { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Less Than', 'Greater Than', 'Less Than or Equal To', 'Greater Than or Equal To'] },
      { id: 'value', label: 'Effectiveness Multiplier', type: 'number', default: 1.0 }
    ]
  },
  {
    id: 'check_combatant_field',
    label: 'Entity Custom Field Is',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      { id: 'field', label: 'Field Name', type: 'string', placeholder: 'e.g. disguise_busted' },
      { id: 'operator', label: 'Value', type: 'select', options: ['True', 'False'] }
    ]
  },
  {
    id: 'check_original_move_type',
    label: 'Original Move Type Is',
    parameters: [
      { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] },
      { id: 'value', label: 'Type', type: 'dynamic_list', list_source: 'type' }
    ]
  },
  {
    id: 'check_move_is_direct_damage',
    label: 'Move Is Direct Damage',
    parameters: [
      { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] }
    ]
  },
  {
    id: 'check_target_relationship',
    label: 'Target Relationship is',
    parameters: [
      { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] },
      { id: 'value', label: 'Relationship', type: 'select', options: ['Self', 'Ally', 'Self or Ally'] }
    ]
  },
  {
    id: 'check_ability',
    label: 'Entity Has Ability',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] },
      { id: 'value', label: 'Ability ID', type: 'dynamic_list', list_source: 'ability' }
    ]
  }
];

export interface EvaluationContext {
  battleEngine: any; // Field snapshot: { weather, terrain?, room?, combatants } (active combatants on the field)
  attacker?: CombatantState;
  target?: CombatantState;
  defender?: CombatantState;
  move?: any;
  damage_dealt?: number;
  damage_taken?: number;
  dmOverrides?: Record<string, any>;
  [key: string]: any;
}

export interface RuleExecutionResult {
  badges: string[];
  damageDealt: Array<{ targetId: string; amount: number; isFlat: boolean }>;
  healingApplied: Array<{ targetId: string; amount: number }>;
  statModifications: Array<{ targetId: string; stat: string; stages: number; source?: string }>;
  statusApplications: Array<{ targetId: string; status: string }>;
  formChanges?: Array<{
    targetId: string;
    speciesId: string;
    hpChange?: number;
    stats?: Record<string, number>;
    types?: string[];
    spriteUrl?: string;
    logText?: string;
  }>;
  blockMove?: boolean;
  skipTurn?: boolean;
}

/**
 * Parses and evaluates mathematical expressions and variables in homebrew rules.
 * Supports formulas like "[user.max_hp] * 1/16", "[user.level] * 2", "1d6", "10", etc.
 */
export function evaluateFormula(formula: string, user: CombatantState, target?: CombatantState, context?: EvaluationContext, asFloat = false): number {
  if (!formula) return 0;
  let parsed = String(formula).trim();

  // 1. Substitute variables
  parsed = parsed.replace(/\[user\.level\]/g, String(user.level || 1));
  parsed = parsed.replace(/\[user\.max_hp\]/g, String(user.max_hp || 1));
  parsed = parsed.replace(/\[user\.current_hp\]/g, String(user.current_hp || 0));
  if (target) {
    parsed = parsed.replace(/\[target\.max_hp\]/g, String(target.max_hp || 1));
    parsed = parsed.replace(/\[target\.current_hp\]/g, String(target.current_hp || 0));
  }

  // Stats
  if (parsed.includes('[user.attack]')) parsed = parsed.replace(/\[user\.attack\]/g, String(getEffectiveStat(user, 'attack', context?.session)));
  if (parsed.includes('[user.defense]')) parsed = parsed.replace(/\[user\.defense\]/g, String(getEffectiveStat(user, 'defense', context?.session)));
  if (parsed.includes('[user.special-attack]')) parsed = parsed.replace(/\[user\.special-attack\]/g, String(getEffectiveStat(user, 'special-attack', context?.session)));
  if (parsed.includes('[user.special-defense]')) parsed = parsed.replace(/\[user\.special-defense\]/g, String(getEffectiveStat(user, 'special-defense', context?.session)));
  if (parsed.includes('[user.speed]')) parsed = parsed.replace(/\[user\.speed\]/g, String(getEffectiveStat(user, 'speed', context?.session)));

  if (target) {
    if (parsed.includes('[target.attack]')) parsed = parsed.replace(/\[target\.attack\]/g, String(getEffectiveStat(target, 'attack', context?.session)));
    if (parsed.includes('[target.defense]')) parsed = parsed.replace(/\[target\.defense\]/g, String(getEffectiveStat(target, 'defense', context?.session)));
    if (parsed.includes('[target.special-attack]')) parsed = parsed.replace(/\[target\.special-attack\]/g, String(getEffectiveStat(target, 'special-attack', context?.session)));
    if (parsed.includes('[target.special-defense]')) parsed = parsed.replace(/\[target\.special-defense\]/g, String(getEffectiveStat(target, 'special-defense', context?.session)));
    if (parsed.includes('[target.speed]')) parsed = parsed.replace(/\[target\.speed\]/g, String(getEffectiveStat(target, 'speed', context?.session)));
  }

  // Stat stages
  const getStage = (ent: any, key: string) => {
    return ent.stat_stages?.[key] !== undefined ? ent.stat_stages[key] : 0;
  };
  parsed = parsed.replace(/\[user\.stat_stage\.attack\]/g, String(getStage(user, 'attack')));
  parsed = parsed.replace(/\[user\.stat_stage\.defense\]/g, String(getStage(user, 'defense')));
  parsed = parsed.replace(/\[user\.stat_stage\.special-attack\]/g, String(getStage(user, 'special-attack')));
  parsed = parsed.replace(/\[user\.stat_stage\.special-defense\]/g, String(getStage(user, 'special-defense')));
  parsed = parsed.replace(/\[user\.stat_stage\.speed\]/g, String(getStage(user, 'speed')));
  parsed = parsed.replace(/\[user\.stat_stage\.accuracy\]/g, String(getStage(user, 'accuracy')));
  parsed = parsed.replace(/\[user\.stat_stage\.evasion\]/g, String(getStage(user, 'evasion')));

  if (target) {
    parsed = parsed.replace(/\[target\.stat_stage\.attack\]/g, String(getStage(target, 'attack')));
    parsed = parsed.replace(/\[target\.stat_stage\.defense\]/g, String(getStage(target, 'defense')));
    parsed = parsed.replace(/\[target\.stat_stage\.special-attack\]/g, String(getStage(target, 'special-attack')));
    parsed = parsed.replace(/\[target\.stat_stage\.special-defense\]/g, String(getStage(target, 'special-defense')));
    parsed = parsed.replace(/\[target\.stat_stage\.speed\]/g, String(getStage(target, 'speed')));
    parsed = parsed.replace(/\[target\.stat_stage\.accuracy\]/g, String(getStage(target, 'accuracy')));
    parsed = parsed.replace(/\[target\.stat_stage\.evasion\]/g, String(getStage(target, 'evasion')));
  }

  // Turns on field
  parsed = parsed.replace(/\[turns_on_field\]/g, String(user.turns_on_field || 0));

  // Move details
  if (context?.move) {
    parsed = parsed.replace(/\[move\.base_power\]/g, String(context.move.base_power || 0));
    parsed = parsed.replace(/\[move\.accuracy\]/g, String(context.move.accuracy || 100));
  }

  if (context) {
    if (context.damage_dealt !== undefined) {
      parsed = parsed.replace(/\[damage_dealt\]/g, String(context.damage_dealt));
    }
    if (context.damage_taken !== undefined) {
      parsed = parsed.replace(/\[damage_taken\]/g, String(context.damage_taken));
    }
    const turnsActive = context.actionDetails?.turnsActive !== undefined ? context.actionDetails.turnsActive : (context.turnsActive !== undefined ? context.turnsActive : 1);
    parsed = parsed.replace(/\[status\.turns_active\]/g, String(turnsActive));
  }

  // 2. Parse D&D Dice Notation (e.g. 1d6, 2d8)
  const diceRegex = /(\d+)d(\d+)/i;
  let match;
  while ((match = diceRegex.exec(parsed)) !== null) {
    const numDice = Math.min(parseInt(match[1]), MAX_DICE); // ponytail: hard cap so a stored "99999999999d1" cannot freeze the tab
    const diceSides = parseInt(match[2]);
    let totalRoll = 0;
    for (let i = 0; i < numDice; i++) {
      totalRoll += Math.floor(Math.random() * diceSides) + 1;
    }
    parsed = parsed.replace(match[0], String(totalRoll));
  }

  // 3. Support Math functions (min, max, abs, floor, ceil, round)
  parsed = parsed.replace(/\bmin\b/gi, 'Math.min');
  parsed = parsed.replace(/\bmax\b/gi, 'Math.max');
  parsed = parsed.replace(/\babs\b/gi, 'Math.abs');
  parsed = parsed.replace(/\bfloor\b/gi, 'Math.floor');
  parsed = parsed.replace(/\bceil\b/gi, 'Math.ceil');
  parsed = parsed.replace(/\bround\b/gi, 'Math.round');

  // 4. Math expression evaluation
  try {
    const sanitized = parsed.replace(/[^0-9+\-*/().\s,a-zA-Z]/g, '');
    if (sanitized) {
      const words = sanitized.match(/[a-zA-Z]+/g) || [];
      const allowedWords = ['Math', 'min', 'max', 'abs', 'floor', 'ceil', 'round'];
      const allWordsAllowed = words.every(w => allowedWords.includes(w));
      if (allWordsAllowed) {
        const evaluator = new Function(`return ${sanitized};`);
        const result = evaluator();
        return isNaN(result) ? 0 : (asFloat ? result : Math.floor(result));
      } else {
        console.warn(`Formula contains disallowed words: ${words}`);
      }
    }
  } catch (e) {
    console.error(`Failed to evaluate custom formula: ${formula}`, e);
  }

  // Fallback to float/integer conversion if simple
  const intVal = parseFloat(parsed);
  return isNaN(intVal) ? 0 : (asFloat ? intVal : Math.floor(intVal));
}

/**
 * Resolves targets based on the selected targets ID.
 */
export function resolveTargets(targetId: string, user: CombatantState, context: EvaluationContext): CombatantState[] {
  switch (targetId) {
    case 'self':
      return [user];
    case 'target':
    case 'defender':
      return context.target ? [context.target] : (context.defender ? [context.defender] : []);
    case 'attacker':
      return context.attacker ? [context.attacker] : [];
    default: {
      const engine = context.battleEngine;
      const combatants = engine?.combatants || context.combatants || context.activeCombatants || [];
      if (combatants.length === 0) {
        if (targetId === 'opponent' || targetId === 'opponents' || targetId === 'all_enemies') return [];
        return [user];
      }

      const userSide = user.side || 'player';
      if (targetId === 'all_allies') {
        return combatants.filter((c: CombatantState) => c.side === userSide);
      }
      if (targetId === 'all_enemies' || targetId === 'opponent' || targetId === 'opponents') {
        const enemySide = userSide === 'opponent' ? 'player' : 'opponent';
        return combatants.filter((c: CombatantState) => c.side === enemySide);
      }
      if (targetId === 'everyone_except_self' || targetId === 'all_others') {
        return combatants.filter((c: CombatantState) => c.id !== user.id);
      }
      if (targetId === 'everyone') {
        return combatants;
      }
      return [user];
    }
  }
}

/**
 * Checks if a condition is satisfied.
 */
export function evaluateCondition(cond: { id: string; parameters?: Record<string, any> }, user: CombatantState, context: EvaluationContext): boolean {
  const params = cond.parameters || {};

  switch (cond.id) {
    case 'check_type': {
      const selector = params.target || 'self';
      const resolved = resolveTargets(selector, user, context)[0];
      if (!resolved) return false;
      const operandType = (params.type_value || '').toLowerCase();
      const hasType = (resolved.types || []).map(t => t.toLowerCase()).includes(operandType);
      return params.operator === 'Not Equal To' ? !hasType : hasType;
    }

    case 'check_species': {
      const selector = params.target || 'self';
      const resolvedList = resolveTargets(selector, user, context);
      if (resolvedList.length === 0) return false;
      const expected = (params.species_id || '').toLowerCase();
      const hasMatch = resolvedList.some(r => (r.species_id || '').toLowerCase() === expected);
      return params.operator === 'Not Equal To' ? !hasMatch : hasMatch;
    }

    case 'check_move_name': {
      const moveObj = context.move || context.actionDetails?.move || {};
      const expected = (params.value || '').toLowerCase().trim();
      const actual = (moveObj.name || moveObj.id || '').toLowerCase().trim();
      const matches = actual === expected;
      return params.operator === 'Not Equal To' ? !matches : matches;
    }

    case 'check_weather': {
      const activeWeather = (
        context.battleEngine?.weather ||
        context.battleEngine?.field_effects?.weather ||
        context.session?.field_effects?.weather ||
        context.field_effects?.weather ||
        context.weather ||
        'clear'
      ).toLowerCase();
      const expected = (params.weather_value || 'clear').toLowerCase();
      let matches = activeWeather === expected;
      if (expected === 'sun' || expected === 'sunny') {
        matches = ['sun', 'sunny', 'harsh sunlight', 'harsh-sunlight', 'drought'].includes(activeWeather);
      } else if (expected === 'rain' || expected === 'rainy') {
        matches = ['rain', 'rainy', 'heavy rain', 'heavy-rain', 'drizzle'].includes(activeWeather);
      } else if (expected === 'sandstorm') {
        matches = ['sandstorm', 'sand'].includes(activeWeather);
      } else if (expected === 'hail' || expected === 'snow') {
        matches = ['hail', 'snow', 'snowy', 'chilly-reception'].includes(activeWeather);
      }
      return params.operator === 'Not Equal To' ? !matches : matches;
    }

    case 'check_terrain': {
      const activeTerrain = (context.battleEngine?.terrain || context.session?.field_effects?.terrain || context.terrain || 'none').toLowerCase();
      const expectedTerrain = (params.value || params.terrain_value || 'none').toLowerCase();
      const matches = activeTerrain === expectedTerrain;
      return params.operator === 'Not Equal To' ? !matches : matches;
    }

    case 'check_attacker_is_ally': {
      if (!context.attacker) return false;
      const isAlly = context.attacker.side === user.side && context.attacker.id !== user.id;
      return params.operator === 'Not Equal To' ? !isAlly : isAlly;
    }

    case 'check_target_is_ally': {
      const target = context.target || context.defender;
      if (!target) return false;
      const isAlly = target.side === user.side && target.id !== user.id;
      return params.operator === 'Not Equal To' ? !isAlly : isAlly;
    }

    case 'check_target_is_self': {
      const target = context.target || context.defender;
      if (!target) return false;
      const isSelf = target.id === user.id;
      return params.operator === 'Not Equal To' ? !isSelf : isSelf;
    }
    case 'check_target_relationship': {
      const target = context.target || context.defender;
      if (!target) return false;
      const rel = params.value;
      let matches = false;
      if (rel === 'Self') {
        matches = target.id === user.id;
      } else if (rel === 'Ally') {
        matches = target.side === user.side && target.id !== user.id;
      } else if (rel === 'Self or Ally') {
        matches = target.side === user.side;
      }
      return params.operator === 'Not Equal To' ? !matches : matches;
    }

    case 'check_attacker_is_enemy': {
      if (!context.attacker) return false;
      const isEnemy = context.attacker.side !== user.side;
      return params.operator === 'Not Equal To' ? !isEnemy : isEnemy;
    }

    case 'check_move_priority': {
      const moveObj = context.move || context.actionDetails?.move || {};
      const priority = getModifiedMovePriority(context.attacker, moveObj, context.battleEngine);
      const targetVal = params.value !== undefined ? params.value : 0;
      const op = (params.operator || '').toLowerCase().trim().replace(/\s+/g, ' ');
      if (op === 'less than') return priority < targetVal;
      if (op === 'greater than') return priority > targetVal;
      if (op === 'less than or equal to' || op === '<=') return priority <= targetVal;
      if (op === 'greater than or equal to' || op === '>=') return priority >= targetVal;
      return priority === targetVal;
    }

    case 'check_damage_category': {
      const isIndirect = context.isHazard === true ||
        (context.move?.category || '').toLowerCase() === 'status' ||
        (context.actionDetails?.damageType || '').toLowerCase() === 'indirect' ||
        (context.damageType || '').toLowerCase() === 'indirect' ||
        (!context.move && !context.actionDetails?.move);
      const expected = (params.value || params.category || 'attack move').toLowerCase().trim().replace(/[\s_()&-]+/g, '');

      let matches = false;
      if (['direct', 'attack', 'attackmove'].includes(expected)) {
        matches = !isIndirect;
      } else if (['indirect', 'nonattack', 'nonattackindirect', 'passive'].includes(expected)) {
        matches = isIndirect;
      }

      return params.operator === 'Not Equal To' ? !matches : matches;
    }

    case 'check_damage_will_ko': {
      const damage = context.calculated_damage !== undefined ? context.calculated_damage :
        (context.damage !== undefined ? context.damage :
          (context.damage_taken !== undefined ? context.damage_taken :
            (context.damage_dealt !== undefined ? context.damage_dealt :
              (context.actionDetails?.damage !== undefined ? context.actionDetails.damage :
                (context.actionDetails?.damageTaken !== undefined ? context.actionDetails.damageTaken : 0)))));
      const target = context.target || context.defender;
      if (!target) return false;
      const currentHp = target.current_hp !== undefined ? target.current_hp : target.hp;
      return damage >= currentHp;
    }

    case 'check_move_effectiveness': {
      const typeMultiplier = context.typeMultiplier !== undefined ? context.typeMultiplier : (context.actionDetails?.typeMultiplier !== undefined ? context.actionDetails.typeMultiplier : 1.0);
      const targetVal = params.value !== undefined ? params.value : 1.0;
      const op = (params.operator || '').toLowerCase().trim().replace(/\s+/g, ' ');
      if (op === 'less than' || op === '<') return typeMultiplier < targetVal;
      if (op === 'greater than' || op === '>') return typeMultiplier > targetVal;
      if (op === 'less than or equal to' || op === '<=') return typeMultiplier <= targetVal;
      if (op === 'greater than or equal to' || op === '>=') return typeMultiplier >= targetVal;
      if (op === 'not equal to' || op === '!=') return typeMultiplier !== targetVal;
      return typeMultiplier === targetVal;
    }

    case 'check_status': {
      const selector = params.target || 'self';
      const resolved = resolveTargets(selector, user, context)[0];
      if (!resolved) return false;

      const conditions = resolved.status_conditions || [];
      const hasAnyNonVolatile = conditions.some(c => !c.is_volatile);

      if (params.operator === 'Any Status') {
        return hasAnyNonVolatile;
      } else if (params.operator === 'No Status') {
        return !hasAnyNonVolatile;
      } else if (params.operator === 'Specific Status') {
        const expected = (params.status_value || '').toLowerCase();
        const isComatose = checkDynamicProperty(resolved, { session: context.session, battleEngine: context.battleEngine }, 'comatose_status_treatment') ||
          ['comatose'].includes(resolved.ability_id?.toLowerCase() || '');
        if (isComatose && ['sleep', 'asleep'].includes(expected)) {
          return true;
        }
        const aliasMap: Record<string, string> = {
          'paralysis': 'paralyzed', 'paralyzed': 'paralysis',
          'sleep': 'asleep', 'asleep': 'sleep',
          'poison': 'poisoned', 'poisoned': 'poison',
          'confusion': 'confused', 'confused': 'confusion'
        };
        return conditions.some(c => {
          const actual = c.type.toLowerCase();
          return actual === expected || aliasMap[actual] === expected;
        });
      } else if (params.operator === 'Not Equal To') {
        const expected = (params.status_value || '').toLowerCase();
        if (expected === 'no status' || expected === 'no_status') {
          return hasAnyNonVolatile;
        }
        const aliasMap: Record<string, string> = {
          'paralysis': 'paralyzed', 'paralyzed': 'paralysis',
          'sleep': 'asleep', 'asleep': 'sleep',
          'poison': 'poisoned', 'poisoned': 'poison',
          'confusion': 'confused', 'confused': 'confusion'
        };
        const hasSpecific = conditions.some(c => {
          const actual = c.type.toLowerCase();
          return actual === expected || aliasMap[actual] === expected;
        });
        return !hasSpecific;
      }
      return false;
    }

    case 'check_hp_percent': {
      const selector = params.target || 'self';
      const resolved = resolveTargets(selector, user, context)[0];
      if (!resolved || !resolved.max_hp) return false;

      const pct = (resolved.current_hp / resolved.max_hp) * 100;
      let threshold = params.threshold !== undefined ? params.threshold : (params.value !== undefined ? params.value : 100);

      const engineContext = { session: context.session, battleEngine: context.battleEngine };
      if (threshold === 25 && !context.isEvaluatingPassive) {
        const gluttonyActs = getPassiveActionParameters(resolved, engineContext, 'gluttony_active');
        if (gluttonyActs.length > 0) {
          const customThreshold = parseFloat(gluttonyActs[0].parameters?.threshold);
          threshold = !isNaN(customThreshold) ? customThreshold : 50;
        }
      }

      const op = (params.operator || '').toLowerCase().trim().replace(/\s+/g, ' ');
      if (op === 'less than') return pct < threshold;
      if (op === 'greater than') return pct > threshold;
      if (op === 'less than or equal to') return pct <= threshold;
      if (op === 'greater than or equal to') return pct >= threshold;
      return pct === threshold;
    }

    case 'check_stat_stage': {
      const selector = params.target || 'self';
      const resolved = resolveTargets(selector, user, context)[0];
      if (!resolved) return false;

      let stat = (params.stat || 'Attack').toLowerCase();
      const targetStage = params.stage || 0;

      const op = (params.operator || '').toLowerCase().trim().replace(/\s+/g, ' ');
      if (stat === 'any') {
        const stages = resolved.stat_stages || {};
        const statKeys = ['attack', 'defense', 'special-attack', 'special-defense', 'speed', 'accuracy', 'evasion'];
        for (const k of statKeys) {
          const val = getStatStageValue(stages, k);
          if (op === 'less than' && val < targetStage) return true;
          if (op === 'greater than' && val > targetStage) return true;
          if (op === 'equal to' && val === targetStage) return true;
          if (!params.operator && val === targetStage) return true;
        }
        return false;
      }

      if (stat === 'sp. atk' || stat === 'sp. attack' || stat === 'special-atk') {
        stat = 'special-attack';
      } else if (stat === 'sp. def' || stat === 'sp. defense' || stat === 'special-def') {
        stat = 'special-defense';
      }

      const currentStage = getStatStageValue(resolved.stat_stages, stat);

      if (op === 'less than') return currentStage < targetStage;
      if (op === 'greater than') return currentStage > targetStage;
      return currentStage === targetStage;
    }

    case 'check_held_item': {
      const selector = params.target || 'self';
      const resolved = resolveTargets(selector, user, context)[0];
      if (!resolved) return false;
      const held = resolved.held_item_id;
      if (params.operator === 'Any Item') return !!held;
      if (params.operator === 'No Item') return !held;
      if (params.operator === 'Specific Item') {
        const expected = (params.item_name || '').toLowerCase();
        return (held || '').toLowerCase() === expected;
      }
      return false;
    }

    case 'check_move_type': {
      if (!context.move) return false;
      const expected = (params.value || '').toLowerCase();
      if (params.move_property === 'Category') {
        return (context.move.category || '').toLowerCase() === expected;
      } else {
        const moveType = getModifiedMoveType(context.attacker, context.move.type || 'Normal', context);
        const matches = moveType.toLowerCase() === expected;
        return params.operator === 'Not Equal To' ? !matches : matches;
      }
    }

    case 'check_original_move_type': {
      if (!context.move) return false;
      const expected = (params.value || '').toLowerCase();
      const origType = (context.move.originalType || context.move.type || 'Normal').toLowerCase();
      const matches = origType === expected;
      return params.operator === 'Not Equal To' ? !matches : matches;
    }

    case 'check_move_is_direct_damage': {
      const moveObj = context.move || context.actionDetails?.move || {};
      if (!moveObj) return false;
      const mName = (moveObj.id || moveObj.name || '').toLowerCase().trim().replace(/[\s_]+/g, '-');

      const directDamageMoves = [
        'bide', 'comeuppance', 'counter', 'dragon-rage', 'endeavor', 'final-gambit',
        'guardian-of-alola', 'metal-burst', 'mirror-coat', 'natures-madness',
        'night-shade', 'psywave', 'ruination', 'seismic-toss', 'shadow-half',
        'sonic-boom', 'super-fang'
      ];

      let isDirect = directDamageMoves.includes(mName);
      if (!isDirect) {
        const rules = MoveMechanics[mName] || [];
        isDirect = rules.some((r: any) => r.actions?.some((a: any) => a.id === 'fixed_damage_move'));
      }

      return params.operator === 'Not Equal To' ? !isDirect : isDirect;
    }

    case 'check_ability': {
      const selector = params.target || 'self';
      const targets = resolveTargets(selector, user, context);
      if (targets.length === 0) return false;

      const expected = (params.value || '').toLowerCase().trim().replace(/[\s_]+/g, '-');
      const hasAbility = targets.some(target => {
        if (!target || target.current_hp <= 0) return false;
        if (target.ability_suppressed) return false;
        const abId = (target.ability_id || '').toLowerCase().trim().replace(/[\s_]+/g, '-');
        const customAbId = (target.custom_ability?.id || '').toLowerCase().trim().replace(/[\s_]+/g, '-');
        return abId === expected || customAbId === expected;
      });

      return params.operator === 'Equal To' ? hasAbility : !hasAbility;
    }

    case 'check_move_category': {
      if (!context.move) return false;
      const expected = (params.value || params.category_value || '').toLowerCase();
      if (expected === 'any') return params.operator !== 'Not Equal To';
      const actual = (context.move.category || '').toLowerCase();
      const matches = actual === expected;
      return params.operator === 'Not Equal To' ? !matches : matches;
    }

    case 'check_move_action': {
      if (!context.move) return false;
      const moveName = context.move.name || context.move.id || '';
      const targetActionId = params.action_id || '';
      const moveNameLower = moveName.toLowerCase().trim().replace(/[\s_]+/g, '-').replace(/'/g, '');
      const rules = MoveMechanics[moveNameLower] || [];
      let hasAction = false;
      for (const rule of rules) {
        for (const action of rule.actions) {
          if (action.id === targetActionId) {
            hasAction = true;
            break;
          }
        }
        if (hasAction) break;
      }
      return params.operator === 'Not Equal To' ? !hasAction : hasAction;
    }

    case 'check_hazard': {
      const selector = params.target || 'self';
      const resolved = resolveTargets(selector, user, context)[0];
      if (!resolved) return false;
      const expected = (params.hazard_type || '').toLowerCase().replace(/ /g, '_');
      return !!(resolved.active_hazards && resolved.active_hazards.includes(expected));
    }

    case 'check_stat_comparison': {
      const entityA = resolveTargets(params.target_a || 'self', user, context)[0];
      const entityB = resolveTargets(params.target_b || 'target', user, context)[0];
      if (!entityA || !entityB) return false;

      const getStat = (entity: CombatantState, stat: string) => {
        let key = (stat || 'Speed').toLowerCase();
        if (key === 'sp. atk') key = 'special-attack';
        if (key === 'sp. def') key = 'special-defense';
        const base = entity.base_stats?.[key] || 0;
        // Optionally apply stat stages here if the engine supports it (simplified for now)
        return base;
      };

      const valA = getStat(entityA, params.stat_a);
      const valB = getStat(entityB, params.stat_a); // Compares same stat usually

      if (params.operator === 'Greater Than') return valA > valB;
      if (params.operator === 'Less Than') return valA < valB;
      return valA === valB;
    }

    case 'check_grounded': {
      const selector = params.target || 'self';
      const resolved = resolveTargets(selector, user, context)[0];
      if (!resolved) return false;
      const engineContext = { session: context.session, battleEngine: context.battleEngine };
      const isFloating = isCombatantLevitating(resolved, engineContext);
      return !isFloating;
    }

    case 'check_turns_on_field': {
      const selector = params.target || 'self';
      const resolved = resolveTargets(selector, user, context)[0];
      if (!resolved) return false;
      const actualTurns = resolved.turns_on_field || 0;
      const expectedTurns = params.turns !== undefined ? params.turns : 0;
      const op = (params.operator || '').toLowerCase().trim().replace(/\s+/g, ' ');
      if (op === 'less than') return actualTurns < expectedTurns;
      if (op === 'greater than') return actualTurns > expectedTurns;
      if (op === 'less than or equal to') return actualTurns <= expectedTurns;
      if (op === 'greater than or equal to') return actualTurns >= expectedTurns;
      return actualTurns === expectedTurns;
    }

    case 'check_dynamic_property': {
      const selector = params.target || 'self';
      const targets = resolveTargets(selector, user, context);
      if (targets.length === 0) return false;
      const engineContext = { session: context.session, battleEngine: context.battleEngine };
      const expectedParams = params.expected_params;
      const hasProp = targets.some(target => checkDynamicProperty(target, engineContext, params.property_name, expectedParams));
      return params.operator === 'Equal To' ? hasProp : !hasProp;
    }

    case 'check_move_flag': {
      const moveObj = context.move || context.actionDetails?.move || {};
      const expectedFlag = (params.flag_value || '').toLowerCase().trim();
      const flags = moveObj.flags || [];
      let hasFlag = flags.map((f: string) => f.toLowerCase()).includes(expectedFlag);
      if (expectedFlag === 'contact' && flags.length === 0) {
        const cat = (moveObj.category || moveObj.damage_class || '').toLowerCase();
        if (cat === 'physical') {
          hasFlag = true;
        }
      }
      return params.operator === 'Not Equal To' ? !hasFlag : hasFlag;
    }

    case 'check_move_bp': {
      const moveObj = context.move || context.actionDetails?.move || {};
      const bp = moveObj.base_power !== undefined ? moveObj.base_power : (moveObj.power || 0);
      const targetVal = params.value || 0;
      const op = (params.operator || '').toLowerCase().trim().replace(/\s+/g, ' ');
      if (op === 'less than') return bp < targetVal;
      if (op === 'greater than') return bp > targetVal;
      if (op === 'less than or equal to') return bp <= targetVal;
      if (op === 'greater than or equal to') return bp >= targetVal;
      return bp === targetVal;
    }

    case 'check_move_secondary': {
      const moveObj = context.move || context.actionDetails?.move || {};
      const hasSecondary = (
        moveObj.rules?.some((r: any) => r.actions?.some((a: any) => a.parameters?.is_secondary === true)) ||
        (moveObj.meta?.ailment && moveObj.meta.ailment.name !== 'none') ||
        (moveObj.stat_changes && moveObj.stat_changes.length > 0) ||
        (moveObj.meta?.flinch_chance > 0)
      ) || false;
      return params.operator === 'Not Equal To' ? !hasSecondary : hasSecondary;
    }

    case 'check_is_last': {
      const combatants = context.battleEngine?.combatants || [];
      if (combatants.length <= 1) return true;
      let isLast = true;
      const userSpeed = user.stats?.speed || user.base_stats?.speed || user.speed || 0;
      for (const other of combatants) {
        if (other.id !== user.id && other.current_hp > 0) {
          const otherSpeed = other.stats?.speed || other.base_stats?.speed || other.speed || 0;
          if (userSpeed > otherSpeed) {
            isLast = false;
            break;
          }
        }
      }
      return params.operator === 'Not Equal To' ? !isLast : isLast;
    }

    case 'check_type_effectiveness': {
      const typeMultiplier = context.typeMultiplier !== undefined ? context.typeMultiplier : 1.0;
      if (params.operator === 'Super Effective') return typeMultiplier > 1.0;
      if (params.operator === 'Not Very Effective') return typeMultiplier < 1.0 && typeMultiplier > 0;
      if (params.operator === 'Immune') return typeMultiplier === 0;
      return typeMultiplier === 1.0;
    }

    case 'check_is_attacker': {
      const isAttacker = context.attacker ? user.id === context.attacker.id : false;
      return params?.operator === 'Not Equal To' ? !isAttacker : isAttacker;
    }

    case 'check_is_target':
    case 'check_is_defender': {
      const targetId = context.target?.id || context.defender?.id;
      const isTarget = targetId ? user.id === targetId : false;
      return params?.operator === 'Not Equal To' ? !isTarget : isTarget;
    }

    case 'check_critical': {
      return context.actionDetails?.isCritical === true || context.isCritical === true;
    }

    case 'check_chance': {
      let chance = params.chance !== undefined ? evaluateFormula(String(params.chance), user, undefined, context) : 100;
      const overrideKey = params.override_key;

      if (overrideKey === 'willWakeUp' && user) {
        const engineContext = { session: context.session, battleEngine: { weather: context.session?.field_effects?.weather || 'Clear', combatants: context.activeCombatants } };
        if (checkDynamicProperty(user, engineContext, 'early_bird_active')) {
          chance = chance * 2;
        }
      }

      let resultVal = false;

      const cacheKey = overrideKey ? `chance_result_${overrideKey}` : null;
      if (cacheKey && context.actionDetails && context.actionDetails[cacheKey] !== undefined) {
        resultVal = context.actionDetails[cacheKey];
      } else {
        if (overrideKey && context.dmOverrides) {
          const fullKey = `${overrideKey}_${user.id}`;
          if (context.dmOverrides[fullKey] !== undefined) {
            resultVal = context.dmOverrides[fullKey] === true;
          } else {
            resultVal = Math.random() * 100 <= chance;
          }
        } else {
          resultVal = Math.random() * 100 <= chance;
        }
        if (cacheKey && context.actionDetails) {
          context.actionDetails[cacheKey] = resultVal;
        }
      }
      return params.operator === 'Invert' ? !resultVal : resultVal;
    }

    default:
      return true;
  }
}

export function evaluateAllConditions(conditions: any[] | undefined, user: CombatantState, context: EvaluationContext): boolean {
  if (!conditions || conditions.length === 0) return true;

  // Group conditions by their 'group' property
  const groups: Record<number, any[]> = {};
  for (const cond of conditions) {
    const groupId = cond.group || 0;
    if (!groups[groupId]) groups[groupId] = [];
    groups[groupId].push(cond);
  }

  // Iterate over all groups. If ANY group fully passes (all its conditions return true), we return true (OR logic)
  for (const groupId in groups) {
    const groupConditions = groups[groupId];
    let groupPassed = true;
    for (const cond of groupConditions) {
      if (!evaluateCondition(cond, user, context)) {
        groupPassed = false;
        break; // Fail early for this AND group
      }
    }
    if (groupPassed) {
      return true; // OR logic: If one group succeeds, we are good!
    }
  }

  // If we get here, no groups fully passed
  return false;
}

/**
 * Parses and executes a rule block, generating VTT updates and state alterations.
 */
export function evaluateRuleBlock(
  rule: RuleBlock,
  user: CombatantState,
  context: EvaluationContext
): RuleExecutionResult {
  const result: RuleExecutionResult = {
    badges: [],
    damageDealt: [],
    healingApplied: [],
    statModifications: [],
    statusApplications: []
  };

  // 1. Evaluate all conditions (ALL must be true)
  if (!evaluateAllConditions(rule.conditions, user, context)) {
    return result; // Condition failed, halt rule execution
  }

  // 2. Execute all actions
  if (rule.actions && rule.actions.length > 0) {
    for (const action of rule.actions) {
      const params = action.parameters || {};
      const targetSelector = params.target || 'target';
      const targets = resolveTargets(targetSelector, user, context);

      switch (action.id) {
        case 'block_move': {
          const abName = user.ability_id ? formatAbilityName(user.ability?.name || user.custom_ability?.name || user.ability_id) : 'Ability';
          const attackerName = context.attacker ? (context.attacker.name || context.attacker.species_id) : '';

          let logMsg = params.log_text || "[attacker]'s [move] was blocked by [name]'s [ability]!";
          logMsg = logMsg
            .replace(/\[attacker\]/g, attackerName)
            .replace(/\[move\]/g, (context.move?.name || context.move?.id || 'Move').replace(/-/g, ' '))
            .replace(/\[name\]/g, user.name || user.species_id)
            .replace(/\[ability\]/g, abName);
          result.badges.push(logMsg);

          (result as any).blockMove = true;
          break;
        }

        case 'heal_percent': {
          let percent = parseFloat(params.percent !== undefined ? params.percent : (params.amount !== undefined ? params.amount : '33'));
          if (percent > 0 && percent <= 1.0) {
            percent = percent * 100;
          }
          for (const t of targets) {
            const finalAmt = Math.floor((t.max_hp * percent) / 100);
            result.healingApplied.push({
              targetId: t.id,
              amount: finalAmt
            });
            const targetName = t.name || t.species_id;
            const abName = user.ability_id ? formatAbilityName(user.ability?.name || user.custom_ability?.name || user.ability_id) : 'Ability';
            let logMsg = params.log_text || `💚 ${targetName} restored ${finalAmt} HP!`;
            logMsg = logMsg
              .replace(/\[name\]/g, targetName)
              .replace(/\[amount\]/g, finalAmt.toString())
              .replace(/\[ability\]/g, abName);
            result.badges.push(logMsg);
          }
          break;
        }

        case 'deal_damage': {
          const dmgFormula = params.amount || '0';
          const isPercent = params.damage_type === 'Percent Max HP';
          const requiredStatus = (params.only_if_status || '').toLowerCase().trim();

          for (const t of targets) {
            if (requiredStatus) {
              const statuses = t.status_conditions || [];
              const aliasMap: Record<string, string> = {
                'paralysis': 'paralyzed', 'paralyzed': 'paralysis',
                'sleep': 'asleep', 'asleep': 'sleep',
                'poison': 'poisoned', 'poisoned': 'poison',
                'confusion': 'confused', 'confused': 'confusion'
              };
              const hasStatus = statuses.some((s: any) => {
                const actual = s.type.toLowerCase();
                return actual === requiredStatus || aliasMap[actual] === requiredStatus;
              });
              if (!hasStatus) continue;
            }

            const rawAmount = evaluateFormula(dmgFormula, user, t, context);
            const finalDmg = isPercent ? Math.floor((t.max_hp * rawAmount) / 100) : rawAmount;

            // Check dynamic damage multipliers/blocks on the target
            let mult = 1.0;
            const targetAbId = t.ability_id?.toLowerCase() || '';
            const targetFallbackTriggers = targetAbId ? (AbilityMechanics[targetAbId] || []) : [];
            const targetRules = t.custom_ability?.triggers || t.ability?.triggers || targetFallbackTriggers;
            if (targetRules && targetRules.length > 0) {
              const matchedCalculationRules = targetRules.filter((r: any) => r.event?.id === 'on_damage_calculation');
              for (const rule of matchedCalculationRules) {
                const indirectContext: EvaluationContext = {
                  ...context,
                  attacker: context.attacker || user,
                  target: t,
                  defender: t,
                  calculated_damage: finalDmg,
                  damageType: 'indirect',
                  eventId: 'on_damage_calculation'
                };
                if (evaluateAllConditions(rule.conditions, t, indirectContext)) {
                  for (const act of rule.actions || []) {
                    if (act.id === 'multiply_damage') {
                      const multVal = evaluateFormula(String(act.parameters?.multiplier), t, t, indirectContext, true);
                      if (!isNaN(multVal)) {
                        mult *= multVal;
                      }
                    }
                  }
                }
              }
            }

            const damageTypeLower = (params.damage_type || params.type || '').toLowerCase();
            const isIndirect = damageTypeLower !== 'physical' && damageTypeLower !== 'special' && damageTypeLower !== 'direct';
            const hasLegacyMagicGuard = isIndirect && checkDynamicProperty(t, context.session, 'magic_guard');
            if (mult === 0 || hasLegacyMagicGuard) {
              const targetName = t.name || t.species_id;
              const abName = t.ability_id ? formatAbilityName(t.ability?.name || t.custom_ability?.name || t.ability_id) : 'Ability';
              const customLogs = t.custom_ability?.custom_logs || {};
              const customMsg = customLogs.magic_guard_block || "[name]'s [ability] protected it from indirect damage!";
              const formattedMsg = customMsg
                .replace(/\[name\]/g, targetName)
                .replace(/\[ability\]/g, abName);
              result.badges.push(formattedMsg);
              continue;
            }

            const actualDmg = Math.floor(finalDmg * mult);

            result.damageDealt.push({
              targetId: t.id,
              amount: actualDmg,
              isFlat: params.damage_type === 'Flat HP' || isPercent
            });

            const targetName = t.name || t.species_id;
            const userName = user.name || user.species_id;
            const abName = user.ability_id ? formatAbilityName(user.ability?.name || user.custom_ability?.name || user.ability_id) : '';
            if (userName && abName) {
              result.badges.push(`💥 ${targetName} took ${actualDmg} damage from ${userName}'s ${abName}!`);
            } else {
              result.badges.push(`💥 ${targetName} took ${actualDmg} damage from the effect!`);
            }
          }
          break;
        }

        case 'restore_hp': {
          const healFormula = params.amount || '0';
          const isPercent = params.heal_type === 'Percent Max HP';
          const isDmgPercent = params.heal_type === 'Percent of Damage Dealt' || params.heal_type === 'Percent Damage Dealt';

          for (const t of targets) {
            let finalHeal = 0;
            if (isDmgPercent && context.damage_dealt !== undefined) {
              const parsedPct = parseFloat(healFormula);
              const pct = !isNaN(parsedPct) ? parsedPct : evaluateFormula(healFormula, user, t, context);
              finalHeal = Math.floor((context.damage_dealt * pct) / 100);
            } else {
              const rawAmount = evaluateFormula(healFormula, user, t, context);
              finalHeal = isPercent ? Math.floor((t.max_hp * rawAmount) / 100) : rawAmount;
            }

            // Big Root boost
            if (isDmgPercent) {
              const drainingBoosts = getPassiveActionParameters(t, null, 'draining_boost');
              if (drainingBoosts.length > 0) {
                let mult = 1.3;
                const paramMult = parseFloat(drainingBoosts[0].parameters?.multiplier);
                if (!isNaN(paramMult)) {
                  mult = paramMult;
                }
                finalHeal = Math.floor(finalHeal * mult);
              }
            }

            result.healingApplied.push({
              targetId: t.id,
              amount: finalHeal
            });
          }
          break;
        }

        case 'modify_stat': {
          let stat = (params.stat || 'Attack').toLowerCase();
          if (stat === 'sp. atk' || stat === 'sp. attack' || stat === 'special-atk') {
            stat = 'special-attack';
          } else if (stat === 'sp. def' || stat === 'sp. defense' || stat === 'special-def') {
            stat = 'special-defense';
          }
          const stagesStr = String(params.stages || '0');
          const chanceStr = params.chance !== undefined ? String(params.chance) : '100';
          const isSecondary = params.is_secondary === true;

          for (const t of targets) {
            const stages = evaluateFormula(stagesStr, user, t, context);
            const chance = evaluateFormula(chanceStr, user, t, context);
            let shouldApply = true;
            if (isSecondary) {
              const engineContext = { session: context.session, battleEngine: context.battleEngine };
              const attackerBypasses = doesAttackerBypassAbilities(user, engineContext);
              const hasShieldDust = !attackerBypasses && hasShieldDustEffect(t, engineContext);

              if (hasShieldDust) {
                shouldApply = false;
                const targetAbName = t.ability?.name || t.custom_ability?.name || 'Shield Dust';
                result.badges.push(`🛡️ ${t.name}'s ${targetAbName} blocked the secondary effect!`);
              } else if (context.dmOverrides) {
                const moveName = context.move?.name || '';
                const effectKey = `willApplyEffect_${moveName.replace(/ /g, '_')}_on_${t.id}`;
                if (context.dmOverrides[effectKey] !== undefined) {
                  shouldApply = context.dmOverrides[effectKey] === true;
                } else {
                  shouldApply = Math.random() * 100 <= chance;
                }
              } else {
                shouldApply = Math.random() * 100 <= chance;
              }
            } else {
              shouldApply = Math.random() * 100 <= chance;
            }

            if (shouldApply) {
              result.statModifications.push({
                targetId: t.id,
                stat,
                stages,
                source: params.source
              });
            }
          }
          break;
        }

        case 'apply_status': {
          const status = params.status_name || '';
          const chanceStr = params.chance !== undefined ? String(params.chance) : '100';
          const isSecondary = params.is_secondary === true;

          if (status) {
            for (const t of targets) {
              const chance = evaluateFormula(chanceStr, user, t, context);
              let shouldApply = true;
              let overrideKey: string | null = null;
              if (context.dmOverrides) {
                const userAbility = user.ability_id || user.custom_ability?.name || user.ability?.name || '';
                if (userAbility) {
                  if (context.eventId === 'on_attack_hit' && params.target === 'attacker') {
                    overrideKey = getAbilityStatusOverrideKey(userAbility, status, user.id, t.id);
                  } else {
                    const cleanAb = userAbility.toLowerCase().replace(/[^a-z0-9]/g, '');
                    const cleanStatus = status.toLowerCase().replace(/[^a-z0-9]/g, '');
                    overrideKey = `willTriggerAbilityStatus_${cleanAb}_${cleanStatus}_${user.id}`;
                  }
                }
              }

              if (overrideKey && context.dmOverrides && context.dmOverrides[overrideKey] !== undefined) {
                shouldApply = context.dmOverrides[overrideKey] === true;
              } else {
                if (isSecondary) {
                  const engineContext = { session: context.session, battleEngine: context.battleEngine };
                  const attackerBypasses = doesAttackerBypassAbilities(user, engineContext);
                  const hasShieldDust = !attackerBypasses && hasShieldDustEffect(t, engineContext);

                  if (hasShieldDust) {
                    shouldApply = false;
                    const targetAbName = t.ability?.name || t.custom_ability?.name || 'Shield Dust';
                    result.badges.push(`🛡️ ${t.name}'s ${targetAbName} blocked the secondary effect!`);
                  } else if (context.dmOverrides) {
                    const moveName = context.move?.name || '';
                    const effectKey = `willApplyEffect_${moveName.replace(/ /g, '_')}_on_${t.id}`;
                    if (context.dmOverrides[effectKey] !== undefined) {
                      shouldApply = context.dmOverrides[effectKey] === true;
                    } else {
                      shouldApply = Math.random() * 100 <= chance;
                    }
                  } else {
                    shouldApply = Math.random() * 100 <= chance;
                  }
                } else {
                  shouldApply = Math.random() * 100 <= chance;
                }
              }

              if (shouldApply) {
                result.statusApplications.push({
                  targetId: t.id,
                  status
                });
              }
            }
          }
          break;
        }

        case 'set_weather': {
          const weatherName = params.weather_name || 'Clear';
          if (context.battleEngine) {
            context.battleEngine.weather = weatherName;
          }
          if (context.session?.field_effects) {
            context.session.field_effects.weather = weatherName;
          }
          result.badges.push(`🌧️ ${user.name}'s Ability summoned ${weatherName}!`);
          break;
        }

        case 'set_terrain': {
          const terrainName = params.terrain_name || 'None';
          if (context.battleEngine) {
            context.battleEngine.terrain = terrainName;
          }
          if (context.session?.field_effects) {
            context.session.field_effects.terrain = terrainName;
          }
          result.badges.push(`🌿 ${user.name} created ${terrainName} Terrain!`);
          break;
        }
        case 'consume_held_item': {
          for (const t of targets) {
            const prevItem = t.held_item_id;
            t.held_item_id = null;
            t.held_item_consumed = true;
            const cleanName = prevItem ? prevItem.replace(/-/g, ' ') : 'item';
            result.badges.push(`🍓 ${t.name} consumed their held ${cleanName}!`);
          }
          break;
        }

        case 'cure_status': {
          const statusToCure = params.status_name?.toLowerCase() || 'any';
          for (const t of targets) {
            if (t.status_conditions) {
              const initialLength = t.status_conditions.length;
              if (statusToCure === 'any' || statusToCure === 'all') {
                t.status_conditions = [];
              } else {
                t.status_conditions = t.status_conditions.filter((sc: any) => {
                  const scType = sc.type.toLowerCase();
                  const targetType = statusToCure;
                  const aliasMap: Record<string, string> = {
                    'paralysis': 'paralyzed', 'paralyzed': 'paralysis',
                    'sleep': 'asleep', 'asleep': 'sleep',
                    'poison': 'poisoned', 'poisoned': 'poison',
                    'confusion': 'confused', 'confused': 'confusion'
                  };
                  return scType !== targetType && aliasMap[scType] !== targetType;
                });
              }
              if (t.status_conditions.length < initialLength) {
                const abName = user.ability_id ? formatAbilityName(user.ability?.name || user.custom_ability?.name || user.ability_id) : 'Ability';
                const targetName = t.name || t.species_id;
                let logMsg = params.log_text || `✨ ${targetName} was cured of their status!`;
                logMsg = logMsg
                  .replace(/\[name\]/g, targetName)
                  .replace(/\[ability\]/g, abName);
                result.badges.push(logMsg);
              }
            }
          }
          break;
        }
        case 'restore_lowered_stats': {
          for (const t of targets) {
            const stages = t.stat_stages || {};
            let restoredAny = false;
            const statKeys = ['attack', 'defense', 'special-attack', 'special-defense', 'speed', 'accuracy', 'evasion'];
            for (const k of statKeys) {
              const val = getStatStageValue(stages, k);
              if (val < 0) {
                setStatStageValue(stages, k, 0);
                restoredAny = true;
              }
            }
            if (restoredAny) {
              t.stat_stages = stages;
              result.badges.push(`✨ ${t.name}'s White Herb restored its lowered stat stages!`);
            }
          }
          break;
        }

        case 'change_form': {
          const speciesId = params.species_id || '';
          const hpChangeStr = String(params.hp_change || '0');
          let stats: Record<string, number> | undefined;
          if (params.stats) {
            try {
              stats = typeof params.stats === 'string' ? JSON.parse(params.stats) : params.stats;
            } catch (e) {
              console.error("Failed to parse base stats override:", e);
            }
          }
          let types: string[] | undefined;
          if (params.types) {
            types = typeof params.types === 'string' ? params.types.split(',').map((t: string) => t.trim()) : params.types;
          }
          const spriteUrl = params.sprite_url;

          for (const t of resolveTargets(params.target || 'self', user, context)) {
            if (t.current_hp <= 0) continue;
            const hpChange = evaluateFormula(hpChangeStr, user, t, context);
            result.formChanges = result.formChanges || [];
            result.formChanges.push({
              targetId: t.id,
              speciesId,
              hpChange,
              stats,
              types,
              spriteUrl,
              logText: params.log_text
            });
          }
          break;
        }

        case 'copy_ability':
        case 'trace_opponent_ability':
        case 'copy_ability_on_ally_faint': {
          const engine = context.battleEngine;
          if (!engine) break;

          const selector = params.target_selector || params.target || 'opponent';
          let candidates: any[] = [];

          if (selector === 'opponent') {
            candidates = engine.combatants.filter((c: any) => c.side !== user.side && c.current_hp > 0 && c.ability_id && !['trace', 'imposter', 'none', 'receiver', 'power-of-alchemy', 'battle-bond'].includes(c.ability_id.toLowerCase()));
          } else if (selector === 'ally') {
            candidates = engine.combatants.filter((c: any) => c.side === user.side && c.id !== user.id && c.current_hp > 0 && c.ability_id && !['trace', 'imposter', 'none', 'receiver', 'power-of-alchemy', 'battle-bond'].includes(c.ability_id.toLowerCase()));
          } else if (selector === 'fainted_ally') {
            if (context.target && context.target.side === user.side && context.target.id !== user.id) {
              candidates = [context.target];
            } else {
              candidates = engine.combatants.filter((c: any) => c.side === user.side && c.id !== user.id && c.current_hp <= 0 && c.ability_id && !['trace', 'imposter', 'none', 'receiver', 'power-of-alchemy', 'battle-bond'].includes(c.ability_id.toLowerCase()));
            }
          } else {
            const resolved = resolveTargets(selector, user, context)[0];
            if (resolved && resolved.ability_id && !['trace', 'imposter', 'none', 'battle-bond'].includes(resolved.ability_id.toLowerCase())) {
              candidates = [resolved];
            }
          }

          if (candidates.length > 0) {
            const targetOpp = candidates[Math.floor(Math.random() * candidates.length)];
            user.original_ability_id = user.ability_id || 'none';
            user.ability_id = targetOpp.ability_id;
            user.ability = targetOpp.ability;
            user.custom_ability = targetOpp.custom_ability;

            const abName = formatAbilityName(targetOpp.ability_id);
            const verb = (action.id === 'copy_ability_on_ally_faint' || selector === 'fainted_ally') ? 'copied fainted' : 'traced';
            result.badges.push(`🧬 ${user.name} ${verb} ${targetOpp.name}'s ${abName} ability!`);
          }
          break;
        }


        case 'damage_on_ko': {
          if (context.attacker) {
            const revenge = context.damage_taken || context.actionDetails?.damageTaken || user.max_hp || 0;
            result.damageDealt.push({
              targetId: context.attacker.id,
              amount: revenge,
              isFlat: true
            });
            result.badges.push(`💥 ${user.name}'s Innards Out dealt flat ${revenge} damage to ${context.attacker.name || context.attacker.species_id}!`);
          }
          break;
        }
        case 'display_badge': {
          const badgeText = params.text || '[EFFECT ACTIVATED]';
          let replacedText = badgeText
            .replace(/\[user\.name\]/g, user.name)
            .replace(/\[name\]/g, user.name);
          if (context.target) {
            replacedText = replacedText
              .replace(/\[target\.name\]/g, context.target.name)
              .replace(/\[target\]/g, context.target.name);
          }
          if (context.attacker) {
            replacedText = replacedText
              .replace(/\[attacker\.name\]/g, context.attacker.name)
              .replace(/\[attacker\]/g, context.attacker.name);
          }
          if (params.amount !== undefined) {
            const formulaVal = evaluateFormula(String(params.amount), user, context.target, context);
            replacedText = replacedText.replace(/\[amount\]/g, String(formulaVal));
          }
          result.badges.push(replacedText);
          break;
        }

        case 'download_boost': {
          const engine = context.battleEngine;
          if (!engine) break;
          const opponents = engine.combatants.filter((c: any) => c.side !== user.side && c.current_hp > 0);
          if (opponents.length > 0) {
            let totalDef = 0;
            let totalSpDef = 0;
            for (const opp of opponents) {
              totalDef += getEffectiveStat(opp, 'defense', context.session || context);
              totalSpDef += getEffectiveStat(opp, 'special-defense', context.session || context);
            }
            let statToBoost = 'attack';
            if (totalSpDef <= totalDef) {
              statToBoost = 'special-attack';
            }
            // We do not mutate user.stat_stages in-place here to avoid double-application.
            // Pushing to result.statModifications is sufficient.

            result.statModifications.push({
              targetId: user.id,
              stat: statToBoost,
              stages: 1,
              source: 'download'
            });

            const abName = formatAbilityName(user.ability?.name || user.custom_ability?.name || user.ability_id || 'Download');
            const statLabel = statToBoost === 'special-attack' ? 'Sp. Atk' : 'Attack';
            result.badges.push(`📈 ${user.name}'s ${abName} raised its ${statLabel}!`);
          }
          break;
        }

        case 'frisk_opponents': {
          const engine = context.battleEngine;
          if (!engine) break;
          const opponents = engine.combatants.filter((c: any) => c.side !== user.side && c.current_hp > 0);
          const abName = formatAbilityName(user.ability?.name || user.custom_ability?.name || user.ability_id || 'Frisk');
          for (const opp of opponents) {
            const oppName = opp.name || opp.species_id;
            if (opp.held_item_id && !opp.held_item_consumed) {
              const itemName = opp.held_item?.name || formatAbilityName(opp.held_item_id);
              result.badges.push(`🔍 ${user.name}'s ${abName} frisked ${oppName} and found its ${itemName}!`);
            }
          }
          break;
        }

        case 'pickpocket_steal': {
          if (context.attacker && context.attacker.held_item_id && !context.attacker.held_item_consumed && !user.held_item_id) {
            const stolenItemId = context.attacker.held_item_id;
            const stolenItem = context.attacker.held_item;
            const stolenCustomItem = context.attacker.custom_held_item;

            // Remove from attacker
            context.attacker.held_item_id = null;
            context.attacker.held_item = null;
            context.attacker.custom_held_item = null;

            // Assign to user
            user.held_item_id = stolenItemId;
            user.held_item = stolenItem;
            user.custom_held_item = stolenCustomItem;
            user.held_item_consumed = false;

            const abName = formatAbilityName(user.ability?.name || user.custom_ability?.name || user.ability_id || 'Pickpocket');
            const itemName = user.held_item?.name || formatAbilityName(stolenItemId);
            const attackerName = context.attacker.name || context.attacker.species_id;
            result.badges.push(`🎒 ${user.name}'s ${abName} stole the ${itemName} from ${attackerName}!`);
          }
          break;
        }

        case 'copy_ally_stat_stages': {
          const engine = context.battleEngine;
          if (!engine) break;
          const activeAlly = engine.combatants.find((c: any) => c.side === user.side && c.id !== user.id && c.current_hp > 0);
          if (activeAlly) {
            const copiedStages = JSON.parse(JSON.stringify(activeAlly.stat_stages || {}));
            user.stat_stages = copiedStages;

            // We assign directly to user.stat_stages and do not push to result.statModifications
            // to overwrite the stats rather than additively modifying them.
            const abName = formatAbilityName(user.ability?.name || user.custom_ability?.name || user.ability_id || 'Costar');
            result.badges.push(`👥 ${user.name}'s ${abName} copied ${activeAlly.name}'s stat changes!`);
          }
          break;
        }

        case 'imposter_transform': {
          const engine = context.battleEngine;
          if (!engine) break;
          const activeOpponent = engine.combatants.find((c: any) => c.side !== user.side && c.current_hp > 0);
          if (activeOpponent) {
            user.original_moves_details = { ...user.moves_details };
            user.original_stats = { ...user.base_stats };
            user.original_types = [...(user.types || [])];
            user.original_sprite = user.sprite_url;
            user.original_ability_id = user.ability_id || 'imposter';

            // Copy target attributes (except HP)
            user.base_stats = { ...activeOpponent.base_stats, hp: user.base_stats.hp };
            user.moves_details = { ...activeOpponent.moves_details };
            user.types = [...(activeOpponent.types || [])];
            user.sprite_url = activeOpponent.sprite_url;
            user.ability_id = activeOpponent.ability_id;

            result.badges.push(`🧬 ${user.name} transformed into ${activeOpponent.name} via Imposter!`);
          }
          break;
        }

        case 'anticipation_shudder': {
          const engine = context.battleEngine;
          if (!engine) break;

          const params = action.parameters || {};
          const checkSE = params.check_super_effective !== 'False';
          const checkOHKO = params.check_ohko !== 'False';
          const checkSelfDestruct = params.check_self_destruct !== 'False';

          const customNames = (params.custom_move_names || '')
            .split(',')
            .map((s: string) => s.trim().toLowerCase())
            .filter(Boolean);

          const customTypes = (params.custom_move_types || '')
            .split(',')
            .map((s: string) => s.trim().toLowerCase())
            .filter(Boolean);

          const opponents = engine.combatants.filter((c: any) => c.side !== user.side && c.current_hp > 0);
          let shudders = false;

          const ohkoMoves = ['fissure', 'horn drill', 'guillotine', 'sheer cold'];

          for (const opp of opponents) {
            const moves = opp.moves_details ? Object.values(opp.moves_details) : [];
            for (const moveAny of moves) {
              const move = moveAny as any;
              if (!move || !move.type) continue;

              const mName = (move.name || '').toLowerCase();
              const mType = (move.type || '').toLowerCase();

              // 1. Super effective check
              if (checkSE) {
                const mult = getTypeMultiplier(move.type, user.types);
                if (mult > 1) {
                  shudders = true;
                  break;
                }
              }

              // 2. OHKO check
              if (checkOHKO && ohkoMoves.includes(mName)) {
                shudders = true;
                break;
              }

              // 3. Self-destruct/explosion check
              if (checkSelfDestruct && (mName.includes('self-destruct') || mName.includes('explosion'))) {
                shudders = true;
                break;
              }

              // 4. Custom move names check
              if (customNames.includes(mName)) {
                shudders = true;
                break;
              }

              // 5. Custom move types check
              if (customTypes.includes(mType)) {
                shudders = true;
                break;
              }
            }
            if (shudders) break;
          }

          if (shudders) {
            const logTemplate = params.log_text || '😰 [name] shuddered with Anticipation!';
            const formattedLog = logTemplate.replace(/\[name\]/g, user.name || '');
            result.badges.push(formattedLog);
          }
          break;
        }

        case 'reset_stat_stages': {
          const resetStages = {
            attack: 0,
            defense: 0,
            'special-attack': 0,
            'special-defense': 0,
            speed: 0,
            accuracy: 0,
            evasion: 0
          };
          for (const t of targets) {
            t.stat_stages = resetStages;
            result.statModifications = result.statModifications || [];
            for (const statKey of Object.keys(resetStages)) {
              result.statModifications.push({
                targetId: t.id,
                stat: statKey,
                stages: 0
              });
            }
            const abName = user.ability_id ? formatAbilityName(user.ability?.name || user.custom_ability?.name || user.ability_id) : 'Ability';
            const targetName = t.name || t.species_id;
            let logMsg = params.log_text || `💊 [name]'s stat changes were reset!`;
            logMsg = logMsg
              .replace(/\[name\]/g, targetName)
              .replace(/\[ability\]/g, abName);
            result.badges.push(logMsg);
          }
          break;
        }

        case 'boost_highest_stat': {
          for (const t of targets) {
            const highestStat = getHighestBaseStatKey(t);
            const stages = { ...(t.stat_stages || {}) };
            let keyToBoost = highestStat;
            if (highestStat === 'special-attack' && stages['special_attack'] !== undefined) {
              keyToBoost = 'special_attack';
            } else if (highestStat === 'special-defense' && stages['special_defense'] !== undefined) {
              keyToBoost = 'special_defense';
            }
            const stageDelta = params.stages !== undefined ? parseInt(params.stages) : 1;
            result.statModifications = result.statModifications || [];
            result.statModifications.push({
              targetId: t.id,
              stat: keyToBoost,
              stages: stageDelta
            });
            const formattedStatName = keyToBoost.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
            const abName = t.ability_id ? formatAbilityName(t.ability?.name || t.custom_ability?.name || t.ability_id) : 'Beast Boost';
            result.badges.push(`🌀 ${t.name}'s ${abName} raised its highest stat, ${formattedStatName}!`);
          }
          break;
        }

        case 'damage_shield': {
          const stateField = params.state_field || 'disguise_busted';
          const recoilPct = params.recoil_percent !== undefined ? parseFloat(params.recoil_percent) : 0;
          for (const t of targets) {
            t[stateField] = true;
            if (recoilPct > 0) {
              const recoilDmg = Math.floor((t.max_hp * recoilPct) / 100);
              t.current_hp = Math.max(0, t.current_hp - recoilDmg);
              result.damageDealt = result.damageDealt || [];
              result.damageDealt.push({
                targetId: t.id,
                amount: recoilDmg,
                isFlat: true
              });
            }
            if (t.species_id && t.species_id.toLowerCase() === 'mimikyu') {
              t.species_id = 'mimikyu-busted';
            } else if (t.species_id && t.species_id.toLowerCase() === 'mimikyu-totem') {
              t.species_id = 'mimikyu-totem-busted';
            }
            const abName = user.ability_id ? formatAbilityName(user.ability?.name || user.custom_ability?.name || user.ability_id) : 'Disguise';
            result.badges.push(`🛡️ ${t.name}'s ${abName} acted as a shield and was busted!`);
          }
          break;
        }

        case 'block_item_effect':
        case 'bypass_status_immunity':
        case 'copy_move_by_flag':
        case 'trap_opponents':
        case 'priority_immunity':
        case 'comatose_status_treatment':
          break;
      }
    }
  }

  return result;
}

/**
 * Central event broadcaster. Gathers rules from combatants and moves,
 * checks matches, and applies state mutations.
 */
export function broadcastBattleEvent(
  engine: any,
  eventName: string,
  eventContext: Omit<EvaluationContext, 'battleEngine'>
): RuleExecutionResult[] {
  const fullContext: EvaluationContext = {
    ...eventContext,
    battleEngine: engine,
    eventId: eventName
  };

  const allResults: RuleExecutionResult[] = [];

  // Gather combatants who have active homebrew configurations
  for (const combatant of engine.combatants) {
    // 1. Check Custom/Standard Abilities
    const abId = combatant.ability_id?.toLowerCase() || '';
    if (abId === 'anger-shell' && combatant.anger_shell_triggered) {
      continue;
    }
    const fallbackTriggers = abId ? (AbilityMechanics[abId] || []) : [];
    const abTriggers = combatant.custom_ability?.triggers || combatant.ability?.triggers || fallbackTriggers;
    if (abTriggers) {
      let triggeredAngerShell = false;
      for (const rule of abTriggers) {
        if (rule.event?.id === eventName && checkEventParameters(rule.event, fullContext)) {
          if (abId === 'anger-shell') {
            triggeredAngerShell = true;
          }
          const res = evaluateRuleBlock(rule, combatant, fullContext);
          allResults.push(res);
        }
      }
      if (triggeredAngerShell) {
        combatant.anger_shell_triggered = true;
      }
    }


    // 2. Check Held Items (Custom or Fallback)
    const itemTriggers = combatant.custom_held_item?.triggers || combatant.held_item?.triggers || (combatant.held_item_id ? ItemMechanics[combatant.held_item_id.toLowerCase()] : null);
    if (itemTriggers) {
      for (const rule of itemTriggers) {
        if (rule.event?.id === eventName && checkEventParameters(rule.event, fullContext)) {
          const res = evaluateRuleBlock(rule, combatant, fullContext);
          allResults.push(res);
        }
      }
    }

    // 2.5. Check Trainer active perks/skills/auras
    const trainerPerks = combatant.active_perks || [];
    for (const perkName of trainerPerks) {
      const perkTriggers = TrainerSkillMechanics[perkName.toLowerCase()];
      if (perkTriggers) {
        for (const rule of perkTriggers) {
          if (rule.event?.id === eventName && checkEventParameters(rule.event, fullContext)) {
            const res = evaluateRuleBlock(rule, combatant, fullContext);
            allResults.push(res);
          }
        }
      }
    }
  }

  // 3. Check Active Move (if connecting)
  if (eventName === 'on_attack_hit' && fullContext.move?.triggers) {
    const attacker = fullContext.attacker || fullContext.target;
    if (attacker) {
      for (const rule of fullContext.move.triggers) {
        if (rule.event?.id === eventName && checkEventParameters(rule.event, fullContext)) {
          const res = evaluateRuleBlock(rule, attacker, fullContext);
          allResults.push(res);
        }
      }
    }
  }

  // Apply mutations directly back to engine state
  for (const res of allResults) {
    // Apply damage
    for (const dmg of res.damageDealt) {
      const target = engine.combatants.find((c: CombatantState) => c.id === dmg.targetId);
      if (target) {
        target.current_hp = Math.max(0, target.current_hp - dmg.amount);
      }
    }

    // Apply healing
    for (const heal of res.healingApplied) {
      const target = engine.combatants.find((c: CombatantState) => c.id === heal.targetId);
      if (target) {
        target.current_hp = Math.min(target.max_hp, target.current_hp + heal.amount);
      }
    }

    // Apply stat adjustments
    for (const mod of res.statModifications) {
      const target = engine.combatants.find((c: CombatantState) => c.id === mod.targetId);
      if (target) {
        const stat = mod.stat.toLowerCase().replace(/ /g, '-').replace(/\./g, '');
        let stages = mod.stages;
        const isOpponentCaused = eventContext.attacker && eventContext.attacker.id !== target.id;
        const attackerBypasses = isOpponentCaused && doesAttackerBypassAbilities(eventContext.attacker, engine);
        if (stages !== 0 && !attackerBypasses) {
          const multiplyActions = getPassiveActionParameters(target, engine, 'multiply_stat_stages');
          for (const act of multiplyActions) {
            const multVal = parseFloat(act.parameters?.multiplier);
            if (!isNaN(multVal)) {
              stages *= multVal;
              const verb = multVal < 0 ? 'inverted' : multVal > 1 ? 'doubled' : 'modified';
              const icon = multVal < 0 ? '🔄' : '✨';
              res.badges.push(`${icon} ${target.name}'s ${act.sourceName} ${verb} the stat modification!`);
            }
          }
        }
        let isBlocked = false;
        if (stages < 0) {
          const attackerBypasses = doesAttackerBypassAbilities(eventContext.attacker, engine);
          if (!attackerBypasses) {
            let isIntimidate = mod.source === 'intimidate';
            if (!isIntimidate) {
              const attacker = eventContext?.attacker;
              if (attacker) {
                const abName = (attacker.ability_id || attacker.custom_ability?.name || attacker.ability?.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                if (abName.includes('intimidate')) {
                  isIntimidate = true;
                }
              }
            }
            const reductionResult = evaluateStatStageReduction(target, stat, isIntimidate, engine);
            if (reductionResult.isBlocked) {
              isBlocked = true;
              const abName = target.ability?.name || target.custom_ability?.name || target.ability_id?.replace(/-/g, ' ') || 'Ability';
              res.badges.push(`🛡️ ${target.name}'s ${abName} blocked the stat reduction!`);
            } else if (reductionResult.modifyInstead !== undefined) {
              stages = reductionResult.modifyInstead;
              const abName = target.ability?.name || target.custom_ability?.name || target.ability_id?.replace(/-/g, ' ') || 'Ability';
              res.badges.push(`🛡️ ${target.name}'s ${abName} boosted its ${stat} instead!`);
            }
          }
        }
        if (!isBlocked) {
          target.stat_stages = target.stat_stages || {};
          const currentStage = getStatStageValue(target.stat_stages, stat);
          const newStage = Math.max(-6, Math.min(6, currentStage + stages));
          if (newStage !== currentStage) {
            setStatStageValue(target.stat_stages, stat, newStage);
            const diff = newStage - currentStage;
            const direction = diff > 0 ? 'rose' : 'fell';
            const formatting = Math.abs(diff) === 2 ? 'sharply ' : Math.abs(diff) >= 3 ? 'drastically ' : '';
            res.badges.push(`📈 ${target.name}'s ${stat} ${formatting}${direction}!`);

            if (diff < 0) {
              target.stat_was_lowered = true;
              if (eventContext.attacker && eventContext.attacker.id !== target.id) {
                target.stat_dropped_by_opponent = true;
              }
            }
          }
        }
      }
    }

    // Apply status conditions
    for (const app of res.statusApplications) {
      const target = engine.combatants.find((c: CombatantState) => c.id === app.targetId);
      if (target) {
        const attackerBypasses = doesAttackerBypassAbilities(eventContext.attacker, engine);
        const isImmune = !attackerBypasses && isImmuneToStatus(target, app.status, engine);
        if (isImmune) {
          const abName = target.ability?.name || target.custom_ability?.name || target.ability_id?.replace(/-/g, ' ') || 'Ability';
          res.badges.push(`🛡️ ${target.name}'s ${abName} prevented ${app.status}!`);
          continue;
        }
        target.status_conditions = target.status_conditions || [];
        // Prevent duplicate major status conditions
        const isMajor = ['asleep', 'frozen', 'paralyzed', 'poisoned', 'badly poisoned', 'burned'].includes(app.status.toLowerCase());
        const hasMajor = target.status_conditions.some((sc: any) =>
          ['asleep', 'frozen', 'paralyzed', 'poisoned', 'badly poisoned', 'burned'].includes(sc.type.toLowerCase())
        );

        if (!isMajor || !hasMajor) {
          const isAlreadyStatus = target.status_conditions.some((sc: any) => sc.type.toLowerCase() === app.status.toLowerCase());
          if (!isAlreadyStatus) {
            target.status_conditions.push({
              type: app.status,
              turns_active: 0,
              is_volatile: ['confused', 'flinch', 'infatuated'].includes(app.status.toLowerCase())
            });
            res.badges.push(`✨ ${target.name} was afflicted with ${app.status}!`);
          }
        }
      }
    }

    // Apply form changes
    if (res.formChanges) {
      for (const fc of res.formChanges) {
        const target = engine.combatants.find((c: CombatantState) => c.id === fc.targetId);
        if (target) {
          target.species_id = fc.speciesId;
          if (fc.hpChange) {
            target.max_hp = (target.max_hp || 0) + fc.hpChange;
            target.current_hp = Math.min(target.max_hp, (target.current_hp || 0) + fc.hpChange);
          }
          if (fc.stats) {
            target.stats = { ...(target.stats || {}), ...fc.stats };
          }
          if (fc.types) {
            target.types = fc.types;
          }
          if (fc.spriteUrl) {
            target.sprite_url = fc.spriteUrl;
          }
          if (fc.logText) {
            let replacedText = fc.logText.replace(/\[user\.name\]/g, target.name || target.species_id || '');
            if (eventContext.target) {
              replacedText = replacedText.replace(/\[target\.name\]/g, eventContext.target.name || eventContext.target.species_id || '');
            }
            res.badges.push(replacedText);
          }
        }
      }
    }
  }

  return allResults;
}

function getStatStageValue(stages: Record<string, number> | undefined, statKey: string): number {
  if (!stages) return 0;
  const sk = statKey.toLowerCase().trim();
  if (sk === 'sp-atk' || sk === 'sp. atk' || sk === 'sp.atk' || sk === 'special-attack' || sk === 'special attack' || sk === 'special_attack' || sk === 'spatk') {
    return stages['special-attack'] !== undefined ? stages['special-attack'] : (stages['special_attack'] !== undefined ? stages['special_attack'] : (stages['sp-atk'] || 0));
  }
  if (sk === 'sp-def' || sk === 'sp. def' || sk === 'sp.def' || sk === 'special-defense' || sk === 'special defense' || sk === 'special_defense' || sk === 'spdef') {
    return stages['special-defense'] !== undefined ? stages['special-defense'] : (stages['special_defense'] !== undefined ? stages['special_defense'] : (stages['sp-def'] || 0));
  }
  if (sk === 'attack' || sk === 'atk') {
    return stages['attack'] !== undefined ? stages['attack'] : (stages['atk'] || 0);
  }
  if (sk === 'defense' || sk === 'def') {
    return stages['defense'] !== undefined ? stages['defense'] : (stages['def'] || 0);
  }
  if (sk === 'speed' || sk === 'spe') {
    return stages['speed'] !== undefined ? stages['speed'] : (stages['spe'] || 0);
  }
  return stages[sk] || 0;
}

function setStatStageValue(stages: Record<string, number>, statKey: string, newStage: number): void {
  const sk = statKey.toLowerCase().trim();
  if (sk === 'sp-atk' || sk === 'sp. atk' || sk === 'sp.atk' || sk === 'special-attack' || sk === 'special attack' || sk === 'special_attack' || sk === 'spatk') {
    if (stages['special-attack'] !== undefined) stages['special-attack'] = newStage;
    else if (stages['special_attack'] !== undefined) stages['special_attack'] = newStage;
    else if (stages['sp-atk'] !== undefined) stages['sp-atk'] = newStage;
    else stages['special-attack'] = newStage;
    return;
  }
  if (sk === 'sp-def' || sk === 'sp. def' || sk === 'sp.def' || sk === 'special-defense' || sk === 'special defense' || sk === 'special_defense' || sk === 'spdef') {
    if (stages['special-defense'] !== undefined) stages['special-defense'] = newStage;
    else if (stages['special_defense'] !== undefined) stages['special-defense'] = newStage;
    else if (stages['sp-def'] !== undefined) stages['sp-def'] = newStage;
    else stages['special-defense'] = newStage;
    return;
  }
  if (sk === 'attack' || sk === 'atk') {
    if (stages['attack'] !== undefined) stages['attack'] = newStage;
    else if (stages['atk'] !== undefined) stages['atk'] = newStage;
    else stages['attack'] = newStage;
    return;
  }
  if (sk === 'defense' || sk === 'def') {
    if (stages['defense'] !== undefined) stages['defense'] = newStage;
    else if (stages['def'] !== undefined) stages['def'] = newStage;
    else stages['defense'] = newStage;
    return;
  }
  if (sk === 'speed' || sk === 'spe') {
    if (stages['speed'] !== undefined) stages['speed'] = newStage;
    else if (stages['spe'] !== undefined) stages['spe'] = newStage;
    else stages['speed'] = newStage;
    return;
  }
  stages[sk] = newStage;
}

export function checkEventParameters(
  event: { id: string; parameters?: Record<string, any> } | undefined,
  context: EvaluationContext
): boolean {
  if (!event || !event.parameters) return true;
  const p = event.parameters;

  if (event.id === 'on_attack_hit') {
    if (p.move_type && p.move_type !== 'Any') {
      const actualCategory = (context.move?.category || context.actionDetails?.moveCategory || '').toLowerCase();
      if (actualCategory && actualCategory !== p.move_type.toLowerCase()) {
        return false;
      }
    }
  }

  if (event.id === 'on_damage_taken') {
    if (p.damage_type && p.damage_type !== 'Any') {
      const isPhysical = (context.move?.category || context.actionDetails?.moveCategory || '').toLowerCase() === 'physical';
      if (p.damage_type.toLowerCase() === 'physical' && !isPhysical) {
        return false;
      }
      if (p.damage_type.toLowerCase() === 'special' && isPhysical) {
        return false;
      }
    }
  }

  return true;
}

function getHighestBaseStatKey(pokemon: any): string {
  const stats = pokemon.base_stats || {};
  const attack = stats.attack !== undefined ? stats.attack : (stats.Attack || 0);
  const defense = stats.defense !== undefined ? stats.defense : (stats.Defense || 0);
  const spAtk = stats['special-attack'] !== undefined ? stats['special-attack'] : (stats.special_attack !== undefined ? stats.special_attack : (stats['Sp. Atk'] || 0));
  const spDef = stats['special-defense'] !== undefined ? stats['special-defense'] : (stats.special_defense !== undefined ? stats.special_defense : (stats['Sp. Def'] || 0));
  const speed = stats.speed !== undefined ? stats.speed : (stats.Speed || 0);

  const values = [
    { key: 'attack', val: attack },
    { key: 'defense', val: defense },
    { key: 'special-attack', val: spAtk },
    { key: 'special-defense', val: spDef },
    { key: 'speed', val: speed }
  ];

  let highest = values[0];
  for (let i = 1; i < values.length; i++) {
    if (values[i].val > highest.val) {
      highest = values[i];
    }
  }
  return highest.key;
}

RuleEvaluatorRegistry.broadcastBattleEvent = broadcastBattleEvent;