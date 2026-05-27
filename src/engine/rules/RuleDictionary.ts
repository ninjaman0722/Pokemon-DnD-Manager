export interface OptionDef {
  id: string;
  label: string;
}

export interface ParameterDef {
  id: string;
  label: string;
  type: 'select' | 'target_selector' | 'number' | 'string' | 'dynamic_string' | 'type_selector';
  options?: string[];
  min?: number;
  max?: number;
  default?: any;
  placeholder?: string;
  depends_on?: {
    field: string;
    value: any;
  };
}

export interface RuleEventDef {
  id: string;
  label: string;
  parameters?: ParameterDef[];
}

export interface RuleConditionDef {
  id: string;
  label: string;
  parameters?: ParameterDef[];
}

export interface RuleActionDef {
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
  { id: 'all_enemies', label: 'All Enemies' },
  { id: 'everyone', label: 'Everyone on Field' }
];

// Variables that can be injected into math/value fields
export const VARIABLES: OptionDef[] = [
  { id: 'user.level', label: 'User Level' },
  { id: 'user.max_hp', label: 'User Max HP' },
  { id: 'target.max_hp', label: 'Target Max HP' },
  { id: 'damage_dealt', label: 'Damage Dealt' },
  { id: 'damage_taken', label: 'Damage Taken' }
];

// 1. TRIGGER EVENTS (When does this happen?)
export const EVENTS: RuleEventDef[] = [
  { 
    id: 'on_turn_start', 
    label: 'On Turn Start' 
  },
  { 
    id: 'on_turn_end', 
    label: 'On Turn End' 
  },
  { 
    id: 'on_enter_field', 
    label: 'On Enter Field' 
  },
  { 
    id: 'on_attack_hit', 
    label: 'On Attack Hit',
    parameters: [
      { id: 'move_type', label: 'Move Category', type: 'select', options: ['Any', 'Physical', 'Special', 'Status'] }
    ]
  },
  { 
    id: 'on_damage_taken', 
    label: 'On Taking Damage',
    parameters: [
      { id: 'damage_type', label: 'From Source', type: 'select', options: ['Any', 'Physical Attack', 'Special Attack', 'Weather/Hazard'] }
    ]
  },
  { 
    id: 'on_hp_drops_below', 
    label: 'On HP Dropping Below %',
    parameters: [
      { id: 'threshold', label: 'Threshold (%)', type: 'number', min: 1, max: 99 }
    ]
  }
];

// 2. CONDITIONS (If this is true...)
export const CONDITIONS: RuleConditionDef[] = [
  {
    id: 'check_type',
    label: 'Entity Type Is',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] },
      { id: 'type_value', label: 'Type', type: 'type_selector' } // Handled by autocomplete/list in UI
    ]
  },
  {
    id: 'check_weather',
    label: 'Current Weather Is',
    parameters: [
      { id: 'operator', label: 'Is', type: 'select', options: ['Equal To', 'Not Equal To'] },
      { id: 'weather_value', label: 'Weather', type: 'select', options: ['Clear', 'Rain', 'Harsh Sunlight', 'Sandstorm', 'Hail', 'Snow'] }
    ]
  },
  {
    id: 'check_status',
    label: 'Entity Has Status',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      { id: 'operator', label: 'Has', type: 'select', options: ['Any Status', 'No Status', 'Specific Status'] },
      { id: 'status_value', label: 'Status', type: 'string', depends_on: { field: 'operator', value: 'Specific Status' } }
    ]
  }
];

// 3. ACTIONS (Do this...)
export const ACTIONS: RuleActionDef[] = [
  {
    id: 'deal_damage',
    label: 'Deal Damage',
    parameters: [
      { id: 'target', label: 'To', type: 'target_selector' },
      { id: 'damage_type', label: 'Damage Type', type: 'select', options: ['Flat HP', 'Percent Max HP', 'D&D Dice (e.g. 1d6)'] },
      { id: 'amount', label: 'Amount', type: 'dynamic_string' } // Allows typing '1/16', '1d6', or '[user.level]'
    ]
  },
  {
    id: 'restore_hp',
    label: 'Restore HP',
    parameters: [
      { id: 'target', label: 'To', type: 'target_selector' },
      { id: 'heal_type', label: 'Heal Type', type: 'select', options: ['Flat HP', 'Percent Max HP', 'Percent of Damage Dealt'] },
      { id: 'amount', label: 'Amount', type: 'dynamic_string' }
    ]
  },
  {
    id: 'modify_stat',
    label: 'Modify Stat Stage',
    parameters: [
      { id: 'target', label: 'Target', type: 'target_selector' },
      { id: 'stat', label: 'Stat', type: 'select', options: ['Attack', 'Defense', 'Sp. Atk', 'Sp. Def', 'Speed', 'Accuracy', 'Evasion'] },
      { id: 'stages', label: 'Stages', type: 'number', min: -6, max: 6 }
    ]
  },
  {
    id: 'apply_status',
    label: 'Apply Status Condition',
    parameters: [
      { id: 'target', label: 'Target', type: 'target_selector' },
      { id: 'status_name', label: 'Status', type: 'string', placeholder: 'e.g., Burn, Paralysis, Bleed' },
      { id: 'chance', label: 'Chance (%)', type: 'number', min: 1, max: 100, default: 100 }
    ]
  },
  {
    id: 'display_badge',
    label: 'Pin DM Narrative Badge',
    parameters: [
      { id: 'text', label: 'Badge Text', type: 'string', placeholder: '[ABILITY ACTIVATED]' }
    ]
  }
];
