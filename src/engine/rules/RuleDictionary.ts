import { ENGINE_PROPERTY_ACTIONS } from './propertyActions';
import { numberOps } from './ruleBasics';

/** The entity kinds a rule parameter can name (`type: 'ref'`). */
export type RefKind = 'status' | 'weather' | 'terrain' | 'room' | 'side_condition' | 'hazard' | 'item' | 'ability' | 'type' | 'species' | 'move' | 'skill';

interface OptionDef {
  id: string;
  label: string;
}

interface ParameterDef {
  id: string;
  label: string;
  type: 'select' | 'target_selector' | 'number' | 'string' | 'dynamic_string' | 'type_selector' | 'dynamic_list' | 'boolean' | 'ref';
  options?: string[];
  list_source?: 'move_category';
  /** A `ref` parameter names an entity: the builder shows a picker (search by name) and stores its id (IDS_PLAN phase 2). */
  ref_kind?: RefKind;
  /** A `ref` with `multiple` stores a list of ids (a multi-select picker; campaign data_version 5 turned the old
   *  comma-separated strings into these lists). */
  multiple?: boolean;
  /** A multi-ref that can also name every entry: the picker offers an 'All' chip (stored as 'all'); no pick = all too. */
  all_option?: boolean;
  /** The ref kind follows another parameter's value (extend_field_duration: Field = Side Condition -> side_condition). */
  ref_kind_by?: { field: string; kinds: Record<string, RefKind> };
  min?: number;
  max?: number;
  step?: number;
  default?: any;
  placeholder?: string;
  depends_on?: {
    field: string;
    value: any;
  };
}

/** The entity kinds whose rules can hold an event (field = weather and terrain; side = side conditions). */
export type RuleOwner = 'ability' | 'item' | 'status' | 'move' | 'field' | 'room' | 'hazard' | 'side' | 'skill';

interface RuleEventDef {
  id: string;
  label: string;
  parameters?: ParameterDef[];
  /** whose rules the engine reads for this event; the rule builder offers the event only to these editors */
  owners?: RuleOwner[];
}

interface RuleConditionDef {
  id: string;
  label: string;
  parameters?: ParameterDef[];
}

interface RuleActionDef {
  id: string;
  label: string;
  parameters?: ParameterDef[];
}

// Targets that can be selected when an action applies to an entity
export const TARGETS: OptionDef[] = [
  { id: 'self', label: 'Self / User' },
  { id: 'target', label: 'Current Target' },
  { id: 'attacker', label: 'The Attacker' },
  { id: 'all_allies', label: 'All Allies' },
  { id: 'other_allies', label: 'Allies (not self)' },
  { id: 'ally_party', label: 'The Whole Party, Benched Too (Heal Bell)' },
  { id: 'all_enemies', label: 'All Enemies' },
  { id: 'everyone_except_self', label: 'Everyone Else' },
  { id: 'everyone', label: 'Everyone on Field' }
];

// Variables that can be injected into math/value fields
export const VARIABLES: OptionDef[] = [
  { id: 'user.level', label: 'User Level' },
  { id: 'user.max_hp', label: 'User Max HP' },
  { id: 'user.current_hp', label: 'User Current HP' },
  { id: 'user.move_streak', label: 'User Same-Move Streak (times in a row, after the first)' },
  { id: 'user.fallen_allies', label: 'User Fainted Allies at Entry (count_fallen_allies)' },
  { id: 'target.max_hp', label: 'Target Max HP' },
  { id: 'target.current_hp', label: 'Target Current HP' },
  { id: 'user.weight', label: 'User Weight (kg; Heavy Slam)' },
  { id: 'target.weight', label: 'Target Weight (kg; Low Kick)' },
  { id: 'user.positive_boosts', label: 'User Total Positive Stat Stages (Stored Power)' },
  { id: 'user.times_attacked', label: 'Times the User Was Hit This Battle (Rage Fist)' },
  { id: 'user.party_strikers', label: "Healthy Pokémon on the User's Side, the User Included (Beat Up hits)" },
  { id: 'user.striker_attack', label: "This Hit's Striker's Base Attack (Beat Up)" },
  { id: 'user.lock_hits', label: 'Hits So Far While Locked Into the Move (Rollout)' },
  { id: 'field.echoed_voice', label: 'Field Counter Value (field_counter name; Echoed Voice x1-x5)' },
  { id: 'user.side_fainted', label: "Fainted Pokémon on the User's Side This Battle (Last Respects)" },
  { id: 'user.attack', label: 'User Attack (Effective)' },
  { id: 'user.defense', label: 'User Defense (Effective)' },
  { id: 'user.special-attack', label: 'User Sp. Atk (Effective)' },
  { id: 'user.special-defense', label: 'User Sp. Def (Effective)' },
  { id: 'user.speed', label: 'User Speed (Effective)' },
  { id: 'target.attack', label: 'Target Attack (Effective)' },
  { id: 'target.defense', label: 'Target Defense (Effective)' },
  { id: 'target.special-attack', label: 'Target Sp. Atk (Effective)' },
  { id: 'target.special-defense', label: 'Target Sp. Def (Effective)' },
  { id: 'target.speed', label: 'Target Speed (Effective)' },
  { id: 'move_target.attack', label: "The Move's Target's Attack, Even When Healing the User (Strength Sap)" },
  { id: 'user.stat_stage.attack', label: 'User Attack Stat Stage' },
  { id: 'user.stat_stage.defense', label: 'User Defense Stat Stage' },
  { id: 'user.stat_stage.speed', label: 'User Speed Stat Stage' },
  { id: 'target.stat_stage.attack', label: 'Target Attack Stat Stage' },
  { id: 'target.stat_stage.defense', label: 'Target Defense Stat Stage' },
  { id: 'target.stat_stage.speed', label: 'Target Speed Stat Stage' },
  { id: 'turns_on_field', label: 'Turns User has been on Field' },
  { id: 'move.base_power', label: 'Move Base Power' },
  { id: 'move.accuracy', label: 'Move Accuracy' },
  { id: 'damage_dealt', label: 'Damage Dealt' },
  { id: 'damage_taken', label: 'Damage Taken' }
];

const ENGINE_EVENTS = [
  { id: 'passive', label: 'Continuous / Passive', parameters: [{ id: 'owner', label: 'Damage modifiers count when the holder is (PS: Attacker = onBasePower/onModifyAtk/onModifyDamage, Target = onSource*/onModifyDef, Side = onAlly*, Any = onAny*)', type: 'select', options: ['Auto (from conditions)', 'Attacker', 'Target', 'Attacker Side', 'Target Side', 'Any'] }] },
  { id: 'on_turn_start', label: 'On Turn Start' },
  { id: 'on_update', label: 'As Soon As Its Conditions Hold (checked after every action; status berries)' },
  { id: 'on_turn_end', label: 'On Turn End', parameters: [{ id: 'residual_order', label: 'Order Slot (PS onResidualOrder: weather 1, Leftovers 5, Leech Seed 8, poison 9, burn 10, binding 13, Speed Boost 28; empty = last)', type: 'number', min: 1, max: 30 }, { id: 'residual_sub', label: 'Sub-Order (within the slot, after speed)', type: 'number', min: 0, max: 20 }] },
  { id: 'on_enter_field', label: 'On Enter Field' },
  { id: 'on_side_condition_start', label: 'When a Side Condition Starts on Its Side (Wind Rider)', parameters: [{ id: 'condition', label: 'Side Condition (empty: any)', type: 'ref', ref_kind: 'side_condition', placeholder: 'e.g. Tailwind' }] },
  { id: 'on_attack_hit', label: 'On Attack Hit', parameters: [{ id: 'move_type', label: 'Move Category', type: 'dynamic_list', list_source: 'move_category' }, { id: 'owner', label: 'Whose Rule (Attacker: when it hits; Target: when it is hit)', type: 'select', options: ['Attacker', 'Target'] }] },
  { id: 'on_try_hit', label: "Just Before the User's Move Hits a Target (Brick Break breaking screens)" },
  { id: 'on_after_move', label: "After the User's Move Hits (once per move; damage = the move's total)" },
  { id: 'on_hit_taken', label: 'After Taking a Hit (own rules; not when abilities are bypassed)', parameters: [{ id: 'hit_result', label: 'Hit Result', type: 'select', options: ['Any', 'Blocked', 'Damaged'] }] },
  { id: 'on_eat_berry', label: 'After It Eats a Berry (the berry is [item]; Cheek Pouch, Cud Chew)' },
  { id: 'on_bag_use', label: 'Bag Item: When a Trainer Uses It From the Bag in Battle (self = the Pokémon it is used on; takes the turn)' },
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
  { id: 'on_damage_calculation', label: 'On Damage Calculation (the hit Pokémon\'s rules unless Whose Rule says otherwise)', parameters: [{ id: 'owner', label: 'Whose Rule', type: 'select', options: ['Target', 'Attacker', 'Attacker Side', 'Target Side', 'Any'] }] },
  { id: 'on_switch_out', label: 'On Switch Out' },
  { id: 'on_before_move_execution', label: 'On Before Move Execution' },
  { id: 'on_before_move', label: 'On Before Moving (status checks)', parameters: [{ id: 'disable_move', label: 'A Skip Here Also Greys the Move Out in the Pickers (Taunt, Throat Chop)', type: 'select', options: ['false', 'true'] }] },
  { id: 'on_flinch', label: 'When It Flinches (Steadfast)' },
  { id: 'on_form_shift', label: 'On Form Check (start and end of turn)' }
];

const target = { id: 'target', label: 'Entity', type: 'target_selector' };

