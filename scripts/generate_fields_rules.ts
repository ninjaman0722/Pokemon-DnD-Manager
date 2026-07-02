import fs from 'fs';
import path from 'path';

function generateFieldsRules() {
  console.log('=== Fields (Weather, Terrain, Hazards, Rooms) Rules Auto-Generator ===');

  const mechanics: Record<string, Record<string, any[]>> = {
    WeatherMechanics: {},
    TerrainMechanics: {},
    HazardMechanics: {},
    RoomMechanics: {}
  };

  // --- 1. Weather Mechanics ---
  const weathers = mechanics.WeatherMechanics;

  // Sandstorm
  weathers['sandstorm'] = [
    {
      event: { id: 'on_turn_end', parameters: {} },
      conditions: [
        { id: 'check_type', parameters: { target: 'self', operator: 'Not Equal To', type_value: 'rock' } },
        { id: 'check_type', parameters: { target: 'self', operator: 'Not Equal To', type_value: 'ground' } },
        { id: 'check_type', parameters: { target: 'self', operator: 'Not Equal To', type_value: 'steel' } },
        { id: 'check_dynamic_property', parameters: { target: 'self', property_name: 'sandstorm_immune', operator: 'Not Equal To' } }
      ],
      actions: [
        { id: 'deal_damage', parameters: { target: 'self', damage_type: 'Percent Max HP', amount: '1/16' } },
        { id: 'display_badge', parameters: { target: 'self', text: '🌪️ [name] is buffeted by the sandstorm!' } }
      ]
    },
    {
      event: { id: 'passive', parameters: {} },
      conditions: [
        { id: 'check_type', parameters: { target: 'self', operator: 'Equal To', type_value: 'rock' } }
      ],
      actions: [
        { id: 'multiply_stat', parameters: { stat: 'Sp. Def', multiplier: 1.5 } }
      ]
    }
  ];

  // Hail
  weathers['hail'] = [
    {
      event: { id: 'on_turn_end', parameters: {} },
      conditions: [
        { id: 'check_type', parameters: { target: 'self', operator: 'Not Equal To', type_value: 'ice' } }
      ],
      actions: [
        { id: 'deal_damage', parameters: { target: 'self', damage_type: 'Percent Max HP', amount: '1/16' } },
        { id: 'display_badge', parameters: { target: 'self', text: '❄️ [name] is buffeted by the hail!' } }
      ]
    }
  ];

  // Snow
  weathers['snow'] = [
    {
      event: { id: 'passive', parameters: {} },
      conditions: [
        { id: 'check_type', parameters: { target: 'self', operator: 'Equal To', type_value: 'ice' } }
      ],
      actions: [
        { id: 'multiply_stat', parameters: { stat: 'Defense', multiplier: 1.5 } }
      ]
    }
  ];

  // Sunny Day / Sun / Sunshine
  const sunRules = [
    {
      event: { id: 'passive', parameters: {} },
      conditions: [
        { id: 'check_move_type', parameters: { operator: 'Equal To', value: 'Fire' } }
      ],
      actions: [
        { id: 'multiply_damage', parameters: { multiplier: 1.5 } }
      ]
    },
    {
      event: { id: 'passive', parameters: {} },
      conditions: [
        { id: 'check_move_type', parameters: { operator: 'Equal To', value: 'Water' } }
      ],
      actions: [
        { id: 'multiply_damage', parameters: { multiplier: 0.5 } }
      ]
    }
  ];
  weathers['sun'] = sunRules;
  weathers['sunny day'] = sunRules;
  weathers['sunny-day'] = sunRules;
  weathers['sunshine'] = sunRules;

  // Harsh Sunshine
  const harshSunRules = [
    {
      event: { id: 'passive', parameters: {} },
      conditions: [
        { id: 'check_move_type', parameters: { operator: 'Equal To', value: 'Fire' } }
      ],
      actions: [
        { id: 'multiply_damage', parameters: { multiplier: 1.5 } }
      ]
    },
    {
      event: { id: 'passive', parameters: {} },
      conditions: [
        { id: 'check_move_type', parameters: { operator: 'Equal To', value: 'Water' } }
      ],
      actions: [
        { id: 'multiply_damage', parameters: { multiplier: 0.0 } }
      ]
    }
  ];
  weathers['harsh sunshine'] = harshSunRules;

  // Rain Dance / Rain
  const rainRules = [
    {
      event: { id: 'passive', parameters: {} },
      conditions: [
        { id: 'check_move_type', parameters: { operator: 'Equal To', value: 'Water' } }
      ],
      actions: [
        { id: 'multiply_damage', parameters: { multiplier: 1.5 } }
      ]
    },
    {
      event: { id: 'passive', parameters: {} },
      conditions: [
        { id: 'check_move_type', parameters: { operator: 'Equal To', value: 'Fire' } }
      ],
      actions: [
        { id: 'multiply_damage', parameters: { multiplier: 0.5 } }
      ]
    }
  ];
  weathers['rain'] = rainRules;
  weathers['rain dance'] = rainRules;
  weathers['rain-dance'] = rainRules;

  // Heavy Rain
  const heavyRainRules = [
    {
      event: { id: 'passive', parameters: {} },
      conditions: [
        { id: 'check_move_type', parameters: { operator: 'Equal To', value: 'Water' } }
      ],
      actions: [
        { id: 'multiply_damage', parameters: { multiplier: 1.5 } }
      ]
    },
    {
      event: { id: 'passive', parameters: {} },
      conditions: [
        { id: 'check_move_type', parameters: { operator: 'Equal To', value: 'Fire' } }
      ],
      actions: [
        { id: 'multiply_damage', parameters: { multiplier: 0.0 } }
      ]
    }
  ];
  weathers['heavy rain'] = heavyRainRules;


  // --- 2. Terrain Mechanics ---
  const terrains = mechanics.TerrainMechanics;

  // Grassy Terrain
  terrains['grassy'] = [
    {
      event: { id: 'on_turn_end', parameters: {} },
      conditions: [
        { id: 'check_grounded', parameters: { target: 'self' } },
        { id: 'check_hp_percent', parameters: { target: 'self', operator: 'Less Than', threshold: 100 } }
      ],
      actions: [
        { id: 'restore_hp', parameters: { target: 'self', heal_type: 'Percent Max HP', amount: '1/16' } },
        { id: 'display_badge', parameters: { target: 'self', text: '🌿 Grassy Terrain healed [name]!' } }
      ]
    },
    {
      event: { id: 'passive', parameters: {} },
      conditions: [
        { id: 'check_grounded', parameters: { target: 'self' } },
        { id: 'check_move_type', parameters: { operator: 'Equal To', value: 'Grass' } }
      ],
      actions: [
        { id: 'multiply_damage', parameters: { multiplier: 1.3 } }
      ]
    }
  ];

  // Electric Terrain
  terrains['electric'] = [
    {
      event: { id: 'passive', parameters: {} },
      conditions: [
        { id: 'check_grounded', parameters: { target: 'self' } },
        { id: 'check_move_type', parameters: { operator: 'Equal To', value: 'Electric' } }
      ],
      actions: [
        { id: 'multiply_damage', parameters: { multiplier: 1.3 } }
      ]
    },
    {
      event: { id: 'passive', parameters: {} },
      conditions: [
        { id: 'check_grounded', parameters: { target: 'self' } }
      ],
      actions: [
        { id: 'block_status', parameters: { status: 'sleep' } }
      ]
    }
  ];

  // Psychic Terrain
  terrains['psychic'] = [
    {
      event: { id: 'passive', parameters: {} },
      conditions: [
        { id: 'check_grounded', parameters: { target: 'self' } },
        { id: 'check_move_type', parameters: { operator: 'Equal To', value: 'Psychic' } }
      ],
      actions: [
        { id: 'multiply_damage', parameters: { multiplier: 1.3 } }
      ]
    },
    {
      event: { id: 'passive', parameters: {} },
      conditions: [
        { id: 'check_grounded', parameters: { target: 'self' } }
      ],
      actions: [
        { id: 'priority_immunity', parameters: { target: 'self' } }
      ]
    }
  ];

  // Misty Terrain
  terrains['misty'] = [
    {
      event: { id: 'passive', parameters: {} },
      conditions: [
        { id: 'check_grounded', parameters: { target: 'self' } },
        { id: 'check_move_type', parameters: { operator: 'Equal To', value: 'Dragon' } }
      ],
      actions: [
        { id: 'multiply_damage', parameters: { multiplier: 0.5 } }
      ]
    },
    {
      event: { id: 'passive', parameters: {} },
      conditions: [
        { id: 'check_grounded', parameters: { target: 'self' } }
      ],
      actions: [
        { id: 'status_immunity_all', parameters: {} }
      ]
    }
  ];


  // --- 3. Hazard Mechanics ---
  const hazards = mechanics.HazardMechanics;

  // Stealth Rock
  hazards['stealth rock'] = [
    {
      event: { id: 'on_enter_field', parameters: {} },
      conditions: [],
      actions: [
        { id: 'deal_damage', parameters: { target: 'self', damage_type: 'Percent Max HP', amount: '12.5' } },
        { id: 'display_badge', parameters: { target: 'self', amount: '12.5', text: '🪨 [name] took [amount] damage from Stealth Rock!' } }
      ]
    }
  ];

  // Spikes
  hazards['spikes'] = [
    {
      event: { id: 'on_enter_field', parameters: {} },
      conditions: [
        { id: 'check_grounded', parameters: { target: 'self' } }
      ],
      actions: [
        { id: 'deal_damage', parameters: { target: 'self', damage_type: 'Percent Max HP', amount: '12.5' } },
        { id: 'display_badge', parameters: { target: 'self', amount: '12.5', text: '💥 [name] took [amount] damage from Spikes!' } }
      ]
    }
  ];

  // Sticky Web
  hazards['sticky web'] = [
    {
      event: { id: 'on_enter_field', parameters: {} },
      conditions: [
        { id: 'check_grounded', parameters: { target: 'self' } }
      ],
      actions: [
        { id: 'modify_stat', parameters: { target: 'self', stat: 'Speed', stages: -1 } },
        { id: 'display_badge', parameters: { target: 'self', text: '🕸️ [name] was caught in a Sticky Web!' } }
      ]
    }
  ];

  // Toxic Spikes
  hazards['toxic spikes'] = [
    {
      event: { id: 'on_enter_field', parameters: {} },
      conditions: [
        { id: 'check_grounded', parameters: { target: 'self' } },
        { id: 'check_type', parameters: { target: 'self', operator: 'Not Equal To', type_value: 'poison' } },
        { id: 'check_type', parameters: { target: 'self', operator: 'Not Equal To', type_value: 'steel' } }
      ],
      actions: [
        { id: 'apply_status', parameters: { target: 'self', status_name: 'Poisoned', chance: 100 } },
        { id: 'display_badge', parameters: { target: 'self', text: '🤢 [name] was poisoned by Toxic Spikes!' } }
      ]
    }
  ];


  // --- 4. Room Mechanics ---
  const rooms = mechanics.RoomMechanics;

  // Trick Room
  rooms['trick room'] = [
    {
      event: { id: 'passive', parameters: {} },
      conditions: [],
      actions: [
        { id: 'reverse_speed_order', parameters: { target: 'self' } }
      ]
    }
  ];

  // Magic Room
  rooms['magic room'] = [
    {
      event: { id: 'passive', parameters: {} },
      conditions: [],
      actions: [
        { id: 'suppress_held_items', parameters: { target: 'self' } }
      ]
    }
  ];

  // Wonder Room
  rooms['wonder room'] = [
    {
      event: { id: 'passive', parameters: {} },
      conditions: [],
      actions: [
        { id: 'swap_defenses', parameters: { target: 'self' } }
      ]
    }
  ];

  // Output content structure
  const outDir = path.join(process.cwd(), 'src', 'engine', 'data');
  const outPath = path.join(outDir, 'fields.ts');

  const fileContent = `// Auto-generated via scripts/generate_fields_rules.ts. Do not edit directly.
import type { Rule } from '../RuleInterpreter';

export const WeatherMechanics: Record<string, Rule[]> = ${JSON.stringify(mechanics.WeatherMechanics, null, 2)};

export const TerrainMechanics: Record<string, Rule[]> = ${JSON.stringify(mechanics.TerrainMechanics, null, 2)};

export const HazardMechanics: Record<string, Rule[]> = ${JSON.stringify(mechanics.HazardMechanics, null, 2)};

export const RoomMechanics: Record<string, Rule[]> = ${JSON.stringify(mechanics.RoomMechanics, null, 2)};
`;

  fs.writeFileSync(outPath, fileContent, 'utf8');
  console.log(`Successfully generated dynamic field rules inside: ${outPath}`);
}

generateFieldsRules();
