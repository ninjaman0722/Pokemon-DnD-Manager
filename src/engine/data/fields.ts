import type { Rule } from '../rules/RuleEvaluator';

export const WeatherMechanics: Record<string, Rule[]> = {
  "sandstorm": [
    {
      "event": {
        "id": "on_turn_end",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_type",
          "parameters": {
            "target": "self",
            "operator": "Not Equal To",
            "type_value": "rock"
          }
        },
        {
          "id": "check_type",
          "parameters": {
            "target": "self",
            "operator": "Not Equal To",
            "type_value": "ground"
          }
        },
        {
          "id": "check_type",
          "parameters": {
            "target": "self",
            "operator": "Not Equal To",
            "type_value": "steel"
          }
        },
        {
          "id": "check_dynamic_property",
          "parameters": {
            "target": "self",
            "property_name": "sandstorm_immune",
            "operator": "Not Equal To"
          }
        }
      ],
      "actions": [
        {
          "id": "deal_damage",
          "parameters": {
            "target": "self",
            "damage_type": "Percent Max HP",
            "amount": "1/16"
          }
        },
        {
          "id": "display_badge",
          "parameters": {
            "target": "self",
            "text": "🌪️ [name] is buffeted by the sandstorm!"
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_type",
          "parameters": {
            "target": "self",
            "operator": "Equal To",
            "type_value": "rock"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_stat",
          "parameters": {
            "stat": "Sp. Def",
            "multiplier": 1.5
          }
        }
      ]
    }
  ],
  "hail": [
    {
      "event": {
        "id": "on_turn_end",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_type",
          "parameters": {
            "target": "self",
            "operator": "Not Equal To",
            "type_value": "ice"
          }
        }
      ],
      "actions": [
        {
          "id": "deal_damage",
          "parameters": {
            "target": "self",
            "damage_type": "Percent Max HP",
            "amount": "1/16"
          }
        },
        {
          "id": "display_badge",
          "parameters": {
            "target": "self",
            "text": "❄️ [name] is buffeted by the hail!"
          }
        }
      ]
    }
  ],
  "snow": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "counts_as",
          "parameters": {
            "weather": "hail"
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_type",
          "parameters": {
            "target": "self",
            "operator": "Equal To",
            "type_value": "ice"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_stat",
          "parameters": {
            "stat": "Defense",
            "multiplier": 1.5
          }
        }
      ]
    }
  ],
  "sun": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Fire"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 1.5
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Water"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 0.5
          }
        }
      ]
    }
  ],
  "sunny day": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "counts_as",
          "parameters": {
            "weather": "sun"
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Fire"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 1.5
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Water"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 0.5
          }
        }
      ]
    }
  ],
  "sunny-day": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "counts_as",
          "parameters": {
            "weather": "sun"
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Fire"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 1.5
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Water"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 0.5
          }
        }
      ]
    }
  ],
  "sunshine": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "counts_as",
          "parameters": {
            "weather": "sun"
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Fire"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 1.5
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Water"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 0.5
          }
        }
      ]
    }
  ],
  "harsh sunshine": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "counts_as",
          "parameters": {
            "weather": "sun"
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Fire"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 1.5
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Water"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 0
          }
        }
      ]
    }
  ],
  "rain": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Water"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 1.5
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Fire"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 0.5
          }
        }
      ]
    }
  ],
  "rain dance": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "counts_as",
          "parameters": {
            "weather": "rain"
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Water"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 1.5
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Fire"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 0.5
          }
        }
      ]
    }
  ],
  "rain-dance": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "counts_as",
          "parameters": {
            "weather": "rain"
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Water"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 1.5
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Fire"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 0.5
          }
        }
      ]
    }
  ],
  "heavy rain": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "counts_as",
          "parameters": {
            "weather": "rain"
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Water"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 1.5
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Fire"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 0
          }
        }
      ]
    }
  ]
};

