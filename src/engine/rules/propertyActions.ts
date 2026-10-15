// The passive properties the engine reads (checkDynamicProperty / getPassiveActionParameters): dictionary data for
// the homebrew rule builder (RuleDictionary ACTIONS includes them).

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
      { id: 'step', label: 'Applies To (PS step)', type: 'select', options: ['Damage', 'Base Power', 'Attack', 'Defense'], default: 'Damage' },
      { id: 'berry_effect', label: 'Berry Effect (Ripen-style abilities apply it again)', type: 'boolean', default: false }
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
    id: 'soundproof_immunity',
    label: 'Immunity to Sound Moves (Soundproof)',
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
      { id: 'multiplier', label: 'Damage Multiplier (number or fraction; Fairy Aura 5448/4096)', type: 'string', default: '5448/4096' }
    ]
  },
  {
    id: 'aura_break',
    label: 'Aura Break (Invert/Negate/Scale Field Auras)',
    parameters: [
      { id: 'target', label: 'Entity', type: 'target_selector' },
      { id: 'target_aura_type', label: 'Target Aura Type', type: 'type_selector', default: 'all' },
      { id: 'effect', label: 'Aura Break Effect', type: 'select', options: ['Invert', 'Negate', 'Scale'], default: 'Invert' },
      { id: 'scale_factor', label: 'Scale Factor (for Scale effect)', type: 'number', min: -10.0, max: 10.0, default: 1.0 },
      { id: 'multiplier', label: 'Inverted Multiplier (Invert; Aura Break 3072/4096; empty: 1 / the aura)', type: 'string' }
    ]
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
  }
];
