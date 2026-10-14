// The rule engine: evaluates the Rule schema used by abilities, items, moves, fields, statuses and trainer skills,
// official and homebrew alike.
//   runRules(event, rules, owner, ctx)      one combatant's rules; effects are applied at once (turn pipeline)
//   broadcastBattleEvent(engine, event, ctx) every combatant's ability/item/perk rules plus the move's own
//   evaluateRuleBlock / evaluateAllConditions / evaluateFormula are the building blocks.
// CombatantProperties imports this module and this module imports it back; that is safe because neither side
// calls the other while loading.
import { NATURE_MODIFIERS } from '../../utils/constants';
import { TrainerSkillMechanics } from '../data/skills';
import { MoveMechanics } from '../data/MoveMechanics';
import { applyFormChange, type FormChange } from '../formChange';
import { itemLockedTo } from '../transformations';
import { isNfe, hasSpeciesTag } from '../pokedex';
import { calculateConfusionDamage, getEffectiveStat, psModify, weatherIgnoredBy } from '../DamageCalculator';
import { getPsItem, getPsMove, isBerryItem, toPsId, withShowdownData } from '../psMoves';
import { getTypeMultiplier, TypeEffectiveness } from '../TypeDictionary';
import {
  abilityLabel,
  checkDynamicProperty,
  doesAttackerBypassAbilities,
  isBreakableAbility,
  makesContact,
  isAbilityBypassedFor,
  hasAbilityShield,
  evaluateStatStageReduction,
  formatAbilityName,
  getAbilityStatusOverrideKey,
  getModifiedMovePriority,
  getModifiedMoveType,
  getPassiveActionParameters,
  getMovePassiveParams,
  getHolderPassives,
  isCombatantLevitating,
  isImmuneToStatus,
  resolveCustomAbilityLog,
  berryScaledParams
} from '../CombatantProperties';
import {
  STAT_STAGE_KEYS,
  isMajorStatus,
  isVolatileStatus,
  storedStatusName,
  statusId,
  statusMatches,
  statusRules,
  getStatStageValue,
  hasStatus,
  normalizeStatKey,
  setStatStageValue,
  weatherMatches,
  moveHasFlag,
  statusDuration
} from './ruleHelpers';
import { getAbilityTriggers, getItemTriggers } from './triggers';
import { rollFor, secondaryRollKey, DAMAGE_ROLL_MIN, DAMAGE_ROLL_MAX } from '../rolls';

/** PS forewarn.onStart: the power it ranks OHKO moves, the counter group (Counter, Metal Burst, Mirror Coat) and
 * variable-power attacks at. */
/** PS data/items.ts bigroot.onTryHeal: chainModify([5324, 4096]) (a draining_boost without its own multiplier). */
const BIG_ROOT_MULTIPLIER = 5324 / 4096;
/** Stat stages run from -6 to +6 (PS sim/pokemon.ts boostBy). */
export const MAX_STAGE = 6;
const FOREWARN_OHKO_POWER = 150, FOREWARN_COUNTER_POWER = 120, FOREWARN_VARIABLE_POWER = 80;

export interface Rule {
  event: { id: string; parameters?: any };
  conditions?: Array<{ id: string; parameters?: any; group?: number }>;
  actions: Array<{ id: string; parameters?: any }>;
  /** Fires at most once per battle for each combatant (e.g. Anger Shell). */
  once?: boolean;
}

interface CombatantState {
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

export const ENGINE_EVENTS = [
  { id: 'passive', label: 'Continuous / Passive', parameters: [{ id: 'owner', label: 'Damage modifiers count when the holder is (PS: Attacker = onBasePower/onModifyAtk/onModifyDamage, Target = onSource*/onModifyDef, Side = onAlly*, Any = onAny*)', type: 'select', options: ['Auto (from conditions)', 'Attacker', 'Target', 'Attacker Side', 'Target Side', 'Any'] }] },
  { id: 'on_turn_start', label: 'On Turn Start' },
  { id: 'on_update', label: 'As Soon As Its Conditions Hold (checked after every action; status berries)' },
  { id: 'on_turn_end', label: 'On Turn End', parameters: [{ id: 'residual_order', label: 'Order Slot (PS onResidualOrder: weather 1, Leftovers 5, Leech Seed 8, poison 9, burn 10, binding 13, Speed Boost 28; empty = last)', type: 'number', min: 1, max: 30 }, { id: 'residual_sub', label: 'Sub-Order (within the slot, after speed)', type: 'number', min: 0, max: 20 }] },
  { id: 'on_enter_field', label: 'On Enter Field' },
  { id: 'on_side_condition_start', label: 'When a Side Condition Starts on Its Side (Wind Rider)', parameters: [{ id: 'condition', label: 'Side Condition (empty: any)', type: 'string', placeholder: 'e.g. Tailwind' }] },
  { id: 'on_attack_hit', label: 'On Attack Hit', parameters: [{ id: 'move_type', label: 'Move Category', type: 'dynamic_list', list_source: 'move_category' }, { id: 'owner', label: 'Whose Rule (Attacker: when it hits; Target: when it is hit)', type: 'select', options: ['Attacker', 'Target'] }] },
  { id: 'on_try_hit', label: "Just Before the User's Move Hits a Target (Brick Break breaking screens)" },
  { id: 'on_after_move', label: "After the User's Move Hits (once per move; damage = the move's total)" },
  { id: 'on_hit_taken', label: 'After Taking a Hit (own rules; not when abilities are bypassed)', parameters: [{ id: 'hit_result', label: 'Hit Result', type: 'select', options: ['Any', 'Blocked', 'Damaged'] }] },
  { id: 'on_eat_berry', label: 'After It Eats a Berry (the berry is [item]; Cheek Pouch, Cud Chew)' },
  { id: 'on_catch_attempt', label: 'Poké Ball: When It Is Thrown (self = the Pokémon being caught; catching stays the d20 roll)' },
  { id: 'on_protect_hit', label: "When Its Protection Stops a Move (a status named '<Move> Protected'; the attacker is the target: Spiky Shield)" },
  { id: 'on_foe_ko', label: 'After Its Damaging Move KOs a Pokémon (battle continues)' },
  { id: 'on_ally_faint', label: 'When An Ally Faints (the fainted ally is the target: Receiver)' },
  { id: 'on_damage_taken', label: 'On Taking Damage (own rules)', parameters: [{ id: 'damage_type', label: 'From Source', type: 'select', options: ['Any', 'Physical Attack', 'Special Attack', 'Weather/Hazard'] }] },
  {
    id: 'on_hp_drops_below',
    label: 'On HP Dropping Below %',
    parameters: [
      { id: 'threshold', label: 'Threshold (%)', type: 'number', min: 1, max: 99 },
      { id: 'defer_until_move_ends', label: 'Defer Until Move Ends', type: 'select', options: ['True', 'False'] }
    ]
  },
  { id: 'on_fainting', label: 'On Fainting' },
  { id: 'on_stat_drop', label: 'On Stat Drop' },
  { id: 'on_using_move', label: 'On Using a Move', parameters: [{ id: 'move_type', label: 'Move Category', type: 'dynamic_list', list_source: 'move_category' }] },
  { id: 'on_weather_change', label: 'When the Weather Starts or Ends (checked after every action; Ice Face)' },
  { id: 'on_healing', label: 'On Healing' },
  { id: 'on_damage_calculation', label: 'On Damage Calculation (the hit Pokémon\'s rules unless Whose Rule says otherwise)', parameters: [{ id: 'owner', label: 'Whose Rule', type: 'select', options: ['Target', 'Attacker', 'Attacker Side', 'Target Side', 'Any'] }] },
  { id: 'on_switch_out', label: 'On Switch Out' },
  { id: 'on_before_move_execution', label: 'On Before Move Execution' },
  { id: 'on_before_move', label: 'On Before Moving (status checks)', parameters: [{ id: 'disable_move', label: 'A Skip Here Also Greys the Move Out in the Pickers (Taunt, Throat Chop)', type: 'select', options: ['false', 'true'] }] },
  { id: 'on_flinch', label: 'When It Flinches (Steadfast)' },
  { id: 'on_form_shift', label: 'On Form Check (start and end of turn)' }
];

const target = { id: 'target', label: 'Entity', type: 'target_selector' };
const isOp = { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] };
const numberOps = ['Equal To', 'Less Than', 'Greater Than', 'Less Than or Equal To', 'Greater Than or Equal To'];

export const ENGINE_CONDITIONS = [
  { id: 'check_type', label: 'Entity Type Is', parameters: [target, isOp, { id: 'type_value', label: 'Type', type: 'dynamic_list', list_source: 'type' }] },
  { id: 'check_weather', label: 'Current Weather Is (as the Pokémon feels it: Utility Umbrella hides sun and rain)', parameters: [{ id: 'target', label: 'Whose', type: 'select', options: ['self', 'target', 'field'], default: 'self' }, { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To', 'Exactly', 'Not Exactly'] }, { id: 'weather_value', label: 'Weather (Equal To includes weathers that count as it)', type: 'dynamic_list', list_source: 'weather' }] },
  { id: 'check_status', label: 'Entity Has Status', parameters: [target, { id: 'operator', label: 'Has', type: 'select', options: ['Any Status', 'No Status', 'Specific Status', 'Not Equal To'] }, { id: 'status_value', label: 'Status', type: 'dynamic_list', list_source: 'status', depends_on: { field: 'operator', value: 'Specific Status' } }] },
  { id: 'check_hp_percent', label: 'Entity HP % Is', parameters: [target, { id: 'operator', label: 'Is', type: 'select', options: numberOps }, { id: 'threshold', label: 'Percent', type: 'number', min: 0, max: 100, default: 100 }] },
  { id: 'check_stat_stage', label: 'Entity Stat Stage Is', parameters: [target, { id: 'stat', label: 'Stat', type: 'select', options: ['Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed', 'Accuracy', 'Evasion', 'Any'] }, { id: 'operator', label: 'Is', type: 'select', options: numberOps }, { id: 'stage', label: 'Stage', type: 'number', min: -6, max: 6, default: 0 }] },
  { id: 'check_terrain', label: 'Current Terrain Is', parameters: [isOp, { id: 'value', label: 'Terrain', type: 'dynamic_list', list_source: 'terrain' }] },
  { id: 'check_attacker_is_ally', label: 'Attacker is Ally of User', parameters: [isOp] },
  { id: 'check_held_item', label: 'Entity Holds Item', parameters: [target, { id: 'operator', label: 'Is', type: 'select', options: ['Any Item', 'No Item', 'Specific Item', 'Lost Its Item', 'A Berry', 'No Berry', 'Used Up a Berry'] }, { id: 'item_name', label: 'Item Name', type: 'dynamic_list', list_source: 'item', depends_on: { field: 'operator', value: 'Specific Item' } }] },
  { id: 'check_move_category', label: 'Move Category Is', parameters: [isOp, { id: 'value', label: 'Category', type: 'dynamic_list', list_source: 'move_category' }] },
  { id: 'check_move_type', label: 'Move Type Is', parameters: [isOp, { id: 'value', label: 'Type', type: 'dynamic_list', list_source: 'type' }] },
  { id: 'check_side_condition', label: 'Side Condition Is on the Entity\'s Side (Tailwind)', parameters: [target, { id: 'condition', label: 'Side Condition', type: 'string', placeholder: 'e.g. Tailwind' }, { id: 'operator', label: 'Operator', type: 'select', options: ['Equal To', 'Not Equal To'] }] },
  { id: 'check_hazard', label: 'Hazard Is on the Entity\'s Side', parameters: [target, { id: 'hazard_type', label: 'Hazard', type: 'dynamic_list', list_source: 'hazard' }, { id: 'operator', label: 'Layers', type: 'select', options: numberOps }, { id: 'layers', label: 'Layer Count (empty: any)', type: 'number', min: 1, max: 9 }] },
  { id: 'check_stat_comparison', label: 'Compare Stats', parameters: [{ id: 'target_a', label: 'Entity A', type: 'target_selector' }, { id: 'stat_a', label: 'Stat', type: 'select', options: ['Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'] }, { id: 'operator', label: 'Is', type: 'select', options: ['Greater Than', 'Less Than', 'Equal To'] }, { id: 'target_b', label: 'Entity B', type: 'target_selector' }] },
  {
    id: 'check_move_flag',
    label: 'Move Has Flag',
    parameters: [
      { id: 'operator', label: 'Has Flag', type: 'select', options: ['Equal To', 'Not Equal To'] },
      // PS move flags (data/moves.ts `flags`), plus recoil / multihit / secondary, which PS reads from other move fields
      { id: 'flag_value', label: 'Flag', type: 'select', options: ['contact', 'protect', 'punch', 'bite', 'slicing', 'sound', 'bullet', 'pulse', 'wind', 'dance', 'powder', 'heal', 'charge', 'recharge', 'reflectable', 'snatch', 'mirror', 'gravity', 'defrost', 'distance', 'bypasssub', 'nonsky', 'recoil', 'multihit', 'secondary', 'flinch', 'sleepusable'] }
    ]
  },
  { id: 'check_move_out_of_pp', label: 'One of Its Moves Is Out of PP', parameters: [target, { id: 'operator', label: 'Is', type: 'select', options: ['True', 'False'] }] },
  { id: 'check_hits_substitute', label: 'The Hit Lands on a Substitute', parameters: [{ id: 'operator', label: 'Is', type: 'select', options: ['True', 'False'] }] },
  { id: 'check_move_bp', label: 'Move Base Power Is', parameters: [{ id: 'operator', label: 'Is', type: 'select', options: numberOps }, { id: 'value', label: 'Base Power', type: 'number', default: 60 }] },
  { id: 'check_is_attacker', label: 'User is Attacker', parameters: [] },
  { id: 'check_is_target', label: 'User is Target / Defender', parameters: [] },
  { id: 'check_turns_on_field', label: 'User Turns on Field Is', parameters: [target, { id: 'operator', label: 'Is', type: 'select', options: numberOps }, { id: 'turns', label: 'Turns', type: 'number', default: 0 }] },
  { id: 'check_species', label: 'Entity Species Is', parameters: [target, isOp, { id: 'species_id', label: 'Species ID', type: 'string', placeholder: 'e.g. pikachu' }, { id: 'include_forms', label: 'Include Its Forms (e.g. marowak-alola)', type: 'select', options: ['false', 'true'] }, { id: 'via_status', label: 'Instead: Who Gave It This Status (Commanded -> its Tatsugiri)', type: 'string', placeholder: 'e.g. Commanded' }] },
  { id: 'check_nature_lowers', label: "Entity's Nature Lowers Stat (Figy / Wiki / Mago / Aguav / Iapapa)", parameters: [target, isOp, { id: 'stat', label: 'Stat', type: 'select', options: ['attack', 'defense', 'special-attack', 'special-defense', 'speed'] }] },
  { id: 'check_form', label: 'Entity Is In Form (species ends with)', parameters: [target, isOp, { id: 'form_suffix', label: 'Form Suffix', type: 'string', placeholder: 'e.g. -busted' }, { id: 'via_status', label: 'Instead: Who Gave It This Status (Commanded -> its Tatsugiri)', type: 'string', placeholder: 'e.g. Commanded' }] },
  { id: 'check_move_action', label: 'Move Executes Action', parameters: [{ id: 'operator', label: 'Has Action', type: 'select', options: ['Equal To', 'Not Equal To'] }, { id: 'action_id', label: 'Action ID', type: 'string', placeholder: 'e.g. deal_damage' }] },
  { id: 'check_grounded', label: 'Entity is Grounded', parameters: [target] },
  { id: 'check_dynamic_property', label: 'Entity Has Dynamic Property', parameters: [target, { id: 'operator', label: 'Has Property', type: 'select', options: ['Equal To', 'Not Equal To'] }, { id: 'property_name', label: 'Property Name', type: 'string', placeholder: 'e.g. comatose_status_treatment' }] },
  { id: 'check_move_secondary', label: 'Move has Secondary Effect', parameters: [{ id: 'operator', label: 'Is Secondary', type: 'select', options: ['Equal To', 'Not Equal To'] }] },
  { id: 'check_will_move', label: 'Entity Still Has to Move This Turn (Zoom Lens: Not Equal To on the target)', parameters: [target, { id: 'operator', label: 'Will Move', type: 'select', options: ['Equal To', 'Not Equal To'] }] },
  { id: 'check_moves_used', label: 'Entity Has Used Each of Its Other Moves Since It Came In, and Knows Another (Last Resort)', parameters: [target, { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] }] },
  { id: 'check_is_last', label: 'No Other Pokémon Still Has to Move This Turn (Analytic)', parameters: [{ id: 'operator', label: 'Is Last', type: 'select', options: ['Equal To', 'Not Equal To'] }] },
  { id: 'check_rolled_power', label: "The Power the Table Rolled for This Move (roll_power; Present's heal)", parameters: [{ id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] }, { id: 'value', label: 'Rolled Value', type: 'string', placeholder: 'heal' }] },
  { id: 'check_pending_move', label: 'Entity Still Has a Move Queued This Turn (Sucker Punch: Attacking; Upper Hand: priority above 0.1)', parameters: [target, { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] }, { id: 'category', label: 'Move Kind', type: 'select', options: ['Any', 'Attacking'], default: 'Attacking' }, { id: 'min_priority', label: 'Priority Above (empty: any)', type: 'number' }] },
  { id: 'check_species_tag', label: 'Species Has a Tag (PS: ultrabeast, mythical, restrictedlegendary, sublegendary, paradox; homebrew `tags`)', parameters: [{ id: 'target', label: 'Who', type: 'select', options: ['self', 'target', 'attacker'], default: 'self' }, isOp, { id: 'tag', label: 'Tag', type: 'string', placeholder: 'e.g. ultrabeast' }] },
  { id: 'check_nfe', label: 'Pokémon Can Still Evolve (Eviolite; PS species.nfe, homebrew `nfe: true`)', parameters: [{ id: 'target', label: 'Who', type: 'select', options: ['self', 'target', 'attacker'], default: 'self' }, isOp] },
  { id: 'check_room', label: 'Current Room Is (Trick Room, Magic Room, Wonder Room)', parameters: [isOp, { id: 'value', label: 'Room', type: 'string', placeholder: 'Trick Room' }] },
  { id: 'check_turn_move', label: 'A Move Used Earlier This Turn (Fusion Bolt: the last successful one; Round: any)', parameters: [{ id: 'move', label: 'Move(s), comma-separated', type: 'string' }, { id: 'which', label: 'Which', type: 'select', options: ['Last Successful', 'Any Earlier'], default: 'Last Successful' }, { id: 'operator', label: 'Operator', type: 'select', options: ['Equal To', 'Not Equal To'] }] },
  { id: 'check_type_effectiveness', label: 'Move Type Effectiveness Is', parameters: [{ id: 'operator', label: 'Effectiveness', type: 'select', options: ['Super Effective', 'Not Very Effective', 'Immune', 'Normal Effectiveness'] }] },
  { id: 'check_critical', label: 'Hit is Critical', parameters: [isOp] },
  { id: 'check_move_target', label: 'Move Aims At', parameters: [isOp, { id: 'value', label: 'Target', type: 'select', options: ['Spread', 'Self', 'Field', 'Single'] }] },
  { id: 'check_active_count', label: "Pokémon on the Entity's Side of the Field (doubles: 2)", parameters: [target, { id: 'operator', label: 'Is', type: 'select', options: numberOps }, { id: 'value', label: 'Count', type: 'number', min: 1, max: 6, default: 2 }] },
  {
    id: 'check_chance',
    label: 'Random Chance Check',
    parameters: [
      { id: 'chance', label: 'Chance (%)', type: 'dynamic_string', default: '100', placeholder: 'Chance or [formula]' },
      { id: 'operator', label: 'Behavior', type: 'select', options: ['Normal', 'Invert'] },
      { id: 'override_key', label: 'DM Override Key', type: 'string', placeholder: 'e.g. effect_chance' }
    ]
  },
  { id: 'check_move_name', label: 'Move Name Is', parameters: [isOp, { id: 'value', label: 'Move Name', type: 'string', placeholder: 'e.g. King\'s Shield' }] },
  { id: 'check_target_is_ally', label: 'Target is Ally of User', parameters: [isOp] },
  { id: 'check_target_is_self', label: 'Target is Self', parameters: [isOp] },
  { id: 'check_damaged_by_target', label: 'User Was Damaged by the Target This Turn (Avalanche)', parameters: [isOp] },
  { id: 'check_attacker_is_enemy', label: 'Attacker is Enemy of User', parameters: [isOp] },
  { id: 'check_move_priority', label: 'Move Priority Is', parameters: [{ id: 'operator', label: 'Is', type: 'select', options: numberOps }, { id: 'value', label: 'Priority', type: 'number', default: 0 }] },
  { id: 'check_damage_category', label: 'Damage Category Is', parameters: [isOp, { id: 'value', label: 'Category', type: 'select', options: ['Attack Move', 'Non-Attack (Indirect)'] }] },
  { id: 'check_damage_will_ko', label: 'Damage Will KO Target', parameters: [] },
  { id: 'check_move_effectiveness', label: 'Move Effectiveness Is', parameters: [{ id: 'operator', label: 'Is', type: 'select', options: numberOps }, { id: 'value', label: 'Effectiveness Multiplier', type: 'number', default: 1.0 }] },
  { id: 'check_same_species', label: 'Same Species As Another Pokémon (Love Ball)', parameters: [{ ...target, default: 'target' }, isOp] },
  { id: 'check_catch_situation', label: 'Poké Ball: the DM Ticks a Situation (Dive Ball: In or On Water; shown as a checkbox in the catch assistant)', parameters: [isOp, { id: 'situation', label: 'Situation', type: 'string', placeholder: 'e.g. Night or Cave' }] },
  { id: 'check_same_gender', label: 'Same Gender As The Target (Rivalry; false if either is genderless)', parameters: [isOp] },
  { id: 'check_status_value', label: 'A Number On Its Status Is (Stockpile layers; 0 without the status)', parameters: [target, { id: 'status_value', label: 'Status', type: 'string', placeholder: 'Stockpile' }, { id: 'field', label: 'Number', type: 'string', default: 'layers' }, { id: 'operator', label: 'Is', type: 'select', options: numberOps }, { id: 'value', label: 'Compare To', type: 'number', default: 0 }] },
  { id: 'check_combatant_field', label: 'Entity Custom Field Is', parameters: [target, { id: 'field', label: 'Field Name', type: 'string', placeholder: 'e.g. disguise_busted' }, { id: 'operator', label: 'Value', type: 'select', options: ['True', 'False', 'Null', 'Not Null', 'Equal To', 'Not Equal To', 'Less Than', 'Greater Than', 'Less Than or Equal To', 'Greater Than or Equal To'] }, { id: 'value', label: 'Compare To', type: 'string' }] },
  { id: 'check_original_move_type', label: 'Original Move Type Is', parameters: [isOp, { id: 'value', label: 'Type', type: 'dynamic_list', list_source: 'type' }] },
  { id: 'check_move_is_direct_damage', label: 'Move Is Direct Damage', parameters: [isOp] },
  { id: 'check_target_relationship', label: 'Target Relationship is', parameters: [isOp, { id: 'value', label: 'Relationship', type: 'select', options: ['Self', 'Ally', 'Self or Ally'] }] },
  { id: 'check_ability', label: 'Entity Has Ability', parameters: [target, isOp, { id: 'value', label: 'Ability ID', type: 'dynamic_list', list_source: 'ability' }] }
];