const isOp = { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] };

const ENGINE_CONDITIONS = [
  { id: 'check_type', label: 'Entity Type Is', parameters: [target, isOp, { id: 'type_value', label: 'Type', type: 'ref', ref_kind: 'type' }] },
  { id: 'check_weather', label: 'Current Weather Is (as the Pokémon feels it: Utility Umbrella hides sun and rain)', parameters: [{ id: 'target', label: 'Whose', type: 'select', options: ['self', 'target', 'field'], default: 'self' }, { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To', 'Exactly', 'Not Exactly'] }, { id: 'weather_value', label: 'Weather (Equal To includes weathers that count as it)', type: 'ref', ref_kind: 'weather' }] },
  { id: 'check_status', label: 'Entity Has Status', parameters: [target, { id: 'operator', label: 'Has', type: 'select', options: ['Any Status', 'No Status', 'Specific Status', 'Not Equal To'] }, { id: 'status_value', label: 'Status', type: 'ref', ref_kind: 'status', depends_on: { field: 'operator', value: 'Specific Status' } }] },
  { id: 'check_hp_percent', label: 'Entity HP % Is', parameters: [target, { id: 'operator', label: 'Is', type: 'select', options: numberOps }, { id: 'threshold', label: 'Percent', type: 'number', min: 0, max: 100, default: 100 }] },
  { id: 'check_stat_stage', label: 'Entity Stat Stage Is', parameters: [target, { id: 'stat', label: 'Stat', type: 'select', options: ['Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed', 'Accuracy', 'Evasion', 'Any'] }, { id: 'operator', label: 'Is', type: 'select', options: numberOps }, { id: 'stage', label: 'Stage', type: 'number', min: -6, max: 6, default: 0 }] },
  { id: 'check_terrain', label: 'Current Terrain Is', parameters: [isOp, { id: 'value', label: 'Terrain', type: 'ref', ref_kind: 'terrain' }] },
  { id: 'check_attacker_is_ally', label: 'Attacker is Ally of User', parameters: [isOp] },
  { id: 'check_held_item', label: 'Entity Holds Item', parameters: [target, { id: 'operator', label: 'Is', type: 'select', options: ['Any Item', 'No Item', 'Specific Item', 'Lost Its Item', 'A Berry', 'No Berry', 'Used Up a Berry', 'Removable Item'] }, { id: 'item_name', label: 'Item Name', type: 'ref', ref_kind: 'item', depends_on: { field: 'operator', value: 'Specific Item' } }] },
  { id: 'check_move_category', label: 'Move Category Is', parameters: [isOp, { id: 'value', label: 'Category', type: 'dynamic_list', list_source: 'move_category' }] },
  { id: 'check_move_type', label: 'Move Type Is', parameters: [isOp, { id: 'value', label: 'Type', type: 'ref', ref_kind: 'type' }] },
  { id: 'check_side_condition', label: 'Side Condition Is on the Entity\'s Side (Tailwind)', parameters: [target, { id: 'condition', label: 'Side Condition', type: 'ref', ref_kind: 'side_condition', placeholder: 'e.g. Tailwind' }, { id: 'operator', label: 'Operator', type: 'select', options: ['Equal To', 'Not Equal To'] }] },
  { id: 'check_hazard', label: 'Hazard Is on the Entity\'s Side', parameters: [target, { id: 'hazard_type', label: 'Hazard', type: 'ref', ref_kind: 'hazard' }, { id: 'operator', label: 'Layers', type: 'select', options: numberOps }, { id: 'layers', label: 'Layer Count (empty: any)', type: 'number', min: 1, max: 9 }] },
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
  { id: 'check_species', label: 'Entity Species Is', parameters: [target, isOp, { id: 'species_id', label: 'Species ID', type: 'ref', ref_kind: 'species', placeholder: 'e.g. pikachu' }, { id: 'include_forms', label: 'Include Its Forms (e.g. marowak-alola)', type: 'select', options: ['false', 'true'] }, { id: 'via_status', label: 'Instead: Who Gave It This Status (Commanded -> its Tatsugiri)', type: 'ref', ref_kind: 'status', placeholder: 'e.g. Commanded' }] },
  { id: 'check_nature_lowers', label: "Entity's Nature Lowers Stat (Figy / Wiki / Mago / Aguav / Iapapa)", parameters: [target, isOp, { id: 'stat', label: 'Stat', type: 'select', options: ['attack', 'defense', 'special-attack', 'special-defense', 'speed'] }] },
  { id: 'check_form', label: 'Entity Is In Form (species ends with)', parameters: [target, isOp, { id: 'form_suffix', label: 'Form Suffix', type: 'string', placeholder: 'e.g. -busted' }, { id: 'via_status', label: 'Instead: Who Gave It This Status (Commanded -> its Tatsugiri)', type: 'ref', ref_kind: 'status', placeholder: 'e.g. Commanded' }] },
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
  { id: 'check_room', label: 'Current Room Is (Trick Room, Magic Room, Wonder Room)', parameters: [isOp, { id: 'value', label: 'Room', type: 'ref', ref_kind: 'room', placeholder: 'Trick Room' }] },
  { id: 'check_turn_move', label: 'A Move Used Earlier This Turn (Fusion Bolt: the last successful one; Round: any)', parameters: [{ id: 'move', label: 'Move(s)', type: 'ref', ref_kind: 'move', multiple: true }, { id: 'which', label: 'Which', type: 'select', options: ['Last Successful', 'Any Earlier'], default: 'Last Successful' }, { id: 'operator', label: 'Operator', type: 'select', options: ['Equal To', 'Not Equal To'] }] },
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
  { id: 'check_move_name', label: 'Move Name Is', parameters: [isOp, { id: 'value', label: 'Move Name', type: 'ref', ref_kind: 'move', placeholder: 'e.g. King\'s Shield' }] },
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
  { id: 'check_status_value', label: 'A Number On Its Status Is (Stockpile layers; 0 without the status)', parameters: [target, { id: 'status_value', label: 'Status', type: 'ref', ref_kind: 'status', placeholder: 'Stockpile' }, { id: 'field', label: 'Number', type: 'string', default: 'layers' }, { id: 'operator', label: 'Is', type: 'select', options: numberOps }, { id: 'value', label: 'Compare To', type: 'number', default: 0 }] },
  { id: 'check_combatant_field', label: 'Entity Custom Field Is', parameters: [target, { id: 'field', label: 'Field Name', type: 'string', placeholder: 'e.g. disguise_busted' }, { id: 'operator', label: 'Value', type: 'select', options: ['True', 'False', 'Null', 'Not Null', 'Equal To', 'Not Equal To', 'Less Than', 'Greater Than', 'Less Than or Equal To', 'Greater Than or Equal To'] }, { id: 'value', label: 'Compare To', type: 'string' }] },
  { id: 'check_original_move_type', label: 'Original Move Type Is', parameters: [isOp, { id: 'value', label: 'Type', type: 'ref', ref_kind: 'type' }] },
  { id: 'check_move_is_direct_damage', label: 'Move Is Direct Damage', parameters: [isOp] },
  { id: 'check_target_relationship', label: 'Target Relationship is', parameters: [isOp, { id: 'value', label: 'Relationship', type: 'select', options: ['Self', 'Ally', 'Self or Ally'] }] },
  { id: 'check_ability', label: 'Entity Has Ability', parameters: [target, isOp, { id: 'value', label: 'Ability ID', type: 'ref', ref_kind: 'ability' }] }
];

// 1. TRIGGER EVENTS (When does this happen?)
/**
 * Whose rules each event is read from (the engine readers, DOCS/homebrew/HOMEBREW_MAP.md hook diagram). Ability, item
 * and trainer-perk rules ride together wherever the engine reads `holderRules` / `ownedRules`.
 */
const HOLDER: RuleOwner[] = ['ability', 'item', 'skill'];
const EVENT_OWNERS: Record<string, RuleOwner[]> = {
  passive: ['ability', 'item', 'status', 'move', 'field', 'room', 'side', 'skill'],
  on_turn_start: HOLDER,
  on_update: ['ability', 'item'],
  on_turn_end: [...HOLDER, 'status', 'field', 'side'],
  on_enter_field: [...HOLDER, 'hazard', 'side'],
  on_side_condition_start: ['ability'],
  on_attack_hit: [...HOLDER, 'status', 'move'],
  on_try_hit: ['move'],
  on_after_move: [...HOLDER, 'move'],
  on_hit_taken: ['ability', 'status'],
  on_eat_berry: ['ability'],
  on_bag_use: ['item'],
  on_catch_attempt: ['item'],
  on_protect_hit: ['status'],
  on_foe_ko: HOLDER,
  on_ally_faint: HOLDER,
  on_damage_taken: HOLDER,
  on_hp_drops_below: ['ability', 'item'],
  on_fainting: HOLDER,
  on_stat_drop: ['ability', 'item'],
  on_using_move: HOLDER,
  on_weather_change: HOLDER,
  on_damage_calculation: ['ability', 'item', 'status'],
  on_switch_out: HOLDER,
  on_before_move_execution: HOLDER,
  on_before_move: ['status'],
  on_flinch: ['ability'],
  on_form_shift: HOLDER,
};
export const EVENTS: RuleEventDef[] = ENGINE_EVENTS.map(e => ({ ...e, owners: EVENT_OWNERS[e.id] })) as any[];
/** The events a rule of this kind can use (all of them when the kind isn't given). */
export const eventsFor = (owner?: RuleOwner): RuleEventDef[] => owner ? EVENTS.filter(e => e.owners?.includes(owner)) : EVENTS;

// 2. CONDITIONS (If this is true...)
export const CONDITIONS: RuleConditionDef[] = [...ENGINE_CONDITIONS] as any[];

// 3. ACTIONS (Do this...)
export const ACTIONS: RuleActionDef[] = [
  {
    id: 'deal_damage',
    label: 'Deal Damage',
    parameters: [
      { id: 'target', label: 'To', type: 'target_selector' },
      { id: 'damage_type', label: 'Damage Type', type: 'select', options: ['Flat HP', 'Percent Max HP', 'Percent of Damage Dealt'] },
      { id: 'amount', label: 'Amount', type: 'dynamic_string' }, // Allows typing '1/16' or '[user.level]'
      { id: 'only_if_status', label: 'Only if Target Status is', type: 'string', placeholder: 'e.g. sleep (optional)' },
      { id: 'type_effectiveness', label: 'Scaled by This Type\'s Effectiveness (Stealth Rock: Rock)', type: 'ref', ref_kind: 'type' },
      { id: 'berry_effect', label: 'Berry Effect (scaled by Ripen-style abilities)', type: 'boolean', default: false },
      { id: 'log_text', label: 'Log Message Override', type: 'string', placeholder: 'e.g. [name] took damage!' }
    ]
  },
  {
    id: 'restore_hp',
    label: 'Restore HP',
    parameters: [
      { id: 'target', label: 'To', type: 'target_selector' },
      { id: 'heal_type', label: 'Heal Type', type: 'select', options: ['Flat HP', 'Percent Max HP', 'Percent of Damage Dealt'] },
      { id: 'amount', label: 'Amount', type: 'dynamic_string' },
      // Default: % of damage dealt rounds (PS drain), % of max HP floors (PS heal(x) truncates); a move's own heal rounds (PS moveHit)
      { id: 'rounding', label: 'Rounding', type: 'select', options: ['Default', 'Round', 'Floor'] },
      { id: 'drain_heal', label: 'Big Root Boosts It (Aqua Ring, Ingrain)', type: 'select', options: ['False', 'True'] },
      { id: 'berry_effect', label: 'Berry Effect (scaled by Ripen-style abilities)', type: 'boolean', default: false },
      { id: 'log_text', label: 'Log Message Override', type: 'string', placeholder: 'e.g. [name] restored [amount] HP!' }
    ]
  },
  {
    id: 'modify_stat',
    label: 'Modify Stat Stage',
    parameters: [
      { id: 'target', label: 'Target', type: 'target_selector' },
      { id: 'stat', label: 'Stat', type: 'select', options: ['Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed', 'Accuracy', 'Evasion'] },
      { id: 'stages', label: 'Stages', type: 'number', min: -6, max: 6 },
      // PS intimidate: Own Tempo / Oblivious / Inner Focus / Scrappy, Rattled, Adrenaline Orb and a Substitute react to it
      { id: 'source', label: 'Counts as Intimidate', type: 'select', options: ['none', 'intimidate'], default: 'none' },
      { id: 'berry_effect', label: 'Berry Effect (scaled by Ripen-style abilities)', type: 'boolean', default: false },
      { id: 'log_text', label: 'Log Message Override', type: 'string', placeholder: "e.g. [name]'s [stat] fell from the spikes!" }
    ]
  },
  {
    id: 'multiply_stat',
    label: 'Multiply Raw Stat',
    parameters: [
      { id: 'target', label: 'Target', type: 'target_selector' },
      { id: 'stat', label: 'Stat', type: 'select', options: ['Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed', 'Accuracy', 'Evasion'] },
      { id: 'multiplier', label: 'Multiplier', type: 'number', min: 0, max: 10, default: 1 }
    ]
  },
  {
    id: 'count_fallen_allies',
    label: 'Count Fainted Allies on Entry (Supreme Overlord; read as [user.fallen_allies])',
    parameters: [
      { id: 'target', label: 'Target', type: 'target_selector' },
      { id: 'max', label: 'Maximum', type: 'number', min: 0, max: 6, default: 5 }
    ]
  },
  {
    id: 'boost_best_stat',
    label: 'Multiply the Highest Stat (Protosynthesis / Quark Drive; passive)',
    parameters: [
      { id: 'multiplier', label: 'Multiplier (or a fraction, e.g. 5325/4096)', type: 'string', default: '5325/4096' },
      { id: 'speed_multiplier', label: 'Multiplier When Speed Is Highest', type: 'string', default: '1.5' }
    ]
  },
  {
    id: 'apply_status',
    label: 'Apply Status Condition',
    parameters: [
      { id: 'target', label: 'Target', type: 'target_selector' },
      { id: 'status_name', label: 'Status', type: 'ref', ref_kind: 'status', placeholder: 'e.g., Burn, Paralysis, Bleed' },
      { id: 'status_choices', label: 'Or One Of (the table picks: Tri Attack)', type: 'ref', ref_kind: 'status', multiple: true, placeholder: 'Burned, Paralyzed, Frozen' },
      { id: 'log_text', label: 'Log Message Override', type: 'string', placeholder: 'e.g. [name] was burned by the flames!' },
      { id: 'chance', label: 'Chance (%)', type: 'number', min: 1, max: 100, default: 100 },
      // PS condition `duration`: counts down at each end of turn, the status ends at 0 (empty: the official length)
      { id: 'duration', label: 'Turns (ends at the end of the last one; empty = official length)', type: 'number', min: 1, max: 99 },
      { id: 'duration_min', label: 'Or the DM rolls the turns, from', type: 'number', min: 1, max: 99 },
      { id: 'duration_max', label: 'to', type: 'number', min: 1, max: 99 },
      { id: 'replace', label: 'Replaces the current major status (Rest)', type: 'boolean', default: false },
      { id: 'heal_percent', label: 'Heal % of max HP if it sticks (Rest)', type: 'number', min: 0, max: 100 },
      // PS stockpile.condition.onRestart: using it again adds a layer ([user.status.<name>.layers], check_status_value)
      { id: 'max_layers', label: 'Stacks: applying it again adds a layer, up to (Stockpile 3)', type: 'number', min: 2, max: 99 },
      // PS stockpile.condition: each layer boosts, and the boosts it actually gave are taken back when it is cured
      { id: 'layer_boosts', label: 'Stat stages per layer, taken back when cured (JSON, e.g. {"defense": 1})', type: 'string', placeholder: '{"defense": 1, "special-defense": 1}' }
    ]
  },
  {
    id: 'set_weather',
    label: 'Set Field Weather (fails if it is already up; PS setWeather)',
    parameters: [
      { id: 'weather_name', label: 'Weather', type: 'ref', ref_kind: 'weather' },
      { id: 'duration', label: 'Turns (0 = until replaced; rocks make it 8)', type: 'number', min: 0, max: 99, default: 5 },
      { id: 'strong', label: 'Strong weather (only another strong one replaces it; ends when its setter leaves)', type: 'boolean', default: false },
      { id: 'clear', label: 'With Clear: end any weather, strong ones too (Teraform Zero)', type: 'boolean', default: false }
    ]
  },
  {
    id: 'set_terrain',
    label: 'Set Field Terrain (fails if it is already up)',
    parameters: [
      { id: 'terrain_name', label: 'Terrain', type: 'ref', ref_kind: 'terrain' },
      { id: 'duration', label: 'Turns (0 = until replaced; Terrain Extender makes it 8)', type: 'number', min: 0, max: 99, default: 5 }
    ]
  },
  {
    id: 'set_room',
    label: 'Set Room (Trick Room style; using it again ends it)',
    parameters: [
      { id: 'room_name', label: 'Room', type: 'ref', ref_kind: 'room', placeholder: 'e.g. Trick Room' },
      { id: 'duration', label: 'Turns (0 = until replaced)', type: 'number', min: 0, max: 99, default: 5 }
    ]
  },
  {
    id: 'extend_field_duration',
    label: 'Longer Weather/Terrain/Room/Side Condition From This Setter (Damp Rock, Terrain Extender, Light Clay)',
    parameters: [
      { id: 'field', label: 'Field', type: 'select', options: ['Weather', 'Terrain', 'Room', 'Side Condition'] },
      { id: 'name', label: 'Which (none picked = all)', type: 'ref', ref_kind: 'weather', multiple: true, all_option: true, ref_kind_by: { field: 'field', kinds: { Weather: 'weather', Terrain: 'terrain', Room: 'room', 'Side Condition': 'side_condition' } } },
      { id: 'turns', label: 'Turns', type: 'number', min: 1, max: 99, default: 8 }
    ]
  },
  {
    id: 'consume_held_item',
    label: 'Consume Held Item',
    parameters: [
      { id: 'target', label: 'Target', type: 'target_selector' }
    ]
  },
  {
    id: 'cure_status',
    label: 'Cure Status Condition',
    parameters: [
      { id: 'target', label: 'Target', type: 'target_selector' },
      { id: 'status_name', label: 'Status ("major" = the one major status, "all" = everything)', type: 'ref', ref_kind: 'status', placeholder: 'e.g. Burn, Paralysis, major, all' },
      { id: 'except_abilities', label: "Not Others With These Abilities (Heal Bell: Soundproof)", type: 'ref', ref_kind: 'ability', multiple: true },
      { id: 'log_text', label: 'Log Message Override', type: 'string', placeholder: 'e.g. [name] cured status!' }
    ]
  },
  {
    id: 'restore_lowered_stats',
    label: 'Restore Lowered Stats (White Herb)',
    parameters: [
      { id: 'target', label: 'Target', type: 'target_selector' }
    ]
  },
  {
    id: 'change_form',
    label: 'Change Form',
    parameters: [
      { id: 'target', label: 'Target', type: 'target_selector' },
      { id: 'toggle', label: 'Already in that form: change back (Hunger Switch)', type: 'boolean', default: false },
      { id: 'species_id', label: 'New Form Species ID', type: 'ref', ref_kind: 'species', placeholder: 'e.g. rotom-heat' },
      { id: 'form_suffix', label: 'Or: Suffix Added to the Base Species', type: 'string', placeholder: 'e.g. -busted' },
      { id: 'strip_suffix', label: 'Or: Suffix Taken Off the Base Species', type: 'string', placeholder: 'e.g. -meteor' },
      { id: 'revert', label: 'Or: Revert to the Base Form', type: 'select', options: ['False', 'True'] },
      { id: 'revert_on', label: 'Reverts On', type: 'select', options: ['Never', 'Faint', 'Switch Out', 'Faint or Switch Out'] },
      { id: 'hp_cost_percent', label: 'HP Cost (% of max HP)', type: 'number', min: 0, max: 100, default: 0 },
      { id: 'hp_change', label: 'Max HP Change Formula', type: 'dynamic_string', placeholder: 'e.g. 0' },
      { id: 'stats', label: 'Base Stat Overrides (JSON)', type: 'string', placeholder: 'e.g. {"speed": 130, "defense": 70}' },
      { id: 'types', label: 'Types', type: 'ref', ref_kind: 'type', multiple: true },
      { id: 'sprite_url', label: 'Sprite URL', type: 'string', placeholder: '/sprites/...' },
      { id: 'ability_id', label: 'New Ability (permanent form change, e.g. Tera Shift)', type: 'ref', ref_kind: 'ability', placeholder: 'e.g. tera-shell' },
      { id: 'log_text', label: 'Log Text Override', type: 'string', placeholder: '[name] transformed!' }
    ]
  },
  {
    id: 'copy_ability',
    label: 'Copy Ability',
    parameters: [
      { id: 'target_selector', label: 'Copy From', type: 'select', options: ['opponent', 'ally', 'fainted_ally'] }
    ]
  },

  {
    id: 'damage_on_ko',
    label: 'Innards Out Recoil (HP Lost on KO)',
    parameters: []
  },
  {
    id: 'display_badge',
    label: 'Display Log Badge',
    parameters: [
      { id: 'text', label: 'Badge Text', type: 'string', placeholder: 'e.g. [name] activated!' },
      { id: 'amount', label: 'Embed Amount', type: 'dynamic_string', placeholder: 'Formula...' }
    ]
  },
  {
    id: 'download_boost',
    label: 'Download Stat Boost',
    parameters: []
  },
  {
    id: 'frisk_opponents',
    label: 'Frisk Opponents',
    parameters: []
  },
  {
    id: 'pickpocket_steal',
    label: 'Steal the Other Side\'s Item (Pickpocket, Magician, Thief)',
    parameters: [{ id: 'log_text', label: 'Log ([name], [ability], [item], [target])', type: 'string' }, { id: 'discard', label: 'Knock It Off Instead (Knock Off)', type: 'boolean', default: false }, { id: 'swap', label: 'Trade Items Instead (Trick)', type: 'boolean', default: false }, { id: 'item_kind', label: 'Only This Kind of Item', type: 'select', options: ['Any', 'Berry', 'Berry or Gem'], default: 'Any' }, { id: 'eat', label: 'The User Eats the Berry (Bug Bite, Pluck; with Knock Off)', type: 'boolean', default: false }]
  },
  {
    id: 'copy_ally_stat_stages',
    label: 'Copy Ally Stat Stages (Costar)',
    parameters: []
  },
  {
    id: 'imposter_transform',
    label: 'Imposter Transform',
    parameters: []
  },
  {
    id: 'contact_recoil',
    label: 'Contact Recoil Damage',
    parameters: [
      { id: 'percent', label: 'Percent Recoil (%)', type: 'number', min: 1, max: 100, default: 12 }
    ]
  },
  {
    id: 'forewarn_reveal',
    label: 'Forewarn Reveal (strongest foe move)',
    parameters: [
      { id: 'log_text', label: 'Log/Badge Text', type: 'string', placeholder: 'e.g. 🔮 [name] was alerted to [move]!' }
    ]
  },
  {
    id: 'anticipation_shudder',
    label: 'Anticipation Shudder',
    parameters: [
      { id: 'log_text', label: 'Log/Badge Text', type: 'string', placeholder: 'e.g. 😰 [name] shuddered with Anticipation!' },
      { id: 'check_super_effective', label: 'Check Super Effective Moves', type: 'select', options: ['True', 'False'], default: 'True' },
      { id: 'check_ohko', label: 'Check OHKO Moves', type: 'select', options: ['True', 'False'], default: 'True' },
      { id: 'check_self_destruct', label: 'Check Self-Destruct/Explosion Moves', type: 'select', options: ['True', 'False'], default: 'False' },
      { id: 'custom_move_names', label: 'Also These Moves', type: 'ref', ref_kind: 'move', multiple: true },
      { id: 'custom_move_types', label: 'Also Moves of These Types', type: 'ref', ref_kind: 'type', multiple: true }
    ]
  },
  {
    id: 'disable_move',
    label: 'Disable Move',
    parameters: [
      { id: 'target', label: 'Target', type: 'target_selector' }
    ]
  },
  {
    id: 'heal_percent',
    label: 'Heal Percent of Max HP',
    parameters: [
      { id: 'target', label: 'Target', type: 'target_selector' },
      { id: 'percent', label: 'Percent (%)', type: 'number', min: 0, max: 100, default: 33 },
      { id: 'log_text', label: 'Log Message Override', type: 'string', placeholder: 'e.g. [name] restored health!' }
    ]
  },
  {
    id: 'truant_alternate',
    label: 'Truant Turn Alternation',
    parameters: []
  },
  {
    id: 'block_move',
    label: 'Block Move Execution',
    parameters: [
      { id: 'log_text', label: 'Log Message Override', type: 'string', placeholder: 'e.g. [name] is loafing around!' }
    ]
  },
  {
    id: 'reset_stat_stages',
    label: 'Reset Stat Stages',
    parameters: [
      { id: 'target', label: 'Target', type: 'target_selector' },
      { id: 'log_text', label: 'Log Message Override', type: 'string', placeholder: 'e.g. [name]\'s stats were reset!' }
    ]
  },
  {
    id: 'boost_highest_stat',
    label: 'Boost Highest Effective Stat',
    parameters: [
      { id: 'target', label: 'Target', type: 'target_selector' },
      { id: 'stages', label: 'Stages', type: 'number', min: -6, max: 6, default: 1 }
    ]
  },
  {
    id: 'block_item_effect',
    label: 'Block Item Effect',
    parameters: [
      { id: 'item_tag', label: 'Item Tag', type: 'string', placeholder: 'e.g. berry' },
      { id: 'item', label: 'Specific Item ID', type: 'string', placeholder: 'e.g. sitrus-berry' }
    ]
  },
  {
    id: 'bypass_status_immunity',
    label: 'Bypass Status Immunity',
    parameters: [
      { id: 'status', label: 'Status', type: 'ref', ref_kind: 'status', placeholder: 'e.g. poison' },
      { id: 'bypass_type', label: 'Bypassed Types (Corrosion: Steel, Poison)', type: 'ref', ref_kind: 'type', multiple: true }
    ]
  },
  {
    id: 'copy_move_by_flag',
    label: 'Copy Move By Flag',
    parameters: [
      { id: 'move_flag', label: 'Move Flag', type: 'string', placeholder: 'e.g. dance' }
    ]
  },
  {
    id: 'damage_shield',
    label: 'Damage Shield',
    parameters: [
      { id: 'state_field', label: 'Used-Up Flag (empty: limit it with conditions)', type: 'string', placeholder: 'e.g. disguise_busted' },
      { id: 'recoil_percent', label: 'Recoil Percent (%)', type: 'number', min: 0, max: 100, default: 12 },
      { id: 'blocked_categories', label: 'Blocked Categories', type: 'string', placeholder: 'e.g. physical, special' },
      { id: 'log_text', label: 'Log Text Override', type: 'string', placeholder: "[name]'s [ability] took the hit and broke!" }
    ]
  },
  {
    id: 'trap_opponents',
    label: 'Trap Opponents',
    parameters: []
  },
  // Turn effects for statuses and abilities
  { id: 'skip_turn', label: 'Skip Turn (status checks)', parameters: [] },
  { id: 'confusion_self_damage', label: 'Confusion Self-Damage', parameters: [{ id: 'target', label: 'Target', type: 'target_selector' }] },
  { id: 'leech_hp', label: 'Drain HP to Whoever Caused This Status (Leech Seed)', parameters: [{ id: 'amount', label: 'Amount (of max HP)', type: 'dynamic_string', default: '1/8' }] },
  { id: 'prevents_switch', label: 'Holder Cannot Switch While Its Source Is In (binding status)', parameters: [] },
  { id: 'extend_status_duration', label: 'Statuses This Holder Causes Last Longer (Grip Claw)', parameters: [{ id: 'status', label: 'Status', type: 'ref', ref_kind: 'status', placeholder: 'e.g. partially trapped' }, { id: 'turns', label: 'Turns', type: 'number', default: 8 }] },
  { id: 'set_status_value', label: 'Statuses This Holder Causes Start With a Number (Binding Band)', parameters: [{ id: 'status', label: 'Status', type: 'ref', ref_kind: 'status', placeholder: 'e.g. partially trapped' }, { id: 'field', label: 'Field ([status.field] in its rules)', type: 'string', placeholder: 'e.g. divisor' }, { id: 'value', label: 'Value', type: 'number', default: 6 }] },
  { id: 'catch_multiplier', label: 'Poké Ball: Catch Rate Multiplier (on When It Is Thrown; the last one whose conditions hold wins)', parameters: [{ id: 'multiplier', label: 'Multiplier or formula (Great Ball 1.5; Timer Ball min(4, 1 + ([battle.turn] - 1) * 1229/4096); [user] = the wild Pokémon, [target] = the thrower\'s)', type: 'string', default: '1.5' }] },
  { id: 'catch_rate_modifier', label: 'Poké Ball: Add To the Catch Rate (before multipliers; Heavy Ball; all matching rules add up)', parameters: [{ id: 'amount', label: 'Amount or formula (Heavy Ball: -20 * ([user.weight] < 100) + ...)', type: 'string', default: '20' }] },
  { id: 'auto_catch', label: 'Poké Ball: Always Catches (Master Ball)', parameters: [] },
  { id: 'skip_charge_turn', label: 'Two-Turn Moves Skip Their Charge Turn (Power Herb)', parameters: [{ id: 'consume', label: 'Used up (items only)', type: 'boolean', default: true }, { id: 'log_text', label: 'Log ([name], [source])', type: 'string' }] },
  { id: 'inflicted_status_turns', label: "Move: Statuses It Inflicts Last This Long (Axe Kick confusion 3-5, Psychic Noise Heal Block 2)", parameters: [{ id: 'status', label: 'Status', type: 'ref', ref_kind: 'status' }, { id: 'duration', label: 'Turns (fixed)', type: 'number', min: 1, max: 20 }, { id: 'duration_min', label: 'Or the DM rolls from', type: 'number', min: 1, max: 20 }, { id: 'duration_max', label: 'to', type: 'number', min: 1, max: 20 }] },
  { id: 'status_countdown_multiplier', label: 'A Counting-Down Status Ends Faster (Early Bird: sleep x2)', parameters: [{ id: 'status', label: 'Status (sleep, confusion)', type: 'ref', ref_kind: 'status' }, { id: 'multiplier', label: 'Turns Counted Per Move', type: 'number', min: 1, max: 10, default: 2 }] },
  { id: 'switch_out_below_hp', label: 'Switch Out When Damage Drops HP to or Below a Line (Emergency Exit, Wimp Out)', parameters: [{ id: 'threshold', label: 'At HP (%)', type: 'number', min: 1, max: 99, default: 50 }] },
  { id: 'cannot_miss', label: "Moves Can't Miss and Reach Semi-Invulnerable Targets (No Guard)", parameters: [{ id: 'applies_to', label: 'Which Moves', type: 'select', options: ['Both', 'Own Moves', 'Moves Against It'], default: 'Both' }] },
  { id: 'type_guard', label: "Shield Pokémon of a Type on the Holder's Side, Itself Included (Flower Veil)", parameters: [{ id: 'type', label: 'Type', type: 'ref', ref_kind: 'type', default: 'grass' }, { id: 'stat_drops', label: 'From stat drops by others', type: 'boolean', default: true }, { id: 'statuses', label: 'From major statuses and Yawn', type: 'boolean', default: true }] },
  { id: 'side_stat_multiplier', label: "Multiply a Stat of the Holder and Its Allies (Flower Gift)", parameters: [{ id: 'stat', label: 'Stat', type: 'select', options: ['Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed'] }, { id: 'multiplier', label: 'Multiplier', type: 'number', min: 0.1, max: 10, default: 1.5, step: 0.05 }, { id: 'weather', label: "Only in This Weather (as the boosted Pokémon feels it)", type: 'ref', ref_kind: 'weather' }] },
  { id: 'moody_trigger', label: 'Moody Stat Shuffle', parameters: [{ id: 'target', label: 'Target', type: 'target_selector' }] },
  // Passive properties the engine reads (put them on a 'passive' rule)
  { id: 'cannot_be_copied', label: 'Cannot Be Copied (Trace, Receiver...)', parameters: [] },
  { id: 'suppress_secondary_effects', label: 'No Secondary Effects on Own Attacks (Sheer Force)', parameters: [] },
  { id: 'secondary_chance_multiplier', label: 'Multiply Secondary Effect Chance (Serene Grace)', parameters: [{ id: 'multiplier', label: 'Multiplier', type: 'number', default: 2 }] },
  { id: 'suppress_field_abilities', label: 'Suppress Other Abilities on the Field (Neutralizing Gas)', parameters: [] },
  { id: 'unsuppressable', label: 'Cannot Be Suppressed or Overwritten (Battle Bond)', parameters: [] },
  { id: 'modify_priority', label: 'Modify Move Priority (gate with conditions: Prankster, Gale Wings, Triage, Grassy Glide)', parameters: [{ id: 'amount', label: 'Amount', type: 'number', default: 1 }, { id: 'immune_type', label: "Foes of This Type Ignore the Boosted Move (Prankster: Dark; Status moves only)", type: 'ref', ref_kind: 'type' }] },
  { id: 'move_override', label: 'Override Move Power / Hits (gate with conditions)', parameters: [{ id: 'base_power', label: 'Base Power (a number or formula, e.g. [move.base_power] * 2)', type: 'dynamic_string' }, { id: 'hits', label: 'Fixed Hits', type: 'number' }] },
  { id: 'multi_hit_min', label: 'Minimum Hits for 2-5 and 10 Hit Moves (Loaded Dice)', parameters: [{ id: 'min_hits', label: 'Min Hits', type: 'number', default: 4 }] },
  { id: 'multi_hit_max', label: 'Multi-Hit Moves Always Hit the Most Times (Skill Link)', parameters: [] },
  { id: 'suppress_ability', label: 'Suppress Holder\'s Ability (status, e.g. Gastro Acid)', parameters: [] },
  { id: 'berry_pinch_threshold', label: 'Eat 25% Pinch Berries Earlier (Gluttony)', parameters: [{ id: 'threshold', label: 'At HP (%)', type: 'number', default: 50 }] },
  { id: 'take_used_item', label: "With No Item, Take One Another Pokémon Used Up This Turn (Pickup; at turn end)", parameters: [{ id: 'log_text', label: 'Log ([name], [ability], [item])', type: 'string' }] },
  { id: 'eat_berry_later', label: 'Eat the Berry Again at the End of Next Turn (Cud Chew; on After It Eats a Berry)', parameters: [{ id: 'residual_order', label: 'Order Slot (Cud Chew 28)', type: 'number', min: 1, max: 30 }, { id: 'residual_sub', label: 'Sub-Order (Cud Chew 2)', type: 'number', min: 0, max: 20 }, { id: 'log_text', label: 'Log When Saved ([name], [ability], [item])', type: 'string' }, { id: 'eat_text', label: 'Log When Eaten Again', type: 'string' }] },
  { id: 'berry_effect_multiplier', label: "Multiply the Holder's Berry Effects (Ripen x2: heals, boosts, resist berries halve twice)", parameters: [{ id: 'multiplier', label: 'Multiplier', type: 'number', min: 1, max: 10, default: 2 }] },
  { id: 'always_critical', label: 'Always Critical Hit', parameters: [] },
  { id: 'boost_critical_stage', label: 'Raise Critical-Hit Stage (Scope Lens, Super Luck; on a status: Focus Energy)', parameters: [{ id: 'stages', label: 'Stages', type: 'number', default: 1 }] },
  { id: 'copied_with_boosts', label: 'Status: Copied Along With Stat Changes (Focus Energy: Psych Up, Transform)', parameters: [] },
  { id: 'focus_critical_rate', label: 'Critical-Hit Stage +2 (Leek, Lucky Punch)', parameters: [] },
  { id: 'bypass_hazard', label: 'Ignore Entry Hazard', parameters: [{ id: 'hazard', label: 'Hazard', type: 'ref', ref_kind: 'hazard' }] },
  { id: 'status_immunity_all', label: 'Immune to All Major Statuses and Yawn', parameters: [{ id: 'protects_allies', label: 'Also protects allies (Aroma Veil, Sweet Veil)', type: 'boolean', default: false }] },
  { id: 'block_status', label: 'Block Status', parameters: [{ id: 'status', label: 'Status (or "all")', type: 'string' }, { id: 'protects_allies', label: 'Also protects allies (Aroma Veil, Sweet Veil)', type: 'boolean', default: false }] },
  { id: 'ignore_stat_drops', label: 'Ignore Stat Drops', parameters: [{ id: 'stat', label: 'Stat (or "all")', type: 'string' }] },
  { id: 'ignore_stat_stages', label: 'Ignore Stat Stages', parameters: [] },
  { id: 'powder_immunity', label: 'Powder Move Immunity', parameters: [] },
  { id: 'can_bypass_trapping', label: 'Can Always Switch Out', parameters: [] },
  { id: 'spread_ability', label: "Contact Attacker Gets the Holder's Ability (Mummy) / Swaps (Wandering Spirit)", parameters: [{ id: 'mode', label: 'Mode', type: 'select', options: ['give', 'swap'], default: 'give' }] },
  { id: 'block_healing', label: 'Can\'t Be Healed (Heal Block)', parameters: [] },
  { id: 'infiltrates', label: "Moves Go Through Substitute (Infiltrator)", parameters: [] },
  { id: 'contact_ignores_protect', label: "Contact Moves Go Through Protect (Unseen Fist)", parameters: [] },
  { id: 'intimidate_reaction', label: 'When Intimidated, Raise a Stat (Rattled; Adrenaline Orb: even if blocked, used up)', parameters: [{ id: 'stat', label: 'Stat', type: 'string', default: 'Speed' }, { id: 'stages', label: 'Stages', type: 'number', default: 1 }, { id: 'even_if_blocked', label: 'Even If the Drop Is Blocked', type: 'boolean', default: false }, { id: 'consume', label: 'Used Up (Held Item)', type: 'boolean', default: false }] },
  { id: 'protect_ability', label: "Held Item: The Holder's Ability Can't Be Changed, Suppressed or Ignored (Ability Shield)", parameters: [] },
  { id: 'negate_type_immunity', label: "Held Item: The Holder's Types Give No Immunities (Ring Target)", parameters: [] },
  { id: 'mirror_armor', label: "Stat Drops From Others Bounce Back to Them (Mirror Armor)", parameters: [] },
  { id: 'opportunist', label: "Copy Foes' Stat Rises (Opportunist / Mirror Herb)", parameters: [{ id: 'consume', label: 'Use Up the Held Item After Copying', type: 'boolean', default: false }] },
  { id: 'synchronize', label: 'Pass Burn / Paralysis / Poison Back to Whoever Caused It (Synchronize)', parameters: [] },
  { id: 'add_status_on_inflict', label: "When the Holder's Move Inflicts a Status, Add Another (Poison Puppeteer)", parameters: [{ id: 'status', label: 'Inflicted Status', type: 'string', placeholder: 'e.g. poison' }, { id: 'add_status', label: 'Also Inflict', type: 'string', placeholder: 'e.g. Confused' }] },
  { id: 'pass_status_back', label: 'Pass a Status Back to Whoever Caused It (Destiny Knot: infatuation)', parameters: [{ id: 'status', label: 'Status', type: 'string', placeholder: 'e.g. attract' }] },
  { id: 'pressure', label: "Foes' Moves at the Holder Use 1 More PP (Pressure)", parameters: [] },
  { id: 'sticky_hold', label: "Holder's Item Can't Be Taken (Sticky Hold)", parameters: [] },
  { id: 'liquid_ooze', label: 'Draining the Holder Hurts the Drainer (Liquid Ooze)', parameters: [] },
  { id: 'recoil_immunity', label: 'No Recoil Damage (Rock Head)', parameters: [] },
  { id: 'suppress_own_item', label: "Holder's Own Item Has No Effect (Klutz; Embargo as a status)", parameters: [] },
  { id: 'ignores_klutz', label: 'Item Still Works Under Klutz (Macho Brace, Power items)', parameters: [] },
  { id: 'moves_last', label: 'Moves Last in Its Bracket (Stall, Lagging Tail)', parameters: [] },
  { id: 'moves_first_in_bracket', label: 'Moves First in Its Bracket (Quick Claw, Custap Berry)', parameters: [{ id: 'chance', label: 'Chance (%, rolled by the DM)', type: 'number', default: 100 }, { id: 'consume', label: 'Eats the held berry (Custap)', type: 'boolean', default: false }] },
  { id: 'modify_accuracy', label: 'Multiply Move Accuracy (event owner: Attacker = own moves, Target = moves at the holder, Attacker Side = allies\' moves too)', parameters: [{ id: 'multiplier', label: 'Multiplier (number or fraction, e.g. 5325/4096)', type: 'string', default: '5325/4096' }] },
  { id: 'set_accuracy', label: 'Move Accuracy Becomes (on a move: Thunder in rain; on a holder: moves aimed at it, Wonder Skin)', parameters: [{ id: 'accuracy', label: "Accuracy (% or 'always')", type: 'string', default: 'always' }] },
  { id: 'ignore_type_immunity', label: 'Own Moves of These Types Hit Immune Types (Scrappy: normal,fighting)', parameters: [{ id: 'move_types', label: 'Move Types', type: 'ref', ref_kind: 'type', multiple: true }] },
  { id: 'ignore_evasion', label: 'Ignore Targets\' Evasion Stages (Keen Eye)', parameters: [] },
  { id: 'mold_breaker_immune', label: 'Not Bypassed by Mold Breaker (auras)', parameters: [] },
  { id: 'draining_boost', label: 'Boost Draining Heals (Big Root)', parameters: [{ id: 'multiplier', label: 'Multiplier', type: 'number', default: 1.3 }] },
  { id: 'is_grounded', label: 'Always Grounded', parameters: [] },
  { id: 'scale_by_stat', label: "Attack With the User's Other Stat (Body Press)", parameters: [{ id: 'stat', label: 'Stat', type: 'select', options: ['attack', 'defense', 'special-attack', 'special-defense', 'speed'] }] },
  { id: 'override_defending_stat', label: 'Hit the Target\'s Other Defense', parameters: [{ id: 'stat', label: 'Stat', type: 'select', options: ['defense', 'special-defense'] }] },
  { id: 'use_target_offense', label: "Attack With the Target's Own Attack and Stages (Foul Play)", parameters: [] },
  { id: 'crash_damage', label: "User Crashes When the Move Hits No One (High Jump Kick; Magic Guard prevents it)", parameters: [{ id: 'fraction', label: 'Share of Max HP Lost', type: 'string', default: '1/2' }] },
  { id: 'ignore_defense_stages', label: "Ignore the Target's Defense Stat Stages (Sacred Sword)", parameters: [] },
  // Field (room / terrain / weather) properties
  { id: 'reverse_speed_order', label: 'Reverse Speed Order', parameters: [] },
  { id: 'priority_immunity', label: 'Foes\' Priority Moves Fail Against the Holder (Psychic Terrain; gate with check_grounded)', parameters: [] },
  { id: 'suppress_held_items', label: 'Suppress Held Items', parameters: [] },
  { id: 'choice_lock', label: 'Lock Into First Move (Choice)', parameters: [] },
  { id: 'swap_defenses', label: 'Swap Defense and Sp. Def', parameters: [] },
  { id: 'counts_as', label: 'Weather Counts As', parameters: [{ id: 'weather', label: 'Weather', type: 'ref', ref_kind: 'weather' }] },
  { id: 'lock_move', label: 'Move: Locks the User Into It for Several Turns (Outrage 2-3 then confusion; Rollout 5, [user.lock_hits]); a miss ends it', parameters: [{ id: 'min_turns', label: 'Fewest Turns', type: 'number', default: 2 }, { id: 'max_turns', label: 'Most Turns (the DM rolls between)', type: 'number', default: 3 }, { id: 'confuse_after', label: 'Confused When It Runs Out', type: 'boolean', default: false }] },
  { id: 'locks_move', label: "Status: The Holder Must Keep Using the Move It Started With (the status's move; Uproar) Until the Status Ends; No PP After the First", parameters: [] },
  { id: 'block_status_field', label: 'Status / Ability / Item: Nobody on the Field Can Get This Status While the Holder Is Out (Uproar: sleep, Rest and Yawn included)', parameters: [{ id: 'status', label: 'Status', type: 'string', default: 'sleep' }, { id: 'log_text', label: 'Log ([name] = the one it stops)', type: 'string', placeholder: "😠 [name] can't sleep in the uproar!" }] },
  { id: 'stall_counter', label: 'Move: Used Again While Its Counter Status Is Up, It Works Only on a 1-in-Counter Roll (x3 each time, max 729; Ally Switch, like Protect)', parameters: [{ id: 'counter_status', label: 'Counter Status (lasts to the end of the next turn)', type: 'string', placeholder: 'Ally Switch' }, { id: 'needs_others_to_act', label: 'Also Fails When Nobody Is Left to Act (Protect)', type: 'boolean', default: false }] },
  { id: 'swap_with_ally', label: "Move: The User Trades Places With Its Ally; Later Moves Aimed at Either Slot Follow the Slot (Ally Switch; fails without an ally)", parameters: [] },
  { id: 'revive', label: 'Revive a Fainted Pokémon (Bag: Revive, Max Revive; does nothing to one that has not fainted)', parameters: [{ id: 'target', label: 'Who', type: 'target_selector' }, { id: 'hp_percent', label: 'HP Back (% of max HP, rounded down)', type: 'number', default: 50 }, { id: 'log_text', label: 'Log ([name], [amount])', type: 'string' }] },
  { id: 'revive_party_member', label: "Move: Revive a Fainted Party Member the Trainer Picks (Revival Blessing; fails if none has fainted)", parameters: [{ id: 'hp_percent', label: 'HP Back (% of max HP, rounded down)', type: 'number', default: 50 }, { id: 'log_text', label: 'Log ([name] = the revived one)', type: 'string', placeholder: '✨ [name] was revived and is ready to fight again!' }] },
  { id: 'redirect_moves', label: "Draws the Foes' Single-Target Moves (Follow Me; Rage Powder: powder only)", parameters: [{ id: 'powder', label: 'Not for Powder-Immune Attackers (Rage Powder)', type: 'boolean', default: false }] },
  { id: 'track_target', label: 'Moves Ignore Redirection (Stalwart, Propeller Tail, Snipe Shot)', parameters: [] },
  { id: 'imprison_moves', label: "Foes Can't Use Moves the Holder Knows (Imprison)", parameters: [] },
  { id: 'always_hit', label: 'Moves Aimed at the Holder Always Hit (Minimize: gate with a move flag; Glaive Rush)', parameters: [] },
  { id: 'category_by_stat', label: "Move: Physical If the User's Attack Beats Its Sp. Atk (Tera Blast, Photon Geyser; mode Damage: whichever hits this target harder, Shell Side Arm)", parameters: [{ id: 'mode', label: 'Compare', type: 'select', options: ['Stats', 'Damage'], default: 'Stats' }] },
  { id: 'modify_target', label: 'Move: Aims at Other Targets (Tera Starstorm as Terapagos-Stellar: all foes)', parameters: [{ id: 'target', label: 'Targets', type: 'select', options: ['all-opponents', 'all-other-pokemon'], default: 'all-opponents' }] },
  { id: 'eject_on_hit', label: "Held Item: When a Foe's Move Hurts the Holder, the Holder Switches Out (Eject Button) or the Attacker Is Dragged Out (Red Card)", parameters: [{ id: 'who', label: 'Who Leaves', type: 'select', options: ['self', 'attacker'], default: 'self' }] },
  { id: 'ignore_weather', label: "The Holder Doesn't Feel These Weathers (Utility Umbrella: Sun, Rain)", parameters: [{ id: 'weathers', label: 'Weathers', type: 'ref', ref_kind: 'weather', multiple: true }] },
  { id: 'split_hp', label: "Move: The User and the Target Share Their HP Evenly (Pain Split)", parameters: [] },
  { id: 'average_stats', label: 'Move: The User and the Target Average These Stats Until They Switch Out (Guard Split, Power Split)', parameters: [{ id: 'target', label: 'With', type: 'target_selector' }, { id: 'stats', label: 'Stats (comma list)', type: 'string', placeholder: 'defense,special-defense' }, { id: 'log_text', label: 'Log ([name], [target])', type: 'string' }] },
  { id: 'deduct_pp', label: "Cut PP From the Target's Last Move (Spite 4, Eerie Spell 3)", parameters: [{ id: 'target', label: 'Whose', type: 'target_selector' }, { id: 'amount', label: 'PP', type: 'number', default: 4 }, { id: 'fail_without', label: 'Say "But it failed!" When There Is Nothing to Cut', type: 'boolean', default: false }] },
  { id: 'leave_one_hp', label: "Move: Can't KO, Leaves the Target at 1 HP (False Swipe)", parameters: [] },
  { id: 'copy_last_move', label: "Move: Replace This Move With the Target's Last Move (Mimic: until switch-out; Sketch: for good)", parameters: [{ id: 'fail_flag', label: "Fails on Moves With This Flag", type: 'string', placeholder: 'failmimic' }, { id: 'permanent', label: 'Keep It for Good (Sketch)', type: 'boolean', default: false }] },
  { id: 'copy_stat_stages', label: "Move: The User Copies the Target's Stat Changes (Psych Up)", parameters: [] },
  { id: 'lock_on', label: "Move: The User's Moves on This Target Can't Miss Until the End of the Next Turn (Lock-On)", parameters: [{ id: 'log_text', label: 'Log ([name], [target])', type: 'string' }] },
  { id: 'roll_power', label: "Move: The Table Rolls Its Power (Present; 'heal' = no damage, gate a heal with check_rolled_power)", parameters: [{ id: 'choices', label: 'Choices (value:percent, ...)', type: 'string', placeholder: '40:40, 80:30, 120:10, heal:20' }] },
  { id: 'reorder_target', label: "Move: The Target's Action This Turn Moves Right After the User's (After You) or to the End (Quash)", parameters: [{ id: 'position', label: 'Where', type: 'select', options: ['Next', 'Last'], default: 'Next' }] },
  { id: 'delay_attack', label: "Move: Hits the Target's Slot Later Instead of Now, Whoever Is There Then (Future Sight; fails while one is pending there)", parameters: [{ id: 'turns', label: 'Turns Later (2 = end of the turn after next)', type: 'number', default: 2 }, { id: 'log_text', label: 'Log ([name])', type: 'string' }] },
  { id: 'charge_status', label: 'Move: The User Gets This Status as the Turn Starts, Before Any Move (Beak Blast)', parameters: [{ id: 'status_name', label: 'Status', type: 'string', placeholder: 'Beak Blast' }, { id: 'log_text', label: 'Log ([name])', type: 'string' }] },
  { id: 'invert_stat_stages', label: "Invert the Target's Stat Changes (Topsy-Turvy)", parameters: [] },
  { id: 'eject_on_drop', label: 'Held Item: When a Stat of the Holder Is Lowered, It Switches Out After the Move (Eject Pack)', parameters: [{ id: 'except_moves', label: 'Not After These Moves (Parting Shot)', type: 'ref', ref_kind: 'move', multiple: true }] },
  { id: 'disable_status_moves', label: "Holder Can't Use Status Moves (Assault Vest)", parameters: [{ id: 'except', label: 'Except These Moves (Me First)', type: 'ref', ref_kind: 'move', multiple: true }] },
  { id: 'field_counter', label: 'Move: Field Counter That Rises Each Turn It Is Used in a Row ([field.<name>]; Echoed Voice)', parameters: [{ id: 'name', label: 'Counter Name', type: 'string', placeholder: 'echoed_voice' }, { id: 'max', label: 'Highest Value', type: 'number', default: 5 }] },
  { id: 'call_forward', label: 'Move: The Next Queued Use of a Move Goes Right After This One (Round)', parameters: [{ id: 'move', label: 'Move(s)', type: 'ref', ref_kind: 'move', multiple: true }] },
  { id: 'combo_move', label: 'Move: Waits for an Ally Using a Partner Move, Which Then Combines (combo_source; Pledges)', parameters: [{ id: 'partners', label: 'Partner Moves', type: 'ref', ref_kind: 'move', multiple: true }] },
  { id: 'force_stab', label: 'Move: Always Gets STAB (Pledge combination)', parameters: [] },
  { id: 'modify_weight', label: 'Weight: Passive Multiplier (Heavy Metal 2, Light Metal / Float Stone 1/2) or a Change in kg (Autotomize -100)', parameters: [{ id: 'target', label: 'Whose (for a change)', type: 'target_selector' }, { id: 'multiplier', label: 'Multiplier (passive)', type: 'string', placeholder: 'e.g. 2 or 1/2' }, { id: 'amount', label: 'Change in kg (until it switches out)', type: 'number' }] },
  { id: 'resist_at_full_hp', label: 'At Full HP, Every Damaging Move Is Not Very Effective (Tera Shell)', parameters: [] },
  { id: 'neutralize_weakness', label: 'Weather: Moves Super Effective on a Type Are Neutral on It (Strong Winds)', parameters: [{ id: 'type', label: 'Type', type: 'string', default: 'Flying' }] },
  { id: 'multiply_base_power', label: 'Multiply Move Base Power (terrain; gate with conditions)', parameters: [{ id: 'multiplier', label: 'Multiplier (number or fraction, e.g. 5325/4096)', type: 'string', default: '1.3' }] },
  // Move mechanics (on a move's own rules; the move executor reads them)
  { id: 'multi_hit_move', label: 'Multi-Hit Move', parameters: [{ id: 'min_hits', label: 'Min Hits', type: 'number', default: 2 }, { id: 'max_hits', label: 'Max Hits', type: 'number', default: 5 }] },
  { id: 'boost_random_stat', label: 'Raise a Random Stat (the table picks; Starf Berry, Acupressure)', parameters: [{ id: 'target', label: 'Target', type: 'target_selector' }, { id: 'stages', label: 'Stages', type: 'number', default: 2 }, { id: 'include_accuracy_evasion', label: 'Accuracy and evasion too; fails if all are at +6 (Acupressure)', type: 'boolean', default: false }, { id: 'berry_effect', label: 'Berry Effect (scaled by Ripen-style abilities)', type: 'boolean', default: false }] },
  { id: 'multi_accuracy', label: 'Each Hit Rolls Accuracy; a Miss Ends the Move (Triple Kick)', parameters: [{ id: 'escalating_power', label: 'Power x Hit Number (Triple Kick, Triple Axel)', type: 'boolean', default: false }] },
  { id: 'charge_move', label: 'Two-Turn Charge Move', parameters: [{ id: 'charge_turns', label: 'Charge Turns', type: 'number', default: 1 }, { id: 'semi_invulnerable', label: 'Semi-Invulnerable State', type: 'string' }, { id: 'stat_boost', label: 'Raises on the Charge Turn, Even With Power Herb (Meteor Beam)', type: 'select', options: ['', 'special-attack', 'defense'] }, { id: 'bypass_weather', label: 'No Charge Turn in This Weather (Solar Beam: sun)', type: 'string' }, { id: 'charge_message', label: 'Charge Message', type: 'string' }] },
  { id: 'recharge_move', label: 'Must Recharge Next Turn', parameters: [] },
  { id: 'ohko_move', label: 'One-Hit KO Move', parameters: [{ id: 'base_accuracy', label: 'Base Accuracy', type: 'number', default: 30 }] },
  { id: 'fixed_damage_move', label: 'Fixed Damage Move', parameters: [{ id: 'damage_type', label: 'Damage Type', type: 'select', options: ['flat', 'level_scaled', 'half_target_hp', 'match_hp', 'user_hp', 'psywave', 'returned_hit'] }, { id: 'value', label: 'Value (flat)', type: 'number' }, { id: 'category', label: 'Returned Hit: Category (Counter physical, Mirror Coat special)', type: 'select', options: ['any', 'physical', 'special'] }, { id: 'multiplier', label: 'Returned Hit: Multiplier', type: 'number', default: 2 }] },
  { id: 'self_destruct_move', label: 'User Faints', parameters: [{ id: 'when', label: 'When (PS selfdestruct: always = before the hit, Explosion; ifHit = once it connects, Final Gambit / Memento)', type: 'select', options: ['always', 'ifHit'], default: 'always' }] },
  { id: 'recoil_half_hp_move', label: 'User Loses Half Max HP', parameters: [] },
  { id: 'call_own_move', label: 'Use Another Move the Table Picks (Sleep Talk, Metronome, Copycat)', parameters: [{ id: 'from', label: 'Picked From', type: 'select', options: ['Own', 'Any', 'Party', 'Last Used'] }, { id: 'require_flag', label: 'Only Moves With This Flag (Any)', type: 'string', placeholder: 'e.g. metronome' }, { id: 'requires_status', label: 'Only While (status)', type: 'string', placeholder: 'e.g. sleep' }, { id: 'exclude_flags', label: 'Never Picks Moves With These Flags', type: 'string', placeholder: 'e.g. nosleeptalk, charge' }] },
  { id: 'instruct_target', label: 'The Target Uses Its Last Move Again (Instruct)', parameters: [] },
  { id: 'pivot_move', label: 'Switch Out After Use (U-turn; Baton Pass; Shed Tail with a Substitute rule)', parameters: [{ id: 'pass_stat_stages', label: 'Hand on stat changes and volatiles (Baton Pass)', type: 'boolean', default: false }, { id: 'pass_substitute', label: 'Hand on the substitute (Baton Pass, Shed Tail)', type: 'boolean', default: false }] },
  { id: 'phaze_move', label: 'Force Target to Switch', parameters: [] },
  { id: 'bypass_protection', label: 'Bypasses Protect', parameters: [] },
  { id: 'bypass_semi_invulnerability', label: 'Hits Semi-Invulnerable Targets', parameters: [{ id: 'bypasses', label: 'State (flying, underground...)', type: 'string' }] },
  { id: 'scatter_hazard_move', label: 'Sets a Hazard on the Foe Side', parameters: [{ id: 'hazard', label: 'Hazard', type: 'ref', ref_kind: 'hazard' }, { id: 'max_layers', label: 'Max Layers (Spikes 3, Toxic Spikes 2)', type: 'number', min: 1, max: 9, default: 1 }] },
  { id: 'give_item_to_ally', label: 'Pass Own Item To An Ally That Used Up Its Own (Symbiosis)', parameters: [] },
  { id: 'add_hazard', label: 'Lay A Hazard Layer (Toxic Debris; outside a move)', parameters: [{ id: 'hazard', label: 'Hazard', type: 'ref', ref_kind: 'hazard' }, { id: 'max_layers', label: 'Max Layers', type: 'number', min: 1, max: 9, default: 1 }, { id: 'side', label: 'Side', type: 'select', options: ['Foe Side', 'User Side'], default: 'Foe Side' }] },
  { id: 'remove_hazards', label: 'Remove Entry Hazards (Rapid Spin, Defog)', parameters: [{ id: 'side', label: 'Side', type: 'select', options: ['User Side', 'Target Side', 'Both Sides'] }, { id: 'hazards', label: 'Which (none picked = all)', type: 'ref', ref_kind: 'hazard', multiple: true, all_option: true }, { id: 'log_text', label: 'Log Message Override', type: 'string' }] },
  { id: 'set_side_condition', label: 'Start a Side Condition (Tailwind)', parameters: [{ id: 'condition', label: 'Side Condition', type: 'ref', ref_kind: 'side_condition', placeholder: 'e.g. Tailwind' }, { id: 'turns', label: 'Turns (this one included)', type: 'number', min: 1, max: 20, default: 4 }, { id: 'side', label: 'Side', type: 'select', options: ['User Side', 'Target Side', 'Both Sides'] }, { id: 'requires_weather', label: 'Fails Unless One of These Weathers Is Up (Aurora Veil: hail)', type: 'ref', ref_kind: 'weather', multiple: true }, { id: 'value', label: 'Number It Keeps ([condition.value]; Wish: [user.max_hp] / 2)', type: 'dynamic_string' }, { id: 'log_text', label: 'Log Message Override', type: 'string' }] },
  { id: 'remove_side_conditions', label: 'Remove Side Conditions (Brick Break: screens; Defog)', parameters: [{ id: 'side', label: 'Side', type: 'select', options: ['Target Side', 'User Side', 'Both Sides'] }, { id: 'conditions', label: 'Which (none picked = all)', type: 'ref', ref_kind: 'side_condition', multiple: true, all_option: true }, { id: 'log_text', label: 'Log Message Override', type: 'string' }] },
  { id: 'move_fails', label: 'The Move Fails (gate with conditions; passive on the move: Belch, Fake Out)', parameters: [{ id: 'log_text', label: 'Log Message Override', type: 'string', placeholder: '❌ But it failed!' }, { id: 'before_pp', label: 'Checked Before PP Is Spent (Focus Punch)', type: 'boolean', default: false }] },
  { id: 'transform', label: 'Transform Into the Target (Transform)', parameters: [{ id: 'target', label: 'Into', type: 'target_selector' }] },
  { id: 'set_ability', label: 'Change Abilities (Worry Seed, Entrainment, Role Play, Skill Swap)', parameters: [{ id: 'target', label: 'Who Gets It', type: 'target_selector' }, { id: 'from', label: 'Which Ability', type: 'select', options: ['Ability', 'User', 'Target'] }, { id: 'ability', label: 'Ability (when Which = Ability)', type: 'string', placeholder: 'e.g. insomnia' }, { id: 'swap', label: 'Swap (the source gets the old one)', type: 'select', options: ['False', 'True'] }] },
  { id: 'restore_pp', label: 'Restore PP (Lunar Dance: all; Leppa Berry: an amount to one move)', parameters: [{ id: 'target', label: 'Whose', type: 'target_selector' }, { id: 'amount', label: 'Amount to One Move (empty: all PP)', type: 'number' }, { id: 'all_moves', label: 'Amount to Every Move (Elixir)', type: 'boolean', default: false }, { id: 'chosen_move', label: 'Amount to One Move the Trainer Picks (Bag: Ether)', type: 'boolean', default: false }, { id: 'berry_effect', label: 'Berry Effect (scaled by Ripen-style abilities)', type: 'boolean', default: false }, { id: 'log_text', label: 'Log Message Override', type: 'string' }] },
  { id: 'eat_berry', label: 'Make the Target(s) Eat Their Berry Now (Teatime)', parameters: [{ id: 'target', label: 'Who', type: 'target_selector' }] },
  { id: 'fling_item', label: "Throw the User's Held Item (Fling: the item's status, or the target eats a Berry)", parameters: [] },
  { id: 'restore_item', label: 'Get Back the Item It Last Used Up (Recycle)', parameters: [{ id: 'target', label: 'Who', type: 'target_selector' }, { id: 'log_text', label: 'Log ([name], [item])', type: 'string' }] },
  { id: 'set_type', label: "Change Types (Soak, Reflect Type, Forest's Curse, Conversion, Conversion 2)", parameters: [{ id: 'target', label: 'Whose', type: 'target_selector' }, { id: 'mode', label: 'How', type: 'select', options: ['Replace', 'Add', 'Copy Target', 'First Move', 'Resist Target Last Move'] }, { id: 'types', label: 'Type(s)', type: 'ref', ref_kind: 'type', multiple: true }, { id: 'log_text', label: 'Log Message Override', type: 'string' }] },
  { id: 'extra_weakness', label: 'Holder: Moves Of A Type Are Twice As Effective (Tar Shot: Fire; not through immunities)', parameters: [{ id: 'move_type', label: 'Move Type', type: 'ref', ref_kind: 'type' }] },
  { id: 'modify_type_effectiveness', label: 'Move: Its Own Type Matchups (Freeze-Dry: super effective on Water; Flying Press: also Flying)', parameters: [{ id: 'defender_type', label: 'On This Defending Type...', type: 'string', placeholder: 'water' }, { id: 'multiplier', label: '...It Counts As (x)', type: 'number', default: 2 }, { id: 'also_type', label: 'Also Count This Type\'s Matchup', type: 'string', placeholder: 'flying' }] },
  { id: 'protect_side', label: 'Protect This Side From the Move (Wide Guard; on a side condition, with conditions)', parameters: [{ id: 'log_text', label: 'Log Message Override', type: 'string', placeholder: '🛡️ Wide Guard protected [name]!' }] },
  { id: 'lets_status_moves_through', label: "Protection: Status Moves Get Through (King's Shield; passive on a '<Move> Protected' status)", parameters: [] },
  { id: 'broken_by_feint', label: 'Side Condition: Feint-Style Moves Break It (Wide Guard, Quick Guard, Crafty Shield, Mat Block)', parameters: [] },
  { id: 'swap_side_conditions', label: 'Swap Both Sides\' Hazards and Tailwind (Court Change)', parameters: [] },
  { id: 'swap_stats_move', label: 'Swap Stats (Power Trick, Speed Swap, Power Swap, Guard Swap, Heart Swap)', parameters: [{ id: 'swap_type', label: 'Swap', type: 'select', options: ['attack_defense', 'speed', 'attack_special_attack_stages', 'defense_special_defense_stages', 'all_stages'] }] },
  { id: 'substitute_move', label: 'Create a Substitute', parameters: [{ id: 'hp_cost_percent', label: 'HP Cost %', type: 'number', default: 25 }, { id: 'cost_rounding', label: 'Cost Rounding (Shed Tail: ceil)', type: 'select', options: ['floor', 'ceil'], default: 'floor' }, { id: 'sub_hp_percent', label: "Substitute's HP % (blank = the cost)", type: 'number' }] },
  { id: 'heal', label: 'Heal (move)', parameters: [{ id: 'target', label: 'Target', type: 'target_selector' }, { id: 'amount', label: 'Amount (e.g. 50%)', type: 'string' }] },
  ...ENGINE_PROPERTY_ACTIONS
];
