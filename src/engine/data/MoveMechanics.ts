import type { Rule } from '../rules/RuleEvaluator';

const screenBreak: Rule[] = [
  { event: { id: 'on_try_hit', parameters: {} }, conditions: [], actions: [
    { id: 'remove_side_conditions', parameters: { side: 'Target Side', conditions: 'Reflect, Light Screen, Aurora Veil', log_text: '💥 [name] shattered the [condition]!' } }
  ] }
];
export const MoveMechanics: Record<string, Rule[]> = {
  // PS data/moves.ts firstimpression.onTry: `if (source.activeMoveActions > 1) return false`
  "first-impression": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_combatant_field", "parameters": { "target": "self", "field": "move_actions", "operator": "Greater Than", "value": 1 } }],
      "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ [name]'s move only works on its first turn out!" } }] }
  ],
  // PS data/moves.ts snore.onTry: only while the user is asleep (or has Comatose; sleepUsable from psMoves.json)
  "snore": [{ "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_status", "parameters": { "target": "self", "operator": "Not Equal To", "status_value": "Asleep" } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed! [name] isn't asleep." } }] }],
  // PS data/moves.ts dreameater.onTryImmunity: only a sleeping (or Comatose) target
  "dream-eater": [{ "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_status", "parameters": { "target": "target", "operator": "Not Equal To", "status_value": "Asleep" } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ It doesn't affect the target: it isn't asleep!" } }] }],
  // PS data/moves.ts suckerpunch / thunderclap onTry: the target must still be about to use an attacking move
  // (queue.willMove; Me First counts)
  "sucker-punch": [{ "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_pending_move", "parameters": { "target": "target", "operator": "Not Equal To", "category": "Attacking" } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed!" } }] }],
  "thunderclap": [{ "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_pending_move", "parameters": { "target": "target", "operator": "Not Equal To", "category": "Attacking" } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed!" } }] }],
  // PS data/moves.ts upperhand.onTry: the target must be about to use an attacking move with priority > 0.1
  "upper-hand": [{ "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_pending_move", "parameters": { "target": "target", "operator": "Not Equal To", "category": "Attacking", "min_priority": 0.1 } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed!" } }] }],
  // PS data/moves.ts poltergeist.onTry: `return !!target.item`
  "poltergeist": [{ "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_held_item", "parameters": { "target": "target", "operator": "No Item" } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed! The target has no item." } }] }],
  // PS data/moves.ts steelroller onTry `!this.field.isTerrain('')` + onHit clearTerrain
  "steel-roller": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_terrain", "parameters": { "operator": "Equal To", "value": "None" } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed! There is no terrain." } }] },
    { "event": { "id": "on_attack_hit", "parameters": {} }, "conditions": [], "actions": [{ "id": "set_terrain", "parameters": { "terrain_name": "None" } }] }
  ],
  // PS data/moves.ts icespinner.onAfterHit: `if (!source.hp) return; this.field.clearTerrain()`
  "ice-spinner": [{ "event": { "id": "on_after_move", "parameters": {} }, "conditions": [{ "id": "check_hp_percent", "parameters": { "target": "self", "operator": "Greater Than", "threshold": 0 } }], "actions": [{ "id": "set_terrain", "parameters": { "terrain_name": "None" } }] }],
  // PS data/moves.ts darkvoid.onTry: only Darkrai can use it (or a bounced one)
  "dark-void": [{ "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_species", "parameters": { "target": "self", "operator": "Not Equal To", "species_id": "darkrai" } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But [name] can't use the move!" } }] }],
  // PS data/moves.ts focuspunch beforeMoveCallback (before PP is spent): a damaging hit this turn breaks its focus
  "focus-punch": [{ "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_combatant_field", "parameters": { "target": "self", "field": "hit_this_turn", "operator": "Not Null" } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "😣 [name] lost its focus and couldn't move!", "before_pp": true } }] }],
  // PS data/moves.ts haze.onHitField: every active Pokémon's stat changes are cleared
  "haze": [{ "event": { "id": "on_after_move", "parameters": {} }, "conditions": [], "actions": [{ "id": "reset_stat_stages", "parameters": { "target": "everyone", "log_text": "🌫️ All stat changes were eliminated!" } }] }],
  // PS data/moves.ts clearsmog.onHit: target.clearBoosts()
  "clear-smog": [{ "event": { "id": "on_attack_hit", "parameters": {} }, "conditions": [], "actions": [{ "id": "reset_stat_stages", "parameters": { "target": "target" } }] }],
  // PS data/moves.ts psychup.onHit: the user copies the target's stat changes and its crit volatiles
  "psych-up": [{ "event": { "id": "on_attack_hit", "parameters": {} }, "conditions": [], "actions": [{ "id": "copy_stat_stages", "parameters": { "from": "target" } }] }],
  // PS data/moves.ts topsyturvy.onHit: invert the target's stat changes; fails if it has none
  "topsy-turvy": [{ "event": { "id": "on_attack_hit", "parameters": {} }, "conditions": [], "actions": [{ "id": "invert_stat_stages", "parameters": { "target": "target" } }] }],
  // PS data/moves.ts growth.onModifyMove: +2 / +2 in sun (the user's effectiveWeather: Utility Umbrella); target
  // `attacker` (= the user) keeps mergeMoveRules from dropping these as repeats of the PS +1 / +1
  "growth": [{ "event": { "id": "on_attack_hit", "parameters": {} }, "conditions": [{ "id": "check_weather", "parameters": { "target": "self", "operator": "Equal To", "value": "Sunshine" } }], "actions": [{ "id": "modify_stat", "parameters": { "target": "attacker", "stat": "Attack", "stages": 1 } }, { "id": "modify_stat", "parameters": { "target": "attacker", "stat": "Sp. Atk", "stages": 1 } }] }],
  // PS data/moves.ts bellydrum.onHit: fails at <= 1/2 HP or +6 Atk; directDamage(maxhp / 2), Attack to +6
  "belly-drum": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_hp_percent", "parameters": { "target": "self", "operator": "Less Than or Equal To", "threshold": 50 } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed!" } }] },
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_stat_stage", "parameters": { "target": "self", "stat": "Attack", "operator": "Greater Than or Equal To", "stage": 6 } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed!" } }] },
    { "event": { "id": "on_attack_hit", "parameters": {} }, "conditions": [], "actions": [{ "id": "deal_damage", "parameters": { "target": "self", "damage_type": "direct", "amount": "1/2", "log_text": "💔 [name] paid its HP!" } }, { "id": "modify_stat", "parameters": { "target": "self", "stat": "Attack", "stages": 12 } }] }
  ],
  // PS data/moves.ts clangoroussoul onTry (hp <= maxhp * 33 / 100 fails) + onHit directDamage(maxhp * 33 / 100); +1 all from PS boosts
  "clangorous-soul": [{ "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_hp_percent", "parameters": { "target": "self", "operator": "Less Than or Equal To", "threshold": 33 } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed!" } }] }, { "event": { "id": "on_attack_hit", "parameters": {} }, "conditions": [], "actions": [{ "id": "deal_damage", "parameters": { "target": "self", "damage_type": "direct", "amount": "33/100", "log_text": "💔 [name] paid its HP!" } }] }],
  // PS data/moves.ts filletaway onTry (hp <= maxhp / 2 fails) + onHit directDamage(maxhp / 2); +2 Atk / SpA / Spe from PS boosts
  "fillet-away": [{ "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_hp_percent", "parameters": { "target": "self", "operator": "Less Than or Equal To", "threshold": 50 } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed!" } }] }, { "event": { "id": "on_attack_hit", "parameters": {} }, "conditions": [], "actions": [{ "id": "deal_damage", "parameters": { "target": "self", "damage_type": "direct", "amount": "1/2", "log_text": "💔 [name] paid its HP!" } }] }],
  // PS data/moves.ts fellstinger.onAfterMoveSecondarySelf: +3 Attack if the target fainted
  "fell-stinger": [{ "event": { "id": "on_after_move", "parameters": {} }, "conditions": [{ "id": "check_hp_percent", "parameters": { "target": "target", "operator": "Less Than or Equal To", "threshold": 0 } }], "actions": [{ "id": "modify_stat", "parameters": { "target": "self", "stat": "Attack", "stages": 3 } }] }],
  // PS data/moves.ts painsplit.onHit: average the two HP totals
  "pain-split": [{ "event": { "id": "on_attack_hit", "parameters": {} }, "conditions": [], "actions": [{ "id": "split_hp", "parameters": { "target": "target" } }] }],
  // PS data/moves.ts falseswipe.onDamage: leaves the target at 1 HP at least
  "false-swipe": [{ "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "leave_one_hp", "parameters": {} }] }],
  // PS data/moves.ts healpulse.onHit: heal(ceil(target.baseMaxhp * 0.5)) (Mega Launcher's 0.75 isn't modelled)
  // (source.hasAbility('megalauncher'): this.modify(baseMaxhp, 0.75) instead)
  "heal-pulse": [
    { "event": { "id": "on_attack_hit", "parameters": {} }, "conditions": [{ "id": "check_ability", "parameters": { "target": "self", "operator": "Not Equal To", "value": "mega-launcher" } }], "actions": [{ "id": "restore_hp", "parameters": { "target": "target", "amount": "ceil([target.max_hp] * 0.5)" } }] },
    { "event": { "id": "on_attack_hit", "parameters": {} }, "conditions": [{ "id": "check_ability", "parameters": { "target": "self", "operator": "Equal To", "value": "mega-launcher" } }], "actions": [{ "id": "restore_hp", "parameters": { "target": "target", "amount": "floor((floor([target.max_hp] * 3072) + 2047) / 4096)" } }] }
  ],
  // PS data/moves.ts takeheart.onHit: +1 SpA / SpD and cure the user's status
  "take-heart": [{ "event": { "id": "on_attack_hit", "parameters": {} }, "conditions": [], "actions": [{ "id": "modify_stat", "parameters": { "target": "self", "stat": "Sp. Atk", "stages": 1 } }, { "id": "modify_stat", "parameters": { "target": "self", "stat": "Sp. Def", "stages": 1 } }, { "id": "cure_status", "parameters": { "target": "self", "status_name": "major" } }] }],
  // PS data/moves.ts sparklingaria.onAfterMove: the targets it hit are cured of a burn
  "sparkling-aria": [{ "event": { "id": "on_attack_hit", "parameters": {} }, "conditions": [], "actions": [{ "id": "cure_status", "parameters": { "target": "target", "status_name": "burn", "log_text": "💧 [name] was cured of its burn!" } }] }],
  // PS data/moves.ts triattack / direclaw secondary.onHit: one status of three, picked at random (the table picks)
  "tri-attack": [{ "event": { "id": "on_attack_hit", "parameters": {} }, "conditions": [], "actions": [{ "id": "apply_status", "parameters": { "target": "target", "chance": 20, "is_secondary": true, "status_choices": "Burned, Paralyzed, Frozen" } }] }],
  "dire-claw": [{ "event": { "id": "on_attack_hit", "parameters": {} }, "conditions": [], "actions": [{ "id": "apply_status", "parameters": { "target": "target", "chance": 50, "is_secondary": true, "status_choices": "Poisoned, Paralyzed, Asleep" } }] }],
  // PS data/moves.ts burningjealousy / alluringvoice secondary.onHit: only on a target whose stats rose this turn
  "burning-jealousy": [{ "event": { "id": "on_attack_hit", "parameters": {} }, "conditions": [{ "id": "check_combatant_field", "parameters": { "target": "target", "field": "stats_raised_this_turn", "operator": "True" } }], "actions": [{ "id": "apply_status", "parameters": { "target": "target", "status_name": "Burned", "is_secondary": true } }] }],
  "alluring-voice": [{ "event": { "id": "on_attack_hit", "parameters": {} }, "conditions": [{ "id": "check_combatant_field", "parameters": { "target": "target", "field": "stats_raised_this_turn", "operator": "True" } }], "actions": [{ "id": "apply_status", "parameters": { "target": "target", "status_name": "Confused", "is_secondary": true } }] }],
  // PS data/moves.ts bleakwindstorm / sandsearstorm / wildboltstorm onModifyMove: can't miss in the target's rain
  // (target.effectiveWeather(): its Utility Umbrella keeps the normal accuracy)
  "bleakwind-storm": [{ "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_weather", "parameters": { "target": "target", "operator": "Equal To", "value": "Rain" } }], "actions": [{ "id": "set_accuracy", "parameters": { "accuracy": "always" } }] }],
  "sandsear-storm": [{ "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_weather", "parameters": { "target": "target", "operator": "Equal To", "value": "Rain" } }], "actions": [{ "id": "set_accuracy", "parameters": { "accuracy": "always" } }] }],
  "wildbolt-storm": [{ "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_weather", "parameters": { "target": "target", "operator": "Equal To", "value": "Rain" } }], "actions": [{ "id": "set_accuracy", "parameters": { "accuracy": "always" } }] }],
  // PS data/moves.ts fakeout.onTry: `if (source.activeMoveActions > 1) return false` (the flinch comes from PS secondaries)
  "fake-out": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_combatant_field", "parameters": { "target": "self", "field": "move_actions", "operator": "Greater Than", "value": 1 } }],
      "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ [name]'s move only works on its first turn out!" } }] }
  ],
  "blizzard": [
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
            "weather_value": "Hail"
          }
        }
      ],
      "actions": [
        {
          "id": "set_accuracy",
          "parameters": {
            "accuracy": "always"
          }
        }
      ]
    }
  ],
  "psyshock": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "override_defending_stat",
          "parameters": {
            "stat": "defense"
          }
        }
      ]
    }
  ],
  "psystrike": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "override_defending_stat",
          "parameters": {
            "stat": "defense"
          }
        }
      ]
    }
  ],
  "secret-sword": [
    {
      "event": {
        "id": "passive",
        "parameters": {}
      },
      "conditions": [],
      "actions": [
        {
          "id": "override_defending_stat",
          "parameters": {
            "stat": "defense"
          }
        }
      ]
    }
  ],
  "flamethrower": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "apply_status",
          "parameters": {
            "target": "target",
            "status_name": "Burned",
            "chance": 10
          }
        }
      ]
    }
  ],
  "protect": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name] is protecting itself!"
          }
        },
        {
          "id": "apply_status",
          "parameters": {
            "target": "self",
            "status_name": "Protected",
            "chance": 100
          }
        },
        {
          "id": "protect_move",
          "parameters": {
            "protection_type": "Protected"
          }
        }
      ]
    }
  ],
  "detect": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name] is protecting itself!"
          }
        },
        {
          "id": "apply_status",
          "parameters": {
            "target": "self",
            "status_name": "Protected",
            "chance": 100
          }
        },
        {
          "id": "protect_move",
          "parameters": {
            "protection_type": "Protected"
          }
        }
      ]
    }
  ],
  "spiky-shield": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name] protected itself with Spiky Shield!"
          }
        },
        {
          "id": "apply_status",
          "parameters": {
            "target": "self",
            "status_name": "Spiky Shield Protected",
            "chance": 100
          }
        },
        {
          "id": "protect_move",
          "parameters": {
            "protection_type": "Spiky Shield Protected"
          }
        }
      ]
    }
  ],
  "baneful-bunker": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name] protected itself with Baneful Bunker!"
          }
        },
        {
          "id": "apply_status",
          "parameters": {
            "target": "self",
            "status_name": "Baneful Bunker Protected",
            "chance": 100
          }
        },
        {
          "id": "protect_move",
          "parameters": {
            "protection_type": "Baneful Bunker Protected"
          }
        }
      ]
    }
  ],
  "kings-shield": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name] protected itself with King's Shield!"
          }
        },
        {
          "id": "apply_status",
          "parameters": {
            "target": "self",
            "status_name": "King's Shield Protected",
            "chance": 100
          }
        },
        {
          "id": "protect_move",
          "parameters": {
            "protection_type": "King's Shield Protected"
          }
        }
      ]
    }
  ],
  "burning-bulwark": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name] protected itself with Burning Bulwark!"
          }
        },
        {
          "id": "apply_status",
          "parameters": {
            "target": "self",
            "status_name": "Burning Bulwark Protected",
            "chance": 100
          }
        },
        {
          "id": "protect_move",
          "parameters": {
            "protection_type": "Burning Bulwark Protected"
          }
        }
      ]
    }
  ],
  "silk-trap": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name] protected itself with Silk Trap!"
          }
        },
        {
          "id": "apply_status",
          "parameters": {
            "target": "self",
            "status_name": "Silk Trap Protected",
            "chance": 100
          }
        },
        {
          "id": "protect_move",
          "parameters": {
            "protection_type": "Silk Trap Protected"
          }
        }
      ]
    }
  ],
  "obstruct": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name] protected itself with Obstruct!"
          }
        },
        {
          "id": "apply_status",
          "parameters": {
            "target": "self",
            "status_name": "Obstruct Protected",
            "chance": 100
          }
        },
        {
          "id": "protect_move",
          "parameters": {
            "protection_type": "Obstruct Protected"
          }
        }
      ]
    }
  ],
  "substitute": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name] set up a Substitute!"
          }
        },
        {
          "id": "substitute_move",
          "parameters": {
            "hp_cost_percent": 25
          }
        }
      ]
    }
  ],
  "roost": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "heal",
          "parameters": {
            "target": "self",
            "amount": "50%"
          }
        },
        {
          "id": "display_badge",
          "parameters": {
            "text": "[name] roosted on the ground!"
          }
        }
      ]
    }
  ],
  "hurricane": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_semi_invulnerability",
          "parameters": {
            "bypasses": "flying"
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
            "target": "target",
            "operator": "Equal To",
            "weather_value": "Rain"
          }
        }
      ],
      "actions": [
        {
          "id": "set_accuracy",
          "parameters": {
            "accuracy": "always"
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
            "target": "target",
            "operator": "Equal To",
            "weather_value": "Sunshine"
          }
        }
      ],
      "actions": [
        {
          "id": "set_accuracy",
          "parameters": {
            "accuracy": 50
          }
        }
      ]
    }
  ],
  // PS data/moves.ts fly.condition.onSourceModifyDamage: chainModify(2) for this move on a target in that state
  "twister": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_status", "parameters": { "target": "target", "operator": "Specific Status", "status_value": "semi_invulnerable_flying" } }], "actions": [{ "id": "multiply_damage", "parameters": { "multiplier": 2 } }] },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_semi_invulnerability",
          "parameters": {
            "bypasses": "flying"
          }
        }
      ]
    }
  ],
  // PS data/moves.ts fly.condition.onSourceModifyDamage: chainModify(2) for this move on a target in that state
  "gust": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_status", "parameters": { "target": "target", "operator": "Specific Status", "status_value": "semi_invulnerable_flying" } }], "actions": [{ "id": "multiply_damage", "parameters": { "multiplier": 2 } }] },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_semi_invulnerability",
          "parameters": {
            "bypasses": "flying"
          }
        }
      ]
    }
  ],
  "smack-down": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_semi_invulnerability",
          "parameters": {
            "bypasses": "flying"
          }
        }
      ]
    }
  ],
  "thunder": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_semi_invulnerability",
          "parameters": {
            "bypasses": "flying"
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
            "target": "target",
            "operator": "Equal To",
            "weather_value": "Rain"
          }
        }
      ],
      "actions": [
        {
          "id": "set_accuracy",
          "parameters": {
            "accuracy": "always"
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
            "target": "target",
            "operator": "Equal To",
            "weather_value": "Sunshine"
          }
        }
      ],
      "actions": [
        {
          "id": "set_accuracy",
          "parameters": {
            "accuracy": 50
          }
        }
      ]
    }
  ],
  "thousand-arrows": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_semi_invulnerability",
          "parameters": {
            "bypasses": "flying"
          }
        }
      ]
    }
  ],
  // PS data/moves.ts dig.condition.onSourceModifyDamage: chainModify(2) for this move on a target in that state
  "earthquake": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_status", "parameters": { "target": "target", "operator": "Specific Status", "status_value": "semi_invulnerable_underground" } }], "actions": [{ "id": "multiply_damage", "parameters": { "multiplier": 2 } }] },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_semi_invulnerability",
          "parameters": {
            "bypasses": "underground"
          }
        }
      ]
    }
  ],
  // PS data/moves.ts dig.condition.onSourceModifyDamage: chainModify(2) for this move on a target in that state
  "magnitude": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_status", "parameters": { "target": "target", "operator": "Specific Status", "status_value": "semi_invulnerable_underground" } }], "actions": [{ "id": "multiply_damage", "parameters": { "multiplier": 2 } }] },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_semi_invulnerability",
          "parameters": {
            "bypasses": "underground"
          }
        }
      ]
    }
  ],
  "fissure": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_semi_invulnerability",
          "parameters": {
            "bypasses": "underground"
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "ohko_move",
          "parameters": {
            "base_accuracy": 30,
            "non_ice_accuracy": null,
            "target_immunity_type": null
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_semi_invulnerability",
          "parameters": {
            "bypasses": "underground"
          }
        }
      ]
    }
  ],
  // PS data/moves.ts dive.condition.onSourceModifyDamage: chainModify(2) for this move on a target in that state
  "surf": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_status", "parameters": { "target": "target", "operator": "Specific Status", "status_value": "semi_invulnerable_underwater" } }], "actions": [{ "id": "multiply_damage", "parameters": { "multiplier": 2 } }] },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_semi_invulnerability",
          "parameters": {
            "bypasses": "underwater"
          }
        }
      ]
    }
  ],
  // PS data/moves.ts dive.condition.onSourceModifyDamage: chainModify(2) for this move on a target in that state
  "whirlpool": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_status", "parameters": { "target": "target", "operator": "Specific Status", "status_value": "semi_invulnerable_underwater" } }], "actions": [{ "id": "multiply_damage", "parameters": { "multiplier": 2 } }] },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_semi_invulnerability",
          "parameters": {
            "bypasses": "underwater"
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_semi_invulnerability",
          "parameters": {
            "bypasses": "underwater"
          }
        }
      ]
    }
  ],
  "feint": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_protection",
          "parameters": {}
        }
      ]
    },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_protection",
          "parameters": {}
        }
      ]
    }
  ],
  "hyperspace-hole": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_protection",
          "parameters": {}
        }
      ]
    },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_protection",
          "parameters": {}
        }
      ]
    }
  ],
  // PS data/moves.ts hyperspacefury.onTry: only Hoopa-Unbound can use it (it fails for anyone else)
  "hyperspace-fury": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_species", "parameters": { "target": "self", "operator": "Not Equal To", "species_id": "hoopa-unbound" } }],
      "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But [name] can't use it the way it is now!" } }] },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_protection",
          "parameters": {}
        }
      ]
    },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_protection",
          "parameters": {}
        }
      ]
    }
  ],
  "phantom-force": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_protection",
          "parameters": {}
        }
      ]
    },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "charge_move",
          "parameters": {
            "charge_turns": 1,
            "semi_invulnerable": "phantom",
            "stat_boost": null,
            "charge_message": "vanished instantly!",
            "bypass_weather": null
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_protection",
          "parameters": {}
        }
      ]
    }
  ],
  "shadow-force": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_protection",
          "parameters": {}
        }
      ]
    },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "charge_move",
          "parameters": {
            "charge_turns": 1,
            "semi_invulnerable": "phantom",
            "stat_boost": null,
            "charge_message": "vanished instantly!",
            "bypass_weather": null
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "bypass_protection",
          "parameters": {}
        }
      ]
    }
  ],
  "double-slap": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 5
          }
        }
      ]
    }
  ],
  "comet-punch": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 5
          }
        }
      ]
    }
  ],
  "guillotine": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "ohko_move",
          "parameters": {
            "base_accuracy": 30,
            "non_ice_accuracy": null,
            "target_immunity_type": null
          }
        }
      ]
    }
  ],
  "razor-wind": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "charge_move",
          "parameters": {
            "charge_turns": 1,
            "semi_invulnerable": null,
            "stat_boost": null,
            "charge_message": "whipped up a whirlwind!",
            "bypass_weather": null
          }
        }
      ]
    }
  ],
  "whirlwind": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "phaze_move",
          "parameters": {}
        }
      ]
    }
  ],
  "fly": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "charge_move",
          "parameters": {
            "charge_turns": 1,
            "semi_invulnerable": "flying",
            "stat_boost": null,
            "charge_message": "flew up high!",
            "bypass_weather": null
          }
        }
      ]
    }
  ],
  "bind": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "double-kick": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 2
          }
        }
      ]
    }
  ],
  "fury-attack": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 5
          }
        }
      ]
    }
  ],
  "horn-drill": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "ohko_move",
          "parameters": {
            "base_accuracy": 30,
            "non_ice_accuracy": null,
            "target_immunity_type": null
          }
        }
      ]
    }
  ],
  "wrap": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "twineedle": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "apply_status",
          "parameters": {
            "target": "target",
            "status_name": "Poisoned",
            "chance": 20
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 2
          }
        }
      ]
    }
  ],
  "pin-missile": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 5
          }
        }
      ]
    }
  ],
  "roar": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "phaze_move",
          "parameters": {}
        }
      ]
    }
  ],
  "mist": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "hyper-beam": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "recharge_move",
          "parameters": {}
        }
      ]
    }
  ],
  // PS data/moves.ts counter: damageCallback 2x the last physical hit from a foe this turn, else it fails
  "counter": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "fixed_damage_move", "parameters": { "damage_type": "returned_hit", "category": "physical", "multiplier": 2 } }] }
  ],
  "seismic-toss": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "fixed_damage_move",
          "parameters": {
            "damage_type": "level_scaled",
            "value": null
          }
        }
      ]
    }
  ],
  "leech-seed": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  // PS data/moves.ts solarbeam / solarblade onBasePower: chainModify(0.5) in raindance, primordialsea, sandstorm, hail, snowscape (pokemon.effectiveWeather)
  "solar-beam": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_weather", "parameters": { "target": "self", "operator": "Equal To", "weather_value": "Snow" } }], "actions": [{ "id": "multiply_base_power", "parameters": { "multiplier": 0.5 } }] },
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_weather", "parameters": { "target": "self", "operator": "Equal To", "weather_value": "Hail" } }], "actions": [{ "id": "multiply_base_power", "parameters": { "multiplier": 0.5 } }] },
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_weather", "parameters": { "target": "self", "operator": "Equal To", "weather_value": "Sandstorm" } }], "actions": [{ "id": "multiply_base_power", "parameters": { "multiplier": 0.5 } }] },
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_weather", "parameters": { "target": "self", "operator": "Equal To", "weather_value": "Rain" } }], "actions": [{ "id": "multiply_base_power", "parameters": { "multiplier": 0.5 } }] },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "charge_move",
          "parameters": {
            "charge_turns": 1,
            "semi_invulnerable": null,
            "stat_boost": null,
            "charge_message": "is absorbing light!",
            "bypass_weather": "sun"
          }
        }
      ]
    }
  ],
  "fire-spin": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "dig": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "charge_move",
          "parameters": {
            "charge_turns": 1,
            "semi_invulnerable": "underground",
            "stat_boost": null,
            "charge_message": "burrowed underground!",
            "bypass_weather": null
          }
        }
      ]
    }
  ],
  "teleport": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "pivot_move",
          "parameters": {
            "pivot_type": "standard"
          }
        }
      ]
    }
  ],
  "night-shade": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "fixed_damage_move",
          "parameters": {
            "damage_type": "level_scaled",
            "value": null
          }
        }
      ]
    }
  ],
  "focus-energy": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "bide": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  // PS data/moves.ts metronome.onHit: a random move with flags.metronome (this.sample -> the table picks from the list)
  "metronome": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "call_own_move", "parameters": { "from": "Any", "require_flag": "metronome" } }] }
  ],
  "self-destruct": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "self_destruct_move",
          "parameters": {}
        }
      ]
    }
  ],
  "clamp": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  // PS data/moves.ts skullbash.onTryMove: boost({ def: 1 }) once, on the charge turn (before Power Herb); none on the hit
  "skull-bash": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "charge_move",
          "parameters": {
            "charge_turns": 1,
            "semi_invulnerable": null,
            "stat_boost": "defense",
            "charge_message": "tucked in its head!",
            "bypass_weather": null
          }
        }
      ]
    }
  ],
  "spike-cannon": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 5
          }
        }
      ]
    }
  ],
  "barrage": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 5
          }
        }
      ]
    }
  ],
  "sky-attack": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "charge_move",
          "parameters": {
            "charge_turns": 1,
            "semi_invulnerable": null,
            "stat_boost": null,
            "charge_message": "became cloaked in a harsh light!",
            "bypass_weather": null
          }
        }
      ]
    }
  ],
  // PS data/moves.ts transform.onHit: pokemon.transformInto(target) (sim/pokemon.ts)
  "transform": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "transform", "parameters": { "target": "target" } }] }
  ],
  "psywave": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "fixed_damage_move",
          "parameters": {
            "damage_type": "psywave",
            "value": null
          }
        }
      ]
    }
  ],
  "explosion": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "self_destruct_move",
          "parameters": {}
        }
      ]
    }
  ],
  "fury-swipes": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 5
          }
        }
      ]
    }
  ],
  "bonemerang": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 2
          }
        }
      ]
    }
  ],
  "super-fang": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "fixed_damage_move",
          "parameters": {
            "damage_type": "half_target_hp",
            "value": null
          }
        }
      ]
    }
  ],
  // PS data/moves.ts triplekick: multiaccuracy and basePowerCallback (base power x hit number)
  "triple-kick": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "multi_accuracy", "parameters": { "escalating_power": true } }] },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 3,
            "max_hits": 3
          }
        }
      ]
    }
  ],
  // PS data/moves.ts spiderweb onHit: target.addVolatile('trapped', source, move, 'trapper')
  "spider-web": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "apply_status", "parameters": { "target": "target", "status_name": "Trapped" } }] }
  ],
  // PS data/moves.ts curse: a non-Ghost user gets self boosts spe -1, atk +1, def +1 (onTryHit); a Ghost pays
  // directDamage(maxhp / 2) (Magic Guard doesn't stop it) and curses the target, failing if it is already cursed
  "curse": [
    {
      "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } },
      "conditions": [{ "id": "check_type", "parameters": { "target": "self", "operator": "Not Equal To", "type_value": "Ghost" } }],
      "actions": [
        { "id": "modify_stat", "parameters": { "target": "self", "stat": "Speed", "stages": -1 } },
        { "id": "modify_stat", "parameters": { "target": "self", "stat": "Attack", "stages": 1 } },
        { "id": "modify_stat", "parameters": { "target": "self", "stat": "Defense", "stages": 1 } }
      ]
    },
    {
      "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } },
      "conditions": [
        { "id": "check_type", "parameters": { "target": "self", "operator": "Equal To", "type_value": "Ghost" } },
        { "id": "check_status", "parameters": { "target": "target", "operator": "Not Equal To", "status_value": "Curse" } }
      ],
      "actions": [
        { "id": "deal_damage", "parameters": { "target": "self", "damage_type": "direct", "amount": "max(1, floor([user.max_hp] / 2))", "log_text": "👻 [name] cut its own HP to lay a curse! (-[amount] HP)" } },
        { "id": "apply_status", "parameters": { "target": "target", "status_name": "Curse" } }
      ]
    }
  ],
  "spite": [
    // PS data/moves.ts spite.onHit: the target's last move loses 4 PP; nothing to cut: it fails
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [{ "id": "deduct_pp", "parameters": { "target": "target", "amount": 4, "fail_without": true } }]
    }
  ],
  // PS data/moves.ts spikes: target foeSide; onSideRestart fails at 3 layers
  "spikes": [
    {
      "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } },
      "conditions": [],
      "actions": [
        { "id": "scatter_hazard_move", "parameters": { "hazard": "Spikes", "max_layers": 3 } }
      ]
    }
  ],
  // PS data/moves.ts perishsong.onHitField: every active Pokémon without a count gets one (Soundproof holders don't)
  "perish-song": [
    {
      "event": { "id": "on_after_move", "parameters": {} },
      "conditions": [],
      "actions": [{ "id": "apply_status", "parameters": { "target": "everyone", "status_name": "Perish Song" } }]
    }
  ],
  "bone-rush": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 5
          }
        }
      ]
    }
  ],
  "endure": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        { "id": "apply_status", "parameters": { "target": "self", "status_name": "Endure", "chance": 100 } }
      ]
    }
  ],
  // PS data/moves.ts meanlook onHit: target.addVolatile('trapped', source, move, 'trapper')
  "mean-look": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "apply_status", "parameters": { "target": "target", "status_name": "Trapped" } }] }
  ],
  "attract": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "sleep-talk": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        { "id": "call_own_move", "parameters": { "requires_status": "sleep", "exclude_flags": "nosleeptalk, charge" } }
      ]
    }
  ],
  "safeguard": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "baton-pass": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "pivot_move",
          "parameters": {
            "pivot_type": "baton-pass"
          }
        }
      ]
    }
  ],
  "pursuit": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  // PS data/moves.ts rapidspin.onAfterHit (not with Sheer Force): removes the user's Leech Seed, hazards and binding
  "rapid-spin": [
    {
      "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } },
      "conditions": [{ "id": "check_dynamic_property", "parameters": { "target": "self", "property_name": "suppress_secondary_effects", "operator": "Not Equal To" } }],
      "actions": [
        { "id": "cure_status", "parameters": { "target": "self", "status_name": "leech seed", "log_text": "🌀 [name] blew away Leech Seed!" } },
        { "id": "cure_status", "parameters": { "target": "self", "status_name": "partially trapped", "log_text": "🌀 [name] was freed!" } },
        { "id": "remove_hazards", "parameters": { "side": "User Side" } }
      ]
    }
  ],
  // PS data/moves.ts mirrorcoat: damageCallback 2x the last special hit from a foe this turn, else it fails
  "mirror-coat": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "fixed_damage_move", "parameters": { "damage_type": "returned_hit", "category": "special", "multiplier": 2 } }] }
  ],
  // PS data/moves.ts metalburst: damageCallback 1.5x the last damage taken this turn, else it fails
  "metal-burst": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "fixed_damage_move", "parameters": { "damage_type": "returned_hit", "category": "any", "multiplier": 1.5 } }] }
  ],
  // PS data/moves.ts comeuppance: the same damageCallback as Metal Burst (lastDamagedBy.damage * 1.5, fails unless hit this turn)
  "comeuppance": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "fixed_damage_move", "parameters": { "damage_type": "returned_hit", "category": "any", "multiplier": 1.5 } }] }
  ],
  // PS data/moves.ts uproar.onTryHit: every active Pokémon that is asleep wakes up (each turn it is used); the lock and
  // the no-sleep field come from its self volatileStatus 'uproar' (StatusMechanics / StatusDurations uproar)
  "uproar": [
    { "event": { "id": "on_try_hit", "parameters": {} }, "conditions": [], "actions": [{ "id": "cure_status", "parameters": { "target": "everyone", "status_name": "sleep", "log_text": "😠 The uproar woke [name] up!" } }] }
  ],
  // PS data/moves.ts stockpile: onTry fails at 3 layers; volatile stockpile (layers, StatusDurations max_layers) whose
  // onStart / onRestart boosts Def and Sp. Def by 1 and onEnd takes back what it gave (StatusDurations layer_boosts,
  // applied by apply_status / cure_status)
  "stockpile": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_status_value", "parameters": { "target": "self", "status_value": "Stockpile", "field": "layers", "operator": "Greater Than or Equal To", "value": 3 } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed! [name] can't stockpile any more." } }] }
  ],
  // PS spitup: basePowerCallback 100 * layers; onTry fails without Stockpile; onAfterMove removeVolatile('stockpile')
  "spit-up": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_status", "parameters": { "target": "self", "operator": "Not Equal To", "status_value": "Stockpile" } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed! [name] has nothing stockpiled." } }] },
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "move_override", "parameters": { "base_power": "100 * [user.status.stockpile.layers]" } }] },
    { "event": { "id": "on_after_move", "parameters": {} }, "conditions": [], "actions": [{ "id": "cure_status", "parameters": { "target": "self", "status_name": "Stockpile", "log_text": "[name]'s stockpiled effect wore off!" } }] }
  ],
  // PS swallow: onTry fails without Stockpile; onHit heals modify(maxhp, [0.25, 0.5, 1][layers - 1]) (PS modify rounds
  // half down: (maxhp * 4096 * share + 2047) / 4096), then removeVolatile('stockpile')
  "swallow": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_status", "parameters": { "target": "self", "operator": "Not Equal To", "status_value": "Stockpile" } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed! [name] has nothing stockpiled." } }] },
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "restore_hp", "parameters": { "target": "self", "heal_type": "Flat HP", "amount": "floor(([user.max_hp] * 1024 * (1 + ([user.status.stockpile.layers] >= 2) + 2 * ([user.status.stockpile.layers] >= 3)) + 2047) / 4096)" } }, { "id": "cure_status", "parameters": { "target": "self", "status_name": "Stockpile", "log_text": "[name]'s stockpiled effect wore off!" } }] }
  ],
  "torment": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "memento": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "self_destruct_move",
          "parameters": {
            "when": "ifHit"
          }
        }
      ]
    }
  ],
  // PS data/moves.ts charge: volatileStatus 'charge' (condition.onBasePower: Electric moves chainModify(2))
  "charge": [
    { "event": { "id": "on_after_move", "parameters": {} }, "conditions": [], "actions": [{ "id": "apply_status", "parameters": { "target": "self", "status_name": "Charged", "chance": 100 } }] },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "special-defense",
            "stages": 1
          }
        }
      ]
    }
  ],
  "taunt": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  // PS data/moves.ts thief.onAfterHit: an empty-handed user takes the target's item (target.takeItem: Sticky Hold blocks)
  "thief": [
    {
      "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } },
      "conditions": [],
      "actions": [{ "id": "pickpocket_steal", "parameters": { "log_text": "🎒 [name] stole the [item] from [target]!" } }]
    }
  ],
  // PS data/moves.ts covet.onAfterHit: as Thief
  "covet": [
    {
      "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } },
      "conditions": [],
      "actions": [{ "id": "pickpocket_steal", "parameters": { "log_text": "🎒 [name] stole the [item] from [target]!" } }]
    }
  ],
  // PS data/moves.ts knockoff.onAfterHit: if (source.hp) target.takeItem() (Sticky Hold blocks); the 1.5x BP (onBasePower) is not modelled
  "knock-off": [
    {
      "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } },
      "conditions": [],
      "actions": [{ "id": "pickpocket_steal", "parameters": { "discard": true } }]
    }
  ],
  // PS data/moves.ts trick.onHit: the user and target trade items (fails on Sticky Hold: onTakeItem)
  "trick": [
    {
      "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } },
      "conditions": [],
      "actions": [{ "id": "pickpocket_steal", "parameters": { "swap": true } }]
    }
  ],
  // PS data/moves.ts roleplay.onHit: source.setAbility(target.ability)
  "role-play": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "set_ability", "parameters": { "target": "self", "from": "Target" } }] }
  ],
  // PS data/moves.ts wish: slotCondition 'Wish', effectState.hp = source.maxhp / 2, heals at the end of the next turn
  // PS data/moves.ts futuresight / doomdesire onTry: addSlotCondition(target, 'futuremove') with the move's data (PS
  // data/conditions.ts futuremove: endingTurn = turn + 1 by the overflowed count, so it lands at the end of turn N+2)
  // PS data/moves.ts orderup.onAfterMoveSecondarySelf: a 'commanded' user gets +1 by its Tatsugiri's form (Droopy Def,
  // Stretchy Spe, otherwise (Curly) Atk)
  "order-up": [
    { "event": { "id": "on_after_move", "parameters": {} }, "conditions": [{ "id": "check_status", "parameters": { "target": "self", "operator": "Specific Status", "status_value": "Commanded" } }, { "id": "check_form", "parameters": { "target": "self", "via_status": "Commanded", "operator": "Equal To", "form_suffix": "droopy" } }], "actions": [{ "id": "modify_stat", "parameters": { "target": "self", "stat": "Defense", "stages": 1 } }] },
    { "event": { "id": "on_after_move", "parameters": {} }, "conditions": [{ "id": "check_status", "parameters": { "target": "self", "operator": "Specific Status", "status_value": "Commanded" } }, { "id": "check_form", "parameters": { "target": "self", "via_status": "Commanded", "operator": "Equal To", "form_suffix": "stretchy" } }], "actions": [{ "id": "modify_stat", "parameters": { "target": "self", "stat": "Speed", "stages": 1 } }] },
    { "event": { "id": "on_after_move", "parameters": {} }, "conditions": [{ "id": "check_status", "parameters": { "target": "self", "operator": "Specific Status", "status_value": "Commanded" } }, { "id": "check_form", "parameters": { "target": "self", "via_status": "Commanded", "operator": "Not Equal To", "form_suffix": "droopy" } }, { "id": "check_form", "parameters": { "target": "self", "via_status": "Commanded", "operator": "Not Equal To", "form_suffix": "stretchy" } }], "actions": [{ "id": "modify_stat", "parameters": { "target": "self", "stat": "Attack", "stages": 1 } }] }
  ],
  "future-sight": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "delay_attack", "parameters": { "turns": 2, "log_text": "🔮 [name] foresaw an attack!" } }] }
  ],
  "doom-desire": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "delay_attack", "parameters": { "turns": 2, "log_text": "🔮 [name] chose Doom Desire as its destiny!" } }] }
  ],
  "wish": [
    {
      "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } },
      "conditions": [],
      "actions": [
        { "id": "set_side_condition", "parameters": { "condition": "Wish", "turns": 2, "value": "[user.max_hp] / 2", "log_text": "🌠 [name] made a wish!" } }
      ]
    }
  ],
  // PS data/moves.ts assist.onHit: a random move of another team member, without flags.noassist
  "assist": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "call_own_move", "parameters": { "from": "Party", "exclude_flags": "noassist" } }] }
  ],
  "ingrain": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  // PS data/moves.ts magiccoat bounces reflectable status moves back: not modelled (it used to lay Stealth Rock)
  "magic-coat": [
    {
      "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } },
      "conditions": [],
      "actions": []
    }
  ],
  "yawn": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "endeavor": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "fixed_damage_move",
          "parameters": {
            "damage_type": "match_hp",
            "value": null
          }
        }
      ]
    }
  ],
  // PS data/moves.ts skillswap.onHit / sim/battle.ts skillSwap: the two trade abilities
  "skill-swap": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "set_ability", "parameters": { "target": "self", "from": "Target", "swap": true } }] }
  ],
  "grudge": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        { "id": "apply_status", "parameters": { "target": "self", "status_name": "Grudge", "chance": 100 } }
      ]
    }
  ],
  "dive": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "charge_move",
          "parameters": {
            "charge_turns": 1,
            "semi_invulnerable": "underwater",
            "stat_boost": null,
            "charge_message": "hid underwater!",
            "bypass_weather": null
          }
        }
      ]
    }
  ],
  "arm-thrust": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 5
          }
        }
      ]
    }
  ],
  "blast-burn": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "recharge_move",
          "parameters": {}
        }
      ]
    }
  ],
  "hydro-cannon": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "recharge_move",
          "parameters": {}
        }
      ]
    }
  ],
  "sand-tomb": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "sheer-cold": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "ohko_move",
          "parameters": {
            "base_accuracy": 30,
            "non_ice_accuracy": 20,
            "target_immunity_type": "ice"
          }
        }
      ]
    }
  ],
  "bullet-seed": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 5
          }
        }
      ]
    }
  ],
  "icicle-spear": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 5
          }
        }
      ]
    }
  ],
  // PS data/moves.ts block onHit: target.addVolatile('trapped', source, move, 'trapper')
  "block": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "apply_status", "parameters": { "target": "target", "status_name": "Trapped" } }] }
  ],
  "frenzy-plant": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "recharge_move",
          "parameters": {}
        }
      ]
    }
  ],
  "bounce": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "apply_status",
          "parameters": {
            "target": "target",
            "status_name": "Paralyzed",
            "chance": 30
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "charge_move",
          "parameters": {
            "charge_turns": 1,
            "semi_invulnerable": "flying",
            "stat_boost": null,
            "charge_message": "sprang up!",
            "bypass_weather": null
          }
        }
      ]
    }
  ],
  "rock-blast": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 5
          }
        }
      ]
    }
  ],
  "gravity": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        { "id": "set_side_condition", "parameters": { "condition": "Gravity", "turns": 5, "side": "Both Sides", "log_text": "🌌 Gravity intensified!" } },
        { "id": "cure_status", "parameters": { "target": "everyone", "status_name": "charging_fly", "log_text": "🌌 [name] fell from the sky due to the gravity!" } },
        { "id": "cure_status", "parameters": { "target": "everyone", "status_name": "charging_bounce", "log_text": "🌌 [name] fell from the sky due to the gravity!" } },
        { "id": "cure_status", "parameters": { "target": "everyone", "status_name": "semi_invulnerable_flying", "log_text": "" } }
      ]
    }
  ],
  // PS data/moves.ts synthesis / moonlight / morningsun onHit: heal modify(maxhp, 0.667) in sun (Desolate Land too),
  // 0.25 in rain / sand / hail / snow, else 0.5 (PS modify: 4096ths, rounded half down)
  "synthesis": [
    {"event": {"id": "on_attack_hit", "parameters": {"move_type": "Any"}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Equal To", "weather_value": "Sunshine"}}], "actions": [{"id": "restore_hp", "parameters": {"target": "self", "heal_type": "Flat HP", "amount": "floor((floor([user.max_hp] * 2732) + 2047) / 4096)"}}]},
    {"event": {"id": "on_attack_hit", "parameters": {"move_type": "Any"}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Equal To", "weather_value": "Rain"}, "group": 0}, {"id": "check_weather", "parameters": {"operator": "Equal To", "weather_value": "Sandstorm"}, "group": 1}, {"id": "check_weather", "parameters": {"operator": "Equal To", "weather_value": "Hail"}, "group": 2}], "actions": [{"id": "restore_hp", "parameters": {"target": "self", "heal_type": "Flat HP", "amount": "floor((floor([user.max_hp] * 1024) + 2047) / 4096)"}}]},
    {"event": {"id": "on_attack_hit", "parameters": {"move_type": "Any"}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Not Equal To", "weather_value": "Sunshine"}}, {"id": "check_weather", "parameters": {"operator": "Not Equal To", "weather_value": "Rain"}}, {"id": "check_weather", "parameters": {"operator": "Not Equal To", "weather_value": "Sandstorm"}}, {"id": "check_weather", "parameters": {"operator": "Not Equal To", "weather_value": "Hail"}}], "actions": [{"id": "restore_hp", "parameters": {"target": "self", "heal_type": "Flat HP", "amount": "floor((floor([user.max_hp] * 2048) + 2047) / 4096)"}}]}
  ],
  "moonlight": [
    {"event": {"id": "on_attack_hit", "parameters": {"move_type": "Any"}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Equal To", "weather_value": "Sunshine"}}], "actions": [{"id": "restore_hp", "parameters": {"target": "self", "heal_type": "Flat HP", "amount": "floor((floor([user.max_hp] * 2732) + 2047) / 4096)"}}]},
    {"event": {"id": "on_attack_hit", "parameters": {"move_type": "Any"}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Equal To", "weather_value": "Rain"}, "group": 0}, {"id": "check_weather", "parameters": {"operator": "Equal To", "weather_value": "Sandstorm"}, "group": 1}, {"id": "check_weather", "parameters": {"operator": "Equal To", "weather_value": "Hail"}, "group": 2}], "actions": [{"id": "restore_hp", "parameters": {"target": "self", "heal_type": "Flat HP", "amount": "floor((floor([user.max_hp] * 1024) + 2047) / 4096)"}}]},
    {"event": {"id": "on_attack_hit", "parameters": {"move_type": "Any"}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Not Equal To", "weather_value": "Sunshine"}}, {"id": "check_weather", "parameters": {"operator": "Not Equal To", "weather_value": "Rain"}}, {"id": "check_weather", "parameters": {"operator": "Not Equal To", "weather_value": "Sandstorm"}}, {"id": "check_weather", "parameters": {"operator": "Not Equal To", "weather_value": "Hail"}}], "actions": [{"id": "restore_hp", "parameters": {"target": "self", "heal_type": "Flat HP", "amount": "floor((floor([user.max_hp] * 2048) + 2047) / 4096)"}}]}
  ],
  "morning-sun": [
    {"event": {"id": "on_attack_hit", "parameters": {"move_type": "Any"}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Equal To", "weather_value": "Sunshine"}}], "actions": [{"id": "restore_hp", "parameters": {"target": "self", "heal_type": "Flat HP", "amount": "floor((floor([user.max_hp] * 2732) + 2047) / 4096)"}}]},
    {"event": {"id": "on_attack_hit", "parameters": {"move_type": "Any"}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Equal To", "weather_value": "Rain"}, "group": 0}, {"id": "check_weather", "parameters": {"operator": "Equal To", "weather_value": "Sandstorm"}, "group": 1}, {"id": "check_weather", "parameters": {"operator": "Equal To", "weather_value": "Hail"}, "group": 2}], "actions": [{"id": "restore_hp", "parameters": {"target": "self", "heal_type": "Flat HP", "amount": "floor((floor([user.max_hp] * 1024) + 2047) / 4096)"}}]},
    {"event": {"id": "on_attack_hit", "parameters": {"move_type": "Any"}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Not Equal To", "weather_value": "Sunshine"}}, {"id": "check_weather", "parameters": {"operator": "Not Equal To", "weather_value": "Rain"}}, {"id": "check_weather", "parameters": {"operator": "Not Equal To", "weather_value": "Sandstorm"}}, {"id": "check_weather", "parameters": {"operator": "Not Equal To", "weather_value": "Hail"}}], "actions": [{"id": "restore_hp", "parameters": {"target": "self", "heal_type": "Flat HP", "amount": "floor((floor([user.max_hp] * 2048) + 2047) / 4096)"}}]}
  ],
  // PS data/moves.ts shoreup onHit: modify(maxhp, 0.667) in sand, else 0.5
  "shore-up": [
    {"event": {"id": "on_attack_hit", "parameters": {"move_type": "Any"}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Equal To", "weather_value": "Sandstorm"}}], "actions": [{"id": "restore_hp", "parameters": {"target": "self", "heal_type": "Flat HP", "amount": "floor((floor([user.max_hp] * 2732) + 2047) / 4096)"}}]},
    {"event": {"id": "on_attack_hit", "parameters": {"move_type": "Any"}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Not Equal To", "weather_value": "Sandstorm"}}], "actions": [{"id": "restore_hp", "parameters": {"target": "self", "heal_type": "Flat HP", "amount": "floor((floor([user.max_hp] * 2048) + 2047) / 4096)"}}]}
  ],
  // PS data/moves.ts floralhealing onHit: the target heals modify(baseMaxhp, 0.667) on Grassy Terrain, else ceil(baseMaxhp / 2)
  "floral-healing": [
    {"event": {"id": "on_attack_hit", "parameters": {"move_type": "Any"}}, "conditions": [{"id": "check_terrain", "parameters": {"operator": "Equal To", "value": "Grassy"}}], "actions": [{"id": "restore_hp", "parameters": {"target": "target", "heal_type": "Flat HP", "amount": "floor((floor([target.max_hp] * 2732) + 2047) / 4096)"}}]},
    {"event": {"id": "on_attack_hit", "parameters": {"move_type": "Any"}}, "conditions": [{"id": "check_terrain", "parameters": {"operator": "Not Equal To", "value": "Grassy"}}], "actions": [{"id": "restore_hp", "parameters": {"target": "target", "heal_type": "Flat HP", "amount": "ceil([target.max_hp] / 2)"}}]}
  ],
  // PS data/moves.ts junglehealing onHit (target allies): each heals modify(maxhp, 0.25) and is cured of its status
  "jungle-healing": [
    {"event": {"id": "on_after_move", "parameters": {}}, "conditions": [], "actions": [{"id": "restore_hp", "parameters": {"target": "all_allies", "heal_type": "Flat HP", "amount": "floor((floor([target.max_hp] * 1024) + 2047) / 4096)"}}, {"id": "cure_status", "parameters": {"target": "all_allies", "status_name": "major"}}]}
  ],
  "healing-wish": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "self_destruct_move",
          "parameters": {
            "when": "ifHit"
          }
        },
        { "id": "set_side_condition", "parameters": { "condition": "Healing Wish", "log_text": "💖 [name] made a wish for the next Pokémon!" } }
      ]
    }
  ],
  "natural-gift": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  // PS data/moves.ts acupressure.onHit: +2 to a random boost below +6 (accuracy / evasion included; this.sample -> the
  // table picks), fails if none; target adjacentAllyOrSelf
  "acupressure": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [],
      "actions": [{ "id": "boost_random_stat", "parameters": { "target": "target", "stages": 2, "include_accuracy_evasion": true } }] }
  ],
  "u-turn": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "pivot_move",
          "parameters": {
            "pivot_type": "standard"
          }
        }
      ]
    }
  ],
  // PS data/moves.ts assurance.basePowerCallback: `if (target.hurtThisTurn) return move.basePower * 2` (ours: hit by a move this turn)
  "assurance": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_combatant_field", "parameters": { "target": "target", "field": "hit_this_turn", "operator": "Not Null" } }], "actions": [{ "id": "move_override", "parameters": { "base_power": "[move.base_power] * 2" } }] }
  ],
  "embargo": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  // PS data/moves.ts fling.onPrepareHit: fails without an item; basePower = item.fling.basePower; the item's fling status / volatileStatus, or the target eats the Berry; the item is lost
  "fling": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_held_item", "parameters": { "target": "self", "operator": "No Item" } }],
      "actions": [{ "id": "move_fails", "parameters": {} }] },
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "move_override", "parameters": { "base_power": "[user.fling_power]" } }] },
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "fling_item", "parameters": {} }] }
  ],
  "heal-block": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "power-trick": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "swap_stats_move",
          "parameters": {
            "swap_type": "attack_defense"
          }
        }
      ]
    }
  ],
  "gastro-acid": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "me-first": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  // PS data/moves.ts copycat.onHit: this.lastMove, failing on flags.failcopycat
  "copycat": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "call_own_move", "parameters": { "from": "Last Used", "exclude_flags": "failcopycat" } }] }
  ],
  "power-swap": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "swap_stats_move",
          "parameters": {
            "swap_type": "attack_special_attack_stages"
          }
        }
      ]
    }
  ],
  "guard-swap": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "swap_stats_move",
          "parameters": {
            "swap_type": "defense_special_defense_stages"
          }
        }
      ]
    }
  ],
  // PS data/moves.ts worryseed: onTryImmunity fails on Truant / Insomnia, onHit setAbility('insomnia') and a sleeping target wakes
  "worry-seed": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [{ "id": "check_ability", "parameters": { "target": "target", "operator": "Not Equal To", "value": "truant" } }], "actions": [
      { "id": "set_ability", "parameters": { "target": "target", "from": "Ability", "ability": "insomnia" } },
      { "id": "cure_status", "parameters": { "target": "target", "status_name": "sleep" } }
    ] }
  ],
  // PS data/moves.ts toxicspikes: target foeSide; onSideRestart fails at 2 layers
  "toxic-spikes": [
    {
      "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } },
      "conditions": [],
      "actions": [
        { "id": "scatter_hazard_move", "parameters": { "hazard": "Toxic Spikes", "max_layers": 2 } }
      ]
    }
  ],
  "heart-swap": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "swap_stats_move",
          "parameters": {
            "swap_type": "all_stages"
          }
        }
      ]
    }
  ],
  "aqua-ring": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  // PS data/moves.ts magnetrise: volatileStatus, onTry fails under Smack Down / Ingrain / Gravity (and Iron Ball): forced grounding
  "magnet-rise": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [{ "id": "check_dynamic_property", "parameters": { "target": "self", "property_name": "is_grounded", "operator": "Not Equal To" } }],
      "actions": [{ "id": "apply_status", "parameters": { "target": "self", "status_name": "Magnet Rise" } }] }
  ],
  // PS data/moves.ts switcheroo.onHit: the user and target trade items (fails on Sticky Hold: onTakeItem)
  "switcheroo": [
    {
      "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } },
      "conditions": [],
      "actions": [{ "id": "pickpocket_steal", "parameters": { "swap": true } }]
    }
  ],
  "giga-impact": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "recharge_move",
          "parameters": {}
        }
      ]
    }
  ],
  // PS data/moves.ts defog.onHit: target evasion -1; hazards off both sides (screens on the target's side); clearTerrain
  // PS data/moves.ts brickbreak / psychicfangs / ragingbull onTryHit: the target side's Reflect, Light Screen and
  // Aurora Veil break before the hit lands
  "brick-break": screenBreak,
  "psychic-fangs": screenBreak,
  // PS data/moves.ts ragingbull.onModifyType: Tauros-Paldea-Combat Fighting, -Blaze Fire, -Aqua Water
  "raging-bull": [...screenBreak,
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_species", "parameters": {"target": "self", "species_id": "tauros-paldea-combat", "include_forms": true}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "fighting"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_species", "parameters": {"target": "self", "species_id": "tauros-paldea-blaze", "include_forms": true}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "fire"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_species", "parameters": {"target": "self", "species_id": "tauros-paldea-aqua", "include_forms": true}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "water"}}]}
  ],
  "defog": [
    {
      "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } },
      "conditions": [],
      "actions": [
        { "id": "modify_stat", "parameters": { "target": "target", "stat": "Evasion", "stages": -1 } },
        { "id": "remove_hazards", "parameters": { "side": "Both Sides" } },
        // PS defog onHit: removeTarget = ['reflect', 'lightscreen', 'auroraveil', 'safeguard', 'mist', ...hazards]
        { "id": "remove_side_conditions", "parameters": { "side": "Target Side", "conditions": "Reflect, Light Screen, Aurora Veil, Safeguard, Mist", "log_text": "🌫️ [name] blew away the [condition]!" } },
        { "id": "set_terrain", "parameters": { "terrain_name": "None" } }
      ]
    }
  ],
  "discharge": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "apply_status",
          "parameters": {
            "target": "target",
            "status_name": "Paralyzed",
            "chance": 30
          }
        }
      ]
    }
  ],
  "rock-wrecker": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "recharge_move",
          "parameters": {}
        }
      ]
    }
  ],
  // PS data/moves.ts stealthrock: sideCondition stealthrock, target foeSide
  "stealth-rock": [
    {
      "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } },
      "conditions": [],
      "actions": [
        { "id": "scatter_hazard_move", "parameters": { "hazard": "Stealth Rock" } }
      ]
    }
  ],
  "charge-beam": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "double-hit": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 2
          }
        }
      ]
    }
  ],
  "roar-of-time": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "recharge_move",
          "parameters": {}
        }
      ]
    }
  ],
  "lunar-dance": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "self_destruct_move",
          "parameters": {
            "when": "ifHit"
          }
        },
        { "id": "set_side_condition", "parameters": { "condition": "Lunar Dance", "log_text": "💖 [name] made a wish for the next Pokémon!" } }
      ]
    }
  ],
  "magma-storm": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "wide-guard": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "telekinesis": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  // PS data/moves.ts soak.onHit: target.setType('Water'); fails if it already is, and on Arceus / Silvally (sim/pokemon.ts setType)
  "soak": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [
      { "id": "check_species", "parameters": { "target": "target", "operator": "Not Equal To", "species_id": "arceus", "include_forms": true } },
      { "id": "check_species", "parameters": { "target": "target", "operator": "Not Equal To", "species_id": "silvally", "include_forms": true } }
    ], "actions": [{ "id": "set_type", "parameters": { "target": "target", "mode": "Replace", "types": "water" } }] }
  ],
  "flame-charge": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  // PS data/moves.ts simplebeam.onHit: target.setAbility('simple') (fails if it has it or can't lose its own)
  "simple-beam": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "set_ability", "parameters": { "target": "target", "from": "Ability", "ability": "simple" } }] }
  ],
  // PS data/moves.ts entrainment.onHit: target.setAbility(source.ability) (not onto Truant, the same ability or a cantsuppress one)
  "entrainment": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [{ "id": "check_ability", "parameters": { "target": "target", "operator": "Not Equal To", "value": "truant" } }], "actions": [{ "id": "set_ability", "parameters": { "target": "target", "from": "User" } }] }
  ],
  "quick-guard": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  // PS data/moves.ts allyswitch: priority +2; onPrepareHit addVolatile('allyswitch') (condition duration 2, counter 3,
  // onRestart randomChance(1, counter), x3 up to 729); onHit swapPosition with the ally at the far end of the side
  "ally-switch": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "stall_counter", "parameters": { "counter_status": "Ally Switch" } }] },
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "swap_with_ally", "parameters": {} }] }
  ],
  "sky-drop": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "circle-throw": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "phaze_move",
          "parameters": {}
        }
      ]
    }
  ],
  // PS data/moves.ts reflecttype.onHit: the user takes the target's types (not on Arceus / Silvally; fails if it has none)
  "reflect-type": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [
      { "id": "check_species", "parameters": { "target": "self", "operator": "Not Equal To", "species_id": "arceus", "include_forms": true } },
      { "id": "check_species", "parameters": { "target": "self", "operator": "Not Equal To", "species_id": "silvally", "include_forms": true } }
    ], "actions": [{ "id": "set_type", "parameters": { "target": "self", "mode": "Copy Target" } }] }
  ],
  "final-gambit": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "self_destruct_move",
          "parameters": {
            "when": "ifHit"
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "fixed_damage_move",
          "parameters": {
            "damage_type": "user_hp",
            "value": null
          }
        }
      ]
    }
  ],
  "volt-switch": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "pivot_move",
          "parameters": {
            "pivot_type": "standard"
          }
        }
      ]
    }
  ],
  "dragon-tail": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "phaze_move",
          "parameters": {}
        }
      ]
    }
  ],
  "dual-chop": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 2
          }
        }
      ]
    }
  ],
  "tail-slap": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 5
          }
        }
      ]
    }
  ],
  "gear-grind": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 2
          }
        }
      ]
    }
  ],
  "freeze-shock": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "apply_status",
          "parameters": {
            "target": "target",
            "status_name": "Paralyzed",
            "chance": 30
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "charge_move",
          "parameters": {
            "charge_turns": 1,
            "semi_invulnerable": null,
            "stat_boost": null,
            "charge_message": "became cloaked in freezing light!",
            "bypass_weather": null
          }
        }
      ]
    }
  ],
  "ice-burn": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "apply_status",
          "parameters": {
            "target": "target",
            "status_name": "Burned",
            "chance": 30
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "charge_move",
          "parameters": {
            "charge_turns": 1,
            "semi_invulnerable": null,
            "stat_boost": null,
            "charge_message": "became cloaked in freezing air!",
            "bypass_weather": null
          }
        }
      ]
    }
  ],
  // PS data/moves.ts matblock: onTry first turn only; sideCondition 'matblock' (ShowdownMoveRules) blocks damaging moves this turn
  "mat-block": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_combatant_field", "parameters": { "target": "self", "field": "move_actions", "operator": "Greater Than", "value": 1 } }],
      "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ [name]'s move only works on its first turn out!" } }] }
  ],
  // PS data/moves.ts belch: onDisableMove / onTry `return source.ateBerry` (a Berry eaten this battle)
  "belch": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_combatant_field", "parameters": { "target": "self", "field": "ate_berry", "operator": "False" } }],
      "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ [name] hasn't eaten a Berry, so Belch failed!" } }] }
  ],
  "sticky-web": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "scatter_hazard_move",
          "parameters": {
            "hazard": "Sticky Web"
          }
        }
      ]
    }
  ],
  "noble-roar": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "parabolic-charge": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "parting-shot": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "pivot_move",
          "parameters": {
            "pivot_type": "standard"
          }
        }
      ]
    }
  ],
  "crafty-shield": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "fairy-lock": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        { "id": "set_side_condition", "parameters": { "condition": "Fairy Lock", "turns": 2, "side": "Both Sides", "log_text": "🧚 No one will be able to run away during the next turn!" } }
      ]
    }
  ],
  "water-shuriken": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 5
          }
        }
      ]
    },
    {
      "event": { "id": "passive", "parameters": {} },
      // PS watershuriken.basePowerCallback / battlebond.onModifyMove: Greninja-Ash with Battle Bond, not transformed
      "conditions": [{ "id": "check_species", "parameters": { "target": "self", "species_id": "greninja-ash" } },
        { "id": "check_ability", "parameters": { "target": "self", "operator": "Equal To", "value": "battle-bond" } },
        { "id": "check_combatant_field", "parameters": { "target": "self", "field": "transformed", "operator": "False" } }],
      "actions": [{ "id": "move_override", "parameters": { "base_power": 20, "hits": 3 } }]
    }
  ],
  "powder": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  // PS data/moves.ts geomancy: its boosts (+2 SpA / SpD / Spe, psMoves.json) land on the attack turn, not the charge turn
  "geomancy": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "charge_move",
          "parameters": {
            "charge_turns": 1,
            "semi_invulnerable": null,
            "stat_boost": null,
            "charge_message": "is absorbing power!",
            "bypass_weather": null
          }
        }
      ]
    }
  ],
  "infestation": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  // PS data/moves.ts thousandwaves onHit: if the source is active, target.addVolatile('trapped')
  "thousand-waves": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "apply_status", "parameters": { "target": "target", "status_name": "Trapped" } }] }
  ],
  // PS data/moves.ts spiritshackle secondary (100%): onHit, if the source is active, target.addVolatile('trapped')
  "spirit-shackle": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "apply_status", "parameters": { "target": "target", "status_name": "Trapped", "is_secondary": true, "secondary_index": 0 } }] }
  ],
  // PS data/moves.ts solarbeam / solarblade onBasePower: chainModify(0.5) in raindance, primordialsea, sandstorm, hail, snowscape (pokemon.effectiveWeather)
  "solar-blade": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_weather", "parameters": { "target": "self", "operator": "Equal To", "weather_value": "Snow" } }], "actions": [{ "id": "multiply_base_power", "parameters": { "multiplier": 0.5 } }] },
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_weather", "parameters": { "target": "self", "operator": "Equal To", "weather_value": "Hail" } }], "actions": [{ "id": "multiply_base_power", "parameters": { "multiplier": 0.5 } }] },
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_weather", "parameters": { "target": "self", "operator": "Equal To", "weather_value": "Sandstorm" } }], "actions": [{ "id": "multiply_base_power", "parameters": { "multiplier": 0.5 } }] },
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_weather", "parameters": { "target": "self", "operator": "Equal To", "weather_value": "Rain" } }], "actions": [{ "id": "multiply_base_power", "parameters": { "multiplier": 0.5 } }] },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "charge_move",
          "parameters": {
            "charge_turns": 1,
            "semi_invulnerable": null,
            "stat_boost": null,
            "charge_message": "is absorbing light!",
            "bypass_weather": "sun"
          }
        }
      ]
    }
  ],
  // PS data/moves.ts anchorshot secondary (100%): onHit, if the source is active, target.addVolatile('trapped')
  "anchor-shot": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "apply_status", "parameters": { "target": "target", "status_name": "Trapped", "is_secondary": true, "secondary_index": 0 } }] }
  ],
  "speed-swap": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "swap_stats_move",
          "parameters": {
            "swap_type": "speed"
          }
        }
      ]
    }
  ],
  // PS data/moves.ts coreenforcer.onHit: a target that has already moved this turn loses its ability (addVolatile('gastroacid'))
  "core-enforcer": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [{ "id": "check_combatant_field", "parameters": { "target": "target", "field": "has_acted", "operator": "True" } }],
      "actions": [{ "id": "apply_status", "parameters": { "target": "target", "status_name": "gastro-acid" } }] }
  ],
  // PS data/moves.ts instruct.onHit: the target repeats its last move now
  "instruct": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "instruct_target", "parameters": {} }] }
  ],
  "aurora-veil": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  // PS data/moves.ts echoedvoice: basePowerCallback basePower * pseudoWeather.echoedvoice.multiplier; onTryMove addPseudoWeather (x1, +1 each turn in a row, max 5)
  "echoed-voice": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "field_counter", "parameters": {"name": "echoed_voice", "max": 5}}]},
    { "event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * max(1, [field.echoed_voice])"}}]}
  ],
  // PS data/moves.ts fusionbolt / fusionflare onBasePower: chainModify(2) if lastSuccessfulMoveThisTurn is the other one
  "fusion-bolt": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_turn_move", "parameters": {"move": "Fusion Flare", "which": "Last Successful", "operator": "Equal To"}}], "actions": [{"id": "multiply_base_power", "parameters": {"multiplier": 2}}]}
  ],
  "fusion-flare": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_turn_move", "parameters": {"move": "Fusion Bolt", "which": "Last Successful", "operator": "Equal To"}}], "actions": [{"id": "multiply_base_power", "parameters": {"multiplier": 2}}]}
  ],
  // PS data/moves.ts round: onTry queue.prioritizeAction (the next Round moves up); basePowerCallback x2 for the Round it called (sourceEffect 'round')
  "round": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "call_forward", "parameters": {"move": "Round"}}]},
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_turn_move", "parameters": {"move": "Round", "which": "Any Earlier", "operator": "Equal To"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2"}}]}
  ],
  // PS data/moves.ts firepledge / waterpledge / grasspledge: onPrepareHit waits for an ally's other Pledge; that one (sourceEffect) is 150 BP (basePowerCallback), forceSTAB, and by pair (onModifyMove): Fire+Grass = Fire, sea of fire on the foes' side; Fire+Water = Water, rainbow on the user's side; Grass+Water = Grass, swamp on the foes' side
  "fire-pledge": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "combo_move", "parameters": {"partners": "Grass Pledge, Water Pledge"}}]},
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_combatant_field", "parameters": {"target": "self", "field": "combo_source", "operator": "Equal To", "value": "grasspledge"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "150"}}, {"id": "force_stab", "parameters": {}}, {"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "fire"}}]},
    { "event": {"id": "on_after_move", "parameters": {}}, "conditions": [{"id": "check_combatant_field", "parameters": {"target": "self", "field": "combo_source", "operator": "Equal To", "value": "grasspledge"}}], "actions": [{"id": "set_side_condition", "parameters": {"condition": "Fire Pledge", "turns": 4, "side": "Target Side"}}]},
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_combatant_field", "parameters": {"target": "self", "field": "combo_source", "operator": "Equal To", "value": "waterpledge"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "150"}}, {"id": "force_stab", "parameters": {}}, {"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "water"}}]},
    { "event": {"id": "on_after_move", "parameters": {}}, "conditions": [{"id": "check_combatant_field", "parameters": {"target": "self", "field": "combo_source", "operator": "Equal To", "value": "waterpledge"}}], "actions": [{"id": "set_side_condition", "parameters": {"condition": "Water Pledge", "turns": 4, "side": "User Side"}}]}
  ],
  "water-pledge": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "combo_move", "parameters": {"partners": "Fire Pledge, Grass Pledge"}}]},
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_combatant_field", "parameters": {"target": "self", "field": "combo_source", "operator": "Equal To", "value": "grasspledge"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "150"}}, {"id": "force_stab", "parameters": {}}, {"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "grass"}}]},
    { "event": {"id": "on_after_move", "parameters": {}}, "conditions": [{"id": "check_combatant_field", "parameters": {"target": "self", "field": "combo_source", "operator": "Equal To", "value": "grasspledge"}}], "actions": [{"id": "set_side_condition", "parameters": {"condition": "Grass Pledge", "turns": 4, "side": "Target Side"}}]},
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_combatant_field", "parameters": {"target": "self", "field": "combo_source", "operator": "Equal To", "value": "firepledge"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "150"}}, {"id": "force_stab", "parameters": {}}, {"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "water"}}]},
    { "event": {"id": "on_after_move", "parameters": {}}, "conditions": [{"id": "check_combatant_field", "parameters": {"target": "self", "field": "combo_source", "operator": "Equal To", "value": "firepledge"}}], "actions": [{"id": "set_side_condition", "parameters": {"condition": "Water Pledge", "turns": 4, "side": "User Side"}}]}
  ],
  "grass-pledge": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "combo_move", "parameters": {"partners": "Water Pledge, Fire Pledge"}}]},
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_combatant_field", "parameters": {"target": "self", "field": "combo_source", "operator": "Equal To", "value": "waterpledge"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "150"}}, {"id": "force_stab", "parameters": {}}, {"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "grass"}}]},
    { "event": {"id": "on_after_move", "parameters": {}}, "conditions": [{"id": "check_combatant_field", "parameters": {"target": "self", "field": "combo_source", "operator": "Equal To", "value": "waterpledge"}}], "actions": [{"id": "set_side_condition", "parameters": {"condition": "Grass Pledge", "turns": 4, "side": "Target Side"}}]},
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_combatant_field", "parameters": {"target": "self", "field": "combo_source", "operator": "Equal To", "value": "firepledge"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "150"}}, {"id": "force_stab", "parameters": {}}, {"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "fire"}}]},
    { "event": {"id": "on_after_move", "parameters": {}}, "conditions": [{"id": "check_combatant_field", "parameters": {"target": "self", "field": "combo_source", "operator": "Equal To", "value": "firepledge"}}], "actions": [{"id": "set_side_condition", "parameters": {"condition": "Fire Pledge", "turns": 4, "side": "Target Side"}}]}
  ],
  // PS data/moves.ts outrage / thrash / petaldance / ragingfury: self volatileStatus 'lockedmove' (data/conditions.ts: 2-3 turns, then confusion)
  "outrage": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "lock_move", "parameters": {"min_turns": 2, "max_turns": 3, "confuse_after": true}}]}
  ],
  "thrash": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "lock_move", "parameters": {"min_turns": 2, "max_turns": 3, "confuse_after": true}}]}
  ],
  "petal-dance": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "lock_move", "parameters": {"min_turns": 2, "max_turns": 3, "confuse_after": true}}]}
  ],
  "raging-fury": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "lock_move", "parameters": {"min_turns": 2, "max_turns": 3, "confuse_after": true}}]}
  ],
  // PS data/moves.ts rollout / iceball: locked for up to 5 hits (condition onLockMove; a miss ends it); basePowerCallback basePower * 2 ** hitCount, x2 after Defense Curl
  "rollout": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "lock_move", "parameters": {"min_turns": 5, "max_turns": 5}}]},
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_status", "parameters": {"target": "self", "operator": "Specific Status", "status_value": "Defense Curl"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2 ** [user.lock_hits] * 2"}}]},
    { "event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2 ** [user.lock_hits]"}}]}
  ],
  "ice-ball": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "lock_move", "parameters": {"min_turns": 5, "max_turns": 5}}]},
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_status", "parameters": {"target": "self", "operator": "Specific Status", "status_value": "Defense Curl"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2 ** [user.lock_hits] * 2"}}]},
    { "event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2 ** [user.lock_hits]"}}]}
  ],
  // PS data/moves.ts beatup: onModifyMove multihit = the user + allies not fainted and without a status; basePowerCallback 5 + floor(species base Atk / 10) per striker
  "beat-up": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "move_override", "parameters": {"hits": "[user.party_strikers]", "base_power": "5 + floor([user.striker_attack] / 10)"}}]}
  ],
  // PS data/moves.ts followme / ragepowder onTry: activePerHalf > 1 (fails in a single battle); the volatile redirects (StatusMechanics)
  "follow-me": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_active_count", "parameters": {"target": "self", "operator": "Equal To", "value": 1}}], "actions": [{"id": "move_fails", "parameters": {}}]}
  ],
  "rage-powder": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_active_count", "parameters": {"target": "self", "operator": "Equal To", "value": 1}}], "actions": [{"id": "move_fails", "parameters": {}}]}
  ],
  // PS data/moves.ts snipeshot: tracksTarget (Follow Me, Rage Powder, Lightning Rod and Storm Drain don't redirect it)
  "snipe-shot": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "track_target", "parameters": {}}]}
  ],
  // PS data/moves.ts destinybond.onPrepareHit: return !pokemon.removeVolatile('destinybond') (fails if still up from last turn)
  "destiny-bond": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_combatant_field", "parameters": {"target": "self", "field": "destiny_bond_was_up", "operator": "True"}}], "actions": [{"id": "move_fails", "parameters": {}}]}
  ],
  // PS data/moves.ts doubleshock / burnup: onTryMove fails unless the user has the type; self.onHit turns that type into '???' (StatusDurations)
  "double-shock": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_type", "parameters": {"target": "self", "operator": "Not Equal To", "type_value": "electric"}}], "actions": [{"id": "move_fails", "parameters": {}}]},
    { "event": {"id": "on_after_move", "parameters": {}}, "conditions": [], "actions": [{"id": "apply_status", "parameters": {"target": "self", "status_name": "Double Shock"}}]}
  ],
  "burn-up": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_type", "parameters": {"target": "self", "operator": "Not Equal To", "type_value": "fire"}}], "actions": [{"id": "move_fails", "parameters": {}}]},
    { "event": {"id": "on_after_move", "parameters": {}}, "conditions": [], "actions": [{"id": "apply_status", "parameters": {"target": "self", "status_name": "Burn Up"}}]}
  ],
  // PS data/moves.ts lastrespects.basePowerCallback: 50 + 50 * pokemon.side.totalFainted
  "last-respects": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "move_override", "parameters": { "base_power": "50 + 50 * [user.side_fainted]" } }] }
  ],
  // PS data/moves.ts lashout.onBasePower: chainModify(2) if pokemon.statsLoweredThisTurn
  "lash-out": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_combatant_field", "parameters": { "target": "self", "field": "stats_lowered_this_turn", "operator": "True" } }], "actions": [{ "id": "multiply_base_power", "parameters": { "multiplier": 2 } }] }
  ],
  // PS data/moves.ts retaliate.onBasePower: chainModify(2) if pokemon.side.faintedLastTurn
  "retaliate": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_combatant_field", "parameters": { "target": "self", "field": "ally_fainted_last_turn", "operator": "True" } }], "actions": [{ "id": "multiply_base_power", "parameters": { "multiplier": 2 } }] }
  ],
  // PS data/moves.ts autotomize.onHit: weighthg = max(1, weighthg - 1000) (100 kg lighter until it switches out); +2 Speed is generic
  "autotomize": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "modify_weight", "parameters": { "target": "self", "amount": -100 } }] }
  ],
  // PS data/moves.ts stompingtantrum.basePowerCallback: `if (pokemon.moveLastTurnResult === false) return move.basePower * 2`
  "stomping-tantrum": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_combatant_field", "parameters": { "target": "self", "field": "previous_move_failed", "operator": "True" } }], "actions": [{ "id": "move_override", "parameters": { "base_power": "[move.base_power] * 2" } }] }
  ],
  "prismatic-laser": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "recharge_move",
          "parameters": {}
        }
      ]
    }
  ],
  "natures-madness": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "fixed_damage_move",
          "parameters": {
            "damage_type": "half_target_hp",
            "value": null
          }
        }
      ]
    }
  ],
  "mind-blown": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "recoil_half_hp_move",
          "parameters": {}
        }
      ]
    }
  ],
  "sappy-seed": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "double-iron-bash": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 2
          }
        }
      ]
    }
  ],
  "max-guard": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  // PS data/moves.ts jawlock onHit: source and target both get trapped, each by the other
  "jaw-lock": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "apply_status", "parameters": { "target": "target", "status_name": "Trapped" } }, { "id": "apply_status", "parameters": { "target": "self", "status_name": "Trapped", "source_is_target": true } }] }
  ],
  // PS data/moves.ts stuffcheeks: onTry fails without a held Berry (onDisableMove greys it out); onHit +2 Def, then
  // eatItem(true) (the Berry works whatever the HP)
  "stuff-cheeks": [
    { "event": { "id": "passive", "parameters": { "disable_move": true } }, "conditions": [{ "id": "check_held_item", "parameters": { "target": "self", "operator": "No Berry" } }],
      "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ [name] has no Berry to stuff its cheeks with!" } }] },
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [
      { "id": "modify_stat", "parameters": { "target": "self", "stat": "Defense", "stages": 2 } }, { "id": "eat_berry", "parameters": { "target": "self" } }] }
  ],
  // PS data/moves.ts noretreat: volatile noretreat traps the user (onTrapPokemon) for as long as it stays in
  "no-retreat": [
    { "event": { "id": "on_after_move", "parameters": {} }, "conditions": [], "actions": [{ "id": "apply_status", "parameters": { "target": "self", "status_name": "Trapped" } }] }
  ],
  "tar-shot": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "modify_stat",
          "parameters": {
            "target": "target",
            "stat": "speed",
            "stages": -1
          }
        }
      ]
    }
  ],
  // PS data/moves.ts magicpowder.onHit: target.setType('Psychic'); fails if it already is, and on Arceus / Silvally (sim/pokemon.ts setType)
  "magic-powder": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [
      { "id": "check_species", "parameters": { "target": "target", "operator": "Not Equal To", "species_id": "arceus", "include_forms": true } },
      { "id": "check_species", "parameters": { "target": "target", "operator": "Not Equal To", "species_id": "silvally", "include_forms": true } }
    ], "actions": [{ "id": "set_type", "parameters": { "target": "target", "mode": "Replace", "types": "psychic" } }] }
  ],
  "dragon-darts": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 2
          }
        }
      ]
    }
  ],
  // PS data/moves.ts freezedry.onEffectiveness: `if (type === 'Water') return 1` (super effective on Water)
  "freeze-dry": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "modify_type_effectiveness", "parameters": { "defender_type": "water", "multiplier": 2 } }] }
  ],
  // PS data/moves.ts flyingpress.onEffectiveness: typeMod + getEffectiveness('Flying', type)
  "flying-press": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "modify_type_effectiveness", "parameters": { "also_type": "flying" } }] }
  ],
  // PS data/moves.ts forestscurse.onHit: target.addType('Grass'); fails on a Grass type
  "forests-curse": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "set_type", "parameters": { "target": "target", "mode": "Add", "types": "grass" } }] }
  ],
  // PS data/moves.ts conversion.onHit: the user becomes the type of its first move (fails if it has that type)
  "conversion": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "set_type", "parameters": { "target": "self", "mode": "First Move" } }] }
  ],
  // PS data/moves.ts conversion2.onHit: the user becomes a type resisting the target's last move (this.sample)
  "conversion-2": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "set_type", "parameters": { "target": "self", "mode": "Resist Target Last Move" } }] }
  ],
  // PS data/moves.ts doodle.onHit: the user and its allies get the target's ability (not if it has it already or can't
  // lose its own: cantsuppress; a failroleplay ability fails: the ability_swap move group)
  "doodle": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "set_ability", "parameters": { "target": "all_allies", "from": "Target" } }] }
  ],
  // PS data/moves.ts pollenpuff: on an ally onTryHit basePower = 0, onHit heal(floor(target.baseMaxhp * 0.5)) (Heal
  // Block on the user: onTryMove fails)
  "pollen-puff": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_target_is_ally", "parameters": { "operator": "Equal To" } }, { "id": "check_status", "parameters": { "target": "self", "operator": "Specific Status", "status_value": "Heal Block" } }], "actions": [{ "id": "move_fails", "parameters": {} }] },
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_target_is_ally", "parameters": { "operator": "Equal To" } }], "actions": [{ "id": "move_override", "parameters": { "base_power": "0" } }] },
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [{ "id": "check_target_is_ally", "parameters": { "operator": "Equal To" } }], "actions": [{ "id": "restore_hp", "parameters": { "target": "target", "heal_type": "Flat HP", "amount": "floor([target.max_hp] * 0.5)" } }] }
  ],
  // PS data/moves.ts strengthsap.onHit: fails at -6 Atk; the user heals the target's Attack (getStat('atk', false, true):
  // stages in, no modifiers), read before the -1 Atk drop
  "strength-sap": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_stat_stage", "parameters": { "target": "target", "stat": "Attack", "operator": "Less Than or Equal To", "stage": -6 } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed!" } }] },
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "restore_hp", "parameters": { "target": "self", "heal_type": "Flat HP", "amount": "[move_target.attack]", "drain_heal": true } }] },
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "modify_stat", "parameters": { "target": "target", "stat": "Attack", "stages": -1 } }] }
  ],
  // PS data/moves.ts lunarblessing.onHit (target allies): heal modify(maxhp, 0.25) and cureStatus, like Jungle Healing
  "lunar-blessing": [
    {"event": {"id": "on_after_move", "parameters": {}}, "conditions": [], "actions": [{"id": "restore_hp", "parameters": {"target": "all_allies", "heal_type": "Flat HP", "amount": "floor((floor([target.max_hp] * 1024) + 2047) / 4096)"}}, {"id": "cure_status", "parameters": {"target": "all_allies", "status_name": "major"}}]}
  ],
  // PS data/moves.ts healbell.onHit (allyTeam): every Pokémon in the party is cured, benched ones included; an ally
  // with Soundproof or Good as Gold keeps its status
  "heal-bell": [
    { "event": { "id": "on_after_move", "parameters": {} }, "conditions": [], "actions": [{ "id": "cure_status", "parameters": { "target": "ally_party", "status_name": "major", "except_abilities": "soundproof,good-as-gold", "log_text": "🔔 [name] was cured of its status!" } }] }
  ],
  // PS data/moves.ts guardsplit / powersplit.onHit: both get the average of their stored Def / SpD (Atk / SpA)
  "guard-split": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "average_stats", "parameters": { "target": "target", "stats": "defense,special-defense" } }] }
  ],
  "power-split": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "average_stats", "parameters": { "target": "target", "stats": "attack,special-attack" } }] }
  ],
  // PS data/moves.ts magneticflux.onHitSide: +1 Def / SpD for each Pokémon on the user's side with Plus or Minus; fails
  // if there is none
  "magnetic-flux": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_ability", "parameters": { "target": "all_allies", "operator": "Not Equal To", "value": "plus,minus" } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed!" } }] },
    { "event": { "id": "on_after_move", "parameters": {} }, "conditions": [{ "id": "check_ability", "parameters": { "target": "self", "operator": "Equal To", "value": "plus,minus" } }], "actions": [{ "id": "modify_stat", "parameters": { "target": "self", "stat": "Defense", "stages": 1 } }, { "id": "modify_stat", "parameters": { "target": "self", "stat": "Special Defense", "stages": 1 } }] },
    { "event": { "id": "on_after_move", "parameters": {} }, "conditions": [{ "id": "check_ability", "parameters": { "target": "other_allies", "operator": "Equal To", "value": "plus,minus" } }], "actions": [{ "id": "modify_stat", "parameters": { "target": "other_allies", "stat": "Defense", "stages": 1 } }, { "id": "modify_stat", "parameters": { "target": "other_allies", "stat": "Special Defense", "stages": 1 } }] }
  ],
  // PS data/moves.ts photongeyser: physical when Attack beats Sp. Atk (onModifyMove getStat(stat, false, true)) and
  // ignoreAbility
  "photon-geyser": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "category_by_stat", "parameters": {} }, { "id": "bypass_abilities", "parameters": {} }] }
  ],
  // PS data/moves.ts moongeistbeam / sunsteelstrike: ignoreAbility (Mold Breaker for this move)
  "moongeist-beam": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "bypass_abilities", "parameters": {} }] }
  ],
  "sunsteel-strike": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "bypass_abilities", "parameters": {} }] }
  ],
  // PS data/moves.ts shellsidearm.onModifyMove: physical when its physical damage formula on the target is higher (a tie:
  // randomChance(1, 2) -> roll physicalTie_<user>_on_<target>)
  "shell-side-arm": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "category_by_stat", "parameters": { "mode": "Damage" } }] }
  ],
  // PS data/moves.ts throatchop secondary.onHit: addVolatile('throatchop') (2 turns, no sound moves)
  "throat-chop": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "apply_status", "parameters": { "target": "target", "status_name": "Throat Chop", "chance": 100, "is_secondary": true, "secondary_index": 0 } }] }
  ],
  // PS data/moves.ts eeriespell secondary.onHit: the target's last move loses 3 PP
  "eerie-spell": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "deduct_pp", "parameters": { "target": "target", "amount": 3, "is_secondary": true, "secondary_index": 0 } }] }
  ],
  // PS data/moves.ts relicsong.onAfterMoveSecondarySelf: Meloetta switches between Aria and Pirouette (battle-only:
  // back to Aria on switch-out)
  "relic-song": [
    { "event": { "id": "on_after_move", "parameters": {} }, "conditions": [
      { "id": "check_species", "parameters": { "target": "self", "operator": "Equal To", "species_id": "meloetta", "include_forms": true } },
      { "id": "check_form", "parameters": { "target": "self", "operator": "Not Equal To", "form_suffix": "pirouette" } }
    ], "actions": [{ "id": "change_form", "parameters": { "target": "self", "species_id": "meloetta-pirouette", "types": "normal,fighting",
      "stats": { "attack": 128, "defense": 90, "special_attack": 77, "special_defense": 77, "speed": 128 }, "revert_on": "Switch Out", "log_text": "[name] changed to Pirouette Forme!" } }] },
    { "event": { "id": "on_after_move", "parameters": {} }, "conditions": [{ "id": "check_form", "parameters": { "target": "self", "operator": "Equal To", "form_suffix": "pirouette" } }],
      "actions": [{ "id": "change_form", "parameters": { "target": "self", "revert": true, "log_text": "[name] changed to Aria Forme!" } }] }
  ],
  // PS data/moves.ts lockon: onTryHit fails while the user already has it; onHit source.addVolatile('lockon', target)
  "lock-on": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_status", "parameters": { "target": "self", "operator": "Specific Status", "status_value": "Lock-On" } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed!" } }] },
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "lock_on", "parameters": {} }] }
  ],
  // PS data/moves.ts present.onModifyMove this.random(10): heal 1/4 (2 in 10), 40 (4), 80 (3), 120 (1) -> the table picks
  // (move.heal [1, 4]: round(maxhp / 4), no damage)
  "present": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "roll_power", "parameters": { "choices": "40:40, 80:30, 120:10, heal:20" } }] },
    // PS sim/battle-actions.ts runMoveEffects: a heal on a target already at full HP fails ('-fail', target, 'heal')
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [{ "id": "check_rolled_power", "parameters": { "operator": "Equal To", "value": "heal" } },
      { "id": "check_hp_percent", "parameters": { "target": "target", "operator": "Less Than", "threshold": 100 } }],
      "actions": [{ "id": "restore_hp", "parameters": { "target": "target", "heal_type": "Flat HP", "amount": "floor([target.max_hp] / 4 + 0.5)" } }] },
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [{ "id": "check_rolled_power", "parameters": { "operator": "Equal To", "value": "heal" } },
      { "id": "check_hp_percent", "parameters": { "target": "target", "operator": "Greater Than or Equal To", "threshold": 100 } }],
      "actions": [{ "id": "display_badge", "parameters": { "target": "target", "text": "❌ But it failed! [name] is already at full HP." } }] }
  ],
  // PS data/moves.ts afteryou / quash onHit: fail in singles (activePerHalf 1) or when the target has already moved;
  // the target's action moves right after the user's (After You) or to the end of the turn (Quash)
  "after-you": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_active_count", "parameters": { "target": "self", "operator": "Less Than", "value": 2 } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed!" } }] },
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_will_move", "parameters": { "target": "target", "operator": "Not Equal To" } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed!" } }] },
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "reorder_target", "parameters": { "position": "Next" } }] }
  ],
  "quash": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_active_count", "parameters": { "target": "self", "operator": "Less Than", "value": 2 } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed!" } }] },
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_will_move", "parameters": { "target": "target", "operator": "Not Equal To" } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed!" } }] },
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "reorder_target", "parameters": { "position": "Last" } }] }
  ],
  // PS data/moves.ts beakblast: priorityChargeCallback addVolatile('beakblast') before any move; onAfterMove removes it
  "beak-blast": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "charge_status", "parameters": { "status_name": "Beak Blast", "log_text": "🔥 [name] started heating up its beak!" } }] },
    { "event": { "id": "on_after_move", "parameters": {} }, "conditions": [], "actions": [{ "id": "cure_status", "parameters": { "target": "self", "status_name": "Beak Blast", "log_text": "🐦 [name]'s beak cooled down." } }] }
  ],
  // PS data/moves.ts lastresort.onTry: fails unless every other move it knows was used since it came in
  "last-resort": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_moves_used", "parameters": { "target": "self", "operator": "Not Equal To" } }], "actions": [{ "id": "move_fails", "parameters": { "log_text": "❌ But it failed!" } }] }
  ],
  // PS data/moves.ts mimic / sketch onHit: the target's last move takes this move's slot
  "mimic": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "copy_last_move", "parameters": { "fail_flag": "failmimic" } }] }
  ],
  "sketch": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "copy_last_move", "parameters": { "fail_flag": "nosketch", "permanent": true } }] }
  ],
  // PS data/moves.ts incinerate.onHit: the target's Berry or Gem burns up (target.takeItem: Sticky Hold keeps it)
  "incinerate": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "pickpocket_steal", "parameters": { "discard": true, "item_kind": "Berry or Gem" } }] }
  ],
  // PS data/moves.ts bugbite / pluck.onHit: if (source.hp && item.isBerry && target.takeItem(source)) the user eats it
  "bug-bite": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "pickpocket_steal", "parameters": { "discard": true, "item_kind": "Berry", "eat": true } }] }
  ],
  "pluck": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "pickpocket_steal", "parameters": { "discard": true, "item_kind": "Berry", "eat": true } }] }
  ],
  // PS data/moves.ts recycle.onHit: the user gets back the item it last used up (pokemon.lastItem)
  "recycle": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "restore_item", "parameters": { "target": "self" } }] }
  ],
  // PS data/moves.ts teatime.onHitField: every active Pokémon holding a Berry eats it (eatItem(true)); none: it fails
  "teatime": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "eat_berry", "parameters": { "target": "everyone" } }] }
  ],
  // PS data/moves.ts octolock: volatile that traps (onTrapPokemon) and lowers Def / SpD by 1 at residual 14
  "octolock": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "apply_status", "parameters": { "target": "target", "status_name": "Octolock" } }] }
  ],
  // PS data/moves.ts courtchange.onHitField: the sides swap their side conditions
  "court-change": [
    {
      "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } },
      "conditions": [],
      "actions": [
        { "id": "swap_side_conditions", "parameters": {} }
      ]
    }
  ],
  "max-flutterby": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "max-strike": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "max-phantasm": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "max-ooze": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "max-airstream": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "max-wyrmwind": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "max-quake": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "max-darkness": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "max-steelspike": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  // PS data/moves.ts bodypress: overrideOffensiveStat 'def'
  "body-press": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "scale_by_stat", "parameters": { "stat": "defense" } }] }
  ],
  // PS data/moves.ts foulplay overrideOffensivePokemon: 'target' (sim/battle-actions.ts getDamage: the target's Attack and stages)
  "foul-play": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "use_target_offense", "parameters": {} }] }
  ],
  // PS data/moves.ts darkestlariat / sacredsword ignoreDefensive: true (defense stages 0); ignoreEvasion comes from psMoves.json
  "darkest-lariat": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "ignore_defense_stages", "parameters": {} }] }
  ],
  "sacred-sword": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "ignore_defense_stages", "parameters": {} }] }
  ],
  "snap-trap": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "meteor-assault": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "recharge_move",
          "parameters": {}
        }
      ]
    }
  ],
  "eternabeam": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "recharge_move",
          "parameters": {}
        }
      ]
    }
  ],
  "scale-shot": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "modify_stat",
          "parameters": {
            "target": "self",
            "stat": "speed",
            "stages": 1
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 5
          }
        }
      ]
    }
  ],
  // PS data/moves.ts meteorbeam.onTryMove: +1 SpA on the charge turn, before the Power Herb check
  "meteor-beam": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "charge_move",
          "parameters": {
            "charge_turns": 1,
            "semi_invulnerable": null,
            "stat_boost": "special-attack",
            "charge_message": "is overflowing with space power!",
            "bypass_weather": null
          }
        }
      ]
    }
  ],
  // PS data/moves.ts mistyexplosion.onBasePower: chainModify(1.5) on Misty Terrain when the user is grounded
  "misty-explosion": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_terrain", "parameters": { "operator": "Equal To", "value": "Misty" } }, { "id": "check_grounded", "parameters": { "target": "self" } }], "actions": [{ "id": "multiply_base_power", "parameters": { "multiplier": 1.5 } }] },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "self_destruct_move",
          "parameters": {}
        }
      ]
    }
  ],
  "flip-turn": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "pivot_move",
          "parameters": {
            "pivot_type": "standard"
          }
        }
      ]
    }
  ],
  // PS data/moves.ts tripleaxel: multiaccuracy and basePowerCallback (base power x hit number)
  "triple-axel": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "multi_accuracy", "parameters": { "escalating_power": true } }] },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 3,
            "max_hits": 3
          }
        }
      ]
    }
  ],
  "dual-wingbeat": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 2
          }
        }
      ]
    }
  ],
  "surging-strikes": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 3,
            "max_hits": 3
          }
        }
      ]
    }
  ],
  "thunder-cage": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "power-shift": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "swap_stats_move",
          "parameters": {
            "swap_type": "power_shift"
          }
        }
      ]
    }
  ],
  "stone-axe": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "scatter_hazard_move",
          "parameters": {
            "hazard": "Stealth Rock"
          }
        }
      ]
    }
  ],
  "ceaseless-edge": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "scatter_hazard_move",
          "parameters": {
            "hazard": "Spikes"
          }
        }
      ]
    }
  ],
  // PS data/moves.ts terablast.onModifyType: the Tera type once Terastallized (only Ogerpon / Terapagos can: Kendon's
  // signature-only Tera); otherwise a plain Normal move
  "tera-blast": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "user_tera_type"}}]},
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_combatant_field", "parameters": {"target": "self", "field": "terastallized", "operator": "Not Null"}}], "actions": [{"id": "category_by_stat", "parameters": {}}]},
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_combatant_field", "parameters": {"target": "self", "field": "terastallized", "operator": "Equal To", "value": "stellar"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "100"}}]},
    { "event": {"id": "on_after_move", "parameters": {}}, "conditions": [{"id": "check_combatant_field", "parameters": {"target": "self", "field": "terastallized", "operator": "Equal To", "value": "stellar"}}], "actions": [{"id": "modify_stat", "parameters": {"target": "self", "stat": "Attack", "stages": -1}}, {"id": "modify_stat", "parameters": {"target": "self", "stat": "Special Attack", "stages": -1}}]}
  ],
  // PS data/moves.ts terastarstorm: onModifyType Stellar when the user is Terapagos-Stellar (Stellar hits every type neutrally),
  // physical if Terastallized and Atk > SpA; onModifyMove target allAdjacentFoes
  "tera-starstorm": [
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_species", "parameters": {"target": "self", "species_id": "terapagos-stellar"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "stellar"}}]},
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_species", "parameters": {"target": "self", "species_id": "terapagos-stellar"}}, {"id": "check_combatant_field", "parameters": {"target": "self", "field": "terastallized", "operator": "Not Null"}}], "actions": [{"id": "category_by_stat", "parameters": {}}]},
    { "event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_species", "parameters": {"target": "self", "species_id": "terapagos-stellar"}}], "actions": [{"id": "modify_target", "parameters": {"target": "all-opponents"}}]}
  ],
  // PS data/moves.ts populationbomb: multiaccuracy
  "population-bomb": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "multi_accuracy", "parameters": { "escalating_power": false } }] },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 10,
            "max_hits": 10
          }
        }
      ]
    }
  ],
  // PS data/moves.ts revivalblessing: a fainted party member the trainer picks comes back at half its max HP (fails if
  // none has fainted); sim/battle.ts runAction 'revivalblessing' sethp(maxhp / 2)
  "revival-blessing": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "revive_party_member", "parameters": { "hp_percent": 50 } }] }
  ],
  "triple-dive": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 3,
            "max_hits": 3
          }
        }
      ]
    }
  ],
  // PS data/moves.ts mortalspin.onAfterHit: the same as Rapid Spin (its poison is the PS secondary)
  "mortal-spin": [
    {
      "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } },
      "conditions": [{ "id": "check_dynamic_property", "parameters": { "target": "self", "property_name": "suppress_secondary_effects", "operator": "Not Equal To" } }],
      "actions": [
        { "id": "cure_status", "parameters": { "target": "self", "status_name": "leech seed", "log_text": "🌀 [name] blew away Leech Seed!" } },
        { "id": "cure_status", "parameters": { "target": "self", "status_name": "partially trapped", "log_text": "🌀 [name] was freed!" } },
        { "id": "remove_hazards", "parameters": { "side": "User Side" } }
      ]
    }
  ],
  "ruination": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "fixed_damage_move",
          "parameters": {
            "damage_type": "half_target_hp",
            "value": null
          }
        }
      ]
    }
  ],
  "shed-tail": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "pivot_move",
          "parameters": {
            "pivot_type": "shed-tail"
          }
        }
      ]
    },
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "substitute_move",
          "parameters": {
            "hp_cost_percent": 50,
            "cost_rounding": "ceil",
            "sub_hp_percent": 25
          }
        }
      ]
    }
  ],
  // PS data/moves.ts chillyreception: weather 'snowscape' (from PS data) + selfSwitch: true
  "chilly-reception": [
    { "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } }, "conditions": [], "actions": [{ "id": "pivot_move", "parameters": { "pivot_type": "standard" } }] }
  ],
  // PS data/moves.ts tidyup.onHit: hazards off both sides (and every Substitute: not modelled), then +1 Atk / +1 Spe
  "tidy-up": [
    {
      "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } },
      "conditions": [],
      "actions": [
        { "id": "remove_hazards", "parameters": { "side": "Both Sides" } },
        { "id": "cure_status", "parameters": { "target": "everyone", "status_name": "substitute", "log_text": "🧹 [name]'s Substitute was tidied away!" } },
        { "id": "modify_stat", "parameters": { "target": "self", "stat": "Attack", "stages": 1 } },
        { "id": "modify_stat", "parameters": { "target": "self", "stat": "Speed", "stages": 1 } }
      ]
    }
  ],
  "hyper-drill": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "twin-beam": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 2
          }
        }
      ]
    }
  ],
  // PS data/moves.ts electroshot.onTryMove: +1 SpA on the charge turn, before the Power Herb / rain check
  "electro-shot": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "charge_move",
          "parameters": {
            "charge_turns": 1,
            "semi_invulnerable": null,
            "stat_boost": "special-attack",
            "charge_message": "is absorbing energy!",
            "bypass_weather": "rain"
          }
        }
      ]
    }
  ],
  "mighty-cleave": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "tachyon-cutter": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": [
        {
          "id": "multi_hit_move",
          "parameters": {
            "min_hits": 2,
            "max_hits": 2
          }
        }
      ]
    }
  ],
  "dragon-cheer": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  // PS data/moves.ts temperflare.basePowerCallback: `if (pokemon.moveLastTurnResult === false) return move.basePower * 2`
  "temper-flare": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [{ "id": "check_combatant_field", "parameters": { "target": "self", "field": "previous_move_failed", "operator": "True" } }], "actions": [{ "id": "move_override", "parameters": { "base_power": "[move.base_power] * 2" } }] }
  ],
  // PS data/moves.ts eruption / waterspout / dragonenergy basePowerCallback: basePower * hp / maxhp (battle-actions clampIntRange(bp, 1))
  "eruption": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "move_override", "parameters": { "base_power": "max(1, [move.base_power] * [user.current_hp] / [user.max_hp])" } }] }
  ],
  "water-spout": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "move_override", "parameters": { "base_power": "max(1, [move.base_power] * [user.current_hp] / [user.max_hp])" } }] }
  ],
  "dragon-energy": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "move_override", "parameters": { "base_power": "max(1, [move.base_power] * [user.current_hp] / [user.max_hp])" } }] }
  ],
  // PS data/moves.ts flail / reversal basePowerCallback: ratio = max(floor(hp * 48 / maxhp), 1); <2 200, <5 150, <10 100, <17 80, <33 40, else 20
  "flail": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "move_override", "parameters": { "base_power": "20 + 20 * (max(floor([user.current_hp] * 48 / [user.max_hp]), 1) < 33) + 40 * (max(floor([user.current_hp] * 48 / [user.max_hp]), 1) < 17) + 20 * (max(floor([user.current_hp] * 48 / [user.max_hp]), 1) < 10) + 50 * (max(floor([user.current_hp] * 48 / [user.max_hp]), 1) < 5) + 50 * (max(floor([user.current_hp] * 48 / [user.max_hp]), 1) < 2)" } }] }
  ],
  "reversal": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "move_override", "parameters": { "base_power": "20 + 20 * (max(floor([user.current_hp] * 48 / [user.max_hp]), 1) < 33) + 40 * (max(floor([user.current_hp] * 48 / [user.max_hp]), 1) < 17) + 20 * (max(floor([user.current_hp] * 48 / [user.max_hp]), 1) < 10) + 50 * (max(floor([user.current_hp] * 48 / [user.max_hp]), 1) < 5) + 50 * (max(floor([user.current_hp] * 48 / [user.max_hp]), 1) < 2)" } }] }
  ],
  // PS data/moves.ts lowkick / grassknot basePowerCallback: target weight (kg here; PS hg) >=200 120, >=100 100, >=50 80, >=25 60, >=10 40, else 20
  "low-kick": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "move_override", "parameters": { "base_power": "20 + 20 * ([target.weight] >= 10) + 20 * ([target.weight] >= 25) + 20 * ([target.weight] >= 50) + 20 * ([target.weight] >= 100) + 20 * ([target.weight] >= 200)" } }] }
  ],
  "grass-knot": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "move_override", "parameters": { "base_power": "20 + 20 * ([target.weight] >= 10) + 20 * ([target.weight] >= 25) + 20 * ([target.weight] >= 50) + 20 * ([target.weight] >= 100) + 20 * ([target.weight] >= 200)" } }] }
  ],
  // PS data/moves.ts heavyslam / heatcrash basePowerCallback: user weight >= target x5 120, x4 100, x3 80, x2 60, else 40
  "heavy-slam": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "move_override", "parameters": { "base_power": "40 + 20 * ([user.weight] >= [target.weight] * 2) + 20 * ([user.weight] >= [target.weight] * 3) + 20 * ([user.weight] >= [target.weight] * 4) + 20 * ([user.weight] >= [target.weight] * 5)" } }] }
  ],
  "heat-crash": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "move_override", "parameters": { "base_power": "40 + 20 * ([user.weight] >= [target.weight] * 2) + 20 * ([user.weight] >= [target.weight] * 3) + 20 * ([user.weight] >= [target.weight] * 4) + 20 * ([user.weight] >= [target.weight] * 5)" } }] }
  ],
  // PS data/moves.ts gyroball basePowerCallback: min(150, floor(25 * target spe / user spe) + 1)
  "gyro-ball": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "move_override", "parameters": { "base_power": "min(150, floor(25 * [target.speed] / max(1, [user.speed])) + 1)" } }] }
  ],
  // PS data/moves.ts electroball basePowerCallback: [40, 60, 80, 120, 150][min(floor(user spe / target spe), 4)]
  "electro-ball": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "move_override", "parameters": { "base_power": "40 + 20 * (floor([user.speed] / max(1, [target.speed])) >= 1) + 20 * (floor([user.speed] / max(1, [target.speed])) >= 2) + 40 * (floor([user.speed] / max(1, [target.speed])) >= 3) + 30 * (floor([user.speed] / max(1, [target.speed])) >= 4)" } }] }
  ],
  // PS data/moves.ts crushgrip basePowerCallback: floor(floor((120 * (100 * floor(hp * 4096 / maxhp)) + 2047) / 4096) / 100) || 1
  "crush-grip": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "move_override", "parameters": { "base_power": "max(1, floor(floor((120 * (100 * floor([target.current_hp] * 4096 / [target.max_hp])) + 2047) / 4096) / 100))" } }] }
  ],
  // PS data/moves.ts hardpress basePowerCallback: as Crush Grip with 100
  "hard-press": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "move_override", "parameters": { "base_power": "max(1, floor(floor((100 * (100 * floor([target.current_hp] * 4096 / [target.max_hp])) + 2047) / 4096) / 100))" } }] }
  ],
  // PS data/moves.ts storedpower / powertrip basePowerCallback: basePower + 20 * pokemon.positiveBoosts()
  "stored-power": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "move_override", "parameters": { "base_power": "[move.base_power] + 20 * [user.positive_boosts]" } }] }
  ],
  "power-trip": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "move_override", "parameters": { "base_power": "[move.base_power] + 20 * [user.positive_boosts]" } }] }
  ],
  // PS data/moves.ts ragefist basePowerCallback: min(350, 50 + 50 * pokemon.timesAttacked)
  "rage-fist": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "move_override", "parameters": { "base_power": "min(350, 50 + 50 * [user.times_attacked])" } }] }
  ],
  // PS data/moves.ts weatherball onModifyType (effectiveWeather: sun Fire, rain Water, sand Rock, hail/snow Ice) and onModifyMove basePower *= 2
  "weather-ball": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Equal To", "value": "Sunshine"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "fire"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Equal To", "value": "Rain"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "water"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Equal To", "value": "Sandstorm"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "rock"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Equal To", "value": "Hail"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "ice"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Equal To", "value": "Snow"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "ice"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Equal To", "value": "Sunshine"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Equal To", "value": "Rain"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Equal To", "value": "Sandstorm"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Equal To", "value": "Hail"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_weather", "parameters": {"operator": "Equal To", "value": "Snow"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2"}}]}
  ],
  // PS data/moves.ts terrainpulse onModifyType / onModifyMove: grounded user in a terrain -> its type, basePower *= 2
  "terrain-pulse": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_terrain", "parameters": {"operator": "Equal To", "value": "Electric"}}, {"id": "check_grounded", "parameters": {"target": "self", "operator": "Equal To"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "electric"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_terrain", "parameters": {"operator": "Equal To", "value": "Grassy"}}, {"id": "check_grounded", "parameters": {"target": "self", "operator": "Equal To"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "grass"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_terrain", "parameters": {"operator": "Equal To", "value": "Misty"}}, {"id": "check_grounded", "parameters": {"target": "self", "operator": "Equal To"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "fairy"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_terrain", "parameters": {"operator": "Equal To", "value": "Psychic"}}, {"id": "check_grounded", "parameters": {"target": "self", "operator": "Equal To"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "psychic"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_terrain", "parameters": {"operator": "Equal To", "value": "Electric"}}, {"id": "check_grounded", "parameters": {"target": "self", "operator": "Equal To"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_terrain", "parameters": {"operator": "Equal To", "value": "Grassy"}}, {"id": "check_grounded", "parameters": {"target": "self", "operator": "Equal To"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_terrain", "parameters": {"operator": "Equal To", "value": "Misty"}}, {"id": "check_grounded", "parameters": {"target": "self", "operator": "Equal To"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_terrain", "parameters": {"operator": "Equal To", "value": "Psychic"}}, {"id": "check_grounded", "parameters": {"target": "self", "operator": "Equal To"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2"}}]}
  ],
  // PS data/moves.ts judgment.onModifyType: the held Plate's onPlate type (not while ignoringItem: Klutz, Embargo)
  "judgment": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_held_item", "parameters": {"target": "self", "operator": "Specific Item", "item_name": "flame-plate"}}, {"id": "check_dynamic_property", "parameters": {"target": "self", "operator": "Not Equal To", "property_name": "suppress_own_item"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "fire"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_held_item", "parameters": {"target": "self", "operator": "Specific Item", "item_name": "splash-plate"}}, {"id": "check_dynamic_property", "parameters": {"target": "self", "operator": "Not Equal To", "property_name": "suppress_own_item"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "water"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_held_item", "parameters": {"target": "self", "operator": "Specific Item", "item_name": "zap-plate"}}, {"id": "check_dynamic_property", "parameters": {"target": "self", "operator": "Not Equal To", "property_name": "suppress_own_item"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "electric"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_held_item", "parameters": {"target": "self", "operator": "Specific Item", "item_name": "meadow-plate"}}, {"id": "check_dynamic_property", "parameters": {"target": "self", "operator": "Not Equal To", "property_name": "suppress_own_item"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "grass"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_held_item", "parameters": {"target": "self", "operator": "Specific Item", "item_name": "icicle-plate"}}, {"id": "check_dynamic_property", "parameters": {"target": "self", "operator": "Not Equal To", "property_name": "suppress_own_item"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "ice"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_held_item", "parameters": {"target": "self", "operator": "Specific Item", "item_name": "fist-plate"}}, {"id": "check_dynamic_property", "parameters": {"target": "self", "operator": "Not Equal To", "property_name": "suppress_own_item"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "fighting"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_held_item", "parameters": {"target": "self", "operator": "Specific Item", "item_name": "toxic-plate"}}, {"id": "check_dynamic_property", "parameters": {"target": "self", "operator": "Not Equal To", "property_name": "suppress_own_item"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "poison"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_held_item", "parameters": {"target": "self", "operator": "Specific Item", "item_name": "earth-plate"}}, {"id": "check_dynamic_property", "parameters": {"target": "self", "operator": "Not Equal To", "property_name": "suppress_own_item"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "ground"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_held_item", "parameters": {"target": "self", "operator": "Specific Item", "item_name": "sky-plate"}}, {"id": "check_dynamic_property", "parameters": {"target": "self", "operator": "Not Equal To", "property_name": "suppress_own_item"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "flying"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_held_item", "parameters": {"target": "self", "operator": "Specific Item", "item_name": "mind-plate"}}, {"id": "check_dynamic_property", "parameters": {"target": "self", "operator": "Not Equal To", "property_name": "suppress_own_item"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "psychic"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_held_item", "parameters": {"target": "self", "operator": "Specific Item", "item_name": "insect-plate"}}, {"id": "check_dynamic_property", "parameters": {"target": "self", "operator": "Not Equal To", "property_name": "suppress_own_item"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "bug"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_held_item", "parameters": {"target": "self", "operator": "Specific Item", "item_name": "stone-plate"}}, {"id": "check_dynamic_property", "parameters": {"target": "self", "operator": "Not Equal To", "property_name": "suppress_own_item"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "rock"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_held_item", "parameters": {"target": "self", "operator": "Specific Item", "item_name": "spooky-plate"}}, {"id": "check_dynamic_property", "parameters": {"target": "self", "operator": "Not Equal To", "property_name": "suppress_own_item"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "ghost"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_held_item", "parameters": {"target": "self", "operator": "Specific Item", "item_name": "draco-plate"}}, {"id": "check_dynamic_property", "parameters": {"target": "self", "operator": "Not Equal To", "property_name": "suppress_own_item"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "dragon"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_held_item", "parameters": {"target": "self", "operator": "Specific Item", "item_name": "dread-plate"}}, {"id": "check_dynamic_property", "parameters": {"target": "self", "operator": "Not Equal To", "property_name": "suppress_own_item"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "dark"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_held_item", "parameters": {"target": "self", "operator": "Specific Item", "item_name": "iron-plate"}}, {"id": "check_dynamic_property", "parameters": {"target": "self", "operator": "Not Equal To", "property_name": "suppress_own_item"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "steel"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_held_item", "parameters": {"target": "self", "operator": "Specific Item", "item_name": "pixie-plate"}}, {"id": "check_dynamic_property", "parameters": {"target": "self", "operator": "Not Equal To", "property_name": "suppress_own_item"}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "fairy"}}]}
  ],
  // PS data/moves.ts revelationdance.onModifyType: the user's first type ('???' skipped)
  "revelation-dance": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "user_first_type"}}]}
  ],
  // PS data/moves.ts aurawheel.onModifyType: Dark as Morpeko-Hangry, else Electric
  "aura-wheel": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_species", "parameters": {"target": "self", "species_id": "morpeko-hangry", "include_forms": true}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "dark"}}]}
  ],
  // PS data/moves.ts ivycudgel.onModifyType: Ogerpon-Wellspring Water, -Hearthflame Fire, -Cornerstone Rock
  "ivy-cudgel": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_species", "parameters": {"target": "self", "species_id": "ogerpon-wellspring", "include_forms": true}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "water"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_species", "parameters": {"target": "self", "species_id": "ogerpon-hearthflame", "include_forms": true}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "fire"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_species", "parameters": {"target": "self", "species_id": "ogerpon-cornerstone", "include_forms": true}}], "actions": [{"id": "convert_move_type", "parameters": {"from_type": "any", "to_type": "rock"}}]}
  ],
  // PS data/moves.ts steelbeam: mindBlownRecoil (sim/battle-actions.ts applyRecoilDamage: round(maxhp / 2) after it hits, not
  // 'recoil', so Rock Head doesn't stop it) and onMoveFail the same half when it doesn't hit (crash_damage)
  "steel-beam": [
    { "event": { "id": "on_after_move", "parameters": {} }, "conditions": [], "actions": [{ "id": "deal_damage", "parameters": { "target": "self", "damage_type": "Percent Max HP", "amount": "50" } }] },
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "crash_damage", "parameters": { "fraction": "1/2" } }] }
  ],
  // PS data/moves.ts struggle struggleRecoil (sim/battle-actions.ts applyRecoilDamage: directDamage(round(baseMaxhp / 4)),
  // so neither Rock Head nor Magic Guard stops it)
  "struggle": [
    { "event": { "id": "on_after_move", "parameters": {} }, "conditions": [], "actions": [{ "id": "deal_damage", "parameters": { "target": "self", "damage_type": "direct", "amount": "1/4" } }] }
  ],
  // PS data/moves.ts furycutter: volatile multiplier 1, doubled on each consecutive hit up to 4 (duration 2), BP clamp 160;
  // here the same-move streak (reset by a failed or different move): 40, 80, 160
  "fury-cutter": [
    { "event": { "id": "passive", "parameters": {} }, "conditions": [], "actions": [{ "id": "move_override", "parameters": { "base_power": "min(160, [move.base_power] * (1 + ([user.move_streak] >= 1) + 2 * ([user.move_streak] >= 2)))" } }] }
  ],
  // PS data/moves.ts facade.onBasePower: chainModify(2) if pokemon.status && status !== slp (the burn drop skip is in statuses.ts)
  "facade": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_status", "parameters": {"target": "self", "operator": "Any Status"}}, {"id": "check_status", "parameters": {"target": "self", "operator": "Not Equal To", "status_value": "sleep"}}], "actions": [{"id": "multiply_base_power", "parameters": {"multiplier": "2"}}]}
  ],
  // PS data/moves.ts hex / infernalparade basePowerCallback: basePower * 2 if target.status || target.hasAbility('comatose')
  "hex": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_status", "parameters": {"target": "target", "operator": "Any Status"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_dynamic_property", "parameters": {"target": "target", "operator": "Equal To", "property_name": "comatose_status_treatment"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2"}}]}
  ],
  "infernal-parade": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_status", "parameters": {"target": "target", "operator": "Any Status"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_dynamic_property", "parameters": {"target": "target", "operator": "Equal To", "property_name": "comatose_status_treatment"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2"}}]}
  ],
  // PS data/moves.ts venoshock / barbbarrage onBasePower: chainModify(2) if target.status is psn or tox
  "venoshock": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_status", "parameters": {"target": "target", "operator": "Specific Status", "status_value": "poison"}}], "actions": [{"id": "multiply_base_power", "parameters": {"multiplier": "2"}}]}
  ],
  "barb-barrage": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_status", "parameters": {"target": "target", "operator": "Specific Status", "status_value": "poison"}}], "actions": [{"id": "multiply_base_power", "parameters": {"multiplier": "2"}}]}
  ],
  // PS data/moves.ts brine.onBasePower: chainModify(2) if target.hp * 2 <= target.maxhp
  "brine": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_hp_percent", "parameters": {"target": "target", "operator": "Less Than or Equal To", "threshold": 50}}], "actions": [{"id": "multiply_base_power", "parameters": {"multiplier": "2"}}]}
  ],
  // PS data/moves.ts acrobatics.basePowerCallback: basePower * 2 if !pokemon.item
  "acrobatics": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_held_item", "parameters": {"target": "self", "operator": "No Item"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2"}}]},
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_combatant_field", "parameters": {"target": "self", "field": "held_item_consumed", "operator": "True"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2"}}]}
  ],
  // PS data/moves.ts payback.basePowerCallback: basePower * 2 unless target.newlySwitched || queue.willMove(target)
  "payback": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_will_move", "parameters": {"target": "target", "operator": "Not Equal To"}}, {"id": "check_combatant_field", "parameters": {"target": "target", "field": "just_switched_in", "operator": "False"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2"}}]}
  ],
  // PS data/moves.ts avalanche / revenge basePowerCallback: basePower * 2 if attackedBy has the target, damage > 0, thisTurn
  "avalanche": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_damaged_by_target", "parameters": {"operator": "Equal To"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2"}}]}
  ],
  "revenge": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_damaged_by_target", "parameters": {"operator": "Equal To"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2"}}]}
  ],
  // PS data/moves.ts collisioncourse / electrodrift onBasePower: chainModify([5461, 4096]) if super effective
  "collision-course": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_type_effectiveness", "parameters": {"operator": "Super Effective"}}], "actions": [{"id": "multiply_base_power", "parameters": {"multiplier": "5461/4096"}}]}
  ],
  "electro-drift": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_type_effectiveness", "parameters": {"operator": "Super Effective"}}], "actions": [{"id": "multiply_base_power", "parameters": {"multiplier": "5461/4096"}}]}
  ],
  // PS data/moves.ts expandingforce.onBasePower: chainModify(1.5) in Psychic Terrain if the user is grounded (its spread targeting there isn't modelled)
  "expanding-force": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_terrain", "parameters": {"operator": "Equal To", "value": "Psychic"}}, {"id": "check_grounded", "parameters": {"target": "self", "operator": "Equal To"}}], "actions": [{"id": "multiply_base_power", "parameters": {"multiplier": "1.5"}}]}
  ],
  // PS data/moves.ts psyblade.onBasePower: chainModify(1.5) in Electric Terrain
  "psyblade": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_terrain", "parameters": {"operator": "Equal To", "value": "Electric"}}], "actions": [{"id": "multiply_base_power", "parameters": {"multiplier": "1.5"}}]}
  ],
  // PS data/moves.ts risingvoltage.basePowerCallback: basePower * 2 in Electric Terrain if the target is grounded
  "rising-voltage": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_terrain", "parameters": {"operator": "Equal To", "value": "Electric"}}, {"id": "check_grounded", "parameters": {"target": "target", "operator": "Equal To"}}], "actions": [{"id": "move_override", "parameters": {"base_power": "[move.base_power] * 2"}}]}
  ],
  // PS data/moves.ts gravapple.onBasePower: chainModify(1.5) under Gravity
  "grav-apple": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_side_condition", "parameters": {"target": "self", "condition": "Gravity", "operator": "Equal To"}}], "actions": [{"id": "multiply_base_power", "parameters": {"multiplier": "1.5"}}]}
  ],
  // PS data/moves.ts ficklebeam.onBasePower: randomChance(3, 10) -> chainModify(2) (the table rolls 30%)
  "fickle-beam": [
    {"event": {"id": "passive", "parameters": {}}, "conditions": [{"id": "check_chance", "parameters": {"chance": "30", "operator": "Normal", "override_key": "fickleBeam", "label": "Fickle Beam all out (2x power)"}}], "actions": [{"id": "multiply_base_power", "parameters": {"multiplier": "2"}}]}
  ],
  "psychic-noise": [
    {
      "event": {
        "id": "on_attack_hit",
        "parameters": {
          "move_type": "Any"
        }
      },
      "conditions": [],
      "actions": []
    }
  ],
  "grassy-glide": [
    {
      "event": { "id": "passive", "parameters": {} },
      "conditions": [
        { "id": "check_terrain", "parameters": { "operator": "Equal To", "value": "Grassy" } },
        { "id": "check_grounded", "parameters": { "target": "self" } }
      ],
      "actions": [{ "id": "modify_priority", "parameters": { "amount": 1 } }]
    }
  ],
  // PS data/moves.ts rest: onTry fails at full HP; onHit setStatus(slp) (replacing another status), time = 3, then heal(maxhp)
  "rest": [
    {
      "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } },
      "conditions": [{ "id": "check_hp_percent", "parameters": { "target": "self", "operator": "Less Than", "threshold": 100 } }],
      "actions": [
        { "id": "apply_status", "parameters": { "target": "self", "status_name": "Asleep", "duration": 2, "replace": true, "heal_percent": 100 } }
      ]
    }
  ],
  // PS data/moves.ts tailwind: sideCondition, duration 4 (this turn + 3), Speed x2 (fields.ts SideConditionMechanics)
  "tailwind": [
    {
      "event": { "id": "on_attack_hit", "parameters": { "move_type": "Any" } },
      "conditions": [],
      "actions": [
        { "id": "set_side_condition", "parameters": { "condition": "Tailwind", "turns": 4, "log_text": "🌬️ The Tailwind blew from behind [name]'s team!" } }
      ]
    }
  ]
};