interface EvaluationContext {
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

interface RuleExecutionResult {
  badges: string[];
  damageDealt: Array<{ targetId: string; amount: number; isFlat: boolean }>;
  healingApplied: Array<{ targetId: string; amount: number }>;
  statModifications: Array<{ targetId: string; stat: string; stages: number; source?: string; sourceId?: string; foeCaused?: boolean; countIn?: any; logText?: string }>;
  statusApplications: Array<{ targetId: string; status: string; sourceId?: string; params?: Record<string, any>; moveCaused?: boolean }>;
  formChanges?: Array<FormChange & { targetId: string; logText?: string }>;
  blockMove?: boolean;
  skipTurn?: boolean;
}

const norm = (s: unknown) => String(s ?? '').toLowerCase().trim();
const slug = (s: unknown) => norm(s).replace(/[\s_]+/g, '-');
const nameOf = (c: any) => c?.name || c?.species_id || '';

/** 'Not Equal To' negates; any other (or no) operator means "is". */
const is = (op: unknown, matches: boolean) => (op === 'Not Equal To' ? !matches : matches);
const isTrue = (v: unknown) => v === true || String(v).toLowerCase() === 'true';

/** PS move.hasSheerForce: the move has `secondaries` (self drops don't count); homebrew: is_secondary actions. */
function moveHasSecondaries(move: any): boolean {
  if (!move) return false;
  return !!(getPsMove(move)?.hasSecondary ||
    [...(move.rules || []), ...(move.triggers || [])].some((r: any) => r.actions?.some((a: any) => a.parameters?.is_secondary === true)));
}

/**
 * PS sim/battle.ts suppressingSecondaries: the move's user has Sheer Force (suppress_secondary_effects) and the move
 * has secondaries. Then useMoveInner skips the AfterMoveSecondary event (Berserk, Anger Shell...).
 */
export function suppressingSecondaries(user: any, move: any, state: any): boolean {
  return !!user && moveHasSecondaries(move) && checkDynamicProperty(user, state, 'suppress_secondary_effects');
}

/** Numeric comparison by operator name; no operator means "equal to". */
function compare(op: unknown, actual: number, expected: number): boolean {
  switch (norm(op).replace(/\s+/g, ' ')) {
    case 'less than': case '<': return actual < expected;
    case 'greater than': case '>': return actual > expected;
    case 'less than or equal to': case '<=': return actual <= expected;
    case 'greater than or equal to': case '>=': return actual >= expected;
    case 'not equal to': case '!=': return actual !== expected;
    default: return actual === expected;
  }
}

/** The move an event is about, wherever the caller put it. */
const moveOf = (context: EvaluationContext): any => context.move || context.actionDetails?.move || context.session?.active_move || null;

const combatantsOf = (context: EvaluationContext): any[] =>
  context.battleEngine?.combatants || context.combatants || context.activeCombatants || [];

const eventTargetOf = (context: EvaluationContext) => context.target || context.defender;

const engineState = (context: EvaluationContext) => ({ session: context.session, battleEngine: context.battleEngine });

/** Gluttony-style effects move a 25% berry threshold (to 50% unless the rule says otherwise). */
function adjustedThreshold(c: any, threshold: number, context: EvaluationContext): number {
  if (threshold !== 25 || context.isEvaluatingPassive) return threshold;
  const acts = getPassiveActionParameters(c, engineState(context), 'berry_pinch_threshold');
  if (acts.length === 0) return threshold;
  const custom = parseFloat(acts[0].parameters?.threshold);
  return !isNaN(custom) ? custom : 50;
}

/**
 * Parses and evaluates mathematical expressions and variables in homebrew rules.
 * Supports formulas like "[user.max_hp] * 1/16", "[user.level] * 2", "10", etc.
 * Dice notation (1d6) is not supported: the program never rolls, so a formula containing it counts as 0.
 */
/**
 * A move's power picked by the table (PS present.onModifyMove this.random(10): 40 / 80 / 120 or a heal): roll_power
 * `choices` 'value:percent, ...' ('heal' = no damage, the move heals instead). Roll rolledPower_<user>_on_<target>.
 */
export function rolledPower(spec: any, user: any, target: any, move: any, answers?: Record<string, any>): string {
  const choices = String(spec?.choices || '').split(',').map((s: string) => s.trim()).filter(Boolean).map((s: string) => {
    const [value, pct] = s.split(':').map(x => x.trim());
    return { value, label: value === 'heal' ? `Heals the target 1/4 HP (${pct}%)` : `${value} power (${pct}%)` };
  });
  if (choices.length === 0) return '';
  return String(rollFor(`rolledPower_${user?.id}_on_${target?.id}`, `${user?.name || 'The user'}'s ${move?.name || 'move'}: what does it do?`, { choices }, answers));
}

/**
 * A Pokémon's weight in kg as moves see it (PS sim/pokemon.ts getWeight: runEvent('ModifyWeight'), at least 0.1 kg):
 * passive modify_weight multipliers from its ability and item (Heavy Metal x2, Light Metal / Float Stone halve,
 * truncated to whole hectograms).
 */
function getWeight(c: any, state?: any): number {
  let hg = Math.round((Number(c?.weight) || 0.1) * 10);
  for (const p of getPassiveActionParameters(c, state, 'modify_weight')) {
    const [num, den] = String(p.parameters?.multiplier ?? 1).split('/');
    const mult = Number(num) / (den === undefined ? 1 : Number(den));
    if (mult > 0) hg = Math.floor(hg * mult);
  }
  return Math.max(1, hg) / 10;
}

export function evaluateFormula(formula: string, user: CombatantState, target?: CombatantState, context?: EvaluationContext, asFloat = false): number {
  if (!formula) return 0;
  let parsed = String(formula).trim();
  const session = context?.session;

  const sides: Array<[string, any]> = [['user', user], ['target', target], ['move_target', context?.target || context?.defender]];
  for (const [prefix, ent] of sides) {
    if (!ent) continue;
    parsed = parsed.replace(new RegExp(`\\[${prefix}\\.level\\]`, 'g'), String(ent.level || 1));
    parsed = parsed.replace(new RegExp(`\\[${prefix}\\.max_hp\\]`, 'g'), String(ent.max_hp || 1));
    parsed = parsed.replace(new RegExp(`\\[${prefix}\\.current_hp\\]`, 'g'), String(ent.current_hp || 0));
    parsed = parsed.replace(new RegExp(`\\[${prefix}\\.fallen_allies\\]`, 'g'), String(ent.fallen_allies || 0));
    parsed = parsed.replace(new RegExp(`\\[${prefix}\\.move_streak\\]`, 'g'), String(ent.move_streak || 0));
    // Weight in kg (Low Kick, Heavy Slam), positive stat stages (Stored Power), hits taken (Rage Fist)
    if (parsed.includes(`[${prefix}.weight]`)) parsed = parsed.split(`[${prefix}.weight]`).join(String(getWeight(ent, context ? engineState(context) : undefined)));
    // PS side.totalFainted (Last Respects): set on the user by the move executor
    parsed = parsed.split(`[${prefix}.side_fainted]`).join(String(ent.side_fainted || 0));
    parsed = parsed.split(`[${prefix}.times_attacked]`).join(String(ent.times_attacked || 0));
    // PS beatup: the strikers (count) and this hit's striker's base Attack (move_hit, set per hit by the executor)
    parsed = parsed.split(`[${prefix}.party_strikers]`).join(String(ent.party_strikers?.length || 1));
    parsed = parsed.split(`[${prefix}.striker_attack]`).join(String(Number(ent.party_strikers?.[ent.move_hit || 0]) || 0));
    // Hits so far in a lock_move run (PS rollout / iceball effectState.hitCount)
    if (parsed.includes(`[${prefix}.lock_hits]`)) {
      const lock = (ent.status_conditions || []).find((s: any) => statusId(s.type) === 'lockedmove');
      parsed = parsed.split(`[${prefix}.lock_hits]`).join(String(Number(lock?.hits) || 0));
    }
    if (parsed.includes(`[${prefix}.positive_boosts]`)) {
      const up = STAT_STAGE_KEYS.reduce((sum, k) => sum + Math.max(0, Number(ent.stat_stages?.[k]) || 0), 0);
      parsed = parsed.split(`[${prefix}.positive_boosts]`).join(String(up));
    }
    for (const stat of ['attack', 'defense', 'special-attack', 'special-defense', 'speed']) {
      const token = `[${prefix}.${stat}]`;
      if (parsed.includes(token)) parsed = parsed.split(token).join(String(getEffectiveStat(ent, stat, session)));
    }
    // A number on one of its statuses, 0 without it: [user.status.stockpile.layers] (PS effectState.layers)
    parsed = parsed.replace(new RegExp(`\\[${prefix}\\.status\\.([a-z0-9_ ]+)\\.([a-z_]+)\\]`, 'g'), (_m, s, field) =>
      String(Number((ent.status_conditions || []).find((sc: any) => statusId(sc.type) === statusId(s))?.[field]) || 0));
    // A species base stat: [user.base.speed] (Fast Ball: base Speed 100 or more)
    parsed = parsed.replace(new RegExp(`\\[${prefix}\\.base\\.([a-z_-]+)\\]`, 'g'), (_m, stat) => String(Number(ent.base_stats?.[normalizeStatKey(stat)]) || 0));
    for (const stat of STAT_STAGE_KEYS) {
      parsed = parsed.split(`[${prefix}.stat_stage.${stat}]`).join(String(ent.stat_stages?.[stat] ?? 0));
    }
  }

  parsed = parsed.replace(/\[turns_on_field\]/g, String(user?.turns_on_field || 0));
  // The battle's round (session.round, 1 on the first turn: Quick Ball, Timer Ball)
  parsed = parsed.replace(/\[battle\.turn\]/g, String(Number(session?.round) || 1));
  // Fling's power from the user's held item (a homebrew item's fling_power, else PS item.fling.basePower; none: 0)
  if (parsed.includes('[user.fling_power]')) {
    const item = user?.held_item_consumed ? null : user?.held_item_id;
    parsed = parsed.split('[user.fling_power]').join(String(item ? Number(user?.held_item?.fling_power ?? getPsItem(item)?.fling?.basePower ?? 0) : 0));
  }

  // A field counter's value (PS echoedvoice pseudoWeather multiplier; field_counter action), 0 when it isn't up
  parsed = parsed.replace(/\[field\.([a-z_]+)\]/g, (_m, name) => String(Number(session?.field_effects?.counters?.[name]?.value) || 0));
  if (context?.move) {
    parsed = parsed.replace(/\[move\.base_power\]/g, String(context.move.base_power || 0));
    parsed = parsed.replace(/\[move\.accuracy\]/g, String(context.move.accuracy || 100));
  }

  if (context) {
    const dealt = context.damage_dealt ?? context.actionDetails?.damageDealt ?? context.actionDetails?.damage_dealt;
    const taken = context.damage_taken ?? context.actionDetails?.damageTaken ?? context.actionDetails?.damage_taken;
    if (dealt !== undefined) parsed = parsed.replace(/\[damage_dealt\]/g, String(dealt));
    if (taken !== undefined) parsed = parsed.replace(/\[damage_taken\]/g, String(taken));
    const turnsActive = context.actionDetails?.turnsActive ?? context.turnsActive ?? 1;
    parsed = parsed.replace(/\[status\.turns_active\]/g, String(turnsActive));
    // Any other number on the status running this rule (a binding move's divisor...)
    parsed = parsed.replace(/\[status\.([a-z_]+)\]/g, (_m, field) => String(Number(context.statusEntry?.[field]) || 0));
    // The number a side condition keeps (Wish's HP: set_side_condition `value`)
    parsed = parsed.replace(/\[condition\.value\]/g, String(Number(context.conditionValue) || 0));
  }

  if (/\d+\s*d\s*\d+/i.test(parsed)) {
    console.warn(`Formula "${formula}" uses dice notation, which is no longer supported; it counts as 0. Edit the rule to use a number or [variable].`);
    return 0;
  }

  for (const fn of ['min', 'max', 'abs', 'floor', 'ceil', 'round']) {
    parsed = parsed.replace(new RegExp(`\\b${fn}\\b`, 'gi'), `Math.${fn}`);
  }

  try {
    // Comparisons count as 1 / 0 so step tables stay data: 20 + 20 * ([target.weight] >= 10) + ... (Low Kick).
    // `>=` / `<=` survive; a bare `=` is stripped so a formula can never assign.
    const sanitized = parsed.replace(/>=/g, '\u0001').replace(/<=/g, '\u0002')
      .replace(/[^0-9+\-*/().\s,a-zA-Z<>\u0001\u0002]/g, '')
      .replace(/\u0001/g, '>=').replace(/\u0002/g, '<=');
    if (sanitized) {
      const words = sanitized.match(/[a-zA-Z]+/g) || [];
      const allowedWords = ['Math', 'min', 'max', 'abs', 'floor', 'ceil', 'round'];
      if (words.every(w => allowedWords.includes(w))) {
        const result = new Function(`return ${sanitized};`)();
        return isNaN(result) ? 0 : (asFloat ? result : Math.floor(result));
      }
      console.warn(`Formula contains disallowed words: ${words}`);
    }
  } catch (e) {
    console.error(`Failed to evaluate custom formula: ${formula}`, e);
  }

  const num = parseFloat(parsed);
  return isNaN(num) ? 0 : (asFloat ? num : Math.floor(num));
}

/**
 * HP for deal_damage / restore_hp / display_badge amounts. A bare fraction ('1/16') is that share of t's max HP;
 * with 'Percent Max HP' any other amount is a percent of it; otherwise the amount is plain HP.
 */
function hpAmount(kind: unknown, amount: unknown, user: CombatantState, t: CombatantState, context: EvaluationContext): number {
  const str = String(amount ?? '0').trim();
  // Recoil: PS sim/battle-actions.ts applyRecoilDamage, clampIntRange(round(damageDealt * recoil), 1); none without damage
  if (kind === 'Percent Damage Dealt' || kind === 'Percent of Damage Dealt') {
    const dealt = context.damage_dealt ?? context.actionDetails?.damageDealt ?? 0;
    return dealt > 0 ? Math.max(1, Math.round((dealt * evaluateFormula(str, user, t, context, true)) / 100)) : 0;
  }
  const frac = str.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (frac) return Math.floor((t.max_hp || 0) * Number(frac[1]) / Number(frac[2]));
  if (kind === 'Percent Max HP') return Math.floor(((t.max_hp || 0) * evaluateFormula(str, user, t, context, true)) / 100);
  return evaluateFormula(str, user, t, context);
}

/**
 * Resolves targets based on the selected targets ID.
 */
function resolveTargets(targetId: string, user: CombatantState, context: EvaluationContext): CombatantState[] {
  switch (targetId) {
    case 'self':
      return [user];
    case 'target':
    case 'defender':
      return context.target ? [context.target] : (context.defender ? [context.defender] : []);
    case 'attacker':
      return context.attacker ? [context.attacker] : [];
    default: {
      const combatants = combatantsOf(context);
      if (combatants.length === 0) {
        if (targetId === 'opponent' || targetId === 'opponents' || targetId === 'all_enemies') return [];
        return [user];
      }
      const userSide = user.side || 'player';
      if (targetId === 'all_allies') return combatants.filter((c: CombatantState) => (c.side || 'player') === userSide);
      // The whole party: the active allies plus the bench (context.party; PS healbell / aromatherapy side.pokemon)
      if (targetId === 'ally_party') {
        const active = combatants.filter((c: CombatantState) => (c.side || 'player') === userSide);
        return [...active, ...(context.party || []).filter((c: any) => (c.side || 'player') === userSide && !active.some((a: any) => a.id === c.id))];
      }
      // PS pokemon.allies(): the holder's side without the holder (Plus / Minus)
      if (targetId === 'other_allies') return combatants.filter((c: CombatantState) => (c.side || 'player') === userSide && c.id !== user.id);
      if (targetId === 'all_enemies' || targetId === 'opponent' || targetId === 'opponents') {
        return combatants.filter((c: CombatantState) => (c.side || 'player') !== userSide);
      }
      if (targetId === 'everyone_except_self' || targetId === 'all_others') return combatants.filter((c: CombatantState) => c.id !== user.id);
      if (targetId === 'everyone') return combatants;
      return [user];
    }
  }
}

/**
 * `via_status`: instead of each Pokémon, the one that gave it that status (its source_id; PS volatile.source: the
 * Commander Tatsugiri behind a 'commanded' Dondozo, read by Order Up).
 */
function viaStatus(list: CombatantState[], status: unknown, context: EvaluationContext): CombatantState[] {
  if (!status) return list;
  const pool: any[] = [...combatantsOf(context), ...((context as any).party || [])];
  return list.flatMap(r => (r.status_conditions || []).filter((s: any) => statusMatches(s.type, String(status)) && s.source_id)
    .map((s: any) => pool.find(c => c.id === s.source_id)).filter(Boolean));
}

/**
 * Checks if a condition is satisfied. `user` owns the rule.
 */
function evaluateCondition(cond: { id: string; parameters?: Record<string, any> }, user: CombatantState, context: EvaluationContext): boolean {
  const params = cond.parameters || {};
  const op = params.operator;
  const subject = () => resolveTargets(params.target || 'self', user, context)[0];
  const eventTarget = context.target || context.defender;

  switch (cond.id) {
    case 'check_type': {
      const resolved = subject();
      if (!resolved) return false;
      return is(op, (resolved.types || []).some(t => norm(t) === norm(params.type_value)));
    }

    case 'check_species': {
      const list = viaStatus(resolveTargets(params.target || 'self', user, context), params.via_status, context);
      if (list.length === 0) return false;
      // include_forms: the species or any of its forms (PS baseSpecies: 'marowak-alola', 'dialga-origin')
      const want = norm(params.species_id);
      const forms = params.include_forms === true || norm(params.include_forms) === 'true';
      // another Pokémon counts only while it hasn't fainted (PS ally.fainted: Commander)
      // PokéAPI instances store the National Dex number as species_id ('746'); their species name is `name`
      const speciesOf = (r: any) => norm(/^\d+$/.test(String(r.species_id ?? '').trim()) ? r.name : r.species_id);
      return is(op, list.some(r => (r.id === user.id || r.current_hp > 0) && (speciesOf(r) === want || (forms && speciesOf(r).startsWith(want + '-')))));
    }

    case 'check_nature_lowers': {
      // PS figyberry.onEat: `if (pokemon.getNature().minus === 'atk')`
      const resolved = subject();
      if (!resolved) return false;
      const key = Object.keys(NATURE_MODIFIERS).find(k => norm(k) === norm(resolved.nature || 'hardy'));
      return is(op, !!key && norm(NATURE_MODIFIERS[key].down) === norm(params.stat));
    }

    case 'check_form': {
      const list = viaStatus(resolveTargets(params.target || 'self', user, context), params.via_status, context);
      if (list.length === 0 || !params.form_suffix) return false;
      // PokéAPI instances keep the Dex number as species_id; the form is in the species name ('tatsugiri-droopy')
      const speciesOf = (r: any) => norm(/^\d+$/.test(String(r.species_id ?? '').trim()) ? r.name : r.species_id);
      return is(op, list.some(r => speciesOf(r).endsWith(norm(params.form_suffix))));
    }

    case 'check_move_name': {
      const move = moveOf(context) || {};
      return is(op, String(params.value ?? '').split(',').some(v => toPsId(v) === toPsId(move.name || move.id)));
    }

    case 'check_weather': {
      const raw = context.battleEngine?.weather || context.battleEngine?.field_effects?.weather ||
        context.session?.field_effects?.weather || context.field_effects?.weather || context.weather || 'clear';
      // PS pokemon.effectiveWeather / field.isWeather: no weather while Cloud Nine / Air Lock is out (suppressingWeather)
      const suppressed = combatantsOf(context).some((c: any) => c?.current_hp > 0 && checkDynamicProperty(c, engineState(context), 'suppress_weather'));
      // ... and the weather the Pokémon in question feels (PS pokemon.effectiveWeather: its Utility Umbrella hides sun
      // and rain): the rule's holder, or the move's target with target: 'target' (Thunder / Hurricane accuracy);
      // target: 'field' = the field's weather (PS field.isWeather: Protosynthesis)
      const feeler = params.target === 'field' ? undefined : resolveTargets(params.target || 'self', user, context)[0];
      const active = suppressed || (feeler && weatherIgnoredBy(feeler, String(raw), engineState(context))) ? 'clear' : raw;
      const expected = params.value || params.weather_value || 'clear';
      // 'Exactly' skips counts_as (PS field.isWeather('sunnyday') is false in Desolate Land: Protosynthesis)
      if (op === 'Exactly' || op === 'Not Exactly') return (norm(active) === norm(expected)) === (op === 'Exactly');
      return is(op, weatherMatches(active, expected));
    }

    case 'check_terrain': {
      // The live session stores the terrain in session.field_effects.terrain; mock engines in tests carry it on battleEngine.
      // Older rules saved 'Grassy Terrain'; the engine name is 'Grassy'.
      const active = context.session?.field_effects?.terrain || context.battleEngine?.terrain || context.terrain || 'none';
      const bare = (s: string) => norm(s).replace(/ terrain$/, '');
      return is(op, bare(active) === bare(params.value || params.terrain_value || 'none'));
    }

    case 'check_attacker_is_ally':
      if (!context.attacker) return false;
      return is(op, context.attacker.side === user.side && context.attacker.id !== user.id);

    case 'check_target_is_ally':
      if (!eventTarget) return false;
      return is(op, eventTarget.side === user.side && eventTarget.id !== user.id);

    case 'check_target_is_self':
      if (!eventTarget) return false;
      return is(op, eventTarget.id === user.id);

    case 'check_damaged_by_target':
      // PS avalanche.basePowerCallback: pokemon.attackedBy.some(p => p.source === target && p.damage > 0 && p.thisTurn)
      if (!eventTarget) return false;
      return is(op, (user.damaged_by_this_turn || []).includes(eventTarget.id));

    case 'check_target_relationship': {
      if (!eventTarget) return false;
      const rel = params.value;
      const sameSide = eventTarget.side === user.side;
      const self = eventTarget.id === user.id;
      const matches = rel === 'Self' ? self : rel === 'Ally' ? sameSide && !self : rel === 'Self or Ally' ? sameSide : false;
      return is(op, matches);
    }

    case 'check_attacker_is_enemy':
      if (!context.attacker) return false;
      return is(op, context.attacker.side !== user.side);

    case 'check_move_priority': {
      const priority = getModifiedMovePriority(context.attacker, moveOf(context) || {}, context.battleEngine);
      return compare(op, priority, params.value ?? 0);
    }

    case 'check_damage_category': {
      const isIndirect = context.isHazard === true ||
        norm(context.move?.category) === 'status' ||
        norm(context.actionDetails?.damageType) === 'indirect' ||
        norm(context.damageType) === 'indirect' ||
        (!context.move && !context.actionDetails?.move);
      const expected = norm(params.value || params.category || 'attack move').replace(/[\s_()&-]+/g, '');
      let matches = false;
      if (['direct', 'attack', 'attackmove'].includes(expected)) matches = !isIndirect;
      else if (['indirect', 'nonattack', 'nonattackindirect', 'passive'].includes(expected)) matches = isIndirect;
      return is(op, matches);
    }

    case 'check_damage_will_ko': {
      const damage = context.calculated_damage ?? context.damage ?? context.damage_taken ?? context.damage_dealt ??
        context.actionDetails?.damage ?? context.actionDetails?.damageTaken ?? 0;
      const victim = eventTarget || user;
      return damage >= (victim.current_hp ?? victim.hp);
    }

    case 'check_move_effectiveness': {
      const mult = context.typeMultiplier ?? context.actionDetails?.typeMultiplier ?? 1.0;
      return compare(op, mult, params.value ?? 1.0);
    }

    case 'check_status': {
      const resolved = subject();
      if (!resolved) return false;
      const conditions = resolved.status_conditions || [];
      // A major status (PS pokemon.status); a homebrew status counts unless flagged or known volatile
      const hasMajor = conditions.some(c => isMajorStatus(c.type) || (!c.is_volatile && !isVolatileStatus(c.type)));
      const expected = norm(params.status_value);
      if (op === 'Any Status') return hasMajor;
      if (op === 'No Status') return !hasMajor;
      // Comatose counts as asleep (PS snore / dreameater / hex: `status === 'slp' || hasAbility('comatose')`)
      const comatose = statusMatches(expected, 'sleep') &&
        checkDynamicProperty(resolved, engineState(context), 'comatose_status_treatment');
      if (op === 'Specific Status') return comatose || hasStatus(resolved, expected);
      if (op === 'Not Equal To') {
        if (expected === 'no status' || expected === 'no_status') return hasMajor;
        return !comatose && !hasStatus(resolved, expected);
      }
      return false;
    }

    case 'check_hp_percent': {
      const resolved = subject();
      if (!resolved || !resolved.max_hp) return false;
      const pct = (resolved.current_hp / resolved.max_hp) * 100;
      const threshold = adjustedThreshold(resolved, params.threshold ?? params.value ?? 100, context);
      return compare(op, pct, threshold);
    }

    case 'check_stat_stage': {
      const resolved = subject();
      if (!resolved) return false;
      const stage = params.stage || 0;
      if (norm(params.stat) === 'any') {
        return STAT_STAGE_KEYS.some(k => compare(op, getStatStageValue(resolved.stat_stages, k), stage));
      }
      return compare(op, getStatStageValue(resolved.stat_stages, params.stat || 'Attack'), stage);
    }

    case 'check_held_item': {
      const resolved = subject();
      if (!resolved) return false;
      // a used-up item is gone (PS pokemon.item === '')
      const held = resolved.held_item_consumed ? null : resolved.held_item_id;
      if (op === 'Any Item') return !!held;
      if (op === 'No Item') return !held;
      if (op === 'Specific Item') return norm(held) === norm(params.item_name);
      // PS item.isBerry (Stuff Cheeks' onTry)
      const berry = !!held && isBerryItem(held);
      if (op === 'A Berry') return berry;
      if (op === 'No Berry') return !berry;
      // Used or lost its item since it came in and holds none now (PS unburden volatile + onModifySpe `!pokemon.item`)
      if (op === 'Lost Its Item') return !!resolved.item_lost && (!held || !!resolved.held_item_consumed);
      // Holds nothing and the item it last used up is a Berry (PS harvest: `!pokemon.item && lastItem.isBerry`)
      if (op === 'Used Up a Berry') return !held && isBerryItem(resolved.last_item || (resolved.held_item_consumed ? resolved.held_item_id : null));
      return false;
    }

    case 'check_move_type': {
      const move = moveOf(context);
      if (!move) return false;
      // value may list several types: 'Bug,Ghost,Dark' matches any of them
      const expected = String(params.value || '').split(',').map(norm);
      if (params.move_property === 'Category') return is(op, expected.includes(norm(move.category)));
      return is(op, expected.includes(norm(getModifiedMoveType(context.attacker, move.type || 'Normal', context, move))));
    }

    case 'check_original_move_type': {
      const move = moveOf(context);
      if (!move) return false;
      return is(op, norm(move.originalType || move.type || 'Normal') === norm(params.value));
    }

    case 'check_move_is_direct_damage': {
      const move = moveOf(context) || {};
      const id = slug(move.id || move.name);
      const isDirect = moveHasFlag(move, 'direct_damage') ||
        [...(MoveMechanics[id] || []), ...(move.custom ? move.triggers || [] : [])].some((r: any) => r.actions?.some((a: any) => a.id === 'fixed_damage_move'));
      return is(op, isDirect);
    }

    case 'check_ability': {
      const targets = resolveTargets(params.target || 'self', user, context);
      if (targets.length === 0) return false;
      // value may list several abilities: 'plus,minus' matches either (PS hasAbility(['minus', 'plus']))
      const expected = String(params.value ?? '').split(',').map(slug);
      const has = targets.some(t => t && t.current_hp > 0 && !t.ability_suppressed &&
        (expected.includes(slug(t.ability_id)) || expected.includes(slug(t.custom_ability?.id))));
      return op === 'Equal To' ? has : !has;
    }

    case 'check_move_category': {
      const move = moveOf(context);
      if (!move) return false;
      const expected = norm(params.value || params.category_value);
      if (expected === 'any') return op !== 'Not Equal To';
      return is(op, norm(move.category) === expected);
    }

    case 'check_move_action': {
      const move = moveOf(context);
      if (!move) return false;
      const rules = MoveMechanics[slug(move.name || move.id).replace(/'/g, '')] || [];
      return is(op, rules.some((r: any) => r.actions.some((a: any) => a.id === params.action_id)));
    }

    case 'check_side_condition': {
      // A side condition (Tailwind) is on the entity's side (Wind Rider: PS side.sideConditions['tailwind'])
      const resolved = subject();
      if (!resolved) return false;
      const all = context.session?.field_effects?.[`${resolved.side}SideConditions`] || {};
      const has = Object.entries(all).some(([k, v]) => norm(k) === norm(params.condition) && (v === true || Number(v) > 0));
      return op === 'Not Equal To' ? !has : has;
    }

    case 'check_hazard': {
      // The hazard on the entity's side of the field, and (with `layers`) how many layers it has (PS effectState.layers)
      const resolved = subject();
      if (!resolved) return false;
      const layers = hazardLayers(context.session, resolved.side || '', params.hazard_type);
      if (params.layers === undefined || params.layers === '') return layers > 0 || !!resolved.active_hazards?.includes(norm(params.hazard_type).replace(/ /g, '_'));
      return layers > 0 && compare(op, layers, Number(params.layers));
    }

    case 'check_stat_comparison': {
      const a = resolveTargets(params.target_a || 'self', user, context)[0];
      const b = resolveTargets(params.target_b || 'target', user, context)[0];
      if (!a || !b) return false;
      const key = normalizeStatKey(params.stat_a || 'Speed');
      const valA = a.base_stats?.[key] || 0;
      const valB = b.base_stats?.[key] || 0;
      if (op === 'Greater Than') return valA > valB;
      if (op === 'Less Than') return valA < valB;
      return valA === valB;
    }

    case 'check_grounded': {
      const resolved = subject();
      if (!resolved) return false;
      return !isCombatantLevitating(resolved, engineState(context));
    }

    case 'check_turns_on_field': {
      const resolved = subject();
      if (!resolved) return false;
      return compare(op, resolved.turns_on_field || 0, params.turns ?? 0);
    }

    case 'check_dynamic_property': {
      const targets = resolveTargets(params.target || 'self', user, context);
      if (targets.length === 0) return false;
      const has = targets.some(t => checkDynamicProperty(t, engineState(context), params.property_name, params.expected_params));
      return op === 'Equal To' ? has : !has;
    }

    case 'check_same_species': {
      // Love Ball (gen 7+): the thrower's Pokémon is the same species. PokéAPI instances store the Dex number as
      // species_id; their species name is `name`.
      const other = resolveTargets(params.target || 'target', user, context)[0];
      const speciesOf = (r: any) => norm(/^\d+$/.test(String(r?.species_id ?? '').trim()) ? r?.name : r?.species_id);
      if (!other || other.id === user.id) return false;
      return is(op, speciesOf(user) !== '' && speciesOf(user) === speciesOf(other));
    }

    case 'check_catch_situation': {
      // A Poké Ball's situation the app doesn't track (underwater, fishing, night, caught before): the DM ticks it in
      // the catch assistant (context.catchSituations)
      const ticked: string[] = (context as any).catchSituations || [];
      return is(op, ticked.some(s => norm(s) === norm(params.situation)));
    }

    case 'check_same_gender': {
      // PS rivalry.onBasePower: `if (attacker.gender && defender.gender)`: same, or opposite; never with a genderless one
      const other = eventTargetOf(context);
      const g = (c: any) => { const x = String(c?.gender || '').charAt(0).toUpperCase(); return x === 'M' || x === 'F' ? x : ''; };
      if (!other || other.id === user.id || !g(user) || !g(other)) return false;
      return is(op, g(user) === g(other));
    }

    case 'check_status_value': {
      // PS stockpile.onTry: `source.volatiles['stockpile'].layers >= 3`
      const resolved = subject();
      if (!resolved) return false;
      const entry = (resolved.status_conditions || []).find((sc: any) => statusId(sc.type) === statusId(params.status_value));
      return compare(op, Number(entry?.[params.field || 'layers']) || 0, Number(params.value) || 0);
    }

    case 'check_combatant_field': {
      const resolved = subject();
      if (!resolved) return false;
      const val = resolved[params.field];
      if (op === 'True') return val === true;
      if (op === 'False') return val === false || val == null;
      if (op === 'Null') return val == null;
      if (op === 'Not Null') return val != null;
      // Numbers compare as numbers (Schooling: level >= 20)
      if (numberOps.includes(op) && op !== 'Equal To') return compare(op, Number(val), Number(params.value));
      return is(op, norm(val || '') === norm(params.value || ''));
    }

    // PS data/items.ts occaberry.onSourceModifyDamage `hitSub`: the defender has a Substitute up and the move doesn't go
    // around it (bypasssub flag; the attacker's Infiltrator)
    // PS leppaberry.onUpdate: `pokemon.moveSlots.some(move => move.pp === 0)`
    case 'check_move_out_of_pp': {
      const resolved = subject();
      const empty = Object.values<any>(resolved?.moves_details || {}).some(m => m && Number(m.pp) === 0);
      return op === 'False' ? !empty : empty;
    }

    case 'check_hits_substitute': {
      const def = context.defender || context.target || user;
      const att = context.attacker && context.attacker.id !== def?.id ? context.attacker : null;
      const hits = !!att && Number(def?.substitute_hp) > 0 && !moveHasFlag(moveOf(context) || {}, 'bypasssub') &&
        !checkDynamicProperty(att, engineState(context), 'infiltrates');
      return op === 'False' ? !hits : hits;
    }

    case 'check_move_flag': {
      // PS flags only, no category fallback. On a hit, contact is sim/battle.ts checkMoveMakesContact: the mover's
      // Long Reach / Protective Pads (prevents_contact) mean no contact for Static, Flame Body, Rough Skin...
      const flag = norm(params.flag_value);
      // the mover: the rule owner on its own hit, the event's target when the owner's protection stopped it
      const mover = context.eventId === 'on_attack_hit' ? context.attacker : context.eventId === 'on_protect_hit' ? context.target : null;
      if (flag === 'contact' && mover) {
        return is(op, makesContact(moveOf(context), mover, engineState(context)));
      }
      return is(op, moveHasFlag(moveOf(context) || {}, flag));
    }

    case 'check_move_bp': {
      // PS technician.onBasePower compares the base power the move is used with. A variable-power move whose power
      // isn't fixed (Low Kick, Gyro Ball, Flail: PokeAPI power null) has no number to compare, so it never passes.
      const move = moveOf(context) || {};
      const bp = Number(move.base_power ?? move.power ?? 0);
      if (!bp) return false;
      return compare(op, bp, params.value || 0);
    }

    case 'check_move_secondary': {
      // PS data/abilities.ts sheerforce: a move with `secondaries` (self drops don't count); homebrew: is_secondary actions
      return is(op, moveHasSecondaries(moveOf(context)));
    }

    case 'check_rolled_power': {
      // The power the table rolled for this move (roll_power): Present's 'heal'
      const move = moveOf(context);
      const spec = move ? getMovePassiveParams(user, move, engineState(context), 'roll_power')[0] : null;
      return !!spec && is(op, norm(rolledPower(spec, user, eventTarget, move, context.dmOverrides)) === norm(params.value));
    }

    case 'check_moves_used': {
      // PS lastresort.onTry: it knows at least one other move and has used (moveSlot.used) every other one since entry
      const list = resolveTargets(params.target || 'self', user, context);
      const current = toPsId(moveOf(context)?.name);
      return is(op, list.some((c: any) => {
        const others = Object.keys(c?.moves_details || {}).filter(k => toPsId(k) !== current);
        return others.length > 0 && others.every(k => (c.moves_used || []).includes(k));
      }));
    }

    case 'check_will_move': {
      // PS queue.willMove: the Pokémon still has an action queued this turn (resolveTurn's pending_action)
      const list = resolveTargets(params.target || 'target', user, context);
      return is(op, list.some((c: any) => !!c?.pending_action && c.current_hp > 0));
    }

    case 'check_pending_move': {
      // PS queue.willMove(target) + action.move: the Pokémon still has a move queued this turn (resolveTurn's
      // pending_move); category Attacking = not a status move (Me First counts: Sucker Punch, Thunderclap);
      // min_priority = its priority must be above this (Upper Hand: 0.1)
      const list = resolveTargets(params.target || 'target', user, context);
      return is(op, list.some((c: any) => {
        if (!c?.pending_action || !c.pending_move || c.current_hp <= 0) return false;
        const mv = withShowdownData({ name: c.pending_move, ...(c.moves_details?.[c.pending_move] || {}) });
        if (params.category === 'Attacking' && String(mv.category || '').toLowerCase() === 'status' && toPsId(mv.name) !== 'mefirst') return false;
        const min = optionalNumber(params.min_priority);
        return min === undefined || getModifiedMovePriority(c, mv, engineState(context)) > min;
      }));
    }

    case 'check_nfe': {
      const list = resolveTargets(params.target || 'self', user, context);
      return list.length > 0 && is(op, list.some(isNfe));
    }

    case 'check_species_tag': {
      const list = resolveTargets(params.target || 'self', user, context);
      return list.length > 0 && is(op, list.some(c => hasSpeciesTag(c, String(params.tag || ''))));
    }

    case 'check_room': {
      // session.field_effects.room (PS pseudoWeather trickroom / magicroom / wonderroom); Room Service
      return is(op, norm(context.session?.field_effects?.room || context.battleEngine?.room) === norm(params.value));
    }

    case 'check_turn_move': {
      // The moves used before this one this turn (session.field_effects.moves_this_turn, up to the user's
      // turn_move_index): PS battle.lastSuccessfulMoveThisTurn (fusionbolt / fusionflare onBasePower) or any earlier use
      // (round: sourceEffect 'round' once an earlier Round called it forward)
      const list: any[] = context.session?.field_effects?.moves_this_turn || [];
      const before = list.slice(0, context.attacker?.turn_move_index ?? list.length);
      const wanted = String(params.move || '').split(',').map(m => toPsId(m.trim())).filter(Boolean);
      const found = norm(params.which) === 'any earlier'
        ? before.some(e => wanted.includes(e.move))
        : wanted.includes([...before].reverse().find(e => e.success)?.move);
      return is(op, found);
    }

    case 'check_is_last': {
      // No other active Pokémon still has to move this turn (PS analytic: queue.willMove for every other active)
      const others = resolveTargets('all_others', user, context);
      return is(op, !others.some((c: any) => !!c?.pending_action && c.current_hp > 0));
    }

    case 'check_type_effectiveness': {
      const mult = context.typeMultiplier ?? context.actionDetails?.typeMultiplier ?? 1.0;
      if (op === 'Super Effective') return mult > 1.0;
      if (op === 'Not Very Effective') return mult < 1.0 && mult > 0;
      if (op === 'Immune') return mult === 0;
      return mult === 1.0;
    }

    case 'check_is_attacker':
      return is(op, context.attacker ? user.id === context.attacker.id : false);

    case 'check_is_target':
    case 'check_is_defender':
      return is(op, eventTarget ? user.id === eventTarget.id : false);

    case 'check_critical':
      return is(op, context.actionDetails?.isCritical === true || context.isCritical === true);

    case 'check_move_target': {
      // The move's range (its target field, PokéAPI names, else PS move.target): Spread = every foe / everyone around
      // (PS allAdjacent, allAdjacentFoes: Wide Guard), Self, Field (a side or the whole field), Single = anything else
      const move = moveOf(context) || {};
      const t = String(move.target || getPsMove(move)?.target || '');
      const kind = ['all-opponents', 'all-other-pokemon', 'allAdjacent', 'allAdjacentFoes'].includes(t) ? 'spread'
        : ['user', 'self'].includes(t) ? 'self'
        : ['users-field', 'opponents-field', 'entire-field', 'all', 'allySide', 'foeSide'].includes(t) ? 'field' : 'single';
      return is(op, String(params.value || 'single').split(',').some(v => norm(v) === kind));
    }

    case 'check_active_count': {
      // PS this.activePerHalf (Reflect / Light Screen / Aurora Veil: 2732/4096 in doubles): the Pokémon in battle on
      // that side, fainted ones included
      const resolved = subject();
      if (!resolved) return false;
      return compare(op, combatantsOf(context).filter((c: any) => c.side === resolved.side).length, Number(params.value ?? 2));
    }

    case 'check_chance': {
      const chance = params.chance !== undefined ? evaluateFormula(String(params.chance), user, eventTarget, context, true) : 100;
      const overrideKey = params.override_key;

      let resultVal = false;
      const cacheKey = overrideKey ? `chance_result_${overrideKey}` : null;
      if (cacheKey && context.actionDetails && context.actionDetails[cacheKey] !== undefined) {
        resultVal = context.actionDetails[cacheKey];
      } else {
        const key = overrideKey
          ? `${overrideKey}_${user.id}`
          : `chance_${context.eventId || 'event'}_${slug(params.label || 'effect')}_${user.id}`;
        const what = params.label || (overrideKey ? CHANCE_LABELS[overrideKey] : '') || `chance effect (${(context.eventId || 'event').replace(/_/g, ' ')})`;
        resultVal = rollFor(key, `${nameOf(user)}: ${what}?`, { chance }, context.dmOverrides);
        if (cacheKey && context.actionDetails) {
          context.actionDetails[cacheKey] = resultVal;
        }
      }
      return op === 'Invert' ? !resultVal : resultVal;
    }

    default:
      // Unknown ids are a data error; failing closed keeps a typo from making an effect always apply
      return false;
  }
}

/** Conditions in the same `group` are ANDed; groups are ORed. No conditions passes. */
export function evaluateAllConditions(conditions: any[] | undefined, user: CombatantState, context: EvaluationContext): boolean {
  if (!conditions || conditions.length === 0) return true;
  const groups: Record<number, any[]> = {};
  for (const cond of conditions) (groups[cond.group || 0] ||= []).push(cond);
  return Object.values(groups).some(group => group.every(cond => evaluateCondition(cond, user, context)));
}

/** Multiplier from t's own on_damage_calculation rules for indirect damage (0 = blocked, e.g. Magic Guard). */
/** PS magicguard onDamage: the Pokémon takes no damage except a move's direct hit (contact recoil, Mind Blown...). */
export function blocksIndirectDamage(t: any, state: { session?: any; battleEngine?: any }): boolean {
  return checkDynamicProperty(t, state.session, 'magic_guard') ||
    indirectDamageMultiplier(t, 1, t, { session: state.session, battleEngine: state.battleEngine } as EvaluationContext) === 0;
}

function indirectDamageMultiplier(t: CombatantState, amount: number, user: CombatantState, context: EvaluationContext): number {
  let mult = 1.0;
  for (const rule of getAbilityTriggers(t)) {
    if (rule.event?.id !== 'on_damage_calculation') continue;
    const calcContext: EvaluationContext = {
      ...context,
      attacker: context.attacker || user,
      target: t,
      defender: t,
      calculated_damage: amount,
      damageType: 'indirect',
      eventId: 'on_damage_calculation'
    };
    if (!evaluateAllConditions(rule.conditions, t, calcContext)) continue;
    for (const act of rule.actions || []) {
      if (act.id !== 'multiply_damage') continue;
      const m = evaluateFormula(String(act.parameters?.multiplier), t, t, calcContext, true);
      if (!isNaN(m)) mult *= m;
    }
  }
  return mult;
}

/** Applies t's modify_status_damage effects (Heatproof halving burn) to an amount of `kind` damage. */
function statusDamageModifier(t: CombatantState, kind: string, amount: number, context: EvaluationContext, matches = (s: string) => s === kind) {
  let source = '';
  for (const act of getPassiveActionParameters(t, context.session, 'modify_status_damage')) {
    const status = norm(act.parameters?.status_name);
    const m = parseFloat(act.parameters?.multiplier);
    if (status && matches(status) && !isNaN(m)) {
      amount = Math.floor(amount * m);
      source = act.sourceName;
    }
  }
  return { amount, source };
}

/** Names for the built-in status rolls (StatusMechanics override keys). */
const CHANCE_LABELS: Record<string, string> = {
  harvest: 'its Harvest restores its berry',
  healer: 'its Healer cures an ally',
  willThaw: 'thaws out',
  shedSkin: 'Shed Skin cures its status',
  isImmobilizedByLove: 'is immobilized by love',
  isFullyParalyzed: 'is fully paralyzed',
  willHurtSelfInConfusion: 'hurts itself in confusion'
};

/**
 * Whether a chance effect applies; the DM rolls it (see rollFor). Secondary effects are suppressed by the
 * user's suppress_secondary_effects (Sheer Force), blocked by the target's Shield Dust, and their chance
 * scaled by secondary_chance_multiplier (Serene Grace). `what` names the effect in the roll prompt.
 */
function chanceApplies(params: Record<string, any>, chance: number, user: CombatantState, t: CombatantState, context: EvaluationContext, result: RuleExecutionResult, what: string, key?: string): boolean {
  if (params.is_secondary !== true) {
    return rollFor(key || `chance_${context.eventId || 'event'}_${slug(what)}_${user.id}_on_${t.id}`, `${nameOf(user)}: ${what}?`, { chance }, context.dmOverrides);
  }
  const state = engineState(context);
  if (checkDynamicProperty(user, state, 'suppress_secondary_effects')) return false;
  // Shield Dust is breakable; Covert Cloak (an item) is not (PS shielddust flags.breakable; isAbilityBypassedFor)
  if (checkDynamicProperty(t, { ...state, attacker: user }, 'shield_dust_effect')) {
    const source = getPassiveActionParameters(t, state, 'shield_dust_effect')[0]?.sourceName || 'Shield Dust';
    result.badges.push(`🛡️ ${nameOf(t)}'s ${source} blocked the secondary effect!`);
    return false;
  }
  let finalChance = chance;
  // (and the Water Pledge rainbow on the user's side: PS waterpledge.condition.onModifyMove)
  for (const act of getHolderPassives(user, state, 'secondary_chance_multiplier')) {
    const m = parseFloat(act.parameters?.multiplier);
    finalChance *= isNaN(m) ? 2 : m;
  }
  if (key) return rollFor(key, `${nameOf(user)}'s ${abilityLabel(user)}: ${what}?`, { chance: finalChance }, context.dmOverrides);
  const moveName = context.move?.name || context.actionDetails?.moveName || '';
  // One roll per secondary and per hit (secondaryRollKey); the target is the move's target, also for a `self` part
  const rollTarget = eventTargetOf(context) || t;
  const effectKey = secondaryRollKey(user.id, moveName, rollTarget.id, Number(params.secondary_index) || 0, Number(context.actionDetails?.hitIndex) || 0);
  return rollFor(effectKey, `${nameOf(user)}'s ${moveName.replace(/-/g, ' ')}: ${what}?`, { chance: finalChance }, context.dmOverrides);
}

const FIELD_LOGS: Record<string, (name: string, value: string) => string> = {
  weather: (name, value) => `🌧️ ${name} summoned ${value}!`,
  terrain: (name, value) => `🌿 ${name} created ${value} Terrain!`,
  room: (name, value) => `🌀 ${name} twisted the dimensions: ${value}!`
};

/**
 * Sets the weather, terrain or room on `field` (session.field_effects) for `setter`, the way PS sim/field.ts setWeather /
 * setTerrain / addPseudoWeather do, and returns the log, or null if it fails:
 * - the same weather or terrain already up fails (setWeather: `if (this.weather === status.id) return false`);
 * - a strong weather (`strong`: Primordial Sea, Desolate Land, Delta Stream) only gives way to another strong one
 *   (PS desolateland onAnySetWeather), has no duration and lasts while a Pokémon with it is on the field (onEnd);
 * - a room that is already up ends instead (PS trickroom onFieldRestart: removePseudoWeather).
 * Turns: the action's `duration` (PS conditions: 5), or the setter's extend_field_duration item (Damp Rock, Heat Rock,
 * Smooth Rock, Icy Rock, Terrain Extender: 8, PS durationCallback `source.hasItem(...)`); 0 = until it's replaced.
 * The counters (weather_turns, terrain_turns, room_turns) tick down at the end of the turn (TurnResolver).
 */
function setFieldEffect(kind: 'weather' | 'terrain' | 'room', value: string, setter: any, params: Record<string, any>, field: Record<string, any>, state?: any): string | null {
  const name = nameOf(setter);
  const none = (v: unknown) => ['', 'none', 'clear'].includes(norm(v));
  const current = field[kind];
  if (kind === 'room' && !none(current) && norm(current) === norm(value)) {
    field.room = 'None';
    field.room_turns = null;
    field.trickRoom = false;
    return `🌀 ${name} returned the twisted dimensions to normal!`;
  }
  // PS field.clearWeather (Teraform Zero): ends any weather, strong ones too
  if (kind === 'weather' && none(value) && (params.clear === true || norm(params.clear) === 'true')) {
    if (none(current)) return null;
    Object.assign(field, { weather: 'Clear', weather_strong: null, weather_source: null, weather_turns: null });
    return `🌤️ ${name} cleared the ${current}!`;
  }
  if (kind === 'weather') {
    const strong = params.strong === true || norm(params.strong) === 'true';
    if (field.weather_strong && !none(current) && !strong) return null;
    if (!none(current) && weatherMatches(current, value) && !!field.weather_strong === strong) return null;
    field.weather_strong = strong || null;
    field.weather_source = strong ? setter?.id ?? null : null;
  } else if (!none(current) && norm(current).replace(/ terrain$/, '') === norm(value).replace(/ terrain$/, '')) {
    return null;
  }
  field[kind] = value;
  if (kind === 'room') field.trickRoom = norm(value) === 'trick room';
  let turns = params.duration !== undefined && params.duration !== '' ? Number(params.duration) : 5;
  for (const ext of getPassiveActionParameters(setter, state, 'extend_field_duration')) {
    const p = ext.parameters || {};
    const names = String(p.name || 'all').split(',').map(norm);
    const fits = norm(p.field || 'weather') === kind &&
      names.some(n => n === 'all' || (kind === 'weather' ? weatherMatches(value, n) : n.replace(/ terrain$/, '') === norm(value).replace(/ terrain$/, '')));
    if (fits) turns = Number(p.turns) || 8;
  }
  field[`${kind}_turns`] = none(value) || field.weather_strong && kind === 'weather' || !(turns > 0) ? null : turns;
  return none(value) ? null : FIELD_LOGS[kind](name, value);
}

const fillLog = (text: string, values: Record<string, string>) =>
  Object.entries(values).reduce((s, [k, v]) => s.split(k).join(v), text);

/** A Pokémon's ability fields, to hand to another (Mummy, Skill Swap...). */
const abilityOf = (c: any) => ({ ability_id: c.ability_id, ability: c.ability ?? null, custom_ability: c.custom_ability ?? null });

/** Gives `c` an ability until it switches out (revertCombatantState restores original_ability_id / _objects). */
function giveAbility(c: any, a: { ability_id: string; ability: any; custom_ability: any }) {
  if (c.original_ability_id === undefined) {
    c.original_ability_id = c.ability_id || 'none';
    c.original_ability_objects = { ability: c.ability ?? null, custom_ability: c.custom_ability ?? null };
  }
  Object.assign(c, a);
}

/**
 * `eater` eats `item` now (PS pokemon.eatItem(true) / Fling / Teatime): the Berry's own rules run for it without
 * their HP threshold, and without using up the eater's own item; PS ateBerry is set.
 */
function eatBerry(item: string, eater: any, context: EvaluationContext, result: RuleExecutionResult) {
  eater.ate_berry = true;
  const rules = getItemTriggers({ held_item_id: item }).filter((r: any) => ['on_hp_drops_below', 'on_update'].includes(r.event?.id))
    .map((r: any) => ({ ...r, conditions: (r.conditions || []).filter((c: any) => c.id !== 'check_hp_percent'), actions: (r.actions || []).filter((a: any) => a.id !== 'consume_held_item') }));
  for (const r of rules) {
    const res = evaluateRuleBlock(r, eater, { ...context, attacker: eater, target: eater, defender: eater });
    result.healingApplied.push(...res.healingApplied);
    result.statusApplications.push(...res.statusApplications);
    result.statModifications.push(...res.statModifications);
    result.badges.push(...res.badges);
  }
}

/**
 * PS sim/pokemon.ts transformInto: the user copies the target's stats (not HP), types, ability, weight, stat stages, the crit
 * volatiles and its moves at 5 PP (all undone on switch-out). Fails on a fainted target, one behind a Substitute, or
 * when either one has already transformed.
 */
function transformInto(user: any, target: any): boolean {
  const hasSub = (c: any) => c.substitute_hp > 0 || (c.status_conditions || []).some((s: any) => statusId(s.type) === 'substitute');
  if (!target || target.current_hp <= 0 || hasSub(target) || target.transformed || user.transformed) return false;
  user.original_moves_details = { ...user.moves_details };
  user.original_stats = { ...user.base_stats };
  if (user.original_types === undefined) user.original_types = [...(user.types || [])];
  user.original_sprite = user.sprite_url;
  user.original_ability_id = user.ability_id || 'none';
  user.base_stats = { ...target.base_stats, hp: user.base_stats?.hp };
  user.moves_details = Object.fromEntries(Object.entries(target.moves_details || {}).map(([k, m]: [string, any]) => [k, { ...m, pp: 5 }]));
  user.types = [...(target.types || [])];
  // PS transformInto: this.weighthg = pokemon.weighthg
  if (target.weight !== undefined) { user.original_weight = user.weight ?? null; user.weight = target.weight; }
  user.sprite_url = target.sprite_url;
  user.ability_id = target.ability_id;
  user.stat_stages = { ...(target.stat_stages || {}) };
  user.transformed = true;
  copyCritVolatiles(user, target);
  return true;
}

/**
 * After a Pokémon's item is used up (PS sim/pokemon.ts useItem / eatItem, Fling, Natural Gift, Air Balloon): lastItem
 * (Recycle, Harvest, Pickup), usedItemThisTurn (Pickup), then runEvent('AfterUseItem'): an ally with give_item_to_ally
 * (Symbiosis, PS symbiosis.onAllyAfterUseItem) passes its own item over, not one locked to it. Returns the log lines.
 */
export function itemUsedUp(t: any, item: string | null | undefined, combatants: any[], state: any): string[] {
  if (item) t.last_item = item;
  t.used_item_this_turn = true; // cleared at the end of the turn
  const giver = combatants.find((c: any) => c.id !== t.id && c.side === t.side && c.current_hp > 0 &&
    c.held_item_id && !c.held_item_consumed && !itemLockedTo(c, c.held_item_id) && checkDynamicProperty(c, state, 'give_item_to_ally'));
  if (!giver || t.current_hp <= 0) return [];
  Object.assign(t, { held_item_id: giver.held_item_id, held_item: giver.held_item ?? null, held_item_consumed: false });
  Object.assign(giver, { held_item_id: null, held_item: null, item_lost: true });
  return [`🤝 ${nameOf(giver)} shared its ${formatAbilityName(String(t.held_item_id))} with ${nameOf(t)}!`];
}

/** A stacking status's per-layer boosts (StatusDurations layer_boosts, or a homebrew entry's own). */
function layerBoostsOf(type: string, entryOrParams?: any): Record<string, number> {
  const own = entryOrParams?.layer_boosts;
  const raw = own ? (typeof own === 'string' ? (() => { try { return JSON.parse(own); } catch { return {}; } })() : own)
    : statusDuration(type)?.layer_boosts;
  return Object.fromEntries(Object.entries(raw || {}).map(([k, v]) => [k, Number(v) || 0]).filter(([, v]) => v));
}

/** The crit volatiles go with copied stat changes (PS transformInto, psychup.onHit, costar.onStart): the user drops its own
 *  Focus Energy / Dragon Cheer / Laser Focus and takes the source's. */
function copyCritVolatiles(user: any, from: any) {
  const crit = (s: any) => statusRules(s?.type).some(r => r.event?.id === 'passive' && r.actions?.some(a => a.id === 'copied_with_boosts'));
  user.status_conditions = [...(user.status_conditions || []).filter((s: any) => !crit(s)),
    ...(from.status_conditions || []).filter(crit).map((s: any) => ({ ...s }))];
}

/**
 * Parses and executes a rule block. `user` owns the rule. Most effects come back as intents in the result
 * (applied by applyRuleResult); a few (form flags, items, copied abilities, cures) change the combatants directly.
 */
export function evaluateRuleBlock(rule: Rule, user: CombatantState, context: EvaluationContext): RuleExecutionResult {
  const result: RuleExecutionResult = {
    badges: [],
    damageDealt: [],
    healingApplied: [],
    statModifications: [],
    statusApplications: []
  };

  if (!evaluateAllConditions(rule.conditions, user, context)) return result;

  for (const action of rule.actions || []) {
    const params = berryScaledParams(action.parameters || {}, user, engineState(context));
    // No target given: the event's target when there is one, otherwise the rule's owner.
    const targets = resolveTargets(params.target || (context.target || context.defender ? 'target' : 'self'), user, context);
    const userName = nameOf(user);

    switch (action.id) {
      case 'block_move': {
        const attackerName = nameOf(context.attacker);
        result.badges.push(fillLog(params.log_text || "[attacker]'s [move] was blocked by [name]'s [ability]!", {
          '[attacker]': attackerName,
          '[move]': (context.move?.name || context.move?.id || 'Move').replace(/-/g, ' '),
          '[name]': userName,
          '[ability]': abilityLabel(user)
        }));
        result.blockMove = true;
        break;
      }

      case 'skip_turn':
        result.skipTurn = true;
        break;

      case 'heal_percent': {
        let percent = parseFloat(params.percent ?? params.amount ?? '33');
        if (percent > 0 && percent <= 1.0) percent = percent * 100;
        for (const t of targets) {
          const amount = Math.floor((t.max_hp * percent) / 100);
          result.healingApplied.push({ targetId: t.id, amount });
          result.badges.push(fillLog(params.log_text || `💚 ${nameOf(t)} restored ${amount} HP!`, {
            '[name]': nameOf(t), '[amount]': String(amount), '[ability]': abilityLabel(user)
          }));
        }
        break;
      }

      case 'deal_damage': {
        const requiredStatus = norm(params.only_if_status);
        const kind = norm(params.damage_type || params.type);
        const isIndirect = !['physical', 'special', 'direct'].includes(kind);
        for (const t of targets) {
          // Comatose counts as asleep (PS baddreams.onResidual: `target.status === 'slp' || target.hasAbility('comatose')`)
          if (requiredStatus && !hasStatus(t, requiredStatus) &&
            !(statusMatches(requiredStatus, 'slp') && checkDynamicProperty(t, engineState(context), 'comatose_status_treatment'))) continue;
          // PS rockhead.onDamage: no recoil (effect.id 'recoil'; Struggle's recoil is its own effect)
          if (params.source === 'recoil' && checkDynamicProperty(t, engineState(context), 'recoil_immunity')) continue;
          let raw = hpAmount(params.damage_type, params.amount || '0', user, t, context);
          // PS sim/battle.ts spreadDamage: a fraction of max HP is at least 1 (`clampIntRange(damage, 1)`)
          if (raw === 0 && (t.max_hp || 0) > 0 && /^\d+\s*\/\s*[1-9]\d*$/.test(String(params.amount || '').trim())) raw = 1;
          // Scaled by a type's effectiveness on t (PS stealthrock: maxhp * 2 ** typeMod / 8, at least 1)
          if (params.type_effectiveness) {
            const typeMult = getTypeMultiplier(norm(params.type_effectiveness), t.types || [], context.session?.customTypes || context.session?.custom_types || {});
            const frac = String(params.amount || '').trim().match(/^(\d+)\s*\/\s*(\d+)$/);
            raw = frac ? Math.floor((t.max_hp || 0) * Number(frac[1]) * typeMult / Number(frac[2])) : Math.floor(raw * typeMult);
            if (typeMult === 0) continue;
            raw = Math.max(1, raw);
          }
          // 'direct' damage (PS directDamage: Curse, Belly Drum-style costs) skips the indirect-damage reducers (Magic Guard)
          const mult = isIndirect ? indirectDamageMultiplier(t, raw, user, context) : 1;
          if (mult === 0 || (isIndirect && checkDynamicProperty(t, context.session, 'magic_guard'))) {
            result.badges.push(resolveCustomAbilityLog(t, 'magic_guard_block', "[name]'s [ability] protected it from indirect damage!", {
              '[name]': nameOf(t), '[ability]': abilityLabel(t)
            }));
            continue;
          }
          const modified = statusDamageModifier(t, kind, raw, context);
          const amount = Math.floor(modified.amount * mult);
          result.damageDealt.push({ targetId: t.id, amount, isFlat: params.damage_type === 'Flat HP' || params.damage_type === 'Percent Max HP' });
          const abName = user.ability_id ? abilityLabel(user) : '';
          if (params.log_text) {
            result.badges.push(fillLog(params.log_text, { '[name]': nameOf(t), '[amount]': String(amount), '[ability]': abName || 'Ability' }));
          } else if (modified.source) {
            result.badges.push(`💥 ${nameOf(t)} took ${amount} damage from its ${kind}! (${modified.source})`);
          } else if (userName && abName) {
            result.badges.push(`💥 ${nameOf(t)} took ${amount} damage from ${userName}'s ${abName}!`);
          } else {
            result.badges.push(`💥 ${nameOf(t)} took ${amount} damage from the effect!`);
          }
        }
        break;
      }

      case 'restore_hp': {
        const formula = params.amount || '0';
        const isDmgPercent = params.heal_type === 'Percent of Damage Dealt' || params.heal_type === 'Percent Damage Dealt';
        for (const t of targets) {
          let heal: number;
          if (isDmgPercent) {
            // PS sim/battle.ts spreadDamage drain: round(damage * drain); `rounding: Floor` for heal(x) callers (Shell Bell)
            const dealt = context.damage_dealt ?? context.actionDetails?.damageDealt ?? context.actionDetails?.damageTaken ?? 0;
            const parsedPct = parseFloat(formula);
            const pct = !isNaN(parsedPct) ? parsedPct : evaluateFormula(formula, user, t, context);
            heal = (params.rounding === 'Floor' ? Math.floor : Math.round)((dealt * pct) / 100);
            // Big Root: PS bigroot onTryHeal chainModify([5324, 4096]), for drain heals (a move's per-hit drain), not Shell Bell
            const boosts = context.eventId === 'on_attack_hit' ? getPassiveActionParameters(t, null, 'draining_boost') : [];
            if (boosts.length > 0) {
              const m = parseFloat(boosts[0].parameters?.multiplier);
              heal = psModify(heal, isNaN(m) ? BIG_ROOT_MULTIPLIER : m);
            }
          } else {
            // PS sim/battle-actions.ts moveHit: a move's heal is Math.round(baseMaxhp * heal[0] / heal[1]) (gen 5+); other
            // heals go through battle.heal(), which truncates
            heal = params.rounding === 'Round' && params.heal_type === 'Percent Max HP'
              ? Math.round(((t.max_hp || 0) * evaluateFormula(formula, user, t, context, true)) / 100)
              : hpAmount(params.heal_type, formula, user, t, context);
            // drain_heal: a heal Big Root boosts (PS bigroot.onTryHeal: drain, leechseed, ingrain, aquaring, strengthsap)
            const boost = isTrue(params.drain_heal) ? getPassiveActionParameters(t, null, 'draining_boost')[0] : null;
            if (boost && heal > 0) heal = psModify(heal, parseFloat(boost.parameters?.multiplier) || BIG_ROOT_MULTIPLIER);
          }
          // PS liquidooze.onSourceTryHeal (drain, strengthsap; leechseed in leech_hp): a heal drawn from the holder by a
          // move hurts the drainer by that much instead
          const drained = context.eventId === 'on_attack_hit' && (isDmgPercent || isTrue(params.drain_heal)) ? (context.target || context.defender) : null;
          if (drained && drained.id !== t.id && checkDynamicProperty(drained, engineState(context), 'liquid_ooze')) {
            if (heal > 0 && !blocksIndirectDamage(t, engineState(context))) {
              result.damageDealt.push({ targetId: t.id, amount: heal, isFlat: true });
              result.badges.push(`🫧 ${nameOf(t)} sucked up the liquid ooze! (-${heal} HP)`);
            }
            continue;
          }
          result.healingApplied.push({ targetId: t.id, amount: heal });
          result.badges.push(params.log_text ? fillLog(params.log_text, { '[name]': nameOf(t), '[amount]': String(heal), '[ability]': abilityLabel(user) }) : `💚 ${nameOf(t)} restored ${heal} HP!`);
        }
        break;
      }

      case 'modify_stat': {
        const stat = normalizeStatKey(params.stat || 'Attack');
        for (const t of targets) {
          const stages = evaluateFormula(String(params.stages || '0'), user, t, context);
          const chance = evaluateFormula(params.chance !== undefined ? String(params.chance) : '100', user, t, context, true);
          const what = `${stat.replace(/-/g, ' ')} ${stages >= 0 ? '+' : ''}${stages} on ${nameOf(t)}`;
          if (chanceApplies(params, chance, user, t, context, result, what)) {
            // Who caused it (PS boost source): the rule's owner, or the foe side for an entry hazard (PS stickyweb.onSwitchIn)
            result.statModifications.push({ targetId: t.id, stat, stages, source: params.source, sourceId: user.id, foeCaused: !!context.isHazard, logText: params.log_text });
          }
        }
        break;
      }

      case 'apply_status': {
        // status_choices: one of several, the table picks (PS triattack / direclaw secondary.onHit: this.random(3))
        const choices = String(params.status_choices || '').split(',').map((s: string) => s.trim()).filter(Boolean);
        const status = params.status_name || choices.join(' / ');
        if (!status) break;
        const fromMove = moveOf(context);
        for (const t of targets) {
          // PS soundproof.onTryHit: a sound move's effects don't reach the holder (Perish Song hits the whole field)
          if (fromMove && t.id !== user.id && moveHasFlag(fromMove, 'sound') && checkDynamicProperty(t, { ...engineState(context), attacker: user }, 'soundproof_immunity')) continue;
          const chance = evaluateFormula(params.chance !== undefined ? String(params.chance) : '100', user, t, context, true);
          let overrideKey: string | undefined;
          const userAbility = user.ability_id || user.custom_ability?.name || user.ability?.name || '';
          // Contact abilities (Static) and other non-move effects are keyed by ability; a move's secondary effect by move
          if (userAbility) {
            // An ability's own on-hit status (Static on the attacker; Poison Touch / Toxic Chain on the target) gets an
            // ability key, so it never shares a roll with the move's secondary
            if (context.eventId === 'on_attack_hit' && (params.target === 'attacker' || (context.ownedRule && params.is_secondary === true))) {
              overrideKey = getAbilityStatusOverrideKey(userAbility, status, user.id, t.id);
            } else if (params.is_secondary !== true) {
              const cleanAb = toPsId(userAbility);
              const cleanStatus = toPsId(status);
              overrideKey = `willTriggerAbilityStatus_${cleanAb}_${cleanStatus}_${user.id}`;
            }
          }
          if (chanceApplies(params, chance, user, t, context, result, `${status} on ${nameOf(t)}`, overrideKey)) {
            // source_is_target: the event's target caused it (PS jawlock: the user is trapped by the target)
            const by = params.source_is_target === true || norm(params.source_is_target) === 'true' ? (context.target || context.defender || user) : user;
            const picked = choices.length > 1
              ? String(rollFor(`statusPick_${user.id}_on_${t.id}`, `Which status does ${userName}'s move inflict on ${nameOf(t)}?`, { choices: choices.map(s => ({ value: s, label: s })) }, context.dmOverrides))
              : choices[0] || status;
            // moveCaused: the move's own rule, not an ability / item reacting to it (PS effect.effectType === 'Move')
            result.statusApplications.push({ targetId: t.id, status: picked, sourceId: by.id, params, moveCaused: !!fromMove && !context.ownedRule });
          }
        }
        break;
      }

      case 'set_weather':
      case 'set_terrain':
      case 'set_room': {
        const kind = action.id === 'set_weather' ? 'weather' : action.id === 'set_terrain' ? 'terrain' : 'room';
        const chance = evaluateFormula(params.chance !== undefined ? String(params.chance) : '100', user, undefined, context, true);
        const value = kind === 'weather' ? (params.weather_name || 'Clear') : kind === 'terrain' ? (params.terrain_name || 'None') : (params.room_name || 'None');
        if (!rollFor(`${action.id}_${slug(value)}_${user.id}`, `${userName}: sets ${value}${kind === 'terrain' ? ' Terrain' : ''}?`, { chance }, context.dmOverrides)) break;
        if (context.session) context.session.field_effects = context.session.field_effects || {};
        const field = context.session?.field_effects || {};
        const log = setFieldEffect(kind, value, user, params, field, engineState(context));
        if (!log) break;
        if (context.battleEngine) context.battleEngine[kind] = field[kind];
        result.badges.push(log);
        break;
      }

      case 'consume_held_item':
        for (const t of targets) {
          const prevItem = t.held_item_id;
          t.held_item_id = null;
          t.held_item_consumed = true;
          t.item_lost = true; // Unburden (PS unburden.onAfterUseItem)
          if (/berry$/i.test(String(prevItem || ''))) t.ate_berry = true; // PS pokemon.ateBerry (Belch), for the battle
          result.badges.push(`🍓 ${nameOf(t)} consumed their held ${prevItem ? prevItem.replace(/-/g, ' ') : 'item'}!`);
          result.badges.push(...itemUsedUp(t, prevItem, combatantsOf(context), engineState(context)));
        }
        break;

      case 'cure_status': {
        // 'major' = the one major status (PS cureStatus: Lum Berry, Natural Cure); 'any' = everything
        const statusToCure = norm(params.status_name) || 'any';
        // PS healbell.onHit: an ally (not the user) with Soundproof / Good as Gold keeps its status
        const exceptAbilities = String(params.except_abilities || '').split(',').map(slug).filter(Boolean);
        for (const t of targets) {
          if (!t.status_conditions) continue;
          if (t.id !== user.id && exceptAbilities.includes(slug(t.ability_id))) continue;
          const before = t.status_conditions.length;
          const kept = statusToCure === 'any' || statusToCure === 'all'
            ? []
            : t.status_conditions.filter((sc: any) => statusToCure === 'major' ? !isMajorStatus(sc.type) : !statusMatches(sc.type, statusToCure));
          // PS stockpile.condition.onEnd: boost back by the layers that changed each stat (an older entry without the
          // count: one stage per layer)
          for (const gone of t.status_conditions.filter((sc: any) => !kept.includes(sc)) as any[]) {
            const perLayer = layerBoostsOf(gone.type, gone);
            for (const stat of Object.keys(perLayer)) {
              const back = gone.boosted ? Number(gone.boosted[stat]) || 0 : (Number(gone.layers) || 1) * perLayer[stat];
              if (back) result.statModifications.push({ targetId: t.id, stat, stages: -back, sourceId: t.id });
            }
          }
          const curedTypes = t.status_conditions.filter((sc: any) => !kept.includes(sc)).map((sc: any) => sc.type);
          t.status_conditions = kept;
          if (t.status_conditions.length < before) {
            // A Substitute lives in substitute_hp too (PS removeVolatile('substitute'): Tidy Up)
            if (t.substitute_hp && !t.status_conditions.some((sc: any) => statusId(sc.type) === 'substitute')) delete t.substitute_hp;
            result.badges.push(fillLog(params.log_text || `✨ ${nameOf(t)} was cured of their status!`, {
              '[name]': nameOf(t), '[ability]': abilityLabel(user), '[user]': nameOf(user), '[status]': curedTypes.join(', ')
            }));
          }
        }
        break;
      }

      case 'restore_lowered_stats':
        for (const t of targets) {
          const stages = t.stat_stages || {};
          let restoredAny = false;
          for (const k of STAT_STAGE_KEYS) {
            if (getStatStageValue(stages, k) < 0) {
              setStatStageValue(stages, k, 0);
              restoredAny = true;
            }
          }
          if (!restoredAny) continue;
          t.stat_stages = stages;
          const source = t.held_item_id && !t.held_item_consumed
            ? (t.held_item?.name || formatAbilityName(t.held_item_id))
            : t.ability_id ? (t.ability?.name || t.custom_ability?.name || formatAbilityName(t.ability_id)) : 'White Herb';
          result.badges.push(`✨ ${nameOf(t)}'s ${source} restored its lowered stat stages!`);
        }
        break;

      case 'modify_weight': {
        // PS autotomize.onHit: weighthg = max(1, weighthg - 1000) while it stays in (restored on switch-out); a passive
        // modify_weight multiplier (Heavy Metal) is read by getWeight instead
        const amount = Number(params.amount);
        if (!amount) break;
        for (const t of targets) {
          if (t.current_hp <= 0 || !(Number(t.weight) > 0.1)) continue;
          if (t.original_weight === undefined) t.original_weight = t.weight ?? null;
          t.weight = Math.max(0.1, Math.round((Number(t.weight) + amount) * 10) / 10);
          result.badges.push(`🪶 ${nameOf(t)} became ${amount < 0 ? 'nimble' : 'heavier'}!`);
        }
        break;
      }

      case 'change_form': {
        let stats: Record<string, number> | undefined;
        if (params.stats) {
          try {
            stats = typeof params.stats === 'string' ? JSON.parse(params.stats) : params.stats;
          } catch (e) {
            console.error("Failed to parse base stats override:", e);
          }
        }
        const types = params.types
          ? (typeof params.types === 'string' ? params.types.split(',').map((t: string) => t.trim()) : params.types)
          : undefined;
        for (const t of resolveTargets(params.target || 'self', user, context)) {
          if (t.current_hp <= 0) continue;
          result.formChanges = result.formChanges || [];
          result.formChanges.push({
            targetId: t.id,
            speciesId: params.species_id || undefined,
            suffix: params.form_suffix || undefined,
            revert: params.revert === true || norm(params.revert) === 'true',
            hpChange: evaluateFormula(String(params.hp_change || '0'), user, t, context),
            hpCostPercent: Number(params.hp_cost_percent) || 0,
            stats,
            types,
            spriteUrl: params.sprite_url,
            // PS formeChange isPermanent (Tera Shift): the form's ability replaces the current one
            ability: params.ability_id || undefined,
            revertOn: params.revert_on && params.revert_on !== 'Never' ? params.revert_on : undefined,
            toggle: params.toggle === true || norm(params.toggle) === 'true',
            logText: params.log_text
          });
        }
        break;
      }

      case 'set_ability': {
        // PS worryseed / simplebeam (a fixed ability), entrainment (the user's), roleplay (the target's, onto the user),
        // skillswap (trade): sim/pokemon.ts setAbility fails on the same ability or a cantsuppress one (unsuppressable).
        // Undone on switch-out (original_ability_id).
        const from = norm(params.from || 'ability');
        const src = from === 'user' ? user : from === 'target' ? eventTargetOf(context) : null;
        const newAbility = src ? abilityOf(src) : { ability_id: slug(params.ability), ability: null, custom_ability: null };
        for (const t of targets) {
          if (!newAbility.ability_id || newAbility.ability_id === 'none' || t.current_hp <= 0 || slug(t.ability_id) === slug(newAbility.ability_id) ||
              checkDynamicProperty(t, engineState(context), 'unsuppressable')) {
            result.badges.push('❌ But it failed!');
            continue;
          }
          // PS abilityshield.onSetAbility: return null (a swap needs both sides' abilities to change)
          const shielded = [t, ...(isTrue(params.swap) && src ? [src] : [])].find(c => hasAbilityShield(c, engineState(context)));
          if (shielded) {
            result.badges.push(`🛡️ ${nameOf(shielded)}'s Ability Shield blocked the ability change!`);
            continue;
          }
          const old = abilityOf(t);
          giveAbility(t, newAbility);
          if (isTrue(params.swap) && src && src.id !== t.id) giveAbility(src, old);
          result.badges.push(isTrue(params.swap) && src
            ? `🔄 ${nameOf(t)} swapped abilities with ${nameOf(src)}!`
            : `🧬 ${nameOf(t)}'s ability became ${formatAbilityName(newAbility.ability_id)}!`);
        }
        break;
      }

      case 'spread_ability': {
        // PS mummy / lingeringaroma / wanderingspirit onDamagingHit: a contact attacker gets the holder's ability
        // (swap: the two trade); not an unsuppressable ability (cantsuppress) or one it already has, and a swap not
        // a cannot_be_copied one (failskillswap). Undone on switch-out (original_ability_id).
        const attacker = context.attacker;
        if (!attacker || attacker.id === user.id || !attacker.ability_id) break;
        const state = engineState(context);
        const swap = params.mode === 'swap';
        if (attacker.ability_id === user.ability_id || checkDynamicProperty(attacker, state, 'unsuppressable')) break;
        // PS abilityshield.onSetAbility (either side's ability would change)
        if (hasAbilityShield(attacker, state) || (swap && hasAbilityShield(user, state))) break;
        if (swap && checkDynamicProperty(attacker, state, 'cannot_be_copied')) break;
        const mine = abilityOf(user);
        const theirs = abilityOf(attacker);
        giveAbility(attacker, mine);
        if (swap) giveAbility(user, theirs);
        result.badges.push(swap
          ? `🔄 ${userName} swapped abilities with ${nameOf(attacker)}! (${formatAbilityName(theirs.ability_id)})`
          : `🧟 ${nameOf(attacker)}'s ability became ${formatAbilityName(mine.ability_id)}!`);
        break;
      }

      case 'copy_ability': {
        const combatants = combatantsOf(context);
        const selector = params.target_selector || params.target || 'opponent';
        const copyable = (c: any) => c.ability_id && c.ability_id !== 'none' && !checkDynamicProperty(c, engineState(context), 'cannot_be_copied');
        // PS abilityshield.onSetAbility: the holder's own Trace / Receiver can't change its ability either
        if (hasAbilityShield(user, engineState(context))) break;
        let candidates: any[] = [];
        if (selector === 'opponent') {
          candidates = combatants.filter((c: any) => c.side !== user.side && c.current_hp > 0 && copyable(c));
        } else if (selector === 'ally') {
          candidates = combatants.filter((c: any) => c.side === user.side && c.id !== user.id && c.current_hp > 0 && copyable(c));
        } else if (selector === 'fainted_ally') {
          candidates = context.target && context.target.side === user.side && context.target.id !== user.id
            ? [context.target]
            : combatants.filter((c: any) => c.side === user.side && c.id !== user.id && c.current_hp <= 0 && copyable(c));
        } else {
          const resolved = resolveTargets(selector, user, context)[0];
          if (resolved && copyable(resolved)) candidates = [resolved];
        }
        if (candidates.length === 0) break;
        const pick = rollFor(`copyAbility_${user.id}`, `Which ability does ${userName} copy?`, {
          choices: candidates.map((c: any) => ({ value: c.id, label: `${nameOf(c)} (${formatAbilityName(c.ability_id)})` }))
        }, context.dmOverrides);
        const source = candidates.find((c: any) => c.id === pick) || candidates[0];
        user.original_ability_id = user.ability_id || 'none';
        user.ability_id = source.ability_id;
        user.ability = source.ability;
        user.custom_ability = source.custom_ability;
        const verb = selector === 'fainted_ally' ? 'copied fainted' : 'traced';
        result.badges.push(`🧬 ${userName} ${verb} ${nameOf(source)}'s ${formatAbilityName(source.ability_id)} ability!`);
        break;
      }

      case 'damage_on_ko':
        // PS innardsout: this.damage(..., source, target) is ability damage, so the attacker's Magic Guard stops it
        if (context.attacker && !blocksIndirectDamage(context.attacker, engineState(context))) {
          const revenge = context.damage_taken || context.actionDetails?.damageTaken || user.max_hp || 0;
          result.damageDealt.push({ targetId: context.attacker.id, amount: revenge, isFlat: true });
          result.badges.push(`💥 ${userName}'s Innards Out dealt flat ${revenge} damage to ${nameOf(context.attacker)}!`);
        }
        break;

      case 'display_badge':
        for (const t of params.target ? targets : [user]) {
          const badgeText = params.text || '[EFFECT ACTIVATED]';
          let text = fillLog(badgeText, { '[user.name]': userName || 'Pokemon', '[name]': nameOf(t) });
          if (context.target) text = fillLog(text, { '[target.name]': nameOf(context.target), '[target]': nameOf(context.target) });
          if (context.attacker) text = fillLog(text, { '[attacker.name]': nameOf(context.attacker), '[attacker]': nameOf(context.attacker) });
          if (params.amount !== undefined) {
            const raw = hpAmount('', params.amount, user, t, context);
            const modified = statusDamageModifier(t, '', raw, context, s => norm(badgeText).includes(s));
            text = text.replace(/\[amount\]/g, String(modified.amount));
            if (modified.source) text += ` (${modified.source})`;
          }
          result.badges.push(text);
        }
        break;

      case 'download_boost': {
        const opponents = combatantsOf(context).filter((c: any) => c.side !== user.side && c.current_hp > 0);
        if (opponents.length === 0) break;
        let totalDef = 0;
        let totalSpDef = 0;
        for (const opp of opponents) {
          totalDef += getEffectiveStat(opp, 'defense', context.session || context);
          totalSpDef += getEffectiveStat(opp, 'special-defense', context.session || context);
        }
        const stat = totalSpDef <= totalDef ? 'special-attack' : 'attack';
        result.statModifications.push({ targetId: user.id, stat, stages: 1, source: 'download' });
        const abName = abilityLabel(user, 'Download');
        const statLabel = stat === 'special-attack' ? 'Sp. Atk' : 'Attack';
        result.badges.push(params.log_text
          ? fillLog(params.log_text, { '[name]': userName, '[ability]': abName, '[stat]': statLabel })
          : `📈 ${userName}'s ${abName} raised its ${statLabel}!`);
        break;
      }

      case 'frisk_opponents': {
        const abName = abilityLabel(user, 'Frisk');
        for (const opp of combatantsOf(context).filter((c: any) => c.side !== user.side && c.current_hp > 0)) {
          const oppName = nameOf(opp);
          if (opp.held_item_id && !opp.held_item_consumed) {
            const itemName = opp.held_item?.name || formatAbilityName(opp.held_item_id);
            result.badges.push(params.log_text
              ? fillLog(params.log_text, { '[name]': userName, '[ability]': abName, '[target]': oppName, '[item]': itemName })
              : `🔍 ${userName}'s ${abName} frisked ${oppName} and found its ${itemName}!`);
          } else if (params.log_text_empty) {
            result.badges.push(fillLog(params.log_text_empty, { '[name]': userName, '[ability]': abName, '[target]': oppName }));
          }
        }
        break;
      }

      case 'pickpocket_steal': {
        // The other side of the hit: the event's attacker, or its target when the thief is the attacker.
        // discard: the victim just loses it (PS knockoff.onAfterHit takeItem); swap: the two trade (PS trick / switcheroo)
        const victim = context.attacker && context.attacker.id !== user.id ? context.attacker : eventTargetOf(context);
        const has = (c: any) => !!c?.held_item_id && !c.held_item_consumed;
        const discard = String(params.discard) === 'true', swap = String(params.swap) === 'true';
        if (!victim || victim.id === user.id || user.current_hp <= 0) break;
        if (swap ? !has(victim) && !has(user) : !has(victim) || (!discard && user.held_item_id)) break;
        // PS incinerate.onHit (item.isBerry || item.isGem), bugbite / pluck.onHit (item.isBerry): only that kind goes
        const kind = norm(params.item_kind || 'any');
        if (kind !== 'any' && !(isBerryItem(victim.held_item_id) || (kind.includes('gem') && /-gem$/i.test(String(victim.held_item_id))))) break;
        // PS stickyhold.onTakeItem: another Pokémon can't take the holder's item
        if (has(victim) && checkDynamicProperty(victim, engineState(context), 'sticky_hold')) {
          result.badges.push(`🍯 ${nameOf(victim)}'s item is stuck fast!`);
          break;
        }
        // PS onTakeItem: a Mega Stone / Primal Orb / mask can't be taken from (or Tricked onto) its own species, and
        // Ultranecrozium Z never (megastone `!item.megaStone?.[source.baseSpecies.baseSpecies]`; trick checks both)
        if ((has(victim) && itemLockedTo(victim, victim.held_item_id)) ||
            (swap && has(user) && (itemLockedTo(user, user.held_item_id) || itemLockedTo(victim, user.held_item_id))) ||
            (swap && has(victim) && itemLockedTo(user, victim.held_item_id))) {
          result.badges.push(`🔒 ${nameOf(victim)}'s item can't be removed!`);
          break;
        }
        if (discard || swap) {
          const mine = has(user) ? { id: user.held_item_id, item: user.held_item, custom: user.custom_held_item } : null;
          const lostName = victim.held_item?.name || formatAbilityName(String(victim.held_item_id || ''));
          const theirs = has(victim) ? { id: victim.held_item_id, item: victim.held_item, custom: victim.custom_held_item } : null;
          const give = (c: any, it: any) => {
            c.held_item_id = it?.id ?? null; c.held_item = it?.item ?? null; c.custom_held_item = it?.custom ?? null; c.held_item_consumed = false;
            if (!it) c.item_lost = true; // Unburden (PS unburden.onTakeItem)
          };
          give(victim, swap ? mine : null);
          if (swap) give(user, theirs);
          // PS bugbite / pluck.onHit: the user eats the stolen Berry (its Eat effect runs for the user; source.ateBerry)
          if (isTrue(params.eat) && theirs) {
            result.badges.push(`🐛 ${userName} stole and ate ${nameOf(victim)}'s ${lostName}!`);
            eatBerry(String(theirs.id), user, context, result);
            break;
          }
          result.badges.push(swap ? `🔁 ${userName} switched items with ${nameOf(victim)}!` : kind !== 'any' ? `🔥 ${nameOf(victim)}'s ${lostName} was destroyed!` : `👋 ${userName} knocked off ${nameOf(victim)}'s ${lostName}!`);
          break;
        }
        const stolenItemId = victim.held_item_id;
        user.held_item_id = stolenItemId;
        user.held_item = victim.held_item;
        user.custom_held_item = victim.custom_held_item;
        user.held_item_consumed = false;
        victim.held_item_id = null;
        victim.held_item = null;
        victim.custom_held_item = null;
        victim.item_lost = true; // Unburden (PS unburden.onTakeItem)
        const abName = abilityLabel(user, 'Pickpocket');
        const itemName = user.held_item?.name || formatAbilityName(String(stolenItemId));
        result.badges.push(params.log_text
          ? fillLog(params.log_text, { '[name]': userName, '[ability]': abName, '[item]': itemName, '[target]': nameOf(victim) })
          : `🎒 ${userName}'s ${abName} stole the ${itemName} from ${nameOf(victim)}!`);
        break;
      }

      case 'restore_pp': {
        // PS lunardance slot condition: `for (const moveSlot of target.moveSlots) moveSlot.pp = moveSlot.maxpp` (max PP:
        // the move's max_pp, else its PS base PP; PP Ups aren't tracked)
        // `amount` (PS leppaberry.onEat): to one move, the first at 0 PP, else the first below its max
        const amount = optionalNumber(params.amount);
        const maxPP = (name: string, m: any) => Number(m?.max_pp ?? getPsMove({ ...m, name })?.pp ?? NaN);
        for (const t of amount ? targets : []) {
          const slots = Object.entries<any>(t.moves_details || {}).filter(([n, m]) => m && maxPP(n, m) > 0);
          const slot = slots.find(([, m]) => Number(m.pp) === 0) || slots.find(([n, m]) => (m.pp ?? maxPP(n, m)) < maxPP(n, m));
          if (!slot) continue;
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
        break;
      }

      case 'eat_berry': {
        // PS data/moves.ts teatime.onHitField: every target holding a Berry eats it now (eatItem(true): no HP check)
        let ate = false;
        for (const t of targets) {
          const item = t.held_item_consumed ? null : t.held_item_id;
          if (!item || t.current_hp <= 0 || !isBerryItem(item)) continue;
          result.badges.push(`🍵 ${nameOf(t)} ate its ${String(item).replace(/-/g, ' ')}!`);
          eatBerry(item, t, context, result);
          t.held_item_id = null;
          t.held_item_consumed = true;
          t.item_lost = true;
          result.badges.push(...itemUsedUp(t, item, combatantsOf(context), engineState(context)));
          ate = true;
        }
        if (!ate) result.badges.push('❌ But it failed!');
        break;
      }

      case 'restore_item': {
        // PS recycle.onHit: `if (pokemon.item || !pokemon.lastItem) return false`; setItem(lastItem) (lastItem = the item
        // it last used up: pokemon.useItem / eatItem, Fling; not one knocked off or stolen)
        for (const t of targets) {
          const last = t.last_item || (t.held_item_consumed ? t.held_item_id : null);
          if ((t.held_item_id && !t.held_item_consumed) || !last) { result.badges.push('❌ But it failed!'); continue; }
          if (t.held_item && slug(t.held_item.id || t.held_item.name) !== slug(last)) t.held_item = null;
          Object.assign(t, { held_item_id: last, held_item_consumed: false, item_lost: false });
          delete t.last_item;
          result.badges.push(fillLog(params.log_text || '♻️ [name] found one [item]!', {
            '[name]': nameOf(t), '[item]': String(last).replace(/-/g, ' '), '[Item]': formatAbilityName(String(last)), '[ability]': abilityLabel(t)
          }));
        }
        break;
      }

      // PS pickup.onResidual: with no item, take an item another active Pokémon used up this turn (its lastItem; several:
      // this.sample, so the table picks)
      case 'take_used_item': {
        if (user.current_hp <= 0 || (user.held_item_id && !user.held_item_consumed)) break;
        const pool = combatantsOf(context).filter((o: any) => o.id !== user.id && o.current_hp > 0 && o.used_item_this_turn && o.last_item);
        if (pool.length === 0) break;
        const pick = rollFor(`pickup_${user.id}`, `Whose used item does ${userName}'s ${abilityLabel(user)} find?`,
          { choices: pool.map((o: any) => ({ value: o.id, label: `${nameOf(o)} (${formatAbilityName(o.last_item)})` })) }, context.dmOverrides);
        const from = pool.find((o: any) => o.id === pick) || pool[0];
        Object.assign(user, { held_item_id: from.last_item, held_item: null, held_item_consumed: false, item_lost: false });
        delete from.last_item;
        result.badges.push(fillLog(params.log_text || '🎒 [name] found [item]!', { '[name]': userName, '[ability]': abilityLabel(user), '[item]': formatAbilityName(String(user.held_item_id)) }));
        break;
      }

      // PS cudchew.onEatItem: the Berry just eaten (on_eat_berry) is eaten again at the end of the next turn, in this
      // residual slot (TurnResolver); not the second eating itself
      case 'eat_berry_later': {
        const berry = context.actionDetails?.berry;
        if (!berry || context.actionDetails?.saved_berry) break;
        user.saved_berry = {
          item: berry, round: (Number(context.session?.round) || 1) + 1, eat_text: params.eat_text,
          residual_order: params.residual_order, residual_sub: params.residual_sub
        };
        result.badges.push(fillLog(params.log_text || '🫐 [name] saved its [item] for later!', { '[name]': userName, '[ability]': abilityLabel(user), '[item]': formatAbilityName(String(berry)) }));
        break;
      }

      case 'fling_item': {
        // PS data/moves.ts fling: the user throws its item (lost); the target gets its fling status / volatileStatus,
        // or eats it if it is a Berry (its effect runs for the target; foe.ateBerry)
        const item = user.held_item_consumed ? null : user.held_item_id;
        if (!item) break;
        const ps = getPsItem(item);
        for (const t of targets) {
          if (t.id === user.id || t.current_hp <= 0) continue;
          const fling = ps?.fling;
          const status = fling?.status || (fling?.volatileStatus === 'flinch' ? 'Flinched' : null);
          if (status) result.statusApplications.push({ targetId: t.id, status, sourceId: user.id, params: {} });
          if (ps?.isBerry || /berry$/i.test(String(item))) eatBerry(item, t, context, result);
        }
        result.badges.push(`🤾 ${userName} flung its ${String(item).replace(/-/g, ' ')}!`);
        user.held_item_id = null;
        user.held_item_consumed = true;
        user.item_lost = true;
        // PS fling.condition.onUpdate: lastItem = item.id, usedItemThisTurn, runEvent('AfterUseItem')
        result.badges.push(...itemUsedUp(user, item, combatantsOf(context), engineState(context)));
        break;
      }

      case 'set_type': {
        // PS soak / magicpowder onHit: target.setType(type), failing if it already is just that type; reflecttype: the
        // user takes the target's types (none: fails); forestscurse / trickortreat: target.addType (one added type at a
        // time). Undone on switch-out (original_types).
        const mode = norm(params.mode || 'replace');
        const source = eventTargetOf(context);
        for (const t of targets) {
          if (t.current_hp <= 0) continue;
          const own = (t.types || []).filter((x: string) => norm(x) !== norm(t.added_type));
          let types: string[];
          if (mode === 'copy target') types = (source?.types || []).filter((x: string) => x && x !== '???' && norm(x) !== norm(source?.added_type));
          else if (mode === 'first move') {
            // PS conversion.onHit: the type of its first move; fails if it already has that type (hasType)
            const first: any = Object.values(t.moves_details || {})[0];
            types = first?.type && !(t.types || []).some((x: string) => norm(x) === norm(first.type)) ? [norm(first.type)] : [];
          } else if (mode === 'resist target last move') {
            // PS conversion2.onHit: a type (not one it has) that resists or is immune to the type of the target's last
            // move (damageTaken 2 / 3); this.sample -> the table picks
            const lastType = norm(source?.moves_details?.[source?.last_move_used]?.type);
            const options = lastType ? Object.keys(TypeEffectiveness).filter(x => !(t.types || []).some((y: string) => norm(y) === x) && getTypeMultiplier(lastType, [x]) < 1) : [];
            const pick = options.length ? rollFor(`conversion2_${t.id}`, `${nameOf(t)}'s Conversion 2: which type?`, { choices: options.map(x => ({ value: x, label: x })) }, context.dmOverrides) : null;
            types = pick ? [String(pick)] : [];
          }
          else types = String(params.types || params.type || '').split(',').map((x: string) => x.trim().toLowerCase()).filter(Boolean);
          if (mode === 'add') types = (t.types || []).some((x: string) => norm(x) === norm(types[0])) ? [] : [...own, ...types.slice(0, 1)];
          const same = types.length === (t.types || []).length && types.every(x => (t.types || []).some((y: string) => norm(y) === norm(x)));
          if (types.length === 0 || same) {
            result.badges.push('❌ But it failed!');
            continue;
          }
          if (t.original_types === undefined) t.original_types = [...(t.types || [])];
          if (mode === 'add') t.added_type = types[types.length - 1];
          else delete t.added_type;
          t.types = types;
          result.badges.push(fillLog(params.log_text || `🎨 ${nameOf(t)} became the ${types.join('/')} type!`, { '[name]': nameOf(t), '[types]': types.join('/') }));
        }
        break;
      }

      // PS psychup.onHit: the user takes the target's stat changes (overwrite) and its crit volatiles (Focus Energy,
      // Laser Focus, Dragon Cheer)
      case 'copy_stat_stages': {
        const from = eventTargetOf(context);
        if (!from || from.id === user.id) break;
        user.stat_stages = JSON.parse(JSON.stringify(from.stat_stages || {}));
        copyCritVolatiles(user, from);
        result.badges.push(fillLog(params.log_text || '🪞 [name] copied [target]\'s stat changes!', { '[name]': userName, '[target]': nameOf(from) }));
        break;
      }

      // PS topsyturvy.onHit: every stat change flips sign; nothing to flip = the move fails
      // PS painsplit.onHit: both go to floor((target hp + user hp) / 2) (at least 1), capped at each one's max HP
      case 'split_hp':
        for (const t of targets) {
          if (t.id === user.id) continue;
          const avg = Math.floor((t.current_hp + user.current_hp) / 2) || 1;
          for (const c of [t, user]) {
            const next = Math.min(c.max_hp, avg);
            if (next > c.current_hp) result.healingApplied.push({ targetId: c.id, amount: next - c.current_hp });
            else if (next < c.current_hp) result.damageDealt.push({ targetId: c.id, amount: c.current_hp - next, isFlat: true });
          }
          result.badges.push(`⚖️ ${userName} and ${nameOf(t)} shared their pain!`);
        }
        break;

      // PS lockon.onHit: source.addVolatile('lockon', target): for 2 turns its moves on that target can't miss
      // (onSourceAccuracy true, onSourceInvulnerability 0: read by getHitAccuracy and the executor)
      case 'lock_on': {
        const t = eventTargetOf(context);
        if (!t || t.id === user.id) break;
        user.status_conditions = [...(user.status_conditions || []).filter((s: any) => statusId(s.type) !== 'lockon'),
          { type: 'Lock-On', turns_left: 2, turns_active: 0, is_volatile: true, target_id: t.id } as any];
        result.badges.push(fillLog(params.log_text || '🎯 [name] took aim at [target]!', { '[name]': userName, '[target]': nameOf(t) }));
        break;
      }

      // PS mimic / sketch onHit: the target's last move replaces this move (at its base PP); fails while transformed,
      // without a last move, on a move it knows already or one with the fail flag (failmimic / nosketch). Mimic's lasts
      // until switch-out (mimicked); Sketch's is permanent.
      case 'copy_last_move': {
        const from = eventTargetOf(context);
        const slotName = params.slot_move || moveOf(context)?.name;
        const slot = Object.keys(user.moves_details || {}).find(k => toPsId(k) === toPsId(slotName));
        const last = from?.id !== user.id ? from?.last_move_used : null;
        const known = !!last && Object.keys(user.moves_details || {}).some(k => toPsId(k) === toPsId(last));
        if (!slot || !last || user.transformed || known || (params.fail_flag && moveHasFlag({ name: last }, params.fail_flag))) {
          result.badges.push('❌ But it failed!');
          break;
        }
        const details = JSON.parse(JSON.stringify(from?.moves_details?.[last] || { name: last }));
        const pp = Number(getPsMove({ ...details, name: last })?.pp ?? details.max_pp ?? details.pp ?? 5);
        const old = user.moves_details[slot];
        user.moves_details = Object.fromEntries(Object.entries(user.moves_details).map(([k, v]) => (k === slot ? [last, { ...details, name: last, pp, max_pp: pp }] : [k, v])));
        if (!isTrue(params.permanent)) user.mimicked = { move: last, slot, details: old };
        result.badges.push(`✏️ ${userName} learned ${last}!`);
        break;
      }

      // PS eeriespell secondary.onHit / spite.onHit: target.deductPP(target.lastMove, 3 / 4)
      case 'deduct_pp': {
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
        break;
      }

      // PS guardsplit / powersplit.onHit: user and target both get floor((theirs + its) / 2) as the stored stat
      case 'average_stats': {
        const stats = String(params.stats || '').split(',').map(s => normalizeStatKey(s.trim())).filter(Boolean);
        for (const t of targets) {
          if (t.id === user.id || t.current_hp <= 0) continue;
          for (const stat of stats) {
            const avg = Math.floor((getEffectiveStat(user, stat, context.session, false, false, true, false) + getEffectiveStat(t, stat, context.session, false, false, true, false)) / 2);
            for (const c of [user, t]) c.stored_stats = { ...(c.stored_stats || {}), [stat]: avg };
          }
          result.badges.push(fillLog(params.log_text || '⚖️ [name] shared its stats with [target]!', { '[name]': userName, '[target]': nameOf(t) }));
        }
        break;
      }

      case 'invert_stat_stages':
        for (const t of targets) {
          const stages = { ...(t.stat_stages || {}) };
          const keys = Object.keys(stages).filter(k => Number(stages[k]) !== 0 && k !== 'hp');
          if (keys.length === 0) { result.badges.push('❌ But it failed!'); continue; }
          for (const k of keys) stages[k] = -Number(stages[k]);
          t.stat_stages = stages;
          result.badges.push(`🔃 ${nameOf(t)}'s stat changes were inverted!`);
        }
        break;

      case 'copy_ally_stat_stages': {
        const ally = combatantsOf(context).find((c: any) => c.side === user.side && c.id !== user.id && c.current_hp > 0);
        if (!ally) break;
        user.stat_stages = JSON.parse(JSON.stringify(ally.stat_stages || {})); // overwrite, not add
        copyCritVolatiles(user, ally); // PS costar.onStart volatilesToCopy
        const abName = abilityLabel(user, 'Costar');
        result.badges.push(params.log_text
          ? fillLog(params.log_text, { '[name]': userName, '[ability]': abName, '[target]': nameOf(ally) })
          : `👥 ${userName}'s ${abName} copied ${nameOf(ally)}'s stat changes!`);
        break;
      }

      case 'imposter_transform': {
        // PS imposter.onSwitchIn: the foe opposite (side.foe.active[length - 1 - position]); sim/pokemon.ts transformInto
        // copies stat stages, the crit volatiles and the moves at 5 PP, and fails on a fainted target
        const own = combatantsOf(context).filter((c: any) => c.side === user.side);
        const foes = combatantsOf(context).filter((c: any) => c.side !== user.side);
        const opponent = foes[foes.length - 1 - Math.max(0, own.findIndex((c: any) => c.id === user.id))] || foes[0];
        if (transformInto(user, opponent)) result.badges.push(`🧬 ${userName} transformed into ${nameOf(opponent)} via Imposter!`);
        break;
      }

      case 'transform': {
        // PS data/moves.ts transform.onHit: `if (!pokemon.transformInto(target)) return false`
        const into = resolveTargets(params.target || 'target', user, context)[0];
        if (into && into.id !== user.id && transformInto(user, into)) result.badges.push(`🧬 ${userName} transformed into ${nameOf(into)}!`);
        else result.badges.push('❌ But it failed!');
        break;
      }

      case 'anticipation_shudder': {
        const checkSE = params.check_super_effective !== 'False';
        const checkOHKO = params.check_ohko !== 'False';
        const checkSelfDestruct = params.check_self_destruct === 'True';
        const list = (s: unknown) => String(s || '').split(',').map(x => norm(x)).filter(Boolean);
        const customNames = list(params.custom_move_names);
        const customTypes = list(params.custom_move_types);
        const shudders = combatantsOf(context)
          .filter((c: any) => c.side !== user.side && c.current_hp > 0)
          .some((opp: any) => Object.values(opp.moves_details || {}).some((move: any) => {
            if (!move?.type) return false;
            // PS anticipation.onStart: status moves never count (`if (move.category === 'Status') continue`)
            if (norm(move.category) === 'status' && !customNames.includes(norm(move.name))) return false;
            return (checkSE && getTypeMultiplier(move.type, user.types) > 1) ||
              (checkOHKO && moveHasFlag(move, 'ohko')) ||
              (checkSelfDestruct && moveHasFlag(move, 'self_destruct')) ||
              customNames.includes(norm(move.name)) ||
              customTypes.includes(norm(move.type));
          }));
        if (shudders) result.badges.push((params.log_text || '😰 [name] shuddered with Anticipation!').replace(/\[name\]/g, user.name || ''));
        break;
      }

      // PS forewarn.onStart: the foes' move with the highest base power (OHKO 150; Counter / Metal Burst / Mirror Coat
      // 120; other damaging moves without a fixed power 80); a tie is PS this.sample, so the DM picks (forewarn_<id>).
      case 'forewarn_reveal': {
        const warn: { label: string; bp: number }[] = [];
        for (const opp of combatantsOf(context).filter((c: any) => c.side !== user.side && c.current_hp > 0)) {
          for (const move of Object.values(opp.moves_details || {}) as any[]) {
            if (!move?.name) continue;
            let bp = Number(move.power) || 0;
            if (moveHasFlag(move, 'ohko')) bp = FOREWARN_OHKO_POWER;
            if (moveHasFlag(move, 'counter')) bp = FOREWARN_COUNTER_POWER;
            if (bp === 1) bp = FOREWARN_VARIABLE_POWER;
            if (!bp && norm(move.category) !== 'status') bp = FOREWARN_VARIABLE_POWER;
            warn.push({ label: `${move.name} (${nameOf(opp)})`, bp });
          }
        }
        const best = Math.max(1, ...warn.map(w => w.bp));
        const choices = warn.filter(w => w.bp === best && w.bp > 1).map(w => ({ value: w.label, label: w.label }));
        if (!choices.length) break;
        const pick = String(rollFor(`forewarn_${user.id}`, `${nameOf(user)}'s Forewarn: which move does it reveal?`, { choices }, context.dmOverrides));
        result.badges.push(fillLog(params.log_text || '🔮 [name] was alerted to [move]!', { '[name]': nameOf(user), '[move]': pick }));
        break;
      }

      case 'reset_stat_stages':
        for (const t of targets) {
          t.stat_stages = { attack: 0, defense: 0, 'special-attack': 0, 'special-defense': 0, speed: 0, accuracy: 0, evasion: 0 };
          result.badges.push(fillLog(params.log_text || `💊 [name]'s stat changes were reset!`, {
            '[name]': nameOf(t), '[ability]': abilityLabel(user)
          }));
        }
        break;

      // PS supremeoverlord.onStart: effectState.fallen = Math.min(pokemon.side.totalFainted, 5), fixed on entry.
      // Fainted Pokémon on its side from the battle roster (context.roster), the field's copies being the latest.
      case 'count_fallen_allies':
        for (const t of targets) {
          const latest = new Map<string, any>();
          for (const c of [...(context.roster || []), ...combatantsOf(context)]) if (c?.id) latest.set(c.id, c);
          const fallen = [...latest.values()].filter(c => c.id !== t.id && c.side === t.side && c.current_hp <= 0).length;
          t.fallen_allies = Math.min(fallen, params.max !== undefined ? Number(params.max) : 5);
          if (t.fallen_allies > 0) result.badges.push(`👑 ${nameOf(t)}'s ${abilityLabel(t, 'Supreme Overlord')}: ${t.fallen_allies} fallen ${t.fallen_allies === 1 ? 'ally' : 'allies'}!`);
        }
        break;

      case 'boost_highest_stat':
        for (const t of targets) {
          // PS beastboost: source.getBestStat(true, true), the highest actual stat without stages or modifiers (a tie
          // keeps the first of Atk, Def, SpA, SpD, Spe)
          const stat = ['attack', 'defense', 'special-attack', 'special-defense', 'speed'].reduce((best, k) =>
            getEffectiveStat(t as any, k, undefined, false, false, true, false) > getEffectiveStat(t as any, best, undefined, false, false, true, false) ? k : best);
          result.statModifications.push({ targetId: t.id, stat, stages: params.stages !== undefined ? parseInt(params.stages) : 1 });
          const statLabel = stat.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
          result.badges.push(`🌀 ${nameOf(t)}'s ${abilityLabel(t, 'Beast Boost')} raised its highest stat, ${statLabel}!`);
        }
        break;

      case 'boost_random_stat':
        // PS starfberry.onEat: this.sample() over atk/def/spa/spd/spe below +6 -> the table picks; nothing if all are maxed.
        // include_accuracy_evasion: PS acupressure.onHit samples every boost (accuracy, evasion too) and fails if none is open
        for (const t of targets) {
          const all = isTrue(params.include_accuracy_evasion);
          const open = ['attack', 'defense', 'special-attack', 'special-defense', 'speed', ...(all ? ['accuracy', 'evasion'] : [])]
            .filter(s => getStatStageValue(t.stat_stages || {}, s) < 6);
          if (open.length === 0) { if (all) result.badges.push('❌ But it failed!'); continue; }
          const stat: string = rollFor(`randomStat_${t.id}`, `Which stat of ${nameOf(t)} rises?`, {
            choices: open.map(s => ({ value: s, label: s.replace(/-/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase()) }))
          }, context.dmOverrides);
          result.statModifications.push({ targetId: t.id, stat, stages: evaluateFormula(String(params.stages ?? 2), user, t, context), sourceId: user.id });
        }
        break;

      case 'moody_trigger':
        for (const t of targets) {
          const stats = ['attack', 'defense', 'special-attack', 'special-defense', 'speed'];
          const statChoice = (s: string) => ({ value: s, label: s.replace(/-/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase()) });
          const boostStat: string = rollFor(`moodyRaise_${t.id}`, `Moody: which stat of ${nameOf(t)} rises by 2?`, { choices: stats.map(statChoice) }, context.dmOverrides);
          const lowerStats = stats.filter(s => s !== boostStat);
          const lowerStat: string = rollFor(`moodyLower_${t.id}`, `Moody: which stat of ${nameOf(t)} falls by 1?`, { choices: lowerStats.map(statChoice) }, context.dmOverrides);
          const stages = { ...(t.stat_stages || {}) };
          stages[boostStat] = Math.min(6, (stages[boostStat] || 0) + 2);
          stages[lowerStat] = Math.max(-6, (stages[lowerStat] || 0) - 1);
          t.stat_stages = stages;
          result.badges.push(`🔮 Moody triggered on ${nameOf(t)}: rose +2 ${boostStat.replace('-', ' ')}, lowered -1 ${lowerStat.replace('-', ' ')}!`);
        }
        break;

      case 'truant_alternate':
        for (const t of targets) {
          if (t.truant_turn) {
            t.truant_turn = false;
            t.status_conditions = t.status_conditions || [];
            if (!hasStatus(t, 'loafing')) t.status_conditions.push({ type: 'loafing', turns_active: 0, is_volatile: true });
          } else {
            t.truant_turn = true;
          }
        }
        break;

      case 'disable_move': {
        const moveName = context.actionDetails?.moveName || context.move?.name || context.session?.active_move?.name || '';
        if (!moveName) break;
        for (const t of targets) {
          t.status_conditions = t.status_conditions || [];
          // Disable is a volatile an immunity can stop (PS aromaveil onAllyTryAddVolatile 'disable', e.g. vs Cursed Body)
          if (hasStatus(t, 'disabled') || isImmuneToStatus(t, 'disable', { ...engineState(context), attacker: user })) continue;
          // PS disable.condition: duration 5, minus one when it's still to move or is the one moving (Cursed Body)
          const turns = (statusTurns(t, 'disable') ?? 5) - (t.pending_action || t.id === context.attacker?.id ? 1 : 0);
          t.status_conditions.push({ type: 'disabled', turns_active: 0, is_volatile: true, move: moveName, turns_left: turns } as any);
          result.badges.push(`🔒 ${nameOf(t)}'s ${moveName} was disabled!`);
        }
        break;
      }

      case 'add_hazard': {
        // PS toxicdebris.onDamagingHit: side.addSideCondition('toxicspikes') on the holder's foe side (or its own)
        if (!context.session) break;
        const foe = user.side === 'player' ? 'opponent' : 'player';
        const side = norm(params.side) === 'user side' ? String(user.side) : foe;
        const log = addHazardLayer(context.session, side, String(params.hazard || 'Spikes'), Number(params.max_layers) || 1);
        if (log) result.badges.push(log);
        break;
      }

      case 'remove_hazards': {
        // Rapid Spin / Mortal Spin (the user's side), Defog / Tidy Up (both), a Poison type absorbing Toxic Spikes
        // (PS removeSideCondition: spikes, toxicspikes, stealthrock, stickyweb, gmaxsteelsurge)
        const field = context.session?.field_effects;
        if (!field) break;
        const which = norm(params.side || 'user side');
        const target = eventTargetOf(context);
        const sides = which === 'both sides' ? ['player', 'opponent'] : [which === 'target side' && target ? target.side : user.side];
        const wanted = norm(params.hazards || 'all') === 'all' ? null : String(params.hazards).split(',').map(norm);
        for (const side of sides) {
          const hazards = field[`${side}Hazards`] || {};
          for (const name of Object.keys(hazards)) {
            if (!hazards[name] || (wanted && !wanted.includes(norm(name)))) continue;
            delete hazards[name];
            result.badges.push(fillLog(params.log_text || `🧹 The ${name} disappeared from the ${side}'s side!`, { '[name]': userName, '[ability]': abilityLabel(user) }));
          }
        }
        break;
      }

      case 'set_side_condition': {
        // PS side.addSideCondition: a side condition (Tailwind) on the user's side for `turns` turns (this one
        // included: it counts down at the end of every turn, PS onSideResidualOrder 26); already there -> it fails
        const field = context.session?.field_effects;
        if (!field || !params.condition) break;
        // 'Both Sides' = a field-wide condition (PS pseudoWeather: Fairy Lock, Gravity) kept on both sides
        const target = eventTargetOf(context);
        const side = norm(params.side) === 'target side' && target ? target.side : user.side;
        const sides = norm(params.side) === 'both sides' ? ['player', 'opponent'] : [side];
        const name = String(params.condition);
        const own = field[`${side}SideConditions`] || {};
        // requires_weather: it fails outside that weather (PS auroraveil.onTry: field.isWeather(['hail', 'snowscape']))
        const weatherOk = !params.requires_weather || String(params.requires_weather).split(',').some(w =>
          evaluateCondition({ id: 'check_weather', parameters: { operator: 'Equal To', value: w.trim() } }, user, context));
        if (own[name] === true || Number(own[name]) > 0 || !weatherOk) {
          result.badges.push('❌ But it failed!');
          break;
        }
        // The setter's extend_field_duration item (Light Clay: PS reflect.condition.durationCallback `return 8`)
        let turns = Number(params.turns) > 0 ? Number(params.turns) : 0;
        for (const ext of turns ? getPassiveActionParameters(user, engineState(context), 'extend_field_duration') : []) {
          const p = ext.parameters || {};
          if (norm(p.field) === 'side condition' && String(p.name || 'all').split(',').some(n => norm(n) === 'all' || norm(n) === norm(name))) turns = Number(p.turns) || 8;
        }
        for (const s of sides) (field[`${s}SideConditions`] = field[`${s}SideConditions`] || {})[name] = turns || true;
        // `value`: a number it keeps from its user ([condition.value] in its rules; PS wish effectState.hp = maxhp / 2)
        if (params.value !== undefined && params.value !== '') {
          const values = field[`${side}SideConditionValues`] = field[`${side}SideConditionValues`] || {};
          values[name] = { value: evaluateFormula(String(params.value), user, user, context), source_id: user.id };
        }
        result.badges.push(fillLog(params.log_text || `🌬️ ${name} started on the ${side}'s side!`, { '[name]': userName, '[ability]': abilityLabel(user) }));
        break;
      }

      case 'remove_side_conditions': {
        // PS brickbreak / psychicfangs / ragingbull onTryHit: removeSideCondition('reflect' | 'lightscreen' | 'auroraveil')
        // on the target's side; defog onHit: the target's screens, Safeguard and Mist
        const field = context.session?.field_effects;
        const target = eventTargetOf(context);
        if (!field) break;
        const which = norm(params.side || 'target side');
        const sides = which === 'both sides' ? ['player', 'opponent'] : [which === 'target side' && target ? target.side : user.side];
        const wanted = String(params.conditions || 'all').split(',').map(norm);
        for (const side of sides) {
          const all = field[`${side}SideConditions`] || {};
          for (const name of Object.keys(all)) {
            if (!(all[name] === true || Number(all[name]) > 0) || !(wanted.includes('all') || wanted.includes(norm(name)))) continue;
            delete all[name];
            result.badges.push(fillLog(params.log_text || `💥 ${userName} broke the ${name} on the ${side}'s side!`, { '[name]': userName, '[condition]': name }));
          }
        }
        break;
      }

      case 'swap_side_conditions': {
        // PS courtchange onHitField: the two sides trade their side conditions (hazards, Tailwind)
        const field = context.session?.field_effects;
        if (!field) break;
        for (const kind of ['Hazards', 'SideConditions']) {
          const mine = field[`player${kind}`];
          field[`player${kind}`] = field[`opponent${kind}`] ?? null;
          field[`opponent${kind}`] = mine ?? null;
        }
        result.badges.push(`🔄 ${userName} swapped the effects on either side of the field!`);
        break;
      }

      case 'leech_hp': {
        // PS leechseed.onResidual: the Pokémon in the seeder's place (its source, else whoever replaced it on that side)
        // takes what the seeded one loses (damage(baseMaxhp / 8) returns the HP actually lost); nobody there: nothing
        const entry = context.statusEntry || {};
        const field: any[] = context.battleEngine?.combatants || [];
        const recipient = field.find(c => c.id === entry.source_id && c.current_hp > 0) ||
          field.find(c => c.side === entry.source_side && c.id !== user.id && c.current_hp > 0);
        if (!recipient || blocksIndirectDamage(user, engineState(context))) break;
        const amount = Math.min(user.current_hp, Math.max(1, hpAmount(params.damage_type, params.amount || '1/8', user, user, context)));
        result.damageDealt.push({ targetId: user.id, amount, isFlat: true });
        // Big Root: PS bigroot.onTryHeal covers leechseed
        const boost = getPassiveActionParameters(recipient, null, 'draining_boost')[0];
        const heal = boost ? psModify(amount, parseFloat(boost.parameters?.multiplier) || BIG_ROOT_MULTIPLIER) : amount;
        // PS liquidooze.onSourceTryHeal (leechseed): the seeder loses what it would have healed
        if (checkDynamicProperty(user, engineState(context), 'liquid_ooze')) {
          if (!blocksIndirectDamage(recipient, engineState(context))) result.damageDealt.push({ targetId: recipient.id, amount: heal, isFlat: true });
          result.badges.push(`🌱 ${userName}'s health is sapped by Leech Seed! (-${amount} HP; ${nameOf(recipient)} sucked up the liquid ooze: -${heal} HP)`);
          break;
        }
        result.healingApplied.push({ targetId: recipient.id, amount: heal });
        result.badges.push(`🌱 ${userName}'s health is sapped by Leech Seed! (-${amount} HP; ${nameOf(recipient)} +${heal} HP)`);
        break;
      }

      case 'confusion_self_damage':
        // PS data/conditions.ts confusion onBeforeMove -> getConfusionDamage(pokemon, 40); the table rolls 85-100
        for (const t of targets) {
          const state = engineState(context);
          const damageAt = (roll: number) => calculateConfusionDamage(t, state, roll / 100);
          let selfDmg = damageAt(DAMAGE_ROLL_MAX);
          if (damageAt(DAMAGE_ROLL_MIN) !== selfDmg) {
            const roll: number = rollFor(`confusionDamageRoll_${t.id}`, `Damage roll for ${nameOf(t)} hurting itself in confusion`,
              { min: DAMAGE_ROLL_MIN, max: DAMAGE_ROLL_MAX }, context.dmOverrides);
            selfDmg = damageAt(roll);
          }
          result.damageDealt.push({ targetId: t.id, amount: selfDmg, isFlat: true });
          result.badges.push(`💫 ${nameOf(t)} hurt itself in confusion! (-${selfDmg} HP)`);
        }
        break;

      case 'damage_shield':
        for (const t of targets) {
          t[params.state_field || 'disguise_busted'] = true;
          const recoilPct = params.recoil_percent !== undefined ? parseFloat(params.recoil_percent) : 0;
          if (recoilPct > 0) {
            const recoil = Math.floor((t.max_hp * recoilPct) / 100);
            t.current_hp = Math.max(0, t.current_hp - recoil);
            result.damageDealt.push({ targetId: t.id, amount: recoil, isFlat: true });
          }
          result.badges.push(`🛡️ ${t.name}'s ${abilityLabel(user, 'Disguise')} acted as a shield and was busted!`);
        }
        break;

      // Everything else is a passive property read by CombatantProperties, not an effect to run here.
    }
  }

  return result;
}

/** Layers of a hazard on a side (session.field_effects.<side>Hazards; `true` from the setup screen = 1 layer). */
function hazardLayers(session: any, side: string, hazard: unknown): number {
  const hazards = session?.field_effects?.[`${side}Hazards`] || {};
  const key = Object.keys(hazards).find(k => norm(k) === norm(hazard));
  const v = key ? hazards[key] : undefined;
  return v === true ? 1 : Number(v) || 0;
}

/**
 * Adds a layer of a hazard to a side, up to `maxLayers` (PS spikes / toxicspikes onSideRestart: layers >= 3 / 2 fail;
 * Stealth Rock / Sticky Web 1). Returns the log line, or null when there is no room.
 */
export function addHazardLayer(session: any, side: string, hazard: string, maxLayers: number): string | null {
  session.field_effects = session.field_effects || {};
  const hazards = session.field_effects[`${side}Hazards`] = session.field_effects[`${side}Hazards`] || {};
  const layers = hazardLayers(session, side, hazard);
  if (layers >= (maxLayers || 1)) return null;
  const key = Object.keys(hazards).find(k => norm(k) === norm(hazard)) || hazard;
  hazards[key] = layers + 1;
  return `💥 ${hazard} ${layers > 0 ? `(layer ${layers + 1}) ` : ''}scattered on the ${side}'s side!`;
}

const optionalNumber = (v: unknown) => (v === undefined || v === null || v === '' ? undefined : Number(v));

/**
 * A status as it starts on `t`: its stored name, whether it's volatile, who caused it (source_id / source_side) and
 * its length (`turns_left`): the rule's `duration`, or a DM roll in `duration_min`-`duration_max`, else the official
 * length (data/statuses.ts StatusDurations; PS durations and durationCallbacks). Rolled only once the status sticks.
 */
/** A while_status condition's status is on the Pokémon (Comatose counts as asleep: PS nightmare.onStart). */
export const hasWhileStatus = (c: any, status: string, state: any) =>
  hasStatus(c, status) || (statusMatches(status, 'slp') && checkDynamicProperty(c, state, 'comatose_status_treatment'));

function newStatusEntry(t: any, app: { status: string; sourceId?: string; params?: Record<string, any> }, state: { combatants: any[] }): any | null {
  const type = storedStatusName(app.status);
  const spec = statusDuration(type) || {};
  const entry: any = { type, turns_active: 0, is_volatile: isVolatileStatus(type), ...(spec.values || {}) };
  if (spec.max_layers || optionalNumber(app.params?.max_layers)) entry.layers = 1;
  // Encore / Disable lock onto the Pokémon's last move (PS effectState.move) and fail without a usable one
  if (spec.last_move) {
    const last = t.last_move_used;
    if (!last || (spec.last_move.fail_flag && moveHasFlag({ name: last }, spec.last_move.fail_flag))) return null;
    entry.move = last;
  }
  const source = app.sourceId ? state.combatants.find((c: any) => c.id === app.sourceId) : undefined;
  // PS yawn.onTryHit: `if (target.status || !target.runStatusImmunity('slp')) return false;`
  if (spec.while_status && !hasWhileStatus(t, spec.while_status, state)) return null;
  if (spec.needs_status && ((t.status_conditions || []).some((sc: any) => isMajorStatus(sc.type)) || isImmuneToStatus(t, spec.needs_status, state))) return null;
  const cancelled = (t.status_conditions || []).filter((sc: any) => (spec.cancels || []).includes(String(sc.type).toLowerCase()));
  if (spec.needs_airborne && !isCombatantLevitating(t, state) && cancelled.length === 0) return null;
  if (cancelled.length) t.status_conditions = t.status_conditions.filter((sc: any) => !cancelled.includes(sc));
  // PS roost.onType: the type goes for the duration; switching out restores original_types (revertCombatantState)
  if (spec.removes_type && (t.types || []).some((x: string) => norm(x) === spec.removes_type)) {
    entry.types_was = [...t.types];
    if (t.original_types === undefined) {
      t.original_types = [...t.types];
      entry.set_original_types = true;
    }
    const left = spec.replace_with ? t.types.map((x: string) => norm(x) === spec.removes_type ? spec.replace_with : x)
      : t.types.filter((x: string) => norm(x) !== spec.removes_type);
    t.types = left.length ? left : ['normal'];
  }
  if (spec.opposite_gender && source) {
    const g = (c: any) => String(c.gender || '').charAt(0).toUpperCase();
    const known = (x: string) => x === 'M' || x === 'F' || x === 'G';
    if (known(g(t)) && known(g(source)) && !((g(t) === 'M' && g(source) === 'F') || (g(t) === 'F' && g(source) === 'M'))) return null;
  }
  if (entry.is_volatile && source && source.id !== t.id) Object.assign(entry, { source_id: source.id, source_side: source.side });
  let turns = statusTurns(t, type, app.params || {}, source);
  // PS taunt/encore/disable onStart: one more turn if the Pokémon has already acted, one less if it's still to move
  if (turns !== undefined && !(optionalNumber(app.params?.duration) !== undefined)) {
    if (spec.if_acted && t.has_acted) turns += spec.if_acted;
    if (spec.if_pending && t.pending_action) turns += spec.if_pending;
  }
  // The source's item can set a number on it (Binding Band: PS boundDivisor = 6)
  for (const act of source ? getPassiveActionParameters(source, state, 'set_status_value') : []) {
    const p = act.parameters || {};
    if (statusMatches(type, p.status) && p.field) entry[p.field] = Number(p.value);
  }
  if (turns !== undefined) entry.turns_left = turns;
  return entry;
}

/** The roll key for a status's length on `t`. */
export const statusTurnsKey = (type: string, id: string) => `statusTurns_${statusId(type).replace(/[^a-z0-9]/g, '')}_${id}`;

/**
 * A status's starting `turns_left`: the rule's `duration`, or a DM roll in `duration_min`-`duration_max`, else the
 * official length (StatusDurations: fixed, or rolled), plus its `add`. Undefined: it has no length.
 */
export function statusTurns(t: any, type: string, p: Record<string, any> = {}, source?: any): number | undefined {
  const spec = statusDuration(type) || {};
  // The source's item can fix the length (Grip Claw: PS partiallytrapped.durationCallback `return 8`)
  for (const act of source ? getPassiveActionParameters(source, null, 'extend_status_duration') : []) {
    if (statusMatches(type, act.parameters?.status) && Number(act.parameters?.turns) > 0) return Number(act.parameters.turns);
  }
  const min = optionalNumber(p.duration_min) ?? spec.roll?.[0];
  const max = optionalNumber(p.duration_max) ?? spec.roll?.[1];
  let turns = optionalNumber(p.duration);
  if (turns === undefined && min !== undefined && max !== undefined) {
    const label = (spec.label || `How many turns does [name]'s ${type} last?`).replace('[name]', nameOf(t));
    turns = rollFor(statusTurnsKey(type, t.id), label, { min, max });
  }
  turns = turns === undefined ? spec.turns : turns + (spec.add || 0);
  return turns !== undefined && turns > 0 ? turns : undefined;
}

/**
 * Applies one rule result's intents (damage, healing, stat stages, statuses, form changes) to `combatants`.
 * `attacker` is the event's attacker: it decides Mold Breaker-style bypasses and "dropped by an opponent".
 */
function applyRuleResult(res: RuleExecutionResult, state: { combatants: any[] }, attacker?: any, eventTarget?: any) {
  const find = (id: string) => state.combatants.find((c: CombatantState) => c.id === id);

  for (const dmg of res.damageDealt) {
    const t = find(dmg.targetId);
    if (t) t.current_hp = Math.max(0, t.current_hp - dmg.amount);
  }

  for (const heal of res.healingApplied) {
    const t = find(heal.targetId);
    // PS healblock.condition.onTryHeal: return false
    if (t && heal.amount > 0 && checkDynamicProperty(t, state, 'block_healing')) {
      res.badges.push(`🚫 ${t.name}'s healing was blocked!`);
      continue;
    }
    if (t) t.current_hp = Math.min(t.max_hp, t.current_hp + heal.amount);
  }

  const herbsUsed = new Set<any>();
  // applies every queued stat change not applied yet (a stacking status's layer boosts queue more further down)
  let statsDone = 0;
  const applyStatMods = () => { for (; statsDone < res.statModifications.length; statsDone++) {
    const mod = res.statModifications[statsDone];
    const t = find(mod.targetId);
    if (!t) continue;
    const stat = normalizeStatKey(mod.stat);
    let stages = mod.stages;
    const cause = (mod.sourceId && find(mod.sourceId)) || attacker;
    // PS intimidate.onStart: `if (target.volatiles['substitute']) this.add('-immune', target)` (no boost event at all)
    if (mod.source === 'intimidate' && stages < 0 && (t.substitute_hp > 0 || (t.status_conditions || []).some((s: any) => statusId(s.type) === 'substitute'))) {
      res.badges.push(`🛡️ ${t.name}'s Substitute kept off the Intimidate!`);
      continue;
    }
    const isOpponentCaused = !!mod.foeCaused || (!!cause && cause.id !== t.id);
    // Mold Breaker ignores breakable Simple / Contrary / Clear Body... (PS ignoringAbility), only for its own effects
    const abilityIgnored = isOpponentCaused && !!cause && cause.id !== t.id && isBreakableAbility(t) && doesAttackerBypassAbilities(cause, state);
    // PS adrenalineorb.onAfterBoost: Intimidate raises Speed even when an ability / Clear Amulet blocks the drop, but
    // not when Attack is already at -6 (boost.atk === 0) or Speed at +6; the orb is used up (intimidate_reaction
    // with even_if_blocked)
    if (mod.source === 'intimidate' && stages < 0 && getStatStageValue(t.stat_stages || {}, stat) > -6) {
      for (const p of getPassiveActionParameters(t, state, 'intimidate_reaction')) {
        if (!isTrue(p.parameters?.even_if_blocked)) continue;
        const boostStat = p.parameters?.stat || 'Speed';
        if (getStatStageValue(t.stat_stages || {}, normalizeStatKey(boostStat)) >= 6) continue;
        res.statModifications.push({ targetId: t.id, stat: boostStat, stages: Number(p.parameters?.stages) || 1, sourceId: t.id });
        if (isTrue(p.parameters?.consume)) herbsUsed.add(t);
      }
    }
    if (stages !== 0 && !abilityIgnored) {
      for (const act of getPassiveActionParameters(t, state, 'multiply_stat_stages')) {
        const m = parseFloat(act.parameters?.multiplier);
        if (isNaN(m)) continue;
        stages *= m;
        const verb = m < 0 ? 'inverted' : m > 1 ? 'doubled' : 'modified';
        res.badges.push(`${m < 0 ? '🔄' : '✨'} ${t.name}'s ${act.sourceName} ${verb} the stat modification!`);
      }
    }
    // PS mirrorarmor.onTryBoost: a drop from another Pokémon goes back to it (not one already bounced; not at -6)
    if (stages < 0 && !abilityIgnored && cause && cause.id !== t.id && mod.source !== 'mirror_armor' &&
        checkDynamicProperty(t, state, 'mirror_armor')) {
      if (getStatStageValue(t.stat_stages || {}, stat) === -6) continue;
      if (cause.current_hp > 0) {
        res.badges.push(`🪞 ${t.name}'s ${abilityLabel(t)} reflected the stat drop!`);
        res.statModifications.push({ targetId: cause.id, stat: mod.stat, stages, sourceId: t.id, source: 'mirror_armor' });
      }
      continue;
    }
    // PS clearbody / hypercutter / bigpecks / keeneye / clearamulet.onTryBoost: `if (source && target === source) return;`
    if (stages < 0 && !abilityIgnored && isOpponentCaused) {
      // the cause is the attacker the immunities see (Mist: PS mist.onTryBoost `source && target !== source`)
      const reduction = evaluateStatStageReduction(t, stat, mod.source === 'intimidate', { battleEngine: state, session: (state as any).session, attacker: cause });
      const abName = t.ability?.name || t.custom_ability?.name || t.ability_id?.replace(/-/g, ' ') || 'Ability';
      if (reduction.isBlocked) {
        res.badges.push(`🛡️ ${t.name}'s ${abName} blocked the stat reduction!`);
        continue;
      }
      if (reduction.modifyInstead !== undefined) {
        stages = reduction.modifyInstead;
        res.badges.push(`🛡️ ${t.name}'s ${abName} boosted its ${stat} instead!`);
      }
    }
    // PS rattled.onAfterBoost: an Intimidate Attack drop that went through raises another stat
    if (mod.source === 'intimidate' && stages < 0) {
      for (const p of getPassiveActionParameters(t, state, 'intimidate_reaction')) {
        if (isTrue(p.parameters?.even_if_blocked)) continue;
        res.statModifications.push({ targetId: t.id, stat: p.parameters?.stat || 'Speed', stages: Number(p.parameters?.stages) || 1, sourceId: t.id });
      }
    }
    t.stat_stages = t.stat_stages || {};
    const current = getStatStageValue(t.stat_stages, stat);
    const next = Math.max(-MAX_STAGE, Math.min(MAX_STAGE, current + stages));
    if (next === current) continue;
    setStatStageValue(t.stat_stages, stat, next);
    const diff = next - current;
    // PS stockpile.condition: `if (curDef !== target.boosts.def) this.effectState.def--` (layers that changed the stat)
    if (mod.countIn) mod.countIn.boosted = { ...(mod.countIn.boosted || {}), [mod.stat]: (Number(mod.countIn.boosted?.[mod.stat]) || 0) + 1 };
    const degree = Math.abs(diff) === 2 ? 'sharply ' : Math.abs(diff) >= 3 ? 'drastically ' : '';
    res.badges.push(mod.logText ? fillLog(mod.logText, { '[name]': t.name, '[stat]': stat }) : `📈 ${t.name}'s ${stat} ${degree}${diff > 0 ? 'rose' : 'fell'}!`);
    // PS opportunist / mirrorherb.onFoeAfterBoost: a foe's rise (not a copied one) is copied by the holder
    if (diff > 0 && mod.source !== 'opportunist') {
      for (const c of state.combatants) {
        if (c.side === t.side || c.current_hp <= 0) continue;
        const copy = getPassiveActionParameters(c, state, 'opportunist')[0];
        if (!copy) continue;
        res.statModifications.push({ targetId: c.id, stat: mod.stat, stages: diff, sourceId: c.id, source: 'opportunist' });
        if (copy.parameters?.consume === true || norm(copy.parameters?.consume) === 'true') herbsUsed.add(c);
      }
    }
    // PS pokemon.statsRaisedThisTurn (Burning Jealousy, Alluring Voice); cleared at the end of the turn
    if (diff > 0) t.stats_raised_this_turn = true;
    if (diff < 0) {
      t.stat_was_lowered = true;
      t.stats_lowered_this_turn = true; // PS pokemon.statsLoweredThisTurn (Lash Out); cleared at the end of the turn
      // PS ejectpack.onAfterBoost: any lowered stat arms the pack (it fires after the move / at the end of the turn)
      if (getPassiveActionParameters(t, state, 'eject_on_drop').some((p: any) => p.source === 'item')) t.eject_pack_pending = true;
      if (isOpponentCaused) t.stat_dropped_by_opponent = true;
    }
  } };
  applyStatMods();

  for (const app of res.statusApplications) {
    const t = find(app.targetId);
    if (!t) continue;
    // Mold Breaker drops only breakable ability immunities (Limber, Insomnia...), never type ones (isAbilityBypassedFor)
    // the attacker is the one the immunities see (Safeguard: PS `target !== source`)
    if (isImmuneToStatus(t, app.status, attacker && attacker.id !== t.id ? { ...state, battleEngine: state, attacker } : state)) {
      const abName = t.ability?.name || t.custom_ability?.name || t.ability_id?.replace(/-/g, ' ') || 'Ability';
      res.badges.push(`🛡️ ${t.name}'s ${abName} prevented ${app.status}!`);
      continue;
    }
    // PS uproar.condition.onAnySetStatus: while a Pokémon with a block_status_field passive (the Uproar volatile; any
    // homebrew status, ability or item) is out, nobody on the field gets that status, Rest and Yawn included
    const fieldBlock = state.combatants.filter((c: any) => c.current_hp > 0)
      .flatMap((c: any) => getHolderPassives(c, state, 'block_status_field'))
      .find((p: any) => statusMatches(app.status, p.parameters?.status || 'sleep'));
    if (fieldBlock) {
      res.badges.push(fillLog(fieldBlock.parameters?.log_text || `🚫 ${t.name} can't get ${app.status} right now!`, { '[name]': t.name }));
      continue;
    }
    t.status_conditions = t.status_conditions || [];
    // `replace`: the new major status takes the old one's place (PS rest onHit: setStatus, not trySetStatus)
    if ((app.params?.replace === true || norm(app.params?.replace) === 'true') && isMajorStatus(app.status)) {
      t.status_conditions = t.status_conditions.filter((sc: any) => !isMajorStatus(sc.type) || statusMatches(sc.type, app.status));
    }
    // One major status at a time (PS pokemon.setStatus fails if it has one); no doubled volatiles. Any spelling.
    const blockedByMajor = isMajorStatus(app.status) && t.status_conditions.some((sc: any) => isMajorStatus(sc.type));
    if (blockedByMajor) continue;
    const existing = t.status_conditions.find((sc: any) => statusMatches(sc.type, app.status) && statusMatches(app.status, sc.type));
    if (existing) {
      // A layered condition stacks instead (PS stockpile.condition.onRestart: layers++ up to 3)
      const maxLayers = optionalNumber(app.params?.max_layers) ?? statusDuration(app.status)?.max_layers;
      if (maxLayers && (Number(existing.layers) || 1) < maxLayers) {
        existing.layers = (Number(existing.layers) || 1) + 1;
        res.badges.push(`✨ ${t.name}'s ${existing.type} rose to ${existing.layers}!`);
        // PS stockpile.condition.onRestart: boost({def: 1, spd: 1}) again
        for (const [stat, stages] of Object.entries(layerBoostsOf(existing.type, existing))) res.statModifications.push({ targetId: t.id, stat, stages, sourceId: t.id, countIn: existing });
      }
      continue;
    }
    const entry = newStatusEntry(t, app, state);
    if (!entry) {
      res.badges.push(`❌ But it failed against ${t.name}!`);
      continue;
    }
    t.status_conditions.push(entry);
    const by = app.sourceId ? find(app.sourceId) : undefined;
    res.badges.push(app.params?.log_text
      ? fillLog(app.params.log_text, { '[name]': t.name, '[status]': entry.type, '[ability]': by ? abilityLabel(by) : 'Ability' })
      : `✨ ${t.name} was afflicted with ${entry.type}!`);
    // PS stockpile.condition.onStart: boost({def: 1, spd: 1}), counted on the entry (homebrew: apply_status layer_boosts)
    if (app.params?.layer_boosts) entry.layer_boosts = layerBoostsOf(entry.type, app.params);
    if (Object.keys(layerBoostsOf(entry.type, entry)).length) entry.boosted = {};
    for (const [stat, stages] of Object.entries(layerBoostsOf(entry.type, entry))) res.statModifications.push({ targetId: t.id, stat, stages, sourceId: t.id, countIn: entry });
    // PS synchronize.onAfterSetStatus: a burn / paralysis / poison from another Pokémon is passed back to it
    const giver = app.sourceId && app.sourceId !== t.id ? find(app.sourceId) : null;
    if (giver && giver.current_hp > 0 && !app.params?.synchronized && ['brn', 'par', 'psn', 'tox'].includes(statusId(entry.type)) &&
        checkDynamicProperty(t, state, 'synchronize')) {
      res.statusApplications.push({ targetId: giver.id, status: app.status, sourceId: t.id, params: { synchronized: true } });
      res.badges.push(`🔁 ${t.name}'s ${abilityLabel(t)} passed the ${entry.type} status back!`);
    }
    // PS poisonpuppeteer.onAnyAfterSetStatus: a poison from the holder's move also confuses (add_status_on_inflict)
    if (giver && giver.current_hp > 0 && app.moveCaused) {
      for (const p of getPassiveActionParameters(giver, state, 'add_status_on_inflict')) {
        if (p.parameters?.add_status && statusMatches(entry.type, p.parameters?.status)) {
          res.statusApplications.push({ targetId: t.id, status: p.parameters.add_status, sourceId: giver.id, params: {} });
          res.badges.push(`🎭 ${giver.name}'s ${abilityLabel(giver)} acted on ${t.name}!`);
        }
      }
    }
    // PS destinyknot.onAttract: the holder's infatuation goes back to its source too (pass_status_back {status})
    if (giver && giver.current_hp > 0 && !app.params?.synchronized &&
        getPassiveActionParameters(t, state, 'pass_status_back').some((p: any) => statusMatches(entry.type, p.parameters?.status))) {
      res.statusApplications.push({ targetId: giver.id, status: app.status, sourceId: t.id, params: { synchronized: true } });
      res.badges.push(`🔁 ${t.name}'s ${t.held_item?.name || formatAbilityName(String(t.held_item_id || ''))} passed the ${entry.type} back!`);
    }
    // `heal_percent`: heal once the status sticks (PS rest onHit: `if (!result) return result; ... this.heal(target.maxhp)`)
    const healPercent = optionalNumber(app.params?.heal_percent);
    if (healPercent && t.current_hp < t.max_hp) {
      const heal = Math.min(t.max_hp - t.current_hp, Math.floor(t.max_hp * healPercent / 100));
      t.current_hp += heal;
      res.badges.push(`💚 ${t.name} restored ${heal} HP!`);
    }
  }

  applyStatMods();
  // PS mirrorherb.onUse: the herb is used up once it has copied (all of one effect's rises)
  for (const c of herbsUsed) {
    res.badges.push(`🌿 ${nameOf(c)} used up its ${String(c.held_item_id || 'item').replace(/-/g, ' ')}!`);
    const herb = c.held_item_id;
    c.held_item_id = null;
    c.held_item_consumed = true;
    c.item_lost = true;
    res.badges.push(...itemUsedUp(c, herb, state.combatants, state));
  }

  for (const fc of res.formChanges || []) {
    const t = find(fc.targetId);
    if (!t) continue;
    if (!applyFormChange(t, fc)) continue;
    if (fc.logText) {
      let text = fc.logText.replace(/\[user\.name\]/g, nameOf(t)).replace(/\[name\]/g, nameOf(t));
      if (eventTarget) text = text.replace(/\[target\.name\]/g, nameOf(eventTarget));
      res.badges.push(text);
    }
  }
}

/** Whether a once-per-battle rule may still run for `owner`; marks it used. Rules are keyed by a hash of their content. */
function claimOnce(rule: Rule, owner: any): boolean {
  if (!rule.once) return true;
  let hash = 0;
  for (const ch of JSON.stringify(rule)) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  const key = hash.toString(36);
  owner.once_rules_fired = owner.once_rules_fired || [];
  if (owner.once_rules_fired.includes(key)) return false;
  owner.once_rules_fired.push(key);
  return true;
}

/** Rules a combatant brings to a broadcast: ability, held item, trainer perks. */
const ownedRules = (c: any, abilityIgnored = false): Rule[] => [
  ...(abilityIgnored ? [] : getAbilityTriggers(c)),
  ...getItemTriggers(c),
  ...(c.active_perks || []).flatMap((perk: string) => TrainerSkillMechanics[perk.toLowerCase()] || []),
  // a status's own hit reactions (PS beakblast.condition.onHit: contact burns the attacker)
  ...(c.status_conditions || []).flatMap((s: any) => statusRules(s?.type)).filter((r: Rule) => r.event?.id === 'on_attack_hit')
];

/**
 * Whether `combatant`'s rule belongs to this event, the way PS picks handlers: a hit's on_attack_hit rule is the
 * attacker's (onSourceDamagingHit / onAfterMoveSecondarySelf: Poison Touch, Life Orb, Shell Bell) unless the rule
 * says it is the target's (`owner: target`, PS onDamagingHit: Static, Justified...); on_damage_taken is the
 * damaged Pokémon's. Bystanders never react. Older rules without `owner` that test check_is_target are the target's.
 */
function ownsEventRule(rule: Rule, combatant: any, eventName: string, context: EvaluationContext): boolean {
  if (eventName === 'on_attack_hit') {
    const asksTarget = (rule.conditions || []).some(c => c.id === 'check_is_target' || c.id === 'check_is_defender');
    const owner = norm(rule.event?.parameters?.owner) || (asksTarget ? 'target' : 'attacker');
    const holder = owner === 'target' ? eventTargetOf(context) : context.attacker;
    return !!holder && holder.id === combatant.id;
  }
  if (eventName === 'on_damage_taken') {
    const damaged = context.defender || context.target;
    return !!damaged && damaged.id === combatant.id;
  }
  // PS onAfterMoveSecondarySelf (Life Orb, Shell Bell), onStart/onSwitchIn (Intimidate, Drizzle) and onSwitchOut
  // (Regenerator): the move's user, the Pokémon entering, the Pokémon leaving
  if (['on_after_move', 'on_enter_field', 'on_switch_out'].includes(eventName)) return !!context.attacker && context.attacker.id === combatant.id;
  // PS onAllyFaint (Receiver, Power of Alchemy): the fainted Pokémon's teammates still standing
  if (eventName === 'on_ally_faint') {
    const fainted = eventTargetOf(context);
    return !!fainted && fainted.side === combatant.side && fainted.id !== combatant.id && combatant.current_hp > 0;
  }
  return true;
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
  const fullContext: EvaluationContext = { ...eventContext, battleEngine: engine, eventId: eventName };
  const results: RuleExecutionResult[] = [];

  // While a Mold Breaker user's move runs, others' breakable abilities are ignored (Dazzling, Armor Tail, Queenly
  // Majesty...: PS sim/battle.ts suppressingAbility needs an activeMove)
  const duringMove = eventName === 'on_before_move_execution' || eventName === 'on_attack_hit';
  for (const combatant of engine.combatants) {
    const ignored = duringMove && isAbilityBypassedFor(combatant, { battleEngine: engine, attacker: eventContext.attacker });
    for (const rule of ownedRules(combatant, ignored)) {
      if (rule.event?.id !== eventName || !ownsEventRule(rule, combatant, eventName, fullContext)) continue;
      if (!checkEventParameters(rule.event, fullContext, combatant)) continue;
      if (!claimOnce(rule, combatant)) continue;
      results.push(evaluateRuleBlock(rule, combatant, { ...fullContext, ownedRule: true }));
    }
  }

  // The move's own rules (official PS effects, MoveMechanics, homebrew triggers) run for its user when it connects
  const mover = fullContext.attacker || fullContext.target;
  if ((eventName === 'on_attack_hit' || eventName === 'on_after_move') && fullContext.move?.triggers && mover) {
    for (const rule of fullContext.move.triggers) {
      if (rule.event?.id === eventName && checkEventParameters(rule.event, fullContext, mover)) {
        results.push(evaluateRuleBlock(rule, mover, fullContext));
      }
    }
  }

  // The session and move ride along so status immunities can read the field (sun: no freezing) and the move
  // (sound moves go through a Substitute)
  const applyState = { ...engine, session: engine.session ?? eventContext.session, move: eventContext.move };
  for (const res of results) applyRuleResult(res, applyState, eventContext.attacker, eventContext.target);
  return results;
}

interface RuleRunResult {
  logs: string[];
  hpUpdates: Record<string, number>;
  statusUpdates: Record<string, any[]>;
  statStageUpdates: Record<string, Record<string, number>>;
  skipTurn?: boolean;
  blockMove?: boolean;
}

/**
 * Runs `rules` for `eventId` on behalf of `context.attacker` (the rules' owner) and applies their effects straight
 * away. `context` also carries activeCombatants, session, dmOverrides, actionDetails, move, target...
 * Returns the logs plus the HP / statuses / stat stages that changed, keyed by combatant id.
 */
export function runRules(eventId: string, rules: Rule[] | undefined, context: Record<string, any>): RuleRunResult {
  const out: RuleRunResult = { logs: [], hpUpdates: {}, statusUpdates: {}, statStageUpdates: {} };
  const matching = (rules || []).filter(r => r.event?.id === eventId);
  const owner = context.attacker;
  if (matching.length === 0 || !owner) return out;

  const active: any[] = context.activeCombatants || [];
  const combatants = active.includes(owner) ? active : [...active, owner];
  const field = context.session?.field_effects || {};
  const ctx: EvaluationContext = {
    ...context,
    activeCombatants: combatants,
    battleEngine: { weather: field.weather || 'Clear', terrain: field.terrain || 'none', combatants },
    eventId
  };

  const snapshot = (c: any) => [c.current_hp, JSON.stringify(c.status_conditions ?? null), JSON.stringify(c.stat_stages ?? null)];
  const before = new Map(combatants.map(c => [c, snapshot(c)]));

  for (const rule of matching) {
    if (!checkEventParameters(rule.event, ctx, owner) || !claimOnce(rule, owner)) continue;
    const res = evaluateRuleBlock(rule, owner, ctx);
    applyRuleResult(res, { ...ctx.battleEngine, session: ctx.session, move: ctx.move }, ctx.attacker, ctx.target);
    out.logs.push(...res.badges);
    if (res.skipTurn) out.skipTurn = true;
    if (res.blockMove) out.blockMove = true;
  }

  for (const c of combatants) {
    const [hp, statuses, stages] = before.get(c)!;
    const [hpNow, statusesNow, stagesNow] = snapshot(c);
    if (hpNow !== hp) out.hpUpdates[c.id] = c.current_hp;
    if (statusesNow !== statuses) out.statusUpdates[c.id] = c.status_conditions;
    if (stagesNow !== stages) out.statStageUpdates[c.id] = c.stat_stages;
  }
  return out;
}

/** Event parameters: move category for hits, damage source for damage taken, HP threshold for the owner. */
function checkEventParameters(
  event: { id: string; parameters?: Record<string, any> } | undefined,
  context: EvaluationContext,
  owner?: any
): boolean {
  if (!event || !event.parameters) return true;
  const p = event.parameters;
  const category = norm(context.move?.category || context.actionDetails?.moveCategory);

  if (event.id === 'on_attack_hit' && p.move_type && p.move_type !== 'Any') {
    if (category && category !== norm(p.move_type)) return false;
  }

  if (event.id === 'on_damage_taken' && p.damage_type && p.damage_type !== 'Any') {
    const isPhysical = category === 'physical';
    if (norm(p.damage_type) === 'physical' && !isPhysical) return false;
    if (norm(p.damage_type) === 'special' && isPhysical) return false;
  }

  if (event.id === 'on_hit_taken' && p.hit_result && p.hit_result !== 'Any' && p.hit_result !== context.hitResult) return false;

  if (event.id === 'on_hp_drops_below' && p.threshold && owner?.max_hp) {
    const percent = (owner.current_hp / owner.max_hp) * 100;
    if (percent > adjustedThreshold(owner, p.threshold, context)) return false;
  }

  return true;
}
