import type { Rule } from '../rules/RuleEvaluator';

export const StatusMechanics: Record<string, Rule[]> = {
  "burn": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        {
          id: "check_move_category",
          parameters: { operator: "Equal To", value: "physical" }
        },
        {
          id: "check_dynamic_property",
          parameters: {
            target: "self",
            operator: "Not Equal To",
            property_name: "ignore_status_effect",
            expected_params: { status: "burn", effect: "attack_penalty" }
          }
        },
        {
          id: "check_move_name",
          parameters: { operator: "Not Equal To", value: "Facade" }
        }
      ],
      actions: [
        {
          id: "multiply_damage",
          parameters: { multiplier: 0.5 }
        }
      ]
    },
    {
      event: { id: "on_turn_end", parameters: {} },
      conditions: [],
      actions: [
        {
          id: "deal_damage",
          parameters: { target: "self", damage_type: "burn", amount: "1/16" }
        },
        {
          id: "display_badge",
          parameters: { target: "self", amount: "1/16", text: "🔥 [name] takes damage from its burn! (-[amount] HP)" }
        }
      ]
    }
  ],
  "burned": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        {
          id: "check_move_category",
          parameters: { operator: "Equal To", value: "physical" }
        },
        {
          id: "check_dynamic_property",
          parameters: {
            target: "self",
            operator: "Not Equal To",
            property_name: "ignore_status_effect",
            expected_params: { status: "burn", effect: "attack_penalty" }
          }
        },
        {
          id: "check_move_name",
          parameters: { operator: "Not Equal To", value: "Facade" }
        }
      ],
      actions: [
        {
          id: "multiply_damage",
          parameters: { multiplier: 0.5 }
        }
      ]
    },
    {
      event: { id: "on_turn_end", parameters: {} },
      conditions: [],
      actions: [
        {
          id: "deal_damage",
          parameters: { target: "self", damage_type: "burn", amount: "1/16" }
        },
        {
          id: "display_badge",
          parameters: { target: "self", amount: "1/16", text: "🔥 [name] takes damage from its burn! (-[amount] HP)" }
        }
      ]
    }
  ],
  "poison": [
    {
      event: { id: "on_turn_end", parameters: {} },
      conditions: [
        {
          id: "check_dynamic_property",
          parameters: {
            property_name: "poison_heal",
            operator: "Not Equal To"
          }
        }
      ],
      actions: [
        {
          id: "deal_damage",
          parameters: { target: "self", damage_type: "Percent Max HP", amount: "1/8" }
        },
        {
          id: "display_badge",
          parameters: { target: "self", amount: "1/8", text: "🤢 [name] is hurt by poison! (-[amount] HP)" }
        }
      ]
    }
  ],
  "poisoned": [
    {
      event: { id: "on_turn_end", parameters: {} },
      conditions: [
        {
          id: "check_dynamic_property",
          parameters: {
            property_name: "poison_heal",
            operator: "Not Equal To"
          }
        }
      ],
      actions: [
        {
          id: "deal_damage",
          parameters: { target: "self", damage_type: "Percent Max HP", amount: "1/8" }
        },
        {
          id: "display_badge",
          parameters: { target: "self", amount: "1/8", text: "🤢 [name] is hurt by poison! (-[amount] HP)" }
        }
      ]
    }
  ],
  "badly poisoned": [
    {
      event: { id: "on_turn_end", parameters: {} },
      conditions: [
        {
          id: "check_dynamic_property",
          parameters: {
            property_name: "poison_heal",
            operator: "Not Equal To"
          }
        }
      ],
      actions: [
        {
          id: "deal_damage",
          parameters: { target: "self", damage_type: "Flat HP", amount: "([user.max_hp] * [status.turns_active]) / 16" }
        },
        {
          id: "display_badge",
          parameters: { target: "self", amount: "([user.max_hp] * [status.turns_active]) / 16", text: "💀 [name] takes heavy damage from poison! (-[amount] HP)" }
        }
      ]
    }
  ],
  "bad_poison": [
    {
      event: { id: "on_turn_end", parameters: {} },
      conditions: [
        {
          id: "check_dynamic_property",
          parameters: {
            property_name: "poison_heal",
            operator: "Not Equal To"
          }
        }
      ],
      actions: [
        {
          id: "deal_damage",
          parameters: { target: "self", damage_type: "Flat HP", amount: "([user.max_hp] * [status.turns_active]) / 16" }
        },
        {
          id: "display_badge",
          parameters: { target: "self", amount: "([user.max_hp] * [status.turns_active]) / 16", text: "💀 [name] takes heavy damage from poison! (-[amount] HP)" }
        }
      ]
    }
  ],
  "asleep": [
    {
      event: { id: "on_before_move", parameters: {} },
      conditions: [
        {
          id: "check_chance",
          parameters: { chance: 33.3, override_key: "willWakeUp" }
        }
      ],
      actions: [
        {
          id: "cure_status",
          parameters: { target: "self", status_name: "asleep" }
        },
        {
          id: "display_badge",
          parameters: { target: "self", text: "☀️ [name] woke up!" }
        }
      ]
    },
    {
      event: { id: "on_before_move", parameters: {} },
      conditions: [
        {
          id: "check_chance",
          parameters: { chance: 33.3, override_key: "willWakeUp", operator: "Invert" }
        }
      ],
      actions: [
        {
          id: "skip_turn",
          parameters: {}
        },
        {
          id: "display_badge",
          parameters: { target: "self", text: "💤 [name] is fast asleep." }
        }
      ]
    }
  ],
  "sleep": [
    {
      event: { id: "on_before_move", parameters: {} },
      conditions: [
        {
          id: "check_chance",
          parameters: { chance: 33.3, override_key: "willWakeUp" }
        }
      ],
      actions: [
        {
          id: "cure_status",
          parameters: { target: "self", status_name: "sleep" }
        },
        {
          id: "display_badge",
          parameters: { target: "self", text: "☀️ [name] woke up!" }
        }
      ]
    },
    {
      event: { id: "on_before_move", parameters: {} },
      conditions: [
        {
          id: "check_chance",
          parameters: { chance: 33.3, override_key: "willWakeUp", operator: "Invert" }
        }
      ],
      actions: [
        {
          id: "skip_turn",
          parameters: {}
        },
        {
          id: "display_badge",
          parameters: { target: "self", text: "💤 [name] is fast asleep." }
        }
      ]
    }
  ],
  "frozen": [
    {
      event: { id: "on_before_move", parameters: {} },
      conditions: [
        {
          id: "check_chance",
          parameters: { chance: 20.0, override_key: "willThaw" }
        }
      ],
      actions: [
        {
          id: "cure_status",
          parameters: { target: "self", status_name: "frozen" }
        },
        {
          id: "display_badge",
          parameters: { target: "self", text: "🔥 [name] thawed out!" }
        }
      ]
    },
    {
      event: { id: "on_before_move", parameters: {} },
      conditions: [
        {
          id: "check_chance",
          parameters: { chance: 20.0, override_key: "willThaw", operator: "Invert" }
        }
      ],
      actions: [
        {
          id: "skip_turn",
          parameters: {}
        },
        {
          id: "display_badge",
          parameters: { target: "self", text: "❄️ [name] is frozen solid." }
        }
      ]
    }
  ],
  "freeze": [
    {
      event: { id: "on_before_move", parameters: {} },
      conditions: [
        {
          id: "check_chance",
          parameters: { chance: 20.0, override_key: "willThaw" }
        }
      ],
      actions: [
        {
          id: "cure_status",
          parameters: { target: "self", status_name: "freeze" }
        },
        {
          id: "display_badge",
          parameters: { target: "self", text: "🔥 [name] thawed out!" }
        }
      ]
    },
    {
      event: { id: "on_before_move", parameters: {} },
      conditions: [
        {
          id: "check_chance",
          parameters: { chance: 20.0, override_key: "willThaw", operator: "Invert" }
        }
      ],
      actions: [
        {
          id: "skip_turn",
          parameters: {}
        },
        {
          id: "display_badge",
          parameters: { target: "self", text: "❄️ [name] is frozen solid." }
        }
      ]
    }
  ],
  "infatuated": [
    {
      event: { id: "on_before_move", parameters: {} },
      conditions: [
        {
          id: "check_chance",
          parameters: { chance: 50.0, override_key: "isImmobilizedByLove" }
        }
      ],
      actions: [
        {
          id: "skip_turn",
          parameters: {}
        },
        {
          id: "display_badge",
          parameters: { target: "self", text: "💖 [name] is immobilized by love!" }
        }
      ]
    }
  ],
  "infatuation": [
    {
      event: { id: "on_before_move", parameters: {} },
      conditions: [
        {
          id: "check_chance",
          parameters: { chance: 50.0, override_key: "isImmobilizedByLove" }
        }
      ],
      actions: [
        {
          id: "skip_turn",
          parameters: {}
        },
        {
          id: "display_badge",
          parameters: { target: "self", text: "💖 [name] is immobilized by love!" }
        }
      ]
    }
  ],
  "paralyzed": [
    {
      event: { id: "on_before_move", parameters: {} },
      conditions: [
        {
          id: "check_chance",
          parameters: { chance: 25.0, override_key: "isFullyParalyzed" }
        }
      ],
      actions: [
        {
          id: "skip_turn",
          parameters: {}
        },
        {
          id: "display_badge",
          parameters: { target: "self", text: "⚡ [name] is fully paralyzed!" }
        }
      ]
    }
  ],
  "paralysis": [
    {
      event: { id: "on_before_move", parameters: {} },
      conditions: [
        {
          id: "check_chance",
          parameters: { chance: 25.0, override_key: "isFullyParalyzed" }
        }
      ],
      actions: [
        {
          id: "skip_turn",
          parameters: {}
        },
        {
          id: "display_badge",
          parameters: { target: "self", text: "⚡ [name] is fully paralyzed!" }
        }
      ]
    }
  ],
  "confused": [
    {
      event: { id: "on_before_move", parameters: {} },
      conditions: [
        {
          id: "check_chance",
          parameters: { chance: 33.3, override_key: "willSnapOutOfConfusion" }
        }
      ],
      actions: [
        {
          id: "cure_status",
          parameters: { target: "self", status_name: "confused" }
        },
        {
          id: "display_badge",
          parameters: { target: "self", text: "💫 [name] snapped out of confusion!" }
        }
      ]
    },
    {
      event: { id: "on_before_move", parameters: {} },
      conditions: [
        {
          id: "check_chance",
          parameters: { chance: 33.3, override_key: "willSnapOutOfConfusion", operator: "Invert" }
        },
        {
          id: "check_chance",
          parameters: { chance: 33.3, override_key: "willHurtSelfInConfusion" }
        }
      ],
      actions: [
        {
          id: "skip_turn",
          parameters: {}
        },
        {
          id: "confusion_self_damage",
          parameters: { target: "self" }
        }
      ]
    }
  ],
  "confusion": [
    {
      event: { id: "on_before_move", parameters: {} },
      conditions: [
        {
          id: "check_chance",
          parameters: { chance: 33.3, override_key: "willSnapOutOfConfusion" }
        }
      ],
      actions: [
        {
          id: "cure_status",
          parameters: { target: "self", status_name: "confusion" }
        },
        {
          id: "display_badge",
          parameters: { target: "self", text: "💫 [name] snapped out of confusion!" }
        }
      ]
    },
    {
      event: { id: "on_before_move", parameters: {} },
      conditions: [
        {
          id: "check_chance",
          parameters: { chance: 33.3, override_key: "willSnapOutOfConfusion", operator: "Invert" }
        },
        {
          id: "check_chance",
          parameters: { chance: 33.3, override_key: "willHurtSelfInConfusion" }
        }
      ],
      actions: [
        {
          id: "skip_turn",
          parameters: {}
        },
        {
          id: "confusion_self_damage",
          parameters: { target: "self" }
        }
      ]
    }
  ],
  "substitute": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [
        {
          id: "check_is_attacker",
          parameters: { operator: "Not Equal To" }
        }
      ],
      actions: [
        {
          id: "block_status",
          parameters: { status: "all" }
        },
        {
          id: "ignore_stat_drops",
          parameters: { stat: "all" }
        }
      ]
    }
  ],
  "boss": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [],
      actions: [
        {
          id: "ohko_immunity",
          parameters: {
            target: "self"
          }
        }
      ]
    }
  ],
  "raid-boss": [
    {
      event: { id: "passive", parameters: {} },
      conditions: [],
      actions: [
        {
          id: "ohko_immunity",
          parameters: {
            target: "self"
          }
        }
      ]
    }
  ],
  // Ability suppression (Gastro Acid, Core Enforcer): the holder's ability rules stop running
  "gastro-acid": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "suppress_ability", parameters: {} }] }
  ],
  "core-enforcer": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "suppress_ability", parameters: {} }] }
  ],
  "ability-suppressed": [
    { event: { id: "passive", parameters: {} }, conditions: [], actions: [{ id: "suppress_ability", parameters: {} }] }
  ]
};