export const TerrainMechanics: Record<string, Rule[]> = {
  "grassy": [
    {
      "event": {
        "id": "on_turn_end",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_grounded",
          "parameters": {
            "target": "self"
          }
        },
        {
          "id": "check_hp_percent",
          "parameters": {
            "target": "self",
            "operator": "Less Than",
            "threshold": 100
          }
        }
      ],
      "actions": [
        {
          "id": "restore_hp",
          "parameters": {
            "target": "self",
            "heal_type": "Percent Max HP",
            "amount": "1/16"
          }
        },
        {
          "id": "display_badge",
          "parameters": {
            "target": "self",
            "text": "🌿 Grassy Terrain healed [name]!"
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_grounded",
          "parameters": {
            "target": "self"
          }
        },
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Grass"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 1.3
          }
        }
      ]
    }
  ],
  "electric": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_grounded",
          "parameters": {
            "target": "self"
          }
        },
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Electric"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 1.3
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_grounded",
          "parameters": {
            "target": "self"
          }
        }
      ],
      "actions": [
        {
          "id": "block_status",
          "parameters": {
            "status": "sleep"
          }
        }
      ]
    }
  ],
  "psychic": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_grounded",
          "parameters": {
            "target": "self"
          }
        },
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Psychic"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 1.3
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_grounded",
          "parameters": {
            "target": "self"
          }
        }
      ],
      "actions": [
        {
          "id": "priority_immunity",
          "parameters": {
            "target": "self"
          }
        }
      ]
    }
  ],
  "misty": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_grounded",
          "parameters": {
            "target": "self"
          }
        },
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Dragon"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 0.5
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_grounded",
          "parameters": {
            "target": "self"
          }
        }
      ],
      "actions": [
        {
          "id": "status_immunity_all",
          "parameters": {}
        }
      ]
    }
  ]
};

export const HazardMechanics: Record<string, Rule[]> = {
  "stealth rock": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "deal_damage",
          "parameters": {
            "target": "self",
            "damage_type": "Percent Max HP",
            "amount": "12.5"
          }
        },
        {
          "id": "display_badge",
          "parameters": {
            "target": "self",
            "amount": "12.5",
            "text": "🪨 [name] took [amount] damage from Stealth Rock!"
          }
        }
      ]
    }
  ],
  "spikes": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_grounded",
          "parameters": {
            "target": "self"
          }
        }
      ],
      "actions": [
        {
          "id": "deal_damage",
          "parameters": {
            "target": "self",
            "damage_type": "Percent Max HP",
            "amount": "12.5"
          }
        },
        {
          "id": "display_badge",
          "parameters": {
            "target": "self",
            "amount": "12.5",
            "text": "💥 [name] took [amount] damage from Spikes!"
          }
        }
      ]
    }
  ],
  "sticky web": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_grounded",
          "parameters": {
            "target": "self"
          }
        }
      ],
      "actions": [
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Speed",
            "stages": -1
          }
        },
        {
          "id": "display_badge",
          "parameters": {
            "target": "self",
            "text": "🕸️ [name] was caught in a Sticky Web!"
          }
        }
      ]
    }
  ],
  "toxic spikes": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_grounded",
          "parameters": {
            "target": "self"
          }
        },
        {
          "id": "check_type",
          "parameters": {
            "target": "self",
            "operator": "Not Equal To",
            "type_value": "poison"
          }
        },
        {
          "id": "check_type",
          "parameters": {
            "target": "self",
            "operator": "Not Equal To",
            "type_value": "steel"
          }
        }
      ],
      "actions": [
        {
          "id": "apply_status",
          "parameters": {
            "target": "self",
            "status_name": "Poisoned",
            "chance": 100
          }
        },
        {
          "id": "display_badge",
          "parameters": {
            "target": "self",
            "text": "🤢 [name] was poisoned by Toxic Spikes!"
          }
        }
      ]
    }
  ]
};

export const RoomMechanics: Record<string, Rule[]> = {
  "trick room": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "reverse_speed_order",
          "parameters": {
            "target": "self"
          }
        }
      ]
    }
  ],
  "magic room": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "suppress_held_items",
          "parameters": {
            "target": "self"
          }
        }
      ]
    }
  ],
  "wonder room": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "swap_defenses",
          "parameters": {
            "target": "self"
          }
        }
      ]
    }
  ]
};
