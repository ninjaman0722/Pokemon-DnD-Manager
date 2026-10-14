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
        },
        {
          "id": "check_dynamic_property",
          "parameters": {
            "target": "self",
            "property_name": "hail_immune",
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
    // PS data/conditions.ts sunnyday.onWeatherModifyDamage: Hydro Steam is boosted 1.5x instead of weakened
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_move_name", "parameters": { "operator": "Equal To", "value": "Hydro Steam" } }], "actions": [{ "id": "multiply_damage", "parameters": { "multiplier": 1.5 } }] },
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
        },
        { "id": "check_move_name", "parameters": { "operator": "Not Equal To", "value": "Hydro Steam" } }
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
      "conditions": [],
      "actions": [
        {
          "id": "block_status",
          "parameters": {
            "status": "freeze"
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
            "value": "Water"
          }
        },
        {
          "id": "check_move_category",
          "parameters": {
            "operator": "Not Equal To",
            "value": "status"
          }
        }
      ],
      "actions": [
        {
          "id": "block_move",
          "parameters": {
            "log_text": "☀️ [attacker]'s [move] evaporated in the harsh sunlight!"
          }
        }
      ]
    }
  ],
  // PS data/conditions.ts deltastream.onEffectiveness (Delta Stream)
  "strong winds": [
    {
      "event": { "id": "passive", "parameters": {} },
      "conditions": [],
      "actions": [{ "id": "neutralize_weakness", "parameters": { "type": "Flying" } }]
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
            "value": "Fire"
          }
        },
        {
          "id": "check_move_category",
          "parameters": {
            "operator": "Not Equal To",
            "value": "status"
          }
        }
      ],
      "actions": [
        {
          "id": "block_move",
          "parameters": {
            "log_text": "🌧️ [attacker]'s [move] fizzled out in the heavy rain!"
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
            "target": "target"
          }
        },
        {
          "id": "check_status",
          "parameters": {
            "target": "target",
            "operator": "Not Equal To",
            "status_value": "semi_invulnerable_underground"
          }
        },
        {
          "id": "check_move_name",
          "parameters": {
            "operator": "Equal To",
            "value": "Earthquake,Bulldoze,Magnitude"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_base_power",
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
            "target": "attacker"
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
          "id": "multiply_base_power",
          "parameters": {
            "multiplier": "5325/4096"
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
            "target": "attacker"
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
          "id": "multiply_base_power",
          "parameters": {
            "multiplier": "5325/4096"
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
            "target": "attacker"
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
          "id": "multiply_base_power",
          "parameters": {
            "multiplier": "5325/4096"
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
            "target": "target"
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
          "id": "multiply_base_power",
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
      // PS mistyterrain.onSetStatus (every major status) and onTryAddVolatile (confusion)
      "actions": [
        {
          "id": "status_immunity_all",
          "parameters": {}
        },
        {
          "id": "block_status",
          "parameters": { "status": "confusion" }
        }
      ]
    }
  ]
};

/** The effect comes from another Pokémon without Infiltrator (PS `target !== source`, `!move.infiltrates`). */
const notFromSelfOrInfiltrator = [
  { "id": "check_is_attacker", "parameters": { "operator": "Not Equal To" } },
  { "id": "check_dynamic_property", "parameters": { "target": "attacker", "property_name": "infiltrates", "operator": "Not Equal To" } }
];

/** Wide Guard-style protection of a side: a passive protect_side action, read by the executor (sideGuardBlocks). */
function guardRules(log: string, conditions: any[]): Rule[] {
  return [{ "event": { "id": "passive", "parameters": {} }, "conditions": conditions, "actions": [{ "id": "protect_side", "parameters": { "log_text": log } }] }];
}

/** Reflect / Light Screen / Aurora Veil: halve hits of these categories on the side (2732/4096 with 2+ Pokémon there). */
function screenRules(categories: string[], coveredBy: Record<string, string> = {}): Rule[] {
  return categories.flatMap(category => [['Less Than or Equal To', '0.5'], ['Greater Than', '2732/4096']].map(([op, multiplier]) => ({
    "event": { "id": "passive", "parameters": {} },
    "conditions": [
      { "id": "check_move_category", "parameters": { "operator": "Equal To", "value": category } },
      { "id": "check_critical", "parameters": { "operator": "Not Equal To" } },
      ...notFromSelfOrInfiltrator,
      ...(coveredBy[category] ? [{ "id": "check_side_condition", "parameters": { "target": "self", "condition": coveredBy[category], "operator": "Not Equal To" } }] : []),
      { "id": "check_active_count", "parameters": { "target": "self", "operator": op, "value": 1 } }
    ],
    "actions": [{ "id": "multiply_damage", "parameters": { "multiplier": multiplier, "step": "Damage" } }]
  })));
}

/**
 * Side conditions (session.field_effects.<side>SideConditions: { Tailwind: turns left }): passive rules here apply to
 * every Pokémon on that side; they count down at PS onSideResidualOrder 26 (data/residualOrder.ts).
 */
export const SideConditionMechanics: Record<string, Rule[]> = {
  // PS data/moves.ts reflect / lightscreen / auroraveil condition.onAnyModifyDamage: a hit on this side (not a
  // self-hit, crit or infiltrating move) of that category: chainModify(0.5), [2732, 4096] in doubles (activePerHalf > 1);
  // Aurora Veil does nothing where Reflect / Light Screen already covers the category
  "reflect": screenRules(['physical']),
  "light screen": screenRules(['special']),
  "aurora veil": screenRules(['physical', 'special'], { physical: 'Reflect', special: 'Light Screen' }),
  // PS data/moves.ts wideguard / quickguard / craftyshield condition.onTryHit (duration 1): the side's Pokémon are
  // protected from spread moves / moves with raised priority (both: only if the move has the protect flag) / Status
  // moves that aren't aimed at the user or the field. Feint and Unseen Fist get through (executor, like Protect).
  "wide guard": guardRules('🛡️ Wide Guard protected [name]!', [
    { "id": "check_move_flag", "parameters": { "operator": "Equal To", "flag_value": "protect" } },
    { "id": "check_move_target", "parameters": { "operator": "Equal To", "value": "Spread" } }
  ]),
  "quick guard": guardRules('🛡️ Quick Guard protected [name]!', [
    { "id": "check_move_flag", "parameters": { "operator": "Equal To", "flag_value": "protect" } },
    { "id": "check_move_priority", "parameters": { "operator": "Greater Than", "value": 0 } }
  ]),
  "crafty shield": guardRules('🛡️ Crafty Shield protected [name]!', [
    { "id": "check_move_category", "parameters": { "operator": "Equal To", "value": "status" } },
    { "id": "check_move_target", "parameters": { "operator": "Not Equal To", "value": "Self, Field" } }
  ]),
  // PS data/moves.ts matblock.condition.onTryHit: protect-flag moves that aren't Status (checkMoveBypassesProtect(..., false))
  // and aren't self-targeted
  "mat block": guardRules('🛡️ [name] was protected by the Mat Block!', [
    { "id": "check_move_flag", "parameters": { "operator": "Equal To", "flag_value": "protect" } },
    { "id": "check_move_category", "parameters": { "operator": "Not Equal To", "value": "status" } },
    { "id": "check_move_target", "parameters": { "operator": "Not Equal To", "value": "Self" } }
  ]),
  // PS data/moves.ts safeguard.condition.onSetStatus / onTryAddVolatile: no major status, confusion or Yawn from another
  // Pokémon (an infiltrating foe gets through; Yawn's own sleep does too, as the Pokémon puts itself to sleep)
  "safeguard": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": notFromSelfOrInfiltrator, "actions": [
      { "id": "block_status", "parameters": { "status": "burn, paralysis, sleep, freeze, poison, confusion, yawn" } }
    ] }
  ],
  // PS data/moves.ts mist.condition.onTryBoost: drops caused by another Pokémon are removed (not an infiltrating foe's)
  "mist": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": notFromSelfOrInfiltrator, "actions": [
      { "id": "ignore_stat_drops", "parameters": { "stat": "all" } }
    ] }
  ],
  // PS data/moves.ts fairylock: pseudoWeather (kept on both sides), duration 2, condition.onTrapPokemon: tryTrap()
  // PS data/moves.ts gravity: pseudoWeather (kept on both sides), duration 5. onModifyAccuracy chainModify([6840, 4096]);
  // sim/pokemon.ts isGrounded: 'gravity' in pseudoWeather; onBeforeMove: a flags.gravity move can't be used
  "gravity": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [
      { "id": "multiply_stat", "parameters": { "target": "self", "stat": "Accuracy", "multiplier": 1.669921875 } },
      { "id": "is_grounded", "parameters": {} }
    ] },
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_move_flag", "parameters": { "operator": "Equal To", "flag_value": "gravity" } }], "actions": [
      { "id": "block_move", "parameters": { "log_text": "🌌 [attacker] can't use [move] because of gravity!" } }
    ] }
  ],
  // PS data/moves.ts wish: slotCondition; condition.onResidual (order 4) at the end of the next turn ends it, and onEnd
  // heals whoever is in the slot by effectState.hp (half the wisher's max HP)
  "wish": [
    { "event": { "id": "on_turn_end", "parameters": { "residual_order": 4, "last_turn": true, "consume": true } }, "conditions": [], "actions": [
      { "id": "restore_hp", "parameters": { "target": "self", "heal_type": "Flat HP", "amount": "[condition.value]", "log_text": "🌠 [name]'s wish came true! (+[amount] HP)" } }
    ] }
  ],
  // PS data/moves.ts healingwish: slotCondition, onSwap: if the entrant is hurt or has a status, heal(maxhp) + clearStatus
  "healing wish": [
    { "event": { "id": "on_enter_field", "parameters": { "consume": true } }, "conditions": [], "actions": [
      { "id": "restore_hp", "parameters": { "target": "self", "heal_type": "Percent Max HP", "amount": "100", "log_text": "💖 [name] was healed by the Healing Wish!" } },
      { "id": "cure_status", "parameters": { "target": "self", "status_name": "major", "log_text": "💖 [name]'s status was cured by the Healing Wish!" } }
    ] }
  ],
  // PS data/moves.ts lunardance: slotCondition, onSwap: if the entrant is hurt, has a status or lacks PP, heal(maxhp) +
  // clearStatus + every move to its max PP
  "lunar dance": [
    { "event": { "id": "on_enter_field", "parameters": { "consume": true } }, "conditions": [], "actions": [
      { "id": "restore_hp", "parameters": { "target": "self", "heal_type": "Percent Max HP", "amount": "100", "log_text": "💖 [name] was healed by the Lunar Dance!" } },
      { "id": "cure_status", "parameters": { "target": "self", "status_name": "major", "log_text": "💖 [name]'s status was cured by the Lunar Dance!" } },
      { "id": "restore_pp", "parameters": { "target": "self", "log_text": "💖 [name]'s PP was restored by the Lunar Dance!" } }
    ] }
  ],
  "fairy lock": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "prevents_switch", "parameters": {} }] }
  ],
  // The Pledge combinations (PS data/moves.ts firepledge / waterpledge / grasspledge condition, duration 4):
  // Fire Pledge (sea of fire) onResidual (order 5, sub 1): non-Fire Pokémon lose baseMaxhp / 8;
  // Water Pledge (rainbow) onModifyMove: secondary chances x2; Grass Pledge (swamp) onModifySpe: chainModify(0.25)
  "fire pledge": [
    { "event": { "id": "on_turn_end", "parameters": { "residual_order": 5, "residual_sub": 1, "each": true } }, "conditions": [
      { "id": "check_type", "parameters": { "target": "self", "operator": "Not Equal To", "type_value": "fire" } }
    ], "actions": [{ "id": "deal_damage", "parameters": { "target": "self", "amount": "1/8", "log_text": "🔥 [name] is hurt by the sea of fire!" } }] }
  ],
  "water pledge": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "secondary_chance_multiplier", "parameters": { "multiplier": 2 } }] }
  ],
  "grass pledge": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "multiply_stat", "parameters": { "target": "self", "stat": "Speed", "multiplier": 0.25 } }] }
  ],
  // PS data/moves.ts tailwind.condition.onModifySpe: chainModify(2)
  "tailwind": [
    {
      "event": { "id": "passive", "parameters": {} },
      "conditions": [],
      "actions": [{ "id": "multiply_stat", "parameters": { "target": "self", "stat": "Speed", "multiplier": 2 } }]
    }
  ]
};

