import { campaignRegistry } from './registry';
import type { Rule } from '../rules/ruleBasics';

// PS data/abilities.ts aerilate / galvanize / pixilate / refrigerate: Normal moves become `type` (not the
// variable-type moves) with a 4915/4096 base-power boost
const ateAbility = (type: string): Rule[] => [
  {
    event: { id: "passive", parameters: {} },
    conditions: [
      { id: "check_move_name", parameters: { operator: "Not Equal To", value: "Judgment,Multi-Attack,Natural Gift,Revelation Dance,Techno Blast,Terrain Pulse,Weather Ball" } }
    ],
    actions: [{ id: "convert_move_type", parameters: { from_type: "normal", to_type: type } }]
  },
  {
    event: { id: "passive", parameters: { owner: "Attacker" } },
    conditions: [
      { id: "check_original_move_type", parameters: { operator: "Equal To", value: "normal" } },
      { id: "check_move_name", parameters: { operator: "Not Equal To", value: "Judgment,Multi-Attack,Natural Gift,Revelation Dance,Techno Blast,Terrain Pulse,Weather Ball" } }
    ],
    actions: [{ id: "multiply_damage", parameters: { multiplier: "4915/4096", step: "Base Power" } }]
  }
];

// PS data/abilities.ts blaze / overgrow / swarm / torrent: `type` moves x1.5 at the Attack step at 1/3 HP or less
const pinchTypeBoost = (type: string): Rule[] => [
  {
    event: { id: "passive", parameters: { owner: "Attacker" } },
    conditions: [
      { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", value: 33.3334 } },
      { id: "check_move_type", parameters: { operator: "Equal To", value: type } }
    ],
    actions: [{ id: "multiply_damage", parameters: { multiplier: 1.5, step: "Attack" } }]
  }
];

// PS data/abilities.ts cutecharm / flamebody / poisonpoint / static: a contact hit on the holder may give the
// attacker `status` (30%)
const contactStatus = (status: string): Rule[] => [
  {
    event: { id: "on_attack_hit", parameters: { owner: "Target" } },
    conditions: [{ id: "check_move_flag", parameters: { operator: "Equal To", flag_value: "contact" } }],
    actions: [
      { id: "apply_status", parameters: { target: "attacker", status_name: status, chance: 30, is_secondary: false } }
    ]
  }
];

// PS data/abilities.ts armortail / dazzling / queenlymajesty: foes' priority moves fail against the holder's side
const priorityBlock = (): Rule[] => [
  {
    event: { id: "on_before_move_execution", parameters: {} },
    conditions: [
      { id: "check_attacker_is_enemy", parameters: { operator: "Equal To" } },
      { id: "check_move_priority", parameters: { operator: "Greater Than", value: 0 } },
      { id: "check_target_relationship", parameters: { operator: "Equal To", value: "Self or Ally" } }
    ],
    actions: [
      { id: "block_move", parameters: { log_text: "[attacker]'s [move] was blocked by [name]'s [ability]!" } }
    ]
  }
];

// PS data/abilities.ts embodyaspect*: Ogerpon's Tera form raises `stat` by 1 on entry
const embodyAspect = (stat: string): Rule[] => [
  {
    event: { id: "passive", parameters: {} },
    conditions: [],
    actions: [{ id: "cannot_be_copied", parameters: {} }]
  },
  {
    event: { id: "on_enter_field", parameters: {} },
    conditions: [],
    actions: [{ id: "modify_stat", parameters: { target: "self", stat, stages: 1 } }]
  }
];

// PS data/abilities.ts beadsofruin / swordofruin / tabletsofruin / vesselofruin: every other active Pokémon's
// `stat` x0.75
const ruinAbility = (stat: string, wonderRoomSwap: boolean): Rule[] => [
  {
    event: { id: "passive", parameters: {} },
    conditions: [],
    actions: [
      { id: "stat_aura", parameters: { stat, multiplier: 0.75, target: "all-other-combatants", exclude_same_ability: true, wonder_room_swap: wonderRoomSwap } }
    ]
  }
];

// PS data/abilities.ts filter / prismarmor / solidrock: super-effective hits on the holder deal 0.75x
const superEffectiveFilter = (): Rule[] => [
  {
    event: { id: "passive", parameters: { owner: "Target" } },
    conditions: [{ id: "check_type_effectiveness", parameters: { operator: "Super Effective" } }],
    actions: [{ id: "multiply_damage", parameters: { multiplier: 0.75, step: "Damage" } }]
  }
];

// PS data/abilities.ts chlorophyll / slushrush / swiftswim: 2x Speed in `weather`
const weatherSpeed = (weather: string): Rule[] => [
  {
    event: { id: "passive", parameters: {} },
    conditions: [{ id: "check_weather", parameters: { operator: "Equal To", weather_value: weather } }],
    actions: [{ id: "multiply_stat", parameters: { stat: "Speed", multiplier: 2 } }]
  }
];

// PS data/abilities.ts sandveil / snowcloak: evasion up in `weather`, immune to its damage
const weatherEvasion = (weather: string, immunity: string): Rule[] => [
  {
    event: { id: "passive", parameters: { owner: "Target" } },
    conditions: [{ id: "check_weather", parameters: { operator: "Equal To", weather_value: weather } }],
    actions: [{ id: "modify_accuracy", parameters: { multiplier: "3277/4096" } }]
  },
  {
    event: { id: "passive", parameters: {} },
    conditions: [],
    actions: [{ id: "immunity", parameters: { immunity_type: immunity } }]
  }
];

// PS data/abilities.ts powerofalchemy / receiver: copies a fainted ally's ability
const copyFaintedAllyAbility = (): Rule[] => [
  {
    event: { id: "passive", parameters: {} },
    conditions: [],
    actions: [{ id: "cannot_be_copied", parameters: {} }]
  },
  {
    event: { id: "on_ally_faint", parameters: {} },
    conditions: [
      { id: "check_dynamic_property", parameters: { target: "target", property_name: "cannot_be_copied", operator: "Not Equal To" } }
    ],
    actions: [{ id: "set_ability", parameters: { target: "self", from: "target" } }]
  }
];

// PS data/abilities.ts plus / minus: 1.5x Sp. Atk while an ally has Plus or Minus
const plusMinus = (): Rule[] => [
  {
    event: { id: "passive", parameters: {} },
    conditions: [
      { id: "check_ability", parameters: { target: "other_allies", operator: "Equal To", value: "plus,minus" } }
    ],
    actions: [{ id: "multiply_stat", parameters: { target: "self", stat: "Sp. Atk", multiplier: 1.5 } }]
  }
];

// PS data/abilities.ts justified / watercompaction: hit by a `type` move, raise `stat` by `stages`
const hitByTypeBoost = (type: string, stat: string, stages: number): Rule[] => [
  {
    event: { id: "on_attack_hit", parameters: { owner: "Target" } },
    conditions: [{ id: "check_move_type", parameters: { operator: "Equal To", value: type } }],
    actions: [{ id: "modify_stat", parameters: { target: "self", stat, stages } }]
  }
];

// PS data/abilities.ts gooey / tanglinghair: a contact hit lowers the attacker's Speed by 1
const contactSpeedDrop = (): Rule[] => [
  {
    event: { id: "on_attack_hit", parameters: { owner: "Target" } },
    conditions: [{ id: "check_move_flag", parameters: { operator: "Equal To", flag_value: "contact" } }],
    actions: [{ id: "modify_stat", parameters: { target: "attacker", stat: "Speed", stages: -1 } }]
  }
];

// PS data/abilities.ts chillingneigh / grimneigh / moxie: +1 `stat` after a KO
const koBoost = (stat: string): Rule[] => [
  {
    event: { id: "on_fainting", parameters: {} },
    conditions: [{ id: "check_is_attacker", parameters: {} }],
    actions: [{ id: "modify_stat", parameters: { target: "self", stat, stages: 1 } }]
  }
];

// PS data/abilities.ts asoneglastrier / asonespectrier: Unnerve plus Chilling / Grim Neigh (`stat`)
const asOne = (stat: string): Rule[] => [
  {
    event: { id: "passive", parameters: {} },
    conditions: [],
    actions: [{ id: "block_item_effect", parameters: { item_tag: "berry" } }]
  },
  {
    event: { id: "on_fainting", parameters: {} },
    conditions: [{ id: "check_is_attacker", parameters: {} }],
    actions: [{ id: "modify_stat", parameters: { target: "self", stat, stages: 1 } }]
  }
];

// PS data/abilities.ts lightningrod / stormdrain onTryHit: a `type` move -> boost spa +1; onAnyRedirectTarget draws
// `type` moves
const redirectAbsorb = (type: string): Rule[] => [
  {
    event: { id: "passive", parameters: {} },
    conditions: [],
    actions: [
      { id: "absorb_damage", parameters: { type, effect: "Nullify Only", boost_stat: "Sp. Atk", boost_stages: 1, redirect: true } }
    ]
  }
];

// PS data/abilities.ts illuminate / keeneye (and mindseye): accuracy can't be lowered, ignores evasion
const accuracyGuard = (): Rule[] => [
  {
    event: { id: "passive", parameters: {} },
    conditions: [],
    actions: [{ id: "immunity", parameters: { target: "self", immunity_type: "Stat Changes", stat: "Accuracy" } }]
  },
  {
    event: { id: "passive", parameters: {} },
    conditions: [],
    actions: [{ id: "ignore_evasion", parameters: {} }]
  }
];

// PS data/abilities.ts motordrive / wellbakedbody onTryHit: a `type` move -> boost `stat` by `stages`, return null
const absorbBoost = (type: string, stat: string, stages: number): Rule[] => [
  {
    event: { id: "passive", parameters: {} },
    conditions: [],
    actions: [
      { id: "absorb_damage", parameters: { type, effect: "Nullify Only", boost_stat: stat, boost_stages: stages } }
    ]
  }
];

// PS data/abilities.ts ironbarbs / roughskin: a contact hit costs the attacker 1/8 of its max HP
const contactRecoil = (): Rule[] => [
  {
    event: { id: "on_turn_start", parameters: {} },
    conditions: [],
    actions: [
      { id: "display_badge", parameters: { text: "[name]'s skin is rough, threatening anyone making contact!" } }
    ]
  },
  {
    event: { id: "passive", parameters: {} },
    conditions: [],
    actions: [{ id: "contact_recoil", parameters: { percent: 12.5 } }]
  }
];

// PS data/abilities.ts darkaura / fairyaura: `type` moves of every active Pokémon get the aura boost
const auraAbility = (type: string): Rule[] => [
  {
    event: { id: "passive", parameters: {} },
    conditions: [],
    actions: [{ id: "mold_breaker_immune", parameters: {} }]
  },
  {
    event: { id: "passive", parameters: {} },
    conditions: [],
    actions: [{ id: "apply_aura", parameters: { move_type: type, multiplier: "5448/4096" } }]
  }
];

// PS data/abilities.ts multiscale / shadowshield: half damage taken at full HP
const fullHpHalve = (): Rule[] => [
  {
    event: { id: "passive", parameters: { owner: "Target" } },
    conditions: [
      { id: "check_is_target", parameters: {} },
      { id: "check_hp_percent", parameters: { operator: "Equal To", value: 100 } }
    ],
    actions: [{ id: "multiply_damage", parameters: { multiplier: 0.5, step: "Damage" } }]
  }
];

// PS data/abilities.ts moldbreaker / teravolt / turboblaze onModifyMove: move.ignoreAbility = true (breakable
// abilities); onStart announces it with `text`
const moldBreaker = (text: string): Rule[] => [
  {
    event: { id: "passive", parameters: {} },
    conditions: [],
    actions: [{ id: "bypass_abilities", parameters: {} }]
  },
  {
    event: { id: "on_enter_field", parameters: {} },
    conditions: [],
    actions: [{ id: "display_badge", parameters: { text } }]
  }
];

// PS data/abilities.ts dauntlessshield / intrepidsword: +1 `stat` on entry
const heroEntryBoost = (text: string, stat: string): Rule[] => [
  {
    event: { id: "on_enter_field", parameters: {} },
    conditions: [],
    actions: [
      { id: "display_badge", parameters: { text } },
      { id: "modify_stat", parameters: { target: "self", stat, stages: 1 } }
    ],
    once: true
  }
];

// PS data/abilities.ts flareboost / marvelscale / toxicboost: `stat` x1.5 while the status condition holds
const statusStatBoost = (operator: string, status: string, stat: string): Rule[] => [
  {
    event: { id: "passive", parameters: {} },
    conditions: [{ id: "check_status", parameters: { target: "self", operator, status_value: status } }],
    actions: [{ id: "multiply_stat", parameters: { target: "self", stat, multiplier: 1.5 } }]
  }
];

// PS data/abilities.ts dragonsmaw / rockypayload / steelworker / transistor (Attack step), steelyspirit
// (the side's Base Power): `type` moves x`multiplier`
const typeAttackBoost = (owner: string, type: string, multiplier: number | string, step: string): Rule[] => [
  {
    event: { id: "passive", parameters: { owner } },
    conditions: [{ id: "check_move_type", parameters: { operator: "Equal To", value: type } }],
    actions: [{ id: "multiply_damage", parameters: { multiplier, step } }]
  }
];

// PS data/abilities.ts lingeringaroma / mummy (`give`) / wanderingspirit (`swap`): a contact hit gives the
// holder's ability to the attacker, or swaps the two
const contactAbilityChange = (mode: string): Rule[] => [
  {
    event: { id: "on_attack_hit", parameters: { owner: "Target" } },
    conditions: [{ id: "check_move_flag", parameters: { operator: "Equal To", flag_value: "contact" } }],
    actions: [{ id: "spread_ability", parameters: { mode } }]
  }
];

export const AbilityMechanics: Record<string, Rule[]> = campaignRegistry({
  "adaptability": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "modify_stab_multiplier",
          "parameters": {}
        }
      ]
    }
  ],
  "aerilate": ateAbility("flying"),
  "aftermath": [
    {
      "event": {
        "id": "on_fainting",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_is_target",
          "parameters": {}
        },
        {
          "id": "check_move_flag",
          "parameters": {
            "operator": "Equal To",
            "flag_value": "contact"
          }
        },
        {
          "id": "check_ability",
          "parameters": {
            "target": "everyone",
            "operator": "Not Equal To",
            "value": "damp"
          }
        }
      ],
      "actions": [
        {
          "id": "deal_damage",
          "parameters": {
            "target": "attacker",
            "damage_type": "Percent Max HP",
            "amount": "25"
          }
        }
      ]
    }
  ],
  "air-lock": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "suppress_weather",
          "parameters": {}
        }
      ]
    }
  ],
  "analytic": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker"
        }
      },
      "conditions": [
        {
          "id": "check_is_attacker",
          "parameters": {}
        },
        {
          "id": "check_is_last",
          "parameters": {}
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": "5325/4096",
            "step": "Base Power"
          }
        }
      ]
    }
  ],
  "anger-point": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "owner": "Target"
        }
      },
      "conditions": [
        {
          "id": "check_critical",
          "parameters": {}
        }
      ],
      "actions": [
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Attack",
            "stages": 12
          }
        }
      ]
    }
  ],
  "anger-shell": [
    {
      "once": true,
      "event": {
        "id": "on_hp_drops_below",
        "parameters": {
          "threshold": 50,
          "defer_until_move_ends": "True"
        }
      },
      "conditions": [
        {
          "id": "check_damage_category",
          "parameters": {
            "operator": "Equal To",
            "value": "Attack Move"
          }
        }
      ],
      "actions": [
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Attack",
            "stages": 1
          }
        },
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Special Attack",
            "stages": 1
          }
        },
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Speed",
            "stages": 1
          }
        },
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Defense",
            "stages": -1
          }
        },
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Special Defense",
            "stages": -1
          }
        }
      ]
    }
  ],
  "anticipation": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "anticipation_shudder",
          "parameters": {
            "log_text": "😰 [name] shuddered with Anticipation!",
            "check_super_effective": "True",
            "check_ohko": "True",
            "check_self_destruct": "False"
          }
        }
      ]
    }
  ],
  "arena-trap": [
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
        }
      ],
      "actions": [
        {
          "id": "trap_opponents",
          "parameters": {}
        }
      ]
    }
  ],
  "armor-tail": priorityBlock(),
  "aroma-veil": [
    // PS aromaveil onAllyTryAddVolatile
    {
      "event": { "id": "passive", "parameters": {} },
      "conditions": [],
      "actions": [{ "id": "immunity", "parameters": { "immunity_type": "Status Conditions", "status": "attract", "protects_allies": true } }]
    },
    {
      "event": { "id": "passive", "parameters": {} },
      "conditions": [],
      "actions": [{ "id": "immunity", "parameters": { "immunity_type": "Status Conditions", "status": "disable", "protects_allies": true } }]
    },
    {
      "event": { "id": "passive", "parameters": {} },
      "conditions": [],
      "actions": [{ "id": "immunity", "parameters": { "immunity_type": "Status Conditions", "status": "encore", "protects_allies": true } }]
    },
    {
      "event": { "id": "passive", "parameters": {} },
      "conditions": [],
      "actions": [{ "id": "immunity", "parameters": { "immunity_type": "Status Conditions", "status": "heal block", "protects_allies": true } }]
    },
    {
      "event": { "id": "passive", "parameters": {} },
      "conditions": [],
      "actions": [{ "id": "immunity", "parameters": { "immunity_type": "Status Conditions", "status": "taunt", "protects_allies": true } }]
    },
    {
      "event": { "id": "passive", "parameters": {} },
      "conditions": [],
      "actions": [{ "id": "immunity", "parameters": { "immunity_type": "Status Conditions", "status": "torment", "protects_allies": true } }]
    }
  ],
  "as-one-glastrier": asOne("Attack"),
  "as-one-spectrier": asOne("Special Attack"),
  "aura-break": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "mold_breaker_immune",
          "parameters": {}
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
          "id": "aura_break",
          "parameters": {
            "target_aura_type": "all",
            "effect": "Invert",
            "multiplier": "3072/4096"
          }
        }
      ]
    }
  ],
  "bad-dreams": [
    {
      "event": {
        "id": "on_turn_end",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "deal_damage",
          "parameters": {
            "target": "all_enemies",
            "damage_type": "Percent Max HP",
            "amount": "12.5",
            "only_if_status": "sleep"
          }
        }
      ]
    }
  ],
  "ball-fetch": [
    {
      "event": {
        "id": "on_turn_start",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name]'s Ball Fetch is active!"
          }
        }
      ]
    }
  ],
  "battery": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker Side"
        }
      },
      "conditions": [
        {
          "id": "check_attacker_is_ally",
          "parameters": {}
        },
        {
          "id": "check_move_category",
          "parameters": {
            "operator": "Equal To",
            "value": "Special"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": "5325/4096",
            "step": "Base Power"
          }
        }
      ]
    }
  ],
  "battle-armor": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",
          "parameters": {
            "immunity_type": "Critical Hits"
          }
        }
      ]
    }
  ],
  "battle-bond": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "unsuppressable",
          "parameters": {}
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
          "id": "cannot_be_copied",
          "parameters": {}
        }
      ]
    },
    {
      "event": {
        "id": "on_foe_ko",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_species",
          "parameters": {
            "target": "self",
            "operator": "Equal To",
            "species_id": "greninja",
            "include_forms": true
          }
        },
        {
          "id": "check_species",
          "parameters": {
            "target": "self",
            "operator": "Not Equal To",
            "species_id": "greninja-ash"
          }
        }
      ],
      "actions": [
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Attack",
            "stages": 1
          }
        },
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Sp. Atk",
            "stages": 1
          }
        },
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Speed",
            "stages": 1
          }
        },
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name]'s Battle Bond raised its Attack, Sp. Atk and Speed!"
          }
        }
      ],
      "once": true
    }
  ],
  "beads-of-ruin": ruinAbility("special-defense", true),
  "beast-boost": [
    {
      "event": {
        "id": "on_fainting",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_is_attacker",
          "parameters": {}
        }
      ],
      "actions": [
        {
          "id": "boost_highest_stat",
          "parameters": {
            "target": "self"
          }
        }
      ]
    }
  ],
  "berserk": [
    {
      "event": {
        "id": "on_hp_drops_below",
        "parameters": {
          "threshold": 50,
          "defer_until_move_ends": "True"
        }
      },
      "conditions": [
        {
          "id": "check_damage_category",
          "parameters": {
            "operator": "Equal To",
            "value": "Attack Move"
          }
        }
      ],
      "actions": [
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Special Attack",
            "stages": 1
          }
        }
      ]
    }
  ],
  "big-pecks": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",

          "parameters": {

            "target": "self",

            "immunity_type": "Stat Changes",

            "stat": "Defense"

          }
        }
      ]
    }
  ],
  "blaze": pinchTypeBoost("fire"),
  "bulletproof": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",
          "parameters": {
            "immunity_type": "Move Attribute",
            "attribute": "Bullet Moves"
          }
        }
      ]
    }
  ],
  // PS cheekpouch.onEatItem: this.heal(pokemon.baseMaxhp / 3)
  "cheek-pouch": [
    {
      "event": { "id": "on_eat_berry", "parameters": {} },
      "conditions": [],
      "actions": [{ "id": "restore_hp", "parameters": { "target": "self", "heal_type": "Percent Max HP", "amount": "1/3", "log_text": "🐹 [ability] restored additional HP! (+[amount] HP)" } }]
    }
  ],
  "chilling-neigh": koBoost("Attack"),
  "chlorophyll": weatherSpeed("Sunshine"),
  "clear-body": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",

          "parameters": {

            "immunity_type": "Stat Changes",

            "stat": "all"

          }
        }
      ]
    }
  ],
  "cloud-nine": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "suppress_weather",
          "parameters": {}
        }
      ]
    }
  ],
  "color-change": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "color_change_on_hit",
          "parameters": {}
        }
      ]
    }
  ],
  "comatose": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "comatose_status_treatment",
          "parameters": {}
        }
      ]
    }
  ],
  // PS data/abilities.ts commander.onUpdate (also onStart / onAnySwitchIn): Tatsugiri with a Dondozo ally (doubles)
  // becomes 'commanding' (can't be hit, skips its actions, can't switch) and the Dondozo 'commanded' (+2 in every stat,
  // PS conditions.ts commanded.onStart), whichever enters last; it ends once the Dondozo has fainted
  "commander": [
    {
      "event": { "id": "on_update", "parameters": {} },
      "conditions": [
        { "id": "check_species", "parameters": { "target": "self", "species_id": "tatsugiri", "include_forms": true } },
        { "id": "check_species", "parameters": { "target": "other_allies", "species_id": "dondozo" } },
        { "id": "check_status", "parameters": { "target": "self", "operator": "Not Equal To", "status_value": "Commanding" } },
        { "id": "check_status", "parameters": { "target": "other_allies", "operator": "Not Equal To", "status_value": "Commanded" } }
      ],
      "actions": [
        { "id": "apply_status", "parameters": { "target": "self", "status_name": "Commanding", "chance": 100 } },
        { "id": "apply_status", "parameters": { "target": "other_allies", "status_name": "Commanded", "chance": 100 } },
        { "id": "modify_stat", "parameters": { "target": "other_allies", "stat": "Attack", "stages": 2 } },{ "id": "modify_stat", "parameters": { "target": "other_allies", "stat": "Defense", "stages": 2 } },{ "id": "modify_stat", "parameters": { "target": "other_allies", "stat": "Sp. Atk", "stages": 2 } },{ "id": "modify_stat", "parameters": { "target": "other_allies", "stat": "Sp. Def", "stages": 2 } },{ "id": "modify_stat", "parameters": { "target": "other_allies", "stat": "Speed", "stages": 2 } }
      ]
    },
    // PS commander.onUpdate: `if (!ally.fainted) return; pokemon.removeVolatile('commanding')` (Dondozo gone: it's free)
    {
      "event": { "id": "on_update", "parameters": {} },
      "conditions": [
        { "id": "check_status", "parameters": { "target": "self", "operator": "Specific Status", "status_value": "Commanding" } },
        { "id": "check_species", "parameters": { "target": "other_allies", "operator": "Not Equal To", "species_id": "dondozo" } }
      ],
      "actions": [
        { "id": "cure_status", "parameters": { "target": "self", "status_name": "Commanding", "log_text": "🫡 [name] came out of its ally's mouth!" } }
      ]
    }
  ],

  "competitive": [
    {
      "event": {
        "id": "on_stat_drop",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Special Attack",
            "stages": 2
          }
        }
      ]
    }
  ],
  "compound-eyes": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "modify_accuracy",
          "parameters": {
            "multiplier": "5325/4096"
          }
        }
      ]
    }
  ],
  "contrary": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "multiply_stat_stages",
          "parameters": {
            "target": "self",
            "multiplier": -1
          }
        }
      ]
    }
  ],
  "corrosion": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_status_immunity",
          "parameters": {
            "status": "poison",
            "bypass_type": ["steel", "poison"]
          }
        }
      ]
    }
  ],
  "costar": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "copy_ally_stat_stages",
          "parameters": {}
        }
      ]
    }
  ],
  "cotton-down": [
    {
      "event": {
        "id": "on_damage_taken",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "modify_stat",
          "parameters": {
            "target": "everyone_except_self",
            "stat": "Speed",
            "stages": -1
          }
        }
      ]
    }
  ],
  // PS cudchew.onEatItem / onResidual (order 28, sub 2): a Berry it eats is eaten again at the end of the next turn
  "cud-chew": [
    {
      "event": { "id": "on_eat_berry", "parameters": {} },
      "conditions": [],
      "actions": [{ "id": "eat_berry_later", "parameters": { "residual_order": 28, "residual_sub": 2, "log_text": "🐮 [name] saved the digested [item] for later with [ability]!", "eat_text": "🐮 [name] ate its saved [item] via [ability]!" } }]
    }
  ],
  "curious-medicine": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "reset_stat_stages",
          "parameters": {
            "target": "other_allies",
            "log_text": "💊 [name]'s Curious Medicine reset the stat changes of its allies!"
          }
        }
      ]
    }
  ],
  "cursed-body": [
    {
      "event": {
        "id": "on_damage_taken",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_chance",
          "parameters": {
            "chance": 30
          }
        }
      ],
      "actions": [
        {
          "id": "disable_move",
          "parameters": {
            "target": "attacker"
          }
        }
      ]
    }
  ],
  "cute-charm": contactStatus("infatuated"),
  "damp": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",

          "parameters": {
            "immunity_type": "Move Attribute",
            "attribute": "Explosions"
          }
        }
      ]
    }
  ],
  "dancer": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "copy_move_by_flag",
          "parameters": {
            "move_flag": "dance"
          }
        }
      ]
    }
  ],
  "dark-aura": auraAbility("dark"),
  "dauntless-shield": heroEntryBoost("[name]'s Defense rose via Dauntless Shield!", "Defense"),
  "dazzling": priorityBlock(),
  "defeatist": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_hp_percent",
          "parameters": {
            "target": "self",
            "operator": "Less Than or Equal To",
            "value": 50
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_stat",
          "parameters": {
            "target": "self",
            "stat": "Attack",
            "multiplier": 0.5
          }
        },
        {
          "id": "multiply_stat",
          "parameters": {
            "target": "self",
            "stat": "Special Attack",
            "multiplier": 0.5
          }
        }
      ]
    }
  ],
  "defiant": [
    {
      "event": {
        "id": "on_stat_drop",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Attack",
            "stages": 2
          }
        }
      ]
    }
  ],
  "delta-stream": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "set_weather",
          "parameters": {
            "weather_name": "Strong Winds",
            "strong": true
          }
        }
      ]
    }
  ],
  "desolate-land": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "set_weather",
          "parameters": {
            "weather_name": "Harsh Sunshine",
            "strong": true
          }
        }
      ]
    }
  ],
  "disguise": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_combatant_field",
          "parameters": {
            "target": "self",
            "field": "disguise_busted",
            "operator": "False"
          }
        },
        {
          "id": "check_form",
          "parameters": {
            "target": "self",
            "operator": "Not Equal To",
            "form_suffix": "-busted"
          }
        }
      ],
      "actions": [
        {
          "id": "damage_shield",
          "parameters": {
            "state_field": "disguise_busted",
            "recoil_percent": 12.5,
            "blocked_categories": "physical, special"
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_hit_taken",
        "parameters": {
          "hit_result": "Blocked"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "change_form",
          "parameters": {
            "target": "self",
            "form_suffix": "-busted"
          }
        }
      ]
    }
  ],
  "download": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "download_boost",
          "parameters": {}
        }
      ]
    }
  ],
  "dragonize": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "convert_move_type",
          "parameters": {
            "from_type": "normal",
            "to_type": "dragon"
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker"
        }
      },
      "conditions": [
        {
          "id": "check_original_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "normal"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": "4915/4096",
            "step": "Base Power"
          }
        }
      ]
    }
  ],
  "dragons-maw": typeAttackBoost("Attacker", "dragon", 1.5, "Attack"),
  "drizzle": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "set_weather",
          "parameters": {
            "weather_name": "Rain"
          }
        }
      ]
    }
  ],
  "drought": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "set_weather",
          "parameters": {
            "weather_name": "Sunshine"
          }
        }
      ]
    }
  ],
  "dry-skin": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "absorb_damage",
          "parameters": {
            "type": "Water",
            "effect": "Heal 25%"
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Target"
        }
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "fire"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 1.25,
            "step": "Base Power"
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_turn_end",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_weather",
          "parameters": {
            "operator": "Equal To",
            "weather_value": "sun"
          }
        }
      ],
      "actions": [
        {
          "id": "deal_damage",
          "parameters": {
            "target": "self",
            "damage_type": "Percent Max HP",
            "amount": "12.5",
            "log_text": "☀️ [name] took damage from its [ability] in the sunlight! (-[amount] HP)"
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_turn_end",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_weather",
          "parameters": {
            "operator": "Equal To",
            "weather_value": "rain"
          }
        }
      ],
      "actions": [
        {
          "id": "heal_percent",
          "parameters": {
            "target": "self",
            "percent": 12.5,
            "log_text": "🌧️ [name] was healed by its [ability] in the rain! (+[amount] HP)"
          }
        }
      ]
    }
  ],
  "early-bird": [
    // PS data/conditions.ts slp.onBeforeMove: `if (pokemon.hasAbility('earlybird')) pokemon.statusState.time--;`
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "status_countdown_multiplier", "parameters": { "status": "sleep", "multiplier": 2 } }] }
  ],
  "earth-eater": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "absorb_damage",
          "parameters": {
            "type": "Ground",
            "effect": "Heal 25%"
          }
        }
      ]
    }
  ],
  "effect-spore": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "owner": "Target"
        }
      },
      "conditions": [
        {
          "id": "check_move_flag",
          "parameters": {
            "operator": "Equal To",
            "flag_value": "contact"
          }
        }
      ],
      "actions": [
        {
          "id": "apply_status",
          "parameters": {
            "target": "attacker",
            "status_name": "Poisoned",
            "chance": 10,
            "is_secondary": false
          }
        },
        {
          "id": "apply_status",
          "parameters": {
            "target": "attacker",
            "status_name": "Paralyzed",
            "chance": 10,
            "is_secondary": false
          }
        },
        {
          "id": "apply_status",
          "parameters": {
            "target": "attacker",
            "status_name": "Asleep",
            "chance": 10,
            "is_secondary": false
          }
        }
      ]
    }
  ],
  "electric-surge": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "set_terrain",
          "parameters": {
            "terrain_name": "Electric"
          }
        }
      ]
    }
  ],
  // PS electromorphosis.onDamagingHit: target.addVolatile('charge')
  "electromorphosis": [
    { "event": { "id": "on_damage_taken", "parameters": {} }, "conditions": [], "actions": [
      { "id": "apply_status", "parameters": { "target": "self", "status_name": "Charged", "log_text": "⚡ [name]'s [ability] made it Charged!" } }
    ] }
  ],
  // PS data/abilities.ts embodyaspectcornerstone.onStart: +1 defense each time the Terastallized Ogerpon starts (its Tera form only)
  "embody-aspect-cornerstone": embodyAspect("defense"),
  // PS data/abilities.ts embodyaspecthearthflame.onStart: +1 attack each time the Terastallized Ogerpon starts (its Tera form only)
  "embody-aspect-hearthflame": embodyAspect("attack"),
  // PS data/abilities.ts embodyaspectteal.onStart: +1 speed each time the Terastallized Ogerpon starts (its Tera form only)
  "embody-aspect-teal": embodyAspect("speed"),
  // PS data/abilities.ts embodyaspectwellspring.onStart: +1 special-defense each time the Terastallized Ogerpon starts (its Tera form only)
  "embody-aspect-wellspring": embodyAspect("special-defense"),
  "emergency-exit": [
    // PS emergencyexit.onEmergencyExit: switch out when damage takes it from above half its max HP to half or less
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "switch_out_below_hp", "parameters": { "threshold": 50 } }] }
  ],
  "fairy-aura": auraAbility("fairy"),
  "filter": superEffectiveFilter(),
  "flame-body": contactStatus("burned"),
  "flare-boost": statusStatBoost("Specific Status", "Burn", "Sp. Atk"),
  "flash-fire": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "absorb_damage",
          "parameters": {
            "type": "Fire",
            "effect": "Power Up Offense"
          }
        }
      ]
    }
  ],
  "flower-gift": [
    // PS flowergift.onAllyModifyAtk / onAllyModifySpD: 1.5x in the boosted Pokémon's sun, only while the holder is Cherrim
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_species", "parameters": { "target": "self", "operator": "Equal To", "species_id": "cherrim", "include_forms": true } }], "actions": [{ "id": "side_stat_multiplier", "parameters": { "stat": "Attack", "multiplier": 1.5, "weather": "Sun" } }, { "id": "side_stat_multiplier", "parameters": { "stat": "Sp. Def", "multiplier": 1.5, "weather": "Sun" } }] }
  ],
  "flower-veil": [
    // PS flowerveil.onAllyTryBoost / onAllySetStatus / onAllyTryAddVolatile (Yawn): Grass types on its side
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "type_guard", "parameters": { "type": "Grass", "stat_drops": true, "statuses": true } }] }
  ],
  "fluffy": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Target"
        }
      },
      "conditions": [
        {
          "id": "check_move_flag",
          "parameters": {
            "operator": "Equal To",
            "flag_value": "contact"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 0.5,
            "step": "Damage"
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Target"
        }
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "fire"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 2,
            "step": "Damage"
          }
        }
      ]
    }
  ],
  // PS forecast.onWeatherChange / onStart: Castform-Sunny in sun, -Rainy in rain, -Snowy in hail / snow, else Castform
  // (pokemon.effectiveWeather): the moment the weather changes (on_weather_change), on entry, and at turn start / end
  // (on_form_shift: Cloud Nine coming or going)
  "forecast": [
    ...['on_form_shift', 'on_weather_change', 'on_enter_field'].flatMap(id => [
      {"event": {"id": id, "parameters": {}}, "conditions": [{"id": "check_species", "parameters": {"target": "self", "operator": "Equal To", "species_id": "castform", "include_forms": "true"}}, {"id": "check_weather", "parameters": {"target": "self", "operator": "Equal To", "weather_value": "Sun"}}, {"id": "check_form", "parameters": {"target": "self", "operator": "Not Equal To", "form_suffix": "-sunny"}}], "actions": [{"id": "change_form", "parameters": {"target": "self", "species_id": "castform-sunny", "types": ["fire"], "revert_on": "Switch Out", "log_text": "🌦️ [name] transformed!"}}]},
      {"event": {"id": id, "parameters": {}}, "conditions": [{"id": "check_species", "parameters": {"target": "self", "operator": "Equal To", "species_id": "castform", "include_forms": "true"}}, {"id": "check_weather", "parameters": {"target": "self", "operator": "Equal To", "weather_value": "Rain"}}, {"id": "check_form", "parameters": {"target": "self", "operator": "Not Equal To", "form_suffix": "-rainy"}}], "actions": [{"id": "change_form", "parameters": {"target": "self", "species_id": "castform-rainy", "types": ["water"], "revert_on": "Switch Out", "log_text": "🌦️ [name] transformed!"}}]},
      {"event": {"id": id, "parameters": {}}, "conditions": [{"id": "check_species", "parameters": {"target": "self", "operator": "Equal To", "species_id": "castform", "include_forms": "true"}}, {"id": "check_weather", "parameters": {"target": "self", "operator": "Equal To", "weather_value": "Snow"}}, {"id": "check_form", "parameters": {"target": "self", "operator": "Not Equal To", "form_suffix": "-snowy"}}], "actions": [{"id": "change_form", "parameters": {"target": "self", "species_id": "castform-snowy", "types": ["ice"], "revert_on": "Switch Out", "log_text": "🌦️ [name] transformed!"}}]},
      {"event": {"id": id, "parameters": {}}, "conditions": [{"id": "check_species", "parameters": {"target": "self", "operator": "Equal To", "species_id": "castform", "include_forms": "true"}}, {"id": "check_weather", "parameters": {"target": "self", "operator": "Equal To", "weather_value": "Hail"}}, {"id": "check_form", "parameters": {"target": "self", "operator": "Not Equal To", "form_suffix": "-snowy"}}], "actions": [{"id": "change_form", "parameters": {"target": "self", "species_id": "castform-snowy", "types": ["ice"], "revert_on": "Switch Out", "log_text": "🌦️ [name] transformed!"}}]},
      {"event": {"id": id, "parameters": {}}, "conditions": [{"id": "check_species", "parameters": {"target": "self", "operator": "Equal To", "species_id": "castform", "include_forms": "true"}}, {"id": "check_weather", "parameters": {"target": "self", "operator": "Not Equal To", "weather_value": "Sun"}}, {"id": "check_weather", "parameters": {"target": "self", "operator": "Not Equal To", "weather_value": "Rain"}}, {"id": "check_weather", "parameters": {"target": "self", "operator": "Not Equal To", "weather_value": "Snow"}}, {"id": "check_weather", "parameters": {"target": "self", "operator": "Not Equal To", "weather_value": "Hail"}}], "actions": [{"id": "change_form", "parameters": {"target": "self", "revert": "True", "log_text": "🌦️ [name] transformed!"}}]}
    ])
  ],
  "forewarn": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "forewarn_reveal",
          "parameters": {}
        }
      ]
    }
  ],
  "friend-guard": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Target Side"
        }
      },
      "conditions": [
        {
          "id": "check_target_is_ally",
          "parameters": {
            "operator": "Equal To"
          },
          "group": 0
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 0.75,
            "step": "Damage"
          }
        }
      ]
    }
  ],
  "frisk": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "frisk_opponents",
          "parameters": {}
        }
      ]
    }
  ],
  "full-metal-body": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",

          "parameters": {

            "immunity_type": "Stat Changes",

            "stat": "all"

          }
        }
      ]
    }
  ],
  "fur-coat": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "multiply_stat",
          "parameters": {
            "target": "self",
            "stat": "Defense",
            "multiplier": 2
          }
        }
      ]
    }
  ],
  "gale-wings": [
    // PS galewings.onModifyPriority: `move?.type === 'Flying' && pokemon.hp === pokemon.maxhp` -> priority + 1
    { "event": { "id": "passive", "parameters": {} }, "conditions": [
      { "id": "check_original_move_type", "parameters": { "operator": "Equal To", "value": "flying" } },
      { "id": "check_hp_percent", "parameters": { "target": "self", "operator": "Equal To", "threshold": 100 } }
    ], "actions": [{ "id": "modify_priority", "parameters": { "amount": 1 } }] }
  ],
  "galvanize": ateAbility("electric"),
  // PS gluttony: a pinch Berry (25%) is eaten at 50% (berries' `hp <= maxhp / 2 && abilityState.gluttony`)
  "gluttony": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "berry_pinch_threshold", "parameters": { "threshold": 50 } }] }
  ],
  // PS goodasgold.onTryHit: `move.category === 'Status' && target !== source` -> immune
  "good-as-gold": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "immunity", "parameters": { "immunity_type": "Opponent Status Moves" } }] }
  ],
  "gooey": contactSpeedDrop(),
  "gorilla-tactics": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "multiply_stat",
          "parameters": {
            "target": "self",
            "stat": "Attack",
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
      "conditions": [],
      "actions": [
        {
          "id": "choice_lock",
          "parameters": {
            "target": "self"
          }
        }
      ]
    }
  ],
  "grass-pelt": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_terrain",
          "parameters": {
            "operator": "Equal To",
            "value": "Grassy"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_stat",
          "parameters": {
            "target": "self",
            "stat": "Defense",
            "multiplier": 1.5
          }
        }
      ]
    }
  ],
  "grassy-surge": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "set_terrain",
          "parameters": {
            "terrain_name": "Grassy"
          }
        }
      ]
    }
  ],
  "grim-neigh": koBoost("Special Attack"),
  "guard-dog": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "suction_cups_anchored",
          "parameters": {}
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
          "id": "intimidate_boost",
          "parameters": {
            "stat": "Attack"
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
          "id": "block_forced_switch",
          "parameters": {
            "target": "self"
          }
        }
      ]
    }
  ],
  "gulp-missile": [
    {
      "event": {
        "id": "on_turn_start",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name] swallows prey upon using Surf/Dive and spits it back when hit!"
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_using_move",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_name",
          "parameters": {
            "operator": "Equal To",
            "value": "Surf, Dive"
          }
        },
        {
          "id": "check_hp_percent",
          "parameters": {
            "target": "self",
            "operator": "Greater Than",
            "threshold": 50
          }
        }
      ],
      "actions": [
        {
          "id": "change_form",
          "parameters": {
            "target": "self",
            "form_suffix": "-gulping",
            "log_text": "🐟 [name] swallowed a prey! (Gulping Forme)"
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_using_move",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_name",
          "parameters": {
            "operator": "Equal To",
            "value": "Surf, Dive"
          }
        },
        {
          "id": "check_hp_percent",
          "parameters": {
            "target": "self",
            "operator": "Less Than or Equal To",
            "threshold": 50
          }
        }
      ],
      "actions": [
        {
          "id": "change_form",
          "parameters": {
            "target": "self",
            "form_suffix": "-gorging",
            "log_text": "🐟 [name] swallowed a prey! (Gorging Forme)"
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_hit_taken",
        "parameters": {
          "hit_result": "Damaged"
        }
      },
      "conditions": [
        {
          "id": "check_form",
          "parameters": {
            "target": "self",
            "operator": "Equal To",
            "form_suffix": "-gulping"
          }
        }
      ],
      "actions": [
        {
          "id": "deal_damage",
          "parameters": {
            "target": "target",
            "damage_type": "Percent Max HP",
            "amount": 25,
            "log_text": "💥 [ability] spat out its prey at [name]! (-[amount] HP)"
          }
        },
        {
          "id": "modify_stat",
          "parameters": {
            "target": "target",
            "stat": "Defense",
            "stages": -1
          }
        },
        {
          "id": "change_form",
          "parameters": {
            "target": "self",
            "revert": "True"
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_hit_taken",
        "parameters": {
          "hit_result": "Damaged"
        }
      },
      "conditions": [
        {
          "id": "check_form",
          "parameters": {
            "target": "self",
            "operator": "Equal To",
            "form_suffix": "-gorging"
          }
        }
      ],
      "actions": [
        {
          "id": "deal_damage",
          "parameters": {
            "target": "target",
            "damage_type": "Percent Max HP",
            "amount": 25,
            "log_text": "💥 [ability] spat out its prey at [name]! (-[amount] HP)"
          }
        },
        {
          "id": "apply_status",
          "parameters": {
            "target": "target",
            "status_name": "Paralyzed",
            "chance": 100
          }
        },
        {
          "id": "change_form",
          "parameters": {
            "target": "self",
            "revert": "True"
          }
        }
      ]
    }
  ],
  "guts": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_status",
          "parameters": {
            "target": "self",
            "operator": "Any Status"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_stat",
          "parameters": {
            "target": "self",
            "stat": "Attack",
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
      "conditions": [],
      "actions": [
        {
          "id": "ignore_status_effect",
          "parameters": {
            "target": "self",
            "status": "burn",
            "effect": "attack_penalty"
          }
        }
      ]
    }
  ],
  "hadron-engine": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "set_terrain",
          "parameters": {
            "terrain_name": "Electric"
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
          "id": "check_terrain",
          "parameters": {
            "operator": "Equal To",
            "value": "Electric"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_stat",
          "parameters": {
            "target": "self",
            "stat": "Sp. Atk",
            "multiplier": "5461/4096"
          }
        }
      ]
    }
  ],
  // PS harvest.onResidual (order 28, sub 2): `if (this.field.isWeather(['sunnyday', 'desolateland']) ||
  // this.randomChance(1, 2))` with no item and a Berry as its last used-up item: setItem(lastItem)
  "harvest": [0, 1].map(rainy => ({
    "event": { "id": "on_turn_end", "parameters": { "residual_order": 28, "residual_sub": 2 } },
    "conditions": [
      { "id": "check_held_item", "parameters": { "target": "self", "operator": "Used Up a Berry" } },
      { "id": "check_weather", "parameters": { "operator": rainy ? "Not Equal To" : "Equal To", "weather_value": "sun", "target": "field" } },
      ...(rainy ? [{ "id": "check_chance", "parameters": { "chance": 50, "override_key": "harvest" } }] : [])
    ],
    "actions": [{ "id": "restore_item", "parameters": { "target": "self", "log_text": "🍎 [name]'s [ability] harvested a [Item]!" } }]
  })),
  // PS healer.onResidual (order 5, sub 3): an ally with a major status, randomChance(3, 10): cureStatus()
  "healer": [
    {
      "event": { "id": "on_turn_end", "parameters": { "residual_order": 5, "residual_sub": 3 } },
      "conditions": [
        { "id": "check_status", "parameters": { "target": "other_allies", "operator": "Any Status" } },
        { "id": "check_chance", "parameters": { "chance": 30, "override_key": "healer" } }
      ],
      "actions": [{ "id": "cure_status", "parameters": { "target": "other_allies", "status_name": "major", "log_text": "💖 [user]'s [ability] cured [name]'s [status]!" } }]
    }
  ],
  "heatproof": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Target"
        }
      },
      "conditions": [
        {
          "id": "check_is_target",
          "parameters": {}
        },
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
            "multiplier": 0.5,
            "step": "Attack"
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
          "id": "modify_status_damage",
          "parameters": {
            "status_name": "burn",
            "multiplier": 0.5
          }
        }
      ]
    }
  ],
  // PS data/abilities.ts heavymetal.onModifyWeight: weighthg * 2 (breakable)
  "heavy-metal": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "modify_weight", "parameters": { "multiplier": 2 } }] }
  ],
  "honey-gather": [
    {
      "event": {
        "id": "on_turn_start",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name]'s Honey Gather is active!"
          }
        }
      ]
    }
  ],
  // PS data/abilities.ts hospitality.onStart: heal(baseMaxhp / 4) to each adjacent ally
  "hospitality": [
    {"event": {"id": "on_enter_field", "parameters": {}}, "conditions": [], "actions": [{"id": "restore_hp", "parameters": {"target": "other_allies", "heal_type": "Flat HP", "amount": "floor([target.max_hp] / 4)", "log_text": "🍵 [name] drank the tea and restored [amount] HP!"}}]}
  ],
  "huge-power": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "multiply_stat",
          "parameters": {
            "target": "self",
            "stat": "Attack",
            "multiplier": 2
          }
        }
      ]
    }
  ],
  // PS hungerswitch.onResidual (order 29): Morpeko and Morpeko-Hangry swap every end of turn; flags failroleplay, noreceiver, noentrain, notrace
  "hunger-switch": [
    {"event": {"id": "on_turn_end", "parameters": {"residual_order": 29}}, "conditions": [{"id": "check_species", "parameters": {"target": "self", "operator": "Equal To", "species_id": "morpeko", "include_forms": "true"}}], "actions": [{"id": "change_form", "parameters": {"target": "self", "species_id": "morpeko-hangry", "toggle": true, "revert_on": "Switch Out", "log_text": "🍽️ [name] transformed!"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "cannot_be_copied", "parameters": {}}]}
  ],
  "hustle": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_category",
          "parameters": {
            "operator": "Equal To",
            "category_value": "Physical"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_stat",
          "parameters": {
            "target": "self",
            "stat": "Attack",
            "multiplier": 1.5
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker"
        }
      },
      "conditions": [
        {
          "id": "check_move_category",
          "parameters": {
            "operator": "Equal To",
            "category_value": "Physical"
          }
        }
      ],
      "actions": [
        {
          "id": "modify_accuracy",
          "parameters": {
            "multiplier": "3277/4096"
          }
        }
      ]
    }
  ],
  // PS data/abilities.ts hydration.onResidual (order 5, sub 3): cureStatus() in rain (pokemon.effectiveWeather)
  "hydration": [
    {"event": {"id": "on_turn_end", "parameters": {"residual_order": 5, "residual_sub": 3}}, "conditions": [{"id": "check_status", "parameters": {"target": "self", "operator": "Any Status"}}, {"id": "check_weather", "parameters": {"target": "self", "operator": "Equal To", "weather_value": "Rain"}}], "actions": [{"id": "cure_status", "parameters": {"target": "self", "status_name": "major", "log_text": "💧 [name]'s Hydration cured its status!"}}]}
  ],
  "hyper-cutter": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",

          "parameters": {

            "immunity_type": "Stat Changes",

            "stat": "Attack"

          }
        }
      ]
    }
  ],
  "ice-body": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",
          "parameters": {
            "immunity_type": "Hail Damage"
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_turn_end",
        "parameters": {
          "residual_order": 1
        }
      },
      "conditions": [
        {
          "id": "check_weather",
          "parameters": {
            "operator": "Equal To",
            "weather_value": "hail"
          }
        }
      ],
      "actions": [
        {
          "id": "heal_percent",
          "parameters": {
            "target": "self",
            "percent": 6.25,
            "log_text": "❄️ [name]'s [ability] restored its HP! (+[amount] HP)"
          }
        }
      ]
    }
  ],
  "ice-face": [
    {
      event: { id: "on_turn_start", parameters: {} },
      conditions: [],
      actions: [{ id: "display_badge", parameters: { text: "[name]'s Ice Face blocks physical hits!" } }]
    },
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        { id: "check_form", parameters: { target: "self", operator: "Not Equal To", form_suffix: "-noice" } }
      ],
      actions: [
        { id: "damage_shield", parameters: { recoil_percent: 0, blocked_categories: "physical", log_text: "❄️ [name]'s [ability] took the hit and broke! (Noice Forme)" } }
      ]
    },
    {
      event: { id: "on_hit_taken", parameters: { hit_result: "Blocked" } },
      conditions: [
        { id: "check_form", parameters: { target: "self", operator: "Not Equal To", form_suffix: "-noice" } }
      ],
      actions: [
        { id: "change_form", parameters: { target: "self", form_suffix: "-noice", stats: { speed: 130, defense: 70, "special-defense": 50, special_defense: 50 } } }
      ]
    },
    ...["on_weather_change", "on_enter_field"].map((id): Rule => (
      {
        event: { id, parameters: {} },
        conditions: [
          { id: "check_form", parameters: { target: "self", operator: "Equal To", form_suffix: "-noice" } },
          { id: "check_weather", parameters: { operator: "Equal To", weather_value: "Hail" } }
        ],
        actions: [
          { id: "change_form", parameters: { target: "self", revert: "True", log_text: "❄️ [name]'s Ice Face restored its ice mask!" } }
        ]
      }
    ))
  ],
  "ice-scales": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Target"
        }
      },
      "conditions": [
        {
          "id": "check_is_target",
          "parameters": {}
        },
        {
          "id": "check_move_category",
          "parameters": {
            "operator": "Equal To",
            "value": "special"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 0.5,
            "step": "Damage"
          }
        }
      ]
    }
  ],
  "illuminate": accuracyGuard(),
  // PS data/abilities.ts illusion: onBeforeSwitchIn disguise as the last healthy party member, broken by a damaging hit
  // (TurnShared illusion_on_entry, TurnMoveExecutor); flags failroleplay, noreceiver, noentrain, notrace, failskillswap
  "illusion": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "illusion_on_entry", "parameters": {}}, {"id": "cannot_be_copied", "parameters": {}}]}
  ],
  "immunity": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",

          "parameters": {

            "immunity_type": "Status Conditions",

            "status": "poison"

          }
        }
      ]
    }
  ],
  "imposter": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "cannot_be_copied",
          "parameters": {}
        }
      ]
    },
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "imposter_transform",
          "parameters": {}
        }
      ]
    }
  ],
  "infiltrator": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "infiltrates",
          "parameters": {}
        }
      ]
    }
  ],
  "innards-out": [
    {
      "event": {
        "id": "on_fainting",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_is_target",
          "parameters": {}
        }
      ],
      "actions": [
        {
          "id": "damage_on_ko",
          "parameters": {}
        }
      ]
    }
  ],
  "inner-focus": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",
          "parameters": {
            "immunity_type": "Status Conditions",
            "status": "flinch"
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
          "id": "immunity",

          "parameters": {
            "immunity_type": "Ability Effects",
            "ability_name": "Intimidate"
          }
        }
      ]
    }
  ],
  "insomnia": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",
          "parameters": {
            "immunity_type": "Status Conditions",
            "status": "sleep"
          }
        }
      ]
    }
  ],
  "intimidate": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "modify_stat",
          "parameters": {
            "target": "all_enemies",
            "stat": "Attack",
            "stages": -1,
            "source": "intimidate"
          }
        }
      ]
    }
  ],
  "intrepid-sword": heroEntryBoost("[name]'s Attack rose via Intrepid Sword!", "Attack"),
  "iron-barbs": contactRecoil(),
  "iron-fist": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker"
        }
      },
      "conditions": [
        {
          "id": "check_is_attacker",
          "parameters": {}
        },
        {
          "id": "check_move_flag",
          "parameters": {
            "operator": "Equal To",
            "flag_value": "punch"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": "4915/4096",
            "step": "Base Power"
          }
        }
      ]
    }
  ],
  "justified": hitByTypeBoost("Dark", "Attack", 1),
  "keen-eye": accuracyGuard(),
  "klutz": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "suppress_own_item",
          "parameters": {}
        }
      ]
    }
  ],
  // PS data/abilities.ts leafguard.onSetStatus / onTryAddVolatile (yawn): no status in sun (target.effectiveWeather)
  "leaf-guard": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_weather", "parameters": {"target": "self", "operator": "Equal To", "weather_value": "Sun"}}], "actions": [{"id": "block_status", "parameters": {"status": "burn, paralysis, sleep, freeze, poison, yawn"}}]}
  ],
  "levitate": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",

          "parameters": {
            "immunity_type": "Move Type",
            "element_type": "Ground"
          }
        }
      ]
    }
  ],
  // PS data/abilities.ts libero.onPrepareHit: the user becomes the move's type, once per switch-in (TurnMoveExecutor)
  "libero": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "type_change_on_move_use", "parameters": {} }] }
  ],
  // PS data/abilities.ts lightmetal.onModifyWeight: trunc(weighthg / 2) (breakable)
  "light-metal": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "modify_weight", "parameters": { "multiplier": "1/2" } }] }
  ],
  "lightning-rod": redirectAbsorb("Electric"),
  "limber": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",

          "parameters": {

            "immunity_type": "Status Conditions",

            "status": "paralysis"

          }
        }
      ]
    }
  ],
  "lingering-aroma": contactAbilityChange("give"),
  "liquid-ooze": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "liquid_ooze",
          "parameters": {}
        }
      ]
    }
  ],
  // PS liquidvoice.onModifyType (priority -1): sound moves become Water (no power boost)
  "liquid-voice": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_move_flag", "parameters": {"operator": "Equal To", "flag_value": "sound"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "water"}}]}
  ],
  "long-reach": [
    // PS longreach onModifyMove: delete move.flags.contact
    {
      "event": { "id": "passive", "parameters": {} },
      "conditions": [],
      "actions": [{ "id": "prevents_contact", "parameters": {} }]
    }
  ],
  "magic-bounce": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "bounce_reflectable",
          "parameters": {
            "target": "self"
          }
        }
      ]
    }
  ],
  "magic-guard": [
    {
      "event": {
        "id": "on_damage_calculation",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_damage_category",
          "parameters": {
            "operator": "Equal To",
            "value": "Non-Attack (Indirect)"
          },
          "group": 0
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
  "magician": [
    {
      "event": {
        "id": "on_after_move",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_category",
          "parameters": {
            "operator": "Not Equal To",
            "value": "status"
          }
        },
        {
          "id": "check_held_item",
          "parameters": {
            "target": "self",
            "operator": "No Item"
          }
        }
      ],
      "actions": [
        {
          "id": "pickpocket_steal",
          "parameters": {
            "target": "self",
            "log_text": "🎩 [name]'s [ability] stole [target]'s [item]!"
          }
        }
      ]
    }
  ],
  "magma-armor": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",

          "parameters": {

            "immunity_type": "Status Conditions",

            "status": "freeze"

          }
        }
      ]
    }
  ],
  // PS data/abilities.ts magnetpull.onFoeTrapPokemon: Steel-type foes can't switch out
  "magnet-pull": [
    {
      "event": { "id": "passive", "parameters": {} },
      "conditions": [{ "id": "check_type", "parameters": { "target": "target", "operator": "Equal To", "type_value": "Steel" } }],
      "actions": [{ "id": "trap_opponents", "parameters": {} }]
    }
  ],
  "marvel-scale": statusStatBoost("Not Equal To", "No Status", "Defense"),
  "mega-launcher": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker"
        }
      },
      "conditions": [
        {
          "id": "check_is_attacker",
          "parameters": {}
        },
        {
          "id": "check_move_flag",
          "parameters": {
            "operator": "Equal To",
            "flag_value": "pulse"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 1.5,
            "step": "Base Power"
          }
        }
      ]
    }
  ],
  "mega-sol": [
    {
      "event": {
        "id": "on_turn_start",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name]'s Mega Sol is active!"
          }
        }
      ]
    }
  ],
  "merciless": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_is_attacker",
          "parameters": {}
        },
        {
          "id": "check_status",
          "parameters": {
            "target": "target",
            "operator": "Specific Status",
            "status_value": "Poisoned"
          }
        }
      ],
      "actions": [
        {
          "id": "always_critical",
          "parameters": {}
        }
      ]
    }
  ],
  "mimicry": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "type_changes_with_terrain",
          "parameters": {}
        }
      ]
    }
  ],
  "minds-eye": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",
          "parameters": {
            "target": "self",
            "immunity_type": "Stat Changes",
            "stat": "Accuracy"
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
          "id": "ignore_evasion",
          "parameters": {}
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
          "id": "ignore_type_immunity",
          "parameters": {
            "move_types": ["normal", "fighting"]
          }
        }
      ]
    }
  ],
  "minus": plusMinus(),
  "mirror-armor": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "mirror_armor",
          "parameters": {}
        }
      ]
    }
  ],
  "misty-surge": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "set_terrain",
          "parameters": {
            "terrain_name": "Misty"
          }
        }
      ]
    }
  ],
  "mold-breaker": moldBreaker("[name] breaks the mold!"),
  "moody": [
    {
      "event": {
        "id": "on_turn_end",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "moody_trigger",
          "parameters": {
            "target": "self"
          }
        }
      ]
    }
  ],
  "motor-drive": absorbBoost("Electric", "Speed", 1),
  "mountaineer": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_hazard",
          "parameters": {
            "hazard": "spikes"
          }
        },
        {
          "id": "bypass_hazard",
          "parameters": {
            "hazard": "stealth_rock"
          }
        }
      ]
    }
  ],
  "moxie": koBoost("Attack"),
  "multiscale": fullHpHalve(),
  // PS data/abilities.ts multitype flags: cantsuppress, failroleplay, failskillswap, notrace, noreceiver, noentrain
  "multitype": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "unsuppressable", "parameters": {}}, {"id": "cannot_be_copied", "parameters": {}}]},
    {
      "event": {
        "id": "on_turn_start",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name]'s Multitype is active!"
          }
        }
      ]
    }
  ],
  "mummy": contactAbilityChange("give"),
  "mycelium-might": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_category",
          "parameters": {
            "operator": "Equal To",
            "value": "status"
          }
        }
      ],
      "actions": [
        {
          "id": "moves_last",
          "parameters": {}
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
          "id": "check_move_category",
          "parameters": {
            "operator": "Equal To",
            "value": "status"
          }
        }
      ],
      "actions": [
        {
          "id": "bypass_abilities",
          "parameters": {}
        }
      ]
    }
  ],
  "natural-cure": [
    {
      "event": {
        "id": "on_switch_out",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "cure_status",
          "parameters": {
            "target": "self",
            "status_name": "all",
            "log_text": "✨ [name]'s Natural Cure cured its status!"
          }
        }
      ]
    }
  ],
  "neuroforce": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker"
        }
      },
      "conditions": [
        {
          "id": "check_is_attacker",
          "parameters": {}
        },
        {
          "id": "check_move_effectiveness",
          "parameters": {
            "operator": "Greater Than",
            "value": 1
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": "5120/4096",
            "step": "Damage"
          }
        }
      ]
    }
  ],
  "neutralizing-gas": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "suppress_field_abilities",
          "parameters": {}
        }
      ]
    },
    {
      "event": {
        "id": "on_turn_start",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name]'s Neutralizing Gas is active!"
          }
        }
      ]
    }
  ],
  "no-guard": [
    // PS noguard.onAnyAccuracy / onAnyInvulnerability: moves by or at the holder never miss
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "cannot_miss", "parameters": { "applies_to": "Both" } }] }
  ],
  "normalize": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_name",
          "parameters": {
            "operator": "Not Equal To",
            "value": "Hidden Power,Judgment,Multi-Attack,Natural Gift,Revelation Dance,Techno Blast,Terrain Pulse,Weather Ball,Struggle"
          }
        }
      ],
      "actions": [
        {
          "id": "convert_move_type",
          "parameters": {
            "from_type": "any",
            "to_type": "normal"
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker"
        }
      },
      "conditions": [
        {
          "id": "check_move_name",
          "parameters": {
            "operator": "Not Equal To",
            "value": "Hidden Power,Judgment,Multi-Attack,Natural Gift,Revelation Dance,Techno Blast,Terrain Pulse,Weather Ball,Struggle"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": "4915/4096",
            "step": "Base Power"
          }
        }
      ]
    }
  ],
  "oblivious": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",

          "parameters": {

            "immunity_type": "Status Conditions",

            "status": "taunt"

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
          "id": "immunity",

          "parameters": {

            "immunity_type": "Status Conditions",

            "status": "infatuation"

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
          "id": "immunity",

          "parameters": {

            "immunity_type": "Ability Effects",
            "ability_name": "Intimidate"

          }
        }
      ]
    }
  ],
  "opportunist": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "opportunist",
          "parameters": {}
        }
      ]
    }
  ],
  "orichalcum-pulse": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "set_weather",
          "parameters": {
            "weather_name": "Sunshine"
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
          "id": "check_weather",
          "parameters": {
            "operator": "Equal To",
            "weather_value": "Sunshine"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_stat",
          "parameters": {
            "target": "self",
            "stat": "Attack",
            "multiplier": "5461/4096"
          }
        }
      ]
    }
  ],
  "overcoat": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",
          "parameters": {
            "immunity_type": "Sandstorm Damage"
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
          "id": "immunity",
          "parameters": {
            "immunity_type": "Hail Damage"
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
          "id": "powder_immunity",
          "parameters": {}
        }
      ]
    }
  ],
  "overgrow": pinchTypeBoost("grass"),
  "own-tempo": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",
          "parameters": {
            "immunity_type": "Status Conditions",
            "status": "confusion"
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
          "id": "immunity",
          "parameters": {
            "immunity_type": "Ability Effects",
            "ability_name": "Intimidate"
          }
        }
      ]
    }
  ],
  "parental-bond": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_parental_bond",
          "parameters": {
            "second_hit_multiplier": 0.25
          }
        }
      ]
    }
  ],
  "pastel-veil": [
    // PS pastelveil onAllySetStatus (psn/tox); onStart / onAnySwitchIn cure allies and self
    {
      "event": { "id": "passive", "parameters": {} },
      "conditions": [],
      "actions": [{ "id": "immunity", "parameters": { "immunity_type": "Status Conditions", "status": "poison", "protects_allies": true } }]
    },
    {
      "event": { "id": "on_turn_start", "parameters": {} },
      "conditions": [],
      "actions": [{ "id": "cure_status", "parameters": { "target": "all_allies", "status_name": "poison", "log_text": "✨ [name] was cured of its poisoning by Pastel Veil!" } }]
    }
  ],
  "perish-body": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "perish_body_contact_trigger",
          "parameters": {}
        }
      ]
    }
  ],
  "pickpocket": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "owner": "Target"
        }
      },
      "conditions": [
        {
          "id": "check_move_flag",
          "parameters": {
            "operator": "Equal To",
            "flag_value": "contact"
          }
        },
        {
          "id": "check_held_item",
          "parameters": {
            "target": "self",
            "operator": "No Item"
          }
        }
      ],
      "actions": [
        {
          "id": "pickpocket_steal",
          "parameters": {
            "target": "self"
          }
        }
      ]
    }
  ],
  // PS data/abilities.ts pickup.onResidual (order 28.2): picks up an item another Pokémon used up this turn (TurnResolver)
  // PS pickup.onResidual (order 28, sub 2): with no item, an item another Pokémon used up this turn
  "pickup": [
    {
      "event": { "id": "on_turn_end", "parameters": { "residual_order": 28, "residual_sub": 2 } },
      "conditions": [{ "id": "check_held_item", "parameters": { "target": "self", "operator": "No Item" } }],
      "actions": [{ "id": "take_used_item", "parameters": { "log_text": "🎒 [name]'s [ability] found [item]!" } }]
    }
  ],
  "piercing-drill": [
    {
      "event": {
        "id": "on_turn_start",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name]'s Piercing Drill is active!"
          }
        }
      ]
    }
  ],
  "pixilate": ateAbility("fairy"),
  "plus": plusMinus(),
  "poison-heal": [
    {
      "event": { "id": "passive", "parameters": {} },
      "conditions": [],
      "actions": [{ "id": "poison_heal", "parameters": {} }]
    },
    {
      "event": {
        "id": "on_turn_end",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_status",
          "parameters": {
            "target": "self",
            "operator": "Specific Status",
            "status_value": "Poison"
          }
        }
      ],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name] is healed by Poison Heal!"
          }
        },
        {
          "id": "restore_hp",
          "parameters": {
            "target": "self",
            "heal_type": "Percent Max HP",
            "amount": "1/8"
          }
        }
      ]
    }
  ],
  "poison-point": contactStatus("poisoned"),
  // PS data/abilities.ts poisonpuppeteer.onAnyAfterSetStatus: Pecharunt only; its move's poison / bad poison also confuses
  "poison-puppeteer": [
    { "event": { "id": "passive", "parameters": {} },
      "conditions": [{ "id": "check_species", "parameters": { "target": "self", "operator": "Equal To", "species_id": "pecharunt", "include_forms": true } }],
      "actions": [{ "id": "add_status_on_inflict", "parameters": { "status": "poison", "add_status": "Confused" } }] }
  ],
  "poison-touch": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_flag",
          "parameters": {
            "operator": "Equal To",
            "flag_value": "contact"
          }
        }
      ],
      "actions": [
        {
          "id": "apply_status",
          "parameters": {
            "target": "target",
            "status_name": "Poisoned",
            "chance": 30,
            "is_secondary": true
          }
        }
      ]
    }
  ],
  // PS data/abilities.ts powerconstruct flags: cantsuppress, failroleplay, failskillswap, notrace, noreceiver, noentrain
  "power-construct": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "unsuppressable", "parameters": {}}, {"id": "cannot_be_copied", "parameters": {}}]},
    // PS powerconstruct.onResidual (order 29): end of turn only, at <= 1/2 HP, Zygarde only; formeChange isPermanent ->
    // updateMaxHp (Complete's base HP 216, the damage taken kept)
    {
      "event": {
        "id": "on_turn_end",
        "parameters": { "residual_order": 29 }
      },
      "conditions": [
        {
          "id": "check_hp_percent",
          "parameters": {
            "target": "self",
            "operator": "Less Than or Equal To",
            "value": 50
          }
        },
        { "id": "check_species", "parameters": { "target": "self", "operator": "Equal To", "species_id": "zygarde", "include_forms": true } },
        {
          "id": "check_species",
          "parameters": {
            "target": "self",
            "operator": "Not Equal To",
            "species_id": "zygarde-complete"
          }
        }
      ],
      "actions": [
        {
          "id": "change_form",
          "parameters": {
            "target": "self",
            "species_id": "zygarde-complete",
            "log_text": "✨ Zygarde transformed into Complete Forme!"
          }
        }
      ]
    }
  ],
  // PS powerofalchemy: the same as Receiver
  "power-of-alchemy": copyFaintedAllyAbility(),
  // PS data/abilities.ts powerspot.onAllyBasePower: an ally's moves (not the holder's) x5325/4096
  "power-spot": [
    {"event": {"id": "passive", "parameters": {"owner": "Attacker Side"}}, "conditions": [{"id": "check_attacker_is_ally", "parameters": {}}], "actions": [{"id": "multiply_damage", "parameters": {"multiplier": "5325/4096", "step": "Base Power"}}]}
  ],
  "prankster": [
    // PS prankster.onModifyPriority: Status moves + 1 (move.pranksterBoosted: Dark foes are immune, immune_type)
    { "event": { "id": "passive", "parameters": {} }, "conditions": [
      { "id": "check_move_category", "parameters": { "operator": "Equal To", "value": "status" } }
    ], "actions": [{ "id": "modify_priority", "parameters": { "amount": 1, "immune_type": "dark" } }] },
    {
      "event": {
        "id": "on_turn_start",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name]'s Prankster is active!"
          }
        }
      ]
    }
  ],
  "pressure": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "pressure",
          "parameters": {}
        }
      ]
    }
  ],
  "primordial-sea": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "set_weather",
          "parameters": {
            "weather_name": "Heavy Rain",
            "strong": true
          }
        }
      ]
    }
  ],
  "prism-armor": superEffectiveFilter(),
  // PS data/abilities.ts propellertail.onModifyMove: move.tracksTarget (Follow Me, Rage Powder, Lightning Rod don't redirect)
  "propeller-tail": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "track_target", "parameters": {} }] }
  ],
  // PS data/abilities.ts protean.onPrepareHit: the user becomes the move's type, once per switch-in (TurnMoveExecutor)
  "protean": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "type_change_on_move_use", "parameters": {} }] }
  ],
  "protosynthesis": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_weather",
          "parameters": {
            "target": "field",
            "operator": "Exactly",
            "weather_value": "Sunshine"
          },
          "group": 0
        },
        {
          "id": "check_status",
          "parameters": {
            "target": "self",
            "operator": "Specific Status",
            "status_value": "Protosynthesis"
          },
          "group": 1
        }
      ],
      "actions": [
        {
          "id": "boost_best_stat",
          "parameters": {
            "multiplier": "5325/4096",
            "speed_multiplier": 1.5
          }
        }
      ]
    }
  ],
  "psychic-surge": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "set_terrain",
          "parameters": {
            "terrain_name": "Psychic"
          }
        }
      ]
    }
  ],
  "punk-rock": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker"
        }
      },
      "conditions": [
        {
          "id": "check_is_attacker",
          "parameters": {}
        },
        {
          "id": "check_move_flag",
          "parameters": {
            "operator": "Equal To",
            "flag_value": "sound"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": "5325/4096",
            "step": "Base Power"
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Target"
        }
      },
      "conditions": [
        {
          "id": "check_is_target",
          "parameters": {}
        },
        {
          "id": "check_move_flag",
          "parameters": {
            "operator": "Equal To",
            "flag_value": "sound"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 0.5,
            "step": "Damage"
          }
        }
      ]
    }
  ],
  "pure-power": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "multiply_stat",
          "parameters": {
            "target": "self",
            "stat": "Attack",
            "multiplier": 2
          }
        }
      ]
    }
  ],
  "purifying-salt": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "status_immunity_all",
          "parameters": {}
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Target"
        }
      },
      "conditions": [
        {
          "id": "check_is_target",
          "parameters": {}
        },
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "Ghost"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 0.5,
            "step": "Attack"
          }
        }
      ]
    }
  ],
  "quark-drive": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_terrain",
          "parameters": {
            "operator": "Equal To",
            "value": "Electric"
          },
          "group": 0
        },
        {
          "id": "check_status",
          "parameters": {
            "target": "self",
            "operator": "Specific Status",
            "status_value": "Quark Drive"
          },
          "group": 1
        }
      ],
      "actions": [
        {
          "id": "boost_best_stat",
          "parameters": {
            "multiplier": "5325/4096",
            "speed_multiplier": 1.5
          }
        }
      ]
    }
  ],
  "queenly-majesty": priorityBlock(),
  "quick-draw": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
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
          "id": "moves_first_in_bracket",
          "parameters": {
            "chance": 30
          }
        }
      ]
    }
  ],
  "quick-feet": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_status",
          "parameters": {
            "target": "self",
            "operator": "Not Equal To",
            "status_value": "No Status"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_stat",
          "parameters": {
            "target": "self",
            "stat": "Speed",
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
      "conditions": [],
      "actions": [
        {
          "id": "ignore_status_effect",
          "parameters": {
            "target": "self",
            "status": "paralysis",
            "effect": "speed_penalty"
          }
        }
      ]
    }
  ],
  "rain-dish": [
    {
      "event": {
        "id": "on_turn_end",
        "parameters": {
          "residual_order": 1
        }
      },
      "conditions": [
        {
          "id": "check_weather",
          "parameters": {
            "operator": "Equal To",
            "weather_value": "rain"
          }
        }
      ],
      "actions": [
        {
          "id": "heal_percent",
          "parameters": {
            "target": "self",
            "percent": 6.25,
            "log_text": "🌧️ [name]'s [ability] restored its HP! (+[amount] HP)"
          }
        }
      ]
    }
  ],
  "rattled": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "owner": "Target"
        }
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "value": "Bug,Ghost,Dark"
          }
        }
      ],
      "actions": [
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Speed",
            "stages": 1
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
          "id": "intimidate_reaction",
          "parameters": {
            "stat": "Speed",
            "stages": 1
          }
        }
      ]
    }
  ],
  // PS receiver.onAllyFaint: takes a fainted ally's ability unless it has noreceiver (cannot_be_copied);
  // flags failroleplay, noreceiver, noentrain, notrace
  "receiver": copyFaintedAllyAbility(),
  "reckless": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker"
        }
      },
      "conditions": [
        {
          "id": "check_is_attacker",
          "parameters": {}
        },
        {
          "id": "check_move_flag",
          "parameters": {
            "operator": "Equal To",
            "flag_value": "recoil"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": "4915/4096",
            "step": "Base Power"
          }
        }
      ]
    }
  ],
  "refrigerate": ateAbility("ice"),
  "regenerator": [
    {
      "event": {
        "id": "on_switch_out",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "restore_hp",
          "parameters": {
            "target": "self",
            "heal_type": "Flat HP",
            "amount": "floor([target.max_hp] / 3)",
            "log_text": "💚 [name] restored health via Regenerator!"
          }
        }
      ]
    }
  ],
  "ripen": [
    {
      "event": {
        "id": "on_turn_start",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name]'s Ripen ripens eaten held berries to double their effect!"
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
          "id": "berry_effect_multiplier",
          "parameters": { "multiplier": 2 }
        }
      ]
    }
  ],
  // PS rivalry.onBasePower: x1.25 on the same gender, x0.75 on the opposite one; nothing when either is genderless
  "rivalry": [
    {"event": {"id": "passive", "parameters": {"owner": "Attacker"}}, "conditions": [{"id": "check_same_gender", "parameters": {"operator": "Equal To"}}], "actions": [{"id": "multiply_damage", "parameters": {"multiplier": "5120/4096", "step": "Base Power"}}]},
    {"event": {"id": "passive", "parameters": {"owner": "Attacker"}}, "conditions": [{"id": "check_same_gender", "parameters": {"operator": "Not Equal To"}}], "actions": [{"id": "multiply_damage", "parameters": {"multiplier": "3072/4096", "step": "Base Power"}}]}
  ],
  // PS data/abilities.ts rkssystem flags: cantsuppress, failroleplay, failskillswap, notrace, noreceiver, noentrain
  "rks-system": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "unsuppressable", "parameters": {}}, {"id": "cannot_be_copied", "parameters": {}}]},
    {
      "event": {
        "id": "on_turn_start",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name]'s RKS System is active!"
          }
        }
      ]
    }
  ],
  "rock-head": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "recoil_immunity",
          "parameters": {}
        }
      ]
    }
  ],
  "rocky-payload": typeAttackBoost("Attacker", "rock", 1.5, "Attack"),
  "rough-skin": contactRecoil(),
  "run-away": [
    {
      "event": {
        "id": "on_turn_start",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name]'s Run Away is active!"
          }
        }
      ]
    }
  ],
  "sand-force": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",
          "parameters": {
            "immunity_type": "Sandstorm Damage"
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker"
        }
      },
      "conditions": [
        {
          "id": "check_is_attacker",
          "parameters": {},
          "group": 0
        },
        {
          "id": "check_weather",
          "parameters": {
            "operator": "Exactly",
            "weather_value": "Sandstorm"
          },
          "group": 0
        },
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "rock"
          },
          "group": 0
        },
        {
          "id": "check_is_attacker",
          "parameters": {},
          "group": 1
        },
        {
          "id": "check_weather",
          "parameters": {
            "operator": "Exactly",
            "weather_value": "Sandstorm"
          },
          "group": 1
        },
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "ground"
          },
          "group": 1
        },
        {
          "id": "check_is_attacker",
          "parameters": {},
          "group": 2
        },
        {
          "id": "check_weather",
          "parameters": {
            "operator": "Exactly",
            "weather_value": "Sandstorm"
          },
          "group": 2
        },
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "steel"
          },
          "group": 2
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": "5325/4096",
            "step": "Base Power"
          }
        }
      ]
    }
  ],
  "sand-rush": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_weather",
          "parameters": {
            "operator": "Equal To",
            "weather_value": "Sandstorm"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_stat",
          "parameters": {
            "stat": "Speed",
            "multiplier": 2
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
          "id": "immunity",
          "parameters": {
            "immunity_type": "Sandstorm Damage"
          }
        }
      ]
    }
  ],
  // PS data/abilities.ts sandspit.onDamagingHit: setWeather(sandstorm)
  "sand-spit": [
    {"event": {"id": "on_damage_taken", "parameters": {}}, "conditions": [], "actions": [{"id": "set_weather", "parameters": {"weather_name": "Sandstorm"}}]}
  ],
  "sand-stream": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "set_weather",
          "parameters": {
            "weather_name": "Sandstorm"
          }
        }
      ]
    }
  ],
  "sand-veil": weatherEvasion("Sandstorm", "Sandstorm Damage"),
  "sap-sipper": [
    // PS sapsipper onTryHit: Grass move -> boost atk +1, return null
    {
      "event": { "id": "passive", "parameters": {} },
      "conditions": [],
      "actions": [{ "id": "absorb_damage", "parameters": { "type": "Grass", "effect": "Nullify Only", "boost_stat": "Attack", "boost_stages": 1, "ally_side": true } }]
    }
  ],
  "schooling": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [],
      actions: [
        { id: "unsuppressable", parameters: {} },
        { id: "cannot_be_copied", parameters: {} }
      ]
    },
    ...["on_enter_field", "on_form_shift"].flatMap((id): Rule[] => [
      {
        event: { id, parameters: {} },
        conditions: [
          { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "wishiwashi", include_forms: "true" } },
          { id: "check_form", parameters: { target: "self", operator: "Not Equal To", form_suffix: "-school" } },
          { id: "check_combatant_field", parameters: { target: "self", field: "level", operator: "Greater Than or Equal To", value: 20 } },
          { id: "check_hp_percent", parameters: { target: "self", operator: "Greater Than", threshold: 25 } }
        ],
        actions: [
          { id: "change_form", parameters: { target: "self", species_id: "wishiwashi-school", revert_on: "Switch Out", log_text: "🐟 [name] formed a school!" } }
        ]
      },
      {
        event: { id, parameters: {} },
        conditions: [
          { id: "check_form", parameters: { target: "self", operator: "Equal To", form_suffix: "-school" } },
          { id: "check_combatant_field", parameters: { target: "self", field: "level", operator: "Greater Than or Equal To", value: 20 } },
          { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", threshold: 25 } }
        ],
        actions: [
          { id: "change_form", parameters: { target: "self", species_id: "wishiwashi-solo", log_text: "🐟 [name]'s school scattered!" } }
        ]
      }
    ])
  ],
  "scrappy": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "ignore_type_immunity",
          "parameters": {
            "move_types": ["normal", "fighting"]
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
          "id": "immunity",
          "parameters": {
            "immunity_type": "Ability Effects",
            "ability_name": "Intimidate"
          }
        }
      ]
    }
  ],
  // PS data/abilities.ts screencleaner.onStart: Reflect, Light Screen and Aurora Veil end on both sides
  "screen-cleaner": [
    {"event": {"id": "on_enter_field", "parameters": {}}, "conditions": [], "actions": [{"id": "remove_side_conditions", "parameters": {"side": "Both Sides", "conditions": ["reflect", "light screen", "aurora veil"], "log_text": "🧽 [name]'s Screen Cleaner removed the [condition]!"}}]}
  ],
  // PS data/abilities.ts seedsower.onDamagingHit: setTerrain(grassyterrain)
  "seed-sower": [
    {"event": {"id": "on_damage_taken", "parameters": {}}, "conditions": [], "actions": [{"id": "set_terrain", "parameters": {"terrain_name": "Grassy"}}]}
  ],
  "serene-grace": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "secondary_chance_multiplier",
          "parameters": {
            "multiplier": 2
          }
        }
      ]
    }
  ],
  "shadow-shield": fullHpHalve(),
  "shadow-tag": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      // PS shadowtag.onFoeTrapPokemon: `if (!pokemon.hasAbility('shadowtag') && ...)`; Arena Trap / Magnet Pull have no such exemption
      "conditions": [{ "id": "check_ability", "parameters": { "target": "target", "operator": "Not Equal To", "value": "shadow-tag" } }],
      "actions": [
        {
          "id": "shadow_tag_trap",
          "parameters": {}
        }
      ]
    }
  ],
  "sharpness": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker"
        }
      },
      "conditions": [
        {
          "id": "check_is_attacker",
          "parameters": {}
        },
        {
          "id": "check_move_flag",
          "parameters": {
            "operator": "Equal To",
            "flag_value": "slicing"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 1.5,
            "step": "Base Power"
          }
        }
      ]
    }
  ],
  "shed-skin": [
    {
      "event": {
        "id": "on_turn_end",
        "parameters": {
          "residual_order": 5,
          "residual_sub": 3
        }
      },
      "conditions": [
        {
          "id": "check_status",
          "parameters": {
            "target": "self",
            "operator": "Any Status"
          }
        },
        {
          "id": "check_chance",
          "parameters": {
            "chance": 33,
            "override_key": "shedSkin"
          }
        }
      ],
      "actions": [
        {
          "id": "cure_status",
          "parameters": {
            "target": "self",
            "status_name": "major",
            "log_text": "🐍 [name]'s [ability] cured its status!"
          }
        }
      ]
    }
  ],
  "sheer-force": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "suppress_secondary_effects",
          "parameters": {}
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker"
        }
      },
      "conditions": [
        {
          "id": "check_is_attacker",
          "parameters": {}
        },
        {
          "id": "check_move_secondary",
          "parameters": {
            "operator": "Equal To"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": "5325/4096",
            "step": "Base Power"
          }
        }
      ]
    }
  ],
  "shell-armor": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",
          "parameters": {
            "immunity_type": "Critical Hits"
          }
        }
      ]
    }
  ],
  "shield-dust": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "shield_dust_effect",
          "parameters": {}
        }
      ]
    }
  ],
  "shields-down": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [],
      actions: [
        { id: "unsuppressable", parameters: {} },
        { id: "cannot_be_copied", parameters: {} }
      ]
    },
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        { id: "check_form", parameters: { target: "self", operator: "Equal To", form_suffix: "-meteor" } }
      ],
      actions: [{ id: "status_immunity_all", parameters: {} }]
    },
    ...["on_enter_field", "on_form_shift"].flatMap((id): Rule[] => [
      {
        event: { id, parameters: {} },
        conditions: [
          { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "minior", include_forms: "true" } },
          { id: "check_form", parameters: { target: "self", operator: "Not Equal To", form_suffix: "-meteor" } },
          { id: "check_hp_percent", parameters: { target: "self", operator: "Greater Than", threshold: 50 } }
        ],
        actions: [
          { id: "change_form", parameters: { target: "self", species_id: "minior-red-meteor", revert_on: "Switch Out", log_text: "🛡️ [name]'s shell is back up!" } }
        ]
      },
      {
        event: { id, parameters: {} },
        conditions: [
          { id: "check_species", parameters: { target: "self", operator: "Equal To", species_id: "minior", include_forms: "true" } },
          { id: "check_form", parameters: { target: "self", operator: "Equal To", form_suffix: "-meteor" } },
          { id: "check_hp_percent", parameters: { target: "self", operator: "Less Than or Equal To", threshold: 50 } }
        ],
        actions: [
          { id: "change_form", parameters: { target: "self", species_id: "minior-red", revert_on: "Switch Out", log_text: "💥 [name]'s shell broke!" } }
        ]
      }
    ])
  ],
  "simple": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "multiply_stat_stages",
          "parameters": {
            "target": "self",
            "multiplier": 2
          }
        }
      ]
    }
  ],
  "skill-link": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_max",
          "parameters": {}
        }
      ]
    }
  ],
  "slow-start": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_turns_on_field",
          "parameters": {
            "target": "self",
            "operator": "Less Than",
            "turns": 5
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_stat",
          "parameters": {
            "target": "self",
            "stat": "Attack",
            "multiplier": 0.5
          }
        },
        {
          "id": "multiply_stat",
          "parameters": {
            "target": "self",
            "stat": "Speed",
            "multiplier": 0.5
          }
        }
      ]
    }
  ],
  "slush-rush": weatherSpeed("Snow"),
  "sniper": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker"
        }
      },
      "conditions": [
        {
          "id": "check_is_attacker",
          "parameters": {}
        },
        {
          "id": "check_critical",
          "parameters": {}
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 1.5,
            "step": "Damage"
          }
        }
      ]
    }
  ],
  "snow-cloak": weatherEvasion("Hail", "Hail Damage"),
  "snow-warning": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "set_weather",
          "parameters": {
            "weather_name": "Snow"
          }
        }
      ]
    }
  ],
  "solar-power": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_weather",
          "parameters": {
            "operator": "Equal To",
            "weather_value": "Sunshine"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_stat",
          "parameters": {
            "target": "self",
            "stat": "Sp. Atk",
            "multiplier": 1.5
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_turn_end",
        "parameters": {
          "residual_order": 1
        }
      },
      "conditions": [
        {
          "id": "check_weather",
          "parameters": {
            "operator": "Equal To",
            "weather_value": "sun"
          }
        }
      ],
      "actions": [
        {
          "id": "deal_damage",
          "parameters": {
            "target": "self",
            "damage_type": "Percent Max HP",
            "amount": "12.5",
            "log_text": "☀️ [name] was hurt by its [ability]! (-[amount] HP)"
          }
        }
      ]
    }
  ],
  "solid-rock": superEffectiveFilter(),
  "soul-heart": [
    {
      "event": {
        "id": "on_fainting",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Special Attack",
            "stages": 1
          }
        }
      ]
    }
  ],
  "soundproof": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "soundproof_immunity",
          "parameters": {
            "target": "self"
          }
        }
      ]
    }
  ],
  "speed-boost": [
    {
      "event": {
        "id": "on_turn_end",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_turns_on_field",
          "parameters": {
            "target": "self",
            "operator": "Greater Than",
            "turns": 0
          }
        }
      ],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name]'s speed rose due to Speed Boost!"
          }
        },
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Speed",
            "stages": 1
          }
        }
      ]
    }
  ],
  "spicy-spray": [
    {
      "event": {
        "id": "on_turn_start",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name]'s Spicy Spray is active!"
          }
        }
      ]
    }
  ],
  // PS data/abilities.ts stakeout.onModifyAtk / onModifySpA: chainModify(2) when the target hasn't been in for a full turn (!defender.activeTurns)
  "stakeout": [
    {"event": {"id": "passive", "parameters": {"owner": "Attacker"}}, "conditions": [{"id": "check_turns_on_field", "parameters": {"target": "target", "operator": "Equal To", "turns": 0}}], "actions": [{"id": "multiply_damage", "parameters": {"multiplier": 2, "step": "Attack"}}]}
  ],
  "stall": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "moves_last",
          "parameters": {
            "target": "self"
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_turn_start",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name]'s Stall is active!"
          }
        }
      ]
    }
  ],
  // PS data/abilities.ts stalwart.onModifyMove: move.tracksTarget (Follow Me, Rage Powder, Lightning Rod don't redirect)
  "stalwart": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "track_target", "parameters": {} }] }
  ],
  "stamina": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "owner": "Target"
        }
      },
      "conditions": [
      ],
      "actions": [
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Defense",
            "stages": 1
          }
        }
      ]
    }
  ],
  // PS data/abilities.ts stancechange flags: cantsuppress, failroleplay, failskillswap, notrace, noreceiver, noentrain
  "stance-change": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "unsuppressable", "parameters": {}}, {"id": "cannot_be_copied", "parameters": {}}]},
    {
      "event": {
        "id": "on_using_move",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_category",
          "parameters": {
            "operator": "Not Equal To",
            "category_value": "Status"
          }
        }
      ],
      "actions": [
        {
          "id": "change_form",
          "parameters": {
            "target": "self",
            "species_id": "aegislash-blade",
            "stats": {
              "attack": 140,
              "defense": 50,
              "special_attack": 140,
              "special_defense": 50
            },
            "log_text": "[name] changed to Blade Forme!"
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_using_move",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_move_name",
          "parameters": {
            "operator": "Equal To",
            "value": "King's Shield"
          }
        }
      ],
      "actions": [
        {
          "id": "change_form",
          "parameters": {
            "target": "self",
            "species_id": "aegislash-shield",
            "stats": {
              "attack": 50,
              "defense": 140,
              "special_attack": 50,
              "special_defense": 140
            },
            "log_text": "[name] changed to Shield Forme!"
          }
        }
      ]
    }
  ],
  "static": contactStatus("paralyzed"),
  "steadfast": [
    // PS data/abilities.ts steadfast.onFlinch: this.boost({ spe: 1 })
    {
      "event": {
        "id": "on_flinch",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Speed",
            "stages": 1
          }
        }
      ]
    }
  ],
  "steam-engine": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "owner": "Target"
        }
      },
      "conditions": [
        {
          "id": "check_move_category",
          "parameters": {
            "operator": "Not Equal To",
            "value": "status"
          },
          "group": 0
        },
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "water"
          },
          "group": 0
        },
        {
          "id": "check_move_category",
          "parameters": {
            "operator": "Not Equal To",
            "value": "status"
          },
          "group": 1
        },
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "fire"
          },
          "group": 1
        }
      ],
      "actions": [
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Speed",
            "stages": 6
          }
        }
      ]
    }
  ],
  "steelworker": typeAttackBoost("Attacker", "steel", 1.5, "Attack"),
  "steely-spirit": typeAttackBoost("Attacker Side", "steel", 1.5, "Base Power"),
  // PS stench.onModifyMove: a damaging move without a flinch secondary gets a 10% flinch secondary
  "stench": [
    {"event": {"id": "on_attack_hit", "parameters": {}}, "conditions": [{"id": "check_move_category", "parameters": {"operator": "Not Equal To", "value": "Status"}}, {"id": "check_move_flag", "parameters": {"operator": "Not Equal To", "flag_value": "flinch"}}], "actions": [{"id": "apply_status", "parameters": {"target": "target", "status_name": "Flinched", "chance": 10, "is_secondary": true}}]}
  ],
  "sticky-hold": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "sticky_hold",
          "parameters": {}
        }
      ]
    }
  ],
  "storm-drain": redirectAbsorb("Water"),
  "strong-jaw": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker"
        }
      },
      "conditions": [
        {
          "id": "check_is_attacker",
          "parameters": {}
        },
        {
          "id": "check_move_flag",
          "parameters": {
            "operator": "Equal To",
            "flag_value": "bite"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 1.5,
            "step": "Base Power"
          }
        }
      ]
    }
  ],
  "sturdy": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_hp_percent",
          "parameters": {
            "target": "self",
            "operator": "Equal To",
            "threshold": 100
          }
        }
      ],
      "actions": [
        {
          "id": "survive_fatal_hit",
          "parameters": {
            "target": "self"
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
          "id": "ohko_immunity",
          "parameters": {
            "target": "self"
          }
        }
      ]
    }
  ],
  "suction-cups": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "suction_cups_anchored",
          "parameters": {}
        }
      ]
    },
    {
      "event": {
        "id": "on_turn_start",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name]'s Suction Cups is active!"
          }
        }
      ]
    }
  ],
  "super-luck": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "boost_critical_stage",
          "parameters": {
            "stages": 1
          }
        }
      ]
    }
  ],
  // PS data/abilities.ts supersweetsyrup.onStart: once per battle (syrupTriggered), -1 evasion to the foes
  "supersweet-syrup": [
    {"once": true, "event": {"id": "on_enter_field", "parameters": {}}, "conditions": [], "actions": [{"id": "modify_stat", "parameters": {"target": "all_enemies", "stat": "Evasion", "stages": -1}}]}
  ],
  "supreme-overlord": [
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "count_fallen_allies",
          "parameters": {
            "target": "self",
            "max": 5
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker"
        }
      },
      "conditions": [
        {
          "id": "check_is_attacker",
          "parameters": {}
        }
      ],
      "actions": [
        {
          "id": "multiply_base_power",
          "parameters": {
            "multiplier": "round(4096 * (1 + 0.1 * [user.fallen_allies])) / 4096"
          }
        }
      ]
    }
  ],
  "surge-surfer": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_terrain",
          "parameters": {
            "operator": "Equal To",
            "value": "Electric"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_stat",
          "parameters": {
            "stat": "Speed",
            "multiplier": 2
          }
        }
      ]
    }
  ],
  "swarm": pinchTypeBoost("bug"),
  "sweet-veil": [
    // PS sweetveil onAllySetStatus (slp)
    {
      "event": { "id": "passive", "parameters": {} },
      "conditions": [],
      "actions": [{ "id": "immunity", "parameters": { "immunity_type": "Status Conditions", "status": "sleep", "protects_allies": true } }]
    }
  ],
  "swift-swim": weatherSpeed("Rain"),
  "sword-of-ruin": ruinAbility("defense", true),
  // PS symbiosis.onAllyAfterUseItem: passes the holder's item to an ally that used up its own (consume_held_item)
  "symbiosis": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "give_item_to_ally", "parameters": {}}]}
  ],
  "synchronize": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "synchronize",
          "parameters": {}
        }
      ]
    }
  ],
  "tablets-of-ruin": ruinAbility("attack", false),
  "tangled-feet": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Target"
        }
      },
      "conditions": [
        {
          "id": "check_status",
          "parameters": {
            "target": "self",
            "operator": "Specific Status",
            "status_value": "confusion"
          }
        }
      ],
      "actions": [
        {
          "id": "modify_accuracy",
          "parameters": {
            "multiplier": "0.5"
          }
        }
      ]
    }
  ],
  "tangling-hair": contactSpeedDrop(),
  "technician": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker"
        }
      },
      "conditions": [
        {
          "id": "check_is_attacker",
          "parameters": {}
        },
        {
          "id": "check_move_bp",
          "parameters": {
            "operator": "Less Than or Equal To",
            "value": 60
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 1.5,
            "step": "Base Power"
          }
        }
      ]
    }
  ],
  // PS telepathy.onTryHit (breakable): an ally's damaging move doesn't affect the holder
  "telepathy": [
    {"event": {"id": "on_before_move_execution", "parameters": {}}, "conditions": [{"id": "check_attacker_is_ally", "parameters": {}}, {"id": "check_move_category", "parameters": {"operator": "Not Equal To", "value": "Status"}}, {"id": "check_target_relationship", "parameters": {"operator": "Equal To", "value": "Self"}}], "actions": [{"id": "block_move", "parameters": {"log_text": "[name] avoids attacks by its ally Pokémon!"}}]}
  ],
  // PS data/abilities.ts terashell.onEffectiveness: at full HP (Terapagos-Terastal), every damaging move but Struggle that
  // can hit it is not very effective (effectiveness -1, so a double resistance is 0.5x too); Mold Breaker ignores it
  "tera-shell": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "resist_at_full_hp", "parameters": {} }] }
  ],
  // PS data/abilities.ts terashift.onSwitchIn: Terapagos becomes Terapagos-Terastal (formeChange permanent: Tera Shell;
  // updateMaxHp in applyFormChange: base HP 90 -> 95 keeps the damage taken)
  "tera-shift": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "cannot_be_copied", "parameters": {} }] },
    { "event": { "id": "on_enter_field", "parameters": {} }, "conditions": [{ "id": "check_species", "parameters": { "target": "self", "operator": "Equal To", "species_id": "terapagos" } }], "actions": [{ "id": "change_form", "parameters": { "target": "self", "species_id": "terapagos-terastal", "ability_id": "tera-shell", "log_text": "✨ [name]'s Tera Shift transformed it into its Terastal Form!" } }] }
  ],
  // PS data/abilities.ts teraformzero.onAfterTerastallization: clears the weather and the terrain (once: it only runs
  // as Terapagos-Stellar Terastallizes; the Stellar form starts there)
  "teraform-zero": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "cannot_be_copied", "parameters": {} }] },
    { "event": { "id": "on_enter_field", "parameters": {} }, "once": true, "conditions": [], "actions": [{ "id": "set_weather", "parameters": { "weather_name": "Clear", "clear": true } }, { "id": "set_terrain", "parameters": { "terrain_name": "None" } }] }
  ],
  "teravolt": moldBreaker("[name] is radiating a bursting aura!"),
  "thermal-exchange": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",
          "parameters": {
            "immunity_type": "Status Conditions",
            "status": "burn"
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "owner": "Target"
        }
      },
      "conditions": [
        {
          "id": "check_move_category",
          "parameters": {
            "operator": "Not Equal To",
            "value": "status"
          }
        },
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "fire"
          }
        }
      ],
      "actions": [
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Attack",
            "stages": 1
          }
        }
      ]
    }
  ],
  "thick-fat": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Target"
        }
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "fire"
          },
          "group": 0
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 0.5,
            "step": "Attack"
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Target"
        }
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "ice"
          },
          "group": 1
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 0.5,
            "step": "Attack"
          }
        }
      ]
    }
  ],
  "tinted-lens": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker"
        }
      },
      "conditions": [
        {
          "id": "check_is_attacker",
          "parameters": {}
        },
        {
          "id": "check_move_effectiveness",
          "parameters": {
            "operator": "Less Than",
            "value": 1
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 2,
            "step": "Damage"
          }
        }
      ]
    }
  ],
  "torrent": pinchTypeBoost("water"),
  "tough-claws": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker"
        }
      },
      "conditions": [
        {
          "id": "check_is_attacker",
          "parameters": {}
        },
        {
          "id": "check_move_flag",
          "parameters": {
            "operator": "Equal To",
            "flag_value": "contact"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": "5325/4096",
            "step": "Base Power"
          }
        }
      ]
    }
  ],
  "toxic-boost": statusStatBoost("Specific Status", "Poison", "Attack"),
  "toxic-chain": [
    // PS toxicchain.onSourceDamagingHit: 30% target.trySetStatus('tox', source); Shield Dust / Covert Cloak block it
    {
      "event": { "id": "on_attack_hit", "parameters": {} },
      "conditions": [{ "id": "check_move_category", "parameters": { "operator": "Not Equal To", "value": "Status" } }],
      "actions": [{ "id": "apply_status", "parameters": { "target": "target", "status_name": "Badly Poisoned", "chance": 30, "is_secondary": true } }]
    }
  ],
  // PS toxicdebris.onDamagingHit: a physical hit lays Toxic Spikes on the holder's foe side (up to 2 layers)
  "toxic-debris": [
    {"event": {"id": "on_damage_taken", "parameters": {}}, "conditions": [{"id": "check_move_category", "parameters": {"operator": "Equal To", "value": "Physical"}}], "actions": [{"id": "add_hazard", "parameters": {"hazard": "Toxic Spikes", "max_layers": 2, "side": "Foe Side"}}]}
  ],
  "trace": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "cannot_be_copied",
          "parameters": {}
        }
      ]
    },
    {
      "event": {
        "id": "on_enter_field",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "copy_ability",
          "parameters": {
            "target_selector": "opponent"
          }
        }
      ]
    }
  ],
  "transistor": typeAttackBoost("Attacker", "electric", "5325/4096", "Attack"),
  "triage": [
    // PS triage.onModifyPriority: `move?.flags['heal']` -> priority + 3
    { "event": { "id": "passive", "parameters": {} }, "conditions": [
      { "id": "check_move_flag", "parameters": { "operator": "Equal To", "flag_value": "heal" } }
    ], "actions": [{ "id": "modify_priority", "parameters": { "amount": 3 } }] },
    {
      "event": {
        "id": "on_turn_start",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name]'s Triage is active!"
          }
        }
      ]
    }
  ],
  "truant": [
    {
      "event": {
        "id": "on_turn_start",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_is_attacker",
          "parameters": {
            "operator": "Equal To"
          },
          "group": 0
        }
      ],
      "actions": [
        {
          "id": "truant_alternate",
          "parameters": {}
        }
      ]
    },
    {
      "event": {
        "id": "on_before_move_execution",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_is_attacker",
          "parameters": {}
        },
        {
          "id": "check_status",
          "parameters": {
            "target": "self",
            "operator": "Specific Status",
            "status_value": "loafing"
          },
          "group": 0
        }
      ],
      "actions": [
        {
          "id": "block_move",
          "parameters": {
            "log_text": "[name] is loafing around!"
          }
        },
        {
          "id": "cure_status",
          "parameters": {
            "target": "self",
            "status_name": "loafing"
          }
        }
      ]
    }
  ],
  "turboblaze": moldBreaker("[name] is radiating a blazing aura!"),
  "unaware": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "ignore_stat_stages",
          "parameters": {
            "target": "opponent"
          }
        }
      ]
    }
  ],
  "unburden": [
    // PS unburden.onAfterUseItem / onTakeItem add the volatile; condition.onModifySpe: no item -> chainModify(2)
    {
      "event": { "id": "passive", "parameters": {} },
      "conditions": [{ "id": "check_held_item", "parameters": { "target": "self", "operator": "Lost Its Item" } }],
      "actions": [{ "id": "multiply_stat", "parameters": { "stat": "Speed", "multiplier": 2 } }]
    }
  ],
  "unnerve": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "block_item_effect",
          "parameters": {
            "item_tag": "berry"
          }
        }
      ]
    }
  ],
  "unseen-fist": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "contact_ignores_protect",
          "parameters": {}
        }
      ]
    }
  ],
  "vessel-of-ruin": ruinAbility("special-attack", false),
  "victory-star": [
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker Side"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "modify_accuracy",
          "parameters": {
            "multiplier": "4506/4096"
          }
        }
      ]
    }
  ],
  "vital-spirit": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",

          "parameters": {

            "immunity_type": "Status Conditions",

            "status": "sleep"

          }
        }
      ]
    }
  ],
  "volt-absorb": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "absorb_damage",
          "parameters": {
            "type": "Electric",
            "effect": "Heal 25%"
          }
        }
      ]
    }
  ],
  "wandering-spirit": contactAbilityChange("swap"),
  "water-absorb": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "absorb_damage",
          "parameters": {
            "type": "Water",
            "effect": "Heal 25%"
          }
        }
      ]
    }
  ],
  "water-bubble": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",
          "parameters": {
            "immunity_type": "Status Conditions",
            "status": "burn"
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Attacker"
        }
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "water"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 2,
            "step": "Attack"
          }
        }
      ]
    },
    {
      "event": {
        "id": "passive",
        "parameters": {
          "owner": "Target"
        }
      },
      "conditions": [
        {
          "id": "check_move_type",
          "parameters": {
            "operator": "Equal To",
            "value": "fire"
          }
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 0.5,
            "step": "Attack"
          }
        }
      ]
    }
  ],
  "water-compaction": hitByTypeBoost("Water", "Defense", 2),
  "water-veil": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",

          "parameters": {

            "immunity_type": "Status Conditions",

            "status": "burn"

          }
        }
      ]
    }
  ],
  "weak-armor": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "owner": "Target"
        }
      },
      "conditions": [
        {
          "id": "check_move_category",
          "parameters": {
            "operator": "Equal To",
            "category_value": "Physical"
          }
        }
      ],
      "actions": [
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Defense",
            "stages": -1
          }
        },
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "Speed",
            "stages": 2
          }
        }
      ]
    }
  ],
  "well-baked-body": absorbBoost("Fire", "Defense", 2),
  "white-smoke": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "immunity",

          "parameters": {

            "immunity_type": "Stat Changes",

            "stat": "all"

          }
        }
      ]
    }
  ],
  "wimp-out": [
    // PS wimpout.onEmergencyExit: the same as Emergency Exit
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "switch_out_below_hp", "parameters": { "threshold": 50 } }] }
  ],
  // PS data/abilities.ts windpower.onDamagingHit: a wind move gives the holder the charge volatile
  "wind-power": [
    {"event": {"id": "on_damage_taken", "parameters": {}}, "conditions": [{"id": "check_move_flag", "parameters": {"operator": "Equal To", "flag_value": "wind"}}], "actions": [{"id": "apply_status", "parameters": {"target": "self", "status_name": "Charged", "chance": 100}}]}
  ],
  "wind-rider": [
    // PS windrider onTryHit: flags.wind move -> boost atk +1, return null
    {
      "event": { "id": "passive", "parameters": {} },
      "conditions": [],
      "actions": [{ "id": "absorb_damage", "parameters": { "move_flag": "wind", "effect": "Nullify Only", "boost_stat": "Attack", "boost_stages": 1 } }]
    },
    // PS windrider onSideConditionStart: Tailwind starts on its side -> +1 Atk
    {
      "event": { "id": "on_side_condition_start", "parameters": { "condition": "Tailwind" } },
      "conditions": [],
      "actions": [{ "id": "modify_stat", "parameters": { "target": "self", "stat": "Attack", "stages": 1 } }]
    },
    // PS windrider onStart: `if (pokemon.side.sideConditions['tailwind'])` +1 Atk
    {
      "event": { "id": "on_enter_field", "parameters": {} },
      "conditions": [{ "id": "check_side_condition", "parameters": { "target": "self", "condition": "Tailwind" } }],
      "actions": [{ "id": "modify_stat", "parameters": { "target": "self", "stat": "Attack", "stages": 1 } }]
    }
  ],
  "wonder-guard": [
    {
      "event": {
        "id": "on_damage_calculation",
        "parameters": {
          "owner": "Target"
        }
      },
      "conditions": [
        {
          "id": "check_move_effectiveness",
          "parameters": {
            "operator": "Less Than or Equal To",
            "value": 1
          },
          "group": 0
        },
        {
          "id": "check_move_category",
          "parameters": {
            "operator": "Not Equal To",
            "value": "status"
          },
          "group": 0
        },
        {
          "id": "check_move_name",
          "parameters": {
            "operator": "Not Equal To",
            "value": "struggle"
          },
          "group": 0
        }
      ],
      "actions": [
        {
          "id": "multiply_damage",
          "parameters": {
            "multiplier": 0,
            "step": "Damage"
          }
        }
      ]
    }
  ],
  // PS wonderskin.onModifyAccuracy (breakable): a status move with an accuracy number is 50% against the holder
  "wonder-skin": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_move_category", "parameters": {"operator": "Equal To", "value": "Status"}}], "actions": [{"id": "set_accuracy", "parameters": {"accuracy": 50}}]}
  ],
  "zen-mode": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "unsuppressable",
          "parameters": {}
        },
        {
          "id": "cannot_be_copied",
          "parameters": {}
        }
      ]
    },
    {
      "event": {
        "id": "on_form_shift",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_species",
          "parameters": {
            "target": "self",
            "operator": "Equal To",
            "species_id": "darmanitan",
            "include_forms": "true"
          }
        },
        {
          "id": "check_species",
          "parameters": {
            "target": "self",
            "operator": "Not Equal To",
            "species_id": "darmanitan-galar",
            "include_forms": "true"
          }
        },
        {
          "id": "check_form",
          "parameters": {
            "target": "self",
            "operator": "Not Equal To",
            "form_suffix": "-zen"
          }
        },
        {
          "id": "check_hp_percent",
          "parameters": {
            "target": "self",
            "operator": "Less Than or Equal To",
            "threshold": 50
          }
        }
      ],
      "actions": [
        {
          "id": "change_form",
          "parameters": {
            "target": "self",
            "species_id": "darmanitan-zen",
            "revert_on": "Switch Out",
            "log_text": "🧘 [name] entered Zen Mode!"
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_form_shift",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_species",
          "parameters": {
            "target": "self",
            "operator": "Equal To",
            "species_id": "darmanitan-galar",
            "include_forms": "true"
          }
        },
        {
          "id": "check_form",
          "parameters": {
            "target": "self",
            "operator": "Not Equal To",
            "form_suffix": "-zen"
          }
        },
        {
          "id": "check_hp_percent",
          "parameters": {
            "target": "self",
            "operator": "Less Than or Equal To",
            "threshold": 50
          }
        }
      ],
      "actions": [
        {
          "id": "change_form",
          "parameters": {
            "target": "self",
            "species_id": "darmanitan-galar-zen",
            "revert_on": "Switch Out",
            "log_text": "🧘 [name] entered Zen Mode!"
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_form_shift",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_form",
          "parameters": {
            "target": "self",
            "operator": "Equal To",
            "form_suffix": "-zen"
          }
        },
        {
          "id": "check_hp_percent",
          "parameters": {
            "target": "self",
            "operator": "Greater Than",
            "threshold": 50
          }
        }
      ],
      "actions": [
        {
          "id": "change_form",
          "parameters": {
            "target": "self",
            "revert": "True",
            "log_text": "🔥 [name]'s Zen Mode ended!"
          }
        }
      ]
    }
  ],
  // PS data/abilities.ts zerotohero flags: cantsuppress, failroleplay, failskillswap, notrace, noreceiver, noentrain
  "zero-to-hero": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "unsuppressable", "parameters": {}}, {"id": "cannot_be_copied", "parameters": {}}]},
    {
      "event": {
        "id": "on_switch_out",
        "parameters": {}
      },
      "conditions": [
        {
          "id": "check_is_attacker",
          "parameters": {}
        }
      ],
      "actions": [
        {
          "id": "change_form",
          "parameters": {
            "target": "self",
            "species_id": "palafin-hero"
          }
        }
      ]
    }
  ]
});