/** The side conditions on a side, with turns left (a positive number; `true` = no countdown). */
export function sideConditionsOf(session: any, side: string | undefined): Record<string, number | boolean> {
  const all = session?.field_effects?.[`${side}SideConditions`] || {};
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v === true || Number(v) > 0)) as Record<string, number | boolean>;
}

/** Rules of the side conditions on `combatant`'s side. */
export function sideConditionRules(combatant: any, session: any): Rule[] {
  return Object.keys(sideConditionsOf(session, combatant?.side)).flatMap(name => SideConditionMechanics[name.toLowerCase()] || []);
}

export const HazardMechanics: Record<string, Rule[]> = {
  // PS data/moves.ts stealthrock.condition.onSwitchIn: damage(maxhp * 2 ** typeMod / 8), typeMod = Rock vs the entrant
  // (1/32 at 4x resisted ... 1/2 at 4x weak); Heavy-Duty Boots ignore it
  "stealth rock": [
    {
      "event": { "id": "on_enter_field", "parameters": {} },
      "conditions": [],
      "actions": [
        {
          "id": "deal_damage",
          "parameters": { "target": "self", "damage_type": "Percent Max HP", "amount": "1/8", "type_effectiveness": "Rock", "log_text": "🪨 Pointed stones dug into [name]! (-[amount] HP)" }
        }
      ]
    }
  ],
  // PS data/moves.ts spikes.condition.onSwitchIn: grounded only; damageAmounts [0, 3, 4, 6] * maxhp / 24 by layer
  "spikes": [1, 2, 3].map(layers => ({
    "event": { "id": "on_enter_field", "parameters": {} },
    "conditions": [
      { "id": "check_grounded", "parameters": { "target": "self" } },
      { "id": "check_hazard", "parameters": { "target": "self", "hazard_type": "Spikes", "operator": "Equal To", "layers": layers } }
    ],
    "actions": [
      {
        "id": "deal_damage",
        "parameters": { "target": "self", "damage_type": "Percent Max HP", "amount": `${[0, 3, 4, 6][layers]}/24`, "log_text": "💥 [name] is hurt by the spikes! (-[amount] HP)" }
      }
    ]
  })),
  // PS data/moves.ts stickyweb.condition.onSwitchIn: grounded only, -1 Speed
  "sticky web": [
    {
      "event": { "id": "on_enter_field", "parameters": {} },
      "conditions": [{ "id": "check_grounded", "parameters": { "target": "self" } }],
      "actions": [
        { "id": "modify_stat", "parameters": { "target": "self", "stat": "Speed", "stages": -1 } },
        { "id": "display_badge", "parameters": { "target": "self", "text": "🕸️ [name] was caught in a Sticky Web!" } }
      ]
    }
  ],
  // PS data/moves.ts toxicspikes.condition.onSwitchIn: grounded only; a Poison type removes them (even with Heavy-Duty
  // Boots: `always`), Steel types and Boots are unaffected, else poison (1 layer) or bad poison (2 layers)
  "toxic spikes": [
    {
      "event": { "id": "on_enter_field", "parameters": { "always": true } },
      "conditions": [
        { "id": "check_grounded", "parameters": { "target": "self" } },
        { "id": "check_type", "parameters": { "target": "self", "operator": "Equal To", "type_value": "poison" } }
      ],
      "actions": [
        { "id": "remove_hazards", "parameters": { "side": "User Side", "hazards": "Toxic Spikes", "log_text": "🧪 [name] absorbed the Toxic Spikes!" } }
      ]
    },
    ...[1, 2].map(layers => ({
      "event": { "id": "on_enter_field", "parameters": {} },
      "conditions": [
        { "id": "check_grounded", "parameters": { "target": "self" } },
        { "id": "check_type", "parameters": { "target": "self", "operator": "Not Equal To", "type_value": "poison" } },
        { "id": "check_hazard", "parameters": { "target": "self", "hazard_type": "Toxic Spikes", "operator": layers === 1 ? "Equal To" : "Greater Than or Equal To", "layers": layers } }
      ],
      "actions": [
        { "id": "apply_status", "parameters": { "target": "self", "status_name": layers === 1 ? "Poisoned" : "Badly Poisoned", "chance": 100 } }
      ]
    }))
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
